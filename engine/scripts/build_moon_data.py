"""Pack the lunar ground responses for the browser model.

Produces ``data/moon_data.json`` from the ``Regolith*.npz`` files of ``build_regolith_matrices.py``:

* ``under``: the field below 80 to 500 g/cm2 of regolith;
* ``albedo``: the upward field at the surface, filed under thickness 0.

Both have the layout of ``data/shield_data.json`` (``build_shield_data.py``), with 5 output bins per decade
for every incident species. Runtime: a few seconds. Needs numpy only. The output is deterministic.

    python scripts/build_moon_data.py                 # writes <repo>/data/moon_data.json
"""
import argparse
import json
import os

from _paths import output_path
from build_shield_data import pack_table
from spacerad import moon

DEPTHS = (80, 120, 170, 250, 350, 500)       # g/cm2; the shelters start at half a meter
NOTE = ('Geant4 11.4.1 QBBC responses of flat lunar ground (engine/scripts/build_regolith_matrices.py), packed by '
        'engine/scripts/build_moon_data.py: Phi(c, j) = sum_i R * integral_bin_i Phi_free dE')


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--out', default=None, help='output file or directory (default: <repo>/data/moon_data.json)')
    a = ap.parse_args(argv)
    path = output_path(a.out, 'moon_data.json')
    out = dict(note=NOTE, albedo=pack_table(moon.MATERIAL + 'Albedo', [0], fine=()),
               under=pack_table(moon.MATERIAL, DEPTHS, fine=()))
    with open(path, 'w') as f:
        json.dump(out, f, separators=(',', ':'))
    print('wrote', path, os.path.getsize(path) // 1024, 'kB')


if __name__ == '__main__':
    main()
