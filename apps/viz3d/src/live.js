/**
 * Live conditions from this site's own /live/ directory, which the ingest job
 * (services/ingest) refreshes every five minutes. The browser never contacts an upstream source.
 *
 * subscribe(fn) calls fn(summary) now if one is loaded and on every change. The summary is
 * polled once a minute while the page is visible; the server answers an unchanged file with 304.
 * A site built without live data (an offline copy, a local build without the ingest job) simply
 * never calls back.
 */
const POLL_MS = 60e3;

export function createLive({ base = 'live/', poll = POLL_MS } = {}) {
  const subs = new Set();
  let summary = null;
  let last = '';
  let timer = null;

  async function load() {
    try {
      const res = await fetch(base + 'latest/summary.json', { cache: 'no-cache' });
      if (!res.ok) return;
      const text = await res.text();
      if (text === last) return;
      const next = JSON.parse(text);
      if (!next || next.v !== 1 || !next.feeds) return;
      last = text;
      summary = next;
      for (const fn of subs) fn(summary);
    } catch {
      // Offline or no live directory: keep whatever was shown, try again next poll.
    }
  }

  function schedule() {
    clearTimeout(timer);
    if (document.visibilityState === 'visible') timer = setTimeout(() => load().then(schedule), poll);
  }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') load().then(schedule);
    else clearTimeout(timer);
  });
  load().then(schedule);

  return {
    subscribe(fn) {
      subs.add(fn);
      if (summary) fn(summary);
      return () => subs.delete(fn);
    },
    get summary() {
      return summary;
    },
  };
}

/** A feed's entry if it still describes the present at `now`, else null. */
export function fresh(summary, id, now = Date.now()) {
  const f = summary && summary.feeds[id];
  if (!f || !f.newest) return null;
  if (f.valid_until && now > Date.parse(f.valid_until)) return null;
  return f;
}

/** "3 min ago", "2 h ago". */
export function ago(iso, now = Date.now()) {
  const m = Math.max(0, Math.round((now - Date.parse(iso)) / 60e3));
  return m < 90 ? `${m} min ago` : `${Math.round(m / 60)} h ago`;
}
