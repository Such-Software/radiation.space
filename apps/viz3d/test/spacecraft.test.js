/**
 * Deep-space probes and the Moon: the interpolated table against JPL Horizons, and the regions
 * against the measured boundary crossings.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { PROBES, PROBE_BY_KEY, probeState, region, AU_PER_LIGHT_DAY } from '../src/spacecraft.js';
import { helio, moonGeo, AU_KM } from '../src/astro.js';

const J2000 = Date.UTC(2000, 0, 1, 12);

test('interpolation reproduces every tabulated state', () => {
  for (const p of PROBES)
    for (const i of [0, 1, (p.t.length / 2) | 0, p.t.length - 2]) {
      const s = probeState(p, J2000 + p.t[i] * 86400e3);
      for (let k = 0; k < 3; k++) {
        assert.ok(Math.abs(s.pos[k] - p.s[6 * i + k]) < 1e-9, `${p.key} sample ${i}`);
        assert.ok(Math.abs(s.vel[k] - p.s[6 * i + 3 + k]) < 1e-7, `${p.key} sample ${i} velocity`);
      }
    }
});

test('between samples it matches direct Horizons states (Jupiter and Neptune flybys)', () => {
  // Horizons, center 500@10, ecliptic J2000, AU, queried 2026-11-18 at these exact times
  const ref = [
    ['voyager1', '1979-03-05T12:05Z', [-3.221929005602679, 4.19642915693998, 0.05481205396996268]],
    ['voyager1', '1979-03-05T18:00Z', [-3.227061337579114, 4.196343197703531, 0.05503772832763786]],
    ['voyager2', '1989-08-25T04:00Z', [6.000488552605747, -29.60800291150264, 0.4715948279265452]],
  ];
  for (const [k, t, r] of ref) {
    const s = probeState(PROBE_BY_KEY[k], Date.parse(t));
    const d = Math.hypot(...s.pos.map((x, i) => x - r[i])) * AU_KM;
    assert.ok(d < 100, `${k} at ${t}: ${d.toFixed(0)} km from Horizons`);
  }
});

test('Voyager 1 is one light-day from Earth on 2026-11-18 near 10:17 UTC', () => {
  const lt = (ms) => {
    const v = probeState(PROBE_BY_KEY.voyager1, ms).pos,
      e = helio('earth', ms);
    return Math.hypot(v[0] - e[0], v[1] - e[1], v[2] - e[2]) / AU_PER_LIGHT_DAY;
  };
  assert.ok(lt(Date.UTC(2026, 10, 18, 9, 0)) < 1);
  assert.ok(lt(Date.UTC(2026, 10, 18, 11, 30)) > 1);
});

test('before launch there is no position', () => {
  assert.equal(probeState(PROBE_BY_KEY.newhorizons, Date.UTC(2005, 0, 1)), null);
});

test('the Voyagers take their region from the measured crossings', () => {
  const v1 = PROBE_BY_KEY.voyager1,
    v2 = PROBE_BY_KEY.voyager2;
  assert.equal(region(v1, Date.UTC(2004, 0, 1), 90).key, 'inner');
  assert.equal(region(v1, Date.UTC(2010, 0, 1), 110).key, 'heliosheath');
  assert.equal(region(v1, Date.UTC(2013, 0, 1), 123).key, 'interstellar');
  assert.equal(region(v2, Date.UTC(2018, 0, 1), 118).key, 'heliosheath');
  assert.equal(region(v2, Date.UTC(2019, 0, 1), 120).key, 'interstellar');
  const p10 = PROBE_BY_KEY.pioneer10;
  assert.equal(region(p10, Date.UTC(2026, 0, 1), 135).measured, false);
});

test('the Moon is within 1000 km of Horizons', () => {
  // Horizons 301 from 500@399, ecliptic J2000, km
  const ref = [
    ['2026-11-18T12:00Z', [361873.3, -152172.7, 7460.8]],
    ['2000-01-01T12:00Z', [-291608.4, -274979.7, 36271.2]],
    ['2040-06-01T00:00Z', [307256.2, -204845.4, -33890.7]],
  ];
  for (const [t, r] of ref) {
    const m = moonGeo(Date.parse(t)).map((x) => x * AU_KM);
    const d = Math.hypot(...m.map((x, i) => x - r[i]));
    assert.ok(d < 1000, `Moon at ${t}: ${d.toFixed(0)} km`);
  }
});
