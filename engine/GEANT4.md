# Geant4 in spacerad: shielding and dose

> Status: draft · Updated 2026-11-15 · Applies to: engine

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
| Matrix fold: charged point dose + neutral sphere dose | 0.47 mGy/day |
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
