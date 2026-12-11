"""A DOSTEL-like silicon telescope in the modeled field inside the Space Station.

Why: DOSTEL reports a mean quality factor of 3.13 to 3.20 for cosmic rays and 1.20 to 1.22 for
trapped protons (Berger et al. 2017), while the fluence of charged particles in the model, weighted
by LET, gives about 2.0 and 1.3. The telescope does not measure LET: it divides the energy left in
one 315 um silicon detector by a mean path of 364 um, for events seen by both detectors, and
applies ICRP 60 Q(L) to that. A nuclear reaction in the silicon leaves an energy that reads as a
high LET. This script applies the instrument's procedure to the model's field.

Usage (Geant4 environment, see GEANT4.md):
  python dostel_telescope.py field OUT.npz             spectra inside habitat.ISS_INTERIOR (2015-03)
  python dostel_telescope.py run SPECIES N EMIN EMAX OUT.npz   energy deposits, isotropic field
  python dostel_telescope.py analyze FIELD.npz DIR     DIR holds H, He, n, e-, e+, gamma, pi+, pi-, mu+, mu- .npz
The run in validation.md used N = 2e7 (H, n), 1e7 (e-, gamma), 5e6 (He, e+, pions), 2e6 (muons),
energies 1 MeV to 100 GeV per nucleon (n from 0.1 MeV; e and gamma 0.05 or 0.01 MeV to 10 GeV).
Ions heavier than helium enter with their true LET and the coincidence fraction of the rest.
"""
import math
import os
import sys
import time

import numpy as np

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))

RS = 3.5            # source sphere radius, cm
D1 = (0.069, 165.0)  # energy range of detector 1, MeV in silicon (Berger et al. 2017, Table 3)
D2_MIN = 0.048      # threshold of detector 2, MeV
PATH_UM = 364.0     # mean path for isotropic incidence in coincidence
SI_TO_WATER_LET = 0.53  # keV/um in water per keV/um in silicon, minimum-ionizing protons
LET_MAX = 240.0
MASS_KG = 6.93 * 0.0315 * 2.33e-3
SPEC = {'H': ('H', 1), 'He': ('He', 1), 'n': ('n', 1), 'e-': ('e-', 1), 'e+': ('e+', 1), 'gamma': ('gamma', 1),
        'pi+': ('pi', .5), 'pi-': ('pi', .5), 'mu+': ('mu', .5), 'mu-': ('mu', .5)}


def q_icrp60(L):
    return np.where(L < 10, 1.0, np.where(L <= 100, 0.32 * L - 2.2, 300 / np.sqrt(np.maximum(L, 1e-9))))


def field(out):
    from datetime import datetime, timezone
    from spacerad import Conditions, Orbit, gcr, habitat, orbit_average, shielding
    w = datetime(2015, 3, 15, tzinfo=timezone.utc)
    res = {}
    for name, comp in (('gcr', ('gcr', 'albedo', 'secondary')), ('saa', ('trapped',))):
        r, _ = orbit_average(Orbit.circular(402, 51.6), Conditions(date=w, phi_MV=gcr.phi_for_date(2015.2), kp=2,
                                                                    trapped_solar='max', components=comp))
        acc = {}
        for t, wt in habitat.sectors(habitat.ISS_INTERIOR):
            f = shielding.fold(r, min(t, 100.0))
            for sp in f.species():
                acc[sp] = acc.get(sp, 0) + wt * f.total(sp)
        for sp, v in acc.items():
            res[name + '|' + sp] = v
        res['E'] = r.E
    np.savez(out, **res)


def run(sp, N, lo, hi, out):
    from spacerad.g4.shell import _import_g4
    g4 = _import_g4()
    housing = 0.0
    NAME = {'H': 'proton', 'He': 'alpha', 'n': 'neutron', 'e-': 'e-', 'e+': 'e+', 'gamma': 'gamma', 'pi+': 'pi+',
            'pi-': 'pi-', 'mu+': 'mu+', 'mu-': 'mu-'}
    AN = 4 if sp == 'He' else 1
    EDEP = [0.0, 0.0]
    REC = []

    class Det(g4.G4VUserDetectorConstruction):
        def Construct(self):
            nist = g4.G4NistManager.Instance()
            vac, si, al = nist.FindOrBuildMaterial('G4_Galactic'), nist.FindOrBuildMaterial('G4_Si'), nist.FindOrBuildMaterial('G4_Al')
            self.ws = g4.G4Orb('World', (RS + 0.5) * g4.cm); self.wl = g4.G4LogicalVolume(self.ws, vac, 'World')
            self.wp = g4.G4PVPlacement(None, g4.G4ThreeVector(), self.wl, 'World', None, False, 0)
            self.keep = []
            if housing > 0:
                th = housing / 2.699
                hs = g4.G4Sphere('H', 2.6 * g4.cm, (2.6 + th) * g4.cm, 0, 2 * math.pi, 0, math.pi)
                hl = g4.G4LogicalVolume(hs, al, 'H'); hp = g4.G4PVPlacement(None, g4.G4ThreeVector(), hl, 'H', self.wl, False, 0)
                self.keep += [hs, hl, hp]
            self.dl = []
            for i, z in enumerate((0.75, -0.75)):
                s = g4.G4Tubs('D%d' % i, 0, 1.4852 * g4.cm, 0.01575 * g4.cm, 0, 2 * math.pi)
                l = g4.G4LogicalVolume(s, si, 'D%d' % i)
                p = g4.G4PVPlacement(None, g4.G4ThreeVector(0, 0, z * g4.cm), l, 'D%d' % i, self.wl, False, 0)
                self.keep += [s, p]; self.dl.append(l)
            return self.wp
        def ConstructSDandField(self):
            self.sd = [SD('d0', 0), SD('d1', 1)]
            for l, s in zip(self.dl, self.sd):
                g4.G4SDManager.GetSDMpointer().AddNewDetector(s); self.SetSensitiveDetector(l, s)
    class SD(g4.G4VSensitiveDetector):
        def __init__(self, name, i):
            super().__init__(name); self.i = i
        def ProcessHits(self, step, hist):
            EDEP[self.i] += step.GetTotalEnergyDeposit() / g4.MeV
            return True
    class Gen(g4.G4VUserPrimaryGeneratorAction):
        def __init__(self):
            super().__init__(); self.gun = g4.G4ParticleGun(1); self.rng = np.random.default_rng(int(os.environ.get('SEED', 11))); self.E = 0.0
        def flush(self):
            if EDEP[0] > 0 or EDEP[1] > 0:
                REC.append((self.E, EDEP[0], EDEP[1]))
            EDEP[0] = EDEP[1] = 0.0
        def GeneratePrimaries(self, event):
            self.flush()
            u = self.rng.random(5)
            E = lo * (hi / lo) ** u[0]; self.E = E
            cz = 2 * u[1] - 1; sz = math.sqrt(1 - cz * cz); ph = 2 * math.pi * u[2]
            rh = np.array([sz * math.cos(ph), sz * math.sin(ph), cz]); n = -rh
            a = np.array([1.0, 0, 0]) if abs(n[0]) < 0.9 else np.array([0, 1.0, 0])
            e1 = np.cross(n, a); e1 /= np.linalg.norm(e1); e2 = np.cross(n, e1)
            ct = math.sqrt(u[3]); s_ = math.sqrt(1 - ct * ct); ps = 2 * math.pi * u[4]
            d = ct * n + s_ * (math.cos(ps) * e1 + math.sin(ps) * e2)
            self.gun.SetParticlePosition(g4.G4ThreeVector(*(RS * rh)) * g4.cm)
            self.gun.SetParticleMomentumDirection(g4.G4ThreeVector(*d))
            self.gun.SetParticleEnergy(E * AN * g4.MeV)
            self.gun.GeneratePrimaryVertex(event)
    class Init(g4.G4VUserActionInitialization):
        def Build(self):
            self.gen = Gen(); self.SetUserAction(self.gen)
    rm = g4.G4RunManagerFactory.CreateRunManager(g4.G4RunManagerType.Serial)
    det = Det(); rm.SetUserInitialization(det)
    pl = g4.QBBC(); pl.SetDefaultCutValue(0.01 * g4.mm); rm.SetUserInitialization(pl)
    init = Init(); rm.SetUserInitialization(init)
    ui = g4.G4UImanager.GetUIpointer()
    for c in ('/control/verbose 0', '/run/verbose 0', '/event/verbose 0', '/process/verbose 0', '/process/had/verbose 0', '/process/em/verbose 0'):
        ui.ApplyCommand(c)
    rm.Initialize()
    init.gen.gun.SetParticleDefinition(g4.G4ParticleTable.GetParticleTable().FindParticle(NAME[sp]))
    t0 = time.time(); rm.BeamOn(N); init.gen.flush()
    a = np.array(REC, dtype=np.float32).reshape(-1, 3)
    np.savez_compressed(out, rec=np.array(REC, dtype=np.float32).reshape(-1, 3), N=N, lo=lo, hi=hi, RS=RS)
    print(sp, 'N', N, 'recorded', len(REC), '%.0f s' % (time.time() - t0), flush=True)
    os._exit(0)


def analyze(field_npz, d):
    from spacerad import shielding
    from spacerad.constants import ELEMENTS
    F = np.load(field_npz)
    E = F['E']
    K = 1.602176634e-13 / MASS_KG * 86400e6   # MeV/s to uGy/day
    KF = 1.602176634e-10 * 86400e6            # MeV/g per cm2 s to uGy/day
    st = shielding._stopping()
    for part in ('gcr', 'saa'):
        D = Dc = Hc = 0.0
        for sp, (key, frac) in SPEC.items():
            fn = os.path.join(d, sp + '.npz')
            if not os.path.exists(fn) or part + '|' + key not in F:
                continue
            z = np.load(fn)
            a = z['rec']
            w = (np.interp(np.log(a[:, 0]), np.log(E), F[part + '|' + key]) * frac * a[:, 0]
                 * np.log(float(z['hi']) / float(z['lo'])) * np.pi * float(z['RS']) ** 2 / float(z['N']))
            e1 = np.minimum(a[:, 1], D1[1])
            ok = e1 >= D1[0]
            co = ok & (a[:, 2] >= D2_MIN)
            L = np.minimum(SI_TO_WATER_LET * e1 * 1e3 / PATH_UM, LET_MAX)
            d1, dc, hc = (w * e1)[ok].sum() * K, (w * e1)[co].sum() * K, (w * e1 * q_icrp60(L))[co].sum() * K
            print('%-4s %-6s D %7.2f uGy(Si)/d  coincidence %6.2f  Q %.2f' % (part, sp, d1, dc, hc / max(dc, 1e-30)))
            D, Dc, Hc = D + d1, Dc + dc, Hc + hc
        fc = Dc / D
        Di = Hi = 0.0
        for sp in ELEMENTS[2:]:
            k = part + '|' + sp
            if k not in F or 'G4_Si|' + sp not in st:
                continue
            m = E >= 1e-3
            s_si = np.exp(np.interp(np.log(E), np.log(st['E']), np.log(np.maximum(st['G4_Si|' + sp], 1e-30))))
            s_w = np.exp(np.interp(np.log(E), np.log(st['E']), np.log(np.maximum(st['G4_WATER|' + sp], 1e-30))))
            Di += np.trapezoid((F[k] * s_si)[m], E[m]) * KF
            Hi += np.trapezoid((F[k] * s_si * q_icrp60(np.minimum(s_w * 0.1, LET_MAX)))[m], E[m]) * KF
        q = (Hc + fc * Hi) / (Dc + fc * Di)
        print('%s: D(Si) %.1f uGy/d, coincidence fraction %.2f, telescope mean Q %.2f (ions Z>=3: D %.1f), '
              'H = 1.23 Q D = %.0f uSv/d\n' % (part, D + Di, fc, q, Di, 1.23 * q * (D + Di)))


if __name__ == '__main__':
    cmd = sys.argv[1] if len(sys.argv) > 1 else ''
    if cmd == 'field':
        field(sys.argv[2])
    elif cmd == 'run':
        run(sys.argv[2], int(float(sys.argv[3])), float(sys.argv[4]), float(sys.argv[5]), sys.argv[6])
    elif cmd == 'analyze':
        analyze(sys.argv[2], sys.argv[3])
    else:
        sys.exit(__doc__)
