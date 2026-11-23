/**
 * How measurements become model inputs: every rule in one place.
 *
 * Two kinds of number live here. RULES are taken from a source, cited with it. CONVENTIONS are
 * our own choices, each said in words; nothing else in apps/shared/inputs/ holds a threshold,
 * a window or a bound of its own. The live job publishes CONVENTIONS with its derived inputs so
 * a reader can see them, and a change here changes the model revision.
 */

/** Rules taken from a source. */
export const RULES = Object.freeze({
  /**
   * A solar proton event is on from the first of three consecutive 5-minute points with >=10 MeV
   * protons at or above 10 pfu until the last point at or above 10 pfu: NOAA's definition
   * [ref:swpc_sep_list].
   */
  sepEvent: Object.freeze({ channel: 'ge10', pfu: 10, points: 3 }),
  /**
   * NOAA G3 (strong) and above [ref:swpc_scales]: Kp 7- or more, 20/3, where apps/shared/swpc-scales.js
   * starts G3 (the scale's levels start on the minus third). In such storms measured cutoffs fall
   * further than the model's linear Kp shift [ref:kress_2010].
   */
  stormKp: 20 / 3,
});

/** Our own choices, each with its reason. */
export const CONVENTIONS = Object.freeze({
  /**
   * A Band fit is accepted when every fitted channel lies within 0.7 to 1.4 of its observation.
   * Our choice: the agreement data/models.json (`sep`) states for the reference Band fits of the
   * presets against GOES, which this site measured itself (site/wiki/validation.md); neither
   * paper behind those fits [ref:tylka_dietrich_2009] [ref:hu_semones_2022] states this band.
   */
  sepAccept: Object.freeze([0.7, 1.4]),
  /**
   * Hours before the event start over which each channel's quiet level is taken (its median):
   * galactic cosmic rays and instrument background, which the model already carries separately.
   * A day spans every local time of the spacecraft; a replay needs only the onset day and the
   * day before.
   */
  sepBackgroundHours: 24,
  /**
   * How far back the live job looks in its own record for the start of an event in progress (and
   * the day before it). Proton events last from hours to several days; two weeks covers a run of
   * them, and keeps the read of the archive bounded.
   */
  sepLookbackDays: 14,
  /** Below this fraction of the expected 5-minute points the background is flagged as partial. */
  sepBackgroundMinCoverage: 0.5,
  /**
   * A channel is a point when its rise above background is at least the background itself
   * (I - B >= B); otherwise it is an upper limit at I. No other threshold.
   */
  sepPointIfAbove: 1,
  /**
   * Channels fitted, with their threshold energies in MeV. >=1 MeV is left out: at geostationary
   * orbit it mixes energetic storm particles and magnetospheric ions, and the model's SEP spectrum
   * starts at 1 MeV, so it would pull the fit for no dose behind any wall.
   */
  sepFitChannels: Object.freeze([
    ['ge5', 5],
    ['ge10', 10],
    ['ge30', 30],
    ['ge50', 50],
    ['ge60', 60],
    ['ge100', 100],
    ['ge500', 500],
  ]),
  /** A Band function has four parameters, so it is fitted to four points or more; fewer: the table. */
  sepFitMinPoints: 4,
  /**
   * Bounds of the Band fit: J0 in cm^-2 s^-1, R0 in GV. They span the components of the reference
   * events of model/src/sep.js (g1 0 to 3.2, g2 - g1 0.6 to 8.8, R0 0.08 to 3.7 GV) with room on
   * each side. g1 stays at or above 0: below it the integral intensity would rise with energy
   * near the model's 1 MeV floor.
   */
  sepFitBounds: Object.freeze({
    J0: Object.freeze([1e-3, 1e15]),
    g1: Object.freeze([0, 6]),
    dg: Object.freeze([0.05, 15]),
    R0: Object.freeze([1e-3, 10]),
  }),
  /** Starting points of the fit, every pair tried: 3 values of g1 by 4 of R0 (GV). */
  sepFitStarts: Object.freeze({ g1: Object.freeze([0, 1, 2]), R0: Object.freeze([0.03, 0.1, 0.3, 1]) }),
  /**
   * Proton points further apart than this are not consecutive for the event trigger, and the
   * newest point older than this at the moment asked about leaves the SEP unknown (the protons
   * feed is stale after 30 minutes, services/ingest/feeds.mjs).
   */
  eventGapMaxMin: 15,
  protonsMaxAgeMin: 30,
  /** Minutes of SWPC's 1-minute estimated Kp whose median stands for the open 3-hour interval. */
  kpEstimateMedianMin: 60,
  /** A 3-hour Kp older than this (from the start of its interval) is not used: the feed's staleMin. */
  kpMaxAgeMin: 7 * 60,
  /** Kp when no measured value is usable: the value the site used before it had measurements. */
  kpDefault: 2,
  /**
   * Trapped-belt epoch: AP8/AE8 solar minimum, not measured. In low Earth orbit AP8 MIN gives the
   * higher trapped-proton flux, so for the ISS the assumption errs high.
   */
  beltEpoch: 'min',
  /**
   * Significant digits of a dose-now range, rounded outward so the range never narrows. Two
   * digits, as the page prints; one decimal place would turn 0.19 into 0.1, a factor of two.
   */
  doseRangeDigits: 2,
});
