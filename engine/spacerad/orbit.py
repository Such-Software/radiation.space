"""Two-body orbit propagation, Earth rotation and a low-precision Sun ephemeris.

Accuracy is matched to the environment models (positions to ~km, Sun direction to ~0.01 deg):
* Kepler propagation, no J2/drag (so RAAN does not precess; sample enough time to cover
  Earth rotation instead).
* GMST: IAU 1982 expression.  Sun: Astronomical Almanac low-precision formulae.
"""
import numpy as np
from datetime import datetime, timezone
from .constants import R_EARTH_KM

MU = 398600.4418  # km^3 s^-2


def jd(dt):
    """Julian date of a datetime (naive datetimes are taken as UTC)."""
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return 2440587.5 + dt.timestamp() / 86400.0


def decimal_year(dt):
    """Decimal year of a datetime (naive datetimes are taken as UTC)."""
    y = dt.year
    t0 = datetime(y, 1, 1, tzinfo=timezone.utc)
    t1 = datetime(y + 1, 1, 1, tzinfo=timezone.utc)
    dt = dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)
    return y + (dt - t0).total_seconds() / (t1 - t0).total_seconds()


def gmst_rad(jdut):
    """Greenwich mean sidereal time (rad) at Julian date jdut; linear IAU 1982 expression."""
    d = jdut - 2451545.0
    return np.radians((280.46061837 + 360.98564736629 * d) % 360.0)


def sun_eci(jdut):
    """Unit vector to the Sun (ECI, mean equator/equinox of date) and distance in AU."""
    n = jdut - 2451545.0
    L = np.radians((280.460 + 0.9856474 * n) % 360)
    g = np.radians((357.528 + 0.9856003 * n) % 360)
    lam = L + np.radians(1.915) * np.sin(g) + np.radians(0.020) * np.sin(2 * g)
    eps = np.radians(23.439 - 4.0e-7 * n)
    R = 1.00014 - 0.01671 * np.cos(g) - 0.00014 * np.cos(2 * g)
    u = np.stack([np.cos(lam), np.cos(eps) * np.sin(lam), np.sin(eps) * np.sin(lam)], -1)
    return u, R


def kepler_E(M, e):
    """Eccentric anomaly (rad) from mean anomaly M (rad, array) and eccentricity e, by Newton iteration."""
    E = M.copy() if e < 0.8 else np.full_like(M, np.pi)
    for _ in range(30):
        E = E - (E - e * np.sin(E) - M) / (1 - e * np.cos(E))
    return E


class Orbit:
    """Keplerian orbit. Angles in degrees, altitudes in km."""

    def __init__(self, perigee_alt_km, apogee_alt_km=None, inc_deg=0.0, raan_deg=0.0,
                 argp_deg=0.0, M0_deg=0.0, epoch=None, name=None):
        apogee_alt_km = perigee_alt_km if apogee_alt_km is None else apogee_alt_km
        rp, ra = R_EARTH_KM + perigee_alt_km, R_EARTH_KM + apogee_alt_km
        self.a = 0.5 * (rp + ra)
        self.e = (ra - rp) / (ra + rp)
        self.i, self.raan, self.argp, self.M0 = map(np.radians, (inc_deg, raan_deg, argp_deg, M0_deg))
        self.epoch = epoch or datetime(2025, 1, 1, tzinfo=timezone.utc)
        self.period_s = 2 * np.pi * np.sqrt(self.a ** 3 / MU)
        self.name = name or 'orbit %g x %g km, i=%g' % (perigee_alt_km, apogee_alt_km, inc_deg)

    @classmethod
    def circular(cls, alt_km, inc_deg, **kw):
        """Circular orbit at altitude alt_km and inclination inc_deg."""
        return cls(alt_km, alt_km, inc_deg, **kw)

    @classmethod
    def geo(cls, lon_deg=0.0, epoch=None):
        """Geostationary orbit parked at east longitude lon_deg."""
        a = (MU * (86164.0905 / (2 * np.pi)) ** 2) ** (1 / 3)
        o = cls(a - R_EARTH_KM, a - R_EARTH_KM, 0.0, epoch=epoch, name='GEO %g E' % lon_deg)
        o._geo_lon = lon_deg
        return o

    def eci(self, t_s):
        """Position (km, ECI) at times t_s (s after the epoch), shape (..., 3)."""
        t = np.asarray(t_s, float)
        n = np.sqrt(MU / self.a ** 3)
        M = (self.M0 + n * t) % (2 * np.pi)
        E = kepler_E(M, self.e)
        nu = 2 * np.arctan2(np.sqrt(1 + self.e) * np.sin(E / 2), np.sqrt(1 - self.e) * np.cos(E / 2))
        r = self.a * (1 - self.e * np.cos(E))
        u = self.argp + nu
        cO, sO, ci, si = np.cos(self.raan), np.sin(self.raan), np.cos(self.i), np.sin(self.i)
        x = r * (cO * np.cos(u) - sO * np.sin(u) * ci)
        y = r * (sO * np.cos(u) + cO * np.sin(u) * ci)
        z = r * (np.sin(u) * si)
        return np.stack([x, y, z], -1)

    def sample(self, duration_s=None, step_s=None):
        """Return dict with t (s), datetimes, ECI, geodetic-ish (spherical) alt/lat/lon, sun info."""
        if duration_s is None:
            duration_s = 86400.0 if self.period_s < 86400 else 3 * self.period_s
        if step_s is None:
            step_s = min(60.0, self.period_s / 200.0)
        t = np.arange(0.0, duration_s, step_s)
        jd0 = jd(self.epoch)
        jdt = jd0 + t / 86400.0
        if hasattr(self, '_geo_lon'):
            lon = np.full_like(t, self._geo_lon); lat = np.zeros_like(t)
            rr = np.full_like(t, self.a)
            th = gmst_rad(jdt) + np.radians(lon)
            X = np.stack([rr * np.cos(th), rr * np.sin(th), np.zeros_like(t)], -1)
        else:
            X = self.eci(t)
            rr = np.linalg.norm(X, axis=-1)
            th = gmst_rad(jdt)
            xe = np.cos(th) * X[:, 0] + np.sin(th) * X[:, 1]
            ye = -np.sin(th) * X[:, 0] + np.cos(th) * X[:, 1]
            lon = np.degrees(np.arctan2(ye, xe))
            lat = np.degrees(np.arcsin(X[:, 2] / rr))
        su, sR = sun_eci(jdt)
        cosang = np.sum(X * su, -1) / rr                 # angle sat-Earth-Sun
        # cylindrical Earth shadow
        perp = np.sqrt(np.maximum(rr ** 2 - (cosang * rr) ** 2, 0))
        eclipsed = (cosang < 0) & (perp < R_EARTH_KM)
        return dict(t=t, jd=jdt, alt=rr - R_EARTH_KM, lat=lat, lon=lon, r_km=rr,
                    sun_angle=np.arccos(np.clip(cosang, -1, 1)), eclipsed=eclipsed, r_sun_AU=sR)
