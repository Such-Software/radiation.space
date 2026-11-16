---
title: The space radiation environment, estimated honestly
nav: Overview
summary: radiation.space estimates the particles and photons of space, from the heliosphere down to low Earth orbit, and shows where every number comes from.
status: draft
updated: 2026-11-15
---

## What this is

Space is full of fast particles: cosmic rays from the galaxy, protons thrown out by solar storms,
electrons and protons trapped in Earth's magnetic field, and the neutrons and gamma rays that all
of these knock out of the atmosphere. radiation.space puts numbers on them. Pick a place, a date
and a level of solar activity, and it returns the energy spectrum of each population, what gets
through a spacecraft wall, and the dose to a person or a chip behind it.

There are three ways in:

- **[The 3D explorer](../)** shows the populations as moving tracers from the edge of the
  heliosphere down to a spacecraft in low orbit. Click anywhere for the dose there.
- **[The spectrum explorer](../explorer/)** gives the numbers: differential spectra, fluxes in
  energy bins you choose, and CSV to copy out.
- **This wiki** explains how each number is computed, what it rests on, and how far to trust it.

## What "estimate" means here

These are guesstimates, and we mean that precisely. Each model is a published formula, a fit to
measurements, or a standard, simple enough to run in a browser. Most are good to tens of percent;
some are good to a factor of 2 or 3; a few are honest placeholders. The
[summary of models](models.md) says which is which, and the [validation](validation.md) page shows
the comparisons against measurements, including the ones that did not come out well.

Three habits keep it honest:

- **Every number has a source.** Constants, fits and reference values are cited by entry in one
  [catalog of references](references.md), which records whether each bibliographic record has
  been confirmed against its publisher.
- **Every assumption is written down.** Where we chose a value ourselves, the source table says
  "this project" instead of naming a paper.
- **Every result carries its caveats.** The explorers print the notes that apply to the scenario
  you chose, such as "beyond 5 AU the radial model is an extrapolation".

## What it is for, and what it is not for

Use it to learn what is out there, to see how the environment changes with orbit and solar
cycle, to check an order of magnitude, and to frame an early trade study.

Do not use it to design a mission, to qualify hardware, or to make a medical decision. A flight
project needs a full radiation analysis with current models, real geometry and margins. The
[limits](limits.md) page lists what we leave out and where to go instead.

## How this wiki is organized

- **Start here** covers [how to use the explorers](quick-start.md), the
  [units and conventions](reading-the-numbers.md), and the [summary of models](models.md).
- **Populations** has one page per kind of radiation: what it is, how we model it, what we
  assume, and the sources.
- **Inside a spacecraft** covers [shielding](shielding.md) and [dose](dose.md).
- **How it is built** covers [what the 3D view draws](visual-encoding.md),
  [validation](validation.md), the [precomputed tables](data.md), the [limits](limits.md), the
  [references](references.md), and [licensing and credits](about.md).
