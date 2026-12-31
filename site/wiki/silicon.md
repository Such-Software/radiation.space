---
title: Silicon lab methods
nav: Silicon lab
summary: We calculate how often photons interact, how moving charges produce a signal, how many atoms a recoil can displace and how much power a decay source can supply.
status: stable
updated: 2026-12-15
card: og-silicon
card_alt: The silicon lab: photons crossing a silicon wafer
---

[Open the silicon lab](../silicon/) and choose an experiment. Each starts with
its own inputs. For example, a photon can scatter and leave with some of its
energy. To calculate a signal, we need to know how much energy it left behind.
The [particle primer](particles.md) shows how that energy can be shared.

## Photon energy sweep

[Start at 0.1 eV](../silicon/?mode=sweep&t=0) and press play. We illuminate a bare, plane-parallel silicon wafer at normal incidence. The green curve shows the fraction transmitted as the photon energy changes. Its vertical axis runs from zero to 100%. The horizontal scale expands the optical bands. Tap the curve to select an energy, then vary the thickness.

At 300 µm, roughly half the 0.1 eV infrared photons cross the wafer. Much of the rest reflects. [Visible light](../silicon/?mode=sweep&t=0.30) hardly penetrates the full thickness. At [100 keV](../silicon/?mode=sweep&t=0.84), most photons cross again. The same transparent appearance at opposite ends of the sweep has different physical origins.

### Reflection and absorption

Below 1 keV we use the complex refractive index of silicon. We take the real part n and extinction coefficient k from [Franta’s 25 °C data](https://refractiveindex.info/?shelf=main&book=Si&page=Franta-25C) below 39.7431 eV. Above that boundary we use [Berkeley Lab scattering factors](https://doi.org/10.1006/adnd.1993.1013) (Henke, Gullikson and Davis 1993). We interpolate within each dataset. A small step near 40 eV comes from the switch.

For wavelength λ in vacuum and thickness d we calculate the single-surface reflectance r and the fraction p surviving a single pass through the bulk.

- r = ((n − 1)² + k²) / ((n + 1)² + k²)
- p = exp(−4πkd / λ)

The absorption length λ/(4πk) measures how far a single pass travels before the original intensity falls to about 37%. The vacuum wavelength and absorption length can differ by orders of magnitude. We sum repeated passes as intensities. Transmission is (1 − r)²p / (1 − r²p²). The total reflected fraction includes light returning from the back face. The remainder is absorbed. We omit interference fringes, oxide layers, coatings, roughness and diffraction. These assumptions matter for real detectors.

### First interactions

From 1 keV through 10 MeV we use [NIST total attenuation](https://physics.nist.gov/PhysRefData/XrayMassCoef/ElemTab/z14.html). We interpolate logarithmically between adjacent values and preserve the two sides of the 1.8389 keV K edge. At 1 keV, the optical absorption length is about 2.68 µm and the NIST attenuation length is 2.73 µm. These models count different processes. Scattering can remove a photon from the primary beam without absorbing it.

Arrows illustrate representative outcomes. We exaggerate thickness and separate returning paths for clarity. Gold marks absorption or a first interaction, depending on energy. We omit individual internal reflections. Rare outcomes can disappear from the drawing. The percentages come from the equations, independently of the number of arrows.

## Photon attenuation

Send [20 keV photons](../silicon/?mode=beam&energyKeV=20&thicknessUm=300&t=1)
straight into 300 μm of silicon. About **26.8%** interact at least once.
At [100 keV](../silicon/?mode=beam&energyKeV=100&thicknessUm=300&t=1),
that falls to **1.274%** in the same layer.

At 20 keV, we multiply the [NIST mass attenuation coefficient](https://physics.nist.gov/PhysRefData/XrayMassCoef/ElemTab/z14.html)
of 4.464 cm²/g by the [silicon density](https://physics.nist.gov/PhysRefData/XrayMassCoef/tab1.html)
of 2.33 g/cm³ to get μ, about 10.4 per centimeter. For thickness d in
centimeters, the [fraction that passes without interacting](https://physics.nist.gov/PhysRefData/XrayMassCoef/chap2.html)
is exp(−μd). We subtract that fraction from one to get the interaction probability.
This includes elastic scattering, so the percentage alone cannot tell us how
often a detector will register a signal.

**Assume full deposit** asks what signal one photon could produce if it
deposited all its energy as ionization at a single point. We use the median
first interaction depth among photons that interact in the layer. For
interaction probability P, this depth is −ln(1 − P/2) / μ, rounded to the
nearest percent of the thickness. This is a reference case. A scattered
photon or escaping electron can carry away energy. The display uses 128
equally weighted paths and can omit rare outcomes. We calculate the
percentages directly from the exponential law.

**Compare with a simulation** opens the closest available run on a logarithmic energy scale.
The line under the button gives the actual beam energy and the fixed 300 µm thickness. The runs span
10 keV to 1 MeV. Selecting the button outside that interval changes the beam energy
to the nearest endpoint. The histogram describes that run only.

## Energy deposited in silicon

[Follow 100 keV photons](../silicon/?mode=deposits&energyKeV=100).
Of 100,000 incident photons, **1,235 interacted**. Only **172 left all their
energy** in the silicon. A further 971 events left part of the energy and
92 interactions left none. A photon can scatter elastically without a
recorded energy deposit. All 98,765 photons that crossed without interacting
also appear in the zero bin.

We simulated a narrow beam perpendicular to the center of a 100 mm square,
300 μm thick silicon slab in vacuum. We used Geant4 11.4.1,
[Livermore electromagnetic models](https://geant4.web.cern.ch/documentation/dev/prm_html/PhysicsReferenceManual/electromagnetic/index.html)
and EMLOW 8.8. We enabled fluorescence and Auger emission and let atomic
relaxation bypass production cuts. We used a 0.1 μm range cut with a 100 eV
lower bound on conversion to energy cuts. These settings affect which
secondaries the code transports explicitly. They do not specify a detector
trigger threshold.

For each photon we identify the first interaction, sum deposited energy over
the primary and all its descendants, and tally energy carried through any face
by electrons or photons. We check that deposited and escaping energy add to
the incident energy within 0.000001 keV. A full deposit requires positive
deposited energy and no escaping energy. The chart combines 0.1 keV bins
into 20 equal intervals across the incident energy. Each bar includes its
lower edge and excludes its upper edge. Its height is proportional to the
event count. We plot only partial deposits in those bars.

| Photon energy | Interacted | Partial deposit | Full deposit |
| ------------: | ---------: | --------------: | -----------: |
|        10 keV |     90,922 |             315 |       90,250 |
|        20 keV |     26,627 |             708 |       24,750 |
|        50 keV |      2,992 |           1,073 |        1,549 |
|       100 keV |      1,235 |             971 |          172 |
|       200 keV |        866 |             826 |           14 |
|       500 keV |        580 |             575 |            0 |
|     1,000 keV |        428 |             428 |            0 |

Each row represents 100,000 incident photons. A zero count for a rare
outcome does not establish a zero probability. These are simulated energy
deposits before charge transport, readout noise and electronic thresholds.
The [run records](../silicon-slab.json) include seeds, first processes,
escape counts, energy histograms and sampling errors.

### Why the interaction percentages differ

At [10 keV](../silicon/?mode=deposits&energyKeV=10), the simulated fraction
is 90.922%. Its estimated sampling standard error is 0.091 percentage points,
using the square root of p(1 − p)/N for observed fraction p and sample size N.
The [NIST coefficient](https://physics.nist.gov/PhysRefData/XrayMassCoef/ElemTab/z14.html)
gives 90.642%. We checked the cross sections in Geant4 itself. Summing its
photoelectric, Compton and Rayleigh coefficients gives 80.109 per centimeter,
or 90.958% for this thickness. Drawing more photons reduces sampling error.
It does not remove the difference between the two sets of cross sections.

We repeated the [10 keV run](../silicon-check.json) with an independent seed
of 39901. Of one million incident photons, 909,801 interacted. The fraction
was 90.9801%, with a sampling standard error of 0.0286 percentage points.
That is within one sampling standard error of the Geant4 prediction. The
repeat tests consistency with the transport model. It cannot establish
which cross sections better describe a real sensor.

## Induced charge

Deposit [36 keV halfway through a 300 μm sensor](../silicon/?mode=pulse&depositKeV=36&thicknessUm=300&depthPct=50&t=1).
At an average of [3.6 eV per electron-hole pair](https://etpwww.etp.kit.edu/~husemann/talks/husemann_silicon_detector_technologies_20220407.pdf#page=18),
we expect **10,000 pairs**. A hole is the gap left by a missing electron.
It moves like a positive charge.

The signal starts as soon as the charges move. Between two flat electrodes,
each carrier's [contribution to the induced charge](https://indico.cern.ch/event/1472419/contributions/6950754/attachments/3231403/5761541/EDIT2026_Silicon.pdf#page=41)
on one electrode scales with the fraction of the sensor thickness it travels.
Electrons and holes have opposite charges and move in opposite directions,
so their contributions add. Each fully collected pair contributes one
[elementary charge](https://physics.nist.gov/cuu/Constants/Table/allascii.txt),
giving **1.602 femtocoulombs** in total.

At 300 K in a uniform field of 1 kV/cm, electrons travel 13.5 μm per nanosecond
and holes travel 4.5 μm per nanosecond in our model. From halfway across,
electrons arrive after 11.1 ns and holes after 33.3 ns. Move the deposit to
[75% of the depth from the anode](../silicon/?mode=pulse&depositKeV=36&thicknessUm=300&depthPct=75&t=1).
Both arrive after 16.7 ns and the final charge stays the same. We assume the
field spans the full sensor and all charges reach their electrodes. We omit
diffusion, trapping and the response of the readout electronics.

## Atomic displacement

Start with the energy a recoiling silicon atom has left for atomic motion
after losses to electrons. At [205 eV of damage energy](../silicon/?mode=damage&energyEv=205&t=1),
the Norgett-Robinson-Torrens (NRT) model estimates **four displacements**.

We use [Sandia's effective silicon threshold](https://www-nds.iaea.org/CRPdpa/Si/Griffin_SAND2016-2269.pdf#page=34)
of 20.5 eV. The [NRT equation](https://www-nds.iaea.org/CRPdpa/Si/Griffin_SAND2016-2269.pdf#page=38)
gives zero below that threshold and one from 20.5 through 51.25 eV.
The upper limit comes from doubling the threshold and dividing by the model's
scattering correction of 0.8. Above that limit we divide the damage energy
by 51.25 eV. A fractional result
describes an average. [Real thresholds](https://www.mv.helsinki.fi/home/knordlun/pub/Nor18.pdf#page=16)
vary with crystal direction. Atoms can return to vacant sites, so the
estimate cannot tell us how many defects remain.

## Battery power

In the [5% efficiency example](../silicon/?mode=power&activityMBq=1&meanKeV=100&efficiencyPct=5&t=1),
an activity of [1 megabecquerel](https://www.nist.gov/pml/special-publication-811/nist-guide-si-chapter-4-two-classes-si-units-and-si-prefixes)
means one million decays per second on average. We assume the emitted particles
carry 100 keV per decay on average, excluding energy carried away by
[neutrinos and antineutrinos](https://www.energy.gov/science/articles/big-questions-mary-bishai-mining-neutrinos).
We [convert that energy to joules](https://physics.nist.gov/cuu/Constants/Table/allascii.txt)
and multiply by the decay rate to get **16.02 nanowatts** of particle power.

At the assumed 5% net efficiency, the electrical output is **0.8011 nanowatts**.
The remaining energy can escape or become heat. Double the activity and both
powers double. We hold the decay rate and efficiency fixed during playback.
This calculation cannot predict a particular battery's efficiency or lifetime.
