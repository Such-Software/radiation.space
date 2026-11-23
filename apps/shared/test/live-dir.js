// A live directory built by the ingest code itself, for the series client's tests: one run of
// services/ingest/run.mjs over its recorded upstream fixtures (latest windows, summary, today's
// day files, index, rollups, storms), then a week of solar wind history appended with the same
// store and indexed with the same index.mjs, two days of it marked as backfilled OMNI in
// provenance.json. A fetch over the folder counts every request and can hold or fail them.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { FEEDS } from '../../../services/ingest/feeds.mjs';
import { run } from '../../../services/ingest/run.mjs';
import { appendArchive } from '../../../services/ingest/store.mjs';
import { updateIndex } from '../../../services/ingest/index.mjs';

const FIX = new URL('../../../services/ingest/test/fixtures/', import.meta.url).pathname;
const feed = (id) => FEEDS.find((f) => f.id === id);
const iso = (ms) => new Date(ms).toISOString().replace('.000Z', 'Z');

/** The run's clock: two minutes after the newest wind row of the recorded fixture. */
export const NOW = (() => {
  const rows = feed('wind').normalize(JSON.parse(fs.readFileSync(path.join(FIX, 'wind.json'), 'utf8')));
  return Date.parse(rows.at(-1)[0]) + 120e3;
})();

/** A spike that min/max decimation must keep: the fastest wind of the week. */
export const SPIKE = { t: Date.parse('2026-11-16T13:37:00Z'), speed: 987.6 };

/** Speed of the synthetic wind at minute ms: a slow daily swing, plus the spike. */
export const speedAt = (ms) =>
  ms === SPIKE.t ? SPIKE.speed : Math.round(4000 + 600 * Math.sin((ms / 86400e3) * 2 * Math.PI)) / 10;

/** Days of synthetic wind history: whole days, a half day, and an outage from the 12th to the 14th. */
export const HISTORY = [
  ['2026-11-10', 1440],
  ['2026-11-11', 1440],
  ['2026-11-15', 720],
  ['2026-11-16', 1440],
  ['2026-11-17', 1440],
];
export const BACKFILL = { from: '2026-11-10', to: '2026-11-11' };

export async function buildLiveDir() {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'series-live-'));
  const up = fs.mkdtempSync(path.join(os.tmpdir(), 'series-up-'));
  for (const f of FEEDS)
    for (const [, url] of f.windows)
      fs.copyFileSync(path.join(FIX, `${f.id}.json`), path.join(up, path.basename(new URL(url).pathname)));
  await run({ out, fixtures: up, now: NOW });
  fs.rmSync(up, { recursive: true });

  const wind = feed('wind');
  for (const [day, n] of HISTORY) {
    const s = Date.parse(`${day}T00:00:00Z`);
    appendArchive(
      out,
      wind,
      Array.from({ length: n }, (_, i) => [iso(s + i * 60e3), speedAt(s + i * 60e3), 5, 1e5]),
    );
  }
  fs.writeFileSync(
    path.join(out, 'archive/wind/provenance.json'),
    JSON.stringify([
      {
        ...BACKFILL,
        source: 'omni_1min',
        product: 'OMNI HRO 1-min',
        shifted_to: 'bow shock',
        license: 'NASA open data',
      },
    ]),
  );
  updateIndex({ out, now: NOW, rebuild: true });
  return out;
}

/**
 * fetch() over a folder: 200 with the text, 404 when missing. `log` lists every URL asked for,
 * `hold` (a Promise) delays answers, `fail` (a Set of paths) answers with a network error.
 */
export function folderFetch(dir, { base = 'live/' } = {}) {
  const f = async (url) => {
    f.log.push(url);
    f.active++;
    f.peak = Math.max(f.peak, f.active);
    try {
      if (f.hold) await f.hold;
      const rel = url.slice(base.length);
      if (f.fail.has(rel)) throw new TypeError('network error');
      const file = path.join(dir, rel);
      if (!fs.existsSync(file)) return { ok: false, status: 404, text: async () => 'not found' };
      const text = fs.readFileSync(file, 'utf8');
      return { ok: true, status: 200, text: async () => text };
    } finally {
      f.active--;
    }
  };
  Object.assign(f, { log: [], active: 0, peak: 0, hold: null, fail: new Set() });
  f.count = (pred = () => true) => f.log.filter((u) => pred(u)).length;
  return f;
}

/** Cache Storage in memory: open(name) -> { match, put } over Response objects. */
export function memoryCaches() {
  const stores = new Map();
  return {
    stores,
    async open(name) {
      if (!stores.has(name)) {
        const m = new Map();
        stores.set(name, {
          map: m,
          async match(key) {
            const v = m.get(typeof key === 'string' ? key : key.url);
            return v ? v.clone() : undefined;
          },
          async put(key, res) {
            m.set(typeof key === 'string' ? key : key.url, res);
          },
        });
      }
      return stores.get(name);
    },
  };
}
