"""Record one Geant4 collision per scene and projectile for offline event displays. See GEANT4.md."""
import argparse
from collections import Counter, defaultdict
from hashlib import sha256
from importlib.metadata import version
import json
import math
import os
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from spacerad.g4.shell import _import_g4

PRESETS = {
    "wall": dict(energy=56000, cut_mm=0.1, duration=4.0),
    "atmosphere": dict(energy=80000, cut_mm=10000, duration=137000.0),
}
DEFAULTS = {"wall": "Fe56", "atmosphere": "proton"}
SEEDS = {
    "wall": {"Fe56": 457, "alpha": 482, "proton": 558, "gamma": 502},
    "atmosphere": {"proton": 452, "alpha": 474, "Fe56": 473, "gamma": 475},
}


def filename(scene, projectile):
    if projectile == DEFAULTS[scene]:
        return f"{scene}.json"
    return f"{scene}-{projectile}.json"


def atmosphere(height):
    """Dry air at geopotential height (m), 1976 US Standard Atmosphere, up to 47 km."""
    t, p, z = 288.15, 101325, 0
    a = 9.80665 / 287.053
    for top, lapse in [(11000, -.0065), (20000, 0), (32000, .001), (47000, .0028)]:
        dz = min(height, top) - z
        t1 = t + lapse * dz
        p *= (t / t1) ** (a / lapse) if lapse else math.exp(-a * dz / t)
        if height <= top:
            return t1, p, p / (287.053 * t1)
        t, z = t1, top
    raise ValueError("Outside atmospheric model")


# In the same order as the replay legend (apps/collisions/src/tracks.js).
FAMILIES = ("Protons", "Neutrons", "Electrons", "Positrons", "Photons", "Alpha particles",
            "Neutrinos", "Muons", "Kaons", "Pions", "Ions")


def family(name):
    if "nu_" in name:
        return "Neutrinos"
    if name.startswith("mu"):
        return "Muons"
    if name.startswith("kaon"):
        return "Kaons"
    if name.startswith("pi"):
        return "Pions"
    return {"proton": "Protons", "neutron": "Neutrons", "e-": "Electrons", "e+": "Positrons",
            "gamma": "Photons", "alpha": "Alpha particles"}.get(name, "Ions")


class BirthAudit:
    """Record secondary creation before display filtering, independently of track stepping."""

    def __init__(self):
        self.births = Counter()
        self.target = None

    def observe(self, g, step):
        track = step.GetTrack()
        if track.GetTrackID() == 1 and track.GetCurrentStepNumber() == 1:
            pre = step.GetPreStepPoint()
            self.mass = pre.GetMass() / g.MeV
            self.beta = pre.GetVelocity() / g.c_light
            expected = math.sqrt(1 - (self.mass / (self.mass + pre.GetKineticEnergy() / g.MeV))**2)
            if not math.isclose(self.beta, expected, rel_tol=1e-12):
                raise ValueError("Primary velocity differs from relativistic kinetic energy check")

        if not step.GetNumberOfSecondariesInCurrentStep():
            return
        products = step.GetSecondaryInCurrentStep()
        self.births.update((p.GetGlobalTime()/g.ns, p.GetDefinition().GetParticleName()) for p in products)
        if track.GetTrackID() != 1 or self.target is not None:
            return
        process = step.GetPostStepPoint().GetProcessDefinedStep().GetProcessName()
        if "inelastic" not in process.lower():
            return
        # The binding exposes G4VProcess but no GetTargetNucleus(). Reconstruct
        # the struck nucleus from charge and baryon balance at the single vertex.
        if track.GetTrackStatus() != g.fStopAndKill:
            raise ValueError("Expected the incoming primary to end at the impact vertex")
        out = [p.GetDefinition() for p in products if p.GetCreatorProcess().GetProcessName() == process]
        a = sum(d.GetBaryonNumber() for d in out) - track.GetDefinition().GetBaryonNumber()
        charge = sum(d.GetPDGCharge() for d in out) - track.GetDefinition().GetPDGCharge()
        z = round(charge / g.eplus)
        if not math.isclose(charge / g.eplus, z) or not 0 < z <= a:
            raise ValueError("Could not balance the inelastic vertex")
        self.target = dict(Z=z, A=a, species=g.G4NistManager.Instance().FindOrBuildElement(z).GetSymbol()+str(a))
        self.products = Counter(d.GetParticleName() for d in out)

    def export(self, records, event, digest):
        tracked = Counter((t["points"][0][0], t["species"]) for t in records.values() if t["parent"])
        if self.births != tracked:
            raise ValueError("Creation times and species differ from first-step records")
        if self.target is None:
            raise ValueError("Missing inelastic vertex for default primary")
        total = Counter(family(s) for _, s in self.births.elements())
        shown = Counter(family(t["species"]) for t in event["tracks"] if t["parent"])
        duration = event["durationNs"]
        rows = sorted((round(time, 10), FAMILIES.index(family(name)))
                      for time, name in self.births.elements() if time <= duration)
        times, indices = zip(*rows)
        window = Counter(indices)
        return dict(schema=1, id=event["id"], seed=event["provenance"]["seed"], eventSha256=digest,
                    primaryMassMeV=self.mass, primaryBeta=self.beta, primarySpeedKms=self.beta*299792.458,
                    impactNs=event["impactNs"], impactTarget=self.target, impactDaughters=sum(self.products.values()),
                    impactProducts=self.products, durationNs=duration, totalSecondaries=sum(total.values()),
                    windowSecondaries=len(times), displayedSecondaries=sum(shown.values()),
                    families=[dict(name=name, total=total[name], window=window[i], displayed=shown[name])
                              for i, name in enumerate(FAMILIES)],
                    timesNs=times, familyIndices=indices)


def run(scene, seed, energy, cut_mm, duration, projectile, audit=None):
    g = _import_g4()
    wall = scene == "wall"
    tracks, impacts = {}, []
    start = 0.30 if wall else 39999.99

    class Geometry(g.G4VUserDetectorConstruction):
        def Construct(self):
            self.keep = []
            nist = g.G4NistManager.Instance()
            vacuum = nist.FindOrBuildMaterial("G4_Galactic")
            air = nist.FindOrBuildMaterial("G4_AIR")
            radius = 0.65 if wall else 40000
            offset = 0 if wall else 20000

            def box(name, y, height, material, parent=None):
                solid = g.G4Box(name, radius*g.m, height*g.m/2, radius*g.m)
                lv = g.G4LogicalVolume(solid, material, name)
                pos = g.G4ThreeVector(0, y*g.m, 0)
                pv = g.G4PVPlacement(None, pos, lv, name, parent, False, 0)
                self.keep.extend([solid, lv, pv])
                return pv, lv

            world, lv = box("World", 0, 1.4 if wall else 40000, vacuum)
            if wall:
                box("Aluminum", 0, 0.02, nist.FindOrBuildMaterial("G4_Al"), lv)
                box("Cabin", -0.355, 0.69, air, lv)
            else:
                for y in range(250, 40000, 500):
                    t, p, rho = atmosphere(y)
                    layer = g.G4Material(f"Air{y}", rho*g.kg/g.m3, air, g.kStateGas,
                                         t*g.kelvin, p*g.pascal)
                    self.keep.append(layer)
                    box(f"Layer{y}", y-offset, 500, layer, lv)
            return world

    class Source(g.G4VUserPrimaryGeneratorAction):
        def GeneratePrimaries(self, event):
            if projectile == "Fe56":
                particle = g.G4IonTable.GetIonTable().GetIon(26, 56, 0.0)
            else:
                particle = g.G4ParticleTable.GetParticleTable().FindParticle(projectile)
            gun = g.G4ParticleGun(1)
            gun.SetParticleDefinition(particle)
            gun.SetParticleCharge(particle.GetPDGCharge())
            gun.SetParticleEnergy(energy*g.MeV)
            gun.SetParticleMomentumDirection(g.G4ThreeVector(0, -1, 0))
            gun.SetParticlePosition(g.G4ThreeVector(0, (start if wall else start-20000)*g.m, 0))
            gun.GeneratePrimaryVertex(event)

    def point(step):
        v = step.GetPosition()
        return [step.GetGlobalTime()/g.ns, v.x/g.m, v.y/g.m + (0 if wall else 20000), v.z/g.m]

    class Record(g.G4UserSteppingAction):
        def UserSteppingAction(self, step):
            if audit is not None:
                audit.observe(g, step)
            track = step.GetTrack()
            key = track.GetTrackID()
            pre, post = step.GetPreStepPoint(), step.GetPostStepPoint()
            if key not in tracks:
                creator = track.GetCreatorProcess()
                tracks[key] = dict(id=key, parent=track.GetParentID(),
                                   species=track.GetDefinition().GetParticleName(),
                                   process=creator.GetProcessName() if creator else "primary",
                                   energyMeV=pre.GetKineticEnergy()/g.MeV, points=[point(pre)])
            if pre.GetGlobalTime()/g.ns >= duration:
                return
            p = point(post)
            if key == 1:
                proc = post.GetProcessDefinedStep().GetProcessName()
                if "inelastic" in proc.lower() or proc == "conv":
                    impacts.append((proc, p))
            tracks[key]["points"].append(p)

    class Init(g.G4VUserActionInitialization):
        def Build(self):
            self.source, self.record = Source(), Record()
            self.SetUserAction(self.source)
            self.SetUserAction(self.record)

    g.G4Random.setTheSeed(seed)
    manager = g.G4RunManagerFactory.CreateRunManager(g.G4RunManagerType.Serial)
    geo, physics, actions = Geometry(), g.FTFP_BERT(), Init()
    physics.SetDefaultCutValue(cut_mm*g.mm)
    manager.SetUserInitialization(geo)
    manager.SetUserInitialization(physics)
    manager.SetUserInitialization(actions)
    ui = g.G4UImanager.GetUIpointer()
    for group in ["control", "run", "event", "tracking", "process", "process/had", "process/em"]:
        ui.ApplyCommand(f"/{group}/verbose 0")
    if not wall:
        physics.GetPhysics("neutronTrackingCut").SetTimeLimit(200*g.microsecond)
        g.G4ProductionCutsTable.GetProductionCutsTable().SetEnergyRange(g.MeV, 100*g.GeV)
    manager.Initialize()
    manager.BeamOn(1)
    return tracks, impacts, g.G4Version


def clip(points, duration):
    """Retain Geant4 steps in the time window. Interpolate only the last partial step."""
    result = []
    for point in points:
        if point[0] > duration:
            if result and result[-1][0] < duration:
                last = result[-1]
                u = (duration - last[0]) / (point[0] - last[0])
                result.append([duration] + [a + u*(b-a) for a, b in zip(last[1:], point[1:])])
            break
        if not result or result[-1][0] < point[0]:
            result.append(point)
    return result


def simplify(points, vertices, tolerance):
    """Split when time-linear interpolation misses a vertex by more than tolerance meters."""
    keep = [0] + [i for i in range(1, len(points)-1) if tuple(points[i][1:]) in vertices] + [len(points)-1]
    pending = list(zip(keep, keep[1:]))
    while pending:
        lo, hi = pending.pop()
        a, b = points[lo], points[hi]
        worst = tolerance
        pivot = None
        for i in range(lo+1, hi):
            p = points[i]
            u = (p[0] - a[0]) / (b[0] - a[0])
            error = math.dist(p[1:], [x + u*(y-x) for x, y in zip(a[1:], b[1:])])
            if error > worst:
                worst, pivot = error, i
        if pivot:
            keep.append(pivot)
            pending.extend([(lo, pivot), (pivot, hi)])
    return [points[i] for i in sorted(keep)]


def export(scene, records, impacts, geant_version):
    if not impacts:
        raise ValueError("No primary inelastic interaction or photon conversion in the replay window")
    settings = PRESETS[scene]
    wall = scene == "wall"
    duration = settings["duration"]
    tolerance = 1e-5 if wall else .20
    precision = 8 if wall else 4

    def pack(point):
        # Neutral pions can decay in less than a millionth of a ns.
        return [round(point[0], 10)] + [round(v, precision) for v in point[1:]]

    selected = {}
    vertices = defaultdict(set)
    for record in records.values():
        path = clip(record["points"], duration)
        if len(path) < 2:
            continue
        if wall:
            if math.dist(path[0][1:], path[-1][1:]) < .001:
                continue
        elif record["energyMeV"] < 15 or "nu_" in record["species"]:
            continue
        # Keep ancestors below the display cut. A resonance can decay instantly
        # in Geant4. Preserve its identity without inventing a flight path.
        while record["id"] not in selected:
            track = {**record, "points": path}
            selected[track["id"]] = track
            while track["parent"]:
                record = records[track["parent"]]
                path = clip(record["points"], duration)
                if len(path) >= 2:
                    vertices[track["parent"]].add(tuple(track["points"][0][1:]))
                    break
                track.setdefault("via", []).append({k: record[k] for k in ("id", "species", "process")})
                track["parent"] = record["parent"]
            else:
                break

    tracks = sorted(selected.values(), key=lambda t: t["id"])
    for t in tracks:
        path = simplify(t["points"], vertices[t["id"]], tolerance)
        t["energyMeV"] = float(f'{t["energyMeV"]:.8g}')
        t["points"] = list(map(pack, path))
    coordinates = list(zip(*(p[1:] for t in tracks for p in t["points"])))
    process, vertex = impacts[0]
    time, *position = pack(vertex)
    event = dict(schema=1, id=scene, primary=dict(species=tracks[0]["species"], energyMeV=settings["energy"]),
                 durationNs=duration, impactNs=time, impact=position, impactProcess=process,
                 bounds=[list(map(min, coordinates)), list(map(max, coordinates))],
                 provenance=dict(engine=geant_version, binding=version("geant4_pybind"),
                                 physics="FTFP_BERT", seed=SEEDS[scene][tracks[0]["species"]],
                                 rangeCutMm=settings["cut_mm"], simulatedTracks=len(records),
                                 interpolationToleranceM=tolerance, retainedAncestors=True),
                 tracks=tracks)
    if wall:
        event["wall"] = dict(material="G4_Al", thicknessM=.02, widthM=1.3, cabin="G4_AIR")
        event["provenance"]["minDisplacementM"] = .001
    else:
        event["atmosphere"] = dict(material="G4_AIR", model="US Standard Atmosphere 1976",
                                   layerM=500, topM=40000)
        event["provenance"].update(minKineticEnergyMeV=15, omitted="neutrinos",
                                   productionCutFloorMeV=1, neutronTimeCutNs=200000)
    return event


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("scene", choices=PRESETS)
    parser.add_argument("--projectile", choices=("Fe56", "alpha", "proton", "gamma"),
                        help="Geant4 primary name, default Fe56 for wall and proton for atmosphere")
    parser.add_argument("--out", type=Path,
                        default=Path(__file__).resolve().parents[2] / "site" / "static" / "events")
    parser.add_argument("--tallies", type=Path, metavar="DIR",
                        help="Also verify and export the complete secondary birth counts for a default event")
    args = parser.parse_args()
    projectile = args.projectile or DEFAULTS[args.scene]
    if args.tallies and (projectile != DEFAULTS[args.scene] or args.tallies.resolve() == args.out.resolve()):
        parser.error("--tallies needs the default projectile and a separate output directory")
    audit = BirthAudit() if args.tallies else None
    records = run(args.scene, projectile=projectile, seed=SEEDS[args.scene][projectile],
                  audit=audit, **PRESETS[args.scene])
    event = export(args.scene, *records)
    if event["primary"]["species"] != projectile:
        raise ValueError("Recorded particle differs from requested projectile")
    args.out.mkdir(exist_ok=True, parents=True)
    target = args.out / filename(args.scene, projectile)
    data = (json.dumps(event, separators=(",", ":"), allow_nan=False) + "\n").encode()
    if audit:
        tally = audit.export(records[0], event, sha256(data).hexdigest())
        args.tallies.mkdir(exist_ok=True, parents=True)
        output = args.tallies / target.name
        output.write_text(json.dumps(tally, separators=(",", ":"), allow_nan=False) + "\n")
        print(f'{output}  {tally["windowSecondaries"]} secondary births within replay')
    target.write_bytes(data)
    print(f'{target}  {len(event["tracks"])} tracks, {target.stat().st_size} bytes')


if __name__ == "__main__":
    main()
    # geant4_pybind 0.1.3 can segfault while destructing global objects during
    # interpreter shutdown. Only skip shutdown after all output has succeeded.
    sys.stdout.flush()
    sys.stderr.flush()
    os._exit(0)
