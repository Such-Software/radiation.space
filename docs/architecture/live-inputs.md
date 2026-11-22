# Measured model inputs

> Status: draft · Updated 2026-11-22 · Applies to: apps/shared/inputs

How recorded measurements become the inputs of the model at one moment: φ, Kp, the spectrum of a
solar particle event in progress, and the belt epoch. The code is `apps/shared/inputs/`; it is
pure (no DOM, no I/O, no clock), so the live job and the browser compute the same inputs from the
same rows.

## Who calls it

| Mode                         | Caller                              | Rows from                                                |
| ---------------------------- | ----------------------------------- | -------------------------------------------------------- |
| Live                         | the live job, every five-minute run | the feeds of this run and the archive                    |
| Replay, hour not yet derived | the browser                         | the archive or library day files of t and the day before |
| Model mode                   | nobody: the visitor sets the inputs |                                                          |

## The contract

`inputsAt(snapshot)` in `inputs.js` takes

| Field      | What                                                                                          |
| ---------- | --------------------------------------------------------------------------------------------- |
| `t`        | the moment, ms                                                                                |
| `phiTable` | `data/phi_monthly.json`                                                                       |
| `protons`  | `{ fields, rows }` of the `protons` feed, from at least a day before an event start up to `t` |
| `sepSince` | optional: the start of an event in progress when the rows do not reach it                     |
| `kp`       | rows of the `kp` feed, `[interval start, Kp]`                                                 |
| `kp1m`     | rows of the `kp1m` feed, `[time, estimated Kp]`                                               |
| `wind`     | optional: the newest L1 solar-wind row                                                        |

and returns `{ t, phi, kp, sep, solar, wind, flags, conventions, rules }`. Each input carries its
value, whether it was measured, its source, its basis in words and its own flags. `sep` is null
outside an event; during one it holds the fitted Band parameters or the fallback table, each
channel's measurement, background, point or limit and fit, and `spectrum`, the object
`evaluate()` takes with `sepMode: 'rate'`. `scenarioInputs(inputs)` gives the scenario fields
(`phi`, `kp`, `solar`, `sep`, `sepMode`) for the model.

## Rules and choices

`conventions.js` holds every number the inputs use, in two frozen objects:

- `RULES`, taken from a source: NOAA's proton event definition (three consecutive 5-minute points
  at or above 10 pfu above 10 MeV, ending at the last such point), the registry's 0.7 to 1.4 for
  accepting a Band fit, and Kp 7 (NOAA G3) for the storm cutoff flag.
- `CONVENTIONS`, our own choices, each with its reason in a comment: the background (median of
  the day before the event start), the point-or-limit rule (I − B ≥ B), the fitted channels (≥5 to
  ≥500 MeV, not ≥1 MeV), the fit's bounds and starting grid, the gap and staleness limits (the
  feeds' own `staleMin`), the Kp estimate's median window, the default Kp and the assumed belt
  epoch (AP8/AE8 MIN).

A test holds the staleness limits and the fitted channels to `services/ingest/feeds.mjs`.

## The SEP fit

1. **Event.** The trigger runs over the proton rows up to `t`; an event is in progress when the
   newest ≥10 MeV point is at or above 10 pfu after a start. Points more than 15 minutes apart are
   not consecutive. A newest point older than 30 minutes leaves the SEP unknown, flagged.
2. **Background.** Each channel's median over the 24 hours before the start, flagged when that
   window is mostly unmeasured or overlaps an earlier event.
3. **Channels.** J = 4π(I − B) in cm⁻² s⁻¹, assuming isotropy, as a point when I − B ≥ B; else an
   upper limit at 4πI. ≥500 MeV is the channel that constrains what reaches the inside of the ISS,
   and the result says whether it was a point or a limit.
4. **Fit.** The Band function in rigidity of `model/src/sep.js`, by Levenberg-Marquardt in log J
   from 12 starts, upper limits as one-sided penalties, needing four points. Accepted when every
   point lies within 0.7 to 1.4 of the fit and no limit is exceeded by more than 1.4.
5. **Fallback.** Otherwise the points as a table, with the exponential tail the model fits to the
   top two, flagged. Fewer than two falling points: no spectrum, flagged.

A fit takes 2 to 50 ms in Node.

## Flags

`flags.js` gives each flag code one text and its references; the live job, the card and Details
print those words. A test fails when a module raises a code without a text, or a text has no
raiser.

## Tests and fixtures

- `apps/shared/test/inputs-sepfit.test.js` runs the real pipeline on NOAA NCEI GOES data around
  three events (`apps/shared/test/fixtures/goes-*.json`, written by
  `tools/build-goes-fixtures.mjs` from the monthly 5-minute files it names), on a recorded quiet
  SWPC hour and on synthetic spectra. October 2003 triggers at SWPC's 12:15 start and fits within
  0.78 to 1.16 at 06:15 on 29 October; its ≥500 MeV rise (0.178 pfu over a 0.091 pfu background)
  is just short of a point, so it is a limit. October 1989 fits within 0.95 to 1.07 with ≥500 MeV
  as a point and reproduces the parity fixture's spectrum of that moment. September 2017 gives an
  accepted fit at every hour of the event.
- `apps/shared/test/inputs.test.js`: the Kp policy, φ inside and past the table, the assembled
  inputs on a quiet day and in a storm, the conventions against the feeds, and the flags.

## Not yet

- The derived product that publishes these inputs and the doses computed with them (the live job's
  `derive.mjs`), and their use in the browser.
- For GOES-16 onward, comparing the fitted spectrum with SWPC's 13 differential channels (a
  reported number, not a gate).
- φ from neutron monitors, hourly, and the licensing switch that goes with it.
