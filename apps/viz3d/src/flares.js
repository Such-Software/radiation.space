/**
 * The flare of each reference SEP event, as NOAA recorded it (data/sep_event_flares.json, sources
 * per field there), and how the 3D view draws it. The model's flare takes one of a few GOES
 * classes and a longitude west of the central meridian; a flare drawn as the event's own uses the
 * nearest class and the recorded longitude. Anything else is an illustrative flare and is labeled
 * so wherever it appears (live-ux 7.5). Pure, no DOM.
 */
import FLARES_DATA from '../../../data/sep_event_flares.json' with { type: 'json' };
import { FLARES } from './state/registry.js';

/** GOES class to peak flux in W m⁻² (A1 = 1e-8 up to X1 = 1e-4). */
export function classFlux(c) {
  const m = /^([ABCMX])(\d+(?:\.\d+)?)$/.exec(String(c || ''));
  if (!m) return NaN;
  return 10 ** ('ABCMX'.indexOf(m[1]) - 8) * +m[2];
}

/** The recorded flare of an event key, or null: { class, site, lon, lat, peak, ms }. */
export function eventFlare(key) {
  const f = FLARES_DATA.events[key];
  if (!f) return null;
  return {
    class: f.class,
    site: f.site,
    lon: f.lon_deg,
    lat: f.lat_deg,
    peak: f.peak,
    ms: Date.parse(f.peak),
  };
}

/** The model's class nearest a GOES class, in log flux; null without a class. */
export function nearestClass(c) {
  const x = classFlux(c);
  if (!(x > 0)) return null;
  let best = null;
  for (const k of FLARES)
    if (!best || Math.abs(Math.log10(classFlux(k) / x)) < Math.abs(Math.log10(classFlux(best) / x))) best = k;
  return best;
}

/**
 * The model's flare settings that draw an event's own flare, { flare, west }; for an event
 * without a recorded class (before GOES) the class is `fallback`.
 */
export function drawnFlare(key, fallback = 'X17') {
  const f = eventFlare(key);
  if (!f) return null;
  return { flare: nearestClass(f.class) || fallback, west: f.lon };
}

/** A longitude west of the central meridian as a site: 60 -> "W60", -8 -> "E8", 0 -> "W0". */
export const siteText = (west) => (west >= 0 ? 'W' : 'E') + Math.abs(Math.round(west));

/**
 * How a simulated event's flare is labeled: `recorded` when the drawn flare is the event's own
 * (nearest class, recorded longitude), else illustrative. `own` is the recorded flare, or null.
 */
export function flareStatus({ key, flare, west }) {
  const f = eventFlare(key);
  const own = f && f.class ? nearestClass(f.class) : null;
  const recorded = !!f && Math.round(west) === f.lon && (own ? flare === own : false);
  return { recorded, own: f, text: `${flare} at ${siteText(west)}` };
}

/** "28 Oct 2003" from an event label such as "GLE65 28 Oct 2003 (Halloween)"; "Aug 1972" without a day. */
export function eventDate(label) {
  const m = /(\d{1,2} )?(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d{4}/.exec(label || '');
  return m ? m[0] : label;
}

/** An event's name with its date first: "29 Sep 1989 storm (GLE 42)", "Aug 1972 storm". */
export function eventName(label) {
  const gle = /GLE ?(\d+)/.exec(label || '');
  return `${eventDate(label)} storm${gle ? ` (GLE ${gle[1]})` : ''}`;
}
