"""Project the pinned Barns & Neutrons LiveChart CSV into the offline primer."""
import csv
import hashlib
import sys
from pathlib import Path
import json

# data/fields/PROVENANCE.md at c58b2eec49df490fb65f78fec9d413eb3c9e8d05
source = Path(sys.argv[1])
if hashlib.sha256(source.read_bytes()).hexdigest() != '8aee5dc431af1e35fcb49746387b83e927b3c300e7787defbda621a08212c795':
    sys.exit('LiveChart snapshot changed. Review provenance and units before updating.')
rows = []
with source.open(newline='') as stream:
    for r in csv.DictReader(stream):
        z, n = int(r['z']), int(r['n'])
        # Retain evaluated mass excess and uncertainty (keV), excluding extrapolations.
        mass = [float(r['massexcess']), float(r['unc_me'])] if (
            r['me_systematics'] == 'N' and r['massexcess'] and r['unc_me']) else None
        if not z or n < 0:
            continue
        rows.append([z, r['symbol'], z+n, r['abundance'], r['half_life'], r['operator_hl'],
                     r['unit_hl'], r['half_life_sec'], mass, *[r['decay_'+str(i)] for i in range(1,4)]])
Path('apps/particles/data/isotopes.json').write_text('[\n' + ',\n'.join(
    json.dumps(row, separators=(',', ':')) for row in rows) + '\n]\n')
