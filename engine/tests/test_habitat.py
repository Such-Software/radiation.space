"""Habitat shielding: sectors of a depth distribution and the sector-folded dose."""
import re
from datetime import datetime, timezone

import numpy as np
import pytest

from spacerad import Conditions, Orbit, gcr, habitat, interplanetary, orbit_average, shielding


@pytest.fixture(scope='module')
def gcr_1AU(date):
    return interplanetary(1.0, Conditions(date=date, phi_MV=600, components=('gcr',), max_Z=8))


@pytest.fixture(scope='module')
def depth(gcr_1AU):
    return habitat.DepthDose(gcr_1AU)


def test_the_iss_interior_is_the_browser_models(repo_dir):
    """The distribution is typed in both languages: hold the Python copy to model/src/habitat.js."""
    with open('%s/model/src/habitat.js' % repo_dir) as f:
        js = f.read()
    block = js[js.index('export const ISS_INTERIOR'):]
    block = block[:block.index('};')]
    pts = [tuple(float(x) for x in m) for m in re.findall(r'\[\s*([\d.]+),\s*([\d.]+)\s*\]', block)]
    assert pts == [tuple(p) for p in habitat.ISS_INTERIOR['points']]
    assert "id: '%s'" % habitat.ISS_INTERIOR['id'] in block
    assert "name: '%s'" % habitat.ISS_INTERIOR['name'] in block


def test_sectors_cover_the_distribution():
    S = habitat.sectors(habitat.ISS_INTERIOR)
    assert len(S) == 4 * 16
    assert sum(w for _, w in S) == pytest.approx(1.0, abs=1e-12)
    t = [x for x, _ in S]
    assert t == sorted(t) and t[0] > 3 and t[-1] < 200
    # half the solid angle lies below the 55 g/cm2 median, 10 % below 10 g/cm2
    assert sum(w for x, w in S if x < 55) == pytest.approx(0.5, abs=1e-12)
    assert sum(w for x, w in S if x < 10) == pytest.approx(0.1, abs=1e-12)


def test_depth_dose_is_the_fold_at_a_shell_and_held_outside(gcr_1AU, depth):
    for t in (1.0, 10.0, 30.0):
        by, at = shielding.dose(shielding.fold(gcr_1AU, t))['by_species'], depth.at(t)
        assert set(at) == set(by)
        for sp in by:
            assert at[sp] == pytest.approx(by[sp], rel=1e-12)
    g = shielding.available()
    assert depth.at(g[0] / 3) == depth.shell(g[0])
    assert depth.at(g[-1] * 2) == depth.shell(g[-1])


def test_depth_dose_interpolates_log_log_between_shells(depth):
    a, b, m = depth.at(10.0), depth.at(30.0), depth.at(np.sqrt(10.0 * 30.0))
    for sp in m:
        for k in (0, 1):
            if sp in a and sp in b and a[sp][k] > 0 and b[sp][k] > 0:
                assert m[sp][k] == pytest.approx(np.sqrt(a[sp][k] * b[sp][k]), rel=1e-12)


def test_a_one_depth_habitat_is_a_shell(gcr_1AU, depth):
    one = dict(id='x', name='x', points=((10.0, 0.0), (10.0, 1.0)))
    d = habitat.habitat_dose(gcr_1AU, one, depth=depth)
    ref = shielding.dose(shielding.fold(gcr_1AU, 10.0))
    assert d['mGy_day'] == pytest.approx(ref['mGy_day'], rel=1e-12)
    assert d['mSv_day'] == pytest.approx(ref['mSv_day'], rel=1e-12)
    deeper = habitat.habitat_dose(gcr_1AU, one, extra=5.0, depth=depth)
    assert deeper['mGy_day'] == pytest.approx(
        sum(v[0] for v in depth.at(15.0).values()) * 86400e3, rel=1e-12)


def test_the_iss_interior_lies_between_its_thinnest_and_thickest_sectors(gcr_1AU, depth):
    d = habitat.habitat_dose(gcr_1AU, habitat.ISS_INTERIOR, depth=depth)
    shells = [sum(v[0] for v in depth.at(t).values()) * 86400e3 for t, _ in habitat.sectors(habitat.ISS_INTERIOR)]
    assert min(shells) <= d['mGy_day'] <= max(shells)
    assert set(d['by_species']) >= {'H', 'He', 'n'}
    assert d['Q'] > 1


@pytest.mark.irbem
@pytest.mark.parametrize('when, altitude_km, measured_uGy_day', [
    (datetime(2010, 7, 1, tzinfo=timezone.utc), 350.0, (195, 270)),
    (datetime(2012, 7, 1, tzinfo=timezone.utc), 400.0, (260, 360))])
def test_iss_interior_dose_lies_in_the_range_dosis_measured(when, altitude_km, measured_uGy_day):
    """DOSIS passive dosimeters in Columbus (Berger et al. 2016): absorbed dose over 11 locations.
    The model's one typical point should fall inside that spread, give or take 10 %. With the
    Armstrong & Colborn factor on, as it was by default until 2026-12-11, it sat 25 % above it."""
    year = when.year + 0.5
    res, _ = orbit_average(Orbit.circular(altitude_km, 51.6),
                           Conditions(date=when, phi_MV=gcr.phi_for_date(year), kp=2))
    model = habitat.habitat_dose(res, habitat.ISS_INTERIOR)['mGy_day'] * 1e3
    lo, hi = measured_uGy_day
    assert 0.9 * lo < model < 1.1 * hi


@pytest.mark.irbem
@pytest.mark.parametrize('when, altitude_km, solar, gcr_uGy_day, saa_uGy_day', [
    (datetime(2015, 4, 1, tzinfo=timezone.utc), 402.0, 'max', 102.0, 66.0),
    (datetime(2019, 4, 1, tzinfo=timezone.utc), 410.0, 'min', 123.0, 138.0)])
def test_cosmic_ray_and_trapped_dose_apart_agree_with_dostel(when, altitude_km, solar, gcr_uGy_day, saa_uGy_day):
    """DOSTEL in Columbus, absorbed dose in silicon outside and inside the South Atlantic Anomaly
    (Berger et al. 2020, Table 2; six-month means). Cosmic rays within 20 %, trapped protons from AP8
    as it is within 35 %; the Armstrong & Colborn factor of 2 puts the trapped part 60 to 70 % high."""
    phi = gcr.phi_for_date(when.year + 0.29)
    orbit = Orbit.circular(altitude_km, 51.6)

    def silicon(**kw):
        res, _ = orbit_average(orbit, Conditions(date=when, phi_MV=phi, kp=2, trapped_solar=solar, **kw))
        return habitat.habitat_dose(res, habitat.ISS_INTERIOR, target='Si')['mGy_day'] * 1e3
    assert silicon(components=('gcr', 'albedo', 'secondary')) == pytest.approx(gcr_uGy_day, rel=0.20)
    assert silicon(components=('trapped',)) == pytest.approx(saa_uGy_day, rel=0.35)
    assert silicon(components=('trapped',), trapped_correction='armstrong2000') > 1.5 * saa_uGy_day


@pytest.mark.parametrize('when, altitude_km, solar, gcr_uGy_day, saa_uGy_day', [
    (datetime(2015, 4, 1, tzinfo=timezone.utc), 402.0, 'max', 102.0, 66.0),
    (datetime(2019, 4, 1, tzinfo=timezone.utc), 410.0, 'min', 123.0, 138.0)])
def test_dostel_with_the_shielding_of_its_own_location(when, altitude_km, solar, gcr_uGy_day, saa_uGy_day):
    """The same comparison with the ray-traced shielding of the DOSTEL location (Rios 2017): cosmic
    rays within 8 %, trapped protons from AP8 as it is within 25 %."""
    phi = gcr.phi_for_date(when.year + 0.29)
    orbit = Orbit.circular(altitude_km, 51.6)

    def silicon(comp):
        res, _ = orbit_average(orbit, Conditions(date=when, phi_MV=phi, kp=2, trapped_solar=solar, components=comp))
        return habitat.habitat_dose(res, habitat.COLUMBUS_DOSTEL, target='Si')['mGy_day'] * 1e3
    assert silicon(('gcr', 'albedo', 'secondary')) == pytest.approx(gcr_uGy_day, rel=0.08)
    assert silicon(('trapped',)) == pytest.approx(saa_uGy_day, rel=0.25)


@pytest.mark.parametrize('when, altitude_km, solar, tld_uGy_day', [
    (datetime(1990, 4, 26, tzinfo=timezone.utc), 617.0, 'max', 2141.0),
    (datetime(1997, 2, 15, tzinfo=timezone.utc), 600.0, 'min', 2978.0)])
def test_shuttle_at_hubble_altitude_agrees_with_ap8_as_it_is(when, altitude_km, solar, tld_uGy_day):
    """TLD dose at dosimeter location 1 on STS-31 and STS-82 (Wilson et al. 2002, Table 5), behind the
    shielding of that location (Kim & Cucinotta 2006): AP8 as it is within 25 %, far off with a factor 2."""
    phi = gcr.phi_for_date(when.year + (when.month - 0.5) / 12)
    orbit = Orbit.circular(altitude_km, 28.5)

    def water(comp):
        res, _ = orbit_average(orbit, Conditions(date=when, phi_MV=phi, kp=2, trapped_solar=solar, components=comp))
        return habitat.habitat_dose(res, habitat.SHUTTLE_DLOC1)['mGy_day'] * 1e3
    cosmic, trapped = water(('gcr', 'albedo', 'secondary')), water(('trapped',))
    assert cosmic + trapped == pytest.approx(tld_uGy_day, rel=0.25)
    assert cosmic + 2 * trapped > 1.5 * tld_uGy_day
