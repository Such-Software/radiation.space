---
title: Silicon lab methods
nav: Silicon lab
summary: We calculate how often photons interact, how moving charges produce a signal, how many atoms a recoil can displace and how much power a decay source can supply.
status: stable
updated: 2026-12-15
---

[Open the silicon lab](../silicon/) and choose an experiment. Each starts with
its own inputs. For example, a photon can scatter and leave with some of its
energy. To calculate a signal, we need to know how much energy it left behind.
The [particle primer](particles.md) shows how that energy can be shared.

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
