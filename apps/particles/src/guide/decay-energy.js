// Atomic mass excesses in keV. The missing free neutron row is from the
// same pinned LiveChart snapshot. Only quote well-resolved, positive Q.
const emittedMass = {
  n: [8071.31806, 0.00044],
  p: [7288.971064, 0.000013], // neutral H for atomic mass accounting
  α: [2424.91587, 0.00015],
};
export function decayEnergy(parent, daughter, mode) {
  if (!parent.mass || !daughter?.mass) return null;
  const products = mode.emit.map((symbol) => emittedMass[symbol]).filter(Boolean);
  const q =
    parent.mass[0] -
    daughter.mass[0] -
    products.reduce((sum, p) => sum + p[0], 0) -
    (mode.actor === 'beta_plus' ? 2 * 510.99895 : 0);
  const uncertainty = Math.hypot(parent.mass[1], daughter.mass[1], ...products.map((p) => p[1]));
  if (!(q > 10 * uncertainty)) return null;
  const digits = uncertainty > q * 0.005 ? 2 : 3;
  if (products.length === 1) {
    // Ground-state, nonrelativistic two-body estimate with masses proportional to A.
    const kinetic = (q * daughter.a) / parent.a;
    return { q, digits, kinetic, recoil: q - kinetic };
  }
  return { q, digits };
}
function energy(value, digits) {
  const mev = value >= 1000;
  return Number((mev ? value / 1000 : value).toPrecision(digits)) + (mev ? ' MeV' : ' keV');
}
export function energyCaption(budget, mode) {
  const { q, digits, kinetic, recoil } = budget;
  if (kinetic)
    return mode.emit[0] + ' ≈ ' + energy(kinetic, digits) + ' · recoil ≈ ' + energy(recoil, digits);
  if (mode.actor === 'beta_minus' || mode.actor === 'beta_plus')
    return mode.emit[0] + ' ceiling ≈ ' + energy(q, digits);
  return 'Available energy ≈ ' + energy(q, digits);
}
