/**
 * The result card: one 1200 × 630 PNG drawn on the client, with the headline, the dose chart, the
 * choices, the band and stars, the address and a source line.
 */
import { TRANSIT_NAMES } from '../data.js';
import { palette, rgba } from '../game/view.js';
import { drawStars, starfield } from '../game/craft.js';
import { fmt2, shareWords } from '../sim/score.js';
import { drawDoseChart } from './chart.js';
import { dateText } from '../game/hud.js';

const W = 1200,
  H = 630;

function star(ctx, x, y, r, on, C) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 ? r * 0.45 : r;
    ctx.lineTo(x + rr * Math.cos(a), y + rr * Math.sin(a));
  }
  ctx.closePath();
  ctx.fillStyle = on ? C.warn : 'rgba(255,255,255,0.08)';
  ctx.fill();
  ctx.strokeStyle = on ? C.warn : C.line;
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

/** Draw the card on a canvas and return it. */
export function drawCard(res) {
  const C = palette();
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = C.bg;
  ctx.fillRect(0, 0, W, H);
  drawStars(ctx, starfield(260, 3), W, H);
  const g = ctx.createRadialGradient(W * 0.95, H * 0.1, 0, W * 0.95, H * 0.1, 520);
  g.addColorStop(0, rgba(C.warn, 0.14));
  g.addColorStop(1, rgba(C.warn, 0));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  const sans = C.sans,
    mono = C.mono;
  ctx.fillStyle = C.accInk;
  ctx.font = `600 22px ${sans}`;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('Fly to Mars', 64, 78);
  ctx.fillStyle = C.ink;
  ctx.font = `600 44px ${sans}`;
  const p = res.plan;
  ctx.fillText(`Reached Mars with about ${fmt2(res.crew)} mSv`, 64, 134);
  ctx.fillStyle = C.ink2;
  ctx.font = `400 24px ${sans}`;
  ctx.fillText(`${shareWords(res.crew)}, outbound only`, 64, 172);
  ctx.font = `400 20px ${sans}`;
  ctx.fillStyle = C.ink2;
  const winName =
    p.era === 'future' ? `${p.winId} window, launched ${dateText(p.depMs)}` : `${p.winId} window`;
  ctx.fillText(`${winName} · ${TRANSIT_NAMES[p.tr]}, ${p.days} days · ${p.wall} g/cm² wall`, 64, 212);
  // chart
  const r = { x: 112, y: 250, w: 680, h: 280 };
  ctx.fillStyle = 'rgba(14,16,21,0.75)';
  ctx.strokeStyle = C.line;
  ctx.beginPath();
  ctx.roundRect(64, 236, 760, 330, 12);
  ctx.fill();
  ctx.stroke();
  drawDoseChart(ctx, r, res, C, { font: 15 });
  // right column: band, stars, score (alignment set here, not inherited from what was drawn before)
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  const x0 = 870;
  ctx.fillStyle = C.muted;
  ctx.font = `500 16px ${sans}`;
  ctx.fillText('Band', x0, 270);
  ctx.fillStyle = res.band.key === 'over' || res.band.key === 'near' ? C.warn : C.ink;
  ctx.font = `600 34px ${sans}`;
  ctx.fillText(res.band.name, x0, 310);
  ctx.fillStyle = C.muted;
  ctx.font = `500 16px ${sans}`;
  ctx.fillText('Stars', x0, 364);
  res.stars.forEach((on, i) => star(ctx, x0 + 22 + i * 54, 398, 20, on, C));
  ctx.fillStyle = C.muted;
  ctx.fillText('Score (game)', x0, 462);
  ctx.fillStyle = C.ink;
  ctx.font = `500 34px ${mono}`;
  ctx.fillText(String(res.score), x0, 500);
  // footer
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = C.accInk;
  ctx.font = `600 22px ${sans}`;
  ctx.fillText('radiation.space/mission', 64, 604);
  ctx.fillStyle = C.muted;
  ctx.font = `400 15px ${sans}`;
  ctx.textAlign = 'right';
  ctx.fillText('Dose: radiation.space model, good to a factor of 2 to 3. Limit: NASA-STD-3001.', W - 64, 604);
  ctx.textAlign = 'left';
  return cv;
}

/** The card as a PNG blob. */
export const cardBlob = (res) => new Promise((ok) => drawCard(res).toBlob((b) => ok(b), 'image/png'));
