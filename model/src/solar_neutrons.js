/**
 * Solar-flare neutrons, an event option.
 *
 *   - Emission spectrum at the Sun for the 1982 June 3 flare:
 *     Q(E) = 1.293e30 E^(3/8) exp[-(E / 0.016 MeV)^(1/4)]  neutrons sr^-1 MeV^-1, from Chupp (1990)
 *     as given by Bieber et al. (2005) [ref:bieber_2005], Eq. 1. The 2003 October 28 flare is
 *     0.93 times this spectrum [ref:bieber_2005].
 *   - Transport: inverse-square dilution and decay in flight with the free-neutron lifetime,
 *     878.4 s [ref:pdg_2024].
 *   - 'peak' mode spreads the fluence over 600 s, after the 65 s impulsive phase and extended
 *     emission of the 1982 June 3 flare [ref:forrest_1986].
 *
 * Limits: a factor 2 for these two events; other flares are unknown. The spectrum was measured
 * from about 50 to 1000 MeV and is an extrapolation below. All energies are shown together,
 * although in reality they arrive spread over 0.15 to 3 h.
 */

import { C_CM } from './constants.js';

/**
 * presets: scale factors on the Chupp spectrum; tau: neutron lifetime (s); M_N: neutron mass
 * (MeV); peak_s: duration assumed for 'peak' mode (s); AU_CM: astronomical unit (cm).
 */
export const SN = {
  presets: { '1982jun03': 1.0, '2003oct28': 0.93 },
  tau: 878.4,
  M_N: 939.56542,
  peak_s: 600,
  AU_CM: 1.495978707e13,
};

/**
 * Solar-neutron spectrum at heliocentric distance r.
 * @param {number} E kinetic energy, MeV (zero outside 1 MeV to 10 GeV)
 * @param {string|number} preset key of SN.presets, or a scale factor on the Chupp spectrum
 * @param {number} r heliocentric distance, AU
 * @param {'peak'|'average'|'fluence'} mode
 * @param {number} hours duration for 'average', h (24 when omitted)
 * @returns {number} cm^-2 s^-1 MeV^-1 ('fluence': cm^-2 MeV^-1)
 */
export function solarNeutron(E, preset, r, mode, hours) {
  const s = typeof preset === 'number' ? preset : SN.presets[preset] || 0;
  if (!s || E < 1 || E > 1e4) return 0;
  const q = 1.293e30 * Math.pow(E, 0.375) * Math.exp(-Math.pow(E / 0.016, 0.25));
  const g = 1 + E / SN.M_N,
    b = Math.sqrt(1 - 1 / (g * g)),
    t = (r * SN.AU_CM) / (b * C_CM);
  const F = ((s * q) / Math.pow(r * SN.AU_CM, 2)) * Math.exp(-t / (g * SN.tau));
  return mode === 'fluence' ? F : mode === 'average' ? F / ((hours || 24) * 3600) : F / SN.peak_s;
}
