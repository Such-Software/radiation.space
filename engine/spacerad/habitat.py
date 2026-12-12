"""Shielding of a real habitat: a distribution of aluminum-equivalent depths over directions, folded
through the spherical-shell responses (sector shielding). Twin of model/src/habitat.js and of the
depth dose in model/src/targets.js.

    from spacerad import habitat
    d = habitat.habitat_dose(res, habitat.ISS_INTERIOR)          # absorbed dose in water, per day
    d = habitat.habitat_dose(res, habitat.ISS_INTERIOR, extra=5)  # at 5 g/cm2 body depth

A point inside a spacecraft sees a different depth of material in every direction. For an
isotropic environment the dose there is the solid-angle mean of the dose behind each depth,

    D = integral of D_shell(t) dF(t),

where F(t) is the cumulative fraction of solid angle shielded by less than t and D_shell(t) is the
dose inside a spherical shell of areal thickness t. This is the standard sector method; it treats
each direction as if the whole shell had that thickness, which neglects scattering between
directions and the build-up of secondaries in the depth profile of a real structure.

D_shell(t) is computed as the browser model computes it: the dose behind each simulated shell
(shielding.fold, then shielding.dose), interpolated per species log-log in thickness between
shells and held at the nearest shell outside them. shielding.fold interpolates the folded
spectra instead; at the simulated shells both are the same fold.
"""
import numpy as np

from . import shielding

# A typical point inside the pressurized elements of the International Space Station. CAD and
# sector analyses of the as-built station give a cumulative shielding-depth distribution with a
# median between 50 and 60 g/cm2 and 10 % and 90 % points of 10 and 100 g/cm2 (Koontz et al.
# 2005). Points are (t in g/cm2 Al, cumulative fraction). The median is taken at 55 g/cm2. The two
# ends are assumptions, not published values: 3 g/cm2 as the thinnest path (pressure shell and
# debris shield alone) and 200 g/cm2, beyond which the dose no longer changes appreciably.
ISS_INTERIOR = dict(id='iss', name='ISS interior, as built',
                    points=((3.0, 0.0), (10.0, 0.1), (55.0, 0.5), (100.0, 0.9), (200.0, 1.0)))

# Two measured locations, for validation only. Both are read off published plots, not data files.
# Columbus, where the DOSTEL telescopes sit under the European Physiology Module: NASA ray trace of the
# CAD model, cumulative curve "COL1 DOSTEL" in Rios (2017), Fig. 23b. Its median, 36 g/cm2, is the
# 36.9 g/cm2 Matthiae et al. (2023) give for the same distribution.
COLUMBUS_DOSTEL = dict(id='columbus_dostel', name='ISS Columbus, DOSTEL location',
                       points=((3.5, 0.0), (5.0, 0.028), (7.0, 0.146), (10.0, 0.21), (15.0, 0.267), (20.0, 0.324),
                               (30.0, 0.437), (40.0, 0.541), (50.0, 0.631), (70.0, 0.784), (100.0, 0.896),
                               (150.0, 0.957), (200.0, 0.982), (300.0, 1.0)))
# Space Shuttle crew compartment, dosimeter location 1: Kim & Cucinotta (2006), slide 11, points every
# 5 g/cm2. The plot has no point between 0 and 5 g/cm2; the start at 1.5 g/cm2 is our assumption.
SHUTTLE_DLOC1 = dict(id='shuttle_dloc1', name='Space Shuttle, dosimeter location 1',
                     points=((1.5, 0.0), (5.0, 0.206), (10.0, 0.402), (15.0, 0.461), (20.0, 0.521), (30.0, 0.638),
                             (40.0, 0.737), (50.0, 0.81), (60.0, 0.891), (70.0, 0.931), (80.0, 0.968),
                             (100.0, 0.986), (150.0, 1.0)))
# Location 2, the least shielded of the six: same slide; below 5 g/cm2 from Badavi (2007), Fig. 11a
# (nothing below about 1.3 g/cm2, median 4 g/cm2).
SHUTTLE_DLOC2 = dict(id='shuttle_dloc2', name='Space Shuttle, dosimeter location 2',
                     points=((1.3, 0.0), (4.0, 0.5), (5.0, 0.565), (10.0, 0.667), (15.0, 0.713), (20.0, 0.749),
                             (30.0, 0.816), (40.0, 0.848), (50.0, 0.892), (60.0, 0.924), (70.0, 0.95),
                             (80.0, 0.965), (100.0, 0.98), (150.0, 1.0)))


def sectors(dist, per_segment=16):
    """Discrete sectors of a cumulative depth distribution: F is interpolated linearly in log t
    between the given points, and each segment is split into `per_segment` equal steps in log t.
    Returns [(t, w)] with t the geometric mid-depth of a sector in g/cm2 and w its solid-angle
    fraction; the weights sum to 1."""
    out = []
    pts = dist['points']
    for (t0, F0), (t1, F1) in zip(pts[:-1], pts[1:]):
        r = np.log(t1 / t0) / per_segment
        for k in range(per_segment):
            out.append((float(t0 * np.exp((k + 0.5) * r)), (F1 - F0) / per_segment))
    return out


class DepthDose:
    """Dose behind any depth of aluminum for one Result, from the simulated shells.

    Each shell is folded once, on first use. at(t) returns {species: (Gy_s, Sv_s)}."""

    def __init__(self, res, target='water', material='Al'):
        self.res, self.target, self.material = res, target, material
        self.ts = shielding.available(material)
        if not self.ts:
            raise RuntimeError('No response matrices in %s' % shielding.DATA_DIR)
        self._shell = {}

    def shell(self, t):
        if t not in self._shell:
            self._shell[t] = shielding.dose(shielding.fold(self.res, t, self.material), self.target)['by_species']
        return self._shell[t]

    def at(self, t):
        g = self.ts
        if t <= g[0]:
            return self.shell(g[0])
        if t >= g[-1]:
            return self.shell(g[-1])
        if t in g:                       # at a simulated shell: its own species, none borrowed at zero weight
            return self.shell(t)
        i = int(np.searchsorted(g, t)) - 1
        a, b = self.shell(g[i]), self.shell(g[i + 1])
        f = np.log(t / g[i]) / np.log(g[i + 1] / g[i])

        def lerp(x, y):
            return float(np.exp(np.log(x) + f * (np.log(y) - np.log(x)))) if x > 0 and y > 0 else x + f * (y - x)

        out = {}
        for sp in set(a) | set(b):
            x, y = a.get(sp, (0.0, 0.0)), b.get(sp, (0.0, 0.0))
            out[sp] = (lerp(x[0], y[0]), lerp(x[1], y[1]))
        return out


def habitat_dose(res, dist, extra=0.0, target='water', depth=None):
    """Dose inside a habitat: the solid-angle mean over the sectors of `dist`, each at its depth plus
    `extra` g/cm2 (the body in front of an organ). Pass a DepthDose as `depth` to reuse its folds.
    Returns dict(mGy_day, mSv_day, Q, by_species={sp: (mGy_day, mSv_day)})."""
    depth = depth or DepthDose(res, target)
    by = {}
    for t, w in sectors(dist):
        for sp, (D, H) in depth.at(t + extra).items():
            d0, h0 = by.get(sp, (0.0, 0.0))
            by[sp] = (d0 + w * D, h0 + w * H)
    day = 86400 * 1e3
    by = {sp: (D * day, H * day) for sp, (D, H) in sorted(by.items())}
    mGy = sum(v[0] for v in by.values())
    mSv = sum(v[1] for v in by.values())
    return dict(mGy_day=mGy, mSv_day=mSv, Q=mSv / mGy if mGy > 0 else float('nan'), by_species=by)
