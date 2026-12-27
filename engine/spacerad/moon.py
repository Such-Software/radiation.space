"""Radiation on and under the surface of the Moon.

The ground hides half of the sky and radiates back what cosmic rays knock out of it:

* ``surface(res)``: half of a free-space result, plus the upward (albedo) field of the regolith, filed
  under the component 'moon' (from steady sources) or 'moon_sep' (from a solar particle event);
* ``under(res, d)``: the whole field under d g/cm2 of regolith, from the free-space result.

Both use Geant4 responses of flat ground (``scripts/build_regolith_matrices.py``). Only ions are transported
into the ground. Electrons, sunlight, flare X-rays and solar neutrons are halved at the surface and
dropped below it. Halving sunlight and the solar wind means the mean over a lunar day.

Not modeled: the Earth's magnetotail, terrain, neutrons slowed to below 1e-9 MeV, and the decay of
uranium, thorium and potassium in the ground, which adds little next to the cosmic rays.
"""
import numpy as np

from . import shielding
from .core import Result

SKY = 0.5
MATERIAL = 'Regolith'
EVENT = ('sep',)                 # outside components whose albedo is filed under 'moon_sep'
BODY = 5.0                       # g/cm2 in front of the blood-forming organs (model/src/targets.js)


def surface(free):
    """The field at the surface, from the free-space `free` (core.interplanetary at 1 AU)."""
    out = Result(free.E, dict(free.meta))
    out.flags = list(free.flags)
    for sp in free.species():
        for c in free.components(sp):
            out.add(sp, c, SKY * free.data[sp][c])
    F, oe = shielding._fold_one(ions(free), 0.0, MATERIAL + 'Albedo')
    for (sp, c), v in F.items():
        out.add(sp, 'moon_sep' if c in EVENT else 'moon', shielding._to_grid(v, oe, free.E))   # add() sums
    out.meta['ground'] = 'moon'
    return out


def ions(free):
    """The components of `free` that the ground transports: nuclei of every source but the solar wind."""
    out = Result(free.E, dict(free.meta))
    for sp in free.species():
        if sp in ('e-', 'e+', 'gamma', 'n'):
            continue
        for c in free.components(sp):
            if c != 'solar_wind':
                out.add(sp, c, free.data[sp][c])
    return out


def under(free, depth):
    """The field under `depth` g/cm2 of regolith, both directions."""
    return shielding.fold(ions(free), depth, MATERIAL)


def surface_dose(free, wall):
    """Dose at the surface behind `wall` g/cm2 of aluminum (``shielding.dose``)."""
    return shielding.dose(shielding.fold(surface(free), wall))


def cone_ratio(free, lo, hi):
    """Upward over downward proton intensity between lo and hi MeV, within 30 degrees of the vertical."""
    d = shielding._load(0.0, MATERIAL + 'Albedo')
    oe = d['out_edges']
    up = np.zeros(len(oe) - 1)
    for sp in ions(free).species():
        rep, _ = shielding.rep_for(sp)
        for c in ions(free).components(sp):
            up += shielding._bin_weights(free, sp, c, d[rep + '|edges']) @ d[rep + '|cone'][:, 6]
    x = np.linspace(lo, hi, 25)
    j = np.searchsorted(oe, x, side='right') - 1
    solid = 2 * np.pi * (1 - np.cos(np.radians(30)))
    down = np.interp(x, free.E, free.total('H')) / (4 * np.pi)
    return float(np.mean(up[j]) / solid / np.mean(down))
