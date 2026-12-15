export const powerSources = [
  {
    label: 'NIST · Becquerels and watts (Table 3)',
    url: 'https://www.nist.gov/pml/special-publication-811/nist-guide-si-chapter-4-two-classes-si-units-and-si-prefixes',
  },
  {
    label: 'NIST · Electron volts to joules',
    url: 'https://physics.nist.gov/cuu/Constants/Table/allascii.txt',
  },
  {
    label: 'DOE · Energy carried away by neutrinos',
    url: 'https://www.energy.gov/science/articles/big-questions-mary-bishai-mining-neutrinos',
  },
];

const joulesPerKeV = 1.602176634e-16;

// Average power at the supplied decay rate. Sum available particle energies
// per decay and average over decay branches, excluding neutrinos and antineutrinos.
// The assumed net efficiency includes escape and conversion losses.
export function power(activityBq, meanKeV, efficiencyPercent) {
  if (!Number.isFinite(activityBq) || activityBq < 0) {
    throw new RangeError('Activity must be finite and nonnegative in Bq.');
  }
  if (!Number.isFinite(meanKeV) || meanKeV < 0) {
    throw new RangeError('Mean energy per decay must be finite and nonnegative in keV.');
  }
  if (!Number.isFinite(efficiencyPercent) || efficiencyPercent < 0 || efficiencyPercent > 100) {
    throw new RangeError('Net efficiency must be between 0% and 100%.');
  }

  const joulesPerDecay = meanKeV * joulesPerKeV;
  const radiantW = activityBq * joulesPerDecay;
  if (!Number.isFinite(radiantW)) throw new RangeError('Emitted power exceeds the numeric range.');
  const electricW = radiantW * (efficiencyPercent / 100);
  return { radiantW, electricW };
}
