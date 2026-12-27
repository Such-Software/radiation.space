"""Build the Geant4 response of lunar ground used by the Moon scenario.

Produces, in ``spacerad/data/shield/``, files of the layout ``build_shield_matrices.py`` writes, so
``spacerad.shielding.fold`` reads them:

* ``Regolith_<d>gcm2.npz``: the whole field (moving down and up) under d g/cm2 of regolith;
* ``RegolithAlbedo_0gcm2.npz``: the upward field at the surface, which is what the ground adds to the
  half of the sky it hides.

Both answer an omnidirectional free-space flux: ``Phi(c, j) = sum_i R[i, c, j] * integral_bin_i Phi_free dE``.
One geometry scores every depth (``spacerad/g4/slab.py``), so the depths share their Monte Carlo noise.

Inputs: Geant4 itself; the composition below. Runtime: about 30 minutes on 8 cores at the default
budget. Needs geant4_pybind 0.1.3 (Geant4 11.4.1) and its data sets (``fetch_g4_data.py``). Statistically,
not bitwise, reproducible. Each process writes one part; a crashed part resumes where it stopped.

    source ~/g4data/g4env.sh
    for s in 1 2 3 4 5 6 7 8; do python scripts/build_regolith_matrices.py --part $s --work DIR & done; wait
    python scripts/build_regolith_matrices.py --merge --work DIR
"""
import argparse
import glob
import os
import re
import time

import numpy as np

from _paths import SHIELD_DIR
from build_shield_matrices import RANGES, edges
from spacerad.g4 import shell, slab

# Average Apollo 17 soil, weight per cent (Lunar Sourcebook, 1991, table 7.15): between mare and highland.
OXIDES = dict(SiO2=43.2, TiO2=4.2, Al2O3=17.1, FeO=12.2, MgO=10.4, CaO=11.8, Na2O=0.40)
ATOMIC = dict(O=15.999, Si=28.085, Ti=47.867, Al=26.982, Fe=55.845, Mg=24.305, Ca=40.078, Na=22.990)
DENSITY = 1.66          # g/cm3, the top 60 cm (Lunar Sourcebook ch. 9). Depths are areal, so it only sets
                        # how far pions fly before they decay.
DEPTHS = (0, 5, 15, 40, 80, 120, 170, 250, 350, 500)       # g/cm2
TOTAL = 1000.0
SPECIES = ('p', 'He', 'C', 'O', 'Ne', 'Mg', 'Si', 'Fe')    # the ions that carry dose through ground
LIGHT = ('p', 'He')


def composition():
    """Element mass fractions of OXIDES, normalized to 1."""
    out = {}
    for oxide, w in OXIDES.items():
        atoms = {el: int(n or 1) for el, n in re.findall(r'([A-Z][a-z]?)(\d*)', oxide)}
        mass = sum(ATOMIC[el] * n for el, n in atoms.items())
        for el, n in atoms.items():
            out[el] = out.get(el, 0.0) + w * ATOMIC[el] * n / mass
    total = sum(out.values())
    return {el: w / total for el, w in out.items()}


def run_part(a):
    app = slab.build_app(composition(), DENSITY, DEPTHS, TOTAL, seed=1000 + a.part)
    fn = os.path.join(a.work, 'part%d.npz' % a.part)
    out = dict(np.load(fn)) if os.path.exists(fn) else {}
    t_all = time.time()
    for sp in SPECIES:
        if sp + '|W' in out:
            continue
        inc = edges(*RANGES[sp])
        nb = len(inc) - 1
        W = np.zeros((nb,) + app.shape, np.float64)
        H = np.zeros_like(W)
        N = np.zeros(nb)
        budget = a.budget if sp in LIGHT else a.budget * 0.3
        for i in range(nb):
            t0 = time.time()
            trial = 10 if inc[i] < 1e3 else 1          # one iron nucleus at 60 GeV per nucleon takes seconds
            w, h = app.run_bin(sp, inc[i], inc[i + 1], trial)
            n = int(np.clip(budget / max((time.time() - t0) / trial, 1e-5), 1, a.nmax))
            w2, h2 = app.run_bin(sp, inc[i], inc[i + 1], n)
            W[i], H[i], N[i] = w + w2, h + h2, n + trial
        out[sp + '|W'], out[sp + '|H'], out[sp + '|N'], out[sp + '|edges'] = W, H, N, inc
        np.savez_compressed(fn, **out)
        print('part %d %s done at %.0f s' % (a.part, sp, time.time() - t_all), flush=True)
    os._exit(0)          # skip Geant4 teardown (segfaults under pybind)


def merge(a):
    parts = [np.load(f) for f in sorted(glob.glob(os.path.join(a.work, 'part*.npz')))]
    if not parts:
        raise SystemExit('no part*.npz in %s: run --part first' % a.work)
    for p in parts:
        missing = [s for s in SPECIES if s + '|W' not in p.files]
        if missing:
            raise SystemExit('%s lacks %s: let that part finish first' % (p.zip.filename, ', '.join(missing)))
    files = {}
    for k, d in enumerate(DEPTHS):
        files['RegolithAlbedo_0gcm2' if k == 0 else 'Regolith_%ggcm2' % d] = {}
    for sp in SPECIES:
        W = sum(p[sp + '|W'] for p in parts)
        H = sum(p[sp + '|H'] for p in parts)
        N = sum(p[sp + '|N'] for p in parts)
        inc = parts[0][sp + '|edges']
        for k, name in enumerate(files):
            R = slab.response(W[:, k, :2].sum(axis=1), N[:, None, None])
            files[name].update({sp + '|R': R.astype(np.float32), sp + '|hits': H[:, k, :2].sum(axis=1).astype(np.float32),
                                sp + '|N': N, sp + '|edges': inc})
            if k == 0:          # the part of the albedo within 30 degrees of the vertical, for validation
                files[name][sp + '|cone'] = slab.response(W[:, 0, 2], N[:, None, None]).astype(np.float32)
    for (name, arrays), d in zip(files.items(), DEPTHS):
        fn = os.path.join(a.out, name + '.npz')
        np.savez_compressed(fn, out_edges=shell.OUT_EDGES, out_cats=np.array(shell.OUT_CATS), thickness=float(d),
                            material='lunar regolith', composition=np.array(['%s=%.4f' % x for x in composition().items()]),
                            density=DENSITY, slab_gcm2=TOTAL, physics='QBBC', cut_mm=0.7,
                            geant4='11.4.1 (geant4_pybind 0.1.3)', **arrays)
        print('wrote', fn, os.path.getsize(fn) // 1024, 'kB')


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--part', type=int, help='run one part with this seed')
    ap.add_argument('--merge', action='store_true', help='combine the parts in --work')
    ap.add_argument('--work', required=True, help='directory of the parts')
    ap.add_argument('--budget', type=float, default=20.0, help='CPU seconds per incident bin and part (p, He; 0.3 of it for the others)')
    ap.add_argument('--nmax', type=int, default=20000)
    ap.add_argument('--out', default=SHIELD_DIR)
    a = ap.parse_args()
    if a.merge:
        merge(a)
    elif a.part is not None:
        os.makedirs(a.work, exist_ok=True)
        run_part(a)
    else:
        ap.error('give --part N or --merge')


if __name__ == '__main__':
    main()
