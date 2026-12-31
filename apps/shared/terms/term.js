/**
 * The markup of a term: a unit, symbol or abbreviation that explains itself on tap, hover and
 * keyboard focus (terms.js does that part). Kept apart from the glossary so a small first script
 * can write terms without carrying the sentences.
 */
const esc = (s) =>
  String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/** HTML for the text `text` marked as the glossary entry `id`. */
export function term(id, text) {
  if (text === undefined) throw new Error(`term: "${id}" needs the text to show`);
  return `<span class="rs-term" data-term="${esc(id)}">${esc(text)}</span>`;
}

/** The same as an element, for code that builds nodes. */
export function termNode(id, text, doc = document) {
  const span = doc.createElement('span');
  span.className = 'rs-term';
  span.dataset.term = id;
  span.textContent = text;
  return span;
}

/**
 * HTML for plain text with the words in `map` ({ 'MeV': 'mev' }) marked as terms, the first time
 * each stands on its own. For readouts that are composed as one string.
 */
export function mark(text, map) {
  const words = Object.keys(map).sort((a, b) => b.length - a.length);
  const quoted = words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
  const seen = new Set();
  let out = '';
  let at = 0;
  for (const m of String(text).matchAll(
    new RegExp(`(?<![\\p{L}\\p{N}])(?:${quoted})(?![\\p{L}\\p{N}]|⁻|/n)`, 'gu'),
  )) {
    if (seen.has(m[0])) continue;
    seen.add(m[0]);
    out += esc(String(text).slice(at, m.index)) + term(map[m[0]], m[0]);
    at = m.index + m[0].length;
  }
  return out + esc(String(text).slice(at));
}
