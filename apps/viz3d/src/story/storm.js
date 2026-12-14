/**
 * A guided view of the existing transport model. During the compressed EUV
 * illustration the event clock is held at onset. After release both the
 * particles and the readout use the same elapsed simulation seconds.
 */
import { stormLabels } from './storm-labels.js';
import { R_SUN_AU } from '../astro.js';
import { ease, logMix } from '../scene/motion.js';
import { rsApp } from '../now/rsapp.js';
import { hideTip } from '../ui.js';

const APPROACH = 2.8,
  ONSET = 7,
  END = 25;
const clamp = (x) => Math.min(1, Math.max(0, x));
const pad = (n) => String(n).padStart(2, '0');

/** The playback rate ramps continuously from zero to 600 simulated seconds/s. */
export function stormSample(t) {
  const after = Math.max(0, t - ONSET);
  const tau = 3600 * (after / 18) ** 3;
  const pull = ease(clamp(after / 10));
  const flash = after ? (1 - Math.exp(-after * 18)) * Math.exp(-after * 1.25) : 0;
  return { tau, pull, flash };
}
/** Shift the aim onto the active limb. Portrait keeps the footpoints in frame. */
export function limbCamera(t, aspect) {
  const push = ease(clamp((t - APPROACH) / 3.2)) * (1 - ease(clamp((t - ONSET - 0.25) / 3.5)));
  return { push, distance: Math.max(1.54, 0.88 / aspect) * R_SUN_AU, offset: 1.1 * R_SUN_AU * push };
}
const captions = [
  [0, 'Watch the active region on the Sun.'],
  [APPROACH, 'Before some flares, hot loops flicker in extreme ultraviolet light.'],
  [ONSET, 'The flare releases a burst of light.'],
  [10.4, 'The violet dots are photons. They reach Earth in about eight minutes.'],
  [14.3, 'Neutrons carry no charge. They fly straight through magnetic fields.'],
  [19.3, 'The orange protons are charged. See how the Sun’s magnetic field bends their path?'],
];
export function installStorm(app) {
  const { st, $ } = app;
  const { camera, canvas } = app.three;
  const mark = stormLabels(app);
  let stage = 0;
  const panel = $('storm-guide');
  const play = $('storm-play');
  let active = false,
    elapsed = 0,
    flash = 0,
    startAz = 0,
    endAz = 0;
  const framing = () => Math.max(1, canvas.clientHeight / Math.max(1, canvas.clientWidth));
  const wide = () => 3.12 * framing();
  const close = () => 4.45 * R_SUN_AU * Math.max(1, framing() * 0.69);
  const overview = () => app.flyTo('sun', { instant: true, dist: wide(), az: endAz, el: -54 });
  function stop() {
    if (!active) return;
    app.cancelProbe({ play: false });
    active = false;
    flash = 0;
    panel.hidden = true;
    document.body.classList.remove('storm-view');
    app.emphasize(null);
    app.store.touch('cam');
    if (panel.contains(document.activeElement)) canvas.focus({ preventScroll: true });
  }
  function skip() {
    stop();
    overview();
  }
  function start() {
    stop();
    if (app.tour) app.endTour({ restore: false });
    app.coach.hide();
    app.closeCard();
    app.setLeft(false);
    app.drawer.close();
    hideTip();
    app.setPlaying(true);
    // Keep the source on the upper limb, then turn to put Earth to the right.
    endAz = (st.event.lonSrc * 180) / Math.PI - st.event.west - 90;
    startAz = (st.event.lonSrc * 180) / Math.PI;
    while (endAz - startAz > 180) endAz -= 360;
    while (endAz - startAz < -180) endAz += 360;
    if (app.reducedMotion) return overview();
    elapsed = 0;
    app.flyTo('sun', { dist: close(), az: startAz, el: -64, dur: APPROACH });
    active = true;
    panel.hidden = false;
    document.body.classList.add('storm-view');
    play.focus({ preventScroll: true });
    update(0);
  }
  function update(dt) {
    if (st.playing && app.sampling.enabled()) app.cancelProbe({ play: false });
    if (st.playing) elapsed = Math.min(END, elapsed + dt);
    const sample = stormSample(elapsed);
    st.ms = st.event.t0 + sample.tau * 1000;
    flash = sample.flash;
    const index = captions.findLastIndex(([start]) => elapsed >= start);
    stage = index;
    const sec = Math.floor(sample.tau);
    const tag =
      elapsed < ONSET
        ? 'Illustration · hours compressed'
        : `Simulation · T+${pad(Math.floor(sec / 3600))}:${pad(Math.floor(sec / 60) % 60)}:${pad(sec % 60)}`;
    if ($('storm-clock').textContent !== tag) $('storm-clock').textContent = tag;
    if ($('storm-copy').textContent !== captions[index][1]) {
      $('storm-copy').textContent = captions[index][1];
      app.emphasize(index < 3 ? null : [['flare', 'sn', 'sep'][index - 3]], { strength: 0.75, dim: 0.26 });
    }
    const action = st.playing ? 'Pause' : 'Play';
    if (play.textContent !== action) play.textContent = action;
    $('storm-progress').style.transform = `scaleX(${clamp(elapsed / END)})`;
    if (elapsed >= END) stop();
  }
  function frame() {
    if (!active || app.flight) return;
    const { pull } = stormSample(elapsed);
    const drift = ease(clamp((elapsed - APPROACH) / (ONSET - APPROACH)));
    const yaw = startAz - 8 * drift;
    const az = ((yaw + (endAz - yaw) * pull) * Math.PI) / 180;
    const { push, distance, offset } = limbCamera(elapsed, 1 / framing());
    const el = ((-64 - 18 * push + 10 * pull) * Math.PI) / 180;
    const d = logMix(logMix(close(), distance, push), wide(), pull);
    app.origin[0] = Math.cos(st.event.lonSrc) * offset;
    app.origin[1] = Math.sin(st.event.lonSrc) * offset;
    camera.position
      .set(Math.cos(az) * Math.cos(el), Math.sin(az) * Math.cos(el), Math.sin(el))
      .multiplyScalar(d);
  }
  play.onclick = () => app.togglePlay();
  $('storm-skip').onclick = skip;
  rsApp().actions.storm = () => app.applyPreset('Solar storm');
  app.storm = {
    get active() {
      return active;
    },
    get elapsed() {
      return elapsed;
    },
    get flash() {
      return flash;
    },
    label({ tau, lonSrc }) {
      if (active) mark(stage, tau, lonSrc);
    },
    start,
    stop,
    update,
    frame,
    skip,
  };
}
