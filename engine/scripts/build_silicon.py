"""Transport normal-incidence photons through 300 μm of silicon.

    source ~/Build/g4data/g4env.sh
    ~/Build/radiation.space/venv/bin/python -B engine/scripts/build_silicon.py

Each event starts with one photon. Zero deposit includes uncollided photons and
scatters leaving no energy. Full deposit means no energy escaped. The partial
spectrum excludes both. Key i counts deposits in [i, i+1) times binWidthKeV.
Escape categories refer to interacting photons only, including energy leaving
in any descendant. The mean includes all primaries. There is no readout model.
The standard error covers binomial sampling of the interaction probability.
The model prediction uses the sum of the Geant4 macroscopic cross sections
in cm⁻¹ for the same beam energy and material via GetCrossSectionPerVolume.
"""
import argparse
from collections import Counter
from importlib.metadata import version
import json
import math
import os
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from spacerad.g4.shell import _import_g4

ENERGIES = (10, 20, 50, 100, 200, 500, 1000)
THICKNESS_UM = 300
WIDTH_MM = 100
CUT_UM = 0.1
FLOOR_EV = 100
BIN_KEV = 0.1
PROCESSES = {"Rayl": "rayleigh", "compt": "compton", "phot": "photoelectric"}
OUTPUT = Path.home() / "Build/radiation.space/silicon/slab.json"


def prediction(g, calculator, gamma, silicon, energy):
    by_process = {
        label: calculator.GetCrossSectionPerVolume(energy*g.keV, gamma, name, silicon)*g.cm
        for name, label in PROCESSES.items()
    }
    if not all(math.isfinite(mu) and mu > 0 for mu in by_process.values()):
        raise ValueError(f"Invalid photon cross sections at {energy} keV: {by_process}")
    mu = sum(by_process.values())
    density = silicon.GetDensity() / (g.g/g.cm3)
    return dict(byProcessPerCm=by_process, muPerCm=mu, muMassCm2PerG=mu/density,
                probability=-math.expm1(-mu*THICKNESS_UM*g.um/g.cm))


class Tally:
    def __init__(self, energy, seed):
        self.energy = energy
        self.seed = seed
        self.first = dict.fromkeys(["none", *PROCESSES.values()], 0)
        self.deposit = dict(zero=0, partial=0, full=0)
        self.escape = dict(photonOnly=0, electronOnly=0, both=0, neither=0)
        self.spectrum = Counter()
        self.sum_keV = self.max_error = 0.0

    def score(self, first, deposited, photon, electron):
        error = abs(self.energy - deposited - photon - electron)
        self.max_error = max(self.max_error, error)
        if not math.isfinite(error) or error > 1e-6 or min(deposited, photon, electron) < 0:
            raise ValueError(f"Bad energy balance (keV): {self.energy}, {deposited}, {photon}, {electron}")
        self.first[first] += 1
        if first == "none":
            if deposited or electron:
                raise ValueError("Uncollided photon lost energy")
        elif photon and electron:
            self.escape["both"] += 1
        elif photon:
            self.escape["photonOnly"] += 1
        elif electron:
            self.escape["electronOnly"] += 1
        else:
            self.escape["neither"] += 1
        self.sum_keV += deposited
        if not deposited:
            self.deposit["zero"] += 1
        elif not photon and not electron:
            self.deposit["full"] += 1
        else:
            self.deposit["partial"] += 1
            self.spectrum[math.floor(deposited / BIN_KEV)] += 1

    def result(self, count):
        interactions = count - self.first["none"]
        if (sum(self.first.values()) != count or sum(self.deposit.values()) != count
                or sum(self.escape.values()) != interactions
                or self.escape["neither"] != self.deposit["full"]
                or sum(self.spectrum.values()) != self.deposit["partial"]):
            raise ValueError("Inconsistent event counts")
        p = interactions / count
        return dict(energyKeV=self.energy, seed=self.seed, primaries=count, first=self.first,
                    interactions=interactions, probability=p, standardError=math.sqrt(p*(1-p)/count),
                    deposit=dict(**self.deposit, meanKeV=self.sum_keV/count, binWidthKeV=BIN_KEV,
                                 partialHistogram=dict(sorted(self.spectrum.items()))),
                    escape=self.escape, audit=dict(maxEnergyResidualKeV=self.max_error))


def simulate(seed, count):
    g = _import_g4()

    class Geometry(g.G4VUserDetectorConstruction):
        def Construct(self):
            nist = g.G4NistManager.Instance()
            vacuum = nist.FindOrBuildMaterial("G4_Galactic")
            self.si = nist.FindOrBuildMaterial("G4_Si")
            self.world_box = g.G4Box("World", g.m, g.m, g.m)
            self.world_lv = g.G4LogicalVolume(self.world_box, vacuum, "World")
            self.world = g.G4PVPlacement(None, g.G4ThreeVector(), self.world_lv, "World", None, False, 0)
            half = WIDTH_MM * g.mm / 2
            self.box = g.G4Box("Si", half, half, THICKNESS_UM*g.um/2)
            self.slab = g.G4LogicalVolume(self.box, self.si, "Si")
            self.volume = g.G4PVPlacement(None, g.G4ThreeVector(), self.slab, "Si", self.world_lv, False, 0)
            return self.world

        def ConstructSDandField(self):
            self.detector = Detector("Si")
            g.G4SDManager.GetSDMpointer().AddNewDetector(self.detector)
            self.SetSensitiveDetector(self.slab, self.detector)

    class Source(g.G4VUserPrimaryGeneratorAction):
        def GeneratePrimaries(self, event):
            self.gun.GeneratePrimaryVertex(event)

    class Detector(g.G4VSensitiveDetector):
        def ProcessHits(self, step, history):
            post = step.GetPostStepPoint()
            event = actions.event
            event.deposit += step.GetTotalEnergyDeposit()
            if post.GetStepStatus() == g.fGeomBoundary:
                # The slab is convex and the exterior is vacuum with no fields.
                # Each track can leave only once, through any of the six faces.
                species = step.GetTrack().GetDefinition().GetParticleName()
                event.outgoing[species] += post.GetKineticEnergy()
            elif event.first == "none" and step.GetTrack().GetTrackID() == 1:
                event.first = PROCESSES[post.GetProcessDefinedStep().GetProcessName()]
            return True

    class Event(g.G4UserEventAction):
        def BeginOfEventAction(self, event):
            self.first = "none"
            self.deposit = 0.0
            self.outgoing = {"gamma": 0.0, "e-": 0.0}

        def EndOfEventAction(self, event):
            tally.score(self.first, self.deposit/g.keV, self.outgoing["gamma"]/g.keV,
                        self.outgoing["e-"]/g.keV)

    class Actions(g.G4VUserActionInitialization):
        def Build(self):
            self.source, self.event = Source(), Event()
            self.SetUserAction(self.source)
            self.SetUserAction(self.event)

    manager = g.G4RunManagerFactory.CreateRunManager(g.G4RunManagerType.Serial)
    geometry, physics, actions = Geometry(), g.G4VModularPhysicsList(), Actions()
    em = g.G4EmLivermorePhysics()
    physics.RegisterPhysics(em)
    physics.SetDefaultCutValue(CUT_UM*g.um)
    params = g.G4EmParameters.Instance()
    params.SetGeneralProcessActive(False)  # distinguish the individual gamma processes
    params.SetFluo(True)
    params.SetAuger(True)
    params.SetDeexcitationIgnoreCut(True)
    cuts = g.G4ProductionCutsTable.GetProductionCutsTable()
    cuts.SetEnergyRange(FLOOR_EV*g.eV, cuts.GetHighEdgeEnergy())
    for init in (geometry, physics, actions):
        manager.SetUserInitialization(init)
    ui = g.G4UImanager.GetUIpointer()
    for group in ("control", "run", "event", "tracking", "process", "process/em"):
        ui.ApplyCommand(f"/{group}/verbose 0")
    manager.Initialize()
    gun = actions.source.gun = g.G4ParticleGun(1)
    gamma = g.G4ParticleTable.GetParticleTable().FindParticle("gamma")
    gun.SetParticleDefinition(gamma)
    gun.SetParticlePosition(g.G4ThreeVector(0, 0, -g.mm))
    gun.SetParticleMomentumDirection(g.G4ThreeVector(0, 0, 1))
    runs = []
    for energy in ENERGIES:
        tally = Tally(energy, seed + len(runs))
        g.G4Random.setTheSeed(tally.seed)
        gun.SetParticleEnergy(energy*g.keV)
        manager.BeamOn(count)
        runs.append(tally.result(count))
        print(energy, "keV", tally.first, tally.deposit, flush=True)
    # Query the process tables after all events so the lookup cannot affect transport.
    calculator = g.G4EmCalculator()
    for run in runs:
        run["model"] = prediction(g, calculator, gamma, geometry.si, run["energyKeV"])
    provenance = dict(engine=g.G4Version, binding=version("geant4_pybind"),
                      emData=Path(os.environ["G4LEDATA"]).name, physics="G4EmLivermorePhysics",
                      material="G4_Si", densityGPerCm3=geometry.si.GetDensity()/(g.g/g.cm3),
                      thicknessUm=THICKNESS_UM, widthMm=WIDTH_MM, incidence="normal, centered",
                      rangeCutUm=CUT_UM, cutFloorEV=cuts.GetLowEdgeEnergy()/g.eV, fluo=params.Fluo(),
                      auger=params.Auger(), deexcitationIgnoreCut=params.DeexcitationIgnoreCut())
    return dict(schema=1, provenance=provenance, runs=runs)


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--count", type=int, default=100000, help="incident photons per energy")
    parser.add_argument("--seed", type=int, default=25101, help="first seed, incremented per energy")
    parser.add_argument("--out", type=Path, default=OUTPUT)
    args = parser.parse_args()
    if not 1 <= args.count < 2**31 or not 1 <= args.seed <= 2**31-len(ENERGIES):
        parser.error("Count and all seven seeds must be positive signed 32-bit integers")
    if not os.environ.get("G4LEDATA") or not Path(os.environ["G4LEDATA"]).is_dir():
        parser.error("Missing Geant4 low-energy data. Source g4env.sh before running this script.")
    result = simulate(args.seed, args.count)
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(result, separators=(",", ":"), allow_nan=False)+"\n")
    print(args.out, flush=True)
    os._exit(0)  # geant4_pybind 0.1.3 crashes in global destruction


if __name__ == "__main__":
    main()
