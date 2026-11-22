/**
 * Sharing: the platform's share sheet with the card image where it accepts files, else the link,
 * else a copy to the clipboard. This is the mission's own small copy of the share helper the
 * architecture track plans for apps/shared/share.js (with the `files` field this game needs);
 * switch to that module when it lands.
 */

/** The public address of this page with a query, for links that leave the site. */
export function shareUrl(query) {
  const here =
    location.protocol === 'file:' ? 'https://radiation.space/mission/' : location.origin + location.pathname;
  return `${here}?${query}`;
}

/**
 * Share a result.
 * @param {{url: string, title: string, text: string, files?: File[]}} s
 * @returns {Promise<'shared'|'copied'|'cancelled'|'failed'>}
 */
export async function share({ url, title, text, files }) {
  try {
    const shell = window.RadiationSpaceShell;
    if (shell && typeof shell.share === 'function') {
      await shell.share({ url, title, text });
      return 'shared';
    }
    if (navigator.share) {
      const withFiles = files && files.length && navigator.canShare && navigator.canShare({ files });
      await navigator.share(withFiles ? { title, text, url, files } : { title, text, url });
      return 'shared';
    }
  } catch (e) {
    if (e && e.name === 'AbortError') return 'cancelled';
  }
  return (await copy(url)) ? 'copied' : 'failed';
}

/** Copy text to the clipboard. */
export async function copy(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {
      ok = false;
    }
    ta.remove();
    return ok;
  }
}

/** Offer a blob as a download. */
export function saveBlob(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(a.href);
    a.remove();
  }, 2000);
}
