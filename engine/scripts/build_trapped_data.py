"""Precompute the AP8/AE8 belt structure used by the 3D explorer's radiation-belt tracers.

Produces ``data/trapped.json``. For each species (p, e), energy band and MIN/MAX model:

* ``jeq[L]``: equatorial (B/B0 = 1) omnidirectional integral flux over the band, cm^-2 s^-1;
* ``cdf[L][k]``: j(L, B_k) / j(L, 1) on the B/B0 grid ``BB``. The omnidirectional flux at field
  strength B is carried by the particles that mirror at B_m >= B, so 1 - cdf is the cumulative
  distribution of the mirror field strength. The browser samples a mirror point per tracer from
  it (dipole field).

Bands: protons 1-10, 10-100 and 100-400 MeV; electrons 0.04-0.5, 0.5-2 and 2-7 MeV.

Inputs: the AP8/AE8 models through IRBEM (SpacePy), evaluated by ``spacerad.trapped``.
Runtime: a few seconds. Needs numpy and SpacePy 0.7 (IRBEM). The output is deterministic.

    python scripts/build_trapped_data.py                 # writes <repo>/data/trapped.json
    python scripts/build_trapped_data.py --out /tmp/x    # writes /tmp/x/trapped.json
"""
import argparse
import json

import numpy as np

from _paths import output_path
from spacerad import trapped

LP = np.round(np.concatenate([np.linspace(1.1, 3.0, 20), np.linspace(3.2, 7.0, 12)]), 3)   # proton L grid
LE = np.round(np.concatenate([np.linspace(1.1, 3.0, 14), np.linspace(3.2, 9.0, 18)]), 3)   # electron L grid
BB = np.round(np.logspace(0, 2.5, 24), 4)                                                  # B/B0 grid
BANDS = {'p': [(1, 10), (10, 100), (100, 400)], 'e': [(0.04, 0.5), (0.5, 2.0), (2.0, 7.0)]}   # MeV
NOTE = 'AP8/AE8 via IRBEM (spacerad.trapped), dipole (L, B/B0); engine/scripts/build_trapped_data.py'


def build():
    """Return the table as a JSON-serializable dict."""
    if not trapped.HAVE_IRBEM:
        raise SystemExit('build_trapped_data.py needs SpacePy (IRBEM) for AP8/AE8: pip install spacepy')
    out = dict(BB=BB.tolist(), note=NOTE)
    for sp, Ls in (('p', LP), ('e', LE)):
        for sol in ('min', 'max'):
            for lo, hi in BANDS[sp]:
                E = np.logspace(np.log10(lo), np.log10(hi), 24)
                jeq, cdf = [], []
                for L in Ls:
                    F = trapped.trapped_flux(sp, E, BB, np.full_like(BB, L), sol)      # (nB, nE)
                    j = np.trapezoid(F, E, axis=1)
                    jeq.append(float('%.4g' % j[0]))
                    cdf.append([round(float(x), 4) for x in (j / j[0] if j[0] > 0 else np.zeros_like(j))])
                key = '%s_%s_%g_%g' % (sp, sol, lo, hi)
                out[key] = dict(L=Ls.tolist(), jeq=jeq, cdf=cdf)
                print(key, 'max jeq %.3g at L=%.2f' % (max(jeq), Ls[int(np.argmax(jeq))]), flush=True)
    return out


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--out', default=None, help='output file or directory (default: <repo>/data/trapped.json)')
    a = ap.parse_args(argv)
    path = output_path(a.out, 'trapped.json')
    with open(path, 'w') as f:
        json.dump(build(), f, separators=(',', ':'))
    print('wrote', path)


if __name__ == '__main__':
    main()
