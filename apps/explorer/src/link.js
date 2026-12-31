// The explorer's address: the species, its hidden curves and the scenario, as pure functions.
//
//   ?sp=iron&hide=acr.total&at=ip1.52&sh=10&phi=480
//
// Defaults are left out, so the opening view is the bare address, and every link made before the
// scenario was carried opens as it did. A value that does not parse is ignored. Only the characters
// of apps/shared/url.js are written. Keys that are not the explorer's are kept.

import ORBITS from '../../../data/orbit_data.json' with { type: 'json' };
import { SHIELD_THICKNESSES } from '../../shared/shield-grid.js';
import { EVENTS } from '../../../model/index.js';
import { num } from '../../shared/url.js';
import { COMP, TABS, tabLabel } from './spectrum.js';

/** The opening scenario. `date` is null until the visitor picks one: the page then uses today. */
export const DEFAULTS = Object.freeze({
  where: 'orbit',
  otype: 'circ',
  alt: 400,
  inc: 51.6,
  r: 1,
  shield: 0,
  sep: '',
  sepMode: 'peak',
  sepHours: 48,
  flare: '',
  sneut: '',
  phi: 600,
  kp: 2,
  solar: 'min',
  acr: true,
  jov: true,
  tcorr: false,
  nmodel: 'ogo6',
  stormer: false,
  geoWorst: false,
  date: null,
});

export const FLARES = ['C1', 'M1', 'X1', 'X5', 'X10', 'X28'];
export const NEUTRON_EVENTS = ['1982jun03', '2003oct28'];
export const HOURS_MAX = 9999;

// Switches away from their default: word in the address, field, value it sets.
const SWITCHES = [
  ['noacr', 'acr', false],
  ['nojov', 'jov', false],
  ['tcorr', 'tcorr', true],
  ['kole', 'nmodel', 'kole2015'],
  ['stormer', 'stormer', true],
  ['geow', 'geoWorst', true],
];
const MODES = { average: 'avg', fluence: 'flu' };
const KEYS = ['sp', 'hide', 'at', 'sh', 'ev', 'evm', 'evh', 'fl', 'sn', 'phi', 'kp', 'sol', 'x', 'd'];

/** An event with no peak on record is shown as its average: its peak cannot be chosen. */
export const modeFor = (sep, mode) => (sep && mode === 'peak' && !EVENTS[sep].peak ? 'average' : mode);

/** The distance slider moves in steps of 0.005 decade: 10^-0.52 to 10^2.3 AU. */
const R_STEP = 0.005;
const R_MIN = 0.3;
const R_MAX = 200;

/** A distance from its four figures: the slider's exact position when that is what they name. */
function distanceFrom(text) {
  if (!/^\d+(\.\d+)?$/.test(text)) return null;
  const r = Number(text);
  if (!(r >= R_MIN && r <= R_MAX)) return null;
  const onSlider = 10 ** Number((Math.round(Math.log10(r) / R_STEP) * R_STEP).toFixed(3));
  return num(onSlider, 4) === num(r, 4) ? onSlider : r;
}

const whole = (text, lo, hi, step = 1) => {
  const n = /^\d{1,4}$/.test(text ?? '') ? Number(text) : NaN;
  return n >= lo && n <= hi && n % step === 0 ? n : null;
};

function readPlace(at) {
  if (at === 'geo' || at === 'molniya' || at === 'gto') return { where: 'orbit', otype: at };
  if (at?.startsWith('ip')) {
    const r = distanceFrom(at.slice(2));
    return r === null ? {} : { where: 'ip', r };
  }
  const [alt, inc] = [
    ORBITS.alts.find((a) => at?.startsWith(`c${a}_`)),
    ORBITS.incs.find((i) => at?.endsWith(`_${i}`)),
  ];
  return at === `c${alt}_${inc}` ? { where: 'orbit', otype: 'circ', alt, inc } : {};
}

/** "20031028" as "2003-10-28", or null when it is no date. */
function readDate(text) {
  const m = /^([1-9]\d{3})(\d\d)(\d\d)$/.exec(text ?? '');
  if (!m) return null;
  const iso = `${m[1]}-${m[2]}-${m[3]}`;
  const t = Date.parse(`${iso}T00:00:00Z`);
  return Number.isFinite(t) && new Date(t).toISOString().startsWith(iso) ? iso : null;
}

/**
 * Read a query string: { tab, hidden, scenario }. `tab` is null when no species is named;
 * `scenario` has every field of DEFAULTS.
 */
export function readView(search) {
  const q = new URLSearchParams(search);
  const raw = q.get('sp');
  const tab = raw
    ? (TABS.find(([k, l]) => l.toLowerCase() === raw.toLowerCase() || k === raw)?.[0] ?? null)
    : null;
  const known = new Set([...Object.keys(COMP), 'total']);
  const hidden = new Set((q.get('hide') ?? '').split('.').filter((id) => known.has(id)));

  const s = { ...DEFAULTS, ...readPlace(q.get('at')) };
  const pick = (key, list) => (list.includes(q.get(key)) ? q.get(key) : '');
  s.shield = Number(pick('sh', SHIELD_THICKNESSES.map(String)));
  s.sep = pick('ev', Object.keys(EVENTS));
  s.flare = pick('fl', FLARES);
  s.sneut = pick('sn', NEUTRON_EVENTS);
  if (s.sep || s.sneut) {
    const mode = Object.keys(MODES).find((m) => MODES[m] === q.get('evm')) ?? 'peak';
    s.sepMode = modeFor(s.sep, mode);
    if (s.sepMode === 'average') s.sepHours = whole(q.get('evh'), 1, HOURS_MAX) ?? DEFAULTS.sepHours;
  }
  s.phi = whole(q.get('phi'), 300, 1300, 10) ?? DEFAULTS.phi;
  s.kp = whole(q.get('kp'), 0, 9) ?? DEFAULTS.kp;
  if (q.get('sol') === 'max') s.solar = 'max';
  const on = new Set((q.get('x') ?? '').split('.'));
  for (const [word, field, value] of SWITCHES) if (on.has(word)) s[field] = value;
  s.date = readDate(q.get('d'));
  return { tab, hidden, scenario: s };
}

/**
 * Write a view into a query string, keeping parameters that are not the explorer's. Returns the new
 * search: '' for the opening view, else '?...'.
 */
export function writeView(search, { tab, hidden, scenario = {} }) {
  const s = { ...DEFAULTS, ...scenario };
  const q = new URLSearchParams(search);
  for (const k of KEYS) q.delete(k);
  const put = (key, value, initial = '') => value !== initial && q.set(key, String(value));
  if (tab && tab !== 'H') q.set('sp', tabLabel(tab).toLowerCase());
  put('hide', [...(hidden ?? [])].filter(Boolean).sort().join('.'));
  const circle = s.otype === 'circ' ? `c${s.alt}_${s.inc}` : s.otype;
  put('at', s.where === 'ip' ? `ip${num(s.r, 4)}` : circle, `c${DEFAULTS.alt}_${DEFAULTS.inc}`);
  put('sh', s.shield, 0);
  put('ev', s.sep);
  if (s.sep || s.sneut) {
    put('evm', MODES[s.sepMode] ?? '');
    if (s.sepMode === 'average') put('evh', s.sepHours, DEFAULTS.sepHours);
  }
  put('fl', s.flare);
  put('sn', s.sneut);
  put('phi', s.phi, DEFAULTS.phi);
  put('kp', s.kp, DEFAULTS.kp);
  put('sol', s.solar, DEFAULTS.solar);
  put(
    'x',
    SWITCHES.filter(([, field, value]) => s[field] === value)
      .map(([word]) => word)
      .join('.'),
  );
  if (s.date) q.set('d', s.date.replaceAll('-', ''));
  const out = q.toString();
  return out ? `?${out}` : '';
}
