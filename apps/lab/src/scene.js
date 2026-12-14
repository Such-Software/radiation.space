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
  n=normalMatrix*normal;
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
  function reset(end = false) {
    const from = camera.quaternion.clone(),
      zoom = camera.zoom,
      center = orbit.target.clone();
    const animate = previous && !still.matches && end !== beam;
    beam = end;
    orbit.target.set(0, 0, 0);
    camera.zoom = 1;
    camera.position.set(0, 0, 80);
    camera.up.set(0, 1, 0);
    orbit.update();
    if (beam) {
      camera.position.set(-80, 0, 0);
      if (w > h) camera.up.set(0, 0, 1);
      camera.lookAt(0, 0, 0);
    }
    flight = animate ? { from, center, zoom, to: camera.quaternion.clone(), start: performance.now() } : null;
    orbit.enabled = !beam && !flight;
    camera.updateProjectionMatrix();
    redraw();
  }
  function resize() {
    const wasWide = w > h;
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
    if (beam && wasWide !== w > h) reset(true);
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
  function draw(event, t, selected, only) {
    if (!w || !h) return;
    let blend = beam ? 1 : 0;
    if (flight) {
      const u = Math.min(1, (performance.now() - flight.start) / 680);
      const smooth = u * u * (3 - 2 * u);
      blend = beam ? smooth : 1 - smooth;
      camera.quaternion.slerpQuaternions(flight.from, flight.to, smooth);
      camera.position
        .set(0, 0, 80)
        .applyQuaternion(camera.quaternion)
        .addScaledVector(flight.center, 1 - smooth);
      camera.zoom = flight.zoom + (1 - flight.zoom) * smooth;
      if (u === 1) {
        flight = null;
        orbit.enabled = !beam;
      }
      redraw();
    }
    const p = event.projectile,
      q = event.target,
      r = p.r + q.r;
    const dx = (t - 0.5) * 2.8 * r;
    const spanY = Math.max(event.b / 2 + Math.max(p.r, q.r), r * 0.99);
    const endScale =
      w > h ? Math.min(w / (2.5 * spanY), h / (1.51 * r)) : Math.min(w / (1.42 * r), h / (2.35 * spanY));
    const extent = T.MathUtils.lerp(Math.min(w / (2.92 * r), h / (2.18 * spanY)), endScale, blend);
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
    const origins = [
      [dx / 2, event.b / 2, 0],
      [-dx / 2, -event.b / 2, 0],
    ];
    const centers = origins.map((o) => project(...o));
    const radii = [p.r * unit, q.r * unit];
    const tint = ['#7bf4d6', '#acbcff'];
    const showDots = blend > 0.985 || !gl;
    // The pass is an accounting diagram. Shrink the marked centers as the
    // nuclei pass, so both cut faces can be inspected without suggesting
    // uncalculated ejecta momenta or labeling remnants as bound isotopes.
    const cut = only ? 0 : T.MathUtils.smoothstep(t, 0.425, 0.59) * (1 - blend);
    const pulse = 4 * cut * (1 - cut);
    if (pulse > 0 && p.participants.a + q.participants.a > 0) {
      const center = project(0, 0, 0);
      bg.globalAlpha = pulse;
      glow(center, unit * r * 0.8, '#f8b23f');
      bg.globalAlpha = 1;
    }
    for (const [k, c] of centers.entries()) {
      const radius = radii[k],
        color = tint[k];
      glow(c, radius * 1.85, k ? '#2855d7' : '#187ba7');
      if (blend < 0.93) {
        const y = origins[k][1],
          a = project(-4 * r, y, 0),
          b = project(4 * r, y, 0);
        line(bg, a, b, color + '8a', 1, [5, 7]);
        if (k === 0) {
          // Streamlines show the incident direction, not paths of emitted particles.
          for (let i = -6; i <= 6; i++) {
            const spread = i / 7,
              shift = 0.45 * Math.sin(i * 337);
            const left = project(dx / 2 - p.r * (2.2 + shift), y + p.r * spread, 0),
              right = project(dx / 2, y + p.r * spread, 0);
            const g = bg.createLinearGradient(left.x, left.y, right.x, right.y);
            g.addColorStop(0, color + '00');
            g.addColorStop(1, color + '79');
            line(bg, left, right, g, i % 4 === 0 ? 1.6 : 0.7);
          }
        }
      }
      circle(bg, c, radius, color + '09', color + 'aa', 1.2);
      bg.beginPath();
      for (let i = 0; i < 96; i++) {
        const a = (i * tau) / 96,
          outer = radius + (i % 8 === 0 ? 8 : 3);
        bg.moveTo(c.x + Math.cos(a) * (radius + 1), c.y + Math.sin(a) * (radius + 1));
        bg.lineTo(c.x + Math.cos(a) * outer, c.y + Math.sin(a) * outer);
      }
      bg.strokeStyle = color + '70';
      bg.lineWidth = 1;
      bg.stroke();
    }
    if (blend > 0.985) {
      bg.save();
      circle(bg, centers[0], radii[0]);
      bg.clip();
      circle(bg, centers[1], radii[1], '#ffb63f3a', '#ffdc91', 1.5);
      bg.clip();
      for (let x = -h; x < w; x += 9) line(bg, { x, y: h }, { x: x + h, y: 0 }, '#ffd79730');
      bg.restore();
    }
    if (blend < 0.01 && event.b > 0.05) {
      const baseline = -Math.min((w / (2 * unit)) * 0.88, 1.62 * r);
      const a = project(baseline, event.b / 2, 0),
        b = project(baseline, -event.b / 2, 0);
      if (Math.abs(b.y - a.y) > 18 && Math.abs(a.x - b.x) < 10) {
        line(bg, a, b, '#b5ccd9', 1);
        for (const c of [a, b]) line(bg, { x: c.x - 5, y: c.y }, { x: c.x + 5, y: c.y }, '#b5ccd9');
        bg.font = 'italic ' + font + 'px Georgia';
        bg.fillStyle = '#e8f4ff';
        bg.fillText('b', a.x - 13, (a.y + b.y) * 0.5 + 4);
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
        const xx = x + a.x,
          yy = y + a.y,
          zz = a.z;
        const s = 0.945 * (a.participant ? 1 - 0.83 * cut : 1);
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
          if (a.participant && cut > 0) {
            ink.globalAlpha = cut * 0.88;
            circle(ink, c, Math.max(2.5, size), cut > 0.96 ? '#ffd176' : null, '#ffd784', 1);
            ink.globalAlpha = 1;
          }
          matrix.makeScale(s, s, s).setPosition(xx, yy, zz);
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
    const chosen = points.find((o) => o.i === selected);
    if (chosen) circle(ink, chosen, chosen.radius + 4, null, '#e0fff5', 2);
    // Place the labels on the outside of each projected disk.
    for (const [k, side] of [p, q].entries()) {
      const c = centers[k],
        other = centers[1 - k];
      const sign = c.x === other.x ? (k ? 1 : -1) : Math.sign(c.x - other.x);
      const title = side.name;
      const width = ink.measureText(title).width;
      const x = Math.max(
        12 + width / 2,
        Math.min(w - 12 - width / 2, c.x + sign * (radii[k] + width * 0.55 + 14)),
      );
      const y = Math.max(13, Math.min(h - 13, c.y + (k ? 1 : -1) * radii[k] * (w < 600 ? 1.24 : 0.75)));
      if (c.x < 0 || c.x > w || c.y < 0 || c.y > h) continue;
      const angle = Math.atan2(y - c.y, x - c.x);
      const anchor = { x: c.x + Math.cos(angle) * radii[k], y: c.y + Math.sin(angle) * radii[k] };
      if (Math.hypot(x - c.x, y - c.y) > radii[k] + width * 0.45) line(ink, anchor, { x, y }, tint[k] + 'ad');
      ink.fillStyle = '#091526ee';
      ink.beginPath();
      ink.roundRect(x - width / 2 - 7, y - font * 0.87, width + 14, font * 1.74, 6);
      ink.fill();
      ink.textAlign = 'center';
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
