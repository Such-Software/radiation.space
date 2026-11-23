/**
 * Live conditions in the 3D view: going live, leaving live, and the magnetopause following the
 * solar wind measured at L1. The data come from this site's own /live/ directory through the one
 * poll the page's first script made (RS_APP.live, now/entry.js); the Now card shows them.
 */
import { createLive, fresh } from '../live.js';
import { rsApp } from '../now/rsapp.js';

/** Install live conditions on the app: publishes goLive, setLive, liveConditions. */
export function installLive(app) {
  const { st, $ } = app;
  const DP_DEFAULT = 2.0;
  const BZ_DEFAULT = 0.0;
  const rs = rsApp();
  // The first script's poll; a page without it (a test, an old cached first script) makes its own.
  const live = (rs.live ||= createLive());
  function goLive() {
    st.ms = Date.now();
    st.playing = true;
    st.rate = 1;
    st.live = true;
    app.store.touch('live', { nav: true });
    app.buildOrbits();
    app.probe.dirty = true;
    app.syncBar();
    liveConditions();
  }
  function setLive(on) {
    if (st.live === on) return;
    st.live = on;
    app.store.touch('live');
    liveConditions();
  }
  /** Live, the magnetopause follows the solar wind measured at L1; otherwise the sliders rule. */
  function liveConditions() {
    if (st.userCond) return;
    const s = live.summary;
    const w = st.live && fresh(s, 'wind');
    const m = st.live && fresh(s, 'mag');
    const dp =
      w && w.pressure > 0 ? Math.min(20, Math.max(0.5, Math.round(w.pressure * 10) / 10)) : DP_DEFAULT;
    const bz = m && m.bz != null ? Math.min(10, Math.max(-20, Math.round(m.bz * 10) / 10)) : BZ_DEFAULT;
    if (dp === st.Dp && bz === st.Bz && !!w === !!$('dpv').dataset.live) return;
    st.Dp = dp;
    st.Bz = bz;
    $('dp').value = dp;
    $('bz').value = bz;
    $('dpv').textContent = dp.toFixed(1) + ' nPa' + (w ? ' · live' : '');
    $('bzv').textContent = (bz > 0 ? '+' : '') + bz.toFixed(1) + ' nT' + (m ? ' · live' : '');
    $('dpv').dataset.live = w ? '1' : '';
    app.earth._magnetopause(st.Dp, st.Bz);
    app.publishInputs?.();
  }
  live.subscribe(() => liveConditions());
  setInterval(liveConditions, 30e3);
  rs.actions.goLive = goLive;
  const api = { goLive, setLive, liveConditions };
  Object.assign(app, api);
  return api;
}
