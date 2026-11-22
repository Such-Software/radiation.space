/**
 * The address bar follows the view (architecture 4.7). This module owns history.pushState and
 * history.replaceState; nothing else touches them.
 *
 * It subscribes to the state store. A change marked navigational (a flight to another place,
 * following an orbit, Go live, setting the time) pushes an entry, so Back returns to the view
 * before it; starting or ending the tour pushes too. Everything else (layers, display, conditions,
 * the clock's rate, the camera settling) replaces the current entry after a short pause, at most
 * once a second. Opening or closing a panel pushes on touch screens, so the Back gesture closes
 * it, and replaces elsewhere. The running clock never writes; its moment is written when it is
 * paused, set, or shared.
 *
 * Back and forward decode the entry's address and apply it as a visitor's clicks would (boot.js
 * applyShare), with the camera flying there. A legacy link is rewritten once, as a v2 link of the
 * view it opened on, after its boot actions settle (a pin given in screen pixels arrives as a
 * point in space); presentation and developer parameters stay in the address as they were.
 */
import { decode, versionOf, addressQuery } from './url.js';
import { defaultShare, PRESENTATION_KEYS, DEV_KEYS } from './schema.js';

/** A replace waits this long after the last change (ms); the camera waits for its damping to settle. */
export const SETTLE_MS = 500;
export const CAMERA_SETTLE_MS = 1000;
/** At most one replace per this interval, with a trailing write (Safari allows 100 calls per 30 s). */
export const REPLACE_INTERVAL_MS = 1000;
/** Two pushes closer than this become one entry (keys 0 to 9 pressed in a row). */
export const PUSH_MERGE_MS = 400;

/**
 * The write policy, without the DOM: when to push, when to replace, and the one throttle.
 * @param {{ query(): string, current(): string, push(q: string): void, replace(q: string): void,
 *   now(): number, setTimeout: Function, clearTimeout: Function }} env
 *   query: the address the view has now; current: the address the tab shows (both without '?')
 */
export function createHistoryPolicy(env) {
  let lastPush = -Infinity,
    lastReplace = -Infinity,
    timer = null,
    due = 0;
  function cancel() {
    if (timer !== null) env.clearTimeout(timer);
    timer = null;
  }
  function replaceNow() {
    cancel();
    const q = env.query();
    if (q === env.current()) return;
    env.replace(q);
    lastReplace = env.now();
  }
  return {
    /** A navigational change: a new entry, unless one was pushed a moment ago. */
    push() {
      cancel();
      const q = env.query();
      if (q === env.current()) return;
      const t = env.now();
      if (t - lastPush < PUSH_MERGE_MS) env.replace(q);
      else env.push(q);
      lastPush = t;
    },
    /** Any other change: replace after `wait` ms of quiet, and not sooner than the throttle allows. */
    replace(wait = SETTLE_MS) {
      const t = env.now();
      const at = Math.max(t + wait, lastReplace + REPLACE_INTERVAL_MS);
      if (timer !== null && at <= due) return;
      cancel();
      due = at;
      timer = env.setTimeout(() => {
        timer = null;
        replaceNow();
      }, at - t);
    },
    /** Write a pending replace now (before the page is hidden, or for a one-time rewrite). */
    flush: replaceNow,
    cancel,
    get pending() {
      return timer !== null;
    },
  };
}

/**
 * Install the history on the app. Publishes navigate(urlOrQuery). Returns { start, rewrite }:
 * boot.js calls rewrite() for a legacy link once its actions settled, then start().
 * @param {object} app  the app context: store, st, shareState(), applyShare(), tour, intro
 * @param {Window} [win]
 */
export function installHistory(app, win = window) {
  const { store } = app;
  let started = false,
    applying = false,
    enabled = true,
    wasTour = false;
  const current = () => win.location.search.replace(/^\?/, '');
  const query = () => addressQuery(app.shareState(), new URLSearchParams(win.location.search));
  const href = (q) => win.location.pathname + (q ? '?' + q : '') + win.location.hash;
  // A page opened from disk may not be allowed to change its address; then the bar stays as it is.
  const call = (fn, q) => {
    if (!enabled) return;
    try {
      win.history[fn](null, '', href(q));
    } catch {
      enabled = false;
    }
  };
  const policy = createHistoryPolicy({
    query,
    current,
    push: (q) => call('pushState', q),
    replace: (q) => call('replaceState', q),
    now: () => Date.now(),
    setTimeout: (f, ms) => win.setTimeout(f, ms),
    clearTimeout: (t) => win.clearTimeout(t),
  });
  const coarse = () => win.matchMedia('(pointer: coarse)').matches;

  store.subscribe('*', (st, keys, meta) => {
    // Nothing is written while the address is being applied, during the opening flight, or for
    // the boot's own changes (the address already says what they did).
    if (!started || applying || app.intro || meta.source === 'boot') return;
    const inTour = app.tour != null;
    if (inTour !== wasTour) {
      wasTour = inTour;
      policy.push();
    } else if (inTour) policy.replace(0);
    else if (meta.nav) policy.push();
    else if (keys.has('ui')) coarse() ? policy.push() : policy.replace(0);
    else policy.replace(keys.has('cam') && keys.size === 1 ? CAMERA_SETTLE_MS : SETTLE_MS);
  });

  // The open panel is the DOM's (the dose panel's and the help's open class, the sheets on small
  // screens), so it is observed rather than set.
  const ui = new MutationObserver(() => {
    if (!applying) store.touch('ui');
  });
  for (const id of ['dose', 'help']) {
    const el = win.document.getElementById(id);
    if (el) ui.observe(el, { attributes: true, attributeFilter: ['class'] });
  }
  ui.observe(win.document.body, { attributes: true, attributeFilter: ['data-sheet'] });

  /** Apply the view an address names, as clicks would, without writing history. */
  function apply(search) {
    const params = new URLSearchParams(search);
    const link = decode(params, Date.now());
    // A legacy address other than the bare one only exists if the one-time rewrite failed;
    // reloading boots it exactly as it always booted. The tab's own presentation and developer
    // parameters (shot=1, debug=1) ride on every entry, the live default's too, and name no view.
    const kept = [...PRESENTATION_KEYS, ...DEV_KEYS];
    if (link.version === 1 && [...params.keys()].some((k) => !kept.includes(k))) {
      win.location.reload();
      return;
    }
    applying = true;
    try {
      app.applyShare(link.version === 2 ? link.share : defaultShare(Date.now()), { instant: false });
      store.flush();
    } finally {
      wasTour = app.tour != null;
      // Mutation observers report after this task's code; they see `applying` until then.
      queueMicrotask(() => (applying = false));
    }
  }

  win.addEventListener('popstate', () => {
    policy.cancel();
    apply(win.location.search);
  });
  // Write a pending change before the tab goes away, so a reload restores it.
  win.addEventListener('pagehide', () => policy.pending && policy.flush());

  /** Open an address in the running app (a native shell's deep link): a new entry, then the view. */
  function navigate(urlOrQuery) {
    const s = String(urlOrQuery || '').replace(/#.*$/, '');
    const at = s.indexOf('?');
    // A full address or a path without a query opens the live default; a bare query is used as is.
    let q = at >= 0 ? s.slice(at + 1) : /^[a-z]+:|^\//i.test(s) ? '' : s;
    // The tab's presentation and developer parameters stay unless the address sets its own.
    const given = new URLSearchParams(q),
      here = new URLSearchParams(win.location.search);
    for (const k of [...PRESENTATION_KEYS, ...DEV_KEYS])
      if (!given.has(k)) for (const v of here.getAll(k)) q += `${q ? '&' : ''}${k}=${encodeURIComponent(v)}`;
    policy.cancel();
    call('pushState', q);
    apply('?' + q);
  }

  app.navigate = navigate;
  return {
    /** Begin writing: from here on, changes update the address. */
    start() {
      store.flush();
      wasTour = app.tour != null;
      started = true;
    },
    /** Rewrite a legacy address as the v2 link of the view it opened (once, after its boot settled). */
    rewrite() {
      if (versionOf(new URLSearchParams(win.location.search)) !== 1 || !current()) return;
      call('replaceState', query());
    },
    navigate,
  };
}
