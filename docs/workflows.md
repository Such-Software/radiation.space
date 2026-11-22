# Workflows

> Status: stable · Updated 2026-11-22 · Applies to: the whole repository

The common tasks, step by step. Commands run from the repository root.

## Run the checks

```
make check
```

It runs, in order: formatting, the tests, the reference audit, the table hashes, the generated
references, the document checks, the site build and the checks on the built site. It ends with
`check: passed`. The pre-commit hook runs the three fastest checks; activate it once with
`git config core.hooksPath .githooks`.

The Python engine has its own tests, which need SpacePy:

```
make engine-check
```

## Look at the site

```
make site && make serve
```

The site is at `http://127.0.0.1:8080/`. To build somewhere other than `dist/`, set `SITE_OUT`.

The link-preview card (`site/static/og.jpg`) and the PNG app icons are rendered from the running
explorer by `tools/render-cards.mjs`. Rerun it after a visual change worth showing in link
previews; it needs playwright-core and a Chromium, named in its header.

## Change a model

The Python engine is the reference, so a change starts there.

1. Change the model in `engine/spacerad/`, name its source in the module docstring, and add or
   update a test in `engine/tests/`.
2. `make engine-check`, then `make validate`, and read what changed in the validation results.
3. Port the change to the matching module in `model/src/`. Cite the source as `[ref:<id>]`.
4. `make fixture` to refresh the reference values, then `make check`.
5. If the stated accuracy changed, update the component's entry in `data/models.json`; the wiki
   renders it.
6. Describe the change in `CHANGELOG.md`.

Verification: the parity tests pass, and the validation results changed only where you expect.

## Add or correct a reference

1. Add the entry to `data/references.json` under an id of the form `author_year`. Fill the
   fields its kind requires; `node tools/ref-audit.mjs` names any that are missing.
2. Check the title, authors, year and venue against the publisher's record. Only then set
   `"verify": true`, with the date in `"accessed"`. If you cannot confirm it, leave it false
   and say what you tried in `"note"`. Do not invent a title to satisfy the schema.
3. Record what it is used for as a row in `data/provenance.json`, and cite it where it is used.
4. `make reference`, then `make check`.

Verification: the audit reports that every citation resolves, and the entry appears on the
wiki's references page with its uses.

## Add a wiki page

1. Create `site/wiki/<page>.md` with the front matter fields `title`, `summary`, `status` and
   `updated`.
2. List the page in `site/wiki/nav.json`.
3. Cite works as `[@<id>]`. Pull tables from their owner with a directive on a line of its own:
   `{{sources: <section>}}`, `{{model: <id>}}`, `{{models}}`, `{{references}}`,
   `{{data-manifest}}`, `{{not-modeled}}` or `{{include: <path>}}`.
4. Link other pages as `<page>.md`.

Verification: `make site` stops with a message naming the page if a citation, a link or a
directive is wrong.

## Rebuild a precomputed table

The tables under `data/` come from the Python engine. See [../engine/README.md](../engine/README.md)
for the environment.

```
python engine/scripts/build_orbit_data.py       # trapped spectra and field sampling per orbit
python engine/scripts/build_trapped_data.py     # belt structure for the 3D explorer
python engine/scripts/build_shield_data.py      # repack the Geant4 matrices for the browser
node tools/data-manifest.mjs --write            # record the new hashes
make fixture && make check
```

Verification: `node tools/data-manifest.mjs --check` passes, and the parity tests pass.

Never edit a table by hand. The hash check exists to catch exactly that.

## Rebuild the Mars game data

`data/mission.json` is computed from the browser model, the shielding table, the planet
elements and four source files in `engine/spacerad/data/`. Rebuild it after any change to those,
and when a newer monthly phi is published (the Oulu file changes a few times a year).

```
node tools/fetch-oulu-phi.mjs                   # only to refresh phi: download, check, write
node tools/build-mission-data.mjs               # about 10 s
node tools/data-manifest.mjs --write
npm test
```

Verification: `apps/mission/test/data.test.js` passes; it recomputes a sample of the file with
the generator's own functions and fails on any drift. The storm table
(`sep_storms_cycle23.csv`) and the alert table are transcriptions: correct a row there, with a
note saying why, never in the JSON.

## Turn analytics on or off

The site runs no analytics unless it is configured. A hosting deployment passes the
configuration as JSON in the `SITE_ANALYTICS` environment variable at build time; ours does so
from Fleet, so this repository carries no company value. A self-hosted copy can instead commit
`site/analytics.json`. The variable wins when both are present. The shape is the same:

```json
{
  "provider": "umami",
  "script_url": "https://stats.example.org/script.js",
  "website_id": "00000000-0000-0000-0000-000000000000",
  "domains": ["example.org"]
}
```

`domains` lists the hostnames that may report; a preview, a local build or a copy hosted
elsewhere stays silent. Unset the variable, or delete the file, to turn analytics off.

Verification: `make site` prints the analytics line, `make check` confirms that every hosted
page declares the matching policy and that the one-file copies carry nothing, and the wiki's
privacy section states what the build does.

## Cut a release

1. Set the version in `package.json` and `engine/pyproject.toml`; they must agree.
2. Move the entries in `CHANGELOG.md` under the new version and date.
3. `make check` and `make engine-check`.
4. Tag the commit `v<version>`.
5. Build the site from that tag. The footer of every page then shows the version and the commit.

Publishing the built site to a host is outside this repository.

## Reusable checklist

- [ ] The task ended with the verification its section names.
- [ ] Generated files were regenerated, not edited.
- [ ] `CHANGELOG.md` describes anything a user would notice.
