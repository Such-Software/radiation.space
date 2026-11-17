/**
 * Shielding of a real habitat: a distribution of aluminum-equivalent depths over directions,
 * folded through the spherical-shell responses (sector shielding).
 *
 * A point inside a spacecraft sees a different depth of material in every direction. For an
 * isotropic environment the dose there is the solid-angle mean of the dose behind each depth:
 *
 *     D = ∫ D_shell(t) dF(t),
 *
 * where F(t) is the cumulative fraction of solid angle shielded by less than t and D_shell(t) is
 * the dose inside a spherical shell of areal thickness t. This is the standard sector method; it
 * treats each direction as if the whole shell had that thickness, which neglects scattering
 * between directions and the build-up of secondaries in the depth profile of a real structure.
 */

/**
 * A typical point inside the pressurized elements of the International Space Station. CAD and
 * sector analyses of the as-built station give a cumulative shielding-depth distribution with a
 * median between 50 and 60 g/cm² and 10 % and 90 % points of 10 and 100 g/cm² [ref:koontz_2005].
 *
 * Points are [t in g/cm² Al, cumulative fraction]. The median is taken at 55 g/cm². The two ends
 * are assumptions, not published values: 3 g/cm² as the thinnest path (pressure shell and debris
 * shield alone) and 200 g/cm², beyond which the dose no longer changes appreciably.
 */
export const ISS_INTERIOR = {
  id: 'iss',
  name: 'ISS interior, as built',
  points: [
    [3, 0],
    [10, 0.1],
    [55, 0.5],
    [100, 0.9],
    [200, 1],
  ],
};

/**
 * Discrete sectors of a cumulative depth distribution: F is interpolated linearly in log t
 * between the given points, and each segment is split into `perSegment` equal steps in log t.
 * Returns [{ t, w }] with t the geometric mid-depth of a sector in g/cm² and w its solid-angle
 * fraction; the weights sum to 1.
 */
export function sectors(dist, perSegment = 16) {
  const out = [];
  const pts = dist.points;
  for (let s = 0; s + 1 < pts.length; s++) {
    const [t0, F0] = pts[s],
      [t1, F1] = pts[s + 1];
    const r = Math.log(t1 / t0) / perSegment;
    for (let k = 0; k < perSegment; k++)
      out.push({ t: t0 * Math.exp((k + 0.5) * r), w: (F1 - F0) / perSegment });
  }
  return out;
}
