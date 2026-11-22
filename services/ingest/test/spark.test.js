import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { FEEDS } from '../feeds.mjs';
import { spark, N, STEP_S } from '../spark.mjs';
import { run } from '../run.mjs';

const HERE = path.dirname(new URL(import.meta.url).pathname);
const FIX = path.join(HERE, 'fixtures');
const feed = (id) => FEEDS.find((f) => f.id === id);
const doc = (id, rows) => ({ fields: feed(id).fields, rows });
const iso = (ms) => new Date(ms).toISOString().replace('.000Z', 'Z');
const NOW = Date.parse('2026-11-22T18:40:00Z');

test('48 half-hour buckets aligned to UTC, the last one holding now', () => {
  const s = spark({}, NOW);
  assert.equal(s.n, N);
  assert.equal(s.step_s, STEP_S);
  assert.equal(s.t0, '2026-11-21T19:00:00Z');
  assert.equal(Date.parse(s.t0) + (N - 1) * STEP_S * 1e3, Date.parse('2026-11-22T18:30:00Z'));
  for (const k of ['protons', 'xrays', 'kp', 'speed', 'bz']) assert.deepEqual(s[k], new Array(N).fill(null));
});

test('protons and X-rays keep the maximum, wind the mean, Bz the minimum', () => {
  const last = Date.parse('2026-11-22T18:30:00Z');
  const p = (t, ge10) => [iso(t), 1, 1, ge10, 0, 0, 0, 0, 0];
  const s = spark(
    {
      protons: doc('protons', [p(last, 3), p(last + 5 * 60e3, 14.04), p(last - 60e3, 99)]),
      xrays: doc('xrays', [
        [iso(last), 1.234e-6, 1e-8],
        [iso(last + 60e3), 5.678e-5, null],
      ]),
      wind: doc('wind', [
        [iso(last), 400, 5, 1e5],
        [iso(last + 60e3), 500, 5, 1e5],
        [iso(last + 2 * 60e3), null, 5, 1e5],
      ]),
      mag: doc('mag', [
        [iso(last), 5, -2],
        [iso(last + 60e3), 6, -7.25],
      ]),
    },
    NOW,
  );
  assert.equal(s.protons[N - 1], 14);
  assert.equal(s.protons[N - 2], 99);
  assert.equal(s.xrays[N - 1], 5.68e-5);
  assert.equal(s.speed[N - 1], 450);
  assert.equal(s.bz[N - 1], -7.25);
  // Rows before the first bucket or after now's bucket are left out.
  const early = spark({ wind: doc('wind', [[iso(Date.parse(s.t0) - 1), 300, 1, 1]]) }, NOW);
  assert.ok(early.speed.every((v) => v === null));
});

test('Kp repeats over the six buckets of its 3-hour interval, null until published', () => {
  const s = spark(
    {
      kp: doc('kp', [
        ['2026-11-21T18:00:00Z', 2.33],
        ['2026-11-22T12:00:00Z', 5.67],
      ]),
    },
    NOW,
  );
  // 18:00 to 21:00 on the 21st: buckets from t0 (19:00) up to 21:00, four of them.
  assert.deepEqual(s.kp.slice(0, 5), [2.33, 2.33, 2.33, 2.33, null]);
  const k12 = (Date.parse('2026-11-22T12:00:00Z') - Date.parse(s.t0)) / 1800e3;
  assert.deepEqual(s.kp.slice(k12 - 1, k12 + 7), [null, 5.67, 5.67, 5.67, 5.67, 5.67, 5.67, null]);
  assert.equal(s.kp.filter((v) => v !== null).length, 10);
});

test('the summary carries the sparklines and stays small', async () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'live-spark-'));
  const up = fs.mkdtempSync(path.join(os.tmpdir(), 'live-up-'));
  for (const f of FEEDS)
    for (const [, url] of f.windows)
      fs.copyFileSync(path.join(FIX, `${f.id}.json`), path.join(up, path.basename(new URL(url).pathname)));
  const now = Date.parse(
    feed('wind')
      .normalize(JSON.parse(fs.readFileSync(path.join(FIX, 'wind.json'))))
      .at(-1)[0],
  );
  const { summary } = await run({ out, fixtures: up, now, steps: [] });
  const s = summary.spark;
  assert.equal(s.n, N);
  for (const k of ['protons', 'xrays', 'speed', 'bz'])
    assert.ok(
      s[k].some((v) => v !== null),
      `${k} has values`,
    );
  const text = fs.readFileSync(path.join(out, 'latest', 'summary.json'), 'utf8');
  assert.deepEqual(JSON.parse(text).spark, s);
  assert.ok(JSON.stringify(s).length < 2500, `spark is ${JSON.stringify(s).length} bytes`);
  fs.rmSync(out, { recursive: true });
  fs.rmSync(up, { recursive: true });
});
