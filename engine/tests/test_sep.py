"""Solar energetic particles: reference-event fluences, peak scaling, radial scaling, heavy ions."""
import numpy as np
import pytest

from spacerad import sep

# GOES event fluences above 10 and 30 MeV, cm^-2 (Cane et al. 2006 list, Caltech/SAMPEX data center)
GOES_FLUENCE = {'sep2000_jul14': (1.65e10, 4.31e9), 'sep2001_nov04': (1.52e10, 3.40e9),
                'sep2003_oct28': (1.17e10, 3.07e9), 'sep2005_jan20': (8.27e8, 4.10e8),
                'sep2006_dec13': (4.62e8, 1.67e8)}


@pytest.mark.parametrize('event', sorted(GOES_FLUENCE))
def test_band_fits_reproduce_goes_fluences_within_a_factor_1p5(event):
    """Documented accuracy: x0.7 to x1.4 on the >10 and >30 MeV fluences."""
    model = sep.integral_fluence(event, np.array([10.0, 30.0]))
    ratio = model / np.array(GOES_FLUENCE[event])
    assert np.all((ratio > 1 / 1.5) & (ratio < 1.5))


@pytest.mark.parametrize('event', sorted(sep.EVENTS))
def test_integral_fluence_falls_with_energy_and_spectrum_is_non_negative(event):
    E = np.logspace(0, 3, 200)
    F = sep.integral_fluence(event, E)
    assert np.all(np.diff(F) < 0)
    assert np.all(sep.differential_fluence(event, E) >= 0)


@pytest.mark.parametrize('event', ['sep2003_oct28', 'sep2005_jan20', 'sep1972_aug04'])
def test_differential_spectrum_integrates_back_to_the_integral_fluence(event):
    E = np.logspace(1, np.log10(sep.E_MAX), 4000)
    assert np.trapezoid(sep.proton_spectrum(event, E, 'fluence'), E) == pytest.approx(
        float(sep.integral_fluence(event, 10.0)), rel=5e-3)


@pytest.mark.parametrize('event', [k for k, v in sep.EVENTS.items() if v['peak_pfu']])
def test_peak_spectrum_carries_the_observed_peak_flux_above_10_MeV(event):
    """1 pfu = 1 proton cm^-2 s^-1 sr^-1, so the omnidirectional flux above 10 MeV is 4 pi pfu."""
    E = np.logspace(1, np.log10(sep.E_MAX), 4000)
    flux = np.trapezoid(sep.proton_spectrum(event, E, 'peak'), E)
    assert flux == pytest.approx(4 * np.pi * sep.EVENTS[event]['peak_pfu'], rel=5e-3)


def test_peak_mode_refuses_events_without_an_observed_peak():
    with pytest.raises(ValueError, match='peak'):
        sep.proton_spectrum('sep1989_sep29', np.array([30.0]), 'peak')


def test_average_mode_needs_a_duration_and_divides_by_it():
    E = np.array([30.0])
    with pytest.raises(ValueError, match='duration'):
        sep.proton_spectrum('sep2003_oct28', E, 'average')
    fluence = sep.proton_spectrum('sep2003_oct28', E, 'fluence')
    assert sep.proton_spectrum('sep2003_oct28', E, 'average', duration_h=48.0) == pytest.approx(fluence / (48 * 3600.0))


def test_radial_scaling_follows_ecss_inside_1_AU_and_is_flat_outside():
    """Fluence r^-2 inside 1 AU, x1 outside (ECSS-E-ST-10-04C 9.2.2d); peak flux r^-2.7 inside (Lario et al. 2006)."""
    E = np.array([30.0])
    f1 = sep.proton_spectrum('sep2003_oct28', E, 'fluence', r_AU=1.0)
    assert sep.proton_spectrum('sep2003_oct28', E, 'fluence', r_AU=0.5) == pytest.approx(f1 * 4.0)
    assert sep.proton_spectrum('sep2003_oct28', E, 'fluence', r_AU=3.0) == pytest.approx(f1)
    p1 = sep.proton_spectrum('sep2003_oct28', E, 'peak', r_AU=1.0)
    assert sep.proton_spectrum('sep2003_oct28', E, 'peak', r_AU=0.5) == pytest.approx(p1 * 0.5 ** -2.7)


def test_nothing_is_returned_outside_the_validity_range():
    E = np.array([0.5, 5.0, 3e4])
    f = sep.proton_spectrum('sep2003_oct28', E, 'fluence')
    assert f[0] == 0 and f[2] == 0 and f[1] > 0


def test_heavy_ions_follow_the_reames_abundances():
    E = np.array([20.0])
    p = sep.proton_spectrum('sep2003_oct28', E, 'peak')
    o = sep.ion_spectrum(8, 'sep2003_oct28', E, mode='peak')
    assert o / p == pytest.approx(sep.SEP_ABUND[8] / sep.SEP_ABUND[1])
    assert np.all(sep.ion_spectrum(3, 'sep2003_oct28', E, mode='peak') == 0)     # lithium is not listed


# Measured spectra ('rate' mode): integral intensity J(>E) at 1 AU in cm^-2 s^-1
BAND = dict(kind='band', band=[7.235e4, 1.572, 7.242, 0.1157])
TABLE = dict(kind='table', table=[[5, 1.184e6], [10, 5.265e5], [30, 8.897e4], [100, 5768], [500, 12.22]])


@pytest.mark.parametrize('spec', [BAND, TABLE], ids=['band', 'table'])
def test_rate_spectrum_integrates_back_to_its_integral_intensity(spec):
    E = np.logspace(1, np.log10(sep.E_MAX), 4000)
    assert np.trapezoid(sep.proton_spectrum(spec, E, 'rate'), E) == pytest.approx(
        float(sep.integral_fluence(spec, 10.0)), rel=5e-3)


def test_rate_table_passes_through_its_points_and_continues_as_an_exponential():
    t = np.array(TABLE['table'], float)
    assert np.allclose(sep.measured_integral(TABLE, t[:, 0]), t[:, 1], rtol=1e-12)
    ef = (500 - 100) / np.log(5768 / 12.22)                       # tail fitted to the top two points
    assert sep.measured_integral(TABLE, 700.0) == pytest.approx(12.22 * np.exp(-200 / ef))
    given = dict(TABLE, tail=50.0)
    assert sep.measured_integral(given, 600.0) == pytest.approx(12.22 * np.exp(-2.0))
    below = sep.proton_spectrum(TABLE, np.array([2.0, 4.9]), 'rate')
    assert np.all(below == 0)                                       # nothing below the lowest threshold


def test_rate_scales_like_the_peak_flux_inside_1_AU_and_is_flat_outside():
    E = np.array([30.0])
    f1 = sep.proton_spectrum(BAND, E, 'rate', r_AU=1.0)
    assert sep.proton_spectrum(BAND, E, 'rate', r_AU=0.5) == pytest.approx(f1 * 0.5 ** -2.7)
    assert sep.proton_spectrum(BAND, E, 'rate', r_AU=1.5) == pytest.approx(f1)


def test_rate_mode_and_measured_spectra_go_together():
    E = np.array([30.0])
    with pytest.raises(ValueError, match='rate'):
        sep.proton_spectrum(BAND, E, 'peak')
    with pytest.raises(ValueError, match='rate'):
        sep.proton_spectrum('sep2003_oct28', E, 'rate')


@pytest.mark.parametrize('bad', [
    dict(kind='band', band=[1e4, 2.0, 1.0, 0.1]),                  # g2 below g1
    dict(kind='band', band=[1e4, 1.0, 5.0]),                        # three parameters
    dict(kind='table', table=[[10, 100.0]]),                        # one point
    dict(kind='table', table=[[10, 100.0], [5, 10.0]]),             # energies not ascending
    dict(kind='table', table=[[10, 100.0], [30, 200.0]]),           # rising: no tail can be fitted
    dict(kind='power', index=3),
])
def test_malformed_measured_spectra_are_refused(bad):
    with pytest.raises(ValueError, match='SEP spectrum'):
        sep.check_measured(bad)


def test_measured_heavy_ions_follow_the_reames_abundances():
    E = np.array([20.0])
    p = sep.proton_spectrum(BAND, E, 'rate')
    assert sep.ion_spectrum(26, BAND, E, mode='rate') / p == pytest.approx(sep.SEP_ABUND[26] / sep.SEP_ABUND[1])


def test_a_measured_spectrum_runs_through_the_scenario_and_is_flagged():
    from spacerad import Conditions, interplanetary
    res = interplanetary(1.0, Conditions(phi_MV=600, sep_event=BAND, sep_mode='rate', components=('sep',)))
    assert res.integral('H', 10.0, comp='sep') == pytest.approx(float(sep.integral_fluence(BAND, 10.0)), rel=0.02)
    assert any('Measured SEP spectrum' in f for f in res.flags)
    assert res.meta['sep_event'] == 'measured (band)' and res.meta['sep_mode'] == 'rate'
