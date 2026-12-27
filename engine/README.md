# spacerad: the Python reference engine

> Status: draft · Updated 2026-11-22 · Applies to: engine

`spacerad` estimates the particle and photon flux in space, binned by energy, from low Earth orbit
to interplanetary space (0.3 to about 30 AU), outside or inside a spacecraft wall. Every number
traces to a paper, a standard or a dataset; each module docstring names its sources.

In this repository the engine has three jobs:

- **Reference.** The browser model is tested against it (`scripts/build_parity_fixture.py`).
- **Precompute.** It evaluates what a browser cannot: AP8/AE8 and IGRF through IRBEM, and the
  Geant4 shielding matrices. The results are the tables in `../data/`.
- **Validation.** `validation/` compares the models with published measurements.

It is a tool for estimates. It is not a design tool for missions or a source of medical advice.

## What it covers

| Population | Species | Component name |
| --- | --- | --- |
| Galactic cosmic rays | e⁻, H to Ni | `gcr` |
| Anomalous cosmic rays | He, N, O, Ne, Mg, Si, S, Ar | `acr` |
| Jovian electrons | e⁻ | `jovian` |
| Solar energetic particles (reference events) | H and heavy ions | `sep` |
| Solar-flare neutrons | n | `solar_n` |
| Trapped belts (AP8/AE8) | H, e⁻ | `trapped` |
| Trapped anomalous cosmic rays | N, O, Ne | `trapped_acr` |
| Atmospheric albedo | n, γ | `albedo` |
| Splash and re-entrant secondaries | H, e⁻, e⁺ | `secondary` |
| Cosmic X-ray and γ-ray background | γ | `cxb` |
| Sun: quiet continuum, flare soft X-rays, hard X-rays, γ-ray lines | γ | `solar`, `flare`, `flare_hxr`, `flare_lines` |
| Solar wind and GEO hot plasma | H, He, e⁻ | `solar_wind`, `geo_plasma` |

Behind a wall (`spacerad.shielding`) the same populations are folded through Geant4 response
matrices for a spherical aluminum shell, which adds the neutrons, photons, electrons, pions, muons
and fragments made in the wall, and gives dose and ICRP 60 dose equivalent. See [GEANT4.md](GEANT4.md).
Inside a habitat (`spacerad.habitat`) the dose is the mean over a distribution of depths, such as
the as-built ISS interior, folded sector by sector as the browser model does.

## Conventions

- **Energy:** kinetic, in MeV for γ, n, e± and protons; MeV per nucleon for nuclei with Z ≥ 2.
- **Flux:** omnidirectional, cm⁻² s⁻¹ MeV⁻¹ (differential) or cm⁻² s⁻¹ per bin. The part of the
  sky hidden by the Earth is removed. Sunlight is the on-axis beam and is zero in eclipse.
- **Earth-orbit runs:** time averages over the sampled orbit, one day by default.
- **Modulation potential φ:** on the scale of Usoskin et al. (2017). The bundled monthly table
  runs from February 1951 to the newest month published when it was last refreshed (see
  `docs/workflows.md`, "Refresh the phi table"); for later dates pass φ yourself. Typical values: 390 MV (2009 minimum),
  480 (typical minimum), 650 (moderate), 900 (typical maximum), 1100 (strong maximum).
- **Field epoch:** SpacePy 0.7 carries IGRF-13, so epochs after 2025.0 are clamped to it.

## Install

Python 3.9 or later and NumPy 2.0 or later.

```
python -m venv .venv && source .venv/bin/activate
pip install numpy scipy matplotlib spacepy pytest
```

SpacePy supplies IRBEM: AP8/AE8, IGRF and SHIELDOSE-2. Without it the engine still runs; the
trapped belts are skipped and say so in the output flags, and L shells come from a tilted dipole.
Everything below runs from this directory without installing the package. To install it, use
`pip install .`, which also provides the `spacerad` command.

## Command line

```
python -m spacerad orbit --perigee 400 --inc 51.6 --phi 600 --kp 2 --dose --out iss
python -m spacerad orbit --geo-lon -75 --phi 900 --solar max --sep sep2003_oct28 --out geo_storm
python -m spacerad orbit --perigee 600 --apogee 39500 --inc 63.4 --argp 270 --phi 600 --out molniya
python -m spacerad point --alt 500 --lat -30 --lon -45 --phi 600 --out saa
python -m spacerad ip --r 1.52 --phi 450 --out mars_cruise
python -m spacerad ip --r 1.0 --phi 450 --shield 10 --shield-dose --out cruise_10gcm2
python -m spacerad ip --r 1.0 --phi 900 --sep sep2003_oct28 --flare X17 --solar-neutrons 2003oct28 --out halloween
python -m spacerad list-events
```

Each run prints its settings, the caveats that apply to this case (lines starting `# FLAG:`) and a
short summary, and writes:

- `<out>_binned.csv`: species, component, energy bin, flux per bin. Set your own bins with
  `--edges 0.1,1,10,100`.
- `<out>_diff.csv`: the differential spectra.
- `<out>.png`: an eight-panel figure (skip it with `--no-plot`).
- `<out>_dose.csv`: SHIELDOSE-2 dose against aluminum depth, with `--dose`.

`python -m spacerad orbit --help` lists every option.

To replace AP8/AE8 with another trapped-belt model, for example AE9/AP9, pass its orbit-averaged
spectra as CSV files with `E_MeV,flux` columns:

```
python -m spacerad orbit --perigee 500 --inc 28.5 --phi 600 --trapped-p-file ap9_p.csv --trapped-e-file ae9_e.csv
```

## Python

```python
from spacerad import Conditions, Orbit, orbit_average, interplanetary, at_point, shielding

cond = Conditions(phi_MV=600, kp=2, trapped_solar='min')
res, series = orbit_average(Orbit.circular(400, 51.6), cond)

res.integral('H', 10)                      # protons above 10 MeV, all components, cm^-2 s^-1
res.integral('H', 10, comp='trapped')      # one component
res.binned([1, 10, 100, 1000], 'Fe')       # flux per bin, MeV/n for nuclei
res.data['n']['albedo']                    # differential flux on the grid res.E
res.flags                                  # the caveats that apply to this run

inside = shielding.fold(res, 5.0)          # spectra behind 5 g/cm^2 of aluminum
shielding.dose(inside, 'water')            # {'mGy_day': ..., 'mSv_day': ..., 'Q': ..., 'by_species': ...}

from spacerad import habitat
habitat.habitat_dose(res, habitat.ISS_INTERIOR)   # inside the ISS: {'mGy_day': ..., 'mSv_day': ..., ...}

from spacerad.dose import dose_depth
dose_depth(res)                            # SHIELDOSE-2, rad(Si)/s against mm of aluminum
```

`interplanetary(r_AU, cond)` and `at_point(alt_km, lat_deg, lon_deg, cond)` return the same
`Result` type. `Conditions` holds every driver (date, φ, Kp, event choices, model options); its
fields are documented in `spacerad/core.py`.

## Precomputed tables

The browser model reads tables that only this engine can produce. Each script states its inputs,
runtime and tool versions in its docstring, writes to its default location, and takes `--out` to
write elsewhere.

| Script | Output | Needs | Runtime |
| --- | --- | --- | --- |
| `scripts/build_orbit_data.py` | `../data/orbit_data.json`: AP8/AE8 orbit averages and L-shell statistics for the reference orbits | SpacePy | about 1 minute |
| `scripts/build_trapped_data.py` | `../data/trapped.json`: belt structure for the 3D tracers | SpacePy | seconds |
| `scripts/build_shield_data.py` | `../data/shield_data.json`: packed shielding matrices, stopping powers, neutral dose coefficients | NumPy | seconds |
| `scripts/build_parity_fixture.py` | `../model/test/fixtures/python_reference.json`: reference values for the browser model's test | SpacePy | seconds |
| `scripts/build_shield_matrices.py` | `spacerad/data/shield/*.npz`: Geant4 response matrices | Geant4 | about 30 minutes per thickness |
| `scripts/build_regolith_matrices.py` | `spacerad/data/shield/Regolith*.npz`: the field above and under lunar ground | Geant4 | about 30 minutes on 8 cores |
| `scripts/build_moon_data.py` | `../data/moon_data.json`: those responses, packed | NumPy | seconds |
| `scripts/build_neutral_dose.py` | `spacerad/data/shield/neutral_dose.npz` | Geant4 | about 10 minutes |
| `scripts/fetch_g4_data.py` | Geant4 data sets and `g4env.sh` | `zstandard` | minutes, 1.2 GB download |

The outputs are generated files. Do not edit them by hand: change the script or the engine, run the
script, and commit the script together with its output.

## Tests and validation

```
PYTHONDONTWRITEBYTECODE=1 python -m pytest          # a few seconds
python validation/run_validation.py                 # under a minute; rewrites validation/
```

The tests in `tests/` assert properties and known answers with tolerances taken from the documented
accuracy of each model: agreement with AMS-02 and GOES, the anchors of the albedo-neutron and
anomalous-cosmic-ray fits, conservation limits of the shielding fold, orbit and ephemeris checks.
Tests that need IRBEM skip with the reason stated when SpacePy is absent. Tests marked `xfail`
record known defects; each carries its explanation.

`validation/run_validation.py` regenerates
[validation/VALIDATION_RESULTS.md](validation/VALIDATION_RESULTS.md) and three figures. The tables
compare the models with AMS-02, GOES, OGO-6, Salyut-6, HELIOS, SAMPEX, MSL/RAD, ISS DOSIS (behind
20 and 30 g/cm² and inside the ISS interior distribution) and SHIELDOSE-2, and say where the
agreement is poor.

## Layout

```
spacerad/              the package: one module per population, core.py assembles them
spacerad/g4/           Geant4 shell transport and direct runs (python -m spacerad.g4)
spacerad/data/         monthly modulation potential; Geant4 response matrices and stopping powers
scripts/               builders for the precomputed tables and the parity fixture
tests/                 pytest suite
validation/            comparison with measurements: script, input table, results, figures
GEANT4.md              the shielding method and how to run Geant4 yourself
```

## Not modeled

Planetary magnetospheres other than Earth's, solar-particle electrons, time-resolved event
profiles, the 1 to 4 MeV/n trapped anomalous cosmic rays, trapped helium, protons from solar-neutron
decay, pion-decay flare γ rays, and the structure of the solar wind (streams, coronal mass
ejections). Real spacecraft geometry needs your own GDML model in `spacerad.g4`.

## Reusable checklist for an engine change

- [ ] The change names its source (paper, standard or dataset) in the module docstring.
- [ ] `python -m pytest` passes; a fixed bug has a test that failed before the fix.
- [ ] `validation/run_validation.py` was rerun and the changed numbers were reviewed.
- [ ] Affected tables in `../data/` and the parity fixture were regenerated, not hand-edited.
- [ ] New caveats are raised as flags on the `Result`, not only in documentation.
- [ ] Units follow the conventions above; exceptions are stated in the docstring.
