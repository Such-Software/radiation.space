/**
 * The aluminum shell thicknesses of the Geant4 shielding table, g/cm²: what a page offers in its
 * wall menus without loading the 500 kB table itself, which only the model engine needs
 * (apps/shared/engine). data/shield_data.json stays the source: apps/shared/test/shield-grid.test.js
 * fails if this list and the table's ever differ.
 */
export const SHIELD_THICKNESSES = Object.freeze([0.3, 1, 3, 10, 30, 60, 100]);

/** Aluminum thickness in mm for an areal thickness in g/cm² (density 2.699 g/cm³), two digits. */
export const mmAl = (t) => ((t / 2.699) * 10).toPrecision(2);

/** A wall menu label: "10 g/cm² Al (37 mm)". */
export const shellLabel = (t) => `${t} g/cm² Al (${mmAl(t)} mm)`;
