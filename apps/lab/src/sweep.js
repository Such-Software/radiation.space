import gallery from '../../../site/static/reactions.json';
import { reaction } from '../../collisions/src/reactions.js';
import { say } from '../../collisions/src/units.js';
import { describe, runKey } from './particles.js';
import { encounter } from '../../collisions/src/abrasion.js';
import { bindNavigation, updateLinks } from './navigation.js';
import { drawImpact, hitBin, impactMedian } from './impact-chart.js';
import { impactRuns, metrics, interval, nearestExample, examples, eventOffset } from './impact-data.js';

const $ = (id) => document.getElementById(id);
const mint = '#84f1ce',
  violet = '#b7b5ff',
  gold = '#ffcf79';
const symbol = (name) => name.replace(/(\d+)/, '-$1');
const clamp = (n) => Math.max(0, Math.min(1.5, n));
function surface(canvas) {
  const { width: w, height: h } = canvas.getBoundingClientRect();
  const ratio = Math.min(devicePixelRatio, 2);
  canvas.width = Math.round(w * ratio);
  canvas.height = Math.round(h * ratio);
  const c = canvas.getContext('2d');
  c.scale(ratio, ratio);
  return { c, w, h };
}

// Schematic projection from the geometry lesson. No sampled cascade positions
// are implied. Keep the scale fixed while the user slides the two disks apart.
function projection(canvas, model) {
  const { c, w, h } = surface(canvas);
  const { projectile: p, target: q, b } = model;
  const r = p.r + q.r,
    big = h > 215;
  const scale = Math.max(
    1,
    Math.min((w - 22) / (2.55 * r), (h - (big ? 90 : h < 120 ? 24 : 44)) / (2 * Math.max(p.r, q.r))),
  );
  const y = h * 0.5;
  const mid = w * 0.5 + (p.r - q.r) * scale * 0.45;
  const x0 = mid - b * scale * 0.5,
    x1 = mid + b * scale * 0.5;
  function circle(x, y, r) {
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
  }
  function line(x, y, u, v, color) {
    c.strokeStyle = color;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(u, v);
    c.stroke();
  }
  c.lineWidth = 1;
  const spacing = scale * (scale < 10 ? 2 : 1);
  for (let i = -Math.ceil(w / spacing / 2); i <= w / spacing / 2; i++) {
    line(w / 2 + i * spacing, 0, w / 2 + i * spacing, h, '#9ccafd0e');
    line(0, y + i * spacing, w, y + i * spacing, '#9ccafd0e');
  }
  c.textBaseline = 'middle';
  c.font = '600 ' + (big ? 17 : 14) + 'px "IBM Plex Sans",sans-serif';
  for (const [side, x, color, left] of [
    [p, x0, mint, true],
    [q, x1, violet, false],
  ]) {
    const radius = side.r * scale;
    const g = c.createRadialGradient(x, y, 0, x, y, radius * 1.5);
    g.addColorStop(0, color + '20');
    g.addColorStop(0.66, color + '24');
    g.addColorStop(1, color + '00');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    c.save();
    circle(x, y, radius);
    c.clip();
    for (const a of side.nucleons.slice().sort((u, v) => u.x - v.x)) {
      const xx = x - a.y * scale,
        yy = y + a.z * scale,
        size = Math.min(0.85, side.r * 0.4) * scale;
      const light = a.proton ? '#ff907c' : '#83c2ff';
      const g = c.createRadialGradient(xx - size * 0.32, yy - size * 0.42, 0, xx, yy, size);
      g.addColorStop(0, '#ffffffdf');
      g.addColorStop(0.32, light + 'cc');
      g.addColorStop(0.84, a.proton ? '#8a274dbb' : '#174599bf');
      g.addColorStop(1, light + '89');
      c.fillStyle = g;
      circle(xx, yy, size);
      c.fill();
    }
    c.restore();
    c.textAlign = left ? 'left' : 'right';
    c.fillStyle = color;
    c.fillText(symbol(side.key) + (left ? ' beam' : ' target'), left ? 12 : w - 12, 16);
  }
  c.save();
  circle(x0, y, p.r * scale);
  c.clip();
  circle(x1, y, q.r * scale);
  c.clip();
  c.fillStyle = '#ffd05033';
  c.fillRect(0, 0, w, h);
  for (let i = -h; i < w; i += 8) line(i, h, i + h, 0, '#ffdb8c99');
  c.restore();
  const bar = y + Math.max(p.r, q.r) * scale + 9;
  for (const [side, x, color] of [
    [p, x0, mint],
    [q, x1, violet],
  ]) {
    c.lineWidth = 1.75;
    circle(x, y, side.r * scale);
    c.strokeStyle = color;
    c.stroke();
    c.lineWidth = 1;
    c.setLineDash([3, 4]);
    line(x, y, x, bar, color + 'aa');
    c.setLineDash([]);
    circle(x, y, 3);
    c.fillStyle = color;
    c.fill();
    c.strokeStyle = '#081423';
    c.stroke();
    line(x, bar - 4, x, bar + 4, gold);
  }
  line(x0, bar, x1, bar, gold);
  if (big) {
    c.textAlign = 'center';
    c.fillStyle = gold;
    c.fillText(b.toFixed(2) + ' fm apart', w / 2, bar + 18);
  }
}

function distribution(canvas, bin) {
  const { c, w, h } = surface(canvas);
  const max = Math.max(...bin.histogram);
  const step = (w - 8) / bin.histogram.length;
  c.font = '500 14px "IBM Plex Sans",sans-serif';
  c.fillStyle = '#c2d6eb';
  c.fillText(metrics.get($('bMetric').value) + ' per event', 4, 14);
  if (!max) return;
  c.textAlign = 'right';
  c.fillText(max.toLocaleString('en-US') + ' events at peak', w - 4, 14);
  const grad = c.createLinearGradient(0, 22, 0, h - 22);
  grad.addColorStop(0, '#fff0b7');
  grad.addColorStop(1, '#ec9e38');
  c.fillStyle = grad;
  bin.histogram.forEach((v, i) => {
    const height = ((h - 60) * v) / max;
    c.fillStyle = grad;
    c.fillRect(4 + step * (i + 0.09), h - 23 - height, Math.max(1, step * 0.82), height);
    if (step > 42 && v) {
      c.textAlign = 'center';
      c.fillStyle = gold;
      c.fillText(v, 4 + step * (i + 0.5), h - 28 - height);
    }
  });
  c.fillStyle = '#c2d6eb';
  c.textAlign = 'center';
  for (let i = 0; i < bin.histogram.length; i += Math.max(1, Math.ceil(34 / step)))
    c.fillText(i, Math.min(w - 10, Math.max(8, 4 + (i + 0.5) * step)), h - 5);
}
export function sweep(params) {
  const runChoice = $('bRun'),
    metric = $('bMetric'),
    slider = $('bSlider'),
    map = $('bMap');
  for (const key of impactRuns.keys()) {
    const [p, e] = key.split('-');
    runChoice.add(new Option(symbol(p) + ' ' + e + ' GeV/n', key));
  }
  for (const [k, v] of metrics) metric.add(new Option(v, k));
  if (impactRuns.has(params.get('run'))) runChoice.value = params.get('run');
  if (metrics.has(params.get('metric'))) metric.value = params.get('metric');
  const frame = params.get('frame') === 'cm' ? 'cm' : 'lab';
  const from = params.get('from');
  let b = params.has('b') && Number.isFinite(+params.get('b')) ? clamp(+params.get('b')) : 0.55;
  const save = () => {
    if (location.protocol === 'file:') return;
    const next = new URLSearchParams({
      mode: 'impact',
      run: runChoice.value,
      b,
      metric: metric.value,
      frame,
    });
    if (from) next.set('from', from);
    history.replaceState(null, '', '?' + next);
  };
  function browse(run, events) {
    let i = 0;
    const [p, energy] = run.key.split('-');
    function show() {
      const event = events[i];
      const products = reaction(event, 'lab').products.map(describe);
      const lead = products.reduce((a, b) => (a.a >= b.a ? a : b));
      const groups = new Map();
      for (const p of products) {
        if (!groups.has(p.name)) groups.set(p.name, { ...p, count: 0 });
        groups.get(p.name).count++;
      }
      $('bEventTitle').textContent = 'Event ' + (event.id + 1);
      say(
        $('bBeam'),
        symbol(p) +
          ' on Al-27 · ' +
          energy +
          ' GeV/n · ' +
          eventOffset(run.key, event.id).toFixed(2) +
          ' fm off center',
      );
      $('bProducts').replaceChildren();
      for (const p of [...groups.values()].sort((a, b) => b.a - a.a)) {
        const tag = document.createElement('span');
        tag.style.setProperty('--family', p.color);
        tag.textContent = p.count + ' x ' + p.name;
        $('bProducts').append(tag);
      }
      $('bEmission').textContent =
        lead.name +
        (lead.angle === null
          ? ' is at rest.'
          : ' emerges at ' + lead.angle.toFixed(3) + '° to the beam in the lab.');
      const query = new URLSearchParams({ mode: 'events', run: run.key, event: event.id + 1, frame: 'lab' });
      $('bReplay').href = '?' + query;
      query.set('product', lead.index + 1);
      query.set('t', 1);
      $('bAngle').href = '?' + query + '&view=polar';
      $('bEnergy').href = '?' + query + '&view=plot';
      $('bOrdinal').textContent = i + 1 + ' / ' + events.length;
      $('bCycle').hidden = events.length === 1;
    }
    $('bEarlier').onclick = () => {
      i = (i + events.length - 1) % events.length;
      show();
    };
    $('bLater').onclick = () => {
      i = (i + 1) % events.length;
      show();
    };
    show();
    $('bEvent').showModal();
  }
  function table() {
    const run = impactRuns.get(runChoice.value);
    const bin = run.bins[interval(b)];
    const hist = bin[metric.value];
    const size = 5,
      pages = Math.ceil(hist.length / size);
    let page = Math.floor(impactMedian({ n: bin.n, histogram: hist }) / size);
    $('bTableTitle').textContent = metrics.get(metric.value);
    const events = examples(
      run,
      gallery.runs.find((r) => runKey(r) === run.key),
      b,
    );
    $('bBrowse').textContent =
      events.length === bin.n
        ? 'Open all ' + bin.n + ' events'
        : 'Open ' + events.length + (events.length === 1 ? ' replay' : ' replays');
    $('bBrowse').onclick = () => browse(run, events);
    $('bPages').hidden = pages === 1;
    $('bUnit').textContent = metric.value === 'largest' ? 'Nucleons' : 'Count';
    say(
      $('bSample'),
      symbol(run.key.split('-')[0]) +
        ' on Al-27 · ' +
        $('bRange').textContent.toLowerCase() +
        ' · ' +
        bin.n.toLocaleString('en-US') +
        ' inelastic events',
    );
    $('bCondition').textContent =
      metric.value === 'neutrons' && hist[0]
        ? (bin.n < 30 ? 'Small sample. ' : '') + 'Zero means the reaction released no free neutrons.'
        : bin.n < 30
          ? 'Small sample. Each row counts events with the stated result.'
          : 'Each row counts events with exactly that yield, including zero.';
    function list() {
      $('bRows').replaceChildren();
      hist.slice(page * size, (page + 1) * size).forEach((n, i) => {
        const row = $('bRows').insertRow();
        row.insertCell().textContent = page * size + i;
        row.insertCell().textContent = n.toLocaleString('en-US');
        row.insertCell().textContent =
          (n > 0 && (100 * n) / bin.n < 0.1 ? '<0.1' : ((100 * n) / bin.n).toFixed(1)) + '%';
      });
      $('bPage').value = page + 1 + ' / ' + pages;
      $('bPrevious').disabled = page === 0;
      $('bNext').disabled = page === pages - 1;
    }
    $('bPrevious').onclick = () => {
      page--;
      list();
    };
    $('bNext').onclick = () => {
      page++;
      list();
    };
    list();
    $('bTable').showModal();
    $('bTable').scrollTop = 0;
  }
  $('bDetails').onclick = table;
  bindNavigation(save);
  $('navImpact').hidden = true;
  $('how').onclick = () => $('bGuide').showModal();
  function draw() {
    const key = runChoice.value,
      run = impactRuns.get(key);
    const [p, energy] = key.split('-');
    const model = encounter(p, 'Al27', b, +energy, 457);
    const index = interval(b);
    const bins = run.bins.map((row) => ({ n: row.n, histogram: row[metric.value] }));
    const bin = bins[index];
    const range = 'Off center ' + (index / 10).toFixed(1) + ' to ' + ((index + 1) / 10).toFixed(1);
    const mean = bin.n ? (bin.histogram.reduce((sum, n, k) => sum + n * k, 0) / bin.n).toFixed(2) : '—';
    const median = impactMedian(bin) ?? '—';
    slider.value = b;
    slider.style.setProperty('--progress', (100 * b) / 1.5 + '%');
    say(
      $('bValue'),
      model.b.toFixed(2) +
        ' fm · ' +
        b.toFixed(2) +
        (innerWidth < 350 ? ' x touching' : ' x touching distance'),
    );
    slider.setAttribute('aria-valuetext', $('bValue').textContent);
    $('bPhase').textContent =
      b === 0
        ? 'Head-on'
        : b < 0.2
          ? 'Central'
          : b < 0.72
            ? 'Partial overlap'
            : b < 1
              ? 'Grazing'
              : b === 1
                ? 'Tangency'
                : 'No overlap';
    $('bNote').textContent = b >= 1 ? 'Diffuse edges react.' : 'View along the beam';
    $('bRange').textContent = range;
    say($('bCount'), bin.n.toLocaleString('en-US') + ' inelastic events');
    $('bDetails').disabled = !bin.n;
    $('bCount').classList.toggle('sparse', bin.n < 30);
    $('bMean').textContent = mean;
    $('bMedian').textContent = median;
    map.setAttribute('aria-valuenow', index);
    map.setAttribute(
      'aria-valuetext',
      range +
        ' ' +
        metric.selectedOptions[0].label +
        ', ' +
        bin.n +
        ' reactions, mean ' +
        mean +
        ', median ' +
        median,
    );
    projection($('bOverlap'), model);
    drawImpact(map, bins, index, metrics.get(metric.value));
    if ($('bHist').clientWidth) distribution($('bHist'), bin);
    const setup = { p, target: 'Al27', energy: +energy, frame };
    const back = new URLSearchParams(from).get('run') === key ? from : null;
    updateLinks(setup, back, b);
    const geom = new URLSearchParams({
      mode: 'geometry',
      ...setup,
      b: b.toFixed(3),
      view: b > 1 ? 'side' : 'beam',
    });
    if (back) geom.set('from', back);
    $('bGeometry').href = '?' + geom;
    const entry = nearestExample(run, b);
    const link = $('bExample');
    if (entry) {
      link.href = '?' + new URLSearchParams({ mode: 'events', run: key, event: entry.event, frame });
      link.textContent = 'Replay event ' + entry.event;
      link.title = 'The closest saved event, ' + entry.fm.toFixed(2) + ' fm off center';
    } else {
      link.removeAttribute('href');
      link.textContent = 'No replay here';
      link.title = 'No saved event in this interval.';
    }
  }
  function move(value) {
    b = clamp(value);
    draw();
  }
  slider.oninput = () => move(slider.valueAsNumber);
  slider.onchange = save;
  runChoice.onchange = metric.onchange = () => {
    draw();
    save();
  };
  function choose(i) {
    move((2 * Math.max(0, Math.min(14, i)) + 1) / 20);
  }
  map.onpointerdown = (e) => {
    map.setPointerCapture(e.pointerId);
    choose(hitBin(map, e.clientX));
  };
  map.onpointermove = (e) => {
    if (map.hasPointerCapture(e.pointerId)) choose(hitBin(map, e.clientX));
  };
  map.onlostpointercapture = save;
  map.onkeydown = (e) => {
    const i = interval(b);
    const keys = { Home: 0, End: 14, ArrowLeft: i - 1, ArrowRight: i + 1, ArrowDown: i - 1, ArrowUp: i + 1 };
    if (Object.hasOwn(keys, e.key)) {
      e.preventDefault();
      choose(keys[e.key]);
      save();
    }
  };
  new ResizeObserver(draw).observe($('sweep'));
  document.fonts.ready.then(draw);
  draw();
  save();
}
