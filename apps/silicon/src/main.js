import { modes, inputs, fullDeposit } from './models.js';
import { paint } from './paint.js';
const $ = (id) => document.getElementById(id),
  q = new URLSearchParams(location.search),
  film = q.has('film'),
  canvas = document.querySelector('canvas'),
  dialog = document.querySelector('dialog');
let mode,
  model,
  p,
  r,
  u = Math.max(0, Math.min(1, Number(q.get('t') ?? 1) || 0)),
  frame = 0;
if (film) document.body.classList.add('film');
if (Object.hasOwn(modes, q.get('mode'))) $('mode').value = q.get('mode');
function url() {
  if (!film && location.protocol !== 'file:')
    history.replaceState(null, '', '?' + new URLSearchParams({ mode, ...p, t: u.toFixed(4) }));
}
function draw() {
  $('time').value = Math.round(u * 1000);
  $('elapsed').textContent =
    mode === 'pulse' ? (u * r.durationNs).toFixed(1) + ' ns' : Math.round(100 * u) + '%';
  paint(canvas, mode, p, r, u, film);
}
function update() {
  r = model.calculate(p);
  $('deposit').hidden = mode !== 'beam';
  if (mode === 'beam') $('deposit').textContent = 'Assume full deposit · ' + p.energyKeV + ' keV';
  if ($('lattice')) $('lattice').hidden = mode !== 'damage';
  const rows = model.readings(r);
  $('results').replaceChildren(
    ...rows.map(([name, value]) => {
      const el = document.createElement('div'),
        s = document.createElement('strong');
      s.textContent = value;
      el.append(name, s);
      return el;
    }),
  );
  canvas.setAttribute('aria-label', model.question + ' ' + rows.flat().join(' '));
  draw();
  url();
}
function pause() {
  cancelAnimationFrame(frame);
  frame = 0;
  $('play').textContent = '▶';
  $('play').setAttribute('aria-label', 'Play');
  url();
}
function choose(first = false, transfer) {
  if (!first) {
    pause();
    u = 1;
  }
  const previous = p;
  mode = $('mode').value;
  model = modes[mode];
  p = transfer ?? inputs(mode, first ? q : new URLSearchParams());
  if (previous?.thicknessUm && p.thicknessUm) p.thicknessUm = previous.thicknessUm;
  $('controls').replaceChildren();
  $('question').textContent = model.question;
  $('note').textContent = model.note;
  $('heading').textContent = $('mode').selectedOptions[0].label;
  $('limits').textContent = model.limits;
  $('refs').replaceChildren(
    ...model.sources.map(({ label, url }) => {
      const a = document.createElement('a');
      a.textContent = label;
      a.href = url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      return a;
    }),
  );
  for (const [key, [label, unit, , min, max, step]] of Object.entries(model.controls)) {
    const l = document.createElement('label'),
      v = document.createElement('output'),
      s = document.createElement('input'),
      list = Array.isArray(min);
    l.htmlFor = s.id = key;
    l.append(label, v);
    s.type = 'range';
    s.min = list ? 0 : min;
    s.max = list ? min.length - 1 : max;
    s.step = list ? 1 : step;
    s.value = list ? min.indexOf(p[key]) : p[key];
    const sync = () => {
      v.textContent = p[key] + ' ' + unit;
      s.setAttribute('aria-valuetext', v.textContent);
    };
    sync();
    s.oninput = () => {
      p[key] = list ? min[s.value] : s.valueAsNumber;
      sync();
      update();
    };
    $('controls').append(l, s);
  }
  update();
}
$('deposit').onclick = () => {
  const target = fullDeposit(p);
  $('mode').value = 'pulse';
  choose(false, target);
  $('mode').focus();
  document.querySelector('section').scrollIntoView({ block: 'nearest' });
};
$('mode').onchange = () => choose();
$('learn').onclick = () => {
  pause();
  dialog.showModal();
};
$('time').oninput = () => {
  u = $('time').valueAsNumber / 1000;
  pause();
  draw();
};
$('play').onclick = () => {
  if (frame) return pause();
  if (u >= 1) u = 0;
  const start = performance.now() - u * 8000;
  $('play').textContent = 'Ⅱ';
  $('play').setAttribute('aria-label', 'Pause');
  function tick(now) {
    u = Math.max(0, Math.min(1, (now - start) / 8000));
    draw();
    if (u < 1) frame = requestAnimationFrame(tick);
    else pause();
  }
  frame = requestAnimationFrame(tick);
};
choose(true);
new ResizeObserver(draw).observe(canvas);
const ready = document.fonts.ready.then(draw);
if (film)
  window.replay = {
    ready,
    draw(t) {
      u = Math.min(1, Math.max(0, t));
      draw();
    },
    snapshot() {
      return {
        schema: 1,
        revision: __REVISION__,
        mode,
        inputs: { ...p },
        fraction: u,
        result: JSON.parse(JSON.stringify(r)),
        limits: model.limits,
        sources: model.sources,
      };
    },
  };
