---
title: radiation.space
nav: Overview
summary: What IS space radiation, and how does it interact with matter? Follow one particle, sample a whole orbit or try to protect a crew on the way to Mars.
status: draft
updated: 2026-12-13
---

Space radiation includes fast-moving particles and electromagnetic waves. This site focuses on
**ionizing radiation**, which can knock electrons out of atoms. The atom left behind has an electric
charge. It’s an **ion**.

A single particle can ionize many atoms along its path. Occasionally it strikes an atomic nucleus
and starts a shower of new particles. Follow those tracks to see why a spacecraft wall can both
shield the crew and produce radiation of its own.

## Pick a question

- **How long does sunlight take to get here?** [Watch a solar storm](../?watch=storm).
  Choose **Probe** near Earth, then closer to the Sun. Compare the light travel times.
- **What if two nuclei barely touch?** [Line them up in the lab](../lab/?view=beam).
  Slide one nucleus sideways and count how many protons and neutrons stay clear.
- **Can one particle make thousands?** [Catch the first collision](../collisions/?scene=atmosphere&moment=impact).
  The gold ring marks the spot. Open **Pion production** to follow a neutral pion from the first interaction.
- **Where does antimatter come from?** [Watch pair production](../collisions/?scene=wall&particle=gamma&moment=impact).
  Choose **Pair production** and follow the positron, the electron’s positively charged twin.
- **What reaches the Space Station?** [Follow the ISS](../?v=2&f=iss) and choose **Probe**.
  Compare the orbit average with a point beside the station.
- **Which protons come from outside the solar system?** In the [spectrum explorer](../explorer/),
  compare 10 MeV and 1,000 MeV on the default proton graph. Watch the leading source change.
- **Would a thicker hull help?** [Plan a Mars flight](../mission/).
  Change only the wall thickness, then try a different departure date.

## Accuracy

Each model is a published formula, a fit to measurements, or a standard, simplified to run in a
browser. Typical accuracy is tens of percent; some components are uncertain by a factor of 2 to 3,
and a few are rough placeholders. The [summary of models](models.md) gives the expected accuracy
of each component; [validation](validation.md) gives the comparisons with measurements.

Values chosen by this project are labeled "this project" in the source tables. Each result
carries the caveats that apply to the selected scenario, for example "beyond 5 AU the radial
model is an extrapolation". References are listed in [references](references.md).

## Intended use

The models support education, order-of-magnitude checks and early trade studies. They are not a
substitute for a mission radiation analysis, hardware qualification, or medical assessment, which
require current models, real geometry and design margins. [Limits](limits.md) lists what is
omitted and the appropriate alternatives.

## Organization

- **Start here:** [using the explorers](quick-start.md), [collision guide](collisions.md),
  [units and conventions](reading-the-numbers.md), [summary of models](models.md).
- **Populations:** one page per population, with definition, model, assumptions and sources.
- **Inside a spacecraft:** [shielding](shielding.md) and [dose](dose.md).
- **How it is built:** [visual encoding](visual-encoding.md), [validation](validation.md),
  [precomputed tables](data.md), [limits](limits.md), [references](references.md), and
  [license and credits](about.md).
