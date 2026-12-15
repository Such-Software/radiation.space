"""Unrestricted electronic stopping power of individual ions in liquid water.

    source ~/Build/g4data/g4env.sh
    ~/Build/radiation.space/venv/bin/python -B engine/scripts/build_stopping.py

Match kinetic energy per nucleon, so the speeds are nearly equal. Each value
is the mean loss of the whole projectile to excitation and ionization in
keV/µm at that energy. It includes energy carried away by secondary electrons.
It excludes nuclear stopping, reactions and radiative losses. This is a model
evaluation at a point, with no sampled tracks, dose or event counts.

Use the ionization process explicitly. ComputeElectronicDEDX sums other loss
processes as well. GetDEDX uses restricted transport tables. ComputeDEDX with
the default cut (DBL_MAX) includes all electron transfers and handles effective
charge internally. See G4EmCalculator.cc and the Geant4 11.4 fixes to ion dE/dx.
"""
import argparse
from importlib.metadata import version
import json
import math
import os
from pathlib import Path
import subprocess
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from spacerad.g4.shell import _import_g4

OUTPUT = Path.home() / "Build/radiation.space/stopping/water.json"
ENERGIES = (10, 20, 50, 100, 200, 500, 1000)
IONS = {  # atomic number, mass number, ionization process
    "proton": (1, 1, "hIoni"),
    "alpha": (2, 4, "ionIoni"),
    "iron": (26, 56, "ionIoni"),
}

# Published primary-beam LET values in keV/µm, used only as independent
# scale checks. Differences include rounding and model choices.
REFERENCES = {
    "https://doi.org/10.1371/journal.pbio.3000669.t003": {
        "proton": {20: 2.59, 100: 0.73, 1000: 0.22},
        "alpha": {20: 10.34, 100: 2.90, 1000: 0.88},
    },
    "https://three.jsc.nasa.gov/articles/NSRLatBNL.pdf#page=5": {"iron": {100: 494}},
    "https://www.bnl.gov/nsrl/userguide/beam-ion-species-and-energies.php": {"iron": {1000: 147}},
}


def query(name, energy):
    g = _import_g4()
    if g.G4VERSION_NUMBER < 1140:
        raise RuntimeError("Geant4 11.4 or newer is required for corrected ion dE/dx")

    class Geometry(g.G4VUserDetectorConstruction):
        def Construct(self):
            self.water = g.G4NistManager.Instance().FindOrBuildMaterial("G4_WATER")
            self.box = g.G4Box("World", g.m, g.m, g.m)
            self.volume = g.G4LogicalVolume(self.box, self.water, "World")
            self.world = g.G4PVPlacement(None, g.G4ThreeVector(), self.volume, "World", None, False, 0)
            return self.world

    manager = g.G4RunManagerFactory.CreateRunManager(g.G4RunManagerType.Serial)
    geometry, physics = Geometry(), g.G4VModularPhysicsList()
    em = g.G4EmStandardPhysics_option4()
    physics.RegisterPhysics(em)
    manager.SetUserInitialization(geometry)
    manager.SetUserInitialization(physics)
    ui = g.G4UImanager.GetUIpointer()
    for group in ("control", "run", "event", "tracking", "process", "process/em"):
        ui.ApplyCommand(f"/{group}/verbose 0")
    manager.Initialize()
    manager.BeamOn(0)  # build tables only

    z, a, process = IONS[name]
    if name == "iron":
        ion = g.G4IonTable.GetIonTable().GetIon(z, a, 0.0)
    else:
        ion = g.G4ParticleTable.GetParticleTable().FindParticle(name)
    if not ion or (ion.GetAtomicNumber(), ion.GetAtomicMass()) != (z, a):
        raise ValueError(f"Geant4 did not return {name} with Z={z}, A={a}")
    water = geometry.water
    stopping = g.G4EmCalculator().ComputeDEDX(energy*a*g.MeV, ion, process, water) / (g.keV/g.um)
    if not math.isfinite(stopping) or stopping <= 0:
        raise ValueError(f"Invalid {name} stopping power at {energy} MeV/n: {stopping}")
    provenance = dict(engine=g.G4Version, binding=version("geant4_pybind"),
                      emData=Path(os.environ["G4LEDATA"]).name, physics=type(em).__name__,
                      icru90=g.G4EmParameters.Instance().UseICRU90Data(),
                      material=water.GetName(), densityGPerCm3=water.GetDensity()/(g.g/g.cm3),
                      meanExcitationEV=water.GetIonisation().GetMeanExcitationEnergy()/g.eV,
                      method="G4EmCalculator.ComputeDEDX", cut="unrestricted", units="keV/µm")
    return provenance, stopping


def check(rows):
    for before, after in zip(rows, rows[1:]):
        if any(before[name] <= after[name] for name in IONS):
            raise ValueError(f"Unexpected stopping trend on this energy grid: {before}, {after}")
    by_energy = {row["energyMeVPerNucleon"]: row for row in rows}
    comparisons = []
    for source, species in REFERENCES.items():
        for name, points in species.items():
            for energy, reference in points.items():
                relative = by_energy[energy][name]/reference - 1
                if abs(relative) > 0.10:  # regression guard, not a precision estimate
                    raise ValueError(f"{name} at {energy} MeV/n differs by {relative:+.1%} from {source}")
                comparisons.append(dict(species=name, energyMeVPerNucleon=energy, source=source,
                                        referenceKeVPerUm=reference, relativeDifference=relative))
    return dict(beamLET=comparisons)


def build():
    # The binding can return corrupt ion values after earlier calculator
    # queries (engine/GEANT4.md). Start with fresh Geant4 state at every point.
    provenance, rows = None, []
    for energy in ENERGIES:
        row = dict(energyMeVPerNucleon=energy)
        for name in IONS:
            cmd = [sys.executable, "-B", __file__, "--point", name, str(energy)]
            output = subprocess.check_output(cmd, text=True)
            info, row[name] = json.loads(output.splitlines()[-1])  # follows Geant4 banner
            if provenance is not None and info != provenance:
                raise ValueError(f"Inconsistent Geant4 configuration for {name} at {energy} MeV/n")
            provenance = info
        rows.append(row)
        print(row, flush=True)
    provenance["ions"] = {name: dict(Z=z, A=a, process=proc) for name, (z, a, proc) in IONS.items()}
    return dict(schema=1, provenance=provenance, rows=rows, checks=check(rows))


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--out", type=Path, default=OUTPUT)
    parser.add_argument("--point", nargs=2, help=argparse.SUPPRESS)
    args = parser.parse_args()
    if not os.environ.get("G4LEDATA") or not Path(os.environ["G4LEDATA"]).is_dir():
        parser.error("Missing Geant4 low-energy data. Source g4env.sh before running this script.")
    if args.point:
        name, energy = args.point
        print(json.dumps(query(name, int(energy)), allow_nan=False), flush=True)
        os._exit(0)  # geant4_pybind 0.1.3 crashes in global destruction
    result = build()
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(result, separators=(",", ":"), allow_nan=False) + "\n")
    print(args.out)


if __name__ == "__main__":
    main()
