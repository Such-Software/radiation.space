"""Fetch deep-space probe trajectories from JPL Horizons for the 3D explorer.

Produces ``data/spacecraft.json``: for each probe, heliocentric position and velocity in the J2000
ecliptic frame (AU, AU/day) at sample times, plus its heliosphere boundary crossings. The browser
interpolates with cubic Hermite polynomials, which use the velocity, so the steps can be long in
cruise. They are short where the path bends: 4 days for the first 400 days after launch, 12 hours
within 30 days of each planetary flyby and 1 hour within 2 days of closest approach. Elsewhere 30
days. With these steps the Hermite error is below 1e-4 AU in cruise and below a few planetary
radii at closest approach.

Source: JPL Horizons [ref:jpl_horizons], target codes below, center 500@10 (Sun body center),
reference plane ECLIPTIC, ICRF/J2000. Horizons ends every probe ephemeris at 2050-01-01 or
earlier; so does this table.

Runtime: about 30 seconds, network required. Standard library only.

    python scripts/build_spacecraft_data.py                 # writes <repo>/data/spacecraft.json
    python scripts/build_spacecraft_data.py --out /tmp/x    # writes /tmp/x/spacecraft.json
"""
import argparse
import datetime as dt
import json
import time
import urllib.parse
import urllib.request

from _paths import output_path

API = 'https://ssd.jpl.nasa.gov/api/horizons.api'
END = '2049-12-31'

# Closest approaches, UTC to the hour; the 1-hour window is +-2 days, so this precision suffices.
# Heliosphere crossings are measured by the probes' own particle and field instruments.
PROBES = [
    dict(key='voyager1', name='Voyager 1', naif=-31, color='#e8d36a', start='1977-09-06',
         flybys=[('jupiter', '1979-03-05T12'), ('saturn', '1980-11-12T23')],
         crossings=[
             dict(kind='termination_shock', date='2004-12-16', r_AU=94.0, ref='stone_2005'),
             dict(kind='heliopause', date='2012-08-25', r_AU=121.6, ref='stone_2013'),
         ]),
    dict(key='voyager2', name='Voyager 2', naif=-32, color='#7fd0c8', start='1977-08-21',
         flybys=[('jupiter', '1979-07-09T22'), ('saturn', '1981-08-26T03'),
                 ('uranus', '1986-01-24T18'), ('neptune', '1989-08-25T04')],
         crossings=[
             dict(kind='termination_shock', date='2007-08-30', r_AU=83.7, ref='stone_2008'),
             dict(kind='heliopause', date='2018-11-05', r_AU=119.0, ref='stone_2019'),
         ]),
    dict(key='newhorizons', name='New Horizons', naif=-98, color='#c9a3f0', start='2006-01-20',
         flybys=[('jupiter', '2007-02-28T06')], crossings=[]),
    dict(key='pioneer10', name='Pioneer 10', naif=-23, color='#e0a070', start='1972-03-04',
         flybys=[('jupiter', '1973-12-04T02')], crossings=[]),
    dict(key='pioneer11', name='Pioneer 11', naif=-24, color='#d08aa0', start='1973-04-07',
         flybys=[('jupiter', '1974-12-03T05'), ('saturn', '1979-09-01T16')], crossings=[]),
]


def horizons(naif, start, stop, step):
    """Rows (jd_tdb, x, y, z, vx, vy, vz) from one Horizons VECTORS request."""
    q = {
        'format': 'json', 'COMMAND': f"'{naif}'", 'EPHEM_TYPE': 'VECTORS', 'CENTER': "'500@10'",
        'REF_PLANE': 'ECLIPTIC', 'REF_SYSTEM': 'ICRF', 'OUT_UNITS': 'AU-D', 'VEC_TABLE': '2',
        'CSV_FORMAT': 'YES', 'OBJ_DATA': 'NO', 'START_TIME': f"'{start}'", 'STOP_TIME': f"'{stop}'",
        'STEP_SIZE': f"'{step}'",
    }
    url = API + '?' + urllib.parse.urlencode(q)
    req = urllib.request.Request(url, headers={'User-Agent': 'radiation.space data build'})
    for attempt in range(4):
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                text = json.load(r)['result']
            break
        except OSError:
            if attempt == 3:
                raise
            time.sleep(2 + 3 * attempt)
    if '$$SOE' not in text:
        raise RuntimeError(f'Horizons returned no table for {naif} {start}..{stop}:\n{text[-600:]}')
    body = text.split('$$SOE')[1].split('$$EOE')[0]
    rows = []
    for line in body.strip().splitlines():
        f = [c.strip() for c in line.split(',')]
        rows.append((float(f[0]), *(float(v) for v in f[2:8])))
    return rows


def day(s):
    return dt.datetime.fromisoformat(s.replace('T', ' ') + (':00' if 'T' in s else ''))


def windows(p):
    """(start, stop, step) requests covering the probe's lifetime, fine where the path bends."""
    start = day(p['start'])
    out = [(start, start + dt.timedelta(days=400), '4 d')]
    for _, t in p['flybys']:
        c = day(t)
        out.append((c - dt.timedelta(days=30), c + dt.timedelta(days=30), '12 h'))
        out.append((c - dt.timedelta(days=2), c + dt.timedelta(days=2), '1 h'))
    out.append((start, day(END), '30 d'))
    return out


def build(p):
    rows = {}
    for a, b, step in windows(p):
        for r in horizons(p['naif'], a.strftime('%Y-%m-%d %H:%M'), b.strftime('%Y-%m-%d %H:%M'), step):
            rows[round(r[0], 6)] = r
    jds = sorted(rows)
    # TDB is within about a minute of UTC; at probe speeds that is a few hundred km, far below
    # what the explorer resolves, so the table keeps TDB and calls it UTC.
    t = [round((jd - 2451545.0), 6) for jd in jds]
    s = []
    for jd in jds:
        _, x, y, z, vx, vy, vz = rows[jd]
        s += [round(x, 7), round(y, 7), round(z, 7), round(vx, 9), round(vy, 9), round(vz, 9)]
    return {
        'key': p['key'], 'name': p['name'], 'naif': p['naif'], 'color': p['color'],
        'flybys': [{'body': b, 'date': t + ':00Z'} for b, t in p['flybys']],
        'crossings': p['crossings'],
        't': t, 's': s,
    }


def main():
    ap = argparse.ArgumentParser(description=__doc__.split('\n\n')[0])
    ap.add_argument('--out', default=None)
    args = ap.parse_args()
    out = output_path(args.out, 'spacecraft.json')
    t0 = time.time()
    data = {
        'note': ('Heliocentric J2000 ecliptic state vectors from JPL Horizons (center 500@10), AU and '
                 'AU/day; t in days from J2000.0 (TDB). Interpolate with cubic Hermite polynomials. '
                 'Generated by engine/scripts/build_spacecraft_data.py.'),
        'retrieved': dt.date.today().isoformat(),
        'probes': [build(p) for p in PROBES],
    }
    with open(out, 'w') as f:
        json.dump(data, f, separators=(',', ':'))
        f.write('\n')
    n = sum(len(p['t']) for p in data['probes'])
    print(f'wrote {out}: {len(data["probes"])} probes, {n} samples, {time.time() - t0:.0f} s')


if __name__ == '__main__':
    main()
