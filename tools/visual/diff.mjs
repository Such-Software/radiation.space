/**
 * Pixel comparison for the visual harness.
 *
 * compareRGBA is pure and self-contained (no imports, no outer variables), because run.mjs also
 * injects its source into a blank browser page, where the PNG screenshots are decoded by a canvas.
 * That keeps the harness free of a PNG library. tools/test/visual.test.js tests it in node.
 */

/**
 * Compare two RGBA images of the same size.
 *
 * A pixel differs when any channel differs by more than `threshold` of full scale (0 to 1). The
 * images match when the share of differing pixels is at most `maxRatio`.
 *
 * @param {Uint8Array|Uint8ClampedArray} a  RGBA bytes, width * height * 4
 * @param {Uint8Array|Uint8ClampedArray} b  RGBA bytes, same length
 * @returns {{ differing: number, ratio: number, box: null | { x: number, y: number, w: number, h: number },
 *   pass: boolean, mask: Uint8Array }}  `mask` holds 1 per differing pixel, row by row; `box` bounds them.
 */
export function compareRGBA(a, b, width, height, { threshold = 0.1, maxRatio = 0.0005 } = {}) {
  const n = width * height;
  if (!(width > 0 && height > 0) || a.length !== n * 4 || b.length !== n * 4)
    throw new Error(`compareRGBA: expected two ${width} x ${height} RGBA images`);
  const limit = threshold * 255;
  const mask = new Uint8Array(n);
  let differing = 0;
  let x0 = width;
  let y0 = height;
  let x1 = -1;
  let y1 = -1;
  for (let i = 0; i < n; i++) {
    const k = i * 4;
    const d = Math.max(
      Math.abs(a[k] - b[k]),
      Math.abs(a[k + 1] - b[k + 1]),
      Math.abs(a[k + 2] - b[k + 2]),
      Math.abs(a[k + 3] - b[k + 3]),
    );
    if (d <= limit) continue;
    mask[i] = 1;
    differing++;
    const x = i % width;
    const y = (i - x) / width;
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (y < y0) y0 = y;
    if (y > y1) y1 = y;
  }
  const ratio = differing / n;
  return {
    differing,
    ratio,
    box: differing ? { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 } : null,
    pass: ratio <= maxRatio,
    mask,
  };
}

/**
 * Compare two text snapshots line by line (state.json, hud.txt). Returns the changed lines as
 * "- old" / "+ new" pairs, in order, or an empty array when the texts are equal. Deliberately
 * simple: the texts are short and usually differ in a line or two.
 */
export function diffLines(a, b) {
  if (a === b) return [];
  const A = a.split('\n');
  const B = b.split('\n');
  let s = 0;
  while (s < A.length && s < B.length && A[s] === B[s]) s++;
  let ea = A.length;
  let eb = B.length;
  while (ea > s && eb > s && A[ea - 1] === B[eb - 1]) {
    ea--;
    eb--;
  }
  return [...A.slice(s, ea).map((l) => '- ' + l), ...B.slice(s, eb).map((l) => '+ ' + l)];
}
