import { say } from '../../collisions/src/units.js';
import { describe, beamName } from './particles.js';
import { reaction } from '../../collisions/src/reactions.js';

// Each mark is an actual event. Coincident integer pairs share a location.
// The ordinal slider reaches every member, including those under other marks.
export function atlas(run, current, open) {
  const modal = document.querySelector('#atlas'),
    canvas = modal.querySelector('canvas');
  const range = document.querySelector('#browse');
  const c = canvas.getContext('2d');
  const rows = run.events.map((e, i) => {
    const leading = e.products.reduce((a, b) => (a.baryon >= b.baryon ? a : b));
    return {
      i,
      count: e.products.length,
      a: leading.baryon,
      neutrons: e.products.filter((p) => p.species === 'neutron').length,
    };
  });
  const fewest = rows.reduce((a, b) => (a.count <= b.count ? a : b)),
    most = rows.reduce((a, b) => (a.count >= b.count ? a : b));
  const maxX = Math.ceil(most.count / 10) * 10,
    maxY = Math.ceil(Math.max(...rows.map((r) => r.a)) / 10) * 10;
  const observer = new ResizeObserver(() => draw());
  function draw() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h) return;
    const r = Math.min(2, devicePixelRatio);
    canvas.width = w * r;
    canvas.height = h * r;
    c.scale(r, r);
    c.font = '13px "IBM Plex Sans",sans-serif';
    c.fillStyle = '#cddff1';
    c.fillText('Nucleons in the largest piece', 4, 15);
    const x = (v) => 30 + ((w - 46) * v) / maxX,
      y = (v) => h - 42 - ((h - 76) * v) / maxY;
    c.textAlign = 'center';
    c.fillText('Products per reaction', w / 2, h - 3);
    for (let i = 0; i <= maxX; i += w < 355 && maxX > 60 ? 20 : 10) {
      c.fillStyle = '#cddff1';
      c.fillText(i, x(i), h - 22);
      c.fillStyle = '#8caec02e';
      c.fillRect(x(i), y(maxY), 1, y(0) - y(maxY));
    }
    c.textAlign = 'right';
    for (let i = 0; i <= maxY; i += 10) {
      c.fillStyle = '#cddff1';
      c.fillText(i, 22, y(i) + 4);
      c.fillStyle = '#8caec02e';
      c.fillRect(x(0), y(i), x(maxX) - x(0), 1);
    }
    for (const row of rows) {
      row.x = x(row.count);
      row.y = y(row.a);
      c.fillStyle = '#84f1ce9a';
      c.beginPath();
      c.arc(row.x, row.y, 3.2, 0, 2 * Math.PI);
      c.fill();
    }
    const point = rows[current];
    c.beginPath();
    c.arc(point.x, point.y, 8, 0, 2 * Math.PI);
    c.strokeStyle = '#ffcf79';
    c.lineWidth = 2;
    c.stroke();
    c.fillStyle = '#ffcf79';
    c.fillRect(point.x - 2, point.y - 2, 4, 4);
  }
  function choose(i) {
    current = i;
    range.value = i + 1;
    range.style.setProperty('--progress', (i / Math.max(1, rows.length - 1)) * 100 + '%');
    range.setAttribute('aria-valuetext', 'Event ' + (run.events[i].id + 1));
    document.querySelector('#replayLabel').textContent =
      'Replay ' + (i + 1) + ' of ' + rows.length + ' · event order';
    const d = rows[i];
    const largest = reaction(run.events[i]).products.find((p) => p.a === d.a);
    document.querySelector('#atlasValue').textContent =
      d.count +
      ' products · ' +
      d.neutrons +
      ' free neutron' +
      (d.neutrons === 1 ? '' : 's') +
      ' · ' +
      describe(largest).name +
      ' with ' +
      d.a +
      (d.a === 1 ? ' nucleon' : ' nucleons');
    document.querySelector('#openEvent').textContent = 'Open event ' + (run.events[i].id + 1);
    draw();
  }
  canvas.onclick = (e) => {
    const { left, top } = canvas.getBoundingClientRect();
    const distance = (p) => Math.hypot(p.x - e.clientX + left, p.y - e.clientY + top);
    const nearest = rows.reduce((a, b) => (distance(a) <= distance(b) ? a : b));
    if (distance(nearest) < 26) choose(nearest.i);
  };
  const gallery = rows.length === run.reactions && run.events.every((e, i) => e.id === i);
  const sample = gallery
    ? 'First ' + rows.length + ' reactions.'
    : rows.length === 1
      ? 'One replay in this offset interval.'
      : rows.length + ' replays in this offset interval.';
  modal.querySelector('section p').textContent =
    sample + ' Points can overlap. Slide through events in recording order.';
  range.hidden = modal.querySelector('.extremes').hidden = rows.length === 1;
  range.setAttribute('aria-label', 'Browse replays');
  range.max = rows.length;
  range.oninput = () => choose(range.valueAsNumber - 1);
  document.querySelector('#fewest').onclick = () => choose(fewest.i);
  document.querySelector('#most').onclick = () => choose(most.i);
  document.querySelector('#openEvent').onclick = () => {
    modal.close();
    open(current);
  };
  say(document.querySelector('#atlasTitle'), beamName(run) + ' on Al-27, ' + run.gevPerN + ' GeV/n');
  modal.onclose = () => observer.disconnect();
  modal.showModal();
  modal.scrollTop = 0;
  choose(current);
  observer.observe(canvas);
}
