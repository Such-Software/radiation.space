// The readout of a static storm page: point at, touch or arrow along the charts to read one hour.
// The page works without it (tools/lib/pages.mjs draws the charts and the daily table).
import { kpText } from '../../apps/shared/kp.js';
import { xrayClass } from '../../apps/shared/swpc-scales.js';
const box = document.getElementById('storm');
const data = JSON.parse(document.getElementById('storm-data').textContent);
const plots = [...box.querySelectorAll('.plot')];
const cursors = plots.map((plot) => {
  const line = document.createElement('i');
  line.className = 'cursor';
  line.hidden = true;
  plot.append(line);
  return line;
});
const say = {
  xrays_long: xrayClass,
  protons_ge10: (v) => Number(v.toPrecision(3)).toLocaleString('en-US') + ' pfu',
  wind_speed: (v) => Math.round(v) + ' km/s',
  kp: kpText,
};
const clock = document.createElement('p');
clock.className = 'clock';
clock.setAttribute('role', 'status');
const HINT = 'Point at a chart to read one hour.';
clock.textContent = HINT;
box.prepend(clock);
box.tabIndex = 0;
box.setAttribute('role', 'group');
box.setAttribute('aria-label', 'Storm record. Use the left and right arrow keys to read one hour.');
let hour = null;
function read(h) {
  hour = h === null ? null : Math.max(0, Math.min(data.hours - 1, h));
  for (const line of cursors) {
    line.hidden = hour === null;
    if (hour !== null) line.style.left = (100 * (hour + 0.5)) / data.hours + '%';
  }
  for (const out of box.querySelectorAll('output')) {
    const id = out.dataset.series;
    const v = hour === null ? undefined : data[id][id === 'kp' ? Math.floor(hour / 3) : hour];
    out.textContent = v === undefined ? '' : v === null ? 'no data' : say[id](v);
  }
  clock.textContent =
    hour === null
      ? HINT
      : new Date(Date.parse(data.t0) + hour * 3600e3).toLocaleString('en-GB', {
          timeZone: 'UTC',
          month: 'long',
          day: 'numeric',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
          hourCycle: 'h23',
        }) + ' UTC';
}
function at(event) {
  const r = plots[0].getBoundingClientRect();
  read(Math.floor(((event.clientX - r.left) / r.width) * data.hours));
}
for (const plot of plots) {
  plot.addEventListener('pointermove', at);
  plot.addEventListener('pointerdown', at);
}
box.addEventListener('pointerleave', (e) => e.pointerType === 'mouse' && read(null));
box.addEventListener('keydown', (e) => {
  const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
  if (e.key === 'Escape') return read(null);
  if (!step) return;
  e.preventDefault();
  read(hour === null ? (step > 0 ? 0 : data.hours - 1) : hour + step * (e.shiftKey ? 24 : 1));
});
