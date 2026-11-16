"""Approximate heliocentric planet positions (J2000 ecliptic) from the JPL Keplerian elements of
Standish & Williams (JPL Solar System Dynamics, 'Approximate Positions of the Planets',
Table 1: valid 1800-2050 AD, errors < ~1 arcmin for inner planets, a few arcmin for Jupiter).
"""
import numpy as np

# a (AU), e, I (deg), L (deg), long.peri (deg), long.node (deg); then rates per Julian century
ELEMENTS = {
    'mercury': ((0.38709927, 0.20563593, 7.00497902, 252.25032350, 77.45779628, 48.33076593),
                (0.00000037, 0.00001906, -0.00594749, 149472.67411175, 0.16047689, -0.12534081)),
    'venus': ((0.72333566, 0.00677672, 3.39467605, 181.97909950, 131.60246718, 76.67984255),
              (0.00000390, -0.00004107, -0.00078890, 58517.81538729, 0.00268329, -0.27769418)),
    'earth': ((1.00000261, 0.01671123, -0.00001531, 100.46457166, 102.93768193, 0.0),
              (0.00000562, -0.00004392, -0.01294668, 35999.37244981, 0.32327364, 0.0)),
    'mars': ((1.52371034, 0.09339410, 1.84969142, -4.55343205, -23.94362959, 49.55953891),
             (0.00001847, 0.00007882, -0.00813131, 19140.30268499, 0.44441088, -0.29257343)),
    'jupiter': ((5.20288700, 0.04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909),
                (-0.00011607, -0.00013253, -0.00183714, 3034.74612775, 0.21252668, 0.20469106)),
    'saturn': ((9.53667594, 0.05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448),
               (-0.00125060, -0.00050991, 0.00193609, 1222.49362201, -0.41897216, -0.28867794)),
    'uranus': ((19.18916464, 0.04725744, 0.77263783, 313.23810451, 170.95427630, 74.01692503),
               (-0.00196176, -0.00004397, -0.00242939, 428.48202785, 0.40805281, 0.04240589)),
    'neptune': ((30.06992276, 0.00859048, 1.77004347, -55.12002969, 44.96476227, 131.78422574),
                (0.00026291, 0.00005105, 0.00035372, 218.45945325, -0.32241464, -0.00508664)),
}


def _jd(dt):
    from .orbit import jd
    return jd(dt)


def heliocentric(planet, dt):
    """(x, y, z) AU in the J2000 ecliptic frame for a datetime."""
    T = (_jd(dt) - 2451545.0) / 36525.0
    el0, rate = ELEMENTS[planet.lower()]
    a, e, I, L, wb, Om = (x + r * T for x, r in zip(el0, rate))
    w = wb - Om
    M = np.radians((L - wb + 180.0) % 360.0 - 180.0)
    E = M + e * np.sin(M)
    for _ in range(8):
        E = E - (E - e * np.sin(E) - M) / (1 - e * np.cos(E))
    xp, yp = a * (np.cos(E) - e), a * np.sqrt(1 - e * e) * np.sin(E)
    w, Om, I = np.radians(w), np.radians(Om), np.radians(I)
    cw, sw, cO, sO, cI, sI = np.cos(w), np.sin(w), np.cos(Om), np.sin(Om), np.cos(I), np.sin(I)
    x = (cw * cO - sw * sO * cI) * xp + (-sw * cO - cw * sO * cI) * yp
    y = (cw * sO + sw * cO * cI) * xp + (-sw * sO + cw * cO * cI) * yp
    z = (sw * sI) * xp + (cw * sI) * yp
    return np.array([x, y, z])


def longitude_deg(planet, dt):
    """Heliocentric ecliptic longitude (deg, 0-360) of a planet at datetime dt."""
    x, y, _ = heliocentric(planet, dt)
    return float(np.degrees(np.arctan2(y, x)) % 360.0)
