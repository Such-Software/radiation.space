# radiation.space: one gate, a few conveniences.
#
#   make check      everything that must pass before a change is published
#   make site       build the static site into $(SITE_OUT)
#   make serve      serve the built site on 127.0.0.1
#   make visual     compare renders of the working tree with BASE (default main); needs a Chromium
#
# The Python reference engine has its own, heavier checks (they need SpacePy and IRBEM):
#
#   make engine-check

SITE_OUT ?= dist
PYTHON ?= python3
export SITE_OUT

.PHONY: check install format test audit reference site serve mirror visual engine-check validate fixture clean

check: ## the gate: formatting, tests, audits, build, checks on the built site
	npx prettier --check .
	npm test
	node tools/ref-audit.mjs
	node tools/data-manifest.mjs --check
	node tools/cli-reference.mjs --check
	node tools/docs-check.mjs
	node tools/build-site.mjs
	node tools/site-check.mjs
	@echo "check: passed"

install: ## install the locked JavaScript dependencies
	npm ci

format: ## rewrite files in the house format
	npx prettier --write .

test: ## model, app and tool tests
	npm test

audit: ## citations, table hashes and documents
	node tools/ref-audit.mjs
	node tools/data-manifest.mjs --check
	node tools/docs-check.mjs

reference: ## regenerate the generated reference documents
	node tools/ref-audit.mjs --write
	node tools/cli-reference.mjs --write

site: ## build the static site
	node tools/build-site.mjs

serve: ## serve the built site on this machine only
	node tools/serve.mjs

mirror: ## publish main to the public GitHub mirror, after pushing it to our own remote
	node tools/mirror.mjs

visual: ## render the views from BASE (default main) and the working tree, and compare them
	node tools/visual/run.mjs --base $(or $(BASE),main)

engine-check: ## Python reference engine tests (need numpy, scipy, spacepy, pytest)
	cd engine && PYTHONDONTWRITEBYTECODE=1 $(PYTHON) -m pytest -p no:cacheprovider -q

validate: ## rerun the comparisons against measurements and rewrite the results
	cd engine && PYTHONDONTWRITEBYTECODE=1 $(PYTHON) validation/run_validation.py

fixture: ## refresh the Python reference values that the browser model is tested against
	cd engine && PYTHONDONTWRITEBYTECODE=1 $(PYTHON) scripts/build_parity_fixture.py

clean: ## remove build output
	rm -rf dist
