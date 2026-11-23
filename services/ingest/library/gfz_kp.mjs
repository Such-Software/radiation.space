/**
 * GFZ Potsdam's Kp since 1932, the definitive planetary index [ref:gfz_kp] [ref:matzka_2021]:
 *
 *   https://kp.gfz.de/fileadmin/files_for_gfz_cms/Kp_ap_since_1932.txt
 *
 * Blank-separated text, one line per three-hour interval after a header of lines starting with #:
 * `YYYY MM DD hh.h hh._m days days_m Kp ap D`, where hh.h is the interval's start, Kp is in thirds
 * as a decimal (5.333 for 5+), -1 marks a missing value and D is 1 for definitive, 0 for
 * preliminary. Licensed CC BY 4.0; the file's own header asks for the Matzka et al. (2021) citation.
 *
 * Rows are those of the `kp` feed: [interval start, Kp], Kp to three decimals as GFZ writes it.
 * Only definitive values are imported: the library holds the published record, never a value GFZ
 * may still revise.
 */

export const VERSION = 1;
export const URL = 'https://kp.gfz.de/fileadmin/files_for_gfz_cms/Kp_ap_since_1932.txt';

/** [t, kp] rows for intervals starting in [fromDay, toDay] (inclusive UTC days), definitive only. */
export function kpRows(text, fromDay, toDay) {
  const rows = [];
  let header = false;
  for (const line of text.split('\n')) {
    if (line.startsWith('#')) {
      if (/YYY MM DD hh\.h hh\._m\s+days\s+days_m\s+Kp\s+ap\s+D/.test(line)) header = true;
      continue;
    }
    const p = line.trim().split(/\s+/);
    if (p.length < 10) continue;
    const day = `${p[0]}-${p[1]}-${p[2]}`;
    if (day < fromDay || day > toDay) continue;
    const h = Number(p[3]);
    const kp = Number(p[7]);
    if (!/^\d{4}-\d\d-\d\d$/.test(day) || !Number.isInteger(h) || p[9] !== '1') continue;
    rows.push([`${day}T${String(h).padStart(2, '0')}:00:00Z`, kp >= 0 && kp <= 9 ? kp : null]);
  }
  if (!header) throw new Error('not the GFZ Kp file: its column header line is missing');
  return rows;
}
