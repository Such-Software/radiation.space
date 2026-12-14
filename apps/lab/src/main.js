import { encounter, nuclei, coulombDegrees } from '../../collisions/src/abrasion.js';
import { drawWall } from './wall.js';
import { createView } from './scene.js';
const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const isotope = (param, fallback) =>
  Object.hasOwn(nuclei, params.get(param)) ? params.get(param) : fallback;
const numeric = (key, fallback) =>
  params.has(key) && Number.isFinite(Number(params.get(key))) ? Number(params.get(key)) : fallback;
const offset = $('offset'),
  clock = $('clock'),
  energy = $('energy'),
  dialog = document.querySelector('dialog');
for (const field of [$('ion'), $('material')])
  for (const [key, ion] of Object.entries(nuclei)) field.add(new Option(ion.name, key));
energy.value = String(numeric('energy', 1));
if (!energy.value) energy.value = '1';
offset.value = numeric('b', 0.6) * 100;
clock.value = numeric('t', 0.15) * 1000;
let seed = numeric('seed', 457) >>> 0,
  pendingSeed = seed;
let model = encounter(
  isotope('p', 'Fe56'),
  isotope('target', 'Al27'),
  offset.valueAsNumber / 100,
  Number(energy.value),
  seed,
);
let beam = params.get('view') === 'beam',
  selected = -1,
  only = false,
  running = false,
  frame = 0,
  last = 0,
  elapsed = 0;
const time = () => clock.valueAsNumber / 1000;
function request() {
  if (!frame) frame = requestAnimationFrame(render);
}
function stop() {
  running = false;
  $('play').setAttribute('aria-label', time() === 1 ? 'Replay pass' : 'Play pass');
  $('play').querySelector('path').setAttribute('d', 'M5 3 21 12 5 21Z');
}
function toggle() {
  if (running) {
    stop();
    save();
    return;
  }
  if (beam) changeView(false);
  if (time() === 1) clock.value = 0;
  running = true;
  elapsed = clock.valueAsNumber;
  last = performance.now();
  $('play').setAttribute('aria-label', 'Pause pass');
  $('play').querySelector('path').setAttribute('d', 'M5 3h5v18H5zM14 3h5v18h-5z');
  request();
}
function save() {
  if (location.protocol === 'file:') return;
  const url = new URL(location.href);
  for (const [k, v] of Object.entries({
    p: model.projectile.key,
    target: model.target.key,
    b: model.offset,
    energy: model.gevPerN,
    seed,
    t: time(),
    view: beam ? 'beam' : 'side',
  }))
    url.searchParams.set(k, v);
  history.replaceState(null, '', url);
}
function pick(i) {
  if (i >= 0) {
    stop();
    save();
  }
  selected = selected === i ? -1 : i;
  request();
}
const view = createView($('stage'), request, pick);
function changeView(end) {
  stop();
  beam = end;
  view.reset(end);
  $('view').textContent = beam ? 'Side view' : 'Beam view';
  save();
  request();
}
function symbol(key) {
  return key.replace(/(\d+)/, '-$1');
}
function render(now) {
  frame = 0;
  if (running) {
    const step = Math.min(80, now - last);
    last = now;
    // One second on screen represents 10 yoctoseconds in the target frame.
    elapsed += (step * 1e-26 * 1000) / (1.4 * model.crossingTime);
    clock.value = Math.round(elapsed);
    if (time() >= 1) {
      stop();
      save();
    } else request();
  }
  const { projectile: p, target: q, offset: b } = model;
  const count = p.participants.a + q.participants.a;
  $('setup').querySelector('span').textContent =
    symbol(p.key) + ' → ' + symbol(q.key) + ' · ' + model.gevPerN + ' GeV/n';
  $('distance').value = 'b=' + model.b.toFixed(2) + ' fm (' + b.toFixed(2) + '×)';
  offset.setAttribute(
    'aria-valuetext',
    model.b.toFixed(2) + ' femtometers, ' + b.toFixed(2) + ' times the sum of radii',
  );
  const ys = (time() - 0.5) * 1.4 * model.crossingTime * 1e24;
  $('time').value = (ys > 0 ? '+' : '') + ys.toFixed(1) + ' ys';
  clock.setAttribute('aria-valuetext', ys.toFixed(1) + ' yoctoseconds from closest approach');
  for (const r of [offset, clock])
    r.style.setProperty('--progress', (100 * r.valueAsNumber) / Number(r.max) + '%');
  $('counts').textContent = count + '/' + (p.a + q.a) + ' in path';
  $('phase').textContent = beam
    ? 'Beam view'
    : b > 1
      ? 'Near miss'
      : b === 1
        ? 'Just touching'
        : b === 0
          ? 'Head-on pass'
          : time() > 0.54 && count
            ? 'Spectator view'
            : b > 0.72
              ? 'Grazing pass'
              : 'Nuclear abrasion';
  $('hint').textContent =
    only === 'outside'
      ? 'Spectators only. Final fragments are unknown.'
      : only
        ? 'Only projected participants are visible.'
        : b >= 1
          ? b === 1
            ? 'The model outlines touch without overlapping.'
            : 'Electric deflection ≈ ' + coulombDegrees(model).toPrecision(2) + '°. Paths drawn straight.'
          : !count
            ? 'Overlap contains no sampled centers.'
            : beam
              ? 'Gold rings mark centers inside both disks.'
              : time() > 0.5
                ? 'Gold dots expose the cut. Debris omitted.'
                : 'Gold marks the path overlap. Geometry only.';
  if (selected >= 0) {
    const side = selected < p.a ? p : q;
    const n = side.nucleons[selected < p.a ? selected : selected - p.a];
    $('hint').textContent =
      side.name +
      ' · ' +
      (n.proton ? 'Proton' : 'Neutron') +
      ' · ' +
      (n.participant ? 'Participant' : 'Spectator');
  }

  view.draw(model, time(), selected, only);
}
function changeModel(p, q, e) {
  model = encounter(p, q, offset.valueAsNumber / 100, e, seed);
  if (!model.projectile.participants.a && !model.target.participants.a) only = false;
  request();
}
function modal(id, title) {
  stop();
  for (const s of dialog.querySelectorAll('section')) s.hidden = s.id !== id;
  $('heading').textContent = title;
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
}
function preview() {
  const m = encounter($('ion').value, $('material').value, model.offset, Number(energy.value), pendingSeed);
  $('speed').textContent =
    Number((m.projectile.a * m.gevPerN).toFixed(1)) +
    ' GeV total kinetic energy · ' +
    (100 * m.beta).toFixed(2) +
    '% of light speed';
  $('shuffle').textContent = pendingSeed === seed ? 'Resample positions' : 'New sample ready';
}
$('setup').onclick = () => {
  pendingSeed = seed;
  $('ion').value = model.projectile.key;
  $('material').value = model.target.key;
  energy.value = String(model.gevPerN);
  preview();
  modal('configure', 'Set up a pass');
};
$('ion').onchange = $('material').onchange = energy.onchange = preview;
$('shuffle').onclick = () => {
  pendingSeed = crypto.getRandomValues(new Uint32Array(1))[0];
  preview();
};
$('apply').onclick = () => {
  seed = pendingSeed;
  selected = -1;
  only = false;
  changeModel($('ion').value, $('material').value, Number(energy.value));
  dialog.close();
  save();
};
$('limits').onclick = () => modal('explain', 'Model limits');
$('more').onclick = () => modal('next', 'Beyond geometry');
function wallFrame() {
  const r = $('record');
  r.style.setProperty('--progress', r.value + '%');
  r.setAttribute('aria-valuetext', drawWall($('slice'), r.valueAsNumber / 100).toFixed(3) + ' nanoseconds');
}
$('wall').onclick = () => {
  modal('compare', 'ISS wall model');
  wallFrame();
};
$('record').oninput = wallFrame;
new ResizeObserver(() => {
  if (dialog.open && !$('compare').hidden) wallFrame();
}).observe($('slice'));
$('counts').onclick = () => {
  const rows = document.querySelector('tbody');
  rows.replaceChildren();
  const p = model.projectile,
    q = model.target;
  for (const side of [p, q])
    for (const part of ['participants', 'spectators']) {
      const row = rows.insertRow();
      for (const value of [
        symbol(side.key) + (part === 'participants' ? ' in' : ' out'),
        side[part].z,
        side[part].n,
      ])
        row.insertCell().textContent = value;
    }
  $('note').textContent =
    model.offset > 1
      ? 'Coulomb estimate for the projectile. Assumes point charges and weak deflection. Omits nuclear forces.'
      : 'Each proton and neutron counts once. “In” means inside the other nucleus’s projected path.';
  $('isolate').textContent = only === 'inside' ? 'Show all' : 'Only participants';
  $('remnants').textContent = only === 'outside' ? 'Show all' : 'Only spectators';
  $('remnants').hidden = !(p.spectators.a + q.spectators.a);
  $('isolate').hidden = !(p.participants.a + q.participants.a);
  modal('breakdown', 'Projected overlap');
};
for (const [button, group] of [
  ['isolate', 'inside'],
  ['remnants', 'outside'],
])
  $(button).onclick = () => {
    selected = -1;
    only = only === group ? false : group;
    dialog.close();
    request();
  };
offset.oninput = () => {
  stop();
  only = false;
  changeModel(model.projectile.key, model.target.key, model.gevPerN);
};
clock.oninput = () => {
  stop();
  if (beam) changeView(false);
  request();
};
offset.onchange = clock.onchange = save;
$('play').onclick = toggle;
$('view').onclick = () => changeView(!beam);
$('reset').onclick = () => {
  selected = -1;
  only = false;
  changeView(false);
};
document.addEventListener('keydown', (e) => {
  if (dialog.open || e.target.closest('input,button,a,select')) return;
  if (e.code === 'Space') {
    e.preventDefault();
    toggle();
  }
  if (e.key === 'Escape') pick(-1);
  if (e.key === '+' || e.key === '=') view.zoom(1.2);
  if (e.key === '-') view.zoom(1 / 1.2);
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) stop();
});
changeView(beam);
document.fonts.ready.then(request);
