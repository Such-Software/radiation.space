// The two species share an axial shape, with separate radial fits in fm.
// See tools/build-nuclear-density.py for the angular average and normalization.
import parameters from '../../data/nuclear-density.json' with { type: 'json' };

const y2 = Math.sqrt(5 / (16 * Math.PI));
const y4 = 3 / (16 * Math.sqrt(Math.PI));

export function nuclearProfile({ z, a }) {
  const row = parameters[1000 * z + a];
  if (!row) return null;
  const [beta2, beta4, rp, ap, p0, rn, an, n0] = row;

  // u = cos(theta) relative to the intrinsic symmetry axis. The signed
  // RIPL beta coefficients multiply real, unit-normalized harmonics.
  function shape(u) {
    const v = u * u;
    return 1 + beta2 * y2 * (3 * v - 1) + beta4 * y4 * (35 * v * v - 30 * v + 3);
  }
  const proton = (r, scale) => p0 / (1 + Math.exp((r - rp * scale) / ap));
  const neutron = (r, scale) => n0 / (1 + Math.exp((r - rn * scale) / an));
  // Both views of the individual species keep the same spatial scale.
  // A nonzero fourth-order term can put the widest point off the axes.
  let widest = 0;
  for (let i = 0; i <= 128; i++) widest = Math.max(widest, shape(i / 128));
  return {
    beta2,
    beta4,
    rp,
    ap,
    rn,
    an,
    p0,
    n0,
    shape,
    proton,
    neutron,
    radius: widest * Math.max(rp, rn),
  };
}
