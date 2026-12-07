<p align="center"><img src="docs/brand/hero.svg" alt="dataprodex — data contracts you can actually read, shown as the catalog home page" width="880"></p>

<p align="center">
  <a href="https://github.com/bitol-io/open-data-contract-standard/tree/v3.2.0"><img src="https://img.shields.io/badge/standard-ODCS%20v3.2.0-4b2fbf" alt="ODCS v3.2.0"></a>
  <a href="https://www.python.org/"><img src="https://img.shields.io/badge/python-3.12%2B-4b2fbf" alt="Python 3.12+"></a>
  <a href="https://demo-dataprodex.camillelebrun.fr"><img src="https://img.shields.io/badge/demo-live%20catalog-4b2fbf" alt="Live catalog"></a>
  <a href="https://demo-dataprodex.camillelebrun.fr/brand"><img src="https://img.shields.io/badge/brand-board-4b2fbf" alt="Brand board"></a>
</p>

dataprodex reads your [ODCS](https://github.com/bitol-io/open-data-contract-standard/tree/v3.2.0) data contracts and builds a data product catalog from them: tables, columns, and column-level lineage. The repository contains contracts and their controls only — no dbt, no pipelines, no data.

**What you see is what the contracts say.** If a lineage edge exists, it's because a contract declares it; nothing is measured or inferred at runtime.

## Documentation

The full product documentation lives in [`docs/product/`](docs/product/README.md): positioning, every concept, guides per profile (analyst, steward, business), the pipeline under the hood, and a step-by-step adoption guide.

- **Using the catalog** — [analyst guide](docs/product/03-analyst-guide.md), [steward guide](docs/product/04-steward-guide.md)
- **Terms and concepts** — [concepts](docs/product/02-concepts.md)
- **How it works** — [under the hood](docs/product/05-under-the-hood.md)
- **Running it on your contracts** — [adopting dataprodex](docs/product/06-adopting-dataprodex.md)
- **What it does not do** — [FAQ and limits](docs/product/07-faq-and-limits.md)
- **Guide utilisateur en français** — [`docs/guide-utilisation.md`](docs/guide-utilisation.md)

## How it works

```mermaid
flowchart LR
  A["ODCS contracts<br/>YAML, one per data product"] --> B["validate_schema.py<br/>official JSON Schema, v3.2.0"]
  A --> C["validate_lineage.py<br/>22 rules (L001–L022)"]
  B --> D["build_catalog_v2.py"]
  C --> D
  D --> E["dist/catalog-v2/<br/>static site, data embedded in catalog.js"]
  E --> F["any static host<br/>(Cloudflare Pages for the demo)"]
```

The catalog is a single self-contained site: HTML, CSS and vanilla JavaScript, no dependency, no backend, no network call — even the typefaces ship with it (`tools/catalog_v2/fonts/`, IBM Plex Sans and Mono under SIL OFL, license included). All the data lives in `catalog.js`, so the output runs on any file server as-is, offline.

Want **one file** instead? `make single` (optional) also emits `dist/catalog-v2/dataprodex.html`: the whole catalog — styles, scripts, data, and the fonts with their license — inlined in a single HTML file. Double-click it, attach it to an email, drop it on any host: it runs, offline. The AI view stays disabled there (there is no `/api/ask` without the demo function).

Contracts follow a three-layer data mesh model, enforced by the lineage rules:

```mermaid
flowchart LR
  raw["raw__&lt;table&gt;__&lt;source&gt;<br/>one contract per source table"] --> core["core__&lt;name&gt;<br/>shared business rules, written once"] --> cust["customer products<br/>grouped by business flow"]
```

- **raw** contracts mirror source tables and never read from other contracts.
- **core** contracts hold shared business rules; they read from raw or other core contracts.
- **customer** products serve a business flow (acquisition, audiences, sales) and only read from core.

## Quick start

Python 3.12 or later.

```bash
make install      # creates .venv and installs dependencies (pyproject.toml)
make venv         # idempotent guard: creates .venv if missing
make configs      # scaffolds and validates every configuration file (see below)
make check        # schema + strict lineage validation (incl. L023 index freshness)
make check-wip    # schema + lineage validation without final count check
make catalog-open # builds dist/catalog-v2/ and opens it in your browser
make serve        # serves the catalog locally
make test         # tests the Pages Functions (404 guard, AI demo)
make publish      # validates contracts, builds, deploys to Cloudflare Pages
```

Unit targets: `make schema`, `make lineage` (strict), `make lineage-wip`, `make catalog`, `make index`, `make config`, `make flows`, `make markings`, `make single`. The tools also run directly: `python tools/validate_lineage.py --no-count`.

> [!NOTE]
> Lineage errors carry a rule code (`L001` to `L023`), listed at the top of `tools/validate_lineage.py` and detailed in `docs/conventions.md`.

## One business flow or one contract only

```bash
make corpus FLOW=acquisition                  # builds dist/corpus-acquisition/
make corpus CONTRACT=ventes_france_monthly   # that contract and everything upstream of it
```

The subset holds the flow's customer products (or the one contract) and every contract that feeds them, up to the sources. The whole repository is still validated first, and classification and marking signals are computed on the full lineage. Other contracts are left out of the data and the index, and the business context is dropped. Consumers outside the flow are not shown, so don't use a subset for impact analysis. Contract texts are copied as written and may name tables outside the subset. Add `ARGS=--single` for the one-file version.

## Configuration files

Every configuration file is **created by code** and validated at build time. `make configs` runs the whole chain (`config` + `flows` + `markings` + `index`); each target never overwrites an existing file (`--reset` restores the template).

| Target | File | Nature | Edited by hand? |
|---|---|---|---|
| `make config` | `dataprodex.config.yaml` | site options: brand accent, layer labels/hints, Settings defaults (`group: layer\|flow`, `treeRaw`…), `demo` (labels classification alerts as intentional; off by default), configurable paths | yes, after creation |
| `make flows` | `docs/flows.yaml` (`paths.flows`) | business flows: id, question, owner. Rule L009 fails if a `customer/<flow>/` folder is not declared here | yes, after creation |
| `make markings` | `docs/markings.yaml` (`paths.markings`) | diffusion markings (tag, label, short), closed vocabulary checked by L021 | yes, after creation |
| `make index` | `contracts-index.yaml` | pre-filled summary of every contract (`id`, `name`, `domain`, `layer`, `source`/`flow`, `path`, `reads` = contract-level lineage, `sources` = transitive source systems) + `flows:` section | **never** — regenerate it; rule L023 fails `make check` if stale |

Paths are configurable in `dataprodex.config.yaml` (`paths.contracts`, `paths.flows`, `paths.markings` — relative to the project root, no `..`), so another project can keep its data contracts in a different folder. A missing `dataprodex.config.yaml` falls back to the built-in defaults; `python tools/build_config.py` prints the resolved configuration.

## The catalog site

Live demo: [demo-dataprodex.camillelebrun.fr](https://demo-dataprodex.camillelebrun.fr). What it gives you:

- **Search** across contracts, columns and descriptions (`/` or `Ctrl+K`).
- **Filters** on the register and the lineage: by source system (the source and everything derived from it) and by kind of data (`?source=`, `?show=`, shareable).
- **Lineage**, column by column: every column lists the upstream columns it is built from.
- **Classification signals**: a column classified below a direct source shows up as *Forbidden classification* — the tooling catches it, it doesn't block the build. `classification: TBD` (undecided) feeds the steward's "Classification TBD" review list and stays out of the starting query.
- **A product home page, then a dashboard per profile**: the landing is the same for everyone — no catalog data on it. The **Analyst** button opens the analyst dashboard (final tables, personal data along the lineage), the **Data steward** button the steward dashboard (the review lists, each column with its reason), the **Business** button the business dashboard (business flows and the declared KPI layer — what each product promises, ADR-0003); all live at `?view=home` and read the same data. The steward also gets the Trace view.
- **Group by layer or by business flow**: `?view=contracts&group=flow` groups the Customer products by business flow in the register and in the side tree (flows declared in `docs/flows.yaml`); `group=layer` (default) is the Sources → Core → Customer view. Pure display parameter, read-only: the UI has no write action.
- **Filter by source**: checkboxes on the register and the lineage (`?source=shopify&source=pos`); the graph narrows to the selected sources and everything downstream. Layer-agnostic: layers, flows and the source systems come from the generated index, so a project with more (or fewer) layers works out of the box.
- **SaaS-grade 404s**: unknown views and paths serve a styled 404 page, not a blank one. The Trace view is steward-only: without `?as=steward`, the Pages Function answers 404, and an analyst who reaches it in-app sees the same page.

Every configuration file — `contracts-index.yaml`, `dataprodex.config.yaml`, `docs/flows.yaml`, `docs/markings.yaml` — is created and validated by code. See [Configuration files](#configuration-files).

The build reads two optional environment variables:

| Variable | Role |
|---|---|
| `CATALOG_DB_TYPE` | syntax of the seed query: `bigquery` (default), `snowflake`, `postgres`, `databricks` |
| `CATALOG_DB_CONSOLE_URL` | "Open in …" link, `https://`, with `{project}`, `{dataset}`, `{table}` |

<details>
<summary><strong>AI demo (optional)</strong> — enables the AI view on the published catalog</summary>

An optional Pages Function (`functions/api/ask.js`) enables the AI view **for the demo only**: turn on "AI powered view", ask a question in the tab, get an answer with links to the source pages. Three guardrails: Basic authentication, a per-IP rate limit, a daily token cap. The Mistral key never leaves the function.

```bash
wrangler pages secret put MISTRAL_API_KEY --project-name dataprodex    # key dedicated to the demo, small budget
wrangler pages secret put AI_DEMO_PASSWORD --project-name dataprodex   # the password asked by the browser popup
make publish                                                           # deploys the site + the function
```

Optional settings (secrets): `AI_RATE_LIMIT` (12 calls/min/IP), `AI_DAILY_TOKEN_BUDGET` (50000 tokens/day), `AI_MAX_TOKENS` (400), `AI_MODEL` (`mistral-small-latest`).

Cost: €0 on Cloudflare (free Pages plan); a few cents per question on the Mistral side — and nobody can ask one without the password.

</details>

> [!WARNING]
> Never edit `schema/odcs-v3.2.0.schema.json`: it is pinned exactly as published at the `v3.2.0` tag of the bitol-io repository. To move to a new version of the standard, add the new file and migrate the contracts.

## Brand

One color (`#4b2fbf`), one logo (the "o" sign — the ring and its arrow, from the favicon to the README banner), two typefaces (IBM Plex Sans and Mono, SIL OFL — self-hosted in `tools/catalog_v2/fonts/` with the license file, no fonts CDN), flat style. The full board — logo, palette with verified contrast, typography, mockups — ships with the site: [demo-dataprodex.camillelebrun.fr/brand](https://demo-dataprodex.camillelebrun.fr/brand). Its source is `tools/catalog_v2/brand.html`; this README's banner is `docs/brand/hero.svg`, a flat mockup of the catalog home page.

## Repository layout

```
contracts/raw/<source>/       raw contracts (one folder per source = one domain)
contracts/core/               core contracts (shared business rules)
contracts/customer/<flow>/    customer contracts (one folder per business flow)
schema/                       official ODCS v3.2.0 JSON Schema (unmodified)
dataprodex.config.yaml        site options, created by `make config` (paths, brand, Settings defaults)
contracts-index.yaml          generated summary of all contracts, `make index` (checked by L023)
docs/flows.yaml               business flows declaration, `make flows`
docs/markings.yaml            diffusion markings, `make markings`
docs/conventions.md           naming, lineage, versioning and PII conventions
docs/demo-lot1.md             the demo catalog: perimeter, demo cases, known limits
docs/brand/hero.svg           this README's banner
tools/validate_schema.py      validates each contract against the ODCS schema
tools/validate_lineage.py     validates lineage and conventions (L001-L023)
tools/build_config.py         creates/validates dataprodex.config.yaml
tools/build_flows.py          creates/validates the business-flow file
tools/build_markings.py       creates/validates the markings file
tools/build_index.py          generates contracts-index.yaml (contract-level lineage + sources)
tools/build_catalog_v2.py     builds the dataprodex catalog (static site)
tools/catalog_v2/             the site: dependency-free HTML/CSS/JS, its Pages Functions
tools/catalog_v2/fonts/       IBM Plex Sans and Mono, self-hosted (SIL OFL, license included)
tests/                        pytest tests, valid and broken fixtures
```

Model contract: `contracts/raw/shopify/raw__orders__shopify.odcs.yaml`.

## The demo catalog

The public demo runs on real contracts from this repository: 26 of them, across the three layers, including deliberate edge cases for the classification signals. The full inventory, the demo cases and the known limits of lot 1 are documented in [docs/demo-lot1.md](docs/demo-lot1.md).

## Contributing

1. [ ] Create a branch, add or change a contract in the right folder. Start from the model contract.
2. [ ] Follow `docs/conventions.md`: naming, French descriptions, classification and `pii` tags, full lineage for core and customer contracts.
3. [ ] Bump the contract `version` following semver; a breaking change requires a MAJOR (definition in the conventions).
4. [ ] Run `make check-wip` (or `make check` once all contracts are present).
5. [ ] Open a PR using the provided template.
