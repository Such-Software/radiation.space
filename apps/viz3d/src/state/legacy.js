/**
 * Legacy addresses: the unversioned query parameters the 3D explorer has always read
 * (site/wiki/quick-start.md, "Scripted views"). Every read is the one main.js made, moved here
 * unchanged, so a legacy link opens exactly as it did. Codec v2 (architecture 4.3) decodes beside
 * it; legacy links stay accepted. The one change: without `ctx` the display flags are today's
 * defaults (schema.js DEFAULT_CTX, the magnetopause on since live-ux T15), as on the bare address.
 */
import { DEFAULT_CTX } from './schema.js';
import { ORBIT_SLUGS } from './registry.js';

/** A link that has none of these opens live (architecture 4.3 keeps this rule for codec v2). */
export const LIVE_BREAKERS = ['t', 'rate', 'pause', 'event', 'tour'];

/**
 * A legacy `tour=N` named a stop of the tour as it was then: 'Space weather now' has since moved
 * from the tenth stop to the first, and 'Spectra and dose: the probe' became 'Dose and spectra'.
 * Old index to today's TOUR index (layers.js); test/legacy.test.js holds it to the titles.
 */
export const LEGACY_TOUR = Object.freeze([1, 2, 3, 4, 5, 6, 7, 8, 9, 0, 10]);
/** Today's TOUR index for a legacy `tour` parameter (its raw string); a damaged one opens the first stop. */
export function legacyTourStop(raw) {
  const i = Number(raw);
  if (!Number.isInteger(i) || i < 0) return 0;
  return LEGACY_TOUR[i] ?? i;
}

/** One-shot boot actions, as the raw parameter strings (null when absent); boot.js acts on them. */
export const BOOT_KEYS = [
  'preset',
  'focus',
  'dist',
  'az',
  'el',
  'event',
  'tau',
  'flow',
  'rate',
  'pause',
  'hint',
  'watch',
  'tour',
  'welcome',
  'follow',
  'group',
  'dose',
  'pin',
  'spot',
  'help',
  'hover',
];
/** Developer parameters: debug handles, and glow tuning (strength, threshold, source opacity). */
export const DEV_KEYS = ['debug', 'gS', 'gT', 'gK'];

/**
 * @param {URLSearchParams} params
 * @param {number} [now]  the wall clock, for a link without a time
 * @returns {{ version: 1, state: object, boot: Record<string, string|null>, dev: Record<string, string|null> }}
 *   state is the explorer's whole initial state; boot and dev hold raw parameter strings.
 */
export function decodeLegacy(params, now = Date.now()) {
  // The explorer opens on the present, in real time, with measured conditions: live. Setting a time,
  // changing the speed or pausing leaves live; the Live button returns to it.
  const LIVE_DEFAULT = !LIVE_BREAKERS.some((k) => params.has(k));
  // A damaged value falls back to its default, as codec v2 does: the link still opens.
  const t = params.get('t') ? Date.parse(params.get('t')) : NaN;
  const pos = (k, d) => {
    const v = +params.get(k);
    return params.get(k) && Number.isFinite(v) && v > 0 ? v : d;
  };
  const state = {
    ms: Number.isFinite(t) ? t : now,
    rate: pos('rate', LIVE_DEFAULT ? 1 : 60),
    live: LIVE_DEFAULT,
    highlights: !params.get('nohl'),
    glow: params.get('glow') !== '0',
    userCond: false,
    playing: params.get('pause') ? false : true,
    flow: 0,
    scripted: [...params.keys()].length > 0,
    focus: params.get('focus') && params.get('focus') !== 'free' ? params.get('focus') : 'earth',
    free: [0, 0, 0],
    // a name from the link is used only when it is one of ours (never `constructor`, never a typo)
    orbit: Object.hasOwn(ORBIT_SLUGS, params.get('orbit') || '') ? params.get('orbit') : 'c_400_51.6',
    follow: null,
    pin: null,
    magnify: true,
    phi: pos('phi', 600),
    solar: 'min',
    Dp: 2.0,
    Bz: 0.0,
    animate: true,
    event: { key: 'sep2003_oct28', flare: 'X17', west: 60, neutrons: true, on: false, t0: 0 },
    on: new Set(),
    ctx: new Set(params.get('ctx') ? params.get('ctx').split(',') : DEFAULT_CTX),
  };
  const pick = (keys) => Object.fromEntries(keys.map((k) => [k, params.get(k)]));
  return { version: 1, state, boot: pick(BOOT_KEYS), dev: pick(DEV_KEYS) };
}
