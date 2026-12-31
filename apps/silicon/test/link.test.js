import assert from 'node:assert/strict';
import test from 'node:test';
import glossary from '../../shared/terms/glossary.json' with { type: 'json' };
import { inputs, modes } from '../src/models.js';
import { defaultT, readLink, writeLink } from '../src/link.js';
import { split, termId } from '../src/units.js';

test('the opening view is the bare address, in and out', () => {
  assert.deepEqual(readLink(''), { mode: 'sweep', p: { thicknessUm: 300 }, u: 0, film: false });
  assert.equal(writeLink(readLink('')), '');
  assert.equal(writeLink(readLink('?mode=beam')), '?mode=beam');
});

test('links that name every value, as the page used to write them, open the same', () => {
  const view = readLink('?mode=beam&energyKeV=50&thicknessUm=300&t=0.4000');
  assert.deepEqual(view, { mode: 'beam', p: { energyKeV: 50, thicknessUm: 300 }, u: 0.4, film: false });
  assert.equal(writeLink(view), '?mode=beam&energyKeV=50&t=0.4000');
  assert.equal(readLink('?film&mode=pulse').film, true);
  assert.equal(readLink('?mode=pulse').u, 1);
});

test('damaged values are ignored or held in range', () => {
  assert.equal(readLink('?mode=toString').mode, 'sweep');
  assert.equal(readLink('?t=9').u, 1);
  assert.equal(readLink('?mode=beam&t=x').u, 0);
  assert.deepEqual(readLink('?mode=beam&energyKeV=35').p, inputs('beam', new URLSearchParams()));
});

test('every control of every experiment survives the address', () => {
  for (const [mode, { controls }] of Object.entries(modes))
    for (const u of [0, 0.25, 0.4321, 1, defaultT(mode)])
      for (const end of [0, 1]) {
        const p = Object.fromEntries(
          Object.entries(controls).map(([k, [, , , min, max]]) => [
            k,
            Array.isArray(min) ? min.at(-end) : end ? max : min,
          ]),
        );
        const link = writeLink({ mode, p, u });
        assert.deepEqual(readLink(link), { mode, p, u, film: false }, link);
      }
});

test('units are split from their numbers and are in the glossary', () => {
  assert.deepEqual(split('12.4 µm'), ['12.4 ', 'µm', '']);
  assert.deepEqual(split('Geant4 at 10 keV'), ['', 'Geant4', ' at 10 ', 'keV', '']);
  assert.deepEqual(split('45.5%'), ['45.5%']);
  for (const w of ['eV', 'keV', 'MeV', 'µm', 'nm', 'ns', 'Geant4', 'Absorption length'])
    assert.ok(glossary[termId(w)], w);
});
