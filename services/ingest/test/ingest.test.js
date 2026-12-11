import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import {
  FEEDS,
  isoUTC,
  xrayClass,
  alertHeadline,
  pickWindow,
  f32,
  kpLabel,
  DPROTON_CHANNELS,
} from '../feeds.mjs';
import { mergeWindow, unarchived, nextMark, appendArchive, dayFile, parseRows } from '../store.mjs';
import { run, alertAction, checkRows, outageFeeds } from '../run.mjs';
import { POST_STEPS } from '../post.mjs';

const HERE = path.dirname(new URL(import.meta.url).pathname);
/** The job's steps without the history, which has its own tests and would spend its 30 s here. */
const STEPS = POST_STEPS.filter((s) => s.id !== 'history');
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

test('32-bit fluxes keep their shortest exact decimal', () => {
  assert.equal(f32(0.008484059944748878), 0.00848406);
  assert.equal(f32(96.30349731445312), 96.3035);
  assert.equal(f32(0), 0);
  assert.equal(f32(0.1), 0.1); // not a 32-bit float: kept as it is
  assert.equal(f32(null), null);
  for (const r of load('dprotons')) {
    const v = f32(r.flux);
    assert.equal(Math.fround(v), r.flux, `${r.channel} ${r.flux} did not survive`);
    assert.ok(JSON.stringify(v).length <= JSON.stringify(r.flux).length);
  }
});

test('differential protons pivot by channel, with their bands in the fields', () => {
  const f = feed('dprotons');
  const raw = load('dprotons');
  const rows = f.normalize(raw);
  assert.equal(rows.length, new Set(raw.map((r) => r.time_tag)).size);
  assert.deepEqual(
    f.fields.map((x) => x.name),
    DPROTON_CHANNELS.map(([c]) => c.toLowerCase()),
  );
  for (const r of raw) {
    const i = DPROTON_CHANNELS.findIndex(([c]) => c === r.channel);
    assert.equal(r.energy, `${f.fields[i].band_keV[0]}-${f.fields[i].band_keV[1]} keV`);
    const row = rows.find((x) => x[0] === r.time_tag);
    assert.equal(Math.fround(row[i + 1]), r.flux);
  }
  assert.deepEqual(f.summary(rows, raw), { t: rows.at(-1)[0], satellite: 18 });
});

test('differential fluxes are per keV: above 11.6 MeV they add up to the >=10 MeV integral', () => {
  // Same satellite, same minutes. P4 (5.8 to 11 MeV) lies below 10 MeV and is left out, and the
  // integral also counts protons above P10's 404 MeV, so agreement within a factor 2 is the test
  // of the unit (a per-MeV reading would be off by 1000).
  const f = feed('dprotons');
  const ge10 = new Map(
    feed('protons')
      .normalize(load('protons'))
      .map((r) => [r[0], r[3]]),
  );
  let n = 0;
  for (const row of f.normalize(load('dprotons'))) {
    if (!ge10.has(row[0])) continue;
    let sum = 0;
    f.fields.forEach((x, i) => {
      if (x.band_keV[0] >= 10000) sum += row[i + 1] * (x.band_keV[1] - x.band_keV[0]);
    });
    const ratio = sum / ge10.get(row[0]);
    assert.ok(ratio > 0.5 && ratio < 2, `${row[0]}: ratio ${ratio}`);
    n++;
  }
  assert.ok(n >= 5);
});

test('a relabeled differential band fails the feed instead of recording under the old energies', () => {
  const raw = load('dprotons');
  raw[0] = { ...raw[0], energy: '1000-1900 keV' };
  assert.throws(() => feed('dprotons').normalize(raw), /now 1000-1900 keV/);
});

test('electrons keep the >=2 MeV integral and the satellite it came from', () => {
  const f = feed('electrons');
  const raw = load('electrons');
  const rows = f.normalize(raw);
  assert.equal(rows.length, raw.length);
  rows.forEach((r, i) => assert.equal(Math.fround(r[1]), raw[i].flux));
  const s = f.summary(rows, raw);
  assert.equal(s.t, isoUTC(raw.at(-1).time_tag));
  assert.equal(s.satellite, 19);
  assert.equal(s.unit, 'cm-2 s-1 sr-1');
});

test('1-minute Kp keeps the estimate in thirds, falling back on its label', () => {
  assert.equal(kpLabel('1M'), 0.67);
  assert.equal(kpLabel('0P'), 0.33);
  assert.equal(kpLabel('5Z'), 5);
  assert.equal(kpLabel('9P'), null);
  assert.equal(kpLabel('0M'), null);
  assert.equal(kpLabel(''), null);
  const f = feed('kp1m');
  const raw = load('kp1m');
  const rows = f.normalize(raw);
  assert.equal(rows.length, raw.length);
  assert.equal(rows[0][0], isoUTC(raw[0].time_tag));
  assert.ok(rows[0][0].endsWith('Z'));
  for (const [i, r] of rows.entries()) {
    assert.equal(r[1], raw[i].estimated_kp);
    assert.equal(r[1], kpLabel(raw[i].kp), `${raw[i].kp} against ${raw[i].estimated_kp}`);
  }
  const noEstimate = raw.map((r) => ({ ...r, estimated_kp: null }));
  assert.deepEqual(f.normalize(noEstimate), rows);
  assert.deepEqual(f.summary(rows), { t: rows.at(-1)[0], kp: rows.at(-1)[1] });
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
  const { summary, status } = await run({ out, fixtures, now, steps: STEPS });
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
  await run({ out, fixtures, now: now + 300e3, steps: STEPS });
  assert.equal(count(), n);
  const doc = JSON.parse(fs.readFileSync(path.join(out, 'latest', 'protons.json'), 'utf8'));
  assert.equal(doc.fields.length + 1, doc.rows[0].length);
  const index = JSON.parse(fs.readFileSync(path.join(out, 'archive', 'index.json'), 'utf8'));
  assert.deepEqual(index.feeds.dprotons.bands_keV[0], [1020, 1860]);
  assert.equal(index.feeds.protons.bands_keV, undefined);
  assert.equal(summary.feeds.electrons.satellite, 19);
  fs.rmSync(out, { recursive: true });
  fs.rmSync(fixtures, { recursive: true });
});

test('a row dated in the future is dropped, so it cannot hold the feed fresh or block the archive', async () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'live-out-'));
  const fixtures = upstreamDir();
  const file = path.join(fixtures, path.basename(new URL(feed('wind').windows[0][1]).pathname));
  const clean = fs.readFileSync(file, 'utf8');
  const now = Date.parse(feed('wind').normalize(JSON.parse(clean)).at(-1)[0]) + 120e3;
  // one record carries next year's date (a clock gone wrong upstream)
  const raw = JSON.parse(clean);
  raw.push({ ...raw.findLast((r) => r.active), time_tag: '2027-12-31T00:00:00' });
  fs.writeFileSync(file, JSON.stringify(raw));
  const { summary, status } = await run({ out, fixtures, now, steps: STEPS });
  assert.equal(status.feeds.wind.error, null);
  assert.equal(status.feeds.wind.future.n, 1);
  assert.ok(Date.parse(summary.feeds.wind.newest) <= now, 'the newest row is a real one');
  assert.ok(Date.parse(status.feeds.wind.mark.t) <= now, 'the archive mark is not in the future');
  fs.rmSync(out, { recursive: true });
  fs.rmSync(fixtures, { recursive: true });
});

test('a feed whose values all read as null fails, instead of archiving empty rows as fresh', async () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'live-out-'));
  const fixtures = upstreamDir();
  // upstream turns its numbers into strings: every value normalizes to null
  const file = path.join(fixtures, 'noaa-planetary-k-index.json');
  const text = fs
    .readFileSync(file, 'utf8')
    .replace(/("(?:Kp|kp_index|Kp_fraction|estimated_kp)"\s*:\s*)(-?[\d.]+)/g, '$1"$2"');
  fs.writeFileSync(file, text);
  const { summary, status } = await run({
    out,
    fixtures,
    now: Date.parse('2026-11-18T19:00:00Z'),
    steps: STEPS,
  });
  assert.match(status.feeds.kp.error, /carry no kp values/);
  assert.equal(summary.feeds.kp.newest, null);
  assert.equal(fs.existsSync(path.join(out, 'archive', 'kp')), false, 'nothing was archived');
  assert.ok(summary.feeds.protons.newest);
  fs.rmSync(out, { recursive: true });
  fs.rmSync(fixtures, { recursive: true });
});

test('one broken feed leaves the others publishing', async () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'live-out-'));
  const fixtures = upstreamDir();
  fs.writeFileSync(path.join(fixtures, 'noaa-planetary-k-index.json'), '{"not": "a list"}');
  const { summary, status } = await run({
    out,
    fixtures,
    now: Date.parse('2026-11-18T19:00:00Z'),
    steps: STEPS,
  });
  assert.ok(status.feeds.kp.error);
  assert.equal(summary.feeds.kp.newest, null);
  assert.ok(summary.feeds.protons.newest);
  fs.rmSync(out, { recursive: true });
  fs.rmSync(fixtures, { recursive: true });
});

test('a failing post step alerts the hub, re-alerts hourly, and resolves when it passes or is switched off', async () => {
  const got = [];
  const hub = http.createServer((req, res) => {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      got.push(JSON.parse(body));
      res.end('{}');
    });
  });
  await new Promise((ok) => hub.listen(0, '127.0.0.1', ok));
  const notify = `http://127.0.0.1:${hub.address().port}/api/notify`;
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'live-out-'));
  const fixtures = upstreamDir();
  const now = Date.parse(feed('wind').normalize(load('wind')).at(-1)[0]) + 120e3;
  let fail = true;
  const steps = [
    {
      id: 'boom',
      title: 'a step',
      run: () => {
        if (fail) throw new Error('disk full');
      },
    },
    { id: 'off', title: 'a switched-off step', enabled: false, run: () => {} },
  ];
  const step = async (t) => {
    got.length = 0;
    const { status } = await run({ out, fixtures, now: t, notify, steps });
    return { status, sent: got.filter((b) => /:(boom|off)$/.test(b.key)) };
  };
  try {
    let r = await step(now);
    assert.equal(r.sent.length, 1);
    assert.equal(r.sent[0].key, 'radiation-space:live:boom');
    assert.equal(r.sent[0].level, 'warn');
    assert.equal(r.sent[0].source, 'radiation-space-live');
    assert.match(r.sent[0].title, /step failing: a step/);
    assert.match(r.sent[0].body, /disk full/);
    assert.equal(r.status.steps.boom.alerting, new Date(now).toISOString());

    // Still failing five minutes later: no repeat within the hour; an hour on, a re-alert.
    assert.deepEqual((await step(now + 300e3)).sent, []);
    r = await step(now + 3600e3);
    assert.deepEqual(
      r.sent.map((b) => b.key),
      ['radiation-space:live:boom'],
    );

    // A step switched off while its alert is open has the alert resolved.
    const file = path.join(out, 'status.json');
    const st = JSON.parse(fs.readFileSync(file, 'utf8'));
    st.steps.off = { error: 'old', alerting: new Date(now).toISOString() };
    fs.writeFileSync(file, JSON.stringify(st));
    fail = false;
    r = await step(now + 3900e3);
    assert.deepEqual(r.sent.map((b) => [b.key, b.resolve]).sort(), [
      ['radiation-space:live:boom', true],
      ['radiation-space:live:off', true],
    ]);
    assert.equal(r.status.steps.boom.alerting, undefined);
    assert.equal(r.status.steps.off.alerting, undefined);
    assert.equal(r.status.steps.boom.error, null);
    assert.deepEqual((await step(now + 4200e3)).sent, []);
  } finally {
    hub.close();
    fs.rmSync(out, { recursive: true });
    fs.rmSync(fixtures, { recursive: true });
  }
});

test('appending the same rows twice adds them once, and a torn line does not swallow the next row', () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'live-out-'));
  const kp = feed('kp');
  const row = (t, v) => [t, v, String(v), 8];
  const file = dayFile(out, 'kp', '2026-11-23');
  assert.deepEqual(appendArchive(out, kp, [row('2026-11-23T00:00:00Z', 2)]), { '2026-11-23': 1 });
  // A run killed after its append re-fetches the same window: nothing is added twice.
  assert.deepEqual(appendArchive(out, kp, [row('2026-11-23T00:00:00Z', 2), row('2026-11-23T03:00:00Z', 3)]), {
    '2026-11-23': 1,
  });
  assert.deepEqual(appendArchive(out, kp, [row('2026-11-23T03:00:00Z', 3)]), {});
  // A torn append (cut off mid-line) stays one bad line.
  fs.appendFileSync(file, '["2026-11-23T06:00:00Z",2.');
  appendArchive(out, kp, [row('2026-11-23T06:00:00Z', 4), row('2026-11-23T09:00:00Z', 5)]);
  const { rows, bad } = parseRows(fs.readFileSync(file, 'utf8'));
  assert.deepEqual(
    rows.map((r) => r[0].slice(11, 13)),
    ['00', '03', '06', '09'],
  );
  assert.equal(bad, 1);
  // Rows sharing a time are told apart by their key.
  const al = feed('alerts');
  const a = (k) => ['2026-11-23T00:00:00Z', ...al.fields.map((f, i) => (i === 0 ? k : null))];
  if (al.rowKey) {
    assert.deepEqual(appendArchive(out, al, [a('A')]), { '2026-11-23': 1 });
    assert.deepEqual(appendArchive(out, al, [a('A'), a('B')]), { '2026-11-23': 1 });
  }
  fs.rmSync(out, { recursive: true });
});

test('a run records each feed mark and each alert sent before its post steps, so a kill loses neither', async () => {
  const got = [];
  const hub = http.createServer((req, res) => {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      got.push(JSON.parse(body));
      res.end('{}');
    });
  });
  await new Promise((ok) => hub.listen(0, '127.0.0.1', ok));
  const notify = `http://127.0.0.1:${hub.address().port}/api/notify`;
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'live-out-'));
  const fixtures = upstreamDir();
  const newest = Date.parse(feed('wind').normalize(load('wind')).at(-1)[0]);
  // A day on, every timed feed is stale.
  const now = newest + 86400e3;
  let seen = null;
  const spy = [
    {
      id: 'spy',
      run: (ctx) => (seen = JSON.parse(fs.readFileSync(path.join(ctx.out, 'status.json'), 'utf8'))),
    },
  ];
  try {
    await run({ out, fixtures, now, notify, steps: spy });
    // On disk before the first post step: every mark and the alert that went out.
    assert.ok(seen.feeds.protons.mark && seen.feeds.wind.mark);
    assert.ok(seen.upstream.alerting);
    // One outage alert for the upstream host, not one per feed.
    const fired = got.filter((b) => !b.resolve);
    assert.deepEqual(
      fired.map((b) => b.key),
      ['radiation-space:live:upstream'],
    );
    assert.match(fired[0].body, /Planetary K index: newest/);
    // A run killed in its post steps leaves status.json as the spy saw it: rerunning sends nothing
    // more within the hour and appends nothing twice.
    const files = () =>
      fs
        .readdirSync(path.join(out, 'archive'), { recursive: true })
        .filter((p) => p.endsWith('.ndjson') && !p.includes('rollup'))
        .map((p) => fs.readFileSync(path.join(out, 'archive', p), 'utf8'))
        .join('');
    const before = files();
    fs.writeFileSync(path.join(out, 'status.json'), JSON.stringify({ ...seen, feeds: {} }));
    got.length = 0;
    await run({ out, fixtures, now: now + 300e3, notify, steps: [] });
    assert.equal(files(), before);
  } finally {
    hub.close();
    fs.rmSync(out, { recursive: true });
    fs.rmSync(fixtures, { recursive: true });
  }
});

test('three stale feeds from one host are an outage; fewer alert on their own', () => {
  const ids = (xs) => Object.fromEntries(xs.map((x) => [x, true]));
  assert.deepEqual(outageFeeds(FEEDS, ids(['protons', 'kp'])), []);
  assert.deepEqual(outageFeeds(FEEDS, ids(['protons', 'kp', 'wind'])), ['protons', 'kp', 'wind']);
});

test('a run out of time skips the steps that need time, and records them as skipped', async () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'live-out-'));
  const fixtures = upstreamDir();
  const now = Date.parse(feed('wind').normalize(load('wind')).at(-1)[0]) + 120e3;
  let ran = false;
  const steps = [{ id: 'slow', needsMs: 60e3, run: () => (ran = true) }];
  const { status } = await run({ out, fixtures, now, steps, runMs: 30e3 });
  assert.equal(ran, false);
  assert.ok(status.steps.slow.skipped);
  assert.equal(status.steps.slow.error, undefined);
  fs.rmSync(out, { recursive: true });
  fs.rmSync(fixtures, { recursive: true });
});
