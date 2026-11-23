import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { FEEDS } from '../feeds.mjs';
import { run } from '../run.mjs';
import { POST_STEPS, activeSteps } from '../post.mjs';
import {
  updateDerived,
  derive,
  snapshotOf,
  memoKey,
  stable,
  notJSON,
  revOf,
  revision,
  derivedEntry,
  loadPhysics,
  VALID_MIN,
  HEARTBEAT_MS,
  LATEST,
  STATE,
} from '../derive.mjs';

const HERE = path.dirname(new URL(import.meta.url).pathname);
const FIX = path.join(HERE, 'fixtures');
const tmp = (p) => fs.mkdtempSync(path.join(os.tmpdir(), p));
const readJ = (dir, rel) => JSON.parse(fs.readFileSync(path.join(dir, rel), 'utf8'));
/** The recorded wind fixture ends at 18:19 on 2026-11-18; the job runs two minutes later. */
const NOW = Date.parse('2026-11-18T18:21:00Z');

/** A fixture directory answering every upstream file name a feed might ask for. */
function upstreamDir() {
  const dir = tmp('derive-up-');
  for (const f of FEEDS)
    for (const [, url] of f.windows)
      fs.copyFileSync(path.join(FIX, `${f.id}.json`), path.join(dir, path.basename(new URL(url).pathname)));
  return dir;
}

/**
 * A stand-in for the live-model physics, reading the recorded feeds the way the real one will: Kp
 * of the newest closed interval and the >=10 MeV proton flux. Its numbers are arbitrary; the
 * harness is under test, not the dose.
 */
function stubPhysics(files) {
  const calls = { inputsAt: 0, doseNow: 0 };
  const col = (snap, feed, name) => {
    const f = snap.feeds[feed];
    if (!f) return null;
    const i = f.fields.indexOf(name) + 1;
    const r = f.rows.findLast((x) => x[i] != null);
    return r ? { t: r[0], value: r[i] } : null;
  };
  return {
    calls,
    files,
    fields: ['kp', 'iss_mSv'],
    inputsAt(snap, ctx) {
      calls.inputsAt++;
      assert.equal(typeof ctx.archive.rows, 'function');
      const kp = col(snap, 'kp', 'kp');
      const p = col(snap, 'protons', 'ge10');
      const w = col(snap, 'wind', 'speed');
      return {
        kp: { value: kp.value, measured: true, t: kp.t, basis: 'SWPC preliminary Kp' },
        phi: { value: 908, measured: false, basis: 'assumed for the test' },
        sep: p.value >= 10 ? { on: true } : null,
        wind: { measured: true, t: w ? w.t : null, basis: 'shapes the magnetopause only' },
      };
    },
    keyOf: (inputs) => ({ kp: inputs.kp.value, phi: inputs.phi.value, sep: inputs.sep }),
    doseNow(inputs) {
      calls.doseNow++;
      const iss = Math.round((0.6 + 0.01 * inputs.kp.value) * 1000) / 1000;
      return {
        places: { iss: { mGy_day: 0.42, mSv_day: iss }, deep: { mGy_day: 0.38, mSv_day: 1.1 } },
        flags: inputs.sep ? ['sep_not_modeled'] : [],
      };
    },
    compact: (doc) => ({
      iss: [doc.places.iss.mGy_day, doc.places.iss.mSv_day],
      deep: [doc.places.deep.mGy_day, doc.places.deep.mSv_day],
    }),
    row: (doc) => [doc.inputs.kp.value, doc.places.iss.mSv_day],
  };
}

/** A repository stand-in holding the physics' files, so rev can be changed by editing one. */
function physicsRoot() {
  const root = tmp('derive-root-');
  fs.mkdirSync(path.join(root, 'model'));
  fs.writeFileSync(path.join(root, 'model', 'a.js'), 'export const a = 1;\n');
  fs.writeFileSync(path.join(root, 'table.json'), '[1,2,3]\n');
  return root;
}

/**
 * The post steps without the history, which has its own tests (history.test.js) and would spend
 * its 30 s on the recorded days here.
 */
const JOB = POST_STEPS.filter((s) => s.id !== 'history');
/** ... and without dose now, for runs that only need the feed documents. */
const WITHOUT_DERIVE = JOB.filter((s) => s.id !== 'derive');

/** Feed documents of one recorded run, as run.mjs hands them to the steps. */
async function recordedDocs() {
  const out = tmp('derive-docs-');
  const up = upstreamDir();
  await run({ out, fixtures: up, now: NOW, steps: WITHOUT_DERIVE });
  const docs = {};
  for (const f of FEEDS) docs[f.id] = readJ(out, `latest/${f.id}.json`);
  fs.rmSync(up, { recursive: true });
  return { out, docs };
}

const withKp = (docs, kp) => ({
  ...docs,
  kp: { ...docs.kp, rows: docs.kp.rows.map((r, i, a) => (i === a.length - 1 ? [r[0], kp] : r)) },
});

const historyRows = (out) => {
  const dir = path.join(out, 'derived', '2026');
  return fs.existsSync(dir)
    ? fs
        .readdirSync(dir)
        .filter((f) => f.endsWith('.ndjson'))
        .sort()
        .flatMap((f) => fs.readFileSync(path.join(dir, f), 'utf8').trim().split('\n').map(JSON.parse))
    : [];
};

test('the dose step is on and runs the repository physics', async () => {
  const step = POST_STEPS.find((s) => s.id === 'derive');
  assert.ok(step, 'post.mjs lists the derive step');
  assert.notEqual(step.enabled, false);
  assert.ok(activeSteps().includes(step));
  const physics = await loadPhysics();
  assert.equal(typeof physics.doseNow, 'function');
  assert.equal(await loadPhysics(), physics, 'built once per process');
});

test('a failing physics fails the step alone, and the summary goes without its entry', async () => {
  const out = tmp('derive-fail-');
  const up = upstreamDir();
  const broken = {
    ...stubPhysics(['services/ingest/derive.mjs']),
    doseNow: () => {
      throw new Error('the model failed');
    },
  };
  const steps = JOB.map((s) =>
    s.id === 'derive' ? { ...s, run: (ctx) => updateDerived(ctx, { physics: broken }) } : s,
  );
  const { summary, status } = await run({ out, fixtures: up, now: NOW, steps });
  assert.equal(status.steps.derive.error, 'the model failed');
  assert.ok(!status.steps.index.error && !status.steps.storms.error);
  assert.ok(Object.values(status.feeds).every((s) => !s.error));
  assert.equal(summary.derived, undefined);
  assert.ok(summary.feeds.protons.newest);
  assert.ok(!fs.existsSync(path.join(out, LATEST)));
  fs.rmSync(out, { recursive: true });
  fs.rmSync(up, { recursive: true });
});

test('enabled with physics, a run publishes derived.json, the summary entry and a history row', async () => {
  const out = tmp('derive-on-');
  const up = upstreamDir();
  const root = physicsRoot();
  const physics = stubPhysics(['model/a.js', 'table.json']);
  const rev = revOf(physics.files, root);
  // post.mjs's entry, switched on and given the stand-in physics; its summary hook is the real one.
  const steps = JOB.map((s) =>
    s.id === 'derive' ? { ...s, run: (ctx) => updateDerived(ctx, { physics, rev }) } : s,
  );
  const { summary, status } = await run({ out, fixtures: up, now: NOW, steps });
  assert.equal(status.steps.derive.error, null);

  const doc = readJ(out, LATEST);
  assert.equal(doc.v, 1);
  assert.equal(doc.t, '2026-11-18T18:21:00Z');
  assert.equal(doc.valid_until, new Date(NOW + VALID_MIN * 60e3).toISOString().replace('.000Z', 'Z'));
  assert.equal(doc.computed, doc.generated);
  assert.deepEqual(doc.model, { rev, revision: status.revision });
  // The recorded Kp fixture's newest interval, 2026-11-18 15:00, Kp 2.67.
  assert.deepEqual(doc.inputs.kp, {
    value: 2.67,
    measured: true,
    t: '2026-11-18T15:00:00Z',
    basis: 'SWPC preliminary Kp',
  });
  assert.equal(doc.places.iss.mSv_day, 0.627);
  assert.deepEqual(doc.history.fields, ['t', 'rev', 'kp', 'iss_mSv']);

  assert.deepEqual(summary.derived, {
    t: doc.t,
    valid_until: doc.valid_until,
    rev,
    iss: [0.42, 0.627],
    deep: [0.38, 1.1],
    flags: [],
  });
  assert.deepEqual(historyRows(out), [[doc.t, rev, 2.67, 0.627]]);
  assert.equal(physics.calls.doseNow, 1);
  for (const d of [out, up, root]) fs.rmSync(d, { recursive: true });
});

test('unchanged inputs re-stamp the result without running the model; a change or an hour adds a row', async () => {
  const { out, docs } = await recordedDocs();
  const root = physicsRoot();
  const physics = stubPhysics(['model/a.js', 'table.json']);
  const rev = revOf(physics.files, root);
  const step = (now, d = docs, r = rev) =>
    updateDerived({ out, now, docs: d, revision: 'abc' }, { physics, rev: r });

  const first = await step(NOW);
  assert.equal(first.hit, false);
  assert.ok(first.row);

  // Five minutes later: new wind, same Kp. The model does not run; the times move.
  const later = NOW + 5 * 60e3;
  const windMoved = {
    ...docs,
    wind: { ...docs.wind, rows: [...docs.wind.rows, ['2026-11-18T18:24:00Z', 420, 5, 1e5]] },
  };
  const second = await step(later, windMoved);
  assert.equal(second.hit, true);
  assert.equal(second.row, null);
  assert.equal(physics.calls.doseNow, 1);
  const doc = readJ(out, LATEST);
  assert.equal(doc.t, '2026-11-18T18:26:00Z');
  assert.equal(doc.computed, '2026-11-18T18:21:00Z');
  assert.equal(doc.inputs.wind.t, '2026-11-18T18:24:00Z', 'display inputs follow the run');
  assert.equal(Date.parse(doc.valid_until), later + VALID_MIN * 60e3);
  assert.equal(historyRows(out).length, 1);

  // An hour after the last row, a heartbeat row, still without the model.
  const beat = await step(NOW + HEARTBEAT_MS);
  assert.equal(beat.hit, true);
  assert.ok(beat.row);
  assert.equal(physics.calls.doseNow, 1);
  assert.equal(historyRows(out).length, 2);

  // A new Kp is a new evaluation and a new row at once.
  const kp = await step(NOW + HEARTBEAT_MS + 5 * 60e3, withKp(docs, 5));
  assert.equal(kp.hit, false);
  assert.deepEqual(kp.row.slice(2), [5, 0.65]);
  assert.equal(physics.calls.doseNow, 2);

  // A changed model file is a new rev: evaluated again, even with the same inputs.
  fs.writeFileSync(path.join(root, 'model', 'a.js'), 'export const a = 2;\n');
  const rev2 = revOf(physics.files, root);
  assert.notEqual(rev2, rev);
  const re = await step(NOW + HEARTBEAT_MS + 10 * 60e3, withKp(docs, 5), rev2);
  assert.equal(re.hit, false);
  assert.equal(re.row[1], rev2);
  assert.equal(physics.calls.doseNow, 3);
  assert.equal(readJ(out, LATEST).model.revision, 'abc');
  fs.rmSync(out, { recursive: true });
  fs.rmSync(root, { recursive: true });
});

test('a failing evaluation keeps the last result, which the summary carries until it expires', async () => {
  const { out, docs } = await recordedDocs();
  const physics = stubPhysics(['services/ingest/derive.mjs']);
  const ctx = (now, d = docs) => ({ out, now, docs: d, revision: 'abc' });
  await updateDerived(ctx(NOW), { physics });
  const before = fs.readFileSync(path.join(out, LATEST), 'utf8');

  physics.doseNow = () => ({ places: { iss: { mSv_day: NaN } }, flags: [] });
  await assert.rejects(updateDerived(ctx(NOW + 5 * 60e3, withKp(docs, 4)), { physics }), /NaN at result/);
  assert.equal(fs.readFileSync(path.join(out, LATEST), 'utf8'), before);

  const entry = POST_STEPS.find((s) => s.id === 'derive').summary;
  assert.ok(entry({ out, now: NOW + 10 * 60e3 }).derived);
  assert.deepEqual(entry({ out, now: NOW + VALID_MIN * 60e3 + 1 }), {});
  assert.equal(derivedEntry(tmp('derive-none-'), NOW), null);
  fs.rmSync(out, { recursive: true });
});

test('physics output is checked before anything is written', async () => {
  const { out, docs } = await recordedDocs();
  const base = stubPhysics(['services/ingest/derive.mjs']);
  const ctx = { out, now: NOW, docs, revision: 'abc' };
  await assert.rejects(updateDerived(ctx, { physics: { ...base, row: undefined } }), /no row\(\)/);
  await assert.rejects(updateDerived(ctx, { physics: { ...base, doseNow: () => ({}) } }), /no places/);
  await assert.rejects(
    updateDerived(ctx, { physics: { ...base, doseNow: () => ({ places: {}, flags: [1] }) } }),
    /list of codes/,
  );
  await assert.rejects(
    updateDerived(ctx, { physics: { ...base, inputsAt: () => ({ phi: { value: Infinity } }) } }),
    /Infinity at inputs.phi.value/,
  );
  await assert.rejects(updateDerived(ctx, { physics: { ...base, row: () => [1] } }), /wrong width/);
  assert.ok(!fs.existsSync(path.join(out, LATEST)));
  assert.ok(!fs.existsSync(path.join(out, STATE)));
  fs.rmSync(out, { recursive: true });
});

test('the physics reads the archive for what the windows do not hold', async () => {
  const { out, docs } = await recordedDocs();
  let seen = null;
  const physics = {
    ...stubPhysics(['services/ingest/derive.mjs']),
    inputsAt(snap, ctx) {
      seen = ctx.archive.rows(
        'protons',
        Date.parse('2026-11-18T17:30:00Z'),
        Date.parse('2026-11-18T17:45:00Z'),
      );
      return { kp: { value: 1 }, phi: { value: 900 }, sep: null };
    },
  };
  await updateDerived({ out, now: NOW, docs, revision: 'abc' }, { physics });
  assert.deepEqual(
    seen.map((r) => r[0]),
    ['2026-11-18T17:30:00Z', '2026-11-18T17:35:00Z', '2026-11-18T17:40:00Z', '2026-11-18T17:45:00Z'],
  );
  fs.rmSync(out, { recursive: true });
});

test('snapshot, memo key and JSON checks', () => {
  const docs = {
    kp: { fields: [{ name: 'kp', unit: '1' }], rows: [['2026-11-18T15:00:00Z', 2.33]], newest: 'x' },
    broken: null,
  };
  assert.deepEqual(snapshotOf(docs, NOW), {
    t: '2026-11-18T18:21:00Z',
    feeds: {
      kp: {
        fields: ['kp'],
        units: ['1'],
        newest: 'x',
        valid_until: null,
        rows: [['2026-11-18T15:00:00Z', 2.33]],
      },
    },
  });
  assert.equal(stable({ b: 1, a: [1, { d: 2, c: 3 }] }), '{"a":[1,{"c":3,"d":2}],"b":1}');
  assert.equal(memoKey('r-1', { a: 1, b: 2 }), memoKey('r-1', { b: 2, a: 1 }));
  assert.notEqual(memoKey('r-1', { a: 1 }), memoKey('r-2', { a: 1 }));
  assert.equal(notJSON({ a: [1, 'x', null, true] }), null);
  assert.match(notJSON({ a: [1, undefined] }, 'v'), /undefined at v.a\[1\]/);
  assert.match(notJSON({ f: () => 1 }, 'v'), /function at v.f/);
});

test('the model revision covers the physics files by content', () => {
  const root = physicsRoot();
  const a = revOf(['model/a.js', 'table.json'], root);
  assert.match(a, /^r-[0-9a-f]{12}$/);
  assert.equal(revOf(['table.json', 'model/a.js', 'table.json'], root), a, 'order and repeats do not matter');
  fs.writeFileSync(path.join(root, 'table.json'), '[1,2,4]\n');
  assert.notEqual(revOf(['model/a.js', 'table.json'], root), a);
  assert.throws(() => revOf(['model/missing.js'], root), /ENOENT/);
  assert.throws(() => revOf([], root), /no files/);
  fs.rmSync(root, { recursive: true });
});

test('the code revision comes from REVISION, else git, else unknown', () => {
  const bare = tmp('derive-rev-');
  assert.equal(revision(bare), 'unknown');
  const deployed = tmp('derive-rev-');
  fs.writeFileSync(path.join(deployed, 'REVISION'), '0123456789ab\nbuilt by the deploy\n');
  assert.equal(revision(deployed), '0123456789ab');
  // Read once: a REVISION written under a running job changes nothing until the next run.
  fs.writeFileSync(path.join(deployed, 'REVISION'), 'ffffffffffff\n');
  assert.equal(revision(deployed), '0123456789ab');
  for (const d of [bare, deployed]) fs.rmSync(d, { recursive: true });
  assert.match(revision(), /^[0-9a-f]{12}(\+local)?$|^unknown$/);
});
