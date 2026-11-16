"""Solar-flare neutrons: emission spectrum, decay in flight, flux modes."""
import numpy as np
import pytest

from spacerad import solar_neutrons


def test_emission_above_50_MeV_matches_the_1982_june_3_estimate():
    """About 2.2e29 neutrons sr^-1 above 50 MeV (Dunphy et al., as reported in Chupp 1998, NTRS 19990028009).
    Documented accuracy for these events: a factor of 2."""
    E = np.logspace(np.log10(50.0), 4, 4000)
    emitted = np.trapezoid(solar_neutrons.emission(E), E)
    assert 1 / 2 < emitted / 2.2e29 < 2


def test_fluence_at_1_AU_above_50_MeV_is_a_few_hundred_per_cm2():
    """About 270 cm^-2 for 1982 June 3 (ten times the 1991 June 11 upper limit of 27 cm^-2)."""
    E = np.logspace(np.log10(50.0), 4, 4000)
    fluence = np.trapezoid(solar_neutrons.spectrum(E, '1982jun03', 1.0, 'fluence'), E)
    assert 1 / 2 < fluence / 270.0 < 2


def test_only_a_few_percent_of_10_MeV_neutrons_survive_to_1_AU():
    assert 0.01 < solar_neutrons.survival(10.0, 1.0) < 0.05


def test_survival_rises_with_energy_and_falls_with_distance():
    E = np.array([10.0, 100.0, 1000.0])
    s = solar_neutrons.survival(E, 1.0)
    assert np.all(np.diff(s) > 0) and np.all((s > 0) & (s < 1))
    assert np.all(solar_neutrons.survival(E, 0.3) > s)
    assert np.all(solar_neutrons.survival(E, 5.0) < s)


def test_free_neutron_lifetime_is_the_particle_data_group_value():
    """878.4 s (Particle Data Group 2024); at rest-frame speeds the decay law reduces to exp(-t / tau)."""
    assert solar_neutrons.TAU_N == pytest.approx(878.4)


def test_flux_modes_and_presets():
    E = np.array([100.0])
    fluence = solar_neutrons.spectrum(E, '1982jun03', 1.0, 'fluence')
    assert solar_neutrons.spectrum(E, '1982jun03', 1.0, 'peak') == pytest.approx(fluence / solar_neutrons.PEAK_DURATION_S)
    assert solar_neutrons.spectrum(E, '1982jun03', 1.0, 'average', duration_h=2.0) == pytest.approx(fluence / 7200.0)
    # 2003 October 28 = 0.93 x the 1982 June 3 spectrum (Bieber et al. 2005)
    assert solar_neutrons.spectrum(E, '2003oct28', 1.0, 'fluence') == pytest.approx(0.93 * fluence)
    assert solar_neutrons.spectrum(E, 2.5, 1.0, 'fluence') == pytest.approx(2.5 * fluence)
    assert solar_neutrons.spectrum(E, None, 1.0, 'fluence') == 0


def test_nothing_outside_1_MeV_to_10_GeV():
    assert np.all(solar_neutrons.emission(np.array([0.5, 2e4])) == 0)
