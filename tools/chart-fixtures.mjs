#!/usr/bin/env node
/**
 * Write the chart tests' fixtures from our own live data: real GOES protons, X-rays and Kp as the
 * site serves them, so the chart is tested on the shapes it will draw (outages, flat quiet days,
 * spikes) rather than on made-up curves.
 *
 *   node tools/chart-fixtures.mjs [--from https://radiation.space/live | DIR] [--days 7]
 *
 * Run by hand, never by `make check`. The output is generated: never edit it, rerun this.
 *
 *   apps/shared/test/fixtures/protons-24h.json     /live/latest/protons.json, the >=10 and >=100 MeV channels
 *   apps/shared/test/fixtures/xrays-24h.json       /live/latest/xrays.json, both channels
 *   apps/shared/test/fixtures/kp-7d.json           /live/latest/kp.json
 *   apps/shared/test/fixtures/protons-archive.json the last --days whole UTC days of /live/archive/protons/
 *
 * Values are rounded to 5 significant figures (the feeds carry float32 noise past that), which
 * keeps the fixtures small. Rows keep the live format: [ISO time, ...values], null where missing.
 */
import fs from 'node:fs';
import path from 'node:path';
import { repoRoot } from './lib/files.mjs';

const ROOT = repoRoot(import.meta.url);
const OUT = path.join(ROOT, 'apps/shared/test/fixtures');
const args = process.argv.slice(2);
const opt = (name, def) => (args.includes(name) ? args[args.indexOf(name) + 1] : def);
const FROM = opt('--from', 'https://radiation.space/live').replace(/\/$/, '');
const DAYS = Number(opt('--days', 7));
const remote = /^https?:\/\//.test(FROM);

/** Text of a path under the live root, or null when it does not exist. */
async function get(rel) {
  if (!remote) {
    const file = path.join(FROM, rel);
    return fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null;
  }
  const res = await fetch(`${FROM}/${rel}`, { headers: { 'user-agent': 'radiation.space chart-fixtures' } });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`${rel}: HTTP ${res.status}`);
  return res.text();
}

const round = (v) => (typeof v === 'number' && Number.isFinite(v) ? Number(v.toPrecision(5)) : null);

/** Keep the named fields of a feed document, in that order. */
function pick(doc, names) {
  const idx = names.map((n) => {
    const i = doc.fields.findIndex((f) => f.name === n);
    if (i < 0) throw new Error(`${doc.feed}: no field ${n}`);
    return i + 1;
  });
  return {
    fields: idx.map((i) => doc.fields[i - 1]),
    rows: doc.rows.map((r) => [r[0], ...idx.map((i) => round(r[i]))]),
  };
}

function write(name, doc) {
  fs.mkdirSync(OUT, { recursive: true });
  const rows = doc.rows.map((r) => '    ' + JSON.stringify(r)).join(',\n');
  const { rows: _rows, ...head } = doc;
  const json = JSON.stringify(head, null, 2).replace(/\n}$/, `,\n  "rows": [\n${rows}\n  ]\n}\n`);
  fs.writeFileSync(path.join(OUT, name), json);
  console.log(
    `  ${name.padEnd(22)} ${String(doc.rows.length).padStart(5)} rows  ${(json.length / 1024).toFixed(0)} kB`,
  );
}

const meta = (doc, extra) => ({
  generated: 'tools/chart-fixtures.mjs; do not edit',
  from: remote ? FROM : 'a local copy of /live',
  feed: doc.feed,
  title: doc.title,
  source: doc.source,
  upstream: doc.upstream,
  fetched: doc.fetched,
  ...extra,
});

console.log(`chart fixtures from ${FROM}`);
const latest = async (feed) => {
  const text = await get(`latest/${feed}.json`);
  if (!text) throw new Error(`latest/${feed}.json is not served`);
  return JSON.parse(text);
};

const protons = await latest('protons');
write('protons-24h.json', {
  ...meta(protons, { newest: protons.newest }),
  ...pick(protons, ['ge10', 'ge100']),
});

const xrays = await latest('xrays');
write('xrays-24h.json', { ...meta(xrays, { newest: xrays.newest }), ...pick(xrays, ['long', 'short']) });

const kp = await latest('kp');
write('kp-7d.json', { ...meta(kp, { newest: kp.newest }), ...pick(kp, ['kp']) });

// The archive: the last DAYS whole UTC days before the day of the newest row.
const day = (ms) => new Date(ms).toISOString().slice(0, 10);
const lastWhole = Date.parse(protons.newest.slice(0, 10) + 'T00:00:00Z') - 86400e3;
const days = [];
for (let k = DAYS - 1; k >= 0; k--) days.push(day(lastWhole - k * 86400e3));
const rows = [];
const have = [];
for (const d of days) {
  const text = await get(`archive/protons/${d.slice(0, 4)}/${d}.ndjson`);
  if (!text) continue;
  have.push(d);
  for (const line of text.split('\n')) if (line.trim()) rows.push(JSON.parse(line));
}
if (!rows.length) throw new Error('no archived proton days found');
rows.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
const archived = { ...protons, rows };
write('protons-archive.json', {
  ...meta(protons, { days: have, note: 'rows as recorded in /live/archive/protons/, one file per UTC day' }),
  ...pick(archived, ['ge10', 'ge100']),
});
