/**
 * Adjust inputs: the model inputs a visitor can set (φ, the trapped-belt epoch, the solar-wind
 * pressure and IMF Bz), in the Now card's Details under "What the model uses now". Each input
 * says who set it (the default, the measurement, a link, or you) and offers the way back ("Use
 * default", "Use measured"). They set the model of the 3D view, the probe and the dose panel; the
 * card's dose line is the server's and does not move.
 *
 * The scene publishes the inputs and their origins on RS_APP ('inputs'), so the card, loaded
 * first, can list them when there is no server dose.
 */
import { rsApp } from '../now/rsapp.js';
import { DEFAULT_PHI, DEFAULT_SOLAR } from '../state/schema.js';

/** Install the sliders on the app: publishes setConditions (a link's or history's) and publishInputs. */
export function installAdjust(app) {
  const { st, $ } = app;
  const rs = rsApp();
  // Who set each input. A value that differs from its default at boot came with the link.
  const origin = {
    phi: st.phi !== DEFAULT_PHI ? 'link' : 'default',
    solar: st.solar !== DEFAULT_SOLAR ? 'link' : 'default',
    wind: st.userCond ? 'link' : 'auto',
  };

  function onPhi(phi) {
    st.phi = phi;
    $('phiv').textContent = phi + ' MV';
  }
  function commitPhi() {
    app.store.touch('phi');
    app.rebuild((r) => ['iso', 'jov', 'albedo'].includes(r.kind));
    app.probe.dirty = true;
    app.legend();
  }
  function setSolar(solar) {
    st.solar = solar;
    $('solar').value = solar;
    app.store.touch('solar');
    app.rebuild((r) => r.kind === 'trapped');
    app.probe.dirty = true;
    app.legend();
  }

  $('phi').value = st.phi;
  $('phiv').textContent = st.phi + ' MV';
  $('solar').value = st.solar;
  $('phi').oninput = (e) => {
    onPhi(+e.target.value);
    origin.phi = st.phi === DEFAULT_PHI ? 'default' : 'you';
  };
  $('phi').onchange = () => {
    commitPhi();
    publishInputs();
  };
  $('solar').onchange = (e) => {
    setSolar(e.target.value);
    origin.solar = st.solar === DEFAULT_SOLAR ? 'default' : 'you';
    publishInputs();
  };
  $('dp').oninput = (e) => {
    st.userCond = true;
    st.Dp = +e.target.value;
    app.store.touch('Dp');
    $('dpv').textContent = st.Dp.toFixed(1) + ' nPa';
    $('dpv').dataset.live = '';
    app.earth._magnetopause(st.Dp, st.Bz);
    origin.wind = 'you';
    publishInputs();
  };
  $('bz').oninput = (e) => {
    st.userCond = true;
    st.Bz = +e.target.value;
    app.store.touch('Bz');
    $('bzv').textContent = st.Bz.toFixed(0) + ' nT';
    $('dpv').dataset.live = '';
    app.earth._magnetopause(st.Dp, st.Bz);
    origin.wind = 'you';
    publishInputs();
  };
  // "Use default" and "Use measured"
  $('nd-adjust').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-undo]');
    if (!b) return;
    const k = b.dataset.undo;
    if (k === 'phi') {
      onPhi(DEFAULT_PHI);
      $('phi').value = DEFAULT_PHI;
      commitPhi();
      origin.phi = 'default';
    } else if (k === 'solar') {
      setSolar(DEFAULT_SOLAR);
      origin.solar = 'default';
    } else if (k === 'wind') {
      st.userCond = false;
      app.store.touch('userCond');
      origin.wind = 'auto';
      $('dpv').dataset.live = 'x'; // forces liveConditions to redraw
      app.liveConditions();
    }
    publishInputs();
  });

  /**
   * Set the conditions a link or a history entry names, as the controls would: phi and the belt
   * model rebuild what depends on them; Dp and Bz set by hand hold the magnetopause, otherwise it
   * follows the measured solar wind again.
   */
  function setConditions({ phi, solar, Dp, Bz, userCond }) {
    const newPhi = phi !== st.phi,
      newSolar = solar !== st.solar;
    if (newPhi) origin.phi = phi === DEFAULT_PHI ? 'default' : 'link';
    if (newSolar) origin.solar = solar === DEFAULT_SOLAR ? 'default' : 'link';
    st.phi = phi;
    st.solar = solar;
    $('phi').value = phi;
    $('phiv').textContent = phi + ' MV';
    $('solar').value = solar;
    if (newPhi) app.rebuild((r) => ['iso', 'jov', 'albedo'].includes(r.kind));
    if (newSolar) app.rebuild((r) => r.kind === 'trapped');
    if (userCond) {
      if (!st.userCond || Dp !== st.Dp || Bz !== st.Bz) origin.wind = 'link';
      Object.assign(st, { userCond: true, Dp, Bz });
      $('dp').value = Dp;
      $('bz').value = Bz;
      $('dpv').textContent = Dp.toFixed(1) + ' nPa';
      $('bzv').textContent = Bz.toFixed(0) + ' nT';
      $('dpv').dataset.live = '';
      app.earth._magnetopause(Dp, Bz);
    } else if (st.userCond) {
      st.userCond = false;
      origin.wind = 'auto';
      app.liveConditions();
    }
    if (newPhi || newSolar) {
      app.probe.dirty = true;
      app.legend();
    }
    publishInputs();
  }

  /** The origin words beside each slider, and the inputs on RS_APP for the card. */
  function publishInputs() {
    const wind = origin.wind === 'auto' ? ($('dpv').dataset.live ? 'measured' : 'default') : origin.wind;
    const tag = (who, back) =>
      who === 'you' || who === 'link'
        ? `<span class="who">set by ${who === 'you' ? 'you' : 'the link'}</span><button type="button" class="lnk" data-undo="${back}">${back === 'wind' ? (rs.live && rs.live.summary ? 'Use measured' : 'Use default') : 'Use default'}</button>`
        : `<span class="who">${who}</span>`;
    $('org-phi').innerHTML = tag(origin.phi, 'phi');
    $('org-solar').innerHTML = tag(origin.solar, 'solar');
    $('org-wind').innerHTML = tag(wind, 'wind');
    rs.emit('inputs', {
      phi: st.phi,
      solar: st.solar,
      Dp: st.Dp,
      Bz: st.Bz,
      userCond: st.userCond,
      origin: { phi: origin.phi, solar: origin.solar, wind },
    });
  }

  publishInputs();
  const api = { setConditions, publishInputs };
  Object.assign(app, api);
  return api;
}
