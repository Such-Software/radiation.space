/** Readouts use the planned cruise only. No unrevealed storm enters the comparison. */
import { CAREER_MSV, TRANSIT_NAMES } from '../data.js';
import { estimate } from '../sim/plan.js';
import { stormAt } from '../sim/dose.js';
import { show } from '../show.js';
import { term } from '../../../shared/terms/term.js';

export const cruiseDose = (plan) => estimate(plan, { stormsToo: false }).gcr;

export function comparison(plan, previous, dose) {
  if (!previous) return null;
  let row, label;
  if (previous.mode !== plan.mode || previous.winId !== plan.winId) {
    row = 'window';
    label = `${previous.winId} → ${plan.winId}`;
  } else if (previous.tr !== plan.tr) {
    row = 'transit';
    const days = plan.days - previous.days;
    label = `${TRANSIT_NAMES[previous.tr]} → ${TRANSIT_NAMES[plan.tr]}`;
    if (days) label += ` · ${Math.abs(days)} ${days > 0 ? 'more' : 'fewer'} days`;
  } else if (previous.wall !== plan.wall) {
    row = 'wall';
    label = `${previous.wall} → ${plan.wall} ${term('gcm2', 'g/cm²')}`;
  } else return null;
  const delta = dose - cruiseDose(previous);
  const diff =
    Math.abs(delta) < 0.01
      ? 'about the same dose'
      : `${show(Math.abs(delta), 'mSv', 'model')} ${delta > 0 ? 'more' : 'less'} from cosmic rays`;
  return { row, text: `<strong>${label}</strong> · ${diff}.` };
}

/** Equal scales for every wall so the rise for the heaviest hull is visible. */
export function wallNote(walls, chosen) {
  const best = walls.reduce((a, b) => (a.dose <= b.dose ? a : b));
  const heavy = walls.at(-1);
  if (heavy.dose > best.dose && chosen === heavy.wall) {
    return `<strong>More metal, more dose?</strong> Nuclear reactions in aluminum release neutrons and fragments. The modeled dose exceeds the ${best.wall} ${term('gcm2', 'g/cm²')} option.`;
  }
  if (chosen === best.wall)
    return '<strong>Lowest cosmic-ray dose on this route.</strong> Try the heaviest hull. What happens to the blue bar?';
  return 'The blue bars compare cosmic-ray dose for the same trip. Areal density is the mass of shielding per square centimeter.';
}

/** The same person and color breakdown as the HUD. Storm comparison fixes today's layout. */
export function flightNotes(run, location) {
  const crew = run.crewDose();
  const name = crew.mSv === 0 ? 'Crew dose so far' : `Highest dose · ${run.persons[crew.who].name}`;
  const active = run.active().filter(({ st }) => run.t >= st.onsetMs);
  const gcr = show(crew.gcr, 'mSv', 'model');
  const storm = show(crew.storm, 'mSv', 'model');
  let detail;
  if (active.length) {
    const behind = (loc) => active.reduce((sum, { st }) => sum + stormAt(st, run.depths(loc)), 0);
    const outside = behind('hab');
    const inside = behind('shelter');
    const placed = run.panels.reduce((a, b) => a + b, 0);
    detail = `<strong>Water panels placed · ${placed}</strong> <br>For the whole storm with this setup, the model gives ${show(outside, 'mSv', 'model')} in the cabin and ${show(inside, 'mSv', 'model')} inside the ring. Amber sections let in the most protons.`;
  } else {
    detail = `<strong>You’re in the ${location === 'shelter' ? 'shelter' : 'cabin'}.</strong> The daily rate follows you. The ring numbers are grams of shielding per square centimeter. Solar storms can send bursts of energetic protons.`;
  }
  return `<strong>${name}</strong><div class="flight-key"><span>Cosmic rays</span>${gcr}<span>Storm protons</span>${storm}</div><p>The tick marks the career limit of ${show(CAREER_MSV, 'mSv', '[ref:nasa_std_3001]')}.</p><p>${detail}</p>`;
}
