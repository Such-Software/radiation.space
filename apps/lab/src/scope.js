// Orthographic 3D velocity vectors. The animation expands a single snapshot
// of the vertex. No elapsed transport time, decays or secondary collisions.
import { Vector3, OrthographicCamera, MathUtils } from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { energy, degrees, impact, speed as lightSpeed } from './particles.js';

const tau = Math.PI * 2;
const { clamp, smoothstep } = MathUtils;
const stars = Array.from({ length: 800 }, (_, i) => [
  0.5 + Math.sin(i * 154.721) * 0.5,
  (i * 0.75487766) % 1,
  0.42 + (i % 7) * 0.09,
]);
const sprites = new Map();
function bead(c, color, x, y, r) {
  if (!sprites.has(color)) {
    const s = document.createElement('canvas');
    s.width = s.height = 128;
    const b = s.getContext('2d'),
      g = b.createRadialGradient(46, 35, 0, 64, 64, 64);
    for (const [n, col] of [
      [0, '#ffffff'],
      [0.19, color],
      [0.55, color],
      [0.96, '#081227'],
      [1, color],
    ])
      g.addColorStop(n, col);
    b.fillStyle = g;
    b.beginPath();
    b.arc(64, 64, 63, 0, tau);
    b.fill();
    b.globalCompositeOperation = 'source-atop';
    const rim = b.createLinearGradient(64, 10, 64, 120);
    rim.addColorStop(0, '#ffffff22');
    rim.addColorStop(0.68, '#04091c66');
    rim.addColorStop(1, '#09122b00');
    b.fillStyle = rim;
    b.fillRect(0, 0, 128, 128);
    sprites.set(color, s);
  }
  c.drawImage(sprites.get(color), x - r, y - r, 2 * r, 2 * r);
}

export function createScope(canvas, redraw, pick) {
  const sky = document.querySelector('#sky').getContext('2d');
  const c = canvas.getContext('2d'),
    ink = document.querySelector('#notes').getContext('2d');
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0.01, 60);
  camera.position.set(0, 0, 8);
  const orbit = new OrbitControls(camera, canvas);
  orbit.minZoom = 0.4;
  orbit.maxZoom = 12;
  orbit.screenSpacePanning = true;
  orbit.addEventListener('change', redraw);
  let automatic = true;
  orbit.addEventListener('start', () => {
    automatic = false;
  });
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  let w,
    h,
    unit,
    mode,
    turn,
    points = [],
    start,
    small,
    focus;
  const v = new Vector3();
  function resize() {
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    small = w < 530 || h < 300;
    const ratio = Math.min(devicePixelRatio, 2);
    for (const ctx of [sky, c, ink]) {
      ctx.canvas.width = Math.round(w * ratio);
      ctx.canvas.height = Math.round(h * ratio);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    }
    sky.fillStyle = '#9acaee';
    for (const [x, y, r] of stars) {
      sky.globalAlpha = 0.04 + r ** 4 * 0.34;
      sky.fillRect(x * w, y * h, r, r);
    }
    sky.globalAlpha = 1;
    redraw();
  }
  new ResizeObserver(resize).observe(canvas);
  resize();
  function orbitPosition(progress) {
    const a = smoothstep(progress, impact, 1);
    const yaw = 0.51 - 0.96 * a;
    return [Math.sin(yaw), 0.23 + 0.16 * Math.sin(a * Math.PI), Math.cos(yaw)];
  }
  function reset(view, progress = 0, pin = false) {
    // Pin the current orbit, including a manual pan or zoom.
    if (pin && view === 'fixed' && ['side', 'beam', 'orbit'].includes(mode)) {
      mode = view;
      turn = null;
      orbit.enabled = true;
      redraw();
      return;
    }
    const old = camera.quaternion.clone();
    const fly =
      mode && !['plot', 'polar'].includes(mode) && !['plot', 'polar'].includes(view) && !still.matches;
    mode = view;
    automatic = true;
    orbit.target.set(0, 0, 0);
    camera.zoom = 1;
    camera.position
      .set(
        ...{
          orbit: orbitPosition(progress),
          fixed: orbitPosition(0),
          polar: [0, 0, 1],
          side: [0, 0, 1],
          beam: [-1, 0, 0],
          plot: [0, 0, 1],
        }[view],
      )
      .setLength(8);
    orbit.update();
    turn = fly ? { old, to: camera.quaternion.clone(), start: performance.now() } : null;
    orbit.enabled = !turn && !['plot', 'polar'].includes(view);
    redraw();
  }
  const project = (x, y, z) => {
    v.set(x, y, z).project(camera);
    return { x: ((v.x + 1) * w) / 2, y: ((1 - v.y) * h) / 2, z: v.z };
  };
  const center = (p) => p.x >= 0 && p.x <= w && p.y >= 0 && p.y <= h;
  function line(a, b, color, width = 1, ctx = c) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  function dot(p, r, color, fill = true, ctx = c) {
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, tau);
    if (fill) {
      ctx.fillStyle = color;
      ctx.fill();
    } else {
      ctx.lineWidth = 1.3;
      ctx.strokeStyle = color;
      ctx.stroke();
    }
  }
  function glow(p, r, color, opacity = 1) {
    if (!r) return;
    const g = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
    g.addColorStop(0, color);
    g.addColorStop(0.15, color + '77');
    g.addColorStop(0.5, color + '19');
    g.addColorStop(1, color + '00');
    c.save();
    c.globalAlpha *= opacity;
    c.globalCompositeOperation = 'lighter';
    dot(p, r, g);
    c.restore();
  }
  function text(label, x, y, color = '#bdd3e4', align = 'center', bold = false) {
    ink.font = (bold ? '600 ' : '500 ') + (small ? 13 : 15) + 'px "IBM Plex Sans",sans-serif';
    ink.textBaseline = 'middle';
    ink.textAlign = align;
    ink.fillStyle = color;
    ink.fillText(label, x, y);
  }
  function guides(u) {
    // The outer contour is the projected light-speed sphere.
    c.save();
    c.strokeStyle = '#78bbc649';
    c.setLineDash([1, 6]);
    dot(focus, unit, '#8cd7fa57', false);
    c.restore();
    glow(focus, unit * 0.99, '#174665', 0.37);
    // Great circles on spheres of equal speed. All three axes share a scale.
    c.save();
    for (const radius of [0.5, 1]) {
      for (let plane = 0; plane < 3; plane++) {
        c.beginPath();
        for (let i = 0; i <= 144; i++) {
          const a = (tau * i) / 144,
            b = radius * Math.cos(a),
            d = radius * Math.sin(a);
          const pt = project(plane === 0 ? 0 : b, plane === 1 ? 0 : d, plane === 0 ? b : plane === 1 ? d : 0);
          c.lineTo(pt.x, pt.y);
        }
        c.lineWidth = 1;
        c.strokeStyle = radius === 1 ? '#97bfd236' : '#8dc4df22';
        c.setLineDash(radius === 1 ? [] : [2, 5]);
        c.stroke();
      }
    }
    c.setLineDash([6, 7]);
    line(project(-1.2, 0, 0), project(1.2, 0, 0), '#89bdd65c');
    c.restore();
    if (mode !== 'polar' && u >= 1 && center(focus) && camera.zoom <= 1.14) {
      for (const speed of [1]) {
        const y = focus.y + speed * unit;
        if (y < h - 13) {
          line({ x: focus.x - 5, y }, { x: focus.x + 5, y }, '#bfdced88');
          text('Light speed', focus.x + 11, y, '#9eb7ca', 'left');
        }
      }
    }
  }
  function incoming(result, t) {
    const amount = Math.min(1, t / impact);
    const meet = smoothstep(amount, 0.77, 1);
    const { projectile: p, target: q } = result;
    const radius = 0.32;
    const initial = result.frame === 'cm' ? 1.58 : 1.04;
    // Keep one apparent size through contact. Crossfade the schematic
    // into the velocity diagram rather than shrinking it to a point.
    const contact = radius * (Math.cbrt(p.a / 56) + Math.cbrt(q.a / 56));
    const sep = initial + (contact - initial) * amount - 0.16 * meet;
    const positions = [(-sep * p.beta) / (p.beta + q.beta), (sep * q.beta) / (p.beta + q.beta)];
    c.save();
    c.globalAlpha = 1 - smoothstep(t, impact - 0.025, impact + 0.052);
    const balls = [];
    for (const [k, body] of [p, q].entries()) {
      const x = positions[k],
        pos = project(x, 0, 0);
      const hue = k ? '#98b6ff' : '#79ffec';
      const R = radius * Math.cbrt(body.a / 56);
      glow(pos, unit * R * 2.25, hue, 0.62);
      if (body.beta > 0) {
        for (let j = -6; j <= 6; j++) {
          const shift = j * R * 0.105;
          const a = project(x + (k ? 1 : -1) * (0.7 + 0.12 * Math.cos(j * 43)), shift, 0),
            b = project(x, shift, 0);
          const gradient = c.createLinearGradient(a.x, a.y, b.x, b.y);
          gradient.addColorStop(0, hue + '00');
          gradient.addColorStop(1, hue + 'a0');
          line(a, b, gradient, j === 0 ? 2 : 1);
        }
      }
      // Nucleon markers are a key to A and Z, with no simulated nuclear configuration.
      for (let i = 0; i < body.a; i++) {
        const az = i * 2.399963 + 1.1 * amount,
          cos = 1 - (2 * (i + 0.5)) / body.a;
        const rr = R * Math.cbrt(0.1 + 0.9 * ((0.381966 * i + 0.53) % 1)),
          rad = rr * Math.sqrt(1 - cos * cos);
        const pt = project(x + rad * Math.cos(az), cos * rr, rad * Math.sin(az));
        const proton = Math.floor(((i + 1) * body.z) / body.a) > Math.floor((i * body.z) / body.a);
        balls.push({ ...pt, r: unit * radius * 0.223, color: proton ? '#ff735f' : '#97c5ff' });
      }
      if (amount < 0.8) {
        const label = body.species === 'alpha' ? 'He-4' : body.species.replace(/(\d+)/, '-$1');
        const yy = clamp(pos.y + (k ? 1 : -1) * (unit * R * 1.24 + 18), 15, h - 15);
        const words = label + '  ·  ' + lightSpeed(body.beta);
        const half = Math.min(w / 2, words.length * (small ? 3.7 : 4.2) + 8);
        text(words, clamp(pos.x, half, w - half), yy, hue, 'center', true);
      }
    }
    balls.sort((a, b) => b.z - a.z);
    for (const b of balls) bead(c, b.color, b.x, b.y, b.r);
    c.restore();
  }
  function flash(f) {
    if (f <= 0) return;
    c.save();
    c.globalCompositeOperation = 'lighter';
    glow(focus, unit * (0.18 + 0.88 * f), '#8adfff', f);
    glow(focus, unit * (0.07 + 0.35 * f), '#ffb866', f);
    const l = Math.min(w, unit * 1.3);
    const g = c.createLinearGradient(focus.x - l, 0, focus.x + l, 0);
    for (const [n, col] of [
      [0, '#b6deff00'],
      [0.5, '#f5fcff'],
      [1, '#b6deff00'],
    ])
      g.addColorStop(n, col);
    c.globalAlpha = f * f;
    line({ x: focus.x - l, y: focus.y }, { x: focus.x + l, y: focus.y }, g, 2);
    c.restore();
  }
  function rays(products, fraction, selected, filter) {
    const stage = 1 - (1 - fraction) ** 2;
    const candidates = products
      .map((p) => ({ ...project(stage * p.vx, stage * p.vy, stage * p.vz), p }))
      .sort((a, b) => b.z - a.z);
    c.lineCap = 'round';
    for (const pt of candidates) {
      const { p } = pt;
      const dim = selected >= 0 ? p.index !== selected : filter && p.group !== filter;
      c.globalAlpha = dim ? 0.1 : 1;
      const chosen = p.index === selected;
      const width = chosen ? 2.5 : p.a >= 2 ? 1.8 : 1.15;
      const color = p.color;
      c.save();
      c.globalCompositeOperation = 'source-over';
      const gradient = c.createLinearGradient(focus.x, focus.y, pt.x, pt.y);
      gradient.addColorStop(0, color + '30');
      gradient.addColorStop(0.6, color + 'bc');
      gradient.addColorStop(1, color);
      line(focus, pt, color + '0b', width * 6);
      line(focus, pt, color + '20', width * 3);
      line(focus, pt, gradient, width);
      line(focus, pt, '#ffffff45', 0.5);
      const size = (chosen ? 4.5 : p.a >= 2 ? 3.3 : 2.1) * (small ? 0.85 : 1);
      glow(pt, size * 4, color, chosen ? 0.65 : 0.38);
      dot(pt, size, color);
      dot(pt, size * 0.42, '#ffffff');
      c.restore();
      if (chosen) dot(pt, 11, color, false);
      if (!filter || p.group === filter) points.push(pt);
    }
    c.globalAlpha = 1;
    glow(focus, unit * 0.19, '#bfeaff', 0.78);
    dot(focus, 2.5, 'white');
  }
  function plot(products, selected, filter) {
    const x0 = 48,
      x1 = w - 16,
      y0 = 29,
      y1 = h - 48;
    const low = Math.floor(Math.log10(Math.max(1e-9, Math.min(...products.map((p) => p.kinetic)))));
    const high = Math.ceil(Math.log10(Math.max(...products.map((p) => p.kinetic))));
    const x = (a) => x0 + ((x1 - x0) * a) / 180,
      y = (b) => y1 - ((y1 - y0) * (b - low)) / (high - low);
    text('Kinetic energy (MeV)', x0, 12, '#d9eeff', 'left', true);
    text('Angle from beam (°)', (x0 + x1) / 2, h - 10);
    for (let i = 0; i <= 180; i += small ? 60 : 30) {
      line({ x: x(i), y: y0 }, { x: x(i), y: y1 }, '#7398ad3b');
      text(i, x(i), y1 + 16);
    }
    for (let i = low; i <= high; i += Math.max(1, Math.ceil((27 * (high - low)) / (y1 - y0)))) {
      line({ x: x0, y: y(i) }, { x: x1, y: y(i) }, '#7398ad3b');
      text(i >= -2 && i <= 3 ? String(10 ** i) : '1e' + i, x0 - 8, y(i), '#abc3d8', 'right');
    }
    for (const p of products) {
      if (p.angle === null || p.kinetic <= 0) continue;
      const pt = { x: x(p.angle), y: y(Math.log10(p.kinetic)), p };
      c.globalAlpha = filter && filter !== p.group ? 0.12 : selected >= 0 && p.index !== selected ? 0.34 : 1;
      const r = p.a >= 2 ? 4.2 : 2.8;
      glow(pt, r * 3, p.color, 0.22);
      dot(pt, r, p.color);
      if (selected === p.index) dot(pt, r + 4, 'white', false);
      if (!filter || filter === p.group) points.push(pt);
    }
    c.globalAlpha = 1;
  }
  function callouts(selected) {
    const on = points.filter((pt) => center(pt));
    const choices = on.sort((a, b) => b.p.a - a.p.a || b.p.kinetic - a.p.kinetic);
    const labels = selected >= 0 ? choices.filter((pt) => pt.p.index === selected) : [];
    if (selected < 0) {
      for (const pt of choices) {
        if (labels.length >= (small ? 1 : 3)) break;
        if (labels.some((o) => o.p.group === pt.p.group)) continue;
        labels.push(pt);
      }
    }
    const used = [];
    for (const { x, y, p } of labels) {
      const width = small ? 136 : 160,
        height = 48;
      let best = null;
      for (const sign of [x > w / 2 ? 1 : -1, x > w / 2 ? -1 : 1]) {
        for (const dy of [-62, 62, -111, 111, 0]) {
          const left = clamp(x + (sign > 0 ? 38 : -width - 38), 5, w - width - 5),
            top = clamp(y + dy - height / 2, 5, h - height - 5);
          const inside = (a, b) =>
            a > left - 10 && a < left + width + 10 && b > top - 8 && b < top + height + 8;
          if (
            inside(x, y) ||
            inside(focus.x, focus.y) ||
            used.some((box) => Math.abs(left - box.left) < width + 8 && Math.abs(top - box.top) < height + 8)
          )
            continue;
          const score =
            on.filter((pt) => inside(pt.x, pt.y)).length * 200 +
            Math.hypot(x - left - width / 2, y - top - height / 2);
          if (!best || best.score > score) best = { score, left, top };
        }
      }
      if (!best || best.score > 200) continue;
      const { left, top } = best;
      used.push(best);
      line(
        { x, y },
        { x: clamp(x, left, left + width), y: clamp(y, top, top + height) },
        p.color + 'ca',
        1.3,
        ink,
      );
      dot({ x, y }, 8, p.color, false, ink);
      ink.fillStyle = '#05101efa';
      ink.beginPath();
      ink.roundRect(left, top, width, height, 7);
      ink.fill();
      ink.fillStyle = p.color;
      ink.fillRect(left, top + 4, 2, height - 8);
      text(p.name, left + 9, top + 14, p.color, 'left', true);
      text(energy(p.kinetic) + ' · ' + degrees(p), left + 9, top + 34, '#f5f8ff', 'left');
      points.push({ x: left + width / 2, y: top + height / 2, p, box: { left, top, width, height } });
    }
  }
  // Before picking one product, fold all azimuths onto the upper half-plane.
  // Each ray keeps its full speed and its polar angle from the beam.
  function directions(products, fraction, filter) {
    const radius = Math.min(w * 0.445, h - 80);
    const baseline = (h + radius) / 2;
    camera.left = -w / (2 * radius);
    camera.right = -camera.left;
    camera.top = baseline / radius;
    camera.bottom = (baseline - h) / radius;
    camera.updateProjectionMatrix();
    focus = project(0, 0, 0);
    unit = radius;
    const active = products.filter((p) => !filter || p.group === filter);
    const point = (a, r) => ({ x: focus.x + r * Math.cos(a), y: focus.y - r * Math.sin(a) });
    for (const sign of [-1, 1]) {
      const forward = sign > 0;
      const start = forward ? -Math.PI / 2 : -Math.PI;
      c.beginPath();
      c.moveTo(focus.x, focus.y);
      c.arc(focus.x, focus.y, radius, start, start + Math.PI / 2);
      c.fillStyle = forward ? '#4dddc514' : '#ffb55a10';
      c.fill();
      const count = active.filter((p) => p.vx * sign > 0).length;
      text(
        count + (forward ? ' forward →' : ' backward'),
        focus.x + sign * radius * 0.56,
        baseline + 24,
        forward ? '#84f1ce' : '#ffcf79',
        'center',
        true,
      );
    }
    for (const speed of [0.5, 1]) {
      c.beginPath();
      c.arc(focus.x, focus.y, radius * speed, Math.PI, tau);
      c.strokeStyle = '#9dbcd877';
      c.stroke();
    }
    for (let degrees = 0; degrees <= 180; degrees += 15) {
      const a = (degrees * Math.PI) / 180;
      line(focus, point(a, radius), degrees % 90 ? '#a1c6d528' : '#94c6d989');
      if (degrees % 30 === 0 && degrees !== 0 && degrees !== 180) {
        const pos = point(a, radius + 18);
        text(degrees + '°', pos.x, pos.y);
      }
    }
    rays(
      products.map((p) => ({ ...p, vy: Math.hypot(p.vy, p.vz), vz: 0 })),
      fraction,
      -1,
      filter,
    );
    if (fraction === 1) {
      text('Half light speed', focus.x, baseline - radius / 2, '#e1f3ff');
      text('Light speed', focus.x, baseline - radius + 14, '#e1f3ff');
    }
  }
  // Rotate about the beam so the selected vector lies entirely on the
  // screen. Its angle is now measurable directly, with no foreshortening.
  function angularPlane(products, selected) {
    const p = products[selected];
    const az = Math.atan2(p.vz, p.vy),
      cs = Math.cos(az),
      sn = Math.sin(az);
    return products.map((q) => ({ ...q, vy: q.vy * cs + q.vz * sn, vz: q.vz * cs - q.vy * sn }));
  }
  function protractor(p) {
    if (p.angle === null) return;
    const a = (p.angle * Math.PI) / 180;
    const R = 0.91 * unit;
    const on = (angle, r) => ({ x: focus.x + r * Math.cos(angle), y: focus.y - r * Math.sin(angle) });
    ink.save();
    ink.beginPath();
    ink.moveTo(focus.x, focus.y);
    ink.arc(focus.x, focus.y, R, 0, -a, true);
    ink.closePath();
    ink.fillStyle = '#ffbf4615';
    ink.fill();
    ink.beginPath();
    ink.arc(focus.x, focus.y, R, 0, -a, true);
    ink.lineWidth = 2;
    ink.strokeStyle = '#ffcf79';
    ink.stroke();
    for (let i = 0; i <= 180; i += 5) {
      const rad = (i * Math.PI) / 180;
      line(on(rad, R), on(rad, R + (i % 30 ? 4 : 10)), rad <= a ? '#ffda92' : '#a2bad985', 1, ink);
    }
    line(focus, on(0, R), '#78efcb', 1.3, ink);
    ink.setLineDash([4, 5]);
    line(focus, on(a, R), '#ffda92', 1.3, ink);
    ink.restore();
    text('Beam →', focus.x + R - 24, focus.y + 13, '#80ebce', 'center', true);
    // Keep the physical protractor at true scale. Only the keyed inset
    // enlarges small forward angles, using round 1/2/5 scale steps.
    if (p.angle > 0 && p.angle < 3 && unit > 84) {
      const exponent = Math.floor(Math.log10(25 / p.angle));
      const base = 10 ** exponent;
      const gain = base * ([5, 2, 1].find((n) => n * base * p.angle <= 25) ?? 1);
      const x = focus.x,
        y = focus.y - unit * 0.42,
        length = Math.min(128, unit * 0.84);
      const start = { x: x - length / 2, y };
      ink.save();
      line(start, { x: x + length / 2, y }, '#78efcb', 1.5, ink);
      line(
        start,
        { x: start.x + length * Math.cos(a * gain), y: y - length * Math.sin(a * gain) },
        '#ffcf79',
        2,
        ink,
      );
      text('Angle ' + gain + 'x', x, y + 14, '#ffcf79');
      ink.restore();
    }
    text(
      (p.angle > 0 && p.angle < 1 ? String(+p.angle.toPrecision(3)) : p.angle.toFixed(2)) + '°',
      focus.x,
      focus.y + unit * 0.42,
      '#ffcf79',
      'center',
      true,
    );
    text('from beam', focus.x, focus.y + unit * 0.42 + 17);
  }
  function draw(result, progress, selected, filter) {
    if (!w || !h) return;
    if (turn) {
      const s = smoothstep((performance.now() - turn.start) / 630, 0, 1);
      if (mode === 'orbit') {
        camera.position.set(...orbitPosition(progress)).setLength(8);
        camera.lookAt(orbit.target);
        turn.to.copy(camera.quaternion);
      }
      camera.quaternion.slerpQuaternions(turn.old, turn.to, s);
      camera.position.set(0, 0, 8).applyQuaternion(camera.quaternion);
      if (s === 1) {
        orbit.enabled = true;
        turn = null;
      }
      redraw();
    }
    if (mode === 'orbit' && automatic && !still.matches && !turn) {
      camera.position.set(...orbitPosition(progress)).setLength(8);
      camera.lookAt(orbit.target);
    }
    const radius = Math.min(w * 0.465, h * 0.45);
    camera.left = -w / (2 * radius);
    camera.right = -camera.left;
    camera.top = h / (2 * radius);
    camera.bottom = -camera.top;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    unit = radius * camera.zoom;
    focus = project(0, 0, 0);
    c.clearRect(0, 0, w, h);
    ink.clearRect(0, 0, w, h);
    points = [];
    if (mode === 'plot') {
      plot(result.products, selected, filter);
      return;
    }
    const f = clamp((progress - impact) / (1 - impact), 0, 1);
    if (mode === 'polar' && selected < 0 && progress >= impact && h > 170 && w > 270) {
      directions(result.products, f, filter);
      return;
    }
    guides(f);
    if (progress < impact + 0.052) incoming(result, progress);
    if (progress >= impact && mode === 'polar' && selected >= 0) {
      rays(angularPlane(result.products, selected), f, selected, filter);
      protractor(result.products[selected]);
    } else if (progress >= impact) rays(result.products, f, selected, filter);
    flash(
      still.matches ? 0 : 0.72 * Math.max(0, 1 - Math.abs(progress - impact) * (progress < impact ? 28 : 9)),
    );
    if (mode !== 'polar' && (f > 0.25 || selected >= 0)) callouts(selected);
    if (progress > impact && selected >= 0 && mode === 'side' && unit > 65) {
      const pt = project(1.0, 0, 0);
      if (center(pt)) text('Beam →', Math.min(w - 34, pt.x), pt.y - 11, '#80ebce', 'center', true);
    }
  }
  canvas.addEventListener('pointerdown', (e) => {
    start = [e.clientX, e.clientY];
  });
  canvas.addEventListener('pointerup', (e) => {
    if (!start || Math.hypot(e.clientX - start[0], e.clientY - start[1]) > 5) return;
    const rect = canvas.getBoundingClientRect(),
      x = e.clientX - rect.left,
      y = e.clientY - rect.top;
    let id = -1,
      d = 24;
    for (const pt of points) {
      if (pt.box) {
        const b = pt.box;
        if (x >= b.left && x <= b.left + b.width && y >= b.top && y <= b.top + b.height) id = pt.p.index;
      } else {
        const dx = pt.x - focus.x,
          dy = pt.y - focus.y;
        const a =
          mode === 'plot'
            ? 1
            : clamp(((x - focus.x) * dx + (y - focus.y) * dy) / Math.max(1, dx * dx + dy * dy), 0.15, 1);
        const distance = Math.min(
          Math.hypot(pt.x - x, pt.y - y),
          Math.hypot(focus.x + a * dx - x, focus.y + a * dy - y) + 7,
        );
        if (distance < d) {
          d = distance;
          id = pt.p.index;
        }
      }
    }
    pick(id);
  });
  return { draw, reset };
}
