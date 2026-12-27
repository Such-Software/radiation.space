"""Validation of the spacerad engine against published measurements.

Produces, next to this script (or under ``--out``):

* ``VALIDATION_RESULTS.md``: tables comparing the models with AMS-02, GOES, OGO-6, Salyut-6,
  HELIOS, SAMPEX, MSL/RAD, ISS DOSIS (behind 20 and 30 g/cm2, and inside the ISS interior
  distribution) and SHIELDOSE-2, and the SEP spectra the live job fits to GOES for the storm
  library against the reference events of the same days;
* ``fig_gcr_vs_ams02.png``, ``fig_maps_500km.png``, ``fig_radial.png``.

Inputs: the ``spacerad`` package (AP8/AE8 and IGRF through IRBEM, Geant4 response matrices),
``ams02_proton_2011_2013_PRL114_171103.csv`` (AMS Collaboration 2015, PRL 114, 171103,
Supplemental Table I) and ``inputs/library_derived_*.ndjson.gz``, the SEP spectra the live job fits to
GOES for the storm library (written by ``services/ingest/history.mjs --sep-extract``). Runtime:
under a minute. Needs numpy, scipy, matplotlib and SpacePy 0.7. The numbers are deterministic;
the PNG bytes depend on the matplotlib version and fonts.

    python validation/run_validation.py                 # rewrites the files next to this script
    python validation/run_validation.py --out /tmp/x    # writes to /tmp/x instead
"""
import argparse
import gzip
import json
import os
import sys
from datetime import datetime, timezone

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..'))

import numpy as np                                    # noqa: E402
import matplotlib                                     # noqa: E402
matplotlib.use('Agg')
import matplotlib.pyplot as plt                       # noqa: E402
from matplotlib.colors import LinearSegmentedColormap, LogNorm    # noqa: E402

import spacerad                                       # noqa: E402
from spacerad import (gcr, sep, geomag, trapped, albedo, acr, jovian, photons, solar_neutrons,    # noqa: E402
                      shielding, habitat, moon, Conditions, Orbit, orbit_average, interplanetary)
from spacerad.constants import energy_from_rigidity, dR_dE        # noqa: E402
from spacerad.plotting import _style, INK, INK2, MUTED            # noqa: E402

AMS02_CSV = os.path.join(HERE, 'ams02_proton_2011_2013_PRL114_171103.csv')
BLUE, ORANGE, AQUA, YELLOW = '#2a78d6', '#eb6834', '#1baf7a', '#eda100'
PAPER = '#fcfcfb'


def gcr_vs_ams02(out):
    """GCR protons at 1 AU against AMS-02 (May 2011 to Nov 2013)."""
    d = np.loadtxt(AMS02_CSV, delimiter=',')
    R = np.sqrt(d[:, 0] * d[:, 1])
    T = energy_from_rigidity(R, 1, 1)
    tab = gcr._load_phi()
    m = (tab[:, 0] >= 2011 + 4 / 12) & (tab[:, 0] < 2013 + 11 / 12)
    J_us = np.mean([gcr.force_field(1, T, p) for p in tab[m, 1]], axis=0) / dR_dE(T, 1, 1) * 1e4
    J_fit = gcr.force_field(1, T, 670.0) / dR_dE(T, 1, 1) * 1e4
    fig, (a1, a2) = plt.subplots(2, 1, figsize=(7.5, 6.5), sharex=True, gridspec_kw=dict(height_ratios=[2, 1]),
                                 facecolor=PAPER)
    for a in (a1, a2):
        _style(a)
        a.set_xscale('log')
    a1.set_yscale('log')
    a1.plot(R, d[:, 2] * R ** 2.7, 'o', ms=4, color=INK, label='AMS-02 (PRL 114, 171103)')
    a1.plot(R, J_us * R ** 2.7, color=BLUE, lw=2, label='model, Usoskin+2017 monthly φ (mean %.0f MV)' % tab[m, 1].mean())
    a1.plot(R, J_fit * R ** 2.7, color=ORANGE, lw=2, label='model, φ = 670 MV (best fit 1-20 GV)')
    a1.set_ylabel('flux × R$^{2.7}$  (m⁻² sr⁻¹ s⁻¹ GV$^{1.7}$)', color=INK2)
    a1.legend(frameon=False, fontsize=8)
    a1.set_title('GCR protons at 1 AU: force-field + Vos & Potgieter LIS vs AMS-02', color=INK, fontsize=10, loc='left')
    a2.axhline(1, color='#c3c2b7', lw=1)
    a2.plot(R, J_us / d[:, 2], color=BLUE, lw=2)
    a2.plot(R, J_fit / d[:, 2], color=ORANGE, lw=2)
    a2.set_ylabel('model / AMS', color=INK2)
    a2.set_xlabel('rigidity (GV)', color=INK2)
    a2.set_ylim(0.6, 1.5)
    fig.tight_layout()
    fig.savefig(os.path.join(out, 'fig_gcr_vs_ams02.png'), dpi=130)
    plt.close(fig)
    lines = ['## GCR protons vs AMS-02 2011-2013\n',
             '| R (GV) | AMS | model (Usoskin phi) | ratio | model (phi=670) | ratio |\n|---|---|---|---|---|---|']
    for i in [0, 3, 8, 13, 21, 30, 40, 51, 56]:
        lines.append('| %.2f | %.4g | %.4g | %.2f | %.4g | %.2f |'
                     % (R[i], d[i, 2], J_us[i], J_us[i] / d[i, 2], J_fit[i], J_fit[i] / d[i, 2]))
    return lines


# GOES event fluences >10 and >30 MeV, cm^-2 (Cane et al. 2006 list via the Caltech/SAMPEX data center)
GOES_FLUENCE = {'sep2000_jul14': (1.65e10, 4.31e9), 'sep2001_nov04': (1.52e10, 3.40e9),
                'sep2003_oct28': (1.17e10, 3.07e9), 'sep2005_jan20': (8.27e8, 4.10e8),
                'sep2006_dec13': (4.62e8, 1.67e8)}


def sep_vs_goes():
    """SEP Band fits against GOES event fluences."""
    lines = ['\n## SEP event fluences: Band-fit model vs GOES (cm^-2)\n',
             '| event | model >10 | GOES >10 | ratio | model >30 | GOES >30 | ratio |\n|---|---|---|---|---|---|---|']
    for k, (g10, g30) in GOES_FLUENCE.items():
        f10, f30 = sep.integral_fluence(k, np.array([10.0, 30.0]))
        lines.append('| %s | %.3g | %.3g | %.2f | %.3g | %.3g | %.2f |' % (k, f10, g10, f10 / g10, f30, g30, f30 / g30))
    return lines


# The storm library's solar particle events as the live job fits them: one file per storm, written
# by `node services/ingest/history.mjs --out DIR --all --sep-extract engine/validation/inputs` from
# a local live directory holding the library and its dose-now history (docs/workflows.md).
LIBRARY_INPUTS = os.path.join(HERE, 'inputs')
LIBRARY_E = (10.0, 30.0, 60.0, 100.0)
STEP_S = 300.0          # each fitted spectrum stands for its five-minute GOES point
ACCEPT = (0.7, 1.4)     # the registry's agreement of the reference Band fits with GOES (data/models.json, sep)


def _library_storms():
    """(header, rows) of each storm extract, in file name order."""
    out = []
    for name in sorted(os.listdir(LIBRARY_INPUTS)) if os.path.isdir(LIBRARY_INPUTS) else []:
        if not (name.startswith('library_derived_') and name.endswith('.ndjson.gz')):
            continue
        with gzip.open(os.path.join(LIBRARY_INPUTS, name), 'rt') as f:
            recs = [json.loads(line) for line in f if line.strip()]
        out.append((recs[0], recs[1:]))
    return out


def _event_fluence(rows):
    """Fluence above LIBRARY_E of one event: every fitted (or joined) five-minute spectrum times its
    five minutes, and the same sum over the GOES channels where each was a point, with the fit summed
    over those points alone beside it. Returns (fit, goes, goes_points, n, n_band, fit_at_points)."""
    E = np.array(LIBRARY_E)
    fit = np.zeros(len(E))
    goes = np.zeros(len(E))
    pts = np.zeros(len(E), int)
    fit_pts = np.zeros(len(E))
    n_band = 0
    for _t, _since, band, table, obs in rows:
        spec = {'kind': 'band', 'band': band} if band else {'kind': 'table', 'table': table, 'tail': None}
        n_band += bool(band)
        J_fit = np.nan_to_num(sep.measured_integral(spec, E)) * STEP_S
        fit += J_fit
        for i, J in enumerate(obs[:len(E)]):
            if J is not None:
                goes[i] += J * STEP_S
                fit_pts[i] += J_fit[i]
                pts[i] += 1
    return fit, goes, pts, len(rows), n_band, fit_pts


def _event_hours(ev):
    a = datetime.fromisoformat(ev['start'].replace('Z', '+00:00'))
    b = datetime.fromisoformat(ev['end'].replace('Z', '+00:00'))
    return (b - a).total_seconds() / 3600


def _g(x):
    """Three significant digits, exponent without its plus sign or leading zero: 1.85e10."""
    s = '%.3g' % x
    return s.replace('e+0', 'e').replace('e+', 'e').replace('e-0', 'e-')


def _fmt(x, n):
    """A fluence, or 'limit' where no point of the channel rose above its background."""
    return _g(x) if n else 'limit'


MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split()
NBSP = '\u00a0'  # keeps a date on one line in a narrow table column


def _when(iso):
    """'1989-10-19T13:10...' -> '19 Oct 13:10', unbreakable."""
    return NBSP.join((str(int(iso[8:10])), MONTHS[int(iso[5:7]) - 1], iso[11:16]))


def _storm_name(storm_id):
    """'1989-10' -> 'Oct 1989', unbreakable."""
    return MONTHS[int(storm_id[5:7]) - 1] + NBSP + storm_id[:4]


def _preset_day(key):
    """The day a reference event key names: sep2003_oct28 -> 2003-10-28."""
    months = [m.lower() for m in MONTHS]
    return '%s-%02d-%s' % (key[3:7], months.index(key[8:11]) + 1, key[11:13])


def sep_library_vs_presets():
    """Measured SEP spectra of the storm library, integrated over each event, against the reference
    events of model/src/sep.js that describe the same storms."""
    storms = _library_storms()
    lines = ['\n## SEP spectra fitted to GOES in the storm library vs the reference events\n']
    if not storms:
        return lines + ['No library extract in `engine/validation/inputs/`; see docs/workflows.md, '
                        '"Rebuild the dose-now history and the SEP validation".']
    revs = sorted({h['rev'] for h, _ in storms})
    lines.append(
        'During a solar particle event the live job fits a Band function to the GOES integral proton '
        'channels every five minutes, less the median of the day before the event, and joins the points '
        'when no fit is accepted (apps/shared/inputs/sepfit.js). Here every five-minute spectrum of the '
        "imported storms is multiplied by its five minutes and summed over the event, with sep.py's Band "
        'function, giving fluences in cm^-2. "GOES" is the same sum over the background-subtracted '
        'channels themselves, where each rose above its background ("limit" where none did). An event is '
        "NOAA's: from the first of three five-minute points with >10 MeV protons at or above 10 pfu to the "
        'last point at or above it. Points without a spectrum (data gaps) add nothing. Input: one file per '
        'storm in `engine/validation/inputs/`, model revision %s.\n' % ', '.join(revs))
    lines.append('| storm | event (UTC) | hours | Band fits | >10 MeV | >100 MeV | fit / GOES, 10 to 100 MeV |\n'
                 '|---|---|---|---|---|---|---|')
    short = 0
    for h, rows in storms:
        for ev in h['events']:
            sel = [r for r in rows if r[1] == ev['start'][:16] + 'Z']
            if not sel:
                continue
            fit, goes, pts, n, nb, fit_pts = _event_fluence(sel)
            hrs = _event_hours(ev)
            if hrs < 1:
                short += 1
                continue
            ratios = [fit_pts[i] / goes[i] for i in range(len(LIBRARY_E)) if pts[i]]
            lo, hi = (min(ratios), max(ratios)) if ratios else (None, None)
            lines.append('| %s | %s to %s | %.0f | %d %% | %s | %s | %s |'
                         % (_storm_name(h['storm']), _when(ev['start']), _when(ev['end']), hrs,
                            round(100 * nb / n), _g(fit[0]), _g(fit[3]),
                            'none above background' if lo is None
                            else '%.2f' % lo if '%.2f' % lo == '%.2f' % hi else '%.2f to %.2f' % (lo, hi)))
    lines.append(
        '\n"fit / GOES" sums the fit over the points where each channel rose above its background, as the '
        'GOES sum does, so it says how well the fits reproduce what they were fitted to. Left out: %s '
        'shorter than an hour, where the flux hovered around 10 pfu.'
        % ('one event' if short == 1 else '%d events' % short))

    lines.append(
        '\nThe events that start on the days of the model\'s reference events, against those events '
        '(fluence fits of Tylka & Dietrich 2009 with the parameters of Hu & Semones 2022), as fit / '
        'reference. NOAA\'s event can run on through the next ground level enhancement, which the '
        'reference fit leaves out, so each is also summed only up to the next flare in the storm list, the '
        'flare that began the next enhancement (our split). Expected: within %.1f to %.1f, the agreement '
        'the registry states for the reference Band fits against GOES; bold is outside.\n' % ACCEPT)
    lines.append('| reference event | summed from the start to | >10 MeV | >30 MeV | >60 MeV | >100 MeV |\n'
                 '|---|---|---|---|---|---|')
    flu = ['\nThe fluences of the same sums (cm^-2):\n',
           '| reference event | summed to | E (MeV) | library fit | GOES | reference |\n|---|---|---|---|---|---|']
    notes = []
    for h, rows in storms:
        key = h.get('preset')
        if not key:
            continue
        name = sep.EVENTS[key]['label'].split(' (')[0]
        day = _preset_day(key)
        ev = next((e for e in h['events'] if e['start'][:10] == day), None)
        if not ev:
            lines.append('| %s | no NOAA event starts on %s | | | | |' % (name, day))
            continue
        since = ev['start'][:16] + 'Z'
        sel = [r for r in rows if r[1] == since]
        nxt = next((f for f in h.get('flares', [])
                    if since < f['t'][:16] + 'Z' and f['t'][:16] + 'Z' < ev['end'][:16] + 'Z'), None)
        windows = [('%s, the event\'s end' % _when(ev['end']), sel)]
        if nxt:
            cut = nxt['t'][:16] + 'Z'
            windows.append(('%s, the %s flare' % (_when(cut), nxt['class']), [r for r in sel if r[0] < cut]))
        ref = sep.integral_fluence(key, np.array(LIBRARY_E))
        last = None
        for label, part in windows:
            fit, goes, pts, _n, _nb, _fp = _event_fluence(part)
            last = (label, goes, pts)
            cells = []
            for i in range(len(LIBRARY_E)):
                r = fit[i] / ref[i]
                cells.append('%.2f' % r if ACCEPT[0] <= r <= ACCEPT[1] else '**%.2f**' % r)
            lines.append('| %s | %s | %s |' % (name, label, ' | '.join(cells)))
            for i, E in enumerate(LIBRARY_E):
                flu.append('| %s | %s | >%g | %s | %s | %s |'
                           % (name, label, E, _g(fit[i]), _fmt(goes[i], pts[i]), _g(ref[i])))
        cane = GOES_FLUENCE.get(key)
        if cane and last:
            label, goes, pts = last
            notes.append('For %s, Cane et al. (2006) list GOES fluences of %s above 10 MeV and %s above 30 MeV '
                         '(table "SEP event fluences" above); our import, summed to %s, gives %s and %s.'
                         % (name, _g(cane[0]), _g(cane[1]), label, _fmt(goes[0], pts[0]), _fmt(goes[1], pts[1])))
    lines += flu
    lines += ['\n' + ' '.join(notes)] if notes else []
    lines.append('\nStorms without a reference event: %s.' % (
        ', '.join(_storm_name(h['storm']) for h, _ in storms if not h.get('preset')) or 'none'))
    return lines

def maps_500km(out):
    """Maps at 500 km: cutoff rigidity and AP8MIN protons above 10 MeV."""
    lat = np.arange(-89, 90, 2.0)
    lon = np.arange(-180, 181, 3.0)
    LA, LO = np.meshgrid(lat, lon, indexing='ij')
    L, bb0, _ = geomag.L_BB0(np.full(LA.size, 500.0), LA.ravel(), LO.ravel(), 2025.0)
    Rc = geomag.cutoff_rigidity(L, 0, open_above_L5=False).reshape(LA.shape)
    Lt, bt, _ = geomag.L_BB0(np.full(LA.size, 500.0), LA.ravel(),
                             LO.ravel() + trapped.SAA_DRIFT_DEG_PER_YR * (2025 - 1964), 1964.0)
    Eg = np.logspace(1, np.log10(400), 40)
    fp = np.trapezoid(trapped.trapped_flux('p', Eg, bt, Lt, 'min') * trapped.armstrong_factor(Eg, 500.0),
                      Eg, axis=1).reshape(LA.shape)
    seq = LinearSegmentedColormap.from_list('seq', ['#cde2fb', '#86b6ef', '#3987e5', '#256abf', '#104281', '#0d366b'])
    fig, (a1, a2) = plt.subplots(1, 2, figsize=(14, 4.4), facecolor=PAPER)
    c1 = a1.contourf(LO, LA, Rc, levels=np.arange(0, 17, 1), cmap=seq)
    a1.contour(LO, LA, Rc, levels=[1, 3, 5, 8, 10, 12, 14], colors='white', linewidths=0.5)
    fig.colorbar(c1, ax=a1, label='vertical cutoff rigidity (GV)')
    a1.set_title('Störmer cutoff, Rc = 14.5/L², IGRF 2025, 500 km, Kp=0', color=INK, fontsize=10, loc='left')
    fpp = np.where(fp > 1e-2, fp, 1e-2)
    c2 = a2.pcolormesh(LO, LA, fpp, norm=LogNorm(1e-1, fpp.max()), cmap=seq, shading='auto')
    fig.colorbar(c2, ax=a2, label='AP8MIN >10 MeV omni flux (cm⁻² s⁻¹)')
    a2.set_title('Trapped protons >10 MeV at 500 km (AP8MIN ×Armstrong, SAA drifted to 2025)', color=INK, fontsize=10,
                 loc='left')
    for a in (a1, a2):
        a.set_xlabel('geographic longitude (deg)', color=INK2)
        a.set_ylabel('geographic latitude (deg)', color=INK2)
        a.tick_params(colors=MUTED, labelcolor=INK2)
    fig.tight_layout()
    fig.savefig(os.path.join(out, 'fig_maps_500km.png'), dpi=130)
    plt.close(fig)
    i = np.unravel_index(np.argmax(Rc), Rc.shape)
    j = np.unravel_index(np.argmax(fp), fp.shape)
    return ['\n## Geomagnetic cutoff at 500 km\n\nmax vertical Rc = %.1f GV at (%.0f, %.0f); Smart & Shea grids give '
            '~15-17 GV over SE Asia at ISS altitudes.' % (Rc[i], LA[i], LO[i]),
            '\nAP8MIN >10 MeV peak at 500 km: %.3g cm^-2 s^-1 at (%.0f, %.0f).' % (fp[j], LA[j], LO[j])]


def radial_figure(out):
    """Radial dependence of the interplanetary components (figure only)."""
    # 1 AU is on the grid: the curves are normalized there, and the SEP scaling has a kink there.
    rr = np.unique(np.append(np.logspace(np.log10(0.3), np.log10(30), 30), 1.0))
    vals = {'GCR p >100 MeV': [], 'GCR Fe >100 MeV/n': [], 'SEP p >10 MeV (Oct-2003 peak, ECSS/Lario scaling)': [],
            'solar-wind p': []}
    for r in rr:
        res = interplanetary(r, Conditions(phi_MV=600, sep_event='sep2003_oct28', components=('gcr', 'sep', 'solar_wind'),
                                           max_Z=26))
        vals['GCR p >100 MeV'].append(res.integral('H', 100, comp='gcr'))
        vals['GCR Fe >100 MeV/n'].append(res.integral('Fe', 100, comp='gcr'))
        vals['SEP p >10 MeV (Oct-2003 peak, ECSS/Lario scaling)'].append(res.integral('H', 10, comp='sep'))
        vals['solar-wind p'].append(res.integral('H', 1e-6, comp='solar_wind'))
    fig, ax = plt.subplots(figsize=(7.5, 4.5), facecolor=PAPER)
    _style(ax)
    for (k, v), c in zip(vals.items(), [BLUE, ORANGE, AQUA, YELLOW]):
        v = np.array(v)
        ax.plot(rr, v / np.interp(1.0, rr, v), color=c, lw=2, label=k)
    ax.set_xscale('log')
    ax.set_yscale('log')
    ax.set_xlabel('heliocentric distance (AU)', color=INK2)
    ax.set_ylabel('flux relative to 1 AU', color=INK2)
    ax.legend(frameon=False, fontsize=8)
    ax.set_title('Radial scaling of interplanetary components', color=INK, fontsize=10, loc='left')
    fig.tight_layout()
    fig.savefig(os.path.join(out, 'fig_radial.png'), dpi=130)
    plt.close(fig)
    return []


def orbit_table():
    """Orbit-averaged integral fluxes for four reference orbits and free space."""
    lines = ['\n## Orbit-averaged integral fluxes (cm^-2 s^-1), phi=600 MV, Kp=2, AP8/AE8 MIN, quiet Sun\n',
             '| orbit | p>10 trapped | p>10 GCR | p>100 total | e>1 trapped | He>10/n GCR | Fe>10/n GCR | n>1 albedo '
             '| γ 10keV-10MeV |\n|---|---|---|---|---|---|---|---|---|']
    for name, orb in [('ISS 400 km 51.6°', Orbit.circular(400, 51.6)), ('SSO 800 km 98.6°', Orbit.circular(800, 98.6)),
                      ('MEO/GPS 20200 km 55°', Orbit.circular(20200, 55)), ('GEO 75°W', Orbit.geo(-75))]:
        res, _ = orbit_average(orb, Conditions(phi_MV=600, kp=2, trapped_solar='min'))
        lines.append('| %s | %.3g | %.3g | %.3g | %.3g | %.3g | %.3g | %.3g | %.3g |' % (
            name, res.integral('H', 10, comp='trapped'), res.integral('H', 10, comp='gcr'), res.integral('H', 100),
            res.integral('e-', 1, comp='trapped'), res.integral('He', 10), res.integral('Fe', 10),
            res.integral('n', 1), res.integral('gamma', 0.01, 10)))
    r1 = interplanetary(1.0, Conditions(phi_MV=600))
    lines.append('| interplanetary 1 AU | 0 | %.3g | %.3g | 0 | %.3g | %.3g | 0 | %.3g |' % (
        r1.integral('H', 10, comp='gcr'), r1.integral('H', 100), r1.integral('He', 10), r1.integral('Fe', 10),
        r1.integral('gamma', 0.01, 10)))
    return lines


# (measurement, conditions, measured n cm^-2 s^-1, (Rc GV, phi MV, E_lo, E_hi MeV, altitude km, magnetic latitude deg))
ALBEDO_NEUTRON_DATA = [
    ('OGO-6 1-10 MeV (Jenkins+1971) - fit anchor', 'Rc<=0.3 GV, 1969', 0.28, (0.3, 839, 1, 10, 100., 80)),
    ('OGO-6 1-10 MeV (Jenkins+1971) - fit anchor', 'Rc>=12 GV, 1969', 0.035, (12, 839, 1, 10, 100., 0)),
    ('Salyut-6 thermal-~5 MeV', 'mag. equator, 350 km, 1975-80', 0.06, (13, 650, 1e-6, 5, 350., 0)),
    ('Salyut-6 thermal-~5 MeV', '45 deg', 0.43, (3.26, 650, 1e-6, 5, 350., 45)),
    ('Salyut-6 thermal-~5 MeV', '60 deg', 0.58, (0.81, 650, 1e-6, 5, 350., 60)),
    ('Balloon leakage, thermal-20 MeV (PRL 20, 1048, 1968)', '42 deg, solar min', 0.36, (4.6, 480, 1e-6, 20, 100., 42)),
    ('OGO-6 total leakage 10 eV-5 MeV', 'lambda=0, 1969', 0.08, (14, 840, 1e-5, 5, 100., 0)),
    ('OGO-6 total leakage 10 eV-5 MeV', 'lambda=70, 1969', 0.80, (0.17, 840, 1e-5, 5, 100., 70)),
]


def albedo_neutron_flux(Rc, phi, a, b, alt=100.0, model='ogo6', mlat=None):
    """Albedo-neutron flux between a and b MeV (n cm^-2 s^-1) at cutoff Rc and altitude alt."""
    En = np.logspace(-6, 3, 3000)
    F = albedo.albedo_neutrons(En, [alt], [Rc], phi, model, [mlat] if mlat is not None else None)[0]
    m = (En >= a) & (En <= b)
    return np.trapezoid(F[m], En[m])


def albedo_neutron_table():
    """Albedo neutrons against satellite and balloon leakage measurements."""
    lines = ['\n## Albedo neutrons (cm^-2 s^-1): model vs measurements\n',
             '| measurement | conditions | measured | OGO-6-anchored model (default) | Kole 2015 as published |\n'
             '|---|---|---|---|---|']
    for name, cond, meas, (Rc, ph, a, b, alt, ml) in ALBEDO_NEUTRON_DATA:
        lines.append('| %s | %s | %.3g | %.3g | %.3g |' % (name, cond, meas, albedo_neutron_flux(Rc, ph, a, b, alt),
                                                          albedo_neutron_flux(Rc, ph, a, b, alt, 'kole2015', ml)))
    return lines


# HELIOS E6 oxygen, 1975-77, ~1 AU (Marquardt et al. 2018, Table 1): (E_lo, E_hi MeV/n, intensity, note)
HELIOS_OXYGEN = [(9, 13, 3.88e-6, 'ACR fit anchor'), (13, 28, 0.811e-6, 'ACR fit anchor'),
                 (21, 48, 0.315e-6, 'independent'), (52, 83, 0.454e-6, 'independent (GCR only)')]


def acr_oxygen_table():
    """GCR + ACR oxygen against HELIOS E6."""
    lines = ['\n## Oxygen at ~1 AU, 1975-77 (phi = 516 MV): GCR+ACR model vs HELIOS E6 (cm^-2 s^-1 sr^-1 (MeV/n)^-1)\n',
             '| bin (MeV/n) | HELIOS | model GCR | model ACR | model total | note |\n|---|---|---|---|---|---|']
    for a_, b_, v, note in HELIOS_OXYGEN:
        Eb = np.logspace(np.log10(a_), np.log10(b_), 300)
        g_ = np.trapezoid(gcr.force_field(8, Eb, 516.0), Eb) / (b_ - a_)
        ac = np.trapezoid(acr.intensity(8, Eb, 516.0), Eb) / (b_ - a_)
        lines.append('| %g-%g | %.3g | %.3g | %.3g | %.3g | %s |' % (a_, b_, v, g_, ac, g_ + ac, note))
    lines.append('\nACR solar-cycle factor vs phi: '
                 + ', '.join('%d MV: %.3g' % (p_, acr.solar_factor(p_)) for p_ in (400, 516, 650, 800, 950, 1100)))
    return lines


def leo_trapped_table():
    """LEO trapped protons: raw AP8, flight-data corrected, and with a modern field."""
    lines = ['\n## LEO trapped protons >10 MeV, orbit average (cm^-2 s^-1), AP8MIN native field\n',
             '| orbit | AP8 raw | x Armstrong & Colborn (2000) | modern-field AP8 (not recommended) |\n|---|---|---|---|']
    for name, orb in [('ISS 400 km 51.6', Orbit.circular(400, 51.6)), ('HST 540 km 28.5', Orbit.circular(540, 28.5)),
                      ('SSO 800 km 98.6', Orbit.circular(800, 98.6))]:
        vals = []
        for kw in (dict(trapped_correction='none'), dict(),
                   dict(trapped_correction='none', trapped_field_epoch=2024.9, saa_drift=False)):
            r_, _ = orbit_average(orb, Conditions(phi_MV=600, trapped_solar='min', components=('trapped',), **kw))
            vals.append(r_.integral('H', 10, comp='trapped'))
        lines.append('| %s | %.3g | %.3g | %.3g |' % (name, *vals))
    return lines


def solar_neutron_table():
    """Solar-flare neutrons of 1982 June 3."""
    Eg = np.logspace(0, 4, 4000)
    F = solar_neutrons.spectrum(Eg, '1982jun03', 1.0, 'fluence')
    return ['\n## Solar-flare neutrons, 1982 June 3 (Chupp 1990 emission spectrum, decay in flight)\n',
            '| quantity | model | reference |\n|---|---|---|',
            '| fluence >50 MeV at 1 AU (cm^-2) | %.3g | ~270 (Dunphy et al., as reported in Chupp 1998: 1991 Jun 11 limit <27 cm^-2 is ">10x less '
            'than 1982 Jun 3") |' % np.trapezoid(F[Eg >= 50], Eg[Eg >= 50]),
            '| survival of 10 MeV neutrons to 1 AU | %.3f | "only a few percent" (Muraki group review) |'
            % solar_neutrons.survival(10.0, 1.0),
            '| emission >50 MeV (sr^-1) | %.3g | ~2.2e29 (same source) |'
            % np.trapezoid(solar_neutrons.emission(Eg[Eg >= 50]), Eg[Eg >= 50])]


def flare_table():
    """Flare gamma-ray lines and hard X-rays by GOES class."""
    lines = ['\n## Flare gamma-ray lines and hard X-rays (peak flux at 1 AU)\n',
             '| GOES class | F35 (ph cm^-2 s^-1 keV^-1) | photon index | 2.223 MeV (ph cm^-2 s^-1) | 0.511 MeV '
             '| nuclear de-excitation total |\n|---|---|---|---|---|---|']
    for cls in ('M1', 'X1', 'X5', 'X17.2'):
        F35, g = photons.battaglia_params(photons.goes_flux(cls))
        lf = photons.line_fluxes(cls)
        lines.append('| %s | %.3g | %.2f | %.3g | %.3g | %.3g |' % (
            cls, F35, g, lf[2.223], lf[0.511], sum(v for k, v in lf.items() if k not in (2.223, 0.511))))
    f2223 = photons.line_fluxes('X17.2')[2.223]
    lines.append('\nCheck: 2003 Oct 28 (X17.2) total 2.223 MeV fluence measured by INTEGRAL/SPI ~1400 ph cm^-2 '
                 '(Kiener et al. 2006); the model peak flux x ~10-20 min gives ~%.0f-%.0f, i.e. x3-6 high but within '
                 'the ~x10 scatter of the line-flux vs GOES relation.' % (f2223 * 600, f2223 * 1200))
    return lines


def trapped_acr_table():
    """Trapped anomalous-cosmic-ray oxygen against SAMPEX."""
    lines = ['\n## Trapped ACR oxygen at L = 2, ~600 km (cm^-2 s^-1 sr^-1 (MeV/n)^-1)\n',
             '| phi (MV) | model at 20 MeV/n | SAMPEX/MAST 1992-98 (Leske et al. 1999, 26th ICRC, Fig. 1) |\n|---|---|---|']
    for ph in (450, 550, 700):
        j = trapped.trapped_acr(8, np.array([20.0]), [2.0], [600.0], ph)[0, 0] / (2 * np.pi)
        lines.append('| %d | %.3g | 1e-5 to 1e-4 (rising toward the 1996-97 minimum) |' % (ph, j))
    return lines


def jovian_table():
    """Jovian electrons at 1 AU next to the galactic electrons of this package."""
    lines = ['\n## Jovian electrons at 1 AU (e- m^-2 s^-1 sr^-1 MeV^-1, synodic average)\n',
             '| E (MeV) | Jovian model | galactic, this package (force field, phi 500) | note |\n|---|---|---|---|']
    for e in (1, 3, 10, 20, 30):
        lines.append('| %g | %.3g | %.3g | %s |' % (e, jovian.intensity(e) * 1e4,
                                                   gcr.force_field(-1, np.array([e]), 500.0)[0] * 1e4,
                                                   'normalization (350 at 1 MeV)' if e == 1 else ''))
    lines.append('\nThe force-field galactic electron intensity below ~100 MeV is far below the drift-diffusion '
                 'models (~4 at 1 MeV, Nndanganeni & Potgieter 2018): Jovian electrons dominate 1-25 MeV either way.')
    return lines


# DOSIS passive dosimeters in Columbus (Berger et al. 2016): (epoch, altitude km, absorbed dose
# range over the 11 locations in uGy/day). The paper gives absorbed dose only, no dose equivalent.
DOSIS = ((2010.5, 350.0, (195, 270)), (2012.5, 400.0, (260, 360)))
# The DOSTEL telescopes in Columbus at the end of May 2016 (Berger et al. 2017, abstract): absorbed
# dose up to 286 uGy/day (in silicon) with dose equivalent 647 uSv/day, the one measured dose
# equivalent compared here. (epoch, altitude km, uGy/day, uSv/day); the altitude, about 400 km, is
# our assumption for the ISS in May 2016.
DOSTEL_2016 = (2016.41, 400.0, 286.0, 647.0)
# Mean quality factor of the passive dosimeters at one location (Box X), TLD with track detectors:
# 3.3 +- 0.1 in DOSIS-1 (2009) and 3.1 +- 0.1 in DOSIS-2 (2009-10) (Hofstaetter et al. 2012). Context
# for the model's lower <Q>; no number below is computed from it.
PASSIVE_Q = (3.1, 3.3)
# DOSTEL in Columbus with the dose split into the part outside the South Atlantic Anomaly (GCR) and
# the part inside it (trapped protons), absorbed dose in silicon, uGy/day: six-month means of the
# "GCR_DLR" and "SAA_DLR" columns of Table 2 in Berger et al. (2020), J. Space Weather Space Clim.
# 10, 34. (date, altitude km, AP8 epoch, GCR, SAA). The altitudes are ours (the ISS flew at about
# 400 to 410 km in both periods), and so is the choice of AP8MAX for 2015 and AP8MIN for 2019.
DOSTEL_SPLIT = ((datetime(2015, 4, 1, tzinfo=timezone.utc), 402.0, 'max', 102.0, 66.0),
                (datetime(2019, 4, 1, tzinfo=timezone.utc), 410.0, 'min', 123.0, 138.0))
# Shuttle flights at 28.5 deg: name, date, altitude km, AP8 epoch, TLD dose at location 1 in uGy/day
# (Wilson et al. 2002, NASA/TM-2002-211668, Table 5).
SHUTTLE_28 = (('STS-31, April 1990, location 1', datetime(1990, 4, 26, tzinfo=timezone.utc), 617.0, 'max', 2141.0, 1),
              ('STS-82, February 1997, location 1', datetime(1997, 2, 15, tzinfo=timezone.utc), 600.0, 'min', 2978.0, 1),
              # Table 2 of the same report, beside the neutron measurement made at location 2
              ('STS-31, April 1990, location 2', datetime(1990, 4, 26, tzinfo=timezone.utc), 617.0, 'max', 1660.0, 2))


def shielding_tables():
    """Geant4 fold against MSL/RAD, ISS DOSIS and SHIELDOSE-2."""
    if not shielding.available():
        return ['\nShielding comparisons skipped: no response matrices in spacerad/data/shield.']
    lines = ['\n## GCR dose behind aluminum (Geant4 response matrices) vs MSL/RAD cruise 2011-12\n']
    ph_msl = float(np.mean([gcr.phi_for_date(y) for y in np.linspace(2011.92, 2012.55, 20)]))
    r_ = interplanetary(1.2, Conditions(phi_MV=ph_msl))
    lines.append('phi = %.0f MV (Usoskin, Dec 2011 - Jul 2012), r = 1.2 AU. RAD (Zeitlin et al. 2013; Guo et al. 2015): '
                 'Si 0.332 +- 0.023 mGy/day, plastic 0.461 +- 0.092 mGy/day, 1.84 +- 0.33 mSv/day. RAD sat behind a '
                 'broad shielding distribution, mostly below ~10-20 g/cm^2.\n' % ph_msl)
    lines.append('| Al (g/cm^2) | Si (mGy/d) | water (mGy/d) | dose equiv. (mSv/d) | <Q> |\n|---|---|---|---|---|')
    for t in shielding.available():
        s_ = shielding.fold(r_, t)
        dw = shielding.dose(s_, 'water')
        ds = shielding.dose(s_, 'Si')
        lines.append('| %g | %.3f | %.3f | %.2f | %.2f |' % (t, ds['mGy_day'], dw['mGy_day'], dw['mSv_day'], dw['Q']))
    lines.append('\nCharged particles: point dose (fluence x stopping power). Neutrons and photons: mean dose in a 15 cm '
                 'water sphere from Geant4 coefficients. Both are included in the water columns. Measured over model '
                 'is taken at 10 g/cm^2, standing for where RAD sat; the website\'s deep-space place publishes dose '
                 'equivalent 5 g/cm^2 deeper than its 10 g/cm^2 wall, at the organs, where no detector sits.')

    lines.append('\n## ISS Columbus (DOSIS passive dosimeters, Berger et al. 2016, SWSC 6, A39) vs model behind '
                 '20-30 g/cm^2 Al\n')
    lines.append('| epoch | altitude | measured (uGy/day, 11 locations) | model water 20 / 30 g/cm^2 (uGy/day) '
                 '| model dose equiv. 20 / 30 (uSv/day) | model <Q> 20 / 30 |\n|---|---|---|---|---|---|')
    interior = []
    for yr, alt, meas in DOSIS:
        ph = gcr.phi_for_date(yr)
        r_, _ = orbit_average(Orbit.circular(alt, 51.6),
                              Conditions(date=datetime(int(yr), 7, 1, tzinfo=timezone.utc), phi_MV=ph, kp=2))
        v = [shielding.dose(shielding.fold(r_, t), 'water') for t in (20.0, 30.0)]
        lines.append('| %g (phi %.0f) | %g km | %g-%g | %.0f / %.0f | %.0f / %.0f | %.2f / %.2f |' % (
            yr, ph, alt, meas[0], meas[1], v[0]['mGy_day'] * 1e3, v[1]['mGy_day'] * 1e3, v[0]['mSv_day'] * 1e3,
            v[1]['mSv_day'] * 1e3, v[0]['Q'], v[1]['Q']))
        interior.append((yr, ph, alt, meas, habitat.habitat_dose(r_, habitat.ISS_INTERIOR),
                         habitat.habitat_dose(r_, habitat.ISS_INTERIOR, extra=5)))
    lines.append('\nThe passive dosimeters at one location (Box X) measured <Q> = %.1f to %.1f (TLD with track detectors, '
                 'DOSIS-1 and DOSIS-2, 2009-10; Hofstaetter et al. 2012); the DOSTEL telescopes in May 2016 give 647 uSv '
                 'over 286 uGy, about 2.3 (Berger et al. 2017). The model <Q> is lower than both. For DOSTEL this is '
                 'mostly a difference of definition: the telescope reads energy deposits, nuclear reactions in the '
                 'silicon included, as LET. A Geant4 telescope in the model field, analyzed the same way '
                 '(validation/dostel_telescope.py), reads <Q> = 3.0 for cosmic rays and 1.14 for trapped protons '
                 'against a measured 3.13 to 3.20 and 1.20 to 1.22, and 394 uSv/day for cosmic rays against about '
                 '385. Trapped protons '
                 'are anisotropic in LEO; the fold treats them as isotropic.' % PASSIVE_Q)

    lines.append('\n## ISS Columbus (DOSIS, DOSTEL) vs model inside the ISS interior distribution\n')
    lines.append('The same orbits, folded sector by sector through the as-built shielding distribution of a point '
                 'inside the station (median 55 g/cm^2, 10 % and 90 % points at 10 and 100 g/cm^2, Koontz et al. '
                 '2005; ends at 3 and 200 g/cm^2 assumed), as the website does for the ISS (spacerad.habitat, '
                 'model/src/targets.js). Measured over model is taken where the dosimeters sit, at the wall '
                 '(no body depth). The website publishes absorbed dose at the wall and dose equivalent 5 g/cm^2 '
                 'deeper, at the organs; that column is the model only, since no dosimeter sits there.\n')
    lines.append('| epoch | measured absorbed (uGy/day) | model absorbed (uGy/day) | measured / model '
                 '| model <Q> | model dose equiv., organs (uSv/day) |\n|---|---|---|---|---|---|')
    for yr, ph, alt, (m0, m1), d, body in interior:
        D = d['mGy_day'] * 1e3
        lines.append('| %g (phi %.0f, %g km) | %g-%g | %.0f | %.2f-%.2f | %.2f | %.0f |' % (
            yr, ph, alt, m0, m1, D, m0 / D, m1 / D, d['Q'], body['mSv_day'] * 1e3))
    lo = min(m[0] / d['mGy_day'] / 1e3 for _, _, _, m, d, _ in interior)
    hi = max(m[1] / d['mGy_day'] / 1e3 for _, _, _, m, d, _ in interior)
    yr, alt, m_gy, m_sv = DOSTEL_2016
    ph = gcr.phi_for_date(yr)
    r_, _ = orbit_average(Orbit.circular(alt, 51.6),
                          Conditions(date=datetime(2016, 5, 28, tzinfo=timezone.utc), phi_MV=ph, kp=2))
    d = habitat.habitat_dose(r_, habitat.ISS_INTERIOR)
    body = habitat.habitat_dose(r_, habitat.ISS_INTERIOR, extra=5)
    H = d['mSv_day'] * 1e3
    lines.append('\n| epoch | measured dose equiv. (uSv/day) | model dose equiv., wall (uSv/day) | measured / model '
                 '| model <Q> | model dose equiv., organs (uSv/day) |\n|---|---|---|---|---|---|')
    lines.append('| %g (phi %.0f, about %g km), DOSTEL | %g | %.0f | %.2f | %.2f | %.0f |' % (
        yr, ph, alt, m_sv, H, m_sv / H, d['Q'], body['mSv_day'] * 1e3))
    lines.append('\nMeasured over model: absorbed dose %.2f to %.2f over both DOSIS epochs, dose equivalent %.2f '
                 '(DOSTEL, May 2016). The spread of the absorbed dose is the spread over the 11 locations in '
                 'Columbus, which sit at different depths; the interior distribution is one typical point. The '
                 'DOSTEL value is the highest of the end of May 2016 ("up to").' % (lo, hi, m_sv / H))
    lines.append('\n## ISS Columbus, cosmic rays and trapped protons apart (DOSTEL, Berger et al. 2020, Table 2)\n')
    lines.append('Absorbed dose in silicon, six-month means for January to June of 2015 and of 2019, the part '
                 'outside the South Atlantic Anomaly (GCR) and the part inside it (SAA) apart, against the model '
                 'inside the ISS interior distribution: its cosmic rays with the albedo and secondary particles, '
                 'and its trapped protons from AP8 as it is and with the Armstrong & Colborn (2000) factor of 2. '
                 'This is the comparison that decided the default: with the factor the trapped dose is 1.6 to 1.7 '
                 'times the measurement, without it 0.8 to 0.9 times. The engine applied the factor by default '
                 'until 2026-12-11. Altitudes and the AP8 epoch are our choices.\n')
    lines.append('| period (phi, altitude, AP8) | GCR measured | GCR model | measured / model | SAA measured '
                 '| SAA model, AP8 | measured / model | SAA model, AP8 x2 | measured / model |\n'
                 '|---|---|---|---|---|---|---|---|---|')
    at_dostel = []
    for when, alt, sol, m_gcr, m_saa in DOSTEL_SPLIT:
        ph = gcr.phi_for_date(when.year + (when.month - 0.5) / 12)
        orb = Orbit.circular(alt, 51.6)

        def si(dist=habitat.ISS_INTERIOR, **kw):
            r_, _ = orbit_average(orb, Conditions(date=when, phi_MV=ph, kp=2, trapped_solar=sol, **kw))
            return habitat.habitat_dose(r_, dist, target='Si')['mGy_day'] * 1e3
        g = si(components=('gcr', 'albedo', 'secondary'))
        t0 = si(components=('trapped',), trapped_correction='none')
        t2 = si(components=('trapped',), trapped_correction='armstrong2000')
        lines.append('| %d (phi %.0f, %g km, AP8%s) | %g | %.0f | %.2f | %g | %.0f | %.2f | %.0f | %.2f |' % (
            when.year, ph, alt, sol.upper(), m_gcr, g, m_gcr / g, m_saa, t0, m_saa / t0, t2, m_saa / t2))
        gd = si(habitat.COLUMBUS_DOSTEL, components=('gcr', 'albedo', 'secondary'))
        td = si(habitat.COLUMBUS_DOSTEL, components=('trapped',))
        at_dostel.append('| %d | %g | %.0f | %.2f | %g | %.0f | %.2f | %.0f | %.2f |' % (
            when.year, m_gcr, gd, m_gcr / gd, m_saa, td, m_saa / td, 2 * td, m_saa / (2 * td)))
    lines.append('\nThe same with the shielding of the place where the telescopes sit (NASA ray trace of the Columbus '
                 'CAD model, read off the cumulative curve in Rios 2017, Fig. 23b; median 36 g/cm^2, a fifth of the '
                 'solid angle below 10 g/cm^2), in place of the generic interior. The cosmic-ray part is then within '
                 '2 %, and the trapped part 11 to 15 % high where the generic interior left it low: the sign of the '
                 'trapped residual depends on the shielding, its size does not reach the factor of 2.\n')
    lines.append('| period | GCR measured | GCR model | measured / model | SAA measured | SAA model, AP8 '
                 '| measured / model | SAA model, AP8 x2 | measured / model |\n|---|---|---|---|---|---|---|---|---|')
    lines += at_dostel
    lines.append('\n## Space Shuttle at 28.5 deg and about 600 km (TLD at dosimeter location 1, Wilson et al. 2002, '
                 'Table 5)\n')
    lines.append('Two flights to the Hubble telescope, where trapped protons give nearly all the dose. Total absorbed '
                 'dose from the thermoluminescence dosimeters at location 1 of the crew compartment, against the model '
                 '(water, cosmic rays with albedo and secondaries plus AP8 protons) folded through the shielding '
                 'distribution of that location (Kim & Cucinotta 2006, slide 11, read off the plot; it has no point '
                 'below 5 g/cm^2, and the start at 1.5 g/cm^2 is our assumption). The altitude of STS-82, 600 km, '
                 'and the AP8 epochs are our choices. An earlier version of the same distribution (Atwell & Beever '
                 '1987, in Benton & Parnell) is thicker and gives about 1.4 and 0.7 where this one gives 1.1 and 0.6. '
                 'The third row is a warning against reading the first two as 10 % accuracy: on STS-31 the report '
                 'also gives 1660 uGy/day beside the neutron measurement made at location 2, the least shielded '
                 '(half its solid angle below 4 g/cm^2; Badavi 2007, Fig. 11a), where the model gives twice that. '
                 'The measured dose is lower at the thinner location, which an isotropic flux cannot do: trapped '
                 'protons at this altitude are strongly directional and the Shuttle held its attitude. Over the '
                 'two locations AP8 as it is spans 0.5 to 1.1 of the measurement, and the factor of 2 is worse at '
                 'both. Inside the Shuttle between 1 and 15 MeV the model has 1.9 neutrons/cm^2/s on STS-31 '
                 '(Bonner spheres: 2.9, reanalyzed 3.9) and 0.7 on STS-36 at 62 deg and 246 km (0.4, reanalyzed '
                 '0.6), sector by sector at location 2; a neutron does not keep the direction of the proton that '
                 'made it, so the sector fold is a poor picture of them.\n')
    lines.append('| flight (phi, altitude, AP8) | measured (uGy/day) | model GCR | model trapped | model total '
                 '| measured / model | model total, AP8 x2 | measured / model |\n|---|---|---|---|---|---|---|---|')
    for name, when, alt, sol, meas, loc in SHUTTLE_28:
        ph = gcr.phi_for_date(when.year + (when.month - 0.5) / 12)
        orb = Orbit.circular(alt, 28.5)

        def water(comp):
            r_, _ = orbit_average(orb, Conditions(date=when, phi_MV=ph, kp=2, trapped_solar=sol, components=comp))
            return habitat.habitat_dose(r_, habitat.SHUTTLE_DLOC1 if loc == 1 else habitat.SHUTTLE_DLOC2)['mGy_day'] * 1e3
        g, t = water(('gcr', 'albedo', 'secondary')), water(('trapped',))
        lines.append('| %s (phi %.0f, %g km, AP8%s) | %g | %.0f | %.0f | %.0f | %.2f | %.0f | %.2f |' % (
            name, ph, alt, sol.upper(), meas, g, t, g + t, meas / (g + t), g + 2 * t, meas / (g + 2 * t)))
    lines.append('\n## A second low orbit: Shuttle STS-40, 39 deg, 278 x 296 km, June 1991 (Badhwar et al. 1992)\n')
    when = datetime(1991, 6, 8, tzinfo=timezone.utc)
    ph = gcr.phi_for_date(1991.43)
    lines.append('A tissue-equivalent proportional counter inside Spacelab measured 53.4 uGy/day from cosmic rays '
                 '(<Q> 2.74) and 42.1 uGy/day from trapped protons (<Q> 1.83). The shielding of its location is not '
                 'in the abstract we have, so the model is given behind 10 and 20 g/cm^2 of aluminum; phi = %.0f MV, '
                 'AP8MAX. The cosmic-ray dose brackets the measurement. The trapped dose falls so steeply with depth '
                 'that this flight cannot say whether AP8 wants the Armstrong & Colborn factor here: the authors\' '
                 'own calculation with AP8MAX gave 24.3 uGy/day, 0.58 of the measurement, the opposite of the ISS '
                 'result above. The model\'s trapped <Q> is well below the counter\'s, which measures lineal '
                 'energy, not LET.\n' % ph)
    lines.append('| | measured | model, 10 g/cm^2 | model, 20 g/cm^2 |\n|---|---|---|---|')
    orb = Orbit.circular(287.0, 39.0)
    rows = (('GCR, albedo and secondaries: uGy/day, <Q>', (53.4, 2.74), dict(components=('gcr', 'albedo', 'secondary'))),
            ('trapped, AP8MAX: uGy/day, <Q>', (42.1, 1.83), dict(components=('trapped',))),
            ('trapped, AP8MAX x2: uGy/day, <Q>', (42.1, 1.83),
             dict(components=('trapped',), trapped_correction='armstrong2000')))
    for name, (m_d, m_q), kw in rows:
        r_, _ = orbit_average(orb, Conditions(date=when, phi_MV=ph, kp=3, trapped_solar='max', **kw))
        cells = []
        for t in (10.0, 20.0):
            d = shielding.dose(shielding.fold(r_, t), 'water')
            cells.append('%.0f, %.2f' % (d['mGy_day'] * 1e3, d['Q']))
        lines.append('| %s | %g, %g | %s | %s |' % (name, m_d, m_q, cells[0], cells[1]))
    try:
        from spacerad.dose import dose_depth
        lines.append('\n## Proton dose in Si behind Al, Aug 1972 SEP event fluence (Gy): Geant4 fold vs straight-ahead '
                     'CSDA vs SHIELDOSE-2\n')
        cond = Conditions(phi_MV=600, sep_event='sep1972_aug04', sep_mode='fluence', components=('sep',), max_Z=1)
        r_ = interplanetary(1.0, cond)
        ts = shielding.available()
        sd = dose_depth(r_, [t / 2.699 * 10.0 for t in ts], 'Si')
        st_ = shielding._stopping()

        def Ssi(e):
            return np.exp(np.interp(np.log(e), np.log(st_['E']), np.log(st_['G4_Si|H'])))

        Eg = np.logspace(-3, 4, 3000)
        Rg = np.concatenate([[0], np.cumsum(np.diff(Eg) / (0.97 * Ssi(0.5 * (Eg[1:] + Eg[:-1]))))])  # Al ~ 0.97 Si
        E_, F_ = r_.E, r_.data['H']['sep']
        lines.append('| Al (g/cm^2) | Geant4 fold, void average (all secondaries) | straight-ahead CSDA, normal path '
                     '(= center of a sphere, no nuclear losses) | SHIELDOSE-2 solid sphere (IRBEM) |\n|---|---|---|---|')
        for k_, t in enumerate(ts):
            ds = shielding.dose(shielding.fold(r_, t), 'Si')
            Rin = np.interp(E_, Eg, Rg)
            m_ = Rin > t
            csda = np.sum(F_[m_] * np.gradient(E_)[m_] * Ssi(np.interp(Rin[m_] - t, Rg, Eg))) * 1.602176634e-10
            lines.append('| %g | %.3g | %.3g | %.3g |' % (t, ds['charged_Gy_s'], csda, sd['proton_untrapped'][k_, 2] * 0.01))
        lines.append('\nThe fold gives the average over the inside of the shell. There, oblique paths through the wall '
                     'reduce the dose to ~0.6-0.8 of the center value for these steep spectra, so it should sit below the '
                     'straight-ahead column, and it does. SHIELDOSE-2 through IRBEM comes out below both at thin depths. '
                     'We have not resolved this; it looks like a normalization convention.')
        lines.append('\n(SEP in fluence mode, so "Gy/s" columns are event totals in Gy.)')
    except ImportError as e:  # SpacePy/IRBEM missing
        lines.append('SHIELDOSE-2 comparison skipped: %s' % e)
    return lines



# Chang'e 4 LND, charged particles, 3-12 January and 31 January to 10 February 2019 (Zhang et al. 2020)
LND = dict(uGy_h=(10.2, 1.1), uSv_h=(57.1, 10.6), Q=(4.3, 0.7), si_to_water=1.30, wall=1.0, phi=436.0,
           protons=(64.7, 76.7, 0.64, 0.07))
# Published curves at solar minimum, mSv/yr. Dobynde & Guo: read by us off figure 1a of the preprint,
# about +-10. Matthiae & Berger: quoted in the text, a half-sphere of soil over a 2 m room.
BURIED = {98: 401, 194: 285, 283: 184, 372: 112, 461: 67}
SHELTER = {90: 240, 180: 200}


def moon_tables():
    """The lunar surface against LND, and the dose under regolith against two published calculations."""
    free = interplanetary(1.0, Conditions(date=datetime(2019, 2, 1, tzinfo=timezone.utc), phi_MV=LND['phi']))
    top = moon.surface(free)
    d = shielding.dose(shielding.fold(top, LND['wall']))
    sky = shielding.dose(shielding.fold(free, LND['wall']))
    h = 3600e6
    D = d['charged_Gy_s'] * h / LND['si_to_water']
    H = sum(v[1] for k, v in d['by_species'].items() if k not in ('n', 'gamma')) * h
    Q = H / (d['charged_Gy_s'] * h)
    lo, hi, ratio, err = LND['protons']
    lines = ["\n## Lunar surface: Chang'e 4 LND, January and February 2019\n",
             'Charged particles behind %g g/cm2 of aluminum, phi = %g MV. Silicon dose is the water dose over %.2f, '
             'the factor LND uses. The proton ratio compares the intensity within 30 degrees of straight up with the '
             'sky.\n' % (LND['wall'], LND['phi'], LND['si_to_water']),
             '| | LND | model | model/LND |\n|---|---|---|---|']
    for name, (m, e), v in (('absorbed dose, uGy/h in Si', LND['uGy_h'], D), ('dose equivalent, uSv/h', LND['uSv_h'], H),
                            ('mean quality factor', LND['Q'], Q),
                            ('upward/downward protons, %g to %g MeV' % (lo, hi), (ratio, err), moon.cone_ratio(free, lo, hi))):
        lines.append('| %s | %g +- %g | %.3g | %.2f |' % (name, m, e, v, v / m))
    lines.append('\nThe ground supplies %.0f %% of the charged dose; half of the free-space dose is %.2f uGy/h in Si.\n'
                 % (100 * (1 - 0.5 * sky['charged_Gy_s'] / d['charged_Gy_s']),
                    0.5 * sky['charged_Gy_s'] * h / LND['si_to_water']))
    lines.append('\n## Dose under lunar soil at solar minimum, mSv/yr\n')
    lines.append('The model gives the dose equivalent under the soil and 5 g/cm2 of body. Dobynde & Guo give effective dose '
                 'in a buried shelter, Matthiae & Berger a whole-body dose equivalent under a half-sphere: three '
                 'quantities, so the spread is not an error bar.\n')
    lines.append('| soil, g/cm2 | model | from neutrons | Dobynde & Guo (2024) | Matthiae & Berger (2024) |\n|---|---|---|---|---|')
    depth = habitat.DepthDose(moon.ions(free), material=moon.MATERIAL)
    year = 86400e3 * 365.25
    s = habitat.DepthDose(top).at(0.3 + moon.BODY)
    lines.append('| 0 (suit) | %.0f | %.0f %% | - | 310 |' % (sum(v[1] for v in s.values()) * year,
                                                             100 * s['n'][1] / sum(v[1] for v in s.values())))
    for t in sorted(set(BURIED) | set(SHELTER)):
        by = depth.at(t + moon.BODY)
        tot = sum(v[1] for v in by.values())
        lines.append('| %d | %.0f | %.0f %% | %s | %s |' % (t, tot * year, 100 * by['n'][1] / tot, BURIED.get(t, '-'),
                                                         SHELTER.get(t, '-')))
    return lines


def provenance():
    """Closing section: what produced the numbers."""
    import scipy
    try:
        import spacepy
        sp = spacepy.__version__
    except ImportError:
        sp = 'not installed'
    return ['\n## Provenance\n',
            'Generated by `engine/validation/run_validation.py` with spacerad %s, numpy %s, scipy %s, SpacePy %s. '
            'Do not edit this file by hand: change the script or the engine and regenerate.'
            % (spacerad.__version__, np.__version__, scipy.__version__, sp)]


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--out', default=HERE, help='output directory (default: next to this script)')
    ap.add_argument('--date', default=datetime.now(timezone.utc).strftime('%Y-%m-%d'),
                    help='date for the header line (default: today, UTC)')
    a = ap.parse_args(argv)
    out = os.path.abspath(os.path.expanduser(a.out))
    os.makedirs(out, exist_ok=True)
    if not geomag.HAVE_IRBEM:
        raise SystemExit('run_validation.py needs SpacePy (IRBEM) for the geomagnetic and trapped-belt sections: '
                         'pip install spacepy')
    lines = []
    lines += gcr_vs_ams02(out)
    lines += sep_vs_goes()
    lines += sep_library_vs_presets()
    lines += maps_500km(out)
    lines += radial_figure(out)
    lines += orbit_table()
    lines += albedo_neutron_table()
    lines += acr_oxygen_table()
    lines += leo_trapped_table()
    lines += solar_neutron_table()
    lines += flare_table()
    lines += trapped_acr_table()
    lines += jovian_table()
    lines += shielding_tables()
    lines += moon_tables()
    body = '\n'.join(lines) + '\n'
    header = ('# Validation results\n\n'
              '> Status: snapshot · Updated %s · Applies to: engine\n\n'
              'Model values against published measurements. Sources are listed in the bibliography of this '
              'repository.\n\n' % a.date)
    with open(os.path.join(out, 'VALIDATION_RESULTS.md'), 'w', encoding='utf-8') as f:
        f.write(header + body + '\n'.join(provenance()) + '\n')
    print(body)


if __name__ == '__main__':
    main()
