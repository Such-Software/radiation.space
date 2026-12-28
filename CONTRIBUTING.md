# Contributing to radiation.space

Thank you for helping. This project tries to put honest numbers on the space radiation
environment and to show where each one comes from. Corrections to the physics are the
contributions we want most: a wrong constant, a misread paper, a missing citation, a comparison
we should have made. If you find one, please open an issue; we want to know.

## Setting up

```
npm ci
git config core.hooksPath .githooks     # fast checks before each commit, the whole gate before each push
make check
```

The Python reference engine is optional for most changes. See [engine/README.md](engine/README.md).

## The rules that matter

1. **Every number has a source.** A constant, a fit or a reference value cites an entry of
   `data/references.json`: `[ref:<id>]` in code, `[@<id>]` in the wiki. Where a value is our own
   choice, say so in words.
2. **One owner per fact.** Do not restate a number that a table, the catalog or the model
   registry already holds; render it from there.
3. **The Python engine is the reference.** Change a model there first, with its test, then port
   the change to `model/` and refresh the parity fixture.
4. **Generated files are never edited by hand.** That covers the tables in `data/`, the parity
   fixture, the validation results and everything under `docs/reference/`. Fix the source and
   regenerate.
5. **A fixed bug comes with a test** that failed before the fix.
6. **Caveats are part of the result.** A new limitation becomes a flag on the result, so that it
   reaches the person reading the number.

## Writing

US English. Plain, precise sentences, in the first person plural. No em-dashes: use a comma, a
colon, a semicolon or a period. Titles of cited works keep their publisher's spelling.

Documents under `docs/` and `engine/` carry the line
`> Status: <lifecycle> · Updated <YYYY-MM-DD> · Applies to: <scope>` and end with a short
checklist. Wiki pages carry the same facts in their front matter.

## Sending a change

- Open an issue or a pull request at [Such-Software/radiation.space](https://github.com/Such-Software/radiation.space).
  It mirrors the repository we publish the site from: we apply an accepted change there, and it
  reaches GitHub with the next update.
- Keep a change to one purpose.
- Commit messages follow [Conventional Commits](https://www.conventionalcommits.org/):
  `fix(model): ...`, `feat(viz3d): ...`, `docs: ...`.
- `make check` passes. If the change touches the engine, `make engine-check` passes too.

The step-by-step versions of common tasks are in [docs/workflows.md](docs/workflows.md).

## What this project is not

It is not a design tool for missions and not a source of medical advice. Please do not send
changes that present its output as either.
