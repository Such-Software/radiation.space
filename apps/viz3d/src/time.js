/**
 * The simulated clock: its rates, setting the time and the rate, the simulated solar event's
 * start and stop, and the clock's advance each frame (frame step 1).
 */
import { lonDeg, helio } from './astro.js';

const D2R = Math.PI / 180;

// Clock rates. The top rate still shows the 13-month Jovian connection in a few minutes; faster
// clocks only blur the planets and spacecraft.
export const RATES = [1, 10, 60, 300, 900, 3600, 21600, 86400, 432000];
export const RATE_TXT = [
  '1 s/s',
  '10 s/s',
  '1 min/s',
  '5 min/s',
  '15 min/s',
  '1 h/s',
  '6 h/s',
  '1 day/s',
  '5 days/s',
];

/** Install the clock on the app: publishes setRate, stepRate, setTime, startEvent, stopEvent. */
export function installTime(app) {
  const { st } = app;
  function setRate(r) {
    st.rate = Math.min(Math.max(r, RATES[0]), RATES[RATES.length - 1]);
    app.store.touch('rate');
    if (st.rate !== 1) app.setLive(false);
    app.syncBar();
  }
  function stepRate(d) {
    let i = RATES.findIndex((x) => x >= st.rate);
    if (i < 0) i = RATES.length - 1;
    setRate(RATES[Math.max(0, Math.min(RATES.length - 1, i + d))]);
  }
  function setTime(ms) {
    st.ms = ms;
    app.store.touch('ms', { nav: true });
    app.setLive(false);
    app.buildOrbits();
    app.probe.dirty = true;
    app.syncBar();
  }
  /** Start the simulated event at clock time t0 (now by default): the flare site is fixed then. */
  function startEvent(t0 = st.ms) {
    st.event.on = true;
    st.event.t0 = t0;
    st.event.lonSrc = (lonDeg(helio('earth', t0)) + st.event.west) * D2R;
    app.store.touch('event');
    app.probe.dirty = true;
    app.syncUI();
  }
  function stopEvent() {
    st.event.on = false;
    app.store.touch('event');
    app.probe.dirty = true;
    app.syncUI();
  }
  /** Frame step 1: the clock follows the wall clock when live, else runs at its rate while playing. */
  function update({ dt }) {
    if (st.live) st.ms = Date.now();
    else if (st.playing) st.ms += dt * st.rate * 1000;
    if (st.animate) st.flow += dt;
  }
  const api = { setRate, stepRate, setTime, startEvent, stopEvent };
  Object.assign(app, api);
  return { ...api, update };
}
