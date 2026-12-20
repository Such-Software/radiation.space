"""Fit axial Woods–Saxon profiles for the atom lesson. Requires NumPy and SciPy.

Run python3 tools/build-nuclear-density.py CACHE after placing the following in CACHE:
  mass-frdm95.dat from https://github.com/IAEA-NDS/ripl3_json/tree/0dcb58d58c90c6b7baf3473c5a28a149fe37e67d/src/ripl3_json/data
  *.rad from https://github.com/arjankoning1/talys/tree/e1d91f41d2e11248866343ff957b92244c9f2062/structure/optical/jlm/bskg3
Only the fitted parameters and two signed deformation coefficients are shipped.
"""
import hashlib
import json
from pathlib import Path
import sys

import numpy as np
from scipy.optimize import least_squares

cache = Path(sys.argv[1])
out = Path('apps/particles/data')
# Illustrative crossover. Avoid imposing a bulk interior on light clusters.
wanted = {(z, a) for z, _, a, *_ in json.loads((out / 'isotopes.json').read_text()) if a >= 30}
frdm = (cache / 'mass-frdm95.dat').read_bytes()
if hashlib.sha256(frdm).hexdigest() != '3ac1c1777031cde8cd6848de78c780205d8c5103070ba38c6723d098ee7e518b':
    sys.exit('Unexpected RIPL table. Review the revision and fixed-width beta columns.')
# RIPL-3 mass-frdm95.readme. Blank columns for other multipoles must stay in place.
shapes = {(int(s[:4]), int(s[4:8])): (float(s[53:61]), float(s[69:77]))
          for s in frdm.splitlines() if not s.startswith(b'#') and s[53:61].strip()}
files = sorted(cache.glob('*.rad'))
sha = hashlib.sha256()
for path in files:
    sha.update(path.read_bytes())
if sha.hexdigest() != 'b02e0916e265a50c0697f454c0d410be10a1faeebfa3e92e8991e5a3bbc57465':
    sys.exit('Unexpected TALYS input. Check the revision and all 111 BSkG3 radial files.')

# Monopoles on a 0.1 fm grid. Integrate the deformed profile over solid
# angle inside the fit so deformation does not broaden the surface twice.
r = np.arange(201) * 0.1
volume = 4 * np.pi * 0.1 * r**2
u, w = np.polynomial.legendre.leggauss(24)
w /= 2
y20 = np.sqrt(5 / (16 * np.pi)) * (3 * u**2 - 1)
y40 = 3 / (16 * np.sqrt(np.pi)) * (35 * u**4 - 30 * u**2 + 3)


def fit(target, count, shape, a):
    integral = volume @ target
    # The K-31 proton table integrates to 18.675. Renormalize the fitted
    # profile to the exact count, as for every other isotope.
    if abs(integral / count - 1) > 0.02:
        raise ValueError(f'Density integral {integral} disagrees with count {count}')
    target = target * (count / integral)

    def profile(parameters):
        radius, skin = parameters
        return (1 / (1 + np.exp((r[:, None] - radius * shape) / skin))) @ w

    def residual(parameters):
        values = profile(parameters)
        return r * (values * (count / (volume @ values)) - target)

    # Volume-weighted least squares. R is the undeformed half-density radius.
    result = least_squares(residual, [1.12 * a**(1/3), 0.52], bounds=([1, 0.15], [12, 1.8]))
    if not result.success or result.active_mask.any():
        raise ValueError(f'Fit failed for A={a}, count={count}')
    params = result.x.round(4)
    amplitude = count / (volume @ profile(params))
    error = np.linalg.norm(residual(params)) / np.linalg.norm(r * target)
    return [*params.tolist(), round(float(amplitude), 7)], error


rows = {}
errors = []
for path in files:
    lines = path.read_bytes().splitlines()
    for offset in range(0, len(lines), 202):
        z, a, length, step = lines[offset].split()
        z, a = int(z), int(a)
        if (z, a) not in wanted:
            continue
        values = np.array([line.split() for line in lines[offset+1:offset+202]], dtype=float)
        if int(length) != len(r) or float(step) != 0.1 or not np.allclose(values[:, 0], r):
            sys.exit(f'Unexpected grid in {path} at A={a}')
        b2, b4 = shapes[z, a]
        shape = 1 + b2 * y20 + b4 * y40
        proton, ep = fit(values[:, 1], z, shape, a)
        neutron, en = fit(values[:, 6], a-z, shape, a)
        rows[z, a] = [b2, b4, *proton, *neutron]
        errors.append((max(ep, en), z, a))
if set(rows) != wanted:
    sys.exit(f'Missing nuclear profiles for {wanted - set(rows)}')
print('Isotopes:', len(rows), 'relative radial L2 error (median, p95):',
      np.percentile([e[0] for e in errors], [50, 95]), 'worst (error, Z, A):', max(errors))
# Encode Z,A as 1000*Z+A. Radii and diffuseness in fm, amplitudes in fm^-3.
(out / 'nuclear-density.json').write_text('{\n' + ',\n'.join(
    f'"{1000*z+a}":' + json.dumps(rows[z, a], separators=(',', ':'))
    for z, a in sorted(rows)) + '\n}\n')
