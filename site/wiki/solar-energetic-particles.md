---
title: Solar energetic particles
summary: Protons and ions accelerated by solar flares and coronal-mass-ejection shocks, modeled from measured reference events.
status: draft
updated: 2026-12-13
---

> **Why does the proton stream curve?** [Follow the storm](../?watch=storm). A proton carries a positive electric charge. The magnetic field guides it along a spiral as it travels away from the Sun.

## Definition

Solar energetic particles (SEP) are protons and heavier ions accelerated to tens to hundreds of
MeV by solar flares and by shocks driven by coronal mass ejections. They propagate along the
interplanetary magnetic field; a magnetically well-connected observer sees onset within tens of
minutes. Events last hours to days and are sporadic. During large events the proton flux above
10 MeV rises by up to five orders of magnitude, which makes SEPs the design driver for spacecraft
shielding and crew storm shelters. The model does not forecast events; it evaluates measured
reference events at their peak or integrated over their duration.

## Model

{{model: sep}}

**Proton spectra.** Seven ground-level events from 1989 to 2006 are represented by Band functions
fitted to the event-integrated fluence in rigidity, following Tylka & Dietrich
[@tylka_dietrich_2009] [@band_1993], with parameters tabulated by Hu & Semones
[@hu_semones_2022] in the form of Raukunen et al. [@raukunen_2018]. Separate prompt and
shock-associated fits are summed.

**August 1972.** Tabulated integral fluences [@jiggens_2014], with the exponential of King
[@king_1974] above 100 MeV.

**The flares.** The table gives the flare NOAA associates with each reference event
[@swpc_sep_list]. Classes are the GOES X-ray classes NOAA reported at the time, and sites are as
seen from Earth [@ngdc_goes_xrs_flares]. August 1972 predates the GOES flare reports: its site and
time are from the Hα reports [@ngdc_halpha_flares], and it has no class. The spectra describe
whole events, which shocks driven by coronal mass ejections can feed for days after the flare.

| Event              | Class | Site   | Max. (UTC) |
| ------------------ | ----- | ------ | ---------- |
| GLE42, 29 Sep 1989 | X9.8  | S26W90 | 11:33      |
| GLE43, 19 Oct 1989 | X13.0 | S27E10 | 12:55      |
| GLE59, 14 Jul 2000 | X5.7  | N22W07 | 10:24      |
| GLE62, 4 Nov 2001  | X1.0  | N06W18 | 16:20      |
| GLE65, 28 Oct 2003 | X17.2 | S16E08 | 11:10      |
| GLE69, 20 Jan 2005 | X7.1  | N14W61 | 07:01      |
| GLE70, 13 Dec 2006 | X3.4  | S06W23 | 02:40      |
| 4 Aug 1972         | none  | N14E08 | 06:40 (Hα) |

The 29 September 1989 flare was at the west limb; NOAA's X-ray report gives no position, and the
site is the one in the proton event list.

**Peak flux.** The fluence spectrum is scaled to the observed peak flux above 10 MeV
[@caltech_sampex_top30_sep], or for August 1972 to the value in the ECSS standard
[@ecss_e_st_10_04c].

**Measured spectra.** In place of a reference event the model also takes a spectrum measured at
one moment, as the integral intensity of protons above each energy at 1 AU: either a Band
function of the same form, or a table of points interpolated in log-log, continued above the last
point by an exponential in energy, the form of King [@king_1974]. Below the lowest point of a
table there is no flux. The intensity scales inward like the peak flux and is held outside 1 AU.

**Heavy ions.** Mean gradual-event abundances relative to oxygen [@reames_2014], applied to the
proton spectrum at equal energy per nucleon.

**Radial scaling.** Inside 1 AU, fluence scales as r⁻² [@ecss_e_st_10_04c] and peak flux as
r⁻²·⁷ [@lario_2006]. Beyond 1 AU both are held at the 1 AU value, a conservative choice.

## Assumptions and limitations

- In the source copy of the Hu & Semones table the exponents of R₀ lost their minus signs in text
  extraction. The values used reproduce the GOES fluences above 10 and 30 MeV for the same events
  to within a factor of 0.7 to 1.4 ([validation](validation.md)).
- Peak spectra reuse the fluence spectral shape; measured peak spectra are usually harder.
- A measured spectrum describes protons only. Heavier ions keep the gradual-event abundances,
  which underestimate iron in impulsive, iron-rich events [@reames_2014].
- Below 10 MeV the fits are extrapolated; there is no flux below 1 MeV.
- No time profiles and no electrons. The 3D explorer animates events with an illustrative profile;
  the probe reports peak or fluence spectra.
- Reference events are individual cases. Mission fluence probabilities require a statistical
  model ([limits](limits.md)).

## Sources

{{sources: sep}}
