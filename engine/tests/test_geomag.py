"""Geomagnetic shielding: cutoff rigidity, penumbra, Earth shadow, magnetopause, L shells."""
import subprocess
import sys

import numpy as np
import pytest

from spacerad import geomag
from spacerad.constants import R_EARTH_KM


def test_cutoff_is_the_stormer_value_and_falls_with_L():
    L = np.array([1.0, 1.5, 2.0, 3.0, 4.0, 4.99])
    Rc = geomag.cutoff_rigidity(L, 0.0)
    assert Rc[0] == pytest.approx(14.5)                              # Rc = 14.5 GV / L^2
    assert Rc == pytest.approx(14.5 / L ** 2, rel=1e-6)
    assert np.all(np.diff(Rc) < 0)


def test_cutoff_stays_within_physical_bounds():
    L = np.linspace(0.9, 12.0, 200)
    Rc = geomag.cutoff_rigidity(L, 0.0, open_above_L5=False)
    assert np.all(Rc >= 0) and np.all(Rc[L >= 1] <= 14.5 + 1e-9)
    assert np.all(Rc[L < 1] <= 14.5 / 0.9 ** 2 + 1e-9)


def test_no_shielding_above_L5_when_requested():
    """ECSS-E-ST-10-04C 9.2.4 (Stassinopoulos & King)."""
    L = np.array([4.9, 5.1, 8.0])
    assert np.all(geomag.cutoff_rigidity(L, 0.0, open_above_L5=True)[1:] == 0)
    assert np.all(geomag.cutoff_rigidity(L, 0.0, open_above_L5=False) > 0)


def test_geomagnetic_activity_lowers_the_cutoff():
    L = np.array([1.5, 3.0, 4.5])
    assert np.all(geomag.cutoff_rigidity(L, 6.0) < geomag.cutoff_rigidity(L, 0.0))


def test_penumbra_transmission_is_a_step_centered_on_the_cutoff():
    R = np.array([0.1, 0.5, 1.0, 2.0, 10.0]) * 5.0
    T = geomag.transmission(R, 5.0)
    assert np.all((T >= 0) & (T <= 1)) and np.all(np.diff(T) > 0)
    assert T[2] == pytest.approx(0.5)
    assert T[0] < 1e-6 and T[-1] > 1 - 1e-6
    assert np.all(geomag.transmission(R, 0.0) == 1.0)                # no cutoff, no loss


def test_earth_blocks_half_the_sky_at_the_top_of_the_atmosphere_and_nothing_far_away():
    assert geomag.earth_solid_angle(R_EARTH_KM + geomag.H_ATM_KM) == pytest.approx(2 * np.pi)
    assert geomag.open_sky_fraction(R_EARTH_KM + geomag.H_ATM_KM) == pytest.approx(0.5)
    assert geomag.open_sky_fraction(60 * R_EARTH_KM) == pytest.approx(1.0, abs=1e-4)
    r = R_EARTH_KM + np.array([200.0, 400.0, 2000.0, 36000.0])
    assert np.all(np.diff(geomag.open_sky_fraction(r)) > 0)


def test_magnetopause_standoff_matches_shue_1997():
    """r0 = 11.4 Dp^(-1/6.6) Earth radii for Bz = 0 (Shue et al. 1997): 10.3 at 2 nPa."""
    assert geomag.magnetopause_r(0.0, 2.0, 0.0) == pytest.approx(11.4 * 2.0 ** (-1 / 6.6))
    assert geomag.magnetopause_r(0.0, 8.0, 0.0) < geomag.magnetopause_r(0.0, 2.0, 0.0)          # compression
    assert geomag.magnetopause_r(0.0, 2.0, -10.0) < geomag.magnetopause_r(0.0, 2.0, 0.0)        # erosion
    assert geomag.magnetopause_r(np.pi / 2, 2.0, 0.0) > geomag.magnetopause_r(0.0, 2.0, 0.0)    # flaring


def test_dipole_fallback_gives_L_equal_to_radius_on_the_magnetic_equator():
    lon = np.linspace(-180, 180, 73)
    L, bb0, mlat = geomag.dipole_L_BB0(np.full_like(lon, 1000.0), np.zeros_like(lon), lon)
    r = (R_EARTH_KM + 1000.0) / R_EARTH_KM
    assert np.all(L >= r - 1e-9) and np.all(bb0 >= 1 - 1e-9)
    i = np.argmin(np.abs(mlat))
    assert L[i] == pytest.approx(r, rel=2e-3) and bb0[i] == pytest.approx(1.0, abs=0.02)
    assert np.max(np.abs(mlat)) == pytest.approx(9.4, abs=1.0)      # tilt of the geomagnetic pole


@pytest.mark.irbem
def test_igrf_L_shells_are_sane_along_a_low_orbit():
    lat = np.linspace(-51, 51, 40)
    lon = np.linspace(-180, 180, 40)
    L, bb0, mlat = geomag.L_BB0(np.full(40, 400.0), lat, lon, 2025.0)
    assert np.all(np.isfinite(L)) and np.all(L > 0.9) and np.all(L < 10)
    assert np.all(bb0 >= 0.99)


@pytest.mark.irbem
def test_highest_cutoff_at_500_km_sits_over_southeast_asia():
    """Smart & Shea grids give about 15-17 GV over SE Asia at ISS altitudes."""
    lat = np.arange(-60.0, 61.0, 6.0)
    lon = np.arange(-180.0, 180.0, 12.0)
    LA, LO = np.meshgrid(lat, lon, indexing='ij')
    L, _, _ = geomag.L_BB0(np.full(LA.size, 500.0), LA.ravel(), LO.ravel(), 2025.0)
    Rc = geomag.cutoff_rigidity(L, 0, open_above_L5=False).reshape(LA.shape)
    i = np.unravel_index(np.argmax(Rc), Rc.shape)
    assert 14.0 < Rc[i] < 17.5
    assert -10 <= LA[i] <= 25 and 70 <= LO[i] <= 130


@pytest.mark.irbem
def test_L_shell_lookup_is_safe_in_a_script_without_a_main_guard(tmp_path, engine_dir):
    """Regression: SpacePy starts a process pool for large inputs. Where processes are spawned (macOS,
    Windows) each worker re-imports the calling script, so an unguarded script re-ran itself in every
    worker and never finished. The lookup must stay in the calling process."""
    script = tmp_path / 'unguarded.py'
    script.write_text(
        'import sys\n'
        'sys.path.insert(0, %r)\n'
        'import numpy as np\n'
        'from spacerad import geomag\n'
        'n = 2000\n'
        'L, bb0, _ = geomag.L_BB0(np.full(n, 500.0), np.linspace(-60, 60, n), np.linspace(-180, 180, n), 2025.0)\n'
        'print("RESULT", len(L))\n' % engine_dir)
    run = subprocess.run([sys.executable, str(script)], capture_output=True, text=True, timeout=120,
                         env={'PYTHONDONTWRITEBYTECODE': '1', 'PATH': ''})
    assert run.returncode == 0, run.stderr[-2000:]
    assert run.stdout.count('RESULT') == 1, 'the script body ran %d times' % run.stdout.count('RESULT')
