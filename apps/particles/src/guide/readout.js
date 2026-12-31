// Labels drawn on a canvas cannot be tapped, so they use words where words fit. Recorded films
// (?film) keep the symbols they were made with.
let recording = false;
export const recordSymbols = (on) => void (recording = on);
export const say = (words, symbols) => (recording ? symbols : words);

// A solid pin on the highlighted readout and a hollow pin on the object
// distinguish the leader from a trajectory or a field line with arrows.
export function highlightReadout(c, x, y, width, height, color, strength = 1) {
  if (strength <= 0) return;
  c.save();
  c.globalAlpha *= strength;
  c.beginPath();
  c.roundRect(x - width / 2, y - height / 2, width, height, Math.min(14, height * 0.2));
  const tint = c.createLinearGradient(0, y - height / 2, 0, y + height / 2);
  tint.addColorStop(0, color + '0c');
  tint.addColorStop(1, color + '27');
  c.fillStyle = tint;
  c.fill();
  c.strokeStyle = color + 'ae';
  c.lineWidth = 1.25;
  c.stroke();
  c.restore();
}

export function leader(c, x, y, tx, ty, color, size, strength = 1, bend = tx) {
  const dy = ty - y;
  if (strength <= 0 || Math.hypot(tx - x, dy) < 3) return;
  const pin = Math.max(2.3, size * 0.155);
  c.save();
  c.globalAlpha *= strength;
  c.beginPath();
  c.moveTo(x, y);
  c.bezierCurveTo(x, y + dy * 0.46, bend, ty - dy * 0.32, tx, ty);
  c.strokeStyle = '#061120ca';
  c.lineWidth = pin * 1.45;
  c.stroke();
  c.strokeStyle = color;
  c.lineWidth = pin * 0.55;
  c.stroke();
  c.beginPath();
  c.arc(x, y, pin, 0, 2 * Math.PI);
  c.fillStyle = color;
  c.fill();
  c.beginPath();
  c.arc(tx, ty, pin * 1.4, 0, 2 * Math.PI);
  c.fillStyle = '#0b1826';
  c.fill();
  c.stroke();
  c.restore();
}

// Stop at the edge of the bead or wave, even for nearly horizontal links.
export function pointTo(c, x, y, target, color, size) {
  const [tx, ty, radius] = target;
  const dx = tx - x,
    dy = ty - y;
  const distance = Math.hypot(dx, dy);
  const gap = radius + 0.36 * size;
  if (distance <= gap) return;
  leader(c, x, y, tx - (dx * gap) / distance, ty - (dy * gap) / distance, color, size);
}

// Use one compact label for secondary diagrams. Units remain readable
// before the packet enters and after it leaves the viewing area.
export function packetLabel(c, w, x, y, lines, color, size, target) {
  c.save();
  c.font = '600 ' + size + 'px "IBM Plex Sans", sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  const width = Math.max(...lines.map((line) => c.measureText(line).width)) + size * 0.95;
  const height = (lines.length * 1.16 + 0.38) * size;
  x = Math.max(width / 2 + 2, Math.min(x, w - width / 2 - 2));
  if (target) {
    highlightReadout(c, x, y, width, height, color);
    const dx = target[0] - x,
      dy = target[1] - y;
    // Intersect the direction to the packet with the perimeter. The pin
    // slides onto a side when a packet moves level with its readout.
    const fraction = 0.5 / Math.max(Math.abs(dx) / width, Math.abs(dy) / height, 0.5);
    pointTo(c, x + dx * fraction, y + dy * fraction, target, color, size);
  }
  for (const [i, line] of lines.entries()) {
    c.fillStyle = i ? '#ecf5ff' : color;
    c.fillText(line, x, y + (i - (lines.length - 1) / 2) * size * 1.16);
  }
  c.restore();
}
