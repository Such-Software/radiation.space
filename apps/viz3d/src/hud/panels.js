/**
 * The Dose and spectra drawer (live-ux 5.5): one panel on the right for the numbers about a place,
 * under one head that names the place, with a Dose tab (dose.js) and a Spectra tab (probe.js). It
 * opens from the toolbar, the D key, an orbit ring or a probe pin, and a
 * link (`u=dose`, `u=spectra`); on a phone it is the Dose sheet.
 *
 * Both tabs read the model through the model engine (apps/shared/engine: a Web Worker where the
 * browser allows one, so a place's spectra never stall the scene); the probe's scenario takes Kp measured
 * by NOAA while the clock is live (architecture T16), the value the Now card's dose uses.
 */
import { Probe } from '../probe.js';
import { DosePanel, MEASURED, MOON_WALLS, WALLS } from '../dose.js';
import { createEngine } from '../../../shared/engine/client.js';
import { locate } from '../scene/probes3d.js';
import { isValid, kpForProbe, phiForProbe, KP_DEFAULT } from '../now/derived.js';
import { rsApp } from '../now/rsapp.js';
import { spectrumOf } from '../live/dosehistory.js';
import { tapTips } from '../ui.js';
import { say } from '../words.js';
import * as SR from '../../../../model/index.js';

const ISS = 'c_400_51.6';
// Kp for the probe lives beside the Now card's inputs, which list the same value (now/derived.js).
export { kpForProbe, KP_DEFAULT };

/**
 * Why the dose tab's numbers are not the Now card's ISS dose, or null when they are (live-ux 3.4
 * rule 2). Only at the card's place, the ISS orbit: elsewhere there is no Now value to compare.
 * `phi` is { value, origin }, `server` the derived product's compact inputs. Pure.
 */
export function notNowReason({ atIss, wall, live, event, phi, solar, server }) {
  if (!atIss) return null;
  const why = [];
  if (event) why.push('a simulated event is running');
  if (!live) why.push('the clock is not live');
  if (phi.origin === 'you' || phi.origin === 'link')
    why.push(`φ set by ${phi.origin === 'you' ? 'you' : 'the link'}`);
  else if (
    server &&
    server.phi &&
    Number.isFinite(server.phi[0]) &&
    Math.abs(server.phi[0] - phi.value) > 0.5
  )
    why.push(`φ ${phi.value} MV here, ${Math.round(server.phi[0])} MV for the card`);
  if (solar.origin === 'you' || solar.origin === 'link')
    why.push(`belts set by ${solar.origin === 'you' ? 'you' : 'the link'}`);
  if (wall !== SR.ISS_INTERIOR.id) why.push('a different wall');
  return why.length ? why.join(', ') : null;
}

/** Install the drawer on the app: publishes probe, dose and drawer ({ open, close, toggle, tab }). */
export function installPanels(app) {
  const { st, $ } = app;
  const rs = rsApp();
  const engine = createEngine();
  const el = $('drawer');
  let tab = 'dose';

  const probe = new Probe({ where: $('dr-where'), body: $('probe') }, () => st, engine);
  const dose = new DosePanel($('dose'), engine);
  probe.locate = locate;
  probe.isVisible = () => isOpen() && tab === 'spectra';
  dose.isVisible = () => isOpen() && tab === 'dose';
  // Off live, the inputs of the server's dose at the clock's time (live/dosehistory.js)
  const replay = () => (st.live ? null : app.replayDose?.() || null);
  probe.kp = () =>
    kpForProbe({ live: st.live, summary: rs.live && rs.live.summary, now: Date.now(), replay: replay() });
  // Live, the drawer computes the present the Now card's dose does: the server's φ unless the
  // visitor or the link set one (now/derived.js phiForProbe).
  probe.phi = () =>
    phiForProbe({
      live: st.live,
      summary: rs.live && rs.live.summary,
      now: Date.now(),
      phi: st.phi,
      origin: (rs.last('inputs') || { origin: {} }).origin.phi,
      replay: replay(),
    });
  // A solar particle event the server measured: live, the one in the Now card's dose; off live,
  // the one of its dose at the clock's time. The probe uses it when no simulated event is on.
  probe.sep = () => {
    const s = rs.live && rs.live.summary;
    const d = st.live ? (s && s.derived && isValid(s.derived, Date.now()) ? s.derived : null) : replay();
    const sep = d && d.inputs && d.inputs.sep;
    const spectrum = spectrumOf(sep);
    return spectrum ? { spectrum, since: sep.since || null } : null;
  };
  // the check against measurement is the ISS orbit's absorbed dose inside the station
  probe.stripWall = (p) => (p.loc === 'earth' && MEASURED[p.orbit] ? SR.ISS_INTERIOR.id : null);
  probe.onPlace = ({ eyebrow, name, detail }) => {
    $('dr-eyebrow').textContent = eyebrow;
    $('dr-name').innerHTML = say(name);
    $('dr-detail').innerHTML = say(detail || '');
    $('dr-detail').hidden = !detail;
  };
  probe.onAct = (act) => {
    if (act === 'now') app.goLive();
    if (act === 'cruise') {
      app.setPlaying(true);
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
  probe.onUnpin = () => app.clearPin();
  probe.onOpen = () => open();
  // Shielding the place calls for: the station's as-built distribution on the ISS orbit, otherwise 10 g/cm2 Al
  // and under 2 m of soil on the Moon, so that the panel opens on the surface against a shelter
  const placeWall = (p) =>
    p.onMoon() ? 'soil200' : p.loc === 'earth' && p.orbit === ISS ? SR.ISS_INTERIOR.id : 10;
  probe.onResult = (out, where, flags, evi) => {
    app.sampling?.result(evi);
    dose.setWalls(probe.onMoon() ? MOON_WALLS : WALLS);
    dose.defaultWall(placeWall(probe));
    dose.update(out, where, flags, { ...evi, place: probe.loc === 'earth' ? probe.orbit : null });
  };
  dose.onChoice = () => app.store.touch('dose');
  dose.needsSummary = () => !!app.sampling?.modeled;
  dose.onSummary = (total, context) => app.sampling?.dose(total, context);
  dose.onStartEvent = () => app.simulateEvent();
  probe.onFail = (text) => {
    app.sampling?.fail();
    dose.fail(text);
  };
  dose.reconcile = ({ wall }) => {
    const inputs = rs.last('inputs') || { origin: {} };
    const s = rs.live && rs.live.summary;
    const d = s && s.derived && isValid(s.derived, Date.now()) ? s.derived : null;
    return notNowReason({
      atIss: probe.loc === 'earth' && probe.orbit === ISS,
      wall,
      live: st.live,
      event: st.event.on,
      phi: { value: probe.phi().value, origin: inputs.origin.phi },
      solar: { value: st.solar, origin: inputs.origin.solar },
      server: d && d.inputs,
    });
  };

  // ------------------------------------------------------------ open, close, tabs
  function isOpen() {
    return !!document.body.dataset.right;
  }
  function setTab(t) {
    tab = t === 'spectra' ? 'spectra' : 'dose';
    $('dr-t-dose').setAttribute('aria-selected', String(tab === 'dose'));
    $('dr-t-spectra').setAttribute('aria-selected', String(tab === 'spectra'));
    $('dose').hidden = tab !== 'dose';
    $('probe').hidden = tab !== 'spectra';
    if (isOpen()) {
      document.body.dataset.right = tab;
      announce();
      shown();
    }
  }
  function shown() {
    if (tab === 'dose') dose.shown();
    else {
      probe.draw();
      probe.track(st, true);
    }
  }
  function announce() {
    rs.emit('panels', { left: document.body.dataset.left || '', right: document.body.dataset.right || '' });
  }
  /** Open the drawer, on tab `t` if given (else the last one). */
  function open(t) {
    if (t) setTab(t);
    if (isOpen()) return;
    app.closeCard?.();
    document.body.dataset.right = tab;
    el.hidden = false;
    app.panelOpened?.('right');
    announce();
    shown();
  }
  function close() {
    if (!isOpen()) return;
    delete document.body.dataset.right;
    el.hidden = true;
    announce();
  }
  const toggle = (t) => (isOpen() && (!t || t === tab) ? close() : open(t));
  $('dr-x').onclick = () => close();
  $('dr-tabs').onclick = (e) => {
    const b = e.target.closest('[role="tab"]');
    if (b) setTab(b.id === 'dr-t-spectra' ? 'spectra' : 'dose');
  };
  $('dr-tabs').onkeydown = (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    setTab(tab === 'dose' ? 'spectra' : 'dose');
    $(tab === 'dose' ? 'dr-t-dose' : 'dr-t-spectra').focus();
    e.preventDefault();
  };
  setTab('dose');
  el.hidden = true;
  // the dose ladders' references and bar segments explain themselves on a tap, without hover
  tapTips($('dose'));

  // A new summary can bring a new measured Kp: recompute when it changed.
  let kpWas = null;
  rs.live?.subscribe?.(() => {
    const k = probe.kp().value;
    if (kpWas !== null && k !== kpWas) probe.dirty = true;
    kpWas = k;
  });
  rs.on('inputs', () => dose.isOpen && dose.render());

  const drawer = {
    open,
    close,
    toggle,
    setTab,
    isOpen,
    get tab() {
      return tab;
    },
  };
  rs.actions.dose = () => toggle();
  // The dose panel's old entry points, for the code that still calls them
  Object.assign(dose, {
    open: () => open('dose'),
    close,
    toggle: () => toggle('dose'),
  });
  Object.assign(app, { probe, dose, drawer });
  /** Frame step 21: the probe recomputes when its inputs changed or its clock moved on. */
  function update() {
    probe.tick();
  }
  return { probe, dose, drawer, update };
}
