"""Atmospheric secondaries: albedo neutrons, albedo photons, splash and re-entrant charged particles."""
import numpy as np
import pytest

from spacerad import albedo
from spacerad.constants import R_EARTH_KM

E_N = np.logspace(-6, 3, 3000)      # 1 eV to 1 GeV


def neutron_flux(Rc, phi, lo, hi, alt=100.0):
    """Model albedo-neutron flux between lo and hi MeV (n cm^-2 s^-1)."""
    F = albedo.albedo_neutrons(E_N, [alt], [Rc], phi)[0]
    m = (E_N >= lo) & (E_N <= hi)
    return np.trapezoid(F[m], E_N[m])


# OGO-6, 1-10 MeV, Jun-Sep 1969 (Jenkins et al. 1971, JGR 76, 7470): the two fit anchors.
@pytest.mark.parametrize('Rc, measured', [(0.3, 0.28), (12.0, 0.035)])
def test_neutron_model_reproduces_its_ogo6_anchors(Rc, measured):
    assert neutron_flux(Rc, 839.0, 1, 10) == pytest.approx(measured, rel=0.02)


# Independent measurements: (label, Rc GV, phi MV, E_lo, E_hi MeV, altitude km, measured n cm^-2 s^-1)
INDEPENDENT = [
    ('Salyut-6 magnetic equator, 350 km', 13.0, 650.0, 1e-6, 5, 350.0, 0.06),
    ('Salyut-6 45 deg', 3.26, 650.0, 1e-6, 5, 350.0, 0.43),
    ('Salyut-6 60 deg', 0.81, 650.0, 1e-6, 5, 350.0, 0.58),
    ('balloon leakage 42 deg, solar minimum (PRL 20, 1048, 1968)', 4.6, 480.0, 1e-6, 20, 100.0, 0.36),
]


@pytest.mark.parametrize('label, Rc, phi, lo, hi, alt, measured', INDEPENDENT)
def test_neutron_model_is_within_30_percent_of_independent_measurements(label, Rc, phi, lo, hi, alt, measured):
    """Documented accuracy: within about 25 %. The worst of these four sits 25 % low."""
    assert neutron_flux(Rc, phi, lo, hi, alt) == pytest.approx(measured, rel=0.30)


# OGO-6 total leakage, 10 eV to 5 MeV, 1969 (Chupp et al. 1970): the model is about a third low here.
@pytest.mark.parametrize('Rc, measured', [(14.0, 0.08), (0.17, 0.80)])
def test_neutron_model_is_within_a_factor_1p6_of_the_ogo6_total_leakage(Rc, measured):
    assert 1 / 1.6 < neutron_flux(Rc, 840.0, 1e-5, 5) / measured < 1.6


def test_neutron_spectrum_is_continuous_at_its_breaks():
    for edge in (0.008, 0.9, 15.0, 70.0):
        lo, hi = albedo.neutron_shape(np.array([edge * (1 - 1e-7), edge * (1 + 1e-7)]))
        assert lo == pytest.approx(hi, rel=1e-4)
    assert np.all(albedo.neutron_shape(np.array([5e-7, 2000.0])) == 0)


def test_neutron_flux_falls_with_cutoff_altitude_and_solar_activity():
    by_cutoff = [neutron_flux(Rc, 600.0, 1, 10) for Rc in (0.5, 2.0, 5.0, 10.0, 15.0)]
    assert np.all(np.diff(by_cutoff) < 0)
    assert neutron_flux(3.0, 400.0, 1, 10) > neutron_flux(3.0, 1000.0, 1, 10)
    # inverse-square scaling from 100 km (ECSS-E-ST-10-04C Annex I.5)
    expected = ((R_EARTH_KM + 100.0) / (R_EARTH_KM + 1000.0)) ** 2
    assert neutron_flux(3.0, 600.0, 1, 10, alt=1000.0) / neutron_flux(3.0, 600.0, 1, 10) == pytest.approx(expected)


def test_orbit_neutrons_are_stronger_at_high_magnetic_latitude():
    F = albedo.albedo_neutrons_orbit(np.array([3.0]), [400.0, 400.0, 400.0], [0.0, 40.0, 70.0], 600.0)
    assert F.shape == (3, 1)
    assert F[0, 0] < F[1, 0] < F[2, 0]


def test_kole_model_is_available_as_published_and_limited_to_its_energy_range():
    F = albedo.albedo_neutrons_kole(np.array([0.001, 1.0, 2000.0]), [400.0], [60.0], 600.0)
    assert F[0, 0] == 0 and F[0, 2] == 0 and F[0, 1] > 0


def test_secondary_protons_are_continuous_at_100_MeV_and_absent_below_1_MeV():
    """The two branches of the Mizuno et al. (2004) spectrum meet at 100 MeV."""
    lo, hi = albedo.secondary_protons(np.array([99.9999, 100.0001]))
    assert lo == pytest.approx(hi, rel=0.01)
    assert albedo.secondary_protons(np.array([0.5]))[0] == 0


def test_secondary_positrons_outnumber_electrons_by_the_mizuno_ratio():
    E = np.array([5.0, 500.0, 5000.0])
    assert albedo.secondary_electrons(E, positron=True) == pytest.approx(3.33 * albedo.secondary_electrons(E))


def test_albedo_photons_are_finite_positive_and_weaker_at_high_cutoff_and_altitude():
    E = np.logspace(-2, 3, 60)
    F = albedo.albedo_photons(E, [400.0, 400.0, 20000.0], [2.0, 12.0, 2.0], 600.0)
    assert F.shape == (3, 60) and np.all(np.isfinite(F)) and np.all(F > 0)
    hard = E > 2.0                                    # the cutoff scaling applies above 1.85 MeV
    assert np.all(F[1, hard] < F[0, hard])
    assert np.all(F[2] < F[0])
