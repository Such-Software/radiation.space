/**
 * NOAA NCEI's averaged GOES Space Environment Monitor files (GOES-6 to -15), CSV with a metadata
 * header [ref:ncei_goes_sem]:
 *
 *   https://www.ncei.noaa.gov/data/goes-space-environment-monitor/access/avg/YYYY/MM/goesNN/csv/
 *     gNN_eps_5m_YYYYMMDD_YYYYMMDD.csv            EPS, GOES-6 to -12: corrected integral protons
 *     gNN_hepad_5m_YYYYMMDD_YYYYMMDD.csv          HEPAD, GOES-6 to -12: P8 to P10 differential, P11 integral
 *     gNN_epead_cpflux_5m_YYYYMMDD_YYYYMMDD.csv   EPEAD, GOES-13 to -15: corrected integral protons, east and west
 *     gNN_hepad_ap_5m_YYYYMMDD_YYYYMMDD.csv       HEPAD, GOES-13 to -15: as above, with quality flags
 *     gNN_xrs_1m_YYYYMMDD_YYYYMMDD.csv            XRS: 0.1 to 0.8 nm and 0.05 to 0.4 nm
 *
 * A file is a netCDF-style description of its variables (`name:units = "..."`), its global
 * attributes (`:satellite_id = "GOES-11"`), the satellite's location, then a `data:` line, a
 * header row and one row per average. Fill is -99999; the GOES-13 to -15 files add a quality flag
 * per value, and a nonzero flag makes the value missing here.
 *
 * The rows produced are those of the live feeds (feeds.mjs): `protons` [t, ge1, ge5, ge10, ge30,
 * ge50, ge60, ge100, ge500] in pfu and `xrays` [t, long, short] in W m-2. What is ours and not
 * NOAA's is stated in the provenance each importer returns:
 *
 * - ge500 from HEPAD (geHepad): NOAA published no integral above 500 MeV before GOES-16. It is
 *   P10 times its band from 510 MeV to the P11 threshold, plus the P11 integral, plus the 500 to
 *   510 MeV slice of a power law through P9 and P10 at their nominal energies. Null when P10 or
 *   P11 is missing.
 * - EPEAD integrals: the detector labeled east (ZPGT*E), as SWPC used it: it reproduces both
 *   September 2017 peaks of SWPC's event list to the five minutes (844 pfu at 8 Sep 00:35 and
 *   1,490 pfu at 11 Sep 11:45 [ref:swpc_sep_list]), where the mean with the west detector gives
 *   1,298 pfu at 11:40. NOAA's corrected product, without the cross-calibration that later work
 *   found necessary above 30 MeV; provenance says so.
 * - X-rays from GOES-8 to -15: SWPC multiplied the operational long channel by 0.7 and the short
 *   channel by 0.85 to match GOES-7; the factors are divided out here, as NCEI prescribes for
 *   true irradiances [ref:ncei_xrs_readme_2025], so the classes come out on today's GOES-R scale
 *   (an X17.2 reported in 2003 reads as X24.6). GOES-7 and earlier are kept as archived: the
 *   readme covers GOES-8 to -15 only.
 */

export const VERSION = 1;
export const FILL = -99999;

/** Four significant digits, the precision of the upstream files. */
export const sig4 = (v) => (v == null || !Number.isFinite(v) ? null : Number(v.toPrecision(4)));

/**
 * Parse one file: { attrs, vars, columns, rows }. attrs are the global attributes, vars[name] the
 * attributes of a variable, rows the data rows as arrays of strings. Throws on a file that is not
 * this format, so a changed upstream fails loudly.
 */
export function parseSem(text) {
  const lines = text.replace(/\r/g, '').split('\n');
  const attrs = {};
  const vars = {};
  let i = 0;
  for (; i < lines.length; i++) {
    const line = lines[i];
    if (/^data:\s*$/.test(line)) break;
    let m = /^:([\w-]+)\s*=\s*"(.*)"\s*;?\s*$/.exec(line);
    if (m) {
      attrs[m[1]] = m[2];
      continue;
    }
    m = /^(\w+):(\w+)\s*=\s*"(.*)"\s*;?\s*$/.exec(line);
    if (m) (vars[m[1]] ||= {})[m[2]] = m[3].trim();
  }
  if (i >= lines.length) throw new Error('no data: line; not an NCEI GOES SEM file');
  while (++i < lines.length && !lines[i].trim());
  const columns = (lines[i] || '').split(',').map((c) => c.trim());
  if (columns[0] !== 'time_tag') throw new Error('data does not start with a time_tag header');
  const rows = [];
  for (let j = i + 1; j < lines.length; j++) {
    const line = lines[j].trim();
    if (!line) continue;
    const r = line.split(',');
    if (r.length !== columns.length)
      throw new Error(`row ${j + 1} has ${r.length} values, header ${columns.length}`);
    rows.push(r);
  }
  return { attrs, vars, columns, rows };
}

/** '2003-10-29 06:15:00.000' to '2003-10-29T06:15:00Z'. */
export function semTime(s) {
  const m = /^(\d{4}-\d\d-\d\d) (\d\d:\d\d:\d\d)/.exec(String(s).trim());
  if (!m) throw new Error(`not a time: ${s}`);
  return `${m[1]}T${m[2]}Z`;
}

/** GOES number from the file's satellite_id ("GOES-07" -> 7), or null. */
export function satelliteOf(file) {
  const m = /GOES-?0*(\d+)/i.exec(file.attrs.satellite_id || '');
  return m ? +m[1] : null;
}

/** A column reader: value of `name` in a row, null for fill, a bad number or a nonzero quality flag. */
function reader(file, name, { required = true } = {}) {
  const i = file.columns.indexOf(name);
  if (i < 0) {
    if (required) throw new Error(`column ${name} missing`);
    return () => null;
  }
  const q = file.columns.indexOf(`${name}_QUAL_FLAG`);
  return (r) => {
    if (q >= 0 && +r[q] !== 0) return null;
    const v = Number(r[i]);
    return Number.isFinite(v) && v !== FILL && v >= 0 ? v : null;
  };
}

/** Energy in MeV named in a description: "P11 Proton integral > 685 MeV" -> 685. */
export function thresholdOf(description) {
  const m = />\s*([\d.]+)\s*MeV/i.exec(description || '');
  return m ? +m[1] : null;
}

/** Nominal HEPAD bands, MeV: P9 420 to 510, P10 510 to the P11 threshold [ref:ncei_goes_sem]. */
const P9 = [420, 510];
const P10_LO = 510;

/**
 * >=500 MeV integral flux from HEPAD (pfu): P10 (per MeV) over 510 MeV to e11, plus P11 (>e11),
 * plus 500 to 510 MeV from a power law through P9 and P10 at their band centers.
 */
export function geHepad(p9, p10, p11, e11) {
  if (p10 == null || p11 == null || !(e11 > P10_LO)) return null;
  let slice = 0;
  if (p9 != null) {
    const e9 = (P9[0] + P9[1]) / 2;
    const e10 = (P10_LO + e11) / 2;
    const g = p9 > 0 && p10 > 0 ? Math.log(p9 / p10) / Math.log(e10 / e9) : 0;
    slice = p9 * (505 / e9) ** -g * (P10_LO - 500);
  }
  return sig4(p10 * (e11 - P10_LO) + p11 + slice);
}

/** HEPAD rows keyed by time: { t: ge500 }. Handles both file layouts (p10_flux, P10_FLUX). */
export function hepadGe500(file) {
  const lower = file.columns.includes('p10_flux');
  const n = (s) => (lower ? s.toLowerCase() : s.toUpperCase());
  const p11Name = file.columns.find((c) => /^p11_flux(_i)?$/i.test(c));
  if (!p11Name) throw new Error('HEPAD file has no P11 column');
  const e11 = thresholdOf((file.vars[p11Name] || {}).description) || 700;
  const p9 = reader(file, n('p9_flux'));
  const p10 = reader(file, n('p10_flux'));
  const p11 = reader(file, p11Name);
  const out = new Map();
  for (const r of file.rows) out.set(semTime(r[0]), geHepad(p9(r), p10(r), p11(r), e11));
  return { byTime: out, e11 };
}

const EPS_INTEGRALS = [
  'p1_flux_ic',
  'p2_flux_ic',
  'p3_flux_ic',
  'p4_flux_ic',
  'p5_flux_ic',
  'p6_flux_ic',
  'p7_flux_ic',
];
const EPEAD_LEVELS = [1, 5, 10, 30, 50, 60, 100];

/** EPS (GOES-6 to -12) and optional HEPAD to `protons` rows. */
export function epsProtons(eps, hepad = null) {
  const cols = EPS_INTEGRALS.map((c) => reader(eps, c));
  const ge500 = hepad ? hepadGe500(hepad).byTime : new Map();
  return eps.rows.map((r) => {
    const t = semTime(r[0]);
    return [t, ...cols.map((c) => c(r)), ge500.get(t) ?? null];
  });
}

/** EPEAD (GOES-13 to -15) and optional HEPAD to `protons` rows, from one detector (east by default). */
export function epeadProtons(cpflux, hepad = null, { detector = 'E' } = {}) {
  const cols = EPEAD_LEVELS.map((e) => reader(cpflux, `ZPGT${e}${detector}`));
  const ge500 = hepad ? hepadGe500(hepad).byTime : new Map();
  return cpflux.rows.map((r) => {
    const t = semTime(r[0]);
    return [t, ...cols.map((c) => c(r)), ge500.get(t) ?? null];
  });
}

/** SWPC's operational scaling, divided out for GOES-8 to -15 [ref:ncei_xrs_readme_2025]. */
export const XRS_SCALING = Object.freeze({ long: 0.7, short: 0.85 });

/** XRS to `xrays` rows [t, long, short] in W m-2, and the convention applied. */
export function xrsRows(file) {
  const sat = satelliteOf(file);
  const long = reader(file, file.columns.includes('xl') ? 'xl' : 'B_AVG');
  const short = reader(file, file.columns.includes('xs') ? 'xs' : 'A_AVG');
  const rescale = sat != null && sat >= 8 && sat <= 15;
  const k = rescale ? XRS_SCALING : { long: 1, short: 1 };
  const rows = file.rows.map((r) => {
    const l = long(r);
    const s = short(r);
    return [semTime(r[0]), l == null ? null : sig4(l / k.long), s == null ? null : sig4(s / k.short)];
  });
  return {
    rows,
    convention: rescale
      ? 'SWPC scaling divided out (long / 0.7, short / 0.85): true irradiance, on the GOES-R scale'
      : 'as archived (GOES-7 and earlier carry no SWPC scaling factor; no correction applied)',
  };
}
