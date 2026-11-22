"""Galactic cosmic rays: local interstellar spectra, force-field modulation, radial dependence."""
import os

import numpy as np
import pytest

from spacerad import gcr
from spacerad.constants import MASS_NUMBER, dR_dE, energy_from_rigidity, rigidity_GV


@pytest.fixture(scope='module')
def ams02(engine_dir):
    """AMS-02 proton flux, May 2011 to Nov 2013 (AMS Collaboration 2015, PRL 114, 171103,
    Supplemental Table I): geometric-mean rigidity (GV) and flux (m^-2 sr^-1 s^-1 GV^-1)."""
    d = np.loadtxt(os.path.join(engine_dir, 'validation', 'ams02_proton_2011_2013_PRL114_171103.csv'), delimiter=',')
    return np.sqrt(d[:, 0] * d[:, 1]), d[:, 2]


def model_per_GV(R, phi):
    """Model proton intensity in the units of the AMS table."""
    T = energy_from_rigidity(R, 1, 1)
    return gcr.force_field(1, T, phi) / dR_dE(T, 1, 1) * 1e4


def test_protons_match_ams02_above_3GV_with_neutron_monitor_phi(ams02):
    """Documented accuracy: within 10 % above 3 GV with the Usoskin et al. (2017) monthly phi."""
    R, flux = ams02
    tab = gcr._load_phi()
    months = (tab[:, 0] >= 2011 + 4 / 12) & (tab[:, 0] < 2013 + 11 / 12)
    model = np.mean([model_per_GV(R, p) for p in tab[months, 1]], axis=0)
    ratio = model / flux
    assert np.all(np.abs(ratio[R >= 3] - 1) < 0.10)
    # Below 3 GV the neutron-monitor phi leaves the model high by 12-35 % (documented, not hidden).
    low = (R >= 1) & (R < 3)
    assert np.all((ratio[low] > 1.0) & (ratio[low] < 1.40))


def test_protons_match_ams02_everywhere_with_refitted_phi(ams02):
    """With phi refitted to 670 MV the force field holds to about 10 % from 1 GV to 1.4 TV."""
    R, flux = ams02
    ratio = model_per_GV(R, 670.0) / flux
    assert np.all(np.abs(ratio - 1) < 0.12)


@pytest.mark.parametrize('Z', [-1, 1, 2, 8, 26])
def test_zero_modulation_returns_the_interstellar_spectrum(Z):
    T = np.logspace(1, 5, 50)
    assert np.allclose(gcr.force_field(Z, T, 0.0), gcr.lis(Z, T), rtol=1e-12)


@pytest.mark.parametrize('Z', [1, 2, 8, 26])
def test_stronger_modulation_lowers_the_intensity(Z):
    T = np.logspace(1, 4, 40)                    # 10 MeV/n to 10 GeV/n
    phis = [300.0, 500.0, 700.0, 900.0, 1200.0]
    j = np.array([gcr.force_field(Z, T, p) for p in phis])
    assert np.all(np.diff(j, axis=0) < 0)


def test_modulation_matters_less_at_high_energy():
    lo, hi = gcr.force_field(1, np.array([100.0, 1e5]), 400.0), gcr.force_field(1, np.array([100.0, 1e5]), 1000.0)
    suppression = hi / lo
    assert suppression[0] < 0.5 < 0.97 < suppression[1] < 1.0


def test_phi_falls_outward_and_vanishes_at_the_heliopause():
    r = np.array([0.3, 1.0, 5.0, 30.0, 80.0, 121.0, 122.0, 200.0])
    phi = np.array([gcr.phi_at_r(600.0, x) for x in r])
    assert phi[1] == pytest.approx(600.0)
    assert np.all(np.diff(phi) <= 0)
    assert phi[0] > 600.0
    assert phi[-2] == 0.0 and phi[-1] == 0.0


def test_radial_gradient_matches_the_calibration_measurement():
    """2.7 %/AU for 1.7 GV protons (De Simone et al. 2011), the value the radial model is tuned to."""
    T = energy_from_rigidity(1.7, 1, 1)
    j1, j2 = gcr.gcr_intensity(1, T, 450.0, 1.0), gcr.gcr_intensity(1, T, 450.0, 2.0)
    assert np.log(j2 / j1) == pytest.approx(0.027, rel=0.05)


def test_intensity_rises_outward():
    T = np.array([50.0, 300.0, 2000.0])
    j = np.array([gcr.gcr_intensity(1, T, 600.0, r) for r in (0.5, 1.0, 3.0, 10.0, 50.0)])
    assert np.all(np.diff(j, axis=0) > 0)


def test_phi_table_covers_the_neutron_monitor_era_and_refuses_outside_it():
    assert 200.0 < gcr.phi_for_date(1965.5) < 700.0          # a solar minimum
    assert 700.0 < gcr.phi_for_date(1990.5) < 1500.0         # a strong solar maximum
    for year in (1940.0, 2100.0):
        with pytest.raises(ValueError, match='phi'):
            gcr.phi_for_date(year)


def test_phi_table_keeps_table_2_and_reaches_the_published_months_after_it():
    """Usoskin et al. (2017) Table 2 values stay as printed (spot checks from the paper's table);
    the Oulu series adds the months after 2016 (December 2025: 908 MV, read 2026-11-22)."""
    tab = gcr._load_phi()
    at = {(int(x), int(round((x - int(x)) * 12 - 0.5)) + 1): v for x, v in tab}
    assert at[(1951, 2)] == 661 and at[(2009, 9)] == 389 and at[(2016, 12)] == 483
    assert at[(2025, 11)] == 952 and at[(2025, 12)] == 908
    months = sorted(at)
    assert all((b[0] * 12 + b[1]) - (a[0] * 12 + a[1]) == 1 for a, b in zip(months, months[1:]))


def test_phi_past_the_table_end_is_held_only_on_request():
    end = gcr._load_phi()[-1]
    with pytest.raises(ValueError, match='phi'):
        gcr.phi_for_date(end[0] + 1.0)
    assert gcr.phi_for_date(end[0] + 1.0, hold=True) == end[1]
    with pytest.raises(ValueError, match='phi'):
        gcr.phi_for_date(1900.0, hold=True)


def test_phi_record_names_the_month_and_how_old_a_held_value_is():
    from datetime import datetime, timezone
    r = gcr.phi_record(datetime(2026, 11, 22, tzinfo=timezone.utc))
    assert r == dict(phi=908.0, month='2025-12', age_days=325.0)       # 1 Jan 2026 to 22 Nov 2026
    r = gcr.phi_record(datetime(2025, 12, 31, 12))                      # naive means UTC
    assert r['month'] == '2025-12' and r['age_days'] == 0.0 and r['phi'] == 908.0
    r = gcr.phi_record(datetime(2003, 10, 29, 6, 15, tzinfo=timezone.utc))
    assert r['month'] == '2003-10' and r['age_days'] == 0.0
    assert r['phi'] == pytest.approx(gcr.phi_for_date(2003 + (301 + (6 + 0.25) / 24) / 365))


def test_browser_phi_table_holds_the_same_months_as_the_engine_table(repo_dir):
    """data/phi_monthly.json and the engine CSV come from one generator run; they must agree."""
    import json
    with open(os.path.join(repo_dir, 'data', 'phi_monthly.json')) as f:
        js = json.load(f)
    tab = gcr._load_phi()
    assert js['units'] == 'MV' and js['ref'] == 'usoskin_2017'
    assert len(js['mv']) == len(tab) and list(map(float, js['mv'])) == list(tab[:, 1])
    first = '%04d-%02d' % (int(tab[0, 0]), int(round((tab[0, 0] - int(tab[0, 0])) * 12 - 0.5)) + 1)
    assert js['first'] == first


def test_every_element_has_a_spectrum_and_iron_is_rarer_than_helium():
    T = np.array([1000.0])
    j = {Z: gcr.force_field(Z, T, 500.0)[0] for Z in range(1, 29)}
    assert all(np.isfinite(v) and v > 0 for v in j.values())
    assert j[1] > j[2] > j[8] > j[26] > j[27]


def test_rigidity_and_energy_are_inverse():
    for Z in (1, 2, 26):
        A = MASS_NUMBER[Z]
        E = np.logspace(0, 5, 30)
        assert np.allclose(energy_from_rigidity(rigidity_GV(E, Z, A), Z, A), E, rtol=1e-10)
