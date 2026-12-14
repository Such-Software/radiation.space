/**
 * The mission, played: launch, the cruise with its storms and two course corrections, the
 * aerocapture, then a result for the screens to show.
 *
 * Fixed-step update at 120 Hz, render on animation frames, pause when hidden. The sim (sim/run.js)
 * keeps the dose; the scenes (cabin, course correction, aerocapture) are drawn on one canvas, the
 * minimap on its own.
 */
import { setting } from '../settings.js';
import { show } from '../show.js';
import { flightNotes } from '../ui/flight-notes.js';
import { Run } from '../sim/run.js';
import { alertNote } from '../sim/storms.js';
import { tcmStart, tcmStep, tcmAssist, tcmMiss } from '../sim/tcm.js';
import { aeroStart, aeroStep, aeroAssist } from '../sim/aero.js';
import { fmt2 } from '../sim/score.js';
import { Cabin } from './cabin.js';
import { createInput } from './input.js';
import { createCabinRenderer } from './render.js';
import { createMap } from './map.js';
import { createTcmRenderer } from './tcm.js';
import { createAeroRenderer } from './aero.js';
import { createHud, dateText } from './hud.js';
import { W, H, inShelter } from './ship.js';
import { palette, fit, worldView } from './view.js';

const $ = (id) => document.getElementById(id);
const STEP = 1 / 120;
/** Seconds an all-clear debrief stays up before a course correction may take the screen. */
const DEBRIEF_SEC = 4.5;
/** A scene's opening card: how long it stays, and how soon a key or a touch may close it. */
const INTRO_SEC = 3.6;
const INTRO_MIN_SEC = 1.1;
/** The last pointer pressed anywhere on the page was a finger (the Launch button counts). */
let touchSeen = false;
window.addEventListener('pointerdown', (e) => (touchSeen = e.pointerType === 'touch'), {
  capture: true,
  passive: true,
});
const coarse = () => touchSeen || !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
/** How to steer up and down, for the controls this device has. */
const HOW_UP_DOWN = () =>
  coarse()
    ? 'with a drag up or down anywhere'
    : 'with <kbd>↑</kbd> <kbd>↓</kbd> (or hold the mouse above or below the ship)';
const SKIP_HINT = () => `<p class="skip">${coarse() ? 'Touch' : 'Press a key'} to start</p>`;

/**
 * Play a plan.
 * @param {object} plan from planMission
 * @param {{assist: boolean, reduced: boolean, onQuit: Function, onDone: Function, onReal: Function,
 *   setAssist: Function, setReduced: Function}} o
 */
export function play(plan, o) {
  const C = palette();
  const stage = $('stage'),
    mapCv = $('map');
  const ctx = stage.getContext('2d'),
    mctx = mapCv.getContext('2d');
  const input = createInput(stage);
  const hud = createHud();
  const cabinR = createCabinRenderer(C);
  const map = createMap(C);
  const tcmR = createTcmRenderer(C);
  const aeroR = createAeroRenderer(C);
  const opt = { assist: !!o.assist, reduced: !!o.reduced };
  const run = new Run(plan, { reduced: opt.reduced });
  const cabin = new Cabin(plan, run, { seed: Number(plan.seed) || 1 });

  let scene = 'launch';
  let sceneT = 0;
  let time = 0;
  let paused = false;
  let ended = false;
  let mapBig = false;
  let wantFF = false;
  let firstFull = true;
  let firstStorm = true;
  let lastBloom = -10;
  let tcm = null;
  let tcmN = 0;
  let fuel = setting('tcm').fuelStart;
  const tcms = [];
  let aero = null;
  let entryErr = 0;
  let overlayUntil = 0;
  let pendingTcm = null; // a course correction waiting for the storm's debrief to be read
  let pendingArrive = false; // the arrival, waiting the same way
  let clearAt = -10; // play time of the last all clear
  let skipAt = -Infinity; // play time of the last fresh key press or touch
  let hudT = 0;
  let raf = 0;
  let last = performance.now();
  let acc = 0;
  let view = null;
  let box = null;

  const haptic = (ms) => {
    if (opt.reduced) return;
    try {
      const shell = window.RadiationSpaceShell;
      if (shell && typeof shell.haptic === 'function') shell.haptic(ms > 12 ? 'medium' : 'light');
      else if (navigator.vibrate) navigator.vibrate(ms);
    } catch {
      /* no haptics */
    }
  };

  function overlay(html, sec) {
    const el = $('overlay');
    el.innerHTML = html;
    el.hidden = false;
    el.classList.remove('in');
    void el.offsetWidth;
    el.classList.add('in');
    overlayUntil = time + sec;
  }
  const hideOverlay = () => ($('overlay').hidden = true);

  // ------------------------------------------------------------------ controls

  input.on.pause = () => setPaused(!paused);
  input.on.any = () => (skipAt = time);
  input.on.key = (k) => {
    if (paused) return;
    if (k === 'drop') cabin.drop();
    else if (k === 'ff') wantFF = true;
    else if (k === 'map') toggleMap();
  };
  const toggleMap = () => {
    mapBig = !mapBig;
    $('map-btn').classList.toggle('big', mapBig);
    $('map-btn').setAttribute(
      'aria-label',
      mapBig ? 'Shrink the map' : 'Expand the map of the inner solar system',
    );
  };
  $('map-btn').onclick = toggleMap;
  $('ff').onclick = () => (wantFF = true);
  $('h-pause').onclick = () => setPaused(true);
  $('pm-resume').onclick = () => setPaused(false);
  $('pm-quit').onclick = () => {
    stop();
    o.onQuit();
  };
  $('pm-real').onclick = () => o.onReal();
  const syncAssist = () => {
    $('h-assist').setAttribute('aria-pressed', String(opt.assist));
    $('h-assist').classList.toggle('on', opt.assist);
    $('pm-assist').checked = opt.assist;
  };
  $('h-assist').onclick = () => {
    opt.assist = !opt.assist;
    o.setAssist(opt.assist);
    syncAssist();
    hud.narrate(opt.assist ? 'Assist on: the ship flies itself.' : 'Assist off.');
  };
  $('pm-assist').onchange = (e) => {
    opt.assist = e.target.checked;
    o.setAssist(opt.assist);
    syncAssist();
  };
  $('pm-calm').checked = opt.reduced;
  $('pm-calm').onchange = (e) => {
    opt.reduced = e.target.checked;
    run.reduced = opt.reduced;
    o.setReduced(opt.reduced);
  };
  syncAssist();

  const locationNow = () => (inShelter(cabin.me) ? 'shelter' : 'hab');
  function setPaused(p) {
    if (ended) return;
    paused = p;
    $('pausemenu').hidden = !p;
    input.enabled = !p;
    if (p) {
      hud.update(run, plan, { location: locationNow(), frozen: scene !== 'cruise' && scene !== 'launch' });
      $('pm-dose').innerHTML = flightNotes(run, locationNow());
      $('pm-dose').parentElement.open = false;
      $('pm-dose').querySelector('strong').after(document.querySelector('.hud .dbar').cloneNode(true));
      $('pausemenu').scrollTop = 0;
      $('pm-resume').focus();
    } else {
      last = performance.now();
      stage.focus({ preventScroll: true });
    }
  }
  const onVis = () => {
    if (document.visibilityState !== 'visible' && !paused) setPaused(true);
  };
  document.addEventListener('visibilitychange', onVis);

  /** The commander's push, world space, from whichever control is in use. */
  function cabinPush() {
    if (opt.assist) return cabin.assist();
    const k = input.keys();
    if (k.x || k.y) return view.dirToWorld(k);
    const st = input.stick();
    if (st) return view.dirToWorld(st);
    const m = input.mouse();
    if (m) {
      const p = view.toWorld(m.x - box.left, m.y - box.top);
      const dx = p.x - cabin.me.x,
        dy = p.y - cabin.me.y;
      const d = Math.hypot(dx, dy);
      const k2 = Math.min(1, d / 170) / (d || 1);
      return d < 12 ? { x: 0, y: 0 } : { x: dx * k2, y: dy * k2 };
    }
    return { x: 0, y: 0 };
  }

  /** One-axis control, up positive. `refY` is the craft's screen y for the mouse. */
  function axis(refY) {
    const k = input.keys();
    if (k.y) return -k.y;
    const st = input.stick();
    if (st) return -st.y;
    const m = input.mouse();
    if (m) return Math.max(-1, Math.min(1, (refY - (m.y - box.top)) / 90));
    return 0;
  }

  // ------------------------------------------------------------------ events

  const S_WORDS = ['', 'minor', 'moderate', 'strong', 'severe', 'extreme'];
  function onEvent(e) {
    if (e.type === 'flare') {
      const st = e.st;
      hud.banner(`<b>${st.flareClass} flare</b> at ${st.where}`, { kind: 'warn' });
      const mins = Math.round((st.onsetMs - st.flareMs) / 60000);
      const wait =
        mins < 90
          ? `about ${Math.max(10, Math.round(mins / 10) * 10)} minutes`
          : `about ${Math.round(mins / 60)} hours`;
      hud.narrate(
        `${st.flareClass} flare at ${st.where}. First protons expected in ${wait}. Get to the shelter.`,
      );
      if (st.xClass && !opt.reduced && time - lastBloom > 1.5) {
        lastBloom = time;
        const f = $('flash');
        f.classList.remove('on');
        void f.offsetWidth;
        f.classList.add('on');
      }
      haptic(25);
    } else if (e.type === 'alert') {
      const st = e.st;
      cabin.alert(st);
      const note = alertNote(st);
      if (note) hud.banner(note, { kind: 'warn', ms: 4200 });
      if (firstStorm) {
        firstStorm = false;
        hud.coach(
          'Carry water from the rack to the brightest wall. It lets in the most storm protons.',
          9000,
        );
      } else if (st.full && firstFull) {
        hud.coach('Get in early. Most of a storm’s dose arrives after its peak, over a day or more.', 6000);
      }
      if (st.full) firstFull = false;
      hud.narrate(
        `Storm alert, S${st.s} ${S_WORDS[st.s]}. The crew is heading for the shelter. The water rack is in the galley, at the far end.`,
      );
      haptic(30);
    } else if (e.type === 'onset') {
      hud.narrate('First protons. The flux is rising.');
    } else if (e.type === 'peak') {
      hud.narrate(`Peak of the storm, S${e.st.s}. Most of the dose is still to come.`);
    } else if (e.type === 'clear') {
      const d = e.debrief;
      clearAt = time;
      cabin.clear();
      wantFF = false;
      $('ff').hidden = true;
      hud.banner(
        `<b>All clear.</b> This storm: ${show(d.crew, 'mSv', 'model')} to the crew, ${show(d.you, 'mSv', 'model', { about: false })} to you. Without the shelter: ${show(d.noShelter, 'mSv', 'model', { about: false })}.`,
        { kind: 'ok', ms: 6500 },
      );
      hud.narrate(
        `All clear. About ${fmt2(d.crew)} millisieverts to the crew, ${fmt2(d.you)} to you. Without the shelter, about ${fmt2(d.noShelter)}.`,
      );
    } else if (e.type === 'ticker') {
      const a = e.alert;
      hud.ticker(
        `<b>NOAA S${a.s}</b> proton event, ${show(a.peak_pfu, 'pfu', '[ref:swpc_sep_list]')}, ${dateText(a.ms)}. Not counted: its dose is not in our sources.`,
      );
    } else if (e.type === 'tcm') {
      // the clock is held from here; let a fresh debrief stay up long enough to read
      if (time - clearAt < DEBRIEF_SEC) pendingTcm = e.tcm;
      else startTcm(e.tcm);
    } else if (e.type === 'arrive') {
      if (time - clearAt < DEBRIEF_SEC) pendingArrive = true;
      else startArrive();
    }
  }

  // ------------------------------------------------------------------ scenes

  function startArrive() {
    scene = 'arrive';
    sceneT = 0;
    hud.clear();
    overlay(
      `<h3>Arriving at Mars</h3><p>${dateText(plan.arrMs)}. The dose counter stops: no radiation is at stake from here.</p>`,
      2.4,
    );
    if (!mapBig) toggleMap();
  }

  function startTcm(t) {
    tcmN = t.n;
    const prev = tcms[0];
    const spec = t.n === 2 && prev ? { ...t, miss: 0.45 + 0.3 * Math.min(3, prev.miss) } : t;
    tcm = { spec, sim: tcmStart(spec, fuel), burnAngle: t.n === 1 ? 0.32 : -0.28, phase: 'intro' };
    tcmR.reset();
    hud.clear();
    scene = 'tcm';
    sceneT = 0;
    if (mapBig) toggleMap();
    overlay(
      `<h3>Course correction ${t.n} of 2</h3><p>Day ${Math.floor(run.day)}. Turn the nose into the cone ${HOW_UP_DOWN()} and hold it there. The engine lights once you are steady, and its thrust twists the ship: keep the nose in the cone until the burn ends.</p>${SKIP_HINT()}`,
      INTRO_SEC,
    );
    hud.narrate(`Course correction ${t.n} of 2. Turn to the burn attitude and hold it through the burn.`);
  }

  function endTcm() {
    const s = tcm.sim;
    const miss = tcmMiss(s);
    const used = s.fuel0 - s.fuel;
    fuel = s.fuel;
    tcms.push({ n: tcmN, miss, used, late: s.late, x: s.x, y: s.y });
    if (tcmN === 2) entryErr = Math.max(-2.5, Math.min(2.5, -0.9 * s.x + 0.5 * s.y));
    const verdict =
      miss < 0.5
        ? 'Bull’s-eye.'
        : miss < 1
          ? 'On target.'
          : miss < 2
            ? 'Close, but outside the window.'
            : 'Well off the aim.';
    const next =
      tcmN === 1
        ? miss < 1
          ? 'Course correction 2 will only need a trim.'
          : 'Course correction 2 will have more to fix.'
        : miss < 1
          ? 'The entry at Mars will be on the corridor.'
          : entryErr > 0
            ? 'The entry at Mars will be steep: watch the heating.'
            : 'The entry at Mars will be shallow: watch for a skip.';
    tcm.phase = 'result';
    tcm.doneAt = time;
    overlay(
      `<h3 class="${miss < 1 ? 'hit' : 'miss'}">${verdict}</h3><p>${next} Fuel used: ${Math.round(used)}<sup class="gtag">game</sup>.</p>`,
      2.8,
    );
    if (miss < 1) haptic(miss < 0.5 ? 40 : 25);
    hud.narrate(`${verdict} ${next}`);
  }

  function startAero() {
    aero = aeroStart(plan.vinfArr, entryErr);
    aeroR.reset();
    hud.clear();
    scene = 'aero';
    sceneT = 0;
    if (mapBig) toggleMap();
    overlay(
      `<h3>Aerocapture</h3><p>Arriving at ${show(plan.vinfArr, 'km/s', 'trajectory')} over escape speed. One pass through the thin air brakes you into orbit. Steer the lift ${HOW_UP_DOWN()}: stay between the dashed lines until the capture bar is full.</p>${SKIP_HINT()}`,
      INTRO_SEC,
    );
    hud.narrate(
      'Aerocapture. Steer the lift up or down to stay in the corridor until the capture bar is full.',
    );
  }

  function endAero() {
    const a = aero;
    const clean = a.phase === 'captured';
    const msg = clean
      ? '<h3>Captured.</h3><p>In orbit around Mars, on the atmosphere alone.</p>'
      : a.phase === 'skipped'
        ? '<h3>Skipped out.</h3><p>Too shallow: the ship left the atmosphere still too fast. Captured on the backup burn.</p>'
        : '<h3>Too hot.</h3><p>Too deep: the ship pulled up early. Captured on the backup burn.</p>';
    overlay(msg, 2.6);
    hud.narrate(clean ? 'Captured into orbit around Mars.' : 'Captured on the backup burn.');
    scene = 'done';
    sceneT = 0;
  }

  // ------------------------------------------------------------------ loop

  /**
   * Was a key pressed or the screen touched after play time t? A press made before a card was
   * up a moment never closes it, nor does a key held from the scene before (its auto-repeat is
   * not a press).
   */
  const skippedAfter = (t) => skipAt > t;

  /** Is the scene's opening card done: its time is up, or a key or a touch closed it early? */
  function introOver() {
    if (sceneT < INTRO_SEC && !skippedAfter(time - sceneT + INTRO_MIN_SEC)) return false;
    if (overlayUntil) {
      overlayUntil = 0;
      hideOverlay();
    }
    return true;
  }

  function update(dt) {
    time += dt;
    sceneT += dt;
    if (overlayUntil && time > overlayUntil) {
      overlayUntil = 0;
      hideOverlay();
    }
    if (scene === 'launch') {
      if (sceneT > 2.6) {
        scene = 'cruise';
        if (mapBig) toggleMap();
        hud.coach(
          'Float to a glowing station to collect science. The faint gray dots are cosmic rays.',
          6000,
        );
      }
      return;
    }
    if (scene === 'cruise') {
      if (pendingTcm && time - clearAt >= DEBRIEF_SEC) {
        const t = pendingTcm;
        pendingTcm = null;
        startTcm(t);
        return;
      }
      if (pendingArrive && time - clearAt >= DEBRIEF_SEC) {
        pendingArrive = false;
        startArrive();
        return;
      }
      const u = cabinPush();
      const r = cabin.update(dt, u, { assisting: opt.assist });
      if (r.pushed) haptic(6);
      if (r.bumped > 260) haptic(12);
      if (r.grabbed || r.placed != null) haptic(18);
      if (r.placed != null) hud.narrate(`Panel placed. ${run.rack} left in the rack.`);
      const ready = cabin.ready(opt.assist);
      const canFF = cabin.storm && inShelter(cabin.me);
      $('ff').hidden = !canFF || !!run.ff;
      const ff = canFF && (wantFF || ready);
      const ev = run.step(dt, { locs: cabin.locs(), ff });
      if (ev.some((e) => e.type === 'ff')) {
        wantFF = false;
        $('ff').hidden = true;
      }
      for (const e of ev) onEvent(e);
      cabinR.particles(
        dt,
        cabin.storm ? Math.min(1, Math.log10(Math.max(1, run.fluxNow())) / 4) : 0,
        opt.reduced,
      );
      return;
    }
    if (scene === 'tcm') {
      if (tcm.phase === 'intro') {
        if (introOver()) tcm.phase = 'fly';
        return;
      }
      if (tcm.phase === 'fly') {
        const L = tcmR.layout(box);
        const u = opt.assist ? tcmAssist(tcm.sim) : axis(L.ship.y);
        tcmStep(tcm.sim, u, dt);
        if (tcm.sim.phase === 'done') endTcm();
        return;
      }
      if (tcm.phase === 'result' && (!overlayUntil || skippedAfter(tcm.doneAt + 1.4))) {
        hideOverlay();
        overlayUntil = 0;
        scene = 'cruise';
        tcm = null;
        run.resume();
      }
      return;
    }
    if (scene === 'arrive') {
      if (sceneT > 2.6) startAero();
      return;
    }
    if (scene === 'aero') {
      if (!aero.started) {
        if (!introOver()) return;
        aero.started = true;
      }
      const L = aeroR.layout(box);
      const y = L.mid - aero.h * L.k;
      const u = opt.assist ? aeroAssist(aero) : axis(y);
      aeroStep(aero, u, dt * (opt.reduced ? 0.75 : 1));
      if (aero.phase !== 'fly') endAero();
      return;
    }
    if (scene === 'done' && !overlayUntil) finish();
  }

  // The bottom edge the cabin keeps clear for the ticker and the coach (both zoomed on large screens)
  let clearKey = '',
    clearBottom = 12;
  function bottomClear() {
    const key = `${box.w}x${box.h}`;
    if (key !== clearKey) {
      clearKey = key;
      const z = parseFloat(getComputedStyle($('ticker')).zoom) || 1;
      clearBottom = box.w < 700 ? 138 : Math.round(78 * z);
    }
    return clearBottom;
  }

  function render() {
    box = fit(stage);
    const hudH = document.querySelector('.hud').getBoundingClientRect().height;
    if (scene === 'tcm')
      tcmR.draw(ctx, box, { sim: tcm.sim, burnAngle: tcm.burnAngle, time, still: opt.reduced });
    else if (scene === 'aero' || (scene === 'done' && aero))
      aeroR.draw(ctx, box, { sim: aero, time, still: opt.reduced, hudH });
    else {
      view = worldView(box, W, H, { pad: 10, top: hudH + 6, bottom: bottomClear() });
      const stick = input.pointer.active && input.pointer.touch && !opt.assist ? input.pointer : null;
      cabinR.draw(ctx, box, view, {
        cabin,
        run,
        plan,
        time,
        storm: cabin.storm ? Math.min(1, Math.log10(Math.max(1, run.fluxNow())) / 4) : 0,
        still: opt.reduced,
        stick: stick && {
          ox: stick.ox - box.left,
          oy: stick.oy - box.top,
          x: stick.x - box.left,
          y: stick.y - box.top,
        },
      });
    }
    const mb = fit(mapCv);
    map.draw(mctx, mb, {
      plan,
      t: run.t,
      storms: run.active().map((s) => s.st),
      time,
      still: opt.reduced,
      big: mapBig,
      launch: scene === 'launch',
    });
  }

  function frame(now) {
    raf = requestAnimationFrame(frame);
    // state for assistive tech and scripted views
    if (document.body.dataset.scene !== scene) document.body.dataset.scene = scene;
    document.body.dataset.storm = cabin.storm ? '1' : '';
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (!paused) {
      acc += dt;
      let n = 0;
      while (acc >= STEP && n++ < 24) {
        update(STEP);
        acc -= STEP;
        if (ended) return;
      }
      if (n >= 24) acc = 0;
      hudT += dt;
      if (hudT > 0.1) {
        hudT = 0;
        hud.update(run, plan, {
          location: locationNow(),
          frozen: scene === 'tcm' || scene === 'aero' || scene === 'arrive' || scene === 'done',
        });
      }
    }
    render();
  }

  function stop() {
    ended = true;
    cancelAnimationFrame(raf);
    document.removeEventListener('visibilitychange', onVis);
    input.enabled = false;
  }

  function finish() {
    stop();
    o.onDone({
      run,
      science: cabin.science,
      tasks: cabin.tasksDone,
      tcms,
      fuel,
      aero: { phase: aero.phase, clean: aero.phase === 'captured' },
      assist: opt.assist,
    });
  }

  // start
  $('pausemenu').hidden = true;
  $('ff').hidden = true;
  $('banner').hidden = true;
  $('coach').hidden = true;
  $('ticker').innerHTML = '';
  if (!mapBig) toggleMap();
  // The launch map itself explains the transfer. Keep the route unobstructed.
  hideOverlay();
  hud.narrate(`Launch on ${dateText(plan.depMs)}. ${plan.days} days to Mars.`);
  hud.update(run, plan, { location: locationNow() });
  stage.focus({ preventScroll: true });
  raf = requestAnimationFrame(frame);

  return { stop, pause: () => setPaused(true) };
}
