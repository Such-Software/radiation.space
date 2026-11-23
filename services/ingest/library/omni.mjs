/**
 * NASA SPDF's high-resolution OMNI, 1-minute solar wind and field time-shifted to the nose of
 * Earth's bow shock [ref:omni_hro] [ref:king_papitashvili_2005]:
 *
 *   https://spdf.gsfc.nasa.gov/pub/data/omni/high_res_omni/monthly_1min/omni_minYYYYMM.asc
 *
 * Fixed-width text, one line per minute, in the format of hroformat.txt (in that directory):
 * (2I4,4I3,3I4,2I7,F6.2,I7, 8F8.2,4F8.1,F7.2,F9.0,...). Fills are all nines of the field's width
 * (9999.99, 99999.9, 999.99, 9999999.). Columns are read by position, so a value that fills its
 * field never runs into the next.
 *
 * One upstream file gives two feeds: `wind` [t, speed km/s, density cm-3, temperature K] and `mag`
 * [t, bt nT, bz_gsm nT]. Our live rows are at L1; these are at the bow shock, which provenance
 * records (shifted_to "bow shock") so a reader adds no further L1-to-Earth lead. bt here is
 * OMNI's average of the field magnitude.
 */

export const VERSION = 1;
export const urlFor = (ym) =>
  `https://spdf.gsfc.nasa.gov/pub/data/omni/high_res_omni/monthly_1min/omni_min${ym.replace('-', '')}.asc`;

/** [start, end) character columns from hroformat.txt, and each field's fill. */
export const COLS = Object.freeze({
  bt: [59, 67, 9999.99],
  bz_gsm: [99, 107, 9999.99],
  speed: [123, 131, 99999.9],
  density: [155, 162, 999.99],
  temperature: [162, 171, 9999999],
});

const value = (line, [a, b, fill]) => {
  const s = line.slice(a, b).trim();
  if (!s) return null;
  const v = Number(s);
  return Number.isFinite(v) && v < fill * 0.999 ? v : null;
};

/** UTC ISO time from year and day of year, hour and minute. */
function isoOf(year, doy, h, m) {
  const ms = Date.UTC(year, 0, 1) + ((doy - 1) * 24 + h) * 3600e3 + m * 60e3;
  return new Date(ms).toISOString().replace('.000Z', 'Z');
}

/** { wind, mag } rows for minutes on UTC days [fromDay, toDay]. */
export function omniRows(text, fromDay, toDay) {
  const wind = [];
  const mag = [];
  let n = 0;
  for (const line of text.split('\n')) {
    if (line.length < 171) continue;
    const y = +line.slice(0, 4);
    const doy = +line.slice(4, 8);
    const h = +line.slice(8, 11);
    const mi = +line.slice(11, 14);
    if (![y, doy, h, mi].every(Number.isInteger))
      throw new Error(`not an OMNI 1-minute line: ${line.slice(0, 20)}`);
    n++;
    const t = isoOf(y, doy, h, mi);
    const day = t.slice(0, 10);
    if (day < fromDay || day > toDay) continue;
    wind.push([t, value(line, COLS.speed), value(line, COLS.density), value(line, COLS.temperature)]);
    mag.push([t, value(line, COLS.bt), value(line, COLS.bz_gsm)]);
  }
  if (!n) throw new Error('no OMNI 1-minute lines');
  return { wind, mag };
}
