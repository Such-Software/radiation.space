// Hand a file to the person: an exported figure or table. Shared by the chart menu and the 3D
// view's Save PNG.
//
// 1. An app shell that wraps the site may expose `globalThis.RS_SHELL.saveFile(blob, name)`; it
//    gets the file (the native shell is deferred; this is the agreed hook).
// 2. On a phone or tablet (coarse pointer) that can share files, the share sheet opens. canShare
//    alone is not the switch: desktop Safari and Chrome on macOS and Windows support it too, and
//    there people expect a download.
// 3. Otherwise a download through an <a download> and a blob: URL.
//
// Web Share needs a recent tap (transient activation), and awaiting canvas.toBlob between the tap
// and the share can lose it, so callers render the file first (when a menu opens) and call this
// from the tap that saves.

/**
 * Save `blob` as `name`. Resolves to how it went: 'shell', 'share', 'download', or 'cancelled'
 * when the person closed the share sheet. `env` is for tests; it defaults to the page.
 */
export async function saveBlob(blob, name, env = globalThis) {
  const shell = env.RS_SHELL;
  if (shell && typeof shell.saveFile === 'function') {
    await shell.saveFile(blob, name);
    return 'shell';
  }
  const nav = env.navigator;
  const coarse = !!env.matchMedia?.('(pointer: coarse)').matches;
  if (coarse && typeof nav?.share === 'function' && typeof env.File === 'function') {
    const file = new env.File([blob], name, { type: blob.type });
    if (nav.canShare?.({ files: [file] })) {
      try {
        await nav.share({ files: [file], title: name });
        return 'share';
      } catch (err) {
        if (err?.name === 'AbortError') return 'cancelled';
        // NotAllowedError (activation lost) and the like: fall through to a download
      }
    }
  }
  const doc = env.document;
  const url = env.URL.createObjectURL(blob);
  const a = doc.createElement('a');
  a.href = url;
  a.download = name;
  a.rel = 'noopener';
  a.style.display = 'none';
  doc.body.appendChild(a);
  a.click();
  a.remove();
  // Revoke later: Safari starts the download asynchronously.
  env.setTimeout(() => env.URL.revokeObjectURL(url), 30000);
  return 'download';
}

/** Save text (a CSV) as a file. */
export const saveText = (text, name, type = 'text/csv', env = globalThis) =>
  saveBlob(new env.Blob([text], { type: `${type};charset=utf-8` }), name, env);
