/**
 * The explorer's address: decoded once at boot (and again on back and forward), and written from
 * the state. Nothing else reads the query.
 *
 * A link with v=2 is a codec v2 link (codec.js); any other is a legacy link (legacy.js), decoded
 * exactly as before. Presentation (nohl, glow) and developer parameters are accepted by both and
 * are carried along in the address bar, never written into the share state.
 */
import { decodeLegacy } from './legacy.js';
import { decodeV2, encodeV2, CODEC_VERSION } from './codec.js';
import { initialState, layersOf, PRESENTATION_KEYS, DEV_KEYS, DEFAULT_EVENT } from './schema.js';

export { CODEC_VERSION };
export const encode = encodeV2;

/** The codec version of an address: 2 for v=2 (and later versions, read as 2), else 1 (legacy). */
export function versionOf(params) {
  const v = params.get('v');
  return v !== null && /^\d+$/.test(v) && +v >= 2 ? 2 : 1;
}

/**
 * @param {URLSearchParams} searchParams
 * @param {number} [now]  the wall clock, for a link without a time
 * @returns {{ version: number, state: object, boot: object, dev: object, share?: object, named?: boolean, shot?: boolean }}
 *   state is the explorer's initial state; boot the one-shot actions boot.js runs; dev the
 *   developer parameters. A v2 link also carries its share state, whether it names a view, and
 *   whether it asks for a screenshot (shot=1: no opening flight, welcome or hint).
 */
export function decode(searchParams, now = Date.now()) {
  if (versionOf(searchParams) === 1) return decodeLegacy(searchParams, now);
  const g = (k) => searchParams.get(k);
  const { share, named } = decodeV2(searchParams, now);
  const shot = !!g('shot') && g('shot') !== '0';
  const state = Object.assign(initialState(now), {
    ms: share.ms,
    rate: share.rate,
    live: share.live,
    playing: share.playing,
    highlights: !g('nohl'),
    glow: g('glow') !== '0',
    scripted: shot,
    // The focus and the follow are applied by boot.js, which flies the camera there.
    free: share.free ? [...share.free] : [0, 0, 0],
    orbit: share.orbit,
    phi: share.phi,
    solar: share.solar,
    Dp: share.Dp,
    Bz: share.Bz,
    userCond: share.userCond,
    event: {
      ...(share.event
        ? { key: share.event.key, flare: share.event.flare, west: share.event.west }
        : DEFAULT_EVENT),
      neutrons: true,
      on: false,
      t0: 0,
    },
    ctx: new Set(share.ctx),
  });
  const pick = (keys) => Object.fromEntries(keys.map((k) => [k, g(k)]));
  return {
    version: 2,
    state,
    share,
    named,
    shot,
    boot: pick(['watch', 'hint', 'welcome', 'group', 'hover', 'flow']),
    dev: pick(['debug', 'gS', 'gT', 'gK']),
  };
}

/**
 * The share state of the explorer now.
 * @param {object} st  the explorer state
 * @param {{ cam?: object, panel?: string|null, tour?: number|null, spot?: string|null }} view
 *   what lives outside the state: the camera's settled position around the focus, the open panel,
 *   the tour stop, the open population card, and the dose panel's wall and duration when chosen
 */
export function toShareState(st, view = {}) {
  return {
    live: st.live,
    ms: st.ms,
    rate: st.rate,
    playing: st.playing,
    focus: st.focus,
    free: st.focus === 'free' ? [...st.free] : null,
    follow: st.follow,
    cam: view.cam || null,
    orbit: st.orbit,
    layers: layersOf(st.on),
    ctx: [...st.ctx],
    phi: st.phi,
    solar: st.solar,
    Dp: st.Dp,
    Bz: st.Bz,
    userCond: st.userCond,
    event: st.event.on
      ? { key: st.event.key, flare: st.event.flare, west: st.event.west, tau: (st.ms - st.event.t0) / 1000 }
      : null,
    pin: st.pin,
    wall: view.wall ?? null,
    dur: view.dur ?? null,
    panel: view.panel ?? null,
    tour: view.tour ?? null,
    spot: view.spot ?? null,
  };
}

/**
 * The query for the address bar: the share state's link, then the presentation and developer
 * parameters of the current address, verbatim. Without '?'; '' for the live default.
 * @param {object} share  a share state
 * @param {URLSearchParams} current  the address the tab has now
 */
export function addressQuery(share, current) {
  const parts = [encodeV2(share)];
  for (const k of [...PRESENTATION_KEYS, ...DEV_KEYS])
    for (const v of current.getAll(k)) parts.push(`${encodeURIComponent(k)}=${encodeURIComponent(v)}`);
  return parts.filter(Boolean).join('&');
}
