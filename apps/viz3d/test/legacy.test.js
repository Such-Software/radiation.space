/**
 * Legacy addresses decode exactly as main.js read them before the split: the initial state, the
 * live rule, and the raw boot and developer parameters that boot.js acts on. The links are the
 * ones the quick start documents (site/wiki/quick-start.md) and the tour and preview tools use.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  decodeLegacy,
  LIVE_BREAKERS,
  BOOT_KEYS,
  DEV_KEYS,
  LEGACY_TOUR,
  legacyTourStop,
} from '../src/state/legacy.js';
import { TOUR } from '../src/layers.js';
import { decode } from '../src/state/url.js';

const NOW = Date.UTC(2026, 10, 22, 18, 40);
const dec = (q) => decodeLegacy(new URLSearchParams(q), NOW);
const DEFAULT_CTX = ['labels', 'mp', 'orbits', 'probes', 'sats', 'spiral', 'stars'];

test('the bare address opens live, at the present, with the default state', () => {
  const { version, state, boot, dev } = dec('');
  assert.equal(version, 1);
  assert.equal(state.live, true);
  assert.equal(state.ms, NOW);
  assert.equal(state.rate, 1);
  assert.equal(state.playing, true);
  assert.equal(state.scripted, false);
  assert.equal(state.highlights, true);
  assert.equal(state.glow, true);
  assert.equal(state.focus, 'earth');
  assert.equal(state.orbit, 'c_400_51.6');
  assert.equal(state.phi, 600);
  assert.deepEqual([...state.ctx].sort(), DEFAULT_CTX);
  assert.deepEqual([...state.on], []);
  assert.deepEqual(state.event, {
    key: 'sep2003_oct28',
    flare: 'X17',
    west: 60,
    neutrons: true,
    on: false,
    t0: 0,
  });
  assert.deepEqual(Object.keys(boot), BOOT_KEYS);
  assert.ok(Object.values(boot).every((v) => v === null));
  assert.deepEqual(Object.keys(dev), DEV_KEYS);
  assert.ok(Object.values(dev).every((v) => v === null));
});

test('live is the absence of t, rate, pause, event and tour; any of them opens at 60 s/s', () => {
  assert.deepEqual(LIVE_BREAKERS, ['t', 'rate', 'pause', 'event', 'tour']);
  for (const k of LIVE_BREAKERS) {
    const { state } = dec(`${k}=${k === 't' ? '2025-03-20' : '1'}`);
    assert.equal(state.live, false, k);
    if (k !== 'rate') assert.equal(state.rate, 60, k);
  }
  for (const q of ['nohl=1', 'glow=0', 'focus=iss', 'preset=Radiation%20belts', 'debug=1', 'phi=550']) {
    const { state } = dec(q);
    assert.equal(state.live, true, q);
    assert.equal(state.rate, 1, q);
    assert.equal(state.scripted, true, q); // any parameter is a scripted view
  }
});

test('time, rate and pause', () => {
  let s = dec('t=2025-03-20').state;
  assert.equal(s.ms, Date.parse('2025-03-20'));
  assert.equal(s.playing, true);
  s = dec('rate=3600').state;
  assert.equal(s.ms, NOW);
  assert.equal(s.rate, 3600);
  s = dec('pause=1&t=2025-03-20T12:00Z').state;
  assert.equal(s.playing, false);
  assert.equal(s.ms, Date.UTC(2025, 2, 20, 12));
  assert.equal(dec('rate=3600').boot.rate, '3600');
  assert.equal(dec('pause=1').boot.pause, '1');
});

test('focus, orbit, conditions and display flags', () => {
  assert.equal(dec('focus=free').state.focus, 'earth');
  assert.equal(dec('focus=voyager1').state.focus, 'voyager1');
  assert.equal(dec('focus=iss').state.focus, 'iss'); // boot.js resolves orbit names and follows
  assert.equal(dec('focus=iss').boot.focus, 'iss');
  assert.equal(dec('orbit=geo').state.orbit, 'geo');
  assert.equal(dec('phi=550').state.phi, 550);
  assert.deepEqual([...dec('ctx=field,stars').state.ctx], ['field', 'stars']);
  assert.equal(dec('nohl=1').state.highlights, false);
  assert.equal(dec('glow=0').state.glow, false);
  assert.equal(dec('glow=1').state.glow, true);
});

test('the quick-start links keep their boot actions as raw strings', () => {
  const b = dec('preset=Radiation%20belts&focus=earth&dist=0.0009&az=200&el=12&pause=1').boot;
  assert.equal(b.preset, 'Radiation belts');
  assert.deepEqual([b.focus, b.dist, b.az, b.el, b.pause], ['earth', '0.0009', '200', '12', '1']);
  const e = dec('event=sep2003_oct28&tau=7200');
  assert.deepEqual([e.boot.event, e.boot.tau], ['sep2003_oct28', '7200']);
  assert.equal(e.state.event.on, false); // boot.js starts it
  assert.equal(dec('tour=4').boot.tour, '4');
  assert.equal(dec('tour=0').boot.tour, '0'); // a truthy string: the tour opens at its first stop
  assert.equal(dec('follow=c_400_51.6').boot.follow, 'c_400_51.6');
  const o = dec(
    'group=Earth,Heliosphere&dose=1&pin=700,400&spot=gcr_p&help=1&hover=10,20&hint=1&welcome=1&flow=3',
  );
  assert.deepEqual(
    ['group', 'dose', 'pin', 'spot', 'help', 'hover', 'hint', 'welcome', 'flow'].map((k) => o.boot[k]),
    ['Earth,Heliosphere', '1', '700,400', 'gcr_p', '1', '10,20', '1', '1', '3'],
  );
});

test('developer parameters', () => {
  assert.deepEqual(dec('debug=1&gS=2&gT=0.1&gK=0.4').dev, { debug: '1', gS: '2', gT: '0.1', gK: '0.4' });
});

test('decode() takes legacy addresses to the legacy decoder', () => {
  const q = new URLSearchParams('tour=3&nohl=1');
  assert.deepEqual(decode(q, NOW), decodeLegacy(q, NOW));
});

test('an old tour=N opens the stop it named then, though Space weather now moved first', () => {
  const at = (n) => TOUR[legacyTourStop(String(n))].title;
  assert.equal(at(0), 'Space radiation, from interstellar space to low Earth orbit');
  assert.equal(at(4), 'Electrons from Jupiter');
  assert.equal(at(7), 'A solar storm');
  assert.equal(at(8), 'Dose and spectra');
  assert.equal(at(9), 'Space weather now');
  assert.equal(at(10), 'Your turn');
  assert.equal(LEGACY_TOUR.length, TOUR.length);
  assert.equal(legacyTourStop('x'), 0);
});

test('damaged legacy values fall back to their defaults: the link still opens', () => {
  const NOW = Date.parse('2026-11-22T12:00:00Z');
  const d = (q) => decodeLegacy(new URLSearchParams(q), NOW).state;
  assert.equal(d('t=garbage').ms, NOW);
  assert.equal(d('t=2025-13-45').ms, NOW);
  assert.equal(d('rate=abc').rate, 60);
  assert.equal(d('rate=-5').rate, 60);
  assert.equal(d('phi=x').phi, 600);
  assert.equal(d('t=2025-03-20').ms, Date.parse('2025-03-20'));
});
