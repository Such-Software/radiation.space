/**
 * The server's dose now at a past moment, for replay: the derived history the live job writes
 * (services/ingest/derive.mjs and history.mjs; docs/architecture/live-data.md, "Dose now" and
 * "Dose-now history"), one file a day at `live/derived/YYYY/YYYY-MM-DD.ndjson`, over our own record
 * and the storm library alike.
 *
 * `entryOf` turns a row into the shape of the summary's compact `derived` entry (now/derived.js),
 * so the Now card, Details and the drawer read a replayed moment with the code they use live:
 *
 *   { t, valid_until, rev, iss: [mGy_day, mSv_day, sep_uSv_h, sep_event_mSv, mSv_range], deep,
 *     inputs: { phi: [value, src, null], kp: [value, src, null], sep: null | { since, band | table,
 *     tail }, solar }, flags }
 *
 * The rows carry no range, so the likely range of the steady dose is computed here from the same
 * factors and rounding the server uses (data/models.json `dose_now`, services/ingest/physics.mjs).
 * A row describes the time up to the next row, and at most GAP_MAX_MS: the job writes a row at
 * least hourly and whenever an input changes (history.mjs GAP_MAX_MS).
 */
import MODELS from '../../../../data/models.json' with { type: 'json' };
import { CONVENTIONS } from '../../../shared/inputs/conventions.js';

/** The history's columns, as latest/derived.json declares them under `history.fields`. */
export const HISTORY_FIELDS = Object.freeze([
  't',
  'rev',
  'phi',
  'phi_src',
  'kp',
  'kp_src',
  'sep_on',
  'J0',
  'g1',
  'g2',
  'R0',
  'tail',
  'iss_mGy',
  'iss_mSv',
  'iss_sep_uSv_h',
  'iss_event_mSv',
  'deep_mGy',
  'deep_mSv',
  'deep_sep_uSv_h',
  'deep_event_mSv',
  'geo_mGy',
  'geo_mSv',
  'geo_sep_uSv_h',
  'geo_event_mSv',
  'flags',
  'sep_since',
  'sep_table',
]);

/** How long a row holds without a newer one: the job's hourly heartbeat plus 15 minutes. */
export const GAP_MAX_MS = 75 * 60e3;
const DAY = 86400e3;
const isoDay = (ms) => new Date(ms).toISOString().slice(0, 10);
const iso = (ms) => new Date(ms).toISOString().replace('.000Z', 'Z');
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

const RANGE = MODELS.models.find((m) => m.id === 'dose_now').range;

/** Round to `d` significant digits, down (dir -1) or up (+1): services/ingest/physics.mjs sig(). */
function sig(x, d, dir) {
  if (!(x !== 0 && Number.isFinite(x))) return x === 0 ? 0 : x;
  const e = Math.floor(Math.log10(Math.abs(x))) - d + 1,
    f = Math.pow(10, -e),
    v = x * f,
    r = dir < 0 ? Math.floor(v + 1e-9) : Math.ceil(v - 1e-9);
  return e < 0 ? r / f : r * Math.pow(10, e);
}

/** The likely range [lo, hi] of a steady dose equivalent in mSv/day, as the server rounds it. */
export function rangeOf(mSv) {
  if (!(mSv > 0)) return null;
  const d = CONVENTIONS.doseRangeDigits;
  return [sig(mSv * RANGE.mSv[0], d, -1), sig(mSv * RANGE.mSv[1], d, 1)];
}

/** The evaluate() spectrum of a compact entry's `inputs.sep` ({ band } or { table }), or null. */
export function spectrumOf(sep) {
  if (!sep) return null;
  if (Array.isArray(sep.band) && sep.band.every(Number.isFinite)) return { kind: 'band', band: sep.band };
  if (Array.isArray(sep.table) && sep.table.length) return { kind: 'table', table: sep.table, tail: null };
  return null;
}

/**
 * A history row as a compact derived entry, valid until `until` (ms). Pure.
 * @param {Array} row
 * @param {number} until
 * @param {string[]} [fields]
 */
export function entryOf(row, until, fields = HISTORY_FIELDS) {
  const c = (name) => row[fields.indexOf(name)];
  const place = (id) => {
    const mSv = num(c(`${id}_mSv`));
    return [num(c(`${id}_mGy`)), mSv, num(c(`${id}_sep_uSv_h`)), num(c(`${id}_event_mSv`)), rangeOf(mSv)];
  };
  const band = ['J0', 'g1', 'g2', 'R0'].map((k) => num(c(k)));
  const on = c('sep_on') === 1;
  return {
    t: c('t'),
    valid_until: iso(until),
    rev: c('rev'),
    iss: place('iss'),
    deep: place('deep'),
    inputs: {
      phi: [num(c('phi')), c('phi_src'), null],
      kp: [num(c('kp')), c('kp_src'), null],
      sep: on
        ? {
            since: c('sep_since') || null,
            ...(band.every((x) => x !== null)
              ? { band }
              : Array.isArray(c('sep_table'))
                ? { table: c('sep_table') }
                : {}),
            tail: c('tail') ?? null,
          }
        : null,
      solar: CONVENTIONS.beltEpoch,
    },
    flags: typeof c('flags') === 'string' && c('flags') ? c('flags').split(' ') : [],
  };
}

/**
 * The entry at t from rows sorted by time ([t ISO, ...]): the newest row at or before t, valid until
 * the next row or GAP_MAX_MS, whichever comes first; null when none holds at t. Pure.
 */
export function entryAt(rows, t, fields = HISTORY_FIELDS) {
  let lo = 0,
    hi = rows.length - 1,
    k = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (Date.parse(rows[mid][0]) <= t) {
      k = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  if (k < 0) return null;
  const t0 = Date.parse(rows[k][0]);
  const next = k + 1 < rows.length ? Date.parse(rows[k + 1][0]) : Infinity;
  const until = Math.min(next, t0 + GAP_MAX_MS);
  return t < until ? entryOf(rows[k], until, fields) : null;
}

/**
 * The reader: at(t, onLoad) answers from memory, undefined while a day it needs is loading (then
 * onLoad() once it has landed), null when the server has no row for t. Past days are read once;
 * today's file is read again after five minutes, since the job appends to it. A missing day is
 * remembered as empty. With `fetch` null (the one-file offline copy) it answers null.
 */
export function createDoseHistory({
  base = 'live/',
  fetch: get = globalThis.fetch?.bind(globalThis),
  now = Date.now,
  keepDays = 8,
} = {}) {
  const days = new Map(); // day -> { rows, at } | { loading: Promise }

  async function load(day) {
    const today = day === isoDay(now());
    let rows = [];
    try {
      const res = await get(`${base}derived/${day.slice(0, 4)}/${day}.ndjson`, {
        cache: today ? 'no-cache' : 'default',
      });
      if (res.ok) {
        rows = (await res.text())
          .split('\n')
          .filter(Boolean)
          .map((l) => {
            try {
              return JSON.parse(l);
            } catch {
              return null;
            }
          })
          .filter(
            (r) => Array.isArray(r) && r.length === HISTORY_FIELDS.length && !Number.isNaN(Date.parse(r[0])),
          )
          .sort((a, b) => Date.parse(a[0]) - Date.parse(b[0]));
      }
    } catch {
      // offline or refused: an empty day, read again later like today's
    }
    days.set(day, { rows, at: now(), today });
    // memory: the most recently loaded days only
    while (days.size > keepDays) days.delete(days.keys().next().value);
  }

  /** The rows of a day, or undefined while it loads (starting the load). */
  function rowsOf(day, onLoad) {
    const d = days.get(day);
    // a day being read again (today's) answers from its old copy until the new one lands
    if (d && d.loading) {
      d.waiters.add(onLoad);
      return d.rows;
    }
    if (d && !(d.today && now() - d.at > 5 * 60e3)) return d.rows;
    const entry = { loading: true, waiters: new Set([onLoad]), rows: d ? d.rows : undefined };
    days.set(day, entry);
    load(day).then(() => {
      for (const fn of entry.waiters) fn && fn();
    });
    return entry.rows;
  }

  function at(t, onLoad) {
    if (!get || !Number.isFinite(t)) return null;
    const day = isoDay(t);
    const a = rowsOf(day, onLoad);
    // early in a day the row that holds may be the day before's last
    const b = t - Date.parse(`${day}T00:00:00Z`) < GAP_MAX_MS ? rowsOf(isoDay(t - DAY), onLoad) : [];
    if (a === undefined || b === undefined) return undefined;
    return entryAt(b.length ? [...b, ...a] : a, t);
  }

  return { at };
}
