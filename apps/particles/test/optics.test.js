import assert from 'node:assert/strict';
import test from 'node:test';
import table from '../data/silicon-optics.json' with { type: 'json' };
import { opticalRange, opticalSources, siliconOptics } from '../src/optics.js';

function close(value, expected, tol = 1e-12) {
  assert.ok(Math.abs(value - expected) <= tol, value + ' differs from ' + expected);
}
test('the two tables bracket the entire sweep with an explicit model switch', () => {
  assert.deepEqual(opticalRange, [0.1, 1000]);
  assert.ok(table.franta[0][0] <= 0.1 && table.franta.at(-1)[0] >= table.cxro[0][0]);
  assert.equal(table.cxro[0][0], 39.7431);
  assert.ok(table.cxro.at(-1)[0] >= 1000);
  for (const rows of [table.franta, table.cxro]) {
    for (const [i, [e, n, k]] of rows.entries()) {
      assert.ok(e > (rows[i - 1]?.[0] ?? 0) && n > 0 && k > 0);
      if (e < 0.1 || e > 1000 || (rows === table.franta && e >= table.cxro[0][0])) continue;
      const state = siliconOptics(e);
      close(state.n, n);
      close(state.k, k);
    }
  }
});
test('bare wafer conserves incident power at every energy including optically thick limits', () => {
  for (let j = 0; j <= 4000; j++) {
    const e = 10 ** (j / 1000 - 1);
    for (const d of [50, 300, 1000]) {
      const { absorbed, reflected, transmitted, surfaceReflectance } = siliconOptics(e, d);
      for (const x of [absorbed, reflected, transmitted]) assert.ok(x >= 0 && x <= 1);
      assert.ok(reflected >= surfaceReflectance);
      close(absorbed + reflected + transmitted, 1);
    }
  }
});
test('multiple reflection result matches an independent sum of internal passes', () => {
  for (const e of [0.1, 0.5, 1.1, 1.2, 2, 5, 100, 1000]) {
    const {
      thicknessUm,
      alphaPerUm,
      surfaceReflectance: r,
      reflected,
      absorbed,
      transmitted,
    } = siliconOptics(e);
    const p = Math.exp(-thicknessUm * alphaPerUm);
    let I = 1 - r,
      R = r,
      T = 0,
      A = 0;
    for (let i = 0; i < 100; i++) {
      A += I * (1 - p);
      I *= p;
      if (i % 2 === 0) T += I * (1 - r);
      else R += I * (1 - r);
      I *= r;
    }
    close(R, reflected);
    close(T, transmitted);
    close(A, absorbed);
  }
});
test('a nearly transparent wafer still reflects light and UV absorption occurs near the surface', () => {
  const ir = siliconOptics(0.5);
  assert.ok(ir.absorbed < 1e-6 && ir.reflected > 0.45 && ir.transmitted > 0.53);
  assert.ok(siliconOptics(1.2, 100).transmitted > siliconOptics(1.2, 300).transmitted);
  assert.ok(siliconOptics(2).transmitted < 1e-20);
  assert.ok(1 / siliconOptics(5).alphaPerUm < 0.01);
  assert.ok(siliconOptics(101).alphaPerUm > 8 * siliconOptics(99).alphaPerUm);
});
test('spot checks against independent visible and 1 keV references', () => {
  // Green 2008, 300 K, band-to-band extinction at 0.5876 µm.
  // https://refractiveindex.info/?shelf=main&book=Si&page=Green-2008
  // The models differ. These regression tolerances are not uncertainty bounds.
  const visible = siliconOptics(1.2398419843320025 / 0.5876);
  close(visible.n, 3.969, 0.005);
  close((visible.alphaPerUm * 1e4) / 4582.4, 1, 0.1);
  // NIST total attenuation includes scattering, CXRO uses photoabsorption.
  // https://physics.nist.gov/PhysRefData/XrayMassCoef/ElemTab/z14.html
  close((siliconOptics(1000).alphaPerUm * 1e4) / (1570 * 2.33), 1, 0.025);
});
test('unsupported energies and nonphysical thicknesses fail explicitly', () => {
  for (const e of [NaN, Infinity, 0, 0.0999, 1000.1, '2']) assert.throws(() => siliconOptics(e), RangeError);
  for (const d of [NaN, Infinity, -1, 0, '300']) assert.throws(() => siliconOptics(1, d), RangeError);
});
test('the sources name no address on the server that stopped answering', () => {
  for (const [label, url] of opticalSources) assert.notEqual(new URL(url).hostname, 'henke.lbl.gov', label);
  assert.equal(opticalSources.length, 4);
});
