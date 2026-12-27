/** Shared loaders for the model tests. */
import fs from 'node:fs';

const read = (rel) => JSON.parse(fs.readFileSync(new URL(rel, import.meta.url), 'utf8'));

export const ORBITS = read('../../data/orbit_data.json');
export const SHIELD = read('../../data/shield_data.json');
export const MOON = read('../../data/moon_data.json');
export const PHI = read('../../data/phi_monthly.json');
export const orbit = (key) => ORBITS.orbits.find((o) => o.key === key);
export const fixture = (name) => read(`./fixtures/${name}`);
