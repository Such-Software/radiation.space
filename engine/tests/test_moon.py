"""The lunar surface and the ground under it (spacerad.moon) against LND on Chang'e 4."""
from datetime import datetime, timezone

import numpy as np
import pytest

from spacerad import Conditions, interplanetary, moon, shielding


@pytest.fixture(scope='module')
def free():
    return interplanetary(1.0, Conditions(date=datetime(2019, 2, 1, tzinfo=timezone.utc), phi_MV=436))


def test_surface_is_half_the_sky_plus_the_ground(free):
    top = moon.surface(free)
    assert np.allclose(top.data['H']['gcr'], 0.5 * free.data['H']['gcr'])
    assert 'moon' not in free.data['H']
    assert top.integral('n', 1, 1e4, 'moon') > 1           # there are no neutrons in quiet free space
    assert 'moon_sep' not in top.data['n']


def test_charged_dose_agrees_with_lnd(free):
    """Zhang et al. (2020): 10.2 +- 1.1 uGy/h in Si and 57.1 +- 10.6 uSv/h, behind about 1 g/cm2."""
    d = moon.surface_dose(free, 1.0)
    H = sum(v[1] for k, v in d['by_species'].items() if k not in ('n', 'gamma'))
    assert d['charged_Gy_s'] * 3600e6 / 1.30 == pytest.approx(10.2, abs=2 * 1.1)
    assert H * 3600e6 == pytest.approx(57.1, abs=2 * 10.6)


def test_the_dose_falls_slowly_in_the_first_meter_and_then_fast(free):
    def mSv_year(t):
        return shielding.dose(moon.under(free, t))['mSv_day'] * 365.25

    assert mSv_year(80) > 0.7 * mSv_year(40)
    assert mSv_year(350) < 0.4 * mSv_year(80)
    assert mSv_year(500) < 0.5 * mSv_year(350)


def test_monte_carlo_error_is_small(free):
    """Of the proton and helium part. The scatter of eight independent runs gives 2 to 6 % on the whole dose."""
    for t in (80, 170, 350):
        value, sigma = shielding.mc_error(moon.ions(free), t, moon.MATERIAL)['total']
        assert sigma < 0.2 * value, 't = %g: %.3g +- %.3g mSv/day' % (t, value, sigma)


def test_the_ground_is_counted_once(free):
    """The albedo summed over its sources is the fold of the summed sources."""
    F, oe = shielding._fold_one(moon.ions(free), 0.0, 'RegolithAlbedo')
    n = sum(v for (sp, _), v in F.items() if sp == 'n')
    m = (oe[:-1] >= 1) & (oe[1:] <= 1000)
    direct = np.sum((n * np.diff(oe))[m])
    lo, hi = oe[:-1][m][0], oe[1:][m][-1]
    assert moon.surface(free).binned([lo, hi], 'n', 'moon')[0] == pytest.approx(direct, rel=0.05)
