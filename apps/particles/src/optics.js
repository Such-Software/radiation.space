// The full offline table is reproducible with tools/build-silicon-optics.mjs.
// Franta is float-zone crystalline silicon at 25 °C. CXRO uses elemental
// scattering factors for clean silicon and includes fine sampling at the L edge.
import table from '../data/silicon-optics.json' with { type: 'json' };

export const opticalSources = [
  [
    'Franta · crystalline silicon at 25 °C',
    'https://refractiveindex.info/?shelf=main&book=Si&page=Franta-25C',
  ],
  ['Henke, Gullikson and Davis 1993 · X-ray scattering factors', 'https://doi.org/10.1006/adnd.1993.1013'],
  [
    'CXRO · scattering factor tables, archived copy',
    'https://web.archive.org/web/20241229012044/https://henke.lbl.gov/optical_constants/asf.html',
  ],
  [
    'Wafer transmission · multiple reflections',
    'https://s3.cern.ch/inspire-prod-files-1/13144807a5c7538287ab210ab6c230d5#page=45',
  ],
];
export const opticalRange = Object.freeze([0.1, 1000]);

// Piecewise linear in energy, no interpolation across the switch near 40 eV.
// These are separate fits. The small step at the join is not a silicon edge.
function opticalConstants(energyEv) {
  const rows = energyEv < table.cxro[0][0] ? table.franta : table.cxro;
  let lo = 0,
    hi = rows.length - 1;
  while (hi - lo > 1) {
    const m = (hi + lo) >> 1;
    if (rows[m][0] > energyEv) hi = m;
    else lo = m;
  }
  const [e0, n0, k0] = rows[lo],
    [e1, n1, k1] = rows[hi];
  const t = (energyEv - e0) / (e1 - e0);
  return [n0 + t * (n1 - n0), k0 + t * (k1 - k0)];
}

// Bare, plane-parallel, freestanding wafer at normal incidence. Phase-averaged
// intensities are appropriate for a thick wafer or unresolved fringes. Ignore
// oxide, roughness, diffraction and incoherent X-ray scattering. Absorption
// means the primary photon disappears, not that all its energy stays here.
export function siliconOptics(energyEv, thicknessUm = 300) {
  if (!Number.isFinite(energyEv) || energyEv < opticalRange[0] || energyEv > opticalRange[1])
    throw new RangeError('Photon energy must be between 0.1 and 1000 eV.');
  if (!Number.isFinite(thicknessUm) || thicknessUm <= 0)
    throw new RangeError('Wafer thickness must be finite and positive in µm.');
  const [n, k] = opticalConstants(energyEv);
  const wavelengthUm = table.hc / energyEv;
  const alphaPerUm = (4 * Math.PI * k) / wavelengthUm;
  const opticalDepth = alphaPerUm * thicknessUm;
  const r = ((n - 1) ** 2 + k * k) / ((n + 1) ** 2 + k * k);
  const p = Math.exp(-opticalDepth);
  // Sum the internal passes. Every round trip retains (rp)² of its intensity.
  const transmitted = ((1 - r) ** 2 * p) / (1 - (r * p) ** 2);
  const reflected = r * (1 + p * transmitted);
  // Avoid cancellation for weak absorption in the near infrared.
  const absorbed = ((1 - r) * -Math.expm1(-opticalDepth)) / (1 - r * p);
  return {
    energyEv,
    thicknessUm,
    wavelengthUm,
    n,
    k,
    alphaPerUm,
    surfaceReflectance: r,
    reflected,
    absorbed,
    transmitted,
  };
}
