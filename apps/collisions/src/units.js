// Write a line whose units explain themselves (apps/shared/terms). A readout may call this on every
// frame: while its units stay the same only the text around them changes, so an open tip stays open.
import { termNode } from '../../shared/terms/term.js';

const ids = {
  'GeV/n': 'gevn',
  GeV: 'gev',
  MeV: 'mev',
  keV: 'kev',
  fm: 'fm',
  ns: 'ns',
  µs: 'us',
  ys: 'ys',
  Geant4: 'geant4',
  inelastic: 'inelastic',
  'e⁻': 'eminus',
  'e⁺': 'eminus',
  γ: 'gamma',
  'center of momentum': 'cm',
  'Center of momentum': 'cm',
};
const pattern = new RegExp(`(?<![\\p{L}\\p{N}/])(${Object.keys(ids).join('|')})(?![\\p{L}\\p{N}])`, 'gu');

/** `text` cut into plain pieces (even places) and units (odd places). */
export const pieces = (text) => String(text).split(pattern);

/** The glossary entry of a unit that `pieces` found. */
export const unitId = (unit) => ids[unit];

const written = new WeakMap();
export function say(el, text) {
  const parts = pieces(text);
  const units = parts.filter((_, i) => i % 2).join();
  const nodes = written.get(el);
  if (nodes?.units === units && nodes[0]?.parentNode === el) {
    nodes.forEach((node, i) => {
      if (node.data !== parts[2 * i]) node.data = parts[2 * i];
    });
    return el;
  }
  const plain = [];
  el.replaceChildren(
    ...parts.map((part, i) => {
      if (i % 2) return termNode(ids[part], part);
      plain.push(document.createTextNode(part));
      return plain.at(-1);
    }),
  );
  plain.units = units;
  written.set(el, plain);
  return el;
}
