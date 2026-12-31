import assert from 'node:assert/strict';
import test from 'node:test';
import { lessons } from '../src/guide/index.js';
import { spectrum, spectrumReading } from '../src/guide/radiation.js';
import { waterReading } from '../src/guide/water.js';
import { energyBudget } from '../src/guide/energy.js';
import { electronRestKeV } from '../src/photon.js';

test('pair production splits the photon budget between two rest energies and all kinetic energy', () => {
  const lesson = lessons.find((item) => item.id === 'interactions');
  const { incoming, portions } = energyBudget('interactions', 2);
  assert.equal(incoming, 2000);
  assert.equal(portions[0][1], 2 * electronRestKeV);
  assert.equal(portions[1][1], incoming - 2 * electronRestKeV);
  assert.match(lesson.reading(0.85, 2), /E₀ = mc².*511 keV.*Rest energy 1022 keV.*Kinetic energy 978 keV/);
  assert.doesNotMatch(lesson.reading(0.85, 1), /rest energy/i);
});

test('lesson links are unique and every comparison has a caption and references', () => {
  assert.equal(new Set(lessons.map((l) => l.id)).size, lessons.length);
  for (const l of lessons) {
    assert.match(l.id, /^[a-z0-9-]+$/);
    assert.ok(l.title && l.body && l.detail && l.refs.length);
    for (const [name, url] of l.refs) assert.ok(name && new URL(url).protocol === 'https:');
    assert.equal(l.caption.length, l.variants.length, l.id);
    assert.ok(l.caption.every(Boolean));
  }
});
test('spectrum examples preserve photon energy times wavelength', () => {
  for (const i of spectrum.variants.keys()) {
    const { energyEv, wavelengthNm } = spectrumReading(spectrum.position(i));
    assert.ok(Math.abs(energyEv * wavelengthNm - 1239.841984) < 0.001);
  }
  assert.equal(spectrumReading(0).energyEv, 1e-12);
  assert.equal(spectrumReading(1).energyEv, 1e12);
  assert.equal(spectrumReading(0).value, '1 peV');
  assert.equal(spectrumReading(1).value, '1 TeV');
  for (const i of spectrum.variants.keys()) {
    const row = spectrumReading(spectrum.position(i));
    assert.equal(row.index, i);
    assert.ok(row.frequency && row.example);
    assert.match(row.frequency, /Hz$/);
  }
});
test('the water slider samples seven matched energies without extrapolation', () => {
  for (const [i, e] of [10, 20, 50, 100, 200, 500, 1000].entries()) {
    const row = waterReading(i / 6);
    assert.equal(row.energyMeVPerNucleon, e);
    assert.ok(row.iron > row.alpha && row.alpha > row.proton && row.proton > 0);
  }
  assert.ok(Math.abs(waterReading(0.5).proton - 0.725) < 0.001);
});

test('every photon budget accounts for the full incoming energy', () => {
  for (const id of ['ionization', 'ultraviolet', 'interactions']) {
    const lesson = lessons.find((l) => l.id === id);
    for (const v of lesson.variants.keys()) {
      const { incoming, unit, portions } = energyBudget(id, v);
      assert.equal(unit, id === 'interactions' ? 'keV' : 'eV');
      assert.ok(portions.every(([, value]) => value > 0));
      assert.ok(Math.abs(portions.reduce((sum, [, value]) => sum + value, 0) - incoming) < 1e-9);
      assert.ok(lesson.describe(v).includes(unit));
    }
  }
  assert.equal(energyBudget('ultraviolet', 0).portions[0][0], 'Excitation');
  assert.ok(Math.abs(energyBudget('ionization', 0).portions[1][1] - 0.4) < 1e-10);
  assert.deepEqual(energyBudget('ionization', 2).portions, [['Photon passes', 3]]);
  assert.ok(Math.abs(energyBudget('interactions', 1).portions[0][1] - 997.35) < 0.005);
  assert.throws(() => energyBudget('atom', 0), RangeError);
});

test('scrub cues resolve to the final explanation for every lesson poster', () => {
  for (const item of lessons.filter((l) => l.before)) {
    for (const v of item.variants.keys()) {
      if (item.id === 'atom' && v === 2) assert.equal(item.before(0.76, v), atomStage(0.76).caption);
      else assert.ok(!item.before(0.76, v), item.id);
      assert.ok(!item.before(1, v), item.id);
    }
  }
});

import { tasks, composition, chargeFor, retryHint } from '../src/guide/investigate.js';
test('each challenge has a selectable answer and an explanation', () => {
  assert.deepEqual(Object.keys(tasks).sort(), lessons.map((l) => l.id).sort());
  for (const lesson of lessons) {
    const [prompt, k, why] = tasks[lesson.id];
    assert.ok(prompt && lesson.variants[k] && why, lesson.id);
    for (const i of lesson.variants.keys()) {
      const hint = retryHint(lesson.id, i);
      if (i === k) assert.equal(hint, null, lesson.id);
      else assert.ok(hint && hint !== why, lesson.id);
    }
  }
});
test('helium retains both protons and neutrons when electrons escape', () => {
  for (const [v, q] of [1, 2, 0].entries()) {
    assert.equal(chargeFor('ion', v), q);
    assert.deepEqual(composition('ion', v), { proton: 2, neutron: 2, electron: 2 - q });
    assert.deepEqual(composition('atom', v), { proton: 2, neutron: 2, electron: 2 });
  }
});

import { cloudCount, ionCharge } from '../src/guide/helium.js';
test('ionization and recombination follow the charge changes in both playback directions', () => {
  for (const [v, charges] of [
    [0, [0, 1, 1, 1, 1]],
    [1, [0, 1, 1, 2, 2]],
    [2, [2, 1, 1, 0, 0]],
  ]) {
    const times = [0, 0.36, 0.5, 0.64, 1];
    assert.deepEqual(
      times.map((t) => ionCharge(t, v)),
      charges,
    );
    assert.deepEqual(
      times.reverse().map((t) => ionCharge(t, v)),
      charges.reverse(),
    );
    assert.equal(ionCharge(1, v), chargeFor('ion', v));
  }
});
test('cloud samples accumulate without adding electrons', () => {
  assert.equal(cloudCount(0), 0);
  assert.equal(cloudCount(1), 6000);
  for (let i = 1; i <= 100; i++) assert.ok(cloudCount(i / 100) >= cloudCount((i - 1) / 100));
  assert.equal(composition('atom', 2).electron, 2);
});

import { atomDuration, atomStage } from '../src/guide/timeline.js';
test('Atom tour separates the nuclear merge from electron sampling', () => {
  assert.equal(lessons.find((l) => l.id === 'atom').duration, atomDuration);
  assert.match(atomStage(0.1, { a: 1, z: 1 }).caption, /one proton/i);
  assert.equal(atomStage(0).merge, 0);
  assert.equal(atomStage(0.35).merge, 1);
  assert.equal(atomStage(0.35).reveal, 0);
  assert.equal(atomStage(0.62).reveal, 1);
  assert.equal(atomStage(0.62).count, 0);
  assert.equal(atomStage(0.9).dissolve, 1);
  assert.equal(atomStage(1).count, 6000);
});

test('every lesson opens with a question and closes on its place in space', async () => {
  const { course, promises } = await import('../src/guide/course.js');
  const { chapters } = await import('../src/guide/index.js');
  assert.deepEqual(Object.keys(course).sort(), lessons.map((l) => l.id).sort());
  for (const [id, { ask, space, refs }] of Object.entries(course)) {
    assert.ok(
      refs.length && refs.every(([label, url]) => label.includes(' · ') && url.startsWith('https://')),
      id,
    );
    assert.ok(ask.includes('?'), id + ' asks a question');
    assert.ok(ask.length <= 72 && space.length <= 80, id + ' fits two lines on a phone');
    assert.match(space, /\.$/);
  }
  assert.equal(promises.length, chapters.length);
});

test('photons are introduced before any lesson measures photon energy', () => {
  const at = (id) => lessons.findIndex((l) => l.id === id);
  assert.equal(lessons[0].id, 'atom');
  assert.ok(at('photon') < at('spectrum') && at('spectrum') < at('ionization'));
  assert.ok(at('ultraviolet') < at('ionization') && at('ionization') < at('xray-gamma'));
  assert.equal(lessons.at(-1).id, 'sun');
});

test('progress survives a reload, ignores damaged data and works without storage', async () => {
  const { progress, stageOf } = await import('../src/guide/course.js');
  const memory = new Map();
  const storage = { getItem: (k) => memory.get(k) ?? null, setItem: (k, v) => memory.set(k, v) };
  const first = progress(storage);
  assert.equal(first.started(), false);
  first.visit('ion');
  assert.equal(first.see('ion', 0), true);
  assert.equal(first.see('ion', 0), false);
  first.see('ion', [1, 2]);
  assert.equal(first.solve('ion'), true);
  assert.equal(first.solve('ion'), false);
  const again = progress(storage);
  assert.equal(again.last(), 'ion');
  assert.deepEqual([...again.seen('ion')], [0, 1, 2]);
  assert.ok(again.solved.has('ion'));
  memory.set('rs-primer-1', '{"solved":["nonsense","atom"],"seen":{"atom":"x"},"last":7}');
  const damaged = progress(storage);
  assert.deepEqual([...damaged.solved], ['atom']);
  assert.equal(damaged.last(), null);
  memory.set('rs-primer-1', 'not json');
  assert.equal(progress(storage).solved.size, 0);
  const refusing = progress({
    getItem() {
      throw new Error('blocked');
    },
    setItem() {
      throw new Error('blocked');
    },
  });
  assert.equal(refusing.solve('atom'), true);
  assert.equal(progress(null).see('atom', 1), true);

  const lesson = { variants: ['a', 'b', 'c'] };
  assert.deepEqual(stageOf(lesson, new Set([0]), false), { stage: 'explore', next: 1 });
  assert.deepEqual(stageOf(lesson, new Set([0, 1, 2]), false), { stage: 'check', next: -1 });
  assert.deepEqual(stageOf(lesson, new Set(), true), { stage: 'done', next: -1 });
});

test('Continue opens the lesson left off at, or the next one with an unsolved quiz', async () => {
  const { resumeAt } = await import('../src/guide/course.js');
  const ids = ['a', 'b', 'c', 'd'];
  assert.equal(resumeAt(ids, null, new Set()), 0);
  assert.equal(resumeAt(ids, 'c', new Set(['a'])), 2);
  assert.equal(resumeAt(ids, 'b', new Set(['a', 'b'])), 2);
  assert.equal(resumeAt(ids, 'd', new Set(['a', 'd'])), 1);
  assert.equal(resumeAt(ids, 'c', new Set(ids)), 2);
});

test('the tour shows the nucleus, then the shells, then the cloud', async () => {
  const { tourStep } = await import('../src/guide/timeline.js');
  const steps = [];
  for (let i = 0; i <= 100; i++) if (steps.at(-1) !== tourStep(i / 100)) steps.push(tourStep(i / 100));
  assert.deepEqual(steps, [1, 0, 2]);
  assert.match(atomStage(0).caption, /nucleus/i);
});

test('the quiz box has one state for each point in a quiz', async () => {
  const { quizState } = await import('../src/guide/quiz.js');
  const at = (testing, answered, correct, solved) => quizState({ testing, answered, correct, solved });
  assert.equal(at(false, false, false, false), 'closed');
  assert.equal(at(true, false, false, false), 'open');
  assert.equal(at(true, true, false, false), 'wrong');
  assert.equal(at(true, true, true, true), 'right');
  assert.equal(at(false, false, false, true), 'solved');
  // A solved quiz can be taken again, and a wrong answer then still says so.
  assert.equal(at(true, false, false, true), 'open');
  assert.equal(at(true, true, false, true), 'wrong');
});

test('the way on says Skip until the quiz is solved', async () => {
  const { forward, stepName, answerName } = await import('../src/guide/quiz.js');
  assert.equal(forward(lessons[1], false), 'Skip to Ions');
  assert.equal(forward(lessons[1], true), 'Next: Ions');
  assert.equal(forward(undefined, false), 'Skip to the end');
  assert.equal(forward(undefined, true), 'Finish');
  assert.deepEqual([0, 6].map(stepName).map(String), ['1', '7']);
  assert.deepEqual([0, 1, 2].map(answerName), ['A', 'B', 'C']);
});

test('text is split into plain words and units that explain themselves', async () => {
  const { pieces } = await import('../src/guide/words.js');
  assert.deepEqual(pieces('Near 25 eV, evenly.'), [['Near 25 '], ['eV', 'ev'], [', evenly.']]);
  for (const l of lessons)
    for (const text of [l.body, ...l.caption]) {
      assert.equal(
        pieces(text)
          .map(([part]) => part)
          .join(''),
        text,
        l.id,
      );
    }
});
