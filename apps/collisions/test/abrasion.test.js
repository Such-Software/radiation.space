import test from 'node:test';
import assert from 'node:assert/strict';
import { encounter, motion, nuclei, coulombDegrees } from '../src/abrasion.js';
import wall from '../../../site/static/events/wall.json' with { type: 'json' };

const keys = Object.keys(nuclei);
const identities = (side) => side.nucleons.map(({ x, y, z, proton }) => [x, y, z, proton]);

test('Every ion pair conserves protons and neutrons through the projected sweep', () => {
  assert.deepEqual(Object.fromEntries(Object.entries(nuclei).map(([key, ion]) => [key, [ion.z, ion.a]])), {
    Fe56: [26, 56],
    C12: [6, 12],
    He4: [2, 4],
    O16: [8, 16],
    Al27: [13, 27],
    N14: [7, 14],
    Si28: [14, 28],
  });
  for (const p of keys)
    for (const t of keys)
      for (const offset of [0, 0.17, 0.5, 0.86, 1, 1.5]) {
        const { projectile, target, b } = encounter(p, t, offset, 1.2, 0);
        assert.equal(b, offset * (nuclei[p].r + nuclei[t].r));
        for (const [ion, other, dy] of [
          [projectile, target, b],
          [target, projectile, -b],
        ]) {
          assert.equal(ion.nucleons.length, ion.a);
          assert.equal(ion.nucleons.filter((n) => n.proton).length, ion.z);
          for (const n of ion.nucleons) {
            assert.ok(Math.hypot(n.x, n.y, n.z) < ion.r);
            assert.equal(n.participant, Math.hypot(n.y + dy, n.z) < other.r);
          }
          for (const [flag, counts] of [
            [true, ion.participants],
            [false, ion.spectators],
          ]) {
            const subset = ion.nucleons.filter((n) => n.participant === flag);
            const z = subset.filter((n) => n.proton).length;
            assert.deepEqual(counts, { a: subset.length, z, n: subset.length - z });
          }
          if (offset >= 1) assert.equal(ion.participants.a, 0);
          if (offset === 0 && ion.a <= other.a) assert.equal(ion.spectators.a, 0);
        }
      }
});

test('Fixed seed preserves identities under offset, energy and opposite-ion changes', () => {
  const sample = encounter('Fe56', 'Al27', 0.8, 1, 457);
  const central = encounter('Fe56', 'Al27', 0, 1, 457);
  assert.deepEqual(sample, encounter('Fe56', 'Al27', 0.8, 1, 457));
  assert.notDeepEqual(sample.projectile, encounter('Fe56', 'Al27', 0.8, 1, 458).projectile);
  assert.deepEqual(identities(sample.projectile), identities(central.projectile));
  assert.deepEqual(identities(sample.target), identities(central.target));
  assert.deepEqual(identities(sample.target), identities(encounter('He4', 'Al27', 0.3, 10, 457).target));
  assert.deepEqual(
    identities(sample.projectile),
    identities(encounter('Fe56', 'O16', 1, 10, 457).projectile),
  );
  assert.ok(
    sample.projectile.participants.a > 0 &&
      sample.projectile.participants.a < central.projectile.participants.a,
  );
  const identical = encounter('C12', 'C12', 0, 1, 457);
  assert.notDeepEqual(identities(identical.projectile), identities(identical.target));
});

test('Iron speed matches free flight to the aluminum wall in the recorded Geant4 event', () => {
  const kinetic = wall.primary.energyMeV / 1000 / nuclei[wall.primary.species].a;
  const iron = encounter('Fe56', 'Al27', 0.6, kinetic, 457);
  // Event points give time in ns followed by coordinates in m. Use only the vacuum leg.
  const [from, to] = wall.tracks[0].points;
  const distance = Math.hypot(...to.slice(1, 4).map((v, i) => v - from[i + 1]));
  const beta = distance / ((to[0] - from[0]) * 1e-9 * 299792458);
  assert.ok(Math.abs(iron.beta - beta) < 1e-6);
  assert.ok(Math.abs(iron.crossingTime * iron.speed - 2 * (iron.projectile.r + iron.target.r)) < 1e-12);
  const fast = encounter('Fe56', 'Al27', 0.6, 10, 457);
  assert.deepEqual(fast.projectile, iron.projectile);
  assert.deepEqual(fast.target, iron.target);
  assert.ok(fast.beta > iron.beta && fast.beta < 1);
  assert.ok(fast.crossingTime < iron.crossingTime);
});

test('Malformed geometry and kinetic inputs fail explicitly', () => {
  for (const key of ['unknown', 'toString', null])
    assert.throws(() => encounter(key, 'C12', 0, 1), /nucleus/);
  for (const offset of [-0.1, 1.51, NaN]) assert.throws(() => encounter('Fe56', 'C12', offset, 1), /Offset/);
  for (const energy of [0, -1, Infinity, NaN])
    assert.throws(() => encounter('Fe56', 'C12', 0, energy), /energy/);
  assert.throws(() => encounter('Fe56', 'C12', 0, 1, 3.4), /Seed/);
});
test('Coulomb impulse is a near-miss estimate, decreasing with offset or energy', () => {
  const angle = (b, e = 1) => coulombDegrees(encounter('Fe56', 'Al27', b, e));
  assert.equal(angle(0.5), null);
  assert.equal(angle(1), null);
  assert.ok(Math.abs(angle(1.15) - 0.07135) < 0.00001);
  assert.ok(Math.abs(angle(1.1) * 1.1 - angle(1.4) * 1.4) < 1e-12);
  assert.ok(angle(1.15, 10) < angle(1.15));
});

const c = 299792458e15;
const close = (actual, expected, tolerance = 1e-10) => {
  assert.ok(
    Math.abs(actual - expected) < tolerance,
    `got ${actual}, expected ${expected} within ${tolerance}`,
  );
};

test('The lab target is at rest. In CM the incoming momenta cancel even for unequal ions', () => {
  const e = encounter('Fe56', 'Al27', 0.4, 1);
  const lab = motion(e),
    cm = motion(e, 'cm');
  assert.equal(lab.frame, 'lab');
  assert.equal(lab.target.beta, 0);
  assert.equal(lab.target.contraction, 1);
  assert.equal(lab.projectile.contraction, 1 / e.gamma);
  close(cm.target.beta, -cm.boostBeta);
  const p = cm.projectile,
    t = cm.target;
  close((p.beta - t.beta) / (1 - p.beta * t.beta), e.beta);
  assert.ok(p.beta > 0 && p.beta < -t.beta);
  const mp = 55.93493633 * 0.931494104 - 26 * 0.000510999;
  const mt = 26.98153853 * 0.931494104 - 13 * 0.000510999;
  close(mp * p.beta * p.gamma + mt * t.beta * t.gamma, 0);
  for (const m of [lab, cm]) {
    assert.equal(m.mode, 'overlap');
    assert.equal(m.angle, null);
    assert.equal(m.projectileAngle, null);
    assert.equal(m.duration, m.end - m.start);
    const { projectile: p, target: t } = m.at(m.start);
    close(t.x - p.x, 3 * (e.projectile.r + e.target.r));
    close(t.y, 0);
    close(p.y, e.b);
    close(p.contraction, m.projectile.contraction);
    close(t.contraction, m.target.contraction);
    close(m.at(0).projectile.x, 0);
    close(m.at(0).target.x, 0);
  }
});

test('First contact includes longitudinal contraction and the grazing boundary', () => {
  for (const frame of ['lab', 'cm']) {
    const e = encounter('Fe56', 'He4', 0, 4);
    const m = motion(e, frame);
    const { projectile: p, target: t } = m.at(m.contactTime);
    close(p.x + p.contraction * e.projectile.r, t.x - t.contraction * e.target.r);
    assert.ok(m.start < m.contactTime && m.contactTime < 0);
    assert.equal(motion(encounter('Fe56', 'He4', 1, 4), frame).contactTime, 0);
    assert.equal(motion(encounter('Fe56', 'He4', 1.001, 4), frame).contactTime, null);
  }
  // Identical incoming ellipsoids in CM have the analytic tangency at y=b/2.
  for (const offset of [0.05, 0.5, 0.98, 0.999999]) {
    const e = encounter('C12', 'C12', offset, 1);
    const cm = motion(e, 'cm');
    const at = cm.at(cm.contactTime);
    close(at.target.x - at.projectile.x, 2 * e.target.r * cm.target.contraction * Math.sqrt(1 - offset ** 2));
  }
});

test('Oblique contact uses the first shared surface point in each frame', () => {
  for (const [p, t] of [
    ['Fe56', 'Al27'],
    ['He4', 'Fe56'],
    ['O16', 'C12'],
  ]) {
    for (const offset of [0.2, 0.8, 0.99]) {
      const e = encounter(p, t, offset, 2);
      const lab = motion(e),
        cm = motion(e, 'cm');
      // Independent check: minimize the squared distance to the projectile
      // center in projectile rest units over the facing target surface.
      function check(m) {
        const { projectile: a, target: b } = m.at(m.contactTime);
        const x = (y) => b.x - b.contraction * Math.sqrt(e.target.r ** 2 - y ** 2);
        const d = (y) => Math.hypot((x(y) - a.x) / a.contraction, y - e.b);
        let lo = 0,
          hi = e.target.r;
        for (let i = 0; i < 90; i++) {
          const left = (2 * lo + hi) / 3,
            right = (2 * hi + lo) / 3;
          if (d(left) < d(right)) hi = right;
          else lo = left;
        }
        const y = (lo + hi) / 2;
        close(d(y), e.projectile.r);
        return { x: x(y), y };
      }
      const point = check(lab);
      check(cm);
      // A contact event boosts onto both world tubes. Different transverse
      // slices can touch first in the two frames (relativity of simultaneity).
      const time = cm.boostGamma * (lab.contactTime - (cm.boostBeta * point.x) / c);
      assert.ok(time >= cm.contactTime);
      const x = cm.boostGamma * (point.x - cm.boostBeta * c * lab.contactTime);
      const { projectile: a, target: b } = cm.at(time);
      close(Math.hypot((x - a.x) / a.contraction, point.y - e.b), e.projectile.r);
      close(Math.hypot((x - b.x) / b.contraction, point.y), e.target.r);
    }
  }
});

test('Near-miss paths are related by a boost at each ion’s own observer time', () => {
  for (const [p, t] of [
    ['Fe56', 'Al27'],
    ['He4', 'Fe56'],
    ['Fe56', 'He4'],
  ]) {
    for (const energy of [0.2, 1, 10]) {
      const e = encounter(p, t, 1.15, energy);
      const lab = motion(e),
        cm = motion(e, 'cm');
      const u = cm.boostBeta,
        g = cm.boostGamma;
      assert.equal(lab.mode, 'coulomb');
      close(lab.angle, cm.projectileAngle);
      close(lab.angle, cm.angle);
      for (const f of [-0.5, -0.1, 0, 0.1, 0.5]) {
        const time = f * lab.duration;
        const pts = lab.at(time);
        for (const id of ['projectile', 'target']) {
          const a = pts[id];
          const b = cm.at(g * (time - (u * a.x) / c))[id];
          close(b.x, g * (a.x - u * c * time));
          close(b.y, a.y);
          close(b.vx / c, (a.vx / c - u) / (1 - (u * a.vx) / c));
          close(b.vy / c, a.vy / c / (g * (1 - (u * a.vx) / c)));
          close(b.contraction, Math.sqrt(1 - (b.vx / c) ** 2 - (b.vy / c) ** 2));
        }
      }
    }
  }
});

test('Elastic miss asymptotes conserve both momentum components and energy in either frame', () => {
  const mp = 55.93493633 * 0.931494104 - 26 * 0.000510999;
  const mt = 26.98153853 * 0.931494104 - 13 * 0.000510999;
  for (const frame of ['lab', 'cm']) {
    const m = motion(encounter('Fe56', 'Al27', 1.15, 1), frame);
    const { projectile: a, target: b } = m.at(1e6 * m.end);
    assert.ok(a.vy > 0 && b.vy < 0);
    close(Math.atan2(a.vy, a.vx), m.projectileAngle);
    close(mp * a.gamma + mt * b.gamma, mp * m.projectile.gamma + mt * m.target.gamma);
    close(
      (mp * a.gamma * a.vx) / c + (mt * b.gamma * b.vx) / c,
      mp * m.projectile.gamma * m.projectile.beta + mt * m.target.gamma * m.target.beta,
    );
    close((mp * a.gamma * a.vy) / c + (mt * b.gamma * b.vy) / c, 0);
    if (frame === 'lab') close((m.projectileAngle * 180) / Math.PI, 0.07135, 1e-5);
  }
});

test('Grazing misses support the entire ion menu, with an explicit small-angle limit', () => {
  for (const p of keys)
    for (const t of keys) {
      const m = motion(encounter(p, t, 1.000001, 0.2));
      assert.ok(m.curved && m.angle > 0 && m.angle < 0.022);
      assert.ok(m.at(m.start).projectile.x < m.at(m.start).target.x);
    }
  const e = encounter('Fe56', 'Fe56', 1.1, 0.001);
  const m = motion(e);
  assert.equal(m.mode, 'outside-limit');
  assert.equal(m.curved, false);
  assert.equal(m.projectileAngle, null);
  assert.throws(() => motion(e, 'invalid'), /Frame/);
  assert.throws(() => m.at(NaN), /Time/);
});
