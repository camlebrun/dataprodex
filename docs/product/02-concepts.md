# 02 — Concepts

[All pages](README.md) — part **2** of 7

Every term the catalog uses, one page, in the order you will meet them. For each concept:
what it is, where it is declared, where you see it in the catalog, and — just as important —
what it does not guarantee.

> [!IMPORTANT]
> One sentence recurs on every concept below: **it informs, it does not protect.** A
> classification, a PII tag, a profile, a marking — each is a declaration in a contract,
> displayed faithfully. None of them grants or restricts access; access rights are set in
> the database.

The conventions that govern contract authors live in [`docs/conventions.md`](../conventions.md);
this page is the reader's version of them.

## On this page

- [Data contract (ODCS)](#data-contract-odcs)
- [Data product, table, column](#data-product-table-column)
- [Layers](#layers)
- [Business flows](#business-flows)
- [Lineage, column by column](#lineage-column-by-column)
- [Classification: C0 to C3 (and TBD)](#classification-c0-to-c3-and-tbd)
- [PII tags](#pii-tags)
- [customer_key](#customer_key)
- [Diffusion markings](#diffusion-markings)
- [Quality checks and service levels](#quality-checks-and-service-levels)
- [Metrics (semantic layer)](#metrics-semantic-layer)
- [The seed query](#the-seed-query)
- [Profiles](#profiles)

## Data contract (ODCS)

A data contract is a YAML file that declares one data product: its tables, its columns, each
column's description, classification, lineage, quality checks, and service levels. dataprodex
follows the [Open Data Contract Standard](https://github.com/bitol-io/open-data-contract-standard/tree/v3.2.0),
version 3.2.0, validated against the official JSON Schema, unmodified.

| | |
|---|---|
| Declared in | one `*.odcs.yaml` file per data product, under `contracts/` (path configurable) |
| Visible in | the whole catalog — a "contract" and a "row of the register" are the same thing |
| Does not guarantee | any runtime behavior. The contract is a promise written by the team that owns the data; the catalog displays it as written. |

Contract texts stay in whatever language the team writes them (French in the demo). The
interface itself is English.

## Data product, table, column

A contract declares one or more **objects** (a table or a view), each with **properties**
(columns). The catalog shows one page per contract with every column, its description, its
sensitivity, and — for core and customer contracts — the upstream columns it is built from.

## Layers

Contracts are organized in **layers**, declared as an ordered list in `dataprodex.config.yaml`
(see [ADR-0001](../adr/0001-layers-configurables-yaml.md)). The order carries the semantics:

- the **first** layer (raw in the demo) mirrors external source systems — one contract per
  source table, reading nothing else;
- **intermediate** layers (core in the demo) hold shared business rules, written once;
- the **last** layer (customer in the demo) holds the final products, ready for analysis.

A layer can be flagged `noPii`: no direct personal data may live there (the demo's core
layer), which is where the pseudonymized customer key is computed once and for all.

The number of layers, their ids and labels are **configurable** — raw/core/customer is the
demo's shape, not a law. A project can declare more layers, rename them, or drop the layer
structure altogether: a contract without a `layer` field is a *free contract* (the "dbt docs"
mode), rendered in the graph by topological depth instead of in a layer lane.

A layer only reads **the previous layer** (plus itself if intermediate): a product never
reads a source directly. This is validated, not assumed.

| | |
|---|---|
| Declared in | `dataprodex.config.yaml` (ordered list); each contract carries its layer |
| Visible in | the register grouped by layer, the side tree, and the lineage graph (one lane per layer) |
| Does not guarantee | that the code behind the contract respects the layer. It is a declared structure, validated at build time. |

## Business flows

A **business flow** groups the final products that serve one business question (acquisition,
audiences, sales in the demo). Each flow is declared with its id, its question, and its
owning team in `docs/flows.yaml`; contracts reference flows explicitly.

| | |
|---|---|
| Declared in | `docs/flows.yaml` (id, question, owner); referenced by each contract |
| Visible in | the register and tree grouped by flow (`?group=flow`); a flow's lineage is its subgraph, read by topological depth |
| Does not group | anything but final products: sources and core contracts show in the layer view regardless |

## Lineage, column by column

Lineage says, for each column, **which upstream columns it is built from**. It is declared in
the contract itself, in three logics:

| Logic | Meaning | Declares |
|---|---|---|
| `map` | Rename or trivial cast of one upstream column | the upstream column |
| `transform` | Computation from one or more upstream columns | sources + SQL expression |
| `create` | No lineage — the contract introduces the column | nothing |

Source-layer contracts map directly from external systems, referenced as
`<system>#<object>.<field>` (e.g. `shopify#orders.email`).

In the lineage graph, every column displayed in a node carries a letter:

| Letter | Meaning |
|---|---|
| T | Transformation — computed from upstream columns |
| R | Rename — an upstream column under a different name |
| P | Pass-through — copied as-is from an upstream column |
| C | Creation — no lineage, declared by the contract itself |

| | |
|---|---|
| Visible in | the contract page ("Lineage declared"), the lineage graph, and the column trace — always also in text: the side tree and the register carry the full structure |
| Does not guarantee | that the real SQL computes what the expression says. Expressions are shape-validated, never parsed or executed. |

## Classification: C0 to C3 (and TBD)

Every first-level property carries a **classification** on a four-level scale:

| Level | Meaning |
|---|---|
| C0 | Public |
| C1 | Internal |
| C2 | Confidential |
| C3 | Restricted |

The scale is known and ordered: the sensitivity filters, the comparisons, and the seed query
all rest on it.

> [!NOTE]
> `TBD` is **not a fifth level**: it means the classification is not decided yet (a legal
> opinion pending, for instance). It is accepted at the door — it feeds the steward's review
> list — but it is never comparable, never the highest of a contract, never a classification
> gap, never transmitted downstream, and it stays out of the seed query.

| | |
|---|---|
| Declared in | every first-level property of every contract |
| Visible in | contract pages, register rows (contract sensitivity = highest level), the steward's review lists |
| Does not protect | anything. A classification informs; access is governed in the database. |

## PII tags

Three tags, beyond classification, mark personal data:

| Tag | Meaning |
|---|---|
| `pii` | Direct personal data — must be classified C3 |
| `pseudonymized` | Pseudonymized identifier (any `*customer_key` column) — C2 |
| `pii_potential` | Potentially personal — declared but not confirmed, feeds the steward's review |

| | |
|---|---|
| Visible in | contract pages (column badges), register rows, the `personal` and `potential` data filters |
| Does not protect | same rule as classification: a tag is a declaration, not an authorization. |

## customer_key

The pseudonymized customer identity is computed **once**, in a `noPii` layer, with a fixed
SHA-256 expression; every downstream layer reuses it as-is, without recalculating. Any
`*customer_key` column is C2 and tagged `pseudonymized`. The expression is part of the
non-negotiable hard-coded core ([ADR-0001](../adr/0001-layers-configurables-yaml.md)).

## Diffusion markings

On top of C0-C3, some columns carry a **marking** — an audience restriction like `EC_C3`
(export control) or `COMEX only`. The vocabulary is closed and declared in
`docs/markings.yaml`; a marking is posed at the source and **transmitted transitively** to
every column derived from a marked one, and the validator enforces the propagation.

| | |
|---|---|
| Declared in | `docs/markings.yaml` (closed vocabulary); posed as a tag on source columns |
| Visible in | register rows and contract pages |
| Does not control access | it informs about intended diffusion. Actual rights live in the database. |

## Quality checks and service levels

Contracts declare quality checks (with expected values, e.g. `rowCount > 0`) and SLA fields
(freshness, availability). The catalog counts and displays them.

> [!WARNING]
> The catalog never runs them. A check says what the team promises to check, never that it
> passed. The catalog never says "verified".

## Metrics (semantic layer)

A **metric** is a KPI defined outside the contracts, in semantic model files: Apache Ossie
(`0.3.0.dev0` YAML, or the `0.1.x` JSON that dbt writes), or dbt YAML semantic models. The
section is **optional**: without `paths.ossie` in the config, or without model files, the
catalog is exactly the same as without the feature.

The metric page shows what is **declared**: the qualified table name, the columns read
(linked, with their classification), the formula as written, the contract cautions and the
table's personal-data columns, the owner when dbt declares `config.meta.owner` (otherwise
"not declared" — never the contract's team), and the products downstream of the columns it
reads. *Copy formula* copies the declared expression, unchanged, and nothing else. When a
reference cannot be resolved (computed field, query source, dialect-only expression), the
page says "Columns not fully resolved" — the build does not guess.

Every metric carries a **tag naming the format it was declared in** — dbt, or the Ossie
version — so you can see which file a definition lives in. When the same metric is
declared in another file (same name, same dataset), the page says **"Also declared in"**
and one click switches to that declaration — the URL follows, so the choice is
shareable. The page also shows the **declared code** of the metric, extracted from its
file exactly as written (the demo deliberately declares some metrics twice, once in Ossie
and once in dbt, so the two formats can be compared side by side; the *Possible
duplicates* section lists them — text comparison only).

> [!IMPORTANT]
> No screen composes, splits, filters or re-grains a metric, and none produces a query for
> it. A legitimate variant is another **declared** metric, reviewed by pull request. Someone
> can always write their own query in the warehouse — the catalog does not see it, and does
> not promise otherwise.

A faulty model (invalid file, unsupported version, ambiguous source, duplicate name) does
not stop the build: it is left out and listed on the Metrics page; `--strict` fails the
build instead. `make metrics-check` reports duplicate definitions (same name or label with
different expressions, same compiled expression over the same columns under different
names) as JSON, and exits non-zero so an adopter's CI can block.

| | |
|---|---|
| Declared in | semantic model files under `paths.ossie` (Ossie YAML/JSON, dbt YAML) |
| Visible in | the Metrics view and each contract page ("metrics declared, not computed") |
| Does not guarantee | that anything was computed, or that two metrics with the same text are equivalent: duplicates are found by text comparison only |

## The seed query

Each contract page provides a **starting query** for the database: it reflects the declared
structure — table, dataset, columns — excluding `TBD` columns until they are decided.
`Copy query` copies it; `Open in …` jumps to the database console (BigQuery, Snowflake,
PostgreSQL, ClickHouse or Databricks, depending on the build settings).

| | |
|---|---|
| Generated from | the declarations only, at build time |
| Does not reflect | real data. If the contract is wrong or carries a `Forbidden` badge, the query serves the data as it is — the page says so. |

## Profiles

The catalog serves two profiles with the same pages and the same data. The profile only
changes the **home page** and the **access to the Trace view**:

- **Analyst** — home starts from the final, analysis-ready tables.
- **Data steward** — home starts from the columns to review, each with its reason, and the
  Trace view is available. Without the steward profile, the Trace view answers a 404 — by
  design, server-side on the published demo.

Switch profiles in Settings, or force it with `?as=steward` in the URL. A profile informs the
interface; it never hides or protects data.

---

Previous: [01 — What is dataprodex](01-what-is-dataprodex.md) · Next: [03 — Analyst guide](03-analyst-guide.md) · [All pages](README.md)
