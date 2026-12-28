/**
 * Codec v2 (architecture 4.3): a share state written as a link reads back as its canonical form;
 * one state gives one link; live is the absence of t, r, p, e and tour; a preset in `l` sets layers
 * only; and every link is safe to paste into a chat.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { encodeV2, decodeV2, writeTime, parseTime, writeLayers, parseLayers } from '../src/state/codec.js';
import { decodeLegacy } from '../src/state/legacy.js';
import { normalize, defaultShare, canonLayers, HOME_CAM, qMs } from '../src/state/schema.js';
import {
  ROW_SLUGS,
  PRESET_SLUGS,
  CTX_FLAGS,
  ORBIT_SLUGS,
  EVENT_SLUGS,
  FLARES,
  PANELS,
  WALL_SLUGS,
  DURATION_SLUGS,
} from '../src/state/registry.js';
import { ROWS, PRESETS, TOUR, EVERYTHING } from '../src/layers.js';
import { R_E_AU } from '../src/astro.js';
import { linkSafe } from '../../shared/url.js';

const NOW = Date.UTC(2026, 10, 22, 18, 40, 0);
const dec = (q, now = NOW) => decodeV2(new URLSearchParams(q), now);
const share = (patch) => ({ ...defaultShare(NOW), ...patch });

// A small deterministic generator of share states over every key's domain.
function rng(seed) {
  let s = seed;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const FOCI = ['earth', 'sun', 'moon', 'mars', 'jupiter', 'neptune', 'voyager1', 'pioneer11', 'free'];
function randomShare(r) {
  const pick = (a) => a[Math.floor(r() * a.length)];
  const maybe = (p, f) => (r() < p ? f() : null);
  const layers = {};
  for (const row of ROWS) if (r() < 0.4) layers[row.id] = row.bands.map((_, b) => b).filter(() => r() < 0.6);
  const live = r() < 0.3;
  const focus = pick(FOCI);
  return {
    live,
    ms: Date.UTC(1990, 0, 1) + r() * 2e12,
    rate: pick([1, 10, 60, 300, 600, 900, 3600, 86400, 432000, 7.4]),
    playing: r() < 0.6,
    focus,
    free: [r() * 80 - 40, r() * 80 - 40, r() * 4 - 2],
    follow: maybe(0.2, () => pick(Object.keys(ORBIT_SLUGS))),
    cam: maybe(0.8, () => ({ dist: Math.exp(r() * 18 - 14), az: r() * 720 - 360, el: r() * 170 - 85 })),
    orbit: pick(Object.keys(ORBIT_SLUGS)),
    layers,
    ctx: CTX_FLAGS.filter(() => r() < 0.5),
    phi: pick([600, 300, 550, 1300, 777]),
    solar: pick(['min', 'max']),
    Dp: 0.5 + r() * 19.5,
    Bz: r() * 30 - 20,
    userCond: r() < 0.3,
    event: maybe(0.3, () => ({
      key: pick(Object.keys(EVENT_SLUGS)),
      flare: pick(FLARES),
      west: r() * 180 - 90,
      tau: r() * 2e5 - 1e4,
    })),
    pin: maybe(0.3, () =>
      r() < 0.5
        ? { kind: 'near', g: [r() * 20 - 10, r() * 20 - 10, r() * 6 - 3] }
        : { kind: 'helio', p: [r() * 60 - 30, r() * 60 - 30, r() * 2 - 1] },
    ),
    wall: maybe(0.3, () => pick(Object.keys(WALL_SLUGS))),
    dur: maybe(0.3, () => pick(Object.keys(DURATION_SLUGS))),
    panel: maybe(0.4, () => pick(PANELS)),
    tour: maybe(0.05, () => Math.floor(r() * TOUR.length)),
    spot: maybe(0.2, () => pick(Object.keys(ROW_SLUGS))),
  };
}

test('the live default view is the empty query, and the empty query is not a v2 link', () => {
  assert.equal(encodeV2(defaultShare(NOW)), '');
  assert.equal(encodeV2(share({ cam: { ...HOME_CAM } })), '', 'the home camera at Earth is the default');
  const { share: s, named } = dec('v=2');
  assert.deepEqual(s, defaultShare(NOW));
  assert.equal(named, false);
});

test('round trip: a link reads back as the canonical form of the state it was written from', () => {
  const r = rng(7);
  for (let i = 0; i < 3000; i++) {
    const s = randomShare(r);
    const q = encodeV2(s);
    const back = dec(q).share;
    assert.deepEqual(back, normalize(s, NOW), `#${i} ${q}`);
    // The canonical form is a fixed point. (A live view with an event comes back off live at the
    // present, so its next link writes that moment: the same view, now with a time.)
    if (!(s.live && s.event))
      assert.equal(encodeV2(back), q, `#${i}: canonical form encodes to the same link`);
    assert.deepEqual(dec(encodeV2(back)).share, back, `#${i}: stable`);
  }
});

test('every link is safe to paste into a chat', () => {
  const r = rng(11);
  for (let i = 0; i < 3000; i++) {
    const q = encodeV2(randomShare(r));
    assert.ok(linkSafe(q), q);
    assert.ok(q === '' || q.startsWith('v=2&'), q);
  }
});

test('one state, one link: the order of sets and lists does not matter', () => {
  const a = share({
    live: false,
    ms: Date.UTC(2024, 9, 10, 18, 15),
    layers: { tp: [2, 0], sep: [1] },
    ctx: ['stars', 'field', 'labels'],
  });
  const b = { ...a, layers: { sep: [1, 1], tp: [0, 2] }, ctx: ['labels', 'field', 'stars', 'field'] };
  assert.equal(encodeV2(a), encodeV2(b));
});

test('the live rule, row by row (architecture 4.3)', () => {
  const t = '20241010T1815Z',
    T = Date.UTC(2024, 9, 10, 18, 15);
  const clock = (q) => {
    const { live, ms, rate, playing } = dec(q).share;
    return { live, ms, rate, playing };
  };
  assert.deepEqual(clock('v=2&f=mars'), { live: true, ms: NOW, rate: 1, playing: true });
  assert.deepEqual(clock(`v=2&t=${t}`), { live: false, ms: T, rate: 60, playing: false });
  assert.deepEqual(clock(`v=2&t=${t}&r=3600`), { live: false, ms: T, rate: 3600, playing: true });
  assert.deepEqual(clock(`v=2&t=${t}&r=3600&p=1`), { live: false, ms: T, rate: 3600, playing: false });
  assert.deepEqual(clock('v=2&r=3600'), { live: false, ms: NOW, rate: 3600, playing: true });
  assert.deepEqual(clock('v=2&p=1'), { live: false, ms: NOW, rate: 60, playing: false });
  assert.deepEqual(clock('v=2&e=2003oct28_X17_W60_0'), { live: false, ms: NOW, rate: 60, playing: true });
  assert.deepEqual(clock('v=2&tour=5'), { live: false, ms: NOW, rate: 60, playing: true });
});

test('the encoder writes the clock canonically', () => {
  const T = Date.UTC(2024, 9, 10, 18, 15, 30, 400);
  const q = (patch) => encodeV2(share({ live: false, ms: T, ...patch }));
  assert.equal(q({ rate: 60, playing: false }), 'v=2&t=20241010T181530Z');
  assert.equal(q({ rate: 3600, playing: true }), 'v=2&t=20241010T181530Z&r=3600');
  assert.equal(q({ rate: 3600, playing: false }), 'v=2&t=20241010T181530Z&r=3600&p=1');
  assert.equal(q({ rate: 60, playing: true }), 'v=2&t=20241010T181530Z&r=60');
  assert.equal(q({ ms: Date.UTC(2024, 9, 10, 18, 15), rate: 60, playing: false }), 'v=2&t=20241010T1815Z');
  // Live writes no time, whatever the clock fields say.
  assert.equal(encodeV2(share({ live: true, ms: T, rate: 1 })), '');
  // A simulated event is not measured: a live view with one opens at the present, in real time.
  const ev = { key: 'sep2003_oct28', flare: 'X17', west: 60, tau: 600 };
  const qe = encodeV2(share({ live: true, event: ev }));
  assert.equal(qe, 'v=2&r=1&e=2003oct28_X17_W60_600');
  const s = dec(qe).share;
  assert.deepEqual([s.live, s.ms, s.rate, s.playing], [false, NOW, 1, true]);
});

test('time: minutes, or seconds when they are not zero; impossible dates are rejected', () => {
  assert.equal(writeTime(Date.UTC(2003, 9, 28, 11, 10)), '20031028T1110Z');
  assert.equal(writeTime(Date.UTC(2003, 9, 28, 11, 10, 5)), '20031028T111005Z');
  assert.equal(parseTime('20031028T1110Z'), Date.UTC(2003, 9, 28, 11, 10));
  assert.equal(parseTime('20031028t111005z'), Date.UTC(2003, 9, 28, 11, 10, 5));
  for (const bad of ['20250231T0000Z', '20251301T0000Z', '20250101T2400Z', '2025-01-01', '', null])
    assert.equal(parseTime(bad), null, String(bad));
  assert.equal(qMs(Date.UTC(2003, 9, 28, 11, 10, 5, 600)), Date.UTC(2003, 9, 28, 11, 10, 6));
});

test('a preset in l sets layers only, never the clock, the event or the camera', () => {
  for (const [name, slug] of Object.entries(PRESET_SLUGS)) {
    const { share: s } = dec(`v=2&l=${slug}`);
    assert.deepEqual(s, { ...defaultShare(NOW), layers: canonLayers(PRESETS[name].layers) }, slug);
  }
  assert.deepEqual(dec('v=2&l=none').share.layers, {});
});

test('layers: the shortest base and deltas', () => {
  assert.equal(writeLayers(EVERYTHING), '');
  assert.equal(writeLayers(PRESETS['Radiation belts'].layers), 'belts');
  assert.equal(writeLayers({ tp: [0, 1, 2], te: [0, 1, 2], sep: [0, 1] }), 'belts.sep01');
  assert.equal(writeLayers({}), 'none');
  assert.equal(writeLayers({ ...EVERYTHING, gcr_he: [] }), '~gcrhe');
  assert.equal(writeLayers({ tp: [1] }), 'none.tp1');
  assert.deepEqual(parseLayers('belts.sep01.~te'), { sep: [0, 1], tp: [0, 1, 2] });
  assert.deepEqual(parseLayers('~gcrhe.tp02'), canonLayers({ ...EVERYTHING, gcr_he: [], tp: [0, 2] }));
  // Unknown rows and bands are skipped, not fatal.
  assert.deepEqual(parseLayers('none.tp9.xx1.alb0.~nope'), { alb: [0] });
});

test('place, camera, orbit, conditions, event, pin, panel and card', () => {
  let s = dec('v=2&f=voyager1&c=400au_160_30').share;
  assert.equal(s.focus, 'voyager1');
  assert.deepEqual(s.cam, { dist: 400, az: 160, el: 30 });
  assert.equal(s.live, true);
  s = dec('v=2&c=30re_215_22').share;
  assert.equal(s.focus, 'earth');
  assert.ok(Math.abs(s.cam.dist - 30 * R_E_AU) < 1e-15);
  s = dec('v=2&f=iss&o=geo&c=1au_0_0').share;
  assert.deepEqual([s.follow, s.orbit, s.focus, s.cam], ['c_400_51.6', 'c_400_51.6', 'earth', null]);
  s = dec('v=2&o=molniya').share;
  assert.deepEqual([s.follow, s.orbit], [null, 'molniya']);
  s = dec('v=2&f=free_1.2_-0.5_0.01&c=0.3au_10_-5').share;
  assert.deepEqual([s.focus, s.free, s.cam.el], ['free', [1.2, -0.5, 0.01], -5]);
  s = dec('v=2&k=phi550_smax_dp4.5_bz-8').share;
  assert.deepEqual([s.phi, s.solar, s.Dp, s.Bz, s.userCond], [550, 'max', 4.5, -8, true]);
  s = dec('v=2&k=phi1100').share;
  assert.deepEqual([s.phi, s.Dp, s.Bz, s.userCond], [1100, 2, 0, false]);
  s = dec('v=2&e=1989oct19_X10_E30_7200').share;
  assert.deepEqual(s.event, { key: 'sep1989_oct19', flare: 'X10', west: -30, tau: 7200 });
  assert.equal(dec('v=2&e=nope_X1_W0_0').share.event, null);
  s = dec('v=2&pin=g_1.8_0.2_-0.4&u=dose&s=gcrp').share;
  assert.deepEqual(s.pin, { kind: 'near', g: [1.8, 0.2, -0.4] });
  assert.equal(s.panel, 'dose');
  assert.equal(s.spot, 'gcr_p');
  assert.deepEqual(dec('v=2&pin=h_1.01_0_0').share.pin, { kind: 'helio', p: [1.01, 0, 0] });
  assert.deepEqual(dec('v=2&d=field.~stars').share.ctx, [
    'field',
    'labels',
    'mp',
    'orbits',
    'probes',
    'sats',
    'spiral',
  ]);
});

test('a Moon link keeps the shelter and the time span', () => {
  const q = encodeV2(share({ focus: 'moon', panel: 'dose', wall: 'soil100', dur: '365.25' }));
  assert.equal(q, 'v=2&f=moon&w=soil100&h=1y&u=dose');
  const s = dec(q).share;
  assert.deepEqual([s.focus, s.wall, s.dur, s.panel], ['moon', 'soil100', '365.25', 'dose']);
  // a link without them, or with a damaged one, opens on the panel's defaults
  for (const old of ['v=2&f=moon&u=dose', 'v=2&f=moon&w=soil1&h=2y&u=dose', 'v=2&w=constructor&h=toString'])
    assert.deepEqual([dec(old).share.wall, dec(old).share.dur], [null, null], old);
});

test('the tour is the whole view', () => {
  assert.equal(encodeV2(share({ tour: 4, focus: 'mars', live: false, ms: 0 })), 'v=2&tour=5');
  assert.equal(dec('v=2&tour=5&f=mars').share.tour, 4);
  assert.equal(dec('v=2&tour=99').share.tour, null);
});

test('a damaged link still opens: malformed values fall back to the defaults', () => {
  const q =
    'v=2&t=yesterday&r=fast&f=pluto&c=far_x_y&o=leo&l=..~~.&d=~&k=phi_dp&e=_&pin=q_1_2&u=nope&s=zz&tour=x&extra=1';
  const { share: s, named } = dec(q);
  assert.equal(named, true);
  // None of the clock's keys reads, so nothing breaks live: the view opens on the present.
  assert.deepEqual(s, defaultShare(NOW));
});

test('names every object has (toString, constructor) are not slugs: a crafted link opens the default view', () => {
  for (const name of ['toString', 'constructor', 'valueOf', 'hasOwnProperty', '__proto__']) {
    const q = `v=2&f=${name}&o=${name}&s=${name}&e=${name}_X17_W60_0&l=${name}`;
    const { share: s } = dec(q);
    assert.deepEqual(s, defaultShare(NOW), name);
  }
  // the legacy reader takes an orbit by name too
  for (const name of ['toString', 'constructor', 'nope'])
    assert.equal(decodeLegacy(new URLSearchParams(`orbit=${name}`), NOW).state.orbit, 'c_400_51.6');
});

test('a damaged t or r is ignored and the view stays live; a key that reads still breaks it', () => {
  for (const q of [
    'v=2&t=2024',
    'v=2&t=20241310T1815Z',
    'v=2&r=fast',
    'v=2&p=0',
    'v=2&e=nope',
    'v=2&tour=99',
  ])
    assert.equal(dec(q).share.live, true, q);
  assert.equal(dec('v=2&t=garbage&r=3600').share.live, false, 'r reads');
  assert.equal(dec('v=2&t=garbage&r=3600').share.ms, NOW);
  assert.equal(dec('v=2&t=20241010T1815Z&r=x').share.live, false, 't reads');
  assert.equal(dec('v=2&t=20241010T1815Z&r=x').share.playing, false, 'a moment without a rate opens paused');
});

test('named: any view key skips the opening flight; presentation and developer keys do not', () => {
  for (const k of ['t', 'r', 'p', 'f', 'c', 'o', 'l', 'd', 'k', 'e', 'pin', 'u', 'tour', 's'])
    assert.equal(dec(`v=2&${k}=1`).named, true, k);
  for (const k of ['nohl', 'glow', 'debug', 'shot', 'hint']) assert.equal(dec(`v=2&${k}=1`).named, false, k);
});
