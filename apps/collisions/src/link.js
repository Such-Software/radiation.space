// The address of a view: where the replay stands (`at`, the slider's own value), which particles
// are highlighted (`show`) and whether the shower is stretched sideways (`wide=0` when it is not).
// Values that do not parse are ignored, so a damaged link opens the default view.
export const families = {
  protons: 'Protons',
  neutrons: 'Neutrons',
  electrons: 'Electrons',
  positrons: 'Positrons',
  photons: 'Photons',
  alphas: 'Alpha particles',
  neutrinos: 'Neutrinos',
  muons: 'Muons',
  kaons: 'Kaons',
  pions: 'Pions',
  ions: 'Ions',
  trace: 'trace',
};
export const steps = 10000;

export function readLink(params) {
  const at = params.get('at');
  const show = params.get('show');
  return {
    at: /^\d{1,5}$/.test(at ?? '') && Number(at) <= steps ? Number(at) : null,
    show: Object.hasOwn(families, show ?? '') ? families[show] : null,
    wide: params.get('wide') !== '0',
  };
}

/** Write the view into `params`; a default leaves no key behind. */
export function writeLink(params, { at = null, show = null, wide = true }) {
  const put = (key, value) => (value === null ? params.delete(key) : params.set(key, String(value)));
  put('at', at === null ? null : Math.max(0, Math.min(steps, Math.round(at))));
  put('show', Object.keys(families).find((key) => families[key] === show) ?? null);
  put('wide', wide ? null : 0);
  return params;
}
