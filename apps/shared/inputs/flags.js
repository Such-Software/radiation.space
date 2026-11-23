/**
 * The flags measured inputs can raise, as short codes with one text each, so the live job, the Now
 * card and Details print the same words. `refs` are keys of data/references.json; `about` says
 * which part of the inputs a flag belongs to.
 */
export const FLAGS = Object.freeze({
  protons_missing: {
    about: 'sep',
    text: 'No GOES proton measurement in the last 30 minutes, so whether a solar particle event is on is unknown.',
    refs: ['swpc_data'],
  },
  sep_isotropy: {
    about: 'sep',
    text: 'GOES looks in two directions from geostationary orbit; early in an event the flux is anisotropic, and four pi times the measured intensity approximates the omnidirectional intensity.',
    refs: [],
  },
  sep_background_partial: {
    about: 'sep',
    text: 'Less than half of the day before the event start was measured, so the quiet level subtracted from each channel is uncertain.',
    refs: [],
  },
  sep_no_background: {
    about: 'sep',
    text: 'No measurement from the day before the event start: no quiet level was subtracted, so the spectrum includes cosmic rays and instrument background.',
    refs: [],
  },
  sep_background_event: {
    about: 'sep',
    text: 'An earlier proton event was still on during the day before this one began, so the quiet level subtracted from each channel may be too high and the spectrum too low.',
    refs: ['swpc_sep_list'],
  },
  sep_ge500_limit: {
    about: 'sep',
    text: 'Protons above 500 MeV have not risen above twice their quiet level: they enter as an upper limit, so the highest energies, which dominate the dose behind thick walls, are not measured.',
    refs: [],
  },
  sep_ge500_absent: {
    about: 'sep',
    text: 'No measurement above 500 MeV: the spectrum above 100 MeV is an extrapolation.',
    refs: [],
  },
  sep_fallback: {
    about: 'sep',
    text: 'SEP spectrum interpolated, not fitted: the Band function did not match every channel within 0.7 to 1.4, so the measured points are joined, with an exponential tail above the highest.',
    refs: ['king_1974'],
  },
  sep_not_modeled: {
    about: 'sep',
    text: "A solar particle event is on, but too few channels rise above their quiet level to describe its spectrum; its protons are not in the model's dose.",
    refs: [],
  },
  kp_estimated: {
    about: 'kp',
    text: "Kp for the three-hour interval in progress is SWPC's running estimate (median of the last hour), not the planetary index, which is published after the interval ends.",
    refs: ['swpc_data'],
  },
  kp_default: {
    about: 'kp',
    text: 'No recent Kp measurement: Kp 2 assumed.',
    refs: [],
  },
  storm_cutoffs: {
    about: 'kp',
    text: "Strong geomagnetic storm (G3, Kp 7- or more): measured cutoffs fall further than the model's linear Kp shift, so solar particle dose on low and geostationary orbits is likely low.",
    refs: ['swpc_scales', 'kress_2010'],
  },
  phi_held: {
    about: 'phi',
    text: 'The modulation potential is the newest published monthly value, held past its month; near solar maximum it changes by tens of MV from month to month.',
    refs: ['usoskin_2017'],
  },
  // Raised by the dose now of the live job (services/ingest/physics.mjs), about a place or the whole.
  trapped_static: {
    about: 'dose',
    text: 'Trapped belt protons come from the static AP8 solar-minimum map, an assumed epoch; no measurement moves them.',
    refs: ['sawyer_vette_1976'],
  },
  electrons_static: {
    about: 'dose',
    text: 'Outer-belt electrons come from the static AE8 solar-minimum map; the GOES electron flux is recorded but does not rescale it yet.',
    refs: ['vette_1991'],
  },
  acr_uncertain: {
    about: 'dose',
    text: 'Near solar maximum the anomalous cosmic rays are suppressed a hundredfold or more, and the model scales them only to within a factor of 3.',
    refs: ['leske_2005'],
  },
  sep_unvalidated: {
    about: 'dose',
    text: 'No measurement yet checks the solar-particle dose behind these walls from a live GOES spectrum: its range is the steady range widened by the spectra the measured points allow.',
    refs: [],
  },
  sep_event_partial: {
    about: 'dose',
    text: 'The dose since the event began counts from the first run of the live job that saw the event, which came later than its start: the early part is missing.',
    refs: [],
  },
  sep_event_gap: {
    about: 'dose',
    text: 'For more than 15 minutes during this event the live job either did not run or could not fit a spectrum to the GOES channels; those minutes are not counted in the dose since the event began.',
    refs: [],
  },
});

/** Text of a flag code; throws on an unknown code, so a typo cannot reach a page. */
export function flagText(code) {
  const f = FLAGS[code];
  if (!f) throw new Error(`unknown input flag: ${code}`);
  return f.text;
}
