#!/usr/bin/env node
/**
 * Fetch every live feed once, record it, and publish the present state.
 *
 *   node services/ingest/run.mjs --out DIR [--notify URL] [--only a,b] [--fixtures DIR]
 *
 * --out       the live directory (store.mjs describes its layout)
 * --notify    such-hq's /api/notify; a feed past its stale limit raises an alert there, and
 *             the alert is resolved when the feed is fresh again. Omitted: no alerts.
 * --only      run these feeds only
 * --fixtures  read upstream files from DIR instead of the network: each file by its upstream name
 *             (noaa-planetary-k-index.json), else by its feed's id (kp.json), the naming of the
 *             recorded set in services/ingest/test/fixtures/. Every window of a feed then reads
 *             the same file, so `--fixtures services/ingest/test/fixtures` runs the whole job
 *             offline on the recorded upstream files.
 *
 * After the feeds, the post steps (post.mjs) update the archive index, the rollups, the storm
 * episodes and the dose now of derive.mjs; then the summary is written, with
 * 24-hour sparklines (spark.mjs) and what the steps add to it. status.json records the revision of
 * the code that ran (derive.mjs revision(): a REVISION file, else git).
 *
 * One feed or step failing never stops the others. The exit status is nonzero only when the live
 * directory itself cannot be written, the one failure no feed's staleness would reveal.
 */
import fs from 'node:fs';
import path from 'node:path';
import { FEEDS, pickWindow } from './feeds.mjs';
import { writeAtomic, readJSON, mergeWindow, unarchived, appendArchive, nextMark } from './store.mjs';
import { POST_STEPS, activeSteps, runPost, stepAlertAction } from './post.mjs';
import { spark } from './spark.mjs';
import { revision } from './derive.mjs';

const UA = 'radiation.space live ingest (+https://radiation.space/)';
const TIMEOUT_MS = 30e3;
const MAX_BYTES = 32 * 1024 * 1024;
const REALERT_MS = 3600e3;

function args(argv) {
  const o = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) throw new Error(`unexpected argument ${a}`);
    o[a.slice(2)] = argv[++i];
  }
  return o;
}

/** The fixture file standing for an upstream URL: its upstream name, else `<feed id>.json`. */
export function fixtureFile(dir, url, feedId) {
  const named = path.join(dir, path.basename(new URL(url).pathname));
  if (fs.existsSync(named) || !feedId) return named;
  return path.join(dir, `${feedId}.json`);
}

async function fetchUpstream(url, etag, fixtures, feedId) {
  if (fixtures) {
    const text = fs.readFileSync(fixtureFile(fixtures, url, feedId), 'utf8');
    return { status: 200, json: JSON.parse(text), etag: null };
  }
  const headers = { 'User-Agent': UA, Accept: 'application/json' };
  if (etag) headers['If-None-Match'] = etag;
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(TIMEOUT_MS), redirect: 'error' });
  if (res.status === 304) return { status: 304 };
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const len = +res.headers.get('content-length') || 0;
  if (len > MAX_BYTES) throw new Error(`response of ${len} bytes exceeds the limit`);
  const text = await res.text();
  if (text.length > MAX_BYTES) throw new Error('response exceeds the limit');
  return { status: 200, json: JSON.parse(text), etag: res.headers.get('etag') };
}

/** Rows must be [ISO time, ...values], values numbers, strings or null, as many as fields. */
export function checkRows(feed, rows) {
  if (!Array.isArray(rows)) throw new Error('normalizer did not return a list');
  for (const r of rows) {
    if (!Array.isArray(r) || r.length !== feed.fields.length + 1) throw new Error('row has the wrong width');
    if (typeof r[0] !== 'string' || !Number.isFinite(Date.parse(r[0])))
      throw new Error('row has no valid time');
    for (const v of r.slice(1))
      if (!(v === null || typeof v === 'string' || (typeof v === 'number' && Number.isFinite(v))))
        throw new Error('row has a value that is not a number, string or null');
  }
}

const newestOf = (rows) => rows.reduce((a, r) => (r[0] > a ? r[0] : a), '') || null;
const validUntil = (feed, newest) =>
  feed.staleMin > 0 && newest ? new Date(Date.parse(newest) + feed.staleMin * 60e3).toISOString() : null;

async function runFeed(feed, out, st, now, fixtures, touched) {
  const file = path.join(out, 'latest', `${feed.id}.json`);
  const prev = readJSON(file, null);
  const url = pickWindow(feed, st.mark ? Date.parse(st.mark.t) : null, now);
  st.attempted = new Date(now).toISOString();
  const up = await fetchUpstream(url, st.url === url ? st.etag : null, fixtures, feed.id);
  if (up.status === 304 && prev) {
    st.ok = st.attempted;
    st.error = null;
    return prev;
  }
  const json = up.status === 304 ? (await fetchUpstream(url, null, fixtures, feed.id)).json : up.json;
  const rows = feed.normalize(json);
  checkRows(feed, rows);
  if (!rows.length && feed.staleMin > 0) throw new Error('upstream returned no usable rows');
  const window = mergeWindow(feed, prev && prev.rows, rows, now);
  const fresh = unarchived(feed, rows, st.mark);
  Object.assign(touched, appendArchive(out, feed, fresh));
  st.mark = nextMark(feed, st.mark, fresh);
  const newest = newestOf(window);
  const doc = {
    v: 1,
    feed: feed.id,
    title: feed.title,
    source: feed.source,
    upstream: url,
    fetched: st.attempted,
    newest,
    valid_until: validUntil(feed, newest),
    fields: feed.fields,
    summary: feed.summary(window, json, now),
    rows: window,
  };
  writeAtomic(file, JSON.stringify(doc));
  Object.assign(st, { url, etag: up.etag || null, ok: st.attempted, error: null });
  return doc;
}

async function notify(hub, body) {
  try {
    const res = await fetch(hub, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'User-Agent': UA },
      body: JSON.stringify({ source: 'radiation-space-live', ...body }),
      signal: AbortSignal.timeout(15e3),
    });
    if (!res.ok) console.error(`notify: HTTP ${res.status} for ${body.key}`);
    return res.ok;
  } catch (e) {
    console.error(`notify: ${e.message} for ${body.key}`);
    return false;
  }
}

/** Fire when a feed passes its stale limit (again each hour while it stays there); resolve once. */
export function alertAction(feed, st, newest, now) {
  if (!(feed.staleMin > 0)) return null;
  const stale = !newest || now - Date.parse(newest) > feed.staleMin * 60e3;
  if (stale && (!st.alerting || now - Date.parse(st.alerting) >= REALERT_MS)) return 'fire';
  if (!stale && st.alerting) return 'resolve';
  return null;
}

/** Send or resolve an alert as alertAction or stepAlertAction decided; st.alerting records it. */
async function sendAlert(hub, st, act, now, { key, title, body }) {
  if (act === 'fire') {
    if (await notify(hub, { key, level: 'warn', title, body })) st.alerting = new Date(now).toISOString();
  } else if (act === 'resolve' && (await notify(hub, { key, resolve: true, title: '' }))) delete st.alerting;
}

export async function run({ out, notify: hub, only, fixtures, now = Date.now(), steps = POST_STEPS }) {
  if (!out) throw new Error('--out is required');
  fs.mkdirSync(path.join(out, 'latest'), { recursive: true });
  const statusFile = path.join(out, 'status.json');
  const status = readJSON(statusFile, { v: 1, feeds: {} });
  status.steps ||= {};
  const want = only ? new Set(only.split(',')) : null;
  const docs = {};
  const touched = {};
  for (const feed of FEEDS) {
    const st = (status.feeds[feed.id] ||= {});
    if (want && !want.has(feed.id)) {
      docs[feed.id] = readJSON(path.join(out, 'latest', `${feed.id}.json`), null);
      continue;
    }
    try {
      docs[feed.id] = await runFeed(feed, out, st, now, fixtures, (touched[feed.id] = {}));
    } catch (e) {
      st.error = String(e.message || e).slice(0, 300);
      console.error(`${feed.id}: ${st.error}`);
      docs[feed.id] = readJSON(path.join(out, 'latest', `${feed.id}.json`), null);
    }
    const newest = docs[feed.id] && docs[feed.id].newest;
    const act = hub ? alertAction(feed, st, newest, now) : null;
    const age = newest ? `${Math.round((now - Date.parse(newest)) / 60e3)} min old` : 'no data';
    await sendAlert(hub, st, act, now, {
      key: `radiation-space:live:${feed.id}`,
      title: `radiation.space live feed stale: ${feed.title}`,
      body:
        `newest row ${newest || 'none'} (${age}, limit ${feed.staleMin} min)` +
        (st.error ? `\nlast error: ${st.error}` : ''),
    });
  }

  status.revision = revision();
  const ctx = { out, now, touched, docs, revision: status.revision };
  await runPost(ctx, status.steps, steps);
  for (const step of steps) {
    const st = status.steps[step.id];
    if (!st) continue;
    // A step switched off while it was failing has its alert resolved, not left open.
    const act =
      step.enabled === false ? (st.alerting ? 'resolve' : null) : stepAlertAction(st, now, REALERT_MS);
    await sendAlert(hub, st, hub ? act : null, now, {
      key: `radiation-space:live:${step.id}`,
      title: `radiation.space live step failing: ${step.title || step.id}`,
      body: `last error: ${st.error}`,
    });
  }

  const summary = { v: 1, generated: new Date(now).toISOString(), feeds: {} };
  for (const feed of FEEDS) {
    const d = docs[feed.id];
    summary.feeds[feed.id] = d
      ? {
          title: d.title,
          source: d.source,
          newest: d.newest,
          valid_until: validUntil(feed, d.newest),
          ...(d.summary || {}),
        }
      : { title: feed.title, source: feed.source, newest: null, valid_until: null };
  }
  summary.spark = spark(docs, now);
  for (const step of activeSteps(steps)) {
    if (!step.summary) continue;
    try {
      Object.assign(summary, step.summary(ctx));
    } catch (e) {
      console.error(`${step.id} summary: ${e.message}`);
    }
  }
  writeAtomic(path.join(out, 'latest', 'summary.json'), JSON.stringify(summary));
  status.updated = summary.generated;
  writeAtomic(statusFile, JSON.stringify(status, null, 1));
  return { summary, status };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const o = args(process.argv.slice(2));
  run({
    out: o.out,
    notify: o.notify || process.env.LIVE_NOTIFY_URL,
    only: o.only,
    fixtures: o.fixtures,
  }).then(
    ({ status }) => {
      const bad = Object.entries(status.feeds).filter(([, s]) => s.error);
      const ran = activeSteps().map((s) => s.id);
      const badSteps = Object.entries(status.steps).filter(([k, s]) => ran.includes(k) && s.error);
      console.log(
        `live: ${FEEDS.length - bad.length}/${FEEDS.length} feeds ok` +
          bad.map(([k, s]) => `; ${k}: ${s.error}`).join('') +
          `, ${ran.length - badSteps.length}/${ran.length} steps ok` +
          badSteps.map(([k, s]) => `; ${k}: ${s.error}`).join(''),
      );
    },
    (e) => {
      console.error(`live: ${e.message}`);
      process.exit(1);
    },
  );
}
