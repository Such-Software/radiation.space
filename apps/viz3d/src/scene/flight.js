/**
 * The camera's focus and flights: the places it can fly to, the flight itself, following an orbit
 * with a chase camera, and the free view. The scene is drawn around a floating origin at the focus
 * (`origin`, heliocentric AU), which a flight carries from one place to the next. Frame steps 4
 * (the free view's pan), 6 (the focus, the follow offset and the flight) and 7 (the chase camera).
 */
import * as THREE from 'three';
import { PLANETS, helio, R_E_AU, R_SUN_AU, MOON } from '../astro.js';
import { PROBE_BY_KEY } from '../spacecraft.js';
import { ORBIT_BY_KEY } from '../orbits.js';
import { moonPos, probePos } from './probes3d.js';
import { flightFrame } from './motion.js';
import { expose } from '../app.js';

const D2R = Math.PI / 180;

/**
 * Install the flights on the app: publishes origin, NAV, isProbe, bodyPos, bodyRadiusAU, flyTo,
 * freeView, camView, follow, stopFollow, and the running flight and chase direction (flight, prevU).
 */
export function installFlight(app) {
  const { st } = app;
  const { camera, controls } = app.three;
  let prevU = null;
  const q3 = new THREE.Quaternion();
  const origin = [0, 0, 0];
  let flight = null;
  const NAV = [
    { key: 'sun', name: 'Sun' },
    ...PLANETS.flatMap((p) => (p.key === 'earth' ? [p, MOON] : [p])).map((p) => ({
      key: p.key,
      name: p.name,
    })),
  ];
  const isProbe = (key) => Object.hasOwn(PROBE_BY_KEY, key);
  const bodyPos = (key) =>
    key === 'sun'
      ? [0, 0, 0]
      : key === 'free'
        ? [...st.free]
        : key === 'moon'
          ? moonPos(st.ms)
          : isProbe(key)
            ? probePos(key, st.ms) || helio('earth', st.ms)
            : helio(key, st.ms);
  const bodyRadiusAU = (key) =>
    key === 'sun'
      ? R_SUN_AU
      : key === 'earth'
        ? R_E_AU
        : key === 'free'
          ? 1e-6
          : isProbe(key)
            ? 1e-7
            : app.bodies[key].r_AU;
  function defaultDist(key) {
    if (key === 'earth') return 30 * R_E_AU;
    if (key === 'sun') return 3.2;
    if (isProbe(key)) return 0.35;
    if (key === 'free') return 0.004;
    // Frame the whole day side on the smaller axis, including Saturn's rings.
    const { clientWidth: w, clientHeight: h } = app.three.canvas;
    const span = key === 'saturn' ? 9.8 : 5.3;
    return span * bodyRadiusAU(key) * Math.max(1, h / Math.max(1, w));
  }
  function planetView(key) {
    const sun = new THREE.Vector3(...bodyPos(key)).negate().normalize();
    const up = new THREE.Vector3(0, 0, 1);
    sun.applyAxisAngle(up, -0.54);
    // Keep the rings open to view even around Saturn's equinoxes.
    if (key === 'saturn') {
      up.applyQuaternion(app.bodies[key].group.quaternion);
      const angle = sun.dot(up);
      if (Math.abs(angle) < 0.44) sun.addScaledVector(up, (angle < 0 ? -0.5 : 0.5) - angle);
    } else sun.addScaledVector(up, 0.22);
    return sun.normalize();
  }
  /** Unit vector a fraction k of the way from a to b along the great circle between them. */
  function slerpDir(a, b, k) {
    const ang = a.angleTo(b);
    if (ang < 1e-6) return a.clone();
    const axis = new THREE.Vector3().crossVectors(a, b);
    if (axis.lengthSq() < 1e-12)
      axis.crossVectors(a, Math.abs(a.z) < 0.9 ? camera.up : new THREE.Vector3(1, 0, 0));
    return a.clone().applyAxisAngle(axis.normalize(), ang * k);
  }
  const dirFrom = (az, el) =>
    new THREE.Vector3(
      Math.cos(el * D2R) * Math.cos(az * D2R),
      Math.cos(el * D2R) * Math.sin(az * D2R),
      Math.sin(el * D2R),
    );
  /**
   * A probe is seen from its sunlit side, a little off the Sun line and above the ecliptic, so the
   * dish (which faces Earth, close to the Sun's direction this far out) shows its lit face.
   */
  function probeViewDir(pos) {
    const s = new THREE.Vector3(-pos[0], -pos[1], -pos[2]).normalize(),
      up = new THREE.Vector3(0, 0, 1),
      side = new THREE.Vector3().crossVectors(s, up).normalize();
    return s.multiplyScalar(0.72).addScaledVector(side, 0.6).addScaledVector(up, 0.35).normalize();
  }
  function flyTo(key, { dist, az, el, instant = false, dur = 1.8, onDone = null } = {}) {
    app.storm?.stop();
    app.cancelProbe();
    controls.enabled = true;
    app.cancelZoom();
    instant ||= app.reducedMotion;
    if (st.follow) {
      st.follow = null;
      prevU = null;
      app.probe.setFollowing(false);
    }
    st.pin = null;
    st.focus = key;
    controls.enablePan = key === 'free';
    const d1 = dist || defaultDist(key);
    const dir1 =
      az !== undefined
        ? dirFrom(az, el ?? 20)
        : isProbe(key) && probePos(key, st.ms)
          ? probeViewDir(probePos(key, st.ms))
          : !dist && Object.hasOwn(app.bodies, key)
            ? planetView(key)
            : camera.position.clone().normalize();
    if (instant) {
      const o = bodyPos(key);
      origin[0] = o[0];
      origin[1] = o[1];
      origin[2] = o[2];
      camera.position.copy(dir1.multiplyScalar(d1));
      flight = null;
    } else
      flight = {
        t: 0,
        o0: [...origin],
        d0: camera.position.length(),
        d1,
        dir0: camera.position.clone().normalize(),
        dir1,
        dur,
        onDone,
      };
    if (key !== 'free') app.probe.setLocation(key);
    app.syncNav();
    app.store.touch('focus', { nav: true });
  }
  /** Detach the camera from the focused body where it is now; the probe stays where it was. */
  function freeView() {
    if (st.focus === 'free' && !st.follow) return;
    st.free = [...origin];
    flyTo('free', { dist: camera.position.length(), instant: true, keepDir: true });
  }
  /** The camera around the focus as a link keeps it: where a running flight will end, else where it is. */
  function camView() {
    const v = flight ? flight.dir1.clone().multiplyScalar(flight.d1) : camera.position;
    const dist = v.length();
    return {
      dist,
      az: Math.atan2(v.y, v.x) / D2R,
      el: Math.asin(Math.max(-1, Math.min(1, v.z / dist))) / D2R,
    };
  }
  function follow(key, { instant = false } = {}) {
    const o = ORBIT_BY_KEY[key];
    if (!o) return;
    app.storm?.stop();
    app.cancelProbe();
    controls.enabled = true;
    app.cancelZoom();
    instant ||= app.reducedMotion;
    if (st.orbit !== key) {
      st.orbit = key;
      app.probe.setOrbit(key);
    }
    if (st.focus !== 'earth') {
      st.focus = 'earth';
      app.probe.setLocation('earth');
    }
    st.follow = key;
    prevU = null;
    if (st.rate > app.followRate(key)) app.setRate(app.followRate(key));
    const p0 = app.satEcl(key, st.ms, 1),
      p1 = app.satEcl(key, st.ms + 1000, 1),
      r = Math.hypot(...p0);
    const u = new THREE.Vector3(...p0).normalize(),
      v = new THREE.Vector3(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]).normalize();
    const dir1 = u.multiplyScalar(0.62).addScaledVector(v, -0.78).normalize(); // behind and above the spacecraft
    const d1 = Math.max(0.3, 0.16 * r) * R_E_AU;
    if (instant) {
      flight = null;
      camera.position.copy(dir1.multiplyScalar(d1));
    } else
      flight = {
        t: 0,
        o0: [...origin],
        d0: camera.position.length(),
        d1,
        dir0: camera.position.clone().normalize(),
        dir1,
      };
    app.probe.setFollowing(true);
    app.syncNav();
    app.store.touch('follow', { nav: true });
  }
  function stopFollow() {
    if (!st.follow) return;
    flyTo('earth', { dist: 12 * R_E_AU });
  }
  /** Frame step 4: in the free view, a pan moves the view center and the target returns to the origin. */
  function pan() {
    if (st.focus === 'free' && controls.target.lengthSq() > 0) {
      for (let i = 0; i < 3; i++) st.free[i] += controls.target.getComponent(i);
      camera.position.sub(controls.target);
      controls.target.set(0, 0, 0);
    }
  }
  /** Frame step 6: the focus (offset to the spacecraft when following), and the flight toward it. */
  function track(F) {
    const { pos, dt } = F;
    let tgt = pos[st.focus];
    let satOff = null;
    if (st.follow) {
      satOff = app.satEcl(st.follow, st.ms, R_E_AU * app.prevSE);
      tgt = [tgt[0] + satOff[0], tgt[1] + satOff[1], tgt[2] + satOff[2]];
    }
    if (flight) {
      if (!app.storm.active || st.playing) flight.t = Math.min(1, flight.t + dt / (flight.dur || 1.8));
      const span = Math.hypot(...tgt.map((x, i) => x - flight.o0[i]));
      const { k, move, distance } = flightFrame(flight.t, flight.d0, flight.d1, span);
      for (let i = 0; i < 3; i++) origin[i] = flight.o0[i] + (tgt[i] - flight.o0[i]) * move;
      camera.position.copy(slerpDir(flight.dir0, flight.dir1, k).multiplyScalar(distance));
      controls.enabled = false;
      if (flight.t >= 1) {
        const done = flight.onDone;
        flight = null;
        controls.enabled = true;
        if (done) done();
      }
    } else {
      origin[0] = tgt[0];
      origin[1] = tgt[1];
      origin[2] = tgt[2];
    }
    app.storm.frame();
    Object.assign(F, { tgt, satOff });
  }
  /** Frame step 7: the chase camera turns with the spacecraft around Earth. */
  function chase(F) {
    const { satOff } = F;
    if (satOff) {
      // chase camera: rotate the view with the spacecraft around Earth
      const u = new THREE.Vector3(...satOff).normalize();
      if (prevU && !flight) camera.position.applyQuaternion(q3.setFromUnitVectors(prevU, u));
      prevU = u;
    }
  }
  function interruptFlight() {
    if (!flight && !app.storm?.active) return;
    app.storm?.stop();
    flight = null;
    controls.enabled = true;
    const goal = bodyPos(st.focus);
    if (st.follow || goal.some((x, i) => x !== origin[i])) {
      st.free = [...origin];
      flyTo('free', { dist: camera.position.length(), instant: true });
    }
  }
  const api = {
    interruptFlight,
    origin,
    NAV,
    isProbe,
    bodyPos,
    bodyRadiusAU,
    flyTo,
    freeView,
    camView,
    follow,
    stopFollow,
  };
  Object.assign(app, api);
  expose(app, {
    flight: { get: () => flight, set: (v) => (flight = v) },
    prevU: { get: () => prevU, set: (v) => (prevU = v) },
  });
  return { ...api, pan, track, chase };
}
