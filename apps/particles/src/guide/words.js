// Text for the page. Units and symbols in a sentence become terms that explain themselves
// (apps/shared/terms), so captions, answers and details can be written as plain strings.
import { termNode } from '../../../shared/terms/term.js';
import glossary from '../../../shared/terms/glossary.json' with { type: 'json' };

const known = {
  'MeV/u': 'mevn',
  keV: 'kev',
  MeV: 'mev',
  GeV: 'gev',
  eV: 'ev',
  MHz: 'hz',
  GHz: 'hz',
  THz: 'hz',
  nm: 'nm',
  µm: 'um',
  μm: 'um',
  MV: 'mv',
  AU: 'au',
  CME: 'cme',
  Geant4: 'geant4',
  'e⁻': 'eminus',
  'e⁺': 'eminus',
  γ: 'gamma',
  λ: 'lambda',
  ν: 'nu',
};
const pattern = new RegExp(`(?<![\\p{L}\\p{N}/])(${Object.keys(known).join('|')})(?![\\p{L}\\p{N}])`, 'gu');

/** A sentence as pieces: [text] or [text, glossary id], in order. */
export function pieces(text) {
  const out = [];
  let from = 0;
  for (const m of String(text).matchAll(pattern)) {
    if (m.index > from) out.push([text.slice(from, m.index)]);
    out.push([m[1], known[m[1]]]);
    from = m.index + m[1].length;
  }
  if (from < text.length) out.push([text.slice(from)]);
  return out;
}

/** The sentence as nodes, for append(). */
export const rich = (text) =>
  pieces(text).map(([part, id]) => (id ? termNode(id, part) : document.createTextNode(part)));

/** Show a sentence in a node. Unchanged text is left alone, and so is a term whose number changes. */
export function write(node, text) {
  if (node.textContent === text) return;
  const next = pieces(text);
  const now = [...node.childNodes];
  const same =
    now.length === next.length &&
    next.every(([part, id], i) =>
      id ? now[i].dataset?.term === id && now[i].textContent === part : now[i].nodeType === 3,
    );
  if (!same) return node.replaceChildren(...rich(text));
  next.forEach(([part, id], i) => {
    if (!id && now[i].data !== part) now[i].data = part;
  });
}

/** The line that opens Details when the scene writes symbols: "Units here: eV, nm". */
export function unitsHere(units) {
  const p = document.createElement('p');
  p.className = 'unitsHere';
  p.append('Units here: ');
  units.forEach((unit, i) => {
    const [id, text = glossary[id].label] = [].concat(unit);
    p.append(i ? ', ' : '', termNode(id, text));
  });
  return p;
}
