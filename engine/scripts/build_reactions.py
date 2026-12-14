"""Conditional first inelastic reactions of monoenergetic ions. See engine/GEANT4.md."""
import argparse
from collections import Counter
from importlib.metadata import version
import json
import math
import os
from pathlib import Path
import subprocess
import sys
import tempfile

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from spacerad.g4.shell import _import_g4

IONS = {"Fe56": (26, 56), "C12": (6, 12), "He4": (2, 4)}
ENERGIES = (1, 0.2)
N = 128
RANGE_CUT_MM = 0.1
OUTPUT = Path(__file__).resolve().parents[2] / "site/static/reactions.json"


def particle(g, definition, state):
    """Use the dynamic mass and actual momentum of this track, not a name lookup."""
    momentum = state.GetMomentum()
    mass = state.GetMass()/g.MeV
    kinetic = state.GetKineticEnergy()/g.MeV
    p = [v/g.MeV for v in (momentum.x, momentum.y, momentum.z)]
    charge = definition.GetPDGCharge()/g.eplus
    if not math.isclose(charge, round(charge)):
        raise ValueError("Nonintegral nuclear or particle charge")
    if not math.isclose(math.hypot(*p, mass), mass+kinetic, abs_tol=1e-7, rel_tol=1e-11):
        raise ValueError("Product momentum does not match recorded mass and energy")
    return dict(species=definition.GetParticleName(), massMeV=mass, kineticMeV=kinetic,
                charge=round(charge), baryon=definition.GetBaryonNumber(), pMeV=p)


def balance(incoming, target, products, deposit):
    def diff(f):
        return f(incoming) + f(target) - math.fsum(map(f, products))

    return dict(charge=incoming["charge"]+target["charge"]-sum(p["charge"] for p in products),
                baryon=incoming["baryon"]+target["baryon"]-sum(p["baryon"] for p in products),
                energyMeV=diff(lambda p: p["massMeV"]+p["kineticMeV"])-deposit,
                pMeV=[diff(lambda p: p["pMeV"][i]) for i in range(3)])


def summary(events):
    def histogram(counts):
        return dict(mean=sum(counts)/len(counts), min=min(counts), max=max(counts),
                    histogram=dict(sorted(Counter(counts).items())))
    metrics = {
        "multiplicity": lambda p: True,
        "protons": lambda p: p["species"] == "proton",
        "neutrons": lambda p: p["species"] == "neutron",
        "photons": lambda p: p["species"] == "gamma",
        "fragments": lambda p: p["baryon"] >= 2,
    }
    return {name: histogram([sum(include(p) for p in e["products"]) for e in events])
            for name, include in metrics.items()}


def simulate(projectile, energy, seed, count, observer=None):
    g = _import_g4()
    z, a = IONS[projectile]
    events = []
    kinetic = energy*1000*a

    class Geometry(g.G4VUserDetectorConstruction):
        def Construct(self):
            mat = g.G4NistManager.Instance().FindOrBuildMaterial("G4_Al")
            self.solid = g.G4Box("Al", 30*g.m, g.m, g.m)
            self.lv = g.G4LogicalVolume(self.solid, mat, "Al")
            self.world = g.G4PVPlacement(None, g.G4ThreeVector(), self.lv, "Al", None, False, 0)
            return self.world

    class Source(g.G4VUserPrimaryGeneratorAction):
        def GeneratePrimaries(self, event):
            self.index = event.GetEventID()
            gun = g.G4ParticleGun(1)
            gun.SetParticleDefinition(ion)
            gun.SetParticleCharge(z*g.eplus)
            gun.SetParticleEnergy(kinetic*g.MeV)
            gun.SetParticleMomentumDirection(g.G4ThreeVector(1, 0, 0))
            gun.SetParticlePosition(g.G4ThreeVector())
            gun.GeneratePrimaryVertex(event)

    class Stop(g.G4UserStackingAction):
        def ClassifyNewTrack(self, track):
            return g.fKill if track.GetParentID() else g.fUrgent

    class Record(g.G4UserSteppingAction):
        def UserSteppingAction(self, step):
            track = step.GetTrack()
            pre, post = step.GetPreStepPoint(), step.GetPostStepPoint()
            process = post.GetProcessDefinedStep().GetProcessName()
            if track.GetTrackID() != 1 or track.GetCurrentStepNumber() != 1:
                raise ValueError("Expected exactly one step of the primary")
            if "inelastic" not in process.lower():
                raise ValueError(f"Primary ended by {process} before inelastic collision")
            incoming = particle(g, track.GetDefinition(), pre)
            if ((incoming["charge"], incoming["baryon"]) != (z, a)
                    or not math.isclose(incoming["kineticMeV"], kinetic, rel_tol=1e-12)
                    or incoming["pMeV"][0] <= 0 or any(incoming["pMeV"][1:])):
                raise ValueError("Incoming ion, kinetic energy or direction changed before collision")
            products = []
            for child in step.GetSecondaryInCurrentStep():
                if child.GetCreatorProcess().GetProcessName() != process:
                    raise ValueError("Unexpected competing interaction")
                products.append(particle(g, child.GetDefinition(), child.GetDynamicParticle()))
            # If Geant4 retains the original track, count its outgoing state once.
            continued = track.GetTrackStatus() != g.fStopAndKill
            if continued:
                products.append(particle(g, track.GetDefinition(), post))
                track.SetTrackStatus(g.fStopAndKill)
            deposit = step.GetTotalEnergyDeposit()/g.MeV
            residual = balance(incoming, target, products, deposit)
            events.append(dict(id=actions.source.index, process=process, incoming=incoming, target=target,
                               products=products, continued=continued, depositMeV=deposit, residual=residual))

            if observer:
                observer.record(events[-1])

    class Actions(g.G4VUserActionInitialization):
        def Build(self):
            self.source, self.record, self.stop = Source(), Record(), Stop()
            self.SetUserAction(self.source)
            self.SetUserAction(self.record)
            self.SetUserAction(self.stop)

    g.G4Random.setTheSeed(seed)
    manager = g.G4RunManagerFactory.CreateRunManager(g.G4RunManagerType.Serial)
    geometry, physics, actions = Geometry(), g.FTFP_BERT(), Actions()
    physics.SetDefaultCutValue(RANGE_CUT_MM*g.mm)
    for init in [geometry, physics, actions]:
        manager.SetUserInitialization(init)
    ui = g.G4UImanager.GetUIpointer()
    for group in ["control", "run", "event", "tracking", "process", "process/had", "process/em"]:
        ui.ApplyCommand(f"/{group}/verbose 0")
    manager.Initialize()
    table = g.G4IonTable.GetIonTable()
    ion = (g.G4ParticleTable.GetParticleTable().FindParticle("alpha")
           if projectile == "He4" else table.GetIon(z, a, 0.0))
    target = dict(species="Al27", massMeV=table.GetIonMass(13, 27)/g.MeV, kineticMeV=0,
                  charge=13, baryon=27, pMeV=[0, 0, 0])
    # This isolates the hadronic process. With no along-step energy loss the
    # pre-step four-vector is the actual incoming state at the vertex.
    processes = ion.GetProcessManager()
    active = []
    for proc in processes.GetProcessList():
        name = proc.GetProcessName()
        use = name == "Transportation" or "inelastic" in name.lower()
        processes.SetProcessActivation(proc, use)
        if processes.GetProcessActivation(proc):
            active.append(name)
    print("Active processes", active, flush=True)
    if len(active) != 2 or "Transportation" not in active:
        raise ValueError("Expected transportation and exactly one inelastic process")
    if observer:
        observer.install(g, projectile)
    manager.BeamOn(count)
    if [e["id"] for e in events] != list(range(count)):
        raise ValueError("Missing or repeated primary reactions")
    audit = dict(maxEnergyMeV=max(abs(e["residual"]["energyMeV"]) for e in events),
                 maxMomentumMeV=max(math.hypot(*e["residual"]["pMeV"]) for e in events),
                 continued=sum(e["continued"] for e in events),
                 chargeErrors=sum(e["residual"]["charge"] != 0 for e in events),
                 baryonErrors=sum(e["residual"]["baryon"] != 0 for e in events))
    if audit["chargeErrors"] or audit["baryonErrors"]:
        raise ValueError(f"Reaction charge or baryon count did not balance: {audit}")
    print(projectile, energy, "audit", audit, flush=True)
    return dict(projectile=projectile, target="Al27", gevPerN=energy, seed=seed,
                primaries=count, reactions=len(events), activeProcesses=active,
                audit=audit, summary=summary(events), events=events), g.G4Version


def write(path, data):
    path.write_text(json.dumps(data, separators=(",", ":"), allow_nan=False)+"\n")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, default=OUTPUT)
    parser.add_argument("--worker", choices=IONS, help=argparse.SUPPRESS)
    parser.add_argument("--energy", type=float, choices=ENERGIES, default=1, help=argparse.SUPPRESS)
    parser.add_argument("--seed", type=int, default=15831)
    parser.add_argument("--count", type=int, default=N)
    args = parser.parse_args()
    if not 1 <= args.seed <= 2147483642:
        parser.error("The six run seeds must fit in positive signed 32-bit integers")
    if args.worker:
        if args.out.resolve() == OUTPUT.resolve():
            parser.error("A single worker cannot overwrite the complete site dataset")
        run, engine = simulate(args.worker, args.energy, args.seed, args.count)
        write(args.out, {"run": run, "engine": engine})
        sys.stdout.flush()
        sys.stderr.flush()
        os._exit(0)  # avoid geant4_pybind global destruction at interpreter shutdown
    if args.count < 1:
        parser.error("Need a positive reaction count per combination")
    # A fresh serial run manager in each child makes the seed independent
    # of earlier runs and of the number of reactions requested for them.
    runs = []
    with tempfile.TemporaryDirectory() as directory:
        path = Path(directory)/"run.json"
        for energy in ENERGIES:
            for projectile in IONS:
                subprocess.run([sys.executable, "-B", __file__, "--worker", projectile,
                                "--energy", str(energy), "--seed", str(args.seed+len(runs)),
                                "--count", str(args.count), "--out", str(path)], check=True)
                data = json.loads(path.read_text())
                runs.append(data["run"])
    provenance = dict(engine=data["engine"], binding=version("geant4_pybind"), physics="FTFP_BERT",
                      material="G4_Al", targetMassMeV=runs[0]["events"][0]["target"]["massMeV"],
                      rangeCutMm=RANGE_CUT_MM, selection="first inelastic process, every event in generation order")
    write(args.out, dict(schema=1, provenance=provenance, runs=runs))
    print(args.out, args.out.stat().st_size, "bytes")


if __name__ == "__main__":
    main()
