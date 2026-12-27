"""spacerad: source-traceable estimates of the space particle and photon environment.

Quick start
-----------
>>> from spacerad import Conditions, Orbit, orbit_average, interplanetary, at_point
>>> cond = Conditions(phi_MV=600, kp=2)
>>> res, series = orbit_average(Orbit.circular(400, 51.6), cond)
>>> res.integral('H', 10)          # >10 MeV protons, cm^-2 s^-1 (all components)
>>> res.to_csv('iss.csv')

See README.md in the engine directory for usage. Each module docstring names the papers, standards
and datasets its numbers come from.
"""
from .core import (Conditions, Result, evaluate_points, at_point, orbit_average, interplanetary,
                   DEFAULT_E, ALL_COMPONENTS)
from .orbit import Orbit
from . import gcr, sep, trapped, albedo, photons, plasma, geomag, acr, jovian, solar_neutrons, planets, shielding
from . import habitat
from . import moon

__version__ = '0.1.0'

__all__ = [
    'Conditions', 'Result', 'Orbit', 'evaluate_points', 'at_point', 'orbit_average', 'interplanetary',
    'DEFAULT_E', 'ALL_COMPONENTS',
    'gcr', 'acr', 'jovian', 'sep', 'solar_neutrons', 'trapped', 'geomag', 'albedo', 'photons', 'plasma',
    'planets', 'shielding', 'habitat', 'moon',
]
