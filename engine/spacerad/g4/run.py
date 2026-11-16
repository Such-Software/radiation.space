"""Direct Geant4 run driven by a spacerad environment: primaries are drawn from a spacerad Result
(all species and components), enter isotropically from a sphere enclosing the geometry, and the
track-length fluence spectra and the absorbed dose are tallied in a target volume.

Geometry: either the built-in spherical shell (wall material/thickness, target sphere of chosen
material inside) or a user GDML file (world = everything; target = a named logical volume).

Normalization: for an isotropic omnidirectional flux Phi (cm^-2 s^-1) the rate of particles entering a
sphere of radius R is pi R^2 Phi, so each primary stands for dt = 1 / (pi R^2 Phi_tot) seconds.
Optional energy biasing (sampling density ~ Phi(E) E^(1+beta) in ln E) is compensated by primary
weights, which Geant4 propagates to secondaries.
"""
import math
import time
import numpy as np

from .shell import OUT_CATS, OUT_EDGES, _PDG_FIXED, _import_g4
from ..constants import ELEMENTS, MASS_NUMBER

DEFAULT_EMIN = {'gamma': 1e-2, 'n': 1e-8, 'e-': 0.05, 'e+': 0.05}   # hadrons/ions: 1 MeV(/n)


class Source:
    """Discrete sampler over (species, energy) built from a spacerad Result."""

    def __init__(self, res, species=None, emin=None, emax=1e5, beta=0.0):
        emin = emin or {}
        E = res.E
        self.items = []
        tot = 0.0
        gsum = 0.0
        for sp in (species or res.species()):
            if sp in ('pi', 'mu'):
                continue
            lo = emin.get(sp, DEFAULT_EMIN.get(sp, 1.0))
            m = (E >= lo) & (E <= emax)
            if m.sum() < 3:
                continue
            Es = E[m]
            F = res.total(sp)[m]
            if not np.any(F > 0):
                continue
            lnE = np.log(Es)
            f = F * Es                                   # density in ln E (true)
            g = f * (Es / Es[0]) ** beta                 # sampling density
            ftot = np.trapezoid(f, lnE)
            gtot = np.trapezoid(g, lnE)
            cdf = np.concatenate([[0], np.cumsum(0.5 * (g[1:] + g[:-1]) * np.diff(lnE))])
            self.items.append(dict(sp=sp, lnE=lnE, f=f, g=g, cdf=cdf / cdf[-1], ftot=ftot, gtot=gtot))
            tot += ftot
            gsum += gtot
        self.phi_tot = tot
        self.gsum = gsum
        self.p = np.array([it['gtot'] / gsum for it in self.items])
        self.cp = np.cumsum(self.p)

    def sample(self, rng):
        k = min(int(np.searchsorted(self.cp, rng.random())), len(self.items) - 1)
        it = self.items[k]
        u = rng.random()
        j = min(int(np.searchsorted(it['cdf'], u)) - 1, len(it['lnE']) - 2)
        j = max(j, 0)
        c0, c1 = it['cdf'][j], it['cdf'][j + 1]
        x = it['lnE'][j] + (u - c0) / max(c1 - c0, 1e-300) * (it['lnE'][j + 1] - it['lnE'][j])
        f = np.interp(x, it['lnE'], it['f'])
        g = np.interp(x, it['lnE'], it['g'])
        w = (f / self.phi_tot) / (self.p[k] * g / it['gtot'])
        return it['sp'], float(np.exp(x)), float(w)

    def summary(self):
        return {it['sp']: it['ftot'] for it in self.items}


def run(res, n_primaries, thickness_gcm2=10.0, material='G4_Al', r_in_cm=50.0, target_material='G4_WATER',
        target_radius_cm=10.0, gdml=None, target_lv=None, physics='QBBC', cut_mm=0.1, beta=0.0, emin=None,
        seed=1, log=print):
    g4 = _import_g4()
    src = Source(res, emin=emin, beta=beta)
    if log:
        log('source: Phi_tot = %.4g cm^-2 s^-1 over %d species' % (src.phi_tot, len(src.items)))

    class Det(g4.G4VUserDetectorConstruction):
        def __init__(self):
            super().__init__()
            self.keep = []

        def Construct(self):
            nist = g4.G4NistManager.Instance()
            if gdml:
                self.parser = g4.G4GDMLParser()
                self.parser.Read(gdml, False)
                wp = self.parser.GetWorldVolume()
                wl = wp.GetLogicalVolume()
                lvs = g4.G4LogicalVolumeStore.GetInstance()
                self.target = lvs.GetVolume(target_lv)
                bmin, bmax = g4.G4ThreeVector(), g4.G4ThreeVector()
                wl.GetSolid().BoundingLimits(bmin, bmax)
                ext = max(abs(bmin.x()), abs(bmin.y()), abs(bmin.z()), bmax.x(), bmax.y(), bmax.z()) / g4.cm
                # source sphere must lie inside the world: use the inscribed sphere of the world box
                self.R_src = 0.999 * min(-bmin.x(), -bmin.y(), -bmin.z(), bmax.x(), bmax.y(), bmax.z()) / g4.cm
                self.keep += [wp, wl]
                if log:
                    log('GDML world extent %.1f cm, source sphere R = %.1f cm' % (ext, self.R_src))
                return wp
            vac = nist.FindOrBuildMaterial('G4_Galactic')
            mat = nist.FindOrBuildMaterial(material)
            tmat = nist.FindOrBuildMaterial(target_material)
            t_cm = thickness_gcm2 / (mat.GetDensity() / (g4.g / g4.cm3))
            r_out = r_in_cm + t_cm
            self.R_src = r_out * 1.000001
            ws = g4.G4Orb('World', (r_out + 1.0) * g4.cm)
            wl = g4.G4LogicalVolume(ws, vac, 'World')
            wp = g4.G4PVPlacement(None, g4.G4ThreeVector(), wl, 'World', None, False, 0)
            ss = g4.G4Sphere('Shell', r_in_cm * g4.cm, r_out * g4.cm, 0, 2 * math.pi, 0, math.pi)
            sl = g4.G4LogicalVolume(ss, mat, 'Shell')
            sp = g4.G4PVPlacement(None, g4.G4ThreeVector(), sl, 'Shell', wl, False, 0)
            ts = g4.G4Orb('Target', target_radius_cm * g4.cm)
            tl = g4.G4LogicalVolume(ts, tmat, 'Target')
            tp = g4.G4PVPlacement(None, g4.G4ThreeVector(), tl, 'Target', wl, False, 0)
            self.target = tl
            self.keep += [ws, wl, wp, ss, sl, sp, ts, tl, tp]
            return wp

        def ConstructSDandField(self):
            self.sd = SD('target')
            g4.G4SDManager.GetSDMpointer().AddNewDetector(self.sd)
            self.SetSensitiveDetector(self.target, self.sd)

    class SD(g4.G4VSensitiveDetector):
        def __init__(self, name):
            super().__init__(name)
            self.TL = np.zeros((len(OUT_CATS), len(OUT_EDGES) - 1))
            self.TL2 = np.zeros_like(self.TL)
            self.edep = 0.0
            self.edep2 = 0.0
            self.ev_edep = 0.0
            self.cache = {}

        def ProcessHits(self, step, hist):
            trk = step.GetTrack()
            w = trk.GetWeight()
            ed = step.GetTotalEnergyDeposit()
            if ed > 0:
                self.ev_edep += ed / g4.MeV * w
            pdg = trk.GetDefinition().GetPDGEncoding()
            ent = self.cache.get(pdg)
            if ent is None:
                if pdg in _PDG_FIXED:
                    ent = (_PDG_FIXED[pdg], 1)
                elif pdg > 1000000000:
                    Z = (pdg // 10000) % 1000; A = (pdg // 10) % 1000
                    ent = (5 + Z, A) if 1 <= Z <= 28 else (-1, 1)
                else:
                    ent = (-1, 1)
                self.cache[pdg] = ent
            c, A = ent
            if c < 0:
                return True
            E = step.GetPreStepPoint().GetKineticEnergy() / g4.MeV / A
            if E <= 1e-9:
                return True
            j = int((math.log10(E) + 9.0) * 10.0)
            if j < 140:
                self.TL[c, j] += step.GetStepLength() / g4.cm * w
            return True

    class Ev(g4.G4UserEventAction):
        def __init__(self, sd_getter):
            super().__init__()
            self.get = sd_getter

        def EndOfEventAction(self, event):
            sd = self.get()
            sd.edep += sd.ev_edep
            sd.edep2 += sd.ev_edep ** 2
            sd.ev_edep = 0.0

    class Gen(g4.G4VUserPrimaryGeneratorAction):
        def __init__(self, det):
            super().__init__()
            self.det = det
            self.gun = g4.G4ParticleGun(1)
            self.rng = np.random.default_rng(seed)
            self.defs = {}

        def definition(self, sp):
            if sp not in self.defs:
                tab = g4.G4ParticleTable.GetParticleTable()
                if sp in ('gamma', 'e-', 'e+'):
                    d, A = tab.FindParticle(sp), 1
                elif sp == 'n':
                    d, A = tab.FindParticle('neutron'), 1
                elif sp == 'H':
                    d, A = tab.FindParticle('proton'), 1
                elif sp == 'He':
                    d, A = tab.FindParticle('alpha'), 4
                else:
                    Z = ELEMENTS.index(sp) + 1
                    A = MASS_NUMBER[Z]
                    d = g4.G4IonTable.GetIonTable().GetIon(Z, A, 0.0)
                self.defs[sp] = (d, A)
            return self.defs[sp]

        def GeneratePrimaries(self, event):
            sp, E, w = src.sample(self.rng)
            d, A = self.definition(sp)
            self.gun.SetParticleDefinition(d)
            self.gun.SetParticleCharge(d.GetPDGCharge())
            r = self.det.R_src
            u = self.rng.random(4)
            cz = 2 * u[0] - 1; sz = math.sqrt(max(0.0, 1 - cz * cz)); ph = 2 * math.pi * u[1]
            rh = np.array([sz * math.cos(ph), sz * math.sin(ph), cz])
            nn = -rh
            a = np.array([1.0, 0, 0]) if abs(nn[0]) < 0.9 else np.array([0, 1.0, 0])
            e1 = np.cross(nn, a); e1 /= np.linalg.norm(e1); e2 = np.cross(nn, e1)
            ct = math.sqrt(u[2]); st = math.sqrt(1 - ct * ct); ps = 2 * math.pi * u[3]
            dv = ct * nn + st * (math.cos(ps) * e1 + math.sin(ps) * e2)
            self.gun.SetParticlePosition(g4.G4ThreeVector(*(r * rh)) * g4.cm)
            self.gun.SetParticleMomentumDirection(g4.G4ThreeVector(*dv))
            self.gun.SetParticleEnergy(E * A * g4.MeV)
            self.gun.GeneratePrimaryVertex(event)
            event.GetPrimaryVertex(0).GetPrimary(0).SetWeight(w)

    class Init(g4.G4VUserActionInitialization):
        def __init__(self, det):
            super().__init__()
            self.det = det

        def Build(self):
            self.gen = Gen(self.det)
            self.ev = Ev(lambda: self.det.sd)
            self.SetUserAction(self.gen)
            self.SetUserAction(self.ev)

    g4.G4Random.setTheSeed(seed)
    rm = g4.G4RunManagerFactory.CreateRunManager(g4.G4RunManagerType.Serial)
    det = Det()
    rm.SetUserInitialization(det)
    pl = {'QBBC': g4.QBBC, 'FTFP_BERT': g4.FTFP_BERT, 'QGSP_BIC': g4.QGSP_BIC}[physics]()
    pl.SetDefaultCutValue(cut_mm * g4.mm)
    rm.SetUserInitialization(pl)
    init = Init(det)
    rm.SetUserInitialization(init)
    ui = g4.G4UImanager.GetUIpointer()
    for c in ('/control/verbose 0', '/run/verbose 0', '/event/verbose 0', '/tracking/verbose 0',
              '/process/verbose 0', '/process/had/verbose 0', '/process/em/verbose 0'):
        ui.ApplyCommand(c)
    rm.Initialize()
    t0 = time.time()
    done = 0
    chunk = max(100, int(n_primaries) // 20)
    while done < n_primaries:
        k = min(chunk, int(n_primaries) - done)
        rm.BeamOn(k)
        done += k
        if log:
            log('  %d / %d primaries, %.0f s' % (done, n_primaries, time.time() - t0))
    sd = det.sd
    T = done / (math.pi * det.R_src ** 2 * src.phi_tot)           # seconds of exposure represented
    V = det.target.GetSolid().GetCubicVolume() / g4.cm3
    mass_kg = det.target.GetMass(False, False) / g4.kg
    dE = np.diff(OUT_EDGES)
    flux = sd.TL / (V * T * dE[None, :])                             # cm^-2 s^-1 MeV^-1 (omni)
    mev_to_J = 1.602176634e-13
    dose = sd.edep * mev_to_J / mass_kg / T if mass_kg > 0 else float('nan')
    var = max(sd.edep2 / done - (sd.edep / done) ** 2, 0.0)
    dose_err = math.sqrt(var / done) * done * mev_to_J / mass_kg / T if mass_kg > 0 else float('nan')
    return dict(flux=flux, cats=OUT_CATS, edges=OUT_EDGES, exposure_s=T, dose_Gy_s=dose,
                dose_err_Gy_s=dose_err, target_mass_kg=mass_kg, target_volume_cm3=V,
                source=src.summary(), phi_tot=src.phi_tot, n=done, cpu_s=time.time() - t0)
