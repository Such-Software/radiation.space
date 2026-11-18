// Spectral probe: the same engine as the 2D explorer (model.js) evaluated at the focused body or a chosen
// Earth orbit, optionally folded through the Geant4 aluminum-shell matrices for dose.
import * as SR from '../../../model/index.js';
import ORBITS from '../../../data/orbit_data.json' with { type: 'json' };
import SHIELD from '../../../data/shield_data.json' with { type: 'json' };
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
import { showTipAt, hideTip } from './ui.js';

const COMP = {
  // component -> [label, color] (dark-surface variants of the 2D explorer palette)
  gcr: ['GCR', '#3987e5'],
  acr: ['ACR', '#2fc4b2'],
  jovian: ['Jovian e⁻', '#e8b23a'],
  sep: ['SEP', '#ff7a3d'],
  solar_n: ['Solar n', '#e9f3ff'],
  trapped: ['Trapped', '#1fbf86'],
  trapped_acr: ['Trapped ACR', '#7fe3d4'],
  albedo: ['Albedo', '#d9a640'],
  secondary: ['Secondary', '#d55181'],
  cxb: ['CXB', '#2f9e44'],
  solar: ['Sun', '#9085e9'],
  flare: ['Flare SXR', '#b39dff'],
  flare_hxr: ['Flare HXR', '#c9b8ff'],
  flare_lines: ['Flare γ lines', '#e0d6ff'],
  solar_wind: ['Solar wind', '#e66767'],
  geo_plasma: ['GEO plasma', '#e66767'],
};
const SPECIES = [
  ['H', 'p'],
  ['He', 'He'],
  ['O', 'O'],
  ['Fe', 'Fe'],
  ['e-', 'e⁻'],
  ['n', 'n'],
  ['gamma', 'γ'],
  ['pi', 'π'],
];
const P_COL = '#1fbf86',
  E_COL = '#e86aa0'; // trapped p / e- colors of the 3D layers
// Orbit-averaged integral flux from the IRBEM spectra in orbit_data.js (power-law segments)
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
const fmt = (v) =>
  !isFinite(v) || v === 0
    ? '0'
    : Math.abs(v) >= 1e4 || Math.abs(v) < 1e-2
      ? v.toExponential(2).replace('e+', 'e')
      : v.toPrecision(3);

export class Probe {
  constructor(el, getState) {
    this.el = el;
    this.get = getState;
    this.sp = 'H';
    this.orbit = 'c_400_51.6';
    this.r = 1.0;
    this.shield = 0;
    this.dirty = true;
    this.lastCalc = 0;
    this.lastMs = 0;
    this.loc = 'earth';
    const SPTIP = {
      H: 'Protons',
      He: 'Helium (per nucleon)',
      O: 'Oxygen (per nucleon)',
      Fe: 'Iron (per nucleon)',
      'e-': 'Electrons',
      n: 'Neutrons',
      gamma: 'Photons, from eV sunlight to γ rays',
      pi: 'Charged pions, only produced inside a spacecraft wall',
    };
    el.innerHTML = `
      <div class="ph" id="p-head" data-tip="Spectra at the focused body, from the same engine as the 2D explorer. Click to collapse."><b>Probe</b><span class="loc" id="p-loc"></span>
        <button class="btn sm acc" id="p-dose" data-tip="Dose to a person and to a silicon chip here, bare and inside a spacecraft, by particle type <kbd>D</kbd>">Dose</button><span class="caret" id="p-caret">▾</span></div>
      <div class="pbody">
      <div id="p-where"></div>
      <div class="tabs" id="p-tabs">${SPECIES.map(([k, l]) => `<button data-k="${k}" data-tip="${SPTIP[k]}">${l}</button>`).join('')}</div>
      <canvas id="p-chart"></canvas>
      <div id="p-leg" class="pleg"></div>
      <label data-tip="<b>Geant4 aluminum-shell responses</b><br>Folds the spectra above through an isotropically irradiated Al sphere (Geant4 11.4, QBBC). Primaries slow down and stop, and neutrons, γ, e±, π and fragments from the wall appear. Dose is to water.">Inside a spacecraft wall<select id="p-shield"><option value="0">No wall: free-space spectra</option>
        ${SHIELD.thicknesses.map((t) => `<option value="${t}">${t} g/cm² Al (${((t / 2.699) * 10).toPrecision(2)} mm)</option>`).join('')}</select></label>
      <div class="ptiles" id="p-tiles"></div>
      <div class="pflags" id="p-flags"></div>
      </div>`;
    el.querySelector('#p-dose').onclick = (e) => {
      e.stopPropagation();
      this.onDose && this.onDose();
    };
    el.querySelector('#p-head').onclick = () => {
      el.classList.toggle('collapsed');
      el.querySelector('#p-caret').textContent = el.classList.contains('collapsed') ? '▸' : '▾';
      if (!el.classList.contains('collapsed')) this.draw();
    };
    el.querySelector('#p-tabs').onclick = (e) => {
      if (e.target.dataset.k) {
        this.sp = e.target.dataset.k;
        this.draw();
      }
    };
    el.querySelector('#p-shield').onchange = (e) => {
      this.shield = +e.target.value;
      this.dirty = true;
    };
  }

  setShield(t) {
    this.shield = t;
    this.el.querySelector('#p-shield').value = String(t);
    this.dirty = true;
  }
  setOrbit(k) {
    if (!ORBIT_BY_KEY[k]) return;
    this.orbit = k;
    this.dirty = true;
    this.prof = null;
    if (this.loc !== 'earth') return;
    this.el.querySelectorAll('#p-orbs .oc').forEach((b) => b.setAttribute('aria-pressed', b.dataset.k === k));
    this.track(this.get(), true);
  }
  setFollowing(on) {
    this.following = on;
    const b = this.el.querySelector('#t-follow');
    if (b) {
      b.textContent = on ? 'Stop following' : 'Follow';
      b.classList.toggle('acc', on);
    }
  }
  open() {
    this.el.classList.remove('collapsed');
    this.el.querySelector('#p-caret').textContent = '▾';
  }

  setLocation(key) {
    this.loc = key;
    if (key !== 'pin') this.pin = null;
    this.dirty = true;
    this.where();
  }
  setPin(pin) {
    this.pin = pin;
    this.setLocation('pin');
  }

  where() {
    const w = this.el.querySelector('#p-where');
    if (this.loc === 'earth') {
      w.innerHTML = `<div class="olab">Spacecraft orbit <span class="m">hover a name to find its ring, click to choose</span></div>
        <div class="ochips" id="p-orbs">${ORBIT_DEFS.map((o) => `<button class="chip oc" data-k="${o.key}" aria-pressed="${o.key === this.orbit}" data-tip="<b>${o.label}</b><br>${o.info}">${o.name}</button>`).join('')}</div>
        <div class="trk" id="p-trk">
          <div class="trk-h"><span class="live"></span><b>Now, on this orbit</b><span class="m"></span>
            <button class="btn sm" id="t-follow" data-tip="Chase camera on the spacecraft; the clock slows to about one to two minutes per orbit">Follow</button></div>
          <div class="trk-v">
            <span data-tip="Trapped protons above 10 MeV (AP8) at the spacecraft right now"><i style="background:${P_COL}"></i>p &gt; 10 MeV <b id="t-p"></b></span>
            <span data-tip="Trapped electrons above 0.5 MeV (AE8) at the spacecraft right now"><i style="background:${E_COL}"></i>e⁻ &gt; 0.5 MeV <b id="t-e"></b></span>
            <span class="m">cm⁻² s⁻¹</span></div>
          <div class="trk-s m"><span id="t-where"></span><br><span id="t-geo"></span></div>
          <canvas id="t-spark" aria-label="Trapped flux along the orbit over time"></canvas>
          <div class="trk-n" id="t-note"></div>
        </div>
        <div class="olab" style="margin-top:8px">Orbit-averaged spectra</div>`;
      w.querySelector('#p-orbs').onclick = (e) => {
        const b = e.target.closest('.oc');
        if (b) {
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
      const sp = w.querySelector('#t-spark');
      sp.onpointermove = (e) => {
        this.sparkHover = e.offsetX;
        this.drawSpark();
      };
      sp.onpointerleave = () => {
        this.sparkHover = null;
        hideTip();
        this.drawSpark();
      };
      this.prof = null;
      this.lastTrack = 0;
    } else if (this.loc === 'pin') {
      w.innerHTML = `<div class="olab">Pinned point <span class="m">click elsewhere in space to move it</span></div>
        <div class="pinbox"><span class="pinico"></span><span id="p-pin"></span><button class="btn sm" id="p-unpin" data-tip="Remove the pin and go back to the focused body <kbd>Esc</kbd>">Clear</button></div>`;
      w.querySelector('#p-unpin').onclick = () => this.onUnpin && this.onUnpin();
    } else if (this.loc === 'sun') {
      w.innerHTML = `<label>Free space at heliocentric distance <span id="p-rv">${this.r.toFixed(2)} AU</span>
        <input type="range" id="p-r" min="-0.6" max="1.6" step="0.01" value="${Math.log10(this.r)}"></label>`;
      w.querySelector('#p-r').oninput = (e) => {
        this.r = Math.pow(10, +e.target.value);
        w.querySelector('#p-rv').textContent = this.r.toFixed(2) + ' AU';
        this.dirty = true;
      };
    } else {
      const info = this.place(this.loc, this.get().ms);
      w.innerHTML =
        `<div id="p-live" class="plive"></div>` +
        `<div class="hint">${info.note || `Free space at ${info.name}'s position. Its magnetosphere and atmosphere are not modeled.`}</div>`;
      w.onclick = (e) => {
        const b = e.target.closest('[data-act]');
        if (b && this.onAct) this.onAct(b.dataset.act, this.loc);
      };
      this.lastLive = 0;
    }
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
        el = this.el.querySelector('#p-live');
      if (el) {
        const html = info.live ? info.live(st) : '';
        if (el.innerHTML !== html) el.innerHTML = html;
      }
    }
    if (Math.abs(st.ms - this.lastMs) > 86400e3 && now - this.lastCalc > 1500) this.dirty = true;
    if (!this.dirty || now - this.lastCalc < 250) return;
    this.dirty = false;
    this.lastCalc = now;
    this.lastMs = st.ms;
    this.compute(st);
  }

  compute(st) {
    const ev = st.event,
      sc = {
        phi: st.phi,
        kp: 2,
        solar: st.solar,
        sep: ev.on ? ev.key : null,
        sepMode: 'peak',
        sepHours: 48,
        flare: ev.on ? ev.flare : null,
        solarNeutrons: ev.on && ev.neutrons ? '2003oct28' : null,
        openL5: true,
        acr: true,
        trappedCorr: true,
        neutronModel: 'ogo6',
        jovian: true,
        dateMs: st.ms,
        EP: ORBITS.EP,
        EE: ORBITS.EE,
      };
    if (sc.sep && !SR.EVENTS[sc.sep].peak) {
      sc.sepMode = 'average';
    }
    let label;
    if (this.loc === 'earth') {
      sc.where = 'orbit';
      sc.orbit = ORBITS.orbits.find((o) => o.key === this.orbit);
      label = sc.orbit.label;
    } else if (this.loc === 'pin' && this.pin.kind === 'near') {
      const g = this.pin.g,
        s = stateAtMag(TRAPPED, geoToMag(g), g, st.solar),
        rg = Math.hypot(...g);
      sc.where = 'orbit';
      sc.orbit = pointEntry(TRAPPED, s, st.solar, ORBITS.EP, ORBITS.EE);
      sc.trappedCorr = false;
      const lat = Math.abs(s.glat).toFixed(0) + '°' + (s.glat >= 0 ? 'N' : 'S'),
        lon = Math.abs(s.glon).toFixed(0) + '°' + (s.glon >= 0 ? 'E' : 'W');
      label = `point ${rg < 2.5 ? Math.round(s.alt).toLocaleString('en-US') + ' km up' : rg.toFixed(1) + ' R_E out'}, over ${lat} ${lon}`;
      const pe = this.el.querySelector('#p-pin');
      if (pe)
        pe.innerHTML = `${rg < 2.5 ? Math.round(s.alt).toLocaleString('en-US') + ' km altitude' : rg.toFixed(2) + ' R_E from Earth'} over ${lat} ${lon}<br><span class="m">L ${s.L < 50 ? s.L.toFixed(2) : '> 50'} · B/B₀ ${s.bb0 < 100 ? s.bb0.toFixed(1) : '> 100'} · cutoff ${s.Rc.toFixed(2)} GV · fixed to Earth's surface below</span>`;
    } else if (this.loc === 'pin') {
      const p = this.pin.p;
      sc.where = 'ip';
      sc.r_AU = Math.hypot(...p);
      sc.hlon = lonDeg(p);
      label = `point in free space, r = ${sc.r_AU.toFixed(2)} AU`;
      const pe = this.el.querySelector('#p-pin');
      if (pe)
        pe.innerHTML = `${sc.r_AU.toFixed(3)} AU from the Sun, ecliptic longitude ${sc.hlon.toFixed(0)}°<br><span class="m">interplanetary: GCR, ACR, Jovian electrons, solar wind${st.event.on ? ', SEP' : ''}</span>`;
    } else {
      sc.where = 'ip';
      if (this.loc === 'sun') {
        sc.r_AU = this.r;
        label = `free space, r = ${this.r.toFixed(2)} AU`;
      } else {
        const info = this.place(this.loc, st.ms),
          p = info.pos;
        sc.r_AU = Math.hypot(...p);
        sc.hlon = lonDeg(p);
        label = `free space at ${info.name}, r = ${sc.r_AU.toFixed(2)} AU`;
      }
    }
    let res = SR.evaluate(sc),
      dose = null;
    this.raw = res;
    // whole-event dose: the same place with the SEP and solar-neutron fluences only (event-integrated spectra)
    let evRaw = null;
    if (ev.on && sc.sep) {
      const f = SR.evaluate({ ...sc, sepMode: 'fluence' }),
        data = {};
      for (const sp in f.data)
        for (const c of ['sep', 'solar_n']) if (f.data[sp][c]) (data[sp] = data[sp] || {})[c] = f.data[sp][c];
      evRaw = { E: f.E, data, flags: [], meta: f.meta };
    }
    if (this.onResult)
      this.onResult(res, label + (ev.on ? ' · event peak' : ''), res.flags, {
        on: ev.on,
        label: ev.on ? SR.EVENTS[ev.key].label : '',
        raw: evRaw,
        inside: this.loc === 'earth' || (this.loc === 'pin' && this.pin.kind === 'near'),
      });
    if (this.shield > 0) {
      res = SR.shield(res, this.shield, SHIELD);
      dose = SR.dose(res, SHIELD, ['sep', 'solar_n'], false);
    }
    this.res = res;
    this.dose = dose;
    this.el.querySelector('#p-loc').textContent =
      label + (this.shield ? ` · inside ${this.shield} g/cm² Al` : '') + (ev.on ? ' · event peak' : '');
    const I = (sp, a, b) => this.integ(sp, a, b);
    const tiles = [
      [
        'p > 10 MeV',
        I('H', 10, 1e5),
        'cm⁻² s⁻¹',
        'Integral omnidirectional proton flux above 10 MeV: the usual SEP alert threshold (10 pfu = 10 cm⁻² s⁻¹ sr⁻¹)',
      ],
      ['p > 100 MeV', I('H', 100, 1e5), 'cm⁻² s⁻¹', 'Protons that get through several g/cm² of shielding'],
      [
        'e⁻ > 1 MeV',
        I('e-', 1, 1e5),
        'cm⁻² s⁻¹',
        'Penetrating electrons: they drive internal charging in GEO and MEO',
      ],
      [
        'n > 1 MeV',
        I('n', 1, 1e5),
        'cm⁻² s⁻¹',
        'Fast neutrons: albedo near planets, solar-flare neutrons, or made in the wall when shielded',
      ],
    ];
    if (dose)
      tiles.push(
        [
          'Dose (water)',
          dose.mGy_day,
          'mGy/day',
          'Charged-particle point dose plus neutron/γ dose in a 15 cm water sphere, behind the chosen wall',
        ],
        [
          'Dose equivalent',
          dose.mSv_day,
          'mSv/day',
          'ICRP 60 quality factor Q(L) applied to the LET in water',
        ],
      );
    this.el.querySelector('#p-tiles').innerHTML = tiles
      .map(
        ([k, v, u, t]) =>
          `<div class="pt" data-tip="${t}"><div class="k">${k}</div><div class="v">${fmt(v)}</div><div class="u">${u}</div></div>`,
      )
      .join('');
    this.el.querySelector('#p-flags').innerHTML = res.flags
      .slice(0, 3)
      .map((f) => `<div>${f}</div>`)
      .join('');
    this.draw();
  }

  // Daily mean of the instantaneous model vs the IRBEM orbit average: the instantaneous profile uses an
  // eccentric dipole, which is good above ~2000 km but makes the SAA too wide in LEO. Scale it so the
  // daily mean equals the IRBEM/IGRF orbit average the probe uses (p with the Armstrong-Colborn correction).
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
    const ip = integ(ORBITS.EP, r['p_' + solar], 10),
      ie = integ(ORBITS.EE, r['e_' + solar], 0.5);
    return (this.norms[id] = { p: lp > 0 ? ip / lp : 1, e: le > 0 ? ie / le : 1, ip, ie });
  }

  track(st, force = false) {
    const trk = this.el.querySelector('#p-trk');
    if (!trk || this.el.classList.contains('collapsed')) return;
    this.lastTrack = performance.now();
    const o = ORBIT_BY_KEY[this.orbit],
      nz = this.norm(o, st.solar),
      s = stateAt(TRAPPED, o, st.ms, st.solar);
    const p = s.p * nz.p,
      e = s.e * nz.e;
    const lat = Math.abs(s.glat).toFixed(0) + '°' + (s.glat >= 0 ? 'N' : 'S'),
      lon = Math.abs(s.glon).toFixed(0) + '°' + (s.glon >= 0 ? 'E' : 'W');
    this.el.querySelector('#t-where').textContent =
      `${Math.round(s.alt).toLocaleString('en-US')} km over ${lat} ${lon} · L ${s.L < 20 ? s.L.toFixed(2) : '> 20'} · B/B₀ ${s.bb0 < 100 ? s.bb0.toFixed(1) : '> 100'}`;
    this.el.querySelector('#t-p').textContent = fmt(p);
    this.el.querySelector('#t-e').textContent = fmt(e);
    this.el.querySelector('#t-geo').innerHTML =
      `mag. lat ${s.mlat.toFixed(0)}° · cutoff ${s.Rc.toFixed(2)} GV (p &gt; ${s.Ep < 1000 ? s.Ep.toFixed(0) + ' MeV' : (s.Ep / 1000).toFixed(1) + ' GeV'})`;
    const P = period(o),
      lapWall = P / Math.max(1, st.rate);
    const sim =
      st.playing && lapWall < 8 && !this.following
        ? `<span class="warn">At this clock speed it laps every ${lapWall < 1 ? lapWall.toFixed(2) : lapWall.toFixed(1)} s. <a href="#" id="t-slow">Slow the clock</a> or Follow it.</span> `
        : '';
    const why =
      o.key === 'geo'
        ? 'GEO hangs over one longitude, so the trapped flux is steady in this static model.'
        : P < 3 * 3600
          ? 'The spikes are passes through the South Atlantic Anomaly (protons) and the outer-belt horns at high latitude (electrons).'
          : 'Each pass through the belts shows as a peak.';
    this.el.querySelector('#t-note').innerHTML =
      sim +
      `${why} <span class="m">Instantaneous AP8/AE8 ${st.solar.toUpperCase()} in an eccentric dipole, scaled so the daily mean matches the IRBEM orbit average (p ×${nz.p.toPrecision(2)}, e ×${nz.e.toPrecision(2)}).</span>`;
    const sl = this.el.querySelector('#t-slow');
    if (sl)
      sl.onclick = (ev) => {
        ev.preventDefault();
        this.onSlow && this.onSlow(o.key);
      };
    // profile: a fixed window that pages forward when "now" nears its right edge (or the orbit changes)
    const Wn = windowSec(o) * 1000,
      pr0 = this.prof;
    if (force || !pr0 || pr0.key !== o.key + st.solar || st.ms > pr0.t0 + 0.9 * Wn || st.ms < pr0.t0) {
      const pr = profile(TRAPPED, o, st.ms - 0.3 * Wn, st.solar, 240);
      pr.p = pr.p.map((v) => v * nz.p);
      pr.e = pr.e.map((v) => v * nz.e);
      this.prof = Object.assign(pr, { key: o.key + st.solar });
    }
    this.nowMs = st.ms;
    this.drawSpark();
  }

  drawSpark() {
    const cv = this.el.querySelector('#t-spark'),
      pr = this.prof;
    if (!cv || !pr) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2),
      cw = cv.clientWidth || 330,
      ch = 74;
    if (cv.width !== Math.round(cw * dpr)) {
      cv.width = Math.round(cw * dpr);
      cv.height = Math.round(ch * dpr);
    }
    const g = cv.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, cw, ch);
    const L = 34,
      R = 6,
      T = 6,
      B = 16,
      n = pr.t.length;
    const mx = Math.max(...pr.p, ...pr.e);
    if (!(mx > 0)) {
      g.fillStyle = '#7d7b75';
      g.font = '11px "IBM Plex Sans", system-ui, sans-serif';
      g.fillText('No trapped flux along this orbit', L, ch / 2);
      return;
    }
    const y1 = Math.ceil(Math.log10(mx)),
      y0 = y1 - 6;
    const X = (k) => L + ((cw - L - R) * k) / (n - 1),
      Y = (v) => T + ((y1 - Math.log10(v)) / (y1 - y0)) * (ch - T - B);
    g.font = '10px "IBM Plex Sans", system-ui, sans-serif';
    g.strokeStyle = '#26292f';
    g.lineWidth = 1;
    g.fillStyle = '#7d7b75';
    for (let k = y0; k <= y1; k += 2) {
      const y = Y(10 ** k);
      g.beginPath();
      g.moveTo(L, y);
      g.lineTo(cw - R, y);
      g.stroke();
      g.fillText('10' + sup(k), 4, y + 3);
    }
    const nowF = Math.max(0, Math.min(1, (this.nowMs - pr.t0) / (pr.W * 1000)));
    const Wh = pr.W / 3600,
      step = (Wh <= 3 ? 0.5 : Wh <= 8 ? 1 : Wh <= 16 ? 2 : 4) * 3600e3;
    for (let t = Math.ceil(pr.t0 / step) * step; t <= pr.t0 + pr.W * 1000; t += step) {
      const x = L + ((cw - L - R) * (t - pr.t0)) / (pr.W * 1000),
        lab = new Date(t).toISOString().slice(11, 16);
      if (x > L + 10 && x < cw - R - 10) g.fillText(lab, x - 13, ch - 3);
    }
    const xn = L + (cw - L - R) * nowF,
      kn = nowF * (n - 1);
    const line = (arr, col) => {
      g.strokeStyle = col;
      g.lineWidth = 1.6;
      g.lineJoin = 'round';
      for (const [k0, k1, a] of [
        [0, Math.ceil(kn), 1],
        [Math.floor(kn), n - 1, 0.35],
      ]) {
        // past solid, ahead faded
        g.globalAlpha = a;
        g.beginPath();
        let pen = false;
        for (let k = k0; k <= k1; k++) {
          const v = arr[k];
          if (!(v > 10 ** y0)) {
            pen = false;
            continue;
          }
          const x = X(k),
            y = Y(v);
          if (!pen) {
            g.moveTo(x, y);
            pen = true;
          } else g.lineTo(x, y);
        }
        g.stroke();
      }
      g.globalAlpha = 1;
    };
    line(pr.e, E_COL);
    line(pr.p, P_COL);
    g.strokeStyle = '#e9e8e4';
    g.globalAlpha = 0.7;
    g.beginPath();
    g.moveTo(xn, T);
    g.lineTo(xn, ch - B);
    g.stroke();
    g.globalAlpha = 1;
    g.fillStyle = '#e9e8e4';
    g.fillText('now', Math.min(xn + 3, cw - R - 20), T + 8);
    if (this.sparkHover != null && this.sparkHover >= L) {
      const k = Math.max(0, Math.min(n - 1, Math.round(((this.sparkHover - L) / (cw - L - R)) * (n - 1))));
      g.strokeStyle = '#b9b7b0';
      g.setLineDash([2, 3]);
      g.beginPath();
      g.moveTo(X(k), T);
      g.lineTo(X(k), ch - B);
      g.stroke();
      g.setLineDash([]);
      for (const [arr, col] of [
        [pr.p, P_COL],
        [pr.e, E_COL],
      ])
        if (arr[k] > 10 ** y0) {
          g.fillStyle = col;
          g.beginPath();
          g.arc(X(k), Y(arr[k]), 3, 0, 7);
          g.fill();
        }
      const r = this.el.querySelector('#t-spark').getBoundingClientRect(),
        dt = (pr.t[k] - this.nowMs) / 1000,
        utc = new Date(pr.t[k]).toISOString().slice(11, 16) + ' UTC';
      showTipAt(
        `<b>${utc}</b> <span class="m">${Math.abs(dt) < 60 ? 'now' : hms(Math.abs(dt)) + (dt > 0 ? ' from now (predicted)' : ' ago')}</span><br>` +
          `<span class="k">p &gt; 10 MeV ${fmt(pr.p[k])}</span><br><span class="k">e⁻ &gt; 0.5 MeV ${fmt(pr.e[k])}</span> <span class="m">cm⁻² s⁻¹</span>`,
        r.left + X(k),
        r.top + ch,
      );
    }
  }

  integ(sp, a, b) {
    const d = this.res.data[sp];
    if (!d) return 0;
    return SR.integrate(this.res.E, SR.total(this.res, sp), a, b);
  }

  draw() {
    this.el
      .querySelectorAll('#p-tabs button')
      .forEach((b) => b.setAttribute('aria-selected', b.dataset.k === this.sp));
    if (this.el.classList.contains('collapsed')) return;
    const cv = this.el.querySelector('#p-chart'),
      dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cw = cv.clientWidth || 350,
      chh = Math.round(cw * 0.62);
    if (cv.width !== Math.round(cw * dpr)) {
      cv.width = Math.round(cw * dpr);
      cv.height = Math.round(chh * dpr);
    }
    const g = cv.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const W = cw,
      H = chh;
    g.clearRect(0, 0, W, H);
    if (!this.res) return;
    const E = this.res.E,
      d = this.res.data[this.sp] || {},
      comps = Object.keys(d).filter((c) => COMP[c]);
    const XR = {
      H: [0.1, 1e5],
      He: [1, 1e5],
      O: [1, 1e5],
      Fe: [1, 1e5],
      'e-': [0.01, 1e5],
      n: [1e-8, 1e4],
      gamma: [1e-3, 1e4],
      pi: [1, 1e5],
    }[this.sp];
    const lo = XR[0],
      hi = XR[1];
    const tot = new Float64Array(E.length);
    comps.forEach((c) =>
      d[c].forEach((v, i) => {
        tot[i] += v;
      }),
    );
    let ymax = 0,
      xmin = Infinity,
      xmax = 0;
    const inX = (i) => E[i] >= lo && E[i] <= hi;
    for (let i = 0; i < E.length; i++)
      if (inX(i) && tot[i] > 0) {
        ymax = Math.max(ymax, tot[i]);
      }
    const floor = ymax * 1e-10;
    for (let i = 0; i < E.length; i++)
      if (inX(i) && tot[i] > floor) {
        xmin = Math.min(xmin, E[i]);
        xmax = Math.max(xmax, E[i]);
      }
    const L = 50,
      R = 10,
      T = 10,
      B = 34;
    const ink2 = '#b9b7b0',
      muted = '#7d7b75',
      grid = '#26292f';
    g.font = '11px "IBM Plex Sans", system-ui, sans-serif';
    g.fillStyle = muted;
    if (!(ymax > 0)) {
      g.fillText('None at this location', W / 2 - 50, H / 2);
      this.el.querySelector('#p-leg').innerHTML = '';
      return;
    }
    const lx0 = Math.floor(Math.log10(xmin)),
      lx1 = Math.ceil(Math.log10(xmax)),
      ly1 = Math.ceil(Math.log10(ymax)),
      ly0 = ly1 - 10;
    const X = (e) => L + ((Math.log10(e) - lx0) / (lx1 - lx0)) * (W - L - R),
      Y = (v) => T + ((ly1 - Math.log10(v)) / (ly1 - ly0)) * (H - T - B);
    g.strokeStyle = grid;
    g.lineWidth = 1;
    for (let k = lx0; k <= lx1; k++) {
      g.beginPath();
      g.moveTo(X(10 ** k), T);
      g.lineTo(X(10 ** k), H - B);
      g.stroke();
      g.fillText('10' + sup(k), X(10 ** k) - 10, H - B + 15);
    }
    for (let k = ly0; k <= ly1; k += 2) {
      g.beginPath();
      g.moveTo(L, Y(10 ** k));
      g.lineTo(W - R, Y(10 ** k));
      g.stroke();
      g.fillText('10' + sup(k), 20, Y(10 ** k) + 4);
    }
    g.fillStyle = ink2;
    const unit = ['H', 'e-', 'n', 'gamma', 'pi'].includes(this.sp) ? 'MeV' : 'MeV/n';
    g.fillText('kinetic energy (' + unit + ')', W / 2 - 40, H - 6);
    g.save();
    g.translate(11, H / 2 + 60);
    g.rotate(-Math.PI / 2);
    g.fillText('flux, cm⁻² s⁻¹ ' + unit + '⁻¹', 0, 0);
    g.restore();
    const line = (arr, color, w) => {
      g.strokeStyle = color;
      g.lineWidth = w;
      g.beginPath();
      let pen = false;
      for (let i = 0; i < E.length; i++) {
        const v = arr[i];
        if (!inX(i) || !(v > floor * 0.1)) {
          pen = false;
          continue;
        }
        const x = X(E[i]),
          y = Math.max(T, Math.min(H - B, Y(Math.max(v, 10 ** ly0))));
        if (!pen) {
          g.moveTo(x, y);
          pen = true;
        } else g.lineTo(x, y);
      }
      g.stroke();
    };
    g.lineCap = 'round';
    g.lineJoin = 'round';
    comps.forEach((c) => line(d[c], COMP[c][1], 2));
    if (comps.length > 1) line(tot, '#f0efec', 1);
    const shown = comps.filter((c) => d[c].some((v, i) => inX(i) && v > floor));
    this.el.querySelector('#p-leg').innerHTML =
      shown.map((c) => `<span><i style="background:${COMP[c][1]}"></i>${COMP[c][0]}</span>`).join('') +
      (shown.length > 1 ? '<span><i style="background:#f0efec"></i>Total</span>' : '');
  }
}
const sup = (k) =>
  String(k)
    .split('')
    .map((c) => '⁻⁰¹²³⁴⁵⁶⁷⁸⁹'['-0123456789'.indexOf(c)])
    .join('');
