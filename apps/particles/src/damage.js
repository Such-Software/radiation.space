export const damageSources = [
  {
    label: 'Sandia · Silicon threshold (§4.5) and NRT model (Eq. 37)',
    url: 'https://www-nds.iaea.org/CRPdpa/Si/Griffin_SAND2016-2269.pdf#page=34',
  },
  {
    label: 'Nordlund et al. · Damage energy and NRT limits (Eq. 5)',
    url: 'https://www.mv.helsinki.fi/home/knordlun/pub/Nor18.pdf#page=16',
  },
];

// Sandia's effective threshold for silicon damage comparisons. Actual
// thresholds depend on the crystal direction and the defect considered.
const thresholdEv = 20.5;
const scatteringCorrection = 0.8;
const cascadeEv = (2 * thresholdEv) / scatteringCorrection;

// Norgett-Robinson-Torrens estimate for one recoil. Supply only the damage
// energy left after electronic losses. This function does no partitioning
// of incident or recoil energy. The estimate can be fractional and does
// not predict how many defects survive recombination.
export function damage(energyEv) {
  if (!Number.isFinite(energyEv) || energyEv < 0) {
    throw new RangeError('Damage energy must be finite and nonnegative in eV.');
  }
  const displacements = energyEv < thresholdEv ? 0 : Math.max(1, energyEv / cascadeEv);
  return { displacements, thresholdEv };
}
