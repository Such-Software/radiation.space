// The explorer's wording: terms are marked, every event and every caveat of the model has plain
// words, and the scenario line of the CSV files keeps the text it always had.
import test from 'node:test';
import assert from 'node:assert/strict';
import glossary from '../../shared/terms/glossary.json' with { type: 'json' };
import { DEFAULTS } from '../src/link.js';
import { EVENT_NAMES, csvLine, markTerms, placeLine, plainNote, scenarioLine } from '../src/words.js';
import { SR, issQuiet, ip1AU } from './scenarios.js';

const orbit = { label: '400 km circular, 51.6°', eclipse: 0.38 };
const st = (over) => ({ ...DEFAULTS, ...over });

test('units and abbreviations are marked with entries the glossary has', () => {
  assert.equal(
    markTerms('Iron above 10 MeV/n'),
    'Iron above 10 <span class="rs-term" data-term="mevn">MeV/n</span>',
  );
  assert.equal(markTerms('a < b & AUX'), 'a &lt; b &amp; AUX');
  const all = markTerms(
    'cm⁻² s⁻¹ MeV⁻¹, cm⁻² s⁻¹, cm⁻², g/cm², MeV/n, MeV, keV, GeV, AP8/AE8, AP8, AE8, mGy, mSv, GCR, ACR, SEP, GLE, GV, MV, Kp, AU, Geant4',
  );
  const ids = [...all.matchAll(/data-term="(\w+)"/g)].map((m) => m[1]);
  assert.equal(ids.length, 22);
  for (const id of ids) assert.ok(glossary[id], id);
});

test('every event of the model has a name, with its GLE number', () => {
  assert.deepEqual(Object.keys(EVENT_NAMES).sort(), Object.keys(SR.EVENTS).sort());
  for (const [k, [name, gle]] of Object.entries(EVENT_NAMES)) {
    assert.equal(/^GLE(\d+)/.exec(SR.EVENTS[k].label)?.[1] ?? null, gle && String(gle));
    const year = /(?:19|20)\d\d/;
    assert.equal(year.exec(name)[0], year.exec(SR.EVENTS[k].label)[0]);
  }
});

test('the place and the scenario in words', () => {
  assert.equal(placeLine(st()), 'Space Station orbit · 400 km above Earth');
  assert.equal(
    placeLine(st({ where: 'ip', r: 1.52, shield: 10, flare: 'X5' })),
    '1.52 AU from the Sun · behind 10 g/cm² Al (37 mm) · solar event',
  );
  assert.equal(
    scenarioLine(st(), orbit),
    'Circular orbit, 400 km, 51.6° · sunlit 62% of the time · solar modulation 600 MV · Kp 2 · ' +
      'belts at solar minimum · averaged over the orbit, from all directions',
  );
  assert.match(scenarioLine(st({ sep: 'sep2003_oct28' }), orbit), /Halloween storm \(GLE 65\), peak/);
});

test('the CSV scenario line keeps its old text', () => {
  assert.equal(
    csvLine(st(), orbit),
    '400 km circular, 51.6° · sunlit 62% of the time · φ = 600 MV · Kp 2 · AP8/AE8 MIN · orbit-averaged omnidirectional flux',
  );
  assert.equal(
    csvLine(
      st({
        where: 'ip',
        r: 172.4,
        sep: 'sep2003_oct28',
        sepMode: 'fluence',
        flare: 'X5',
        sneut: '2003oct28',
        shield: 10,
      }),
      null,
      'GLE65 28 Oct 2003 (Halloween)',
    ),
    'Interplanetary, r = 172 AU · φ = 600 MV · GLE65 28 Oct 2003 (Halloween) (event fluence) · X5 flare · solar neutrons 2003oct28 · inside 10 g/cm² Al · omnidirectional flux',
  );
});

test('the caveats of the model are said plainly', () => {
  const orbitCase = { ...issQuiet() };
  const base = {
    where: 'ip',
    r_AU: 10,
    phi: 1100,
    kp: 2,
    solar: 'max',
    acr: true,
    jovian: true,
    dateMs: 0,
    openL5: true,
  };
  const raw = [
    ...orbitCase.flags,
    ...ip1AU().flags,
    ...SR.evaluate(base).flags,
    ...SR.evaluate({ ...base, r_AU: 172.4 }).flags,
  ];
  assert.ok(raw.length >= 6);
  for (const f of new Set(raw)) {
    const said = plainNote(f);
    assert.ok(!/GCR|ACRs?\b|SEP\b|Rc|p\/e|~|×/.test(said), said);
  }
  assert.match(
    plainNote('Inside 0.3 g/cm² Al (Geant4 QBBC). We assume'),
    /^Inside 0\.3 g\/cm² of aluminum \(Geant4/,
  );
  // not a wall: distance from the Sun
  assert.equal(
    plainNote('Inside 0.3 AU all components are extrapolations.'),
    'Inside 0.3 AU all components are extrapolations.',
  );
  assert.equal(plainNote('Something new.'), 'Something new.');
});
