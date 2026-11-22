/**
 * The address bar's write policy (architecture 4.7): navigational changes push, everything else
 * replaces after a pause, at most once a second with a trailing write, and nothing is written
 * when the address already says it. Also the address side of state/url.js: which decoder a link
 * gets, the share state of the explorer, and the parameters a tab keeps.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createHistoryPolicy,
  SETTLE_MS,
  CAMERA_SETTLE_MS,
  REPLACE_INTERVAL_MS,
  PUSH_MERGE_MS,
} from '../src/state/history.js';
import { decode, versionOf, toShareState, addressQuery, encode } from '../src/state/url.js';
import { decodeLegacy } from '../src/state/legacy.js';
import { initialState, HOME_CAM } from '../src/state/schema.js';

/** A fake tab and clock: what the policy wrote, and timers that run when the clock is advanced. */
function harness() {
  let t = 1e6,
    view = '',
    shown = '';
  const timers = new Map();
  let id = 0;
  const log = [];
  const policy = createHistoryPolicy({
    query: () => view,
    current: () => shown,
    push: (q) => {
      log.push(['push', q, t]);
      shown = q;
    },
    replace: (q) => {
      log.push(['replace', q, t]);
      shown = q;
    },
    now: () => t,
    setTimeout: (f, ms) => {
      timers.set(++id, { f, at: t + ms });
      return id;
    },
    clearTimeout: (k) => timers.delete(k),
  });
  const advance = (ms) => {
    const end = t + ms;
    for (;;) {
      const next = [...timers.entries()].sort((a, b) => a[1].at - b[1].at)[0];
      if (!next || next[1].at > end) break;
      timers.delete(next[0]);
      t = next[1].at;
      next[1].f();
    }
    t = end;
  };
  return {
    policy,
    log,
    advance,
    set view(q) {
      view = q;
    },
    get shown() {
      return shown;
    },
  };
}

test('a navigational change pushes at once; the same address is never written twice', () => {
  const h = harness();
  h.view = 'v=2&f=mars';
  h.policy.push();
  assert.deepEqual(
    h.log.map(([k, q]) => [k, q]),
    [['push', 'v=2&f=mars']],
  );
  h.advance(PUSH_MERGE_MS + 1);
  h.policy.push();
  h.policy.replace();
  h.advance(5000);
  assert.equal(h.log.length, 1);
});

test('two pushes a moment apart make one entry', () => {
  const h = harness();
  h.view = 'v=2&f=mars';
  h.policy.push();
  h.advance(100);
  h.view = 'v=2&f=venus';
  h.policy.push();
  assert.deepEqual(
    h.log.map(([k]) => k),
    ['push', 'replace'],
  );
  assert.equal(h.shown, 'v=2&f=venus');
});

test('other changes replace after the settle time, debounced', () => {
  const h = harness();
  h.view = 'v=2&l=belts';
  h.policy.replace();
  h.advance(SETTLE_MS - 1);
  assert.equal(h.log.length, 0);
  h.view = 'v=2&l=storm';
  h.policy.replace(); // a further change restarts the wait
  h.advance(SETTLE_MS - 1);
  assert.equal(h.log.length, 0);
  h.advance(1);
  assert.deepEqual(
    h.log.map(([k, q]) => [k, q]),
    [['replace', 'v=2&l=storm']],
  );
});

test('the camera waits longer, for its damping to settle', () => {
  const h = harness();
  h.view = 'v=2&c=20re_10_10';
  h.policy.replace(CAMERA_SETTLE_MS);
  h.advance(CAMERA_SETTLE_MS - 1);
  assert.equal(h.log.length, 0);
  h.advance(1);
  assert.equal(h.log.length, 1);
});

test('at most one replace per interval, with a trailing write of the latest view', () => {
  const h = harness();
  for (let i = 0; i < 100; i++) {
    h.view = `v=2&c=${i + 1}re_0_0`;
    h.policy.replace(0);
    h.advance(50);
  }
  h.advance(REPLACE_INTERVAL_MS);
  const times = h.log.map(([, , t]) => t);
  for (let i = 1; i < times.length; i++) assert.ok(times[i] - times[i - 1] >= REPLACE_INTERVAL_MS);
  assert.ok(h.log.length <= 6, `${h.log.length} writes in 5 s`);
  assert.equal(h.shown, 'v=2&c=100re_0_0');
});

test('a push cancels a pending replace (the entry it writes holds the whole view)', () => {
  const h = harness();
  h.view = 'v=2&l=belts';
  h.policy.replace();
  h.view = 'v=2&f=mars&l=belts';
  h.policy.push();
  h.advance(5000);
  assert.deepEqual(
    h.log.map(([k]) => k),
    ['push'],
  );
});

test('flush writes a pending replace now', () => {
  const h = harness();
  h.view = 'v=2&l=belts';
  h.policy.replace();
  assert.equal(h.policy.pending, true);
  h.policy.flush();
  assert.equal(h.shown, 'v=2&l=belts');
  assert.equal(h.policy.pending, false);
});

const NOW = Date.UTC(2026, 10, 22, 18, 40);

test('v=2 selects the v2 decoder; anything else is a legacy link, decoded as before', () => {
  assert.equal(versionOf(new URLSearchParams('v=2&f=mars')), 2);
  assert.equal(versionOf(new URLSearchParams('v=3')), 2);
  for (const q of ['', 'v=1', 'v=x', 'focus=mars', 'f=mars'])
    assert.equal(versionOf(new URLSearchParams(q)), 1, q);
  const legacy = new URLSearchParams('focus=mars&f=venus&nohl=1');
  assert.deepEqual(decode(legacy, NOW), decodeLegacy(legacy, NOW));
  // With v=2 the legacy keys are ignored.
  const v2 = decode(new URLSearchParams('v=2&focus=mars&preset=Overview&rate=3600'), NOW);
  assert.equal(v2.version, 2);
  assert.equal(v2.share.focus, 'earth');
  assert.equal(v2.state.live, true);
});

test('a v2 link gives the initial state, the boot actions and the scripted rule', () => {
  const l = decode(
    new URLSearchParams('v=2&t=20031028T1110Z&r=600&k=phi550_smax_dp6_bz-12&nohl=1&glow=0'),
    NOW,
  );
  const s = l.state;
  assert.deepEqual(
    [s.live, s.ms, s.rate, s.playing, s.phi, s.solar, s.Dp, s.Bz, s.userCond],
    [false, Date.UTC(2003, 9, 28, 11, 10), 600, true, 550, 'max', 6, -12, true],
  );
  assert.deepEqual([s.highlights, s.glow, s.scripted], [false, false, false]);
  assert.deepEqual(Object.keys(s).sort(), Object.keys(initialState(NOW)).sort());
  assert.equal(l.named, true);
  const shot = decode(new URLSearchParams('v=2&shot=1&hint=1&flow=3'), NOW);
  assert.deepEqual([shot.shot, shot.state.scripted, shot.named], [true, true, false]);
  assert.deepEqual([shot.boot.hint, shot.boot.flow], ['1', '3']);
  // A followed orbit is also the probe's orbit; boot.js follows it.
  const iss = decode(new URLSearchParams('v=2&f=iss'), NOW);
  assert.deepEqual(
    [iss.state.orbit, iss.state.focus, iss.share.follow],
    ['c_400_51.6', 'earth', 'c_400_51.6'],
  );
  // The event's choices are in the state; boot.js starts it.
  const ev = decode(new URLSearchParams('v=2&e=1989oct19_X10_E30_7200'), NOW).state.event;
  assert.deepEqual(ev, { key: 'sep1989_oct19', flare: 'X10', west: -30, neutrons: true, on: false, t0: 0 });
});

test('toShareState reads the explorer state and what lives outside it', () => {
  const st = initialState(NOW);
  st.on = new Set(['tp|2', 'tp|0', 'te|1']);
  Object.assign(st, { live: false, ms: NOW, rate: 3600, playing: false });
  st.event = { ...st.event, on: true, t0: NOW - 7200e3 };
  const s = toShareState(st, { cam: HOME_CAM, panel: 'dose', tour: null, spot: 'tp' });
  assert.deepEqual(s.layers, { tp: [0, 2], te: [1] });
  assert.equal(s.event.tau, 7200);
  assert.equal(s.free, null);
  assert.equal(
    encode(s),
    'v=2&t=20261122T1840Z&r=3600&p=1&l=none.tp02.te1&e=2003oct28_X17_W60_7200&u=dose&s=tp',
  );
  // The live default state, at the home camera, is the bare address.
  assert.equal(encode(toShareState(initialState(NOW), { cam: HOME_CAM })), 'v=2&l=none');
  const dflt = initialState(NOW);
  dflt.on = new Set(['sw|0', 'gcr_p|1', 'gcr_he|1', 'gcr_hz|1', 'acr|1', 'jov|1', 'tp|1', 'te|1', 'alb|0']);
  assert.equal(encode(toShareState(dflt, { cam: HOME_CAM })), '');
});

test('the address keeps the tab’s presentation and developer parameters, verbatim', () => {
  const s = toShareState(initialState(NOW), { cam: HOME_CAM });
  s.focus = 'mars';
  const here = new URLSearchParams('v=2&f=venus&nohl=1&debug=1&glow=0&focus=x&gS=1.5');
  assert.equal(addressQuery(s, here), 'v=2&f=mars&c=30re_215_22&l=none&nohl=1&glow=0&debug=1&gS=1.5');
  // The live default with presentation parameters only.
  s.focus = 'earth';
  s.layers = {
    sw: [0],
    gcr_p: [1],
    gcr_he: [1],
    gcr_hz: [1],
    acr: [1],
    jov: [1],
    tp: [1],
    te: [1],
    alb: [0],
  };
  assert.equal(addressQuery(s, new URLSearchParams('nohl=1')), 'nohl=1');
  assert.equal(addressQuery(s, new URLSearchParams('')), '');
});
