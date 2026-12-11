"""Command-line interface.

Examples
  python -m spacerad orbit --perigee 400 --inc 51.6 --phi 600 --kp 2 --out iss
  python -m spacerad orbit --geo-lon -75 --solar max --sep sep2003_oct28 --out geo_storm
  python -m spacerad orbit --perigee 600 --apogee 39000 --inc 63.4 --argp 270 --out molniya
  python -m spacerad point --alt 500 --lat -30 --lon -45 --out saa
  python -m spacerad ip --r 1.52 --phi 450 --out mars_cruise
  python -m spacerad orbit --perigee 500 --inc 97.4 --dose --out sso500         (adds dose-depth CSV)
  python -m spacerad orbit --perigee 500 --inc 28.5 --trapped-p-file ap9_p.csv   (use AP9 output)
  python -m spacerad ip --r 1.0 --phi 450 --shield 10 --out cruise_10gcm2         (inside 10 g/cm^2 Al)
  python -m spacerad ip --r 1.0 --sep sep2003_oct28 --flare X17 --solar-neutrons 2003oct28 --out halloween
  python -m spacerad list-events
Outputs <out>_binned.csv, <out>_diff.csv and <out>.png (if matplotlib is present).
"""
import argparse
from datetime import datetime, timezone
import numpy as np

from . import Conditions, Orbit, orbit_average, interplanetary, at_point, sep
from .core import ALL_COMPONENTS


def _cond(a):
    """Conditions from the parsed command-line arguments."""
    date = datetime.strptime(a.date, '%Y-%m-%d').replace(tzinfo=timezone.utc)
    comps = ALL_COMPONENTS if not a.components else tuple(a.components.split(','))
    override = {}
    for key, path in (('p', a.trapped_p_file), ('e', a.trapped_e_file)):
        if path:
            override[key] = _read_spectrum_csv(path)
    return Conditions(date=date, phi_MV=a.phi, kp=a.kp, trapped_solar=a.solar, sep_event=a.sep,
                      sep_mode=a.sep_mode, sep_duration_h=a.sep_hours, flare=a.flare,
                      geo_plasma='worst' if a.geo_worst else None, components=comps,
                      open_above_L5=not a.stormer_everywhere, trapped_field_epoch=a.trapped_epoch,
                      trapped_correction='armstrong2000' if a.trapped_correction else 'none',
                      saa_drift=not a.no_saa_drift, neutron_model=a.neutron_model, acr=not a.no_acr,
                      trapped_override=override or None, jovian=not a.no_jovian,
                      solar_neutrons=_sn(a.solar_neutrons))


def _read_spectrum_csv(path):
    """Read a two-column spectrum, energy (MeV) and omnidirectional flux (cm^-2 s^-1 MeV^-1), from a
    CSV file. Lines starting with '#' and one header line such as ``E_MeV,flux`` are skipped."""
    rows = []
    with open(path) as f:
        for n, line in enumerate(f, start=1):
            line = line.strip()
            if not line or line.startswith('#'):
                continue
            cells = line.split(',')
            try:
                rows.append((float(cells[0]), float(cells[1])))
            except (ValueError, IndexError):
                if rows:
                    raise SystemExit('%s, line %d: expected "energy,flux" as two numbers, got %r' % (path, n, line))
                # a header line before the first data row
    if len(rows) < 2:
        raise SystemExit('%s: need at least two "energy,flux" rows, found %d' % (path, len(rows)))
    d = np.array(rows)
    return d[:, 0], d[:, 1]


def _sn(v):
    """Solar-neutron option: a number if the text parses as one, otherwise the preset name."""
    if v is None:
        return None
    try:
        return float(v)
    except ValueError:
        return v


def _edges(a):
    """Energy-bin edges (MeV): --edges if given, otherwise --nbins logarithmic bins from --emin to --emax."""
    if a.edges:
        return np.array([float(x) for x in a.edges.split(',')])
    return np.logspace(np.log10(a.emin), np.log10(a.emax), a.nbins + 1)


def main(argv=None):
    """Entry point of `python -m spacerad` and of the `spacerad` console script."""
    p = argparse.ArgumentParser(prog='spacerad', description=__doc__,
                                formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = p.add_subparsers(dest='cmd', required=True)
    for name in ('orbit', 'point', 'ip'):
        s = sub.add_parser(name)
        s.add_argument('--date', default='2025-01-01')
        s.add_argument('--phi', type=float, default=None, help='modulation potential, MV (default: from date, monthly table from 1951-02)')
        s.add_argument('--kp', type=float, default=2.0)
        s.add_argument('--solar', default='auto', choices=['auto', 'min', 'max'], help='AP8/AE8 MIN or MAX')
        s.add_argument('--sep', default=None, help='SEP reference event key (see list-events)')
        s.add_argument('--sep-mode', default='peak', choices=['peak', 'average', 'fluence'])
        s.add_argument('--sep-hours', type=float, default=None)
        s.add_argument('--flare', default=None, help='GOES class, e.g. X1')
        s.add_argument('--geo-worst', action='store_true', help='add ECSS worst-case GEO plasma')
        s.add_argument('--stormer-everywhere', action='store_true', help='apply Stormer cutoff above L=5 too')
        s.add_argument('--trapped-epoch', type=float, default=None, help='IGRF epoch for AP8/AE8 B,L (default native)')
        s.add_argument('--no-acr', action='store_true', help='switch off anomalous cosmic rays')
        s.add_argument('--no-jovian', action='store_true', help='switch off Jovian electrons')
        s.add_argument('--solar-neutrons', default=None,
                       help="solar-flare neutrons: '1982jun03', '2003oct28' or a scale factor x Chupp (1990)")
        s.add_argument('--shield', type=float, default=None,
                       help='fold through a spherical Al shell of this areal thickness (g/cm^2), Geant4 matrices')
        s.add_argument('--shield-dose', action='store_true',
                       help='with --shield: print charged-particle dose and ICRP-60 dose-equivalent rates')
        s.add_argument('--neutron-model', default='ogo6', choices=['ogo6', 'kole2015'])
        s.add_argument('--trapped-correction', action='store_true',
                       help='multiply AP8 protons above 15 MeV by 2 below 2000 km (Armstrong & Colborn 2000); off by default')
        s.add_argument('--no-trapped-correction', action='store_true', help='accepted for old scripts; raw AP8 is the default')
        s.add_argument('--no-saa-drift', action='store_true')
        s.add_argument('--trapped-p-file', default=None, help='CSV E_MeV,flux (cm^-2 s^-1 MeV^-1), e.g. AP9 output; replaces AP8')
        s.add_argument('--trapped-e-file', default=None, help='CSV E_MeV,flux, e.g. AE9 output; replaces AE8')
        s.add_argument('--dose', action='store_true', help='also write SHIELDOSE-2 dose-depth (Si, mm Al)')
        s.add_argument('--components', default=None, help='comma list from: ' + ','.join(ALL_COMPONENTS))
        s.add_argument('--edges', default=None, help='comma-separated bin edges in MeV (MeV/n for ions)')
        s.add_argument('--emin', type=float, default=1e-6)
        s.add_argument('--emax', type=float, default=1e5)
        s.add_argument('--nbins', type=int, default=22)
        s.add_argument('--out', default='spacerad_out')
        s.add_argument('--no-plot', action='store_true')
        if name == 'orbit':
            s.add_argument('--perigee', type=float, default=None, help='perigee altitude km (circular if no apogee)')
            s.add_argument('--apogee', type=float, default=None)
            s.add_argument('--inc', type=float, default=0.0)
            s.add_argument('--raan', type=float, default=0.0)
            s.add_argument('--argp', type=float, default=0.0)
            s.add_argument('--geo-lon', type=float, default=None)
            s.add_argument('--days', type=float, default=None)
            s.add_argument('--step', type=float, default=None, help='sample step, s')
        elif name == 'point':
            s.add_argument('--alt', type=float, required=True)
            s.add_argument('--lat', type=float, required=True)
            s.add_argument('--lon', type=float, required=True)
        else:
            s.add_argument('--r', type=float, required=True, help='heliocentric distance, AU')
            s.add_argument('--hlon', type=float, default=None,
                           help='heliocentric ecliptic longitude, deg (Jovian-electron connection)')
    sub.add_parser('list-events')
    a = p.parse_args(argv)

    if a.cmd == 'list-events':
        for k, v in sep.EVENTS.items():
            print('%-15s %s  (peak >10 MeV: %s pfu)' % (k, v['label'], '%.3g' % v['peak_pfu'] if v['peak_pfu'] else 'n/a'))
        return

    cond = _cond(a)
    if a.cmd == 'orbit':
        if a.geo_lon is not None:
            orb = Orbit.geo(a.geo_lon, epoch=cond.date)
        elif a.perigee is None:
            p.error('orbit needs --perigee (altitude in km) or --geo-lon (east longitude in deg)')
        else:
            orb = Orbit(a.perigee, a.apogee, a.inc, a.raan, a.argp, epoch=cond.date)
        res, series = orbit_average(orb, cond, duration_s=a.days * 86400 if a.days else None, step_s=a.step)
    elif a.cmd == 'point':
        res = at_point(a.alt, a.lat, a.lon, cond)
    else:
        res = interplanetary(a.r, cond, lon_deg=a.hlon)
    if a.shield is not None:
        from . import shielding
        res = shielding.fold(res, a.shield)
        if a.shield_dose:
            d = shielding.dose(res, 'water')
            dsi = shielding.dose(res, 'Si')
            k = 8.64e7
            print('# dose behind %g g/cm2 Al: water %.4g mGy/day (charged %.4g + neutral %.4g), %.4g mSv/day '
                  '(ICRP 60), <Q> = %.2f; Si (charged) %.4g mGy/day' % (
                      a.shield, d['mGy_day'], d['charged_Gy_s'] * k, d['neutral_Gy_s'] * k, d['mSv_day'], d['Q'],
                      dsi['charged_Gy_s'] * k))

    edges = _edges(a)
    res.to_csv(a.out + '_binned.csv', edges)
    res.to_csv_differential(a.out + '_diff.csv')
    print('# ' + '; '.join('%s=%s' % kv for kv in res.meta.items()))
    for f in res.flags:
        print('# FLAG:', f)
    summary = [('H', 10), ('H', 100), ('e-', 1), ('He', 10), ('Fe', 10), ('n', 1), ('gamma', 0.01), ('pi', 1)]
    for sp, thr in summary:
        if sp in res.data:
            parts = ', '.join('%s %.3g' % (c, res.integral(sp, thr, comp=c)) for c in res.components(sp))
            print('%-5s >%-5g MeV%s : %.3g cm^-2 s^-1  [%s]' % (sp, thr, '/n' if sp not in ('H', 'e-', 'n', 'gamma', 'pi') else '',
                                                             res.integral(sp, thr), parts))
    if a.dose:
        from .dose import dose_depth
        d = dose_depth(res, np.logspace(-2, 2, 25))
        yr = 3.15576e7
        with open(a.out + '_dose.csv', 'w') as f:
            f.write('# SHIELDOSE-2 (Seltzer 1994), Si detector, solid-sphere geometry; rad(Si)/yr. '
                    'Electrons, bremsstrahlung, trapped and untrapped protons only (no heavy ions/neutrons).\n')
            f.write('depth_mm_Al,electron,bremsstrahlung,proton_trapped,proton_untrapped,total\n')
            for i, z in enumerate(d['depth_mm']):
                f.write('%.4g,%.4e,%.4e,%.4e,%.4e,%.4e\n' % (z, d['electron'][i, 2] * yr, d['brems'][i, 2] * yr,
                        d['proton_trapped'][i, 2] * yr, d['proton_untrapped'][i, 2] * yr, d['total'][i, 2] * yr))
        print('dose-depth written to', a.out + '_dose.csv')
    if not a.no_plot:
        try:
            from .plotting import plot_result
            plot_result(res, a.out + '.png')
        except ImportError:
            pass


if __name__ == '__main__':
    main()
