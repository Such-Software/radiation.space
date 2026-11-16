"""Geant4 front end.

  source ~/g4data/g4env.sh   # Geant4 data-set environment (scripts/fetch_g4_data.py, GEANT4.md)

  # direct Monte Carlo: spacerad environment -> 10 g/cm^2 Al sphere -> 10 cm water target
  python -m spacerad.g4 run --ip 1.0 --phi 450 --thickness 10 --n 20000 --out cruise

  # polyethylene wall, LEO orbit-averaged environment, harder sampling (beta=0.5)
  python -m spacerad.g4 run --orbit 400,51.6 --phi 600 --material G4_POLYETHYLENE --thickness 5 --beta 0.5

  # your own geometry: GDML world, dose and spectra in logical volume 'Electronics'
  python -m spacerad.g4 run --ip 1.0 --gdml craft.gdml --target Electronics --n 50000

Writes <out>_g4_spectra.csv (inside spectra, cm^-2 s^-1 MeV^-1 [per MeV/n for nuclei]) and prints the
target dose rate. Environment options mirror `python -m spacerad` (date, phi, kp, sep, flare...).
"""
import argparse
import os
from datetime import datetime, timezone


def main(argv=None):
    ap = argparse.ArgumentParser(prog='spacerad.g4', description=__doc__,
                                 formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest='cmd', required=True)
    r = sub.add_parser('run')
    g = r.add_mutually_exclusive_group(required=True)
    g.add_argument('--ip', type=float, help='interplanetary, heliocentric distance AU')
    g.add_argument('--orbit', help='perigee_km,inc_deg[,apogee_km]  (orbit average)')
    g.add_argument('--point', help='alt_km,lat,lon')
    r.add_argument('--date', default='2025-01-01')
    r.add_argument('--phi', type=float, default=None)
    r.add_argument('--kp', type=float, default=2.0)
    r.add_argument('--sep', default=None)
    r.add_argument('--sep-mode', default='peak')
    r.add_argument('--flare', default=None)
    r.add_argument('--solar-neutrons', default=None)
    r.add_argument('--thickness', type=float, default=10.0, help='wall, g/cm^2')
    r.add_argument('--material', default='G4_Al', help='NIST material name for the wall')
    r.add_argument('--r-in', type=float, default=50.0, help='inner radius of the wall, cm')
    r.add_argument('--target-material', default='G4_WATER')
    r.add_argument('--target-radius', type=float, default=10.0, help='cm')
    r.add_argument('--gdml', default=None)
    r.add_argument('--target', default=None, help='GDML logical-volume name to score')
    r.add_argument('--n', type=int, default=10000)
    r.add_argument('--beta', type=float, default=1.0, help='energy bias exponent: sampling ~ Phi(E) E^(1+beta) per ln E; 0 = analog, 1 (default) = energy-flux weighted')
    r.add_argument('--physics', default='QBBC', choices=['QBBC', 'FTFP_BERT', 'QGSP_BIC'])
    r.add_argument('--cut-mm', type=float, default=0.1)
    r.add_argument('--seed', type=int, default=1)
    r.add_argument('--out', default='spacerad_g4')
    a = ap.parse_args(argv)

    from .. import Conditions, Orbit, orbit_average, interplanetary, at_point
    from . import run as g4run
    date = datetime.strptime(a.date, '%Y-%m-%d').replace(tzinfo=timezone.utc)
    sn = a.solar_neutrons
    try:
        sn = float(sn)
    except (TypeError, ValueError):
        pass
    cond = Conditions(date=date, phi_MV=a.phi, kp=a.kp, sep_event=a.sep, sep_mode=a.sep_mode, flare=a.flare,
                      solar_neutrons=sn)
    if a.ip is not None:
        res = interplanetary(a.ip, cond)
    elif a.orbit:
        v = [float(x) for x in a.orbit.split(',')]
        orb = Orbit(v[0], v[2] if len(v) > 2 else None, v[1], epoch=date)
        res, _ = orbit_average(orb, cond)
    else:
        alt, lat, lon = (float(x) for x in a.point.split(','))
        res = at_point(alt, lat, lon, cond)
    out = g4run.run(res, a.n, a.thickness, a.material, a.r_in, a.target_material, a.target_radius, a.gdml,
                    a.target, a.physics, a.cut_mm, a.beta, seed=a.seed)
    e = out['edges']
    with open(a.out + '_g4_spectra.csv', 'w') as f:
        f.write('# Geant4 (%s) run: %d primaries = %.4g s exposure; wall %s %g g/cm2; target %s\n' % (
            a.physics, out['n'], out['exposure_s'], a.material, a.thickness, a.gdml and a.target or a.target_material))
        f.write('# dose rate in target: %.4g +- %.2g Gy/s = %.4g mGy/day\n' % (
            out['dose_Gy_s'], out['dose_err_Gy_s'], out['dose_Gy_s'] * 8.64e7))
        f.write('E_lo,E_hi,' + ','.join(out['cats']) + '\n')
        for j in range(len(e) - 1):
            f.write('%.4g,%.4g,' % (e[j], e[j + 1]) + ','.join('%.4e' % x for x in out['flux'][:, j]) + '\n')
    print('dose rate in target: %.4g +- %.2g mGy/day (%.0f s CPU)' % (
        out['dose_Gy_s'] * 8.64e7, out['dose_err_Gy_s'] * 8.64e7, out['cpu_s']))
    print('spectra ->', a.out + '_g4_spectra.csv')
    os._exit(0)


if __name__ == '__main__':
    main()
