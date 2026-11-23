# Charts

> Status: draft · Updated 2026-11-22 · Applies to: apps/shared/chart, apps/shared (format, palette, scales, save), apps/explorer

The site draws its charts with a small chart of its own in `apps/shared/chart/`, not with a
general library. It draws the spectrum explorer's chart (in place of Plotly since 2026-11-22),
and is meant for the 3D explorer's probe spectrum and sparkline and the live space weather charts,
which move onto it in their own changes. This page says what it does, how it is built and how to
use it.

## Why its own

- Size. Plotly is 4.56 MB of the spectrum explorer's 5.71 MB script. The whole chart is about
  42 kB minified (17 kB gzip), and the sparkline entry that the live Now card needs is 11 kB
  minified (4.6 kB gzip), small enough for a first script.
- Units. In the explorer's "event fluence" mode the SEP and solar-neutron lines are in a different
  unit from every other line. The chart groups series by unit in the legend, the readout, a
  right-hand axis with its own range and the CSV, instead of a suffix on a legend name.
- Phones. A chart in a scrolling column must not trap vertical scroll or pinch. The touch plan
  below keeps both with the page.
- One look. Colors come from one palette and the chart tokens, on screen and in exported images.

## Files

| File                         | What it is                                                                                  |
| ---------------------------- | ------------------------------------------------------------------------------------------- |
| `apps/shared/format.js`      | `fmt()` (three significant figures, `1.23e3`, `–` for a missing value), `sup()`, units, UTC |
| `apps/shared/palette.js`     | one color and dash per radiation component (the 3D layers' colors), scale level colors      |
| `apps/shared/swpc-scales.js` | NOAA S, R and G thresholds and the flare classes, each tied to its channel, cited           |
| `apps/shared/save.js`        | `saveBlob()`: a shell bridge, the share sheet on phones, or a download                      |
| `chart/scale.js`             | log, linear and UTC time scales; padding, box and step zoom (pure)                          |
| `chart/ticks.js`             | decade, 2-and-5, minor, linear and time ticks; labels thinned by measured size (pure)       |
| `chart/series.js`            | gaps, nearest point, extents, unit groups, per-pixel min/max decimation (pure)              |
| `chart/describe.js`          | the text alternative's structural sentence and its sampled data table (pure)                |
| `chart/render.js`            | layout and drawing on any 2D context: base layer, overlay, hit test (no DOM)                |
| `chart/spark.js`             | `drawSpark()`: a bare chart for the live Now card (no axes, no DOM, no events)              |
| `chart/export.js`            | `toCSV()` with units per column, and the composed PNG figure                                |
| `chart/chart.js`             | `createChart()`: the component, with legend, readout, zoom, keyboard, menu                  |
| `chart/chart.css`            | its stylesheet, tokens only; the build adds it to both apps' stylesheets                    |

The tests (`apps/shared/test/`) run in plain Node with a recording 2D context and no new
dependency. Their fixtures are real: `tools/chart-fixtures.mjs` copies 24 hours of GOES protons
and X-rays, 7 days of Kp and 7 archived days of protons from our own `/live/` into
`apps/shared/test/fixtures/` when run by hand (never by `make check`), and the spectrum tests
evaluate the model at the ISS with the 2003 Oct 28 event in fluence mode.

## Using it

```js
import { createChart } from '../../shared/chart/index.js';
import { colorOf, dashOf } from '../../shared/palette.js';

const chart = createChart(el, { x: { type: 'log' }, y: { type: 'log' }, label: 'Differential spectrum' });
chart.update({
  title: 'Protons, differential spectrum',
  caption: 'ISS orbit · φ = 600 MV · ...', // under the title in a saved image
  x: { label: 'kinetic energy (MeV)', domain: [1e-5, 1e5], csvName: 'E' },
  units: {
    rate: { label: 'omni flux (cm⁻² s⁻¹ MeV⁻¹)', csv: 'cm^-2 s^-1 MeV^-1' },
    fluence: { label: 'event fluence (cm⁻² MeV⁻¹)', csv: 'cm^-2 MeV^-1 (event fluence)' },
  },
  series: [
    { id: 'gcr', label: 'GCR', x: E, y: gcr, color: colorOf('gcr'), dash: dashOf('gcr'), unit: 'rate' },
    { id: 'sep', label: 'SEP', x: E, y: sep, color: colorOf('sep'), unit: 'fluence' },
    {
      id: 'total',
      label: 'Total',
      x: E,
      y: tot,
      color: colorOf('total'),
      width: 1,
      unit: 'rate',
      role: 'total',
    },
  ],
  floor: 1e-12 * ymax, // at or below it a line breaks
  summary: 'Total above 10 MeV ...', // the app's sentence for the text alternative
  file: 'H', // radiation-space-h-<date>.png and .csv
  csvHeader: ['radiation.space spectrum explorer v0.1.0', 'species H; E is kinetic energy in MeV'],
});
```

Options: `legend` (`'toggle'`, `'passive'`, `'none'` or an element), `readout` (`'auto'`,
`'hover'`, `'none'` or a function returning HTML), `menu` (`{ png, csv, csvLabel, mount }` or
`false`; `csv` may be a function returning the file's text, for an app that exports more than it
draws), `zoom`, `height`, `footer`, `format`, and the callbacks `onHover`, `onToggle`, `onZoom`.
Methods: `update`, `setHidden`, `setView`, `highlight` (a band, for a bin table row), `emphasize`,
`resetZoom`, `redraw` (after a theme change), `toPNG`, `toCSV`, `destroy`, and the promise
`ready` (fonts loaded and the first frame drawn).

Series marks are `'line'` (default), `'step'` and `'bars'` (with `colorFor(v)`, for Kp by G
level). On a time axis `x` is UTC milliseconds, `gapMs` breaks a line across an outage, `now`
draws the now line and a series' `fadeAfter` draws its later part faint. `refLines` come from
`swpc-scales.js` (`refLines(S, 'ge10')`, `classLabels('long')`) and hide with their series.

The chart computes no physics and reads no app state: Total and the bin table always use every
series, whatever is hidden. The CSV holds every series over its full range; hiding and zoom are
views.

**Unit groups and the right axis.** Series are grouped by `unit`; the primary group is the
Total's (else the first series'). A second group, while one of its series is visible, gets its
own y scale on the right: its own tick labels and title, and its own range, so a fluence of 10⁹
never sets the range of rates of 10⁻⁶ (the explorer once fitted both to one axis and cut the GCR
and the Total off the bottom). A `units` entry may carry `domain` (the app's range for that
axis, as `y.domain` is for the left) and `floor` (where that group's lines break, in place of
`floor`). Without a domain the right axis is fitted to its data, and on log axes it is the left
range moved by whole decades when that holds the data, so the right labels sit on the left grid
lines and one grid serves both. A box zoom zooms both axes by the same pixels (`view.y` and
`view.y2`); a flat box zoom fits each to its own data. The readout and the overlay dots read each
series on its own scale. A chart has at most two unit groups.

## Interaction

- Mouse: hover reads every visible series at the nearest data point; drag a box to zoom, a nearly
  flat drag zooms x and fits y; double-click or the "Reset zoom" chip resets. A legend click
  toggles a series at once; a second click on it within 300 ms isolates it (and shows all again
  when it was isolated). Hovering a legend item dims the others. With a mouse the legend is not
  the readout, so its items flow at their own width on one line each, and a second unit group
  follows on the same line behind a rule, headed with its unit and "right axis".
- Touch: the plot box sets `touch-action: pan-y pinch-zoom`, so a vertical swipe scrolls the page
  and a pinch zooms the page. A tap pins the readout, a horizontal drag scrubs it, and the legend
  becomes the readout, a grid of fixed columns, with the energy or time, "Zoom in", "Zoom out",
  "Reset" and a close button above it. While that header shows, the "Reset zoom" chip on the plot
  hides, so there is one Reset at a time. There is no zoom gesture on touch, and panning is
  dropped as a gesture everywhere: zoom out, read elsewhere, zoom in.
- Keyboard: the plot is focusable. ← → move along the data, Shift moves a decade (an hour on a
  time axis), Home and End go to the ends, + and - zoom around the crosshair, 0 resets, Escape
  clears. A polite live region reads the values while the plot has focus, at most every 400 ms.

The spectrum explorer switched with this plan checked in Chromium with touch emulation at
390 x 844. It still has to be tried on a physical iPhone in Safari and an Android phone in
Chrome; record the result in [Packaging for phones and tablets](mobile.md).

## Accessibility

The chart is a `<figure>`; the base canvas is `role="img"` and described by a visually hidden
sentence: the structure (axes and ranges with units, the series in each unit group, what is
hidden, the reference lines) from `describe.js`, then the app's `summary`. A "Data table"
disclosure under the chart samples every series at 1, 2 and 5 per decade (hourly on a time axis),
built when opened. Legend items are buttons with `aria-pressed` and a swatch drawn with the dash,
so identity never rests on color. Tick labels use `--chart-tick` (9.5:1 on the card surface).

## Look

Dark only, like the rest of the site. The colors are tokens in `site/styles/tokens.css`
(`--chart-ink`, `--chart-tick`, `--chart-grid`, `--chart-cross`, `--chart-band`, `--chart-bg`,
`--chart-font`) read at draw time, so a light mode later is a token change and `chart.redraw()`.
Component colors are `palette.js`: the 3D view's population colors, each 4.8:1 or better on
`#0e1015`. Two canvases per chart (the base, and an overlay for the crosshair, dots, band and zoom
box), capped at a device pixel ratio of 2. The plot box has a fixed CSS height,
`clamp(260px, 60vw, 440px)` unless the app sets `height`, so drawing never changes its size.

## Size

The build (`tools/build-site.mjs`) prints two budgets with every run and warns above them; it
does not fail on them.

| What                                                      | Measured 2026-11-22         | Warns above |
| --------------------------------------------------------- | --------------------------- | ----------- |
| The chart's share of an app script (`apps/shared/chart/`) | 43 kB minified (17 kB gzip) | 45 kB       |
| The sparkline entry `chart/spark.js`, bundled on its own  | 11 kB minified, 4.6 kB gzip | 5 kB gzip   |

The chart came out above the design's estimate of 20 to 28 kB; the budget holds it near its size
when the spectrum explorer adopted it, and trimming it is open work. The sparkline budget is in
gzip because the live Now card's first script, which imports it, has a gzip budget. For the
spectrum explorer the switch from Plotly took its script from 5.71 MB to 1.03 MB; with the model
and the shielding table moved into the engine worker it is now about 530 kB.
