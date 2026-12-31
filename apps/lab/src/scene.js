import { speed as lightSpeed } from './particles.js';
import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const tau = Math.PI * 2;
// View-space rim, soft key and a contact shadow from the local density gradient.
// A gold rim encodes overlap even on the dark hemisphere.
const material = new T.ShaderMaterial({
  vertexShader: `
 attribute vec3 shade;
 attribute vec3 mark;
 varying vec3 n,tag,occlusion;
 void main(){
  n=normalMatrix*(normal/vec3(instanceMatrix[0].x,instanceMatrix[1].y,instanceMatrix[2].z));
  tag=mark;
  occlusion=normalMatrix*shade;
  gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
 }`,
  fragmentShader: `
 varying vec3 n,tag,occlusion;
 void main(){
 vec3 v=normalize(n);
 vec3 l=normalize(vec3(-.45,.72,.61));
 float rim=1.-max(0.,v.z);
 float key=clamp(dot(v,l)*.63+.4,0.,1.);
 float ao=clamp(.90+dot(v,occlusion)*.38,.27,1.);
 vec3 base=mix(vec3(.065,.44,.91),vec3(.99,.155,.105),tag.x);
 vec3 light=mix(vec3(.48,.82,1.),vec3(1.,.54,.31),tag.x);
 vec3 rgb=(base*(.09+key*.73)+light*(.22*pow(key,5.)))*ao;
 rgb+=vec3(.23,.35,.65)*pow(rim,2.)+light*.45*pow(rim,5.);
 rgb+=vec3(.41,.46,.48)*pow(max(dot(v,normalize(l+vec3(0.,0.,1.))),0.),38.);
 rgb+=vec3(.28,.31,.38)*pow(max(dot(v,normalize(vec3(.5,-.64,.33))),0.),14.);
 rgb+=light*.15*pow(max(0.,v.y),3.);
 rgb=mix(rgb,vec3(1.,.69,.16),tag.y*smoothstep(.25,.62,rim));
 rgb+=tag.z*vec3(.8,1.,.9)*(.2+1.4*smoothstep(.22,.72,rim));
 gl_FragColor=vec4(rgb,1.);
 }`,
});
const sphere = new T.SphereGeometry(1, 44, 30);
const capacity = 112;
const tags = new T.InstancedBufferAttribute(new Float32Array(capacity * 3), 3);
const shades = new T.InstancedBufferAttribute(new Float32Array(capacity * 3), 3);
sphere.setAttribute('mark', tags);
sphere.setAttribute('shade', shades);

export function createView(stage, redraw, onPick) {
  const screen = document.querySelector('#space'),
    bg = document.querySelector('#field').getContext('2d'),
    ink = document.querySelector('#ink').getContext('2d');
  const gl = screen.getContext('webgl2', { alpha: true, antialias: true });
  const renderer = gl && new T.WebGLRenderer({ canvas: screen, context: gl, alpha: true, antialias: true });
  document.querySelector('#fallback').hidden = !!gl;
  const world = new T.Scene(),
    camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 300);
  const mesh = new T.InstancedMesh(sphere, material, capacity);
  mesh.frustumCulled = false;
  world.add(mesh);
  camera.position.set(0, 0, 80);
  const orbit = new OrbitControls(camera, screen);
  orbit.minZoom = 0.5;
  orbit.maxZoom = 4;
  orbit.screenSpacePanning = true;
  orbit.zoomSpeed = 0.85;
  orbit.addEventListener('change', redraw);
  let w,
    h,
    unit,
    beam = false,
    points = [],
    start,
    previous = null,
    flight;
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const tmp = new T.Vector3(),
    matrix = new T.Matrix4();
  function project(x, y, z) {
    tmp.set(x, y, z).project(camera);
    return { x: ((tmp.x + 1) * w) / 2, y: ((1 - tmp.y) * h) / 2, depth: tmp.z };
  }
  function reset(mode) {
    const from = camera.quaternion.clone(),
      zoom = camera.zoom,
      center = orbit.target.clone();
    orbit.target.set(0, 0, 0);
    camera.zoom = 1;
    camera.position
      .set(...{ beam: [-1, 0, 0], side: [0, 0, 1], top: [0, 1, 0.0001], orbit: [0.36, -0.16, 1] }[mode])
      .setLength(80);
    orbit.update();
    flight =
      previous && !still.matches
        ? { from, center, zoom, to: camera.quaternion.clone(), start: performance.now() }
        : null;
    orbit.enabled = !flight;
    redraw();
  }
  function resize() {
    w = stage.clientWidth;
    h = stage.clientHeight;
    const ratio = Math.min(2, devicePixelRatio);
    renderer?.setPixelRatio(ratio);
    renderer?.setSize(w, h, false);
    for (const ctx of [ink, bg]) {
      ctx.canvas.width = Math.round(w * ratio);
      ctx.canvas.height = Math.round(h * ratio);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    }

    redraw();
  }
  new ResizeObserver(resize).observe(stage);
  resize();
  screen.addEventListener('pointerdown', (e) => {
    start = [e.clientX, e.clientY];
  });
  screen.addEventListener('pointerup', (e) => {
    if (!start || Math.hypot(e.clientX - start[0], e.clientY - start[1]) > 5) return;
    const rect = screen.getBoundingClientRect();
    const candidates = points
      .map((p) => ({ ...p, d: Math.hypot(p.x - e.clientX + rect.left, p.y - e.clientY + rect.top) }))
      .filter((p) => p.d < Math.max(11, p.radius))
      .sort((a, b) => (beam ? a.d - b.d : a.depth - b.depth));
    onPick(candidates[0]?.i ?? -1);
  });
  function line(ctx, a, b, color, width = 1, dash = []) {
    ctx.strokeStyle = color;
    ctx.setLineDash(dash);
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  function circle(ctx, c, r, fill, stroke, weight = 1) {
    ctx.beginPath();
    ctx.arc(c.x, c.y, r, 0, tau);
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.lineWidth = weight;
      ctx.strokeStyle = stroke;
      ctx.stroke();
    }
  }
  function glow(c, r, color) {
    const g = bg.createRadialGradient(c.x, c.y, 0, c.x, c.y, r);
    g.addColorStop(0, color + '78');
    g.addColorStop(0.55, color + '26');
    g.addColorStop(1, color + '00');
    circle(bg, c, r, g);
  }
  const stars = Array.from({ length: 520 }, (_, i) => [
    0.5 + 0.5 * Math.sin(i * 17.17) * Math.cos(i * 0.77),
    (i * 1.618) % 1,
    0.34 + (i % 9) / 14,
  ]);
  function draw(event, path, begin, end, t, selected, only, split, magnify) {
    if (!w || !h) return;

    if (flight) {
      const u = Math.min(1, (performance.now() - flight.start) / 680);
      const smooth = u * u * (3 - 2 * u);

      camera.quaternion.slerpQuaternions(flight.from, flight.to, smooth);
      camera.position
        .set(0, 0, 80)
        .applyQuaternion(camera.quaternion)
        .addScaledVector(flight.center, 1 - smooth);
      camera.zoom = flight.zoom + (1 - flight.zoom) * smooth;
      if (u === 1) {
        flight = null;
        orbit.enabled = true;
      }
      redraw();
    }
    const p = event.projectile,
      q = event.target,
      r = p.r + q.r;
    const state = path.at(t),
      bodies = [state.projectile, state.target];
    const last = path.at(end);
    // Apply the same displacement gain to both ions, relative to their
    // incoming asymptotes. Never magnify the impact parameter or the speed.
    const gain =
      path.curved && magnify
        ? Math.max(
            1,
            Number(((0.94 * r) / Math.max(last.projectile.y - event.b, -last.target.y)).toPrecision(2)),
          )
        : 1;
    const lift = (a, k) => (k ? 0 : event.b) + gain * (a.y - (k ? 0 : event.b));
    const bounds = [path.at(begin), last].flatMap((v) => [v.projectile, v.target]);
    const low = Math.min(...bounds.map((a, i) => a.x - [p, q][i % 2].r * a.contraction));
    const high = Math.max(...bounds.map((a, i) => a.x + [p, q][i % 2].r * a.contraction));
    const bottom = Math.min(-q.r, event.b - p.r, lift(last.target, 1) - q.r),
      top = Math.max(q.r, event.b + p.r, lift(last.projectile, 0) + p.r);
    const spread = T.MathUtils.smoothstep(split, 0, 0.94);
    const originX = (low + high) / 2,
      originY = (bottom + top) / 2;
    const axis = new T.Vector3(1, 0, 0).applyQuaternion(camera.quaternion.clone().invert());
    beam = Math.abs(axis.z) > 0.999;
    const span = high - low;
    const approach = Math.min(
      w / (span * Math.abs(axis.x) + r * (0.42 + 1.2 * Math.abs(axis.z))),
      Math.max(0.45 * h, h - (path.curved ? 117 : 90)) / (top - bottom + span * Math.abs(axis.y) + 0.12 * r),
    );
    // The diagram spreads the three sets across the viewing plane. The
    // spectator positions within each set still rotate with the camera.
    const plane = (x, y, z) => new T.Vector3(x, y, z).applyQuaternion(camera.quaternion).toArray();
    const portrait = h > w;
    const diagram = Math.min(
      w / (r * (portrait ? 2.45 : 4.95)),
      Math.max(0.48 * h, h - 110) / (r * (portrait ? 4.85 : 2.08)),
    );
    const extent = T.MathUtils.lerp(approach, diagram, spread);
    unit = extent * camera.zoom;
    camera.left = -w / (2 * extent);
    camera.right = -camera.left;
    camera.top = h / (2 * extent);
    camera.bottom = -camera.top;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    const small = w < 600 || h < 300;
    const font = small ? 13 : 16;
    bg.clearRect(0, 0, w, h);
    ink.clearRect(0, 0, w, h);
    ink.font = '600 ' + font + 'px "IBM Plex Sans",sans-serif';
    ink.textBaseline = 'middle';
    for (const [x, y, s] of stars) {
      const xx = ((x * 1.72 + 0.17) % 1) * w;
      bg.fillStyle = 'rgba(154,203,255,' + (0.05 + s * 0.17) + ')';
      bg.fillRect(xx, y * h, s, s);
    }
    const origin = (a, k) => [a.x - originX, lift(a, k) - originY, 0];
    const initial = bodies.map(origin);
    const origins = initial.map((coordinates, k) => {
      const d = (k ? 1 : -1) * r;
      const dest = portrait ? plane(0.32 * d, -1.68 * d, 0) : plane(1.68 * d, -0.32 * d, 0);
      return coordinates.map((v, i) => T.MathUtils.lerp(v, dest[i], spread));
    });
    const squash = bodies.map((a) => T.MathUtils.lerp(a.contraction, 1, spread));
    const centers = origins.map((o) => project(...o));
    // In the trajectory view use round miniature nuclei, scaled together.
    // Only the centers carry position information. Keep the bend visible.
    const mini = path.curved
      ? Math.min(
          1,
          T.MathUtils.clamp(Math.min(w, h) * 0.065, 12, 44) / (Math.max(p.r, q.r) * unit),
          (0.31 * r) / Math.max(p.r, q.r),
        )
      : 1;
    const radii = [p.r * unit * mini, q.r * unit * mini];
    const tint = ['#7bf4d6', '#acbcff'];
    const showDots = !gl;
    const angle = Math.atan2(-axis.y, axis.x);
    const factors = squash.map((a) => Math.sqrt(axis.z ** 2 + (1 - axis.z ** 2) * a * a));
    for (const [k, c] of centers.entries()) {
      const radius = radii[k],
        color = tint[k];
      glow(c, radius * 2.15, k ? '#363ac1' : '#0c8b99');
      const base = (k ? 0 : event.b) - originY;
      if (!beam && split === 0)
        line(bg, project(-5 * r, base, 0), project(5 * r, base, 0), color + '90', 1.3, [7, 7]);
      if (path.curved || (!beam && !split)) {
        // The illuminated paths trace the actual displayed centers. A faint
        // continuation shows where each center is headed before it turns.
        const sample = (at) => project(...origin(path.at(at)[k ? 'target' : 'projectile'], k));
        bg.save();
        bg.lineJoin = 'round';
        bg.lineCap = 'round';
        const trace = (from, to, alpha, width) => {
          bg.beginPath();
          for (let i = 0; i <= 68; i++) {
            const pt = sample(from + ((to - from) * i) / 68);
            bg.lineTo(pt.x, pt.y);
          }
          bg.strokeStyle = color;
          bg.globalAlpha = alpha;
          bg.lineWidth = width;
          bg.stroke();
        };
        if (path.curved) {
          trace(t, end, 0.22, 1.6);
          // Shade the growing separation from the undeflected beam.
          if (!k && !beam) {
            bg.beginPath();
            for (let i = 0; i <= 48; i++) {
              const pt = sample(begin + ((t - begin) * i) / 48);
              bg.lineTo(pt.x, pt.y);
            }
            for (const x of [origins[k][0], bounds[k].x - originX]) {
              const pt = project(x, base, 0);
              bg.lineTo(pt.x, pt.y);
            }
            bg.globalAlpha = 0.23;
            bg.fillStyle = '#84f1ce';
            bg.fill();
          }
        }
        bg.shadowColor = color;
        bg.shadowBlur = 14;
        trace(begin, t, 0.1, 11);
        trace(begin, t, 0.52, 3.6);
        trace(begin, t, 0.95, 1.5);
        bg.restore();
        if (path.curved) {
          const ref = project(origins[k][0], base, 0);
          if (Math.hypot(c.x - ref.x, c.y - ref.y) > radius + 6) {
            line(bg, ref, c, '#ffdb89', 2, [3, 4]);
            circle(bg, ref, 5, '#071321', '#ffdb89', 2);
          }
        }
      }
      if (path.curved) {
        circle(bg, c, radius + 3, null, color + 'aa', 1.5);
        continue;
      }
      if (split > 0) continue;
      bg.save();
      bg.translate(c.x, c.y);
      bg.rotate(angle);
      bg.scale(factors[k], 1);
      circle(bg, { x: 0, y: 0 }, radius, color + '10', color + 'cc', 1.6);
      for (let i = 0; i < 48; i++) {
        bg.rotate(tau / 48);
        line(bg, { x: radius + 2, y: 0 }, { x: radius + (i % 6 ? 5 : 10), y: 0 }, color + '74');
      }
      bg.restore();
    }
    if (beam && !split && !path.curved) {
      bg.save();
      circle(bg, centers[0], radii[0]);
      bg.clip();
      circle(bg, centers[1], radii[1], '#ffb63f3a', '#ffdc91', 1.5);
      bg.clip();
      for (let x = -h; x < w; x += 9) line(bg, { x, y: h }, { x: x + h, y: 0 }, '#ffd79730');
      bg.restore();
    }
    if (!beam && !path.curved && !split && event.b > 0.05 && Math.abs(axis.x) > 0.999) {
      const x = 22;
      const a = { x, y: centers[0].y },
        b = { x, y: centers[1].y };
      if (b.y - a.y > 18) {
        line(bg, a, b, '#b5ccd9');
        for (const c of [a, b]) line(bg, { x: x - 4, y: c.y }, { x: x + 4, y: c.y }, '#b5ccd9');
        if (b.y - a.y > 76) {
          bg.save();
          bg.translate(x - 11, (a.y + b.y) / 2);
          bg.rotate(-Math.PI / 2);
          bg.font = '500 ' + font + 'px "IBM Plex Sans",sans-serif';
          bg.textAlign = 'center';
          bg.fillStyle = '#def';
          bg.fillText('Off center', 0, 0);
          bg.restore();
        }
      }
    }
    const total = p.participants.a + q.participants.a;
    let order = 0;
    if (split) {
      const focus = project(0, 0, 0);
      glow(focus, unit * r * (0.86 + spread * 0.5), '#aa5620');
      glow(focus, unit * r * 0.65 * (1 - spread) + 1, '#ffb645');
    }
    let idx = 0,
      count = 0;
    points = [];
    for (const [k, side] of [p, q].entries()) {
      const [x, y] = origins[k];
      for (const a of side.nucleons) {
        const id = idx++;
        const n = a.participant ? order++ : 0;
        if (only && (only === 'inside') !== a.participant) continue;
        // Exploded diagram. Distribute marked centers on a spiral for
        // inspection, preserving original IDs, charge and spectator positions.
        let xx = x + a.x * (path.curved ? mini : squash[k]),
          yy = y + a.y * mini,
          zz = a.z * mini;
        const s = Math.min(0.91, side.r * 0.5);
        let marker = s * mini;
        if (split && a.participant) {
          const u = T.MathUtils.smoothstep(split, (0.14 * n) / total, 0.78 + (0.19 * n) / total);
          const distance = r * 0.94 * Math.sqrt((n + 0.5) / total);
          const phi = n * 2.39996323 + 0.45;
          const start = [initial[k][0] + a.x * bodies[k].contraction, initial[k][1] + a.y, a.z];
          const dest = plane(
            Math.cos(phi) * distance,
            Math.sin(phi) * distance,
            0.55 * r * Math.sin(phi * 3),
          );
          const point = start.map((v, i) => T.MathUtils.lerp(v, dest[i], u));
          [xx, yy, zz] = point;
          marker *= 1 - u * (1 - Math.min(0.83, (0.75 * r) / (s * Math.sqrt(total))));
          const a0 = project(...start),
            a1 = project(...point);
          const gradient = bg.createLinearGradient(a0.x, a0.y, a1.x, a1.y);
          gradient.addColorStop(0, '#ef852400');
          gradient.addColorStop(1, '#ffe595');
          bg.save();
          bg.globalAlpha = 0.95 - 0.66 * spread;
          bg.shadowColor = '#ffb32f';
          bg.shadowBlur = 9;
          line(bg, a0, a1, gradient, 2);
          bg.restore();
          glow(a1, marker * unit * 1.9, '#ff9d21');
        }
        const size = showDots ? Math.min(0.24 * unit * mini, 8) : marker * unit;
        const c = { ...project(xx, yy, zz), radius: size, i: id };
        points.push(c);
        if (showDots) {
          circle(
            ink,
            c,
            Math.max(size, 2.4),
            a.proton ? '#ff786b' : '#75b7ff',
            a.participant ? '#ffe299' : '#071225',
            a.participant ? 2 : 1,
          );
        } else {
          matrix.makeScale(marker, marker, marker).setPosition(xx, yy, zz);
          mesh.setMatrixAt(count, matrix);
          tags.setXYZ(count, +a.proton, +a.participant, +(selected === id));
          if (previous !== event || only !== previousOnly) {
            const d = new T.Vector3();
            for (const n of side.nucleons)
              if (n !== a) {
                tmp.set(a.x - n.x, a.y - n.y, a.z - n.z);
                d.addScaledVector(tmp, 1 / (0.3 + tmp.lengthSq()) ** 1.6);
              }
            shades.setXYZ(count, d.x, d.y, d.z);
          }
          count++;
        }
      }
    }
    previous = event;
    previousOnly = only;
    mesh.count = count;
    tags.needsUpdate = shades.needsUpdate = mesh.instanceMatrix.needsUpdate = true;
    renderer?.render(world, camera);
    ink.textAlign = 'center';
    if (path.curved || split) {
      const label = split ? 'Diagram  ·  ' + total + ' in overlap' : 'Sideways shift ' + gain + 'x';
      const width = ink.measureText(label).width + 24;
      const y = h > 240 ? 20 : 14;
      ink.fillStyle = '#191709ec';
      ink.beginPath();
      ink.roundRect((w - width) / 2, y - 13, width, 26, 9);
      ink.fill();
      ink.fillStyle = '#ffcf79';
      ink.fillText(label, w / 2, y);
    }
    const chosen = points.find((o) => o.i === selected);
    if (chosen) circle(ink, chosen, chosen.radius + 4, null, '#e0fff5', 2);
    // Anchor labels outside the projected surfaces. In the axial view, show
    // depth separately so the approach remains visible even at exact alignment.
    ink.textAlign = 'center';
    if (beam && !split) {
      const x = w / 2,
        y = h - 13;
      const text = 'Axial separation  ' + Math.abs(bodies[0].x - bodies[1].x).toFixed(2) + ' fm';
      ink.fillStyle = '#071224ee';
      ink.fillRect(x - 120, y - 13, 240, 26);
      ink.fillStyle = '#fff';
      ink.fillText(text, x, y);
    }
    for (const [k, side] of [p, q].entries()) {
      const c = centers[k];
      if (c.x < 0 || c.x > w || c.y < 0 || c.y > h) continue;
      const speed = Math.hypot(bodies[k].vx, bodies[k].vy) / 2.99792458e23;
      if (split && (only === 'inside' || !side.spectators.a)) continue;
      const title = split
        ? side.key.replace(/(\d+)/, '-$1') + '  ·  ' + side.spectators.a + ' spectators'
        : (small ? side.key.replace(/(\d+)/, '-$1') : side.name) +
          (path.curved ? ' charge +' + side.z : '') +
          '  ·  ' +
          lightSpeed(speed) +
          (h > 310 && !path.curved && !only ? '  ·  ' + side.participants.a + '/' + side.a : '');
      const width = ink.measureText(title).width;
      const sign = k ? 1 : -1;
      const nearTop = path.curved && h <= 240 && !k && c.y < radii[k] + 58;
      const anchor = nearTop ? c.x + (c.x < w / 2 ? 1 : -1) * (width / 2 + radii[k] + 12) : c.x;
      const x = T.MathUtils.clamp(anchor, width / 2 + 12, w - width / 2 - 12);
      const dy = path.curved
        ? radii[k]
        : radii[k] * Math.hypot(Math.cos(angle), Math.sin(angle) * factors[k]);
      const y = T.MathUtils.clamp(
        c.y + sign * (dy + 24),
        path.curved ? (h > 240 ? 51 : 41) : split && h > 240 ? 51 : font + 2,
        h - font - 2 - (beam && !split ? 27 : 0),
      );
      if (Math.abs(c.y - y) > dy + 14) line(ink, { x: c.x, y: c.y + sign * dy }, { x, y }, tint[k] + 'aa');
      ink.fillStyle = '#091526ee';
      ink.beginPath();
      ink.roundRect(x - width / 2 - 7, y - font * 0.87, width + 14, font * 1.74, 6);
      ink.fill();
      ink.fillStyle = tint[k];
      ink.fillText(title, x, y);
    }
  }
  let previousOnly = false;
  return {
    reset,
    draw,
    zoom(factor) {
      camera.zoom = T.MathUtils.clamp(camera.zoom * factor, 0.5, 4);
      redraw();
    },
  };
}
