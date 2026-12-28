/**
 * applyShare(), the one path from a share state to the explorer (boot of a v2 link, Back and
 * Forward), run against a stand-in app that records what it was asked to do.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { applyShare } from '../src/boot.js';
import { decode } from '../src/state/url.js';

const NOW = Date.UTC(2026, 10, 22, 18, 40);

/**
 * A stand-in app with the explorer's state from `st`. follow() behaves as scene/flight.js's: it
 * places the probe at Earth only when it changes the focus. The probe records whether its panel's
 * place section (#p-where) was drawn, which only setLocation() does.
 */
function fakeApp(st) {
  const calls = [];
  const probe = {
    loc: 'earth',
    drawn: false,
    setLocation(key) {
      calls.push(['setLocation', key]);
      this.loc = key;
      this.drawn = true;
    },
    setOrbit: (k) => calls.push(['setOrbit', k]),
    setPin() {},
    open() {},
  };
  const el = { classList: { toggle() {}, add() {}, remove() {} } };
  const app = {
    st,
    probe,
    calls,
    $: () => el,
    dose: { isOpen: false, open() {}, close() {}, choose() {} },
    drawer: { isOpen: () => false, open() {}, close() {} },
    tour: null,
    spotId: null,
    camView: () => ({ dist: 1, az: 0, el: 0 }),
    isProbe: () => false,
    follow(key, opts) {
      calls.push(['follow', key, opts]);
      if (st.orbit !== key) {
        st.orbit = key;
        probe.setOrbit(key);
      }
      if (st.focus !== 'earth') {
        st.focus = 'earth';
        probe.setLocation('earth');
      }
      st.follow = key;
    },
    flyTo(key, opts) {
      calls.push(['flyTo', key, opts]);
      st.follow = null;
      st.focus = key;
      if (key !== 'free') probe.setLocation(key);
    },
  };
  const noop = [
    'goLive',
    'setTime',
    'setLive',
    'setRate',
    'setConditions',
    'setLayers',
    'setCtx',
    'stopEvent',
    'clearPin',
    'closeCard',
    'setSheet',
    'setLeft',
    'tourStep',
    'endTour',
    'spotlight',
    'syncUI',
  ];
  for (const k of noop) app[k] = () => {};
  return app;
}

test('a v2 link that follows an orbit opens with the probe panel placed at Earth', () => {
  globalThis.document ??= { body: { dataset: {} } };
  const link = decode(new URLSearchParams('v=2&f=iss'), NOW);
  const app = fakeApp(link.state);
  // The link's state already has the focus at Earth, so follow() alone never places the probe.
  assert.equal(app.st.focus, 'earth');
  applyShare(app, link.share, { instant: true, place: link.named });
  assert.equal(app.st.follow, 'c_400_51.6');
  assert.ok(app.probe.drawn, 'the orbit chips and tracker are drawn');
  assert.equal(app.probe.loc, 'earth');
  const order = app.calls.map((c) => c[0]);
  assert.ok(order.indexOf('setLocation') < order.indexOf('follow'), 'placed before the follow');
});

test('Back to a followed orbit from elsewhere places the probe once, by the flight', () => {
  globalThis.document ??= { body: { dataset: {} } };
  const link = decode(new URLSearchParams('v=2&f=iss'), NOW);
  const app = fakeApp({ ...link.state, focus: 'mars', orbit: 'geo' });
  app.probe.loc = 'mars';
  applyShare(app, link.share, { instant: false });
  assert.equal(app.st.follow, 'c_400_51.6');
  assert.equal(app.probe.loc, 'earth');
  assert.ok(app.probe.drawn);
});
