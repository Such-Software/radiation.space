/**
 * show(value, unit, src): the one way a number reaches the screen.
 *
 * Every number belongs to one of three classes, and the class is visible:
 *   'model'          computed by the radiation.space model: two significant figures, "about"
 *   '[ref:<id>]'     from a cited source: shown as given, its label on hover or tap
 *   'setting:<key>'  a game setting (settings.js): tagged "game"
 *
 * The literal [ref:<id>] form lets tools/ref-audit.mjs see every citation the game makes, and
 * apps/mission/test/sources.test.js checks every show() call's source.
 */
import { SETTINGS } from './settings.js';
import { fmt2 } from './sim/score.js';
import { term } from '../../shared/terms/term.js';

/** Short labels of the works the game cites (each id is in data/references.json). */
export const REFS = {
  nasa_std_3001: 'NASA-STD-3001 Vol. 1 Rev. C (2023)',
  caltech_sampex_top30_sep: 'Top 30 SEP events of cycle 23 (Caltech SAMPEX)',
  swpc_sep_list: 'NOAA SWPC solar proton event list',
  ngdc_goes_xrs_flares: 'NOAA NCEI GOES X-ray flare reports',
  swpc_scales: 'NOAA space weather scales',
  swpc_data: 'NOAA SWPC real-time data',
  usoskin_2017: 'Usoskin et al. (2017)',
  zeitlin_2013: 'Zeitlin et al. (2013), MSL RAD',
  standish_williams_1992: 'Standish & Williams (JPL)',
  prsa_2016: 'IAU 2015 nominal values (Prša et al. 2016)',
  hu_semones_2022: 'Hu & Semones (2022)',
  lario_2006: 'Lario et al. (2006)',
};

const esc = (s) =>
  String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/** What the hover or tap says about a source. */
export function srcNote(src) {
  if (src === 'model') return 'Computed by the radiation.space model (good to a factor of 2 to 3)';
  if (src === 'trajectory')
    return 'Computed by this game: planet positions from Standish & Williams (JPL) and a Lambert arc between them, not the dose model';
  const ref = /^\[ref:([a-z0-9_]+)\]$/.exec(src);
  if (ref) return `Source: ${REFS[ref[1]] || ref[1]}`;
  const set = /^setting:([A-Za-z0-9_]+)$/.exec(src);
  if (set && SETTINGS[set[1]]) return `Game setting: ${SETTINGS[set[1]].reason}`;
  throw new Error(`show: unknown source "${src}"`);
}

/** Units that explain themselves (apps/shared/terms), beside the number and its source note. */
const UNIT_TERMS = { mSv: 'sv', MV: 'mv', pfu: 'pfu', 'g/cm²': 'gcm2', 'mrad(Si)': 'rad' };

/**
 * A number as HTML, tagged with its class.
 * @param {number|string} value a number (model values are rounded to two significant figures) or
 *   preformatted text
 * @param {string} unit unit text, may be ''
 * @param {string} src 'model', '[ref:<id>]' or 'setting:<key>'
 * @param {{about?: boolean}} [opts] about: prefix model values with "about" (default true)
 */
export function show(value, unit, src, { about = true } = {}) {
  const note = srcNote(src);
  const cls =
    src === 'model' || src === 'trajectory' ? 'model' : src.startsWith('setting:') ? 'game' : 'cited';
  let text =
    typeof value === 'number' ? (cls === 'model' ? fmt2(value) : String(value)) : String(value ?? '–');
  if (cls === 'model' && about && typeof value === 'number') text = `about ${text}`;
  const tag = cls === 'game' ? '<sup class="gtag">game</sup>' : '';
  const [, name, per = ''] = /^(.*?)(\/day)?$/.exec(unit);
  const id = UNIT_TERMS[name];
  const num = (inner) =>
    `<span class="num ${cls}" tabindex="0" title="${esc(note)}" data-src="${esc(src)}">${esc(text)}${inner}</span>`;
  return id
    ? `<span class="qty">${num('')}&nbsp;${term(id, name)}${per}${tag}</span>`
    : num(`${unit ? `&nbsp;${esc(unit)}` : ''}${tag}`);
}
