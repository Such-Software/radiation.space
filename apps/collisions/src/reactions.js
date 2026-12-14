// Reaction records use the target rest frame, with the incident beam along +X.
// c = 1. Four-vector transformation and CM velocity follow PDG, Kinematics §47.1:
// https://pdg.lbl.gov/2018/reviews/rpp2018-rev-kinematics.pdf

function checkParticle(p) {
  if (
    !p?.species ||
    !Number.isInteger(p.baryon) ||
    !Number.isInteger(p.charge) ||
    !Number.isFinite(p.massMeV) ||
    p.massMeV < 0 ||
    !Number.isFinite(p.kineticMeV) ||
    p.kineticMeV < 0 ||
    !(p.massMeV + p.kineticMeV > 0) ||
    !Array.isArray(p.pMeV) ||
    p.pMeV.length !== 3 ||
    !p.pMeV.every(Number.isFinite)
  )
    throw new TypeError(
      'Expected a Geant4 particle with species, baryon number, charge, mass, kinetic energy and three momentum components',
    );
}

function total(particles) {
  let a = 0,
    z = 0,
    energy = 0,
    px = 0,
    py = 0,
    pz = 0;
  for (const p of particles) {
    a += p.a;
    z += p.z;
    energy += p.energy;
    px += p.px;
    py += p.py;
    pz += p.pz;
  }
  return { a, z, energy, px, py, pz };
}

/**
 * Express one recorded inelastic vertex in the target rest frame ('lab') or
 * center-of-momentum frame ('cm'). Product order stays fixed across frames.
 * Mass in MeV/c², kinetic and total energy in MeV, momentum in MeV/c. beta
 * and velocity components are fractions of c. The polar angle from +X is in
 * degrees, null for a particle at rest. a and z are signed baryon number and
 * electric charge in units of e, including charge carried by mesons.
 *
 * boostBeta always gives the CM velocity relative to the lab. The audit uses
 * the selected frame and the recorded four-vectors, without balancing them.
 * Local deposition supplies energy but no recorded momentum in the lab.
 * Transform that bookkeeping term too, so a residual transforms as a four-vector.
 */
export function reaction(event, frame = 'lab') {
  if (frame !== 'lab' && frame !== 'cm') throw new RangeError('Frame must be lab or cm');
  return atBoost(event, frame === 'cm' ? 1 : 0);
}

// A continuous family of observers along the beam. Interpolate the observer
// velocity, never the endpoints of particle tracks or their kinetic energies.
export function atBoost(event, fraction) {
  if (!Number.isFinite(fraction) || fraction < 0 || fraction > 1)
    throw new RangeError('Observer fraction must be between zero and one');
  const frame = fraction === 0 ? 'lab' : fraction === 1 ? 'cm' : 'moving';
  const { incoming, target: rest, products: recorded, depositMeV } = event;
  checkParticle(incoming);
  checkParticle(rest);
  if (!Array.isArray(recorded)) throw new TypeError('Expected a list of reaction products');
  if (!Number.isFinite(depositMeV) || depositMeV < 0)
    throw new RangeError('Local energy deposit must be nonnegative and finite');
  const [beam, y, z] = incoming.pMeV;
  if (!(beam > 0) || y !== 0 || z !== 0 || rest.kineticMeV !== 0 || rest.pMeV.some((v) => v !== 0))
    throw new RangeError('Expected an incident beam along +X and a stationary target');
  const boostBeta = beam / (incoming.massMeV + incoming.kineticMeV + rest.massMeV);
  if (!(boostBeta < 1)) throw new RangeError('The incoming system must have a subluminal CM speed');
  const cm = fraction !== 0;
  const u = fraction * boostBeta;
  const gamma = 1 / Math.sqrt((1 - u) * (1 + u));
  function particle(p) {
    const {
      species,
      baryon: a,
      charge: z,
      massMeV: mass,
      kineticMeV,
      pMeV: [x, py, pz],
    } = p;
    const labEnergy = mass + kineticMeV;
    const energy = gamma * (labEnergy - u * x);
    const px = gamma * (x - u * labEnergy);
    const transverse = Math.hypot(py, pz);
    const momentum = Math.hypot(px, transverse);
    return {
      species,
      a,
      z,
      mass,
      kinetic: cm ? energy - mass : kineticMeV,
      energy,
      px,
      py,
      pz,
      beta: momentum / energy,
      vx: px / energy,
      vy: py / energy,
      vz: pz / energy,
      angle: momentum === 0 ? null : (Math.atan2(transverse, px) * 180) / Math.PI,
    };
  }
  const projectile = particle(incoming);
  const target = particle(rest);
  const products = recorded.map((p) => {
    checkParticle(p);
    return particle(p);
  });
  const initial = total([projectile, target]);
  const outgoing = total(products);
  const deposit = { a: 0, z: 0, energy: gamma * depositMeV, px: -gamma * u * depositMeV, py: 0, pz: 0 };
  const residual = {};
  for (const key of Object.keys(initial)) residual[key] = initial[key] - outgoing[key] - deposit[key];
  return {
    frame,
    projectile,
    target,
    products,
    boostBeta,
    observerBeta: u,
    audit: { incoming: initial, outgoing, deposit, residual },
  };
}
