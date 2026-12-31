/** Where a popover goes: beside its button, inside the window, and clear of an open drawer. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { placePop } from '../src/now/pop.js';

const button = { left: 1175, right: 1223, top: 15, bottom: 63, width: 48 };
const win = { W: 1440, H: 810 };
const opts = { side: 'bottom', align: 'end' };

test('Share opens left of an open Dose drawer and never over it', () => {
  const drawer = { left: 1050, right: 1430 };
  assert.equal(placePop(button, { w: 360, h: 295 }, win, opts).x, 863, 'no drawer: under its button');
  const { x } = placePop(button, { w: 360, h: 295 }, win, { ...opts, beside: drawer });
  assert.equal(x + 360, drawer.left - 8);
});

test('without room beside the drawer the popover stays by its button, inside the window', () => {
  const { x } = placePop(button, { w: 360, h: 295 }, win, { ...opts, beside: { left: 300 } });
  assert.equal(x, 863);
});
