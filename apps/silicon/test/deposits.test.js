import test from 'node:test';
import assert from 'node:assert/strict';
import slab from '../../../site/static/silicon-slab.json' with { type: 'json' };
import { energies } from '../../particles/src/attenuation.js';
import { deposits } from '../src/deposits.js';

const sum = (map) => Object.values(map).reduce((a, b) => a + b, 0);
test('the published silicon runs cover the beam settings at fixed thickness', () => {
  assert.equal(slab.schema, 1);
  assert.equal(slab.provenance.thicknessUm, 300);
  assert.equal(slab.provenance.material, 'G4_Si');
  assert.deepEqual(
    slab.runs.map((r) => r.energyKeV),
    energies,
  );
  assert.equal(new Set(slab.runs.map((r) => r.seed)).size, energies.length);
});
test('every incident photon, first interaction, escape and deposited energy bin reconciles', () => {
  for (const energyKeV of energies) {
    const { run, bins } = deposits.calculate({ energyKeV });
    const { first, primaries, deposit, escape, interactions } = run;
    assert.equal(primaries, 100000);
    assert.ok(Math.abs(sum(run.model.byProcessPerCm) - run.model.muPerCm) < 1e-10);
    assert.ok(
      Math.abs(
        -Math.expm1((-run.model.muPerCm * slab.provenance.thicknessUm) / 10000) - run.model.probability,
      ) < 1e-12,
    );
    assert.ok(Math.abs(run.probability - run.model.probability) < 5 * run.standardError);

    assert.equal(sum(first), primaries);
    assert.equal(primaries - first.none, interactions);
    assert.equal(sum(escape), interactions);
    assert.equal(interactions / primaries, run.probability);
    assert.equal(deposit.zero + deposit.partial + deposit.full, primaries);
    assert.ok(deposit.zero >= first.none);
    assert.equal(escape.neither, deposit.full);
    assert.equal(bins.length, 20);
    assert.equal(sum(bins), deposit.partial);
    assert.equal(sum(deposit.partialHistogram), deposit.partial);
    assert.ok(run.audit.maxEnergyResidualKeV <= 1e-6);
    let lower = deposit.full * energyKeV;
    for (const [i, n] of Object.entries(deposit.partialHistogram))
      lower += Number(i) * deposit.binWidthKeV * n;
    const total = deposit.meanKeV * primaries;
    assert.ok(total >= lower - 1e-6 && total <= lower + deposit.partial * deposit.binWidthKeV + 1e-6);
  }
});

test('independent 10 keV control agrees with Geant4 within counting uncertainty', async () => {
  const { default: control } = await import('../../../site/static/silicon-check.json', {
    with: { type: 'json' },
  });
  assert.deepEqual(control.provenance, slab.provenance);
  const [check] = control.runs;
  assert.equal(check.primaries, 1000000);
  assert.equal(check.energyKeV, 10);
  assert.ok(slab.runs.every((r) => r.seed !== check.seed));
  assert.equal(check.interactions, check.primaries - check.first.none);
  const p = slab.runs[0].model.probability;
  assert.ok(
    Math.abs(check.interactions / check.primaries - p) < 5 * Math.sqrt((p * (1 - p)) / check.primaries),
  );
});
