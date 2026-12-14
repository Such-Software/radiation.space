"""Generate compact impact histograms and tabular data from instrumented serial Geant4 runs."""
import argparse
from collections import Counter
import csv
import hashlib
import json
import math
from pathlib import Path
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from importlib.metadata import version

from instrument import SOURCE_SHA

ROOT = Path(__file__).resolve().parents[3]
STATIC = ROOT / 'site/static'
SIZE = 16384
METRICS = ('multiplicity', 'neutrons', 'protons', 'photons', 'fragments', 'largest')


def counts(products):
    names = Counter(p['species'] for p in products)
    masses = [p['baryon'] for p in products]
    return len(products), names['neutron'], names['proton'], names['gamma'], sum(a >= 2 for a in masses), max(masses)


def generate(source, gallery, writer):
    result = json.loads(source.read_text())
    run = result['run']
    if result['engine'] != gallery['engine']:
        raise ValueError('The engine differs from the reaction gallery')
    reference = gallery['reference']
    if len(run['events']) != SIZE or any(run[k] != reference[k] for k in
        ('projectile','target','gevPerN','seed','activeProcesses')):
        raise ValueError('Wrong beam settings or sample size')
    key = run['projectile']+'-'+format(run['gevPerN'],'g')
    nominal = 1.2 * (math.cbrt(run['events'][0]['incoming']['baryon'])+3)
    bins = [dict(n=0, **{k:Counter() for k in METRICS}) for _ in range(15)]
    groups = [[] for _ in bins]
    offsets = []
    overflow = 0
    for i,event in enumerate(run['events']):
        x,y = event.pop('offsetFm')
        tries = event.pop('attempts')
        b = math.hypot(x,y)
        if not math.isfinite(b) or not 1 <= tries <= 150 or event['id'] != i or event['continued']:
            raise ValueError(f'Invalid accepted cascade {key} #{i+1}')
        if event['residual']['baryon'] or event['residual']['charge']:
            raise ValueError(f'Charge or baryon mismatch {key} #{i+1}')
        if i < len(reference['events']):
            if event != reference['events'][i]:
                raise ValueError(f'Instrumented event differs from gallery {key} #{i+1}')
            offsets.append(b)
        values = counts(event['products'])
        group = math.floor(10*b/nominal)
        writer.writerow([key, i+1, b, tries, group, *values])
        if group >= len(bins):
            overflow += 1
            continue
        groups[group].append((b, event))
        bucket = bins[group]
        bucket['n'] += 1
        for k,v in zip(METRICS,values):
            bucket[k][v] += 1
    # Publish every sparse case, plus one example for any gap in the gallery.
    replays = []
    for i, group in enumerate(groups):
        if len(group) >= 30:
            if any(e['id'] < len(offsets) for _, e in group):
                continue
            group = [min(group, key=lambda pair: abs(pair[0]/nominal - (i+0.5)/10))]
        for b, event in group:
            if event['id'] >= len(offsets):
                replays.append(dict(event, bFm=b))
    for bucket in bins:
        for k in METRICS:
            hist = bucket[k]
            bucket[k] = [hist[n] for n in range(max(hist, default=-1)+1)]
    print(key, len(offsets), 'gallery matches;', [b['n'] for b in bins], 'overflow', overflow)
    return dict(key=key, seed=run['seed'], nominalFm=nominal, n=SIZE, overflow=overflow,
                audit=run['audit'], galleryFm=offsets, bins=bins, replays=replays)


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('observer',type=Path)
    parser.add_argument('work',type=Path)
    parser.add_argument('--reuse',action='store_true',help='Recheck previously generated worker records')
    parser.add_argument('--jobs',type=int,default=3)
    args=parser.parse_args()
    args.work.mkdir(parents=True,exist_ok=True)
    gallery_file=STATIC/'reactions.json'
    gallery=json.loads(gallery_file.read_text())
    if version('geant4_pybind')!=gallery['provenance']['binding']:
        raise ValueError('Install the geant4_pybind release used by reactions.json')

    def run_worker(row):
        path=args.work/f"{row['seed']}.json"
        if not args.reuse:
            with path.with_suffix('.log').open('w') as log:
                subprocess.run([sys.executable,'-B',Path(__file__).with_name('sample.py'),
                                args.observer.resolve(),row['projectile'],str(row['gevPerN']),
                                str(row['seed']),str(SIZE),path],stdout=log,stderr=subprocess.STDOUT,check=True)
        return path

    with ThreadPoolExecutor(max_workers=args.jobs) as pool:
        paths=list(pool.map(run_worker,gallery['runs']))
    raw=args.work/'impact-events.csv'
    with raw.open('w',newline='') as f:
        writer=csv.writer(f,lineterminator='\n')
        writer.writerow(['run','event','b_fm','attempts','bin',*METRICS])
        runs=[generate(path,dict(engine=gallery['provenance']['engine'],reference=row),writer)
              for path,row in zip(paths,gallery['runs'])]
    output=dict(schema=1,provenance=gallery['provenance'],modelSourceSha256=SOURCE_SHA,
                gallerySha256=hashlib.sha256(gallery_file.read_bytes()).hexdigest(),
                csvSha256=hashlib.sha256(raw.read_bytes()).hexdigest(),runs=runs)
    (STATIC/raw.name).write_bytes(raw.read_bytes())
    (STATIC/'impact.json').write_text(json.dumps(output,separators=(',',':'),allow_nan=False)+'\n')


if __name__=='__main__':
    main()
