// Keep the Hall's species colors. Combine all nuclei for the fragment filter.
import { family, colors } from '../../collisions/src/tracks.js';
const element =
  ' Hydrogen Helium Lithium Beryllium Boron Carbon Nitrogen Oxygen Fluorine Neon Sodium Magnesium Aluminum Silicon Phosphorus Sulfur Chlorine Argon Potassium Calcium Scandium Titanium Vanadium Chromium Manganese Iron Cobalt Nickel'.split(
    ' ',
  );
const names = {
  proton: 'Proton',
  neutron: 'Neutron',
  gamma: 'Photon',
  'pi+': 'Positive pion',
  'pi-': 'Negative pion',
  pi0: 'Neutral pion',
  deuteron: 'Deuteron',
  triton: 'Triton',
  alpha: 'Alpha particle',
};
export function describe(p, index) {
  const group = p.a >= 2 ? 'Fragments' : family(p.species);
  const color = group === 'Fragments' ? colors.Ions : colors[group];
  const name =
    names[p.species] ||
    (element[p.z] || p.species.split('[')[0]) + '-' + p.a + (p.species.includes('[') ? '*' : '');
  return { ...p, index, group, color, name };
}
export const number = (x) => String(+x.toPrecision(3));
/** A speed as a share of the speed of light. */
export const speed = (beta) => (beta ? number(100 * beta) + '% of light speed' : 'at rest');
export const energy = (k) => (k >= 1000 ? number(k / 1000) + ' GeV' : number(k) + ' MeV');
export const degrees = (p) => (p.angle === null ? 'at rest' : number(p.angle) + '°');
export const beamName = (run) => run.projectile.replace(/(\d+)/, '-$1');
export const runKey = (r) => r.projectile + '-' + r.gevPerN;
export const impact = 0.28;
