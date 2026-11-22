"""Monthly heliospheric modulation potential phi, from the published Usoskin et al. (2017) series.

Produces two tables from one upstream file:

* ``engine/spacerad/data/phi_usoskin2017_monthly.csv``: the engine's table (one row per year, one
  column per month, MV), extended past 2016;
* ``data/phi_monthly.json``: the same months for the browser model and the live job,
  ``{source, ref, url, retrieved, upstream_sha256, units, first, last, mv}``, where ``mv[k]`` is
  the month ``first`` + k.

Input: ``Phi_mon_2017.txt``, Dataset 2 ("Phi since 1951, continuously updated, monthly") of the
Oulu Cosmic Ray Station phi page, https://cosmicrays.oulu.fi/phi/phi.html , which asks that the
series be cited as Usoskin et al. (2017) [ref:usoskin_2017]. The file is UTF-16 text with one row
per month, ``<decimal year> <phi in MV>``, where the decimal year is the month's start: x.000 is
January, x.917 December. Some years give the start as a fraction of twelve, others as the fraction
of the year's days (1965.162 for 1 March), so each row is rounded to the nearest month start. The
convention was checked by matching every month of 1951 to 2016 with Table 2 of the paper. Download it yourself and pass its path; this script does no network I/O.

Checks before anything is written: every month from the first to the last is present once; and
every month up to 2016 equals the existing CSV, which holds the values of Table 2 of the paper, so
the published table and the continuously updated series agree where they overlap. Months after
2016 that the upstream file has revised since the last run are listed (the newest months are
provisional upstream and can change).

Runtime: well under a second. Standard library only.

    python scripts/build_phi_monthly.py ~/Downloads/Phi_mon_2017.txt
    python scripts/build_phi_monthly.py Phi_mon_2017.txt --retrieved 2026-11-22
    python scripts/build_phi_monthly.py Phi_mon_2017.txt --csv /tmp/phi.csv --json /tmp/phi.json
"""
import argparse
import datetime as dt
import hashlib
import json
import os

from _paths import ENGINE_DIR, REPO_DIR

GENERATOR = 'engine/scripts/build_phi_monthly.py'
CSV_PATH = os.path.join(ENGINE_DIR, 'spacerad', 'data', 'phi_usoskin2017_monthly.csv')
JSON_PATH = os.path.join(REPO_DIR, 'data', 'phi_monthly.json')
URL = 'https://cosmicrays.oulu.fi/phi/Phi_mon_2017.txt'
TABLE2_LAST_YEAR = 2016   # Table 2 of Usoskin et al. (2017) ends in December 2016

CSV_HEADER = """\
# Monthly heliospheric modulation potential phi (MV), force-field approximation with the
# Vos & Potgieter (2015) proton LIS. Source: Usoskin, Gil, Kovaltsov, Mishev & Mikhailov (2017),
# J. Geophys. Res. Space Phys. 122, 3875-3887, doi:10.1002/2016JA023819: Table 2 to 2016, then the
# series as continuously updated by the Oulu Cosmic Ray Station, https://cosmicrays.oulu.fi/phi/
# (Phi_mon_2017.txt, retrieved {retrieved}).
# Written by {generator}; do not edit by hand.
year,Jan,Feb,Mar,Apr,May,Jun,Jul,Aug,Sep,Oct,Nov,Dec
"""


def read_text(path):
    """The upstream file as text. It is UTF-16 (with a byte-order mark) although the server labels
    it UTF-8; plain UTF-8 or ASCII copies are accepted too."""
    raw = open(path, 'rb').read()
    if raw[:2] in (b'\xff\xfe', b'\xfe\xff'):
        return raw.decode('utf-16'), raw
    return raw.decode('utf-8-sig'), raw


def parse_upstream(text):
    """{(year, month): phi} from the ``<decimal year> <phi>`` rows; header lines are skipped."""
    months = {}
    for line in text.splitlines():
        parts = line.split()
        if len(parts) != 2:
            continue
        try:
            x, v = float(parts[0]), float(parts[1])
        except ValueError:
            continue
        year = int(x + 1e-6)
        month = round((x - year) * 12) + 1
        if not (1 <= month <= 12) or abs((x - year) * 12 - (month - 1)) > 0.15:
            raise SystemExit('unexpected decimal year %r: rows must start a month (x.000 = January)' % parts[0])
        if (year, month) in months:
            raise SystemExit('month %04d-%02d appears twice upstream' % (year, month))
        months[(year, month)] = v
    if not months:
        raise SystemExit('no "<decimal year> <phi>" rows found: is this Phi_mon_2017.txt?')
    keys = sorted(months)
    for a, b in zip(keys, keys[1:]):
        if (b[0] * 12 + b[1]) - (a[0] * 12 + a[1]) != 1:
            raise SystemExit('gap in the upstream series between %04d-%02d and %04d-%02d' % (a + b))
    return months


def read_csv(path):
    """{(year, month): phi} from the engine CSV."""
    months = {}
    with open(path) as f:
        for line in f:
            if line.startswith('#') or line.startswith('year'):
                continue
            p = line.strip().split(',')
            for m, v in enumerate(p[1:13]):
                if v:
                    months[(int(p[0]), m + 1)] = float(v)
    return months


def fmt(v):
    """A value as the CSV and JSON hold it: an integer when it is one (the series is in whole MV)."""
    return int(v) if float(v).is_integer() else v


def build(upstream_path, retrieved, csv_path=CSV_PATH, json_path=JSON_PATH, existing_csv=CSV_PATH):
    """Check the upstream file against the existing table and write both outputs."""
    text, raw = read_text(upstream_path)
    months = parse_upstream(text)
    old = read_csv(existing_csv)
    table2 = {k: v for k, v in old.items() if k[0] <= TABLE2_LAST_YEAR}
    bad = [(k, v, months.get(k)) for k, v in sorted(table2.items()) if months.get(k) != v]
    if bad:
        raise SystemExit('upstream disagrees with Table 2 of Usoskin et al. (2017) in %d months, first %r; '
                         'not written' % (len(bad), bad[:5]))
    revised = [(k, v, months[k]) for k, v in sorted(old.items()) if k[0] > TABLE2_LAST_YEAR and months.get(k) != v]
    keys = sorted(months)
    first, last = keys[0], keys[-1]
    if first != min(table2):
        raise SystemExit('upstream starts at %04d-%02d, the table at %04d-%02d' % (first + min(table2)))

    rows = []
    for year in range(first[0], last[0] + 1):
        cells = ['' if (year, m) not in months else str(fmt(months[(year, m)])) for m in range(1, 13)]
        rows.append(','.join([str(year)] + cells))
    with open(csv_path, 'w') as f:
        f.write(CSV_HEADER.format(retrieved=retrieved, generator=GENERATOR))
        f.write('\n'.join(rows) + '\n')

    table = dict(
        source='Usoskin et al. (2017) monthly modulation potential, as continuously updated by the Oulu '
               'Cosmic Ray Station (Phi_mon_2017.txt); local interstellar spectrum of Vos & Potgieter (2015)',
        ref='usoskin_2017', url=URL, retrieved=retrieved,
        upstream_sha256=hashlib.sha256(raw).hexdigest(), generator=GENERATOR, units='MV',
        first='%04d-%02d' % first, last='%04d-%02d' % last, mv=[fmt(months[k]) for k in keys])
    with open(json_path, 'w') as f:
        json.dump(table, f, separators=(',', ':'))
        f.write('\n')
    return dict(first=table['first'], last=table['last'], n=len(keys), revised=revised)


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('upstream', help='path to Phi_mon_2017.txt as downloaded from %s' % URL)
    ap.add_argument('--retrieved', default=dt.datetime.now(dt.timezone.utc).strftime('%Y-%m-%d'),
                    help='date the file was downloaded, YYYY-MM-DD (default: today, UTC)')
    ap.add_argument('--csv', default=CSV_PATH, help='engine table to write (default: %s)'
                    % os.path.relpath(CSV_PATH, REPO_DIR))
    ap.add_argument('--json', default=JSON_PATH, help='browser table to write (default: %s)'
                    % os.path.relpath(JSON_PATH, REPO_DIR))
    a = ap.parse_args(argv)
    dt.date.fromisoformat(a.retrieved)
    out = build(os.path.expanduser(a.upstream), a.retrieved, os.path.expanduser(a.csv), os.path.expanduser(a.json))
    print('phi %s to %s, %d months, Table 2 months unchanged' % (out['first'], out['last'], out['n']))
    for (y, m), was, now in out['revised']:
        print('  revised upstream: %04d-%02d %s -> %s MV' % (y, m, fmt(was), fmt(now)))


if __name__ == '__main__':
    main()
