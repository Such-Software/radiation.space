/**
 * The historical library: famous storms imported from public archives into the live directory by
 * the five-minute job itself, a little each run, from a request list kept in this repository.
 *
 *   services/ingest/library/storms.json     the curated storms: id, title, window, verified peaks
 *   services/ingest/library/requests.json   per storm, which archive fills which feed
 *   services/ingest/library/seed/           GOES-R days prepared from netCDF on a developer machine
 *                                           (engine/scripts/build_library_seed.py), with MANIFEST.json
 *
 * A request expands to jobs: one per importer and month for the monthly archives (NCEI GOES CSV,
 * OMNI), one per storm for GFZ Kp and for a seed. A run (runLibrary) works through the jobs not yet
 * done, in the order of the request list, until its time budget is spent (30 s, our choice: a tenth
 * of the five-minute cadence). The budget is checked before each job; a job in progress finishes,
 * each file with a time limit of at least 10 s, so a run can end 20 to 60 s past it. Each job fetches its upstream files with the job's User-Agent and
 * size limit, normalizes them to the live feeds' rows, checks the rows like any feed's, and writes
 * the day files of the storm's window that do not exist yet. It never writes a day that exists:
 * where our own record holds a day, ours wins (live-data.md rule 3), and an imported day is written
 * once.
 *
 * Imported days are ordinary archive days (archive/<feed>/YYYY/YYYY-MM-DD.ndjson, the same rows and
 * units), told apart by archive/<feed>/provenance.json: { v, ranges: [{ from, to, storm, source,
 * product, satellite, instrument, convention, derived, shifted_to, url, sha256, files, fetched,
 * importer, version, license }] }. index.mjs marks the days in those ranges `src: "backfill"`; the
 * series client reads `shifted_to` from them. Upstream files are not kept: NCEI, SPDF and GFZ are
 * the archive, and the recorded URL, size and sha256 let a corrected normalizer fetch the same
 * bytes again.
 *
 * Progress is library/state.json: per job, done (with the days and rows written) or failed (with
 * its error, its tries and when to try again, doubling from five minutes to six hours). A run
 * reports the days it wrote into ctx.touched, so the index, rollup and storm steps after it pick
 * them up in the same run. The step fails, and so alerts the operator, while any job has failed
 * three times in a row and not yet succeeded, also in runs where it is waiting out its backoff, so
 * the alert stays open until the job succeeds instead of resolving between tries.
 *
 * Memory: the job runs under a 256 MB limit (the unit's MemoryMax). Parsing a 1 to 17 MB upstream
 * file costs far more than its size in native buffers, so a run of the job starts at most one
 * network job (NETWORK_JOBS), and none once the process's resident set is past RSS_LIMIT; a file
 * is held only for the job that fetched it. Seed jobs read local files and are not limited.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { gunzipSync } from 'node:zlib';
import { FEEDS } from '../feeds.mjs';
import { readJSON, writeAtomic, dayFile, checkRows, UA } from '../store.mjs';
import * as sem from './ncei_sem.mjs';
import * as gfz from './gfz_kp.mjs';
import * as omni from './omni.mjs';

export const HERE = path.dirname(new URL(import.meta.url).pathname);
export const BUDGET_MS = 30e3;
const MAX_BYTES = 32 * 1024 * 1024;
const FETCH_MS = 30e3;
const RETRY_MIN_MS = 5 * 60e3;
const RETRY_MAX_MS = 6 * 3600e3;
const ALERT_TRIES = 3;
/** Network jobs per run of the job (see Memory above); the backfill tool lifts it. */
export const NETWORK_JOBS = 1;
/** No network job starts once the process's resident set is past this. */
export const RSS_LIMIT = 150 * 1024 * 1024;

const feedOf = (id) => {
  const f = FEEDS.find((x) => x.id === id);
  if (!f) throw new Error(`unknown feed ${id}`);
  return f;
};
const isoDay = (ms) => new Date(ms).toISOString().slice(0, 10);
const dayMs = (d) => Date.parse(`${d}T00:00:00Z`);

/** Every UTC day from `from` to `to`, inclusive. */
export function daysBetween(from, to) {
  const out = [];
  for (let t = dayMs(from); t <= dayMs(to); t += 86400e3) out.push(isoDay(t));
  return out;
}

/** The months a window touches, as { ym: 'YYYY-MM', from, to } clipped to the window. */
export function monthsOf(from, to) {
  const out = [];
  for (const d of daysBetween(from, to)) {
    const ym = d.slice(0, 7);
    const last = out[out.length - 1];
    if (last && last.ym === ym) last.to = d;
    else out.push({ ym, from: d, to: d });
  }
  return out;
}

const NCEI = 'https://www.ncei.noaa.gov/data/goes-space-environment-monitor/access/avg';
const two = (n) => String(n).padStart(2, '0');

/** An NCEI averaged-data file of one GOES satellite for one month [ref:ncei_goes_sem]. */
export function nceiUrl(sat, product, ym) {
  const [y, m] = ym.split('-');
  const last = new Date(Date.UTC(+y, +m, 0)).getUTCDate();
  const g = two(sat);
  return `${NCEI}/${y}/${m}/goes${g}/csv/g${g}_${product}_${y}${m}01_${y}${m}${two(last)}.csv`;
}

const US_GOV = 'US government work, no restriction on use (NOAA); cite the dataset';

/**
 * The importers. Each names the feeds it fills, whether it runs per month, the upstream files of a
 * job (the second and later may be optional), and normalize(texts, job) -> { [feed]: rows } plus
 * the provenance fields of what it wrote.
 */
export const IMPORTERS = {
  /** GOES-6 to -12: EPS corrected integrals, HEPAD for >=500 MeV. */
  ncei_eps: {
    feeds: ['protons'],
    monthly: true,
    files: (src, ym) => [
      { url: nceiUrl(src.satellite, 'eps_5m', ym) },
      { url: nceiUrl(src.hepad ?? src.satellite, 'hepad_5m', ym), optional: true },
    ],
    normalize([eps, hepad], src) {
      const e = sem.parseSem(eps);
      const h = hepad ? sem.parseSem(hepad) : null;
      return {
        rows: { protons: sem.epsProtons(e, h) },
        prov: {
          source: 'ncei_goes_sem',
          product: h ? 'eps_5m, hepad_5m' : 'eps_5m',
          satellite:
            h && sem.satelliteOf(h) !== sem.satelliteOf(e)
              ? `GOES-${sem.satelliteOf(e)} (EPS), GOES-${sem.satelliteOf(h)} (HEPAD)`
              : `GOES-${sem.satelliteOf(e)}`,
          instrument: h ? 'EPS, HEPAD' : 'EPS',
          convention: 'NOAA corrected integral fluxes (p1_flux_ic to p7_flux_ic)',
          derived: h ? { ge500: 'ours: HEPAD P9 to P11 summed above 500 MeV (ncei_sem.mjs geHepad)' } : null,
          note: h ? null : 'no HEPAD file for this month: ge500 is null',
          license: US_GOV,
        },
      };
    },
  },
  /** GOES-13 to -15: EPEAD corrected integrals (east detector), HEPAD for >=500 MeV. */
  ncei_epead: {
    feeds: ['protons'],
    monthly: true,
    files: (src, ym) => [
      { url: nceiUrl(src.satellite, 'epead_cpflux_5m', ym) },
      { url: nceiUrl(src.satellite, 'hepad_ap_5m', ym), optional: true },
    ],
    normalize([cp, hepad]) {
      const c = sem.parseSem(cp);
      const h = hepad ? sem.parseSem(hepad) : null;
      return {
        rows: { protons: sem.epeadProtons(c, h) },
        prov: {
          source: 'ncei_goes_sem',
          product: h ? 'epead_cpflux_5m, hepad_ap_5m' : 'epead_cpflux_5m',
          satellite: `GOES-${sem.satelliteOf(c)}`,
          instrument: h ? 'EPEAD (east detector), HEPAD' : 'EPEAD (east detector)',
          convention:
            'NOAA corrected integral fluxes (ZPGT*E), as SWPC used them; no EPEAD cross-calibration ' +
            '(fluxes above 30 MeV are uncorrected)',
          derived: h ? { ge500: 'ours: HEPAD P9 to P11 summed above 500 MeV (ncei_sem.mjs geHepad)' } : null,
          note: h ? null : 'no HEPAD file for this month: ge500 is null',
          license: US_GOV,
        },
      };
    },
  },
  /** GOES XRS 1-minute averages. */
  ncei_xrs: {
    feeds: ['xrays'],
    monthly: true,
    files: (src, ym) => [{ url: nceiUrl(src.satellite, 'xrs_1m', ym) }],
    normalize([xrs]) {
      const f = sem.parseSem(xrs);
      const { rows, convention } = sem.xrsRows(f);
      return {
        rows: { xrays: rows },
        prov: {
          source: 'ncei_goes_sem',
          product: 'xrs_1m',
          satellite: `GOES-${sem.satelliteOf(f)}`,
          instrument: 'XRS',
          convention,
          license: US_GOV,
        },
      };
    },
  },
  /** GFZ definitive Kp, one file for every storm. */
  gfz_kp: {
    feeds: ['kp'],
    monthly: false,
    files: () => [{ url: gfz.URL }],
    normalize([text], src, job) {
      return {
        rows: { kp: gfz.kpRows(text, job.from, job.to) },
        prov: {
          source: 'gfz_kp',
          product: 'Kp_ap_since_1932.txt',
          satellite: null,
          instrument: 'ground magnetometer network',
          convention: 'definitive Kp (D = 1), in thirds as decimals',
          license: 'CC BY 4.0; cite Matzka et al. (2021) and doi:10.5880/Kp.0001',
        },
      };
    },
  },
  /** NASA OMNI 1-minute, bow-shock nose: wind and field from one file. */
  omni_1min: {
    feeds: ['wind', 'mag'],
    monthly: true,
    files: (src, ym) => [{ url: omni.urlFor(ym) }],
    normalize([text], src, job) {
      return {
        rows: omni.omniRows(text, job.from, job.to),
        prov: {
          source: 'omni_hro',
          product: 'HRO 1-minute (monthly_1min)',
          satellite: 'OMNI (ACE, Wind, IMP 8, Geotail as available)',
          instrument: 'solar wind plasma and magnetometers, time-shifted',
          convention: 'time-shifted to the bow shock nose; bt is the average field magnitude',
          shifted_to: 'bow shock',
          license: 'NASA open data; acknowledge NASA/GSFC SPDF OMNIWeb and cite King & Papitashvili (2005)',
        },
      };
    },
  },
  /** GOES-R days prepared on a developer machine (seed/MANIFEST.json); no network. */
  seed: { feeds: null, monthly: false, files: () => [], local: true },
};

/** The curated storms and the request list, from this directory unless given. */
export function loadLibrary(dir = HERE) {
  const storms = JSON.parse(fs.readFileSync(path.join(dir, 'storms.json'), 'utf8'));
  const requests = JSON.parse(fs.readFileSync(path.join(dir, 'requests.json'), 'utf8'));
  return { storms: storms.storms, requests: requests.requests };
}

/** The jobs of a request list, in order: [{ key, storm, importer, src, feeds, ym, from, to }]. */
export function planJobs(requests, storms) {
  const jobs = [];
  for (const req of requests) {
    const st = storms.find((s) => s.id === req.storm);
    if (!st) throw new Error(`requests.json names storm ${req.storm}, which storms.json does not hold`);
    for (const src of req.sources) {
      const imp = IMPORTERS[src.importer];
      if (!imp) throw new Error(`unknown importer ${src.importer}`);
      const feeds = src.feeds || imp.feeds;
      for (const f of feeds) feedOf(f);
      const spans = imp.monthly ? monthsOf(st.from, st.to) : [{ ym: null, from: st.from, to: st.to }];
      for (const s of spans)
        jobs.push({
          key: [st.id, src.importer, feeds.join('+'), s.ym].filter(Boolean).join(':'),
          storm: st.id,
          importer: src.importer,
          src,
          feeds,
          ym: s.ym,
          from: s.from,
          to: s.to,
        });
    }
  }
  return jobs;
}

/** Fetch a text file with the job's User-Agent, time limit and size limit; its bytes and sha256. */
export async function fetchText(url, { timeoutMs = FETCH_MS } = {}) {
  const res = await fetch(url, {
    headers: { 'User-Agent': UA },
    signal: AbortSignal.timeout(timeoutMs),
    redirect: 'error',
  });
  if (!res.ok) {
    const e = new Error(`HTTP ${res.status} for ${url}`);
    e.status = res.status;
    throw e;
  }
  const len = +res.headers.get('content-length') || 0;
  if (len > MAX_BYTES) throw new Error(`${url}: ${len} bytes exceeds the limit`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > MAX_BYTES) throw new Error(`${url}: response exceeds the limit`);
  return { text: buf.toString('utf8'), bytes: buf.length, sha256: sha256(buf) };
}

/** Read upstream files from a directory by their upstream names, for tests and offline runs. */
export function fixtureFetcher(dir) {
  return async (url) => {
    const file = path.join(dir, path.basename(new URL(url).pathname));
    let buf;
    try {
      buf = fs.readFileSync(file);
    } catch (e) {
      if (e.code !== 'ENOENT') throw e;
      const err = new Error(`HTTP 404 for ${url}`);
      err.status = 404;
      throw err;
    }
    return { text: buf.toString('utf8'), bytes: buf.length, sha256: sha256(buf) };
  };
}

const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');
const dayExists = (out, feed, day) => fs.existsSync(dayFile(out, feed, day));

/** Sort by time and keep one row per time (the last). */
function byTime(rows) {
  const m = new Map();
  for (const r of rows) m.set(r[0], r);
  return [...m.values()].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
}

/**
 * Write the rows of the days in `days` that do not exist yet, one file each by rename; returns
 * { 'YYYY-MM-DD': rows written }. A day with no rows is not written.
 */
export function writeDays(out, feedId, rows, days) {
  const want = new Set(days);
  const byDay = new Map();
  for (const r of byTime(rows)) {
    const d = r[0].slice(0, 10);
    if (!want.has(d)) continue;
    if (!byDay.has(d)) byDay.set(d, []);
    byDay.get(d).push(JSON.stringify(r));
  }
  const written = {};
  for (const [d, lines] of byDay) {
    if (dayExists(out, feedId, d)) continue;
    writeAtomic(dayFile(out, feedId, d), lines.join('\n') + '\n');
    written[d] = lines.length;
  }
  return written;
}

/** Contiguous runs of days: [['2003-10-19', '2003-10-31'], ...]. */
export function runsOf(days) {
  const out = [];
  for (const d of [...days].sort()) {
    const last = out[out.length - 1];
    if (last && isoDay(dayMs(last[1]) + 86400e3) === d) last[1] = d;
    else out.push([d, d]);
  }
  return out;
}

/** Add ranges to archive/<feed>/provenance.json, replacing any of the same job and span. */
export function addProvenance(out, feedId, ranges) {
  const file = path.join(out, 'archive', feedId, 'provenance.json');
  const doc = readJSON(file, null);
  const list = (doc && Array.isArray(doc.ranges) && doc.ranges) || [];
  const keyOf = (r) => `${r.job}|${r.from}|${r.to}`;
  const fresh = new Set(ranges.map(keyOf));
  const next = [...list.filter((r) => !fresh.has(keyOf(r))), ...ranges].sort((a, b) =>
    a.from < b.from ? -1 : a.from > b.from ? 1 : 0,
  );
  writeAtomic(file, JSON.stringify({ v: 1, feed: feedId, ranges: next }, null, 1));
}

/** The seed's manifest, or null when there is none. */
export function readManifest(seedDir) {
  return readJSON(path.join(seedDir, 'MANIFEST.json'), null);
}

/** One seed job: install the manifest's days of this storm, each checked against its sha256. */
function seedJob(job, { out, seedDir }) {
  const man = readManifest(seedDir);
  if (!man || man.v !== 1) throw new Error('seed/MANIFEST.json missing or not version 1');
  const files = man.files.filter((f) => f.storm === job.storm);
  if (!files.length) throw new Error(`the seed holds no days of ${job.storm}`);
  const written = {};
  const ranges = {};
  for (const f of files) {
    if (!job.feeds.includes(f.feed)) continue;
    if (dayExists(out, f.feed, f.day)) continue;
    const gz = fs.readFileSync(path.join(seedDir, f.path));
    if (sha256(gz) !== f.sha256) throw new Error(`seed ${f.path} does not match its sha256 in MANIFEST.json`);
    const text = gunzipSync(gz).toString('utf8');
    const rows = text
      .split('\n')
      .filter((l) => l.trim())
      .map((l) => JSON.parse(l));
    checkRows(feedOf(f.feed), rows);
    const w = writeDays(out, f.feed, rows, [f.day]);
    if (!w[f.day]) continue;
    (written[f.feed] ||= {})[f.day] = w[f.day];
    (ranges[f.feed] ||= []).push(f);
  }
  const prov = {};
  for (const [feed, list] of Object.entries(ranges)) {
    const p = man.provenance[feed] || {};
    prov[feed] = runsOf(list.map((f) => f.day)).map(([from, to]) => ({
      from,
      to,
      job: job.key,
      storm: job.storm,
      ...p,
      files: list
        .filter((f) => f.day >= from && f.day <= to)
        .map((f) => ({ seed: f.path, sha256: f.sha256, upstream: f.upstream })),
      generator: man.generator,
      version: man.version,
      importer: 'seed',
    }));
  }
  return { written, prov };
}

/** One network job: fetch, normalize, check, write the missing days. */
async function fetchJob(job, { out, getText, deadline }) {
  const imp = IMPORTERS[job.importer];
  const days = daysBetween(job.from, job.to);
  // Nothing to fetch when every day of every feed is already there.
  if (job.feeds.every((f) => days.every((d) => dayExists(out, f, d))))
    return { written: {}, prov: {}, skipped: true };
  const texts = [];
  const files = [];
  // Held for this job only: a file fetched once per job even if two specs name it.
  const cache = new Map();
  for (const spec of imp.files(job.src, job.ym)) {
    let got = cache.get(spec.url);
    if (!got) {
      try {
        got = await getText(spec.url, {
          timeoutMs: Math.max(10e3, Math.min(FETCH_MS, deadline - Date.now())),
        });
      } catch (e) {
        if (spec.optional && e.status === 404) {
          texts.push(null);
          continue;
        }
        throw e;
      }
      cache.set(spec.url, got);
    }
    texts.push(got.text);
    files.push({ url: spec.url, bytes: got.bytes, sha256: got.sha256 });
  }
  const { rows, prov } = imp.normalize(texts, job.src, job);
  const fetched = new Date().toISOString().slice(0, 19) + 'Z';
  const written = {};
  const ranges = {};
  for (const feedId of job.feeds) {
    const r = rows[feedId] || [];
    checkRows(feedOf(feedId), r);
    const w = writeDays(out, feedId, r, days);
    if (!Object.keys(w).length) continue;
    written[feedId] = w;
    ranges[feedId] = runsOf(Object.keys(w)).map(([from, to]) => ({
      from,
      to,
      job: job.key,
      storm: job.storm,
      shifted_to: null,
      derived: null,
      ...prov,
      url: files[0].url,
      sha256: files[0].sha256,
      files,
      fetched,
      importer: job.importer,
      version: importerVersion(job.importer),
    }));
  }
  return { written, prov: ranges };
}

const importerVersion = (id) =>
  id.startsWith('ncei_')
    ? sem.VERSION
    : id === 'gfz_kp'
      ? gfz.VERSION
      : id === 'omni_1min'
        ? omni.VERSION
        : 1;

/**
 * Work through the library's jobs until the budget is spent. ctx: { out, now, touched, log }.
 * Options for tests and the backfill tool: getText (fetcher), budgetMs (Infinity for no limit),
 * library ({ storms, requests }), seedDir, only (a storm id), networkJobs (default NETWORK_JOBS
 * on the network, unlimited with a test fetcher or no budget), rssLimit (default RSS_LIMIT on the
 * network, likewise).
 * Returns { done: [keys], failed: [{ key, error }], pending: n, written: { feed: { day: n } } }.
 */
export async function runLibrary(ctx, opts = {}) {
  const { out, now = Date.now(), touched = {} } = ctx;
  const log = ctx.log || (() => {});
  // An offline run (run.mjs --fixtures) never reaches the network: it reads <fixtures>/library/
  // when the fixture set has one, and otherwise leaves the library alone.
  let offline = null;
  if (ctx.fixtures && !opts.getText) {
    const dir = path.join(ctx.fixtures, 'library');
    if (!fs.existsSync(dir)) return { done: [], failed: [], pending: 0, written: {}, skipped: 'offline' };
    offline = fixtureFetcher(dir);
  }
  const {
    getText = offline || fetchText,
    budgetMs = BUDGET_MS,
    library = loadLibrary(),
    seedDir = path.join(HERE, 'seed'),
    only = null,
  } = opts;
  // The limits are for the job on the network; a test fetcher or the backfill tool runs free.
  const live = getText === fetchText && budgetMs !== Infinity;
  const networkJobs = opts.networkJobs ?? (live ? NETWORK_JOBS : Infinity);
  const rssLimit = opts.rssLimit ?? (live ? RSS_LIMIT : Infinity);
  const stateFile = path.join(out, 'library', 'state.json');
  const state = readJSON(stateFile, null) || { v: 1, jobs: {} };
  const jobs = planJobs(library.requests, library.storms).filter((j) => !only || j.storm === only);
  const t0 = Date.now();
  const deadline = t0 + budgetMs;
  const result = { done: [], failed: [], pending: 0, written: {} };
  let attempted = 0;
  let network = 0;
  const saveState = () => writeAtomic(stateFile, JSON.stringify(state, null, 1));

  for (const job of jobs) {
    const st = state.jobs[job.key] || {};
    if (st.done) continue;
    if (st.next && Date.parse(st.next) > now && budgetMs !== Infinity) {
      result.pending++;
      continue;
    }
    // At least one job a run, then only while the budget lasts.
    if (attempted && Date.now() >= deadline) {
      result.pending++;
      continue;
    }
    const local = IMPORTERS[job.importer].local;
    if (!local && (network >= networkJobs || process.memoryUsage().rss > rssLimit)) {
      result.pending++;
      continue;
    }
    attempted++;
    if (!local) network++;
    try {
      const r = local ? seedJob(job, { out, seedDir }) : await fetchJob(job, { out, getText, deadline });
      // A job that found every day present fetched nothing, so it does not use up the run's one.
      if (r.skipped && !local) network--;
      for (const [feed, ranges] of Object.entries(r.prov)) addProvenance(out, feed, ranges);
      let rows = 0;
      const days = {};
      for (const [feed, w] of Object.entries(r.written)) {
        const t = (touched[feed] ||= {});
        for (const [d, n] of Object.entries(w)) {
          t[d] = (t[d] || 0) + n;
          rows += n;
        }
        days[feed] = Object.keys(w).length;
        Object.assign((result.written[feed] ||= {}), w);
      }
      state.jobs[job.key] = { done: new Date(now).toISOString().slice(0, 19) + 'Z', days, rows };
      if (r.skipped) state.jobs[job.key].skipped = 'every day already present';
      result.done.push(job.key);
      log(`library: ${job.key}: ${rows} rows`);
    } catch (e) {
      const tries = (st.tries || 0) + 1;
      const wait = Math.min(RETRY_MAX_MS, RETRY_MIN_MS * 2 ** (tries - 1));
      state.jobs[job.key] = {
        tries,
        error: String((e && e.message) || e).slice(0, 300),
        failed: new Date(now).toISOString().slice(0, 19) + 'Z',
        next: new Date(now + wait).toISOString().slice(0, 19) + 'Z',
      };
      result.failed.push({ key: job.key, error: state.jobs[job.key].error, tries });
      result.pending++;
      log(`library: ${job.key}: ${state.jobs[job.key].error}`);
    }
    // Saved after each job, so a run killed in the next one keeps what this one did.
    saveState();
  }
  state.updated = new Date(now).toISOString().slice(0, 19) + 'Z';
  state.jobs_total = jobs.length;
  state.jobs_done = jobs.filter((j) => state.jobs[j.key] && state.jobs[j.key].done).length;
  saveState();
  result.ms = Date.now() - t0;
  // Every job stuck, not only those tried this run: one waiting out its backoff is still failing.
  const stuck = jobs
    .map((j) => [j.key, state.jobs[j.key]])
    .filter(([, st]) => st && !st.done && st.tries >= ALERT_TRIES);
  if (stuck.length) throw new Error(stuck.map(([key, st]) => `${key}: ${st.error}`).join('; '));
  return result;
}
