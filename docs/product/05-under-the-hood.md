# 05 — Under the hood

[All pages](README.md) — part **5** of 7

How YAML contracts become the catalog you browse. Everything on this page is visible in the
repository: no hidden service, no database, no build step outside `make`.

## On this page

- [The pipeline](#the-pipeline)
  - [1. Validation — nothing wrong enters the catalog](#1-validation--nothing-wrong-enters-the-catalog)
  - [2. The rules, L001 to L023](#2-the-rules-l001-to-l023)
  - [3. The index — contracts-index.yaml](#3-the-index--contracts-indexyaml)
  - [4. The build — build_catalog_v2.py](#4-the-build--toolsbuild_catalog_v2py)
  - [5. The site — dependency-free by design](#5-the-site--dependency-free-by-design)
  - [6. Serving — static, with one optional function](#6-serving--static-with-one-optional-function)
  - [7. Quality gates](#7-quality-gates)
- [The configuration files — created by code, validated by code](#the-configuration-files--created-by-code-validated-by-code)
- [Environment variables](#environment-variables)
- [Cost profile](#cost-profile)

## The pipeline

```mermaid
flowchart LR
  A["ODCS contracts<br/>YAML, one per data product"] --> B["validate_schema.py<br/>official JSON Schema, v3.2.0"]
  A --> C["validate_lineage.py<br/>23 rules (L001–L023)"]
  B --> D["build_index.py<br/>contracts-index.yaml"]
  C --> D
  D --> E["build_catalog_v2.py<br/>signals, seed queries, data embedding"]
  E --> F["dist/catalog-v2/<br/>static site, data in catalog.js"]
  F --> G["any static host<br/>(Cloudflare Pages for the demo)"]
```

### 1. Validation — nothing wrong enters the catalog

Two validators run before anything is built:

- **[`tools/validate_schema.py`](../../tools/validate_schema.py)** — each contract against the
  **official ODCS v3.2.0 JSON Schema**, pinned exactly as published
  ([`schema/odcs-v3.2.0.schema.json`](../../schema/)). The schema forbids free root fields, so
  dataprodex extensions (layer, flows) live in `customProperties` with `vendor: dataprodex`.
- **[`tools/validate_lineage.py`](../../tools/validate_lineage.py)** — the lineage and governance
  rules, L001 to L023, detailed below. The layer structure is **not hard-coded**: both
  validators read the layers declared in `dataprodex.config.yaml` ([ADR-0001](../adr/0001-layers-configurables-yaml.md))
  and derive the structural rules from the position in the list — never from folders, which
  are never read.

`make check` runs both, strict. `make check-wip` is the version for work in progress
(no final count check).

### 2. The rules, L001 to L023

| Rule | What it enforces |
|---|---|
| L001 | Expected counts per layer (optional `counts:` in the config) |
| L002 | Layer field present and declared; per-layer naming; id = name = file name |
| L003 | Every lineage reference points to an existing contract, object, and property |
| L004 | Layer reading discipline: a layer reads only the layers its position allows |
| L005 | No cycle in the reference graph |
| L006 | Source-layer contracts: every field is `map` from exactly one external source field |
| L007 | Logic consistency: `map`/`transform`/`create` match their declared sources |
| L008 | Calculated layers: every field carries a logic and a description |
| L009 | Every flow a contract declares exists in the flows file |
| L010 | `pii` tag implies classification C3 |
| L011 | `map` is a rename or trivial cast only |
| L012 | `*customer_key`: canonical hash in `noPii` layers, reused as-is downstream |
| L013 | Metadata: apiVersion, status, version, free business domain, servers, team, support |
| L014 | Every property documented and classified |
| L015 | Property naming: snake_case and physical-type suffixes |
| L016 | `*customer_key` is C2 and tagged `pseudonymized` |
| L017 | Contract and object descriptions: 350 characters maximum |
| L018 | Objects are tables or views; valid load strategies; incremental key exists |
| L019 | Intermediate layers declare a primary key |
| L020 | No direct personal data in `noPii` layers |
| L021 | Markings: closed vocabulary, transitive transmission enforced |
| L022 | Snapshot column designates an existing DATE primary-key property |
| L023 | `contracts-index.yaml` is up to date with the contracts |

> [!NOTE]
> Two regimes coexist ([ADR-0001](../adr/0001-layers-configurables-yaml.md)): a contract
> **with** a layer is subject to the structural rules; a **free contract** (no `layer`
> field, the "dbt docs" adoption mode) keeps all the universal rules (ODCS, C0-C3,
> `customer_key`, markings, L003/L005/L007/L008/L009…) but escapes the ones that need a
> structure (L002 prefix, L004 matrix, L006, L019/L020, dataset). With a single declared
> layer, the structural rules switch off for everyone — the graph is then read by
> topological depth.

### 3. The index — `contracts-index.yaml`

[`tools/build_index.py`](../../tools/build_index.py) renders one entry per contract — id,
name, domain, layer, source or flow, path, **reads** (contract-level lineage) and
**sources** (transitive source systems) — plus the flows section.

> [!IMPORTANT]
> The file is **generated, never hand-edited**: rule L023 fails the CI if the committed file
> is not the exact output of the generator. The build copies it next to the site.

### 4. The build — `tools/build_catalog_v2.py`

The builder reuses the manifest (declared lineage), adds what the manifest does not carry,
and computes at build time, from the declarations only:

- classification gaps (the *Forbidden* signals) and TBD review lists,
- marking propagation display,
- the seed queries per contract (syntax per `CATALOG_DB_TYPE`, console link per
  `CATALOG_DB_CONSOLE_URL`),
- the **metrics** from the semantic model files under `paths.ossie`, when configured:
  Apache Ossie `0.3.0.dev0` YAML, Ossie `0.1.x` JSON, or dbt YAML semantic models, joined
  to the contract tables on the physical table name ([ADR-0004](../adr/0004-kpi-gouverne-ossie-odps.md)).
  A faulty model is left out and listed — `--strict` fails the build instead — and
  duplicate definitions are reported (same findings as `make metrics-check`),
- the search data, synonyms, and the whole payload embedded in **`catalog.js`**.

A build can carry both profiles or just one (`--profile analyst` or
`steward`): only the shipped home page and Trace access change; the data is the same.

### 5. The site — dependency-free by design

The output (`dist/catalog-v2/`) is plain HTML, CSS, and vanilla JavaScript copied from
[`tools/catalog_v2/`](../../tools/catalog_v2/). No bundler, no framework, no runtime
dependency, no backend, no tracking, no network call. All the data lives in `catalog.js`,
so the site runs as-is on any file server.

Two build variants:

- `make single` — the whole catalog inlined into **one HTML file**
  (`dataprodex.html`): double-click it, email it, host it anywhere. The AI view is
  unavailable there (there is no `/api/ask` without the function).
- `make corpus FLOW=<flow>` (or `CONTRACT=<id>`) — a sub-catalog for one business flow (or
  one contract plus everything upstream). The full repository is still validated first, and
  the signals are computed on the full lineage.

> [!CAUTION]
> A corpus deliberately leaves out **consumers outside the flow**: never use a subset for
> impact analysis — the downstream you would need to see is not in it.

### 6. Serving — static, with one optional function

On the published demo, a single Cloudflare Pages Function handles routing
(`functions/[[path]].js`): styled 404s for unknown views and paths, and the Trace view
reserved to the steward profile — **server-side**, not just in the page. Everything else is
static files.

> [!NOTE]
> The **AI view** is the one optional piece: a Pages Function (`/api/ask`, source in
> [`tools/catalog_v2/ai/`](../../tools/catalog_v2/ai/)) answers natural-language questions
> with links to the catalog pages. It ships off by default and is demo-only, guarded by
> Basic authentication, a per-IP rate limit, and a daily token cap; the API key never leaves
> the function. The single-file build and any plain file hosting simply do without it.

### 7. Quality gates

`make ci` runs the whole chain:

| Gate | What it proves |
|---|---|
| `make check` | Schema + strict lineage validation, including L023 index freshness |
| `make test` | The pytest suite, node syntax checks, the front-end logic tests, the 404 guard |
| `make golden` | `tools/check_golden.py`: the build is deterministic (two passes, same payload) and the committed index is current |

`main` stays green. Outside that chain, `make metrics-check` reports duplicate metric
definitions as JSON and exits non-zero if it finds any — text comparison only, ready for
an adopter's own CI.

## The configuration files — created by code, validated by code

| File | Nature | Edited by hand? |
|---|---|---|
| `dataprodex.config.yaml` | Site options: brand accent, layers, counts, source systems, Settings defaults, paths | Yes, after `make config` created it |
| `docs/flows.yaml` | Business flows: id, question, owner | Yes, after `make flows` |
| `docs/markings.yaml` | Diffusion markings: closed vocabulary | Yes, after `make markings` |
| `contracts-index.yaml` | Generated summary of all contracts | **Never** — regenerate with `make index` |

Each generator never overwrites an existing file (`--reset` restores the template), and the
build validates the structure of every one of them at load time — a misspelled layer id or a
bad hex color stops the build, it never passes silently.

## Environment variables

| Variable | Role |
|---|---|
| `CATALOG_DB_TYPE` | Seed query syntax: `bigquery` (default), `snowflake`, `postgres`, `clickhouse`, `databricks` |
| `CATALOG_DB_CONSOLE_URL` | The "Open in …" link template, `https://`, with `{project}`, `{dataset}`, `{table}` |

## Cost profile

The catalog itself is static files on a static host: the demo runs at zero monthly cost on
Cloudflare's free Pages plan. The only metered component is the optional AI view, a few
cents per question, capped daily.

---

Previous: [04 — Steward guide](04-steward-guide.md) · Next: [06 — Adopting dataprodex](06-adopting-dataprodex.md) · [All pages](README.md)
