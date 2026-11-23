/**
 * A JSON table an app loads at run time instead of bundling it (Fly to Mars: data/mission.json,
 * read by apps/mission/src/data.js). The app's template marks the spot with {@link TABLE_SLOT};
 * tools/build-site.mjs puts there, under the element id the app looks for:
 *
 * - on the hosted page, a preload link to the hashed file, whose href the app fetches;
 * - in the one-file copy, the table itself in a `<script type="application/json">`, minified, with
 *   `<` escaped so that no text in it can close the element.
 *
 * Kept apart from build-site.mjs so the tests can check both forms against the app's loader.
 */

/** The template's marker for the table. An HTML comment, so a page built without it shows nothing. */
export const TABLE_SLOT = '<!--table-->';

/** A table's JSON text, minified. */
export const minify = (text) => JSON.stringify(JSON.parse(text));

/** The hosted page's element: a preload link to `href` (the hashed file). */
export const hostedTable = (id, href) =>
  `<link rel="preload" id="${id}" href="${href}" as="fetch" type="application/json" crossorigin />`;

/** The one-file copy's element: the minified table, inline. */
export const inlineTable = (id, json) =>
  `<script type="application/json" id="${id}">${json.replace(/</g, '\\u003c')}</script>`;

/** Put `element` in place of the template's marker; throws when the page has no marker. */
export function putTable(html, element) {
  if (!html.includes(TABLE_SLOT)) throw new Error(`build: page has no ${TABLE_SLOT} for its table`);
  return html.replace(TABLE_SLOT, () => element);
}
