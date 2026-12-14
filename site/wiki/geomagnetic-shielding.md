---
title: Geomagnetic shielding
summary: Cutoff rigidity, penumbral transmission, Earth shadow and magnetopause.
status: draft
updated: 2026-12-13
---

> **Does location matter at the same altitude?** [Look around Earth](../?v=2&f=earth&l=cosmic&c=14re_200_12). Press and hold near the equator, then near a pole. The **cutoff** tells you how much energy an incoming proton needs to get through in this simplified model.

## Definition

The geomagnetic field deflects incident charged particles according to their rigidity
(momentum per unit charge, GV). At each location a cutoff rigidity separates excluded from
admitted particles. The vertical cutoff reaches about 15 GV near the magnetic equator, admitting
only protons above about 14 GeV, and falls to zero at high magnetic latitude, where field lines
are open. An orbit at 51.6° inclination therefore alternates between strongly shielded and nearly
unshielded segments. The Earth also occults about one third of the sky at 400 km altitude.

{{figure: engine/validation/fig_maps_500km.png | Vertical cutoff rigidity at 500 km (left) and trapped-proton flux above 10 MeV at 500 km (right), showing the South Atlantic Anomaly.}}

## Model

{{model: cutoff}}

- **Cutoff.** Størmer approximation R_c = 14.5 GV / L², with McIlwain L from the International
  Geomagnetic Reference Field [@smart_shea_2009] [@baldini_2014].
- **Geomagnetic activity.** The cutoff latitude shifts equatorward by 0.75° per unit Kp. The
  source gives this as an upper bound, cutoffs moving "as much as approximately three quarters
  of a degree" per Kp step [@shea_smart_2015]; the model uses it as the shift.
- **Open field lines.** No shielding above L = 5, following ECSS [@ecss_e_st_10_04c]; optional.
- **Penumbra.** Transmission 1 / (1 + (R/R_c)⁻¹²), with exponent 6 for electrons and positrons
  [@cumani_2019].
- **Earth shadow.** The solid angle of the Earth and a 100 km atmosphere is removed.
- **Magnetopause.** Shue et al. [@shue_1997], as a function of solar-wind dynamic pressure and
  the north-south interplanetary field component.

## Assumptions and limitations

- The Størmer formula gives the vertical cutoff in a dipole-like field; compared with
  trajectory-traced grids it is accurate to 10 to 20 %.
- The directional (east-west) dependence of the cutoff is neglected; the vertical value is used
  for all directions.
- The Kp shift is an empirical rule from a workshop abstract.
- The 3D explorer renders cosmic-ray access with a pure dipole, R_c = 14.5 cos⁴λ / r² GV.

## Sources

{{sources: geomagnetic}}
