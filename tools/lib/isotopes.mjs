/**
 * What the static isotope pages say, computed from the primer's nuclide table
 * (apps/particles/data/isotopes.json). Pure: no HTML and no files.
 *
 * The table holds ground states. It gives no branching ratios, no gamma lines and no isomers, and
 * nothing here implies them.
 */
import { elements, isotopes, transitions } from '../../apps/particles/src/guide/nuclides.js';
import { decayEnergy } from '../../apps/particles/src/guide/decay-energy.js';
import rows from '../../apps/particles/data/isotopes.json' with { type: 'json' };
import { elementName } from './elements.mjs';

const DAY = 86400;
const HYDROGEN = 7288.971064; // atomic mass excess, keV (decay-energy.js)
const NEUTRON = 8071.31806;
const UNIT = 931494.10242; // keV per u
const AVOGADRO = 6.02214076e23;
const seconds = new Map(rows.map((r) => [`${r[1]}-${r[2]}`, Number(r[7]) || 0]));

/** Short-lived isotopes people look up: PET tracers, reactor poisons and textbook cases. */
const ALSO = ['Be-8', 'C-11', 'N-13', 'O-15', 'F-18', 'Na-24', 'Ar-41', 'Cu-64', 'I-123', 'Xe-135'];
/** Common names that replace the systematic one in a title. */
export const ALIAS = { 'H-1': 'Protium', 'H-2': 'Deuterium', 'H-3': 'Tritium' };

const EXTRA = { N: ['neutron', 0, -1], P: ['proton', -1, -1], A: ['alpha', -2, -4] };
const FIRST = {
  'B-': ['beta minus decay', 1],
  'B+': ['beta plus decay', -1],
  EC: ['electron capture', -1],
  'EC+B+': ['electron capture or beta plus decay', -1],
};
const PLAIN = {
  A: ['alpha decay', -2, -4],
  N: ['neutron emission', 0, -1],
  P: ['proton emission', -1, -1],
  '2N': ['two-neutron emission', 0, -2],
  '2P': ['two-proton emission', -2, -2],
  '2B-': ['double beta minus decay', 2, 0],
  '2B+': ['double beta plus decay', -2, 0],
  '2EC': ['double electron capture', -2, 0],
  IT: ['isomeric transition', 0, 0],
  SF: ['spontaneous fission'],
};
const COUNT = ['', '', 'two ', 'three ', 'four ', 'five ', 'six ', 'seven '];

/** A LiveChart decay code -> { name, daughter? }: words, and the nuclide it leaves when it is fixed. */
export function decayMode(row, code) {
  const to = (dz, da) => elements.get(row.z + dz)?.list.find((x) => x.a === row.a + da);
  if (PLAIN[code]) {
    const [name, dz, da] = PLAIN[code];
    return { name, daughter: dz === undefined || code === 'IT' ? undefined : to(dz, da) };
  }
  if (FIRST[code]) return { name: FIRST[code][0], daughter: to(FIRST[code][1], 0) };
  if (code.includes('SF')) return { name: 'beta decay followed by fission' };
  const delayed = /^(B-|B\+|EC)(\d?)([NPA])$/.exec(code);
  if (delayed) {
    const [, first, n, particle] = delayed;
    const count = Number(n || 1);
    const [what, dz, da] = EXTRA[particle];
    const word = `${COUNT[count] || (particle === 'A' ? 'an ' : 'a ')}${what}${count > 1 ? 's' : ''}`;
    return {
      name: `${FIRST[first][0]} and ${word}`,
      daughter: to(FIRST[first][1] + count * dz, count * da),
    };
  }
  const cluster = /(\d+)\}?([A-Za-z]+)$/.exec(code);
  const symbol = (cluster?.[2] ?? code).toLowerCase().replace(/^./, (c) => c.toUpperCase());
  return { name: `cluster decay (${symbol}${cluster ? `-${cluster[1]}` : ''})` };
}

const SUPERSCRIPT = '⁰¹²³⁴⁵⁶⁷⁸⁹';
const power = (n) =>
  String(n)
    .replace(/\d/g, (d) => SUPERSCRIPT[d])
    .replace('-', '⁻');
const group = (text) => {
  const [whole, part] = text.split('.');
  return whole.replace(/\B(?=(\d{3})+$)/g, ',') + (part ? `.${part}` : '');
};
const UNITS = { yr: 'year', d: 'day', D: 'day', h: 'hour', H: 'hour', min: 'minute' };
const SHORT = { s: 's', S: 's', ms: 'ms', µs: 'µs', ns: 'ns', ps: 'ps', fs: 'fs', as: 'as' };

/** The table's half-life in words, every digit kept: '4.468E9 yr' -> '4.468 billion years'. */
export function lifeText(row) {
  if (row.status === 'Stable') return 'Stable';
  const m = /^([<>≤≥≈]?)([\d.]+)(?:[Ee]([+-]?\d+))? (\S+)$/.exec(row.life);
  if (!m) return 'Unknown';
  const [, sign, digits, exponent, unit] = m;
  const bound = { '<': 'less than ', '≤': 'at most ', '>': 'more than ', '≥': 'at least ', '≈': 'about ' };
  const said = (n, u) => `${bound[sign] ?? ''}${n} ${u}`;
  const e = Number(exponent ?? 0);
  const plural = UNITS[unit] ? `${UNITS[unit]}${Number(digits) === 1 && !e ? '' : 's'}` : SHORT[unit];
  if (!plural) return said(`${digits}${e ? ` × 10${power(e)}` : ''}`, unit);
  if (!e) return said(group(digits), plural);
  for (const [at, word] of [
    [9, 'billion'],
    [6, 'million'],
  ])
    if (e >= at && e < at + 3 && unit === 'yr') return said(`${shift(digits, e - at)} ${word}`, plural);
  if (e > 0 && e < 6) return said(group(shift(digits, e)), plural);
  return said(`${digits} × 10${power(e)}`, plural);
}
/** Move the decimal point of a digit string right, without rounding. */
function shift(digits, by) {
  const [whole, part = ''] = digits.split('.');
  const all = part.padEnd(by, '0');
  const rest = all.slice(by);
  return String(Number(whole + all.slice(0, by))) + (rest ? `.${rest}` : '');
}

const PREFIX = [
  [1e18, 'EBq'],
  [1e15, 'PBq'],
  [1e12, 'TBq'],
  [1e9, 'GBq'],
  [1e6, 'MBq'],
  [1e3, 'kBq'],
  [1, 'Bq'],
  [1e-3, 'mBq'],
  [1e-6, 'µBq'],
];

/** Decays per second in one gram, from the half-life and mass; null for a limit, a missing value
 * or a life under a second, when no gram could exist. */
export function activityPerGram(row) {
  const t = seconds.get(row.id);
  if (row.status !== 'Radioactive' || !(t >= 1) || /^[<>≤≥]/.test(row.life)) return null;
  return (Math.LN2 / t) * (AVOGADRO / (atomicMass(row) ?? row.a));
}
export function activityText(row) {
  const value = activityPerGram(row);
  if (value === null) return null;
  const [scale, unit] = PREFIX.find(([p]) => value >= p) ?? [];
  if (!scale) return null;
  const n = Number((value / scale).toPrecision(3));
  return n < 1000 ? `${n} ${unit}` : `${group(String(n))} ${unit}`;
}

/** Atomic mass in u, null when the table has no evaluated mass. */
export const atomicMass = (row) => (row.mass ? row.a + row.mass[0] / UNIT : null);
/** Binding energy per nucleon in MeV, from the atomic mass excess. */
export const bindingPerNucleon = (row) =>
  row.mass && row.a > 1 ? (row.z * HYDROGEN + (row.a - row.z) * NEUTRON - row.mass[0]) / row.a / 1000 : null;

/** Each reported mode in table order, with its daughter and the energy the mass table supports. */
export function decays(row) {
  if (row.status !== 'Radioactive') return [];
  const illustrated = transitions(row);
  return row.modes.map((code) => {
    const mode = decayMode(row, code);
    const energies = illustrated
      .filter((t) => t.daughter && t.daughter === mode.daughter)
      .filter((t) => (code === 'EC+B+' ? ['B+', 'EC'] : [code]).includes(ACTORS[t.mode.actor]))
      .map((t) => ({ actor: t.mode.actor, ...decayEnergy(row, t.daughter, t.mode) }))
      .filter((e) => e.q);
    return { code, ...mode, plain: !!(PLAIN[code] ?? FIRST[code]), energies };
  });
}
const ACTORS = {
  alpha: 'A',
  beta_minus: 'B-',
  beta_plus: 'B+',
  electron_capture: 'EC',
  neutron_emission: 'N',
  proton_emission: 'P',
  two_neutron_emission: '2N',
  two_proton_emission: '2P',
  fission: 'SF',
};

const daughters = (row) => [...new Set(decays(row).flatMap((d) => d.daughter ?? []))];

/**
 * Everything a sample turns into, nearest first, by the plain modes: alpha, beta, capture and single
 * emissions. Delayed particles, clusters and fission are left out: the table gives no branching
 * ratios, so a one-in-a-million branch would look as important as the main line.
 */
export function chain(row) {
  const seen = new Set([row]);
  for (const member of seen) for (const d of decays(member)) if (d.daughter && d.plain) seen.add(d.daughter);
  return [...seen];
}

/**
 * The isotopes with a page of their own: found in nature, stable, living at least a day, or on the
 * short list above, plus everything those decay into, so no chain ends in a missing page. The rest
 * are listed on their element's page.
 */
export function pageIsotopes() {
  const set = new Set();
  for (const row of isotopes.values())
    if (
      row.status === 'Stable' ||
      Number(row.percent) > 0 ||
      seconds.get(row.id) >= DAY ||
      ALSO.includes(row.id)
    )
      set.add(row);
  for (const row of set) for (const d of daughters(row)) set.add(d);
  return [...set].sort((a, b) => a.z - b.z || a.a - b.a);
}

export const halfLifeSeconds = (row) => seconds.get(row.id);
export const longName = (row) => `${elementName(row.z)}-${row.a}`;
export const elementSlug = (z) => elementName(z).toLowerCase();
export const isotopeSlug = (row) => `${elementSlug(row.z)}-${row.a}`;
export { elements, isotopes };
