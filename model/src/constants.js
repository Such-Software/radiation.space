/**
 * Physical constants, species tables and the shared energy grid.
 *
 * Unit conventions, used by every module unless a function says otherwise:
 *   - Energy E: kinetic. MeV for photons, neutrons, electrons, positrons and protons;
 *     MeV per nucleon (MeV/n) for nuclei with Z >= 2.
 *   - Differential intensity j: particles cm^-2 s^-1 sr^-1 MeV^-1 (per MeV/n for nuclei).
 *   - Omnidirectional flux F: particles cm^-2 s^-1 MeV^-1, the integral of j over the open sky
 *     (4 pi j for an isotropic, unshadowed population).
 *   - Rigidity R: GV. Modulation potential phi: MV.
 *   - Distance: km near Earth, AU in the heliosphere.
 */

/**
 * Rest masses (MeV): proton, atomic mass unit, electron. R_E is the Earth reference radius (km) used
 * by the IGRF; AU_KM is the astronomical unit (km).
 */
export const M_P = 938.272088,
  M_U = 931.494102,
  M_E = 0.51099895,
  R_E = 6371.2,
  AU_KM = 1.495978707e8;

/**
 * Solar radius (km) and effective temperature (K), the IAU 2015 Resolution B3 nominal values
 * [ref:prsa_2016]; Boltzmann constant (keV/K); Planck constant (keV s); speed of light (cm/s).
 */
export const R_SUN = 6.957e5,
  T_SUN = 5772.0,
  K_B = 8.617333262e-8,
  H_KEV = 4.135667696e-18,
  C_CM = 2.99792458e10;

/** One keV in erg, and the speed of light in km/s. */
export const KEV_ERG = 1.602176634e-9,
  C_KMS = 299792.458;

/** Element symbols for Z = 1..28 (index Z - 1). These are also the species keys of a result. */
export const EL = [
  'H',
  'He',
  'Li',
  'Be',
  'B',
  'C',
  'N',
  'O',
  'F',
  'Ne',
  'Na',
  'Mg',
  'Al',
  'Si',
  'P',
  'S',
  'Cl',
  'Ar',
  'K',
  'Ca',
  'Sc',
  'Ti',
  'V',
  'Cr',
  'Mn',
  'Fe',
  'Co',
  'Ni',
];

/** Mass number used for each element, indexed by Z (index 0 is unused). */
export const A_OF = [
  0, 1, 4, 7, 9, 11, 12, 14, 16, 19, 20, 23, 24, 27, 28, 31, 32, 35, 40, 39, 40, 45, 48, 51, 52, 55, 56, 59,
  58,
];

/** n logarithmically spaced values from 10^a to 10^b inclusive. */
export const logspace = (a, b, n) =>
  Array.from({ length: n }, (_, i) => Math.pow(10, a + ((b - a) * i) / (n - 1)));

/**
 * The shared energy grid: 601 points from 1e-7 to 1e5 MeV, 50 per decade. Every spectrum in a
 * result is sampled on it. It matches DEFAULT_E in the Python reference engine.
 */
export const E_GRID = logspace(-7, 5, 601);
