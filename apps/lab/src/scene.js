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
 vec3 base=mix(vec3(.13,.49,.99),vec3(1.,.145,.091),tag.x);
 vec3 light=mix(vec3(.48,.82,1.),vec3(1.,.54,.31),tag.x);
 vec3 rgb=(base*(.09+key*.73)+light*(.22*pow(key,5.)))*ao;
 rgb+=vec3(.23,.35,.65)*pow(rim,2.)+light*.45*pow(rim,5.);
 rgb+=vec3(.41,.46,.48)*pow(max(dot(v,normalize(l+vec3(0.,0.,1.))),0.),38.);
 rgb+=vec3(.28,.31,.38)*pow(max(dot(v,normalize(vec3(.5,-.64,.33))),0.),14.);
 rgb=mix(rgb,vec3(1.,.68,.16),tag.y*smoothstep(.27,.67,rim));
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
      .set(...{ beam: [-1, 0, 0], side: [0, 0, 1], top: [0, 1, 0.0001], orbit: [0.35, 0.24, 1] }[mode])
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
  function draw(event, path, begin, end, t, selected, only) {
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
    // A fixed origin for the entire pass keeps a stationary target stationary.
    const bounds = [path.at(begin), path.at(end)].flatMap((v) => [v.projectile, v.target]);
    const low = Math.min(...bounds.map((a, i) => a.x - [p, q][i % 2].r * a.contraction));
    const high = Math.max(...bounds.map((a, i) => a.x + [p, q][i % 2].r * a.contraction));
    const bottom = Math.min(-q.r, event.b - p.r),
      top = Math.max(q.r, event.b + p.r);
    const axis = new T.Vector3(1, 0, 0).applyQuaternion(camera.quaternion.clone().invert());
    beam = Math.abs(axis.z) > 0.999;
    const span = high - low,
      across = top - bottom;
    const extent = Math.min(
      w / (span * Math.abs(axis.x) + r * (0.35 + 1.2 * Math.abs(axis.z))),
      Math.max(0.5 * h, h - 74) / (across + span * Math.abs(axis.y) + 0.12 * r),
    );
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
    const origins = bodies.map((a) => [a.x - (low + high) / 2, a.y - (bottom + top) / 2, 0]);
    const centers = origins.map((o) => project(...o));
    const radii = [p.r * unit, q.r * unit];
    const tint = ['#7bf4d6', '#acbcff'];
    const showDots = !gl;
    const angle = Math.atan2(-axis.y, axis.x);
    const factors = bodies.map((a) => Math.sqrt(axis.z ** 2 + (1 - axis.z ** 2) * a.contraction ** 2));
    for (const [k, c] of centers.entries()) {
      const radius = radii[k],
        color = tint[k];
      glow(c, radius * 1.85, k ? '#2855d7' : '#187ba7');
      if (!beam) {
        const y = origins[k][1],
          a = project(-4 * r, y, 0),
          b = project(4 * r, y, 0);
        line(bg, a, b, color + '8a', 1, [5, 7]);
        if (!k || path.frame === 'cm') {
          // Streamlines show the incident direction, not paths of emitted particles.
          for (let i = -6; i <= 6; i++) {
            const spread = i / 7,
              shift = 0.45 * Math.sin(i * 337);
            const left = project(
                origins[k][0] - (k ? -q.r : p.r) * (2.2 + shift),
                y + [p, q][k].r * spread,
                0,
              ),
              right = project(origins[k][0], y + [p, q][k].r * spread, 0);
            const g = bg.createLinearGradient(left.x, left.y, right.x, right.y);
            g.addColorStop(0, color + '00');
            g.addColorStop(1, color + '79');
            line(bg, left, right, g, i % 4 === 0 ? 1.6 : 0.7);
          }
        }
      }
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
    if (beam) {
      bg.save();
      circle(bg, centers[0], radii[0]);
      bg.clip();
      circle(bg, centers[1], radii[1], '#ffb63f3a', '#ffdc91', 1.5);
      bg.clip();
      for (let x = -h; x < w; x += 9) line(bg, { x, y: h }, { x: x + h, y: 0 }, '#ffd79730');
      bg.restore();
    }
    if (!beam && event.b > 0.05 && Math.abs(axis.x) > 0.999) {
      const x = 22;
      const a = { x, y: centers[0].y },
        b = { x, y: centers[1].y };
      if (b.y - a.y > 18) {
        line(bg, a, b, '#b5ccd9');
        for (const c of [a, b]) line(bg, { x: x - 4, y: c.y }, { x: x + 4, y: c.y }, '#b5ccd9');
        bg.font = 'italic ' + font + 'px Georgia';
        bg.fillStyle = '#def';
        bg.fillText('b', x - 14, (a.y + b.y) / 2 + 4);
      }
    }
    let idx = 0,
      count = 0;
    points = [];
    for (const [k, side] of [p, q].entries()) {
      const [x, y] = origins[k];
      for (const a of side.nucleons) {
        const id = idx++;
        if (only && (only === 'inside') !== a.participant) continue;
        const xx = x + a.x * bodies[k].contraction,
          yy = y + a.y,
          zz = a.z;
        const s = Math.min(0.94, side.r * 0.5);
        const size = showDots ? Math.min(0.24 * unit, 8) : s * unit;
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
          matrix.makeScale(s * bodies[k].contraction, s, s).setPosition(xx, yy, zz);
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
    // Use empty space beside the apparatus for the transverse measurement.
    // Suppress it if the user pans or zooms a nucleus into the inset.
    ink.textAlign = 'center';
    if (w >= 880 && h >= 275 && centers.every((c, i) => c.x - radii[i] > 246)) {
      const x = 130,
        y = h * 0.5;
      ink.fillStyle = '#071525cc';
      ink.beginPath();
      ink.roundRect(x - 108, y - 105, 216, 210, 18);
      ink.fill();
      ink.fillStyle = '#b8cde1';
      if (path.curved) {
        const bend = path.projectileAngle;
        const mag = 10 ** Math.floor(Math.log10(0.5 / bend));
        ink.fillText('Electric deflection', x, y - 79);
        const a = { x: x - 82, y: y + 29 },
          b = { x: x + 82, y: y + 29 };
        const end = { x: b.x, y: b.y - 164 * Math.tan(mag * bend) };
        line(ink, a, b, '#b0c9e6', 1, [4, 4]);
        line(ink, a, end, '#84f1ce', 2);
        circle(ink, end, 4, '#84f1ce');
        ink.fillStyle = '#ffcf79';
        ink.fillText(((bend * 180) / Math.PI).toPrecision(3) + '°  ·  angle ×' + mag, x, y + 78);
      } else {
        ink.fillText('Along the beam', x, y - 79);
        const scale = 117 / (top - bottom);
        const disks = [p, q].map((side, k) => ({
          x,
          y: y + ((bottom + top) / 2 - (k ? 0 : event.b)) * scale,
          r: scale * side.r,
        }));
        for (const [i, d] of disks.entries()) circle(ink, d, d.r, tint[i] + '16', tint[i], 1.4);
        ink.save();
        circle(ink, disks[0], disks[0].r);
        ink.clip();
        circle(ink, disks[1], disks[1].r, '#ffbd4bb0');
        ink.restore();
        ink.fillStyle = '#ffcf79';
        ink.fillText(
          p.participants.a + ' ' + p.key + '  +  ' + q.participants.a + ' ' + q.key + ' nucleons',
          x,
          y + 79,
        );
      }
    }
    const chosen = points.find((o) => o.i === selected);
    if (chosen) circle(ink, chosen, chosen.radius + 4, null, '#e0fff5', 2);
    // Anchor labels outside the projected surfaces. In the axial view, show
    // depth separately so the approach remains visible even at exact alignment.
    ink.textAlign = 'center';
    if (beam) {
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
      const title =
        (small ? side.key : side.name) +
        '  ' +
        (speed ? speed.toPrecision(3) + 'c' : 'at rest') +
        (h > 310 && !path.curved && !only ? '  ·  ' + side.participants.a + '/' + side.a : '');
      const width = ink.measureText(title).width;
      const sign = k ? 1 : -1;
      const x = T.MathUtils.clamp(c.x, width / 2 + 12, w - width / 2 - 12);
      const dy = radii[k] * Math.hypot(Math.cos(angle), Math.sin(angle) * factors[k]);
      const y = T.MathUtils.clamp(c.y + sign * (dy + 24), font + 2, h - font - 2 - (beam ? 27 : 0));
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
