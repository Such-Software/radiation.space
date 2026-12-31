/**
 * Full screen for the views that fill the window. Nothing scrolls there, so a phone browser never
 * puts its bars away by itself. Android browsers offer full screen to a page; Safari on iPhone does
 * not, and there the way to lose the bars is the installed site.
 */

/** 'button' where the page can go full screen, 'install' on an iPhone browser, or null. */
export function fullscreenKind(win = globalThis) {
  if (!win.matchMedia?.('(pointer: coarse)').matches) return null;
  if (win.document?.fullscreenEnabled) return 'button';
  const installed = win.navigator?.standalone || win.matchMedia('(display-mode: standalone)').matches;
  return /iPhone|iPod/.test(win.navigator?.userAgent || '') && !installed ? 'install' : null;
}

export const fullscreenLabel = (doc = document) =>
  doc.fullscreenElement ? 'Exit full screen' : 'Full screen';

/** Enter or leave full screen. A refusal leaves the page as it was. */
export async function toggleFullscreen(doc = document) {
  try {
    if (doc.fullscreenElement) await doc.exitFullscreen();
    else await doc.documentElement.requestFullscreen();
    return true;
  } catch {
    return false;
  }
}
