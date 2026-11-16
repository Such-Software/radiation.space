"""Fetch the Geant4 data sets that spacerad needs.

Produces, under a directory of your choice, the unpacked data sets and ``g4env.sh``, a shell file
that points Geant4 at them. The data come from the conda-forge ``geant4-data-*`` noarch packages
(no CERN access required): about 1.2 GB to download, 850 MB on disk, a few minutes. Needs the
``zstandard`` package. Files already downloaded are reused.

    pip install zstandard
    python scripts/fetch_g4_data.py ~/g4data
    source ~/g4data/g4env.sh

The high-precision neutron data (G4NDL, 1.1 GB) are not needed: spacerad uses QBBC/FTFP_BERT, whose
neutron cross sections come from G4PARTICLEXS. Unused data-set variables point to empty directories.
If you prefer the official route: geant4-config --install-datasets, or the CERN tarballs.
"""
import os
import sys
import tarfile
import urllib.request
import zipfile

import zstandard

BASE = 'https://conda.anaconda.org/conda-forge/noarch/'
PKGS = {  # env var: (package file, data directory inside share/Geant4/data)
    'G4LEDATA': ('geant4-data-emlow-8.8.0-hd8ed1ab_0.conda', 'EMLOW8.8'),
    'G4PARTICLEXSDATA': ('geant4-data-particlexs-4.2.0-hd8ed1ab_0.conda', 'PARTICLEXS4.2'),
    'G4ENSDFSTATEDATA': ('geant4-data-ensdfstate-3.0-hd8ed1ab_0.conda', 'ENSDFSTATE3.0'),
    'G4LEVELGAMMADATA': ('geant4-data-photonevaporation-6.1.3-h017d392_0.conda', 'PhotonEvaporation6.1.3'),
    'G4RADIOACTIVEDATA': ('geant4-data-radioactivedecay-6.1.4-h548214f_0.conda', 'RadioactiveDecay6.1.4'),
    'G4SAIDXSDATA': ('geant4-data-saiddata-2.0-hd8ed1ab_1.conda', 'SAIDDATA2.0'),
    'G4ABLADATA': ('geant4-data-abla-3.3-hd8ed1ab_1.conda', 'ABLA3.3'),
    'G4INCLDATA': ('geant4-data-incl-1.3.0-hd8ed1ab_1.conda', 'INCL1.3'),
}
UNUSED = ['G4NEUTRONHPDATA', 'G4PIIDATA', 'G4REALSURFACEDATA', 'G4CHANNELINGDATA', 'G4NUDEXLIBDATA']


def main(root):
    """Download and unpack the data sets under `root` and write `root`/g4env.sh."""
    root = os.path.abspath(os.path.expanduser(root))
    os.makedirs(os.path.join(root, 'pkgs'), exist_ok=True)
    env = ['export GEANT4_DATA_DIR=%s' % root]
    for var, (pkg, sub) in PKGS.items():
        name = pkg.split('-')[2]
        dest = os.path.join(root, name)
        target = os.path.join(dest, 'share', 'Geant4', 'data', sub)
        if not os.path.isdir(target):
            f = os.path.join(root, 'pkgs', pkg)
            if not os.path.exists(f):
                print('downloading', pkg, flush=True)
                urllib.request.urlretrieve(BASE + pkg, f)
            z = zipfile.ZipFile(f)
            for n in z.namelist():
                if n.startswith('pkg-') and n.endswith('.tar.zst'):
                    with tarfile.open(fileobj=zstandard.ZstdDecompressor().stream_reader(z.open(n)), mode='r|') as t:
                        t.extractall(dest, filter='data') if sys.version_info >= (3, 12) else t.extractall(dest)
        env.append('export %s=%s' % (var, target))
    for var in UNUSED:
        d = os.path.join(root, 'unused', var)
        os.makedirs(d, exist_ok=True)
        env.append('export %s=%s' % (var, d))
    open(os.path.join(root, 'g4env.sh'), 'w').write('\n'.join(env) + '\n')
    print('wrote', os.path.join(root, 'g4env.sh'), '- now: source it')


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else '~/g4data')
