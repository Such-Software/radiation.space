// Units on the silicon lab's page explain themselves (apps/shared/terms).
import { termNode } from '../../shared/terms/term.js';

const TERMS = {
  eV: 'ev',
  keV: 'kev',
  MeV: 'mev',
  µm: 'um',
  nm: 'nm',
  ns: 'ns',
  Geant4: 'geant4',
  'Absorption length': 'abslen',
  'absorption length': 'abslen',
};
const PATTERN = new RegExp(`(?<![\\p{L}\\p{N}])(${Object.keys(TERMS).join('|')})(?![\\p{L}\\p{N}])`, 'u');

/** Text split at its terms: plain text at even places, a term at odd ones. */
export const split = (text) => String(text).split(new RegExp(PATTERN, 'gu'));
export const termId = (word) => TERMS[word];

const shown = new WeakMap();

/**
 * Write `text` into `el` with its units as terms. While the units stay the same only the numbers
 * around them change, so a running experiment never replaces a term someone is reading.
 */
export function put(el, text) {
  const parts = split(text);
  const old = shown.get(el);
  if (old?.length === parts.length && old.every((v, i) => i % 2 === 0 || v === parts[i]))
    parts.forEach((v, i) => i % 2 === 0 && v !== old[i] && (el.childNodes[i].nodeValue = v));
  else
    el.replaceChildren(...parts.map((v, i) => (i % 2 ? termNode(TERMS[v], v) : document.createTextNode(v))));
  shown.set(el, parts);
}
