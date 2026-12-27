"""Pack the Geant4 shell response matrices for the browser model.

Produces ``data/shield_data.json`` from ``spacerad/data/shield/*.npz``:

* the response matrices of every simulated aluminum thickness, all output categories kept (gamma,
  n, e-, e+, pi, mu, H ... Ni). Incident protons and helium, which carry most of the dose and
  whose transmitted spectra bend sharply for a storm, keep the 10 output bins per decade of the
  simulation; the other incident species are merged to 5 per decade (``merge`` in each species
  entry; the browser spreads a merged bin back over the fine ones). Merging everything read up to
  6 % under the Python fold; this layout stays within 2 % for 50 kB more. Fragment rows with
  fewer than 3 Monte Carlo hits are dropped, as in ``spacerad.shielding``. Values are quantized
  logarithmically (0.06 dex steps, one byte) and base64-encoded;
* water stopping powers (MeV cm^2/g, 5 per decade, 1 keV to 100 GeV per nucleon) for the dose
  estimate;
* the neutron and photon dose coefficients from ``neutral_dose.npz``.

Layout of one matrix: ``R[i][c][j]`` in 1/MeV, so that
``Phi_in(c, E_j) = sum_i R[i][c][j] * integral over incident bin i of Phi_out dE``.

Inputs: the ``.npz`` files written by ``build_shield_matrices.py`` and ``build_neutral_dose.py``.
Runtime: a few seconds. Needs numpy only (no Geant4, no SpacePy). The output is deterministic.

    python scripts/build_shield_data.py                 # writes <repo>/data/shield_data.json
    python scripts/build_shield_data.py --out /tmp/x    # writes /tmp/x/shield_data.json
"""
import argparse
import base64
import json
import os

import numpy as np

from _paths import output_path
from spacerad import shielding
from spacerad.constants import ELEMENTS
from spacerad.g4.shell import OUT_CATS as CATS

STEP = 0.06     # quantization step, dex
FINE = ('p', 'He')     # incident species stored on the simulation's own output bins
MERGE = 2              # the others: this many output bins to one
INCIDENT = ['p', 'He', 'C', 'O', 'Ne', 'Mg', 'Si', 'Fe', 'e-', 'gamma', 'n']
NOTE = ('Geant4 11.4.1 QBBC spherical Al shell response matrices (engine/scripts/build_shield_matrices.py), '
        'packed by engine/scripts/build_shield_data.py: R[i][c][j] (1/MeV out) so that '
        'Phi_in(c, j) = sum_i R * integral_bin_i Phi_out dE')


def pack_matrix(M2):
    """Quantize one (n_incident, n_category, n_out) matrix. Returns (lmin, bytes): each row is stored
    as [first populated bin, run length, run of bytes], a byte b > 0 meaning 10**(lmin + (b - 1) * STEP)."""
    mx = M2.max()
    lmin = np.log10(mx) - 254 * STEP if mx > 0 else 0.0
    buf = bytearray()
    for i in range(M2.shape[0]):
        for k in range(M2.shape[1]):
            row = M2[i, k]
            nz = np.nonzero(row > 10 ** lmin)[0]
            if len(nz) == 0:
                buf += bytes([0, 0])
                continue
            j0, j1 = nz[0], nz[-1] + 1
            v = row[j0:j1]
            q = np.where(v > 10 ** lmin,
                         np.clip(np.round((np.log10(np.maximum(v, 1e-300)) - lmin) / STEP) + 1, 1, 255), 0)
            buf += bytes([int(j0), int(j1 - j0)]) + bytes(q.astype(np.uint8).tolist())
    return lmin, bytes(buf)


def pack_table(material, thicknesses, fine=FINE):
    """Pack every matrix of `material` at `thicknesses`: {thicknesses, cats, step, species, out_edges_log10}."""
    out = dict(thicknesses=list(thicknesses), cats=list(CATS), step=STEP, species={})
    oe = None
    for t in out['thicknesses']:
        d = shielding._load(t, material)             # fragment rows with <3 MC hits already zeroed
        cats = [str(c) for c in d['out_cats']]
        e = d['out_edges']
        dE = np.diff(e)
        if oe is None:
            oe = e
        for sp in INCIDENT:
            if sp + '|R' not in d:
                continue
            R = d[sp + '|R'].astype(float)
            M = np.stack([R[:, cats.index(c), :] for c in CATS], axis=1)             # (nb, ncat, 140)
            merge = 1 if sp in fine else MERGE
            if merge > 1:                             # count-conserving: mean density over the merged bin
                Mw = M * dE[None, None, :]
                M = sum(Mw[:, :, k::merge] for k in range(merge)) / np.diff(e[::merge])[None, None, :]
            lmin, buf = pack_matrix(M)
            ent = out['species'].setdefault(sp, dict(edges=[float('%.6g' % x) for x in d[sp + '|edges']],
                                                     merge=merge, data={}))
            ent['data']['%g' % t] = dict(lmin=round(float(lmin), 4), b64=base64.b64encode(buf).decode())
    out['out_edges_log10'] = [round(float(np.log10(x)), 4) for x in oe]
    return out


def build():
    """Return the packed table as a JSON-serializable dict."""
    packed = pack_table('Al', shielding.available())
    edges = packed.pop('out_edges_log10')
    out = dict(packed, note=NOTE, out_edges_log10=edges)
    # water stopping powers (MeV cm^2/g) for the dose estimate, 5 per decade 1e-3..1e5 MeV(/n)
    st = shielding._stopping()
    Eg = np.logspace(-3, 5, 41)
    sp_tab = {}
    for c in ['pi', 'mu'] + ELEMENTS:
        k = 'G4_WATER|' + c
        if k in st:
            sp_tab[c] = [round(float(np.log10(max(v, 1e-30))), 4) for v in
                         np.exp(np.interp(np.log(Eg), np.log(st['E']), np.log(np.maximum(st[k], 1e-30))))]
    out['stopping_water'] = dict(log10E=[round(float(x), 4) for x in np.log10(Eg)], log10S=sp_tab)
    nd = shielding._neutral()
    if nd is not None:
        out['neutral'] = {sp: dict(edges=[float('%.6g' % x) for x in nd[sp + '|edges']],
                                   D=[float('%.4g' % x) for x in nd[sp + '|D']],
                                   H=[float('%.4g' % x) for x in nd[sp + '|H']])
                          for sp in ('n', 'gamma')}
    return out


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--out', default=None, help='output file or directory (default: <repo>/data/shield_data.json)')
    a = ap.parse_args(argv)
    path = output_path(a.out, 'shield_data.json')
    with open(path, 'w') as f:
        json.dump(build(), f, separators=(',', ':'))
    print('wrote', path, os.path.getsize(path) // 1024, 'kB')


if __name__ == '__main__':
    main()
