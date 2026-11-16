"""Trapped radiation: AP8/AE8 through IRBEM, the low-altitude correction, trapped anomalous cosmic rays."""
import numpy as np
import pytest

from spacerad import acr, trapped


def band_flux(species, lo, hi, L, solar='min'):
    """Equatorial (B/B0 = 1) omnidirectional flux between lo and hi MeV, cm^-2 s^-1."""
    E = np.logspace(np.log10(lo), np.log10(hi), 24)
    return np.trapezoid(trapped.trapped_flux(species, E, np.ones_like(L), L, solar), E, axis=1)


@pytest.mark.irbem
def test_inner_belt_protons_peak_between_L_1p4_and_2():
    L = np.linspace(1.1, 7.0, 60)
    j = band_flux('p', 10, 100, L)
    assert 1.4 < L[np.argmax(j)] < 2.0
    assert j.max() > 1e4                                             # tens of MeV protons, cm^-2 s^-1
    assert j[L > 4].max() < 1e-3 * j.max()                           # no energetic protons in the outer zone


@pytest.mark.irbem
def test_outer_belt_electrons_peak_between_L_4_and_5p5():
    L = np.linspace(3.0, 9.0, 61)
    j = band_flux('e', 0.5, 2.0, L)
    assert 4.0 < L[np.argmax(j)] < 5.5


@pytest.mark.irbem
def test_flux_falls_along_the_field_line_away_from_the_equator():
    bb0 = np.array([1.0, 1.5, 3.0, 10.0])
    F = trapped.trapped_flux('p', np.array([30.0]), bb0, np.full_like(bb0, 1.6), 'min')[:, 0]
    assert np.all(np.diff(F) < 0)


@pytest.mark.irbem
def test_models_return_nothing_outside_their_energy_range():
    """AP8 covers 0.1-400 MeV and AE8 0.04-7 MeV; nothing is extrapolated."""
    p = trapped.trapped_flux('p', np.array([0.05, 10.0, 500.0]), [1.0], [1.6], 'min')[0]
    e = trapped.trapped_flux('e', np.array([0.02, 1.0, 10.0]), [1.0], [4.5], 'min')[0]
    assert p[0] == 0 and p[2] == 0 and p[1] > 0
    assert e[0] == 0 and e[2] == 0 and e[1] > 0


@pytest.mark.irbem
def test_solar_maximum_thins_the_low_inner_belt_protons():
    """AP8MAX is below AP8MIN at the inner edge of the belt, where the denser atmosphere removes protons."""
    L = np.array([1.2])
    assert band_flux('p', 10, 100, L, 'max')[0] < band_flux('p', 10, 100, L, 'min')[0]


def test_low_altitude_correction_doubles_protons_above_15_MeV_below_2000_km():
    """Armstrong & Colborn (2000): measured / AP8 is about 2 above 15 MeV in low orbit."""
    f = trapped.armstrong_factor(np.array([5.0, 10.0, 12.0, 15.0, 100.0]), np.array([400.0, 2000.0, 2500.0, 3000.0, 8000.0]))
    assert f.shape == (5, 5)
    assert np.all((f >= 1.0) & (f <= 2.0))
    assert np.all(f[:2, 3:] == 2.0)                                  # low altitude, high energy
    assert np.all(f[:, :2] == 1.0)                                   # 10 MeV and below untouched
    assert np.all(f[3:, :] == 1.0)                                   # 3000 km and above untouched
    assert 1.0 < f[0, 2] < 2.0 and 1.0 < f[2, 4] < 2.0               # the ramps


def test_trapped_anomalous_cosmic_rays_sit_in_a_narrow_shell_at_L_2():
    E = np.array([20.0])
    L = np.array([1.5, 1.9, 2.0, 2.1, 2.5])
    F = trapped.trapped_acr(8, E, L, np.full_like(L, 600.0), 500.0)[:, 0]
    assert np.argmax(F) == 2 and F[0] < 1e-3 * F[2] and F[4] < 1e-3 * F[2]
    # about 100 times the interplanetary ACR oxygen intensity (Leske et al. 1999); omni flux = 2 pi j
    interplanetary = acr.intensity(8, E, 500.0)[0]
    assert F[2] / (2 * np.pi) == pytest.approx(100 * interplanetary, rel=1e-6)


def test_trapped_anomalous_cosmic_rays_vanish_at_low_altitude_and_for_other_elements():
    E = np.array([20.0])
    assert trapped.trapped_acr(8, E, [2.0], [250.0], 500.0)[0, 0] == 0
    assert np.all(trapped.trapped_acr(26, E, [2.0], [600.0], 500.0) == 0)
    n_over_o = trapped.trapped_acr(7, E, [2.0], [600.0], 500.0)[0, 0] / trapped.trapped_acr(8, E, [2.0], [600.0], 500.0)[0, 0]
    assert n_over_o == pytest.approx(0.06)                           # half the interplanetary N/O ratio


@pytest.mark.xfail(strict=True, raises=FileNotFoundError,
                   reason='The no-IRBEM fallback reads spacerad/data/aep8_table.npz, which is not shipped. '
                          'core.py skips the trapped component without IRBEM, so only direct calls hit this.')
def test_trapped_flux_has_a_working_fallback_without_irbem(monkeypatch):
    monkeypatch.setattr(trapped, 'HAVE_IRBEM', False)
    monkeypatch.setattr(trapped, '_tab', None)
    F = trapped.trapped_flux('p', np.array([30.0]), [1.0], [1.6], 'min')
    assert F[0, 0] > 0
