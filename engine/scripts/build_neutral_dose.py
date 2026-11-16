"""Build the Geant4 dose coefficients for neutrons and photons.

Produces ``spacerad/data/shield/neutral_dose.npz``: mean absorbed dose and ICRP 60 dose equivalent
per unit omnidirectional fluence in a water sphere of radius 15 cm (ICRU-sphere size) irradiated
isotropically, in pGy cm^2 and pSv cm^2, for 5 energy bins per decade. ``spacerad.shielding.dose``
uses it to add the neutral-particle dose that the charged-particle (fluence x stopping power)
estimate leaves out.

Inputs: Geant4 itself and ``stopping.npz`` (``build_shield_matrices.py --stopping``) for the LET.
Runtime: about 10 minutes at the default budget of 3 CPU seconds per bin (environment variable
``BUDGET``). Needs geant4_pybind 0.1.3 (Geant4 11.4.1) and the Geant4 data sets
(``fetch_g4_data.py``). Monte Carlo output: statistically, not bitwise, reproducible.

    source ~/g4data/g4env.sh
    python scripts/build_neutral_dose.py [--out DIR]

Normalization: N primaries entering a sphere of radius R from an isotropic field correspond to an
omnidirectional fluence N / (pi R^2). Q(L) uses the unrestricted LET in water of each charged particle
at its pre-step energy (Geant4 proton stopping, Barkas effective charge for ions, ICRU 37 for e+-).
"""
import argparse
import math
import os
import time

import numpy as np

from _paths import SHIELD_DIR
from spacerad.g4.shell import _import_g4, _PDG_FIXED, OUT_CATS
from spacerad import shielding

R_CM = 15.0
PER_DECADE = 5
RANGES = {'n': (1e-8, 1e4), 'gamma': (1e-3, 1e4)}
BUDGET = float(os.environ.get('BUDGET', 3.0))


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--out', default=SHIELD_DIR, help='output directory (default: spacerad/data/shield)')
    a = ap.parse_args(argv)
    os.makedirs(a.out, exist_ok=True)
    g4 = _import_g4()
    st = shielding._stopping()
    lE = np.log(st['E'])
    Swater = {c: np.log(np.maximum(st['G4_WATER|' + c], 1e-30)) for c in OUT_CATS[4:] if 'G4_WATER|' + c in st}

    def let_keV_um(cat, E):
        if cat in ('e-', 'e+'):
            return float(shielding.electron_collision_sp(np.array([E]), 'water', cat == 'e+')[0]) * 0.1
        if cat not in Swater:
            return 0.0
        return math.exp(np.interp(math.log(max(E, 1e-9)), lE, Swater[cat])) * 0.1

    class Det(g4.G4VUserDetectorConstruction):
        def Construct(self):
            nist = g4.G4NistManager.Instance()
            vac, water = nist.FindOrBuildMaterial('G4_Galactic'), nist.FindOrBuildMaterial('G4_WATER')
            self.ws = g4.G4Orb('World', (R_CM + 1) * g4.cm)
            self.wl = g4.G4LogicalVolume(self.ws, vac, 'World')
            self.wp = g4.G4PVPlacement(None, g4.G4ThreeVector(), self.wl, 'World', None, False, 0)
            self.ts = g4.G4Orb('Phantom', R_CM * g4.cm)
            self.tl = g4.G4LogicalVolume(self.ts, water, 'Phantom')
            self.tp = g4.G4PVPlacement(None, g4.G4ThreeVector(), self.tl, 'Phantom', self.wl, False, 0)
            return self.wp

        def ConstructSDandField(self):
            self.sd = SD('phantom')
            g4.G4SDManager.GetSDMpointer().AddNewDetector(self.sd)
            self.SetSensitiveDetector(self.tl, self.sd)

    class SD(g4.G4VSensitiveDetector):
        def __init__(self, name):
            super().__init__(name)
            self.D = 0.0; self.H = 0.0; self.cache = {}

        def ProcessHits(self, step, hist):
            ed = step.GetTotalEnergyDeposit() / g4.MeV
            if ed <= 0:
                return True
            trk = step.GetTrack()
            pdg = trk.GetDefinition().GetPDGEncoding()
            ent = self.cache.get(pdg)
            if ent is None:
                if pdg in _PDG_FIXED:
                    k = _PDG_FIXED[pdg]; ent = (OUT_CATS[k], 1)
                elif pdg > 1000000000:
                    Z = (pdg // 10000) % 1000; A = (pdg // 10) % 1000
                    ent = (OUT_CATS[5 + Z], A) if 1 <= Z <= 28 else (None, 1)
                else:
                    ent = (None, 1)
                self.cache[pdg] = ent
            cat, A = ent
            q = 1.0
            if cat is not None and cat not in ('gamma', 'n'):
                L = let_keV_um(cat, step.GetPreStepPoint().GetKineticEnergy() / g4.MeV / A)
                q = 1.0 if L < 10 else (0.32 * L - 2.2 if L <= 100 else 300 / math.sqrt(L))
            self.D += ed
            self.H += ed * q
            return True

    class Gen(g4.G4VUserPrimaryGeneratorAction):
        def __init__(self):
            super().__init__()
            self.gun = g4.G4ParticleGun(1); self.rng = np.random.default_rng(7); self.lo = self.hi = 1.0

        def GeneratePrimaries(self, event):
            u = self.rng.random(5)
            E = self.lo * (self.hi / self.lo) ** u[0]
            cz = 2 * u[1] - 1; sz = math.sqrt(1 - cz * cz); ph = 2 * math.pi * u[2]
            rh = np.array([sz * math.cos(ph), sz * math.sin(ph), cz]); n = -rh
            a = np.array([1.0, 0, 0]) if abs(n[0]) < 0.9 else np.array([0, 1.0, 0])
            e1 = np.cross(n, a); e1 /= np.linalg.norm(e1); e2 = np.cross(n, e1)
            ct = math.sqrt(u[3]); s_ = math.sqrt(1 - ct * ct); ps = 2 * math.pi * u[4]
            d = ct * n + s_ * (math.cos(ps) * e1 + math.sin(ps) * e2)
            self.gun.SetParticlePosition(g4.G4ThreeVector(*(R_CM * 1.000001 * rh)) * g4.cm)
            self.gun.SetParticleMomentumDirection(g4.G4ThreeVector(*d))
            self.gun.SetParticleEnergy(E * g4.MeV)
            self.gun.GeneratePrimaryVertex(event)

    class Init(g4.G4VUserActionInitialization):
        def Build(self):
            self.gen = Gen(); self.SetUserAction(self.gen)

    rm = g4.G4RunManagerFactory.CreateRunManager(g4.G4RunManagerType.Serial)
    det = Det(); rm.SetUserInitialization(det)
    pl = g4.QBBC(); pl.SetDefaultCutValue(0.1 * g4.mm); rm.SetUserInitialization(pl)
    init = Init(); rm.SetUserInitialization(init)
    ui = g4.G4UImanager.GetUIpointer()
    for c in ('/control/verbose 0', '/run/verbose 0', '/event/verbose 0', '/process/verbose 0',
              '/process/had/verbose 0', '/process/em/verbose 0'):
        ui.ApplyCommand(c)
    rm.Initialize()
    mass_kg = 4 / 3 * math.pi * R_CM ** 3 * 1e-3      # water, 1 g/cm3
    out = {}
    for sp, (lo, hi) in RANGES.items():
        name = {'n': 'neutron', 'gamma': 'gamma'}[sp]
        init.gen.gun.SetParticleDefinition(g4.G4ParticleTable.GetParticleTable().FindParticle(name))
        nb = int(round(np.log10(hi / lo) * PER_DECADE))
        edges = np.logspace(np.log10(lo), np.log10(hi), nb + 1)
        cD, cH, N = np.zeros(nb), np.zeros(nb), np.zeros(nb)
        for i in range(nb):
            init.gen.lo, init.gen.hi = edges[i], edges[i + 1]
            sd = det.sd; sd.D = sd.H = 0.0
            t0 = time.time(); rm.BeamOn(50); dt = (time.time() - t0) / 50
            n = int(np.clip(BUDGET / max(dt, 1e-5), 200, 20000))
            rm.BeamOn(n); n += 50
            phi = n / (math.pi * R_CM ** 2)                       # cm^-2
            k = 1.602176634e-13 / mass_kg / phi * 1e12           # MeV -> pGy cm^2
            cD[i], cH[i], N[i] = sd.D * k, sd.H * k, n
            print('%s [%.3g, %.3g] n=%d  D/phi=%.4g pGy cm2  H/phi=%.4g pSv cm2' % (sp, edges[i], edges[i + 1], n, cD[i], cH[i]),
                  flush=True)
        out[sp + '|edges'] = edges; out[sp + '|D'] = cD; out[sp + '|H'] = cH; out[sp + '|N'] = N
    fn = os.path.join(a.out, 'neutral_dose.npz')
    np.savez_compressed(fn, R_cm=R_CM, note='mean dose in a 15 cm radius water sphere per unit isotropic omni fluence; '
                        'pGy cm^2 and pSv cm^2 (ICRP 60 Q(L)); Geant4 11.4.1 QBBC', **out)
    print('wrote', fn, flush=True)
    os._exit(0)


if __name__ == '__main__':
    main()
