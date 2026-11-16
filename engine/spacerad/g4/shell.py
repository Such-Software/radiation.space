"""Geant4 (geant4_pybind) spherical-shell transport: what an isotropic external field becomes inside
a spacecraft wall.

Geometry: vacuum void of radius r_in surrounded by a shell of `material`, areal thickness t (g/cm^2).
Source: particles start on the outer surface and enter with a cosine-law (inward isotropic) angular
distribution, i.e. an isotropic external radiance. Scoring: track length of every particle that crosses
the void, binned by species and kinetic energy (per nucleon for nuclei) -> mean fluence in the void.

With N primaries of energy E sampled log-uniformly inside incident bin i:

    R[i, c, j] = pi * R_out^2 * TL[c, j] / (N * V_void * dE_j)          (units 1/MeV, or 1/(MeV/n))

so that   Phi_in(c, E'_j) = sum_i R[i, c, j] * integral_{bin i} Phi_out(E) dE

for omnidirectional fluxes Phi (cm^-2 s^-1 MeV^-1).  A transparent shell gives R = identity.

Requires geant4_pybind (pip install geant4_pybind) and the Geant4 data sets (see GEANT4.md in the engine directory).
"""
import math
import os
import time
import numpy as np

OUT_CATS = ['gamma', 'n', 'e-', 'e+', 'pi', 'mu'] + \
    ['H', 'He', 'Li', 'Be', 'B', 'C', 'N', 'O', 'F', 'Ne', 'Na', 'Mg', 'Al', 'Si', 'P', 'S', 'Cl', 'Ar',
     'K', 'Ca', 'Sc', 'Ti', 'V', 'Cr', 'Mn', 'Fe', 'Co', 'Ni']
OUT_EDGES = np.logspace(-9, 5, 141)   # MeV (MeV/n for nuclei), 10 bins per decade
INCIDENT = {   # name: (Z, A, label in spacerad)
    'p': (1, 1, 'H'), 'He': (2, 4, 'He'), 'C': (6, 12, 'C'), 'O': (8, 16, 'O'), 'Si': (14, 28, 'Si'),
    'Fe': (26, 56, 'Fe'), 'e-': (-1, 0, 'e-'), 'gamma': (0, 0, 'gamma'), 'n': (0, 1, 'n')}
_PDG_FIXED = {22: 0, 2112: 1, 11: 2, -11: 3, 211: 4, -211: 4, 13: 5, -13: 5, 2212: 6}


def _import_g4():
    if 'GEANT4_DATA_DIR' not in os.environ:
        raise RuntimeError('Set the Geant4 data-set environment variables first (source g4env.sh); '
                           'see GEANT4.md in the engine directory.')
    import geant4_pybind as g4
    return g4


def build_app(thickness_gcm2, material='G4_Al', r_in_cm=50.0, physics='QBBC', em='opt0', cut_mm=0.1,
              seed=12345, verbose=0):
    """Create (once per process) a Geant4 run manager with the shell geometry. Returns an App."""
    g4 = _import_g4()

    class Detector(g4.G4VUserDetectorConstruction):
        def __init__(self):
            super().__init__()
            self.keep = []

        def Construct(self):
            nist = g4.G4NistManager.Instance()
            vac = nist.FindOrBuildMaterial('G4_Galactic')
            mat = nist.FindOrBuildMaterial(material)
            rho = mat.GetDensity() / (g4.g / g4.cm3)
            t_cm = thickness_gcm2 / rho
            self.r_out = r_in_cm + t_cm
            ws = g4.G4Orb('World', (self.r_out + 1.0) * g4.cm)
            wl = g4.G4LogicalVolume(ws, vac, 'World')
            wp = g4.G4PVPlacement(None, g4.G4ThreeVector(), wl, 'World', None, False, 0)
            ss = g4.G4Sphere('Shell', r_in_cm * g4.cm, self.r_out * g4.cm, 0, 2 * math.pi, 0, math.pi)
            sl = g4.G4LogicalVolume(ss, mat, 'Shell')
            sp = g4.G4PVPlacement(None, g4.G4ThreeVector(), sl, 'Shell', wl, False, 0)
            vs = g4.G4Orb('Void', r_in_cm * g4.cm)
            vl = g4.G4LogicalVolume(vs, vac, 'Void')
            vp = g4.G4PVPlacement(None, g4.G4ThreeVector(), vl, 'Void', wl, False, 0)
            self.void_lv = vl
            self.keep += [ws, wl, wp, ss, sl, sp, vs, vl, vp]
            return wp

        def ConstructSDandField(self):
            self.sd = VoidSD('void')
            g4.G4SDManager.GetSDMpointer().AddNewDetector(self.sd)
            self.SetSensitiveDetector(self.void_lv, self.sd)

    class VoidSD(g4.G4VSensitiveDetector):
        def __init__(self, name):
            super().__init__(name)
            self.TL = np.zeros((len(OUT_CATS), len(OUT_EDGES) - 1))
            self.hits = np.zeros_like(self.TL)
            self.cache = {}

        def ProcessHits(self, step, hist):
            trk = step.GetTrack()
            pdg = trk.GetDefinition().GetPDGEncoding()
            ent = self.cache.get(pdg)
            if ent is None:
                if pdg in _PDG_FIXED:
                    ent = (_PDG_FIXED[pdg], 1)
                elif pdg > 1000000000:
                    Z = (pdg // 10000) % 1000
                    A = (pdg // 10) % 1000
                    ent = (5 + Z, A) if 1 <= Z <= 28 else (-1, 1)
                else:
                    ent = (-1, 1)
                self.cache[pdg] = ent
            c, A = ent
            if c < 0:
                return True
            E = step.GetPreStepPoint().GetKineticEnergy() / A    # MeV (per nucleon for nuclei)
            if E <= 1e-9:
                return True
            j = int((math.log10(E) + 9.0) * 10.0)
            if j >= 140:
                return True
            L = step.GetStepLength() / g4.cm
            self.TL[c, j] += L
            self.hits[c, j] += 1
            return True

    class Gen(g4.G4VUserPrimaryGeneratorAction):
        def __init__(self, det):
            super().__init__()
            self.det = det
            self.gun = g4.G4ParticleGun(1)
            self.rng = np.random.default_rng(seed)
            self.species = None
            self.lo = self.hi = 1.0
            self.A = 1
            self.defn = None

        def set_species(self, name):
            Z, A, _ = INCIDENT[name]
            tab = g4.G4ParticleTable.GetParticleTable()
            if name == 'p':
                d = tab.FindParticle('proton')
            elif name == 'e-':
                d = tab.FindParticle('e-')
            elif name == 'gamma':
                d = tab.FindParticle('gamma')
            elif name == 'n':
                d = tab.FindParticle('neutron')
            elif name == 'He':
                d = tab.FindParticle('alpha')
            else:
                d = g4.G4IonTable.GetIonTable().GetIon(Z, A, 0.0)
            self.defn = d
            self.A = max(A, 1) if Z >= 1 else 1
            self.gun.SetParticleDefinition(d)
            self.gun.SetParticleCharge(d.GetPDGCharge())

        def GeneratePrimaries(self, event):
            r = self.det.r_out * 1.000001
            u = self.rng.random(4)
            E = self.lo * (self.hi / self.lo) ** u[0]
            cz = 2 * u[1] - 1
            sz = math.sqrt(max(0.0, 1 - cz * cz))
            ph = 2 * math.pi * u[2]
            rh = np.array([sz * math.cos(ph), sz * math.sin(ph), cz])
            n = -rh
            a = np.array([1.0, 0, 0]) if abs(n[0]) < 0.9 else np.array([0, 1.0, 0])
            e1 = np.cross(n, a); e1 /= np.linalg.norm(e1)
            e2 = np.cross(n, e1)
            ct = math.sqrt(u[3]); st = math.sqrt(1 - ct * ct); ps = 2 * math.pi * self.rng.random()
            d = ct * n + st * (math.cos(ps) * e1 + math.sin(ps) * e2)
            self.gun.SetParticlePosition(g4.G4ThreeVector(*(r * rh)) * g4.cm)
            self.gun.SetParticleMomentumDirection(g4.G4ThreeVector(*d))
            self.gun.SetParticleEnergy(E * self.A * g4.MeV)
            self.gun.GeneratePrimaryVertex(event)

    class Init(g4.G4VUserActionInitialization):
        def __init__(self, det):
            super().__init__()
            self.det = det

        def Build(self):
            self.gen = Gen(self.det)
            self.SetUserAction(self.gen)

    g4.G4Random.setTheSeed(seed)
    rm = g4.G4RunManagerFactory.CreateRunManager(g4.G4RunManagerType.Serial)
    det = Detector()
    rm.SetUserInitialization(det)
    if physics == 'QBBC':
        pl = g4.QBBC()
    elif physics == 'FTFP_BERT':
        pl = g4.FTFP_BERT()
    else:
        pl = g4.QGSP_BIC()
    if em == 'opt4':
        pl.ReplacePhysics(g4.G4EmStandardPhysics_option4())
    pl.SetDefaultCutValue(cut_mm * g4.mm)
    rm.SetUserInitialization(pl)
    init = Init(det)
    rm.SetUserInitialization(init)
    ui = g4.G4UImanager.GetUIpointer()
    for c in ('/control/verbose 0', '/run/verbose 0', '/event/verbose 0', '/tracking/verbose 0',
              '/process/verbose 0', '/process/had/verbose 0', '/process/em/verbose 0'):
        ui.ApplyCommand(c)
    rm.Initialize()
    return App(g4, rm, det, init, pl, dict(thickness_gcm2=thickness_gcm2, material=material,
                                          r_in_cm=r_in_cm, physics=physics, em=em, cut_mm=cut_mm, seed=seed))


class App:
    def __init__(self, g4, rm, det, init, pl, meta):
        self.g4, self.rm, self.det, self.init, self.pl, self.meta = g4, rm, det, init, pl, meta

    @property
    def sd(self):
        return self.det.sd

    def run_bin(self, species, E_lo, E_hi, n):
        """Run n primaries of `species` with E (per nucleon) log-uniform in [E_lo, E_hi].
        Returns (TL, hits) arrays (n_out_cats, n_out_bins)."""
        gen = self.init.gen
        gen.set_species(species)
        gen.lo, gen.hi = E_lo, E_hi
        self.sd.TL[:] = 0; self.sd.hits[:] = 0
        self.rm.BeamOn(int(n))
        return self.sd.TL.copy(), self.sd.hits.copy()

    def response(self, TL, n):
        r_out = self.det.r_out
        r_in = self.meta['r_in_cm']
        V = 4.0 / 3.0 * math.pi * r_in ** 3
        dE = np.diff(OUT_EDGES)
        return math.pi * r_out ** 2 * TL / (n * V * dE[None, :])

    def stopping_powers(self, material, E):
        """Total (electronic+nuclear) mass stopping power (no e+-) in `material`, MeV cm^2/g, per out-category
        for charged categories (nuclei at E per nucleon with the most abundant isotope)."""
        g4 = self.g4
        from ..constants import MASS_NUMBER
        self.rm.BeamOn(0)          # builds physics tables
        calc = g4.G4EmCalculator()
        mat = g4.G4NistManager.Instance().FindOrBuildMaterial(material)
        rho = mat.GetDensity() / (g4.g / g4.cm3)
        tab = g4.G4ParticleTable.GetParticleTable()
        out = {}
        for k, c in enumerate(OUT_CATS):
            if c in ('gamma', 'n', 'e-', 'e+'):   # e+-: G4EmCalculator segfaults above ~1 GeV in these
                continue                            # bindings; spacerad.shielding uses ICRU-37 instead
            if c == 'mu':
                d, A = tab.FindParticle('mu-'), 1
            elif c == 'pi':
                d, A = tab.FindParticle('pi+'), 1
            elif c == 'H':
                d, A = tab.FindParticle('proton'), 1
            elif c == 'He':
                d, A = tab.FindParticle('alpha'), 4
            else:
                Z = k - 5
                A = MASS_NUMBER[Z]
                d = g4.G4IonTable.GetIonTable().GetIon(Z, A, 0.0)
            s = []
            if os.environ.get('SPACERAD_G4_DEBUG'):
                print('dedx', material, c, flush=True)
            for e in E:
                try:
                    v = calc.ComputeTotalDEDX(e * A * g4.MeV, d, mat) / (g4.MeV / g4.cm)
                except Exception:
                    v = float('nan')
                s.append(v / rho)
            out[c] = np.array(s)
        return out


def run_matrix(app, species, inc_edges, n_per_bin, log=None, time_budget_s=None):
    """Response matrix for one incident species over incident bins `inc_edges`."""
    nb = len(inc_edges) - 1
    R = np.zeros((nb, len(OUT_CATS), len(OUT_EDGES) - 1))
    H = np.zeros_like(R)
    N = np.zeros(nb)
    for i in range(nb):
        n = int(n_per_bin(inc_edges[i]) if callable(n_per_bin) else n_per_bin)
        t0 = time.time()
        TL, hits = app.run_bin(species, inc_edges[i], inc_edges[i + 1], n)
        R[i] = app.response(TL, n)
        H[i] = hits
        N[i] = n
        if log:
            log('%s t=%g bin %d/%d [%.3g,%.3g] n=%d %.1fs' % (species, app.meta['thickness_gcm2'], i + 1, nb,
                                                              inc_edges[i], inc_edges[i + 1], n, time.time() - t0))
    return R, H, N
