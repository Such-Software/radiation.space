import test from 'node:test';
import assert from 'node:assert/strict';
import { families, readLink, writeLink } from '../src/link.js';
import { colors } from '../src/tracks.js';
import { pieces, unitId } from '../src/units.js';

const read = (query) => readLink(new URLSearchParams(query));

test('A collision link carries the position, the highlight and the stretch', () => {
  for (const at of [null, 0, 1, 4999, 6120, 10000])
    for (const show of [null, ...Object.values(families)])
      for (const wide of [true, false]) {
        const params = writeLink(new URLSearchParams(), { at, show, wide });
        assert.match(params.toString(), /^[\w=&]*$/);
        assert.deepEqual(readLink(params), { at, show, wide });
      }
  assert.equal(
    writeLink(new URLSearchParams('scene=wall&particle=Fe56&track=340'), {
      at: 6120,
      show: 'Neutrons',
    }).toString(),
    'scene=wall&particle=Fe56&track=340&at=6120&show=neutrons',
  );
});

test('Defaults leave no key and clear an old one', () => {
  assert.equal(writeLink(new URLSearchParams(), {}).toString(), '');
  assert.equal(
    writeLink(new URLSearchParams('scene=wall&at=5&show=ions&wide=0'), {}).toString(),
    'scene=wall',
  );
});

test('Damaged values open the default view', () => {
  const plain = { at: null, show: null, wide: true };
  assert.deepEqual(read(''), plain);
  for (const query of [
    'at=99999&show=cats',
    'at=-1',
    'at=1e3',
    'at=&show=',
    'at=12.5&wide=no',
    'show=toString',
  ])
    assert.deepEqual(read(query), plain, query);
});

test('Every particle family in the legend has a name for links', () => {
  assert.deepEqual(Object.values(families).sort(), [...Object.keys(colors), 'trace'].sort());
});

test('Units are found where they stand alone', () => {
  assert.deepEqual(pieces('56 GeV beam'), ['56 ', 'GeV', ' beam']);
  assert.deepEqual(pieces('Fe-56 1 GeV/n'), ['Fe-56 1 ', 'GeV/n', '']);
  assert.deepEqual(
    pieces('mc² in MeV/c').filter((_, i) => i % 2),
    ['MeV'],
  );
  assert.deepEqual(pieces('transfer of tons'), ['transfer of tons']);
  assert.equal(unitId('GeV/n'), 'gevn');
});
