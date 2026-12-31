/**
 * installHistory's store subscriber (architecture 4.7), against a stand-in tab: which changes
 * push and which replace, the tour, panels on touch screens, nothing written while an address is
 * applied, during the opening flight or before start(), and Back to an entry that carries only
 * the tab's developer parameters.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { installHistory, SETTLE_MS } from '../src/state/history.js';
import { createStore } from '../src/state/store.js';
import { toShareState } from '../src/state/url.js';
import { initialState, HOME_CAM } from '../src/state/schema.js';
import { EVERYTHING } from '../src/layers.js';

const NOW = Date.UTC(2026, 10, 22, 18, 40);
const realNow = Date.now;
test.after(() => (Date.now = realNow));

// installHistory observes the dose panel, the help and the body for the open panel.
globalThis.MutationObserver ??= class {
  observe() {}
};

/** The default layers, so an address names only what a test changed. */
const DEFAULT_ON = Object.entries(EVERYTHING).flatMap(([id, bands]) => bands.map((b) => `${id}|${b}`));

/**
 * A tab: its address, its history entries, its timers on a clock the test advances. The policy
 * reads Date.now() (two pushes a moment apart merge), so that clock is the tab's too.
 */
function fakeTab(search = '', { coarse = false } = {}) {
  let t = 0,
    id = 0;
  Date.now = () => NOW + t;
  const timers = new Map(),
    listeners = {},
    log = [];
  const win = {
    location: {
      search,
      pathname: '/explorer/',
      hash: '',
      reload: () => log.push(['reload']),
    },
    history: {
      pushState(_, __, href) {
        win.location.search = href.replace(/^[^?]*/, '');
        log.push(['push', win.location.search]);
      },
      replaceState(_, __, href) {
        win.location.search = href.replace(/^[^?]*/, '');
        log.push(['replace', win.location.search]);
      },
    },
    setTimeout: (f, ms) => (timers.set(++id, { f, at: t + ms }), id),
    clearTimeout: (k) => timers.delete(k),
    matchMedia: () => ({ matches: coarse }),
    document: { getElementById: () => ({}), body: {} },
    addEventListener: (type, f) => (listeners[type] = f),
  };
  return {
    win,
    log,
    /** Run the timers due within `ms`, in order. */
    advance(ms) {
      const end = t + ms;
      for (;;) {
        const next = [...timers.entries()].sort((a, b) => a[1].at - b[1].at)[0];
        if (!next || next[1].at > end) break;
        timers.delete(next[0]);
        t = next[1].at;
        next[1].f();
      }
      t = end;
    },
    /** Back or Forward to `q`. */
    back(q) {
      win.location.search = q;
      listeners.popstate();
    },
  };
}

/** The explorer as history sees it: a store, the share state of the view, and applyShare. */
function fakeApp() {
  const st = initialState(NOW);
  st.on = new Set(DEFAULT_ON);
  const app = {
    st,
    store: createStore(st),
    tour: null,
    intro: null,
    panel: null,
    applied: [],
    shareState: () =>
      toShareState(st, { cam: HOME_CAM, panel: app.panel, tour: app.tour ? app.tour.i : null }),
    // Applying a share state changes the store like clicks do; history must not write it back.
    applyShare(share) {
      app.applied.push(share);
      app.store.set({ focus: share.focus }, { nav: true });
    },
  };
  return app;
}

function setup(search, opts) {
  const tab = fakeTab(search, opts);
  const app = fakeApp();
  const hist = installHistory(app, tab.win);
  return { tab, app, hist, set: (patch, m) => (app.store.set(patch, m), app.store.flush()) };
}

test('nothing is written before start(), and a navigational change then pushes', () => {
  const { tab, hist, set } = setup();
  set({ focus: 'mars' }, { nav: true });
  tab.advance(5000);
  assert.deepEqual(tab.log, []);
  hist.start();
  set({ focus: 'sun' }, { nav: true });
  assert.deepEqual(tab.log, [['push', '?v=2&f=sun&c=18re_215_22']]);
});

test('other changes replace after the settle time', () => {
  const { tab, hist, set } = setup();
  hist.start();
  set({ on: new Set(['tp|1']) });
  tab.advance(SETTLE_MS - 1);
  assert.deepEqual(tab.log, []);
  tab.advance(1);
  assert.deepEqual(tab.log, [['replace', '?v=2&l=none.tp1']]);
});

test('the tour: starting and ending push, its steps replace', () => {
  const { tab, app, hist, set } = setup();
  hist.start();
  app.tour = { i: 0 };
  set({ focus: 'sun' }, { source: 'tour' });
  assert.deepEqual(
    tab.log.map((l) => l[0]),
    ['push'],
  );
  app.tour = { i: 1 };
  set({ focus: 'mars' }, { source: 'tour', nav: true });
  tab.advance(0);
  assert.deepEqual(
    tab.log.map((l) => l[0]),
    ['push', 'replace'],
  );
  tab.advance(1000);
  app.tour = null;
  set({ focus: 'earth' }, { nav: true });
  assert.deepEqual(
    tab.log.map((l) => l[0]),
    ['push', 'replace', 'push'],
  );
});

test('opening a panel pushes on touch screens, so Back closes it, and replaces elsewhere', () => {
  for (const coarse of [true, false]) {
    const { tab, app, hist } = setup('', { coarse });
    hist.start();
    app.panel = 'dose';
    app.store.touch('ui');
    app.store.flush();
    tab.advance(0);
    assert.deepEqual(tab.log, [[coarse ? 'push' : 'replace', '?v=2&u=dose']]);
  }
});

test('on a touch screen a panel closed from the page goes Back, so Back never reopens it', () => {
  const { tab, app, hist } = setup('', { coarse: true });
  tab.win.history.back = () => {
    tab.log.push(['back']);
    tab.back('');
  };
  hist.start();
  const panel = (p) => {
    app.panel = p;
    app.store.touch('ui');
    app.store.flush();
    tab.advance(1000);
  };
  panel('places');
  panel(null);
  assert.deepEqual(tab.log, [['push', '?v=2&u=places'], ['back']]);
  assert.equal(app.applied.length, 0, 'the view already is what the entry says');
  // A panel whose entry changed since (the camera moved under it) closes with an entry of its own.
  panel('dose');
  tab.win.location.search = '?v=2&u=dose&c=20re_10_10';
  panel(null);
  assert.deepEqual(tab.log.slice(2), [
    ['push', '?v=2&u=dose'],
    ['push', ''],
  ]);
});

test('nothing is written during the opening flight or for the boot’s own changes', () => {
  const { tab, app, hist, set } = setup();
  hist.start();
  app.intro = {};
  set({ focus: 'sun' }, { nav: true });
  app.intro = null;
  set({ focus: 'mars' }, { source: 'boot', nav: true });
  tab.advance(5000);
  assert.deepEqual(tab.log, []);
});

test('Back applies the entry without writing it again', async () => {
  const { tab, app, hist } = setup('?v=2&f=sun');
  hist.start();
  tab.back('?v=2&f=mars');
  await Promise.resolve();
  tab.advance(5000);
  assert.equal(app.applied.at(-1).focus, 'mars');
  assert.deepEqual(tab.log, []);
});

test('Back to an entry with only the tab’s developer parameters applies the live default', () => {
  const { tab, app, hist } = setup('?v=2&f=sun&shot=1');
  hist.start();
  for (const q of ['?shot=1', '?debug=1&nohl=1', '?hover=10,20']) {
    tab.back(q);
    assert.equal(app.applied.at(-1).focus, 'earth', q);
  }
  assert.ok(!tab.log.some((l) => l[0] === 'reload'), 'no reload');
  // A legacy view still reloads, to boot exactly as it always did.
  tab.back('?focus=mars&shot=1');
  assert.deepEqual(tab.log.at(-1), ['reload']);
});

test('a panel opened from the address the tab arrived with goes Back to it when closed', () => {
  const { tab, app, hist } = setup('?v=2&shot=1', { coarse: true });
  tab.win.history.back = () => {
    tab.log.push(['back']);
    tab.back('?v=2&shot=1');
  };
  hist.start();
  for (const p of ['places', null]) {
    app.panel = p;
    app.store.touch('ui');
    app.store.flush();
    tab.advance(1000);
  }
  assert.deepEqual(tab.log, [['push', '?v=2&u=places&shot=1'], ['back']]);
});

test('on a touch screen a popover is a Back step: the time panel by its address, More by an entry', () => {
  const { tab, app, hist } = setup('', { coarse: true });
  const body = (tab.win.document.body = { dataset: {} });
  tab.win.history.back = () => {
    tab.log.push(['back']);
    tab.back('');
  };
  hist.start();
  const pop = (id, panel = null) => {
    if (id) body.dataset.pop = id;
    else delete body.dataset.pop;
    app.panel = panel;
    app.store.touch('ui');
    app.store.flush();
    tab.advance(1000);
  };
  // the time panel names itself in the address; closed from the page, it goes Back
  pop('timepanel', 'time');
  assert.deepEqual(tab.log, [['push', '?v=2&u=time']]);
  pop(null);
  assert.deepEqual(tab.log.slice(1), [['back']]);
  // More leaves the address as it is: an entry with the same address, popped when it closes
  pop('more-menu');
  assert.deepEqual(tab.log.slice(2), [['push', '']]);
  pop(null);
  assert.deepEqual(tab.log.slice(3), [['back']]);
  // the Back gesture while it is open closes it, and applies nothing
  pop('more-menu');
  assert.deepEqual(tab.log.slice(4), [['push', '']]);
  const applied = app.applied.length;
  tab.back('');
  assert.equal(app.applied.length, applied, 'the view was already that entry');
});
