// Teaching geometry only. The two sharp spheres travel on straight lines. Color the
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
 * 2(Rp+Rt), even on a miss. The drawing keeps spherical rest-frame shapes at
 * every energy. This reference interval is not a reaction lifetime.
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
  const restGeV = massU[projectileKey] * 0.931494104 - p.z * 0.000510999;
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
// No correction to the drawn paths, no nuclear forces, no recoil iteration.
export function coulombDegrees({ offset, b, projectile, target, gamma, gevPerN }) {
  if (offset <= 1) return null;
  const betaPc = gevPerN * 1000 * projectile.a * (1 + 1 / gamma);
  const angle = (2 * 1.439965 * projectile.z * target.z) / (b * betaPc);
  return (angle * 180) / Math.PI;
}
