"""Plasma populations: solar wind and the GEO worst case."""
import numpy as np
import pytest

from spacerad import plasma
from spacerad.constants import M_E, M_P

C_CM_S = 2.99792458e10


def density(E, flux, m):
    """Number density (cm^-3) of an isotropic population from its omnidirectional flux: n = integral of F / v."""
    v = np.sqrt(2 * E / m) * C_CM_S
    return np.trapezoid(flux / v, E)


def test_solar_wind_carries_the_ecss_densities_at_1_AU():
    """ECSS-E-ST-10-04C Table 8-2 means: n_p = 8.7 cm^-3, alpha/proton = 0.047."""
    E = np.logspace(-7, -1, 6000)
    sw = plasma.solar_wind(E, 1.0)
    assert density(E, sw['H'], M_P) == pytest.approx(8.7, rel=0.01)
    assert density(E, sw['He'], M_P) == pytest.approx(0.047 * 8.7, rel=0.01)
    assert density(E, sw['e-'], M_E) == pytest.approx(8.7 * (1 + 2 * 0.047), rel=0.01)   # charge neutrality


def test_solar_wind_protons_peak_near_the_bulk_flow_energy():
    """468 km/s protons carry about 1.1 keV."""
    E = np.logspace(-5, -1, 4000)
    peak_keV = E[np.argmax(plasma.solar_wind(E, 1.0)['H'] * E)] * 1e3
    assert 0.9 < peak_keV < 1.5


def test_solar_wind_density_falls_as_inverse_square():
    E = np.logspace(-7, -1, 6000)
    n1, n3 = (density(E, plasma.solar_wind(E, r)['H'], M_P) for r in (1.0, 3.0))
    assert n3 == pytest.approx(n1 / 9, rel=0.01)


def test_geo_worst_case_carries_the_ecss_densities():
    """ECSS-E-ST-10-04C Table 8-1: electrons 0.2 + 1.2 cm^-3, ions 0.6 + 1.3 cm^-3."""
    E = np.logspace(-7, 0, 8000)
    gp = plasma.geo_plasma(E)
    assert density(E, gp['e-'], M_E) == pytest.approx(1.4, rel=0.02)
    assert density(E, gp['H'], M_P) == pytest.approx(1.9, rel=0.02)


def test_solar_wind_ends_at_the_termination_shock():
    """Inside the shock the wind thins as r^-2; at and beyond it the model carries none."""
    E = np.logspace(-7, -1, 2000)
    inner = density(E, plasma.solar_wind(E, 50.0)['H'], M_P)
    assert inner > 0
    for r in (plasma.TERMINATION_SHOCK_AU, 172.0):
        sw = plasma.solar_wind(E, r)
        assert all(np.all(v == 0) for v in sw.values())
