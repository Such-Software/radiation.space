/**
 * Codec v2: the share state (schema.js) as a short, readable, link-safe query, and back
 * (architecture 4.3, docs/architecture/state-and-links.md).
 *
 *   v     2, present whenever any other key is
 *   t     the moment, UTC: 20241010T1815Z or 20241010T181530Z
 *   r     clock rate, seconds per second; the clock plays
 *   p     1: paused
 *   f     focus: a body, a probe, an orbit (followed), or free (free_<x>_<y>_<z>, the center in AU)
 *   c     camera: <dist><re|au|km>_<az>_<el>
 *   o     the probe's orbit, when not following one
 *   l     layers: a preset, then '.'-separated deltas: <row><bands> sets a row's bands, ~<row> removes it
 *   d     display flags against the defaults: <flag> adds, ~<flag> removes
 *   k     conditions set by hand: phi<MV>, smin/smax, dp<nPa>, bz<nT>, '_'-separated
 *   e     simulated event: <event>_<flare>_<W|E><deg>_<seconds since onset>
 *   pin   pinned point: g_<x>_<y>_<z> (Earth radii, Earth-fixed) or h_<x>_<y>_<z> (AU)
 *   w     the dose panel's wall, when chosen: al<g/cm²>, iss or soil<cm>
 *   h     the dose panel's duration, when chosen: 1h, 1d, 30d, 6mo, 1y, 15y or event
 *   u     open panel
 *   tour  tour stop, 1-based
 *   s     open population card
 *
 * Live is the absence of all of t, r, p, e and tour (today's rule for legacy links, with the v2
 * names); a key whose value does not read counts as absent. Defaults are left out, so the live default view is the empty query. Values never need
 * percent-encoding. Pure: no DOM, no clock except the `now` a decode is given.
 */
import { num, parseNum, tuple, parseTuple, tokens, parseTokens, writeQuery } from '../../../shared/url.js';
import { PRESETS, TOUR, EVERYTHING } from '../layers.js';
import {
  ROW_SLUGS,
  PRESET_SLUGS,
  NO_LAYERS_SLUG,
  CTX_FLAGS,
  BODY_SLUGS,
  PROBE_SLUGS,
  ORBIT_SLUGS,
  FREE_SLUG,
  EVENT_SLUGS,
  FLARES,
  PANELS,
  WALL_SLUGS,
  DURATION_SLUGS,
  bySlug,
} from './registry.js';
import {
  DEFAULT_CTX,
  DEFAULT_ORBIT,
  DEFAULT_PHI,
  DEFAULT_DP,
  DEFAULT_BZ,
  DEFAULT_EVENT,
  OFF_LIVE_RATE,
  CAM_UNITS,
  camUnit,
  canonLayers,
  defaultShare,
  normalize,
  qRate,
  qPhi,
  qWest,
} from './schema.js';

export const CODEC_VERSION = 2;
/** The keys a v2 link may carry, in the order the encoder writes them. */
export const V2_KEYS = Object.freeze([
  'v',
  't',
  'r',
  'p',
  'f',
  'c',
  'o',
  'l',
  'd',
  'k',
  'e',
  'pin',
  'w',
  'h',
  'u',
  'tour',
  's',
]);
/** A link that has none of these opens live. */
export const LIVE_BREAKERS_V2 = Object.freeze(['t', 'r', 'p', 'e', 'tour']);

const ROW_BY_SLUG = bySlug(ROW_SLUGS);
const PRESET_BY_SLUG = bySlug(PRESET_SLUGS);
const ORBIT_BY_SLUG = bySlug(ORBIT_SLUGS);
const PLACE_BY_SLUG = bySlug(BODY_SLUGS, PROBE_SLUGS);
const EVENT_BY_SLUG = bySlug(EVENT_SLUGS);
const WALL_BY_SLUG = bySlug(WALL_SLUGS);
const DURATION_BY_SLUG = bySlug(DURATION_SLUGS);
const PLACE_SLUG = { ...BODY_SLUGS, ...PROBE_SLUGS };

/** Base layer sets the `l` key can start from: none named (the default), each preset, nothing. */
const LAYER_BASES = [
  [null, canonLayers(EVERYTHING)],
  ...Object.entries(PRESET_SLUGS).map(([name, slug]) => [slug, canonLayers(PRESETS[name].layers)]),
  [NO_LAYERS_SLUG, {}],
];

// ---------------------------------------------------------------- time

/** 20241010T1815Z, with seconds only when they are not zero. */
export function writeTime(ms) {
  const d = new Date(Math.min(Math.max(ms, Date.UTC(1000, 0, 1)), Date.UTC(9999, 11, 31, 23, 59, 59)));
  const p = (n) => String(n).padStart(2, '0');
  const s = d.getUTCSeconds();
  return (
    `${d.getUTCFullYear()}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}` +
    `T${p(d.getUTCHours())}${p(d.getUTCMinutes())}${s ? p(s) : ''}Z`
  );
}

/** Epoch ms of a time written by writeTime, or null. */
export function parseTime(s) {
  const m = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})?Z$/i.exec(s || '');
  if (!m) return null;
  const [Y, M, D, h, mi, se] = m.slice(1).map((x) => (x === undefined ? 0 : Number(x)));
  const ms = Date.UTC(Y, M - 1, D, h, mi, se);
  const d = new Date(ms);
  // Reject dates that do not exist (20250231) rather than letting Date roll them over.
  if (d.getUTCMonth() !== M - 1 || d.getUTCDate() !== D || h > 23 || mi > 59 || se > 59) return null;
  return ms;
}

// ---------------------------------------------------------------- layers and display flags

function layerDeltas(base, want) {
  const out = [];
  for (const [id, slug] of Object.entries(ROW_SLUGS)) {
    const a = (base[id] || []).join(''),
      b = (want[id] || []).join('');
    if (a === b) continue;
    out.push(b ? slug + b : '~' + slug);
  }
  return out;
}

/** The `l` value for a layer set: the shortest of a base and its deltas; '' when it is the default. */
export function writeLayers(spec) {
  const want = canonLayers(spec);
  let best = null;
  for (const [slug, base] of LAYER_BASES) {
    const list = layerDeltas(base, want);
    const s = tokens(slug ? [slug, ...list] : list);
    if (best === null || s.length < best.length) best = s;
  }
  return best;
}

/** The layer set an `l` value names; unknown tokens are skipped. */
export function parseLayers(s) {
  const list = parseTokens(s);
  let spec = { ...canonLayers(EVERYTHING) };
  if (list.length && Object.hasOwn(PRESET_BY_SLUG, list[0]))
    spec = { ...canonLayers(PRESETS[PRESET_BY_SLUG[list.shift()]].layers) };
  else if (list[0] === NO_LAYERS_SLUG) {
    list.shift();
    spec = {};
  }
  for (const tok of list) {
    let m = /^~([a-z]+)$/.exec(tok);
    if (m && ROW_BY_SLUG[m[1]]) {
      delete spec[ROW_BY_SLUG[m[1]]];
      continue;
    }
    m = /^([a-z]+)([0-9]+)$/.exec(tok);
    if (m && ROW_BY_SLUG[m[1]]) spec[ROW_BY_SLUG[m[1]]] = [...m[2]].map(Number);
  }
  return canonLayers(spec);
}

/** The `d` value: display flags added to and removed from the defaults, in registry order. */
export function writeCtx(ctx) {
  const on = new Set(ctx);
  const list = [];
  for (const f of CTX_FLAGS) {
    const dflt = DEFAULT_CTX.includes(f);
    if (on.has(f) && !dflt) list.push(f);
    if (!on.has(f) && dflt) list.push('~' + f);
  }
  return tokens(list);
}

export function parseCtx(s) {
  const on = new Set(DEFAULT_CTX);
  for (const tok of parseTokens(s)) {
    const off = tok.startsWith('~'),
      f = off ? tok.slice(1) : tok;
    if (!CTX_FLAGS.includes(f)) continue;
    if (off) on.delete(f);
    else on.add(f);
  }
  return CTX_FLAGS.filter((f) => on.has(f)).sort();
}

// ---------------------------------------------------------------- camera, place, pin

export function writeCam(cam) {
  const unit = camUnit(cam.dist);
  const az = (((Math.round(cam.az) % 360) + 360) % 360) + 0;
  const el = Math.min(90, Math.max(-90, Math.round(cam.el))) + 0;
  return tuple([num(cam.dist / CAM_UNITS[unit], 3) + unit, az, el]);
}

export function parseCam(s) {
  const [d, az, el] = parseTuple(s);
  const m = /^(.+?)(re|au|km)$/.exec(d || '');
  const dist = m && parseNum(m[1]);
  const a = parseNum(az),
    e = parseNum(el);
  if (!(dist > 0) || a === null || e === null) return null;
  return { dist: dist * CAM_UNITS[m[2]], az: a, el: Math.min(90, Math.max(-90, e)) };
}

function parsePoint(fields) {
  if (fields.length !== 3) return null;
  const p = fields.map(parseNum);
  return p.every((x) => x !== null) ? p : null;
}

export function writePin(pin) {
  return pin.kind === 'near'
    ? tuple(['g', ...pin.g.map((x) => num(x, 4))])
    : tuple(['h', ...pin.p.map((x) => num(x, 6))]);
}

export function parsePin(s) {
  const [kind, ...rest] = parseTuple(s);
  const p = parsePoint(rest);
  if (!p) return null;
  if (kind === 'g') return { kind: 'near', g: p };
  if (kind === 'h') return { kind: 'helio', p };
  return null;
}

// ---------------------------------------------------------------- conditions and event

function writeConditions(s) {
  const list = [];
  if (s.phi !== DEFAULT_PHI) list.push('phi' + num(s.phi, 4));
  if (s.solar === 'max') list.push('smax');
  if (s.userCond) list.push('dp' + num(s.Dp, 3), 'bz' + num(s.Bz, 3));
  return tuple(list);
}

function parseConditions(s, out) {
  for (const f of parseTuple(s)) {
    const m = /^(phi|dp|bz)(.+)$/.exec(f);
    const v = m && parseNum(m[2]);
    if (f === 'smin' || f === 'smax') out.solar = f.slice(1);
    else if (m && v !== null && m[1] === 'phi' && v > 0) out.phi = qPhi(v);
    else if (m && v !== null && m[1] === 'dp' && v > 0) {
      out.Dp = v;
      out.userCond = true;
    } else if (m && v !== null && m[1] === 'bz') {
      out.Bz = v;
      out.userCond = true;
    }
  }
}

function writeEvent(e) {
  const w = qWest(e.west);
  return tuple([EVENT_SLUGS[e.key], e.flare, (w < 0 ? 'E' : 'W') + Math.abs(w), Math.round(e.tau) + 0]);
}

function parseEvent(s) {
  const [ev, flare, site, tau] = parseTuple(s);
  const key = EVENT_BY_SLUG[ev];
  if (!key) return null;
  const m = /^([WE])(\d+)$/i.exec(site || '');
  const t = parseNum(tau ?? '0');
  return {
    key,
    flare: FLARES.includes(flare) ? flare : DEFAULT_EVENT.flare,
    west: m ? qWest((m[1].toUpperCase() === 'E' ? -1 : 1) * +m[2]) : DEFAULT_EVENT.west,
    tau: t === null ? 0 : Math.round(t) + 0,
  };
}

// ---------------------------------------------------------------- the codec

/** The query (without '?') for a share state; '' for the live default view. Canonical: one state, one query. */
export function encodeV2(share) {
  const s = normalize(share, 0);
  if (s.tour !== null)
    return writeQuery([
      ['v', CODEC_VERSION],
      ['tour', s.tour + 1],
    ]);
  const pairs = [];
  // Clock. Live writes no time; off live the time is always written, and the rate when the clock
  // plays or when it would not come back as the off-live default.
  if (!s.live) {
    if (share.live)
      pairs.push(['r', 1]); // live with a simulated event: the present, real time
    else {
      pairs.push(['t', writeTime(s.ms)]);
      const writeRate = s.playing || s.rate !== OFF_LIVE_RATE;
      if (writeRate) pairs.push(['r', s.rate]);
      if (writeRate && !s.playing) pairs.push(['p', 1]);
    }
  }
  // Place and camera.
  if (s.follow) pairs.push(['f', ORBIT_SLUGS[s.follow]]);
  else if (s.focus === 'free') pairs.push(['f', tuple([FREE_SLUG, ...s.free.map((x) => num(x, 6))])]);
  else if (s.focus !== 'earth') pairs.push(['f', PLACE_SLUG[s.focus]]);
  if (s.cam) pairs.push(['c', writeCam(s.cam)]);
  if (!s.follow && s.orbit !== DEFAULT_ORBIT) pairs.push(['o', ORBIT_SLUGS[s.orbit]]);
  pairs.push(['l', writeLayers(s.layers)], ['d', writeCtx(s.ctx)], ['k', writeConditions(s)]);
  if (s.event) pairs.push(['e', writeEvent(s.event)]);
  if (s.pin) pairs.push(['pin', writePin(s.pin)]);
  if (s.wall) pairs.push(['w', WALL_SLUGS[s.wall]]);
  if (s.dur) pairs.push(['h', DURATION_SLUGS[s.dur]]);
  if (s.panel) pairs.push(['u', s.panel]);
  if (s.spot) pairs.push(['s', ROW_SLUGS[s.spot]]);
  const body = writeQuery(pairs);
  return body ? writeQuery([['v', CODEC_VERSION]]) + '&' + body : '';
}

/**
 * The share state a v2 query names, for a visit at `now`. Unknown keys and malformed values are
 * ignored (the default stands), so a damaged link still opens. `named` is true when the link names
 * any part of a view, which skips the opening flight.
 * @param {URLSearchParams} params
 * @param {number} now
 * @returns {{ share: object, named: boolean }}
 */
export function decodeV2(params, now) {
  const g = (k) => params.get(k);
  const s = defaultShare(now);
  const named = V2_KEYS.some((k) => k !== 'v' && params.has(k));

  // Clock (architecture 4.3, the decode table).
  const t = parseTime(g('t'));
  const r = g('r') !== null && parseNum(g('r')) !== null ? qRate(parseNum(g('r'))) : null;
  const paused = g('p') === '1';
  const tour = parseNum(g('tour'));
  const tourOk = Number.isInteger(tour) && !!TOUR[tour - 1];
  const event = g('e') ? parseEvent(g('e')) : null;
  // Live unless one of t, r, p, e and tour says otherwise, and a key says so only when its value
  // reads: a damaged t or r (a messaging app cut the link short) is ignored and the view opens live.
  const breaks = { t: t !== null, r: r !== null, p: paused, e: event !== null, tour: tourOk };
  s.live = !LIVE_BREAKERS_V2.some((k) => breaks[k]);
  if (!s.live) {
    s.ms = t ?? now;
    s.rate = r ?? OFF_LIVE_RATE;
    s.playing = t !== null ? r !== null && !paused : !paused;
  }
  if (tourOk) {
    s.tour = tour - 1;
    return { share: s, named };
  }

  // Place and camera.
  const f = g('f');
  if (f && ORBIT_BY_SLUG[f]) {
    s.follow = ORBIT_BY_SLUG[f];
    s.orbit = s.follow;
  } else if (f && PLACE_BY_SLUG[f]) s.focus = PLACE_BY_SLUG[f];
  else if (f && parseTuple(f)[0] === FREE_SLUG) {
    s.focus = 'free';
    s.free = parsePoint(parseTuple(f).slice(1)) || [0, 0, 0];
  }
  if (!s.follow) {
    s.cam = g('c') ? parseCam(g('c')) : null;
    if (ORBIT_BY_SLUG[g('o')]) s.orbit = ORBIT_BY_SLUG[g('o')];
  }

  if (params.has('l')) s.layers = parseLayers(g('l'));
  if (params.has('d')) s.ctx = parseCtx(g('d'));
  if (params.has('k')) parseConditions(g('k'), s);
  if (!s.userCond) Object.assign(s, { Dp: DEFAULT_DP, Bz: DEFAULT_BZ });
  s.event = event;
  if (g('pin')) s.pin = parsePin(g('pin'));
  if (WALL_BY_SLUG[g('w')]) s.wall = WALL_BY_SLUG[g('w')];
  if (DURATION_BY_SLUG[g('h')]) s.dur = DURATION_BY_SLUG[g('h')];
  if (PANELS.includes(g('u'))) s.panel = g('u');
  if (ROW_BY_SLUG[g('s')]) s.spot = ROW_BY_SLUG[g('s')];
  return { share: s, named };
}
