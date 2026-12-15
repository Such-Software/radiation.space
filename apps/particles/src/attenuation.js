const nist = 'https://physics.nist.gov/PhysRefData/XrayMassCoef/';
export const attenuationSources = [
  { label: 'NIST · Silicon mass attenuation coefficients', url: nist + 'ElemTab/z14.html' },
  { label: 'NIST · Silicon density', url: nist + 'tab1.html' },
  { label: 'NIST · Exponential attenuation law', url: nist + 'chap2.html' },
];

// NIST tables 1 and 3, Z = 14. Convert MeV to keV and use total μ/ρ in cm²/g.
const siliconDensityGPerCm3 = 2.33;
const muMassByKeV = new Map([
  [10, 33.89],
  [20, 4.464],
  [50, 0.4385],
  [100, 0.1835],
  [200, 0.1275],
  [500, 0.08748],
  [1000, 0.06361],
]);
export const energies = Object.freeze([...muMassByKeV.keys()]);

// Normal incidence on uniform silicon. Transmission counts uncollided photons.
// A first interaction can be elastic scattering, so a detector signal is uncertain.
export function attenuation(energyKeV, thicknessUm) {
  const muMass = muMassByKeV.get(energyKeV);
  if (muMass === undefined) {
    throw new RangeError(`Photon energy must be one of ${energies.join(', ')} keV.`);
  }
  if (!Number.isFinite(thicknessUm) || thicknessUm < 0) {
    throw new RangeError('Silicon thickness must be finite and nonnegative in μm.');
  }

  const meanFreePathUm = 10_000 / (muMass * siliconDensityGPerCm3);
  const opticalDepth = thicknessUm / meanFreePathUm;
  const transmission = Math.exp(-opticalDepth);
  // Preserve small interaction probabilities when transmission rounds to one.
  const interaction = -Math.expm1(-opticalDepth);
  return { meanFreePathUm, transmission, interaction, muMass };
}
