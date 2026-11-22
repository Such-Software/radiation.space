/**
 * Dose lookups and the shelter's sector sum.
 *
 * Outside the shelter a person is behind the hull wall. Inside, the shelter is a ring of eight
 * equal sectors, each the hull wall plus the ship's structure on that side plus the water panels
 * stacked against it; the dose is the mean over the sectors of the dose behind each, the sector
 * method the 3D explorer uses for the ISS interior. Water counts as the same mass of aluminum,
 * which undersells it. Every number here is a lookup in the model's tables (data/mission.json).
 */
import { BUILD, gcrRate, stormTotal } from '../data.js';
import { setting } from '../settings.js';

export const SECTORS = 8;

/** Most panels a sector holds: no sector may pass the generator's cap. */
export function slotCapacity(wall, structure) {
  return Math.max(
    0,
    Math.min(BUILD.panelsPerSlot, Math.floor((BUILD.sectorCap - wall - structure) / BUILD.panel)),
  );
}

/** Shelter geometry for a hull wall: structure and capacity per sector. */
export function shelterFor(wall, structure = setting('structure')) {
  return structure.map((s) => ({ structure: s, cap: slotCapacity(wall, s) }));
}

/** Depth of each sector, g/cm², for panel counts `panels[k]`. */
export const sectorDepths = (wall, shelter, panels) =>
  shelter.map((sec, k) => wall + sec.structure + BUILD.panel * Math.min(sec.cap, panels[k] || 0));

/**
 * Where a person is: 'hab' (behind the hull) or 'shelter' (inside the ring), as a list of depths
 * whose doses are averaged.
 */
export function depthsAt(loc, wall, shelter, panels) {
  return loc === 'shelter' ? sectorDepths(wall, shelter, panels) : [wall];
}

/** Cosmic-ray dose rate, mSv/day, averaged over `depths`. Model. */
export function gcrAt(depths, phi, r) {
  let sum = 0;
  for (const d of depths) sum += gcrRate(phi, r, d);
  return sum / depths.length;
}

/** A storm's whole dose, mSv, averaged over `depths`. Model. */
export function stormAt(st, depths) {
  let sum = 0;
  for (const d of depths) sum += stormTotal(st.row || st, d);
  return sum / depths.length;
}

/**
 * Each sector's share of the shelter's dose from a storm (what the sector glow shows): the
 * thinnest wall dominates.
 */
export function sectorShares(st, depths) {
  const each = depths.map((d) => stormTotal(st.row || st, d));
  const sum = each.reduce((a, b) => a + b, 0) || 1;
  return each.map((x) => x / sum);
}

/**
 * Where to put `n` panels so the shelter's mean dose from `st` is lowest: one panel at a time to
 * the sector where it saves the most (the thinnest wall first). Used by Assist and the what-ifs.
 * @returns {number[]} panels per sector
 */
export function bestPanels(st, wall, shelter, n) {
  const panels = shelter.map(() => 0);
  for (let k = 0; k < n; k++) {
    let best = -1,
      gain = 0;
    shelter.forEach((sec, i) => {
      if (panels[i] >= sec.cap) return;
      const d = wall + sec.structure + BUILD.panel * panels[i];
      const g = stormTotal(st.row || st, d) - stormTotal(st.row || st, d + BUILD.panel);
      if (g > gain) ((gain = g), (best = i));
    });
    if (best < 0) break;
    panels[best]++;
  }
  return panels;
}

/**
 * Panels needed to bring every sector to `target` g/cm², or Infinity when a sector cannot get
 * there (NASA-STD-3001 Rev. C Table 4.8-4 guideline, aluminum equivalent counted by mass).
 */
export function panelsToReach(wall, shelter, target) {
  let n = 0;
  for (const sec of shelter) {
    const need = Math.max(0, Math.ceil((target - wall - sec.structure) / BUILD.panel));
    if (need > sec.cap) return Infinity;
    n += need;
  }
  return n;
}

/** Thinnest sector depth, g/cm². */
export const thinnest = (depths) => Math.min(...depths);
