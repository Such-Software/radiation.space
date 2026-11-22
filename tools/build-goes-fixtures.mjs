#!/usr/bin/env node
/**
 * Test fixtures for the SEP fit (apps/shared/inputs/sepfit.js): GOES integral protons around
 * three proton events, from NOAA NCEI's 5-minute averages, in the row shape of the live `protons`
 * feed: [time, ge1, ge5, ge10, ge30, ge50, ge60, ge100, ge500] in pfu (cm^-2 s^-1 sr^-1).
 *
 * A developer step, run by hand. Download the monthly CSV files named in EVENTS from
 * https://www.ncei.noaa.gov/data/goes-space-environment-monitor/access/avg/<yyyy>/<mm>/goes<nn>/csv/
 * into one folder, then
 *
 *   node tools/build-goes-fixtures.mjs <folder>
 *
 * which writes apps/shared/test/fixtures/goes-<event>.json. Each holds the rows from a day before
 * the event start (the background window) to an hour past the moment the tests fit, and records
 * its files and their SHA-256.
 *
 * Channels, as the library importer will read them:
 *
 *   - GOES-6 to -12 EPS: the corrected integral channels p1_flux_ic ... p7_flux_ic, >1, 5, 10, 30,
 *     50, 60 and 100 MeV.
 *   - GOES-13 EPEAD: ZPGT1 ... ZPGT100, the mean of the east and west detectors where both carry
 *     a zero quality flag, else the one that does. NOAA's product, uncorrected for the EPEAD
 *     cross-calibration (Sandberg et al. 2014, Bruno 2017).
 *   - >=500 MeV, our derivation from HEPAD: the 510 to 700 MeV differential channel P10 times its
 *     190 MeV width, plus the >700 MeV integral P11 (a lower bound on >=500 MeV by the 500 to
 *     510 MeV slice).
 *
 * Values keep four significant digits; NCEI's missing value (-99999) and negative values become
 * null.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { repoRoot } from './lib/files.mjs';

const ROOT = repoRoot(import.meta.url);
const OUT = path.join(ROOT, 'apps/shared/test/fixtures');
const FIELDS = ['ge1', 'ge5', 'ge10', 'ge30', 'ge50', 'ge60', 'ge100', 'ge500'];
const EPS = [
  'p1_flux_ic',
  'p2_flux_ic',
  'p3_flux_ic',
  'p4_flux_ic',
  'p5_flux_ic',
  'p6_flux_ic',
  'p7_flux_ic',
];
const EPEAD = ['1', '5', '10', '30', '50', '60', '100'];

/** Event key: SWPC start, the window, and the NCEI files with their reader. */
const EVENTS = {
  '2003-10': {
    description:
      'GOES-11 EPS and HEPAD, 27 to 29 October 2003: the Halloween event, SWPC start 2003-10-28 12:15 UTC',
    from: '2003-10-27T12:00:00Z',
    to: '2003-10-29T07:15:00Z',
    eps: 'g11_eps_5m_20031001_20031031.csv',
    hepad: 'g11_hepad_5m_20031001_20031031.csv',
  },
  '1989-10': {
    description:
      'GOES-7 EPS with GOES-6 HEPAD (GOES-7 has none), 18 to 20 October 1989: SWPC start 1989-10-19 13:05 UTC',
    from: '1989-10-18T13:00:00Z',
    to: '1989-10-20T17:05:00Z',
    eps: 'g07_eps_5m_19891001_19891031.csv',
    hepad: 'g06_hepad_5m_19891001_19891031.csv',
  },
  '2017-09': {
    description:
      'GOES-13 EPEAD and HEPAD, 9 to 11 September 2017: SWPC start 2017-09-10 16:45 UTC, five days after the 2017-09-05 event',
    from: '2017-09-09T16:00:00Z',
    to: '2017-09-11T13:00:00Z',
    epead: 'g13_epead_cpflux_5m_20170901_20170930.csv',
    hepadAp: 'g13_hepad_ap_5m_20170901_20170930.csv',
  },
};

/** NCEI CSV: the table after the line "data:", keyed by time in ms. */
function readCsv(file) {
  const text = fs.readFileSync(file, 'utf8').replace(/\r/g, '');
  const lines = text.split('\n');
  const at = lines.findIndex((l) => l.trim() === 'data:');
  if (at < 0) throw new Error(`${file}: no "data:" line`);
  const head = lines[at + 1].split(',').map((s) => s.trim());
  const rows = new Map();
  for (const l of lines.slice(at + 2)) {
    if (!l.trim()) continue;
    const c = l.split(',');
    const t = Date.parse(c[0].trim().replace(' ', 'T') + 'Z');
    if (!Number.isFinite(t)) continue;
    const r = {};
    head.forEach((h, i) => (r[h] = Number(c[i])));
    rows.set(t, r);
  }
  return rows;
}
const val = (v) => (Number.isFinite(v) && v >= 0 && v !== 99999 ? v : null);
const sig = (v) => (v == null ? null : Number(v.toPrecision(4)));

function epsRow(r) {
  return EPS.map((k) => val(r?.[k]));
}
function epeadRow(r) {
  return EPEAD.map((e) => {
    const ok = (d) => r && r[`ZPGT${e}${d}_QUAL_FLAG`] === 0 && val(r[`ZPGT${e}${d}`]) != null;
    const v = ['E', 'W'].filter(ok).map((d) => r[`ZPGT${e}${d}`]);
    return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
  });
}
function ge500(p10, p11) {
  return p10 != null && p11 != null ? p10 * 190 + p11 : null;
}

function build(dir, key, ev) {
  const files = [ev.eps, ev.hepad, ev.epead, ev.hepadAp].filter(Boolean);
  const T = {};
  for (const f of files) T[f] = readCsv(path.join(dir, f));
  const t0 = Date.parse(ev.from),
    t1 = Date.parse(ev.to),
    rows = [];
  for (let t = t0; t <= t1; t += 300e3) {
    let ints, hi;
    if (ev.eps) {
      ints = epsRow(T[ev.eps].get(t));
      const h = T[ev.hepad].get(t);
      hi = ge500(val(h?.p10_flux), val(h?.p11_flux_i));
    } else {
      ints = epeadRow(T[ev.epead].get(t));
      const h = T[ev.hepadAp].get(t);
      const q = (c) => (h && h[`${c}_QUAL_FLAG`] === 0 ? val(h[`${c}_FLUX`]) : null);
      hi = ge500(q('P10'), q('P11'));
    }
    const vals = [...ints, hi].map(sig);
    if (vals.some((v) => v != null)) rows.push([new Date(t).toISOString().replace('.000Z', 'Z'), ...vals]);
  }
  const sources = files.map((f) => ({
    file: f,
    sha256: createHash('sha256')
      .update(fs.readFileSync(path.join(dir, f)))
      .digest('hex'),
  }));
  const doc = {
    description: ev.description,
    source: 'NOAA NCEI GOES SEM 5-minute averages, converted by tools/build-goes-fixtures.mjs',
    files: sources,
    fields: FIELDS,
    unit: 'cm-2 s-1 sr-1',
    rows,
  };
  const text =
    '{\n' +
    Object.entries(doc)
      .map(([k, v]) =>
        k === 'rows'
          ? `  "rows": [\n${v.map((r) => '    ' + JSON.stringify(r)).join(',\n')}\n  ]`
          : `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`,
      )
      .join(',\n') +
    '\n}\n';
  const out = path.join(OUT, `goes-${key}.json`);
  fs.writeFileSync(out, text);
  console.log(`wrote ${path.relative(ROOT, out)}: ${rows.length} rows, ${text.length} bytes`);
}

const dir = process.argv[2];
if (!dir) {
  console.error('usage: node tools/build-goes-fixtures.mjs <folder with the NCEI CSV files>');
  process.exit(2);
}
fs.mkdirSync(OUT, { recursive: true });
for (const [key, ev] of Object.entries(EVENTS)) build(dir, key, ev);
