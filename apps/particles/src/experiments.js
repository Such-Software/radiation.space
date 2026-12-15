import { sources } from './catalog.js';
import { compton, photoelectric, pair, photonSources } from './photon.js';
import { orbit, fieldSource } from './field.js';
import { latticeSources } from './lattice.js';
export const experiments = {
  compton: 'Compton scattering',
  photo: 'Photoelectric effect',
  pair: 'Pair production',
  lattice: 'Silicon lattice',
  field: 'Magnetic deflection',
};
export const paths = {
  proton: 'wall&particle=proton',
  alpha: 'wall&particle=alpha',
  Fe56: 'wall&particle=Fe56',
  gamma: 'wall&particle=gamma',
  neutron: 'wall&track=323',
  beta_minus: 'wall&particle=gamma&track=2',
  beta_plus: 'wall&particle=gamma&track=3',
  muon: 'atmosphere&particle=alpha&track=1941',
  pion: 'atmosphere&track=3',
};
export const menus = {
  gamma: ['compton', 'pair', 'photo'],
  xray: ['photo', 'compton', 'pair'],
  alpha: ['lattice'],
};
export const models = {
  compton:
    'We calculate scattering from a free electron initially at rest. The photon loses energy to the electron. The angles follow energy and momentum conservation. KE means kinetic energy. We omit binding and initial electron motion.',
  photo:
    'A photon ejects a silicon K-shell electron. We subtract the binding energy and neglect recoil. The vacancy can relax by emitting an X-ray or an Auger electron. Outer shells can absorb lower energies.',
  pair: 'An isolated silicon-28 atom recoils as a photon creates an electron and a positron. Recoil raises the threshold slightly above twice the electron rest energy. The opening angle is illustrative. Total kinetic energy includes recoil.',
  lattice:
    'A silicon atom can leave its lattice site and settle between other atoms. We illustrate one possible displacement in a diamond cubic crystal. The other tracks illustrate a shower. We do not calculate defect yields, annealing or survival.',
  field:
    'We follow 36 cm of travel in vacuum at a fixed momentum of 100 MeV/c. The field is perpendicular to the screen. Crosses point inward and dots outward. We omit decays, energy loss and spin.',
};
export const refs = { compton: [0, 6], photo: [1, 2], pair: [3, 4, 5, 6] };

export function calculate(p, mode, params) {
  if (mode === 'field') return orbit(Number(p.charge.replace('−', '-')), params.field);
  if (!menus[p.id]?.includes(mode)) throw new RangeError('Unsupported particle for this experiment');
  switch (mode) {
    case 'compton':
      return compton(params.energy, params.angle);
    case 'photo':
      return photoelectric(params.energy);
    case 'pair':
      return pair(params.energy);
    case 'lattice':
      return null;
  }
}
export function references(p, mode) {
  const list =
    mode === 'field'
      ? [fieldSource]
      : mode === 'lattice'
        ? latticeSources
        : refs[mode].map((i) => photonSources[i]);
  return [
    ...new Map(
      [...p.source_refs.map((k) => sources[k]), ...list].map((r) => [
        r.url,
        { label: r.label ?? r.title, url: r.url },
      ]),
    ).values(),
  ];
}
