import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SCALES, S_SCALE, R_SCALE, G_SCALE, XRAY_CLASSES, levelOf, levelInfo } from '../swpc-scales.js';

test('each scale is tied to one channel and unit, with five ascending levels', () => {
  assert.deepEqual(
    Object.values(SCALES).map((s) => [s.scale, s.channel, s.unit]),
    [
      ['S', 'ge10', 'pfu'],
      ['R', 'long', 'W m-2'],
      ['G', 'kp', 'Kp'],
    ],
  );
  for (const s of Object.values(SCALES)) {
    assert.deepEqual(
      s.levels.map((l) => l.level),
      [1, 2, 3, 4, 5],
    );
    for (let i = 1; i < s.levels.length; i++) assert.ok(s.levels[i].min > s.levels[i - 1].min);
    assert.ok(Object.isFrozen(s) && Object.isFrozen(s.levels));
  }
});

test('S follows the >=10 MeV flux in decades from 10 pfu', () => {
  assert.deepEqual(
    S_SCALE.levels.map((l) => l.min),
    [10, 1e2, 1e3, 1e4, 1e5],
  );
  assert.equal(levelOf('S', 9.99), 0);
  assert.equal(levelOf('S', 10), 1);
  assert.equal(levelOf('S', 41), 1);
  assert.equal(levelOf('S', 29500), 4);
  assert.equal(levelOf('S', 1e6), 5);
});

test('R follows the 0.1 to 0.8 nm flux: M1, M5, X1, X10, X20', () => {
  assert.deepEqual(
    R_SCALE.levels.map((l) => [l.min, l.class]),
    [
      [1e-5, 'M1'],
      [5e-5, 'M5'],
      [1e-4, 'X1'],
      [1e-3, 'X10'],
      [2e-3, 'X20'],
    ],
  );
  assert.equal(levelOf('R', 9.9e-6), 0);
  assert.equal(levelOf('R', 5.1e-5), 2);
  assert.equal(levelOf('R', 2.8e-3), 5);
});

test('G reads Kp in thirds: 5- is G1, 9- stays G4, 9 is G5', () => {
  const cases = [
    [4.33, 0],
    [4.67, 1],
    [5, 1],
    [5.33, 1],
    [5.67, 2],
    [6.67, 3],
    [7.67, 4],
    [8.33, 4],
    [8.67, 4],
    [9, 5],
  ];
  for (const [kp, g] of cases) assert.equal(levelOf(G_SCALE, kp), g, `Kp ${kp}`);
  assert.deepEqual(
    G_SCALE.levels.map((l) => l.kp),
    [5, 6, 7, 8, 9],
  );
});

test('missing values have no level; unknown scales throw', () => {
  assert.equal(levelOf('S', null), null);
  assert.equal(levelOf('G', NaN), null);
  assert.throws(() => levelOf('X', 1));
  assert.equal(levelInfo('G', 2).word, 'moderate');
  assert.equal(levelInfo('G', 0), null);
});

test('X-ray classes are decades from A at 1e-8 W m-2', () => {
  assert.deepEqual(
    XRAY_CLASSES.map((c) => [c.letter, c.min]),
    [
      ['A', 1e-8],
      ['B', 1e-7],
      ['C', 1e-6],
      ['M', 1e-5],
      ['X', 1e-4],
    ],
  );
});
