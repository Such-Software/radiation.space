// Single-vertex energy budgets, conditional on the chosen interaction.
// Energies are in keV and polar angles in degrees in the target rest frame.
// No cross sections, transport, detector response or branching probabilities.
const geant =
  'https://geant4.web.cern.ch/documentation/dev/prm_html/PhysicsReferenceManual/electromagnetic/gamma_incident/';
export const photonSources = [
  { title: 'Geant4 · Compton scattering', url: geant + 'compton/compton.html' },
  { title: 'Geant4 · Photoelectric effect', url: geant + 'photoelectric/photoelec.html' },
  {
    title: 'NIST · Silicon K edge',
    url: 'https://physics.nist.gov/PhysRefData/XrayMassCoef/ElemTab/z14.html',
  },
  { title: 'NIST XCOM · Pair production', url: 'https://physics.nist.gov/PhysRefData/Xcom/Text/chap3.html' },
  {
    title: 'PDG · Fixed-target kinematics, Eq. 49.3',
    url: 'https://pdg.lbl.gov/2024/reviews/rpp2024-rev-kinematics.pdf',
  },
  {
    title: 'NIST · Silicon isotope masses',
    url: 'https://physics.nist.gov/cgi-bin/Compositions/stand_alone.pl?ele=Si',
  },
  { title: 'NIST · CODATA constants', url: 'https://physics.nist.gov/cuu/Constants/Table/allascii.txt' },
];

export const electronRestKeV = 510.99895069;
export const siliconKKeV = 1.8389;
const atomicMassUnitKeV = 931494.10372;
const silicon28RestKeV = 27.97692653465 * atomicMassUnitKeV;
const pairRestKeV = 2 * electronRestKeV;

// Nuclear-field conversion on one initially stationary Si-28 atom. Treat the
// atom as an intact recoil partner with unchanged internal energy. In c=1 units
// s = M² + 2MEγ. At threshold √s = M + 2m, so recoil costs about 20 eV.
// A solid can exchange momentum with the lattice. Triplet production on a
// target electron is a separate channel with a different threshold.
export const pairThresholdKeV = pairRestKeV * (1 + electronRestKeV / silicon28RestKeV);

function checkEnergy(energyKeV) {
  if (!Number.isFinite(energyKeV) || energyKeV <= 0) {
    throw new RangeError('Photon energy must be positive and finite in keV.');
  }
}

// One free electron initially at rest. Neglect binding and initial electron
// momentum. The electron recoils on the opposite side of the beam from the
// scattered photon. Half angles preserve the energy transfer at small angles.
export function compton(energyKeV, angleDeg) {
  checkEnergy(energyKeV);
  if (!Number.isFinite(angleDeg) || angleDeg < 0 || angleDeg > 180) {
    throw new RangeError('The photon scattering angle must lie between 0° and 180°.');
  }
  const half = angleDeg * (Math.PI / 360);
  const alpha = energyKeV / electronRestKeV;
  const loss = alpha * (2 * Math.sin(half) ** 2);
  const photonKeV = energyKeV / (1 + loss);
  const electronKeV = photonKeV * loss;
  const electronAngleDeg =
    angleDeg === 0
      ? null
      : angleDeg === 180
        ? 0
        : (Math.atan2(Math.cos(half), (1 + alpha) * Math.sin(half)) * 180) / Math.PI;
  return { energyKeV, angleDeg, photonKeV, electronKeV, electronAngleDeg };
}

// K-shell photoionization only. Lower-energy photons can still ionize outer
// shells. Neglect recoil and leave relaxation (fluorescence or Auger emission)
// unresolved. The vacancy energy need not be absorbed in the same detector.
export function photoelectric(energyKeV) {
  checkEnergy(energyKeV);
  const allowed = energyKeV > siliconKKeV;
  return {
    energyKeV,
    allowed,
    bindingKeV: siliconKKeV,
    electronKeV: allowed ? energyKeV - siliconKKeV : null,
  };
}

// The available kinetic energy includes the recoil partner. Conservation alone
// cannot fix the individual energies or opening angle. Equality is the
// kinematic limit, with zero final-state phase space.
export function pair(energyKeV) {
  checkEnergy(energyKeV);
  const allowed = energyKeV >= pairThresholdKeV;
  return {
    energyKeV,
    allowed,
    thresholdKeV: pairThresholdKeV,
    restKeV: pairRestKeV,
    kineticKeV: allowed ? energyKeV - pairRestKeV : null,
  };
}
