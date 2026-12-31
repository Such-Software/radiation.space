/**
 * Saving and resuming a flight (save.js): a resumed flight takes the same doses, to the last digit,
 * as one never interrupted, from every place it can be saved; and a damaged, old or foreign save is
 * answered with null, never an error.
 */
import './data-load.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { DAY_MS } from '../src/data.js';
import { planMission } from '../src/sim/plan.js';
import { Run, autoplay } from '../src/sim/run.js';
import { hash } from '../src/sim/storms.js';
import { bestPanels } from '../src/sim/dose.js';
import { setting } from '../src/settings.js';
import { Cabin } from '../src/game/cabin.js';
import { inShelter } from '../src/game/ship.js';
import { SAVE_DAYS, SAVE_VERSION, dataId, readSave, restoreFlight, writeSave } from '../src/save.js';

const NOW = Date.UTC(2026, 11, 31);
const DATA = 'mission-data-abc123';
const STEP = 1 / 120;
const PLANS = {
  'past, stormy': { mode: 'w', win: 2003, tr: 'eco', wall: 10 },
  'past, thick wall': { mode: 'w', win: 2001, tr: 'fast', wall: 30 },
  'past, quiet': { mode: 'w', win: 1996, tr: 'std', wall: 3 },
  daily: { mode: 'd', seed: '20261231', now: NOW },
  'next window': { mode: 'n', tr: 'fast', wall: 60, now: NOW },
  'today, in a storm': {
    mode: 'n',
    tr: 'eco',
    wall: 20,
    now: NOW,
    liveFresh: true,
    live: { feeds: { scales: { S: 2 }, protons: { ge10: 300 } } },
  },
};
const plans = Object.entries(PLANS).map(([name, c]) => [name, planMission(c)]);
const throughJson = (x) => JSON.parse(JSON.stringify(x));
const placePanels = (st, run) =>
  bestPanels(st, run.plan.wall, run.plan.shelter, run.plan.panels).map((n) => Math.max(0, n));

/** What a flight ends with: everything the result is made from. */
const ending = (run) => ({
  t: run.t,
  persons: run.persons,
  crew: run.crewDose(),
  episodes: run.episodes,
  checks: run.checks,
  samples: run.samples,
});
const game = (run) => ({
  tcms: Array.from({ length: run.tcmIdx }, (_, i) => ({ n: i + 1, miss: 0.4, used: 9, x: 0.3, y: 0.2 })),
  fuel: setting('tcm').fuelStart,
  entryErr: 0,
  firstStorm: true,
  firstFull: true,
  debrief: 0,
});

/** One step of the cabin and the run, as game.js takes it with Assist flying. */
function step(run, cabin) {
  cabin.update(STEP, cabin.assist(), { assisting: true });
  const ff = cabin.storm && inShelter(cabin.me) && cabin.ready(true);
  const ev = run.step(STEP, { locs: cabin.locs(), ff });
  for (const e of ev) {
    if (e.type === 'alert') cabin.alert(e.st);
    if (e.type === 'clear') cabin.clear();
    if (e.type === 'tcm') run.resume();
  }
  return ev;
}
function fly(run, cabin, each, at = 'the flight') {
  for (let k = 0; k < 120 * 900 && !run.done; k++) {
    const ev = step(run, cabin);
    each?.(ev, k);
  }
  assert.ok(run.done, `${at} arrives`);
}
const launch = (plan) => {
  const run = new Run(plan);
  return { run, cabin: new Cabin(plan, run, { seed: 5 }) };
};
const saveOf = (plan, run, cabin) => writeSave({ data: DATA, now: NOW, plan, run, cabin, game: game(run) });
const read = (text, now = NOW, data = DATA) => readSave(text, { data, now });

test('save: every kind of plan survives JSON', () => {
  for (const [name, plan] of plans) assert.deepEqual(throughJson(plan), plan, name);
});

test('save: the run goes on from any five days as an unbroken autoplay', () => {
  for (const [name, plan] of plans) {
    const saves = [];
    let day = -1;
    const each = (run) => {
      if (!run.resting || Math.floor(run.day / 5) === day / 5) return;
      day = Math.floor(run.day / 5) * 5;
      saves.push(JSON.stringify({ day, snap: run.snapshot() }));
    };
    const whole = ending(autoplay(plan, { placePanels, each }).run);
    assert.ok(saves.length > plan.days / 8, `${name}: ${saves.length} saves`);
    for (const s of saves) {
      const { day, snap } = JSON.parse(s);
      const run = Run.restore(throughJson(plan), snap);
      assert.deepEqual(ending(autoplay(run.plan, { placePanels, run }).run), whole, `${name}, day ${day}`);
    }
  }
});

/*
 * Flying every save to the end would take minutes. Each is flown to the next checkpoint instead,
 * where it must equal the unbroken flight's own save there, the last one to arrival: by induction
 * every one ends the same. The middle one is flown to the end as well.
 */
test('save: a flight with its cabin goes on from every checkpoint to the same doses', () => {
  for (const [name, plan] of plans) {
    const { run, cabin } = launch(plan);
    const saves = [{ at: 'launch', k: -1, text: saveOf(plan, run, cabin) }];
    let five = 0;
    let clearK = -Infinity;
    let last = 0;
    fly(run, cabin, (ev, k) => {
      last = k;
      const clear = ev.some((e) => e.type === 'clear');
      if (clear) clearK = k;
      const why = clear
        ? 'all clear'
        : ev.some((e) => e.type === 'tcm')
          ? 'course correction'
          : Math.floor(run.day / 5) > five
            ? 'five days'
            : [40, 120, 200].includes(k - clearK) && 'paused after a storm'; // the crew still under way
      if (!why || !run.resting) return;
      five = Math.floor(run.day / 5);
      saves.push({ at: `${why}, day ${run.day.toFixed(2)}`, k, text: saveOf(plan, run, cabin) });
    });
    const end = (r, c) => ({ ...ending(r), science: c.science, tasks: c.tasksDone });
    const whole = end(run, cabin);
    assert.ok(saves.length > plan.days / 8, `${name}: ${saves.length} checkpoints`);
    if (run.episodes.length) assert.ok(saves.some((s) => s.at.startsWith('all clear')));
    assert.ok(saves.some((s) => s.at.startsWith('course correction')));
    saves.forEach(({ at, k, text }, i) => {
      const save = read(text);
      assert.ok(save, `${name}, ${at}: the save opens`);
      const back = restoreFlight(save);
      assert.equal(back.run.crewDose().mSv, save.crew);
      const next = saves[i + 1];
      for (let j = k; j < (next?.k ?? last); j++) step(back.run, back.cabin);
      if (next) assert.equal(saveOf(plan, back.run, back.cabin), next.text, `${name}, ${at}`);
      else assert.deepEqual(end(back.run, back.cabin), whole, `${name}, ${at}`);
      if (i !== saves.length >> 1) return;
      const far = restoreFlight(read(text));
      fly(far.run, far.cabin, null, `${name}, ${at}`);
      assert.deepEqual(end(far.run, far.cabin), whole, `${name}, ${at}, to the end`);
    });
  }
});

test('save: only while nothing is under way', () => {
  const plan = plans[0][1];
  const { run, cabin } = launch(plan);
  let refused = 0;
  fly(run, cabin, () => {
    if (run.resting || refused > 50) return;
    assert.throws(() => run.snapshot(), /nothing is under way/);
    refused++;
  });
  assert.ok(refused > 0);
  assert.throws(() => run.snapshot(), /nothing is under way/, 'nor after arrival');
});

test('save: another version, another table or an old save is not offered', () => {
  const plan = plans[0][1];
  const { run, cabin } = launch(plan);
  const text = saveOf(plan, run, cabin);
  assert.equal(read(text).day, 0);
  assert.equal(read(text).days, plan.days);
  assert.equal(read(text, NOW, 'mission-data-other'), null);
  assert.ok(read(text, NOW + (SAVE_DAYS - 1) * DAY_MS));
  assert.equal(read(text, NOW + SAVE_DAYS * DAY_MS), null);
  const save = JSON.parse(text);
  for (const v of [0, SAVE_VERSION + 1, String(SAVE_VERSION), null])
    assert.equal(read(JSON.stringify({ ...save, v })), null, `v ${v}`);
  for (const savedAt of [undefined, null, 'x'])
    assert.equal(read(JSON.stringify({ ...save, savedAt })), null);
});

test('save: a damaged save is null, never an error', () => {
  const plan = plans[0][1];
  const { run, cabin } = launch(plan);
  const text = saveOf(plan, run, cabin);
  for (const bad of [null, undefined, '', '{', 'null', '1', '[]', '{}', '"x"', `{"v":${SAVE_VERSION}}`])
    assert.equal(read(bad), null, String(bad));
  // cut short anywhere, or one character changed anywhere
  for (let i = 0; i < text.length; i += Math.ceil(text.length / 150)) {
    assert.equal(read(text.slice(0, i)), null, `cut at ${i}`);
    const c = text[i] === '7' ? '8' : '7';
    const changed = read(text.slice(0, i) + c + text.slice(i + 1));
    // only the time of saving is outside the checksum
    if (changed) assert.ok(i > text.indexOf('savedAt') && i < text.indexOf('"sum"'), `changed at ${i}`);
  }
  // whole and signed, but with a part missing or of the wrong kind
  const signed = (body) => JSON.stringify({ ...JSON.parse(text), body, sum: hash(JSON.stringify(body)) });
  const body = JSON.parse(text).body;
  assert.ok(read(signed(body)), 'signed again, it opens');
  const parts = [
    ...Object.keys(body).map((k) => [k]),
    ...['run', 'cabin', 'game'].flatMap((k) => Object.keys(body[k]).map((x) => [k, x])),
    ...['storms', 'shelter', 'alerts', 'tcms', 'conic', 'depMs', 'arrMs', 'days', 'wall', 'vinfArr'].map(
      (x) => ['plan', x],
    ),
  ];
  const hints = new Set(['firstStorm', 'firstFull']); // a missing hint flag only repeats a hint
  for (const path of parts) {
    if (hints.has(path.at(-1))) continue;
    for (const value of [undefined, null, 'x']) {
      const b = throughJson(body);
      const at = path.length > 1 ? b[path[0]] : b;
      at[path.at(-1)] = value;
      assert.equal(read(signed(b)), null, `${path.join('.')} = ${value}`);
    }
  }
});

test('save: the table is named by its file, or by its text in the one-file copy', () => {
  const doc = (el) => ({ getElementById: (id) => (id === 'mission-data' ? el : null) });
  assert.equal(
    dataId(doc({ tagName: 'LINK', href: 'https://radiation.space/assets/mission-data-abc.json' })),
    'mission-data-abc',
  );
  const a = dataId(doc({ tagName: 'SCRIPT', textContent: '{"a":1}' }));
  const b = dataId(doc({ tagName: 'SCRIPT', textContent: '{"a":2}' }));
  assert.match(a, /^inline-[0-9a-f]+$/);
  assert.notEqual(a, b);
});
