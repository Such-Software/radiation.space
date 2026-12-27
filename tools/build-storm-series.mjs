#!/usr/bin/env node
/**
 * Pack the hourly record of the curated storms for the static storm pages (tools/lib/pages.mjs).
 *
 *   node tools/build-storm-series.mjs [--live https://radiation.space/live/]
 *
 * Reads the storm library's own archive (docs/architecture/live-data.md, "Rollups"): the hourly
 * rollups of protons, X-rays and solar wind speed, and the Kp day files, over each window of
 * services/ingest/library/storms.json. Writes data/storm_series.json. An hour with no value is null.
 * Run `node tools/data-manifest.mjs --write` afterwards.
 */
import fs from 'node:fs';
import path from 'node:path';
import { repoRoot } from './lib/files.mjs';

const ROOT = repoRoot(import.meta.url);
const i = process.argv.indexOf('--live');
const LIVE = (i > 0 ? process.argv[i + 1] : 'https://radiation.space/live/').replace(/\/?$/, '/');
const HOUR = 3600e3;
const { storms } = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'services/ingest/library/storms.json'), 'utf8'),
);

/** At most four requests at a time: the archive sits on the live web server. */
const waiting = [];
let open = 0;
async function rows(rel) {
  if (open >= 4) await new Promise((resolve) => waiting.push(resolve));
  else open++;
  try {
    const r = await fetch(LIVE + rel, { signal: AbortSignal.timeout(30000) });
    if (!r.ok) throw new Error(`storm-series: ${rel} answered ${r.status}`);
    return (await r.text())
      .split('\n')
      .filter(Boolean)
      .map((line) => JSON.parse(line));
  } finally {
    const next = waiting.shift();
    if (next) next();
    else open--;
  }
}

/** One column of the series: a field of a feed, with the bucket statistic that a chart draws. */
const COLUMNS = {
  protons_ge10: { feed: 'protons', fields: 8, field: 2, stat: 'max' },
  xrays_long: { feed: 'xrays', fields: 2, field: 0, stat: 'max' },
  wind_speed: { feed: 'wind', fields: 3, field: 0, stat: 'mean' },
};
/** A rollup row is [start, n, min..., max..., mean..., last...]. */
const BLOCK = { max: 1, mean: 2 };

async function series(storm) {
  const start = Date.parse(`${storm.from}T00:00:00Z`);
  const end = Date.parse(`${storm.to}T00:00:00Z`) + 24 * HOUR;
  const hours = (end - start) / HOUR;
  const days = Array.from({ length: hours / 24 }, (_, d) =>
    new Date(start + d * 24 * HOUR).toISOString().slice(0, 10),
  );
  const months = [...new Set(days.map((d) => d.slice(0, 7)))];
  const feeds = [...new Set(Object.values(COLUMNS).map((c) => c.feed))];
  const [rollups, kpDays] = await Promise.all([
    Promise.all(
      feeds.map(async (f) => [
        f,
        (
          await Promise.all(months.map((m) => rows(`archive/${f}/rollup/1h/${m.slice(0, 4)}/${m}.ndjson`)))
        ).flat(),
      ]),
    ).then(Object.fromEntries),
    Promise.all(days.map((d) => rows(`archive/kp/${d.slice(0, 4)}/${d}.ndjson`))),
  ]);
  const out = { t0: `${storm.from}T00:00:00Z`, hours };
  for (const [name, { feed, fields, field, stat }] of Object.entries(COLUMNS)) {
    const column = Array(hours).fill(null);
    for (const row of rollups[feed]) {
      const k = (Date.parse(row[0]) - start) / HOUR;
      if (k >= 0 && k < hours) column[k] = row[2 + BLOCK[stat] * fields + field] ?? null;
    }
    out[name] = column;
  }
  const kp = Array(hours / 3).fill(null);
  for (const [t, value] of kpDays.flat()) kp[(Date.parse(t) - start) / (3 * HOUR)] = value;
  out.kp = kp;
  for (const [name, column] of Object.entries(out))
    if (Array.isArray(column) && !column.some((v) => v !== null))
      throw new Error(`storm-series: ${storm.id} has no ${name}`);
  return [storm.id, out];
}

const all = await Promise.all(storms.map(series));
const file = path.join(ROOT, 'data/storm_series.json');
fs.writeFileSync(
  file,
  `{\n"v": 1,\n"storms": {\n${all.map(([id, s]) => `${JSON.stringify(id)}: ${JSON.stringify(s)}`).join(',\n')}\n}\n}\n`,
);
for (const [id, s] of all)
  console.log(
    id,
    `${s.hours} h`,
    Object.keys(COLUMNS)
      .map((c) => `${c} ${s[c].filter((v) => v !== null).length}`)
      .join(', '),
    `kp ${s.kp.filter((v) => v !== null).length}`,
  );
