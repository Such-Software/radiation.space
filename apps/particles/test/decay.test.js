import test from 'node:test';
import assert from 'node:assert/strict';
import { alphaReveal, fissionPose, promptEmissions } from '../src/guide/drop.js';
import { decayCaption, decayDuration, flight } from '../src/guide/decay.js';
import library from '../data/decays.json' with { type: 'json' };

test('each decay has distinct, seekable teaching stages', () => {
  for (const mode of Object.values(library.modes)) {
    assert.ok(decayDuration(mode) >= 7000);
    const times = [0, 0.3, 0.48, 0.6, 0.8, 1];
    const sample = (t) => decayCaption(mode, t);
    const captions = times.map(sample);
    assert.ok(new Set(captions).size >= 3, mode.actor);
    assert.deepEqual(times.reverse().map(sample), captions.reverse());
  }
});

test('weak decays distinguish the captured electron and the two beta products', () => {
  const stages = (code) => [0.25, 0.48, 0.7, 0.95].map((t) => decayCaption(library.modes[code], t));
  assert.deepEqual(stages('B-'), [
    'Watch the neutron',
    'Neutron → proton',
    'Electron and antineutrino escape',
    'One more proton',
  ]);
  assert.deepEqual(stages('B+'), [
    'Watch the proton',
    'Proton → neutron',
    'Positron and neutrino escape',
    'One fewer proton',
  ]);
  assert.deepEqual(stages('EC'), [
    'An orbital electron approaches',
    'Proton + electron → neutron',
    'A neutrino escapes',
    'One fewer proton',
  ]);
});

import { decayPhase } from '../src/guide/decay.js';
import { decayEnergy, energyCaption } from '../src/guide/decay-energy.js';
import { chartBranches, isotopes, transitions } from '../src/guide/nuclides.js';

test('playback holds the separated products and gives them most of the timeline', () => {
  assert.equal(decayPhase(0.32), 0.48);
  assert.equal(decayPhase(0.85), 1);
  for (let i = 1; i <= 100; i++) assert.ok(decayPhase(i / 100) >= decayPhase((i - 1) / 100));
});
test('atomic mass accounting distinguishes positron emission, capture and two-body recoil', () => {
  function energy(id, i = 0) {
    const parent = isotopes.get(id);
    const { daughter, mode } = transitions(parent)[i];
    return decayEnergy(parent, daughter, mode);
  }
  assert.ok(Math.abs(energy('H-3').q - 18.59202) < 0.001);
  assert.ok(Math.abs(energy('F-18').q - 633.93) < 0.1);
  assert.ok(Math.abs(energy('F-18', 1).q - energy('F-18').q - 1022) < 0.01);
  const alpha = energy('Cf-252');
  assert.ok(Math.abs(alpha.recoil - 98.796) < 0.1);
  assert.equal(energy('Cf-252', 1), null);
  for (const row of isotopes.values())
    for (const { daughter, mode } of transitions(row)) {
      const e = decayEnergy(row, daughter, mode);
      if (!e) continue;
      assert.ok(e.q > 0 && !energyCaption(e, mode).includes('NaN'));
      if (e.kinetic) assert.ok(Math.abs(e.kinetic + e.recoil - e.q) < 1e-6);
    }
});

test('beta endpoint, example energy sharing and arrow lengths obey the same kinematics', () => {
  for (const parent of isotopes.values()) {
    for (const { daughter, mode } of transitions(parent)) {
      if (!['beta_minus', 'beta_plus'].includes(mode.actor)) continue;
      const budget = decayEnergy(parent, daughter, mode);
      if (!budget) continue;
      const { q, endpoint, residual } = budget;
      assert.ok(endpoint < q && endpoint > 0);
      assert.match(energyCaption(budget, mode), /endpoint/);
      const { share, momenta, rx, ry } = flight(mode, budget);
      const { kinetic, charged, neutral, recoil } = share;
      assert.ok(kinetic < endpoint && neutral > 0 && recoil >= 0);
      assert.ok(Math.abs(kinetic + neutral + recoil - q) < 1e-8);
      const [[px, py], [nx, ny]] = momenta;
      assert.ok(Math.hypot(px + nx + rx, py + ny + ry) < 1e-10);
      const recoilMomentum = Math.hypot(rx, ry) * Math.max(charged, neutral);
      assert.ok(Math.abs(recoilMomentum ** 2 - recoil * (recoil + 2 * residual)) < 0.01, parent.id);
    }
  }
});

test('grouped capture branches below the positron threshold only offer capture', () => {
  for (const id of ['Eu-154', 'Dy-152', 'Ho-164', 'Pt-188', 'Tl-204']) {
    const choices = transitions(isotopes.get(id)).map(({ mode }) => mode.actor);
    assert.ok(choices.includes('electron_capture'));
    assert.ok(!choices.includes('beta_plus'));
    assert.ok(chartBranches(isotopes.get(id)).some((branch) => branch.mode === 'EC'));
  }
});

test('alpha is a density before and after the four-nucleon reveal', () => {
  assert.equal(alphaReveal(0.54), 0);
  assert.equal(alphaReveal(0.7), 1);
  assert.equal(alphaReveal(0.96), 0);
  assert.match(decayCaption(library.modes.A, 0.48, isotopes.get('Cf-252')), /tunnels/);
  assert.match(decayCaption(library.modes.A, 0.48, isotopes.get('Be-8')), /helium nuclei/);
});

test('fission separates once and emits from the moving surfaces before the product hold', () => {
  let distance = 0;
  for (let i = 0; i <= 1000; i++) {
    const {
      centers: [x, y],
      radii: [a, b],
      stretch,
      neck,
    } = fissionPose(i / 1000);
    assert.ok(y - x >= distance);
    distance = y - x;
    assert.ok(Math.abs(x * a ** 3 + y * b ** 3) < 1e-12);
    if (i < 480) assert.ok(distance < (a + b + neck / 2) * stretch);
    else assert.ok(distance >= (a + b + neck / 2) * stretch);
  }
  let seenPhoton = false;
  for (const {
    start,
    side,
    origin: [x, y],
    photon,
    speed,
    angle,
  } of promptEmissions) {
    assert.ok(start > 0.48 && start < 1);
    assert.ok(photon || !seenPhoton);
    seenPhoton ||= photon;
    const { centers, radii, stretch } = fissionPose(start);
    const d = Math.hypot((x - centers[side]) / stretch, y * Math.sqrt(stretch));
    assert.ok(Math.abs(d - radii[side]) < 1e-10);
    // The packet must remain in frame on both tall and wide canvases.
    const flight = (1 - start) * speed;
    assert.ok(Math.hypot(x + flight * Math.cos(angle), y + flight * Math.sin(angle)) < 0.96);
  }
  assert.ok(seenPhoton);
});

test('ground-state product ranges distinguish each limiting configuration', () => {
  const energy = (id, index = 0) => {
    const atom = isotopes.get(id);
    const { daughter, mode } = transitions(atom)[index];
    return decayEnergy(atom, daughter, mode);
  };
  const beta = energy('H-3');
  assert.ok(Math.abs(beta.maxRecoil * 1000 - 3.44) < 0.01);
  assert.ok(beta.endpoint < beta.maxNeutral && beta.maxNeutral < beta.q);
  const capture = energy('F-18', 1);
  assert.ok(capture.maxRecoil > 0 && capture.maxNeutral + capture.maxRecoil === capture.q);
  const pair = energy('Be-6');
  assert.ok(pair.maxSingle > pair.maxRecoil && pair.maxSingle < pair.q);
  const am = energy('Am-241');
  assert.equal(am.line.kinetic, 5485.56);
  assert.ok(Math.abs(am.line.kinetic + am.line.recoil + am.line.excitation - am.q) < 0.2);
});
