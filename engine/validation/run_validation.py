"""Validation of the spacerad engine against published measurements.

Produces, next to this script (or under ``--out``):

* ``VALIDATION_RESULTS.md``: tables comparing the models with AMS-02, GOES, OGO-6, Salyut-6,
  HELIOS, SAMPEX, MSL/RAD, ISS DOSIS (behind 20 and 30 g/cm2, and inside the ISS interior
  distribution) and SHIELDOSE-2;
* ``fig_gcr_vs_ams02.png``, ``fig_maps_500km.png``, ``fig_radial.png``.

Inputs: the ``spacerad`` package (AP8/AE8 and IGRF through IRBEM, Geant4 response matrices) and
``ams02_proton_2011_2013_PRL114_171103.csv`` (AMS Collaboration 2015, PRL 114, 171103,
Supplemental Table I). Runtime: under a minute. Needs numpy, scipy, matplotlib and SpacePy 0.7.
The numbers are deterministic; the PNG bytes depend on the matplotlib version and fonts.

    python validation/run_validation.py                 # rewrites the files next to this script
    python validation/run_validation.py --out /tmp/x    # writes to /tmp/x instead
"""
import argparse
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
                      shielding, habitat, Conditions, Orbit, orbit_average, interplanetary)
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
# range over the 11 locations in uGy/day), and the measured mean quality factor of DOSIS-1.
DOSIS = ((2010.5, 350.0, (195, 270)), (2012.5, 400.0, (260, 360)))
DOSIS_Q = 3.3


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
                 'water sphere from Geant4 coefficients. Both are included in the water columns.')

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
        interior.append((yr, ph, alt, meas, habitat.habitat_dose(r_, habitat.ISS_INTERIOR)))
    lines.append('\nDOSIS-1 measured <Q> = 3.3 +- 0.1 (TLD + track detectors). The model <Q> is lower, because the '
                 'point-dose method leaves out target fragments made inside the body by protons. Trapped protons are '
                 'anisotropic in LEO; the fold treats them as isotropic.')

    lines.append('\n## ISS Columbus (DOSIS) vs model inside the ISS interior distribution\n')
    lines.append('The same orbits, folded sector by sector through the as-built shielding distribution of a point '
                 'inside the station (median 55 g/cm^2, 10 %% and 90 %% points at 10 and 100 g/cm^2, Koontz et al. '
                 '2005; ends at 3 and 200 g/cm^2 assumed), as the website does for the ISS (spacerad.habitat, '
                 'model/src/targets.js). Measured dose equivalent is the measured absorbed dose times the measured '
                 '<Q> of %.1f.\n' % DOSIS_Q)
    lines.append('| epoch | measured absorbed (uGy/day) | model absorbed (uGy/day) | measured / model '
                 '| measured dose equiv. (uSv/day) | model dose equiv. (uSv/day) | measured / model | model <Q> |'
                 '\n|---|---|---|---|---|---|---|---|')
    for yr, ph, alt, (m0, m1), d in interior:
        D, H = d['mGy_day'] * 1e3, d['mSv_day'] * 1e3
        lines.append('| %g (phi %.0f, %g km) | %g-%g | %.0f | %.2f-%.2f | %.0f-%.0f | %.0f | %.2f-%.2f | %.2f |' % (
            yr, ph, alt, m0, m1, D, m0 / D, m1 / D, m0 * DOSIS_Q, m1 * DOSIS_Q, H, m0 * DOSIS_Q / H, m1 * DOSIS_Q / H,
            d['Q']))
    lo = min(m[0] / d['mGy_day'] / 1e3 for _, _, _, m, d in interior)
    hi = max(m[1] / d['mGy_day'] / 1e3 for _, _, _, m, d in interior)
    lo_h = min(m[0] * DOSIS_Q / d['mSv_day'] / 1e3 for _, _, _, m, d in interior)
    hi_h = max(m[1] * DOSIS_Q / d['mSv_day'] / 1e3 for _, _, _, m, d in interior)
    lines.append('\nOver both epochs, measured over model: absorbed dose %.2f to %.2f, dose equivalent %.2f to %.2f. '
                 'The spread of the measurement is the spread over the 11 locations in Columbus, which sit at '
                 'different depths; the interior distribution is one typical point.' % (lo, hi, lo_h, hi_h))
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
    body = '\n'.join(lines) + '\n'
    header = ('# Validation results\n\n'
              '> Status: snapshot · Updated %s · Applies to: engine\n\n'
              'Model values against published measurements. Sources are listed in the bibliography of this '
              'repository.\n\n' % a.date)
    with open(os.path.join(out, 'VALIDATION_RESULTS.md'), 'w') as f:
        f.write(header + body + '\n'.join(provenance()) + '\n')
    print(body)


if __name__ == '__main__':
    main()
