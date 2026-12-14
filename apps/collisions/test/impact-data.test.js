import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';

function read(name) {
  return readFileSync(new URL('../../../site/static/' + name, import.meta.url), 'utf8');
}
const digest = (text) => createHash('sha256').update(text).digest('hex');
const data = JSON.parse(read('impact.json'));
const gallery = read('reactions.json');
const csv = read('impact-events.csv');

test('Offset distributions reproduce all six beams and match the actual gallery products', () => {
  assert.equal(digest(gallery), data.gallerySha256);
  assert.equal(digest(csv), data.csvSha256);
  const rows = csv.trimEnd().split('\n');
  const metrics = rows[0].split(',').slice(5);
  assert.deepEqual(metrics, ['multiplicity', 'neutrons', 'protons', 'photons', 'fragments', 'largest']);
  const original = JSON.parse(gallery);
  assert.equal(data.runs.length, 6);
  let row = 1;
  for (const run of data.runs) {
    const saved = original.runs.find((r) => r.projectile + '-' + r.gevPerN === run.key);
    assert.equal(run.seed, saved.seed);
    assert.equal(run.galleryFm.length, saved.events.length);
    assert.equal(run.n, 16384);
    assert.ok(Math.abs(run.nominalFm - 1.2 * (3 + Math.cbrt(saved.events[0].incoming.baryon))) < 1e-10);
    const bins = Array.from({ length: 15 }, () => ({
      n: 0,
      ...Object.fromEntries(metrics.map((k) => [k, []])),
    }));
    let overflow = 0;
    for (let i = 0; i < run.n; i++) {
      const [key, ...parts] = rows[row++].split(',');
      assert.equal(key, run.key);
      const [event, b, attempts, index, ...values] = parts.map(Number);
      assert.equal(event, i + 1);
      assert.ok(b >= 0 && Number.isFinite(b));
      assert.ok(attempts >= 1 && attempts <= 150 && Number.isInteger(attempts));
      assert.equal(index, Math.floor((10 * b) / run.nominalFm));
      assert.equal(values.length, metrics.length);
      assert.ok(values.every((v) => Number.isInteger(v) && v >= 0));
      if (i < run.galleryFm.length) {
        assert.equal(run.galleryFm[i], b);
        const products = saved.events[i].products;
        const count = (s) => products.filter((p) => p.species === s).length;
        const mass = products.map((p) => p.baryon);
        assert.deepEqual(values, [
          products.length,
          count('neutron'),
          count('proton'),
          count('gamma'),
          mass.filter((a) => a >= 2).length,
          Math.max(...mass),
        ]);
      }
      if (index >= bins.length) {
        overflow++;
        continue;
      }
      bins[index].n++;
      metrics.forEach((key, j) => {
        const hist = bins[index][key];
        while (hist.length <= values[j]) hist.push(0);
        hist[values[j]]++;
      });
    }
    assert.deepEqual(bins, run.bins);
    assert.equal(overflow, run.overflow);
  }
  assert.equal(rows.length, row);
});
