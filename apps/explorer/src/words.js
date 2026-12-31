// What the explorer says about a scenario, in words. No DOM: main.js puts these on the page, and the
// tests check them. Units and abbreviations are marked as terms (apps/shared/terms) by markTerms.

import { term } from '../../shared/terms/term.js';
import { shellLabel } from '../../shared/shield-grid.js';

const TERMS = [
  ['cm⁻² s⁻¹ MeV⁻¹', 'dflux'],
  ['cm⁻² s⁻¹', 'flux'],
  ['cm⁻²', 'fluence'],
  ['g/cm²', 'gcm2'],
  ['MeV/n', 'mevn'],
  ['MeV', 'mev'],
  ['keV', 'kev'],
  ['GeV', 'gev'],
  ['AP8/AE8', 'ap8'],
  ['AP8', 'ap8'],
  ['AE8', 'ap8'],
  ['mGy', 'gy'],
  ['mSv', 'sv'],
  ['GCR', 'gcr'],
  ['ACR', 'acr'],
  ['SEP', 'sep'],
  ['GLE', 'gle'],
  ['GV', 'gv'],
  ['MV', 'mv'],
  ['Kp', 'kp'],
  ['AU', 'au'],
  ['Geant4', 'geant4'],
];
const PATTERN = new RegExp(
  `(?<![\\p{L}\\p{N}/])(${TERMS.map(([w]) => w).join('|')})(?![\\p{L}\\p{N}])`,
  'gu',
);
const ID = new Map(TERMS);
const esc = (s) =>
  s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/** `text` as HTML, with every unit and abbreviation it holds marked as a term. */
export const markTerms = (text) =>
  String(text)
    .split(PATTERN)
    .map((part, i) => (i % 2 ? term(ID.get(part), part) : esc(part)))
    .join('');

/** A solar particle event as the page names it: [name, ground level enhancement number]. */
export const EVENT_NAMES = {
  sep1989_sep29: ['29 Sep 1989', 42],
  sep1989_oct19: ['19 Oct 1989', 43],
  sep2000_jul14: ['14 Jul 2000, Bastille Day storm', 59],
  sep2001_nov04: ['4 Nov 2001', 62],
  sep2003_oct28: ['28 Oct 2003, Halloween storm', 65],
  sep2005_jan20: ['20 Jan 2005, hardest spectrum', 69],
  sep2006_dec13: ['13 Dec 2006, moderate storm', 70],
  sep1972_aug04: ['Aug 1972, worst case (King, ECSS)', null],
};

/** How a solar event is shown, in the menu's words. */
export const MODE_NAMES = {
  peak: 'Peak',
  average: 'Average over the event',
  fluence: 'Total over the event (fluence)',
};

const NEUTRON_NAMES = {
  '1982jun03': '3 Jun 1982 (spectrum of Chupp 1990)',
  '2003oct28': '28 Oct 2003 (0.93 times the 1982 spectrum)',
};

const ORBIT_NAMES = {
  geo: 'Geostationary orbit (75°W)',
  molniya: 'Molniya orbit, 600 x 39,500 km, 63.4°',
  gto: 'Transfer orbit, 300 x 35,786 km, 27°',
};

/** A distance from the Sun, as a number: two decimals near, none far. */
export const distance = (r) => r.toFixed(r < 10 ? 2 : r < 100 ? 1 : 0);

const isStation = (st) => st.otype === 'circ' && st.alt === 400 && st.inc === 51.6;
const orbitName = (st) =>
  ORBIT_NAMES[st.otype] ?? `Circular orbit, ${st.alt.toLocaleString('en-US')} km, ${st.inc}°`;

/** The line under the title: where, behind what, and whether a solar event is on. */
export function placeLine(st) {
  const place =
    st.where === 'ip'
      ? `${distance(st.r)} AU from the Sun`
      : isStation(st)
        ? 'Space Station orbit · 400 km above Earth'
        : orbitName(st);
  return (
    place +
    (st.shield ? ` · behind ${shellLabel(st.shield)}` : '') +
    (st.sep || st.sneut || st.flare ? ' · solar event' : '')
  );
}

/** The scenario in full, for Model assumptions and the saved image. */
export function scenarioLine(st, orbit) {
  const inOrbit = st.where === 'orbit';
  const [event, gle] = EVENT_NAMES[st.sep] ?? [];
  return [
    inOrbit ? orbitName(st) : `${distance(st.r)} AU from the Sun`,
    inOrbit && `sunlit ${Math.round((1 - orbit.eclipse) * 100)}% of the time`,
    `solar modulation ${st.phi} MV`,
    inOrbit && `Kp ${st.kp}`,
    inOrbit && `belts at solar ${st.solar === 'max' ? 'maximum' : 'minimum'}`,
    event && `${event}${gle ? ` (GLE ${gle})` : ''}, ${MODE_NAMES[st.sepMode].toLowerCase()}`,
    st.flare && `${st.flare} solar flare`,
    st.sneut && `solar-flare neutrons of ${NEUTRON_NAMES[st.sneut]}`,
    st.shield && `behind ${shellLabel(st.shield)}`,
    inOrbit ? 'averaged over the orbit, from all directions' : 'from all directions',
  ]
    .filter(Boolean)
    .join(' · ');
}

/**
 * The scenario line of the CSV files. Its wording is part of the files' format and stays as it
 * always was, whatever the page says. `eventLabel` is the model's own name of the event.
 */
export function csvLine(st, orbit, eventLabel) {
  const inOrbit = st.where === 'orbit';
  const mode = { peak: 'peak flux', average: 'event average', fluence: 'event fluence' };
  return (
    (inOrbit
      ? `${orbit.label} · sunlit ${Math.round((1 - orbit.eclipse) * 100)}% of the time`
      : `Interplanetary, r = ${distance(st.r)} AU`) +
    ` · φ = ${st.phi} MV` +
    (inOrbit ? ` · Kp ${st.kp} · AP8/AE8 ${st.solar.toUpperCase()}` : '') +
    (st.sep ? ` · ${eventLabel} (${mode[st.sepMode]})` : '') +
    (st.flare ? ` · ${st.flare} flare` : '') +
    (st.sneut ? ` · solar neutrons ${st.sneut}` : '') +
    (st.shield > 0 ? ` · inside ${st.shield} g/cm² Al` : '') +
    ` · ${inOrbit ? 'orbit-averaged ' : ''}omnidirectional flux`
  );
}

// The model's own caveats, said plainly. Keyed by how each begins; one the list does not know is
// shown as the model wrote it.
const NOTES = [
  [
    'ACRs are suppressed',
    'Near solar maximum, anomalous cosmic rays are 100 to 500 times fewer. That factor is uncertain by about 3 times.',
  ],
  [
    'Beyond ~5 AU',
    'Beyond about 5 AU, the change of galactic and anomalous cosmic rays with distance is a coarse extrapolation.',
  ],
  [
    'AP8 protons below 2000 km',
    'Belt protons (AP8) below 2,000 km are doubled above 15 MeV to match flight data (Armstrong and Colborn 2000, ±25%). Below 15 MeV they are uncorrected.',
  ],
  [
    'Kole (2015) albedo-neutron',
    'The Kole (2015) neutrons change almost in one step near 45 to 50° magnetic latitude. Values at middle latitudes are coarse.',
  ],
  [
    'Secondary p/e±',
    'Protons, electrons and positrons from the atmosphere use the Mizuno (2004) spectra for low latitudes, where the cutoff is about 10 GV or more. Where the cutoff is lower, the true flux is higher.',
  ],
  [
    'Jovian electrons:',
    'Jupiter’s electrons are averaged over longitude. Their real 13-month cycle, about 4 times from low to high, is not applied.',
  ],
  [
    'Inside ',
    (raw) =>
      `Inside ${/^Inside (\S+)/.exec(raw)[1]} g/cm² of aluminum (Geant4, QBBC physics). Particles arrive equally from all directions, even those from the Sun. Each curve keeps its original source: neutrons that cosmic rays knock out of the wall count as cosmic rays. Ions without their own response data use a similar ion, with the fragment charges shifted.`,
    / g\/cm² Al /,
  ],
];

/** A caveat of the model (res.flags) in plain words. */
export function plainNote(raw) {
  const note = NOTES.find(([start, , also]) => raw.startsWith(start) && (!also || also.test(raw)));
  if (!note) return raw;
  return typeof note[1] === 'function' ? note[1](raw) : note[1];
}
