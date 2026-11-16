"""Jovian electrons: the dominant interplanetary electron population at ~0.2-25 MeV in the inner
heliosphere during quiet times.

Spectrum at 1 AU (synodic-period average), e- m^-2 s^-1 sr^-1 MeV^-1:
    j(E) = 350 (E/1 MeV)^-1.63 exp(-(E - 1 MeV)/9.4 MeV)
  * normalization: 1 MeV Jovian intensity at Earth ~350 (vs ~4 galactic), Jovian = galactic at
    ~30 MeV (Nndanganeni & Potgieter 2018, Astrophys. Space Sci., doi:10.1007/s10509-018-3377-z);
  * shape: the Vogt et al. (2018, A&A 613, A28, Eq. 11) source spectrum at the Jovian magnetosphere,
    1.029e4 (E/MeV)^-1.63 exp(-E/9.4 MeV), a power law with exponential cut-off fitted to Pioneer 10
    and Ulysses flybys; at 1 AU the ISEE-3 spectrum is a ~E^-1.5 power law to ~10 MeV cutting off by
    ~20-30 MeV (Moses 1987, ApJ 313, 471), consistent with this form.
Radial (azimuth-averaged) dependence: log-linear between 1 AU (350 at 1 MeV) and Jupiter's orbit
  (1.029e4, the Vogt source value): gradient ln(29.4)/4.2 AU = 0.80 /AU, mirrored beyond 5.2 AU and
  continued inside 1 AU. Crude; real intensities depend on magnetic connection to Jupiter.
Synodic (~13-month) modulation at a given position: factor exp(k cos D)/I0(k), D = angle between
  Jupiter's heliocentric longitude and the longitude where the Parker spiral through the observer
  crosses 5.2 AU (400 km/s wind). k = 0.69 gives a max/min ratio of 4 (assumed; 1-6 MeV quiet-time
  intensities at 1 AU vary by ~x10 including CIR effects, Mewaldt, Stone & Vogt 1976, JGR 81, 2397;
  13-month periodicity: McDonald et al. 1972, Chenette 1980 JGR 85, 2243; Moses 1987).
Valid ~0.2-40 MeV; zero outside 0.1-100 MeV. Quiet-time only (SEP electrons swamp it in events).
"""
import numpy as np

J1AU_1MEV = 350.0          # m^-2 s^-1 sr^-1 MeV^-1 at 1 MeV, 1 AU
INDEX, ECUT = 1.63, 9.4
J_JUP_1MEV = 1.029e4
R_JUP_AU = 5.2
GRAD = np.log(J_JUP_1MEV / J1AU_1MEV) / (R_JUP_AU - 1.0)
K_SYN = 0.69
OMEGA_SUN = 2.86e-6        # rad/s (sidereal, 25.4 d)
V_SW_KMS = 400.0
AU_KM = 1.495978707e8


def radial_factor(r_AU):
    """Azimuth-averaged radial scaling relative to 1 AU: log-linear rise to Jupiter's orbit (5.2 AU),
    mirrored beyond it. An assumption of this package; see the module docstring."""
    r = float(r_AU)
    if r <= R_JUP_AU:
        return float(np.exp(GRAD * (r - 1.0)))
    return float(np.exp(GRAD * (R_JUP_AU - 1.0) - GRAD * (r - R_JUP_AU)))


def connection_factor(obs_lon_deg, r_AU, jup_lon_deg):
    """Synodic modulation factor (mean 1 over longitude) for an observer at heliocentric longitude
    obs_lon_deg and distance r_AU, given Jupiter's longitude: exp(k cos D) / I0(k), D measured from
    the foot of the observer's Parker spiral (400 km/s wind) at 5.2 AU."""
    dphi = np.degrees(OMEGA_SUN * (R_JUP_AU - r_AU) * AU_KM / V_SW_KMS)   # spiral winds back (west)
    foot = (obs_lon_deg - dphi) % 360.0
    D = np.radians(jup_lon_deg - foot)
    return float(np.exp(K_SYN * np.cos(D)) / np.i0(K_SYN))


def intensity(E_MeV, r_AU=1.0, conn=1.0):
    """Jovian electron intensity, e- cm^-2 s^-1 sr^-1 MeV^-1, for 0.1-100 MeV (zero outside):
    Vogt et al. (2018) spectral shape normalized at 1 AU (Nndanganeni & Potgieter 2018)."""
    E = np.asarray(E_MeV, float)
    j = J1AU_1MEV * E ** -INDEX * np.exp(-(E - 1.0) / ECUT) * 1e-4
    j = np.where((E < 0.1) | (E > 100.0), 0.0, j)
    return j * radial_factor(r_AU) * conn


def factor_for(dt, r_AU=1.0, obs_lon_deg=None):
    """Connection factor for an observer at heliocentric longitude obs_lon_deg (default: Earth)."""
    from . import planets
    jl = planets.longitude_deg('jupiter', dt)
    if obs_lon_deg is None:
        obs_lon_deg = planets.longitude_deg('earth', dt)
    return connection_factor(obs_lon_deg, r_AU, jl)
