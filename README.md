<p align="center"><img src="docs/brand/hero.svg" alt="dataprodex — data contracts you can actually read" width="880"></p>

<p align="center">
  <a href="https://github.com/bitol-io/open-data-contract-standard/tree/v3.2.0"><img src="https://img.shields.io/badge/standard-ODCS%20v3.2.0-4b2fbf" alt="ODCS v3.2.0"></a>
  <a href="https://www.python.org/"><img src="https://img.shields.io/badge/python-3.12%2B-4b2fbf" alt="Python 3.12+"></a>
  <a href="https://demo-dataprodex.camillelebrun.fr"><img src="https://img.shields.io/badge/demo-live%20catalog-4b2fbf" alt="Live catalog"></a>
  <a href="https://demo-dataprodex.camillelebrun.fr/brand"><img src="https://img.shields.io/badge/brand-board-4b2fbf" alt="Brand board"></a>
</p>

dataprodex reads your [ODCS](https://github.com/bitol-io/open-data-contract-standard/tree/v3.2.0) data contracts and builds a data product catalog from them: tables, columns, and column-level lineage. The repository contains contracts and their controls only — no dbt, no pipelines, no data.

**What you see is what the contracts say.** If a lineage edge exists, it's because a contract declares it; nothing is measured or inferred at runtime.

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

The catalog is a single self-contained site: HTML, CSS and vanilla JavaScript, no dependency, no backend, no network call. All the data lives in `catalog.js`, so the output runs on any file server as-is.

Want **one file** instead? `make single` (optional) also emits `dist/catalog-v2/dataprodex.html`: the whole catalog — styles, scripts and data — inlined in a single HTML file. Double-click it, attach it to an email, drop it on any host: it just runs. The AI view stays disabled there (there is no `/api/ask` without the demo function).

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
make check        # schema + strict lineage validation + tests
make catalog-open # builds dist/catalog-v2/ and opens it in your browser
make serve        # serves the catalog locally
make test         # tests the Pages Functions (404 guard, AI demo)
make publish      # validates contracts, builds, deploys to Cloudflare Pages
```

Unit targets: `make schema`, `make lineage` (strict), `make lineage-wip`, `make catalog`. The tools also run directly: `python tools/validate_lineage.py --no-count`.

> [!NOTE]
> Lineage errors carry a rule code (`L001` to `L022`), listed at the top of `tools/validate_lineage.py` and detailed in `docs/conventions.md`.

## The catalog site

Live demo: [demo-dataprodex.camillelebrun.fr](https://demo-dataprodex.camillelebrun.fr). What it gives you:

- **Search** across contracts, columns and descriptions (`/` or `Ctrl+K`).
- **Lineage**, column by column: every column lists the upstream columns it is built from.
- **Classification signals**: a column classified below a direct source shows up as *Forbidden classification* — the tooling catches it, it doesn't block the build.
- **Steward mode**: trace a column's declared classification against the highest upstream one, review missing markings.
- **Group by layer or by business flow**: `?view=contracts&group=flow` groups the Customer products by business flow in the register and in the side tree (flows declared in `docs/flows.yaml`); `group=layer` (default) is the Sources → Core → Customer view. Pure display parameter, read-only: the UI has no write action.
- **SaaS-grade 404s**: unknown views and paths serve a styled 404 page, not a blank one.

`make index` regenerates `contracts-index.yaml` at the repo root — a pre-filled summary of every contract (`id`, `name`, `domain`, `layer`, `source`/`flow`, `path`) plus the `flows:` section. It is embedded in the catalog and copied to `dist/catalog-v2/contracts-index.yaml`; rule **L023** fails `make check` if the committed file is stale.

Site options live in **`dataprodex.config.yaml`** (brand accent, layer labels and hints, Settings defaults such as the layer/flow grouping, and configurable paths: `paths.contracts` for the data-contract folder, `paths.flows` for the business-flow file). It is created by `make config` (`tools/build_config.py --init`), read and validated by `tools/build_config.py` and injected into `catalog.js` at build time; a missing file falls back to the built-in defaults. `python tools/build_config.py` prints the resolved configuration.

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

One color (`#4b2fbf`), two typefaces (IBM Plex Sans and Mono, SIL OFL), flat style. The full board — logo, palette with verified contrast, typography, mockups — ships with the site: [demo-dataprodex.camillelebrun.fr/brand](https://demo-dataprodex.camillelebrun.fr/brand). Its source is `tools/catalog_v2/brand.html`; this README's banner is `docs/brand/hero.svg`.

## Repository layout

```
contracts/raw/<source>/       raw contracts (one folder per source = one domain)
contracts/core/               core contracts (shared business rules)
contracts/customer/<flow>/    customer contracts (one folder per business flow)
schema/                       official ODCS v3.2.0 JSON Schema (unmodified)
docs/conventions.md           naming, lineage, versioning and PII conventions
docs/demo-lot1.md             the demo catalog: perimeter, demo cases, known limits
docs/brand/hero.svg           this README's banner
tools/validate_schema.py      validates each contract against the ODCS schema
tools/validate_lineage.py     validates lineage and conventions
tools/build_catalog_v2.py     builds the dataprodex catalog (static site)
tools/catalog_v2/             the site: dependency-free HTML/CSS/JS, its Pages Functions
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
