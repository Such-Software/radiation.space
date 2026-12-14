---
title: Solar energetic particles
summary: Measurements of eight solar particle events provide proton and ion spectra for calculations of peak flux, event-average flux and fluence.
status: draft
updated: 2026-12-13
---

Solar flares and shocks driven by coronal mass ejections can accelerate protons
and heavier nuclei to hundreds of MeV per nucleon. The particles travel along
the interplanetary magnetic field. A well-connected observer can see the first
increase within tens of minutes. Particle production can continue for days.

## The 28 October 2003 event

In the [proton spectrum](../explorer/?sp=protons), select **Interplanetary** at
1 AU with no shielding. Under **Solar events**, select **GLE65 28 Oct 2003**.
In **Compare energy ranges**, read the **SEP** column for 10–30 MeV.
Changing **Spectrum** gives three different quantities.

| Setting             |              Result | Interpretation                                  |
| ------------------- | ------------------: | ----------------------------------------------- |
| Event fluence       |    1.30 × 10¹⁰ cm⁻² | Number per unit area accumulated over the event |
| Event average, 48 h | 7.52 × 10⁴ cm⁻² s⁻¹ | Fluence divided by 172,800 seconds              |
| Peak flux           | 3.19 × 10⁵ cm⁻² s⁻¹ | Estimated rate near maximum intensity           |

The 48-hour interval is an input to the calculation. Doubling it halves the
average and leaves the fluence unchanged. In fluence mode the explorer excludes
the event from the rate total because the units differ. The [storm sequence](../?watch=storm)
illustrates propagation. Its moving particles do not reconstruct the observed
time history of this event.

## Reference observations

Seven events produced ground-level enhancements (GLEs), increases in secondary
particles detected by ground-based instruments. We sum prompt and shock-associated
Band fits to integral proton fluence as a function of [rigidity](geomagnetic-shielding.md)
[@tylka_dietrich_2009] [@band_1993] [@hu_semones_2022] [@raukunen_2018].
For August 1972 we interpolate tabulated fluences [@jiggens_2014] and use
King’s exponential above 100 MeV [@king_1974]. We differentiate the integral
curve numerically to obtain the energy spectrum.

The table lists the associated [solar flares](solar-flares.md) as reported by NOAA
[@swpc_sep_list] [@ngdc_goes_xrs_flares]. The times refer to the flare maximum.
The September 1989 position comes from the proton event list. For August 1972
we use Hα observations [@ngdc_halpha_flares], which predate the GOES reports.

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

## Rate normalization

We scale the fluence spectrum to match the recorded peak proton intensity above
10 MeV [@caltech_sampex_top30_sep] [@ecss_e_st_10_04c]. For GLE65 that intensity
was 29,500 cm⁻² s⁻¹ sr⁻¹. Multiplying by 4π gives the all-direction normalization
under an isotropic assumption. The example above covers only part of that energy
range. Neither 1989 event has a peak in our table. The explorer defaults to an
event average for those cases.

The [space weather calculation](live-space-weather.md) can instead use a proton
spectrum measured at one time. We accept a Band fit or a table of integral
intensities, interpolate tabulated values in log space and extend the upper
tail exponentially [@king_1974]. Below the first tabulated energy the model
contributes zero. In both modes we infer heavier ions from mean gradual-event
abundances at equal energy per nucleon [@reames_2014]. This can underestimate
iron in impulsive events.

Inside 1 AU we scale fluence and average flux as r⁻² [@ecss_e_st_10_04c].
Peak and measured rates scale as r⁻²·⁷ [@lario_2006]. We hold all four at their
1 AU values farther out.

## Limits of the reconstruction

{{model: sep}}

Text extraction of the Hu and Semones table dropped minus signs in the exponents
of R₀. We checked the adopted values against GOES fluences above 10 and 30 MeV.
The modeled-to-measured ratios ranged from 0.7 to 1.4 [in those comparisons](validation.md).

The calculation spans 1 MeV to 20 GeV for protons. The fits below 10 MeV are
extrapolations. The peak estimate inherits the shape of the integrated spectrum,
although measured peaks often contain a larger fraction of high-energy protons.
We omit solar electrons. An individual event cannot establish a
[mission exposure probability](limits.md).

## Sources

{{sources: sep}}
