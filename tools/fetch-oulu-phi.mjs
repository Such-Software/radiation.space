#!/usr/bin/env node
/**
 * Extend the monthly solar modulation potential past 2016 with the Oulu updated series.
 *
 * The engine's engine/spacerad/data/phi_usoskin2017_monthly.csv is Table 2 of Usoskin et al.
 * (2017) and ends in December 2016. The same authors keep the series current at
 * https://cosmicrays.oulu.fi/phi/ as Phi_mon_2017.txt (UTF-16 text, one line per month, the
 * month as a decimal year whose fraction times 12 is the month index from 0). This tool reads
 * that file, checks that every month it shares with the Table 2 CSV is identical, and writes the
 * months from January 2017 on to engine/spacerad/data/phi_oulu_monthly.csv in the same layout.
 *
 * A manual step, run when the Oulu file changes (it is updated a few times a year); then run
 * node tools/data-manifest.mjs --write and node tools/build-mission-data.mjs.
 *
 *   node tools/fetch-oulu-phi.mjs                       download and write
 *   node tools/fetch-oulu-phi.mjs ~/Downloads/Phi_mon_2017.txt   use a downloaded copy
 */
import fs from 'node:fs';
import path from 'node:path';
import { repoRoot } from './lib/files.mjs';

const ROOT = repoRoot(import.meta.url);
const URL_ = 'https://cosmicrays.oulu.fi/phi/Phi_mon_2017.txt';
const TABLE2 = path.join(ROOT, 'engine/spacerad/data/phi_usoskin2017_monthly.csv');
const OUT = path.join(ROOT, 'engine/spacerad/data/phi_oulu_monthly.csv');
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Monthly CSV (year,Jan,...,Dec; # comments) to a map "YYYY-MM" -> MV. */
export function readMonthlyCsv(text) {
  const out = new Map();
  for (const line of text.split('\n')) {
    if (!/^\d{4},/.test(line)) continue;
    const [y, ...v] = line.split(',');
    v.forEach((x, i) => {
      if (x.trim() !== '') out.set(`${y}-${String(i + 1).padStart(2, '0')}`, Number(x));
    });
  }
  return out;
}

/** The Oulu text (already decoded) to a map "YYYY-MM" -> MV. */
export function readOulu(text) {
  const out = new Map();
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^\s*(\d{4})\.(\d+)\s+(-?\d+(?:\.\d+)?)\s*$/);
    if (!m) continue;
    const month = Math.round(Number(`0.${m[2]}`) * 12) + 1;
    const key = `${m[1]}-${String(month).padStart(2, '0')}`;
    if (out.has(key)) throw new Error(`Oulu series: two values for ${key}`);
    out.set(key, Number(m[3]));
  }
  return out;
}

function decode(buf) {
  // UTF-16 with a byte-order mark, as served; plain UTF-8 also accepted
  if (buf[0] === 0xff && buf[1] === 0xfe) return new TextDecoder('utf-16le').decode(buf);
  if (buf[0] === 0xfe && buf[1] === 0xff) return new TextDecoder('utf-16be').decode(buf);
  return buf.toString('utf8');
}

async function main() {
  const src = process.argv[2];
  const buf = src
    ? fs.readFileSync(src)
    : Buffer.from(
        await (await fetch(URL_, { headers: { 'user-agent': 'radiation.space data tool' } })).arrayBuffer(),
      );
  const oulu = readOulu(decode(buf));
  const table2 = readMonthlyCsv(fs.readFileSync(TABLE2, 'utf8'));
  let shared = 0;
  for (const [k, v] of table2) {
    if (!oulu.has(k)) continue;
    shared++;
    if (oulu.get(k) !== v) throw new Error(`${k}: Table 2 has ${v} MV, the Oulu series ${oulu.get(k)} MV`);
  }
  if (shared < 100) throw new Error(`only ${shared} months shared with Table 2; is this the right file?`);
  const keys = [...oulu.keys()].filter((k) => k >= '2017-01').sort();
  const first = keys[0],
    last = keys.at(-1);
  const years = [...new Set(keys.map((k) => k.slice(0, 4)))];
  const lines = [
    '# Monthly heliospheric modulation potential phi (MV) from January 2017, force-field approximation',
    '# with the Vos & Potgieter (2015) proton LIS: the continuation of phi_usoskin2017_monthly.csv',
    '# (Usoskin et al. 2017, Table 2), on the same scale.',
    '# Source: the updated series of Usoskin et al. (2017), Oulu Cosmic Ray Station,',
    `# ${URL_}`,
    `# Written by tools/fetch-oulu-phi.mjs on ${new Date().toISOString().slice(0, 10)}; the ${shared} months`,
    '# it shares with Table 2 were checked identical. Blank cells: months not yet published.',
    `# First month ${first}, last month ${last}.`,
    `year,${MONTHS.join(',')}`,
  ];
  for (const y of years)
    lines.push(
      [y, ...MONTHS.map((_, i) => oulu.get(`${y}-${String(i + 1).padStart(2, '0')}`) ?? '')].join(','),
    );
  fs.writeFileSync(OUT, `${lines.join('\n')}\n`);
  console.log(
    `fetch-oulu-phi: ${keys.length} months, ${first} to ${last}, written to ${path.relative(ROOT, OUT)}`,
  );
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
