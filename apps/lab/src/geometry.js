import { bindNavigation, updateLinks } from './navigation.js';
import { encounter, nuclei, motion } from '../../collisions/src/abrasion.js';
import tally from '../../../site/static/tallies/wall.json';
import { drawWall } from './wall.js';
import { createView } from './scene.js';
import { say } from '../../collisions/src/units.js';
export function geometry() {
  const $ = (id) => document.getElementById(id);
  const params = new URLSearchParams(location.search);
  const isotope = (param, fallback) =>
    Object.hasOwn(nuclei, params.get(param)) ? params.get(param) : fallback;
  const numeric = (key, fallback) =>
    params.has(key) && Number.isFinite(Number(params.get(key))) ? Number(params.get(key)) : fallback;
  const offset = $('offset'),
    clock = $('clock'),
    energy = $('energy'),
    dialog = $('panel');
  for (const field of [$('ion'), $('material')])
    for (const [key, ion] of Object.entries(nuclei)) field.add(new Option(ion.name, key));
  energy.value = String(numeric('energy', 1));
  if (!energy.value) energy.value = '1';
  offset.value = numeric('b', 0.6) * 100;
  const playPass = params.get('play') === '1';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  clock.value = numeric('t', playPass ? (reduced ? 1 : 0) : 0.15) * 1000;
  let seed = numeric('seed', 457) >>> 0,
    pendingSeed = seed;
  let model = encounter(
    isotope('p', 'Fe56'),
    isotope('target', 'Al27'),
    offset.valueAsNumber / 100,
    Number(energy.value),
    seed,
  );
  const camera = $('view');
  camera.value = params.get('view') || (model.offset > 1 ? 'side' : 'beam');
  if (!camera.value) camera.value = 'orbit';
  let magnify = params.get('scale') !== 'true';
  let hold = params.get('framing') === 'hold';
  const hasDiagram = () =>
    model.offset < 1 && model.projectile.participants.a + model.target.participants.a > 0;
  let observer = params.get('frame') === 'cm' ? 'cm' : 'lab',
    path = motion(model, observer),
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
    $('play').querySelector('span').textContent = time() === 1 ? 'Replay pass' : 'Play pass';
    $('play').querySelector('path').setAttribute('d', 'M5 3 21 12 5 21Z');
  }
  function toggle() {
    if (running) {
      stop();
      save();
      return;
    }
    selected = -1;
    if (time() === 1) clock.value = 0;
    running = true;
    elapsed = clock.valueAsNumber;
    last = performance.now();
    $('play').setAttribute('aria-label', 'Pause pass');
    $('play').querySelector('span').textContent = 'Pause';
    $('play').querySelector('path').setAttribute('d', 'M5 3h5v18H5zM14 3h5v18h-5z');
    request();
  }
  bindNavigation(() => {
    stop();
    save();
  });
  $('navWall').onclick = (e) => {
    e.preventDefault();
    $('labNav').close();
    openWall();
  };
  function save() {
    updateLinks(
      { p: model.projectile.key, target: model.target.key, energy: model.gevPerN, frame: observer, seed },
      params.get('from'),
      model.offset,
    );
    if (location.protocol === 'file:') return;
    const url = new URL(location.href);
    url.searchParams.delete('play');
    if (hold) url.searchParams.set('framing', 'hold');
    else url.searchParams.delete('framing');
    for (const [k, v] of Object.entries({
      p: model.projectile.key,
      target: model.target.key,
      b: model.offset,
      energy: model.gevPerN,
      seed,
      t: time(),
      view: camera.value,
      frame: observer,
      scale: magnify ? 'auto' : 'true',
    }))
      url.searchParams.set(k, v);
    if (dialog.open && !$('compare').hidden) url.searchParams.set('replay', 'wall');
    else url.searchParams.delete('replay');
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
  function changeView() {
    view.reset(camera.value);
    save();
    request();
  }
  let explained = false;
  try {
    explained = localStorage.getItem('lab-frames') === 'seen';
  } catch {}
  function explainFrames() {
    explained = true;
    try {
      localStorage.setItem('lab-frames', 'seen');
    } catch {}
    modal('frames', 'Why two frames?');
  }
  for (const key of ['lab', 'cm'])
    $(key).onclick = () => {
      if (observer === key) return;
      observer = key;
      path = motion(model, key);
      if (!explained) explainFrames();
      save();
      request();
    };
  $('why').onclick = explainFrames;
  $('resume').onclick = () => dialog.close();
  function describe(b, count, p, q, split) {
    if (split > 0) {
      const left = p.spectators.a + q.spectators.a;
      if (split < 0.48) return ['Abrasion model', 'Abrasion can strip these ' + count + ' nucleons.'];
      return [
        b === 0 ? 'Central impact' : b > 0.72 ? 'Grazing impact' : 'Abrasion model',
        left + ' spectators remain outside. No new particles shown.',
      ];
    }
    const u = time(),
      done = u === 1;
    const title = b === 0 ? 'Head-on' : b === 1 ? 'Tangency' : b > 0.72 ? 'Grazing' : 'Abrasion';
    if (b > 1) {
      const angle = path.curved
        ? String(+((path.projectileAngle * 180) / Math.PI).toPrecision(3)) + '°'
        : null;
      return [
        'Near miss',
        angle
          ? u < 0.38
            ? 'Coulomb repulsion bends the projectile by ≈ ' + angle
            : u < 0.65
              ? 'Repulsion pushes both nuclei off course.'
              : 'Coulomb deflection ≈ ' + angle + ' (projectile).'
          : 'Deflection exceeds the small-angle model. Paths shown straight.',
      ];
    }
    if (b === 1)
      return [
        title,
        done
          ? 'Sharp surfaces touch. Real nuclear edges are diffuse.'
          : 'Edges just brush. Geometry gives no scattering angle.',
      ];
    if (!count) return [title, 'The narrow overlap misses every sampled nucleon center.'];
    if (u >= (hold ? 1 : 0.4)) return ['First contact', 'Gold marks nucleons that could break away.'];
    if (u > (hold ? 0.625 : 0.25))
      return [
        title,
        p.participants.a +
          ' from ' +
          symbol(p.key) +
          ' and ' +
          q.participants.a +
          ' from ' +
          symbol(q.key) +
          ' line up.',
      ];
    return [
      title,
      b === 0
        ? 'Centers align. Gold marks the projected overlap.'
        : 'Gold rims mark nucleons in the projected overlap.',
    ];
  }
  function symbol(key) {
    return key.replace(/(\d+)/, '-$1');
  }
  function render(now) {
    frame = 0;
    const begin = 0.7 * path.start,
      end = path.contactTime ?? 0.7 * path.end;
    if (running) {
      const step = Math.min(80, now - last);
      last = now;
      // Normalize the approach duration across energies. The frame clock gives physical time.
      elapsed += step / (path.curved ? 12 : 11);
      clock.value = Math.round(elapsed);
      if (time() >= 1) {
        stop();
        save();
      } else request();
    }
    const { projectile: p, target: q, offset: b } = model;
    const count = p.participants.a + q.participants.a;
    // Narrow phones leave the energy to the menu itself.
    say(
      $('setup').querySelector('span'),
      (symbol(p.key) + ' → ' + symbol(q.key)).replaceAll('-', '‑') +
        (innerWidth < 480 ? '' : ' · ' + model.gevPerN + ' GeV/n'),
    );
    say(
      $('distance'),
      model.b.toFixed(2) +
        ' fm · ' +
        b.toFixed(2) +
        (innerWidth < 350 ? ' x touching' : ' x touching distance'),
    );
    offset.setAttribute(
      'aria-valuetext',
      model.b.toFixed(2) + ' femtometers, ' + b.toFixed(2) + ' times the sum of radii',
    );
    const illustrate = hasDiagram() && !hold;
    const fraction = illustrate ? Math.min(1, time() / 0.4) : time();
    const split = illustrate ? Math.max(0, (time() - 0.45) / 0.55) : 0;
    const instant = fraction === 1 ? end : begin + (end - begin) * fraction;
    const ys = (instant - (path.contactTime ?? 0)) * 1e24;
    for (const key of ['lab', 'cm']) $(key).setAttribute('aria-pressed', observer === key);
    const clockText = (ys > 0.05 ? '+' : '') + (Math.abs(ys) < 0.05 ? 0 : ys).toFixed(1) + ' ys';
    say($('time'), split > 0 ? 'Diagram' : clockText);
    clock.setAttribute(
      'aria-valuetext',
      ys.toFixed(1) + ' yoctoseconds from ' + (b > 1 ? 'nominal closest approach' : 'contact'),
    );
    if (split > 0) {
      clock.setAttribute('aria-valuetext', 'Illustrative separation after first contact');
    }
    clock.style.setProperty('--contact', illustrate ? '40%' : '-10%');
    for (const r of [offset, clock])
      r.style.setProperty('--progress', (100 * r.valueAsNumber) / Number(r.max) + '%');
    $('counts').hidden = $('nucleonKey').hidden = path.curved;
    $('chargeKey').hidden = $('scaleToggle').hidden = $('scale').hidden = !path.curved;
    $('scaleToggle').textContent = magnify ? 'Show true bend' : 'Magnify bend';
    $('space').ariaLabel = path.curved
      ? 'Coulomb deflection. Drag to rotate, scroll to zoom.'
      : 'Nuclear geometry. Drag to rotate, scroll to zoom. Shift-drag to pan. Select a nucleon to follow it.';
    $('counts').textContent = count + ' of ' + (p.a + q.a) + ' overlap';
    const [title, hint] = describe(b, count, p, q, split);
    if (b > 1) $('toAim').setAttribute('aria-current', 'page');
    else $('toAim').removeAttribute('aria-current');
    if ($('phase').textContent !== title) $('phase').textContent = title;
    $('hint').textContent =
      only === 'outside'
        ? 'Spectators only. Their final fragments are unknown.'
        : only
          ? 'Only nucleons in the projected overlap are visible.'
          : hint;
    if (selected >= 0) {
      const side = selected < p.a ? p : q;
      const n = side.nucleons[selected < p.a ? selected : selected - p.a];
      $('hint').textContent =
        side.name +
        ' · ' +
        (n.proton ? 'Proton' : 'Neutron') +
        (path.curved ? '' : ' · ' + (n.participant ? 'Participant' : 'Spectator'));
    }

    view.draw(model, path, begin, end, instant, selected, only, split, magnify);
  }
  function changeModel(p, q, e) {
    model = encounter(p, q, offset.valueAsNumber / 100, e, seed);
    path = motion(model, observer);
    if (!model.projectile.participants.a && !model.target.participants.a) only = false;
    request();
  }
  function modal(id, title) {
    stop();
    save();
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
    if (time() === 1) clock.value = 0;
    seed = pendingSeed;
    selected = -1;
    only = false;
    changeModel($('ion').value, $('material').value, Number(energy.value));
    dialog.close();
    save();
  };
  $('how').onclick = () => {
    $('scale').textContent = magnify ? 'Show true bend' : 'Magnify bend';
    $('holdFraming').hidden = !hasDiagram();
    $('holdFraming').textContent = hold ? 'Show separation' : 'Hold at contact';
    modal('explain', 'How to read this view');
  };
  $('holdFraming').onclick = () => {
    // Keep the same instant on the approach. A diagram has no physical
    // time, so returning from one shows the last modeled instant.
    clock.value = hold ? time() * 400 : Math.min(1, time() / 0.4) * 1000;
    hold = !hold;
    dialog.close();
    save();
    request();
  };
  $('scaleToggle').onclick = $('scale').onclick = () => {
    magnify = !magnify;
    dialog.close();
    request();
    save();
  };
  $('more').onclick = () => modal('next', 'Beyond geometry');
  let wallTick = 0;
  function wallFrame() {
    const r = $('record'),
      u = r.valueAsNumber / 1000;
    r.style.setProperty('--progress', u * 100 + '%');
    const t = drawWall($('slice'), u);
    r.setAttribute('aria-valuetext', t.toFixed(3) + ' nanoseconds');
    say($('wallTime'), t.toFixed(3) + ' ns');
    $('total').textContent =
      tally.timesNs.filter((v) => v <= t).length.toLocaleString('en-US') + ' secondaries so far';
    $('eventText').textContent =
      t < tally.impactNs
        ? 'Ionization frees electrons before iron strikes a nucleus.'
        : u < 0.58
          ? '38 direct products include magnesium-25 and eight neutrons.'
          : '3D shows the iron and 331 secondaries. This total includes short tracks too.';
  }
  function pauseWall() {
    cancelAnimationFrame(wallTick);
    wallTick = 0;
    $('runWall').textContent = $('record').valueAsNumber === 1000 ? 'Replay' : 'Play';
    $('runWall').setAttribute('aria-label', $('runWall').textContent + ' wall event');
  }
  function playWall() {
    if (wallTick) return pauseWall();
    const r = $('record');
    if (r.valueAsNumber === 1000) r.value = 0;
    const start = performance.now() - r.valueAsNumber * 10;
    $('runWall').textContent = 'Pause';
    $('runWall').setAttribute('aria-label', 'Pause wall event');
    function advance(now) {
      r.value = (now - start) / 10;
      wallFrame();
      if (r.valueAsNumber === 1000) pauseWall();
      else wallTick = requestAnimationFrame(advance);
    }
    wallTick = requestAnimationFrame(advance);
  }
  const openWall = ($('example').onclick = () => {
    modal('compare', 'ISS wall model');
    $('record').value = 0;
    wallFrame();
    save();
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) playWall();
  });
  dialog.onclose = () => {
    pauseWall();
    if (params.get('replay') === 'wall' && params.get('return') === 'events' && !$('compare').hidden) {
      location.replace($('eventsLink').href);
      return;
    }
    save();
  };
  $('runWall').onclick = playWall;
  $('record').oninput = () => {
    pauseWall();
    wallFrame();
  };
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
  let restart = false;
  offset.oninput = () => {
    restart ||= running;
    if (restart || time() === 1) clock.value = 0;
    selected = -1;
    stop();
    only = false;
    changeModel(model.projectile.key, model.target.key, model.gevPerN);
  };
  clock.oninput = () => {
    stop();
    selected = -1;
    request();
  };
  offset.onchange = () => {
    save();
    if (restart) toggle();
    restart = false;
  };
  clock.onchange = save;
  $('play').onclick = toggle;
  camera.onchange = changeView;
  $('reset').onclick = () => {
    selected = -1;
    only = false;
    camera.value = path.curved ? 'side' : 'beam';
    changeView();
  };
  document.addEventListener('keydown', (e) => {
    if (document.querySelector('dialog[open]') || e.target.closest('input,button,a,select')) return;
    if (e.code === 'Space') {
      e.preventDefault();
      toggle();
    }
    if (e.key === 'Escape') pick(-1);
    if (e.key === '+' || e.key === '=') view.zoom(1.2);
    if (e.key === '-') view.zoom(1 / 1.2);
  });
  document.addEventListener('site-menu-open', stop);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      stop();
      pauseWall();
    }
  });
  stop();
  changeView();
  if (params.get('replay') === 'wall') openWall();
  else if (playPass && !reduced) toggle();
  document.fonts.ready.then(request);
}
