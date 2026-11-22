/**
 * The mission link: everything needed to fly the same mission, and the result it claims.
 *
 *   /mission/?v=1&m=w&w=2003&tr=eco&wall=20&s=20030608&r=290_5_1
 *
 *   v     link schema version (1)
 *   m     mode: n Launch now, w a window of cycle 23, d Daily
 *   w     window id (its launch year); for m=w only
 *   tr    transit: eco | std | fast (default eco); not for m=d
 *   wall  hull wall, g/cm² (default 10)
 *   s     seed: the launch date (n, w) or the day (d), YYYYMMDD
 *   r     result: crew mSv (two significant figures), stars bitmask, capture (1 clean, 0 backup)
 *
 * Unreserved characters only, `_` tuples, canonical order, defaults omitted, unknown keys ignored,
 * invalid values dropped. A result is a claim, not a verified score.
 */
import { WALLS, TRANSITS, windowById } from './data.js';

export const LINK_VERSION = 1;
const ORDER = ['v', 'm', 'w', 'tr', 'wall', 's', 'r'];

/** Parse a query string into a mission config, dropping anything invalid. */
export function decode(search) {
  const q = new URLSearchParams(search || '');
  const out = {};
  const m = q.get('m');
  if (['n', 'w', 'd'].includes(m)) out.mode = m;
  const w = Number(q.get('w'));
  if (q.has('w') && windowById(w)?.era === 'cycle23') out.win = w;
  if (TRANSITS.includes(q.get('tr'))) out.tr = q.get('tr');
  if (q.has('wall') && WALLS.includes(Number(q.get('wall')))) out.wall = Number(q.get('wall'));
  const s = q.get('s');
  if (s && /^\d{8}$/.test(s)) {
    const d = new Date(Date.UTC(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6)));
    if (d.toISOString().slice(0, 10).replace(/-/g, '') === s) out.seed = s;
  }
  const r = (q.get('r') || '').match(/^(\d{1,5})_([0-7])_([01])$/);
  if (r) out.result = { mSv: Number(r[1]), stars: Number(r[2]), clean: r[3] === '1' };
  if (out.mode === 'w' && out.win == null) delete out.mode;
  return out;
}

/** A mission config (and optionally its result) as a canonical query string, without the "?". */
export function encode(c) {
  const v = { v: String(LINK_VERSION) };
  const mode = ['n', 'w', 'd'].includes(c.mode) ? c.mode : 'n';
  v.m = mode;
  if (mode === 'w' && c.win != null) v.w = String(c.win);
  if (mode !== 'd' && c.tr && c.tr !== 'eco') v.tr = c.tr;
  if (c.wall != null && c.wall !== 10) v.wall = String(c.wall);
  if (c.seed) v.s = c.seed;
  if (c.result) v.r = `${Math.round(c.result.mSv)}_${c.result.stars & 7}_${c.result.clean ? 1 : 0}`;
  return ORDER.filter((k) => k in v)
    .map((k) => `${k}=${v[k]}`)
    .join('&');
}
