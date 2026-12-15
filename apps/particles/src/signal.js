const hartmann =
  'https://indico.cern.ch/event/1472419/contributions/6950754/attachments/3231403/5761541/EDIT2026_Silicon.pdf';
export const signalSources = [
  {
    label: 'U. Husemann · Silicon pair energy and mobilities',
    url: 'https://etpwww.etp.kit.edu/~husemann/talks/husemann_silicon_detector_technologies_20220407.pdf#page=18',
  },
  { label: 'F. Hartmann · Shockley-Ramo induced current', url: hartmann + '#page=41' },
  { label: 'NIST · Elementary charge', url: 'https://physics.nist.gov/cuu/Constants/Table/allascii.txt' },
];

const meanPairEv = 3.6;
const elementaryChargeFc = 1.602176634e-4;
// Our example holds the field fixed as thickness varies. At 300 K use the
// low-field approximation v = μE, converting cm/s to µm/ns.
const fieldVPerCm = 1000;
const electronUmPerNs = (1350 * fieldVPerCm) / 1e5;
const holeUmPerNs = (450 * fieldVPerCm) / 1e5;

// Instantaneous point deposit of ionizing energy in fully depleted planar
// silicon. Depth runs from the electron electrode (0) to the hole electrode (1).
// Mean yield, complete collection, no diffusion, trapping or readout shaping.
export function signal(energyKeV, thicknessUm, depthFraction) {
  if (!Number.isFinite(energyKeV) || energyKeV <= 0) {
    throw new RangeError('Deposited energy must be positive and finite in keV.');
  }
  if (!Number.isFinite(thicknessUm) || thicknessUm <= 0) {
    throw new RangeError('Silicon thickness must be positive and finite in µm.');
  }
  if (!Number.isFinite(depthFraction) || depthFraction < 0 || depthFraction > 1) {
    throw new RangeError('Depth must be a fraction from 0 to 1.');
  }

  const pairs = (energyKeV * 1000) / meanPairEv;
  const electronNs = (depthFraction * thicknessUm) / electronUmPerNs;
  const holeNs = ((1 - depthFraction) * thicknessUm) / holeUmPerNs;
  return {
    pairs,
    chargeFc: pairs * elementaryChargeFc,
    electronNs,
    holeNs,
    durationNs: Math.max(electronNs, holeNs),
    // Planar weighting field 1/d. Each carrier contributes distance traveled
    // divided by thickness d. Opposite signs and directions make the induced
    // charges add on one electrode, reaching one elementary charge per pair.
    sample(tNs) {
      if (!Number.isFinite(tNs)) throw new RangeError('Sample time must be finite in ns.');
      const t = Math.max(0, tNs);
      return {
        electron: t >= electronNs ? depthFraction : (t * electronUmPerNs) / thicknessUm,
        hole: t >= holeNs ? 1 - depthFraction : (t * holeUmPerNs) / thicknessUm,
      };
    },
  };
}
