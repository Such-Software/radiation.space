/**
 * The simulated clock: its rates, setting the time and the rate, playing and pausing, the
 * simulated solar event's start and stop, and the clock's advance each frame (frame step 1).
 *
 * Live is the present at real time. Pausing is a viewing action (live-ux 7.1): the scene's
 * motion stops and the clock with it, but the view stays live, and a link written now is still a
 * live link, for as long as the clock is within LIVE_WINDOW_MS of real time. A longer pause has
 * left the present behind: the clock is then a moment like any other. Playing again inside the
 * window returns to the present.
 */
import { lonDeg, helio } from './astro.js';

const D2R = Math.PI / 180;

// Clock rates. The top rate still shows the 13-month Jovian connection in a few minutes; faster
// clocks only blur the planets and spacecraft.
export const RATES = [1, 10, 60, 300, 900, 3600, 21600, 86400, 432000];
/**
 * The timeline's name for a rate: a multiple of real time up to 10×, then simulated time per
 * second ("10 min/s", "6 h/s", "5 days/s"). Pure.
 */
export function rateLabel(r) {
  const n = (x) => String(+x.toPrecision(2));
  if (r <= 10) return `${n(r)}×`;
  if (r < 3600) return `${n(r / 60)} min/s`;
  if (r < 86400) return `${n(r / 3600)} h/s`;
  return r === 86400 ? '1 day/s' : `${n(r / 86400)} days/s`;
}

/** How far behind real time a paused clock may fall and still be live (DECISIONS D12). */
export const LIVE_WINDOW_MS = 10 * 60e3;

/**
 * Whether a clock that is live stays live at `now`: always while it plays (it is the present),
 * and while paused for as long as it is within the live window. Pure.
 */
export const staysLive = ({ playing, ms }, now) => playing || now - ms <= LIVE_WINDOW_MS;

/**
 * Install the clock on the app: publishes setRate, stepRate, setTime, setPlaying, togglePlay,
 * startEvent, stopEvent.
 */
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
  /**
   * Play or pause. A pause keeps a live view live (the live window above); playing again while
   * it is still live returns the clock to the present.
   */
  function setPlaying(on) {
    if (on === st.playing) return;
    if (on && st.live) {
      app.goLive();
      return;
    }
    st.playing = on;
    app.store.touch('playing');
    app.syncBar();
  }
  const togglePlay = () => setPlaying(!st.playing);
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
  /**
   * Frame step 1: the clock follows the wall clock when live and playing, else runs at its rate
   * while playing. A paused live clock that has fallen out of the live window leaves live.
   */
  function update({ dt }) {
    if (app.storm?.active) app.storm.update(dt);
    else if (st.live) {
      if (st.playing) st.ms = Date.now();
      else if (!staysLive(st, Date.now())) {
        app.setLive(false);
        app.syncBar();
      }
    } else if (st.playing) st.ms += dt * st.rate * 1000;
    if (st.animate) st.flow += dt;
  }
  const api = { setRate, stepRate, setTime, setPlaying, togglePlay, startEvent, stopEvent };
  Object.assign(app, api);
  return { ...api, update };
}
