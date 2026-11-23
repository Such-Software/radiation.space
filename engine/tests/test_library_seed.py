"""The GOES-R seed of the storm library: integrals from differential channels, the netCDF reading,
and the committed seed against its manifest (engine/scripts/build_library_seed.py)."""
import gzip
import hashlib
import json
import math
import os
import sys

import numpy as np
import pytest

REPO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(REPO, 'engine', 'scripts'))
import build_library_seed as seed   # noqa: E402

SEED = os.path.join(REPO, 'services', 'ingest', 'library', 'seed')
RECORDED = os.path.join(REPO, 'services', 'ingest', 'test', 'fixtures', 'recorded')
# The SGPS bands SWPC publishes for GOES-18 and -19 (services/ingest/feeds.mjs DPROTON_CHANNELS), keV.
SWPC_BANDS = [(1020, 1860), (1900, 2300), (2310, 3340), (3400, 6480), (5840, 11000), (11640, 23270),
              (25900, 38100), (40300, 73400), (83700, 98500), (99900, 118000), (115000, 143000),
              (160000, 242000), (276000, 404000)]


def test_a_power_law_is_integrated_exactly():
    e = np.array([1.4, 2.8, 8.0, 16.5, 31.0, 55.0, 108.0, 197.0, 334.0])
    A, g = 1e4, 2.7
    j = A * e ** -g
    for th in (1, 10, 100):
        exact = A / (g - 1) * (th ** (1 - g) - 500.0 ** (1 - g))
        assert seed.integral_above(e, j, th) == pytest.approx(exact, rel=1e-12)


def test_zero_ends_fall_back_to_a_straight_line_and_missing_nodes_to_none():
    e = np.array([10.0, 20.0, 40.0])
    j = np.array([2.0, 0.0, 1.0])
    # Below 20 MeV: a line from 2 to 0; above: a line from 0 to 1, extended to 500 MeV.
    assert seed.integral_above(e, j, 10, top=40) == pytest.approx(0.5 * 2 * 10 + 0.5 * 1 * 20)
    j = np.array([np.nan, 1.0, 0.5])
    assert seed.integral_above(e, j, 10) is None
    # A missing node below the threshold's segment does not matter.
    assert seed.integral_above(e, j, 25) is not None


def test_integrals_add_p11_and_give_ge500_as_measured():
    e = np.array([1.4, 2.8, 8.0, 16.5, 31.0, 55.0, 108.0, 197.0, 334.0])
    j = 1e4 * e ** -2.7
    row = seed.integrals(e, j, 0.2)
    assert len(row) == 8 and row[-1] == 0.2
    assert row[2] == seed.sig4(1e4 / 1.7 * (10 ** -1.7 - 500 ** -1.7) + 0.2)
    assert seed.integrals(e, j, None)[:7] == [None] * 7


def test_gzip_is_deterministic():
    rows = [['2024-05-10T00:00:00Z', 1.5, None]]
    a, b = seed.gz_bytes(rows), seed.gz_bytes(rows)
    assert a == b
    assert a[4:8] == b'\x00\x00\x00\x00'   # mtime 0
    assert gzip.decompress(a) == b'["2024-05-10T00:00:00Z",1.5,null]\n'


def _rows(name):
    with open(os.path.join(RECORDED, name)) as f:
        return {r[0]: r[1:] for r in map(json.loads, f)}


def test_integrals_against_swpc_on_our_recorded_overlap():
    """The same derivation on SWPC's own differential channels (recorded hourly by our job, 17 to
    22 Nov 2026, quiet) against SWPC's integrals of the same minutes. Ours run high at quiet times,
    1.4 to 2.1 times SWPC's (median by threshold); the band below is what the documents state."""
    d, p = _rows('dprotons.ndjson'), _rows('protons.ndjson')
    e = np.array([math.sqrt(a * b) for a, b in SWPC_BANDS]) / 1000
    ratios = []
    for t in sorted(set(d) & set(p)):
        if None in d[t] or None in p[t]:
            continue
        ours = seed.integrals(e, np.array(d[t], dtype=float) * 1000, p[t][7])
        ratios.append([o / s for o, s in zip(ours[:7], p[t][:7])])
    r = np.median(np.array(ratios), axis=0)
    assert len(ratios) > 100
    assert np.all((r > 1.3) & (r < 2.2)), r
    assert r[2] == pytest.approx(2.0, abs=0.15)   # >=10 MeV


@pytest.fixture
def netcdf(tmp_path):
    h5py = pytest.importorskip('h5py')
    t0 = 768571200.0   # 2024-05-10T00:00:00Z in seconds since 2000-01-01 12:00 UTC
    sg = tmp_path / 'sci_sgps-l2-avg5m_g16_d20240510_v3-0-2.nc'
    with h5py.File(sg, 'w') as f:
        f.attrs['platform'] = 'g16'
        f['time'] = t0 + 300.0 * np.arange(3)
        lo = np.array([b[0] for b in SWPC_BANDS], dtype='f4')
        hi = np.array([b[1] for b in SWPC_BANDS], dtype='f4')
        f['DiffProtonLowerEnergy'] = np.stack([lo, lo])
        f['DiffProtonUpperEnergy'] = np.stack([hi, hi])
        f['DiffProtonEffectiveEnergy'] = np.sqrt(np.stack([lo * hi, lo * hi]))
        flux = np.ones((3, 2, 13), dtype='f4') * 1e-3
        flux[1, 0, :] = -1e31          # fill in one sensor: the other is used
        flux[2, :, 12] = -1e31         # P10 missing in both: integrals missing
        f['AvgDiffProtonFlux'] = flux
        f['AvgIntProtonFlux'] = np.array([[0.2, 0.2], [0.2, 0.4], [0.2, 0.2]], dtype='f4')
    xr = tmp_path / 'sci_xrsf-l2-avg1m_g16_d20240510_v2-2-2.nc'
    with h5py.File(xr, 'w') as f:
        f['time'] = t0 + 60.0 * np.arange(3)
        f['xrsb_flux'] = np.array([1e-6, 5.8e-4, 2e-6], dtype='f4')
        f['xrsa_flux'] = np.array([1e-8, 1e-4, 2e-8], dtype='f4')
        f['xrsb_flag'] = np.array([0, 0, 2], dtype='u1')
        f['xrsa_flag'] = np.array([0, 4, 0], dtype='u1')
    return sg, xr


def test_reading_the_netcdf_products(netcdf):
    sg, xr = netcdf
    sat, rows_p, rows_d, bands = seed.read_sgps(str(sg))
    assert sat == 'g16'
    assert [r[0] for r in rows_d] == ['2024-05-10T00:00:00Z', '2024-05-10T00:05:00Z', '2024-05-10T00:10:00Z']
    assert rows_d[1][1:] == [0.001] * 13
    assert rows_p[1][8] == 0.3          # mean of the two sensors' P11
    assert rows_p[2][1:8] == [None] * 7 and rows_p[2][8] == 0.2
    assert bands['bands_keV_sensor_mean'][0] == [1020, 1860]
    rows, flagged = seed.read_xrs(str(xr))
    assert rows == [['2024-05-10T00:00:00Z', 1e-6, 1e-8], ['2024-05-10T00:01:00Z', 0.00058, None],
                    ['2024-05-10T00:02:00Z', None, 2e-8]]
    assert flagged == 2


def test_the_committed_seed_matches_its_manifest():
    with open(os.path.join(SEED, 'MANIFEST.json')) as f:
        man = json.load(f)
    assert man['v'] == 1 and man['generator'] == seed.GENERATOR
    assert {x['feed'] for x in man['files']} == {'protons', 'dprotons', 'xrays'}
    assert set(man['provenance']) == {'protons', 'dprotons', 'xrays'}
    for x in man['files']:
        data = open(os.path.join(SEED, x['path']), 'rb').read()
        assert hashlib.sha256(data).hexdigest() == x['sha256'] and len(data) == x['bytes'], x['path']
        rows = gzip.decompress(data).decode().splitlines()
        assert len(rows) == x['rows']
        assert all(r.startswith('["%s' % x['day']) for r in rows)
        assert x['upstream'][0]['url'].startswith('https://data.ngdc.noaa.gov/')
