.DEFAULT_GOAL := help

node_modules: package.json package-lock.json
	npm install
	@touch node_modules

.PHONY: help
help: ## List targets
	@grep -E '^[a-z-]+:.*## ' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*## "}; {printf "  %-10s %s\n", $$1, $$2}'

.PHONY: run
run: node_modules ## Run the dev server with hot reload on http://localhost:4321
	npx astro dev

.PHONY: build
build: node_modules ## Build the static site into dist/
	npx astro build

.PHONY: preview
preview: build ## Serve the production build on http://localhost:4321
	npx astro preview
