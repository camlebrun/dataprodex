# 06 — Adopting dataprodex

[All pages](README.md) — part **6** of 7

You have your own data contracts (or want to write them) and want your own catalog. Nothing
demo-specific is required: every demo default is either configurable or optional. This page
is the path from zero to a catalog running on your contracts.

For the vocabulary (layers, flows, classification…), see [02-concepts.md](02-concepts.md);
for the pipeline details, [05-under-the-hood.md](05-under-the-hood.md).

## On this page

- [1. Install](#1-install)
- [2. Generate your configuration](#2-generate-your-configuration)
- [3. Declare your layer structure](#3-declare-your-layer-structure)
- [4. Write (or point at) your contracts](#4-write-or-point-at-your-contracts)
- [5. Validate, index, build](#5-validate-index-build)
- [6. Ship it](#6-ship-it)
- [7. Clean out the demo residue](#7-clean-out-the-demo-residue)
- [8. Keep it green](#8-keep-it-green)

## 1. Install

Python 3.12 or later. Then:

```bash
make install      # creates .venv and installs the dependencies (pyproject.toml)
```

## 2. Generate your configuration

Every configuration file is created by code and validated at build time — no hand-written
skeletons to get wrong:

```bash
make configs      # scaffolds and validates config + flows + markings + index in one run
```

That creates, each only if absent (`--reset` restores the template):

| File | What you tune |
|---|---|
| `dataprodex.config.yaml` | Brand accent, layers, Settings defaults, paths |
| `docs/flows.yaml` | Your business flows (id, question, owner) |
| `docs/markings.yaml` | Your diffusion markings vocabulary |
| `contracts-index.yaml` | Generated; regenerate with `make index`, never edit |

Paths are configurable (`paths.contracts`, `paths.flows`, `paths.markings`, `paths.ossie`):
point `paths.contracts` at your contracts folder and dataprodex never needs the demo's layout.
A missing `dataprodex.config.yaml` falls back to built-in defaults;
`python tools/build_config.py` prints the resolved configuration.

`paths.ossie` is optional: it points at your **semantic model files** (Apache Ossie YAML or
JSON, or dbt YAML semantic models) and adds the Metrics view. A faulty model never breaks
your build — it is left out and listed on the Metrics page; `--strict` fails instead if you
prefer. Add `make metrics-check` to your CI to block duplicate metric definitions (JSON
output, non-zero exit when it finds any).

## 3. Declare your layer structure

The layers are an **ordered list** in `dataprodex.config.yaml` — raw/core/customer is the
demo's shape, not a requirement ([ADR-0001](../adr/0001-layers-configurables-yaml.md)):

```yaml
layers:                    # the order carries the semantics
  - id: raw                # index 0 = source layer: mirrors external systems
    label: Sources
    hint: source tables
  - id: core               # intermediate: shared rules; noPii if you want the guard
    label: Core
    noPii: true
  - id: customer           # last = final products
    label: Customer
    hint: ready for analysis
```

Pick the shape that matches your project:

<details>
<summary><strong>More or fewer layers</strong></summary>

Declare them; naming, reading discipline, and datasets derive from the position. Renaming
`core` to `silver` is a one-line change with no Python edit.

</details>

<details>
<summary><strong>No layer structure at all ("dbt docs" mode)</strong></summary>

Declare a single layer, or none at all (`layers: []`). Contracts without a `layer` field are
*free contracts*; the graph reads by topological depth and the structural rules (prefixes,
reading matrix) switch off.

</details>

<details>
<summary><strong>The <code>noPii</code> flag</strong></summary>

Only allowed on intermediate layers: it is the guard that keeps direct personal data out and
pins where `customer_key` is computed.

</details>

> [!NOTE]
> The link between a contract and its layer is the **`layer` field in the contract** —
> folders are never read, so organize `contracts/` however you like.

## 4. Write (or point at) your contracts

One ODCS v3.2.0 YAML file per data product, validated against the official schema.

> [!TIP]
> Start from the model contract: `contracts/raw/shopify/raw__orders__shopify.odcs.yaml`.

Contract texts stay in your language — the interface is English, the content is yours.
Follow [`docs/conventions.md`](../conventions.md) for naming, lineage, classification and
PII. The essentials:

- each first-level property carries a classification (C0–C3, or `TBD` while undecided);
- core and customer contracts declare full column lineage (`map`/`transform`/`create`);
- flows referenced by a contract must exist in your flows file (L009);
- markings come from your closed vocabulary and propagate transitively (L021).

## 5. Validate, index, build

```bash
make check-wip    # schema + lineage, work-in-progress version (no final count check)
make index        # regenerate contracts-index.yaml after any contract change
make check        # full validation once all contracts are in place
make catalog      # builds dist/catalog-v2/
make catalog-open # same, and opens it in your browser
make serve        # serves the built catalog locally
```

Build settings, if your stack differs from BigQuery:

```bash
CATALOG_DB_TYPE=postgres CATALOG_DB_CONSOLE_URL="https://{project}.console.example/{dataset}/{table}" make catalog
```

## 6. Ship it

The build output is static files: host `dist/catalog-v2/` on any file server — GitHub Pages,
Netlify, S3, an internal share. Nothing to provision, no runtime cost.

Options:

| Option | What it gives you |
|---|---|
| `make single` | One self-contained HTML file (`dataprodex.html`) — double-click it, email it, host it anywhere |
| `--profile analyst` (or `steward`) | A single home page instead of both; the data is the same |
| `make corpus FLOW=<flow>` | The sub-catalog of one business flow and everything feeding it; the full repository is still validated first |
| `make publish` | Ships to Cloudflare Pages with the routing function (styled 404s, steward-only Trace) |

The optional AI view is a separate, demo-only decision — see
[05-under-the-hood.md](05-under-the-hood.md).

> [!CAUTION]
> A corpus leaves out **consumers outside the flow**: never use a subset for impact analysis.

## 7. Clean out the demo residue

> [!WARNING]
> If you started from this repository rather than a fresh config, replace the demo-specific
> values before going to production: the 26 demo contracts (or keep them as a reference
> corpus), `demo: true` in `dataprodex.config.yaml` (it labels classification alerts as
> intentional — meant for a demo catalog), the demo counts and source systems, and the
> fictional identifiers (`retail-data-prod`, `retail.example`, `@org`) listed in
> [`docs/demo-lot1.md`](../demo-lot1.md).

## 8. Keep it green

`make ci` runs everything — schema + strict lineage (L023 checks the index freshness), the
test suite, and the golden gate (deterministic build). Contracts change by pull request;
`main` stays green; the catalog follows.

## What adoption does not give you

The catalog remains declarative: hosting it does not run your quality checks, does not
verify the real tables against the contracts, and does not enforce any access. It gives your
analysts a place to find the truth as declared, and your stewards a place to keep the
declarations honest — the database and the pipelines stay yours. See
[07-faq-and-limits.md](07-faq-and-limits.md) for the full honest list.

---

Previous: [05 — Under the hood](05-under-the-hood.md) · Next: [07 — FAQ and limits](07-faq-and-limits.md) · [All pages](README.md)
