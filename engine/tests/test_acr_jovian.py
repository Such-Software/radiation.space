"""Anomalous cosmic rays and Jovian electrons."""
import numpy as np
import pytest

from spacerad import acr, gcr, jovian

# HELIOS E6 oxygen at ~1 AU, 1975-77 (Marquardt et al. 2018, A&A 610, A42, Table 1):
# (E_lo, E_hi MeV/n, intensity cm^-2 s^-1 sr^-1 (MeV/n)^-1). The first two bins anchor the ACR fit.
HELIOS_ANCHORS = [(9, 13, 3.88e-6), (13, 28, 0.811e-6)]
HELIOS_INDEPENDENT = [(21, 48, 0.315e-6), (52, 83, 0.454e-6)]


def oxygen_total(lo, hi, phi=516.0):
    E = np.logspace(np.log10(lo), np.log10(hi), 300)
    return np.trapezoid(gcr.force_field(8, E, phi) + acr.intensity(8, E, phi), E) / (hi - lo)


@pytest.mark.parametrize('lo, hi, measured', HELIOS_ANCHORS)
def test_oxygen_reproduces_the_helios_bins_it_was_fitted_to(lo, hi, measured):
    assert oxygen_total(lo, hi) == pytest.approx(measured, rel=0.02)


@pytest.mark.parametrize('lo, hi, measured', HELIOS_INDEPENDENT)
def test_oxygen_is_within_a_factor_1p5_of_the_independent_helios_bins(lo, hi, measured):
    assert 1 / 1.5 < oxygen_total(lo, hi) / measured < 1.5


def test_acr_solar_cycle_factor_is_capped_and_falls_with_modulation():
    phis = np.array([300.0, 516.0, 650.0, 800.0, 950.0, 1100.0])
    f = np.array([acr.solar_factor(p) for p in phis])
    assert f[0] == 1.0 and f[1] == 1.0
    assert np.all(np.diff(f[1:]) < 0)
    # CREME96: a factor of about 500 between solar minimum and maximum (Tylka et al. 1997)
    assert 100 < 1 / f[-1] < 1000


def test_acr_radial_factor_is_continuous_and_rises_outward():
    assert acr.radial_factor(1.0) == pytest.approx(1.0)
    r = np.array([0.3, 0.999, 1.001, 4.999, 5.001, 14.999, 15.001, 89.9, 90.1, 120.0])
    f = np.array([acr.radial_factor(x) for x in r])
    assert np.all(np.diff(f) >= 0)
    for i in (1, 3, 5):
        assert f[i + 1] == pytest.approx(f[i], rel=2e-3)
    assert f[-1] == f[-2]


def test_acr_only_for_listed_elements_and_only_1_to_100_MeV_per_nucleon():
    E = np.array([0.5, 5.0, 50.0, 150.0])
    assert np.all(acr.intensity(6, E, 500.0) == 0)               # carbon is not an ACR species here
    j = acr.intensity(8, E, 500.0)
    assert j[0] == 0 and j[3] == 0 and j[1] > j[2] > 0
    assert acr.intensity(2, E, 500.0)[1] == pytest.approx(acr.ACR_RATIO[2] * j[1])


def test_acr_are_singly_charged_below_20_MeV_per_nucleon():
    low, high = acr.rigidity(8, 16, np.array([10.0, 30.0]))
    fully_stripped = np.sqrt(np.array([10.0, 30.0]) * (np.array([10.0, 30.0]) + 2 * 931.494102)) * 16 * 1e-3 / 8
    assert low == pytest.approx(8 * fully_stripped[0])
    assert high == pytest.approx(fully_stripped[1])


def test_jovian_electrons_are_normalized_at_1_MeV_and_1_AU():
    """350 e- m^-2 s^-1 sr^-1 MeV^-1 at 1 MeV, 1 AU (Nndanganeni & Potgieter 2018)."""
    assert jovian.intensity(1.0) * 1e4 == pytest.approx(350.0)
    assert np.all(jovian.intensity(np.array([0.05, 150.0])) == 0)


def test_jovian_intensity_peaks_at_jupiter():
    r = np.array([0.5, 1.0, 3.0, 5.2, 8.0, 20.0])
    f = np.array([jovian.radial_factor(x) for x in r])
    assert np.argmax(f) == 3
    # the Vogt et al. (2018) source value at the Jovian magnetosphere
    assert f[3] * jovian.J1AU_1MEV == pytest.approx(jovian.J_JUP_1MEV)


def test_jovian_connection_factor_averages_to_one_with_a_fourfold_swing():
    lon = np.arange(0.0, 360.0, 0.5)
    f = np.array([jovian.connection_factor(x, 1.0, 100.0) for x in lon])
    assert f.mean() == pytest.approx(1.0, abs=1e-3)
    assert f.max() / f.min() == pytest.approx(4.0, rel=0.02)


def test_jovian_factor_for_a_date_is_within_the_swing(date):
    f = jovian.factor_for(date)
    assert 0.4 < f < 1.7
