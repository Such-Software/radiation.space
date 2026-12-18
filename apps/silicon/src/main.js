import { energies } from '../../particles/src/attenuation.js';
import { probePosition } from '../../particles/src/guide/wafer.js';
import { spoken, fmtEnergy } from '../../particles/src/sweep.js';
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
function runChoice() {
  const button = $('compare-run');
  button.hidden = mode !== 'sweep' && mode !== 'beam';
  if (button.hidden) return;
  const keV = mode === 'beam' ? p.energyKeV : r.energyEv / 1000;
  const energy = energies.reduce((best, next) =>
    Math.abs(Math.log(next / keV)) < Math.abs(Math.log(best / keV)) ? next : best,
  );
  button.dataset.energy = energy;
  const label = mode === 'beam' ? 'Compare Geant4 (300 µm)' : 'Compare Geant4 · ' + energy + ' keV · 300 µm';
  if (button.textContent !== label) button.textContent = label;
}
$('compare-run').onclick = () => {
  const energyKeV = Number($('compare-run').dataset.energy);
  $('mode').value = 'deposits';
  choose(false, { energyKeV });
  $('mode').focus();
  document.querySelector('section').scrollIntoView({ block: 'nearest' });
};
function draw() {
  if (mode === 'sweep') {
    r = model.calculate({ ...p, t: u });
    const rows = model.readings(r);
    for (const [i, [name, value]] of rows.entries()) {
      const node = $('results').children[i];
      if (!node) continue;
      if (node.firstChild.nodeValue !== name) node.firstChild.nodeValue = name;
      if (node.lastChild.textContent !== value) node.lastChild.textContent = value;
    }
    canvas.setAttribute('aria-label', spoken(r) + '. ' + rows.flat().join(' '));
  }
  runChoice();
  $('time').value = Math.round(u * 1000);
  $('elapsed').textContent =
    mode === 'sweep'
      ? fmtEnergy(r.energyEv)
      : mode === 'deposits'
        ? Math.min(20, 1 + Math.floor(u * 20)) + ' / 20'
        : mode === 'pulse'
          ? (u * r.durationNs).toFixed(1) + ' ns'
          : Math.round(100 * u) + '%';
  if (mode === 'sweep') $('time').setAttribute('aria-valuetext', spoken(r));
  else if (mode === 'deposits') {
    const k = Math.min(19, Math.floor(u * 20)),
      width = p.energyKeV / 20;
    $('time').setAttribute(
      'aria-valuetext',
      k * width + ' to ' + (k + 1) * width + ' keV, ' + r.bins[k] + ' partial deposits',
    );
  } else $('time').setAttribute('aria-valuetext', $('elapsed').textContent);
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
  const counts =
    mode === 'deposits'
      ? ' Zero ' + r.run.deposit.zero + ', partial ' + r.run.deposit.partial + ', full ' + r.run.deposit.full
      : '';
  canvas.setAttribute('aria-label', model.question + ' ' + rows.flat().join(' ') + counts);
  draw();
  url();
}
function pause() {
  cancelAnimationFrame(frame);
  frame = 0;
  updatePlayLabel();
  url();
}
function updatePlayLabel() {
  const action = mode === 'sweep' ? 'sweep' : mode === 'deposits' ? 'bins' : 'experiment';
  $('play').textContent = u >= 1 ? 'Replay' : 'Play';
  $('play').setAttribute('aria-label', $('play').textContent + ' ' + action);
}
function choose(first = false, transfer) {
  if (!first) {
    pause();
    u = 1;
  }
  const previous = p;
  mode = $('mode').value;
  model = modes[mode];
  $('results').setAttribute('aria-live', mode === 'sweep' ? 'off' : 'polite');
  if (mode === 'sweep' && (!first || !q.has('t'))) u = 0;
  if (mode === 'deposits' && (!first || !q.has('t'))) u = 0;
  $('timelineLabel').textContent =
    mode === 'sweep'
      ? 'Photon energy'
      : mode === 'deposits'
        ? 'Deposit interval'
        : mode === 'pulse'
          ? 'Time'
          : 'Progress';
  updatePlayLabel();
  $('time').step = mode === 'deposits' ? 50 : 1;
  canvas.style.cursor = mode === 'deposits' ? 'crosshair' : 'default';
  p = transfer ?? inputs(mode, first ? q : new URLSearchParams());
  if (previous?.energyKeV && p.energyKeV) p.energyKeV = previous.energyKeV;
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
$('mode').onchange = () => {
  choose();
  // The new experiment starts at its chart, even after adjusting controls below it.
  window.scrollTo(0, 0);
};
document.addEventListener('site-menu-open', pause);
$('learn').onclick = () => {
  pause();
  dialog.showModal();
};
canvas.onclick = (e) => {
  if (mode === 'sweep' && !film && e.offsetY >= 0.71 * canvas.clientHeight) {
    u = probePosition(canvas, e.offsetX);
    pause();
    draw();
    return;
  }
  if (mode !== 'deposits' || film) return;
  const pad = Math.max(10, canvas.clientWidth * 0.055);
  if (e.offsetY < canvas.clientHeight * 0.5) return;
  const i = Math.floor((20 * (e.offsetX - pad)) / (canvas.clientWidth - 2 * pad));
  if (i < 0 || i >= 20) return;
  u = i / 20;
  pause();
  draw();
};
$('time').oninput = () => {
  u = $('time').valueAsNumber / 1000;
  pause();
  draw();
};
$('play').onclick = () => {
  if (frame) return pause();
  if (u >= 1) u = 0;
  const duration = mode === 'sweep' ? 22000 : 8000;
  const start = performance.now() - u * duration;
  $('play').textContent = 'Pause';
  $('play').setAttribute('aria-label', 'Pause');
  function tick(now) {
    u = Math.max(0, Math.min(1, (now - start) / duration));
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
