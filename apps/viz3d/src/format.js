/**
 * Text formatting for the 3D explorer's interface: dates, durations, distances, magnifications
 * and live readings. Pure functions, no DOM.
 */
import { AU_KM } from './astro.js';

/** A UTC calendar date: "Nov 22, 2026". */
export const fmtDay = (ms) =>
  new Date(ms).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });

/** A one-way light time given in days: "24 h 00 min 50 s", or "8 min 19 s" under an hour. */
export function lightTime(days) {
  const s = Math.round(days * 86400),
    h = Math.floor(s / 3600),
    m = Math.floor((s % 3600) / 60);
  return h
    ? `${h} h ${String(m).padStart(2, '0')} min ${String(s % 60).padStart(2, '0')} s`
    : `${m} min ${String(s % 60).padStart(2, '0')} s`;
}

/** Seconds as "[d ]hh:mm": event clocks. Negative durations read as zero. */
export const hms = (s) => {
  s = Math.max(0, s);
  const d = Math.floor(s / 86400),
    h = Math.floor((s % 86400) / 3600),
    m = Math.floor((s % 3600) / 60);
  return (d ? d + 'd ' : '') + String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0');
};

/** A camera distance in AU as AU, Earth radii or km, whichever reads best. */
export const distTxt = (d) =>
  d > 0.05
    ? d.toFixed(d < 1 ? 2 : 1) + ' AU'
    : (d * AU_KM) / 6371.2 < 2000
      ? ((d * AU_KM) / 6371.2).toFixed(1) + ' Earth radii'
      : (d * AU_KM).toExponential(2) + ' km';

/** 24440 -> "24,000"; 130 -> "130": magnifications are rounded to two significant figures. */
export const fmtMag = (m) => (m < 100 ? Math.round(m) : +m.toPrecision(2)).toLocaleString('en-US');

/** A live flux reading with two or three significant figures; a dash when missing. */
export const fmtFlux = (x) =>
  x == null ? '–' : x >= 100 ? x.toFixed(0) : x >= 1 ? x.toFixed(1) : x.toPrecision(2);
/** A signed reading ("+0.2"); a dash when missing. */
export const signed = (x, d = 1) => (x == null ? '–' : (x > 0 ? '+' : '') + x.toFixed(d));
/** The "HH:MM UTC" of an ISO time; a dash when missing. */
export const hhmm = (iso) => (iso ? iso.slice(11, 16) + ' UTC' : '–');
