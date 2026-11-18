# Live data

> Status: draft · Updated 2026-11-18 · Applies to: services/ingest, apps/viz3d/src/live.js, tools/serve.mjs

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
                                                │                  ├── archive/<feed>/YYYY/YYYY-MM-DD.ndjson
                                                │                  └── status.json
                                                └── stale feed ──▶ such-hq /api/notify (Telegram)
browser ──(GET /live/latest/summary.json, once a minute while visible)──▶ same origin
```

The browser never contacts a third party, so the site's content security policy stays
`connect-src 'self'` and the site check's no-cross-origin rule is unchanged.

## Rules

1. **Our format is the contract.** Each feed in `services/ingest/feeds.mjs` normalizes its upstream
   file to rows of `[ISO time, ...values]` in the units its `fields` name. The page never sees an
   upstream shape: a change upstream breaks one normalizer and its fixture test.
2. **Every value carries its age.** Each feed has `staleMin`; documents carry `newest` and
   `valid_until`. Past it the page dims the value and gives its age; it never shows it as current.
3. **The archive only grows.** A row is appended when first seen and never rewritten. Revisions
   upstream are not applied; the definitive record is NOAA's, not ours.
4. **One failure stays one failure.** A feed that cannot be fetched or parsed keeps its last
   document and its error in `status.json`; the others still publish. The job exits nonzero only
   when it cannot write the live directory.
5. **Live data live outside releases.** The directory is not part of a site build, survives
   release swaps and pruning, and is the part to back up.
6. **Adding a feed is a change to this repository only.** Write its entry in `feeds.mjs`, a
   fixture under `services/ingest/test/fixtures/`, its reference and its provenance row. No
   server configuration changes.

## Operation

- **Schedule.** A Fleet timer on the host that serves the site runs
  `node services/ingest/run.mjs --out /opt/radiation-space/live --notify <such-hq notify URL>`
  from the deployed checkout every five minutes, as its own user with write access to the live
  directory only.
- **Serving.** The site's static server maps `/live/` to the live directory, revalidated on every
  request.
- **Alerts.** A feed past its stale limit raises a `warn` alert with key
  `radiation-space:live:<feed>` through such-hq, repeated hourly while it lasts, and resolved
  when the feed is fresh again. such-hq delivers to Telegram.
- **Upstream load.** Requests carry the previous ETag, so an unchanged file costs a 304; normal
  runs read 6-hour files. About 35 MB a day, compressed.

## Locally

```sh
node services/ingest/run.mjs --out ~/Build/radiation.space/live
node tools/serve.mjs ~/Build/radiation.space/site --live ~/Build/radiation.space/live
```

Tests run from recorded upstream files (`services/ingest/test/fixtures/`) and never touch the
network.

## Next

- Neutron-monitor count rates for the cosmic-ray modulation φ, so the model's present uses the
  measured state of the heliosphere.
- A replay mode: the explorer reads the archive when its clock is in the recorded past.
- Server-side derived values computed with the browser model, for example the dose on the ISS
  orbit now.
