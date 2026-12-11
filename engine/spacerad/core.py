"""Assemble all components into spectra at a point, along an orbit, or in interplanetary space."""
from dataclasses import dataclass, field
from datetime import datetime, timezone
import numpy as np

from .constants import (R_EARTH_KM, MASS_NUMBER, ELEMENTS, M_E, rigidity_GV, symbol)
from . import gcr, sep, trapped, albedo, photons, plasma, geomag, acr, jovian, solar_neutrons
from .orbit import decimal_year, sun_eci, jd

DEFAULT_E = np.logspace(-7, 5, 601)     # MeV (MeV/n for nuclei); 50 points per decade
ION_SPECIES = ELEMENTS                  # 'H' .. 'Ni'
ALL_SPECIES = ['gamma', 'n', 'e-', 'e+', 'pi', 'mu'] + ION_SPECIES
UNITS = {'gamma': 'MeV', 'n': 'MeV', 'e-': 'MeV', 'e+': 'MeV', 'H': 'MeV'}
ALL_COMPONENTS = ('gcr', 'acr', 'jovian', 'sep', 'solar_n', 'trapped', 'trapped_acr', 'albedo', 'secondary',
                  'cxb', 'solar', 'flare', 'flare_hxr', 'flare_lines', 'solar_wind', 'geo_plasma')


@dataclass
class Conditions:
    """Environmental drivers.  Leave phi_MV=None to take it from `date` (the bundled monthly table, from
    February 1951 to its newest month; gcr.phi_for_date raises outside it)."""
    date: datetime = field(default_factory=lambda: datetime(2025, 1, 1, tzinfo=timezone.utc))
    phi_MV: float = None
    kp: float = 2.0
    trapped_solar: str = 'auto'           # 'min' | 'max' | 'auto' (max if phi > 650 MV)
    sep_event: object = None              # key of sep.EVENTS, a measured spectrum dict (sep_mode 'rate';
                                          # see spacerad.sep), or None
    sep_mode: str = 'peak'                # 'peak' | 'average' | 'fluence' | 'rate' (measured spectrum)
    sep_duration_h: float = None
    flare: str = None                     # GOES class, e.g. 'X1'
    geo_plasma: str = None                # 'worst' to include ECSS worst-case GEO plasma
    open_above_L5: bool = True            # ECSS / Stassinopoulos & King
    field_epoch: float = None             # decimal year for IGRF cutoff/L (default: date)
    trapped_field_epoch: float = None     # None -> native epochs: AP8MIN 1964, AP8MAX 1970 (as used by
                                          # Armstrong & Colborn 2000), AE8 1960 (~JC60, ECSS Table 9-1)
    trapped_correction: str = 'none'      # 'none' | 'armstrong2000' (x2 p>15 MeV below 2000 km). Off by
                                          # default since 2026-12-11: on the ISS orbit it put the trapped dose
                                          # 1.6 to 1.7 times above DOSTEL (Berger et al. 2020, Table 2)
    saa_drift: bool = True                # shift AP8/AE8 maps 0.3 deg/yr west from their epoch to `date`
    trapped_override: dict = None         # {'p': (E, F), 'e': (E, F)}: orbit-averaged omni spectra from
                                          # another model (e.g. AE9/AP9 IRENE output) replace AP8/AE8
    neutron_model: str = 'ogo6'           # 'ogo6' (default, measurement-anchored) | 'kole2015'
    acr: bool = True                      # anomalous cosmic rays (He, N, O, Ne, Mg, Si, S, Ar)
    jovian: bool = True                   # Jovian electrons (quiet-time 0.2-30 MeV interplanetary e-)
    solar_neutrons: object = None         # None | '1982jun03' | '2003oct28' | scale factor (x Chupp 1990);
                                          # flux mode follows sep_mode / sep_duration_h ('rate': as 'peak')
    Dp_nPa: float = 2.0
    Bz_nT: float = 0.0
    components: tuple = ALL_COMPONENTS
    max_Z: int = 28

    def phi(self):
        """Modulation potential (MV): phi_MV if given, otherwise the Usoskin et al. (2017) value for `date`."""
        if self.phi_MV is not None:
            return float(self.phi_MV)
        return gcr.phi_for_date(decimal_year(self.date))

    def trapped_model(self):
        """'min' or 'max': which AP8/AE8 version applies ('auto' switches at phi = 650 MV)."""
        if self.trapped_solar in ('min', 'max'):
            return self.trapped_solar
        return 'max' if self.phi() > 650.0 else 'min'

    def epoch(self):
        """Decimal year of the IGRF field used for cutoffs and L (field_epoch, or the date)."""
        return self.field_epoch if self.field_epoch is not None else decimal_year(self.date)

    def trapped_epoch(self, species):
        """Decimal year of the field used to look up AP8/AE8 for species 'p' or 'e': the models'
        native epochs unless trapped_field_epoch is set."""
        if self.trapped_field_epoch is not None:
            return float(self.trapped_field_epoch)
        if species == 'p':
            return 1970.0 if self.trapped_model() == 'max' else 1964.0
        return 1960.0


class Result:
    """Spectra container. data[species][component] -> array (nE,) of omni flux
    (cm^-2 s^-1 MeV^-1; per MeV/n for nuclei Z>=2; SEP 'fluence' mode: cm^-2 MeV^-1)."""

    def __init__(self, E, meta=None):
        self.E = E
        self.data = {}
        self.meta = meta or {}
        self.flags = []

    def add(self, sp, comp, arr):
        """Add the spectrum `arr` (on self.E) to component `comp` of species `sp`."""
        d = self.data.setdefault(sp, {})
        d[comp] = d.get(comp, 0.0) + arr

    def total(self, sp):
        """Sum over components for species `sp` (zeros if the species is absent)."""
        return sum(self.data.get(sp, {}).values()) if sp in self.data else np.zeros_like(self.E)

    def species(self):
        """Species present, in the canonical order of ALL_SPECIES."""
        return [s for s in ALL_SPECIES if s in self.data]

    def components(self, sp):
        """Component names present for species `sp`."""
        return list(self.data.get(sp, {}).keys())

    def _get(self, sp, comp):
        return self.total(sp) if comp is None else self.data.get(sp, {}).get(comp, np.zeros_like(self.E))

    def integral(self, sp, Emin, Emax=np.inf, comp=None):
        """Flux of species `sp` between Emin and Emax (MeV; MeV/n for nuclei), cm^-2 s^-1, for one
        component or (comp=None) all of them."""
        return self.binned([Emin, min(Emax, self.E[-1])], sp, comp)[0]

    def binned(self, edges, sp, comp=None, npt=24):
        """Integrate over energy bins -> particles cm^-2 s^-1 per bin."""
        F = np.maximum(self._get(sp, comp), 1e-300)
        lE, lF = np.log(self.E), np.log(F)
        out = []
        for a, b in zip(edges[:-1], edges[1:]):
            a, b = max(a, self.E[0]), min(b, self.E[-1])
            if b <= a:
                out.append(0.0); continue
            la, lb = np.log(a), np.log(b)
            inner = lE[(lE > la) & (lE < lb)]
            x = np.concatenate([[la], inner, [lb]])
            if len(x) < npt:  # refine narrow bins
                x = np.union1d(x, np.linspace(la, lb, npt))
            f = np.exp(np.interp(x, lE, lF))
            f[f < 1e-250] = 0.0
            out.append(np.trapezoid(f * np.exp(x), x))
        return np.array(out)

    def table(self, edges, species=None, by_component=True):
        """Rows (species, component, E_lo, E_hi, flux per bin) for the given bin edges."""
        rows = []
        for sp in (species or self.species()):
            comps = self.components(sp) if by_component else [None]
            for c in comps:
                v = self.binned(edges, sp, c)
                for a, b, x in zip(edges[:-1], edges[1:], v):
                    rows.append((sp, c or 'total', a, b, x))
            if by_component and len(self.components(sp)) > 1:
                v = self.binned(edges, sp, None)
                for a, b, x in zip(edges[:-1], edges[1:], v):
                    rows.append((sp, 'total', a, b, x))
        return rows

    def to_csv(self, path, edges=None, species=None):
        """Write the binned table, with the run metadata and flags as comment lines."""
        edges = np.logspace(-6, 5, 23) if edges is None else edges
        with open(path, 'w') as f:
            f.write('# spacerad output. Energies MeV (nuclei Z>=2: MeV/nucleon). '
                    'Flux = omnidirectional, particles cm^-2 s^-1 integrated over the bin.\n')
            for k, v in self.meta.items():
                f.write('# %s: %s\n' % (k, v))
            for fl in self.flags:
                f.write('# FLAG: %s\n' % fl)
            f.write('species,component,E_lo,E_hi,flux\n')
            for r in self.table(edges, species):
                f.write('%s,%s,%.5g,%.5g,%.5e\n' % r)

    def to_csv_differential(self, path, species=None):
        """Write the differential spectra, one column per species and component."""
        sps = species or self.species()
        cols = []
        for sp in sps:
            for c in self.components(sp):
                cols.append((sp, c))
        with open(path, 'w') as f:
            f.write('# differential omni flux, cm^-2 s^-1 MeV^-1 (nuclei: per MeV/n)\n')
            for k, v in self.meta.items():
                f.write('# %s: %s\n' % (k, v))
            f.write('E_MeV,' + ','.join('%s:%s' % c for c in cols) + '\n')
            for i, e in enumerate(self.E):
                f.write('%.5g,' % e + ','.join('%.4e' % self.data[s][c][i] for s, c in cols) + '\n')


def _rig_electron(E):
    return np.sqrt(E * (E + 2 * M_E)) * 1e-3


def _accumulate(res, sp, comp, arr2d, w):
    """arr2d (npos, nE) weighted average over positions -> res."""
    res.add(sp, comp, np.average(arr2d, axis=0, weights=w))


def evaluate_points(alt_km, lat_deg, lon_deg, cond, E=DEFAULT_E, sun_angle=None, eclipsed=None,
                    r_sun_AU=None, weights=None, res=None, keep_series=False):
    """Environment at geocentric positions; returns a position-averaged Result (weights) and
    optional per-point series of a few integral quantities."""
    alt = np.atleast_1d(np.asarray(alt_km, float))
    lat = np.atleast_1d(np.asarray(lat_deg, float)) * np.ones_like(alt)
    lon = np.atleast_1d(np.asarray(lon_deg, float)) * np.ones_like(alt)
    n = len(alt)
    w = np.ones(n) if weights is None else np.asarray(weights, float)
    if res is None:
        res = Result(E)
    comps = set(cond.components)
    phi = cond.phi()
    if r_sun_AU is None:
        _, r_sun_AU = sun_eci(jd(cond.date))
    r_AU = float(np.mean(r_sun_AU))
    r_km = R_EARTH_KM + alt

    # --- magnetosphere geometry
    if sun_angle is None:
        inside = r_km / R_EARTH_KM < geomag.magnetopause_r(np.pi / 2, cond.Dp_nPa, cond.Bz_nT)
    else:
        inside = r_km / R_EARTH_KM < geomag.magnetopause_r(np.asarray(sun_angle), cond.Dp_nPa, cond.Bz_nT)
    L, bb0, mlat = geomag.L_BB0(alt, lat, lon, cond.epoch())
    Rc = np.where(inside, geomag.cutoff_rigidity(L, cond.kp, cond.open_above_L5), 0.0)
    openf = geomag.open_sky_fraction(r_km)
    sunlit = np.ones(n, bool) if eclipsed is None else ~np.asarray(eclipsed)

    # --- charged particles from outside the magnetosphere (GCR, SEP) with cutoff + shadow
    for Z in range(1, cond.max_Z + 1):
        sp = symbol(Z); A = MASS_NUMBER[Z]
        R = rigidity_GV(E, Z, A)
        T = geomag.transmission(R[None, :], Rc[:, None]) * openf[:, None]
        if 'gcr' in comps:
            j = gcr.gcr_intensity(Z, E, phi, 1.0)
            _accumulate(res, sp, 'gcr', 4 * np.pi * j[None, :] * T, w)
        if 'acr' in comps and cond.acr and Z in acr.ACR_RATIO:
            Ta = geomag.transmission(acr.rigidity(Z, A, E)[None, :], Rc[:, None]) * openf[:, None]
            _accumulate(res, sp, 'acr', 4 * np.pi * acr.intensity(Z, E, phi, 1.0)[None, :] * Ta, w)
        if 'sep' in comps and cond.sep_event and Z in sep.SEP_ABUND:
            f = sep.ion_spectrum(Z, cond.sep_event, E, mode=cond.sep_mode,
                                 duration_h=cond.sep_duration_h, r_AU=1.0)  # near-Earth: 1 AU reference
            _accumulate(res, sp, 'sep', f[None, :] * T, w)
    _sep_flags(res, cond)
    if 'gcr' in comps or 'jovian' in comps:
        Te = geomag.transmission(_rig_electron(E)[None, :], Rc[:, None], 6.0) * openf[:, None]
    if 'gcr' in comps:
        _accumulate(res, 'e-', 'gcr', 4 * np.pi * gcr.force_field(-1, E, phi)[None, :] * Te, w)
    if 'jovian' in comps and cond.jovian:
        conn = jovian.factor_for(cond.date, r_AU)
        _accumulate(res, 'e-', 'jovian', 4 * np.pi * jovian.intensity(E, r_AU, conn)[None, :] * Te, w)
        res.meta['jovian_connection'] = '%.2f' % conn
    if 'solar_n' in comps and cond.solar_neutrons:
        sn = solar_neutrons.spectrum(E, cond.solar_neutrons, r_AU, cond.sep_mode, cond.sep_duration_h)
        _accumulate(res, 'n', 'solar_n', sn[None, :] * sunlit[:, None], w)

    # --- trapped belts (B/B0, L from the model's native field epoch unless overridden)
    trapped_LB = {}
    if 'trapped' in comps and cond.trapped_override:
        for sp, key in (('H', 'p'), ('e-', 'e')):
            if key in cond.trapped_override:
                Eo, Fo = (np.asarray(x, float) for x in cond.trapped_override[key])
                lf = np.interp(np.log(E), np.log(Eo), np.log(np.maximum(Fo, 1e-300)), left=-1e3, right=-1e3)
                f = np.where(lf > -600, np.exp(lf), 0.0)
                _accumulate(res, sp, 'trapped', f[None, :] * inside[:, None], w)
        res.flags.append('Trapped spectra supplied by the user (trapped_override) replace AP8/AE8.')
    elif 'trapped' in comps and not trapped.HAVE_IRBEM:
        res.flags.append('SpacePy/IRBEM not installed: trapped belts (AP8/AE8) skipped. pip install spacepy.')
    elif 'trapped' in comps:
        sol = cond.trapped_model()
        for sp, key in (('H', 'p'), ('e-', 'e')):
            ep = cond.trapped_epoch(key)
            dlon = trapped.SAA_DRIFT_DEG_PER_YR * (cond.epoch() - ep) if cond.saa_drift else 0.0
            Lt, bt = (L, bb0) if (abs(ep - cond.epoch()) < 1e-6 and dlon == 0) else \
                geomag.L_BB0(alt, lat, lon + dlon, ep)[:2]
            f = trapped.trapped_flux(key, E, bt, Lt, sol) * inside[:, None]
            if key == 'p' and cond.trapped_correction == 'armstrong2000':
                f = f * trapped.armstrong_factor(E, alt)
            _accumulate(res, sp, 'trapped', f, w)
            trapped_LB[key] = (Lt, bt)
        if cond.trapped_correction == 'armstrong2000' and np.any(alt < 3000):
            res.flags.append('AP8 protons below 2000 km multiplied by 2 above 15 MeV (Armstrong & Colborn 2000 '
                             'flight-data calibration, +-25 %); below 15 MeV AP8 is uncorrected and unvalidated.')

    if 'trapped_acr' in comps:
        for Z in trapped.TACR_RATIO:
            _accumulate(res, symbol(Z), 'trapped_acr', trapped.trapped_acr(Z, E, L, alt, phi) * inside[:, None], w)

    # --- atmosphere-generated secondaries
    if 'albedo' in comps:
        _accumulate(res, 'n', 'albedo', albedo.albedo_neutrons_orbit(E, alt, mlat, phi, cond.kp, cond.neutron_model), w)
        _accumulate(res, 'gamma', 'albedo', albedo.albedo_photons(E, alt, np.where(Rc > 0, Rc, 0.5), phi), w)
        if cond.neutron_model == 'kole2015' and np.any(np.abs(mlat) < 50) and np.any(np.abs(mlat) > 40):
            res.flags.append('Kole (2015) albedo-neutron latitude dependence is a near-step at ~45-50 deg '
                             'magnetic latitude; mid-latitude values are coarse.')
    if 'secondary' in comps:
        leo = (alt < 2000.0) & inside
        if leo.any():
            # splash (from below) + re-entrant (from above): treat as 4 pi isotropic intensity
            fac = (4 * np.pi * leo)[:, None]
            _accumulate(res, 'H', 'secondary', albedo.secondary_protons(E)[None, :] * fac, w)
            _accumulate(res, 'e-', 'secondary', albedo.secondary_electrons(E)[None, :] * fac, w)
            _accumulate(res, 'e+', 'secondary', albedo.secondary_electrons(E, True)[None, :] * fac, w)
            if np.any(Rc[leo] < 10.4):
                res.flags.append('Secondary p/e+/e- use the Mizuno (2004) low-latitude (Rc>~10 GV) '
                                 'spectra; at lower cutoffs the true secondary flux is higher.')

    # --- photons
    if 'cxb' in comps:
        _accumulate(res, 'gamma', 'cxb', 4 * np.pi * photons.cxb_intensity(E)[None, :] * openf[:, None], w)
    if 'solar' in comps:
        _accumulate(res, 'gamma', 'solar', photons.solar_blackbody(E, r_AU)[None, :] * sunlit[:, None], w)
    if 'flare' in comps and cond.flare:
        _accumulate(res, 'gamma', 'flare', photons.flare_xray(E, cond.flare, r_AU)[None, :] * sunlit[:, None], w)
    if 'flare_hxr' in comps and cond.flare:
        _accumulate(res, 'gamma', 'flare_hxr', photons.flare_hxr(E, cond.flare, r_AU)[None, :] * sunlit[:, None], w)
    if 'flare_lines' in comps and cond.flare:
        _accumulate(res, 'gamma', 'flare_lines', photons.flare_lines(E, cond.flare, r_AU)[None, :] * sunlit[:, None], w)

    # --- plasma
    if 'solar_wind' in comps and np.any(~inside):
        sw = plasma.solar_wind(E, r_AU)
        for sp, f in sw.items():
            _accumulate(res, sp, 'solar_wind', f[None, :] * (~inside)[:, None], w)
    if 'geo_plasma' in comps and cond.geo_plasma:
        sel = inside & (L > 5) & (L < 10)
        if sel.any():
            gp = plasma.geo_plasma(E, cond.geo_plasma)
            for sp, f in gp.items():
                _accumulate(res, sp, 'geo_plasma', f[None, :] * sel[:, None], w)

    series = None
    if keep_series:
        series = dict(L=L, bb0=bb0, Rc=Rc, mlat=mlat, inside=inside)
        series['trapped_LB'] = trapped_LB
    return res, series


MEASURED_SEP_FLAG = ('Measured SEP spectrum: protons as measured; heavier ions assume mean gradual-event '
                     'abundances (Reames 2014), which underestimate iron in impulsive events.')


def _sep_flags(res, cond):
    """Caveats of the SEP input: a measured spectrum carries the heavy-ion assumption."""
    if 'sep' in cond.components and isinstance(cond.sep_event, dict):
        res.flags.append(MEASURED_SEP_FLAG)


def _dedupe_flags(res):
    seen = []
    for f in res.flags:
        if f not in seen:
            seen.append(f)
    res.flags = seen


def at_point(alt_km, lat_deg, lon_deg, cond, E=DEFAULT_E):
    """Environment at one geocentric position (altitude km, geographic latitude and longitude deg)."""
    res, _ = evaluate_points([alt_km], [lat_deg], [lon_deg], cond, E)
    res.meta.update(location='alt %g km, lat %g, lon %g' % (alt_km, lat_deg, lon_deg), **_cond_meta(cond))
    _dedupe_flags(res)
    return res


def orbit_average(orbit, cond, E=DEFAULT_E, duration_s=None, step_s=None, chunk=400):
    """Time-averaged spectra along an orbit.  Returns (Result, series dict)."""
    s = orbit.sample(duration_s, step_s)
    n = len(s['t'])
    res = Result(E)
    series = dict(t=s['t'], alt=s['alt'], lat=s['lat'], lon=s['lon'], eclipsed=s['eclipsed'],
                  L=np.empty(n), Rc=np.empty(n), p10=np.empty(n), e1=np.empty(n), inside=np.empty(n, bool))
    for i0 in range(0, n, chunk):
        sl = slice(i0, min(n, i0 + chunk))
        part, ser = evaluate_points(s['alt'][sl], s['lat'][sl], s['lon'][sl], cond, E,
                                    sun_angle=s['sun_angle'][sl], eclipsed=s['eclipsed'][sl],
                                    r_sun_AU=s['r_sun_AU'][sl], keep_series=True)
        m = sl.stop - sl.start
        for sp in part.data:
            for c, v in part.data[sp].items():
                res.add(sp, c, v * m / n)
        res.flags += part.flags
        series['L'][sl], series['Rc'][sl], series['inside'][sl] = ser['L'], ser['Rc'], ser['inside']
        # per-point integral diagnostics (trapped protons >10 MeV, trapped electrons >1 MeV)
        ip = (E >= 10) & (E <= 400); ie = (E >= 1) & (E <= 7)
        tlb = ser.get('trapped_LB') or {}
        Lp, bp = tlb.get('p', (ser['L'], ser['bb0']))
        Le, be = tlb.get('e', (ser['L'], ser['bb0']))
        fp = trapped.trapped_flux('p', E[ip], bp, Lp, cond.trapped_model()) * ser['inside'][:, None]
        if cond.trapped_correction == 'armstrong2000':
            fp = fp * trapped.armstrong_factor(E[ip], s['alt'][sl])
        fe = trapped.trapped_flux('e', E[ie], be, Le, cond.trapped_model()) * ser['inside'][:, None]
        series['p10'][sl] = np.trapezoid(fp, E[ip], axis=1)
        series['e1'][sl] = np.trapezoid(fe, E[ie], axis=1)
    res.meta.update(location=orbit.name, duration_h='%.2f' % (s['t'][-1] / 3600),
                    eclipse_fraction='%.3f' % s['eclipsed'].mean(), **_cond_meta(cond))
    _dedupe_flags(res)
    return res, series


def interplanetary(r_AU, cond, E=DEFAULT_E, lon_deg=None):
    """Free interplanetary space at heliocentric distance r_AU (no planetary shielding).
    lon_deg: heliocentric ecliptic longitude of the point (only used for the Jovian-electron magnetic
    connection; None = longitude average)."""
    res = Result(E)
    comps = set(cond.components)
    phi = cond.phi()
    for Z in range(1, cond.max_Z + 1):
        sp = symbol(Z)
        if 'gcr' in comps:
            res.add(sp, 'gcr', 4 * np.pi * gcr.gcr_intensity(Z, E, phi, r_AU))
        if 'acr' in comps and cond.acr and Z in acr.ACR_RATIO:
            res.add(sp, 'acr', 4 * np.pi * acr.intensity(Z, E, phi, r_AU))
        if 'sep' in comps and cond.sep_event and Z in sep.SEP_ABUND:
            res.add(sp, 'sep', sep.ion_spectrum(Z, cond.sep_event, E, mode=cond.sep_mode,
                                                duration_h=cond.sep_duration_h, r_AU=r_AU))
    _sep_flags(res, cond)
    if 'gcr' in comps:
        res.add('e-', 'gcr', 4 * np.pi * gcr.force_field(-1, E, gcr.phi_at_r(phi, r_AU)))
    if 'jovian' in comps and cond.jovian:
        conn = 1.0 if lon_deg is None else jovian.factor_for(cond.date, r_AU, lon_deg)
        res.add('e-', 'jovian', 4 * np.pi * jovian.intensity(E, r_AU, conn))
    if 'solar_n' in comps and cond.solar_neutrons:
        res.add('n', 'solar_n', solar_neutrons.spectrum(E, cond.solar_neutrons, r_AU, cond.sep_mode,
                                                        cond.sep_duration_h))
    if 'cxb' in comps:
        res.add('gamma', 'cxb', 4 * np.pi * photons.cxb_intensity(E))
    if 'solar' in comps:
        res.add('gamma', 'solar', photons.solar_blackbody(E, r_AU))
    if 'flare' in comps and cond.flare:
        res.add('gamma', 'flare', photons.flare_xray(E, cond.flare, r_AU))
    if 'flare_hxr' in comps and cond.flare:
        res.add('gamma', 'flare_hxr', photons.flare_hxr(E, cond.flare, r_AU))
    if 'flare_lines' in comps and cond.flare:
        res.add('gamma', 'flare_lines', photons.flare_lines(E, cond.flare, r_AU))
    if 'solar_wind' in comps:
        for sp, f in plasma.solar_wind(E, r_AU).items():
            res.add(sp, 'solar_wind', f)
    if r_AU >= gcr.HELIOPAUSE_AU:
        res.flags.append('Beyond the heliopause (122 AU): galactic cosmic rays are the unmodulated interstellar '
                         'spectrum, anchored on Voyager 1; no anomalous cosmic rays.')
    elif r_AU > 5:
        res.flags.append('Beyond ~5 AU the GCR and ACR radial models are coarse extrapolations.')
    if r_AU >= plasma.TERMINATION_SHOCK_AU:
        res.flags.append('Beyond the termination shock (90 AU) the heliosheath and interstellar plasma are not '
                         'modeled; both are below a few keV and carry no dose.')
    if cond.acr and 'acr' in comps and phi > 700:
        res.flags.append('ACRs are suppressed ~x100-500 near solar maximum; the scaling there is uncertain by ~x3.')
    if r_AU < 0.3:
        res.flags.append('Inside 0.3 AU all components are extrapolations (solar wind, SEP scaling, GCR).')
    if 'jovian' in comps and cond.jovian and lon_deg is None:
        res.flags.append('Jovian electrons: longitude-averaged (13-month magnetic-connection modulation, '
                         'max/min ~4, not applied; pass lon_deg).')
    res.meta.update(location='interplanetary r = %g AU' % r_AU, **_cond_meta(cond))
    return res


def _cond_meta(c):
    m = dict(phi_MV='%.0f' % c.phi(), kp=c.kp, date=c.date.strftime('%Y-%m-%d'),
             trapped_model=('AP8/AE8 ' + c.trapped_model().upper()),
             sep_event=('measured (%s)' % c.sep_event['kind']) if isinstance(c.sep_event, dict) else c.sep_event,
             sep_mode=c.sep_mode if c.sep_event else None, flare=c.flare, geo_plasma=c.geo_plasma,
             trapped_correction=c.trapped_correction, neutron_model=c.neutron_model, acr='on' if c.acr else 'off',
             jovian='on' if c.jovian else 'off', solar_neutrons=c.solar_neutrons)
    return {k: v for k, v in m.items() if v is not None}
