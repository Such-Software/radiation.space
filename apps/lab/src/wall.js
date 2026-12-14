import wall from '../../../site/static/events/wall.json';

// Project selected Geant4 paths in the x–y plane at equal scales. Times are
// interpolated only between recorded points, never extrapolated past a stop.
const products = wall.tracks.filter((t) => t.parent === 1 && t.points[0][0] === wall.impactNs);
const magnesium = products.find((t) => t.species === 'Mg25');
const incoming = wall.tracks[0];
const sample = [...products.filter((t) => t !== magnesium), incoming, magnesium];
export function drawWall(canvas, fraction) {
  const ctx = canvas.getContext('2d');
  const w = canvas.clientWidth,
    h = canvas.clientHeight;
  const ratio = Math.min(2, devicePixelRatio);
  canvas.width = Math.round(w * ratio);
  canvas.height = Math.round(h * ratio);
  ctx.scale(ratio, ratio);
  // Hold on the first nuclear reaction, then widen the projection as products separate.
  const late = Math.max(0, (fraction - 0.8) / 0.2);
  const t =
    wall.impactNs -
    0.11 * Math.max(0, 1 - fraction / 0.3) +
    0.18 * Math.max(0, Math.min(1, (fraction - 0.48) / 0.32)) +
    (4 - wall.impactNs - 0.18) * late;
  const scale = h / (0.1 + 1.3 * late);
  const x = (v) => w / 2 + v * scale,
    y = (v) => h * 0.34 - v * scale;
  const top = y(wall.wall.thicknessM / 2),
    base = y(-wall.wall.thicknessM / 2);
  const metal = ctx.createLinearGradient(0, top, 0, base);
  for (const [i, c] of [
    [0, '#758ca0'],
    [0.06, '#364f67'],
    [0.91, '#172539'],
    [1, '#65798c'],
  ])
    metal.addColorStop(i, c);
  ctx.fillStyle = metal;
  ctx.fillRect(0, top, w, base - top);
  ctx.font = '500 14px "IBM Plex Sans", sans-serif';
  ctx.fillStyle = '#eff7ff';
  ctx.fillText('Fe-56', 10, 21);
  ctx.fillText('Al · 2 cm', 10, y(0) + 5);
  ctx.fillStyle = '#b5c7dc';
  ctx.fillText('Cabin', 10, h - 12);
  ctx.textAlign = 'right';
  ctx.fillText(t.toFixed(3) + ' ns', w - 10, 21);
  ctx.globalCompositeOperation = 'lighter';
  for (const track of sample) {
    const points = track.points;
    if (points[0][0] > t) continue;
    const main = track === magnesium || track === incoming;
    const color = main
      ? '#c693ff'
      : track.species === 'neutron'
        ? '#80cdff'
        : track.species === 'proton'
          ? '#ff7469'
          : '#ffca80';
    ctx.strokeStyle = ctx.shadowColor = color;
    ctx.lineWidth = main ? 2.3 : 1;
    ctx.shadowBlur = main ? 11 : 4;
    ctx.globalAlpha = main ? 1 : 0.57;
    ctx.beginPath();
    ctx.moveTo(x(points[0][1]), y(points[0][2]));
    let px, py;
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1],
        b = points[i],
        u = b[0] === a[0] ? 1 : Math.min(1, (t - a[0]) / (b[0] - a[0]));
      px = x(a[1] + u * (b[1] - a[1]));
      py = y(a[2] + u * (b[2] - a[2]));
      ctx.lineTo(px, py);
      if (u < 1) break;
    }
    ctx.stroke();
    if (px !== undefined && t <= points.at(-1)[0]) {
      ctx.fillStyle = main ? '#fff' : color;
      ctx.beginPath();
      ctx.arc(px, py, main ? 3 : 1.6, 0, 2 * Math.PI);
      ctx.fill();
      if (track === magnesium && py > base + 12) {
        ctx.globalCompositeOperation = 'source-over';
        ctx.shadowBlur = 0;
        ctx.strokeStyle = '#cea7ff';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(px + 6, py);
        ctx.lineTo(w - 65, py);
        ctx.stroke();
        ctx.fillStyle = '#e3c7ff';
        ctx.fillText('Mg-25', w - 10, py + 5);
      }
    }
  }
  return t;
}
