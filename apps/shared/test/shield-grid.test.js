import { test } from 'node:test';
import assert from 'node:assert/strict';
import SHIELD from '../../../data/shield_data.json' with { type: 'json' };
import { SHIELD_THICKNESSES, mmAl, shellLabel } from '../shield-grid.js';
import { mmAl as modelMmAl } from '../../../model/index.js';

test('the wall menu lists exactly the shells of the shielding table', () => {
  assert.deepEqual([...SHIELD_THICKNESSES], SHIELD.thicknesses);
  assert.ok(Object.isFrozen(SHIELD_THICKNESSES));
});

test('labels give the aluminum thickness as the model does', () => {
  for (const t of SHIELD_THICKNESSES) assert.equal(mmAl(t), modelMmAl(t));
  assert.equal(shellLabel(10), '10 g/cm² Al (37 mm)');
});
