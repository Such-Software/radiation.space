/**
 * The explorer's state: its defaults, which part of it a link carries (the share state), and the
 * canonical form of a share state, the one a link writes and reads back (architecture 4.2).
 *
 * The share state is plain data, independent of the scene:
 *
 *   live, ms, rate, playing     the clock; live is the present in real time with measured conditions
 *   focus, free, follow, cam    where the camera looks: a body, a probe or 'free' (free is the view
 *                               center in AU), an orbit being followed, and the camera's distance
 *                               (AU), azimuth and elevation (degrees) around the focus
 *   orbit, pin                  where the probe is: a reference orbit, or a pinned point
 *   layers, ctx                 populations on ({ rowId: [band, ...] }) and display flags
 *   phi, solar, Dp, Bz, userCond conditions; Dp and Bz count only when set by hand (userCond)
 *   event                       the running simulated event { key, flare, west, tau }, else null
 *   wall, dur                   the dose panel's wall and duration, when the visitor chose them
 *   panel, tour, spot           the open panel, the tour stop (0-based), the open population card
 */
import { EVERYTHING, ROWS, TOUR } from '../layers.js';
import { R_E_AU, AU_KM } from '../astro.js';
import { num, parseNum } from '../../../shared/url.js';
import {
  ROW_SLUGS,
  CTX_FLAGS,
  PANELS,
  FLARES,
  EVENT_SLUGS,
  ORBIT_SLUGS,
  BODY_SLUGS,
  PROBE_SLUGS,
  WALL_SLUGS,
  DURATION_SLUGS,
} from './registry.js';

/** The display flags on by default. */
export const DEFAULT_CTX = Object.freeze(['spiral', 'orbits', 'mp', 'sats', 'labels', 'stars', 'probes']);
export const DEFAULT_ORBIT = 'c_400_51.6';
export const DEFAULT_PHI = 600;
export const DEFAULT_SOLAR = 'min';
export const DEFAULT_DP = 2.0;
export const DEFAULT_BZ = 0.0;
export const DEFAULT_EVENT = Object.freeze({ key: 'sep2003_oct28', flare: 'X17', west: 60 });
/** The clock rate of a view that is not live and names no rate (seconds per second). */
export const OFF_LIVE_RATE = 60;
export const MIN_RATE = 1;
export const MAX_RATE = 432000;
/** Where the explorer settles at Earth (the opening flight's end): 30 Earth radii, az 215, el 22. */
export const HOME_CAM = Object.freeze({ dist: 18 * R_E_AU, az: 215, el: 22 });

/** State keys a share link carries. */
export const SHARE_KEYS = Object.freeze([
  'live',
  'ms',
  'rate',
  'playing',
  'focus',
  'free',
  'follow',
  'cam',
  'orbit',
  'layers',
  'ctx',
  'phi',
  'solar',
  'Dp',
  'Bz',
  'userCond',
  'event',
  'pin',
  'wall',
  'dur',
  'panel',
  'tour',
  'spot',
]);
/** Presentation parameters: accepted in every version, kept in the address bar, never written by the encoder. */
export const PRESENTATION_KEYS = Object.freeze(['nohl', 'glow']);
/** Developer parameters: accepted in every version, kept in the address bar, never written by the encoder. */
export const DEV_KEYS = Object.freeze([
  'debug',
  'hover',
  'flow',
  'gS',
  'gT',
  'gK',
  'hint',
  'welcome',
  'group',
  'shot',
]);

const FOCUS_KEYS = new Set(['free', ...Object.keys(BODY_SLUGS), ...Object.keys(PROBE_SLUGS)]);
const isOrbit = (k) => Object.hasOwn(ORBIT_SLUGS, k);
const ROW_BY_ID = Object.fromEntries(ROWS.map((r) => [r.id, r]));

/**
 * The explorer's initial state for an address that sets nothing: the present, live, at Earth, with
 * the default conditions (state/legacy.js gives the same for the bare address).
 */
export function initialState(now) {
  return {
    ms: now,
    rate: 1,
    live: true,
    highlights: true,
    glow: true,
    userCond: false,
    playing: true,
    flow: 0,
    scripted: false,
    focus: 'earth',
    free: [0, 0, 0],
    orbit: DEFAULT_ORBIT,
    follow: null,
    pin: null,
    magnify: true,
    phi: DEFAULT_PHI,
    solar: DEFAULT_SOLAR,
    Dp: DEFAULT_DP,
    Bz: DEFAULT_BZ,
    animate: true,
    event: { ...DEFAULT_EVENT, neutrons: true, on: false, t0: 0 },
    on: new Set(),
    ctx: new Set(DEFAULT_CTX),
  };
}

/** The share state of the live default, the view the bare address opens on. */
export function defaultShare(now) {
  return {
    live: true,
    ms: now,
    rate: 1,
    playing: true,
    focus: 'earth',
    free: null,
    follow: null,
    cam: null,
    orbit: DEFAULT_ORBIT,
    layers: canonLayers(EVERYTHING),
    ctx: [...DEFAULT_CTX].sort(),
    phi: DEFAULT_PHI,
    solar: DEFAULT_SOLAR,
    Dp: DEFAULT_DP,
    Bz: DEFAULT_BZ,
    userCond: false,
    event: null,
    pin: null,
    wall: null,
    dur: null,
    panel: null,
    tour: null,
    spot: null,
  };
}

// ---------------------------------------------------------------- quantizers (what a link keeps)

const round = (x, sig) => parseNum(num(x, sig));
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

/** Whole seconds. */
export const qMs = (ms) => Math.round(ms / 1000) * 1000;
/** A clock rate as the clock takes it: whole seconds per second, within the clock's range. */
export const qRate = (r) => clamp(Math.round(+r || OFF_LIVE_RATE), MIN_RATE, MAX_RATE);
/** The unit a camera distance is written in: Earth radii up to 1000, astronomical units beyond. */
export const camUnit = (distAU) => (distAU < 1000 * R_E_AU ? 're' : 'au');
export const CAM_UNITS = Object.freeze({ re: R_E_AU, au: 1, km: 1 / AU_KM });
/** Camera: distance to 3 significant digits in its unit, azimuth 0 to 359 and elevation whole degrees. */
export function qCam({ dist, az, el }) {
  const k = CAM_UNITS[camUnit(dist)];
  return {
    dist: round(dist / k, 3) * k,
    az: (((Math.round(az) % 360) + 360) % 360) + 0,
    el: clamp(Math.round(el), -90, 90) + 0,
  };
}
/** A point in AU (the free view center), to 6 significant digits per axis (about 150 km at 1 AU). */
export const qPoint = (p) => p.map((x) => round(x, 6));
/** A pin: near Earth in Earth radii (Earth-fixed) to 4 significant digits, else in AU to 6. */
export const qPin = (pin) =>
  pin.kind === 'near'
    ? { kind: 'near', g: pin.g.map((x) => round(x, 4)) }
    : { kind: 'helio', p: pin.p.map((x) => round(x, 6)) };
export const qPhi = (phi) => clamp(round(phi, 4), 1, 9999);
export const qDp = (dp) => round(dp, 3);
export const qBz = (bz) => round(bz, 3);
export const qWest = (w) => clamp(Math.round(w), -90, 90) + 0;

/** True when two cameras are the same once written to a link. */
export function sameCam(a, b) {
  if (!a || !b) return a === b;
  const x = qCam(a),
    y = qCam(b);
  return x.dist === y.dist && x.az === y.az && x.el === y.el;
}

/** Layers as { rowId: [bands ascending] } in ROWS order, unknown rows and bands dropped, empty rows left out. */
export function canonLayers(spec) {
  const out = {};
  for (const row of ROWS) {
    const bands = spec[row.id];
    if (!bands) continue;
    const b = [...new Set(bands.map(Number))]
      .filter((x) => Number.isInteger(x) && x >= 0 && x < row.bands.length)
      .sort((p, q) => p - q);
    if (b.length) out[row.id] = b;
  }
  return out;
}

/** Layers from the explorer's set of 'rowId|band' keys. */
export function layersOf(on) {
  const spec = {};
  for (const key of on) {
    const [id, b] = key.split('|');
    (spec[id] ||= []).push(+b);
  }
  return canonLayers(spec);
}

export const sameLayers = (a, b) => JSON.stringify(canonLayers(a)) === JSON.stringify(canonLayers(b));

/**
 * The canonical form of a share state: what a link written from it opens (decodeV2(encodeV2(s))
 * gives this back, for the same `now`). The rules, from architecture 4.3:
 * - A tour stop is the whole view: the tour sets everything else.
 * - Live is the present; a live view with a simulated event cannot be live (the event is not
 *   measured), so it opens at the present playing in real time, off live.
 * - Off live the time is kept to the second, with the rate and whether the clock plays.
 * - Following an orbit puts the camera on the spacecraft and the probe on that orbit.
 * - The camera at Earth's home view (HOME_CAM) is the default and is left out.
 * - Dp and Bz count only when set by hand.
 */
export function normalize(s, now) {
  const d = defaultShare(now);
  if (s.tour !== null && s.tour !== undefined && TOUR[s.tour])
    return { ...d, live: false, rate: OFF_LIVE_RATE, tour: s.tour };
  const out = { ...d };
  if (s.live) {
    if (s.event) Object.assign(out, { live: false, rate: 1 });
  } else Object.assign(out, { live: false, ms: qMs(s.ms), rate: qRate(s.rate), playing: !!s.playing });
  if (s.follow && isOrbit(s.follow)) Object.assign(out, { follow: s.follow, orbit: s.follow });
  else {
    out.focus = FOCUS_KEYS.has(s.focus) ? s.focus : 'earth';
    if (out.focus === 'free') out.free = qPoint(s.free || [0, 0, 0]);
    out.cam = s.cam ? qCam(s.cam) : null;
    if (out.focus === 'earth' && sameCam(out.cam, HOME_CAM)) out.cam = null;
    if (isOrbit(s.orbit)) out.orbit = s.orbit;
  }
  out.layers = canonLayers(s.layers || {});
  out.ctx = CTX_FLAGS.filter((f) => (s.ctx || []).includes(f)).sort();
  if (Number.isFinite(s.phi)) out.phi = qPhi(s.phi);
  if (s.solar === 'max') out.solar = 'max';
  if (s.userCond) Object.assign(out, { userCond: true, Dp: qDp(s.Dp), Bz: qBz(s.Bz) });
  if (s.event && Object.hasOwn(EVENT_SLUGS, s.event.key))
    out.event = {
      key: s.event.key,
      flare: FLARES.includes(s.event.flare) ? s.event.flare : DEFAULT_EVENT.flare,
      west: qWest(s.event.west),
      tau: Math.round(s.event.tau) + 0,
    };
  if (s.pin) out.pin = qPin(s.pin);
  if (s.wall != null && Object.hasOwn(WALL_SLUGS, s.wall)) out.wall = String(s.wall);
  if (s.dur != null && Object.hasOwn(DURATION_SLUGS, s.dur)) out.dur = String(s.dur);
  if (PANELS.includes(s.panel)) out.panel = s.panel;
  if (Object.hasOwn(ROW_SLUGS, s.spot) && ROW_BY_ID[s.spot]) out.spot = s.spot;
  return out;
}
