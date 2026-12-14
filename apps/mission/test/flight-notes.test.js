import './data-load.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { WALLS } from '../src/data.js';
import { planMission } from '../src/sim/plan.js';
import { Run } from '../src/sim/run.js';
import { cruiseDose, comparison, wallNote, flightNotes } from '../src/ui/flight-notes.js';

const fly = (changes = {}) => planMission({ mode: 'w', win: 2003, tr: 'eco', wall: 10, ...changes });

test('the last change is explained beside the right choice without reading future storms', () => {
  const base = fly();
  assert.equal(comparison(base, base, cruiseDose(base)), null);
  for (const [row, choice] of [
    ['window', { win: 1996 }],
    ['transit', { tr: 'fast' }],
    ['wall', { wall: 20 }],
  ]) {
    const plan = fly(choice);
    const before = comparison(plan, base, cruiseDose(plan));
    assert.equal(before.row, row);
    assert.match(before.text, /cosmic rays/);
    assert.deepEqual(
      comparison({ ...plan, storms: [] }, { ...base, storms: [] }, cruiseDose({ ...plan, storms: [] })),
      before,
    );
  }
});

test('the heaviest aluminum wall can raise the modeled cosmic-ray dose', () => {
  const walls = WALLS.map((wall) => ({ wall, dose: cruiseDose(fly({ wall })) }));
  const heavy = fly({ wall: 60 }),
    middle = fly({ wall: 30 });
  assert.match(comparison(heavy, middle, cruiseDose(heavy)).text, /more from cosmic rays/);
  assert.match(wallNote(walls, 60), /neutrons and fragments/);
  assert.match(wallNote(walls, 30), /Lowest cosmic-ray dose/);
  assert.doesNotMatch(
    wallNote(
      [
        { wall: 30, dose: 120 },
        { wall: 60, dose: 100 },
      ],
      60,
    ),
    /more dose/,
  );
});

test('the paused bar explains the crew member with highest cumulative dose, then reacts to placed panels', () => {
  const run = new Run(fly());
  run.persons[1].gcr = 6;
  run.persons[2].storm = 4;
  assert.match(flightNotes(run, 'hab'), /Ana/);
  assert.match(flightNotes(run, 'shelter'), /in the shelter/);
  assert.doesNotMatch(flightNotes(run, 'hab'), /Water panels placed/);
  const incident = run.storms[0];
  run.t = incident.st.onsetMs;
  incident.phase = 2;
  const initial = flightNotes(run, 'shelter');
  assert.match(initial, /Water panels placed · 0/);
  run.panels[0] = 1;
  assert.match(flightNotes(run, 'shelter'), /Water panels placed · 1/);
});
