"""Geant4 (geant4_pybind) transport into flat ground: what an isotropic sky becomes at and below the
surface of an airless body.

Geometry: a wide slab of `composition`, cut at the scoring depths by vacuum gaps 1 um thick, under
vacuum. Source: particles enter at one point of the surface with a cosine-law downward distribution,
which is the current of a radiance that is isotropic over the sky and zero from below. Scoring: every
crossing of a gap, anywhere in its plane, weighted by 1/|cos(theta)|. Summing one point source over the
plane equals a uniform source seen at one point.

For an omnidirectional free-space flux Phi (4 pi), the sky half brings a current Phi/4 through the
ground. With N primaries of energy E sampled log-uniformly inside incident bin i:

    R[i, d, u, c, j] = W[d, u, c, j] / (4 N dE_j)                      (1/MeV, or 1/(MeV/n))

so that   Phi(d, u, c, E'_j) = sum_i R[i, d, u, c, j] * integral_{bin i} Phi_free(E) dE

with d the depth plane (0 is the surface), u = 0 for particles moving down, 1 for up, and 2 for those of 1
within 30 degrees of the vertical (CONE), kept to compare with telescopes that look straight up and down. The sky's own
half, Phi/2 at the surface, is not scored: plane 0 holds the upward (albedo) field only.
"""
import math

import numpy as np

from .shell import INCIDENT, OUT_CATS, OUT_EDGES, _PDG_FIXED, _import_g4

GAP_CM = 1e-4
CONE = math.cos(math.radians(30))
COS_MIN = 0.02          # crossings flatter than this get its weight: limits the variance of 1/cos


def build_app(composition, density, depths, total, half_width_cm=20000.0, physics='QBBC', cut_mm=0.7, seed=1):
    """Create (once per process) a run manager. `composition` maps element symbols to mass fractions,
    `depths` are the scoring planes in g/cm2 (the first must be 0), `total` the slab in g/cm2."""
    g4 = _import_g4()
    if depths[0] != 0 or list(depths) != sorted(depths) or total <= depths[-1]:
        raise ValueError('depths must rise from 0 and stay above the bottom of the slab')
    nd = len(depths)
    shape = (nd, 3, len(OUT_CATS), len(OUT_EDGES) - 1)

    class GapSD(g4.G4VSensitiveDetector):
        def __init__(self, k):
            super().__init__('gap%d' % k)
            self.k = k
            self.W = np.zeros(shape[1:])
            self.hits = np.zeros(shape[1:])
            self.cache = {}

        def ProcessHits(self, step, hist):
            track = step.GetTrack()
            pdg = track.GetDefinition().GetPDGEncoding()
            ent = self.cache.get(pdg)
            if ent is None:
                ent = (-1, 1)
                if pdg in _PDG_FIXED:
                    ent = (_PDG_FIXED[pdg], 1)
                elif pdg > 1000000000:
                    Z, A = (pdg // 10000) % 1000, (pdg // 10) % 1000
                    if 1 <= Z <= 28:
                        ent = (5 + Z, A)
                self.cache[pdg] = ent
            c, A = ent
            if c < 0:
                return True
            pre = step.GetPreStepPoint()
            cz = pre.GetMomentumDirection().z
            if self.k == 0 and cz < 0:          # the primary on its way in
                return True
            E = pre.GetKineticEnergy() / A
            if E <= 1e-9:
                return True
            j = int((math.log10(E) + 9.0) * 10.0)
            if j < 140:
                u = 1 if cz > 0 else 0
                self.W[u, c, j] += 1.0 / max(abs(cz), COS_MIN)
                self.hits[u, c, j] += 1
                if cz > CONE:
                    self.W[2, c, j] += 1.0 / cz
                    self.hits[2, c, j] += 1
            return True

    class Detector(g4.G4VUserDetectorConstruction):
        def __init__(self):
            super().__init__()
            self.keep, self.gaps, self.sds = [], [], []

        def Construct(self):
            nist = g4.G4NistManager.Instance()
            vac = nist.FindOrBuildMaterial('G4_Galactic')
            soil = g4.G4Material('Soil', density * g4.g / g4.cm3, len(composition))
            for symbol, w in composition.items():
                soil.AddElement(nist.FindOrBuildElement(symbol), w)
            half = half_width_cm * g4.cm
            thick = total / density + nd * GAP_CM
            ws = g4.G4Box('World', half, half, (thick + 100.0) * g4.cm)
            wl = g4.G4LogicalVolume(ws, vac, 'World')
            wp = g4.G4PVPlacement(None, g4.G4ThreeVector(), wl, 'World', None, False, 0)
            self.keep += [ws, wl, wp, soil]

            def layer(name, material, top, dz):
                s = g4.G4Box(name, half, half, dz / 2 * g4.cm)
                lv = g4.G4LogicalVolume(s, material, name)
                pv = g4.G4PVPlacement(None, g4.G4ThreeVector(0, 0, (top - dz / 2) * g4.cm), lv, name, wl, False, 0)
                self.keep += [s, lv, pv]
                return lv

            z = 0.0
            for k, d in enumerate(depths):
                self.gaps.append(layer('gap%d' % k, vac, z, GAP_CM))
                z -= GAP_CM
                dz = ((depths[k + 1] if k + 1 < nd else total) - d) / density
                layer('soil%d' % k, soil, z, dz)
                z -= dz
            return wp

        def ConstructSDandField(self):
            for k, lv in enumerate(self.gaps):
                sd = GapSD(k)
                g4.G4SDManager.GetSDMpointer().AddNewDetector(sd)
                self.SetSensitiveDetector(lv, sd)
                self.sds.append(sd)

    class Gen(g4.G4VUserPrimaryGeneratorAction):
        def __init__(self):
            super().__init__()
            self.gun = g4.G4ParticleGun(1)
            self.rng = np.random.default_rng(seed)
            self.lo = self.hi = 1.0
            self.A = 1

        def set_species(self, name):
            Z, A, _ = INCIDENT[name]
            tab = g4.G4ParticleTable.GetParticleTable()
            fixed = {'p': 'proton', 'He': 'alpha', 'n': 'neutron', 'e-': 'e-', 'gamma': 'gamma'}
            d = tab.FindParticle(fixed[name]) if name in fixed else g4.G4IonTable.GetIonTable().GetIon(Z, A, 0.0)
            self.A = max(A, 1) if Z >= 1 else 1
            self.gun.SetParticleDefinition(d)
            self.gun.SetParticleCharge(d.GetPDGCharge())

        def GeneratePrimaries(self, event):
            u = self.rng.random(3)
            ct = math.sqrt(1.0 - u[1])
            st = math.sqrt(max(0.0, 1 - ct * ct))
            ph = 2 * math.pi * u[2]
            self.gun.SetParticlePosition(g4.G4ThreeVector(0, 0, 0.1 * g4.cm))
            self.gun.SetParticleMomentumDirection(g4.G4ThreeVector(st * math.cos(ph), st * math.sin(ph), -ct))
            self.gun.SetParticleEnergy(self.lo * (self.hi / self.lo) ** u[0] * self.A * g4.MeV)
            self.gun.GeneratePrimaryVertex(event)

    class Init(g4.G4VUserActionInitialization):
        def Build(self):
            self.gen = Gen()
            self.SetUserAction(self.gen)

    g4.G4Random.setTheSeed(seed)
    rm = g4.G4RunManagerFactory.CreateRunManager(g4.G4RunManagerType.Serial)
    det = Detector()
    rm.SetUserInitialization(det)
    pl = getattr(g4, physics)()
    pl.SetDefaultCutValue(cut_mm * g4.mm)
    rm.SetUserInitialization(pl)
    init = Init()
    rm.SetUserInitialization(init)
    ui = g4.G4UImanager.GetUIpointer()
    for c in ('control', 'run', 'event', 'tracking', 'process', 'process/had', 'process/em'):
        ui.ApplyCommand('/%s/verbose 0' % c)
    rm.Initialize()
    return App(rm, det, init, pl, shape)


class App:
    def __init__(self, rm, det, init, pl, shape):
        self.rm, self.det, self.init, self.pl, self.shape = rm, det, init, pl, shape

    def run_bin(self, species, lo, hi, n):
        """`n` primaries, log-uniform in [lo, hi] MeV (per nucleon). Returns (W, hits), each shaped
        (depths, down/up/cone, out categories, out bins)."""
        gen = self.init.gen
        gen.set_species(species)
        gen.lo, gen.hi = lo, hi
        for sd in self.det.sds:
            sd.W[:] = 0
            sd.hits[:] = 0
        self.rm.BeamOn(int(n))
        return np.stack([sd.W for sd in self.det.sds]), np.stack([sd.hits for sd in self.det.sds])


def response(W, n):
    return W / (4.0 * n * np.diff(OUT_EDGES))
