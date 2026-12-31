import { bead, glow, photonPacket } from '../material.js';
const mint = '#88f7d5',
  blue = '#89c9ff',
  gold = '#ffd283',
  red = '#ff9181',
  violet = '#ad9aff',
  ivory = '#efe5d3';
// Small, unlabeled navigation illustrations. The adjacent link gives their name.
export function emblem(kind) {
  const canvas = document.createElement('canvas');
  canvas.width = 288;
  canvas.height = 192;
  canvas.className = 'emblem';
  canvas.setAttribute('aria-hidden', 'true');
  const c = canvas.getContext('2d');
  c.scale(3, 3);
  const line = (x, y, X, Y, color, width = 1) => {
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(X, Y);
    c.lineWidth = width;
    c.strokeStyle = color;
    c.stroke();
  };
  const ray = (x, y, X, Y, color) => {
    line(x, y, X, Y, color + '23', 7);
    line(x, y, X, Y, color + '88', 3);
    line(x, y, X, Y, color, 1.3);
    glow(c, X, Y, 13, color, 'c0');
    bead(c, X, Y, 2.4, color);
  };
  const core = (x, y, r) => {
    glow(c, x, y, 3.5 * r, blue, '50');
    for (const [u, v, color] of [
      [0.4, -0.5, red],
      [-0.51, -0.44, ivory],
      [-0.47, 0.5, red],
      [0.43, 0.4, ivory],
    ])
      bead(c, x + u * r, y + v * r, r * 0.57, color);
  };
  const ring = (x, y, r, col) => {
    c.strokeStyle = col;
    c.lineWidth = 1;
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.stroke();
  };
  if (kind === 'Earth orbit' || kind === 'Fly to Mars') {
    const mars = kind === 'Fly to Mars';
    glow(c, 48, 32, 32, mars ? red : blue, '70');
    bead(c, 48, 32, 18, mars ? '#ec8968' : '#55a2e8');
    c.save();
    c.translate(48, 32);
    c.rotate(-0.42);
    c.strokeStyle = mint;
    c.lineWidth = 1.5;
    c.beginPath();
    c.ellipse(0, 0, 37, 11, 0, -0.57, Math.PI + 0.57);
    c.stroke();
    bead(c, 32, 5, 3, mint);
    c.restore();
  } else if (kind === 'Matter') {
    for (let i = 0; i < 400; i++) {
      const a = i * 2.4,
        r = 28 * Math.sqrt(i / 400);
      c.fillStyle = '#72bcff66';
      c.fillRect(48 + Math.cos(a) * r, 32 + Math.sin(a) * r, 1, 1);
    }
    core(48, 32, 11);
    for (const [x, y] of [
      [26, 35],
      [66, 21],
    ]) {
      glow(c, x, y, 10, blue);
      bead(c, x, y, 4, blue);
    }
  } else if (kind === 'Light') {
    for (let i = 0; i < 3; i++) {
      const col = [red, mint, violet][i];
      c.beginPath();
      for (let x = 5; x <= 91; x++)
        c.lineTo(
          x,
          32 + Math.sin((x - 5) * Math.PI * (0.038 + i * 0.017)) * Math.sin(((x - 5) / 86) * Math.PI) * 22,
        );
      c.lineWidth = 1.8;
      c.strokeStyle = col;
      c.shadowColor = col;
      c.shadowBlur = 8;
      c.stroke();
    }
  } else if (kind === 'Space plasma') {
    glow(c, 46, 32, 43, '#ff8b23', 'b8');
    bead(c, 46, 32, 17, '#ff9014');
    for (let i = 0; i < 65; i++) {
      const t = i * 2.4,
        r = 14 * Math.sqrt(i / 65);
      bead(c, 46 + r * Math.cos(t), 32 + r * Math.sin(t), 1, '#ffcf67');
    }
    for (let i = 0; i < 4; i++) {
      c.beginPath();
      c.moveTo(48, 18);
      c.bezierCurveTo(56, 2 + i * 3, 88, 8 + i * 4, 61, 30);
      c.strokeStyle = gold;
      c.lineWidth = 0.8;
      c.stroke();
    }
  } else if (kind === 'Ion beams' || kind === 'Magnetic deflection') {
    if (kind === 'Ion beams') {
      for (let j = 0; j < 6; j++) line(6, 23 + j * 3.6, 65, 32, gold + '80', 1.2);
      core(67, 32, 11);
    } else {
      for (let i = 0; i < 3; i++) {
        c.strokeStyle = [blue, red, mint][i];
        c.lineWidth = 1.8;
        c.beginPath();
        c.moveTo(8, 32);
        c.quadraticCurveTo(51, 32, 79, 10 + i * 22);
        c.stroke();
      }
    }
  } else if (kind === 'Silicon crystal' || kind === 'Silicon lab' || kind === 'Silicon sweep') {
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 3; j++) {
        const x = 15 + i * 19 + j * 4,
          y = 11 + j * 20;
        if (i < 3) line(x, y, x + 19, y, blue + '88');
        if (j < 2) line(x, y, x + 4, y + 20, blue + '88');
        bead(c, x, y, 4.2, i === 2 && j === 1 ? mint : blue);
      }
    if (kind !== 'Silicon crystal') ray(5, 4, 58, 31, gold);
  } else if (kind === 'Collision lab') {
    core(30, 25, 13);
    core(65, 38, 10);
    ray(3, 25, 18, 25, mint);
    ray(90, 38, 78, 38, violet);
  } else if (kind === 'Cosmic ray collisions' || kind === 'Air shower' || kind === 'Space Station wall') {
    ray(45, 0, 45, 20, red);
    if (kind === 'Space Station wall') line(7, 19, 89, 19, '#86a5c7', 4);
    for (let i = 0; i < 9; i++) ray(45, 20, 13 + 8 * i, 51 + 8 * Math.cos(i * 4), [mint, blue, gold][i % 3]);
  } else if (kind === 'Spectrum explorer') {
    for (let i = 0; i < 24; i++)
      line(
        14 + i * 3,
        53,
        14 + i * 3,
        10 + 39 * (1 - Math.exp(-(((i - 6) / 9) ** 2))),
        i < 12 ? blue : mint,
        2,
      );
  } else if (kind === 'Photoelectric effect') {
    ring(43, 39, 19, blue + '88');
    core(43, 39, 7);
    ray(4, 20, 43, 20, mint);
    ray(43, 20, 81, 5, blue);
    ring(43, 20, 4, gold);
  } else {
    ray(3, 32, 43, 32, mint);
    photonPacket(c, 40, 32, 0, 31, mint);
    if (kind === 'Pair production') core(43, 48, 7);
    ray(43, 32, 79, 10, kind === 'Pair production' ? blue : mint);
    ray(43, 32, 76, 52, kind === 'Pair production' ? gold : blue);
  }
  return canvas;
}
