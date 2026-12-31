// "Dose here": what a person and a silicon chip would absorb at the probe location, bare and inside a
// spacecraft, split by particle type, and placed on log ladders next to familiar reference doses.
// The physics (shell fold, depth interpolation, habitats, the four targets) lives in
// model/src/targets.js; this module binds it to the shielding table and draws the panel.
import { eventName } from './flares.js';
import * as SR from '../../../model/index.js';
import SHIELD from '../../../data/shield_data.json' with { type: 'json' };
import { say } from './words.js';
import { term } from '../../shared/terms/term.js';
import { showTipAt, hideTip, esc, wikiLink } from './ui.js';

const { BODY, HABITATS, wallText } = SR;
export { wallText };

/** Dose strip summary behind `wall`: {mGy, mSv} per day (model/src/targets.js orbitDose). */
export const orbitDose = (raw, wall) => SR.orbitDose(raw, wall, SHIELD);
/** The dose panel's four target rows behind `wall` (model/src/targets.js computeDoses). */
export const computeDoses = (raw, wall) => SR.computeDoses(raw, wall, SHIELD);
/** Per-species dose behind `wall` plus `extra` g/cm² (model/src/targets.js doseBehind). */
export const doseBehind = (raw, wall, extra = 0) => SR.doseBehind(raw, wall, SHIELD, extra);

// Particle categories, fixed order. Colors: the validated dark categorical palette (dataviz check:
// adjacent CVD dE >= 9.4, normal-vision dE >= 19.3, all >= 3:1 on the panel surface).
export const CATS = [
  { k: 'p', name: 'Protons', color: '#199e70' },
  { k: 'he', name: 'Helium', color: '#d95926' },
  { k: 'hz', name: 'Heavier ions (Z ≥ 3)', color: '#3987e5' },
  { k: 'e', name: 'Electrons and positrons', color: '#d55181' },
  { k: 'n', name: 'Neutrons', color: '#c98500' },
  { k: 'g', name: 'Photons', color: '#9085e9' },
  { k: 'pm', name: 'Pions and muons', color: '#008300' },
];
export const WALLS = [1, 3, 10, 30, SR.ISS_INTERIOR.id];
/** On the Moon: a lander's walls, or a shelter under soil. */
export const MOON_WALLS = [1, 10, ...Object.keys(SR.SHELTERS)];
/** Wall label in the menu and the summary. */
const wallShort = (t) =>
  SR.SHELTERS[t] ? SR.SHELTERS[t].short : HABITATS[t] ? 'ISS interior' : `${t} g/cm² Al`;
const wallOptions = (walls, now) =>
  walls
    .map(
      (t) =>
        `<option value="${t}"${t === now ? ' selected' : ''}>${wallShort(t).replace(/ Al$/, ' aluminum')}</option>`,
    )
    .join('');

// Reference doses (effective dose, Sv) and chip ratings (rad(Si)), with sources
const HUMAN_REF = [
  // [Sv, icon, name, source]
  [
    1e-7,
    '🍌',
    'Eating a banana',
    '0.1 µSv committed dose from its K-40. A conventional ballpark, not a measurement.',
  ],
  [2e-5, '🩻', 'Chest X-ray', '0.02 mSv, PA view (Mettler et al. 2008, Radiology 248:254)'],
  [3e-5, '✈️', 'NY–LA flight, round trip', '0.03 mSv (Bardo & Brown 2008 review, table 2)'],
  [
    1.8e-3,
    '🚀',
    'One day in deep space',
    '1.8 mSv/day GCR dose equivalent inside the MSL cruise stage (Zeitlin et al. 2013, Science 340:1080)',
  ],
  [3.1e-3, '🏠', 'Natural background, 1 year (US)', '3.1 mSv/yr (NCRP Report 160, 2009)'],
  [6.1e-3, '🏥', 'Chest CT', '6.1 mSv (Mettler et al. 2008)'],
  [5e-2, '👷', 'US radiation-worker limit, 1 year', '50 mSv TEDE per year (10 CFR 20.1201)'],
  [0.6, '🧑‍🚀', 'NASA career limit', '600 mSv effective dose (NASA-STD-3001 Vol. 1)'],
  [
    0.7,
    '🤢',
    'Acute radiation sickness',
    'Above ~0.7 Gy delivered in minutes to most of the body (CDC). An acute threshold, not comparable to slow chronic dose.',
  ],
  [4, '💀', 'LD50/60', 'Half die within 60 days without treatment: ~2.5–5 Gy acute (CDC)'],
];
const CHIP_REF = [
  [3e3, 'M'],
  [1e4, 'D'],
  [3e4, 'P'],
  [5e4, 'L'],
  [1e5, 'R'],
  [3e5, 'F'],
  [5e5, 'G'],
  [1e6, 'H'],
].map(([v, l]) => [
  v,
  l,
  `Hardness level ${l}`,
  `Part guaranteed to ${fmtRad(v)}(Si) total ionizing dose (MIL-PRF-38535 RHA designator)`,
]);

const METHODS = `<b>How the dose is computed</b><br>Free-space spectra at the probe location, folded through Geant4 11.4 (QBBC) responses of isotropically irradiated spherical aluminum shells from 0.3 to 100 g/cm², interpolated in log thickness. A habitat such as the ISS interior is a distribution of depths over directions, folded sector by sector. On the Moon the ground hides half the sky; what it sends up, and the field under soil, come from Geant4 on flat ground.<br><b>People:</b> dose equivalent with the ICRP 60 Q(L), at ${BODY} g/cm² depth (blood-forming organs), behind the suit or the wall. Charged particles by stopping power in water; neutrons and photons by the Geant4 mean dose in a 15 cm water sphere.<br><b>Chips:</b> absorbed dose in silicon at the shell center = water dose × S<sub>Si</sub>/S<sub>water</sub> (0.80 for ions, 0.84 for e±, 0.90 for γ, ~0.05 for neutrons).<br>Trapped protons in LEO and SEP peaks are the least certain parts.`;
/** Exposure durations: [label, days]. */
export const DUR = [
  ['1 h', 1 / 24],
  ['1 day', 1],
  ['30 days', 30],
  ['6 months', 182.6],
  ['1 year', 365.25],
  ['15 years', 5479],
];

function pfx(v, unit, steps) {
  for (const [f, p] of steps)
    if (Math.abs(v) >= f * 0.9995) {
      const x = v / f;
      return (x >= 100 ? x.toFixed(0) : x >= 10 ? x.toFixed(1) : x.toFixed(2)) + ' ' + p + unit;
    }
  const [f, p] = steps[steps.length - 1];
  return (v / f).toPrecision(2) + ' ' + p + unit;
}
function fmtSv(v) {
  return v > 0
    ? pfx(v, 'Sv', [
        [1, ''],
        [1e-3, 'm'],
        [1e-6, 'µ'],
        [1e-9, 'n'],
      ])
    : '0';
}
function fmtRad(v) {
  return v > 0
    ? pfx(v, 'rad', [
        [1e6, 'M'],
        [1e3, 'k'],
        [1, ''],
        [1e-3, 'm'],
        [1e-6, 'µ'],
      ])
    : '0';
}
const fmtBananas = (sv) => {
  const n = sv / 1e-7;
  return n < 1
    ? 'less than one banana'
    : n < 1e4
      ? `${Math.round(n).toLocaleString('en-US')} bananas`
      : `${n / 1e6 >= 1 ? (n / 1e6).toPrecision(2) + ' million' : Math.round(n / 1e3).toLocaleString('en-US') + ' thousand'} bananas`;
};

/** A small log bar from a third of the measured low to three times its high, the range shaded and the model marked. */
function checkBar(v, m) {
  const lo = Math.log10(m.lo / 3),
    hi = Math.log10(m.hi * 3);
  const x = (q) => ((Math.log10(Math.min(Math.max(q, 10 ** lo), 10 ** hi)) - lo) / (hi - lo)) * 100;
  return `<span class="r" style="left:${x(m.lo).toFixed(1)}%;width:${(x(m.hi) - x(m.lo)).toFixed(1)}%"></span><span class="k" style="left:${x(v).toFixed(1)}%"></span>`;
}

// ------------------------------------------------------------------ panel
/** Measured doses beside the model, by orbit key. Values and sources: data/provenance.json. */
export const MEASURED = {
  'c_400_51.6': {
    lo: 0.2,
    hi: 0.36,
    name: 'DOSIS',
    tip: '<b>Measured: 0.20 to 0.36 mGy/day</b><br>Passive dosimeters at 11 places in the Columbus module, absorbed dose (Berger et al. 2016, DOSIS).',
  },
};

/**
 * The Dose tab of the Dose and spectra drawer: four targets (a person on a spacewalk and inside,
 * a silicon chip exposed and inside) behind the chosen wall over the chosen duration, on log
 * ladders of reference doses, with the check against measurement where one exists. The rows come
 * from the engine's `doses` op on the probe's last result (apps/shared/engine).
 */
export class DosePanel {
  /**
   * @param {HTMLElement} el  the tab's body
   * @param {{ call: Function }} engine
   */
  constructor(el, engine) {
    this.el = el;
    this.engine = engine;
    this.wall = 10;
    this.walls = WALLS;
    this.dur = 1;
    this.where = '';
    this.gen = 0;
    el.innerHTML = `
      <p class="dr-fail" id="d-fail" role="status" hidden></p>
      <div class="dctl">
        <label class="dsel" data-tip="How long the exposure lasts at a constant rate. During a solar event, 'Whole event' gives the event-integrated dose instead.">For<select aria-label="Exposure duration" id="d-dur"></select></label>
        <label class="dsel" data-tip="Aluminum wall of the spacecraft, as a spherical shell (Geant4 responses from 0.3 to 100 g/cm²). ISS interior: the as-built shielding distribution at a typical point inside the station, median 55 g/cm² (Koontz et al. 2005), folded direction by direction. Soil: flat lunar ground above a shelter.">Wall<select aria-label="Wall shielding" id="d-wall">${wallOptions(WALLS, 10)}</select></label>
      </div>
      <div id="d-compare"></div>
      <p class="drec" id="d-rec" hidden></p>
      <div class="dctx" id="d-ctx"></div>
      <details class="d-extra"><summary>Particle contributions</summary>
      <div class="dleg" id="d-leg"></div>
      <div class="drows" id="d-rows"></div>
      </details>
      <details class="d-extra" id="d-refs"><summary>Reference doses and measurements</summary>
      <div class="dlad"><div class="dlt">People <span class="m">${term('doseeq', 'dose equivalent')}, beside everyday and regulatory references</span></div><svg id="d-hum"></svg></div>
      <div class="dlad"><div class="dlt">Chips <span class="m">${term('tid', 'total ionizing dose')} in silicon, beside MIL-PRF-38535 hardness levels</span></div><svg id="d-chip"></svg></div>
      <div class="dcheck" id="d-check" hidden></div>
      </details>
      <div class="dnote" id="d-note"></div>`;
    el.querySelector('#d-dur').onchange = (e) => {
      this.dur = e.target.value === 'event' ? 'event' : +e.target.value;
      this.userDur = true;
      this.linkDur = null;
      this.onChoice?.();
      this.render();
    };
    el.querySelector('#d-ctx').onclick = (e) => {
      if (e.target.closest('#d-start') && this.onStartEvent) this.onStartEvent();
    };
    el.querySelector('#d-refs').ontoggle = (e) => {
      if (e.target.open) this.render();
    };
    this.durOptions();
    el.querySelector('#d-wall').onchange = (e) => {
      this.wall = HABITATS[e.target.value] ? e.target.value : +e.target.value;
      this.userWall = true;
      this.linkWall = null;
      this.onChoice?.();
      this.recompute();
    };
    el.addEventListener('pointermove', (e) => this.hover(e));
    el.addEventListener('pointerleave', () => hideTip());
  }
  /** The wall and duration a link carries: those the visitor or a link chose, else null. */
  choice() {
    return {
      wall: this.linkWall ?? (this.userWall ? String(this.wall) : null),
      dur: this.linkDur ?? (this.userDur ? String(this.dur) : null),
    };
  }
  /**
   * Take a link's wall and duration (null: the defaults). They wait for the first place that offers
   * them, since the place and the event a link names arrive with the probe's next result.
   */
  choose({ wall = null, dur = null }) {
    this.linkWall = wall;
    this.linkDur = dur;
    this.userWall = this.userDur = false;
    if (wall === null && this.defWall != null) {
      this.wall = this.defWall;
      this.el.querySelector('#d-wall').value = String(this.wall);
    }
    if (dur === null) {
      this.dur = this.evi?.on && this.evi.evRid != null ? 'event' : 1;
      this.durOptions();
    }
    if (this.rid != null) this.recompute();
  }
  /** Whether the tab is on screen (hud/panels.js sets it). */
  get isOpen() {
    return this.isVisible ? this.isVisible() : true;
  }
  /** The walls the place offers; one the new place lacks gives way to its default. */
  setWalls(walls) {
    if (walls === this.walls) return;
    this.walls = walls;
    this.defWall = null;
    if (!walls.includes(this.wall)) this.wall = 10;
    this.el.querySelector('#d-wall').innerHTML = wallOptions(walls, this.wall);
  }
  /**
   * The wall that fits the probe's location (the ISS interior on the ISS orbit). A choice made in
   * the menu holds until the location calls for a different default.
   */
  defaultWall(w) {
    if (w !== this.defWall) {
      this.defWall = w;
      this.userWall = false;
    }
    const linked = this.walls.find((x) => String(x) === this.linkWall);
    if (linked !== undefined) {
      this.linkWall = null;
      this.userWall = true;
      this.wall = linked;
      this.el.querySelector('#d-wall').value = String(linked);
    }
    if (!this.userWall && w !== this.wall) {
      this.wall = w;
      this.el.querySelector('#d-wall').value = String(w);
    }
  }
  invalidate() {
    this.gen++;
    this.T = this.TE = this.rid = null;
    this.stale = true;
    this.el.classList.add('pending');
    this.fail('');
  }
  /** The probe's new result ({ rid }), where it is, its flags and the event's state ({ on, evRid, ... }). */
  update(out, where, flags, evi) {
    const was = this.evi && this.evi.on;
    this.invalidate();
    this.rid = out.rid;
    this.where = where;
    this.flags = flags || [];
    this.evi = evi || { on: false };
    if (!!was !== !!this.evi.on) {
      if (this.evi.on && this.evi.evRid != null) this.dur = 'event';
      else if (this.dur === 'event') this.dur = 1;
      this.userDur = false;
      this.durOptions();
    }
    if (this.linkDur != null && (this.linkDur !== 'event' || this.evi.evRid != null)) {
      this.dur = this.linkDur === 'event' ? 'event' : +this.linkDur;
      this.linkDur = null;
      this.userDur = true;
      this.durOptions();
    }
    if (this.isOpen || this.needsSummary?.()) this.recompute();
  }
  durOptions() {
    const ev = this.evi && this.evi.on && this.evi.evRid != null,
      sel = this.el.querySelector('#d-dur');
    sel.innerHTML =
      (ev ? `<option value="event">Whole event</option>` : '') +
      DUR.map(([l, d]) => `<option value="${d}">${l}</option>`).join('');
    sel.value = String(this.dur);
  }
  /** A line saying the numbers could not be computed (empty text hides it). */
  fail(text) {
    const el = this.el.querySelector('#d-fail');
    el.textContent = text || '';
    el.hidden = !text;
  }
  /** Ask the engine for the rows behind the wall; a newer request supersedes this one. */
  async recompute() {
    if (this.rid == null) return;
    this.T = this.TE = null;
    this.el.classList.add('pending');
    this.onSummary?.('Calculating…', '');
    const gen = ++this.gen;
    const evRid = this.evi && this.evi.evRid != null ? this.evi.evRid : null;
    let out;
    try {
      out = await this.engine.call('doses', { rid: this.rid, wall: this.wall, evRid });
    } catch (e) {
      console.error(e);
      if (gen !== this.gen) return;
      this.onSummary?.('Dose unavailable', '');
      const gone = this.engine.mode === 'failed';
      this.fail(
        gone
          ? 'The model could not compute the dose: its engine did not load. Reload the page to try again.'
          : 'The model could not compute the dose. Trying again.',
      );
      if (!gone) setTimeout(() => gen === this.gen && this.recompute(), 3000);
      return;
    }
    if (!out || gen !== this.gen) return;
    this.el.querySelector('#d-fail').hidden = true;
    this.el.classList.remove('pending');
    this.T = out.rate;
    this.TE = out.event || null;
    this.stale = false;
    this.render();
  }
  /** The tab came on screen: bring it up to date. */
  shown() {
    if (this.stale || !this.T) this.recompute();
    else this.render();
  }

  render() {
    if (!this.T) return;
    const el = this.el,
      whole = this.dur === 'event' && this.TE;
    const T = whole ? this.TE : this.T,
      d = whole ? 1 / 86400 : this.dur === 'event' ? 1 : this.dur; // fluence spectra: "per day" x 86400
    if (this.needsSummary?.()) {
      const total = T.find((row) => row.id === 'crew').perDay * d;
      const duration = whole ? 'storm only' : DUR.find(([, days]) => days === d)[0];
      const wall = wallShort(this.wall);
      this.onSummary('Total dose · ' + fmtSv(total), 'Crew dose equivalent · ' + duration + ' · ' + wall);
    }
    if (!this.isOpen) return;
    this.cur = { T, d };
    const ev = this.evi || {};
    el.querySelector('#d-ctx').innerHTML = whole
      ? `<b>Whole event:</b> ${say(eventName(ev.label))}, dose from solar ions and neutrons over the entire event. It excludes the cosmic-ray background. Closer to the Sun than Earth it grows with the inverse square of distance; farther out the model keeps Earth's value, which is conservative.`
      : ev.measured
        ? `<b>Solar particle event, measured:</b> the solar-proton part is the spectrum fitted to GOES at this moment${ev.measured.since ? ` (the event began ${esc(String(ev.measured.since).slice(0, 16).replace('T', ' '))} UTC)` : ''}, held at that rate for the period chosen; a real event changes within hours. Measured at Earth; elsewhere the model scales it with distance from the Sun.`
        : ev.on
          ? `<b>Solar event running:</b> the estimate holds the event’s ${ev.average ? 'average' : 'peak'} proton flux constant for the selected duration. Pick “Whole event” for the integrated solar dose.`
          : `Quiet conditions <button type="button" class="rs-btn" id="d-start" data-tip="Starts the chosen reference event at the clock's time; the camera and the date stay where they are">Simulate solar event</button>`;
    const present = CATS.filter((c) => T.some((x) => x.cats[c.k] > 1e-3 * x.perDay));
    el.querySelector('#d-leg').innerHTML = present
      .map((c) => `<span><i style="background:${c.color}"></i>${c.name}</span>`)
      .join('');
    el.querySelector('#d-rows').innerHTML = T.map((x) => {
      const tot = x.perDay * d,
        segs = CATS.filter((c) => x.cats[c.k] > 0)
          .map((c) => {
            const f = x.cats[c.k] / x.perDay;
            return f < 0.004
              ? ''
              : `<i class="seg" style="flex:${f.toFixed(4)};background:${c.color}" data-row="${x.id}" data-cat="${c.k}"></i>`;
          })
          .join('');
      const val = x.kind === 'human' ? fmtSv(tot) : fmtRad(tot) + '(Si)';
      const extra =
        x.kind === 'human'
          ? `<span class="m">≈ ${fmtBananas(tot)}</span>`
          : `<span class="m">${pfx(tot / 100, 'Gy', [
              [1e3, 'k'],
              [1, ''],
              [1e-3, 'm'],
              [1e-6, 'µ'],
            ])}(Si)</span>`;
      return `<div class="drow"><div class="dn"><span class="dk ${x.kind}"></span><div><div>${x.name}</div><div class="m">${x.sub}${x.capped ? ` (computed at ${SR.maxShell(SHIELD)} g/cm², the thickest simulated wall)` : ''}</div></div></div>
        <div class="dbar">${segs || '<span class="m">none</span>'}</div><div class="dv"><b>${say(val)}</b>${extra}</div></div>`;
    }).join('');
    const H = T.filter((x) => x.kind === 'human'),
      C = T.filter((x) => x.kind === 'chip');
    el.querySelector('#d-compare').innerHTML =
      compareDose(H, d, 'Astronaut', this.walls === MOON_WALLS ? 'Surface' : 'Spacewalk', fmtSv) +
      compareDose(C, d, 'Silicon', 'Exposed', (v) => fmtRad(v) + '(Si)') +
      (T.some((x) => x.capped) ? `<p>Shielding capped at ${SR.maxShell(SHIELD)} g/cm².</p>` : '');
    if (el.querySelector('#d-refs').open) {
      this.ladder(
        el.querySelector('#d-hum'),
        [-8, 1],
        HUMAN_REF,
        H.map((x) => [x.perDay * d, x]),
        fmtSv,
        (v) => {
          const e = Math.round(Math.log10(v));
          return [
            '10 nSv',
            '100 nSv',
            '1 µSv',
            '10 µSv',
            '100 µSv',
            '1 mSv',
            '10 mSv',
            '100 mSv',
            '1 Sv',
            '10 Sv',
          ][e + 8];
        },
      );
      this.ladder(
        el.querySelector('#d-chip'),
        [-4, 7],
        CHIP_REF,
        C.map((x) => [x.perDay * d, x]),
        (v) => fmtRad(v) + '(Si)',
        (v) => {
          const e = Math.round(Math.log10(v));
          return [
            '100 µrad',
            '1 mrad',
            '10 mrad',
            '100 mrad',
            '1 rad',
            '10 rad',
            '100 rad',
            '1 krad',
            '10 krad',
            '100 krad',
            '1 Mrad',
            '10 Mrad',
          ][e + 4];
        },
      );
    }
    // the check against measurement (the ISS: DOSIS, absorbed dose inside the station)
    const chk = el.querySelector('#d-check');
    const m = ev.place && MEASURED[ev.place];
    chk.hidden = !(m && ev.strip);
    if (m && ev.strip) {
      const v = ev.strip.mGy;
      const f = (x) => (x >= 10 ? x.toFixed(0) : x >= 1 ? x.toFixed(1) : x.toFixed(2));
      const verdict =
        v >= m.lo && v <= m.hi
          ? 'Inside the measured range.'
          : v > m.hi
            ? `Above the measured range, by a factor of ${(v / m.hi).toFixed(1)}.`
            : `Below the measured range, by a factor of ${(m.lo / v).toFixed(1)}.`;
      chk.innerHTML =
        `<div class="dck-h">Check against measurement</div>` +
        `<div class="dck-v"><span class="dck-m" data-tip="<b>Model: absorbed dose inside the station</b><br>Orbit average${ev.on ? ' at the event peak' : ''}, in water, behind the ISS interior shielding. Expected accuracy: a factor of 2 to 3."><b>${f(v)}</b> ${term('gy', 'mGy')}/day <span class="m">model</span></span>` +
        `<span class="dck-x" data-tip="${esc(m.tip)}"><b>${m.lo.toFixed(2)} to ${m.hi.toFixed(2)}</b> <span class="m">measured (${m.name})</span></span></div>` +
        `<div class="dck-bar" aria-hidden="true">${checkBar(v, m)}</div>` +
        `<p class="m">${verdict} Absorbed dose inside the station; the people rows above are dose equivalent, in mSv.</p>`;
    }
    // where the drawer's inputs differ from those of the Now card's dose (live-ux 3.4)
    const rec = el.querySelector('#d-rec');
    const why = this.reconcile ? this.reconcile({ wall: this.wall }) : null;
    rec.hidden = !why;
    rec.textContent = why ? `Not the Now value: ${why}.` : '';
    el.querySelector('#d-note').innerHTML =
      `<span class="meth" data-tip="${esc(METHODS)}">Model accuracy: within 2 to 3 times</span> · ${this.walls === MOON_WALLS ? wikiLink('lunar-surface', 'Method and sources') : wikiLink('dose', 'Method and sources')}`;
  }

  // Log ladder: references as icons (or short letters) above the axis, hover for name, value and source;
  // our targets as markers on the axis with short value labels below.
  ladder(svg, [e0, e1], refs, marks, fmtV, tickLab) {
    const W = svg.clientWidth || 700,
      padL = 10,
      padR = 10,
      icon = refs[0][1].length > 2 || /\p{Extended_Pictographic}/u.test(refs[0][1]);
    const X = (v) => padL + ((Math.log10(v) - e0) / (e1 - e0)) * (W - padL - padR);
    const ctx = document.createElement('canvas').getContext('2d');
    ctx.font = '11px "IBM Plex Sans", system-ui, sans-serif';
    const place = (items, rowsN, wOf) => {
      const rows = Array.from({ length: rowsN }, () => []);
      return items.map((it) => {
        const w = wOf(it),
          x = Math.min(Math.max(it.x - w / 2, 0), W - w);
        for (let r = 0; r < rowsN; r++)
          if (rows[r].every(([a, b]) => x + w + 2 < a || x > b + 2)) {
            rows[r].push([x, x + w]);
            return { ...it, lx: x, w, row: r };
          }
        return { ...it, lx: x, w, row: rowsN - 1 };
      });
    };
    const R = place(
      refs.map(([v, ic, name, src]) => ({ x: X(v), v, ic, name, src })),
      2,
      () => (icon ? 20 : 14),
    );
    const rowH = icon ? 22 : 15,
      axY = 8 + (Math.max(...R.map((r) => r.row)) + 1) * rowH,
      parts = [];
    for (const r of R) {
      const cy = axY - 6 - r.row * rowH - (icon ? 8 : 4),
        tip = esc(`<b>${r.name}</b> · ${fmtV(r.v)}<br>${r.src}`);
      parts.push(
        `<line x1="${r.x}" y1="${axY}" x2="${r.x}" y2="${cy + (icon ? 9 : 4)}" class="rl"/>`,
        `<text x="${r.x}" y="${cy + (icon ? 6 : 4)}" text-anchor="middle" class="${icon ? 'ri' : 'rt'}" data-tip="${tip}">${r.ic}</text>`,
      );
    }
    parts.push(`<line x1="${padL}" y1="${axY}" x2="${W - padR}" y2="${axY}" class="ax"/>`);
    // a label every decade where there is room, else every second or third
    const every = Math.max(1, Math.ceil(54 / ((W - padL - padR) / (e1 - e0))));
    for (let e = e0; e <= e1; e++) {
      const x = X(10 ** e);
      parts.push(`<line x1="${x}" y1="${axY - 3}" x2="${x}" y2="${axY + 3}" class="ax"/>`);
      if ((e - e0) % every === 0)
        parts.push(
          `<text x="${x}" y="${axY + 14}" class="tl" text-anchor="middle">${tickLab(10 ** e)}</text>`,
        );
    }
    const clampX = (v) => X(Math.min(Math.max(v, 10 ** e0), 10 ** e1));
    const short = { eva: 'Spacewalk', crew: 'Inside', chip: 'Exposed', chipin: 'Inside' };
    const M = place(
      marks
        .filter(([v]) => v > 0)
        .map(([v, tg]) => ({ x: clampX(v), v, tg, text: `${short[tg.id]} ${fmtV(v)}` })),
      2,
      (m) => ctx.measureText(m.text).width + 8,
    );
    for (const m of M) {
      const y = axY + 29 + m.row * 13,
        hollow = m.tg.id === 'crew' || m.tg.id === 'chipin',
        sq = m.tg.kind === 'chip';
      const tip = esc(`<b>${m.tg.name}</b><br>${fmtV(m.v)}`);
      parts.push(
        `<line x1="${m.x}" y1="${axY + 5}" x2="${m.x}" y2="${y - 10}" class="ml"/>`,
        sq
          ? `<rect x="${m.x - 4.5}" y="${axY - 4.5}" width="9" height="9" rx="1.5" class="${hollow ? 'mk h' : 'mk'}" data-tip="${tip}"/>`
          : `<circle cx="${m.x}" cy="${axY}" r="5" class="${hollow ? 'mk h' : 'mk'}" data-tip="${tip}"/>`,
        `<text x="${m.lx + 4}" y="${y}" class="mt" data-tip="${tip}">${esc(m.text)}</text>`,
      );
    }
    svg.setAttribute('viewBox', `0 0 ${W} ${axY + 46}`);
    svg.setAttribute('height', axY + 46);
    svg.innerHTML = parts.join('');
  }

  hover(e) {
    const s = e.target.closest && e.target.closest('.seg');
    if (!s) return;
    const x = this.cur.T.find((q) => q.id === s.dataset.row),
      c = CATS.find((q) => q.k === s.dataset.cat),
      v = x.cats[c.k] * this.cur.d;
    showTipAt(
      `<b>${c.name}</b> · ${esc(x.name)}<br><span class="k">${x.kind === 'human' ? fmtSv(v) : fmtRad(v) + '(Si)'}</span> · ${((100 * x.cats[c.k]) / x.perDay).toFixed(1)} % of the total`,
      e.clientX,
      e.clientY,
    );
  }
}

// Each pair shares a linear scale. Human and silicon doses have different units.
function compareDose([outer, inner], days, title, label, format) {
  const a = outer.perDay * days,
    b = inner.perDay * days;
  const max = Math.max(a, b);
  const delta = a > 0 ? 100 * (b / a - 1) : null;
  const change =
    delta === null
      ? ''
      : delta === 0
        ? 'Equal'
        : (Math.abs(delta) < 1
            ? '&lt;1'
            : delta < -99 && delta > -100
              ? '&gt;99'
              : Math.round(Math.abs(delta))) +
          '% ' +
          (delta < 0 ? 'lower' : 'higher') +
          ' inside';
  return `<section class="dose-pair"><div><strong>${title}</strong><span>${change}</span></div>
 ${[a, b].map((v, i) => `<div class="dose-reading"><span>${i ? 'Inside' : label}</span><i aria-hidden="true"><i style="width:${max ? (100 * v) / max : 0}%"></i></i><b>${say(format(v))}</b></div>`).join('')}</section>`;
}
