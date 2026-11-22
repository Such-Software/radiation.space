/**
 * Canvas sizing and the world-to-screen transform shared by the scenes, and the site's colors
 * read from the design tokens (site/styles/tokens.css), so the game and the site cannot drift.
 */

/** Colors from the CSS tokens, with the token values as fallbacks. */
export function palette() {
  const cs = typeof getComputedStyle === 'function' ? getComputedStyle(document.documentElement) : null;
  const v = (name, def) => (cs && cs.getPropertyValue(name).trim()) || def;
  return {
    bg: v('--bg', '#05070b'),
    surface: v('--surface', '#0e1015'),
    line: v('--line', '#2a2d34'),
    ink: v('--ink', '#f0efec'),
    ink2: v('--ink2', '#b9b7b0'),
    muted: v('--muted', '#7d7b75'),
    acc: v('--acc', '#4f8fe0'),
    accInk: v('--acc-ink', '#8fd0ff'),
    warn: v('--warn', '#ffcf7a'),
    mono: v('--font-mono', 'monospace'),
    sans: v('--font-sans', 'sans-serif'),
  };
}

/** rgba() from a #rrggbb color and an alpha. */
export function rgba(hex, a) {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.replace(/./g, (c) => c + c) : h, 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

/** Size a canvas to its box at the device pixel ratio. Returns {w, h, dpr} in CSS pixels. */
export function fit(canvas) {
  const dpr = Math.min(2.5, window.devicePixelRatio || 1);
  const r = canvas.getBoundingClientRect();
  const w = Math.max(1, Math.round(r.width)),
    h = Math.max(1, Math.round(r.height));
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  return { w, h, dpr, left: r.left, top: r.top };
}

/**
 * A view of a W × H world fitted into a box, turned upright (the world's +x up) when the box is
 * portrait.
 */
export function worldView(box, W, H, { pad = 12, top = 0, bottom = 0 } = {}) {
  const availW = box.w - 2 * pad,
    availH = box.h - top - bottom - 2 * pad;
  const rot = availH > availW * 1.15;
  const s = rot ? Math.min(availW / H, availH / W) : Math.min(availW / W, availH / H);
  const cx = box.w / 2,
    cy = top + pad + availH / 2;
  const v = {
    rot,
    s,
    cx,
    cy,
    toScreen(x, y) {
      const wx = x - W / 2,
        wy = y - H / 2;
      return rot ? { x: cx + wy * s, y: cy - wx * s } : { x: cx + wx * s, y: cy + wy * s };
    },
    toWorld(sx, sy) {
      const dx = (sx - cx) / s,
        dy = (sy - cy) / s;
      return rot ? { x: W / 2 - dy, y: H / 2 + dx } : { x: W / 2 + dx, y: H / 2 + dy };
    },
    /** A direction in screen space (y down) as a world direction. */
    dirToWorld(u) {
      return rot ? { x: -u.y, y: u.x } : { x: u.x, y: u.y };
    },
    /** Set ctx so world coordinates draw in place. */
    apply(ctx, dpr) {
      if (rot) ctx.setTransform(0, -s * dpr, s * dpr, 0, (cx - (H / 2) * s) * dpr, (cy + (W / 2) * s) * dpr);
      else ctx.setTransform(s * dpr, 0, 0, s * dpr, (cx - (W / 2) * s) * dpr, (cy - (H / 2) * s) * dpr);
    },
  };
  return v;
}
