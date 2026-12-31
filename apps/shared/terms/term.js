/**
 * The markup of a term: a unit, symbol or abbreviation that explains itself on tap, hover and
 * keyboard focus (terms.js does that part). Kept apart from the glossary so a small first script
 * can write terms without carrying the sentences.
 */
const esc = (s) =>
  String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/** HTML for the text `text` marked as the glossary entry `id`. */
export const term = (id, text) => `<span class="rs-term" data-term="${esc(id)}">${esc(text)}</span>`;

/** The same as an element, for code that builds nodes. */
export function termNode(id, text, doc = document) {
  const span = doc.createElement('span');
  span.className = 'rs-term';
  span.dataset.term = id;
  span.textContent = text;
  return span;
}
