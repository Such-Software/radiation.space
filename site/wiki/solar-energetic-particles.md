---
title: Solar energetic particles
summary: Protons and ions accelerated by solar flares and the shocks of coronal mass ejections. They arrive in bursts lasting hours to days and can exceed every other source by orders of magnitude.
status: draft
updated: 2026-11-15
---

## What they are

A large solar eruption accelerates protons and heavier ions to tens and hundreds of MeV. They
follow the interplanetary magnetic field outward, so an observer who is well connected to the
source along the field sees them arrive within tens of minutes, and one who is not may see
little.

An event lasts hours to days. Most of the time there is none. When there is, the proton flux
above 10 MeV can rise by five orders of magnitude, which is why solar particle events drive
spacecraft shielding and crew storm-shelter design.

We do not predict events. We offer a set of **reference events** that were measured, so that you
can ask what the environment looked like at the peak of one, or integrated over all of it.

## How we model them

{{model: sep}}

**Proton spectra.** For seven ground-level events from 1989 to 2006 we use Band functions fitted
to the event-integrated fluence in rigidity, the method of Tylka & Dietrich
[@tylka_dietrich_2009] [@band_1993], with the parameters tabulated by Hu & Semones
[@hu_semones_2022] in the form of Raukunen et al. [@raukunen_2018]. Events with separate fits
for the prompt and shock-accelerated parts are summed.

**August 1972.** Tabulated integral fluences [@jiggens_2014], with the exponential of King
[@king_1974] above 100 MeV.

**Peak flux.** The fluence spectrum is rescaled to the observed peak above 10 MeV
[@caltech_sampex_top30_sep], or for August 1972 to the statement in the ECSS standard
[@ecss_e_st_10_04c].

**Heavy ions.** Average abundances of gradual events relative to oxygen [@reames_2014], applied
to the proton spectrum at equal energy per nucleon.

**Distance from the Sun.** Inside 1 AU the fluence scales as r⁻² [@ecss_e_st_10_04c] and the
peak flux as r⁻²·⁷ [@lario_2006]. Outside 1 AU both are held at their 1 AU value, which is
conservative.

## Assumptions and limits

> **A transcription caveat.** In our copy of the Hu & Semones table the exponents of the R₀
> parameter lost their minus signs when the text was extracted. We chose the values that
> reproduce the GOES fluences above 10 and 30 MeV for the same events. The comparison is on
> the [validation](validation.md) page; the fluences agree within a factor 0.7 to 1.4.

- Peak spectra reuse the shape of the fluence spectrum. Real spectra are usually harder at the
  peak.
- Below 10 MeV the fits are extrapolated, and there is nothing below 1 MeV.
- There are no time profiles and no electrons. The 3D explorer animates an event with an
  illustrative profile; the numbers in the probe are the peak or fluence spectra.
- These are single events. For the probability of a given fluence over a mission, use a
  statistical model; see [limits](limits.md).

## Sources

{{sources: sep}}
