/**
 * The probe: the model's spectra at a place (the focused body, an Earth orbit, a pinned point or
 * free space at a distance from the Sun), optionally inside an aluminum wall, for the Spectra tab
 * of the Dose and spectra drawer (hud/panels.js). It also says where the drawer is: the place line
 * and its controls (the orbit chips and Follow, the pin, the distance from the Sun).
 *
 * The model runs in the engine (apps/shared/engine, architecture 5): one `probe` call per place and time,
 * latest wins, and a result for a place the visitor already left is dropped. The scenario is
 * probeScenario with the inputs of the server's dose when it has them (architecture T16): live,
 * its Kp, φ and the spectrum of a solar particle event in progress; off live, the same from its
 * history at the clock's time (hud/panels.js, live/dosehistory.js). The spectrum and the
 * orbit tracker are drawn by the shared chart component (apps/shared/chart, chart.md T7), in the
 * component colors of apps/shared/palette.js.
 */
import * as SR from '../../../model/index.js';
import ORBITS from '../../../data/orbit_data.json' with { type: 'json' };
import { helio, lonDeg, PLANETS } from './astro.js';
import {
  ORBIT_DEFS,
  ORBIT_BY_KEY,
  stateAt,
  stateAtMag,
  geoToMag,
  pointEntry,
  profile,
  period,
  windowSec,
} from './orbits.js';
import TRAPPED from '../../../data/trapped.json' with { type: 'json' };
import { probeScenario } from '../../shared/scenario.js';
import { createChart } from '../../shared/chart/chart.js';
import { colorOf, dashOf } from '../../shared/palette.js';
import { fmt } from '../../shared/format.js';
import { esc } from './ui.js';
import { say } from './words.js';
import { term } from '../../shared/terms/term.js';
import { kpText } from '../../shared/kp.js';

/** The wall thicknesses of the Geant4 shell table (data/shield_data.json), g/cm² Al. */
export const SHELLS = [0.3, 1, 3, 10, 30, 60, 100];

/** Component id -> legend label, in legend order. */
const COMP = {
  gcr: 'Cosmic rays',
  acr: 'Anomalous cosmic rays',
  jovian: 'Jupiter electrons',
  sep: 'Solar storm',
  solar_n: 'Solar neutrons',
  trapped: 'Trapped',
  trapped_acr: 'Trapped anomalous cosmic rays',
  albedo: 'From the atmosphere',
  secondary: 'Made in the wall',
  moon: 'From the ground',
  moon_sep: 'From the ground (storm)',
  cxb: 'X-ray background',
  solar: 'Sun',
  flare: 'Flare, soft X-rays',
  flare_hxr: 'Flare, hard X-rays',
  flare_lines: 'Flare, gamma lines',
  solar_wind: 'Solar wind',
  geo_plasma: 'Geostationary plasma',
};
const SPECIES = [
  ['H', 'Protons', 'Protons'],
  ['He', 'Helium', 'Helium, per nucleon'],
  ['O', 'Oxygen', 'Oxygen, per nucleon'],
  ['Fe', 'Iron', 'Iron, per nucleon'],
  ['e-', 'Electrons', 'Electrons'],
  ['n', 'Neutrons', 'Neutrons'],
  ['gamma', 'Photons', 'Photons, from sunlight to gamma rays'],
  ['pi', 'Pions', 'Charged pions, only made inside a spacecraft wall'],
];
/** Energy range drawn per species, MeV (or MeV/n). */
const XR = {
  H: [0.1, 1e5],
  He: [1, 1e5],
  O: [1, 1e5],
  Fe: [1, 1e5],
  'e-': [0.01, 1e5],
  n: [1e-8, 1e4],
  gamma: [1e-3, 1e4],
  pi: [1, 1e5],
};
/** The unit of an integral flux, in words. */
const FLUX = 'per cm² per second';
const perNucleon = (sp) => ['He', 'O', 'Fe'].includes(sp);
/** The trapped proton and electron colors of the 3D layers, for the orbit tracker. */
const P_COL = colorOf('trapped');
const E_COL = colorOf('secondary');

// Orbit-averaged integral flux from the IRBEM spectra in orbit_data.json (power-law segments)
function integ(E, J, lo) {
  let s = 0;
  for (let i = 0; i < E.length - 1; i++) {
    const b = E[i + 1];
    if (b <= lo || !(J[i] > 0 && J[i + 1] > 0)) continue;
    const a = Math.max(E[i], lo),
      g = Math.log(J[i + 1] / J[i]) / Math.log(E[i + 1] / E[i]),
      ja = J[i] * Math.pow(a / E[i], g);
    s +=
      Math.abs(g + 1) < 1e-6 ? ja * a * Math.log(b / a) : ((ja * a) / (g + 1)) * (Math.pow(b / a, g + 1) - 1);
  }
  return s;
}
const hms = (s) => {
  const a = Math.abs(s);
  return a >= 5400 ? (s / 3600).toFixed(1) + ' h' : Math.round(s / 60) + ' min';
};

/**
 * The chart spec of one species of a probe result: a series per component above the floor in the
 * drawn range, the Total when there is more than one, y from 1e-10 of the largest value. Pure.
 */
export function spectrumSpec(res, sp) {
  const E = Array.from(res.E);
  const d = res.data[sp] || {};
  const [lo, hi] = XR[sp];
  const inX = (i) => E[i] >= lo && E[i] <= hi;
  const comps = Object.keys(COMP).filter((c) => d[c]);
  const tot = E.map((_, i) => comps.reduce((s, c) => s + d[c][i], 0));
  let ymax = 0;
  for (let i = 0; i < E.length; i++) if (inX(i) && tot[i] > ymax) ymax = tot[i];
  const floor = ymax * 1e-10;
  let xmin = Infinity,
    xmax = 0;
  const series = [];
  for (const c of comps) {
    const y = E.map((_, i) => (inX(i) ? d[c][i] : NaN));
    if (!y.some((v) => v > floor)) continue;
    y.forEach((v, i) => {
      if (v > floor) {
        xmin = Math.min(xmin, E[i]);
        xmax = Math.max(xmax, E[i]);
      }
    });
    series.push({
      id: c,
      label: COMP[c],
      x: E,
      y,
      color: colorOf(c),
      dash: dashOf(c),
      width: 2,
      unit: 'rate',
    });
  }
  if (series.length > 1)
    series.push({
      id: 'total',
      label: 'Total',
      x: E,
      y: tot.map((v, i) => (inX(i) ? v : NaN)),
      color: colorOf('total'),
      dash: dashOf('total'),
      width: 1,
      unit: 'rate',
      role: 'total',
    });
  const unit = perNucleon(sp) ? 'MeV/n' : 'MeV';
  const pad = 10 ** 0.15;
  return {
    x: {
      label: `${sp === 'gamma' ? 'photon' : 'kinetic'} energy (${unit})`,
      domain: series.length ? [Math.max(lo, xmin / pad), Math.min(hi, xmax * pad)] : [lo, hi],
    },
    y:
      ymax > 0
        ? { label: `per cm² per second per ${unit}`, domain: [floor, ymax * 10 ** 0.4] }
        : { label: `per cm² per second per ${unit}` },
    units: { rate: { label: `flux from all directions (per cm² per second per ${unit})` } },
    series,
    floor,
    empty: 'None at this location',
  };
}

export class Probe {
  /**
   * @param {{ where: HTMLElement, body: HTMLElement }} els  the place block (drawer head) and the
   *   Spectra tab
   * @param {() => object} getState  the explorer's state
   * @param {{ call: Function }} engine  apps/shared/engine/client.js createEngine
   */
  constructor({ where, body }, getState, engine) {
    this.whereEl = where;
    this.el = body;
    this.get = getState;
    this.engine = engine;
    this.sp = 'H';
    this.orbit = 'c_400_51.6';
    this.r = 1.0;
    this.shield = 0;
    this.dirty = true;
    this.lastCalc = 0;
    this.lastMs = 0;
    this.loc = 'earth';
    this.gen = 0;
    this.busy = false;
    /** Kp for the cutoffs and where it came from: { value, measured, basis } (hud/panels.js). */
    this.kp = () => ({ value: 2, measured: false, basis: 'default' });
    /** φ for the spectra and dose and where it came from: { value, basis } (hud/panels.js). */
    this.phi = () => ({ value: this.get().phi, basis: 'the scene' });
    /** The inputs of the last computation, as inputsKey() writes them; null before the first. */
    this.usedKey = null;
    body.innerHTML = `
      <p class="dr-fail" id="p-fail" role="status" hidden></p>
      <div id="p-trk-slot"></div>
      <div class="ps-h"><span class="ps-t" id="p-what">Spectra</span><span class="ps-m" id="p-kp"></span></div>
      <div class="tabs" id="p-tabs" role="tablist" aria-label="Species">${SPECIES.map(([k, l, t]) => `<button type="button" role="tab" data-k="${k}" aria-selected="${k === this.sp}" data-tip="${t}" aria-label="${t}">${l}</button>`).join('')}</div>
      <div class="p-chart" id="p-chart"></div>
      <label class="p-wall" data-tip="<b>Geant4 aluminum-shell responses</b><br>Folds the spectra above through an isotropically irradiated Al sphere (Geant4 11.4, QBBC). Primaries slow down and stop, and neutrons, γ, e±, π and fragments from the wall appear. Dose is to water.">Inside a spacecraft wall<select id="p-shield"><option value="0">No wall</option>
        ${SHELLS.map((t) => `<option value="${t}">${t} g/cm² aluminum (${((t / 2.699) * 10).toPrecision(2)} mm)</option>`).join('')}</select></label>
      <div class="ptiles" id="p-tiles"></div>
      <div class="pflags" id="p-flags"></div>`;
    this.chart = createChart(body.querySelector('#p-chart'), {
      x: { type: 'log' },
      y: { type: 'log' },
      legend: 'passive',
      readout: 'hover',
      zoom: false,
      menu: false,
      label: 'Spectrum at the probe',
      height: 210,
    });
    body.querySelector('#p-tabs').onclick = (e) => {
      const b = e.target.closest('button[data-k]');
      if (!b) return;
      this.sp = b.dataset.k;
      this.draw();
    };
    body.querySelector('#p-shield').onchange = (e) => {
      this.setShield(+e.target.value);
    };
  }

  setShield(t) {
    this.gen++;
    this.shield = t;
    this.el.querySelector('#p-shield').value = String(t);
    this.dirty = true;
  }
  setOrbit(k) {
    if (!ORBIT_BY_KEY[k]) return;
    this.gen++;
    this.orbit = k;
    this.dirty = true;
    this.prof = null;
    if (this.loc !== 'earth') return;
    this.whereEl
      .querySelectorAll('#p-orbs .oc')
      .forEach((b) => b.setAttribute('aria-pressed', b.dataset.k === k));
    this.placeLine();
    this.track(this.get(), true);
  }
  setFollowing(on) {
    this.following = on;
    const b = this.whereEl.querySelector('#t-follow');
    if (b) {
      b.textContent = on ? 'Stop following' : 'Follow';
      b.setAttribute('aria-pressed', String(!!on));
    }
  }
  /** The drawer opens on the probe's tab (hud/panels.js sets it). */
  open() {
    this.onOpen && this.onOpen();
  }

  setLocation(key) {
    this.loc = key;
    if (key !== 'pin') this.pin = null;
    this.dirty = true;
    this.gen++;
    this.where();
  }
  setPin(pin) {
    this.pin = pin;
    this.setLocation('pin');
  }

  /** On the ground of the Moon: its view, or a pin the visitor put on it. */
  onMoon() {
    return this.loc === 'moon' || (this.loc === 'pin' && this.pin?.ground === 'moon');
  }

  /** The place's name for the drawer's head: [eyebrow, name, detail]. */
  placeName() {
    if (this.loc === 'earth') {
      const o = ORBIT_BY_KEY[this.orbit];
      return ['Earth orbit', o.name, o.label];
    }
    if (this.loc === 'pin')
      return [
        'Pinned point',
        this.onMoon() ? 'The Moon' : this.pin && this.pin.kind === 'near' ? 'Near Earth' : 'Free space',
        '',
      ];
    if (this.loc === 'sun') return ['Free space', `${this.r.toFixed(2)} AU from the Sun`, ''];
    const info = this.place(this.loc, this.get().ms);
    return ['At', info.name.replace(/^the /, 'The '), ''];
  }
  placeLine() {
    const [eyebrow, name, detail] = this.placeName();
    this.onPlace && this.onPlace({ eyebrow, name, detail });
  }

  /** The place block in the drawer's head, and the orbit tracker on the Spectra tab. */
  where() {
    const w = this.whereEl;
    const slot = this.el.querySelector('#p-trk-slot');
    slot.innerHTML = '';
    w.onclick = null;
    this.trkChart?.destroy?.();
    this.trkChart = null;
    if (this.loc === 'earth') {
      w.innerHTML = `<div class="p-follow"><button type="button" class="btn" id="choose-orbit" aria-controls="p-orbs" aria-expanded="false">Change orbit ▾</button><div hidden id="orbit-wrap"><div class="ochips" id="p-orbs" role="group" aria-label="Spacecraft orbit">${ORBIT_DEFS.map((o) => `<button type="button" class="chip oc" data-k="${o.key}" aria-pressed="${o.key === this.orbit}" data-tip="<b>${o.label}</b><br>${o.info}">${o.name}</button>`).join('')}</div></div>
        <button type="button" class="btn sm" id="t-follow" aria-pressed="${!!this.following}" data-tip="Chase camera on the spacecraft; the clock slows to about one to two minutes per orbit <kbd>F</kbd>">${this.following ? 'Stop following' : 'Follow'}</button></div>`;
      const choose = w.querySelector('#choose-orbit');
      const wrap = w.querySelector('#orbit-wrap');
      choose.onclick = () => {
        wrap.hidden = !wrap.hidden;
        choose.setAttribute('aria-expanded', String(!wrap.hidden));
        choose.textContent = wrap.hidden ? 'Change orbit ▾' : 'Change orbit ▴';
        if (wrap.hidden) this.onOrbitHover?.(null);
      };
      w.querySelector('#p-orbs').onclick = (e) => {
        const b = e.target.closest('.oc');
        if (b) {
          choose.click();
          choose.focus();
          this.setOrbit(b.dataset.k);
          this.onOrbitSelect && this.onOrbitSelect(b.dataset.k);
        }
      };
      w.querySelector('#p-orbs').onpointerover = (e) => {
        const b = e.target.closest('.oc');
        this.onOrbitHover && this.onOrbitHover(b ? b.dataset.k : null);
      };
      w.querySelector('#p-orbs').onpointerleave = () => this.onOrbitHover && this.onOrbitHover(null);
      w.querySelector('#t-follow').onclick = () => this.onFollow && this.onFollow(this.orbit);
      slot.innerHTML = `<div class="trk" id="p-trk">
          <div class="trk-h"><span class="live" aria-hidden="true"></span><b>On this orbit, at the clock's time</b></div>
          <div class="trk-v">
            <span data-tip="Trapped protons above 10 MeV (AP8) at the spacecraft at the clock's time"><i style="background:${P_COL}"></i>Protons above 10 ${term('mev', 'MeV')} <b id="t-p"></b></span>
            <span data-tip="Trapped electrons above 0.5 MeV (AE8) at the spacecraft at the clock's time"><i style="background:${E_COL}"></i>Electrons above 0.5 MeV <b id="t-e"></b></span>
            <span class="m">${term('flux', 'per cm² per second')}</span></div>
          <div class="trk-s m"><span id="t-where"></span><br>Magnetic shell ${term('lshell', 'L')} <span id="t-l"></span> · B/B₀ <span id="t-b"></span><br>Magnetic latitude <span id="t-lat"></span><br>${term('cutoff', 'Cutoff')} <span id="t-rc"></span> ${term('gv', 'GV')}, protons above <span id="t-ep"></span></div>
          <div class="trk-c" id="t-chart"></div>
          <div class="trk-n" id="t-note"></div>
        </div>`;
      this.trkChart = createChart(slot.querySelector('#t-chart'), {
        x: { type: 'time' },
        y: { type: 'log' },
        legend: 'none',
        readout: (hit) => this.trkReadout(hit),
        zoom: false,
        menu: false,
        label: 'Trapped flux along the orbit over time',
        height: 92,
      });
      this.prof = null;
      this.lastTrack = 0;
    } else if (this.loc === 'pin') {
      w.innerHTML = `<div class="pinbox"><span class="pinico" aria-hidden="true"></span><span id="p-pin"></span><button type="button" class="btn sm" id="p-unpin" data-tip="Remove the pin and go back to the focused body <kbd>Esc</kbd>">Clear</button></div>
        <p class="m p-hint">Choose Probe to move the pin.</p>`;
      w.querySelector('#p-unpin').onclick = () => this.onUnpin && this.onUnpin();
    } else if (this.loc === 'sun') {
      w.innerHTML = `<label class="p-r">Distance from the Sun <span class="val" id="p-rv">${this.r.toFixed(2)} AU</span>
        <input type="range" id="p-r" min="-0.6" max="1.6" step="0.01" value="${Math.log10(this.r)}"></label>`;
      w.querySelector('#p-r').oninput = (e) => {
        this.r = Math.pow(10, +e.target.value);
        w.querySelector('#p-rv').textContent = this.r.toFixed(2) + ' AU';
        this.placeLine();
        this.dirty = true;
      };
    } else {
      const info = this.place(this.loc, this.get().ms);
      w.innerHTML =
        `<div id="p-live" class="plive"></div>` +
        `<p class="hint">${info.note || `Free space at ${esc(info.name)}'s position. Its magnetosphere and atmosphere are not modeled.`}</p>`;
      w.onclick = (e) => {
        const b = e.target.closest('[data-act]');
        if (b && this.onAct) this.onAct(b.dataset.act, this.loc);
      };
      this.lastLive = 0;
    }
    this.placeLine();
  }
  /** A body or spacecraft other than Earth, the Sun and a pin: {name, pos, note?, live?(st)}. */
  place(key, ms) {
    const ext = this.locate && this.locate(key, ms);
    if (ext) return ext;
    const p = PLANETS.find((q) => q.key === key);
    return { name: p.name, pos: helio(key, ms) };
  }

  tick() {
    const st = this.get(),
      now = performance.now();
    if (this.loc === 'earth' && now - (this.lastTrack || 0) > 100) this.track(st);
    if (!['earth', 'pin', 'sun'].includes(this.loc) && now - (this.lastLive || 0) > 250) {
      this.lastLive = now;
      const info = this.place(this.loc, st.ms),
        el = this.whereEl.querySelector('#p-live');
      if (el) {
        const html = info.live ? info.live(st) : '';
        if (el.innerHTML !== html) el.innerHTML = html;
      }
    }
    if (Math.abs(st.ms - this.lastMs) > 86400e3 && now - this.lastCalc > 1500) this.dirty = true;
    // The server's φ, Kp and measured event arrive after the first computation, live with the
    // summary and off live with the dose history: recompute when they differ from the ones the
    // last computation used.
    if (now - (this.lastInputs || 0) > 1000) {
      this.lastInputs = now;
      if (this.usedKey != null && this.inputsKey() !== this.usedKey) this.dirty = true;
    }
    // one evaluation at a time: a newer request waits for the one in flight (architecture 5.3)
    if (!this.dirty || this.busy || now - this.lastCalc < 250) return;
    this.dirty = false;
    this.lastCalc = now;
    this.lastMs = st.ms;
    this.compute(st);
  }

  /** The inputs that come from outside the scene (φ, Kp, a measured event), as one string. */
  inputsKey() {
    const sep = !this.get().event.on && this.sep ? this.sep() : null;
    return `${this.phi().value}|${this.kp().value}|${sep ? JSON.stringify(sep.spectrum) : ''}`;
  }

  /** The scenario of the place now, and the label of the place, or null when there is no place yet. */
  scenario(st) {
    this.usedKey = this.inputsKey();
    const kp = this.kp();
    const phi = this.phi();
    // a solar particle event the server measured (panels.js), used when no simulated event is on
    const measured = !st.event.on && this.sep ? this.sep() : null;
    const cond = {
      phi: phi.value,
      solar: st.solar,
      kp: kp.value,
      event: st.event,
      sep: measured ? measured.spectrum : null,
      ms: st.ms,
    };
    let place, label;
    if (this.loc === 'earth') {
      place = { kind: 'orbit', key: this.orbit };
      label = ORBIT_BY_KEY[this.orbit].label;
    } else if (this.loc === 'pin' && this.pin.kind === 'near') {
      const g = this.pin.g,
        s = stateAtMag(TRAPPED, geoToMag(g), g, st.solar),
        rg = Math.hypot(...g);
      place = { kind: 'point', entry: pointEntry(TRAPPED, s, st.solar, ORBITS.EP, ORBITS.EE) };
      const lat = Math.abs(s.glat).toFixed(0) + '°' + (s.glat >= 0 ? 'N' : 'S'),
        lon = Math.abs(s.glon).toFixed(0) + '°' + (s.glon >= 0 ? 'E' : 'W');
      label = `point ${rg < 2.5 ? Math.round(s.alt).toLocaleString('en-US') + ' km up' : rg.toFixed(1) + ' Earth radii out'}, over ${lat} ${lon}`;
      const pe = this.whereEl.querySelector('#p-pin');
      if (pe)
        pe.innerHTML = `${rg < 2.5 ? Math.round(s.alt).toLocaleString('en-US') + ' km altitude' : rg.toFixed(2) + ' Earth radii out'} over ${lat} ${lon}<br><span class="m">Magnetic shell ${term('lshell', 'L')} ${s.L < 50 ? s.L.toFixed(2) : '> 50'} · B/B₀ ${s.bb0 < 100 ? s.bb0.toFixed(1) : '> 100'} · ${say(`cutoff ${s.Rc.toFixed(2)} GV`)} · fixed to Earth's surface below</span>`;
    } else if (this.loc === 'pin') {
      const p = this.pin.p;
      place = { kind: 'ip', r_AU: Math.hypot(...p), hlon: lonDeg(p), ground: this.pin.ground };
      label = this.onMoon()
        ? 'on the surface of the Moon'
        : `point in free space, r = ${place.r_AU.toFixed(2)} AU`;
      const pe = this.whereEl.querySelector('#p-pin');
      if (pe)
        pe.innerHTML = `${place.r_AU.toFixed(3)} AU from the Sun, ecliptic longitude ${place.hlon.toFixed(0)}°<br><span class="m">cosmic rays, Jupiter electrons and solar wind${st.event.on ? ', with solar storm protons' : ''}</span>`;
    } else if (this.loc === 'sun') {
      place = { kind: 'ip', r_AU: this.r };
      label = `free space, r = ${this.r.toFixed(2)} AU`;
    } else {
      const info = this.place(this.loc, st.ms),
        p = info.pos;
      place = { kind: 'ip', r_AU: Math.hypot(...p), hlon: lonDeg(p), ground: info.ground };
      label = info.ground
        ? `on the surface of ${info.name}`
        : `free space at ${info.name}, r = ${place.r_AU.toFixed(2)} AU`;
    }
    return { sc: probeScenario(cond, place, ORBITS), label, kp, phi, measured };
  }

  /**
   * The engine did not answer: say so here and in the Dose tab (onFail), and try again in a few
   * seconds unless the engine could not load at all.
   */
  fail() {
    const gone = this.engine.mode === 'failed';
    const text = gone
      ? 'The model could not compute this place: its engine did not load. Reload the page to try again.'
      : 'The model could not compute this place. Trying again.';
    const el = this.el.querySelector('#p-fail');
    el.textContent = text;
    el.hidden = false;
    if (this.onFail) this.onFail(text);
    if (!gone) setTimeout(() => (this.dirty = true), 3000);
  }

  async compute(st) {
    const gen = this.gen;
    const { sc, label, kp, phi, measured } = this.scenario(st);
    const ev = st.event;
    const inside = this.loc === 'earth' || (this.loc === 'pin' && this.pin.kind === 'near');
    const stripWall = this.stripWall ? this.stripWall(this) : null;
    this.busy = true;
    let out;
    try {
      out = await this.engine.call('probe', { sc, shield: this.shield, fluence: !!ev.on, stripWall });
    } catch (e) {
      console.error(e);
      if (gen !== this.gen) return;
      this.fail();
      return;
    } finally {
      this.busy = false;
    }
    this.el.querySelector('#p-fail').hidden = true;
    // a result for a place the visitor already left is dropped (architecture 5.3)
    if (!out || gen !== this.gen) {
      this.dirty = true;
      return;
    }
    this.raw = out.raw;
    this.res = out.res;
    this.dose = out.dose;
    this.result = out;
    const evOn = ev.on && !!sc.sep;
    const sepNow = !evOn && !!measured;
    const tag = evOn
      ? sc.sepMode === 'average'
        ? ' · event average'
        : ' · event peak'
      : sepNow
        ? ' · solar particle event, measured'
        : '';
    if (this.onResult)
      this.onResult(out, label + tag, out.raw.flags, {
        on: evOn,
        average: sc.sepMode === 'average',
        measured: sepNow ? { since: measured.since } : null,
        label: evOn ? SR.EVENTS[ev.key].label : '',
        rid: out.rid,
        evRid: out.evRid ?? null,
        inside,
        kp,
        strip: out.strip || null,
      });
    this.el.querySelector('#p-what').textContent = this.shield
      ? `Inside ${this.shield} g/cm² aluminum${tag}`
      : `${this.loc === 'earth' ? 'Orbit-averaged spectra' : 'Spectra'}${tag}`;
    this.el.querySelector('#p-kp').innerHTML = say(
      `Solar modulation φ ${phi.value} MV` +
        (inside ? ` · Kp ${kpText(kp.value)}${kp.measured ? ', measured' : ', assumed'}` : ''),
    );
    this.el.querySelector('#p-kp').title =
      `φ, the solar modulation of cosmic rays: ${phi.basis}` +
      (inside ? `. Kp sets the cosmic-ray cutoff: ${kp.basis}` : '');
    const I = (sp, a, b) => this.integ(sp, a, b);
    const tiles = [
      [
        'Protons above 10 MeV',
        I('H', 10, 1e5),
        FLUX,
        'Proton flux above 10 MeV summed over all directions. Space weather alerts use pfu, a flux per steradian.',
      ],
      [
        'Protons above 100 MeV',
        I('H', 100, 1e5),
        FLUX,
        'Protons that get through several g/cm² of shielding',
      ],
      [
        'Electrons above 1 MeV',
        I('e-', 1, 1e5),
        FLUX,
        'Penetrating electrons: they drive internal charging in GEO and MEO',
      ],
      [
        'Neutrons above 1 MeV',
        I('n', 1, 1e5),
        FLUX,
        'Fast neutrons: albedo near planets, solar-flare neutrons, or made in the wall when shielded',
      ],
    ];
    if (out.dose)
      tiles.push(
        [
          'Dose (water)',
          out.dose.mGy_day,
          'mGy/day',
          'Charged-particle point dose plus neutron/γ dose in a 15 cm water sphere, behind the chosen wall',
        ],
        [
          'Dose equivalent',
          out.dose.mSv_day,
          'mSv/day',
          'ICRP 60 quality factor Q(L) applied to the LET in water',
        ],
      );
    this.el.querySelector('#p-tiles').innerHTML = tiles
      .map(
        ([k, v, u, t]) =>
          `<div class="pt" data-tip="${t}"><div class="k">${say(k)}</div><div class="v">${fmt(v)}</div><div class="u">${u === FLUX ? term('flux', u) : say(u)}</div></div>`,
      )
      .join('');
    this.el.querySelector('#p-flags').innerHTML = out.res.flags
      .slice(0, 3)
      .map((f) => `<div>${esc(f)}</div>`)
      .join('');
    this.draw();
  }

  // Daily mean of the instantaneous model vs the IRBEM orbit average: the instantaneous profile uses an
  // eccentric dipole, which is good above ~2000 km but makes the SAA too wide in LEO. Scale it so the
  // daily mean equals the IRBEM/IGRF orbit average the probe uses (AP8 protons as the model gives them, without the Armstrong-Colborn factor).
  norm(o, solar) {
    this.norms = this.norms || {};
    const id = o.key + solar;
    if (this.norms[id]) return this.norms[id];
    const r = ORBITS.orbits.find((q) => q.key === o.key),
      t0 = Date.UTC(2026, 0, 1);
    let lp = 0,
      le = 0;
    const n = 1440;
    for (let k = 0; k < n; k++) {
      const s = stateAt(TRAPPED, o, t0 + k * 60e3, solar);
      lp += s.p / n;
      le += s.e / n;
    }
    const ip = integ(ORBITS.EP, r['p_' + solar + '_raw'], 10),
      ie = integ(ORBITS.EE, r['e_' + solar], 0.5);
    return (this.norms[id] = { p: lp > 0 ? ip / lp : 1, e: le > 0 ? ie / le : 1, ip, ie });
  }

  /** The orbit tracker: where the spacecraft is at the clock's time and the trapped flux there. */
  track(st, force = false) {
    const trk = this.el.querySelector('#p-trk');
    if (!trk || !this.visible()) return;
    this.lastTrack = performance.now();
    const o = ORBIT_BY_KEY[this.orbit],
      nz = this.norm(o, st.solar),
      s = stateAt(TRAPPED, o, st.ms, st.solar);
    const p = s.p * nz.p,
      e = s.e * nz.e;
    const lat = Math.abs(s.glat).toFixed(0) + '°' + (s.glat >= 0 ? 'N' : 'S'),
      lon = Math.abs(s.glon).toFixed(0) + '°' + (s.glon >= 0 ? 'E' : 'W');
    // these run several times a second: only the numbers change, so a term stays put under a finger
    const num = (id, v) => (this.el.querySelector(id).textContent = v);
    num('#t-where', `${Math.round(s.alt).toLocaleString('en-US')} km over ${lat} ${lon}`);
    num('#t-l', s.L < 20 ? s.L.toFixed(2) : '> 20');
    num('#t-b', s.bb0 < 100 ? s.bb0.toFixed(1) : '> 100');
    this.el.querySelector('#t-p').textContent = fmt(p);
    this.el.querySelector('#t-e').textContent = fmt(e);
    num('#t-lat', `${s.mlat.toFixed(0)}°`);
    num('#t-rc', s.Rc.toFixed(2));
    num('#t-ep', s.Ep < 1000 ? `${s.Ep.toFixed(0)} MeV` : `${(s.Ep / 1000).toFixed(1)} GeV`);
    const P = period(o),
      lapWall = P / Math.max(1, st.rate);
    const sim =
      st.playing && lapWall < 8 && !this.following
        ? `<span class="warn">At this clock speed it laps every ${lapWall < 1 ? lapWall.toFixed(2) : lapWall.toFixed(1)} s. <a href="#" id="t-slow">Slow the clock</a> or Follow it.</span> `
        : '';
    const why =
      o.key === 'geo'
        ? 'This orbit hangs over one longitude, so the trapped flux is steady in this static model.'
        : P < 3 * 3600
          ? 'The spikes are passes through the ' +
            term('saa', 'South Atlantic Anomaly') +
            ' (protons) and the outer-belt horns at high latitude (electrons).'
          : 'Each pass through the belts shows as a peak.';
    const note = `${sim}${why} <span class="m">${say(`Instantaneous AP8/AE8 ${st.solar.toUpperCase()}`)} in an eccentric dipole, scaled so the daily mean matches the IRBEM orbit average (protons ×${nz.p.toPrecision(2)}, electrons ×${nz.e.toPrecision(2)}).</span>`;
    const nEl = this.el.querySelector('#t-note');
    if (nEl.innerHTML !== note) {
      nEl.innerHTML = note;
      const sl = this.el.querySelector('#t-slow');
      if (sl)
        sl.onclick = (ev) => {
          ev.preventDefault();
          this.onSlow && this.onSlow(o.key);
        };
    }
    // profile: a fixed window that pages forward when the clock nears its right edge (or the orbit changes)
    const Wn = windowSec(o) * 1000,
      pr0 = this.prof;
    let fresh = false;
    if (force || !pr0 || pr0.key !== o.key + st.solar || st.ms > pr0.t0 + 0.9 * Wn || st.ms < pr0.t0) {
      const pr = profile(TRAPPED, o, st.ms - 0.3 * Wn, st.solar, 240);
      pr.p = pr.p.map((v) => v * nz.p);
      pr.e = pr.e.map((v) => v * nz.e);
      this.prof = Object.assign(pr, { key: o.key + st.solar });
      fresh = true;
    }
    this.nowMs = st.ms;
    this.drawTrack(fresh);
  }

  /** The tracker's chart: the trapped flux along the orbit, the part after the clock faint. */
  drawTrack() {
    const pr = this.prof;
    if (!this.trkChart || !pr) return;
    const mx = Math.max(...pr.p, ...pr.e);
    const y1 = mx > 0 ? 10 ** Math.ceil(Math.log10(mx)) : 1;
    const y = (a) => a.map((v) => (v > y1 * 1e-6 ? v : NaN));
    this.trkChart.update({
      x: { domain: [pr.t0, pr.t0 + pr.W * 1000] },
      y: { domain: [y1 * 1e-6, y1] },
      series: [
        {
          id: 'e',
          label: 'Electrons above 0.5 MeV',
          x: pr.t,
          y: y(pr.e),
          color: E_COL,
          width: 1.5,
          fadeAfter: this.nowMs,
        },
        {
          id: 'p',
          label: 'Protons above 10 MeV',
          x: pr.t,
          y: y(pr.p),
          color: P_COL,
          width: 1.5,
          fadeAfter: this.nowMs,
        },
      ],
      now: this.nowMs,
      empty: 'No trapped flux along this orbit',
    });
  }
  trkReadout(hit) {
    if (!hit || !this.prof) return '';
    const dt = (hit.x - this.nowMs) / 1000;
    const utc = new Date(hit.x).toISOString().slice(11, 16) + ' UTC';
    const v = (id) => hit.values.find((q) => q.id === id)?.y;
    return (
      `<b>${utc}</b> <span class="m">${Math.abs(dt) < 60 ? 'at the clock' : hms(Math.abs(dt)) + (dt > 0 ? ' later (predicted)' : ' earlier')}</span><br>` +
      `Protons above 10 MeV ${fmt(v('p') || 0)}<br>Electrons above 0.5 MeV ${fmt(v('e') || 0)} <span class="m">per cm² per second</span>`
    );
  }

  integ(sp, a, b) {
    const d = this.res.data[sp];
    if (!d) return 0;
    return SR.integrate(this.res.E, SR.total(this.res, sp), a, b);
  }

  /** Whether the Spectra tab is on screen (hud/panels.js sets it). */
  visible() {
    return this.isVisible ? this.isVisible() : true;
  }

  draw() {
    this.el
      .querySelectorAll('#p-tabs button')
      .forEach((b) => b.setAttribute('aria-selected', String(b.dataset.k === this.sp)));
    if (!this.res || !this.visible()) return;
    const spec = spectrumSpec(this.res, this.sp);
    const name = SPECIES.find((s) => s[0] === this.sp)[2];
    this.chart.update({
      ...spec,
      title: `${name}, differential spectrum`,
      summary: `${name} at ${this.placeName()[1]}${this.shield ? `, inside ${this.shield} g/cm² Al` : ''}: ${
        spec.series.length ? spec.series.map((s) => s.label).join(', ') : 'none'
      }.`,
    });
  }
}
