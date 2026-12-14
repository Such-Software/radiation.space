import test from 'node:test';
import assert from 'node:assert/strict';
import { reaction, atBoost } from '../src/reactions.js';
import data from '../../../site/static/reactions.json' with { type: 'json' };

function near(actual, expected, tolerance = 1e-10) {
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} expected near ${expected}`);
}

// Elastic scattering of two equal toy masses. The CM deflection is exactly 90°.
const body = (kineticMeV, ...pMeV) => ({
  species: 'test',
  baryon: 1,
  charge: 1,
  massMeV: 4,
  kineticMeV,
  pMeV,
});
const elastic = {
  incoming: body(1, 3, 0, 0),
  target: body(0, 0, 0, 0),
  products: [body(0.5, 1.5, 1, 1), body(0.5, 1.5, -1, -1)],
  depositMeV: 0,
};

test('Equal masses scatter transversely in the CM while both move forward in the lab', () => {
  const copy = structuredClone(elastic);
  const lab = reaction(elastic);
  const cm = reaction(elastic, 'cm');
  assert.deepEqual(elastic, copy);
  assert.equal(lab.frame, 'lab');
  assert.equal(lab.target.angle, null);
  assert.equal(lab.projectile.angle, 0);
  assert.equal(lab.projectile.vx, 0.6);
  near(lab.products[0].angle, (Math.atan2(Math.SQRT2, 1.5) * 180) / Math.PI);
  assert.equal(cm.frame, 'cm');
  assert.equal(cm.target.angle, 180);
  near(cm.projectile.px, Math.SQRT2);
  near(cm.target.px, -Math.SQRT2);
  near(cm.products[0].energy, Math.sqrt(18));
  near(cm.products[0].vy, 1 / Math.sqrt(18));
  near(cm.products[1].vz, -1 / Math.sqrt(18));
  for (const p of cm.products) near(p.angle, 90);
  for (const r of [lab, cm]) {
    near(r.boostBeta, 1 / 3);
    for (const value of Object.values(r.audit.residual)) near(value, 0);
  }
});

test('Photon aberration changes the angle without changing speed', () => {
  const photon = (kineticMeV, ...pMeV) => ({
    species: 'gamma',
    charge: 0,
    baryon: 0,
    massMeV: 0,
    kineticMeV,
    pMeV,
  });
  const recoil = (kineticMeV, ...pMeV) => ({
    species: 'test',
    charge: -1,
    baryon: 0,
    massMeV: 1,
    kineticMeV,
    pMeV,
  });
  const event = {
    incoming: photon(1, 1, 0, 0),
    target: recoil(0, 0, 0, 0),
    products: [photon(0.5, 0, 0.5, 0), recoil(0.5, 1, -0.5, 0)],
    depositMeV: 0,
  };
  const cm = reaction(event, 'cm');
  near(reaction(event).products[0].angle, 90);
  near(cm.products[0].angle, 120);
  near(cm.products[0].beta, 1);
  assert.equal(cm.audit.outgoing.z, -1);
  assert.equal(cm.audit.outgoing.a, 0);
  for (const value of Object.values(cm.audit.residual)) near(value, 0);
});

test('The audit preserves missing momentum and transforms local energy deposition', () => {
  const event = { ...elastic, products: elastic.products.slice(0, 1), depositMeV: 0.25 };
  assert.deepEqual(reaction(event).audit.residual, { a: 1, z: 1, energy: 4.25, px: 1.5, py: -1, pz: -1 });
  const { deposit, residual } = reaction(event, 'cm').audit;
  const gamma = 3 / Math.sqrt(8);
  near(deposit.energy, gamma * 0.25);
  near(deposit.px, (-gamma * 0.25) / 3);
  near(residual.energy, gamma * (4.25 - 1.5 / 3));
  near(residual.px, gamma * (1.5 - 4.25 / 3));
  assert.equal(residual.py, -1);
  assert.equal(residual.pz, -1);
});

test('Reject unsupported frames and malformed, tilted or moving-target inputs', () => {
  assert.throws(() => reaction(elastic, 'other'), /Frame/);
  assert.throws(() => reaction({ ...elastic, target: elastic.incoming }), /stationary/);
  assert.throws(() => reaction({ ...elastic, incoming: body(1, 0, 3, 0) }), /beam/);
  assert.throws(() => reaction({ ...elastic, products: [body(0, 0, NaN, 0)] }), /Geant4/);
  assert.throws(() => reaction({ ...elastic, depositMeV: -1 }), /deposit/);
});

test('Every recorded Geant4 vertex reproduces its signed residual in both frames', () => {
  assert.equal(data.schema, 1);
  assert.ok(data.runs.length);
  for (const run of data.runs) {
    assert.ok(run.events.length);
    for (const event of run.events) {
      const {
        energyMeV,
        pMeV: [x, y, z],
        charge,
        baryon,
      } = event.residual;
      for (const frame of ['lab', 'cm']) {
        const { projectile, target, products, audit, boostBeta } = reaction(event, frame);
        assert.equal(projectile.species, event.incoming.species);
        assert.equal(target.species, run.target);
        assert.deepEqual(
          products.map((p) => p.species),
          event.products.map((p) => p.species),
        );
        for (const p of [projectile, target, ...products]) {
          near(p.energy, Math.hypot(p.mass, p.px, p.py, p.pz), 1e-6);
          near(p.beta, Math.hypot(p.vx, p.vy, p.vz));
          assert.ok(p.beta >= 0 && p.beta <= 1 + 1e-12);
          if (p.beta === 0) assert.equal(p.angle, null);
          else assert.ok(Number.isFinite(p.angle) && p.angle >= 0 && p.angle <= 180);
        }
        if (frame === 'cm') near(audit.incoming.px, 0, 1e-6);
        const b = frame === 'cm' ? boostBeta : 0;
        const gamma = 1 / Math.sqrt(1 - b * b);
        const { residual } = audit;
        assert.equal(residual.a, baryon);
        assert.equal(residual.z, charge);
        near(residual.energy, gamma * (energyMeV - b * x), 1e-6);
        near(residual.px, gamma * (x - b * energyMeV), 1e-6);
        near(residual.py, y, 1e-6);
        near(residual.pz, z, 1e-6);
      }
    }
  }
});

test('The observer overtakes the first neutron between the two frames', () => {
  const event = data.runs[0].events[0];
  const lab = reaction(event),
    cm = reaction(event, 'cm');
  const first = lab.products[0];
  assert.equal(first.species, 'neutron');
  near(first.angle, 40.81, 0.005);
  near(cm.products[0].angle, 108.58, 0.005);
  const moving = atBoost(event, first.vx / lab.boostBeta);
  near(moving.products[0].angle, 90);
  near(moving.products[0].py, first.py);
  near(moving.products[0].pz, first.pz);
  for (const u of [NaN, -1, 1.01]) assert.throws(() => atBoost(event, u), /fraction/);
});

test('Event browser covers every reaction in the published histograms', () => {
  const metrics = {
    multiplicity: () => true,
    fragments: (p) => p.baryon >= 2,
    protons: (p) => p.species === 'proton',
    neutrons: (p) => p.species === 'neutron',
    photons: (p) => p.species === 'gamma',
  };
  assert.equal(data.runs.length, 6);
  for (const { events, summary, reactions } of data.runs) {
    assert.equal(events.length, reactions);
    assert.equal(reactions, 128);
    events.forEach((e, i) => {
      assert.equal(e.id, i);
      assert.equal(e.residual.charge, 0);
      assert.equal(e.residual.baryon, 0);
    });
    for (const [key, predicate] of Object.entries(metrics)) {
      const counts = events.map((e) => e.products.filter(predicate).length);
      const histogram = {};
      for (const n of counts) histogram[n] = (histogram[n] || 0) + 1;
      assert.deepEqual(summary[key], {
        min: Math.min(...counts),
        max: Math.max(...counts),
        mean: counts.reduce((s, n) => s + n, 0) / reactions,
        histogram,
      });
    }
  }
});
