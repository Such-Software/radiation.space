// DDEP, Table de Radionucléides, sections 2.1 and 4. Most intense alpha
// line per parent. Recoil is the transition energy minus emitted kinetic
// energy. Energies in keV, intensity per 100 parent disintegrations.
function line(id, transition, kinetic, excitation, intensity) {
  return {
    kinetic,
    recoil: Number((transition - kinetic).toFixed(2)),
    excitation,
    intensity,
    source: 'https://www.lnhb.fr/nuclides/' + id + '_tables.pdf',
  };
}

export const alphaLines = {
  'Am-241': line('Am-241', 5578.28, 5485.56, 59.54, 84.45),
  'Th-232': line('Th-232', 4081.6, 4011.2, 0, 78.9),
  'Po-210': line('Po-210', 5407.45, 5304.33, 0, 99.99876),
  'Cf-252': line('Cf-252', 6216.8, 6118.1, 0, 81.7),
};
