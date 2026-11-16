---
title: Accuracy of each component
nav: Summary of models
summary: Every component in one table, with what it is, what it was checked against, and the accuracy to expect.
status: draft
updated: 2026-11-15
---

## The table

{{models}}

## How to read "Expect"

- **A percentage** means the model agrees with independent measurements to about that much over
  the stated range.
- **A factor** means the true value may lie that many times above or below. A factor 3 is a real
  spread of nearly an order of magnitude from end to end.
- **"Assumed"** means the value is ours, chosen to be reasonable, with no measurement behind it.
- **An empty "Checked against"** means we have not compared the component with anything
  independent of the data it was fitted to.

The numbers behind this table are on the [validation](validation.md) page. The component pages
give the reasoning and the sources.

## Why two engines agree

The models exist twice: in a Python reference engine and in the browser model that the explorers
run. The reference engine is tested against measurements. The browser model is tested against
the reference engine, to 5 % in free space and 6 % behind a wall. The [data](data.md) page
describes the tables the browser model cannot compute for itself.
