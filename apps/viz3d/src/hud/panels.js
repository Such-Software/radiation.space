/**
 * The probe panel (spectra at the focused body, an orbit or a pinned point) and the dose panel,
 * wired to the rest of the explorer, and the dose strip that sums up the selected orbit.
 */
import { Probe } from '../probe.js';
import { DosePanel, orbitDose, wallText } from '../dose.js';
import { ORBIT_CLASSES, ORBIT_BY_KEY } from '../orbits.js';
import { esc } from '../ui.js';
import { locate } from '../scene/probes3d.js';
import * as SR from '../../../../model/index.js';

// Measured doses shown beside the model for the same orbit. Values and sources: data/provenance.json.
const MEASURED = {
  'c_400_51.6': {
    range: '0.20–0.36',
    tip: '<b>Measured: 0.20 to 0.36 mGy/day</b><br>Passive dosimeters at 11 places in the Columbus module (Berger et al. 2016, DOSIS).',
  },
};

/** Install the panels on the app: publishes probe and dose; update(F) is frame step 21. */
export function installPanels(app) {
  const { st, $ } = app;
  const probe = new Probe($('probe'), () => st);
  probe.locate = locate;
  probe.onAct = (act) => {
    if (act === 'now') app.goLive();
    if (act === 'cruise') {
      st.playing = true;
      app.setRate(86400);
    }
  };
  probe.orbit = st.orbit;
  probe.onOrbitSelect = (k) => app.selectOrbit(k, { quiet: true });
  probe.onOrbitHover = (k) => {
    app.chipHover = k;
  };
  probe.onFollow = (k) => {
    if (st.follow) app.stopFollow();
    else app.follow(k);
  };
  probe.onSlow = (k) => app.setRate(app.followRate(k));
  // Shielding for the strip: the station's as-built distribution on the ISS orbit, otherwise 10 g/cm2 Al
  const stripWall = (key) => (key === 'c_400_51.6' ? SR.ISS_INTERIOR.id : 10);
  const dose = new DosePanel($('dose'));
  probe.onResult = (raw, where, flags, evi) => {
    dose.defaultWall(probe.loc === 'earth' ? stripWall(probe.orbit) : 10);
    dose.update(raw, where, flags, evi);
    doseStrip(raw, evi);
  };
  function doseStrip(raw, evi) {
    const el = $('dstrip');
    if (probe.loc !== 'earth') {
      el.hidden = true;
      return;
    }
    const o = ORBIT_BY_KEY[st.orbit],
      c = ORBIT_CLASSES[o.cls],
      wall = stripWall(o.key),
      d = orbitDose(raw, wall),
      m = MEASURED[o.key],
      f = (v) => (v >= 10 ? v.toFixed(0) : v >= 1 ? v.toFixed(1) : v.toFixed(2));
    el.hidden = false;
    el.style.setProperty('--oc', c.css);
    el.innerHTML =
      `<span class="on" data-tip="<b>${esc(o.label)}</b><br>${esc(c.name)}"><i></i><b>${esc(o.name)}</b><span class="cls">${o.cls}</span></span>` +
      `<span class="dval" data-tip="<b>Model: absorbed dose, ${esc(wallText(wall))}</b><br>Orbit average${evi && evi.on ? ' at the event peak' : ''}, in water. Dose equivalent to blood-forming organs a further 5 g/cm² deep: ${f(d.mSv)} mSv/day. Expected accuracy: a factor of 2 to 3.">` +
      `<b>${f(d.mGy)}</b> mGy/day <span class="m">model</span></span>` +
      (m
        ? `<span class="dval meas" data-tip="${esc(m.tip)}"><b>${m.range}</b> <span class="m">measured</span></span>`
        : '') +
      `<button class="btn sm" id="dstrip-more">Dose details</button>`;
    $('dstrip-more').onclick = () => {
      app.closeCard();
      dose.open();
    };
  }
  dose.onStartEvent = () => $('go').click();
  probe.onDose = () => {
    app.closeCard();
    dose.toggle();
  };
  probe.onUnpin = () => app.clearPin();
  Object.assign(app, { probe, dose });
  /** Frame step 21: the probe recomputes when its inputs changed or its clock moved on. */
  function update() {
    probe.tick();
  }
  return { probe, dose, update };
}
