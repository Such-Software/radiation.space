// Rebuild from the published tables with node tools/build-silicon-optics.mjs.
// For an offline rebuild pass paths to Franta-25C.yml and si.nff in that order.
// Do not silently substitute a revised table. Check its units, range and edge
// sampling before changing a hash or a numerical check.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { format, resolveConfig } from 'prettier';

const file = new URL('../apps/particles/data/silicon-optics.json', import.meta.url);
const frantaUrl =
  'https://raw.githubusercontent.com/polyanskiy/refractiveindex.info-database/main/database/data/main/Si/nk/Franta-25C.yml';
const cxroUrl = 'https://henke.lbl.gov/optical_constants/sf/si.nff';
function table(url, hash, path) {
  const bytes = path ? readFileSync(path) : execFileSync('curl', ['-fsSL', url]);
  if (createHash('sha256').update(bytes).digest('hex') !== hash)
    throw Error('Unexpected optical data at ' + url + '. Review the upstream revision before rebuilding.');
  return bytes
    .toString('utf8')
    .trim()
    .split(/\r?\n/)
    .filter((line) => /^\s*\d/.test(line))
    .map((line) => {
      const row = line.trim().split(/\s+/).map(Number);
      if (row.length !== 3 || !row.every(Number.isFinite)) throw Error('Malformed row in ' + url);
      return row;
    });
}
const optical = table(
  frantaUrl,
  'c3e042b71ffeff1d801c9cb16123bb07132cbb7abb762e2553b23fc4bf4cb16a',
  process.argv[2],
);
const xray = table(
  cxroUrl,
  '2bbd2aef0292aa392a61942b1c401171b5bc30bb77ab1cab9c08b6264048019a',
  process.argv[3],
);
// hc in eV µm, using exact SI definitions. Match the mass density in attenuation.js.
// https://physics.nist.gov/PhysRefData/XrayMassCoef/tab1.html
// https://physics.nist.gov/cgi-bin/Compositions/stand_alone.pl?ele=Si
// https://physics.nist.gov/cgi-bin/cuu/Value?re
const hc = (6.62607015e-34 * 299792458 * 1e6) / 1.602176634e-19;
const atomsPerUm3 = (2.33 * 6.02214076e23) / (28.085 * 1e12);
const classicalElectronRadiusUm = 2.8179403205e-9;
const switchEv = 39.7431;
const opticalRows = optical.map(([w, n, k]) => [hc / w, n, k]).reverse();
const start = opticalRows.findIndex(([e]) => e >= 0.1) - 1;
// Keep one guard point beyond each outer limit and a separate overlap at
// the join. Avoid interpolation across different physical models.
const franta = opticalRows.slice(start);
// CXRO uses n−iβ. We store positive extinction k=β with the n+iκ convention.
// https://henke.lbl.gov/optical_constants/intro.html
const cxro = xray
  .slice(
    xray.findIndex(([e]) => e === switchEv),
    xray.findIndex(([e]) => e >= 1000) + 1,
  )
  .map(([e, f1, f2]) => {
    const c = (atomsPerUm3 * classicalElectronRadiusUm * (hc / e) ** 2) / (2 * Math.PI);
    return [e, 1 - c * f1, c * f2];
  });
if (franta[0][0] > 0.1 || franta.at(-1)[0] < switchEv || cxro[0][0] !== switchEv || cxro.at(-1)[0] < 1000)
  throw Error('Incomplete silicon energy coverage');
for (const rows of [franta, cxro])
  for (const [i, [e, n, k]] of rows.entries()) {
    if (!(n > 0 && k > 0 && e > (rows[i - 1]?.[0] ?? 0)))
      throw Error('Invalid optical constants near ' + e + ' eV');
  }
const compact = (rows) => rows.map((row) => row.map((v) => Number(v.toPrecision(9))));
const data = {
  schema: 1,
  units: ['eV', 'n', 'k'],
  source: [frantaUrl, cxroUrl],
  hc,
  franta: compact(franta),
  cxro: compact(cxro),
};
writeFileSync(file, await format(JSON.stringify(data), { ...(await resolveConfig(file)), parser: 'json' }));
console.log('Silicon optics from Franta and CXRO', franta.length, cxro.length);
