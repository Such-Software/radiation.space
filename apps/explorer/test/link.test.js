// The explorer's address: what it carries, that defaults leave it bare, that damaged values are
// ignored, and that links made before it carried the scenario open as they did.
import test from 'node:test';
import assert from 'node:assert/strict';
import ORBITS from '../../../data/orbit_data.json' with { type: 'json' };
import { EVENTS } from '../../../model/index.js';
import { linkSafe } from '../../shared/url.js';
import { SHIELD_THICKNESSES } from '../../shared/shield-grid.js';
import { COMP, TABS } from '../src/spectrum.js';
import { DEFAULTS, FLARES, NEUTRON_EVENTS, modeFor, readView, writeView } from '../src/link.js';

const opening = { tab: null, hidden: new Set(), scenario: { ...DEFAULTS } };
const scenario = (over) => ({ ...DEFAULTS, ...over });

test('the bare address is the opening view, both ways', () => {
  assert.deepEqual(readView(''), opening);
  assert.equal(writeView('', { tab: 'H', hidden: new Set(), scenario: DEFAULTS }), '');
  assert.equal(writeView('', { tab: 'H', hidden: null }), '');
});

test('links from before the scenario was carried open as they did', () => {
  const read = (q) => {
    const { tab, hidden, scenario: s } = readView(q);
    assert.deepEqual(s, DEFAULTS, q);
    return { tab, hidden };
  };
  assert.deepEqual(read('?sp=iron&hide=acr.gcr'), { tab: 'Fe', hidden: new Set(['acr', 'gcr']) });
  assert.equal(read('?sp=Electrons').tab, 'e-');
  assert.equal(read('?sp=e-').tab, 'e-');
  assert.equal(read('?sp=nonsense').tab, null);
  // unknown ids are dropped
  assert.deepEqual(read('?hide=gcr.bogus..total').hidden, new Set(['gcr', 'total']));
  // defaults are left out; parameters that are not the explorer's are kept
  assert.equal(
    writeView('?utm=1', { tab: 'Fe', hidden: new Set(['total', 'acr']) }),
    '?utm=1&sp=iron&hide=acr.total',
  );
  assert.equal(writeView('?sp=iron&hide=acr', { tab: 'H', hidden: null }), '');
  assert.equal(writeView('', { tab: 'e+', hidden: new Set(['solar_n']) }), '?sp=positrons&hide=solar_n');
  const w = writeView('', { tab: 'gamma', hidden: new Set(['cxb']) });
  assert.deepEqual(read(w), { tab: 'gamma', hidden: new Set(['cxb']) });
});

test('a scenario in the address, as people read it', () => {
  const mars = scenario({ where: 'ip', r: 1.52, shield: 10, phi: 480 });
  const link = '?sp=iron&at=ip1.52&sh=10&phi=480';
  assert.equal(writeView('', { tab: 'Fe', scenario: mars }), link);
  assert.deepEqual(readView(link).scenario, mars);
  assert.equal(writeView('', { scenario: scenario({ alt: 800, inc: 98 }) }), '?at=c800_98');
  assert.equal(
    writeView('', { scenario: scenario({ sep: 'sep2003_oct28', sepMode: 'average', sepHours: 24 }) }),
    '?ev=sep2003_oct28&evm=avg&evh=24',
  );
  assert.equal(
    writeView('', { scenario: scenario({ acr: false, nmodel: 'kole2015', date: '2003-10-28' }) }),
    '?x=noacr.kole&d=20031028',
  );
});

test('every damaged value is ignored', () => {
  const bad = {
    at: ['zzz', 'c400', 'c401_51.6', 'c400_51', 'c400_51.60', 'ip', 'ip0', 'ip-1', 'ip1e2', 'ip999', 'GEO'],
    sh: ['7', '-1', '10.0', 'x'],
    ev: ['sep', 'toString', '__proto__'],
    evm: ['avg', 'flu', 'zzz'],
    evh: ['12'],
    fl: ['X2', 'x1'],
    sn: ['1982'],
    phi: ['0', '605', '1310', '600.5', '-600', 'NaN'],
    kp: ['10', '-1', '2.5', ''],
    sol: ['min', 'MAX'],
    x: ['1', 'acr', '..'],
    d: ['20260230', '2026-01-01', '00000101', 'today'],
  };
  for (const [k, list] of Object.entries(bad))
    for (const v of list) {
      assert.deepEqual(readView(`?${k}=${v}`), opening, `${k}=${v}`);
      assert.equal(writeView(`?${k}=${v}`, readView(`?${k}=${v}`)), '', `${k}=${v} is cleaned up`);
    }
  assert.deepEqual(readView('?at=zzz&sh=7'), opening);
});

test('a storm with no peak on record opens as its average', () => {
  const s = readView('?ev=sep1989_sep29').scenario;
  assert.equal(s.sepMode, 'average');
  assert.equal(modeFor('sep2003_oct28', 'peak'), 'peak');
});

test('400 generated scenarios survive the address exactly', () => {
  let seed = 7;
  const rnd = () => (seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff) / 0x80000000;
  const of = (list) => list[Math.floor(rnd() * list.length)];
  for (let k = 0; k < 400; k++) {
    const sep = of(['', ...Object.keys(EVENTS)]);
    const sneut = of(['', ...NEUTRON_EVENTS]);
    const sepMode = sep || sneut ? modeFor(sep, of(['peak', 'average', 'fluence'])) : 'peak';
    const place = of([
      { where: 'orbit', otype: 'circ', alt: of(ORBITS.alts), inc: of(ORBITS.incs) },
      { where: 'orbit', otype: of(['geo', 'molniya', 'gto']) },
      // as the slider gives it, and as the buttons do
      { where: 'ip', r: 10 ** Number((-0.52 + 0.005 * Math.floor(rnd() * 565)).toFixed(3)) },
      { where: 'ip', r: of([0.39, 0.72, 1, 1.52, 5.2, 30.1, 172.4]) },
    ]);
    const s = scenario({
      ...place,
      sep,
      sneut,
      sepMode,
      sepHours: sepMode === 'average' ? 1 + Math.floor(rnd() * 9999) : 48,
      shield: of([0, ...SHIELD_THICKNESSES]),
      flare: of(['', ...FLARES]),
      phi: 300 + 10 * Math.floor(rnd() * 101),
      kp: Math.floor(rnd() * 10),
      solar: of(['min', 'max']),
      acr: rnd() < 0.5,
      jov: rnd() < 0.5,
      tcorr: rnd() < 0.5,
      stormer: rnd() < 0.5,
      geoWorst: rnd() < 0.5,
      nmodel: of(['ogo6', 'kole2015']),
      date: of([null, '1972-08-04', '2024-02-29', '2031-12-31']),
    });
    const tab = of(TABS)[0];
    const hidden = new Set(Object.keys(COMP).filter(() => rnd() < 0.1));
    const link = writeView('', { tab, hidden, scenario: s });
    assert.ok(linkSafe(link.slice(1)), link);
    const back = readView(link);
    assert.deepEqual(back.scenario, s, link);
    assert.equal(back.tab ?? 'H', tab);
    assert.deepEqual(back.hidden, hidden);
    assert.equal(writeView('', back), link);
  }
});
