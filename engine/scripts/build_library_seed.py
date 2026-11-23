"""The GOES-R seed of the historical library: GOES-16 to -19 days, normalized to the live feeds' rows.

The five-minute ingest job imports the storm library itself (services/ingest/library/run.mjs), but
GOES-R data are netCDF4 (HDF5), which Node cannot read without a native dependency. So for the
GOES-R era this script does the import's first step on a developer machine and commits the result,
small and regenerable, as ``services/ingest/library/seed/``:

* ``<feed>/YYYY/YYYY-MM-DD.ndjson.gz`` for ``protons``, ``dprotons`` and ``xrays``, the rows of
  the live feeds of the same names (``services/ingest/feeds.mjs``), gzip with no name and no time
  in its header so a rerun writes the same bytes;
* ``MANIFEST.json``: every seed file with its sha256, size and rows, the upstream files it came
  from with theirs, and per feed the provenance the job copies into the live directory.

The job installs a seed day like any imported day: it checks the sha256 against the manifest,
checks the rows, writes the day if the live directory does not hold it, and records provenance.

Inputs (NOAA NCEI, GOES-R L2, https://data.ngdc.noaa.gov/platforms/solar-space-observing-satellites/goes/):

* ``sci_sgps-l2-avg5m_gNN_dYYYYMMDD_v*.nc``: SGPS 5-minute averages, two sensors (west and east
  looking), 13 differential proton channels (``AvgDiffProtonFlux``, per keV, with each sensor's
  band edges) and the P11 >500 MeV integral (``AvgIntProtonFlux``);
* ``sci_xrsf-l2-avg1m_gNN_dYYYYMMDD_v*.nc``: XRS 1-minute science averages, ``xrsb_flux``
  (0.1 to 0.8 nm) and ``xrsa_flux`` (0.05 to 0.4 nm), electron contamination removed.

Download the days of the storm window into one directory and pass it as ``--raw``; this script
does no network I/O. Time in both products is seconds since 2000-01-01 12:00 UTC without leap
seconds (the files' own ``time`` comments), so the leap seconds are not added back.

Normalization (the rows are ours where NOAA archived none; MANIFEST.json says which):

* ``dprotons``: per channel, the mean of the two sensors where both are valid, else the valid one;
  NaN, fill and negative values are missing. The band edges are the satellite's own (they differ
  a little from the labels SWPC publishes for GOES-18 and -19); MANIFEST.json records them.
* ``protons``: NCEI archives no integral fluxes for GOES-R below 500 MeV, so ``ge1`` to ``ge100``
  are derived here: a power law between neighboring channels at their effective energies (the
  geometric means of each band, as the files give them), extended below the first channel and
  above the last with the nearest segment, integrated from each threshold to 500 MeV, plus the
  measured P11 >500 MeV integral. ``ge500`` is P11. A row's integrals are missing when a channel
  at or above the threshold is missing. A segment with a zero or negative end is integrated
  linearly instead.
* ``xrays``: ``xrsb_flux`` and ``xrsa_flux`` where the product's flag is 0 (``good_data``); a
  minute flagged eclipse, bad data or interpolated is missing, so no value is carried across a
  gap. Science irradiances, on the scale SWPC has used since GOES-16. MANIFEST.json counts the
  flagged values per day (``flagged_values``).

Values keep four significant digits (the X-ray and proton files of the older GOES keep the same).

Runtime: about two seconds for a two-week storm. Needs numpy and h5py.

    python scripts/build_library_seed.py --storm 2024-05 --raw ~/Downloads/goes16-2024-05
    python scripts/build_library_seed.py --storm 2024-05 --raw DIR --satellite 16 --out /tmp/seed
"""
import argparse
import datetime as dt
import gzip
import hashlib
import io
import json
import math
import os
import re
import sys

import numpy as np

from _paths import REPO_DIR

GENERATOR = 'engine/scripts/build_library_seed.py'
VERSION = 1
SEED_DIR = os.path.join(REPO_DIR, 'services', 'ingest', 'library', 'seed')
STORMS = os.path.join(REPO_DIR, 'services', 'ingest', 'library', 'storms.json')
EPOCH = dt.datetime(2000, 1, 1, 12, tzinfo=dt.timezone.utc)
L2 = 'https://data.ngdc.noaa.gov/platforms/solar-space-observing-satellites/goes/goes{sat}/l2/data'
THRESHOLDS_MEV = (1, 5, 10, 30, 50, 60, 100)
TOP_MEV = 500.0
DPROTON_CHANNELS = ('p1', 'p2a', 'p2b', 'p3', 'p4', 'p5', 'p6', 'p7', 'p8a', 'p8b', 'p8c', 'p9', 'p10')


def sig4(v):
    """Four significant digits, or None for a missing value."""
    if v is None or not math.isfinite(v):
        return None
    return float('%.4g' % v)


def iso(seconds):
    t = EPOCH + dt.timedelta(seconds=float(seconds))
    return t.strftime('%Y-%m-%dT%H:%M:%SZ')


def valid(a):
    """NaN for fill (-1e31 in these products), NaN and negative values."""
    a = np.array(a, dtype=float)
    a[~np.isfinite(a) | (a < 0)] = np.nan
    return a


def segment_integral(e_a, j_a, e_b, j_b, x, y):
    """Integral over [x, y] of the curve through (e_a, j_a) and (e_b, j_b): a power law when both
    are positive, else a straight line clipped at zero."""
    if y <= x:
        return 0.0
    if j_a > 0 and j_b > 0:
        g = math.log(j_a / j_b) / math.log(e_b / e_a)
        if abs(g - 1) < 1e-9:
            return j_a * e_a * math.log(y / x)
        return j_a * e_a / (1 - g) * ((y / e_a) ** (1 - g) - (x / e_a) ** (1 - g))
    slope = (j_b - j_a) / (e_b - e_a)
    f = lambda e: max(0.0, j_a + slope * (e - e_a))
    return 0.5 * (f(x) + f(y)) * (y - x)


def integral_above(e, j, threshold, top=TOP_MEV):
    """Integral of the piecewise curve through the nodes (e, j), MeV and per MeV, from `threshold`
    to `top`. Segment k joins nodes k and k + 1; the first extends below the first node and the
    last above the last node. None when a node of a segment that is used is missing."""
    n = len(e)
    total = 0.0
    for k in range(n - 1):
        a = -math.inf if k == 0 else e[k]
        b = math.inf if k == n - 2 else e[k + 1]
        x, y = max(a, threshold), min(b, top)
        if y <= x:
            continue
        if not (math.isfinite(j[k]) and math.isfinite(j[k + 1])):
            return None
        total += segment_integral(e[k], j[k], e[k + 1], j[k + 1], x, y)
    return total


def integrals(e_mev, j_per_mev, p11):
    """[ge1, ge5, ge10, ge30, ge50, ge60, ge100, ge500] from one row of differential fluxes."""
    out = []
    for th in THRESHOLDS_MEV:
        v = integral_above(e_mev, j_per_mev, th)
        out.append(None if v is None or p11 is None else sig4(v + p11))
    out.append(sig4(p11))
    return out


def h5(path):
    import h5py   # imported here so the integration above can be tested without it
    return h5py.File(path, 'r')


def read_sgps(path):
    with h5(path) as f:
        t = f['time'][:]
        diff = valid(f['AvgDiffProtonFlux'][:])            # (n, 2, 13) per keV
        p11 = valid(f['AvgIntProtonFlux'][:])              # (n, 2)
        lo = f['DiffProtonLowerEnergy'][:].astype(float)   # (2, 13) keV
        hi = f['DiffProtonUpperEnergy'][:].astype(float)
        eff = f['DiffProtonEffectiveEnergy'][:].astype(float)
        sat = f.attrs['platform']
        sat = sat.decode() if isinstance(sat, bytes) else str(sat)
    import warnings
    with warnings.catch_warnings():
        warnings.simplefilter('ignore', RuntimeWarning)
        d = np.nanmean(diff, axis=1)
        p = np.nanmean(p11, axis=1)
    e_mev = eff.mean(axis=0) / 1000.0
    bands = [[round(float(lo[:, c].mean())), round(float(hi[:, c].mean()))] for c in range(lo.shape[1])]
    rows_d, rows_p = [], []
    for i in range(len(t)):
        if not np.isfinite(t[i]) or t[i] < -1e30:
            continue
        stamp = iso(t[i])
        rows_d.append([stamp] + [sig4(v) for v in d[i]])
        pi = None if not np.isfinite(p[i]) else float(p[i])
        rows_p.append([stamp] + integrals(e_mev, d[i] * 1000.0, pi))
    return sat, rows_p, rows_d, {'bands_keV_sensor_mean': bands, 'effective_keV': [round(float(x)) for x in eff.mean(axis=0)]}


def read_xrs(path):
    with h5(path) as f:
        t = f['time'][:]
        b = valid(f['xrsb_flux'][:])
        a = valid(f['xrsa_flux'][:])
        fb = f['xrsb_flag'][:]
        fa = f['xrsa_flag'][:]
    rows, flagged = [], 0
    for i in range(len(t)):
        if not np.isfinite(t[i]) or t[i] < -1e30:
            continue
        lv = float(b[i]) if fb[i] == 0 and np.isfinite(b[i]) else None
        sv = float(a[i]) if fa[i] == 0 and np.isfinite(a[i]) else None
        flagged += int(fb[i] != 0) + int(fa[i] != 0)
        rows.append([iso(t[i]), sig4(lv), sig4(sv)])
    return rows, int(flagged)


def sha256(data):
    return hashlib.sha256(data).hexdigest()


def gz_bytes(rows):
    """Deterministic gzip of ndjson rows: no file name, mtime 0."""
    text = ''.join(json.dumps(r, separators=(',', ':')) + '\n' for r in rows)
    buf = io.BytesIO()
    with gzip.GzipFile(filename='', mode='wb', fileobj=buf, mtime=0, compresslevel=9) as g:
        g.write(text.encode())
    return buf.getvalue()


def find(raw, pattern, day):
    rx = re.compile(pattern.format(day=day.strftime('%Y%m%d')))
    hits = sorted(n for n in os.listdir(raw) if rx.fullmatch(n))
    return os.path.join(raw, hits[-1]) if hits else None


def storm_window(storm):
    with open(STORMS) as f:
        for s in json.load(f)['storms']:
            if s['id'] == storm:
                return dt.date.fromisoformat(s['from']), dt.date.fromisoformat(s['to'])
    raise SystemExit('storm %s is not in %s' % (storm, STORMS))


def build(storm, raw, sat, out_dir=SEED_DIR):
    d0, d1 = storm_window(storm)
    files, upstream_bands = [], None
    satellite = 'GOES-%d' % sat
    day = d0
    while day <= d1:
        sg = find(raw, r'sci_sgps-l2-avg5m_g%02d_d{day}_v[\d-]+\.nc' % sat, day)
        xr = find(raw, r'sci_xrsf-l2-avg1m_g%02d_d{day}_v[\d-]+\.nc' % sat, day)
        if not sg or not xr:
            raise SystemExit('missing upstream file for %s in %s (need SGPS avg5m and XRS avg1m science)' % (day, raw))
        plat, rows_p, rows_d, bands = read_sgps(sg)
        if plat.lower() != 'g%d' % sat:
            raise SystemExit('%s is from %s, not GOES-%d' % (sg, plat, sat))
        upstream_bands = upstream_bands or bands
        rows_x, flagged = read_xrs(xr)
        ys, ms = day.strftime('%Y'), day.strftime('%m')
        up = {}
        for name, path, product in ((sg, sg, 'sgps-l2-avg5m'), (xr, xr, 'xrsf-l2-avg1m_science')):
            data = open(path, 'rb').read()
            up[product] = {
                'url': '%s/%s/%s/%s/%s' % (L2.format(sat=sat), product, ys, ms, os.path.basename(path)),
                'bytes': len(data),
                'sha256': sha256(data),
            }
        for feed, rows, product in (('protons', rows_p, 'sgps-l2-avg5m'), ('dprotons', rows_d, 'sgps-l2-avg5m'),
                                    ('xrays', rows_x, 'xrsf-l2-avg1m_science')):
            rows = [r for r in rows if r[0][:10] == day.isoformat()]
            data = gz_bytes(rows)
            rel = '%s/%s/%s.ndjson.gz' % (feed, ys, day.isoformat())
            path = os.path.join(out_dir, rel)
            os.makedirs(os.path.dirname(path), exist_ok=True)
            with open(path, 'wb') as f:
                f.write(data)
            entry = {'path': rel, 'feed': feed, 'day': day.isoformat(), 'storm': storm, 'rows': len(rows),
                     'bytes': len(data), 'sha256': sha256(data), 'upstream': [up[product]]}
            if feed == 'xrays':
                entry['flagged_values'] = flagged
            files.append(entry)
        day += dt.timedelta(days=1)
    return satellite, files, upstream_bands


PROVENANCE = {
    'protons': {
        'source': 'ncei_goesr_l2', 'product': 'sgps-l2-avg5m', 'instrument': 'SEISS SGPS (both sensors)',
        'convention': 'ge1 to ge100 derived by us from the 13 differential channels (power law between '
                      'effective energies, integrated to 500 MeV, plus P11); ge500 is P11 >500 MeV as measured',
        'derived': {'ge1..ge100': 'ours: engine/scripts/build_library_seed.py integrals()'},
        'shifted_to': None, 'license': 'NOAA: "These data may be redistributed and used without restriction."',
    },
    'dprotons': {
        'source': 'ncei_goesr_l2', 'product': 'sgps-l2-avg5m', 'instrument': 'SEISS SGPS (both sensors)',
        'convention': 'AvgDiffProtonFlux, mean of the two sensors; band edges are the satellite\'s own '
                      '(bands_keV), close to but not the labels SWPC publishes for GOES-18 and -19',
        'derived': None, 'shifted_to': None,
        'license': 'NOAA: "These data may be redistributed and used without restriction."',
    },
    'xrays': {
        'source': 'ncei_goesr_l2', 'product': 'xrsf-l2-avg1m_science', 'instrument': 'EXIS XRS',
        'convention': 'science irradiance (xrsb_flux, xrsa_flux; electron contamination removed); minutes '
                      'flagged eclipse, bad data or interpolated are missing; the scale SWPC uses since GOES-16',
        'derived': None, 'shifted_to': None,
        'license': 'NOAA: "These data may be redistributed and used without restriction."',
    },
}


def write_manifest(storm, satellite, files, bands, out_dir=SEED_DIR):
    path = os.path.join(out_dir, 'MANIFEST.json')
    man = {'v': 1, 'generator': GENERATOR, 'version': VERSION, 'files': [], 'storms': {}, 'provenance': {}}
    if os.path.exists(path):
        with open(path) as f:
            old = json.load(f)
        man['files'] = [x for x in old.get('files', []) if x['storm'] != storm]
        man['storms'] = {k: v for k, v in old.get('storms', {}).items() if k != storm}
    man['files'] = sorted(man['files'] + files, key=lambda x: (x['feed'], x['day']))
    man['storms'][storm] = {'satellite': satellite, 'days': len({x['day'] for x in files}),
                            'dprotons_bands_keV': bands['bands_keV_sensor_mean'],
                            'dprotons_effective_keV': bands['effective_keV']}
    for feed, p in PROVENANCE.items():
        man['provenance'][feed] = dict(p, satellite=satellite)
    with open(path, 'w') as f:
        json.dump(man, f, indent=1)
        f.write('\n')
    return man


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    ap.add_argument('--storm', required=True, help='storm id in services/ingest/library/storms.json')
    ap.add_argument('--raw', required=True, help='directory holding the NCEI netCDF files of the window')
    ap.add_argument('--satellite', type=int, default=16, help='GOES number (default 16)')
    ap.add_argument('--out', default=SEED_DIR, help='seed directory (default the repository\'s)')
    a = ap.parse_args(argv)
    satellite, files, bands = build(a.storm, os.path.expanduser(a.raw), a.satellite, a.out)
    write_manifest(a.storm, satellite, files, bands, a.out)
    total = sum(x['bytes'] for x in files)
    print('seed: %s, %s, %d files, %.0f kB' % (a.storm, satellite, len(files), total / 1024))


if __name__ == '__main__':
    sys.exit(main())
