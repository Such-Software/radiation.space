import test from 'node:test';
import assert from 'node:assert/strict';
import { chartSpec, COMP, TABS } from '../src/spectrum.js';
import { energySamples, leadingSource, particles, sources } from '../src/guide.js';
import { issQuiet, issFluence } from './scenarios.js';

test('Every source and particle has a plain-language guide', () => {
  for (const [id] of TABS) assert.ok(particles[id]);
  for (const id of Object.keys(COMP)) assert.ok(sources[id]?.length === 2);
  // a source has one name in the legend, the tables and the guide
  for (const id of Object.keys(COMP)) assert.equal(sources[id][0], COMP[id]);
});

test('The ISS proton guide crosses from trapped to galactic and respects the zoom', () => {
  const spec = chartSpec(issQuiet(), 'H');
  const low = leadingSource(spec, new Set(), 10);
  assert.equal(low.id, 'trapped');
  assert.ok(low.share > 0.99 && low.share < 1);
  const high = leadingSource(spec, new Set(), 10, [1000, 2000]);
  assert.equal(high.x, 1000);
  assert.equal(high.id, 'gcr');
  assert.equal(Math.round(high.share * 100), 76);
  assert.equal(leadingSource(spec, new Set(['trapped']), 10).id, 'secondary');
  assert.equal(leadingSource(spec, new Set(['trapped', 'secondary', 'gcr']), 10), null);
  assert.equal(leadingSource(chartSpec(issQuiet(), 'pi'), new Set(), 10), null);
});

test('Solar event fluence never inflates a rate or enters its denominator', () => {
  const spec = chartSpec(issFluence(), 'H', { fluence: true });
  const rates = spec.series.filter((s) => s.unit === 'rate');
  const rate = leadingSource(spec, new Set(), 10);
  assert.equal(rate.unit, 'rate');
  assert.deepEqual(rate, leadingSource(spec, new Set(['sep']), 10));
  const event = leadingSource(spec, new Set(rates.map((s) => s.id)), 10);
  assert.equal(event.unit, 'fluence');
  assert.equal(event.id, 'sep');
  assert.equal(event.share, 1);
});

test('Energy slider follows the zoom and its color bands partition one unit group', () => {
  const spec = chartSpec(issFluence(), 'H', { fluence: true });
  const hidden = new Set(['trapped']);
  const samples = energySamples(spec, hidden, [10, 1000]);
  assert.ok(samples.length > 1);
  assert.equal(samples[0], 10);
  assert.equal(samples.at(-1), 1000);
  for (const x of samples) {
    const lead = leadingSource(spec, hidden, x);
    assert.equal(lead.x, x);
    assert.equal(lead.parts[0].id, lead.id);
    assert.ok(lead.parts.every(({ id }) => !['total', 'trapped', 'sep'].includes(id)));
    assert.ok(Math.abs(lead.parts.reduce((sum, p) => sum + p.share, 0) - 1) < 1e-10);
  }
  assert.deepEqual(energySamples(spec, new Set(spec.series.map((s) => s.id))), []);
});
