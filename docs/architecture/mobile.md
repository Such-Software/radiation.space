# Packaging for phones and tablets

> Status: draft · Updated 2026-11-23 · Applies to: site build, apps/viz3d, apps/explorer, apps/mission, apps/shared/engine

How the static site becomes something installable, and what is and is not done yet.

## The approach

The site is already the app. It is a folder of static files with relative links, it bundles
everything it needs, and it runs without a network. An app for iOS or Android is that folder
inside a thin native shell that shows it in a web view. There is one codebase and one build.

The alternative, a native renderer, would buy performance we do not need: the per-frame work is
already on the GPU, and the model is fast where it is evaluated most. Not everywhere: a place in
interplanetary space or at GEO takes a few milliseconds, but a low-Earth orbit average takes 0.1
to 0.5 s on a desktop (measured in Node, 2026-11-22), and we expect two to four times that on a
phone (an estimate from typical phone and desktop CPU speeds, not yet measured on one). That
is why the spectrum explorer runs the model in a Web Worker (the model engine, `apps/shared/engine/`,
[overview](overview.md#the-model-engine)), which a native shell's web view runs as a browser does
when it serves the site from a real origin (Android `WebViewAssetLoader`, an iOS scheme handler);
where workers are unavailable the engine runs on the page, unchanged.

## What is in place

- **A layout for small screens.** Below 760 px the two side panels of the 3D explorer become
  bottom sheets opened from a tab bar, one at a time. A card or the dose panel closes them, so
  the 3D view is never fully covered. The spectrum explorer and the wiki reflow on their own.
- **Touch.** Targets are at least 44 px on coarse pointers. Hover tips are off where nothing
  can hover, so none gets stuck open.
- **Safe areas.** The viewport covers display cutouts, and fixed bars respect the insets.
- **A web app manifest** (`site/static/manifest.webmanifest`), so the site can be installed or
  added to a home screen: the vector favicon, PNG icons at 180, 192 and 512 px, a separate
  maskable icon whose artwork sits inside the 80 % safe circle (a maskable crop of the full-bleed
  icon would cut its edges), and two install screenshots, narrow (780 x 1688) and wide
  (2880 x 1800). `tools/render-cards.mjs` renders all of them, with `shot=1` on a fake clock and
  the frozen live data of `tools/visual/fixtures/live`, so a rerun gives the same pictures;
  `tools/test/manifest.test.js` checks that each file exists at its declared size. Shortcuts wait
  for the v2 link format.
- **Self-containment.** Relative links, bundled fonts and libraries, and no cross-origin request
  other than the optional analytics script, which an app shell build should leave out.

Verified so far in a desktop browser engine at phone size with touch emulation: the layout, the
sheets, and dropping a dose pin by touch. Not yet verified on a physical phone.

**Fly to Mars on phones.** The game turns its habitat upright when the screen is portrait, takes
a floating stick under the thumb (two fingers pause), keeps its map and coach lines in a band
below the habitat, and uses the shell's `RadiationSpaceShell.haptic` when present, else
`navigator.vibrate`, never under reduced motion. Its share button hands the card image to the
platform's share sheet where the browser accepts files.

**The live base.** The apps read live data from a relative `live/` folder at the site root:
`live/` from the 3D explorer, `../live/` from `mission/` (the page carries its root in a
`rs-root` meta tag). In a native shell, `live/` is not on the app's origin; whichever way the
shell solves that (an absolute base with the matching `connect-src`, or a proxy) applies to both
apps, and the one-file copies show no live data.

**The game's table.** Fly to Mars fetches its table (`assets/mission-data-<hash>.json`, named by a
preload link in the page) from its own origin, so a shell that serves the web root from a bundled
origin serves it like the scripts. Browsers refuse that fetch from a `file:` page; the one-file
copy carries the table inline instead.

## What is not done

- **Native shells.** No iOS or Android project exists yet. The web root for either is the
  output of `make site`.
- **Offline for the hosted site.** There is no service worker, so the hosted site needs a
  network on each visit. The one-file copies and a native shell do not.
- **Splash screens.** Browsers build one from the manifest's name, icon and background color;
  a native shell would need its own.
- **Performance on real devices.** Tracer counts are fixed and the renderer keeps its drawing
  buffer for screenshots, which costs frame rate on mobile GPUs. Both want a device tier.
- **Hover-only readouts.** The local readout near Earth and the source tips on the dose ladder
  have no touch equivalent yet. The same sources are on the wiki.

## Reusable checklist

- [ ] The change was looked at below 760 px and with touch.
- [ ] No link or resource became absolute.
- [ ] A hover-only affordance has a touch path, or is listed above.
