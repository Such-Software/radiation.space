#!/usr/bin/env node
/**
 * The frozen live data the visual harness and the card renderer serve at /live/, made by the
 * ingest job's own code from one snapshot of NOAA's upstream files, never written by hand.
 *
 *   node tools/visual/live-fixture.mjs --fetch DIR            save the upstream files into DIR
 *   node tools/visual/live-fixture.mjs --upstream DIR [--now ISO] [--work DIR]
 *
 * The second form runs services/ingest/run.mjs run() (the feeds, the archive index, the rollups,
 * the storm episodes, the summary with its sparklines) against the snapshot with a fixed clock,
 * and copies what the 3D view reads into
 *
 *   tools/visual/fixtures/live     the quiet record: one run at NOW, which archives the upstream
 *                                  windows (seven days for GOES, a day for the solar wind)
 *   tools/visual/fixtures/live-s1  only the files that differ from it in the S1 variant
 *
 * The S1 variant is synthetic, for the views of a solar radiation storm and of an outage: the
 * same snapshot with the >=10 MeV protons raised into an S1 event over the last nine hours (and
 * the other integral channels with it, on a power law), SWPC's S level set from that flux, and a
 * four-hour hole in the GOES feeds two days before NOW. The ingest runs over the last twelve hours
 * every ten minutes, as the timer would, so the storm episode and the outage are the real code's.
 * The harness lays live-s1 over live (tools/visual/browser.mjs liveDir).
 *
 * What is copied: latest/ (every feed's window, the summary, storms.json), archive/index.json, each
 * feed's per-year index, the rollups, the Kp day files (Kp has no rollups) and the dose history's
 * day files (derived/YYYY/). NOW defaults to
 * the newest upstream row rounded up to five minutes; views.mjs FIXTURE_NOW must equal it.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { FEEDS } from '../../services/ingest/feeds.mjs';
import { run } from '../../services/ingest/run.mjs';
import { repoRoot } from '../lib/files.mjs';

const ROOT = repoRoot(import.meta.url);
const OUT = path.join(ROOT, 'tools/visual/fixtures/live');
const OUT_S1 = path.join(ROOT, 'tools/visual/fixtures/live-s1');
const HOUR = 3600e3;
const UA = 'radiation.space fixture tool (+https://radiation.space/)';

const args = process.argv.slice(2);
const arg = (k) => {
  const i = args.indexOf(k);
  return i >= 0 ? args[i + 1] : null;
};

/** Every upstream file a run can ask for, by name, with the hours its window holds. */
const WINDOWS = FEEDS.flatMap((f) => f.windows.map(([h, url]) => ({ feed: f.id, hours: h, url })));
const largest = (feed) =>
  WINDOWS.filter((w) => w.feed === feed).reduce((a, w) => (w.hours > a.hours ? w : a));
const base = (url) => path.basename(new URL(url).pathname);

/** The time of an upstream record, ms, or NaN. */
function timeOf(r) {
  const s = r && (r.time_tag || r.issue_datetime);
  if (typeof s !== 'string') return NaN;
  let v = s.trim().replace(' ', 'T');
  if (!/[zZ]|[+-]\d\d:?\d\d$/.test(v)) v += 'Z';
  return Date.parse(v);
}

async function fetchAll(dir) {
  fs.mkdirSync(dir, { recursive: true });
  for (const f of FEEDS) {
    const w = largest(f.id);
    const res = await fetch(w.url, { headers: { 'User-Agent': UA, Accept: 'application/json' } });
    if (!res.ok) throw new Error(`${w.url}: HTTP ${res.status}`);
    fs.writeFileSync(path.join(dir, base(w.url)), await res.text());
    console.log(`fixture: ${f.id} <- ${w.url}`);
  }
}

/** The snapshot's newest record time, rounded up to five minutes. */
function snapshotNow(up) {
  let newest = 0;
  for (const f of FEEDS) {
    if (f.id === 'alerts' || f.id === 'scales') continue;
    const doc = up[f.id];
    if (Array.isArray(doc)) for (const r of doc) if (timeOf(r) > newest) newest = timeOf(r);
  }
  return Math.ceil(newest / 300e3) * 300e3;
}

/** ≥10 MeV flux of the synthetic S1 event at t, pfu: a rise over five hours, a slow decay. */
export function s1Flux(t, onset, quiet) {
  if (t < onset) return quiet;
  const h = (t - onset) / HOUR;
  const peak = 41;
  const rise = h < 5 ? ((peak - quiet) * (1 - Math.exp(-h / 1.4))) / (1 - Math.exp(-5 / 1.4)) : null;
  return rise != null ? quiet + rise : quiet + (peak - quiet) * Math.exp(-(h - 5) / 6.5);
}
/** SWPC's S level for a ≥10 MeV flux [ref:swpc_scales]. */
const sOf = (pfu) => (pfu >= 1e5 ? 5 : pfu >= 1e4 ? 4 : pfu >= 1e3 ? 3 : pfu >= 100 ? 2 : pfu >= 10 ? 1 : 0);

/** The upstream files a run at T reads: each window cut to its hours before T, edits applied. */
function writeRun(dir, up, T, variant) {
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const NOW = variant && variant.now;
  for (const w of WINDOWS) {
    let doc = up[w.feed];
    if (Array.isArray(doc)) {
      const lo = T - w.hours * HOUR;
      doc = doc.filter((r) => {
        const t = timeOf(r);
        if (!(t <= T && t > lo)) return false;
        // the outage: no GOES record for four hours, two days before NOW
        if (variant && ['protons', 'dprotons', 'electrons', 'xrays'].includes(w.feed))
          return !(t >= NOW - 54 * HOUR && t < NOW - 50 * HOUR);
        return true;
      });
      if (variant && w.feed === 'protons') doc = doc.map((r) => s1Record(r, variant));
    } else if (w.feed === 'scales' && doc) {
      // the current levels, stamped at T; S from the variant's flux
      const d = new Date(T).toISOString();
      const cur = { ...doc['0'], DateStamp: d.slice(0, 10), TimeStamp: d.slice(11, 19) };
      if (variant) cur.S = { ...cur.S, Scale: String(sOf(s1Flux(T, variant.onset, variant.quiet))) };
      doc = { ...doc, 0: cur };
    }
    fs.writeFileSync(path.join(dir, base(w.url)), JSON.stringify(doc));
  }
}

/** A proton record with the S1 event in it: ≥10 MeV from s1Flux, the others on an E^-2 integral power law. */
function s1Record(r, variant) {
  const t = timeOf(r);
  if (!(t >= variant.onset)) return r;
  const m = String(r.energy || '').match(/(\d+)/);
  if (!m) return r;
  const E = +m[1];
  const add = s1Flux(t, variant.onset, variant.quiet) - variant.quiet;
  return { ...r, flux: (+r.flux || 0) + add * (E / 10) ** -2 };
}

/** Copy what the 3D view reads from a live directory into `to`. */
function collect(from, to) {
  const files = [];
  const walk = (rel) => {
    const abs = path.join(from, rel);
    for (const name of fs.readdirSync(abs)) {
      const r = path.join(rel, name);
      if (fs.statSync(path.join(from, r)).isDirectory()) walk(r);
      else files.push(r);
    }
  };
  walk('');
  // the archives of feeds the 3D view does not chart (the differential protons and electrons feed
  // the server's dose step; the 1-minute Kp estimate is not shown) stay out
  const unread = /^archive\/(dprotons|electrons|kp1m)\//;
  const keep = (r) =>
    r.startsWith('latest/') ||
    r === 'archive/index.json' ||
    (/^archive\/[a-z0-9]+\/\d{4}\/index\.json$/.test(r) && !unread.test(r)) ||
    (/^archive\/[a-z0-9]+\/rollup\//.test(r) && !unread.test(r)) ||
    /^archive\/kp\/\d{4}\/[\d-]+\.ndjson$/.test(r) ||
    // the server's dose history, which a replay's card and drawer read
    /^derived\/\d{4}\/[\d-]+\.ndjson$/.test(r);
  fs.rmSync(to, { recursive: true, force: true });
  for (const r of files.filter(keep)) {
    fs.mkdirSync(path.dirname(path.join(to, r)), { recursive: true });
    fs.copyFileSync(path.join(from, r), path.join(to, r));
  }
  return files.filter(keep);
}

async function main() {
  if (arg('--fetch')) return fetchAll(path.resolve(arg('--fetch')));
  const upDir = arg('--upstream');
  if (!upDir) throw new Error('--upstream DIR (made by --fetch) is required');
  const up = {};
  for (const f of FEEDS) {
    const file = path.join(upDir, base(largest(f.id).url));
    up[f.id] = JSON.parse(fs.readFileSync(file, 'utf8'));
  }
  const NOW = arg('--now') ? Date.parse(arg('--now')) : snapshotNow(up);
  const work = path.resolve(arg('--work') || fs.mkdtempSync(path.join(os.tmpdir(), 'rs-fixture-')));
  const quiet = { live: path.join(work, 'quiet'), up: path.join(work, 'up-quiet') };
  const s1 = { live: path.join(work, 's1'), up: path.join(work, 'up-s1') };
  for (const d of [quiet.live, s1.live]) fs.rmSync(d, { recursive: true, force: true });
  const log = console.log;
  const err = console.error;
  // the job's own log lines, and the 1-minute Kp's "no usable rows" before its six-hour window
  // reaches the run's time, are not this tool's output
  const quietly = async (fn) => {
    console.log = console.error = () => {};
    try {
      return await fn();
    } finally {
      console.log = log;
      console.error = err;
    }
  };

  // the quiet record: one run at NOW
  writeRun(quiet.up, up, NOW, null);
  await quietly(() => run({ out: quiet.live, fixtures: quiet.up, now: NOW }));

  // the S1 variant: the timer's runs over the last twelve hours
  const pro = up.protons.filter((r) => /^>=10 MeV$/.test(r.energy) && timeOf(r) < NOW - 9 * HOUR);
  const quietFlux = pro.length ? +pro[pro.length - 1].flux : 0.3;
  const variant = { now: NOW, onset: NOW - 9 * HOUR, quiet: quietFlux };
  for (let T = NOW - 12 * HOUR; T <= NOW; T += 10 * 60e3) {
    writeRun(s1.up, up, T, variant);
    await quietly(() => run({ out: s1.live, fixtures: s1.up, now: T }));
  }

  const a = collect(quiet.live, OUT);
  const tmp = path.join(work, 's1-all');
  const b = collect(s1.live, tmp);
  // live-s1 holds the files whose content differs from the quiet record, and those it adds
  fs.rmSync(OUT_S1, { recursive: true, force: true });
  let n = 0;
  for (const r of b) {
    const mine = fs.readFileSync(path.join(tmp, r));
    const theirs = a.includes(r) ? fs.readFileSync(path.join(OUT, r)) : null;
    if (theirs && theirs.equals(mine)) continue;
    fs.mkdirSync(path.dirname(path.join(OUT_S1, r)), { recursive: true });
    fs.writeFileSync(path.join(OUT_S1, r), mine);
    n++;
  }
  const s1Doc = JSON.parse(fs.readFileSync(path.join(tmp, 'latest/storms.json'), 'utf8'));
  log(`fixture: NOW ${new Date(NOW).toISOString()} (set FIXTURE_NOW in tools/visual/views.mjs to it)`);
  log(
    `fixture: live ${a.length} files; live-s1 ${n} files over it; ${s1Doc.episodes.length} storm episode(s)`,
  );
  log(`fixture: work directory ${work}`);
}

main().catch((e) => {
  console.error(`fixture: ${e.message}`);
  process.exit(1);
});
