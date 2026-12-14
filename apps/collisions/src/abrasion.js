// Teaching geometry only. The overlap test uses straight incoming lines. Color the
// nucleon centers in the swept volume, as in the geometric limit of abrasion.
// No nucleon scattering, transmission, excitation, evaporation or fragment yields.
// https://journals.aps.org/prc/abstract/10.1103/PhysRevC.19.826
// https://lise.frib.msu.edu/AA

// Conventional sharp radii in fm, especially approximate for the light nuclei.
// https://openstax.org/books/university-physics-volume-3/pages/10-1-properties-of-nuclei
const isotope = (name, z, a) => Object.freeze({ name, z, a, r: 1.2 * Math.cbrt(a) });
export const nuclei = Object.freeze({
  Fe56: isotope('Iron-56', 26, 56),
  C12: isotope('Carbon-12', 6, 12),
  He4: isotope('Helium-4', 2, 4),
  O16: isotope('Oxygen-16', 8, 16),
  Al27: isotope('Aluminum-27', 13, 27),
  N14: isotope('Nitrogen-14', 7, 14),
  Si28: isotope('Silicon-28', 14, 28),
});

// Neutral atomic masses in u. Subtract electron rest masses for a bare ion,
// neglecting the small electron binding correction. CODATA values rounded.
// https://physics.nist.gov/cgi-bin/Compositions/stand_alone.pl?ascii=ascii2&ele=&isotype=some
// https://physics.nist.gov/cuu/pdf/JPCRD2022CODATA.pdf
const massU = {
  Fe56: 55.93493633,
  C12: 12,
  He4: 4.00260325413,
  O16: 15.99491461957,
  Al27: 26.98153853,
  N14: 14.00307400443,
  Si28: 27.97692653465,
};
const restEnergy = (key) => massU[key] * 0.931494104 - nuclei[key].z * 0.000510999;
const COULOMB = 0.001439965; // alpha * hbar * c in GeV fm
const C = 299792458 * 1e15; // fm/s

// Mulberry32 with a separate stream per side. Changing the other ion, the
// viewing energy or the offset must not reshuffle the nucleons.
function random(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let n = Math.imul(state ^ (state >>> 15), state | 1);
    n ^= n + Math.imul(n ^ (n >>> 7), n | 61);
    return ((n ^ (n >>> 14)) >>> 0) / 4294967296;
  };
}

function side(key, seed, dy, otherRadius) {
  const ion = nuclei[key];
  const rand = random(seed);
  const nucleons = [];
  const participants = { a: 0, z: 0, n: 0 };
  const spectators = { a: 0, z: 0, n: 0 };
  let protonsLeft = ion.z;
  // Sample the volume, not a uniform radius. The 1 fm spacing keeps markers
  // visually distinct in 3D. It is a drawing convention, not a cross section.
  const coordinate = () => ion.r * (2 * rand() - 1);
  while (nucleons.length < ion.a) {
    const x = coordinate(),
      y = coordinate(),
      z = coordinate();
    if (x * x + y * y + z * z >= ion.r ** 2) continue;
    if (nucleons.some((p) => (p.x - x) ** 2 + (p.y - y) ** 2 + (p.z - z) ** 2 < 1)) continue;
    const proton = rand() < protonsLeft / (ion.a - nucleons.length);
    if (proton) protonsLeft--;
    // X runs along the beam. The full pass sweeps the opposite YZ disk.
    const participant = (y + dy) ** 2 + z * z < otherRadius ** 2;
    const counts = participant ? participants : spectators;
    counts.a++;
    if (proton) counts.z++;
    else counts.n++;
    nucleons.push({ x, y, z, proton, participant });
  }
  return { key, ...ion, nucleons, participants, spectators };
}

/**
 * Local coordinates in fm. The target is at the origin. The projectile center
 * travels along +X at Y=b. The same array index identifies each nucleon across
 * the sweep. A participant means projected overlap, not a confirmed interaction.
 * Discrete samples can give a grazing overlap with markers on only one side.
 *
 * gevPerN is kinetic energy per projectile nucleon in the target frame. Speed
 * is in fm/s. crossingTime is the time in seconds to travel a fixed distance
 * 2(Rp+Rt), even on a miss. These are rest-frame shapes. motion() gives their
 * longitudinal contraction for a selected frame. This reference interval is not a reaction lifetime.
 */
export function encounter(projectileKey, targetKey, offset, gevPerN, seed = 1) {
  for (const key of [projectileKey, targetKey]) {
    if (typeof key !== 'string' || !Object.hasOwn(nuclei, key))
      throw new RangeError('Unknown nucleus: ' + String(key));
  }
  if (!Number.isFinite(offset) || offset < 0 || offset > 1.5)
    throw new RangeError('Offset must be between 0 and 1.5');
  if (!Number.isFinite(gevPerN) || gevPerN <= 0)
    throw new RangeError('Kinetic energy must be positive in GeV per nucleon');
  if (!Number.isSafeInteger(seed)) throw new RangeError('Seed must be an integer');
  const p = nuclei[projectileKey],
    t = nuclei[targetKey];
  const radii = p.r + t.r;
  const b = offset * radii;
  const restGeV = restEnergy(projectileKey);
  const k = gevPerN / (restGeV / p.a);
  const gamma = 1 + k;
  // Equivalent to sqrt(1 - gamma^-2), without cancellation at low energy.
  const beta = Math.sqrt((k / gamma) * (1 + 1 / gamma));
  const speed = beta * C;
  return {
    projectile: side(projectileKey, seed, b, t.r),
    target: side(targetKey, seed ^ 0x9e3779b9, -b, p.r),
    offset,
    gevPerN,
    seed,
    b,
    beta,
    gamma,
    speed,
    crossingTime: (2 * radii) / speed,
  };
}

// Straight-line Coulomb impulse, target initially at rest. Integrate the
// transverse force k Z1 Z2 b / (b² + v²t²)^(3/2) and divide by the incident
// momentum. beta p c = K (1 + 1/gamma). Valid only as a small-angle scale.
// First-order lab estimate. motion() also rotates the outgoing CM momenta.
export function coulombDegrees({ offset, b, projectile, target, gamma, gevPerN }) {
  if (offset <= 1) return null;
  const betaPc = gevPerN * projectile.a * (1 + 1 / gamma);
  const angle = (2 * COULOMB * projectile.z * target.z) / (b * betaPc);
  return (angle * 180) / Math.PI;
}

// The maximum common X reach lies in the Z=0 plane. At each transverse
// ordinate the two ellipsoid half-chords add. Their sum is strictly concave,
// so the sign of its derivative brackets a unique maximum.
function contactDistance(rp, rt, b, cp, ct) {
  if (b >= rp + rt) return 0;
  if (b === 0) return rp * cp + rt * ct;
  let lo = Math.max(0, b - rp);
  let hi = Math.min(rt, b);
  const chord = (radius, y) => Math.sqrt(Math.max(0, (radius - y) * (radius + y)));
  for (let i = 0; i < 55; i++) {
    const y = (lo + hi) / 2;
    if (cp * (b - y) * chord(rt, y) > ct * y * chord(rp, b - y)) lo = y;
    else hi = y;
  }
  const y = (lo + hi) / 2;
  return cp * chord(rp, b - y) + ct * chord(rt, y);
}

// Initial signed velocities along X, followed by asymptotic outgoing velocities.
const incoming = (beta, gamma) => ({ beta, speed: beta * C, gamma, contraction: 1 / gamma });

// To first order the transverse force has profile (1 + (t/w)^2)^(-3/2).
// Its twice-integrated, normalized displacement is (t + hypot(t,w))/2.
// Interpolate the incoming/outgoing four-velocities using this displacement
// in a common affine parameter with scale tau. Eliminating that parameter
// gives w = tau*sqrt(gamma_in*gamma_out) in observer time. This keeps the
// two frames related by a Lorentz boost, including simultaneity and recoil.
// Only the asymptotes describe elastic momenta. This smooth bend omits
// longitudinal time delay and does not solve the full two-body field problem.
function trajectory(initial, y, tau, outX = initial.beta, outY = 0, outGamma = initial.gamma) {
  const dx = outX - initial.beta;
  const width = tau * Math.sqrt(initial.gamma * outGamma);
  return (t) => {
    const h = Math.hypot(t, width);
    const shift = width === 0 ? 0 : t < 0 ? (width * width) / (2 * (h - t)) : (t + h) / 2;
    const f = width === 0 ? 0 : shift / h;
    const contraction = Math.sqrt(
      (1 - f) / initial.gamma ** 2 + f / outGamma ** 2 + f * (1 - f) * (dx * dx + outY * outY),
    );
    return {
      x: C * (initial.beta * t + dx * shift),
      y: y + C * outY * shift,
      z: 0,
      vx: C * (initial.beta + dx * f),
      vy: C * outY * f,
      vz: 0,
      contraction,
      gamma: 1 / contraction,
    };
  };
}

/**
 * 'lab' is the initial target rest frame. 'cm' is a boost along X, with
 * zero incoming total momentum. Both use the nominal target center at t=0
 * as their origin. The incoming projectile asymptote has Y=b. Time zero is
 * closest approach on the undeflected paths. Lengths in fm, times in s.
 *
 * at((u - 0.5) * duration) spans three summed radii either side of zero in
 * unperturbed relative X. The closing rate in one frame is a coordinate
 * difference, not the speed measured by either ion. Stop overlapping paths
 * at contactTime. Later samples extrapolate free motion only. For oblique
 * encounters the first pair of touching points is frame dependent.
 * angle is the CM deflection in radians. projectileAngle is the asymptotic
 * deflection in the chosen frame. Both are null outside the miss model.
 *
 * CM kinematics from https://pdg.lbl.gov/2020/mobile/reviews/pdf/rpp2020-rev-kinematics-m.pdf
 * Transverse impulse from https://arxiv.org/pdf/hep-ph/9804348 (sec. 2).
 * For a miss, ignore screening, excitation, nuclear forces and diffuse edges.
 * The sharp cutoff at tangency is a convention. Near grazing it cannot
 * predict whether nuclei interact. No correction to the contact threshold.
 */
export function motion(event, frame = 'lab') {
  if (frame !== 'lab' && frame !== 'cm') throw new RangeError('Frame must be lab or cm');
  const { projectile: p, target: t, b, beta, gamma, offset } = event;
  const mp = restEnergy(p.key),
    mt = restEnergy(t.key);
  const labEnergy = gamma * mp;
  const labMomentum = beta * labEnergy; // p c in GeV
  const cmEnergy = Math.sqrt(mp ** 2 + mt ** 2 + 2 * mt * labEnergy);
  const boostBeta = labMomentum / (labEnergy + mt);
  const boostGamma = (labEnergy + mt) / cmEnergy;
  const pcm = (labMomentum * mt) / cmEnergy;
  const ep = Math.hypot(mp, pcm),
    et = Math.hypot(mt, pcm);
  const cm = frame === 'cm';
  const projectile = cm ? incoming(pcm / ep, ep / mp) : incoming(beta, gamma);
  const target = cm ? incoming(-pcm / et, et / mt) : incoming(0, 1);
  const closing = projectile.speed - target.speed;
  const duration = (6 * (p.r + t.r)) / closing;
  const contactTime =
    offset > 1
      ? null
      : offset === 1
        ? 0
        : -contactDistance(p.r, t.r, b, projectile.contraction, target.contraction) / closing;

  // First-order transverse impulse is unchanged by a longitudinal boost.
  // Rotate equal and opposite CM momenta. Boost only their changes to
  // avoid subtracting two large numbers for the initially resting target.
  const kick = offset > 1 ? (2 * COULOMB * p.z * t.z) / (b * beta) : 0; // GeV
  // Decline the approximation above 10% transverse momentum transfer.
  // This numerical limit is a modeling choice, not a physical boundary.
  const curved = offset > 1 && kick / pcm <= 0.1;
  const mode = offset <= 1 ? 'overlap' : curved ? 'coulomb' : 'outside-limit';
  const angle = curved ? Math.asin(kick / pcm) : null;
  let projectileAngle = null;
  let pathP = trajectory(projectile, b, 0),
    pathT = trajectory(target, 0, 0);
  if (curved) {
    const dp = -2 * pcm * Math.sin(angle / 2) ** 2;
    const dpx = cm ? dp : boostGamma * dp;
    const dE = cm ? 0 : boostBeta * dpx;
    const px = (cm ? pcm : labMomentum) + dpx;
    const tx = (cm ? -pcm : 0) - dpx;
    const pEnergy = (cm ? ep : labEnergy) + dE;
    const tEnergy = (cm ? et : mt) - dE;
    const tau = b / (gamma * beta * C);
    projectileAngle = Math.atan2(kick, px);
    pathP = trajectory(projectile, b, tau, px / pEnergy, kick / pEnergy, pEnergy / mp);
    pathT = trajectory(target, 0, tau, tx / tEnergy, -kick / tEnergy, tEnergy / mt);
  }
  return {
    frame,
    projectile,
    target,
    boostBeta,
    boostGamma,
    mode,
    curved,
    angle,
    projectileAngle,
    contactTime,
    start: -duration / 2,
    end: duration / 2,
    duration,
    at(t) {
      if (!Number.isFinite(t)) throw new RangeError('Time must be finite in seconds');
      return { projectile: pathP(t), target: pathT(t) };
    },
  };
}
