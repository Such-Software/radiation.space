"""Orbit propagation, Earth rotation, Sun direction and planet positions."""
from datetime import datetime, timezone

import numpy as np
import pytest

from spacerad import Orbit, planets
from spacerad.constants import R_EARTH_KM
from spacerad.orbit import decimal_year, gmst_rad, jd, kepler_E, sun_eci


def test_julian_date_and_decimal_year():
    j2000 = datetime(2000, 1, 1, 12, tzinfo=timezone.utc)
    assert jd(j2000) == pytest.approx(2451545.0)
    assert jd(datetime(2000, 1, 1, 12)) == pytest.approx(2451545.0)            # naive datetimes are UTC
    assert decimal_year(datetime(2025, 1, 1, tzinfo=timezone.utc)) == pytest.approx(2025.0)
    assert decimal_year(datetime(2025, 7, 2, 12, tzinfo=timezone.utc)) == pytest.approx(2025.5, abs=1e-3)


def test_sidereal_time_at_j2000():
    """GMST at J2000.0 is 280.46061837 deg."""
    assert np.degrees(gmst_rad(2451545.0)) == pytest.approx(280.46061837, abs=1e-6)


def test_kepler_solver_satisfies_keplers_equation():
    M = np.linspace(0, 2 * np.pi, 50)
    for e in (0.0, 0.1, 0.74, 0.9):
        E = kepler_E(M, e)
        assert np.allclose(E - e * np.sin(E), M, atol=1e-10)


def test_low_orbit_period_and_radius():
    orb = Orbit.circular(400, 51.6)
    assert orb.period_s / 60 == pytest.approx(92.42, abs=0.05)
    s = orb.sample()
    assert np.allclose(s['alt'], 400.0, atol=1e-6)
    assert np.max(np.abs(s['lat'])) == pytest.approx(51.6, abs=0.2)             # reaches its inclination
    assert 0.25 < s['eclipsed'].mean() < 0.45                                   # about a third of a low orbit is in shadow


def test_geostationary_orbit_stays_over_its_longitude():
    orb = Orbit.geo(-75)
    s = orb.sample()
    assert np.all(s['lon'] == -75) and np.all(s['lat'] == 0)
    assert s['alt'][0] == pytest.approx(35786.0, abs=15.0)
    assert orb.period_s == pytest.approx(86164.0905, rel=1e-6)                  # one sidereal day


def test_eccentric_orbit_stays_between_perigee_and_apogee():
    orb = Orbit(600, 39500, 63.4, argp_deg=270)                                 # Molniya
    s = orb.sample()
    assert s['alt'].min() == pytest.approx(600.0, abs=2.0)
    assert s['alt'].max() == pytest.approx(39500.0, abs=2.0)
    r = np.linalg.norm(orb.eci(np.array([0.0, 1000.0, 20000.0])), axis=-1)
    assert np.all((r >= R_EARTH_KM + 600 - 1e-6) & (r <= R_EARTH_KM + 39500 + 1e-6))


def test_sun_direction_follows_the_seasons():
    solstice = jd(datetime(2025, 6, 21, tzinfo=timezone.utc))
    equinox = jd(datetime(2025, 3, 20, 9, tzinfo=timezone.utc))
    u, r = sun_eci(solstice)
    assert np.linalg.norm(u) == pytest.approx(1.0)
    assert np.degrees(np.arcsin(u[2])) == pytest.approx(23.44, abs=0.05)        # obliquity
    assert abs(np.degrees(np.arcsin(sun_eci(equinox)[0][2]))) < 0.1
    assert 1.014 < r < 1.018                                                    # near aphelion
    assert 0.982 < sun_eci(jd(datetime(2025, 1, 4, tzinfo=timezone.utc)))[1] < 0.985


def test_planet_positions_on_a_reference_date():
    """Known answers for 2026-11-14 (Standish & Williams elements; Earth agrees with the Sun ephemeris below)."""
    t = datetime(2026, 11, 14, tzinfo=timezone.utc)
    earth, jupiter = planets.heliocentric('earth', t), planets.heliocentric('jupiter', t)
    assert earth[:2] == pytest.approx([0.619, 0.772], abs=0.002)
    assert abs(earth[2]) < 1e-3
    assert jupiter[:2] == pytest.approx([-3.738, 3.783], abs=0.002)


def test_planets_agree_with_the_independent_sun_ephemeris():
    """The heliocentric Earth must point opposite to the geocentric Sun, at the same distance."""
    t = datetime(2026, 11, 14, tzinfo=timezone.utc)
    earth = planets.heliocentric('earth', t)
    u, r = sun_eci(jd(t))
    eps = np.radians(23.439)
    sun_ecliptic = np.array([u[0], u[1] * np.cos(eps) + u[2] * np.sin(eps)])
    assert np.linalg.norm(earth) == pytest.approx(r, abs=2e-4)
    assert earth[:2] / np.linalg.norm(earth[:2]) == pytest.approx(-sun_ecliptic / np.linalg.norm(sun_ecliptic), abs=0.01)


@pytest.mark.parametrize('planet, a_AU', [('mercury', 0.387), ('venus', 0.723), ('earth', 1.0), ('mars', 1.524),
                                          ('jupiter', 5.203), ('saturn', 9.537), ('uranus', 19.19), ('neptune', 30.07)])
def test_planets_stay_near_their_orbital_radius(planet, a_AU):
    e = planets.ELEMENTS[planet][0][1]
    for year in (1990, 2025, 2045):
        r = np.linalg.norm(planets.heliocentric(planet, datetime(year, 3, 1, tzinfo=timezone.utc)))
        assert a_AU * (1 - e) * 0.995 <= r <= a_AU * (1 + e) * 1.005
    assert 0 <= planets.longitude_deg(planet, datetime(2025, 1, 1, tzinfo=timezone.utc)) < 360
