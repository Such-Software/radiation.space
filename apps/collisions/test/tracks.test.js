import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cabinEntries, colors, counts, entries, examples, family, started } from '../src/tracks.js';
import wall from '../../../site/static/events/wall.json' with { type: 'json' };
import air from '../../../site/static/events/atmosphere.json' with { type: 'json' };

test('Cabin arrivals count each displayed track once in crossing order', () => {
  const arrivals = cabinEntries(wall);
  assert.equal(new Set(arrivals.map(({ track }) => track.id)).size, 49);
  const families = {};
  for (const [index, { time, track }] of arrivals.entries()) {
    assert.ok(time >= (arrivals[index - 1]?.time ?? wall.impactNs));
    const name = family(track.species);
    families[name] = (families[name] ?? 0) + 1;
  }
  assert.deepEqual(families, {
    Photons: 15,
    Protons: 11,
    Neutrons: 10,
    Ions: 4,
    'Alpha particles': 3,
    Electrons: 3,
    Pions: 3,
  });
});

test('reversing time uses the same retained tracks, including simultaneous births', () => {
  for (const e of [wall, air]) {
    const births = e.tracks.map((t) => t.points[0][0]).sort((a, b) => a - b);
    for (const u of [0, 0.24, 0.5, 0.88, 1, 0.88, 0.5, 0.24, 0]) {
      const ns = u * e.durationNs;
      assert.equal(started(births, ns), births.filter((t) => t <= ns).length);
    }
    for (const name of counts(e)) assert.match(colors[name], /^#[a-f0-9]{6}$/);
  }
  assert.equal(started([0, 1, 1, 3], 1), 3);
  assert.equal(family('kaon-'), 'Kaons');
  assert.equal(family('Mg25'), 'Ions');
  assert.equal(family('mu+'), 'Muons');
});

test('guided branches match the recorded particles and processes', () => {
  assert.equal(entries(wall).length, 49);
  assert.deepEqual(
    wall.tracks.filter((t) => examples.wall.includes(t.id)).map((t) => t.species),
    ['neutron', 'proton', 'Mg25', 'alpha'],
  );
  assert.deepEqual(
    air.tracks.filter((t) => examples.atmosphere.includes(t.id)).map((t) => [t.parent, t.species, t.process]),
    [
      [1, 'pi0', 'protonInelastic'],
      [17, 'gamma', 'Decay'],
      [17, 'gamma', 'Decay'],
      [5449, 'e-', 'conv'],
      [5449, 'e+', 'conv'],
      [5901, 'gamma', 'annihil'],
      [5901, 'gamma', 'annihil'],
    ],
  );
  assert.equal(air.tracks.filter((t) => family(t.species) === 'Muons' && t.points.at(-1)[2] === 0).length, 2);
});
