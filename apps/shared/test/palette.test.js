/**
 * The shared component palette: every component the spectrum explorer draws has a color and a
 * dash, every color reads on the card surface, and the colors are the 3D view's where the 3D view
 * shows the same population (until layers.js imports this module itself).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { COMPONENTS, TOTAL, LAYER_OF, LEVEL, colorOf, dashOf, levelColor } from '../palette.js';
import { ROWS } from '../../viz3d/src/layers.js';

// The component ids the model returns (model/src) and the spectrum explorer lists in its COMP table.
const EXPLORER_IDS = [
  'gcr',
  'acr',
  'sep',
  'trapped',
  'albedo',
  'secondary',
  'moon',
  'moon_sep',
  'cxb',
  'solar',
  'flare',
  'solar_wind',
  'geo_plasma',
  'jovian',
  'solar_n',
  'trapped_acr',
  'flare_hxr',
  'flare_lines',
];

const DASHES = ['solid', 'dash', 'dot', 'dashdot'];
const SURFACE = '#0e1015';

/** WCAG 2.2 contrast ratio of two #rrggbb colors. */
function contrast(a, b) {
  const lum = (hex) => {
    const c = [1, 3, 5]
      .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
      .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  };
  const [hi, lo] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (hi + 0.05) / (lo + 0.05);
}

test('every explorer component has a color and a dash', () => {
  for (const id of EXPLORER_IDS) {
    assert.ok(COMPONENTS[id], `${id} is in the palette`);
    assert.match(COMPONENTS[id].color, /^#[0-9a-f]{6}$/, `${id} color`);
    assert.ok(DASHES.includes(COMPONENTS[id].dash), `${id} dash`);
    assert.equal(colorOf(id), COMPONENTS[id].color);
    assert.equal(dashOf(id), COMPONENTS[id].dash);
  }
  assert.deepEqual(Object.keys(COMPONENTS).sort(), [...EXPLORER_IDS].sort(), 'no extra ids');
  assert.equal(colorOf('total'), TOTAL.color);
});

test('components that share a color differ in dash', () => {
  const seen = new Map();
  for (const [id, c] of Object.entries(COMPONENTS)) {
    const key = c.color + c.dash;
    assert.ok(!seen.has(key), `${id} and ${seen.get(key)} share color and dash`);
    seen.set(key, id);
  }
});

test('component colors are 4.5:1 or better on the card surface, level colors 3:1 (graphics)', () => {
  for (const [id, c] of Object.entries({ ...COMPONENTS, total: TOTAL }))
    assert.ok(
      contrast(c.color, SURFACE) >= 4.5,
      `${id} ${c.color}: ${contrast(c.color, SURFACE).toFixed(2)}`,
    );
  for (const [i, c] of LEVEL.entries())
    assert.ok(contrast(c, SURFACE) >= 3, `level ${i} ${c}: ${contrast(c, SURFACE).toFixed(2)}`);
});

test('the colors are the 3D layers colors for the same population', () => {
  const layer = Object.fromEntries(ROWS.filter((r) => r.id).map((r) => [r.id, r.color]));
  for (const [id, row] of Object.entries(LAYER_OF)) {
    assert.ok(layer[row], `layer ${row} exists`);
    assert.equal(COMPONENTS[id].color, layer[row].toLowerCase(), `${id} matches layer ${row}`);
  }
});

test('level colors run 0 to 5 and clamp', () => {
  assert.equal(LEVEL.length, 6);
  assert.equal(levelColor(0), LEVEL[0]);
  assert.equal(levelColor(5), LEVEL[5]);
  assert.equal(levelColor(9), LEVEL[5]);
  assert.equal(levelColor(-1), LEVEL[0]);
  assert.equal(levelColor(NaN), LEVEL[0]);
});
