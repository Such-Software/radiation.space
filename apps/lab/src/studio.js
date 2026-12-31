import { bindNavigation, updateLinks } from './navigation.js';
import { say } from '../../collisions/src/units.js';
import { impactRuns, examples } from './impact-data.js';
import { atlas } from './atlas.js';
import data from '../../../site/static/reactions.json';
import { reaction, atBoost } from '../../collisions/src/reactions.js';
import { createScope } from './scope.js';
import { createReport } from './report.js';
import { beamName, runKey, describe, energy, degrees, speed, impact } from './particles.js';

const $ = (id) => document.getElementById(id);
const clamp = (v, n) => Math.max(0, Math.min(n, Number(v) || 0));
export function studio(params) {
  const choice = $('beamChoice'),
    angle = $('angle'),
    seek = $('seek'),
    play = $('playEvent');
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  for (const r of data.runs) choice.add(new Option(beamName(r) + ' ' + r.gevPerN + ' GeV/n', runKey(r)));
  const runFrom = (id) => data.runs.find((r) => runKey(r) === id) || data.runs[0];
  let run = runFrom(params.get('run')),
    index = Math.floor(clamp(+params.get('event') - 1, run.events.length - 1));
  const sample = impactRuns.get(runKey(run));
  const extra = sample.replays.find((e) => e.id === Number(params.get('event')) - 1);
  if (extra) {
    const events = examples(sample, run, extra.bFm / sample.nominalFm);
    run = { ...run, events };
    index = events.indexOf(extra);
  }
  let frame = params.get('frame') === 'cm' ? 'cm' : 'lab',
    observer = Number(frame === 'cm'),
    flight = null,
    result,
    filter = '',
    selected = -1;
  angle.value = params.get('view') || 'fixed';
  if (!angle.value) angle.value = 'fixed';
  let t = params.has('t') ? clamp(params.get('t'), 1) : still.matches ? 1 : 0;
  let running = false,
    last,
    raf = 0,
    previous = '';
  const request = () => {
    if (!raf) raf = requestAnimationFrame(render);
  };
  const scope = createScope($('scope'), request, select);
  const report = createReport(
    data,
    (i) => {
      selected = -1;
      select(i);
    },
    follow,
  );
  function follow() {
    run = data.runs[0];
    index = 0;
    frame = 'lab';
    t = 1;
    selected = 0;
    filter = '';
    angle.value = 'polar';
    rebuild();
    view();
    stop();
  }
  $('follow').onclick = follow;

  bindNavigation(stop);
  $('navEvents').hidden = true;
  function save() {
    const url = new URL(location.href);
    url.search = new URLSearchParams({
      mode: 'events',
      run: runKey(run),
      event: run.events[index].id + 1,
      frame,
      view: angle.value,
      t: t.toFixed(3),
    });
    if (selected >= 0) url.searchParams.set('product', selected + 1);
    if (filter) url.searchParams.set('family', filter);
    updateLinks({ p: run.projectile, target: 'Al27', energy: run.gevPerN, frame }, url.searchParams);
    if (location.protocol !== 'file:') history.replaceState(null, '', url);
  }
  function stop() {
    running = false;
    play.setAttribute('aria-label', t === 1 ? 'Replay event' : 'Play event');
    play.querySelector('span').textContent = t === 1 ? 'Replay' : 'Play';
    play.querySelector('path').setAttribute('d', 'M6 4L20 12 6 20Z');
    save();
    request();
  }
  function start() {
    if (running) return stop();
    if (angle.value === 'plot') {
      angle.value = 'fixed';
      scope.reset('fixed');
    }
    if (t >= 1) t = 0;
    last = performance.now();
    running = true;
    play.setAttribute('aria-label', 'Pause event');
    play.querySelector('span').textContent = 'Pause';
    play.querySelector('path').setAttribute('d', 'M5 4h5v16H5zM14 4h5v16h-5z');
    request();
  }
  function select(i) {
    selected = selected === i ? -1 : i;
    if (selected >= 0) {
      filter = '';
      if (t < impact + 0.2) t = 1;
    }
    stop();
  }
  function rebuild() {
    flight = null;
    observer = Number(frame === 'cm');
    result = reaction(run.events[index], frame);
    result.products = result.products.map(describe);
    choice.value = runKey(run);
    $('prior').disabled = $('nextEvent').disabled = run.events.length === 1;
    $('serial').textContent = 'Event ' + (run.events[index].id + 1);
    $('observerLab').setAttribute('aria-pressed', frame === 'lab');
    $('observerCM').setAttribute('aria-pressed', frame === 'cm');
    const groups = new Map();
    for (const p of result.products) groups.set(p.group, (groups.get(p.group) || 0) + 1);
    $('species').replaceChildren();
    const mobile = $('mobileSpecies');
    mobile.replaceChildren(new Option('All families', ''));
    for (const [name, n] of [...groups].sort((a, b) => b[1] - a[1])) {
      const button = document.createElement('button');
      button.dataset.group = name;
      button.style.setProperty('--swatch', result.products.find((p) => p.group === name).color);
      button.className = 'rs-btn rs-btn--quiet';
      button.textContent = (n === 1 ? name.slice(0, -1) : name) + ' ' + n;
      mobile.add(new Option(button.textContent, name));
      button.onclick = () => {
        selected = -1;
        filter = filter === name ? '' : name;
        if (t < impact + 0.2) t = 1;
        stop();
      };
      $('species').append(button);
    }
    mobile.onchange = () => {
      filter = mobile.value;
      if (t < impact + 0.2) t = 1;
      stop();
    };
    previous = '';
    request();
  }
  function change(delta) {
    if (!delta) run = runFrom(choice.value);
    index = delta ? (index + delta + run.events.length) % run.events.length : 0;
    selected = -1;
    filter = '';
    rebuild();
    running = false;
    t = still.matches || angle.value === 'plot' ? 1 : 0;
    stop();
    if (!t) start();
  }
  $('serial').onclick = () => {
    stop();
    atlas(run, index, (i) => {
      index = i;
      filter = '';
      selected = -1;
      rebuild();
      t = 1;
      stop();
    });
  };
  $('prior').onclick = () => change(-1);
  $('nextEvent').onclick = () => change(1);
  choice.onchange = () => change(0);
  for (const id of ['Lab', 'CM'])
    $('observer' + id).onclick = () => {
      if (frame === id.toLowerCase()) return;
      const from = observer;
      frame = id.toLowerCase();
      rebuild();
      if (!still.matches && t > impact && angle.value !== 'plot') {
        flight = { from, to: observer, start: performance.now() };
        observer = from;
      }
      save();
    };
  function view(chooseProduct = false) {
    flight = null;
    observer = Number(frame === 'cm');
    if (chooseProduct && angle.value === 'polar' && selected < 0) {
      t = 1;
      stop();
    }
    if (angle.value === 'plot') {
      t = 1;
      stop();
    }
    scope.reset(angle.value, t, chooseProduct);
    save();
  }
  angle.onchange = () => view(true);
  $('recenter').onclick = () => {
    selected = -1;
    filter = '';
    angle.value = 'fixed';
    view();
  };
  $('vertex').onclick = () => {
    if (angle.value === 'plot') {
      angle.value = 'side';
      view();
    }
    t = impact;
    stop();
  };
  seek.oninput = () => {
    t = seek.valueAsNumber / 1000;
    if (angle.value === 'plot') {
      angle.value = 'side';
      view();
    }
    stop();
  };
  play.onclick = start;
  for (const id of ['analyze', 'how'])
    $(id).onclick = () => {
      stop();
      report(
        run,
        index,
        result,
        id === 'how' ? 'read' : selected >= 0 && t >= impact ? 'particle' : 'yields',
        selected,
      );
    };
  const nucleus = { He4: 'A helium', C12: 'A carbon', Fe56: 'An iron' };
  // The label above the headline names the viewpoint whenever it is not the laboratory's.
  const label = (text) => (frame === 'cm' ? 'Center of momentum' : text);
  function narration(display) {
    const products = display.products,
      p = products[selected],
      total = products.length;
    if (flight)
      return [
        'Moving observer',
        speed(display.observerBeta),
        p ? p.name + ' · ' + energy(p.kinetic) + ' / ' + degrees(p) : 'Watch the forward velocities change.',
      ];
    if (t < impact)
      return [
        label('Approach, lab frame'),
        beamName(run) + ' on Al-27',
        nucleus[run.projectile] +
          (frame === 'cm' ? ' nucleus meets aluminum at ' : ' nucleus hits aluminum at ') +
          energy(result.projectile.kinetic) +
          '. What comes out?',
      ];
    if (p)
      return [
        label('Product ' + (p.index + 1) + ' of ' + total),
        p.name,
        energy(p.kinetic) +
          ', ' +
          speed(p.beta) +
          ', ' +
          degrees(p) +
          (p.name.endsWith('*') ? ' (excited)' : ''),
      ];
    if (filter) {
      const group = products.filter((p) => p.group === filter);
      return [
        label('One family'),
        group.length + ' ' + (group.length === 1 ? filter.slice(0, -1) : filter).toLowerCase(),
        energy(group.reduce((s, p) => s + p.kinetic, 0)) + ' combined kinetic energy.',
      ];
    }
    if (angle.value === 'polar') return [label('Speed and angle'), total + ' products', 'Select a ray.'];
    if (angle.value === 'plot') return [label('Energy and angle'), total + ' products', 'Select a point.'];
    if (t < 0.47) return [label('One collision'), total + ' products', 'Each ray is one piece.'];
    if (t < 0.76) return [label('Velocity map'), total + ' products', 'Rotate to see depth.'];
    return [
      label(beamName(run) + ' on Al-27, ' + run.gevPerN + ' GeV/n'),
      total + ' products',
      'Ray length shows speed.',
    ];
  }
  function render(now) {
    raf = 0;
    if (running) {
      t = Math.min(1, t + Math.min(80, Math.max(0, now - last)) / 11500);
      last = now;
      if (t === 1) stop();
      else request();
    }
    seek.value = Math.round(t * 1000);
    const phase = t < impact ? 'Approach' : t < impact + 0.06 ? 'Reaction' : 'Products';
    $('eventProgress').value = Math.round(t * 100) + '%';
    seek.setAttribute('aria-valuetext', phase + ', ' + $('eventProgress').value + ' of animation');
    seek.style.setProperty('--progress', t * 100 + '%');
    if (flight) {
      const stage = clamp((now - flight.start) / 1400, 1);
      observer = flight.from + (flight.to - flight.from) * stage * stage * (3 - 2 * stage);
      if (stage === 1) {
        flight = null;
        observer = Number(frame === 'cm');
      }
      request();
    }
    const display = flight ? atBoost(run.events[index], clamp(observer, 1)) : result;
    if (flight) display.products = display.products.map(describe);
    const words = narration(display);
    if (t >= impact && selected >= 0 && !flight && angle.value === 'polar') {
      const p = result.products[selected];
      words[2] =
        energy(p.kinetic) +
        ', ' +
        speed(p.beta) +
        (p.beta ? ', ' : '') +
        (p.vx < 0 ? 'backward' : p.vx > 0 ? 'forward' : p.beta ? 'sideways' : '');
    }
    const key = words.join('|') + filter + selected;
    if (key !== previous) {
      previous = key;
      const probe = selected >= 0 && t >= impact;
      $('analyze').textContent = probe ? 'Inspect' : 'Analyze';
      $('analyze').setAttribute('aria-label', probe ? 'Inspect product' : 'Analyze reactions');
      $('studio').classList.toggle('probing', probe);
      $('studio').classList.toggle('approaching', t < impact);
      $('studio').classList.toggle('moving', !!flight);
      $('studio').classList.toggle('plotting', angle.value === 'plot');
      $('intro').textContent =
        frame === 'cm'
          ? 'In this frame, the two momenta cancel.'
          : 'In the lab frame, aluminum starts at rest.';
      if (probe && !flight) {
        const lab = reaction(run.events[index], 'lab').products[selected];
        const cm = reaction(run.events[index], 'cm').products[selected];
        $('mobileAngles').textContent = 'Lab ' + degrees(lab) + ' · Center ' + degrees(cm);
        for (const [id, particle] of [
          ['labReading', lab],
          ['cmReading', cm],
        ]) {
          const reading = $(id);
          say(
            reading,
            energy(particle.kinetic) +
              ', ' +
              (particle.angle === null ? 'at rest' : particle.angle.toFixed(2) + '°'),
          );
          reading.parentElement.style.setProperty('--x', 50 * (1 + particle.vx) + '%');
          reading.parentElement.style.setProperty(
            '--direction',
            particle.vx < 0 ? 'var(--gold)' : 'var(--mint)',
          );
        }
        $('effect').textContent =
          lab.vx > 0 && cm.vx < 0 ? 'Direction flips between frames.' : 'One particle, seen twice.';
      }
      say($('tag'), words[0]);
      $('headline').textContent = words[1];
      say($('story'), words[2]);
      $('mobileSpecies').value = filter;
      for (const b of $('species').children) b.setAttribute('aria-pressed', b.dataset.group === filter);
    }
    scope.draw(display, t, selected, filter);
  }
  document.addEventListener('keydown', (e) => {
    if (document.querySelector('dialog[open]') || e.target.closest('button,input,select,a')) return;
    if (e.code === 'Space') {
      e.preventDefault();
      start();
    }
    if (e.key === 'Escape') {
      selected = -1;
      filter = '';
      stop();
    }
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') change(e.key === 'ArrowRight' ? 1 : -1);
  });
  document.addEventListener('site-menu-open', stop);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stop();
  });
  rebuild();
  if ([...$('species').children].some((b) => b.dataset.group === params.get('family')))
    filter = params.get('family');
  const ordinal = Number(params.get('product'));
  if (Number.isInteger(ordinal) && ordinal > 0 && ordinal <= result.products.length) {
    selected = ordinal - 1;
    filter = '';
    if (!params.has('t')) t = 1;
  }
  view();
  stop();
  if (!params.has('t') && t === 0) start();
  document.fonts.ready.then(request);
}
