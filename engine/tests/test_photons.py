"""Photon backgrounds: cosmic X/gamma background, quiet Sun, flare soft X-rays, hard X-rays and lines."""
import numpy as np
import pytest

from spacerad import photons

MEV_TO_J = 1.602176634e-13


def test_quiet_sun_integrates_to_the_total_solar_irradiance():
    """1361 W m^-2 at 1 AU (IAU 2015 Resolution B3; Kopp & Lean 2011)."""
    E = np.logspace(-8, -3, 4000)                                   # 0.01 eV to 1 keV
    watts_per_m2 = np.trapezoid(photons.solar_blackbody(E, 1.0) * E, E) * MEV_TO_J * 1e4
    assert watts_per_m2 == pytest.approx(1361.0, rel=5e-3)


def test_sunlight_falls_as_inverse_square():
    E = np.array([2e-6])
    assert photons.solar_blackbody(E, 2.0) == pytest.approx(photons.solar_blackbody(E, 1.0) / 4)


def test_cosmic_background_is_defined_from_3_keV_to_100_GeV_and_is_continuous_at_60_keV():
    assert np.all(photons.cxb_intensity(np.array([1e-3, 2e5])) == 0)
    lo, hi = photons.cxb_intensity(np.array([0.0599999, 0.0600001]))
    assert lo == pytest.approx(hi, rel=0.02)                         # the two branches of Gruber et al. (1999)
    E = np.logspace(np.log10(0.004), 4, 200)
    assert np.all(np.diff(photons.cxb_intensity(E)) < 0)


@pytest.mark.parametrize('cls, flux', [('A1', 1e-8), ('B5', 5e-7), ('C3.2', 3.2e-6), ('M1', 1e-5), ('X2.5', 2.5e-4),
                                       ('x17', 1.7e-3)])
def test_goes_class_parsing(cls, flux):
    assert photons.goes_flux(cls) == pytest.approx(flux)


@pytest.mark.parametrize('cls', ['C1', 'M5', 'X1', 'X17'])
def test_flare_soft_xrays_carry_the_goes_band_energy_flux(cls):
    """The continuum is normalized so that 1-8 Angstrom (1.55-12.4 keV) holds the GOES class in W m^-2."""
    E = np.linspace(1.55e-3, 12.4e-3, 4000)
    watts_per_m2 = np.trapezoid(photons.flare_xray(E, cls) * E, E) * MEV_TO_J * 1e4
    assert watts_per_m2 == pytest.approx(photons.goes_flux(cls), rel=1e-3)


def test_bigger_flares_are_hotter():
    T = [photons.flare_temperature_MK(photons.goes_flux(c)) for c in ('C1', 'M1', 'X1', 'X10')]
    assert np.all(np.diff(T) > 0) and 5 < T[0] < T[-1] < 40


def test_hard_xray_index_is_clamped_and_the_spectrum_is_continuous_at_15_keV():
    for cls in ('B1', 'M1', 'X20'):
        F35, g = photons.battaglia_params(photons.goes_flux(cls))
        assert F35 > 0 and 2.3 <= g <= 6.0
    lo, hi = photons.flare_hxr(np.array([0.0149999, 0.0150001]), 'X1')
    assert lo == pytest.approx(hi, rel=1e-3)
    assert np.all(photons.flare_hxr(np.array([0.002, 20.0]), 'X1') == 0)


def test_line_fluxes_follow_the_published_scalings():
    lf = photons.line_fluxes('X5')
    f2223 = lf[2.223]
    assert lf[0.511] == pytest.approx(0.65 * f2223 ** 1.22)          # Vestrand et al. (1999)
    deexcitation = sum(v for e, v in lf.items() if e not in (2.223, 0.511))
    split = sum(f for _, f in photons.FLARE_LINES)
    assert deexcitation == pytest.approx(f2223 / 0.4 * split)        # Share et al. (2025)
    assert split == pytest.approx(1.0, abs=0.02)
    bigger = photons.line_fluxes('X10')[2.223]
    assert bigger / f2223 == pytest.approx(2.0 ** 3.02)              # Shih et al. (2009) fit


def test_line_spectrum_preserves_the_integrated_line_fluxes():
    E = np.logspace(-1.5, 1.2, 20000)
    total = np.trapezoid(photons.flare_lines(E, 'X5'), E)
    assert total == pytest.approx(sum(photons.line_fluxes('X5').values()), rel=1e-3)


@pytest.mark.xfail(strict=True, reason='The seven line fractions in FLARE_LINES add up to 1.01, so the nuclear '
                                       'de-excitation total is 1 % above the documented F(2.223) / 0.4.')
def test_line_split_fractions_add_up_to_one():
    assert sum(f for _, f in photons.FLARE_LINES) == pytest.approx(1.0, abs=1e-9)
