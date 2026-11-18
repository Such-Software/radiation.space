// "Dose here": what a person and a silicon chip would absorb at the probe location, bare and inside a
// spacecraft, split by particle type, and placed on log ladders next to familiar reference doses.
// Physics: the probe's free-space spectra folded through the Geant4 spherical Al-shell responses
// (SR.shield) and converted to dose with SR.dose (charged particles by stopping power in water with ICRP 60
// Q(L); neutrons and photons by the Geant4 15 cm water-sphere response).
import * as SR from '../../../model/index.js';
import SHIELD from '../../../data/shield_data.json' with { type: 'json' };
import { showTipAt, hideTip, esc, wikiLink } from './ui.js';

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
const catOf = (sp) =>
  sp === 'H'
    ? 'p'
    : sp === 'He'
      ? 'he'
      : sp === 'e-' || sp === 'e+'
        ? 'e'
        : sp === 'n'
          ? 'n'
          : sp === 'gamma'
            ? 'g'
            : sp === 'pi' || sp === 'mu'
              ? 'pm'
              : 'hz';
// Dose in silicon relative to water. Charged particles: ratio of mass collision stopping powers
// (Bethe: 0.77 at 10 MeV to 0.83 at 1 GeV for protons; ~0.84 for MeV electrons). Photons: ratio of mass
// energy-absorption coefficients near 1 MeV (~0.90). Neutrons: Si has no hydrogen, so its kerma is a few
// per cent of tissue kerma below ~20 MeV; 0.05 is an order-of-magnitude factor.
const SI = { p: 0.8, he: 0.8, hz: 0.8, pm: 0.8, e: 0.84, g: 0.9, n: 0.05 };

const SUIT = 0.3,
  BODY = 5; // g/cm2: EVA suit (thinnest Geant4 shell), blood-forming-organ depth
export const WALLS = [1, 3, 10, 30, SR.ISS_INTERIOR.id];
const mm = (t) => ((t / 2.699) * 10).toPrecision(2);
const HABITATS = { [SR.ISS_INTERIOR.id]: SR.ISS_INTERIOR };
const habitatSectors = {};
/** Wall label: "10 g/cm² Al", or the habitat's name. */
export const wallText = (wall) => (HABITATS[wall] ? HABITATS[wall].name : `${wall} g/cm² Al`);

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

const METHODS = `<b>How the dose is computed</b><br>Free-space spectra at the probe location, folded through Geant4 11.4 (QBBC) responses of isotropically irradiated spherical aluminum shells from 0.3 to 100 g/cm², interpolated in log thickness. A habitat such as the ISS interior is a distribution of depths over directions, folded sector by sector.<br><b>People:</b> dose equivalent with the ICRP 60 Q(L), at ${BODY} g/cm² depth (blood-forming organs), behind the suit or the wall. Charged particles by stopping power in water; neutrons and photons by the Geant4 mean dose in a 15 cm water sphere.<br><b>Chips:</b> absorbed dose in silicon at the shell center = water dose × S<sub>Si</sub>/S<sub>water</sub> (0.80 for ions, 0.84 for e±, 0.90 for γ, ~0.05 for neutrons).<br>Trapped protons in LEO and SEP peaks are the least certain parts.`;
const DUR = [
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

// ------------------------------------------------------------------ physics
const shieldCache = new WeakMap();
function doseAtGrid(raw, t) {
  let c = shieldCache.get(raw);
  if (!c) shieldCache.set(raw, (c = {}));
  if (!c[t]) c[t] = SR.dose(SR.shield(raw, t, SHIELD), SHIELD, [], false);
  return c[t];
}
// per-species {mGy_day, mSv_day} behind t g/cm2 Al, log-interpolated between the simulated shells
function doseAt(raw, t) {
  const g = SHIELD.thicknesses;
  if (t <= g[0]) return doseAtGrid(raw, g[0]).by;
  if (t >= g[g.length - 1]) return doseAtGrid(raw, g[g.length - 1]).by;
  let i = 0;
  while (g[i + 1] < t) i++;
  const a = doseAtGrid(raw, g[i]).by,
    b = doseAtGrid(raw, g[i + 1]).by,
    f = Math.log(t / g[i]) / Math.log(g[i + 1] / g[i]),
    out = {};
  const lerp = (x, y) =>
    x > 0 && y > 0 ? Math.exp(Math.log(x) + f * (Math.log(y) - Math.log(x))) : x + f * (y - x);
  for (const sp of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const x = a[sp] || { mGy_day: 0, mSv_day: 0 },
      y = b[sp] || { mGy_day: 0, mSv_day: 0 };
    out[sp] = { mGy_day: lerp(x.mGy_day, y.mGy_day), mSv_day: lerp(x.mSv_day, y.mSv_day) };
  }
  return out;
}
/**
 * Orbit-strip summary behind `wall` g/cm2 Al: absorbed dose in water at the wall (what a dosimeter
 * mounted in the module reads), and dose equivalent to organs a further BODY g/cm2 deep.
 */
export function orbitDose(raw, wall) {
  const sum = (by, k) => Object.values(by).reduce((a, d) => a + d[k], 0);
  return { mGy: sum(doseBehind(raw, wall), 'mGy_day'), mSv: sum(doseBehind(raw, wall, BODY), 'mSv_day') };
}
/**
 * Per-species dose behind a wall plus `extra` g/cm2: a single shell thickness, or a habitat's
 * shielding distribution folded sector by sector (model/src/habitat.js).
 */
function doseBehind(raw, wall, extra = 0) {
  const h = HABITATS[wall];
  if (!h) return doseAt(raw, wall + extra);
  const S = (habitatSectors[wall] ||= SR.sectors(h)),
    out = {};
  for (const { t, w } of S)
    for (const [sp, d] of Object.entries(doseAt(raw, t + extra))) {
      const o = (out[sp] ||= { mGy_day: 0, mSv_day: 0 });
      o.mGy_day += w * d.mGy_day;
      o.mSv_day += w * d.mSv_day;
    }
  return out;
}
export function computeDoses(raw, wall) {
  const T = [
    {
      id: 'eva',
      kind: 'human',
      name: 'Astronaut on a spacewalk',
      sub: `suit ${SUIT} g/cm², organs ${BODY} g/cm² deep`,
      t: SUIT + BODY,
    },
    {
      id: 'crew',
      kind: 'human',
      name: 'Astronaut inside',
      sub: `${wallText(wall)} + ${BODY} g/cm² body`,
      t: wall,
      extra: BODY,
    },
    {
      id: 'chip',
      kind: 'chip',
      name: 'Silicon chip, exposed',
      sub: `${SUIT} g/cm² lid (${mm(SUIT)} mm Al)`,
      t: SUIT,
    },
    {
      id: 'chipin',
      kind: 'chip',
      name: 'Silicon chip inside',
      sub: HABITATS[wall] ? wallText(wall) : `${wall} g/cm² Al (${mm(wall)} mm)`,
      t: wall,
    },
  ];
  for (const x of T) {
    const by = doseBehind(raw, x.t, x.extra || 0),
      cats = Object.fromEntries(CATS.map((c) => [c.k, 0]));
    for (const [sp, d] of Object.entries(by)) {
      const k = catOf(sp);
      cats[k] += x.kind === 'human' ? d.mSv_day * 1e-3 : (d.mGy_day * SI[k]) / 10; // Sv/day, or rad(Si)/day (1 rad = 10 mGy)
    }
    x.cats = cats;
    x.perDay = Object.values(cats).reduce((s, v) => s + v, 0);
    x.capped = !HABITATS[x.t] && x.t + (x.extra || 0) > SHIELD.thicknesses[SHIELD.thicknesses.length - 1];
  }
  return T;
}

// ------------------------------------------------------------------ panel
export class DosePanel {
  constructor(el) {
    this.el = el;
    this.wall = 10;
    this.dur = 1;
    this.raw = null;
    this.where = '';
    el.innerHTML = `
      <div class="dh"><b>Dose here</b><span class="dw" id="d-where"></span>
        <label class="dsel" data-tip="How long the exposure lasts at a constant rate. During a solar event, 'Whole event' gives the event-integrated dose instead.">For<select id="d-dur"></select></label>
        <label class="dsel" data-tip="Aluminum wall of the spacecraft, as a spherical shell (Geant4 responses from 0.3 to 100 g/cm²). ISS interior: the as-built shielding distribution at a typical point inside the station, median 55 g/cm² (Koontz et al. 2005), folded direction by direction.">Spacecraft wall<select id="d-wall">${WALLS.map((t) => `<option value="${t}"${t === 10 ? ' selected' : ''}>${HABITATS[t] ? wallText(t) : `${t} g/cm² Al · ${mm(t)} mm`}</option>`).join('')}</select></label>
        <button class="x" id="d-x" aria-label="Close">×</button></div>
      <div class="dctx" id="d-ctx"></div>
      <div class="dleg" id="d-leg"></div>
      <div class="drows" id="d-rows"></div>
      <div class="dlad"><div class="dlt">People <span class="m">dose equivalent, next to everyday and regulatory references</span></div><svg id="d-hum"></svg></div>
      <div class="dlad"><div class="dlt">Chips <span class="m">total ionizing dose in silicon, next to MIL-PRF-38535 hardness levels</span></div><svg id="d-chip"></svg></div>
      <div class="dnote" id="d-note"></div>`;
    el.querySelector('#d-x').onclick = () => this.close();
    el.querySelector('#d-dur').onchange = (e) => {
      this.dur = e.target.value === 'event' ? 'event' : +e.target.value;
      this.render();
    };
    el.querySelector('#d-ctx').onclick = (e) => {
      if (e.target.id === 'd-start' && this.onStartEvent) this.onStartEvent();
    };
    this.durOptions();
    el.querySelector('#d-wall').onchange = (e) => {
      this.wall = HABITATS[e.target.value] ? e.target.value : +e.target.value;
      this.userWall = true;
      this.recompute();
    };
    el.addEventListener('pointermove', (e) => this.hover(e));
    el.addEventListener('pointerleave', () => hideTip());
  }
  get isOpen() {
    return this.el.classList.contains('open');
  }
  open() {
    this.el.classList.add('open');
    this.recompute();
  }
  close() {
    this.el.classList.remove('open');
    hideTip();
  }
  toggle() {
    if (this.isOpen) this.close();
    else this.open();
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
    if (!this.userWall && w !== this.wall) {
      this.wall = w;
      this.el.querySelector('#d-wall').value = String(w);
    }
  }
  update(raw, where, flags, evi) {
    const was = this.evi && this.evi.on;
    this.raw = raw;
    this.where = where;
    this.flags = flags || [];
    this.evi = evi || { on: false };
    if (!!was !== !!this.evi.on) {
      if (this.evi.on && this.evi.raw) this.dur = 'event';
      else if (this.dur === 'event') this.dur = 1;
      this.durOptions();
    }
    if (this.isOpen) this.recompute();
  }
  durOptions() {
    const ev = this.evi && this.evi.on && this.evi.raw,
      sel = this.el.querySelector('#d-dur');
    sel.innerHTML =
      (ev ? `<option value="event">Whole event</option>` : '') +
      DUR.map(([l, d]) => `<option value="${d}">${l}</option>`).join('');
    sel.value = String(this.dur);
  }
  recompute() {
    if (!this.raw) return;
    const t0 = performance.now();
    this.T = computeDoses(this.raw, this.wall);
    this.TE = this.evi && this.evi.raw ? computeDoses(this.evi.raw, this.wall) : null;
    this.ms = performance.now() - t0;
    this.render();
  }

  render() {
    if (!this.T || !this.isOpen) return;
    const el = this.el,
      whole = this.dur === 'event' && this.TE;
    const T = whole ? this.TE : this.T,
      d = whole ? 1 / 86400 : this.dur === 'event' ? 1 : this.dur; // fluence spectra: "per day" x 86400
    this.cur = { T, d };
    el.querySelector('#d-where').textContent = this.where;
    const ev = this.evi || {};
    el.querySelector('#d-ctx').innerHTML = whole
      ? `<b>Whole event:</b> ${esc(ev.label)}, solar protons and neutrons integrated over the event (fluence). It excludes the cosmic-ray background. Inside 1 AU the fluence scales as r⁻²; beyond 1 AU the model keeps the 1 AU value (conservative).`
      : ev.on
        ? `<b>Solar event running:</b> the solar-proton part uses the event's <i>peak</i> rate, which lasts hours, not days. Pick "Whole event" for the event total. Peak rates scale as r<sup>−2.7</sup> inside 1 AU.`
        : `<b>Quiet conditions.</b> Sunlight and the ~1 keV solar wind are stopped within micrometers of a suit or hull; the dose here is from galactic cosmic rays, which increase slowly with heliocentric distance. Solar particle events, which scale as r⁻² or steeper inside 1 AU: <button class="btn sm" id="d-start">Start a solar event</button>`;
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
      return `<div class="drow"><div class="dn"><span class="dk ${x.kind}"></span><div><div>${x.name}</div><div class="m">${x.sub}${x.capped ? ' (capped at ${SHIELD.thicknesses[SHIELD.thicknesses.length - 1]})' : ''}</div></div></div>
        <div class="dbar">${segs || '<span class="m">none</span>'}</div><div class="dv"><b>${val}</b>${extra}</div></div>`;
    }).join('');
    const H = T.filter((x) => x.kind === 'human'),
      C = T.filter((x) => x.kind === 'chip');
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
    el.querySelector('#d-note').innerHTML =
      `Estimated accuracy: a factor of 2–3. <span class="meth" data-tip="${esc(METHODS)}">Method</span> · hover a bar segment or a reference for details. ${wikiLink('dose', 'Method and sources')}`;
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
    for (let e = e0; e <= e1; e++) {
      const x = X(10 ** e);
      parts.push(
        `<line x1="${x}" y1="${axY - 3}" x2="${x}" y2="${axY + 3}" class="ax"/>`,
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
