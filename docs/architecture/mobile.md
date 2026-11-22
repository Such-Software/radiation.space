# Packaging for phones and tablets

> Status: draft · Updated 2026-11-22 · Applies to: site build, apps/viz3d, apps/explorer

How the static site becomes something installable, and what is and is not done yet.

## The approach

The site is already the app. It is a folder of static files with relative links, it bundles
everything it needs, and it runs without a network. An app for iOS or Android is that folder
inside a thin native shell that shows it in a web view. There is one codebase and one build.

The alternative, a native renderer, would buy performance we do not need: the per-frame work is
already on the GPU, and the model answers in milliseconds.

## What is in place

- **A layout for small screens.** Below 760 px the two side panels of the 3D explorer become
  bottom sheets opened from a tab bar, one at a time. A card or the dose panel closes them, so
  the 3D view is never fully covered. The wiki reflows on its own. Below 820 px the spectrum
  explorer is one column with the results first (the scenario line, tiles, chart and tables)
  and the controls after them, joined by a "Change scenario" link and a sticky "Show the
  results" link.
- **Charts that leave the page's gestures alone.** The spectrum chart keeps vertical scroll and
  pinch with the page; a tap pins a readout in the legend, a horizontal drag scrubs it, and
  Zoom in, Zoom out and Reset are buttons ([Charts](charts.md)).
- **Touch.** Targets are at least 44 px on coarse pointers. Hover tips are off where nothing
  can hover, so none gets stuck open.
- **Safe areas.** The viewport covers display cutouts, and fixed bars respect the insets.
- **A web app manifest**, so the site can be added to a home screen.
- **Self-containment.** Relative links, bundled fonts and libraries, and no cross-origin request
  other than the optional analytics script, which an app shell build should leave out.

Verified so far in a desktop browser engine at phone size with touch emulation: the layout, the
sheets, dropping a dose pin by touch, and the spectrum explorer's phone order, chart tap, Zoom in
and legend readout (2026-11-22, Chromium at 390 x 844). Not yet verified on a physical phone: the
chart's touch plan still needs an iPhone in Safari and an Android phone in Chrome (a vertical
swipe that starts on the chart, pinch on the chart, tap, scrub, legend tap and double tap, Zoom
in, Save image, Download spectrum).

## What is not done

- **Native shells.** No iOS or Android project exists yet. The web root for either is the
  output of `make site`.
- **Offline for the hosted site.** There is no service worker, so the hosted site needs a
  network on each visit. The one-file copies and a native shell do not.
- **App icons and splash screens.** The manifest carries one vector icon.
- **Performance on real devices.** Tracer counts are fixed and the renderer keeps its drawing
  buffer for screenshots, which costs frame rate on mobile GPUs. Both want a device tier.
- **Hover-only readouts.** The local readout near Earth and the source tips on the dose ladder
  have no touch equivalent yet. The same sources are on the wiki.

## Reusable checklist

- [ ] The change was looked at below 760 px and with touch.
- [ ] No link or resource became absolute.
- [ ] A hover-only affordance has a touch path, or is listed above.
