import assert from 'node:assert/strict';
import test from 'node:test';
import { depths, inputs, modes, fullDeposit } from '../src/models.js';

function run(mode, query) {
  const params = inputs(mode, new URLSearchParams(query));
  return modes[mode].calculate(params);
}

test('shared links only accept this experiment’s controls, ranges and steps', () => {
  const parse = (mode, query) => inputs(mode, new URLSearchParams(query));
  assert.deepEqual(parse('beam', 'energyKeV=35&thicknessUm=50&depthPct=80'), {
    energyKeV: 20,
    thicknessUm: 50,
  });
  assert.deepEqual(parse('pulse', 'depositKeV=Infinity&thicknessUm=355&depthPct=0'), {
    depositKeV: 36,
    thicknessUm: 300,
    depthPct: 0,
  });
  assert.deepEqual(parse('power', 'activityMBq=101&meanKeV=1000&efficiencyPct='), {
    activityMBq: 1,
    meanKeV: 1000,
    efficiencyPct: 5,
  });
  assert.equal(parse('damage', 'energyEv=20.51').energyEv, 205);
  assert.equal(parse('pulse', 'depthPct=%20').depthPct, 50);
});

test('beam rows reproducibly sample the full exponential distribution at each selectable energy', () => {
  const [, , , energies] = modes.beam.controls.energyKeV;
  const [, , , min, max, step] = modes.beam.controls.thicknessUm;
  for (const energyKeV of energies) {
    const { meanFreePathUm } = run('beam', { energyKeV });
    const rows = depths(meanFreePathUm);
    assert.equal(rows.length, 128);
    assert.deepEqual(depths(meanFreePathUm), rows);
    const sorted = rows.toSorted((a, b) => a - b);
    assert.notDeepEqual(rows, sorted);
    for (const [index, depth] of sorted.entries()) {
      const quantile = 1 - Math.exp(-depth / meanFreePathUm);
      assert.ok(Math.abs(quantile - (index + 0.5) / rows.length) < 1e-14);
    }
    for (let thicknessUm = min; thicknessUm <= max; thicknessUm += step) {
      const { interaction, transmission } = run('beam', { energyKeV, thicknessUm });
      assert.ok(interaction > 0 && transmission > 0);
      assert.ok(Math.abs(interaction + transmission - 1) < 1e-14);
      const hits = rows.filter((depth) => depth < thicknessUm).length;
      assert.ok(Math.abs(hits - rows.length * interaction) <= 0.5, `${energyKeV} keV, ${thicknessUm} μm`);
    }
  }
});

test('beam readings preserve rare events even when every illustrated row looks alike', () => {
  for (const [energyKeV, thicknessUm, hits] of [
    [1000, 50, 0],
    [10, 1000, 128],
  ]) {
    const result = run('beam', { energyKeV, thicknessUm });
    assert.equal(depths(result.meanFreePathUm).filter((d) => d < thicknessUm).length, hits);
    const readings = modes.beam.readings(result);
    for (const [i, probability] of [result.interaction, result.transmission].entries()) {
      const displayed = readings[i][1];
      assert.match(displayed, /%$/);
      assert.ok(Math.abs(parseFloat(displayed) / 100 - probability) < 0.00005);
    }
  }
});

test('pulse depth is a percentage and both carriers together yield one charge per pair', () => {
  const pulse = run('pulse', 'depositKeV=36&depthPct=25&thicknessUm=270');
  assert.equal(pulse.durationNs, 45);
  assert.deepEqual(pulse.sample(pulse.durationNs), { electron: 0.25, hole: 0.75 });
  assert.deepEqual(
    modes.pulse.readings(pulse).map(([, value]) => value),
    ['10,000', '1.602 fC'],
  );
});

test('the damage slider reaches the silicon threshold, plateau and cascade in eV', () => {
  for (const [energyEv, expected] of [
    [20.25, 0],
    [20.5, 1],
    [51.25, 1],
    [76.75, 76.75 / 51.25],
    [512.5, 10],
  ]) {
    const result = run('damage', { energyEv });
    assert.equal(result.displacements, expected);
    assert.equal(modes.damage.readings(result)[1][1], '20.5 eV');
  }
});

test('battery readings convert MBq and keV to nW, applying net efficiency once', () => {
  const result = run('power', 'activityMBq=2&meanKeV=50&efficiencyPct=10');
  assert.deepEqual(
    modes.power.readings(result).map(([, value]) => value),
    ['16.02 nW', '1.602 nW'],
  );
  assert.equal(run('power', 'efficiencyPct=0').electricW, 0);
  assert.equal(run('power', 'efficiencyPct=100').electricW, result.radiantW);
});

test('conditional depth bisects interacting photons and transfers the selected full energy', () => {
  for (const energyKeV of [10, 20, 50, 100, 200, 500, 1000])
    for (const thicknessUm of [50, 300, 1000]) {
      const beam = { energyKeV, thicknessUm },
        target = fullDeposit(beam);
      assert.deepEqual(inputs('pulse', new URLSearchParams(target)), target);
      assert.equal(target.depositKeV, energyKeV);
      const r = modes.beam.calculate(beam),
        d = (thicknessUm * target.depthPct) / 100;
      assert.ok(
        Math.abs(-Math.expm1(-d / r.meanFreePathUm) - r.interaction / 2) <=
          (0.005 * thicknessUm) / r.meanFreePathUm,
      );
    }
});
