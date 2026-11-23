# Live data

> Status: draft · Updated 2026-11-22 · Applies to: services/ingest, apps/viz3d/src/live.js, tools/serve.mjs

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
                                                │                  ├── archive/index.json
                                                │                  ├── archive/<feed>/YYYY/YYYY-MM-DD.ndjson
                                                │                  ├── archive/<feed>/YYYY/index.json
                                                │                  ├── archive/<feed>/rollup/1h/YYYY/YYYY-MM.ndjson
                                                │                  ├── archive/<feed>/rollup/1d/YYYY.ndjson
                                                │                  ├── latest/derived.json     (dose now, once enabled)
                                                │                  ├── derived/state.json
                                                │                  ├── derived/YYYY/YYYY-MM-DD.ndjson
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
   are kept, so back up `latest/storms.json` and `archive/storms/` with the archive.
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
    "fields": ["t", "rev", "phi", "phi_src", "kp", "...", "flags"],
    "first": "2026-11-23",
    "last": "2026-11-23",
    "days": 1
  }
}
```

`derived` points at [dose now](#dose-now): its present result, and the history's path, columns
(as `latest/derived.json` declares them) and the days it holds. The index step runs before the
dose step, so a history day begun by a run is listed from the next one. The storm list is
`latest/storms.json`; there is no separate catalog file.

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
   data, not level 0. Their episodes carry `src: "backfill"` and `derived: true`, and are recomputed only
   when the backfilled days change (`backfill` holds their fingerprint, per measurement feed).
8. **Size.** About 300 bytes an episode. Past 200 kB, episodes that ended more than 400 days ago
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
  comparisons with measurements (1 to 3 for dose equivalent, 0.5 to 1.2 for absorbed dose).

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
`range`, `bias: "low"`, its `flags`, and `sep`, null outside an event. During one, `sep` is
`{ uGy_h, uSv_h, range, spectra, event_mGy, event_mSv, since, counted_from }`: the rate now, its
range (the same factors around the lowest and highest of the spectra the measurement allows: the
fit, the points joined, and a ≥500 MeV upper limit taken as a point), and the dose since the
event's start. The SEP part is the dose of the whole result less the steady part, so the two add
up to what the 3D view's dose panel computes for the same scenario. `iss` also carries
`measured`, the DOSIS measurement inside Columbus in 2012 to show beside the model.

**The dose since the event began** is carried from run to run in `derived/state.json`: each run
adds the trapezoid between its rate and the previous run's. A gap of more than 15 minutes
(`eventGapMaxMin`) is not integrated and raises `sep_event_gap`; a first run more than 25 minutes
after NOAA's start (three points, then a run up to 15 minutes late) raises `sep_event_partial`.
Nothing is estimated for the missing part.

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
               "iss": [0.391, 0.541, null, null], "deep": [0.254, 0.794, null, null],
               "inputs": { "phi": [908, "monthly", "2025-12"],
                           "kp": [2.67, "swpc_3h", "2026-11-18T15:00:00Z"],
                           "sep": null, "solar": "min" },
               "flags": ["phi_held", "acr_uncertain", "trapped_static", "electrons_static"] }
  ```

  A place is `[mGy_day, mSv_day, sep_uSv_h, sep_event_mSv]`. During an event `inputs.sep` is
  `{ since, band | table, tail }`, enough for the page's live scenario to use exactly the server's
  spectrum. The entry is read from `derived/state.json` and left out once past `valid_until`, so
  a failing step keeps the last result only while it is valid.

- **History**: `derived/YYYY/YYYY-MM-DD.ndjson`, rows of `[t, rev, ...]` with the columns
  `derived.json` declares: φ and its source, Kp and its source, whether an event is on, the Band
  parameters and the ≥500 MeV tail, then per place `mGy`, `mSv`, `sep_uSv_h` and `event_mSv`,
  then the flags. A row is appended when the memo key changes and at least hourly, about 24 to 50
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

## Operation

- **Schedule.** A Fleet timer on the host that serves the site runs
  `node services/ingest/run.mjs --out /opt/radiation-space/live --notify <such-hq notify URL>`
  from the deployed checkout every five minutes, as its own user with write access to the live
  directory only.
- **Serving.** The site's static server maps `/live/` to the live directory, revalidated on every
  request. Clients parse `.ndjson` as text whatever its content type; `tools/serve.mjs` sends
  `application/x-ndjson`.
- **Alerts.** A feed past its stale limit raises a `warn` alert with key
  `radiation-space:live:<feed>` through such-hq, repeated hourly while it lasts, and resolved
  when the feed is fresh again. A failing post step does the same under
  `radiation-space:live:<step>` (`index`, `storms`, `derive`). such-hq
  delivers to Telegram.
- **Upstream load.** Requests carry the previous ETag, so an unchanged file costs a 304; normal
  runs read 6-hour files. About 39 MB a day, compressed, of which the three feeds added in
  November 2026 take about 4 MB (the 6-hour differential proton file is 11 kB compressed, and
  it changes every 5 minutes).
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
2026-11-18, so a run today marks every feed stale, as it should.

## Next

- Neutron-monitor count rates for the cosmic-ray modulation φ, so the model's present uses the
  measured state of the heliosphere.
- A replay mode: the explorer reads the archive, through the index and the rollups, when its
  clock is in the recorded past.
- Dose now in the browser: the Now card's line, the live scenario from `summary.derived.inputs`,
  and replay from the derived history.
- The derived history rebuilt over the archive and the library when `rev` changes.
- A `REVISION` file written by the deploy, so a result names the release that computed it without
  asking git (a Fleet change, batched with the next one).
