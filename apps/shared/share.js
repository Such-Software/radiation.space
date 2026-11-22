/**
 * Sharing a view: its public address, and handing it to whatever the device shares with.
 *
 * The address is always on the public site, never built from `location`: in a native shell the
 * page runs from a bundled origin (capacitor://localhost), and a link to that would open nothing.
 * The base is the build's SITE_URL (tools/lib/site.mjs), passed in as the __SITE_URL__ define.
 */

/* global __SITE_URL__ */
const BUILT = typeof __SITE_URL__ === 'string' ? __SITE_URL__ : 'https://radiation.space';
/** The public site, without a trailing slash. */
export const SITE = BUILT.replace(/\/+$/, '');

/**
 * The absolute address of a view on the public site.
 * @param {string} query  without '?'; '' for the page itself
 * @param {{ path?: string, base?: string }} [opts]  path on the site ('/', '/explorer/', '/mission/')
 */
export function shareUrl(query, { path = '/', base = SITE } = {}) {
  return base.replace(/\/+$/, '') + path + (query ? '?' + query : '');
}

/**
 * Share a link: through the native shell's bridge when the page runs in one, else the system share
 * sheet (navigator.share), else the clipboard. Resolves 'shared', 'copied' or 'cancelled' (the
 * visitor closed the share sheet). Rejects when nothing could share or copy (the caller then shows
 * the link for a manual copy).
 * @param {{ url: string, title?: string, text?: string, files?: File[] }} payload  files (an
 *   image of the result) go to a share sheet that accepts them, else the link is shared alone;
 *   the shell bridge and the clipboard take the link only
 * @param {{ copy?: boolean, env?: object }} [opts]  copy: skip the share sheets and copy (the
 *   desktop popover's Copy link); env: the global object, for tests
 */
export async function share({ url, title, text, files }, { copy = false, env = globalThis } = {}) {
  const payload = { url, ...(title ? { title } : {}), ...(text ? { text } : {}) };
  const shell = env.RadiationSpaceShell;
  if (!copy && shell && typeof shell.share === 'function') {
    const r = await shell.share(payload);
    return r === 'cancelled' ? 'cancelled' : 'shared';
  }
  const nav = env.navigator;
  if (!copy && nav && typeof nav.share === 'function' && (!nav.canShare || nav.canShare(payload))) {
    const withFiles = files && files.length ? { ...payload, files } : null;
    try {
      await nav.share(withFiles && nav.canShare && nav.canShare(withFiles) ? withFiles : payload);
      return 'shared';
    } catch (e) {
      if (e && e.name === 'AbortError') return 'cancelled';
      // Not allowed here (no user activation, a policy): fall back to the clipboard.
    }
  }
  if (nav && nav.clipboard && typeof nav.clipboard.writeText === 'function') {
    await nav.clipboard.writeText(url);
    return 'copied';
  }
  throw new Error('share: this browser can neither share nor copy');
}
