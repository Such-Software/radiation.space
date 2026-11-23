/**
 * The renderer, on a recording 2D context: what is drawn, in which style, inside which clip.
 * Fixtures: the 24 h GOES proton record with S lines on the >=10 MeV series, the 7-day Kp record as
 * bars colored by G level, and the model's ISS spectrum with the 2003 Oct 28 event in fluence mode.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  layout,
  drawBase,
  drawOverlay,
  hitTest,
  resolveAxes,
  dashFor,
  DEFAULT_THEME,
} from '../chart/render.js';
import { drawSpark, sparkHit } from '../chart/spark.js';
import { S, G, refLines, gLevel } from '../swpc-scales.js';
import { levelColor, colorOf } from '../palette.js';
import { loadFixture, fluenceSpectrum, recordingContext } from './fixture.js';

/** Replay a recording: every stroke, fill and text with the style in effect and its path. */
function replay(ctx) {
  const st = { lineDash: [], globalAlpha: 1, clip: null };
  const stack = [];
  let path = [];
  let lastRect = null;
  const out = { strokes: [], fills: [], texts: [], rects: [], clips: [] };
  for (const c of ctx.calls) {
    const [op, ...a] = c;
    if (op === 'set') st[a[0]] = a[1];
    else if (op === 'setLineDash') st.lineDash = a[0];
    else if (op === 'save') stack.push({ ...st });
    else if (op === 'restore') Object.assign(st, stack.pop());
    else if (op === 'beginPath') path = [];
    else if (op === 'moveTo' || op === 'lineTo') path.push([op, a[0], a[1]]);
    else if (op === 'rect') lastRect = a;
    else if (op === 'arc') path.push(['arc', a[0], a[1]]);
    else if (op === 'clip') {
      st.clip = lastRect;
      out.clips.push(lastRect);
    } else if (op === 'stroke') out.strokes.push({ ...st, path });
    else if (op === 'fill') out.fills.push({ ...st, path });
    else if (op === 'fillText') out.texts.push({ ...st, text: a[0], x: a[1], y: a[2] });
    else if (op === 'fillRect') out.rects.push({ ...st, x: a[0], y: a[1], w: a[2], h: a[3] });
  }
  return out;
}

const W = 720;
const H = 400;
const draw = (spec, state = {}, opts = {}) => {
  const ctx = recordingContext();
  const L = layout(ctx, spec, state, { width: W, height: H, ...opts });
  ctx.calls.length = 0;
  drawBase(ctx, L, spec, state, DEFAULT_THEME);
  return { L, r: replay(ctx), ctx };
};

const spectrum = await fluenceSpectrum();
const spec = {
  ...spectrum,
  x: { ...spectrum.x, type: 'log' },
  y: { type: 'log' },
  series: spectrum.series.map((s) => ({
    ...s,
    color: colorOf(s.id),
    dash: s.id === 'secondary' ? 'dash' : 'solid',
  })),
};

test('series are drawn inside the plot clip, one path per unbroken run, Total last', () => {
  const { L, r } = draw(spec);
  assert.ok(r.clips.length >= 1);
  const [cx, cy, cw, ch] = r.clips[0];
  assert.deepEqual([cx, cy, cw, ch], [L.plot.x, L.plot.y, L.plot.w, L.plot.h]);
  const seriesStrokes = r.strokes.filter(
    (s) => s.lineWidth >= 1 && s.clip && spec.series.some((x) => x.color === s.strokeStyle),
  );
  for (const s of seriesStrokes)
    assert.deepEqual(s.clip, r.clips[0], 'every series stroke is clipped to the plot');
  const total = spec.series.at(-1);
  assert.equal(seriesStrokes.at(-1).strokeStyle, total.color, 'Total on top');
  assert.equal(seriesStrokes.at(-1).lineWidth, 1);
  const gcr = seriesStrokes.filter((s) => s.strokeStyle === colorOf('gcr'));
  assert.equal(gcr.length, 1, 'GCR is one unbroken path');
  for (const s of seriesStrokes) assert.ok(s.path.length >= 2);
});

test('dash patterns scale with the line width', () => {
  const { r } = draw(spec);
  const sec = r.strokes.find((s) => s.strokeStyle === colorOf('secondary'));
  assert.deepEqual(sec.lineDash, dashFor('dash', 2));
  assert.deepEqual(dashFor('dash', 2), [8, 5]);
  assert.deepEqual(dashFor('dot', 1), [1, 2]);
  const gcr = r.strokes.find((s) => s.strokeStyle === colorOf('gcr'));
  assert.deepEqual(gcr.lineDash, []);
});

test('fluence mode: the right-hand unit title and labels only while a fluence series is visible', () => {
  const fluenceTitle = 'event fluence (cm⁻² MeV⁻¹)';
  const rateTitle = 'omni flux (cm⁻² s⁻¹ MeV⁻¹)';
  const { L, r } = draw(spec);
  const texts = r.texts.map((t) => t.text);
  assert.ok(texts.includes(rateTitle), 'left title names the rate unit');
  assert.ok(texts.includes(fluenceTitle), 'right title names the fluence unit');
  const right = r.texts.filter((t) => t.x > L.plot.x + L.plot.w && /^10/.test(t.text));
  assert.ok(right.length >= 3, 'decade labels repeated on the right');
  const hidden = draw(spec, { hidden: new Set(['sep']) });
  assert.ok(!hidden.r.texts.some((t) => t.text === fluenceTitle));
  assert.ok(hidden.L.plot.w > L.plot.w, 'the right margin goes with it');
  assert.ok(!hidden.r.strokes.some((s) => s.strokeStyle === colorOf('sep')));
});

test('fluence mode: each unit group on its own scale, the rates never fitted to the fluence', () => {
  // no app domains: both axes fitted, the right one whole decades above the left while the event
  // above its group's floor fits in the left axis' span
  const fmax = Math.max(...spec.series.find((s) => s.id === 'sep').y);
  const fluence = { ...spec.units.fluence, floor: fmax * 1e-6 };
  const fitted = { ...spec, y: { type: 'log' }, units: { ...spec.units, fluence } };
  const ax = resolveAxes(fitted, {});
  const rates = fitted.series.filter((s) => s.unit === 'rate');
  const rmax = Math.max(...rates.flatMap((s) => Array.from(s.y)));
  assert.ok(ax.y.domain[1] < rmax * 10, 'the left axis is the rates');
  assert.equal(ax.y2.key, 'fluence');
  assert.equal(ax.y2.label, 'event fluence (cm⁻² MeV⁻¹)');
  const k = Math.log10(ax.y2.domain[1] / ax.y.domain[1]);
  assert.ok(Math.abs(k - Math.round(k)) < 1e-9 && k >= 1, 'moved by whole decades');
  assert.ok(ax.y2.domain[1] >= fmax, 'and holds the event');
  // each series on its own scale: SEP's top point at the right axis' pixel, GCR's on the left's
  const { L, r } = draw(fitted);
  const sep = spec.series.find((s) => s.id === 'sep');
  const top = sep.y.indexOf(fmax);
  const stroke = r.strokes.find((s) => s.strokeStyle === colorOf('sep'));
  const want = L.sy2.fwd(fmax);
  assert.ok(
    stroke.path.some(([, , y]) => Math.abs(y - want) < 0.01),
    `SEP peak at ${want}`,
  );
  assert.ok(Math.abs(L.sy.fwd(fmax) - want) > 20, 'not where the left scale would put it');
  assert.ok(sep.x[top] > 0);
  // the right labels sit on the shared grid: every right tick at a left grid line
  for (const t of L.yt2.ticks.filter((t) => t.label))
    assert.ok(
      L.yt.grid.some((g) => Math.abs(g.p - t.p) < 0.5),
      `right label ${t.label} on a grid line`,
    );
  // an app domain for the second group wins, as the app's y domain does for the first
  const given = { ...fitted, units: { ...fitted.units, fluence: { ...fluence, domain: [1, 1e3] } } };
  assert.deepEqual(resolveAxes(given, {}).y2.domain, [1, 1e3]);
  // a box zoom keeps a range per axis
  const zoomed = resolveAxes(fitted, { view: { x: [1, 10], y: [1, 10], y2: [1e5, 1e7] } });
  assert.deepEqual(
    [zoomed.y.domain, zoomed.y2.domain],
    [
      [1, 10],
      [1e5, 1e7],
    ],
  );
  // an event wider than the left span gets its own padded fit; hidden, it has no axis
  const wide = resolveAxes({ ...fitted, units: spec.units }, {}).y2.domain;
  assert.ok(Math.abs(Math.log10(wide[1] / fmax) - 0.15) < 1e-9);
  assert.equal(resolveAxes(fitted, { hidden: new Set(['sep']) }).y2, undefined);
});

test('tick labels in the tick color, at least the 2:1 decade grid of the explorer', () => {
  const { r } = draw(spec);
  const decades = r.texts.filter((t) => /^10[⁰¹²³⁴⁵⁶⁷⁸⁹⁻]+$/.test(t.text));
  assert.ok(decades.length >= 10);
  for (const t of decades) assert.equal(t.fillStyle, DEFAULT_THEME.tick);
});

const protons = loadFixture('protons-24h');
const live = {
  title: 'GOES protons',
  x: { type: 'time' },
  y: { type: 'log', label: 'integral flux (pfu)', domain: [0.1, 1e5] },
  series: [
    { id: 'ge10', label: '≥10 MeV', x: protons.t, y: protons.col.ge10, color: '#ff7a3d', width: 1.5 },
    {
      id: 'ge100',
      label: '≥100 MeV',
      x: protons.t,
      y: protons.col.ge100,
      color: '#b39dff',
      width: 1.5,
      mark: 'step',
    },
  ],
  refLines: refLines(S, 'ge10'),
  now: protons.t.at(-1) + 5 * 60e3,
  gapMs: 15 * 60e3,
};

test('S lines on the >=10 MeV series, labeled, and hidden with it', () => {
  const { r } = draw(live);
  const dashed = r.strokes.filter(
    (s) => s.lineDash.join() === '4,4' && s.path.length === 2 && s.path[0][2] === s.path[1][2],
  );
  assert.equal(dashed.length, 5, 'S1 to S5 inside 0.1 to 1e5 pfu');
  const labels = r.texts.filter((t) => /^S\d$/.test(t.text)).map((t) => t.text);
  assert.deepEqual(labels, ['S1', 'S2', 'S3', 'S4', 'S5']);
  const off = draw(live, { hidden: new Set(['ge10']) });
  assert.equal(off.r.texts.filter((t) => /^S\d$/.test(t.text)).length, 0);
  assert.ok(
    off.r.strokes.some((s) => s.strokeStyle === '#b39dff'),
    'the other series stays',
  );
});

test('a step series holds each value until the next point', () => {
  const { r } = draw(live);
  const step = r.strokes.find((s) => s.strokeStyle === '#b39dff');
  // every other vertex repeats the previous y: horizontal then vertical
  let holds = 0;
  for (let i = 1; i < step.path.length; i++) if (step.path[i][2] === step.path[i - 1][2]) holds++;
  assert.ok(holds >= protons.t.length - 2, `${holds} holds`);
  const line = r.strokes.find((s) => s.strokeStyle === '#ff7a3d');
  assert.equal(line.path.length, protons.t.length, 'the line series has one vertex per point at 720 px');
});

test('the now line is drawn, dashed and labeled, when now is in view', () => {
  const inView = { ...live, x: { type: 'time', domain: [protons.t[0], live.now + 3600e3] } };
  const { L, r } = draw(inView);
  const x = Math.round(L.sx.fwd(live.now)) + 0.5;
  const now = r.strokes.find((s) => s.path.length === 2 && s.path[0][1] === x && s.path[1][1] === x);
  assert.ok(now, 'a vertical line at now');
  assert.deepEqual(now.lineDash, [2, 3]);
  assert.ok(r.texts.some((t) => t.text === 'now'));
  const { r: r2 } = draw(live);
  assert.ok(!r2.texts.some((t) => t.text === 'now'), 'not drawn outside the domain');
});

test('fadeAfter draws the part after it faint', () => {
  const cut = protons.t[200];
  const s = { ...live, series: [{ ...live.series[0], fadeAfter: cut }] };
  const { r } = draw(s);
  const parts = r.strokes.filter((x) => x.strokeStyle === '#ff7a3d');
  assert.equal(parts.length, 2);
  assert.equal(parts[0].globalAlpha, 1);
  assert.ok(Math.abs(parts[1].globalAlpha - 0.35) < 1e-9);
  assert.equal(parts[0].path.at(-1)[1], parts[1].path[0][1], 'the two parts meet');
});

test('a time gap breaks the line', () => {
  const keep = [...protons.t.keys()].filter((i) => i < 100 || i >= 112); // an hour out
  const cut = {
    ...live,
    refLines: [],
    series: [
      { ...live.series[0], x: keep.map((i) => protons.t[i]), y: keep.map((i) => protons.col.ge10[i]) },
    ],
  };
  const { r } = draw(cut);
  assert.equal(r.strokes.filter((s) => s.strokeStyle === '#ff7a3d').length, 2);
});

test('Kp bars colored by G level', () => {
  const kp = loadFixture('kp-7d');
  const spec = {
    x: { type: 'time' },
    y: { type: 'linear', label: 'Kp', domain: [0, 9] },
    series: [
      {
        id: 'kp',
        label: 'Kp',
        x: kp.t,
        y: kp.col.kp,
        mark: 'bars',
        colorFor: (v) => levelColor(gLevel(v)),
        barWidth: 3 * 3600e3,
      },
    ],
    refLines: refLines(G, 'kp'),
  };
  const { L, r } = draw(spec);
  const bars = r.rects.filter((x) => x.clip);
  assert.equal(bars.length, kp.t.length);
  for (const [i, b] of bars.entries()) {
    assert.equal(b.fillStyle, levelColor(gLevel(kp.col.kp[i])));
    assert.ok(b.y + b.h <= L.plot.y + L.plot.h + 1e-9, 'anchored on the baseline');
    assert.ok(b.w >= 1);
  }
  const g1 = bars.filter((b, i) => kp.col.kp[i] >= 5);
  assert.ok(g1.length >= 1, 'the fixture has a G1 interval');
  assert.ok(g1.every((b) => b.fillStyle === levelColor(1)));
  // bars sit side by side with a gap
  assert.ok(bars[1].x - (bars[0].x + bars[0].w) >= 1.5);
});

test('the empty text when no series has data', () => {
  const { L, r } = draw({
    x: { type: 'log' },
    y: { type: 'log' },
    series: [],
    empty: 'None at this location',
  });
  const t = r.texts.find((x) => x.text === 'None at this location');
  assert.ok(t);
  assert.equal(t.x, L.plot.x + L.plot.w / 2);
  const all0 = draw({ ...spec, series: [{ id: 'a', x: [1, 2], y: [0, 0] }], empty: 'None at this location' });
  assert.ok(
    all0.r.texts.some((x) => x.text === 'None at this location'),
    'zeros on a log axis are no data',
  );
});

test('emphasis dims the other series', () => {
  const { r } = draw(spec, { emphasize: 'gcr' });
  const gcr = r.strokes.find((s) => s.strokeStyle === colorOf('gcr'));
  const trapped = r.strokes.find((s) => s.strokeStyle === colorOf('trapped'));
  assert.equal(gcr.globalAlpha, 1);
  assert.ok(trapped.globalAlpha < 0.5);
});

test('axes: zoom in x fits y to the data in view; the app domain otherwise', () => {
  const full = resolveAxes(live);
  assert.deepEqual(full.y.domain, [0.1, 1e5]);
  const z = resolveAxes(live, { view: { x: [protons.t[0], protons.t[50]] } });
  assert.ok(z.y.domain[0] > 0.1 && z.y.domain[1] < 1, `fitted ${z.y.domain}`);
  const auto = resolveAxes({ ...live, y: { type: 'log' } });
  assert.ok(auto.y.domain[0] < Math.min(...protons.col.ge100));
});

test('hit test snaps to a real point and reads every visible series', () => {
  const { L } = draw(spec);
  const E = spec.series[0].x;
  const i = 300;
  const hit = hitTest(L, spec, {}, L.sx.fwd(E[i]) + 0.3);
  assert.equal(hit.x, E[i]);
  assert.equal(hit.i, i);
  const total = hit.values.find((v) => v.id === 'total');
  assert.equal(total.y, spec.series.at(-1).y[i]);
  assert.equal(hitTest(L, spec, {}, L.plot.x - 20), null, 'nothing left of the plot');
  const h2 = hitTest(L, spec, { hidden: new Set(['gcr']) }, L.sx.fwd(E[i]));
  assert.ok(!h2.values.some((v) => v.id === 'gcr'));
});

test('the overlay draws the crosshair, dots, band and zoom box', () => {
  const s = { ...spec, bands: [{ id: 'b3', x0: 10, x1: 30 }] };
  const ctx = recordingContext();
  const L = layout(ctx, s, {}, { width: W, height: H });
  const hit = hitTest(L, s, {}, L.sx.fwd(100));
  ctx.calls.length = 0;
  drawOverlay(ctx, L, s, { hover: hit, highlight: 'b3', box: { x0: 100, y0: 50, x1: 200, y1: 52 } });
  const r = replay(ctx);
  const band = r.rects.find((x) => Math.abs(x.x - L.sx.fwd(10)) < 1e-6);
  assert.ok(band && Math.abs(band.w - (L.sx.fwd(30) - L.sx.fwd(10))) < 1e-6, 'the bin band');
  assert.equal(band.h, L.plot.h);
  const box = r.rects.find((x) => x.x === 100);
  assert.equal(box.h, L.plot.h, 'a flat drag zooms x: the box spans the plot height');
  assert.ok(r.fills.filter((f) => f.path[0]?.[0] === 'arc').length >= 3, 'one dot per series with a value');
});

test('drawSpark: no axes, no text, the series, S lines without labels', () => {
  const ctx = recordingContext();
  const L = drawSpark(ctx, { ...live, width: 120, height: 32, dpr: 3 });
  const r = replay(ctx);
  assert.deepEqual(ctx.calls[0], ['setTransform', 2, 0, 0, 2, 0, 0], 'device pixel ratio capped at 2');
  assert.equal(r.texts.length, 0);
  assert.ok(r.strokes.some((s) => s.strokeStyle === '#ff7a3d'));
  assert.deepEqual(L.plot, { x: 2, y: 2, w: 116, h: 28 });
  const hit = sparkHit(L, live, 118);
  assert.equal(hit.x, protons.t.at(-1));
});
