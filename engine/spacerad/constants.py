"""Physical constants and species metadata used across the package.

Unit conventions (used everywhere unless a docstring says otherwise)
--------------------------------------------------------------------
* Kinetic energy E: MeV (total) for e-, e+, p, n, photons;
  MeV/nucleon ("MeV/n") for nuclei Z >= 2.
* Differential *intensity* j: particles cm^-2 s^-1 sr^-1 MeV^-1 (MeV/n for nuclei).
* Differential *omnidirectional flux* F: particles cm^-2 s^-1 MeV^-1 (= integral of j over
  the open part of the sky; 4*pi*j for an isotropic, unshadowed environment).
* Rigidity R: GV.
"""
import numpy as np

# Rest energies (MeV)
M_P = 938.272088       # proton
M_N = 939.565420       # neutron
M_E = 0.51099895       # electron
M_U = 931.494102       # atomic mass unit

R_EARTH_KM = 6371.2    # IGRF reference radius
AU_KM = 1.495978707e8
R_SUN_KM = 6.957e5     # IAU 2015 nominal solar radius
TSI_1AU = 1361.0       # W m^-2, IAU 2015 B3 nominal / Kopp & Lean (2011)
T_SUN_K = 5772.0       # IAU 2015 B3 nominal effective temperature

K_B_KEV = 8.617333262e-8   # keV / K
H_KEV_S = 4.135667696e-18  # keV s
C_CM_S = 2.99792458e10
KEV_TO_ERG = 1.602176634e-9

ELEMENTS = ['H', 'He', 'Li', 'Be', 'B', 'C', 'N', 'O', 'F', 'Ne', 'Na', 'Mg', 'Al', 'Si',
            'P', 'S', 'Cl', 'Ar', 'K', 'Ca', 'Sc', 'Ti', 'V', 'Cr', 'Mn', 'Fe', 'Co', 'Ni']

# Representative mass numbers for GCR nuclei (dominant isotope; Be/B use the GCR isotopic mix).
MASS_NUMBER = {1: 1, 2: 4, 3: 7, 4: 9, 5: 11, 6: 12, 7: 14, 8: 16, 9: 19, 10: 20, 11: 23,
               12: 24, 13: 27, 14: 28, 15: 31, 16: 32, 17: 35, 18: 40, 19: 39, 20: 40,
               21: 45, 22: 48, 23: 51, 24: 52, 25: 55, 26: 56, 27: 59, 28: 58}


def symbol(Z):
    """Element symbol for atomic number Z (1 = 'H' ... 28 = 'Ni')."""
    return ELEMENTS[Z - 1]


def rigidity_GV(E_per_n_MeV, Z, A, m_per_n=None):
    """Magnetic rigidity (GV) of a fully stripped nucleus from kinetic energy per nucleon."""
    m = (M_P if Z == 1 else M_U) if m_per_n is None else m_per_n
    pc_per_n = np.sqrt(E_per_n_MeV * (E_per_n_MeV + 2.0 * m))  # MeV/c per nucleon
    return (A / abs(Z)) * pc_per_n * 1e-3


def energy_from_rigidity(R_GV, Z, A, m_per_n=None):
    """Inverse of rigidity_GV: kinetic energy per nucleon (MeV/n)."""
    m = (M_P if Z == 1 else M_U) if m_per_n is None else m_per_n
    pc_per_n = R_GV * 1e3 * abs(Z) / A
    return np.sqrt(pc_per_n ** 2 + m ** 2) - m


def dR_dE(E_per_n_MeV, Z, A, m_per_n=None):
    """dR/dE (GV per MeV/n)."""
    m = (M_P if Z == 1 else M_U) if m_per_n is None else m_per_n
    pc = np.sqrt(E_per_n_MeV * (E_per_n_MeV + 2.0 * m))
    return (A / abs(Z)) * 1e-3 * (E_per_n_MeV + m) / pc


def beta(E_MeV, m_MeV):
    """Speed v/c of a particle with kinetic energy E_MeV and rest energy m_MeV (both MeV)."""
    g = 1.0 + E_MeV / m_MeV
    return np.sqrt(1.0 - 1.0 / g ** 2)
