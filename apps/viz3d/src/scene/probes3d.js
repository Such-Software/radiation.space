/**
 * Deep-space probes in the 3D view, data part: where the Moon and each probe are, and what the
 * probe panel says about them. Pure functions of time, no three.js and no DOM, so node tests load
 * them. The drawn tracks, markers and boundary rings stay with the scene.
 */
import { helio, moonGeo, AU_KM } from '../astro.js';
import { PROBE_BY_KEY, probeState, region, AU_PER_LIGHT_DAY } from '../spacecraft.js';
import { esc } from '../ui.js';
import { fmtDay, lightTime } from '../format.js';

/** The Moon's heliocentric position (AU, J2000 ecliptic). */
export const moonPos = (ms) => {
  const e = helio('earth', ms),
    m = moonGeo(ms);
  return [e[0] + m[0], e[1] + m[1], e[2] + m[2]];
};
/** Position of a probe, or null before launch. */
export const probePos = (key, ms) => {
  const s = probeState(PROBE_BY_KEY[key], ms);
  return s ? s.pos : null;
};
export const REGION_TXT = {
  inner: 'inside the termination shock (supersonic solar wind)',
  heliosheath: 'heliosheath (slowed solar wind, beyond the termination shock)',
  interstellar: 'interstellar space, beyond the heliopause',
};
/** What the probe panel shows for the Moon and the probes. */
export function locate(key, ms) {
  if (key === 'moon') {
    return {
      name: 'the Moon',
      pos: moonPos(ms),
      note: "Free space at the Moon. The Moon itself is not modeled yet: it blocks half the sky, adds albedo neutrons and protons from its surface, and spends about six days a month inside Earth's magnetotail.",
    };
  }
  const p = PROBE_BY_KEY[key];
  if (!p) return null;
  const S = probeState(p, ms);
  if (!S)
    return { name: p.name, pos: helio('earth', ms), note: `${p.name} launches on ${fmtDay(p.startMs)}.` };
  return {
    name: p.name,
    pos: S.pos,
    note: `Position: JPL Horizons trajectory${S.extrapolated ? ', continued in a straight line after its 2050 end' : ''}. Dose: free space at this distance, from the heliospheric models; the probe's own shielding is not included.`,
    live: (st) => {
      const s = probeState(p, st.ms);
      if (!s) return '';
      const e = helio('earth', st.ms),
        r = Math.hypot(...s.pos),
        dE = Math.hypot(s.pos[0] - e[0], s.pos[1] - e[1], s.pos[2] - e[2]),
        v = (Math.hypot(...s.vel) * AU_KM) / 86400,
        reg = region(p, st.ms, r);
      const since = reg.since
        ? ` since ${fmtDay(reg.since.ms)}, crossed at ${reg.since.r_AU} AU (measured)`
        : reg.measured
          ? ''
          : ' (model boundaries; not measured in this direction)';
      const xs = p.crossings
        .map(
          (c) =>
            `${c.kind === 'heliopause' ? 'Heliopause' : 'Termination shock'} ${fmtDay(c.ms)}, ${c.r_AU} AU`,
        )
        .join(' · ');
      return (
        `<div class="pl-h"><span class="dot" style="background:${p.color}"></span><b>${esc(p.name)}</b>` +
        (st.playing && st.rate >= 86400
          ? `<button class="btn sm" data-act="now" data-tip="Stop cruising and return to the present, live">Back to now</button></div>`
          : `<button class="btn sm" data-act="cruise" data-tip="Watch it move: the clock runs at one day per second">Cruise</button></div>`) +
        `<table>` +
        `<tr><th>From the Sun</th><td><b>${r.toFixed(3)}</b> AU</td></tr>` +
        `<tr><th>From Earth</th><td><b>${dE.toFixed(3)}</b> AU</td></tr>` +
        `<tr><th>Light time from Earth</th><td><b>${lightTime(dE / AU_PER_LIGHT_DAY)}</b>${dE >= AU_PER_LIGHT_DAY ? ' · past one light-day' : ''}</td></tr>` +
        `<tr><th>Speed from the Sun</th><td><b>${v.toFixed(2)}</b> km/s · ${(Math.hypot(...s.vel) * 365.25).toFixed(2)} AU/yr</td></tr>` +
        `<tr><th>Region</th><td>${REGION_TXT[reg.key]}${since}</td></tr>` +
        `</table>` +
        (xs ? `<div class="m">${xs}</div>` : '') +
        `<div class="m">Launched ${fmtDay(p.startMs)}${p.flybys.length ? ' · flybys: ' + p.flybys.map((f) => f.body[0].toUpperCase() + f.body.slice(1) + ' ' + f.date.slice(0, 4)).join(', ') : ''}</div>`
      );
    },
  };
}
