// Screen-space lighting for the explanatory cutaways. The grain around a shell
// represents a diffuse cloud. It does not count electrons or prescribe orbits.
const tau = 2 * Math.PI;
export function glow(c, x, y, r, tone, opacity = '50') {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, tone + opacity);
  g.addColorStop(1, tone + '00');
  c.fillStyle = g;
  c.fillRect(x - r, y - r, 2 * r, 2 * r);
}
export function bead(c, x, y, r, tone) {
  const g = c.createRadialGradient(x - r * 0.33, y - r * 0.44, 0, x, y, r);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.21, tone);
  g.addColorStop(0.76, tone);
  g.addColorStop(1, '#0d1c34');
  c.beginPath();
  c.arc(x, y, r, 0, tau);
  c.fillStyle = g;
  c.fill();
  const shadow = c.createLinearGradient(x, y - r, x + r * 0.75, y + r * 0.8);
  shadow.addColorStop(0, '#ffffff28');
  shadow.addColorStop(0.35, '#12152a00');
  shadow.addColorStop(0.86, '#03132fb8');
  shadow.addColorStop(1, '#93bffe77');
  c.fillStyle = shadow;
  c.fill();
  c.strokeStyle = tone + 'ac';
  c.lineWidth = Math.max(0.6, r * 0.055);
  c.stroke();
}
const cloud = Array.from({ length: 900 }, (_, i) => {
  const a = i * 2.39996323,
    r = Math.sqrt((i + 0.5) / 900);
  return [Math.cos(a) * r, Math.sin(a) * r, 0.5 + 0.5 * Math.cos(47 * a)];
});
export function silicon(c, x, y, len, phase, photo) {
  c.save();
  const size = len * 0.78;
  glow(c, x, y, 1.45 * size, '#548fff', '50');
  const radii = [0.335, 0.52, 0.745];
  for (const [i, radius] of radii.entries()) {
    const r = len * radius;
    const halo = c.createRadialGradient(x, y, r * 0.75, x, y, r * 1.08);
    halo.addColorStop(0, '#457dff00');
    halo.addColorStop(0.75, '#68c9ff1f');
    halo.addColorStop(1, '#6fafff00');
    c.beginPath();
    c.arc(x, y, r * 1.08, 0, tau);
    c.fillStyle = halo;
    c.fill();
    c.beginPath();
    c.arc(x, y, r, 0, tau);
    c.strokeStyle = '#a7ccff50';
    c.lineWidth = 1;
    c.stroke();
    const count = [2, 8, 4][i];
    for (let j = 0; j < count; j++) {
      if (photo && i === 0 && j === 0) continue;
      const a = (tau * j) / count - Math.PI / 2 + i * 0.47;
      const X = x + Math.cos(a) * r,
        Y = y + Math.sin(a) * r;
      glow(c, X, Y, Math.max(8, len * 0.088), '#71baff', 'b0');
      bead(c, X, Y, Math.max(2, len * 0.017), '#92caff');
    }
  }
  for (const [a, b, k] of cloud) {
    c.fillStyle = 'rgba(141,199,252,' + (0.08 + 0.19 * k) + ')';
    c.fillRect(x + a * size, y + b * size, 0.65 + k * size * 0.006, 0.65 + k * size * 0.006);
  }
  // Si-28. Rotate the drawing without implying a nuclear spin rate.
  const particles = Array.from({ length: 28 }, (_, i) => {
    const z = 1 - (2 * (i + 0.5)) / 28,
      a = i * 2.39996323 + phase * 0.34,
      R = Math.sqrt(1 - z * z);
    return { x: R * Math.cos(a), y: z, z: R * Math.sin(a), color: i % 2 ? '#ff776a' : '#e9ddc2' };
  }).sort((a, b) => a.z - b.z);
  glow(c, x, y, len * 0.31, '#ffc590', '78');
  for (const n of particles)
    bead(
      c,
      x + n.x * len * 0.144,
      y + n.y * len * 0.144,
      Math.max(2, len * 0.054) * (1 + 0.14 * n.z),
      n.color,
    );
  c.restore();
}
export function photonPacket(c, x, y, angle, length, color) {
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.beginPath();
  for (let i = 0; i <= 100; i++) {
    const f = i / 100;
    c.lineTo(-f * length, Math.sin(f * 8 * Math.PI) * Math.sin(f * Math.PI) ** 2 * length * 0.09);
  }
  c.strokeStyle = color;
  c.lineWidth = 1.5;
  c.shadowBlur = 7;
  c.shadowColor = color;
  c.stroke();
  c.restore();
}
