import { startGuide, openIndex } from './guide/index.js';
import { rich, write } from './guide/words.js';
import { initTerms } from '../../shared/terms/terms.js';
import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { particles, getParticle } from './catalog.js';

import { drawDiagram } from './diagram.js';
import { createLattice, phase } from './lattice.js';

import { experiments, paths, menus, models, references, calculate } from './experiments.js';
const $ = (id) => document.getElementById(id);
const query = new URLSearchParams(location.search);
const film = query.has('film');
if (film) document.body.classList.add('film');
if (query.has('lesson') || (!query.has('id') && !query.has('mode') && !film)) {
  startGuide(query);
} else {
  $('lab').hidden = false;
  startLab();
}
if (!film) initTerms();
function startLab() {
  $('primerLink').onclick = () => {
    stop();
    openIndex();
  };
  const choice = $('particle'),
    select = $('experiment'),
    slider = $('clock');
  for (const p of particles) choice.add(new Option(p.symbol + '  ' + p.name, p.id));
  choice.value = getParticle(query.get('id'))?.id ?? 'gamma';
  let p,
    mode,
    params,
    result,
    poster = true,
    u = 0.84,
    running = false,
    frame,
    last,
    gl,
    tab;
  const value = (n, decimals = 1) =>
    Number(n.toFixed(decimals)).toLocaleString('en-US', { maximumFractionDigits: decimals });
  const charge = () => Number(p.charge.replace('−', '-'));
  function save() {
    if (film || location.protocol === 'file:') return;
    history.replaceState(null, '', '?' + new URLSearchParams({ id: p.id, mode, ...params, t: u.toFixed(3) }));
  }
  function playLabel(text, path) {
    $('play').setAttribute('aria-label', text);
    $('play').querySelector('path').setAttribute('d', path);
    $('play').querySelector('span').textContent = text;
  }
  function stop() {
    running = false;
    cancelAnimationFrame(frame);
    playLabel(u >= 1 ? 'Replay' : 'Play', 'M6 3v18l15-9z');
    save();
  }
  function tick(now) {
    if (!running) return;
    u = Math.min(1, u + Math.max(0, Math.min(100, now - last)) / 8000);
    last = now;
    draw();
    if (u === 1) stop();
    else frame = requestAnimationFrame(tick);
  }
  $('play').onclick = () => {
    if (running) return stop();
    if (u >= 1 || poster) u = 0;
    poster = false;
    running = true;
    last = performance.now();
    playLabel('Pause', 'M5 4h5v16H5zM14 4h5v16h-5z');
    frame = requestAnimationFrame(tick);
  };
  document.addEventListener('site-menu-open', () => {
    if (running) stop();
  });
  slider.oninput = () => {
    poster = false;
    u = slider.valueAsNumber / 1000;
    stop();
    draw();
  };
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stop();
  });

  function crystal() {
    const canvas = $('crystal');
    const context = canvas.getContext('webgl2', {
      alpha: false,
      antialias: true,
      preserveDrawingBuffer: film,
    });
    if (!context) return null;
    const renderer = new T.WebGLRenderer({ canvas, context, alpha: false, antialias: true });
    const scene = new T.Scene(),
      camera = new T.OrthographicCamera(-5, 5, 3.5, -3.5, 0.1, 80);
    renderer.setClearColor(0x091626);
    camera.position.set(0, 0, 15);
    const controls = new OrbitControls(camera, canvas);
    controls.minZoom = 0.5;
    controls.maxZoom = 6;
    controls.screenSpacePanning = true;
    controls.touches.TWO = T.TOUCH.DOLLY_PAN;
    const lattice = createLattice(scene);
    const render = () => renderer.render(scene, camera);
    controls.addEventListener('change', render);
    $('reset').onclick = () => controls.reset();
    return {
      draw() {
        const w = canvas.clientWidth,
          h = canvas.clientHeight;
        if (!w || !h) return;
        const scale = Math.max(10 / w, 7 / Math.max(1, h - 75)) / 2;
        camera.left = -w * scale;
        camera.right = w * scale;
        camera.top = h * scale;
        camera.bottom = -h * scale;
        camera.updateProjectionMatrix();
        const d = Math.min(2, devicePixelRatio);
        if (canvas.width !== Math.round(w * d) || canvas.height !== Math.round(h * d))
          renderer.setSize(Math.round(w * d), Math.round(h * d), false);
        lattice.draw(u, params.count);
        render();
      },
    };
  }
  function reading(label, n) {
    const div = document.createElement('div'),
      strong = document.createElement('strong');
    div.className = 'reading';
    strong.append(...rich(n));
    div.append(label, strong);
    $('readings').append(div);
  }
  function update() {
    result = calculate(p, mode, params);
    $('readings').replaceChildren();
    if (mode === 'field') {
      reading('Charge', p.charge + ' e');
      reading('Bend radius', isFinite(result.radius) ? value(result.radius * 100, 2) + ' cm' : 'Straight');
    } else if (mode === 'lattice') {
      reading('Vacancy', 'Pink ring');
      reading('Displaced Si', 'Mint');
    } else {
      if (mode === 'compton') {
        reading('Scattered photon', value(result.photonKeV, 2) + ' keV');
        reading('Electron energy', value(result.electronKeV, 2) + ' keV');
      } else if (mode === 'pair') {
        reading('Threshold', value(result.thresholdKeV, 3) + ' keV');
        if (result.allowed) reading('Rest energy', value(result.restKeV, 3) + ' keV');
        reading('Kinetic energy', result.allowed ? value(result.kineticKeV, 3) + ' keV' : 'Unavailable');
      } else {
        reading('Inner shell', value(result.bindingKeV, 4) + ' keV');
        reading('Photoelectron', result.allowed ? value(result.electronKeV, 4) + ' keV' : 'Unavailable');
      }
    }
    if (['compton', 'photo', 'pair'].includes(mode) && result.allowed !== false) {
      const first =
        mode === 'compton' ? result.photonKeV : mode === 'photo' ? result.bindingKeV : result.restKeV;
      const bar = document.createElement('div');
      bar.className = 'partition';
      bar.setAttribute('aria-hidden', 'true');
      const [a, b] = [...$('readings').children].slice(-2);
      const colors =
        mode === 'compton'
          ? ['#c8fff0', '#9ad0ff']
          : mode === 'photo'
            ? ['#ffd283', '#9ad0ff']
            : ['#cca6ff', '#88f7d5'];
      for (const [i, row] of [a, b].entries()) {
        row.classList.add('component');
        row.style.setProperty('--part', colors[i]);
        const part = document.createElement('span');
        part.style.background = colors[i];
        part.style.flexGrow = i ? params.energy - first : first;
        bar.append(part);
      }
      $('readings').append(bar);
    }
    draw();
    save();
  }
  function draw() {
    slider.value = Math.round(u * 1000);
    $('percent').value = Math.round(u * 100) + '%';
    let caption = '';
    if (mode === 'lattice') {
      if (gl) gl.draw();
      caption = gl ? phase(u) : 'WebGL 2 is unavailable. Choose magnetic deflection to continue.';
    } else {
      drawDiagram($('diagram'), mode, p, u, params, result);
      if (mode === 'field') {
        caption = !charge()
          ? 'No magnetic deflection for neutral particles.'
          : !params.field
            ? 'No field. The particle travels straight.'
            : 'Reverse the field to reverse the bend.';
      } else if (result.allowed === false)
        caption =
          mode === 'pair'
            ? 'Too little energy to create the pair.'
            : 'Too little energy to remove a K electron.';
      else if (u < 0.4)
        caption = mode === 'compton' ? 'Target electron at rest' : 'Photon approaching silicon';
      else
        caption =
          mode === 'compton'
            ? 'Electron recoils at ' + value(result.electronAngleDeg, 1) + '°.'
            : mode === 'photo'
              ? 'The photon ejects an inner electron.'
              : 'Photon energy supplies rest mass and motion.';
    }
    $('caption').textContent = caption;
    $('diagram').setAttribute('aria-label', experiments[mode] + '. ' + caption);
  }
  $('diagram').onclick = (e) => {
    if (mode !== 'compton') return;
    const angle = Math.atan2(
      0.475 * e.target.clientHeight - e.offsetY,
      e.offsetX - 0.48 * e.target.clientWidth,
    );
    if (angle < 0) return;
    $('angle').value = String(Math.round((angle * 180) / Math.PI));
    if (u < 0.4 && !running) u = 0.84;
    $('angle').dispatchEvent(new Event('input'));
  };
  function knob(key, text, min, max, step, initial, unit, restore) {
    const label = document.createElement('label'),
      row = document.createElement('div'),
      input = document.createElement('input'),
      output = document.createElement('output');
    input.type = 'range';
    input.id = key;
    input.min = min;
    input.max = max;
    input.step = step;
    input.setAttribute('aria-label', text);
    input.value = restore && query.has(key) && Number.isFinite(+query.get(key)) ? +query.get(key) : initial;
    row.className = 'control';
    row.append(text, output);
    label.append(row, input);
    $('knobs').append(label);
    function sync() {
      params[key] = input.valueAsNumber;
      write(output, value(params[key], 3) + unit);
      input.setAttribute('aria-valuetext', output.textContent);
    }
    sync();
    input.oninput = () => {
      sync();
      update();
    };
  }
  function experiment(restore = false) {
    mode = select.value;
    slider.setAttribute('aria-label', select.selectedOptions[0].textContent + ' playback position');
    params = {};
    $('knobs').replaceChildren();
    u =
      restore && query.has('t') && Number.isFinite(+query.get('t'))
        ? Math.max(0, Math.min(1, +query.get('t')))
        : 0.84;
    poster = !(restore && query.has('t'));
    const lattice = mode === 'lattice';
    $('diagram').hidden = lattice;
    $('diagram').style.cursor = mode === 'compton' ? 'crosshair' : 'default';
    $('crystal').hidden = $('reset').hidden = !lattice;
    if (lattice) {
      gl ??= crystal();
      knob('count', 'Alpha tracks', 1, 512, 1, 64, '', restore);
    } else if (mode === 'field') {
      const max = p.id === 'Fe56' ? 0.04 : 1;
      knob('field', 'Field', -max, max, max / 100, max * 0.8, ' T', restore);
    } else {
      const photo = mode === 'photo',
        pairMode = mode === 'pair';
      knob(
        'energy',
        'Photon energy',
        photo ? 1 : pairMode ? 500 : 10,
        photo ? 40 : pairMode ? 4000 : 2000,
        photo ? 0.1 : 1,
        photo ? 12 : pairMode ? 2000 : p.id === 'xray' ? 80 : 662,
        ' keV',
        restore,
      );
      if (mode === 'compton') knob('angle', 'Photon angle', 5, 175, 1, 60, '°', restore);
    }
    $('stamp').textContent = {
      field: 'Magnetic field · vacuum',
      lattice: 'Silicon · illustration',
      photo: 'Silicon · schematic',
      pair: 'Si-28 · illustrative angles',
      compton: 'Free electron',
    }[mode];
    stop();
    update();
  }
  function choose(restore = false, requested) {
    p = getParticle(choice.value);
    document.documentElement.style.setProperty('--tone', p.color);
    document.querySelector('#lab h1').textContent = p.name;
    $('glyph').textContent = p.symbol;

    $('charge').textContent = charge() ? 'Charge ' + p.charge + 'e' : 'Neutral';
    select.replaceChildren();
    const available = [...(menus[p.id] ?? []), 'field'];
    for (const m of available) select.add(new Option(experiments[m], m));
    const other = document.createElement('optgroup');
    other.label = 'Switch particle';
    for (const m of Object.keys(experiments))
      if (!available.includes(m))
        other.append(
          new Option((m === 'lattice' ? 'α' : m === 'photo' ? 'X' : 'γ') + ' · ' + experiments[m], m),
        );
    select.append(other);
    if ($('track')) select.add(new Option('Open silicon lab', 'silicon'));
    if (restore && available.includes(query.get('mode'))) select.value = query.get('mode');
    if (requested) select.value = requested;
    if ($('track')) {
      $('track').hidden = !Object.hasOwn(paths, p.id);
      if (!$('track').hidden) $('track').href = '../collisions/?scene=' + paths[p.id];
    }
    experiment(restore);
  }
  choice.onchange = () => choose();
  select.onchange = () => {
    const wanted = select.value;
    if (wanted === 'silicon') {
      select.value = mode;
      location.assign('../silicon/?mode=' + (mode === 'lattice' ? 'damage' : 'beam'));
      return;
    }
    if (select.selectedOptions[0].parentElement === select) return experiment();
    choice.value = wanted === 'lattice' ? 'alpha' : wanted === 'photo' ? 'xray' : 'gamma';
    choose(false, wanted);
  };
  function show(which) {
    tab = which;
    $('heading').textContent =
      which === 'particle' ? p.name : which === 'method' ? experiments[mode] : 'References';
    const host = $('body');
    host.replaceChildren();
    const add = (type, text) => {
      const el = document.createElement(type);
      el.append(...(type === 'p' ? rich(text) : [text]));
      host.append(el);
      return el;
    };
    if (tab === 'particle') {
      add('p', p.description);
      add('p', p.interaction);
      if (paths[p.id]) add('p', 'The simulated event is a separate Geant4 run.');
    }
    if (tab === 'method') {
      add('p', models[mode]);
      if (['compton', 'photo', 'pair'].includes(mode))
        add('p', 'No interaction probabilities or detector efficiencies are calculated.');
    }
    if (tab === 'refs') {
      if ($('track')) {
        const link = add('a', 'Methods and equations');
        link.href = '../wiki/particles.html';
      }
      for (const ref of references(p, mode)) {
        const link = add('a', ref.label ?? ref.title);
        link.href = ref.url;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
      }
    }
    for (const [key, label] of [
      ['particle', 'About ' + p.name],
      ['method', 'Model limits'],
      ['refs', 'References'],
    ])
      if (key !== which) {
        const b = add('button', label);
        b.className = 'rs-btn';
        b.onclick = () => show(key);
      }
    $('infoDialog').scrollTop = 0;
  }
  $('info').onclick = () => {
    stop();
    show('particle');
    $('infoDialog').showModal();
  };
  choose(true);
  new ResizeObserver(draw).observe($('stage'));
  const ready = document.fonts.ready.then(draw);
  if (film)
    window.replay = {
      // The film renderer can archive the exact inputs and unrounded result.
      snapshot() {
        return {
          schema: 1,
          revision: __REVISION__,
          id: p.id,
          mode,
          inputs: { ...params },
          fraction: u,
          result:
            mode === 'field' ? { radiusM: Number.isFinite(result.radius) ? result.radius : null } : result,
          limits: models[mode],
          sources: references(p, mode),
        };
      },

      ready,
      draw(t) {
        u = Math.min(1, Math.max(0, t));
        draw();
      },
    };
}
