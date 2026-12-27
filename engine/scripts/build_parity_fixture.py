"""Reference values from the Python engine for the browser model's parity test.

Produces ``model/test/fixtures/python_reference.json``:

* ``meta``: this generator and the versions that produced the numbers;
* ``cases``: named environments, each with a description and the exact Python expression that
  was evaluated (the expressions below are executed as written, so the record cannot drift from
  the computation);
* ``integrals``: band integrals of the omnidirectional flux over [lo, hi] (MeV, MeV/n for
  nuclei) for one species and one component of a case, in cm^-2 s^-1. ``component`` is null for
  the sum over components;
* ``dose``: dose and dose-equivalent rates behind shielding (``spacerad.shielding.dose``);
* ``phi``: the monthly modulation potential for given moments (``spacerad.gcr.phi_record``), with
  the month it comes from and its age; the last moment lies past the table's end;
* ``habitat``: dose inside a habitat, the solid-angle mean over the sectors of its depth
  distribution (``spacerad.habitat.habitat_dose``), with the sectors themselves, at the wall and
  at 5 g/cm2 further in (organ depth);
* ``spectra``: the measured SEP spectra the 'rate' cases use, each with where it comes from. The
  cases name them as SPECTRA['<key>'], and the JavaScript test reads them from here.
* ``positions``: heliocentric J2000 ecliptic positions of Earth and Mars (``spacerad.planets``),
  AU, at dates spanning the Mars windows the browser's game and 3D explorer use.

The JavaScript test evaluates the same cases with the browser model and compares. The tolerance
belongs to that test, not to this file.

Inputs: the ``spacerad`` package, including AP8/AE8 through IRBEM and the Geant4 response
matrices in ``spacerad/data/shield``. Runtime: about 15 seconds. Needs numpy, scipy and
SpacePy 0.7. The output is deterministic.

    python scripts/build_parity_fixture.py                # writes <repo>/model/test/fixtures/python_reference.json
    python scripts/build_parity_fixture.py --out /tmp/x   # writes /tmp/x/python_reference.json
"""
import argparse
import json
import os
from datetime import datetime, timezone

import numpy as np

from _paths import REPO_DIR
import spacerad
from spacerad import Conditions, Orbit, orbit_average, interplanetary, shielding, gcr, habitat, moon, planets

GENERATOR = 'engine/scripts/build_parity_fixture.py'
DEFAULT_OUT = os.path.join(REPO_DIR, 'model', 'test', 'fixtures', 'python_reference.json')
D = datetime(2025, 1, 1, tzinfo=timezone.utc)
T2003 = datetime(2003, 10, 29, 6, 15, tzinfo=timezone.utc)
T1989 = datetime(1989, 10, 20, 16, 5, tzinfo=timezone.utc)

# Measured SEP spectra: omnidirectional integral intensity J(>E) = 4 pi (I - B) in cm^-2 s^-1 at
# 1 AU, from the NOAA NCEI 5-minute GOES files (eps_5m corrected integrals p2..p7_flux_ic for
# >=5, 10, 30, 50, 60 and 100 MeV; hepad_5m P10 x 190 MeV + P11 for >=500 MeV), B the median of
# the 24 h before the SWPC event start. These are inputs to the parity test, fitted once by least
# squares in log J (a scratch fit, not the live fitting code); the test checks that the browser
# model evaluates a given spectrum as the engine does, not the fit.
SPECTRA = {
    '2003-10-29T06:15': dict(
        description='GOES-11, 2003-10-29 06:15 UTC (event start 2003-10-28 12:15). Band fit to >=5 to '
                    '>=100 MeV, within 0.78 to 1.16 of every channel; >=500 MeV (0.178 pfu, background '
                    '0.091) entered as an upper limit',
        spec=dict(kind='band', band=[5.623e6, 0.0, 12.6, 0.05163])),
    '1989-10-20T16:05': dict(
        description='GOES-7 EPS with GOES-6 HEPAD, 1989-10-20 16:05 UTC (event start 1989-10-19 13:05). '
                    'Band fit to >=5 to >=500 MeV, within 0.95 to 1.07 of every channel',
        spec=dict(kind='band', band=[7.235e4, 1.572, 7.242, 0.1157])),
    '1989-10-20T16:05 table': dict(
        description='The same moment as its background-subtracted integral points (the fallback form), '
                    'with the exponential tail fitted to the top two points',
        spec=dict(kind='table', table=[[5, 1.184e6], [10, 5.265e5], [30, 8.897e4], [50, 3.079e4],
                                       [60, 1.923e4], [100, 5768], [500, 12.22]], tail=None)),
}

# name: (description, Python expression evaluated with the names imported above)
CASES = {
    'r1': ('ISS-like orbit (400 km, 51.6 deg), one-day average, solar minimum belts, Halloween 2003 SEP peak',
           "orbit_average(Orbit.circular(400, 51.6), Conditions(date=D, phi_MV=600, kp=2, trapped_solar='min', "
           "sep_event='sep2003_oct28'))[0]"),
    'r2': ('Interplanetary space at 1.5 AU, Halloween 2003 SEP peak with an X1 flare',
           "interplanetary(1.5, Conditions(date=D, phi_MV=600, sep_event='sep2003_oct28', flare='X1'))"),
    'r3': ('Interplanetary space at 5.2 AU, quiet Sun, longitude-averaged Jovian electrons',
           "interplanetary(5.2, Conditions(date=D, phi_MV=480))"),
    'r4': ('600 km, 65 deg circular orbit: trapped anomalous cosmic rays and Jovian electrons only',
           "orbit_average(Orbit.circular(600, 65), Conditions(date=D, phi_MV=480, kp=2, "
           "components=('trapped_acr', 'jovian')))[0]"),
    'r5': ('Interplanetary space at 1 AU, X5 flare with solar neutrons of the 1982 June 3 event',
           "interplanetary(1.0, Conditions(date=D, phi_MV=450, flare='X5', solar_neutrons='1982jun03'))"),
    'r6': ('Quiet interplanetary space at 1 AU behind 10 g/cm2 of aluminum',
           "shielding.fold(interplanetary(1.0, Conditions(date=D, phi_MV=450)), 10.0)"),
    'r7': ('Quiet interplanetary space at 1 AU behind 1 g/cm2 of aluminum',
           "shielding.fold(interplanetary(1.0, Conditions(date=D, phi_MV=450)), 1.0)"),
    'r8': ('Quiet interplanetary space at 1 AU behind 30 g/cm2 of aluminum',
           "shielding.fold(interplanetary(1.0, Conditions(date=D, phi_MV=450)), 30.0)"),
    'r9': ('Quiet interplanetary space at 1 AU on 2009-09-15, phi from the monthly table (the deepest '
           'minimum of the space age)',
           "interplanetary(1.0, Conditions(date=datetime(2009, 9, 15, tzinfo=timezone.utc)))"),
    # measured SEP spectra ('rate' mode). The orbit case keeps D for the field and the Sun (the
    # browser's orbit tables are for that epoch) and takes phi for its moment from the table.
    'r10': ('ISS-like orbit (400 km, 51.6 deg) with the measured SEP spectrum of 2003-10-29 06:15 UTC, '
            'Kp 9 (GFZ, 06-09 UTC), phi for that moment from the monthly table, solar minimum belts',
            "orbit_average(Orbit.circular(400, 51.6), Conditions(date=D, phi_MV=gcr.phi_record(T2003)['phi'], "
            "kp=9, trapped_solar='min', sep_event=SPECTRA['2003-10-29T06:15']['spec'], sep_mode='rate'))[0]"),
    'r11': ('Interplanetary space at 1 AU with the measured SEP spectrum of 1989-10-20 16:05 UTC, phi from '
            'the monthly table',
            "interplanetary(1.0, Conditions(date=T1989, sep_event=SPECTRA['1989-10-20T16:05']['spec'], "
            "sep_mode='rate'))"),
    'r12': ('The 1989-10-20 16:05 spectrum as a table of integral points, at 0.72 AU behind 10 g/cm2 of '
            'aluminum, phi from the monthly table',
            "shielding.fold(interplanetary(0.72, Conditions(date=T1989, "
            "sep_event=SPECTRA['1989-10-20T16:05 table']['spec'], sep_mode='rate')), 10.0)"),
    # unshielded, for the habitat fold
    'r13': ('Quiet interplanetary space at 1 AU (unshielded; folded through the ISS interior distribution)',
            "interplanetary(1.0, Conditions(date=D, phi_MV=450))"),
    'r14': ('ISS-like orbit (400 km, 51.6 deg), quiet Sun, solar minimum belts (unshielded; folded through '
            'the ISS interior distribution)',
            "orbit_average(Orbit.circular(400, 51.6), Conditions(date=D, phi_MV=600, kp=2, trapped_solar='min'))[0]"),
    # what the first fourteen did not reach: the two thickest walls, an elliptical orbit, the
    # solar-maximum belts, and an event fluence
    'r15': ('Quiet interplanetary space at 1 AU behind 60 g/cm2 of aluminum',
            "shielding.fold(interplanetary(1.0, Conditions(date=D, phi_MV=450)), 60.0)"),
    'r16': ('Quiet interplanetary space at 1 AU behind 100 g/cm2 of aluminum',
            "shielding.fold(interplanetary(1.0, Conditions(date=D, phi_MV=450)), 100.0)"),
    'r17': ('Geostationary transfer orbit (300 x 35786 km, 27 deg), solar maximum belts, phi 1000 MV, Kp 4',
            "orbit_average(Orbit(300, 35786, 27), Conditions(date=D, phi_MV=1000, kp=4, trapped_solar='max'))[0]"),
    'r18': ('Interplanetary space at 1 AU, the event fluence of GLE42 (29 Sep 1989), whose second Band '
            'component has a negative first index',
            "interplanetary(1.0, Conditions(date=D, phi_MV=900, sep_event='sep1989_sep29', sep_mode='fluence'))"),
    'r19': ('The surface of the Moon, quiet Sun', "moon.surface(interplanetary(1.0, Conditions(date=D, phi_MV=450)))"),
    'r20': ('The surface of the Moon, the event fluence of GLE42 (29 Sep 1989)',
            "moon.surface(interplanetary(1.0, Conditions(date=D, phi_MV=900, sep_event='sep1989_sep29', "
            "sep_mode='fluence')))"),
    'r21': ('The surface of the Moon behind 10 g/cm2 of aluminum, quiet Sun',
            "shielding.fold(moon.surface(interplanetary(1.0, Conditions(date=D, phi_MV=450))), 10.0)"),
    'r22': ('Under 170 g/cm2 of lunar soil, quiet Sun',
            "moon.under(interplanetary(1.0, Conditions(date=D, phi_MV=450)), 170.0)"),
}

# (name, case, species, lo, hi, component or None for the total)
INTEGRALS = [
    # the original set, kept in order
    ('ISS GCR p>10', 'r1', 'H', 10, 1e5, 'gcr'),
    ('ISS SEP p>10', 'r1', 'H', 10, 1e5, 'sep'),
    ('ISS trapped p 10-400', 'r1', 'H', 10, 400, 'trapped'),
    ('ISS trapped e 1-7', 'r1', 'e-', 1, 7, 'trapped'),
    ('ISS albedo n all', 'r1', 'n', 1e-6, 1e3, 'albedo'),
    ('ISS ACR O', 'r1', 'O', 1, 100, 'acr'),
    ('ISS Jovian e>1', 'r1', 'e-', 1, 100, 'jovian'),
    ('1.5 AU SEP p>10', 'r2', 'H', 10, 1e5, 'sep'),
    ('1.5 AU GCR Fe>10', 'r2', 'Fe', 10, 1e5, 'gcr'),
    ('1.5 AU flare 1-10 keV', 'r2', 'gamma', 1e-3, 1e-2, 'flare'),
    ('5.2 AU ACR O', 'r3', 'O', 1, 100, 'acr'),
    ('5.2 AU Jovian e>1', 'r3', 'e-', 1, 100, 'jovian'),
    ('600/65 trapped ACR O', 'r4', 'O', 8, 100, 'trapped_acr'),
    ('600/65 trapped ACR N', 'r4', 'N', 8, 100, 'trapped_acr'),
    ('1 AU solar n >10', 'r5', 'n', 10, 1e4, 'solar_n'),
    ('1 AU X5 HXR 20-100 keV', 'r5', 'gamma', 0.02, 0.1, 'flare_hxr'),
    ('1 AU X5 lines', 'r5', 'gamma', 0.3, 10, 'flare_lines'),
    ('10 g/cm2 p>10', 'r6', 'H', 10, 1e5, None),
    ('10 g/cm2 n>1', 'r6', 'n', 1, 1e5, None),
    ('10 g/cm2 gamma>0.1', 'r6', 'gamma', 0.1, 1e5, None),
    ('10 g/cm2 e->1', 'r6', 'e-', 1, 1e5, None),
    ('10 g/cm2 He>10', 'r6', 'He', 10, 1e5, None),
    ('10 g/cm2 Fe>10', 'r6', 'Fe', 10, 1e5, None),
    # components the original set did not reach
    ('ISS trapped e 0.04-7', 'r1', 'e-', 0.04, 7, 'trapped'),
    ('ISS albedo gamma 10 keV-10 MeV', 'r1', 'gamma', 0.01, 10, 'albedo'),
    ('ISS albedo gamma >10 MeV', 'r1', 'gamma', 10, 1e4, 'albedo'),
    ('ISS CXB 10 keV-10 MeV', 'r1', 'gamma', 0.01, 10, 'cxb'),
    ('ISS secondary p 10-1000', 'r1', 'H', 10, 1e3, 'secondary'),
    ('ISS secondary e- 10-1000', 'r1', 'e-', 10, 1e3, 'secondary'),
    ('ISS secondary e+ 10-1000', 'r1', 'e+', 10, 1e3, 'secondary'),
    ('ISS GCR e- >100', 'r1', 'e-', 100, 1e5, 'gcr'),
    ('ISS GCR He>10', 'r1', 'He', 10, 1e5, 'gcr'),
    ('ISS GCR O>10', 'r1', 'O', 10, 1e5, 'gcr'),
    ('ISS sunlight 1-10 eV', 'r1', 'gamma', 1e-6, 1e-5, 'solar'),
    ('1.5 AU GCR He>10', 'r2', 'He', 10, 1e5, 'gcr'),
    ('1.5 AU GCR O>10', 'r2', 'O', 10, 1e5, 'gcr'),
    ('1.5 AU sunlight 1-10 eV', 'r2', 'gamma', 1e-6, 1e-5, 'solar'),
    ('1.5 AU solar wind p 0.3-10 keV', 'r2', 'H', 3e-4, 1e-2, 'solar_wind'),
    ('1.5 AU solar wind He 0.3-10 keV/n', 'r2', 'He', 3e-4, 1e-2, 'solar_wind'),
    ('1.5 AU solar wind e- 1-100 eV', 'r2', 'e-', 1e-6, 1e-4, 'solar_wind'),
    ('5.2 AU CXB 10 keV-10 MeV', 'r3', 'gamma', 0.01, 10, 'cxb'),
    ('5.2 AU GCR p>10', 'r3', 'H', 10, 1e5, 'gcr'),
    ('5.2 AU GCR e- 10-10000', 'r3', 'e-', 10, 1e4, 'gcr'),
    ('5.2 AU ACR He 1-100', 'r3', 'He', 1, 100, 'acr'),
    ('1 AU X5 soft X 1-10 keV', 'r5', 'gamma', 1e-3, 1e-2, 'flare'),
    ('1 g/cm2 p>10', 'r7', 'H', 10, 1e5, None),
    ('1 g/cm2 n>1', 'r7', 'n', 1, 1e5, None),
    ('30 g/cm2 p>10', 'r8', 'H', 10, 1e5, None),
    ('30 g/cm2 n>1', 'r8', 'n', 1, 1e5, None),
    # dated: phi from the monthly table
    ('2009-09 GCR p>10', 'r9', 'H', 10, 1e5, 'gcr'),
    ('2009-09 GCR Fe>10', 'r9', 'Fe', 10, 1e5, 'gcr'),
    ('2009-09 ACR O', 'r9', 'O', 1, 100, 'acr'),
    # measured SEP spectra
    ('ISS 2003-10-29 SEP p>10', 'r10', 'H', 10, 1e5, 'sep'),
    ('ISS 2003-10-29 SEP p>100', 'r10', 'H', 100, 1e5, 'sep'),
    ('ISS 2003-10-29 SEP O>10', 'r10', 'O', 10, 1e5, 'sep'),
    ('ISS 2003-10-29 GCR p>10', 'r10', 'H', 10, 1e5, 'gcr'),
    ('1989-10-20 SEP p 1-10', 'r11', 'H', 1, 10, 'sep'),
    ('1989-10-20 SEP p>10', 'r11', 'H', 10, 1e5, 'sep'),
    ('1989-10-20 SEP p>100', 'r11', 'H', 100, 1e5, 'sep'),
    ('1989-10-20 SEP p>500', 'r11', 'H', 500, 1e5, 'sep'),
    ('1989-10-20 SEP Fe>10', 'r11', 'Fe', 10, 1e5, 'sep'),
    ('1989-10-20 GCR p>10', 'r11', 'H', 10, 1e5, 'gcr'),
    ('0.72 AU table 10 g/cm2 p>10', 'r12', 'H', 10, 1e5, None),
    ('0.72 AU table 10 g/cm2 n>1', 'r12', 'n', 1, 1e5, None),
    # thick walls
    ('60 g/cm2 p>10', 'r15', 'H', 10, 1e5, None),
    ('60 g/cm2 n>1', 'r15', 'n', 1, 1e5, None),
    ('60 g/cm2 He>10', 'r15', 'He', 10, 1e5, None),
    ('100 g/cm2 p>10', 'r16', 'H', 10, 1e5, None),
    ('100 g/cm2 n>1', 'r16', 'n', 1, 1e5, None),
    ('100 g/cm2 gamma>0.1', 'r16', 'gamma', 0.1, 1e5, None),
    # an elliptical orbit under the solar-maximum belts
    ('GTO max trapped p 10-400', 'r17', 'H', 10, 400, 'trapped'),
    ('GTO max trapped p 1-10', 'r17', 'H', 1, 10, 'trapped'),
    ('GTO max trapped e 1-7', 'r17', 'e-', 1, 7, 'trapped'),
    ('GTO max trapped e 0.05-1', 'r17', 'e-', 0.05, 1, 'trapped'),
    ('GTO max GCR p>10', 'r17', 'H', 10, 1e5, 'gcr'),
    ('GTO max GCR Fe>10', 'r17', 'Fe', 10, 1e5, 'gcr'),
    ('GTO max albedo n all', 'r17', 'n', 1e-6, 1e3, 'albedo'),
    # an event fluence (cm^-2 over the event)
    ('GLE42 fluence p>10', 'r18', 'H', 10, 1e5, 'sep'),
    ('GLE42 fluence p>100', 'r18', 'H', 100, 1e5, 'sep'),
    ('GLE42 fluence p 1-10', 'r18', 'H', 1, 10, 'sep'),
]

INTEGRALS += [
    ('lunar surface GCR p>10', 'r19', 'H', 10, 1e5, 'gcr'),
    ('lunar surface ground n>1', 'r19', 'n', 1, 1e5, 'moon'),
    ('lunar surface ground p>10', 'r19', 'H', 10, 1e5, 'moon'),
    ('lunar surface storm ground n>1', 'r20', 'n', 1, 1e5, 'moon_sep'),
    ('under 170 g/cm2 soil n>1', 'r22', 'n', 1, 1e5, None),
    ('under 170 g/cm2 soil p>10', 'r22', 'H', 10, 1e5, None),
]

# Moments (UTC, ISO 8601) for the phi table: the first month, a month boundary, a GLE, the last
# month, and one past the table's end, where the newest value is held and its age reported.
PHI_DATES = ['1951-02-01T00:00:00Z', '1989-10-20T16:05:00Z', '2003-10-29T06:15:00Z', '2009-09-15T00:00:00Z',
             '2016-12-31T23:59:59Z', '2025-12-15T12:00:00Z', '2026-11-22T00:00:00Z']

# (name, case, target material)
DOSES = [
    ('10 g/cm2 dose', 'r6', 'water'),
    ('1 g/cm2 dose', 'r7', 'water'),
    ('30 g/cm2 dose', 'r8', 'water'),
    ('0.72 AU table 10 g/cm2 dose', 'r12', 'water'),
    ('60 g/cm2 dose', 'r15', 'water'),
    ('100 g/cm2 dose', 'r16', 'water'),
    ('lunar surface, 10 g/cm2 dose', 'r21', 'water'),
    ('under 170 g/cm2 soil dose', 'r22', 'water'),
]

# (name, unshielded case, habitat, further depth in g/cm2)
HABITAT = [
    ('1 AU, ISS interior', 'r13', 'iss', 0.0),
    ('1 AU, ISS interior, organ depth', 'r13', 'iss', 5.0),
    ('ISS orbit, ISS interior', 'r14', 'iss', 0.0),
    ('ISS orbit, ISS interior, organ depth', 'r14', 'iss', 5.0),
]
HABITATS = {habitat.ISS_INTERIOR['id']: habitat.ISS_INTERIOR}

# (planet, UTC date) for the position check
POSITIONS = [(p, d) for p in ('earth', 'mars')
             for d in ('1996-11-22', '2003-06-08', '2011-11-26', '2026-11-22', '2035-04-01')]


def build():
    """Evaluate every case and return the fixture as a JSON-serializable dict."""
    import scipy
    import spacepy
    if not spacerad.trapped.HAVE_IRBEM:
        raise SystemExit('build_parity_fixture.py needs SpacePy (IRBEM) for the trapped-belt cases: pip install spacepy')
    names = eval_names()
    results = {k: eval(expr, names) for k, (_, expr) in CASES.items()}
    integrals = []
    for name, case, sp, lo, hi, comp in INTEGRALS:
        value = float(results[case].binned([lo, hi], sp, comp)[0])
        if not value > 0:
            raise SystemExit('%s: the reference integral is %r; a parity check against zero proves nothing' % (name, value))
        integrals.append(dict(name=name, case=case, species=sp, lo=lo, hi=hi, component=comp, value=value))
    dose = []
    for name, case, material in DOSES:
        d = shielding.dose(results[case], material)
        k = 86400 * 1e3
        dose.append(dict(name=name, case=case, material=material, mGy_day=d['mGy_day'], mSv_day=d['mSv_day'],
                         charged_mGy_day=d['charged_Gy_s'] * k, neutral_mGy_day=d['neutral_Gy_s'] * k))
    phi = [dict(when=w, **phi_at(w)) for w in PHI_DATES]
    depth = {}
    hab = []
    for name, case, key, extra in HABITAT:
        dd = depth.setdefault(case, habitat.DepthDose(results[case]))
        d = habitat.habitat_dose(results[case], HABITATS[key], extra=extra, depth=dd)
        hab.append(dict(name=name, case=case, habitat=key, extra=extra, mGy_day=d['mGy_day'], mSv_day=d['mSv_day']))
    habitats = {k: dict(points=[list(p) for p in h['points']], sectors=[list(x) for x in habitat.sectors(h)])
                for k, h in HABITATS.items()}
    positions = []
    for planet, day in POSITIONS:
        t = datetime.fromisoformat(day).replace(tzinfo=timezone.utc)
        positions.append(dict(planet=planet, date=day, xyz_AU=[float(v) for v in planets.heliocentric(planet, t)]))
    return dict(
        meta=dict(generator=GENERATOR, engine_version=spacerad.__version__, numpy=np.__version__,
                  scipy=scipy.__version__, spacepy=spacepy.__version__,
                  units='integrals: cm^-2 s^-1 over [lo, hi] in MeV (MeV/n for nuclei); dose: per day; '
                        'phi: MV, age in days; positions: AU'),
        cases={k: dict(description=desc, python=expr) for k, (desc, expr) in CASES.items()},
        integrals=integrals, dose=dose, phi=phi, habitats=habitats, habitat=hab, spectra=SPECTRA,
        positions=positions)


def eval_names():
    """The names the case expressions are evaluated with."""
    return dict(D=D, T2003=T2003, T1989=T1989, SPECTRA=SPECTRA, Conditions=Conditions, Orbit=Orbit,
                orbit_average=orbit_average, interplanetary=interplanetary, shielding=shielding, gcr=gcr, moon=moon,
                datetime=datetime, timezone=timezone)


def phi_at(iso):
    """gcr.phi_record for an ISO 8601 UTC moment."""
    return gcr.phi_record(datetime.fromisoformat(iso.replace('Z', '+00:00')))


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--out', default=None, help='output file or directory (default: %s)'
                    % os.path.relpath(DEFAULT_OUT, REPO_DIR))
    a = ap.parse_args(argv)
    path = DEFAULT_OUT if a.out is None else os.path.expanduser(a.out)
    if os.path.isdir(path):
        path = os.path.join(path, 'python_reference.json')
    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
    fixture = build()
    with open(path, 'w') as f:
        json.dump(fixture, f, indent=2)
        f.write('\n')
    print('wrote %s: %d integrals, %d doses, %d habitat doses, %d phi dates, %d positions'
          % (path, len(fixture['integrals']), len(fixture['dose']), len(fixture['habitat']), len(fixture['phi']),
             len(fixture['positions'])))


if __name__ == '__main__':
    main()
