# Live data

> Status: draft · Updated 2026-11-23 · Applies to: services/ingest, apps/shared/series, apps/viz3d/src/live.js, tools/serve.mjs

How measured conditions reach the site, and the rules that keep that path extensible. What the
page shows and what the model takes from it is in the wiki page Live space weather.

## The idea

Live is replay at t = now. Every feed is a time series that we record; the explorer asks for a
feed's state, and the present is the newest point. The same recorded series will serve storm
replay, comparisons of the model with measurements and shared links that carry a time.

## The path

```
NOAA SWPC ──(every 5 min, server side)──▶ services/ingest ──▶ /opt/radiation-space/live/
                                                │                  ├── latest/<feed>.json
                                                │                  ├── latest/summary.json
                                                │                  ├── latest/storms.json
                                                │                  ├── archive/events.json        (the storm library)
                                                │                  ├── archive/index.json
                                                │                  ├── archive/<feed>/YYYY/YYYY-MM-DD.ndjson
                                                │                  ├── archive/<feed>/YYYY/index.json
                                                │                  ├── archive/<feed>/rollup/1h/YYYY/YYYY-MM.ndjson
                                                │                  ├── archive/<feed>/rollup/1d/YYYY.ndjson
                                                │                  ├── latest/derived.json     (dose now, once enabled)
                                                │                  ├── derived/state.json
                                                │                  ├── derived/YYYY/YYYY-MM-DD.ndjson
                                                │                  ├── library/state.json         (import progress)
                                                │                  └── status.json
                                                └── stale feed or failing step ──▶ such-hq /api/notify (Telegram)
browser ──(GET /live/latest/summary.json, once a minute while visible)──▶ same origin
```

The browser never contacts a third party, so the site's content security policy stays
`connect-src 'self'` and the site check's no-cross-origin rule is unchanged.

A run of `services/ingest/run.mjs` does three things in order: fetch and record every feed, run
the post steps (`post.mjs`: the archive index and rollups, then the storm episodes, and the dose
now once it is enabled), and write the summary. The summary comes last so that everything it
points at is already current.

## Rules

1. **Our format is the contract.** Each feed in `services/ingest/feeds.mjs` normalizes its upstream
   file to rows of `[ISO time, ...values]` in the units its `fields` name. The page never sees an
   upstream shape: a change upstream breaks one normalizer and its fixture test.
2. **Every value carries its age.** Each feed has `staleMin`; documents carry `newest` and
   `valid_until`. Past it the page dims the value and gives its age; it never shows it as current.
3. **The archive only grows.** A row is appended when first seen and never rewritten. Revisions
   upstream are not applied; the definitive record is NOAA's, not ours.
4. **One failure stays one failure.** A feed that cannot be fetched or parsed keeps its last
   document and its error in `status.json`; the others still publish. A post step that fails
   records its error under `status.json` `steps.<id>` and never stops the feeds, the other steps
   or the summary. The job exits nonzero only when it cannot write the live directory.
5. **Live data live outside releases.** The directory is not part of a site build, survives
   release swaps and pruning, and is the part to back up. The indexes and rollups are
   recomputed from the day files (`--rebuild`); so are the storm episodes, but their stored ids
   are kept, so back up `latest/storms.json` and `archive/storms/` with the archive. The
   nightly backup today tars `archive/` only (Fleet's office-backup-pull): the library's day
   files, provenance and `archive/events.json` are in it, `library/state.json` rebuilds itself
   (jobs find their days present), but `latest/storms.json` and `derived/` (the dose history,
   rebuilt over about 50 runs, and an event's running dose in `derived/state.json`) are not.
   Adding them to the backup is a Fleet follow-up.
6. **Adding a feed is a change to this repository only.** Write its entry in `feeds.mjs`, a
   fixture under `services/ingest/test/fixtures/`, its reference and its provenance row. No
   server configuration changes.
7. **Readers keep complete lines only.** Day files are appended to, which is not atomic, so a
   reader can meet a row still being written. Every reader, here and in the browser, keeps the
   text up to the last newline and skips a line that does not parse. Every other file is replaced
   by rename.

## The feeds

| Feed        | What                                                  | Upstream (SWPC)                                 | Rows every | Stale after |
| ----------- | ----------------------------------------------------- | ----------------------------------------------- | ---------- | ----------- |
| `protons`   | GOES integral protons, ≥1 to ≥500 MeV, pfu            | `json/goes/primary/integral-protons-*.json`     | 5 min      | 30 min      |
| `dprotons`  | GOES differential protons, 13 channels, 1 to 404 MeV  | `json/goes/primary/differential-protons-*.json` | 5 min      | 30 min      |
| `electrons` | GOES integral electrons ≥2 MeV, pfu                   | `json/goes/primary/integral-electrons-*.json`   | 5 min      | 30 min      |
| `xrays`     | GOES X-rays, 0.1 to 0.8 nm and 0.05 to 0.4 nm, W m⁻²  | `json/goes/primary/xrays-*.json`                | 1 min      | 30 min      |
| `kp`        | Planetary Kp, preliminary, per closed 3-hour interval | `products/noaa-planetary-k-index.json`          | 3 h        | 7 h         |
| `kp1m`      | Planetary Kp, SWPC's 1-minute estimate                | `json/planetary_k_index_1m.json`                | 1 min      | 30 min      |
| `wind`      | Solar wind speed, density, temperature at L1          | `json/rtsw/rtsw_wind_1m.json`                   | 1 min      | 30 min      |
| `mag`       | IMF Bt and Bz (GSM) at L1                             | `json/rtsw/rtsw_mag_1m.json`                    | 1 min      | 30 min      |
| `scales`    | NOAA R, S and G levels and the 3-day forecast         | `products/noaa-scales.json`                     | 5 min      | 3 h         |
| `alerts`    | Alerts, watches and warnings                          | `products/alerts.json`                          | as issued  | never       |

`dprotons`, `electrons` and `kp1m` are recorded but not yet shown or used by the model: upstream
keeps 7 days (6 hours for `kp1m`), and every day not recorded is gone. They are there for the
measured solar-particle spectrum, a later rescaling of the outer belt at geostationary orbit and
the Kp of the interval not yet published.

- **`dprotons`.** One value per channel of the SGPS on the primary GOES-R satellite, in
  cm⁻² s⁻¹ sr⁻¹ keV⁻¹. Each field carries its band, `band_keV: [low, high]`, as SWPC labels it
  (P1 1020 to 1860 keV through P10 276 to 404 MeV; P8B and P8C overlap, as upstream defines
  them), and `archive/index.json` repeats the bands as `bands_keV`. If SWPC relabels a band the
  feed fails with an alert rather than record fluxes under the wrong energies. The test checks the
  unit: summed over the channels above 11.6 MeV, the fluxes times their band widths match the
  ≥10 MeV integral recorded the same minutes within a factor of 2 (0.7 to 1.4 on a quiet
  2026-11-18, where counting noise dominates).
- **`electrons`.** The ≥2 MeV integral, pfu. SWPC takes electrons from a different primary
  satellite than protons at times (GOES-19 for electrons and GOES-18 for protons in November
  2026); the feed's summary names the satellite.
- **`kp1m`.** SWPC's running estimate of Kp in thirds, one row a minute. It is noisy (on a quiet
  evening it flips between 0.33 and 0.67 minute to minute) and is not the published 3-hour value;
  `kp` stays the record of Kp. A run after an outage longer than 6 hours leaves a gap, since
  upstream offers no longer file.
- **Values as recorded.** GOES fluxes arrive as 32-bit floats written out in full (0.008484059944748878).
  `dprotons` and `electrons` keep the shortest decimal that reads back as the same 32-bit float
  (0.00848406), which loses nothing and saves about a third of a `dprotons` day file. The older
  GOES feeds keep upstream's spelling.
- **Size, measured.** A day file is about 50 kB for `dprotons` (15 kB compressed), 10 kB for
  `electrons` and 41 kB for `kp1m`; together about 37 MB a year before compression. The hourly
  rollup of `dprotons` is about 350 kB a month.

## The summary

`latest/summary.json` (version 1) holds each feed's present state and, in `spark`, the last
24 hours of five conditions in 30-minute buckets, so the first paint of a page needs this one
request (about 4 kB, 1.2 kB compressed):

```json
"spark": { "t0": "2026-11-21T19:00:00Z", "step_s": 1800, "n": 48,
           "protons": [0.26, ...], "xrays": [3.47e-7, ...], "kp": [2.33, ...],
           "speed": [412, ...], "bz": [-1.2, ...] }
```

Bucket k covers `t0 + k step_s`; the last holds the present and is still filling. Each keeps what
matters for its quantity: the maximum of the ≥10 MeV proton flux (pfu) and of the 0.1 to 0.8 nm
X-ray flux (W m⁻²), the Kp of the 3-hour interval holding the bucket (null until published), the
mean solar wind speed (km/s) and the minimum Bz (nT, GSM; southward field drives storms). An
empty bucket is null and is drawn as a gap. Values keep three significant digits: a sparkline is
a shape, and the numbers printed come from the feed entries.

## The archive index

`services/ingest/index.mjs` tells a client what the archive holds before it asks for a day.

`archive/index.json`, rewritten when anything changes:

```json
{
  "v": 1,
  "generated": "2026-11-22T15:40:03Z",
  "feeds": {
    "wind": {
      "title": "Solar wind plasma at L1",
      "fields": ["speed", "density", "temperature"],
      "units": ["km s-1", "cm-3", "K"],
      "cadence_s": 60,
      "staleMin": 30,
      "keepHours": 24,
      "first": "2026-11-17",
      "last": "2026-11-22",
      "days": 6,
      "years": [2026],
      "rollups": ["1h", "1d"]
    }
  },
  "rollup": {
    "tiers": {
      "1h": "archive/<feed>/rollup/1h/YYYY/YYYY-MM.ndjson",
      "1d": "archive/<feed>/rollup/1d/YYYY.ndjson"
    },
    "row": ["t", "n", "min", "max", "mean", "last"],
    "digits": 4
  },
  "storms": "latest/storms.json",
  "derived": {
    "latest": "latest/derived.json",
    "history": "derived/YYYY/YYYY-MM-DD.ndjson",
    "index": "derived/YYYY/index.json",
    "fields": ["t", "rev", "phi", "phi_src", "kp", "...", "flags", "sep_since", "sep_table"],
    "rev": "r-91c08875fc54",
    "first": "1989-10-12",
    "last": "2026-11-23",
    "days": 82,
    "pending": 0
  }
}
```

`derived` points at [dose now](#dose-now): its present result, and the history's path, columns
(as `latest/derived.json` declares them), per-day index, the model revision of the present
result, the days it holds and the days the [history step](#dose-now-history) has still to build
under that revision. The index step runs before the dose and history steps, so a history day
written by a run is listed from the next one. The storm episodes are
`latest/storms.json` (`storms`); the curated storms of the [storm library](#storm-library) are
`archive/events.json` (`catalog`).

A feed with backfilled days also carries `live_from` (the first day of our own record) and
`provenance` (the path of its `provenance.json`). Coverage is per feed: protons, X-rays and Kp
began on one day, solar wind and field on another, the scales on a third, so there is no single
"record starts" date.

`archive/<feed>/YYYY/index.json`, one per feed and year:

```json
{
  "v": 1,
  "feed": "wind",
  "year": 2026,
  "days": {
    "2026-11-18": {
      "n": 1440,
      "bytes": 65731,
      "first": "2026-11-18T00:00:00Z",
      "last": "2026-11-18T23:59:00Z",
      "cov": 1,
      "src": "live",
      "closed": true
    }
  }
}
```

- `cov` is `n` over the rows a full day has at the feed's `cadence_s` (1 for alerts, which have no
  cadence), so a chart can show outages honestly. An open day's `cov` grows through the day.
- `src` is `live` for our record and `backfill` for a day inside a range that
  `archive/<feed>/provenance.json` lists (`{ "ranges": [{ "from", "to", ... }] }`). A day is never
  both.
- `bad` appears when lines of the day did not parse.
- **Upkeep.** Each run recounts the days it appended to, and checks every other day of the current
  year by file size, recounting one that no longer matches (a restore, a manual edit). A removed
  day file leaves the index and the rollups. A backfill tool calls
  `node services/ingest/index.mjs --out DIR --feed F --from D --to D` after writing a range;
  `--rebuild` rescans everything. A normal run costs a few milliseconds.

## Rollups

Day files suit replay up to about an hour per second and charts up to a few days. Longer spans
and faster replay read two coarser tiers. Every feed has them but `kp` (eight rows a day),
`scales` (288) and `alerts`, whose day files are small enough to serve every span and rate
(`rollup` in `feeds.mjs`; the index lists a feed's tiers under `rollups`):

| Tier | File                                           | Size, measured on our record                                                          |
| ---- | ---------------------------------------------- | ------------------------------------------------------------------------------------- |
| hour | `archive/<feed>/rollup/1h/YYYY/YYYY-MM.ndjson` | 50 to 75 kB a month for wind, field and X-rays; about 175 kB for protons (8 channels) |
| day  | `archive/<feed>/rollup/1d/YYYY.ndjson`         | 25 to 40 kB a year; about 90 kB for protons                                           |

A row is `[bucket start, n, min..., max..., mean..., last...]`, one value per field in each block
in the feed's field order: `n` rows fell in the bucket; `min` and `max` are what a chart draws, so
a spike inside an hour is never hidden; `mean` averages the values present; `last` is the newest
value, what a replay clock reads. A field with no value in a bucket is null in every block. Values
keep four significant digits; the day files keep every row as recorded. The rows of a day are
recomputed whenever the index recounts it, so an open day's hourly and daily rows follow it and a
closed day's stay as they are. Rollups are a convenience for drawing and replay, not a second
record.

## The series client

`apps/shared/series/` reads all of the above for the apps: "live is replay at t = now", so a
caller asks for a feed at a time and the client picks the file.

| The time asked for                                                   | Read from            |
| -------------------------------------------------------------------- | -------------------- |
| within the feed's `keepHours` of now                                 | `latest/<feed>.json` |
| older, a replay clock up to an hour per second, a chart up to 3 days | the day files        |
| a clock up to a day per second, a chart up to 90 days                | the hourly rollup    |
| faster, longer                                                       | the daily rollup     |

Feeds without rollups always read day files. `createSeries({ base: 'live/' })` returns:

- `at(feed, t)` (a Promise) and `peek(feed, t)` (memory only, for the frame loop: `undefined`
  while loading, `null` for no data): the last row at or before t, as
  `{ t, values, age, stale, tier, src, shifted }`. `stale` follows the server's rule, the row
  time plus `staleMin` (plus one bucket on a rollup tier). A rollup is read at the last bucket
  that ended before t, never at the one in progress, whose last value lies after t. A day the
  index does not list is an outage and costs no request. On its first day the last row before it
  still answers, flagged `stale` once older than `staleMin`; from the next day on the client
  returns no data rather than that value.
- `range(feed, t0, t1, { maxPoints })`: columns `t` and `cols` in UTC ms and field order, with
  the outages as `gaps` and the `gapMs` a chart should break lines at. Above `maxPoints` it keeps
  the lowest and highest value of each time bucket in the order they happened, so a spike survives
  any span; a rollup contributes its min and max, from the buckets that ended by `t1` (the one in
  progress at `t1` holds values from after it). A file that fails to load rejects the range, so
  a network error is never drawn as an outage.
- `summaryAt(t)`: `summary.json` as it read at t, built by the ingest job's own summary code from
  `feeds.mjs`, with `valid_until` from the replayed rows, so `fresh()` works unchanged. On a
  rollup tier (a fast clock) an entry carries `tier`; its values are each bucket's last, and a
  peak over a window (the X-ray `peak6h`) is taken from each bucket's max, timed to the bucket's
  end.
- `snapshotAt(t)`: the input of the live-model `inputsAt()`, in the shape `derive.mjs` builds on
  the server, from the day before t.
- `prefetch(t, rate)`: per feed, the file of the rate's tier at t, the one before it near its
  start and the next one in the clock's direction: at most three files a feed at any rate.
- `coverage(feed)`, `loadCoverage(feed)` (outage days, live and backfilled ranges, coverage per
  day), `provenanceAt(feed, t)`, `storms()`, `catalog()` and `subscribe(fn)`. `catalog()` reads
  the file the index names as `catalog` (`archive/events.json`), at most once in ten minutes, and
  asks for nothing when the index names none.
- `refresh()`: reads `summary.json` again. The client does this itself once a minute while the
  page is visible (`poll`, default 60 000 ms); a caller that passes `poll: 0` calls it. A page that
  polls the summary already passes that poll as `live` (`{ subscribe, onStatus }`, the 3D view's
  `live.js`) with `poll: 0`: the client takes each summary from it and never fetches
  `summary.json` itself. A new summary refetches `archive/index.json`, and every file whose
  period had not ended (with an hour's slack) when it was read, the latest windows, day files,
  the month's hourly rollup, the year's daily rollup and per-year indexes, is read again before
  it next answers a `range`, `at` or `prefetch` (`peek` and `summaryAt` answer from the copy in
  memory meanwhile); `storms()` otherwise refetches after a minute.

What it costs: `latest/summary.json` and `archive/index.json` first, then a feed's per-year index
before its first day file, so an outage day costs no request. At most four requests run at once;
the same file is never asked for twice at once; a 404 is remembered for ten minutes and a network
error not at all. Parsed files stay in memory within 8 MB, today's file and the latest windows
pinned and fetched again at most once a minute while read. Closed day files and closed rollups go
to Cache Storage (`rs-archive-v1`), keyed by their absolute URLs so every page reading one live
directory shares a copy, under the byte counts the index reports, and a later visit uses them with
no request until the index says they changed. Day files are appended to, so the parser
keeps complete lines only, as `store.mjs` does. The tests build their live directory with the
ingest code itself (`apps/shared/test/live-dir.js`).

## Storm episodes

`latest/storms.json`, written each run by `services/ingest/storms.mjs`:

```json
{
  "v": 1,
  "generated": "2026-11-22T15:40:03Z",
  "record_from": "2026-11-18",
  "through": "2026-11-22T15:36:00Z",
  "thresholds": { "S": 1, "G": 1, "R": 3 },
  "units": { "S": "pfu", "R": "W m-2", "G": "Kp" },
  "ongoing": [],
  "archived": [],
  "backfill": { "protons": null, "xrays": null },
  "episodes": [
    {
      "id": "G-20261119T0112Z",
      "scale": "G",
      "start": "2026-11-19T01:12:00Z",
      "end": "2026-11-19T03:04:00Z",
      "end_by": "below",
      "last": "2026-11-19T02:59:00Z",
      "ongoing": false,
      "level_now": 0,
      "peak": { "level": 1, "t": "2026-11-19T00:00:00Z", "value": 5 },
      "src": "live",
      "derived": false
    }
  ]
}
```

1. **SWPC's levels, not our thresholds.** Over our record, episodes key on the R, S and G levels
   that SWPC itself publishes, recorded every five minutes by the `scales` feed
   [ref:swpc_scales]. NOAA's thresholds and Kp conventions apply as NOAA applies them.
2. **Which scales.** S and G from level 1, R from level 3. R1 and R2 (M1 and M5 flares) happen
   several times a day near solar maximum; they stay in the X-ray chart, not in the storm list. A
   page may filter further for display.
3. **One scale, one run.** An episode is one scale's maximal run of samples at or above its
   threshold, consecutive samples no further apart than the scales feed's `staleMin` (3 hours).
   That gap rule tolerates missing data, not quiet time; it is a data-quality rule, not a
   physical merge window. A sample with no level neither extends nor ends an episode. Scales are
   never merged into one "storm" here; grouping is a display choice.
4. **Ends.** `end` is the first sample below the threshold (`end_by: "below"`), or the last sample
   at or above it when the record broke off for longer than the gap (`end_by: "gap"`). `last` is
   the last sample at or above it. While an episode is open and its last sample is within the gap
   of now, it is `ongoing`, `end` is null, `level_now` is its current level and its id is listed
   in `ongoing`.
5. **Peaks.** `peak.level` is the highest level in the episode. `peak.t` and `peak.value` are the
   time and value of the highest measurement behind the scale inside it: ≥10 MeV protons (pfu)
   for S, 0.1 to 0.8 nm X-rays (W m⁻²) for R, Kp for G, where every 3-hour interval overlapping
   the episode counts and `t` is the interval's start. Null when nothing was recorded. The
   measurement can arrive after the episode ends: a 3-hour Kp is published after its interval,
   and SWPC's real-time G usually drops before then. So each run looks the peak up again for a
   closed episode for a day after its end, and for a G episode for as long as upstream keeps Kp
   (7 days); a lookup that finds nothing new leaves the file as it is.
6. **Ids are frozen.** An id is the scale and the start, `S-20261120T0310Z`. Runs only extend an
   episode's end and peak. `node services/ingest/storms.mjs --out DIR --rebuild` recomputes from
   the archive, prints any difference (end, peak level, peak time or value) and keeps the stored
   closed episodes as they are.
7. **Backfilled days.** Days marked `backfill` in the index have no SWPC scales record. Their S
   and R levels come from the measurements through `apps/shared/swpc-scales.js`, the thresholds
   the pages use [ref:swpc_scales]: S from the ≥10 MeV flux (10 to 1e5 pfu), R from the 0.1 to
   0.8 nm flux on the GOES-R scale (X1, X10, X20 for R3 to R5). A missing measurement is missing
   data, not level 0. An S episode starts with three consecutive samples at or above 10 pfu, the
   start of NOAA's own event definition [ref:swpc_sep_list], and ends after three below (our
   choice, so a flux wavering around the threshold as an event decays is one episode); R keeps
   one sample. Their episodes carry `src: "backfill"` and `derived: true`, and are recomputed only
   when the backfilled days change (`backfill` holds their fingerprint, per measurement feed).
   On the four library storms the S starts fall on the event list's own: 26 and 28 October 2003
   at 18:25 and 12:15, 5 and 10 September 2017 at 00:40 and 16:45 (19 October 1989 at 13:10,
   five minutes after the list, from GOES-7's corrected integrals).
8. **Named storms.** An episode that starts inside the window of a curated storm of the library
   carries its `storm` id and `title`, so the time panel can name it.
9. **Size.** About 300 bytes an episode. Past 200 kB, episodes that ended more than 400 days ago
   move to `archive/storms/YYYY.json` by start year, listed in `archived`.

G is not derived from backfilled Kp yet. The NOAA table gives G1 to G5 as Kp 5 to 9, and Kp comes
in thirds. `swpc-scales.js` takes G1 from 5- (4.67), each level spanning its integer's minus to
plus and G5 starting at 9o: SWPC's Kp plot names the levels that way ("Kp = 8, 9- (G4) | Kp = 9o
(G5)"), and the table's "Kp = 8, including a 9-" would need no mention if a level started on its
integer. Reading G1 from 5.00 differs only at 5-. The convention is still checked against SWPC
before it is published: `services/ingest/test/storms.test.js` maps every recorded 3-hour Kp to G
through `swpc-scales.js` and compares it with the G that SWPC published over the same interval.
The recorded overlap (2026-11-18 to 2026-11-22) holds a Kp 5 that SWPC called G1 and no 5- yet.
When the fixture is refreshed with a 5- and the comparison passes, G joins `DERIVED` in
`storms.mjs`; a test fails if it is added before.

## Storm library

Famous storms from before our record, imported into the same archive so that the series client,
the charts and the replay read them like a day we recorded. The first release holds four:
October 1989, October 2003, September 2017 and May 2024, about 17 MB of day files.

| File                                    | What                                                                      |
| --------------------------------------- | ------------------------------------------------------------------------- |
| `services/ingest/library/storms.json`   | The curated storms: window, share time, summary and numbers, each sourced |
| `services/ingest/library/requests.json` | Per storm, which importer fills which feed, from which satellite          |
| `services/ingest/library/run.mjs`       | The queue runner, `runLibrary`, run by the job as its first post step     |
| `services/ingest/library/ncei_sem.mjs`  | NCEI GOES CSV: EPS, EPEAD and HEPAD protons, XRS X-rays                   |
| `services/ingest/library/gfz_kp.mjs`    | GFZ definitive Kp                                                         |
| `services/ingest/library/omni.mjs`      | OMNI 1-minute solar wind and field                                        |
| `services/ingest/library/seed/`         | GOES-R days prepared from netCDF, with `MANIFEST.json` (generated)        |
| `services/ingest/library/verify.mjs`    | Checks of an imported storm against its curated numbers                   |
| `services/ingest/events.mjs`            | `archive/events.json`: the curated storms with what the archive holds     |
| `services/ingest/backfill.mjs`          | The same import without a budget, on a developer machine                  |

**How it fills.** A request expands to jobs: one per importer and month for the monthly archives
(NCEI, OMNI), one per storm for GFZ Kp and for the seed. Each run works through the jobs not done,
in request order, starting jobs until 30 s have passed (our choice, a tenth of the five-minute
cadence, and less when the run has under a minute left after it), and always at least one. The
budget is checked before each job: a job already started finishes, and each of its files (an NCEI
month is an EPS file and a HEPAD file) has a time limit of at least 10 s, so a run can end 20 to
60 s past its budget. A run of the job starts at most one job that fetches (`NETWORK_JOBS`), and
none once the process's resident set is past 150 MB (`RSS_LIMIT`): parsing a 1 to 17 MB file costs
far more than its size in native buffers, and the first run after a deploy was killed at the
unit's 256 MB `MemoryMax` when it fetched several. A fetched file is held for its own job only.
Seed jobs read local files and are not limited; `backfill.mjs` lifts both limits. A job fetches its upstream files with the job's User-Agent, time limit and
32 MB size limit, normalizes them to the feeds' rows, checks them like any feed's
(`checkRows`), and writes the days of the storm window that do not exist yet, each by rename.
`library/state.json` records each job: done, with the days and rows written, or failed, with its
error and the time of the next try (5 minutes, doubling to 6 hours), saved after each job. While
any job has failed three times in a row and not yet succeeded, also while it waits out its next
try, the step fails, which alerts the operator under `radiation-space:live:library`.
The step runs first among the post steps and reports what it wrote in `touched`, so the index,
rollups, storm episodes and `archive/events.json` follow in the same run.

**Rules 3 and 6 for the library.** An imported day is written once and never over a day we
recorded: the archive only grows, and our record wins. Upstream files are not kept; NCEI, SPDF and
GFZ are the archive, and provenance records the URL, size and sha256 of each file used. Adding a
storm is a change to `storms.json` and `requests.json` only (docs/workflows.md, "Add a storm to the
library"). Nothing on the server changes.

**Provenance.** Imported days are marked by `archive/<feed>/provenance.json`:

```json
{
  "v": 1,
  "feed": "protons",
  "ranges": [
    {
      "from": "2003-10-19",
      "to": "2003-10-31",
      "job": "2003-10:ncei_eps:protons:2003-10",
      "storm": "2003-10",
      "source": "ncei_goes_sem",
      "product": "eps_5m, hepad_5m",
      "satellite": "GOES-11",
      "instrument": "EPS, HEPAD",
      "convention": "NOAA corrected integral fluxes (p1_flux_ic to p7_flux_ic)",
      "derived": { "ge500": "ours: HEPAD P9 to P11 summed above 500 MeV (ncei_sem.mjs geHepad)" },
      "shifted_to": null,
      "url": "https://www.ncei.noaa.gov/.../g11_eps_5m_20031001_20031031.csv",
      "sha256": "…",
      "files": [{ "url": "…", "bytes": 3039810, "sha256": "…" }],
      "fetched": "2026-11-23T01:09:18Z",
      "importer": "ncei_eps",
      "version": 1,
      "license": "US government work, no restriction on use (NOAA); cite the dataset"
    }
  ]
}
```

The index marks those days `src: "backfill"`; the series client reads `shifted_to` for OMNI.

**Normalization.** The rows are the live feeds' rows, in their units. Where a value is ours and not
the archive's, provenance says so in `derived` or `convention`:

| Feed                 | Before GOES-16                                                                                                                                                                                                                                                                                            | GOES-16 (seed)                                                                                                           |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `protons` ≥1 to ≥100 | NOAA's corrected integrals: EPS `p1_flux_ic` to `p7_flux_ic`; EPEAD `ZPGT*E`, the east detector, which reproduces both September 2017 peaks of SWPC's list to the five minutes (the mean with the west detector gives 1,298 pfu at 11:40, not 1,490 at 11:45). EPEAD above 30 MeV is not cross-calibrated | Ours: a power law between neighboring differential channels at their effective energies, integrated to 500 MeV, plus P11 |
| `protons` ≥500       | Ours: HEPAD P10 over 510 MeV to the P11 threshold (700 MeV; 685 on GOES-6), plus P11, plus 500 to 510 MeV from a power law through P9 and P10. Quiet: about 0.09 pfu                                                                                                                                      | P11 >500 MeV as measured. Quiet: about 0.2 pfu                                                                           |
| `dprotons`           | not imported                                                                                                                                                                                                                                                                                              | Mean of the two sensors per channel; the satellite's own band edges, in `seed/MANIFEST.json`                             |
| `xrays`              | XRS 1-minute. GOES-8 to -15: long / 0.7, short / 0.85, removing SWPC's scaling as NCEI prescribes [ref:ncei_xrs_readme_2025]; GOES-7 as archived                                                                                                                                                          | Science irradiance; minutes flagged eclipse, bad data or interpolated are missing                                        |
| `kp`                 | GFZ, definitive values only                                                                                                                                                                                                                                                                               | same                                                                                                                     |
| `wind`, `mag`        | OMNI 1-minute, at the bow shock nose (`shifted_to`); fills to null                                                                                                                                                                                                                                        | same                                                                                                                     |

No row is interpolated across a gap. **Our GOES-16 integrals against SWPC's:** the same method on
the differential channels we recorded from SWPC (17 to 22 November 2026, quiet, hourly) gives 1.4
to 2.1 times SWPC's own integrals of the same minutes (median by threshold, 2.0 at ≥10 MeV;
`engine/tests/test_library_seed.py` holds it to that band). How they compare during an event
is not yet measured; the comparison is rerun as our record grows.

**The GOES-R seed.** Node reads no netCDF4 without a native dependency, and the job has none. So
`engine/scripts/build_library_seed.py` (h5py) does the first step on a developer machine from the
NCEI files and writes gzip day files with no time in their header, so a rerun writes the same
bytes, and `seed/MANIFEST.json`: per file its sha256, size, rows and the upstream files with
theirs, per feed the provenance. The job installs a seed day like an imported one, after checking
its sha256. May 2024 is 393 kB for 14 days of three feeds.

**Checks.** Satellites are SWPC's primary of the time: GOES-7 and -12 for X-rays as NCEI's readme
lists them, GOES-11 and -13 for protons as their peaks match SWPC's event list. `backfill.mjs`
prints `verify.mjs`'s checks: every proton peak a storm quotes from the list, within the same five
minutes and 10 % (the list rounds), and the Kp maximum and its intervals. All pass on the four
storms (29,500 pfu exactly for 2003; 42,200 against a listed 40,000 for 1989).

**`archive/events.json`**, rewritten when anything but its time changes:

```json
{
  "v": 1,
  "generated": "2026-11-23T01:20:00Z",
  "storms": [
    {
      "id": "2003-10",
      "title": "Halloween storms, 2003",
      "from": "2003-10-19",
      "to": "2003-11-08",
      "share_t": "2003-10-29T06:15:00Z",
      "...": "the curated fields of storms.json",
      "source": "library",
      "status": "complete",
      "feeds": {
        "protons": {
          "days": 21,
          "of": 21,
          "rows": 6048,
          "cov": 1,
          "src": "backfill",
          "satellite": "GOES-11",
          "source": "ncei_goes_sem",
          "shifted_to": null
        }
      },
      "max": { "S": 4, "R": 5 },
      "derived": { "days": 21, "of": 21, "revs": ["r-91c08875fc54"] },
      "episodes": [{ "id": "S-20031028T1215Z", "scale": "S", "start": "…", "end": "…", "peak": {} }]
    }
  ]
}
```

`status` is `pending` before any day is imported, `importing` while some are, `complete` once every
requested feed holds every day of the window. `derived` says how many days of the window the
[dose-now history](#dose-now-history) holds and under which model revisions (null before the
first). A storm id resolves to its window and share time
here.

## Dose now

`services/ingest/derive.mjs` runs the site's own model for the measured conditions at a few
places, every run, as the last post step, so that a phone reads the dose for the present from the
summary. The harness (`derive.mjs`) decides when to evaluate, what to remember and what to write;
the physics (`physics.mjs`) assembles the parts that have their own owners:

- **Inputs**: `inputsAt` of `apps/shared/inputs/` (see [live-inputs.md](live-inputs.md)): φ from
  the newest published month with its age, Kp from SWPC's 3-hour value or the median of its
  1-minute estimate, the spectrum of a solar particle event in progress fitted to GOES, the belt
  epoch assumed. For an event, the physics reads the archive back past the window until the
  event's start and the day before it are covered (at most `sepLookbackDays`, 14).
- **Spectra and dose**: `evaluate()` of `model/`, the browser model, with a measured spectrum in
  `sepMode: 'rate'`; `orbitDose` of `model/src/targets.js`: absorbed dose in water at the wall,
  dose equivalent 5 g/cm² deeper.
- **Ranges**: the `dose_now` entry of `data/models.json`, factors around the model value from the
  comparisons with measurements (0.7 to 2 for dose equivalent, 0.5 to 1.2 for absorbed dose).

| Place  | Label                                     | Scenario                                                           | Summary |
| ------ | ----------------------------------------- | ------------------------------------------------------------------ | ------- |
| `iss`  | ISS crew, inside the station              | orbit `c_400_51.6`, the `ISS_INTERIOR` shielding distribution      | yes     |
| `deep` | Deep space near Earth, behind 10 g/cm² Al | interplanetary at 1 AU, Earth's longitude for the Jovian electrons | yes     |
| `geo`  | Geostationary orbit, behind 10 g/cm² Al   | orbit `geo`                                                        | no      |

Model options are the 3D view's probe's (open above L = 5, ACR, the trapped-proton correction,
OGO-6 albedo neutrons, Jovian electrons); the date is noon of the run's UTC day. `deep` is at 1 AU,
not at Earth's distance from the Sun, because the GOES spectrum is the spectrum at Earth and the
model's radial scaling of solar particles would otherwise rescale it by up to 5 % in January.

Per place: `mGy_day` and `mSv_day` for the steady environment (everything but the event), their
`range`, `bias` (null: the comparisons point both ways), its `flags`, and `sep`, null outside an event. During one, `sep` is
`{ uGy_h, uSv_h, range, spectra, event_mGy, event_mSv, since, counted_from }`: the rate now, its
range (the same factors around the lowest and highest of the spectra the measurement allows: the
fit, the points joined, and a ≥500 MeV upper limit taken as a point), and the dose since the
event's start. The SEP part is the dose of the whole result less the steady part, so the two add
up to what the 3D view's dose panel computes for the same scenario. `iss` also carries
`measured`, the DOSIS absorbed dose (2012) and DOSTEL dose equivalent (May 2016) inside Columbus,
at the wall, to show beside the model.

**For whoever shows them.** Values are published to three significant figures and ranges to two;
a page rounds the values to two (live-model.md 4.3). Absorbed dose is taken at the wall and dose
equivalent 5 g/cm² deeper (`model/src/targets.js`), so during an event, when the soft protons
stop in those 5 g/cm², `uGy_h` can exceed `uSv_h` (deep space at 06:15 on 29 October 2003: about twice
as many µGy/h as µSv/h). A page that shows both side by side says where each is taken, or readers
will infer a quality factor below 1. The likely range comes from DOSIS and DOSTEL on the ISS and
MSL/RAD in cruise, each compared where the detector sat, at the wall, and applied to the organ value; `geo` gets the same factors, though its dose is mostly AE8 outer-belt electrons that
neither comparison covers (`electrons_static` says the electrons are a static map).

**The dose since the event began** is carried from run to run in `derived/state.json`: each run
adds the trapezoid between its rate and the previous modeled run's. A run with the event on but
no spectrum (`sep_not_modeled`) has no rate: its places show no SEP rate or event dose, and it
carries the count over unchanged, so the next modeled run integrates across it. More than 15
minutes (`eventGapMaxMin`) without a modeled rate, whether the job missed runs or the channels
gave no spectrum, is not integrated and raises `sep_event_gap`. The record starts at the first
run that saw the event, modeled or not; when that run came more than 25 minutes after NOAA's
start (three points, then a run up to 15 minutes late) it raises `sep_event_partial`. Nothing is
estimated for the missing part.

- **One evaluation per change of inputs.** The memo key hashes `rev` and `keyOf(inputs)`: the
  UTC day, φ, Kp, the belt epoch, the SEP spectrum and channels, and the flags. A run with an
  unchanged key takes the stored result, re-stamps `t` and `valid_until`, refreshes the inputs
  shown beside it (φ's age, the wind, the proton reading) and skips the model. Quiet runs are
  memo hits; a miss costs about 0.1 s for all three places, about 0.3 s during an event.
- **`latest/derived.json`**: `v`, `generated`, `t` (the run's minute), `valid_until` (30 minutes
  after the run, six missed runs, as for the fast feeds), `computed` (when the model last ran),
  `model: { rev, revision }`, `inputs` (every input with `value`, `measured` and `basis`, the
  flags, and the rules and conventions in use), `places`, `flags` (every code that applies, with
  its words in `apps/shared/inputs/flags.js`), `history: { path, fields }`, `expect` (the
  registry's words on accuracy) and `refs`.
- **`summary.json` `derived`**: what the Now card paints first, about 0.4 kB:

  ```json
  "derived": { "t": "...", "valid_until": "...", "rev": "r-3f9c1a2b7e01",
               "iss": [0.391, 0.541, null, null, [0.37, 1.1]], "deep": [0.254, 0.794, null, null, [0.55, 1.6]],
               "inputs": { "phi": [908, "monthly", "2025-12"],
                           "kp": [2.67, "swpc_3h", "2026-11-18T15:00:00Z"],
                           "sep": null, "solar": "min" },
               "flags": ["phi_held", "acr_uncertain", "trapped_static", "electrons_static"] }
  ```

  A place is `[mGy_day, mSv_day, sep_uSv_h, sep_event_mSv, mSv_range]`, the last the likely range
  `[lo, hi]` of the steady dose equivalent, which the Now card prints in place of the single value. During an event `inputs.sep` is
  `{ since, counted_from, band | table, tail }`, enough for the page's live scenario to use exactly
  the server's spectrum and for the card to say from when the event dose is counted. The entry is read from `derived/state.json` and left out once past `valid_until`, so
  a failing step keeps the last result only while it is valid.

- **History**: `derived/YYYY/YYYY-MM-DD.ndjson`, rows of `[t, rev, ...]` with the columns
  `derived.json` declares: φ and its source, Kp and its source, whether an event is on, the Band
  parameters and the ≥500 MeV tail, then per place `mGy`, `mSv`, `sep_uSv_h` and `event_mSv`,
  then the flags, the event's start (`sep_since`) and, when no Band fit was accepted, the joined
  points the dose used (`sep_table`, `[[E, J(>E)], ...]`), so a replay of a row has its spectrum. A row is appended when the memo key changes and at least hourly, about 24 to 50
  rows on a quiet day rather than 288. A changed `rev` changes the key, so the first row under a
  new model is written at once.
- **Checks.** Inputs, results and history rows must survive JSON unchanged (no NaN, Infinity or
  undefined); places must be an object and flags a list of codes. A failure writes nothing.
- **Revisions.** `rev` is `r-` and 12 hex digits of a sha256 over the physics' files by path and
  content (`model/src/`, `apps/shared/inputs/`, `physics.mjs`, the orbit, shielding and φ tables
  and `data/models.json`): a deploy that changes none of them keeps it. `revision`, for people, is
  the first line of a `REVISION` file at the repository root, else the git commit (`+local` for a
  changed tree), else `unknown`; `status.json` records it on every run. Today's deploy writes no
  `REVISION` file, so the job asks git.
- **By hand**: `node services/ingest/derive.mjs --out DIR` runs the step once over `DIR/latest`.

## Dose-now history

`services/ingest/history.mjs` runs dose now over the past the archive holds: the storm library,
the days the job missed, and everything again when a deploy changes the model revision. It is the
last post step, with its own budget of 30 s a run (our choice, as the library's).

**The same rows as the live step.** For each five-minute mark of a day it builds the snapshot a
live run at that moment would have seen (each input feed's window, `keepHours` long, from the day
files) and calls `runStep` of `derive.mjs` with the same physics, memo, event carry and row rule.
A rebuilt day is therefore the day the live job would have written: a row per change of inputs
and at least hourly, which is every five minutes during a solar particle event and about 30 rows
on a quiet day. Two differences, neither in what a row means: Kp is that of the three-hour
interval holding the moment, which the record holds once the interval has closed, where a live
run had SWPC's estimate; and the history's rows carry no range, so the physics skips the other
spectra a measurement allows (`ctx.history`), which only widen the SEP range of `derived.json`.

**Imported days.** The snapshot of a feed whose day was imported carries its provenance
(`imported`: source, product, satellite). Kp of an imported day is then labeled as what it is:
`kp_src` is `gfz_definitive` and its basis "GFZ Potsdam definitive Kp", not SWPC's.

**Which days, in order.**

1. Library storms, in the order of `library/requests.json`, once `archive/events.json` says their
   import is `complete`.
2. Our own record: closed days only, since today belongs to the live step; the newest run of days
   first.

A day is stale when it has no history; when any of its rows has another `rev`; when the history
step built it from archive days that have changed since (`sources`, their sizes); or, for a day
the live step wrote, when it lacks rows for longer than 75 minutes (the hour's heartbeat and three
missed runs: the job was down). Days are built in order within each run of stale days, so the dose
since an event began accumulates from its start: when an event is on at 00:00 of the first stale
day, the build starts at the event's start, at most `sepLookbackDays` earlier, and writes nothing
before that day.

**Atomic days, resumable runs.** Each day file is replaced whole, by rename, once its last step
has run. A run that spends its budget keeps its place, with the rows of the day in progress, the
memo and the event carry, in `derived/history.json`, and the next run continues there; a new
`rev` or a day that is no longer stale starts over. A step that throws is counted on its day,
which is still written with `errors` and the first `error` in its index entry, and fails the step
for the run, so the operator hears of it; the day is not retried until the revision changes.

`derived/YYYY/index.json`, kept by the history step for the days it writes and the days the live
step appends to:

```json
{
  "v": 1,
  "year": 2003,
  "days": {
    "2003-10-29": {
      "n": 288,
      "first": "2003-10-29T00:00:00Z",
      "last": "2003-10-29T23:55:00Z",
      "rev": "r-91c08875fc54",
      "gap_min": 5,
      "bytes": 97083,
      "built": "history",
      "sources": { "protons": 19205, "kp": 236, "kp1m": 0 },
      "at": "2026-11-23T01:45:15Z"
    }
  }
}
```

`revs` appears when a day holds rows of several revisions (a deploy during the day), so a chart
spanning a boundary can say so.

**Cost, measured on a laptop.** A quiet day takes about 3 s (288 snapshots, an evaluation when
Kp or the day changes), a day with an event on about 40 s (an evaluation of the three places
every five minutes, about 0.13 s each). The four library storms are 74 days, 37 of them with an
event on for part of the day: about 25 minutes of work, so about 50 runs of the job, four hours,
after a change of `rev`, during which the older days keep the previous revision's rows. Their
history is 3.1 MB. Two builds of the same days, one in budgeted runs and one at once, give the
same bytes.

**By hand**: `node services/ingest/history.mjs --out DIR [--all] [--storm ID]`; `--all` builds
every stale day without a budget.

## Operation

- **Schedule.** A Fleet timer on the host that serves the site runs
  `node services/ingest/run.mjs --out /opt/radiation-space/live --notify <such-hq notify URL>`
  from the deployed checkout every five minutes, as its own user with write access to the live
  directory only.
- **Serving.** The site's static server maps `/live/` to the live directory, revalidated on every
  request. Clients parse `.ndjson` as text whatever its content type; `tools/serve.mjs` sends
  `application/x-ndjson`.
- **Time.** The unit kills a run at `TimeoutStartSec` (240 s). A run keeps to one deadline, 180 s
  from its start (`RUN_MS`): feeds are fetched four at a time, each request limited to 20 s, so
  every upstream hanging costs about a minute; the library and the history are skipped (recorded
  as `skipped` in `status.json`, not as failures) when less than a minute is left, and their
  budgets shrink to what is left. Normal runs take 30 to 35 s, nearly all of it the history.
- **Kills.** `status.json` is written after each feed's append and after each alert sent, so a run
  killed in the post steps (out of memory, out of time) keeps every feed's archive mark and the
  record of each alert. `appendArchive` also skips rows a day file already holds, so a lost mark
  does not double a day, and a day file whose last line was cut off gets a newline first.
- **Alerts.** A feed past its stale limit raises a `warn` alert with key
  `radiation-space:live:<feed>` through such-hq, repeated hourly while it lasts, and resolved
  when the feed is fresh again. Three or more stale feeds from the same upstream host are an
  outage of that host: one alert, `radiation-space:live:upstream`, lists them, and their own
  alerts are held. Alerts are sent at once, each with a 5 s limit, feed alerts before the post
  steps. A failing post step does the same under
  `radiation-space:live:<step>` (`library`, `index`, `storms`, `events`, `derive`, `history`).
  such-hq delivers to Telegram.
- **Upstream load.** Requests carry the previous ETag, so an unchanged file costs a 304; normal
  runs read 6-hour files. About 39 MB a day, compressed, of which the three feeds added in
  November 2026 take about 4 MB (the 6-hour differential proton file is 11 kB compressed, and
  it changes every 5 minutes).
- **Library load.** The library's first fill reads about 25 upstream files once (NCEI CSVs of 1 to
  3 MB, OMNI months of 13 MB, the GFZ Kp file of 17 MB): about 120 MB in all, about 30 s a
  run (a job in progress can take it 20 to 60 s past that). On a fast link one run did all of it
  in 29 s; on the server, expect a few runs. Then it reads nothing until a storm is added.
- **Repairs.** After restoring the archive from a backup:
  `node services/ingest/index.mjs --out DIR --rebuild` and
  `node services/ingest/storms.mjs --out DIR --rebuild`.

## Locally

```sh
node services/ingest/run.mjs --out ~/Build/radiation.space/live
node tools/serve.mjs ~/Build/radiation.space/site --live ~/Build/radiation.space/live
```

Tests run from recorded upstream files (`services/ingest/test/fixtures/`, named by feed id) and
from our own recorded scales and Kp (`fixtures/recorded/`), and never touch the network. The whole
job runs offline on the same files: `node services/ingest/run.mjs --out DIR --fixtures
services/ingest/test/fixtures`. `--fixtures` reads each upstream file by its upstream name, else
by its feed's id, so a directory of real upstream downloads works too. The recorded files end on
2026-11-18, so a run today marks every feed stale, as it should. An offline run imports the
library from `<fixtures>/library/` when there is one, and otherwise leaves it alone.

To fill a local live directory with the whole library at once, without the job's budget, and see
the checks against the curated numbers, then build its dose-now history (`--derive`):

```sh
node services/ingest/backfill.mjs --out ~/Build/radiation.space/live [--storm 2003-10] [--derive]
node services/ingest/history.mjs --out ~/Build/radiation.space/live --all   # every stale day, now
```

## Next

- Neutron-monitor count rates for the cosmic-ray modulation φ, so the model's present uses the
  measured state of the heliosphere.
- A replay mode: the 3D view's clock reads the archive through the series client (the index and
  the rollups) when it is in the recorded past, and its strip reads `summaryAt`.
- Dose now in the browser: the Now card's line, the live scenario from `summary.derived.inputs`,
  and replay from the derived history.
- The derived history rebuilt over the archive and the library when `rev` changes.
- A `REVISION` file written by the deploy, so a result names the release that computed it without
  asking git (a Fleet change, batched with the next one).
