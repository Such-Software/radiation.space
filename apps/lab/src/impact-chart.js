// Each column contains first inelastic reactions in one interval of b/(Rp + Rt).
// Normalize within the column. Its brightness says nothing about the probability
// of a reaction at that offset.
const columns = 15;
const gold = '#ffcf79';
const ink = '#e9f4ff';
const muted = '#b8cee1';
const dark = '#071420';

function layout(width) {
  const left = width >= 480 ? 38 : 34;
  return { left, step: (width - left - 14) / columns };
}

export function hitBin(canvas, clientX) {
  const rect = canvas.getBoundingClientRect();
  const { left, step } = layout(rect.width);
  // At a shared edge choose the right-hand bin, even at fractional CSS widths.
  const index = Math.floor((clientX - rect.left - left) / step + 1e-10);
  return Math.max(0, Math.min(columns - 1, index));
}

// In an even sample, average the two middle observations, including when
// several counts between them have no entries.
export function impactMedian({ histogram, n }) {
  if (!n) return null;
  let cumulative = 0,
    lower;
  for (let k = 0; k < histogram.length; k++) {
    cumulative += histogram[k] ?? 0;
    if (cumulative >= n / 2 && lower === undefined) lower = k;
    if (cumulative > n / 2) return (lower + k) / 2;
  }
}

// Fixed scale across all projectiles and metrics. A cube root keeps the rare
// tails visible alongside concentrations at zero.
function density(share) {
  const v = Math.cbrt(share);
  return `rgb(${16 + 162 * v * v},${46 + 209 * v},${93 + 139 * v})`;
}

export function drawImpact(canvas, bins, index, metric) {
  const { width: w, height: h } = canvas.getBoundingClientRect();
  if (!w || !h) return;
  const dpi = Math.min(3, globalThis.devicePixelRatio || 1);
  const width = Math.round(w * dpi),
    height = Math.round(h * dpi);
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
  const c = canvas.getContext('2d');
  c.setTransform(width / w, 0, 0, height / h, 0, 0);
  c.clearRect(0, 0, w, h);
  const { left, step } = layout(w);
  const x = (i) => left + step * i;
  const top = 28,
    bottom = h - 44;
  let high = 1;
  for (const { histogram } of bins)
    histogram.forEach((freq, k) => {
      if (freq > 0) high = Math.max(high, k);
    });
  const spacing = Math.max(2, Math.floor((bottom - top) / 34));
  const tick = [1, 2, 5, 10, 20, 25, 50, 100].find((v) => v * spacing >= high) || Math.ceil(high / spacing);
  const max = Math.ceil(high / tick) * tick;
  const row = (bottom - top - 10) / (max + 1);
  const y = (k) => bottom - 5 - row * (k + 0.5);
  const radius = step > 24 ? 4 : 3;
  const size = w > 530 ? 16 : 14;
  c.font = `500 ${size}px "IBM Plex Sans", sans-serif`;
  c.textBaseline = 'middle';
  function label(text, at, baseline, align = 'center', color = muted) {
    c.fillStyle = color;
    c.textAlign = align;
    c.fillText(text, at, baseline);
  }
  function dot(cx, cy, thin) {
    c.beginPath();
    c.arc(cx, cy, radius, 0, Math.PI * 2);
    c.lineWidth = 4;
    c.strokeStyle = dark;
    c.stroke();
    c.fillStyle = thin ? dark : ink;
    c.fill();
    c.lineWidth = 1.5;
    c.strokeStyle = ink;
    c.stroke();
  }

  const keyX = w - c.measureText('Median').width - 16;
  label(metric, 1, 12, 'left', ink);
  if (keyX > c.measureText(metric).width + 12) {
    dot(keyX, 12, false);
    label('Median', w - 2, 12, 'right', ink);
  }
  if (keyX > c.measureText(metric).width + 365) label('Share in column', keyX - 224, 12, 'right');
  if (keyX > c.measureText(metric).width + 225) {
    [0.01, 0.1, 0.5].forEach((share, j) => {
      const cx = keyX - 210 + 67 * j;
      c.fillStyle = density(share);
      c.fillRect(cx, 6, 12, 12);
      label(share * 100 + '%', cx + 17, 12, 'left');
    });
  }
  c.fillStyle = dark;
  c.fillRect(left, top, columns * step, bottom - top);
  for (let k = 0; k <= max; k += tick) {
    label(k, left - 7, y(k), 'right');
    c.fillStyle = '#90c4f02b';
    c.fillRect(left, y(k), step * columns, 1);
  }
  bins.forEach(({ histogram, n }, i) => {
    const l = x(i);
    if (!n) {
      c.save();
      c.beginPath();
      c.rect(l, top, step, bottom - top);
      c.clip();
      c.beginPath();
      for (let cy = top; cy < bottom + step; cy += 8) {
        c.moveTo(l, cy);
        c.lineTo(l + step, cy - step);
      }
      c.strokeStyle = '#7691ae55';
      c.lineWidth = 1;
      c.stroke();
      c.restore();
      return;
    }
    histogram.forEach((freq, k) => {
      if (!freq) return;
      c.fillStyle = density(freq / n);
      const gutter = Math.min(row * 0.1, 0.8);
      c.fillRect(l + 1, y(k) - (row - gutter) / 2, step - 2, row - gutter);
    });
  });
  c.strokeStyle = '#afc6e3';
  c.lineWidth = 1.5;
  c.setLineDash([4, 4]);
  c.beginPath();
  c.moveTo(x(10), top);
  c.lineTo(x(10), bottom);
  c.stroke();
  c.setLineDash([]);
  c.strokeStyle = gold;
  c.lineWidth = 2;
  c.strokeRect(x(index) + 1, top, step - 2, bottom - top);
  bins.forEach((bin, i) => {
    if (bin.n) dot(x(i + 0.5), y(impactMedian(bin)), bin.n < 30);
  });
  for (let i = 0; i <= columns; i += step >= 36 ? 1 : 5) label((i / 10).toFixed(1), x(i), bottom + 13);
  label('Distance off center, 1.0 = just touching', w / 2, h - 9, 'center', ink);
}
