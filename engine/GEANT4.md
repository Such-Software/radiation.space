# Geant4 in spacerad: shielding and dose

> Status: draft · Updated 2026-12-15 · Applies to: engine

There are two ways to get numbers for the inside of a spacecraft:

1. **Response matrices (no Geant4 needed).** `spacerad.shielding.fold(res, t)` folds any spacerad
   result through precomputed Geant4 responses of a spherical aluminum shell, t = 0.3, 1, 3, 10,
   30, 60 or 100 g/cm² (interpolated log-log in between). The browser model uses the same matrices, packed by
   `scripts/build_shield_data.py`.
2. **Direct runs (Geant4 installed).** `python -m spacerad.g4 run ...` samples primaries from a
   spacerad environment and transports them through a shell of any NIST material, or through your
   own GDML geometry, tallying spectra and dose in a target volume.

The shipped matrices and everything built on them are covered by the test suite. The direct-run
path and the matrix builders need Geant4 and are not exercised by the tests.

## Installing Geant4

```
pip install geant4_pybind zstandard           # Geant4 11.4.1 as a Python wheel
python scripts/fetch_g4_data.py ~/g4data      # data sets from conda-forge, writes ~/g4data/g4env.sh
source ~/g4data/g4env.sh
python -m spacerad.g4 run --ip 1 --phi 450 --thickness 10 --n 2000     # smoke test, about 10 s
```

With `GEANT4_DATA_DIR` unset, geant4_pybind offers to download the data sets from CERN on first
import. That works too, but it pulls in G4NDL (1.1 GB), which these physics lists do not use.

## Direct runs

```
# spacerad environment -> 10 g/cm² aluminum sphere -> 10 cm water target
python -m spacerad.g4 run --ip 1.0 --phi 450 --thickness 10 --n 20000 --out cruise

# polyethylene wall, orbit-averaged low-Earth-orbit environment
python -m spacerad.g4 run --orbit 400,51.6 --phi 600 --material G4_POLYETHYLENE --thickness 5

# your own geometry: GDML world, dose and spectra in the logical volume "Electronics"
python -m spacerad.g4 run --ip 1.0 --phi 450 --gdml craft.gdml --target Electronics --n 50000
```

A run samples primaries from every species and component of the environment (biased toward high
energies, with weights), sends them in isotropically, writes `<out>_g4_spectra.csv` and prints the
dose rate in the target with its statistical error.

## The matrix method

- **Geometry:** a vacuum sphere of radius 50 cm inside an aluminum shell of areal thickness t.
- **Source:** primaries start on the outer surface and enter with a cosine-law distribution, which
  is an isotropic external radiance.
- **Scoring:** the track length of every particle crossing the vacuum void, by species and kinetic
  energy (per nucleon for nuclei), 10 bins per decade from 1 meV to 100 GeV.
- **Normalization:** R[i,c,j] = π R_out² · TL[c,j] / (N · V_void · ΔE_j). Then
  Φ_in(c, E_j) = Σ_i R[i,c,j] ∫_bin i Φ_out dE. A transparent shell gives the identity matrix,
  which was checked to 1 to 3 %.
- **Incident species:** p, He, C, O, Ne, Mg, Si, Fe, e⁻, γ, n; 5 bins per decade, sampled
  log-uniformly inside each bin. Ranges: nuclei 1 MeV/n to 100 GeV/n, e⁻ 10 keV to 10 GeV,
  γ 1 keV to 10 GeV, n 10 meV to 10 GeV.
- **Statistics:** protons and helium, which carry most of the dose behind thick walls: 300 CPU
  seconds per incident bin, up to 100 000 primaries (rerun on 2026-12-11; at 100 g/cm² the top
  bins still get 2 600 to 8 600). Other species: about 5 CPU seconds per bin, 150 to 10 000
  primaries. `shielding.mc_error` returns the statistical error of the proton and helium recoil
  dose for any spectrum; for cosmic rays it is below 3 % of the dose equivalent at every
  thickness, and the engine tests hold it there.
- **Physics:** Geant4 11.4.1, QBBC reference physics list, 0.1 mm production cut.

The result is the **average over the interior**, not the value at the center. Interior points see
the wall at oblique angles, so for thin walls and steep spectra the average is about 0.6 to 0.8 of
the center value. For cosmic rays and other penetrating radiation it is close to 1. The validation
compares this with a straight-ahead estimate and with SHIELDOSE-2.

**Incident-bin weighting.** Each matrix row is a bin-averaged response. The fold shares the flux in
8 sub-bins per bin between the two neighboring bin centers, so steep spectra near a wall's range
threshold are not over-weighted.

**Species without their own matrix.** Other nuclei use the nearest heavier simulated ion with the
fragment charges shifted (Z > 14: Si or Fe). Positrons use the electron matrix.

**Rare fragments.** Fragment rows built from fewer than 3 Monte Carlo hits are dropped. Those are
single rare events, such as target recoils, whose weight is mostly sampling noise. On the energy
grid, an output bin that scored nothing stays empty: the fold interpolates only between adjacent
populated bins.

**Limits of validity.** Protons below 1 MeV, electrons below 10 keV and photons below 1 keV are
taken to be stopped. Outside 0.3 to 100 g/cm² the nearest simulated thickness is used, and the
result carries a flag that says so.

To rebuild or extend the set:

```
python scripts/build_shield_matrices.py --thickness 5 [--material G4_POLYETHYLENE]
python scripts/build_shield_matrices.py --stopping      # stopping-power tables
python scripts/build_neutral_dose.py                    # neutron and photon dose coefficients
python scripts/build_shield_data.py                     # repack for the browser model
```

Run one process per thickness. A crashed run resumes from its `.partial.npz`.

**Lunar ground.** `spacerad.moon` uses the same files for flat regolith instead of a shell. One slab
geometry (`spacerad/g4/slab.py`) scores the upward field at the surface and the whole field at nine
depths. `scripts/build_regolith_matrices.py` runs it in parts, one process each, and merges them.
`scripts/build_moon_data.py` packs the result.

## Dose from the fold

`shielding.dose(res, 'water' | 'Si')` adds two parts, reported separately:

- **Charged particles:** a point dose, the fluence times the stopping power. Protons use Geant4
  stopping powers; nuclei use the proton value times the Barkas effective charge squared; e± use
  the ICRU 37 collision stopping power. The ICRP 60 quality factor Q(L) is applied with the LET
  in water.
- **Neutrons and photons (water only):** the mean dose and dose equivalent in a water sphere of
  radius 15 cm per unit fluence, from Geant4 (`scripts/build_neutral_dose.py`). This includes
  capture γ rays and recoils. For silicon the neutral part is left out.

These are two different target definitions: a point for charged particles, a body-sized sphere for
neutral ones. The point dose leaves out the fragments that protons make inside a body, but it does
count the fragments that leave the wall, and the two are of one size: per unit fluence of 0.6 to
1 GeV protons, the dose equivalent above the absorbed dose is about 440 pSv cm² in the fold behind
30 g/cm² of aluminum (hydrogen 120, helium 315, heavier recoils none) and about 330 for nuclear
secondaries in a water sphere of 15 cm radius (hydrogen 20, helium 200, heavier 115), scored on
2026-12-11 with a variant of `build_neutral_dose.py` that follows each track's ancestry. So the
model's mean quality factor on the ISS, below the measured ones, is not explained by missing
fragments (see the validation results).

## Cross-check: fold against a direct run

Mars distance (1.52 AU), φ = 480 MV, quiet Sun, 10 g/cm² of aluminum:

| Method | Water dose |
| --- | --- |
| Matrix fold: charged point dose + neutral sphere dose | 0.45 mGy/day |
| Direct run, mean over a water sphere of radius 10 cm (2×10⁵ primaries) | 0.38 ± 0.02 mGy/day |
| Direct run, sphere of radius 2 cm (noisy) | 0.58 ± 0.22 mGy/day |

The body-sized sphere shields its own interior, so its mean dose sits below the point dose, as
expected. The first row is reproduced by the shipped matrices. The two direct-run rows were
recorded when the matrices were built and need a Geant4 installation to repeat:
`python -m spacerad.g4 run --ip 1.52 --phi 480 --thickness 10 --n 200000`.

## Limits

- Incidence is isotropic on a sphere. Real spacecraft have shielding distributions; for those,
  weight several thicknesses, or use a direct run with GDML. The Sun is a beam, not isotropic.
- QBBC is a reference physics list suited to space applications. Hadronic yields still carry model
  uncertainty of roughly 10 to 30 %, more for light fragments.
- Known quirks of geant4_pybind 0.1.3:
  - G4EmCalculator crashes for e± above about 1 GeV and returns corrupted ion values after earlier
    queries. Hence the effective-charge approach for nuclei.
  - Geant4 teardown crashes at interpreter exit, so the Geant4 scripts end with `os._exit(0)`
    after writing their output.

## Reusable checklist for new matrices

- [ ] One process per thickness; the run finished and removed its `.partial.npz`.
- [ ] `build_shield_data.py` was rerun and its output committed with the new `.npz` files.
- [ ] `python -m pytest tests/test_shielding.py` passes (thickness list, energy conservation,
      monotonic trends, MSL/RAD agreement).
- [ ] `validation/run_validation.py` was rerun and the shielding tables reviewed.
- [ ] The parity fixture was regenerated so the browser model is tested against the new matrices.
- [ ] Geant4 version, physics list and production cut are recorded in the `.npz` metadata.

## Single-event replays

Each of the eight histories in `site/static/events` follows one primary and its descendants.
We selected examples with visible collisions, including fragmentation and an air shower
that reaches sea level. The wall is a teaching model of an aluminum spacecraft panel. The Station has
layers, equipment and shielding along different lines of sight. No single event estimates
the frequency of a collision, a particle spectrum or a crew dose.

From `engine/`, with the data environment above and `geant4_pybind==0.1.3` (Geant4 11.4.1),
run each scene in a fresh process.

```sh
for scene in wall atmosphere; do
    for particle in Fe56 proton alpha gamma; do
        python scripts/build_cascade_events.py "$scene" --projectile "$particle"
    done
done
python -m pytest -q tests/test_cascade_events.py
```

Use `--out DIR` for a scratch replay. Compare generated files when updating the simulation.
The physics list is [FTFP_BERT](https://geant4.web.cern.ch/documentation/pipelines/master/plg_html/PhysicsListGuide/reference_PL/FTFP_BERT.html).
The two direct runs use vertical incidence and zero applied field. Seeds reproduce the
events locally with the same binary and data. Physics and random sampling may change
across Geant4 releases.

Omit `--projectile` to replay the two original examples used for the films. They keep
their original filenames and track IDs. Each target has its own fixed total kinetic
energy. For example, 56 GeV corresponds to 1 GeV per nucleon for iron-56 and 14 GeV
per nucleon for helium-4. The gamma ray carries the full energy in a single photon.

| Original example | Aluminum wall | Atmosphere |
| --- | --- | --- |
| Seed | 457 | 452 |
| Primary kinetic energy | Iron-56, 56 GeV total (1 GeV per nucleon) | Proton, 80 GeV |
| Source | 30 cm above the midplane | 39,999.99 m above sea level |
| Geometry | 1.3 m square aluminum slab, 2 cm thick, vacuum above, 69 cm of air below | 80 km wide, 40 km tall, 80 horizontal layers of dry air |
| Geant4 production range cut | 0.1 mm | 10 m, with a 1 MeV floor on the range-to-energy conversion |
| First primary inelastic collision | 1.155 ns, 3.41 mm below the midplane | 47.953 µs, 25.625 km altitude |
| Playback window | 0 to 4 ns | 0 to 137 µs |
| Display filter | At least 1 mm net displacement | At least 15 MeV kinetic energy at birth, neutrinos omitted |
| Recorded paths in the display | 332 of 2,592 | 1,641 of 50,540 |
| Maximum interpolation error at saved simulation steps, before rounding | 10 µm | 20 cm |

Additional examples use the same geometry, physics, time window and cuts as the original
event for each target. The collision column gives the first nuclear inelastic interaction
or the gamma ray's conversion to an electron-positron pair.

| File | Seed | Collision | Displayed / simulated tracks |
| --- | --- | --- | --- |
| `wall-proton.json` | 558 | 0.993 ns | 49 / 335 |
| `wall-alpha.json` | 482 | 0.999 ns | 172 / 733 |
| `wall-gamma.json` | 502 | 0.968 ns | 11 / 30 |
| `atmosphere-Fe56.json` | 473 | 54.919 µs | 525 / 17,595 |
| `atmosphere-alpha.json` | 474 | 68.121 µs | 1,113 / 33,965 |
| `atmosphere-gamma.json` | 475 | 45.674 µs | 2,194 / 67,299 |

Air density follows the lower-atmosphere lapse rates and hydrostatic equations in the
[U.S. Standard Atmosphere, 1976](https://ntrs.nasa.gov/citations/19770009539). Each
500 m layer uses its midpoint temperature, pressure and density. The model treats
geopotential height as vertical distance in a flat column and stops at sea level.
The default neutron time cut would expire before the first atmospheric collision.
The air run raises it to 200 µs. Production cuts affect the generation of secondaries.
Display filters apply after transport, with ancestors kept even if they fail the filter.
Counts refer to tracks for which the Geant4 stepping action ran, including late tracks
outside the playback window.

### Event schema 1

- Positions are in meters, with positive Y up. The wall midplane or sea level is Y = 0.
  `bounds` encloses the recorded positions, not the world volume.
- All clocks use nanoseconds since launch. `impactNs`, `impact` and `impactProcess`
  identify the primary's first inelastic collision or pair conversion. Charged projectiles
  can knock electrons loose before the marked collision.
- `tracks` are sorted by Geant4 track ID. IDs are sparse and do not indicate birth order.
  Track 1 has parent 0. Other tracks refer to their nearest displayed ancestor by ID.
  A resonance can decay at its birth vertex with zero elapsed simulation time. Such
  intermediates appear in the child's optional `via` list, closest parent first, so
  the viewer can recover the lineage without drawing a fictitious track. `species` and
  `process` are the Geant4 particle and creator process names. `energyMeV` is initial
  kinetic energy for the whole particle.
- Each point holds `[tNs, x, y, z]`. Interpolate in time between adjacent samples and
  hide the particle outside its track interval. Keep times in double precision because
  some neutral pions live for tiny fractions of a nanosecond. The exporter preserves
  daughter birth sites on the parent's path. A delayed product can appear after its
  parent stopped. The last sample may be a world crossing or a time-window cut.
- Straight segments interpolate condensed transport steps. The display omits microscopic
  interactions and should not be used to measure velocity, energy loss or interaction rates.

### Secondary birth clocks for the two film events

Run these from `engine/` in the Geant4 environment to regenerate both the default
replay files and their separate time series.

```sh
python scripts/build_cascade_events.py atmosphere --tallies ../site/static/tallies
python scripts/build_cascade_events.py wall --tallies ../site/static/tallies
```

The stepping action reads the secondaries created in each simulation step. Before
writing a tally it checks every birth time and species, including multiplicities,
against the first step of every nonprimary track. Both runs agree exactly. These
are particles Geant4 creates explicitly under the production cuts. Continuous
energy losses do not generate an entry for every ionized atom.

| Quantity | Iron in aluminum | Proton in air |
| --- | --- | --- |
| Initial speed as a fraction of light speed | 0.87621946 | 0.99993281 |
| Target nucleus at primary inelastic vertex | Aluminum-27 | Nitrogen-14 |
| Immediate products of that interaction | 38 | 20 |
| All secondary births by 4 ns or 137 µs | 2,447 | 48,678 |
| Displayed secondaries within that time | 331 | 1,640 |
| Secondary births over the complete run | 2,591 | 50,539 |

The table excludes the incoming particle from all counts. A birth is counted even
if the particle later decays, stops, or never leaves the material. At the wall,
354 secondaries are already born before the iron's nuclear collision. Only 49
tracks cross the lower face by 4 ns. Neither value is a dose.

The binding does not expose the target isotope directly. At the first inelastic
vertex, the primary ends. Sum the charge and baryon number of that process's
immediate products and subtract the incoming projectile. For the air run,
the products total 8 elementary charges and 15 baryons. Subtracting the proton
leaves 7 and 14. For the wall, subtracting 26 and 56 from 39 and 83 leaves 13
and 27. The launch speed recorded at the first step is checked against the
relativistic kinetic energy relation and the initial segment in the replay.

The tally file shares the replay filename and identifies the exact event by
`eventSha256`. Each element of `timesNs` is one birth inside the replay window.
Count entries less than or equal to the clock for a cumulative total. The
parallel `familyIndices` array indexes `families` from zero. Each family gives
its complete, in-window and displayed counts as `total`, `window` and `displayed`.
Later births are included only in complete totals.

## Conditional nuclear reactions for the lab

From `engine/`, with the Geant4 data environment loaded, regenerate the six
ensembles with one command.

```sh
python -B scripts/build_reactions.py
```

The output is `site/static/reactions.json`. To check reproducibility, repeat
the command with `--out /tmp/reactions-repeat.json` and use `cmp` against the
committed copy. The shipped run used Geant4 11.4.1, geant4_pybind 0.1.3 and
a separate serial process for each seed. Different Geant4 versions, data
libraries or random engines can change the events.

### What is sampled

The question is conditional. **Given an inelastic reaction of this ion with
aluminum at this energy, what products does Geant4 emit at the vertex?**
Each primary starts in bulk `G4_Al` along +X. A box extending 30 m forward and
1 m on either side of each transverse axis provides ample path for a reaction.
The target is a stationary aluminum-27 nucleus with the mass from Geant4's ion
table. Its charge and baryon number are checked against the recorded products.

The process list starts from [FTFP_BERT](https://geant4.web.cern.ch/documentation/dev/plg_html/PhysicsListGuide/reference_PL/FTFP_BERT.html#inelastic-models).
For these low-energy-per-nucleon ion collisions the guide specifies the Binary
Light Ion Cascade. The generator uses a 0.1 mm default range cut and activates
only transportation and the projectile's inelastic process, `ionInelastic` for
iron and carbon or `alphaInelastic` for helium. This removes energy loss and
elastic deflections before the vertex. Each primary must undergo that inelastic
process on its first step at the requested energy and direction. A failure stops
the build. No primary is silently discarded or replaced.

The stepping action records the direct output tracks before the stacking action
stops them. Their momenta include the consequences of the internal nuclear
model and de-excitation. There is no subsequent transport, decay or interaction
of those tracks. A neutral pion counts once, even if it would later decay into
two photons. If Geant4 continues the original track the code includes its
post-step state once. All 768 shipped reactions terminated the original track.

The original file omits the impact parameter. We join the offsets recorded by
the [instrumented rerun](#impact-parameter-sampling) after matching all 768 full
events. The geometry seed and the wall replay remain independent. No wall
thickness, interaction probability, dose or secondary flux can be inferred
from the fraction of sampled primaries that reacted.

### Populations and retained examples

Each run contains 128 reactions. All 128 in generation order (IDs 0–127)
are stored in full. The histograms summarize the same records. No product
count, angle, residual or other event property enters the selection.

| Ion | GeV/n | Seed | Mean products | Mean free neutrons |
| --- | ---: | ---: | ---: | ---: |
| Iron-56 | 1 | 15831 | 30.10 | 10.14 |
| Carbon-12 | 1 | 15832 | 16.69 | 4.84 |
| Helium-4 | 1 | 15833 | 13.76 | 4.18 |
| Iron-56 | 0.2 | 15834 | 23.56 | 8.46 |
| Carbon-12 | 0.2 | 15835 | 13.35 | 4.12 |
| Helium-4 | 0.2 | 15836 | 11.28 | 3.40 |

The schema-1 `runs` array contains one `summary` per run. Each histogram maps
a per-event count to the number of events with that count. `multiplicity`
includes every direct product. `protons` and `neutrons` count free particles,
`photons` counts gamma tracks, and `fragments` counts all nuclei with baryon
number at least two, including deuterons and alpha particles. The categories
do not exhaust the total because mesons and other particles can be present.
These are finite Monte Carlo samples, with no estimate of model uncertainty.

### Conservation checks

Each event carries `incoming`, `target` and `products` in the initial target
rest frame. `massMeV` is rest energy, `kineticMeV` applies to the whole particle,
and `pMeV` is [px, py, pz] in MeV/c. The exporter uses the dynamic mass of each
track, including excitation where present. It checks the mass shell and sums
integer particle charge and baryon number. Electric charge includes charged
mesons. A charge or baryon mismatch fails generation.

For each conserved quantity, `residual` gives incoming plus target minus the
sum over products. Energy sums include rest energy. The energy check also
subtracts `depositMeV`, the local deposit from that step. A deposit carries
no recorded momentum vector. The generator leaves all output four-vectors
unchanged. The run's `audit` gives the largest absolute energy residual and
largest momentum residual magnitude among **all** reactions. Across these
six runs, both integer balances were exact. The largest energy discrepancy
was 0.121 MeV and the largest momentum discrepancy was 0.0947 MeV/c.

## Impact parameter sampling

Use the same environment as the gallery. We generated this dataset on macOS
arm64 with Python 3.12, geant4_pybind 0.1.3, Apple Clang and CMake. The observer
uses the C++ symbols exported by that wheel. The bundle build is platform specific.
From the engine directory with the Geant4 data environment loaded, use an
unmodified [Geant4 v11.4.1 source tree](https://github.com/Geant4/geant4/releases/tag/v11.4.1).

```sh
work="$HOME/Build/radiation.space/impact"
mkdir -p "$work"
curl -fLsS https://codeload.github.com/Geant4/geant4/tar.gz/refs/tags/v11.4.1 -o "$work/g4.tar.gz"
tar -xzf "$work/g4.tar.gz" -C "$work"
cmake -G "Unix Makefiles" -S "$work/geant4-11.4.1" -B "$work/build" -DGEANT4_USE_SYSTEM_EXPAT=OFF -DGEANT4_BUILD_MULTITHREADED=ON
python -B scripts/impact/instrument.py "$work/geant4-11.4.1" "$work/build" "$work/observer.so"
python -B scripts/impact/build.py "$work/observer.so" "$work/records" --jobs 3
```

CMake prepares headers and include paths. We compile a second, separately
named version of G4BinaryLightIonReaction. The observer script verifies the
upstream source hash and each insertion point. It replaces the binary cascade
entry in the active inelastic process for one serial worker. The installed
wheel and external source tree stay unchanged. Only the extra observer model
is compiled. No Geant4 source or binary is included in the web bundle.

For each call to ApplyYourself we clear the previous candidate. Interact resamples
both nuclei and their transverse offset after an empty cascade. After a nonempty
result we copy aX and aY in fm and the attempt number. Only the final successful
model call with a terminated primary and the same number of secondaries as the
step qualifies. We consume that record once. Every event must pass these checks.
The observer makes no additional random draws. We compare every original field
of the first 128 reactions per seed with the uninstrumented gallery.

The same seeds generate 16,384 accepted reactions per beam, including the gallery.
We retain the complete worker files in the local build directory. Use `--reuse`
to repeat the validation and aggregation there. The two portable files under
`site/static/` are sufficient to reproduce all six distributions for all beams.

- `impact-events.csv` contains run key, one-based event number, sampled b in fm,
  attempt number within the last model call, zero-based bin and six product counts
  or mass numbers. The largest value refers to baryon number of the largest
  individual product, including a possible free nucleon.
- `impact.json` includes source, gallery and CSV hashes, offset magnitudes for
  each replay, run audits, overflow counts and frequency arrays indexed by the
  product count or mass number. For a bin with n entries, divide every frequency
  by n to recover its conditional distribution.

The bin is floor(10b / R), where R is the sum of nominal radii in fm using
1.2 times the cube root of the mass number. We keep bins 0 through 14 for the
plot and count the remainder separately. An event beyond the illustrative
surface can still interact in the cascade. Each distribution describes accepted
inelastic reactions only. The attempt number is internal model bookkeeping.
It cannot be used to infer an incident flux, efficiency or reaction cross section.

## Silicon slab

The [silicon lab](../site/wiki/silicon.md) uses a separate, monoenergetic
photon experiment. From the repository root with the Geant4 environment
loaded, regenerate the first interactions, energy deposits and model predictions.

```sh
python -B engine/scripts/build_silicon.py --out site/static/silicon-slab.json
node --test apps/silicon/test/*.test.js
```

For the independent 10 keV check, run the single energy with a separate
seed. The original control file predates the addition of the model field.

```sh
python -B -c 'import sys; sys.path.insert(0,"engine/scripts"); import build_silicon as s; s.ENERGIES=(10,); s.main()' --count 1000000 --seed 39901 --out site/static/silicon-check.json
```

The default seeds and count define the published sample. Check the numbers
in the methods page when updating it. The browser reads the same records
in its hosted and offline builds. Retain the JSON sidecar with each shot.

```sh
node tools/build-site.mjs
node tools/render-collisions.mjs beam deposits pulse damage power
```
