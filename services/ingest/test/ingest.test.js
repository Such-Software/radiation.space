import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { FEEDS, isoUTC, xrayClass, alertHeadline, pickWindow } from '../feeds.mjs';
import { mergeWindow, unarchived, nextMark } from '../store.mjs';
import { run, alertAction, checkRows } from '../run.mjs';

const HERE = path.dirname(new URL(import.meta.url).pathname);
const FIX = path.join(HERE, 'fixtures');
const feed = (id) => FEEDS.find((f) => f.id === id);
const load = (id) => JSON.parse(fs.readFileSync(path.join(FIX, `${id}.json`), 'utf8'));

/** A fixture directory answering every upstream file name a feed might ask for. */
function upstreamDir() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'live-up-'));
  for (const f of FEEDS)
    for (const [, url] of f.windows)
      fs.copyFileSync(path.join(FIX, `${f.id}.json`), path.join(dir, path.basename(new URL(url).pathname)));
  return dir;
}

test('upstream times become ISO UTC whatever their spelling', () => {
  assert.equal(isoUTC('2026-11-18T18:20:00Z'), '2026-11-18T18:20:00Z');
  assert.equal(isoUTC('2026-11-18T15:00:00'), '2026-11-18T15:00:00Z');
  assert.equal(isoUTC('2026-11-18 14:32:13.287'), '2026-11-18T14:32:13.287Z');
  assert.equal(isoUTC('not a time'), null);
});

test('X-ray class follows the GOES letter scale', () => {
  assert.equal(xrayClass(8.97e-7), 'B9.0');
  assert.equal(xrayClass(2.3e-6), 'C2.3');
  assert.equal(xrayClass(1.0e-4), 'X1.0');
  assert.equal(xrayClass(2.8e-3), 'X28.0');
  assert.equal(xrayClass(9.99e-6), 'C9.9');
  assert.equal(xrayClass(0), null);
});

test('every feed normalizes its fixture to well-formed rows', () => {
  for (const f of FEEDS) {
    const rows = f.normalize(load(f.id));
    checkRows(f, rows);
    assert.ok(rows.length > 0, `${f.id} produced no rows`);
    for (let i = 1; i < rows.length; i++)
      assert.ok(rows[i - 1][0] <= rows[i][0], `${f.id} rows out of order`);
  }
});

test('protons pivot by channel, one row per time', () => {
  const raw = load('protons');
  const rows = feed('protons').normalize(raw);
  assert.equal(rows.length, new Set(raw.map((r) => r.time_tag)).size);
  const t = raw.find((r) => r.energy === '>=10 MeV');
  const row = rows.find((r) => r[0] === isoUTC(t.time_tag));
  assert.equal(row[3], t.flux);
});

test('solar wind keeps only the spacecraft SWPC marks active', () => {
  const raw = load('wind');
  const rows = feed('wind').normalize(raw);
  const active = raw.filter((r) => r.active === true);
  assert.equal(rows.length, new Set(active.map((r) => r.time_tag)).size);
  const s = feed('wind').summary(rows, raw);
  assert.equal(s.spacecraft, active[0].source);
  // m_p n v^2: 5 cm-3 at 400 km/s is 1.34 nPa.
  assert.ok(
    Math.abs(feed('wind').summary([['2026-01-01T00:00:00Z', 400, 5, 1e5]], []).pressure - 1.338) < 0.01,
  );
});

test('alert headlines skip the message header', () => {
  const msg =
    'Space Weather Message Code: WARK04\r\nSerial Number: 5455\r\nIssue Time: 2026 Nov 18 1432 UTC\r\n\r\nEXTENDED WARNING: Geomagnetic K-index of 4 expected\n';
  assert.equal(alertHeadline(msg), 'EXTENDED WARNING: Geomagnetic K-index of 4 expected');
  const rows = feed('alerts').normalize(load('alerts'));
  assert.ok(rows.every((r) => r[2] && !/^Serial|^Issue/.test(r[2])));
});

test('the window fetched is the smallest that covers the gap', () => {
  const f = feed('protons');
  const now = Date.parse('2026-11-18T12:00:00Z');
  assert.match(pickWindow(f, now - 5 * 60e3, now), /6-hour/);
  assert.match(pickWindow(f, now - 10 * 3600e3, now), /1-day/);
  assert.match(pickWindow(f, now - 30 * 24 * 3600e3, now), /7-day/);
  assert.match(pickWindow(f, null, now), /7-day/);
});

test('the archive takes each row once, including rows sharing a time', () => {
  const f = feed('alerts');
  const a = ['2026-11-18T10:00:00Z', 'A', 'x', 'm'];
  const b = ['2026-11-18T10:00:00Z', 'B', 'y', 'm'];
  let mark = nextMark(f, null, unarchived(f, [a], null));
  assert.deepEqual(unarchived(f, [a, b], mark), [b]);
  mark = nextMark(f, mark, [b]);
  assert.deepEqual(unarchived(f, [a, b], mark), []);
});

test('the recent window merges, prefers new rows and drops old ones', () => {
  const f = feed('kp');
  const now = Date.parse('2026-11-18T12:00:00Z');
  const old = ['2026-11-01T00:00:00Z', 1];
  const prev = ['2026-11-18T00:00:00Z', 2];
  const rev = ['2026-11-18T00:00:00Z', 3];
  assert.deepEqual(mergeWindow(f, [old, prev], [rev], now), [rev]);
});

test('alerts fire when stale, repeat hourly, and resolve once', () => {
  const f = feed('wind');
  const now = Date.parse('2026-11-18T12:00:00Z');
  const fresh = '2026-11-18T11:55:00Z';
  const old = '2026-11-18T10:00:00Z';
  assert.equal(alertAction(f, {}, fresh, now), null);
  assert.equal(alertAction(f, {}, old, now), 'fire');
  assert.equal(alertAction(f, { alerting: '2026-11-18T11:30:00Z' }, old, now), null);
  assert.equal(alertAction(f, { alerting: '2026-11-18T10:59:00Z' }, old, now), 'fire');
  assert.equal(alertAction(f, { alerting: '2026-11-18T11:30:00Z' }, fresh, now), 'resolve');
  assert.equal(alertAction(feed('alerts'), {}, null, now), null);
});

test('a run writes the summary, windows and archive, and a rerun archives nothing twice', async () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'live-out-'));
  const fixtures = upstreamDir();
  const now = Date.parse(feed('wind').normalize(load('wind')).at(-1)[0]) + 120e3;
  const { summary, status } = await run({ out, fixtures, now });
  assert.deepEqual(Object.keys(summary.feeds).sort(), FEEDS.map((f) => f.id).sort());
  assert.ok(Object.values(status.feeds).every((s) => !s.error));
  assert.ok(summary.feeds.xrays.class);
  assert.ok(summary.feeds.wind.speed > 0);
  const count = () =>
    fs
      .readdirSync(path.join(out, 'archive'), { recursive: true })
      .filter((p) => p.endsWith('.ndjson'))
      .reduce(
        (n, p) =>
          n +
          fs
            .readFileSync(path.join(out, 'archive', p), 'utf8')
            .trim()
            .split('\n').length,
        0,
      );
  const n = count();
  await run({ out, fixtures, now: now + 300e3 });
  assert.equal(count(), n);
  const doc = JSON.parse(fs.readFileSync(path.join(out, 'latest', 'protons.json'), 'utf8'));
  assert.equal(doc.fields.length + 1, doc.rows[0].length);
  fs.rmSync(out, { recursive: true });
  fs.rmSync(fixtures, { recursive: true });
});

test('one broken feed leaves the others publishing', async () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'live-out-'));
  const fixtures = upstreamDir();
  fs.writeFileSync(path.join(fixtures, 'noaa-planetary-k-index.json'), '{"not": "a list"}');
  const { summary, status } = await run({ out, fixtures, now: Date.parse('2026-11-18T19:00:00Z') });
  assert.ok(status.feeds.kp.error);
  assert.equal(summary.feeds.kp.newest, null);
  assert.ok(summary.feeds.protons.newest);
  fs.rmSync(out, { recursive: true });
  fs.rmSync(fixtures, { recursive: true });
});
