"""Build the Geant4 spherical-shell response matrices used by ``spacerad.shielding``.

Produces ``spacerad/data/shield/<material>_<t>gcm2.npz`` for one wall thickness: for each incident
species (p, He, C, O, Ne, Mg, Si, Fe, e-, gamma, n) and incident energy bin (5 per decade), the
fluence spectrum of every outgoing species inside the shell, with the Monte Carlo hit counts.
With ``--stopping`` it writes ``stopping.npz`` instead: stopping powers in silicon and water for
the dose estimate. The method is described in GEANT4.md.

Inputs: Geant4 itself; no measured data. Runtime: about 30 minutes per thickness at the default
budget of 5 CPU seconds per incident bin. Needs geant4_pybind 0.1.3 (Geant4 11.4.1) and the
Geant4 data sets (``fetch_g4_data.py``). Monte Carlo output: statistically, not bitwise,
reproducible. Run one process per thickness (the geometry is built once per process); a crashed
run resumes from its ``.partial.npz``.

    source ~/g4data/g4env.sh
    python scripts/build_shield_matrices.py --thickness 10 [--material G4_Al] [--budget 5]
    python scripts/build_shield_matrices.py --stopping

With ``--update`` the species named by ``--species`` are simulated again and replace their arrays
in the existing file; every other species is kept as it is. The shipped proton and helium
matrices were rebuilt this way on 2026-12-11 with 60 times the default budget, because behind
60 and 100 g/cm2 the dose equivalent of slow secondary helium rested on single Monte Carlo hits
(``spacerad.shielding.mc_error`` gives the statistical error of a fold; a test holds it):

    for t in 0.3 1 3 10 30 60 100; do
      python scripts/build_shield_matrices.py --thickness $t --species p,He --budget 300 --nmax 100000 --update &
    done
"""
import argparse
import os
import time

import numpy as np

from _paths import SHIELD_DIR
from spacerad.g4 import shell

PER_DECADE = 5
RANGES = {  # incident energy ranges (MeV, MeV/n for nuclei)
    'p': (1.0, 1e5), 'He': (1.0, 1e5), 'C': (1.0, 1e5), 'O': (1.0, 1e5), 'Ne': (1.0, 1e5),
    'Mg': (1.0, 1e5), 'Si': (1.0, 1e5), 'Fe': (1.0, 1e5),
    'e-': (1e-2, 1e4), 'gamma': (1e-3, 1e4), 'n': (1e-8, 1e4)}
shell.INCIDENT.update({'Ne': (10, 20, 'Ne'), 'Mg': (12, 24, 'Mg')})


def edges(lo, hi):
    """Incident-bin edges from lo to hi, PER_DECADE per decade."""
    n = int(round(np.log10(hi / lo) * PER_DECADE))
    return np.logspace(np.log10(lo), np.log10(hi), n + 1)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--thickness', type=float, default=10.0, help='g/cm^2')
    ap.add_argument('--material', default='G4_Al')
    ap.add_argument('--r-in', type=float, default=50.0, help='void radius, cm')
    ap.add_argument('--budget', type=float, default=5.0, help='CPU seconds per incident bin')
    ap.add_argument('--nmax', type=int, default=10000)
    ap.add_argument('--nmin', type=int, default=150)
    ap.add_argument('--species', default=','.join(RANGES))
    ap.add_argument('--physics', default='QBBC')
    ap.add_argument('--cut-mm', type=float, default=0.1)
    ap.add_argument('--out', default=SHIELD_DIR, help='output directory (default: spacerad/data/shield)')
    ap.add_argument('--stopping', action='store_true')
    ap.add_argument('--update', action='store_true',
                    help='rerun only --species and keep the other species of the existing file')
    a = ap.parse_args()
    os.makedirs(a.out, exist_ok=True)
    app = shell.build_app(a.thickness, a.material, a.r_in, a.physics, cut_mm=a.cut_mm,
                          seed=int(a.thickness * 1000) + 7)
    if a.stopping:
        Ec = np.sqrt(shell.OUT_EDGES[:-1] * shell.OUT_EDGES[1:])
        res = {}
        for m in ('G4_Si', 'G4_WATER'):
            sp = app.stopping_powers(m, Ec)
            for k, v in sp.items():
                res['%s|%s' % (m, k)] = v
        np.savez_compressed(os.path.join(a.out, 'stopping.npz'), E=Ec, **res)
        print('stopping powers written', flush=True)
        os._exit(0)          # skip Geant4 teardown (segfaults under pybind)
    out = {}
    fn = os.path.join(a.out, '%s_%ggcm2.npz' % (a.material.replace('G4_', ''), a.thickness))
    if os.path.exists(fn + '.partial.npz'):            # resume after a crash
        out = dict(np.load(fn + '.partial.npz'))
    elif a.update:
        redo = set(a.species.split(','))
        out = {k: v for k, v in np.load(fn).items() if '|' in k and k.split('|')[0] not in redo}
        a.species = ','.join(RANGES)                   # the kept species are skipped below
    t_all = time.time()
    for sp in a.species.split(','):
        if sp + '|R' in out:
            continue
        inc = edges(*RANGES[sp])
        nb = len(inc) - 1
        R = np.zeros((nb, len(shell.OUT_CATS), len(shell.OUT_EDGES) - 1), np.float32)
        H = np.zeros_like(R)
        N = np.zeros(nb)
        for i in range(nb):
            t0 = time.time()
            TL, hits = app.run_bin(sp, inc[i], inc[i + 1], 60)
            dt = (time.time() - t0) / 60
            n = int(np.clip(a.budget / max(dt, 1e-5), a.nmin, a.nmax))
            TL2, hits2 = app.run_bin(sp, inc[i], inc[i + 1], n)
            TL += TL2; hits += hits2; n += 60
            R[i] = app.response(TL, n)
            H[i] = hits
            N[i] = n
            print('%s t=%g [%.3g,%.3g] n=%d %.1fs' % (sp, a.thickness, inc[i], inc[i + 1], n, time.time() - t0),
                  flush=True)
        out[sp + '|R'] = R; out[sp + '|hits'] = H; out[sp + '|N'] = N; out[sp + '|edges'] = inc
        np.savez_compressed(fn + '.partial.npz', **out)
    np.savez_compressed(fn, out_edges=shell.OUT_EDGES, out_cats=np.array(shell.OUT_CATS),
                        thickness=a.thickness, material=a.material, r_in_cm=a.r_in, physics=a.physics,
                        cut_mm=a.cut_mm, geant4='11.4.1 (geant4_pybind 0.1.3)', **out)
    os.remove(fn + '.partial.npz')
    print('wrote', fn, 'in %.0f s' % (time.time() - t_all), flush=True)
    os._exit(0)


if __name__ == '__main__':
    main()
