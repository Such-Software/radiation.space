#!/usr/bin/env node
/**
 * Dose now: the site's own model run on the measured conditions, on the server, as a post step.
 *
 *   node services/ingest/derive.mjs --out DIR
 *
 * runs the step once over the feed documents already in DIR/latest (an operator's check; the
 * five-minute job runs it from post.mjs once the step is enabled there).
 *
 * This file is the harness: when to evaluate, what to remember, what to write. The physics, which
 * measured value becomes which model input and what dose each place gets, is physics.mjs (inputsAt
 * of apps/shared/inputs/ and the dose of model/src/targets.js); it plugs in as one object:
 *
 *   physics = {
 *     files     repository paths whose content decides the numbers (model code, tables, input
 *               policy); their hash is the model revision `rev`
 *     inputsAt(snapshot, ctx) -> inputs
 *               the model inputs, JSON: per input its value, whether it is measured, and a basis
 *               string the page prints as it is
 *     keyOf(inputs) -> the part of inputs that decides the numbers and flags (default: all of
 *               inputs); it must cover everything doseNow reads, and an input's display-only
 *               members, such as the time of the wind it notes, stay out of it
 *     doseNow(inputs, ctx) -> { places: { [id]: {...} }, flags: [code, ...] }
 *     compact(doc) -> the summary's entry beyond t, valid_until, rev and flags (optional)
 *     fields    names of the history columns that row() returns
 *     row(doc) -> those values, appended after [t, rev]
 *     carry(doc, carried, now) -> { places, flags, carry } (optional): what one run hands the
 *               next, such as the dose since a solar particle event began. It runs every run, memo
 *               hit or not, after the evaluation; `carried` is what it returned last run (null at
 *               first), stored in derived/state.json
 *     meta      static members of derived.json (optional), such as the registry text it carries;
 *               the harness's own members win
 *   }
 *   ctx: { now, archive: { rows(feed, fromMs, toMs) } }, the archive for what the latest windows do
 *        not hold (the 24 hours before a proton event's start)
 *
 * What the harness guarantees (docs/architecture/live-data.md, "Dose now"):
 *
 * - One evaluation per change of inputs. The memo key is a hash of `rev` and keyOf(inputs). A run
 *   whose key is unchanged re-stamps t and valid_until on the stored result and skips the model.
 *   Kp changes every 3 hours, so quiet runs are memo hits; an ISS-class place costs 0.1 to 0.5 s.
 * - Honest age. latest/derived.json says when the model last ran (`computed`) and is valid for
 *   VALID_MIN after the run that wrote it; a job that stops lets it expire like a feed.
 * - A history row per change of inputs and at least every HEARTBEAT_MS, not every run:
 *   derived/YYYY/YYYY-MM-DD.ndjson, rows of [t, rev, ...physics.row(doc)].
 * - Failure stays local: post.mjs isolates the step; the previous derived.json and the summary
 *   entry stay until their valid_until.
 *
 * Files, under the live directory:
 *
 *   latest/derived.json            the present result, rewritten each run
 *   derived/state.json             the memo: rev, key, result, last history row, summary entry
 *   derived/YYYY/YYYY-MM-DD.ndjson history
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { FEEDS } from './feeds.mjs';
import { readDay, readJSON, writeAtomic } from './store.mjs';

export const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
/** Minutes a result stays valid after the run that wrote it: six missed runs, the fast feeds' staleMin. */
export const VALID_MIN = 30;
/** A history row at least this often while the inputs stay the same. */
export const HEARTBEAT_MS = 3600e3;
export const LATEST = 'latest/derived.json';
export const STATE = 'derived/state.json';

/** ISO UTC to the second: a result's times need no milliseconds. */
const iso = (ms) => new Date(Math.floor(ms / 1e3) * 1e3).toISOString().replace('.000Z', 'Z');
const isoDay = (ms) => new Date(ms).toISOString().slice(0, 10);

/**
 * The revision of the deployed code, for people reading a result: the first line of a REVISION
 * file at the repository root when a deploy writes one, else the git commit (with "+local" for a
 * changed tree, as the site build marks it), else "unknown". Read once per process and root: the
 * code does not change under a running job.
 */
const revisions = new Map();
export function revision(root = ROOT) {
  if (!revisions.has(root)) revisions.set(root, readRevision(root));
  return revisions.get(root);
}

function readRevision(root) {
  try {
    const line = fs.readFileSync(path.join(root, 'REVISION'), 'utf8').split('\n')[0].trim();
    if (line) return line.slice(0, 64);
  } catch {
    // No REVISION file: ask git.
  }
  try {
    const git = (...a) =>
      execFileSync('git', a, { cwd: root, stdio: ['ignore', 'pipe', 'ignore'], timeout: 5000 })
        .toString()
        .trim();
    const head = git('rev-parse', '--short=12', 'HEAD');
    return git('status', '--porcelain', '--untracked-files=no') ? `${head}+local` : head;
  } catch {
    return 'unknown';
  }
}

/** The model revision: a short sha256 over the files that decide the numbers, by path and content. */
export function revOf(files, root = ROOT) {
  if (!Array.isArray(files) || !files.length) throw new Error('physics lists no files for its revision');
  const h = crypto.createHash('sha256');
  for (const rel of [...new Set(files)].sort()) {
    h.update(rel).update('\0');
    h.update(fs.readFileSync(path.join(root, rel))).update('\0');
  }
  return 'r-' + h.digest('hex').slice(0, 12);
}

/** JSON with object keys sorted, so equal values give equal text whatever their key order. */
export function stable(v) {
  if (Array.isArray(v)) return `[${v.map(stable).join(',')}]`;
  if (v && typeof v === 'object')
    return `{${Object.keys(v)
      .filter((k) => v[k] !== undefined)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${stable(v[k])}`)
      .join(',')}}`;
  return JSON.stringify(v ?? null);
}

/** The memo key of a set of inputs under a model revision. */
export function memoKey(rev, used) {
  return crypto
    .createHash('sha256')
    .update(`${rev}\n${stable(used)}`)
    .digest('hex')
    .slice(0, 16);
}

/**
 * What the physics sees of this run: each feed document's fields, newest row, validity and rows
 * (the recent window, keepHours long), by feed id. Pure.
 */
export function snapshotOf(docs, now) {
  const feeds = {};
  for (const [id, d] of Object.entries(docs || {})) {
    if (!d || !Array.isArray(d.rows) || !Array.isArray(d.fields)) continue;
    feeds[id] = {
      fields: d.fields.map((f) => f.name),
      units: d.fields.map((f) => f.unit),
      newest: d.newest || null,
      valid_until: d.valid_until || null,
      rows: d.rows,
    };
  }
  return { t: iso(now), feeds };
}

/** Rows of a feed's day files between two times, inclusive, for what a window does not hold. */
export function archiveReader(out) {
  return {
    rows(feedId, fromMs, toMs) {
      if (!FEEDS.some((f) => f.id === feedId)) throw new Error(`no feed ${feedId}`);
      const rows = [];
      for (let d = Date.parse(isoDay(fromMs)); d <= toMs; d += 86400e3)
        for (const r of readDay(out, feedId, isoDay(d))) {
          const ms = Date.parse(r[0]);
          if (ms >= fromMs && ms <= toMs) rows.push(r);
        }
      return rows.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
    },
  };
}

function checkPhysics(p) {
  for (const k of ['inputsAt', 'doseNow', 'row'])
    if (typeof p[k] !== 'function') throw new Error(`physics has no ${k}()`);
  if (!Array.isArray(p.fields)) throw new Error('physics has no history fields');
}

function checkResult(res) {
  if (!res || typeof res.places !== 'object' || res.places === null || Array.isArray(res.places))
    throw new Error('doseNow returned no places');
  if (res.flags != null && !(Array.isArray(res.flags) && res.flags.every((f) => typeof f === 'string')))
    throw new Error('doseNow flags must be a list of codes');
  const bad = notJSON(res, 'result');
  if (bad) throw new Error(`doseNow returned ${bad}, which JSON cannot carry`);
}

/** The path of the first value JSON would change or drop (NaN, Infinity, undefined, a function), or null. */
export function notJSON(v, at = '') {
  if (v === null || typeof v === 'string' || typeof v === 'boolean') return null;
  if (typeof v === 'number') return Number.isFinite(v) ? null : `${v} at ${at}`;
  if (Array.isArray(v)) {
    for (let i = 0; i < v.length; i++) {
      const b = notJSON(v[i], `${at}[${i}]`);
      if (b) return b;
    }
    return null;
  }
  if (typeof v === 'object') {
    for (const [k, x] of Object.entries(v)) {
      const b = notJSON(x, `${at}.${k}`);
      if (b) return b;
    }
    return null;
  }
  return `${typeof v} at ${at}`;
}

/**
 * One evaluation, pure given the physics: the snapshot and the memo in, the derived document out.
 * memo is the previous run's state ({ rev, key, computed, places, flags }) or null.
 * Returns { doc, key, hit }.
 */
export function derive({ snapshot, now, revision: rv, rev, physics, memo, ctx }) {
  checkPhysics(physics);
  const inputs = physics.inputsAt(snapshot, ctx);
  const badInput = notJSON(inputs, 'inputs');
  if (badInput) throw new Error(`inputsAt returned ${badInput}, which JSON cannot carry`);
  const key = memoKey(rev, physics.keyOf ? physics.keyOf(inputs) : inputs);
  const hit = !!(memo && memo.rev === rev && memo.key === key && memo.places);
  let res;
  if (hit) res = { places: memo.places, flags: memo.flags || [] };
  else {
    res = physics.doseNow(inputs, ctx);
    checkResult(res);
  }
  const doc = {
    v: 1,
    generated: iso(now),
    t: iso(Math.floor(now / 60e3) * 60e3),
    valid_until: iso(now + VALID_MIN * 60e3),
    computed: hit ? memo.computed : iso(now),
    model: { rev, revision: rv || 'unknown' },
    inputs,
    places: res.places,
    flags: res.flags || [],
    history: { path: 'derived/YYYY/YYYY-MM-DD.ndjson', fields: ['t', 'rev', ...physics.fields] },
  };
  for (const [k, v] of Object.entries(physics.meta || {})) if (!(k in doc)) doc[k] = v;
  return { doc, key, hit };
}

/** The summary's `derived` entry: enough for the card's first paint. */
export function compactOf(doc, physics) {
  return {
    t: doc.t,
    valid_until: doc.valid_until,
    rev: doc.model.rev,
    ...(physics.compact ? physics.compact(doc) : {}),
    flags: doc.flags,
  };
}

/** The dose-now physics (physics.mjs), built once per process: it reads the tables once. */
let physicsOnce = null;
export async function loadPhysics() {
  physicsOnce ||= import('./physics.mjs').then((m) => m.createPhysics());
  return physicsOnce;
}

/**
 * One run of the model at `now`, after derive(): the event carry, and the history row if this run
 * writes one (a change of inputs, or HEARTBEAT_MS since the last row). The live step and the
 * history over the archive (history.mjs) both go through here, so a rebuilt day holds the rows the
 * live job would have written. memo: the previous run's state, as this returns it, or null.
 * Returns { doc, key, hit, row (or null), state } with state the next run's memo.
 */
export function runStep({ snapshot, now, revision: rv, rev, physics, memo, ctx }) {
  const { doc, key, hit } = derive({ snapshot, now, revision: rv, rev, physics, memo, ctx });
  let carried = null;
  if (physics.carry) {
    const c = physics.carry(doc, (memo && memo.carry) || null, now);
    doc.places = c.places;
    doc.flags = c.flags;
    carried = c.carry ?? null;
    checkResult(doc);
  }
  let lastRow = memo && memo.lastRow;
  let row = null;
  if (!memo || memo.key !== key || !lastRow || now - Date.parse(lastRow) >= HEARTBEAT_MS) {
    row = [doc.t, rev, ...physics.row(doc)];
    if (row.length !== physics.fields.length + 2) throw new Error('history row has the wrong width');
    const badRow = notJSON(row, 'row');
    if (badRow) throw new Error(`history row has ${badRow}`);
    lastRow = doc.t;
  }
  const state = {
    v: 1,
    rev,
    key,
    computed: doc.computed,
    places: doc.places,
    flags: doc.flags,
    lastRow,
    carry: carried,
  };
  return { doc, key, hit, row, state };
}

/** The history day file of a time: derived/YYYY/YYYY-MM-DD.ndjson under `out`. */
export const historyFile = (out, t) => path.join(out, 'derived', t.slice(0, 4), `${t.slice(0, 10)}.ndjson`);

/**
 * The post step. ctx: { out, now, docs, revision }. Options for tests and for the adapter:
 * physics (else loadPhysics()), rev (else revOf(physics.files)).
 * Returns { hit, key, rev, row: appended history row or null, compact }.
 */
export async function updateDerived(ctx, { physics, rev } = {}) {
  physics ||= await loadPhysics();
  checkPhysics(physics);
  rev ||= revOf(physics.files);
  const { out, now } = ctx;
  const stateFile = path.join(out, STATE);
  const prev = readJSON(stateFile, null);
  const memo = prev && prev.v === 1 ? prev : null;
  const { doc, key, hit, row, state } = runStep({
    snapshot: snapshotOf(ctx.docs, now),
    now,
    revision: ctx.revision,
    rev,
    physics,
    memo,
    ctx: { now, archive: archiveReader(out) },
  });
  if (row) {
    const file = historyFile(out, doc.t);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.appendFileSync(file, JSON.stringify(row) + '\n');
  }
  const compact = compactOf(doc, physics);
  writeAtomic(path.join(out, LATEST), JSON.stringify(doc));
  writeAtomic(stateFile, JSON.stringify({ ...state, compact }));
  return { hit, key, rev, row, compact };
}

/** The summary entry as last written, while it is valid; null otherwise. Never throws. */
export function derivedEntry(out, now) {
  const st = readJSON(path.join(out, STATE), null);
  const c = st && st.compact;
  return c && Date.parse(c.valid_until) > now ? c : null;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const i = process.argv.indexOf('--out');
  const out = i > 0 ? process.argv[i + 1] : null;
  if (!out) {
    console.error('usage: node services/ingest/derive.mjs --out DIR');
    process.exit(2);
  }
  const docs = {};
  for (const f of FEEDS) docs[f.id] = readJSON(path.join(out, 'latest', `${f.id}.json`), null);
  updateDerived({ out, now: Date.now(), docs, revision: revision() }).then(
    (r) =>
      console.log(`derive: ${r.hit ? 'memo hit' : 'evaluated'}, rev ${r.rev}${r.row ? ', history row' : ''}`),
    (e) => {
      console.error(`derive: ${e.message}`);
      process.exit(1);
    },
  );
}
