// One color per radiation component, everywhere: the 3D layers, the probe, the spectrum explorer's
// chart and table swatches, and exported figures. The colors are the 3D view's population colors
// (apps/viz3d/src/layers.js) where a population exists there, and the spectrum explorer's dark
// palette where it does not. Dashes are a second cue, so identity never rests on color alone.
//
// Every color here is at least 3:1 against the card surface #0e1015 (the contrast that graphics
// need, WCAG 2.2 SC 1.4.11), and apps/shared/test/palette.test.js checks it. The site is dark only.

/** component id -> { color, dash } ; dash is 'solid' | 'dash' | 'dot' | 'dashdot' */
export const COMPONENTS = {
  gcr: { color: '#3987e5', dash: 'solid' },
  acr: { color: '#2fc4b2', dash: 'dash' },
  jovian: { color: '#e8b23a', dash: 'dash' },
  sep: { color: '#ff7a3d', dash: 'solid' },
  solar_n: { color: '#e9f3ff', dash: 'dot' },
  trapped: { color: '#1fbf86', dash: 'solid' },
  trapped_acr: { color: '#7fe3d4', dash: 'dash' },
  albedo: { color: '#d9a640', dash: 'solid' },
  secondary: { color: '#d55181', dash: 'solid' },
  moon: { color: '#d9a640', dash: 'dashdot' },
  moon_sep: { color: '#d9a640', dash: 'dot' },
  cxb: { color: '#2f9e44', dash: 'solid' },
  solar: { color: '#9085e9', dash: 'solid' },
  flare: { color: '#b39dff', dash: 'dash' },
  flare_hxr: { color: '#c9b8ff', dash: 'dashdot' },
  flare_lines: { color: '#e0d6ff', dash: 'dot' },
  solar_wind: { color: '#e66767', dash: 'solid' },
  geo_plasma: { color: '#e66767', dash: 'dash' },
};

/** The sum of the components: the site's ink, drawn thin. */
export const TOTAL = { color: '#f0efec', dash: 'solid' };

/** The 3D layer (apps/viz3d/src/layers.js ROWS id) that shows each component, where one does. */
export const LAYER_OF = {
  gcr: 'gcr_p',
  acr: 'acr',
  jovian: 'jov',
  sep: 'sep',
  solar_n: 'sn',
  trapped: 'tp',
  albedo: 'alb',
  flare: 'flare',
  solar_wind: 'sw',
};

/** Color of a component id ('total' included); a neutral tick color for an unknown id. */
export const colorOf = (id) => (id === 'total' ? TOTAL : COMPONENTS[id])?.color ?? '#b9b7b0';

/** Dash of a component id; 'solid' for an unknown id. */
export const dashOf = (id) => (id === 'total' ? TOTAL : COMPONENTS[id])?.dash ?? 'solid';

/**
 * NOAA scale levels 0 (below level 1) to 5, for Kp bars and level badges: green, then yellow,
 * amber, orange, red and violet for Minor to Extreme. Level 0 is quiet, not "good": these are
 * scale steps, read with their label (G1, S2, ...), never by color alone.
 */
export const LEVEL = ['#4caf7a', '#f2df4a', '#ffb340', '#ff8a33', '#f05252', '#b779ff'];

/** Color for a scale level (0 to 5, clamped). */
export const levelColor = (level) => LEVEL[Math.max(0, Math.min(5, Math.round(level) || 0))];
