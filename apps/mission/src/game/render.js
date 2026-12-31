/**
 * Drawing the habitat: clean line art on the dark background, rails as ticks, stations as soft
 * glows, crew as rounded figures with colored visors (yours in the live-readout blue), water
 * panels in pale blue, the shelter's sectors glowing amber by their share of a storm's dose and
 * always showing their depth.
 *
 * Radiation is drawn as sparse drifting points, like the 3D explorer's tracers: a few faint ones
 * crossing in every direction in cruise (cosmic rays are isotropic and nothing hides you from
 * them), many amber ones in a storm. They are dimmer inside the shelter. Nothing steers around
 * them.
 */
import { sectorDepths, sectorShares } from '../sim/dose.js';
import { W, H, HULL, RING, RACK, BULKHEAD, STATIONS, PERSON_R, sectorAngle, sectorSpan } from './ship.js';
import { placeLabel, rgba } from './view.js';

const TAU = Math.PI * 2;
const VISORS = ['#8fd0ff', '#f2a07b', '#9fe0a8', '#d7b4ff'];

export function createCabinRenderer(C) {
  const parts = [];
  let seedP = 0;
  const pr = () => (seedP = (Math.imul(seedP, 1103515245) + 12345) >>> 0) / 4294967296;

  function spawn(kind) {
    // enter from a random point on a circle around the ship, cross in a random direction
    const a = pr() * TAU,
      b = a + Math.PI + (pr() - 0.5) * 1.6;
    const sp = kind === 'storm' ? 260 + pr() * 240 : 180 + pr() * 260;
    parts.push({
      x: W / 2 + Math.cos(a) * 620,
      y: H / 2 + Math.sin(a) * 620,
      vx: Math.cos(b) * sp,
      vy: Math.sin(b) * sp,
      kind,
      life: 0,
    });
  }

  /** Step the cosmetic particles: `storm` 0 to 1 sets the amber density. */
  function particles(dt, storm, still) {
    const wantG = 26,
      wantS = Math.round(170 * storm);
    let g = 0,
      s = 0;
    for (const p of parts) p.kind === 'gcr' ? g++ : s++;
    if (!still) {
      for (let k = g; k < wantG; k++) spawn('gcr');
      for (let k = s; k < wantS; k++) spawn('storm');
    } else if (parts.length < wantG + wantS) {
      // reduced motion: a still scatter of points
      while (parts.length < wantG + wantS) {
        spawn(parts.length < wantG ? 'gcr' : 'storm');
        const p = parts[parts.length - 1];
        p.x = 40 + pr() * (W - 80);
        p.y = 30 + pr() * (H - 60);
      }
    }
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      if (!still) {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }
      p.life += dt;
      const out = p.x < -700 || p.x > W + 700 || p.y < -700 || p.y > H + 700 || p.life > 6;
      if ((out && !still) || (p.kind === 'storm' && s > wantS)) {
        parts.splice(i, 1);
        if (p.kind === 'storm') s--;
      }
    }
  }

  function hullPath(ctx) {
    ctx.beginPath();
    HULL.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
  }

  function person(ctx, x, y, visor, { me = false, carrying = false } = {}) {
    ctx.save();
    ctx.translate(x, y);
    if (me) {
      const g = ctx.createRadialGradient(0, 0, 4, 0, 0, 34);
      g.addColorStop(0, rgba(C.accInk, 0.22));
      g.addColorStop(1, rgba(C.accInk, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, 34, 0, TAU);
      ctx.fill();
    }
    // suit
    ctx.fillStyle = '#d9d6cf';
    ctx.strokeStyle = '#05070b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, PERSON_R, 0, TAU);
    ctx.fill();
    ctx.stroke();
    // backpack
    ctx.fillStyle = '#9a978f';
    ctx.beginPath();
    ctx.roundRect(-PERSON_R + 1, -7, 7, 14, 3);
    ctx.fill();
    // visor
    ctx.fillStyle = visor;
    ctx.beginPath();
    ctx.ellipse(4, -1, 8, 6.5, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath();
    ctx.ellipse(6, -3.5, 2.6, 1.6, -0.5, 0, TAU);
    ctx.fill();
    if (carrying) {
      ctx.fillStyle = rgba(C.accInk, 0.35);
      ctx.strokeStyle = C.accInk;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(-10, PERSON_R - 2, 20, 26, 4);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  /**
   * Draw a frame.
   * @param {CanvasRenderingContext2D} ctx
   * @param {object} v the world view
   * @param {object} s state: cabin, run, plan, time, storm (0..1), still, stick, bounds (the part
   *   of the canvas labels may use, [left, top, right, bottom])
   */
  function draw(ctx, box, v, s) {
    const { cabin, run, plan } = s;
    const dpr = box.dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = C.bg;
    ctx.fillRect(0, 0, box.w, box.h);
    v.apply(ctx, dpr);
    const t = s.time;
    const stormOn = cabin.storm;

    // deck
    hullPath(ctx);
    const g = ctx.createRadialGradient(W * 0.55, H / 2, 40, W / 2, H / 2, W * 0.6);
    g.addColorStop(0, '#10141c');
    g.addColorStop(1, '#090b10');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.save();
    hullPath(ctx);
    ctx.clip();
    ctx.fillStyle = 'rgba(255,255,255,0.035)';
    for (let x = 30; x < W; x += 40) for (let y = 30; y < H; y += 40) ctx.fillRect(x - 1, y - 1, 2, 2);
    ctx.restore();

    // hull: a double line with rail ticks
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#3c414c';
    ctx.lineWidth = 9;
    hullPath(ctx);
    ctx.stroke();
    ctx.strokeStyle = '#11151c';
    ctx.lineWidth = 5;
    hullPath(ctx);
    ctx.stroke();
    ctx.strokeStyle = '#59606c';
    ctx.lineWidth = 2;
    for (let i = 0; i < HULL.length; i++) {
      const [x1, y1] = HULL[i],
        [x2, y2] = HULL[(i + 1) % HULL.length];
      const L = Math.hypot(x2 - x1, y2 - y1),
        n = Math.floor(L / 34);
      const nx = -(y2 - y1) / L,
        ny = (x2 - x1) / L;
      for (let k = 1; k <= n; k++) {
        const f = k / (n + 1),
          x = x1 + (x2 - x1) * f,
          y = y1 + (y2 - y1) * f;
        ctx.beginPath();
        ctx.moveTo(x + nx * 6, y + ny * 6);
        ctx.lineTo(x + nx * 12, y + ny * 12);
        ctx.stroke();
      }
    }
    // windows on the flight deck
    ctx.strokeStyle = rgba(C.accInk, 0.35);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(W - 166, H / 2, 140, -0.5, 0.5);
    ctx.stroke();

    // bulkhead
    ctx.strokeStyle = '#3c414c';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(BULKHEAD.x, 26);
    ctx.lineTo(BULKHEAD.x, BULKHEAD.door[0]);
    ctx.moveTo(BULKHEAD.x, BULKHEAD.door[1]);
    ctx.lineTo(BULKHEAD.x, H - 26);
    ctx.stroke();
    ctx.lineCap = 'butt';

    // stations
    for (const st of STATIONS) {
      const task = cabin.tasks.find((x) => x.station.id === st.id);
      const on = !!task;
      const pulse = on ? 0.6 + 0.4 * Math.sin(t * 3 + st.x) : 0;
      const rg = ctx.createRadialGradient(st.x, st.y, 2, st.x, st.y, on ? 56 : 30);
      rg.addColorStop(0, rgba(on ? C.accInk : C.ink2, on ? 0.2 + 0.18 * pulse : 0.07));
      rg.addColorStop(1, rgba(on ? C.accInk : C.ink2, 0));
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(st.x, st.y, on ? 56 : 30, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = on ? rgba(C.accInk, 0.8) : '#3c414c';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(st.x - 11, st.y - 11, 22, 22, 5);
      ctx.stroke();
      if (task && task.progress > 0) {
        ctx.strokeStyle = C.accInk;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(st.x, st.y, 30, -Math.PI / 2, -Math.PI / 2 + TAU * Math.min(1, task.progress));
        ctx.stroke();
      }
    }

    // rack
    const R = RACK;
    ctx.fillStyle = '#0d1117';
    ctx.strokeStyle = stormOn ? rgba(C.accInk, 0.9) : '#4a505c';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(R.x - R.w / 2, R.y - R.h / 2, R.w, R.h, 6);
    ctx.fill();
    ctx.stroke();
    const n = plan.panels;
    const slotH = (R.h - 12) / n;
    for (let k = 0; k < n; k++) {
      const full = k < run.rack;
      ctx.fillStyle = full ? rgba(C.accInk, 0.3) : 'rgba(255,255,255,0.02)';
      ctx.strokeStyle = full ? rgba(C.accInk, 0.85) : '#2a2d34';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(R.x - R.w / 2 + 6, R.y + R.h / 2 - 6 - (k + 1) * slotH + 2, R.w - 12, slotH - 4, 3);
      ctx.fill();
      ctx.stroke();
    }
    if (stormOn && run.rack > 0 && !cabin.carrying) {
      const a = 0.35 + 0.35 * Math.sin(t * 6);
      ctx.strokeStyle = rgba(C.accInk, a);
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(R.x - R.w / 2 - 8, R.y - R.h / 2 - 8, R.w + 16, R.h + 16, 10);
      ctx.stroke();
    }

    // shelter ring: each sector drawn as thick as its depth, glowing by its share of the dose
    const depths = sectorDepths(plan.wall, plan.shelter, run.panels);
    const focus = cabin.focusStorm;
    const shares = focus ? sectorShares(focus, depths) : null;
    const maxShare = shares ? Math.max(...shares) : 0;
    for (let k = 0; k < 8; k++) {
      const [s0, s1] = sectorSpan(k);
      const a0 = s0 + 0.03,
        a1 = s1 - 0.03;
      const segs = [[a0, a1]];
      const base = plan.wall + plan.shelter[k].structure;
      const thick = 6 + base * 0.32;
      if (shares) {
        const glow = shares[k] / (maxShare || 1);
        ctx.strokeStyle = rgba(C.warn, 0.08 + 0.5 * glow * s.storm);
        ctx.lineWidth = thick + 18 * glow;
        for (const [p, q] of segs) {
          ctx.beginPath();
          ctx.arc(RING.x, RING.y, (RING.ro + RING.ri) / 2, p, q);
          ctx.stroke();
        }
      }
      ctx.strokeStyle = shares ? rgba(C.warn, 0.25 + 0.65 * (shares[k] / (maxShare || 1))) : '#4a505c';
      ctx.lineWidth = thick;
      for (const [p, q] of segs) {
        ctx.beginPath();
        ctx.arc(RING.x, RING.y, (RING.ro + RING.ri) / 2 + 4, p, q);
        ctx.stroke();
      }
      // panels, stacked against the inner wall
      for (let j = 0; j < run.panels[k]; j++) {
        const r = RING.ri - 8 - j * 9;
        ctx.strokeStyle = C.accInk;
        ctx.lineWidth = 6.5;
        ctx.beginPath();
        ctx.arc(RING.x, RING.y, r, a0 + 0.04, a1 - 0.04);
        ctx.stroke();
        ctx.strokeStyle = rgba(C.accInk, 0.25);
        ctx.lineWidth = 9;
        ctx.stroke();
      }
      // free slots, as faint ticks, while panels can go there
      if (stormOn)
        for (let j = run.panels[k]; j < plan.shelter[k].cap; j++) {
          const r = RING.ri - 8 - j * 9;
          ctx.strokeStyle = 'rgba(143,208,255,0.12)';
          ctx.lineWidth = 2;
          ctx.setLineDash([4, 5]);
          ctx.beginPath();
          ctx.arc(RING.x, RING.y, r, a0 + 0.08, a1 - 0.08);
          ctx.stroke();
          ctx.setLineDash([]);
        }
    }
    // the hatch
    ctx.strokeStyle = rgba(C.ink2, 0.4);
    ctx.lineWidth = 1.5;
    ctx.setLineDash([3, 4]);
    ctx.beginPath();
    ctx.arc(RING.x, RING.y, RING.ro + 12, Math.PI - RING.gap, Math.PI + RING.gap);
    ctx.stroke();
    ctx.setLineDash([]);

    // crew
    cabin.crew.forEach((c, i) => {
      const bob = Math.sin(c.bob * 1.3) * 2;
      person(ctx, c.x, c.y + bob, VISORS[i + 1]);
    });

    // particles (cosmetic)
    for (const p of parts) {
      const inside = Math.hypot(p.x - RING.x, p.y - RING.y) < RING.ri;
      const k = inside ? (stormOn ? 0.25 : 0.7) : 1;
      if (p.kind === 'gcr') {
        ctx.strokeStyle = rgba(C.ink2, 0.78 * k);
        ctx.lineWidth = Math.max(1.6, 1.4 / v.s);
      } else {
        ctx.strokeStyle = rgba(C.warn, 0.75 * k);
        ctx.lineWidth = 2;
      }
      const L = s.still ? 0.011 : 0.02;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - p.vx * L, p.y - p.vy * L);
      ctx.stroke();
    }

    // you
    const me = cabin.me;
    if (!s.still && me.speed > 120) {
      ctx.strokeStyle = rgba(C.accInk, 0.18);
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(me.x, me.y);
      ctx.lineTo(me.x - me.vx * 0.09, me.y - me.vy * 0.09);
      ctx.stroke();
      ctx.lineCap = 'butt';
    }
    person(ctx, me.x, me.y, VISORS[0], { me: true, carrying: cabin.carrying });

    // effects in world space
    for (const f of cabin.fx) {
      const k = f.t / f.life;
      const out = 1 - (1 - k) * (1 - k); // ease out
      if (f.kind === 'place' || f.kind === 'grab' || f.kind === 'done') {
        ctx.strokeStyle = rgba(C.accInk, 1 - k);
        ctx.lineWidth = 3 * (1 - k) + 1;
        ctx.beginPath();
        ctx.arc(f.x, f.y, 10 + (f.kind === 'done' ? 60 : 40) * out, 0, TAU);
        ctx.stroke();
      }
      if (f.kind === 'place') {
        // the sector that took the panel flashes once
        const [p0, p1] = sectorSpan(f.k);
        ctx.strokeStyle = rgba(C.accInk, 0.55 * (1 - k));
        ctx.lineWidth = 16;
        ctx.beginPath();
        ctx.arc(RING.x, RING.y, (RING.ro + RING.ri) / 2 + 4, p0 + 0.03, p1 - 0.03);
        ctx.stroke();
      } else if (f.kind === 'push' && !s.still) {
        // a puff off the rail: a half ring opening away from the wall, and a few specks
        const a = Math.atan2(f.ny, f.nx);
        ctx.strokeStyle = rgba(C.ink, 0.45 * (1 - k));
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(f.x, f.y, 6 + 22 * out, a - 1.2, a + 1.2);
        ctx.stroke();
        ctx.fillStyle = rgba(C.ink2, 0.6 * (1 - k));
        for (let i = -2; i <= 2; i++) {
          const b = a + i * 0.5;
          const r = 8 + 26 * out * (1 - 0.15 * Math.abs(i));
          ctx.fillRect(f.x + Math.cos(b) * r - 1, f.y + Math.sin(b) * r - 1, 2.5, 2.5);
        }
      } else if (f.kind === 'bump' && !s.still) {
        ctx.strokeStyle = rgba(C.ink2, 0.5 * f.a * (1 - k));
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(f.x, f.y, 4 + 16 * out, 0, TAU);
        ctx.stroke();
      }
    }

    // labels in screen space, upright: whole on the screen, clear of the stations and each other
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const fs = Math.max(13, Math.min(26, 9.5 * v.s));
    const lh = fs * 1.2;
    const { bounds } = s;
    const square = (p, r) => [p.x - r, p.y - r, p.x + r, p.y + r];
    const taken = STATIONS.map((st) => square(v.toScreen(st.x, st.y), 12 * v.s + 1));
    const rack = v.toScreen(RACK.x, RACK.y);
    const rackW = ((v.rot ? RACK.h : RACK.w) / 2) * v.s + 3,
      rackH = ((v.rot ? RACK.w : RACK.h) / 2) * v.s + 3;
    taken.push([rack.x - rackW, rack.y - rackH, rack.x + rackW, rack.y + rackH]);
    ctx.font = `500 ${fs}px ${C.mono}`;
    for (let k = 0; k < 8; k++) {
      const a = sectorAngle(k);
      const p = v.toScreen(RING.x + Math.cos(a) * (RING.ro + 26), RING.y + Math.sin(a) * (RING.ro + 26));
      const d = depths[k];
      const thin = shares ? shares[k] / (maxShare || 1) : 0;
      ctx.fillStyle = shares && thin > 0.8 ? C.warn : d >= plan.guideline ? C.ink2 : C.muted;
      ctx.fillText(String(d), p.x, p.y);
      taken.push(square(p, fs * 0.6));
    }
    ctx.font = `${fs}px ${C.sans}`;
    /** Name what is at p, `gapY` above or below it or `gapX` beside it. */
    const name = (text, p, gapX, gapY, color) => {
      const w = ctx.measureText(text).width + 4;
      const up = [p.x, p.y - gapY],
        down = [p.x, p.y + gapY];
      const tries = [
        ...(v.rot ? [up, down] : [down, up]),
        [p.x - gapX - w / 2, p.y],
        [p.x + gapX + w / 2, p.y],
      ];
      const at = placeLabel(tries, w, lh, bounds, taken);
      ctx.fillStyle = color;
      ctx.fillText(text, at.x, at.y);
    };
    name(
      stormOn ? `Water panels ${run.rack}` : 'Water rack',
      rack,
      rackW + 6,
      rackH + lh / 2 + 3,
      stormOn ? C.accInk : C.ink2,
    );
    for (const st of STATIONS) {
      const task = cabin.tasks.find((x) => x.station.id === st.id);
      // under the storm strip there is no station to name
      if (v.toScreen(st.x, st.y).y < bounds[1]) continue;
      name(
        task ? `${st.name} +${task.value}` : st.name,
        v.toScreen(st.x, st.y),
        14 * v.s + 4,
        22 * v.s + lh / 2 + 3,
        task ? C.accInk : C.ink2,
      );
    }
    // the shelter's name, quietly, when nobody is in the way
    if (![cabin.me, ...cabin.crew].some((c) => Math.hypot(c.x - RING.x, c.y - RING.y) < 65)) {
      const p = v.toScreen(RING.x, RING.y);
      ctx.fillStyle = stormOn ? C.warn : C.ink2;
      ctx.font = `500 ${Math.max(12, fs - 1)}px ${C.sans}`;
      if (v.s < 0.4) ctx.fillText('Shelter', p.x, p.y);
      else {
        ctx.fillText('Shelter', p.x, p.y - fs * 0.6);
        ctx.fillText('g/cm²', p.x, p.y + fs * 0.6);
      }
    }
    ctx.font = `${fs}px ${C.sans}`;
    for (const f of cabin.fx) {
      if (f.kind !== 'text') continue;
      const p = v.toScreen(f.x, f.y);
      const w = ctx.measureText(f.text).width;
      const at = placeLabel([[p.x, p.y - 18 * (f.t / f.life)]], w, lh, bounds, []);
      ctx.fillStyle = rgba(C.accInk, 1 - f.t / f.life);
      ctx.fillText(f.text, at.x, at.y);
    }
    // the touch stick
    if (s.stick) {
      ctx.strokeStyle = 'rgba(240,239,236,0.25)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(s.stick.ox, s.stick.oy, 55, 0, TAU);
      ctx.stroke();
      ctx.fillStyle = 'rgba(143,208,255,0.35)';
      ctx.beginPath();
      ctx.arc(s.stick.x, s.stick.y, 20, 0, TAU);
      ctx.fill();
    }
  }

  return { draw, particles };
}
