// Atomic mass excesses in keV. The missing free neutron row is from the
// same pinned LiveChart snapshot. Only quote well-resolved, positive Q.
const emittedMass = {
  n: [8071.31806, 0.00044],
  p: [7288.971064, 0.000013], // neutral H for atomic mass accounting
  α: [2424.91587, 0.00015],
};
const electron = 510.99895;
const atomicUnit = 931494.10242;
const atomicMass = (atom) => atom.a * atomicUnit + atom.mass[0];
export const positronThreshold = 2 * electron;
export function decayEnergy(parent, daughter, mode) {
  if (!parent.mass || !daughter?.mass) return null;
  const products = mode.emit.map((symbol) => emittedMass[symbol]).filter(Boolean);
  const q =
    parent.mass[0] -
    daughter.mass[0] -
    products.reduce((sum, p) => sum + p[0], 0) -
    (mode.actor === 'beta_plus' ? positronThreshold : 0);
  const uncertainty = Math.hypot(parent.mass[1], daughter.mass[1], ...products.map((p) => p[1]));
  if (!(q > 10 * uncertainty)) return null;
  const digits = uncertainty > q * 0.005 ? 2 : 3;
  if (mode.actor === 'beta_minus' || mode.actor === 'beta_plus') {
    // At the endpoint the neutrino carries vanishing energy. Use the
    // residual ion mass, neglecting electronic binding and neutrino mass.
    const residual = atomicMass(daughter) + (mode.actor === 'beta_plus' ? electron : -electron);
    const endpoint = (q * (2 * residual + q)) / (2 * (residual + q + electron));
    return { q, digits, endpoint, residual };
  }
  if (products.length === 1) {
    // Two-body ground-state estimate in the parent's rest frame.
    // Use the same neutral-atom mass convention as the Q value above.
    const kinetic = (q * (2 * atomicMass(daughter) + q)) / (2 * atomicMass(parent));
    return { q, digits, kinetic, recoil: q - kinetic };
  }
  return { q, digits };
}

// One allowed point in three-body phase space. For the chosen electron
// kinetic energy and opening angle, solve the recoil mass shell for Eν.
// This illustrates momentum balance without sampling a decay spectrum.
export function betaMomenta({ q, residual, endpoint }, cosine) {
  const kinetic = 0.38 * endpoint;
  const charged = Math.sqrt(kinetic * (kinetic + 2 * electron));
  const available = q - kinetic;
  const neutral =
    (available * (2 * residual + available) - charged ** 2) / (2 * (residual + available + charged * cosine));
  return { kinetic, charged, neutral, recoil: available - neutral };
}
export function energy(value, digits) {
  if (value < 1) return Number((value * 1000).toPrecision(digits)) + ' eV';
  const mev = value >= 1000;
  return Number((mev ? value / 1000 : value).toPrecision(digits)) + (mev ? ' MeV' : ' keV');
}
export function energyCaption(budget, mode) {
  const { q, digits, kinetic, recoil } = budget;
  if (kinetic)
    return mode.emit[0] + ' ≈ ' + energy(kinetic, digits) + ' · recoil ≈ ' + energy(recoil, digits);
  if (budget.endpoint) return mode.emit[0] + ' endpoint ≈ ' + energy(budget.endpoint, digits);
  return 'Available energy ≈ ' + energy(q, digits);
}
