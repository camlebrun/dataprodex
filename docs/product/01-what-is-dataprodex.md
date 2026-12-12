# 01 — What is dataprodex

[All pages](README.md) — part **1** of 7

dataprodex is a catalog for data products, built from [ODCS v3.2.0](https://github.com/bitol-io/open-data-contract-standard/tree/v3.2.0)
data contracts. You write a YAML contract per data product; dataprodex validates them, then
generates a browsable catalog: every table, every column, and the column-level lineage that
connects them.

## The one-line contract with the reader

**What you see is what the contracts say.** A lineage edge exists because a contract declares
it. A quality check appears because a contract declares it. Nothing is measured against the
real database, and nothing is inferred at runtime. Every screen honors that promise, and says
so when it matters ("declared, not run").

This single principle drives everything else:

- The catalog is **read-only**. There is no edit button, no write action, no account system.
  To change a definition, you change the contract and rebuild — by pull request.
- A classification, a profile, or a marking **informs and protects nothing**. It tells you
  what the contract declares about the data; it does not grant or restrict any access.
- The catalog **never executes** a query, a check, or an SLA. It shows what is promised, not
  what happened.

## What you get

- A **register** of all contracts with owner, purpose, sensitivity, and declared checks.
- **Search** across contracts, columns, and descriptions (<kbd>/</kbd> or <kbd>Ctrl</kbd> + <kbd>K</kbd>).
- **Column-level lineage**: for each column, the upstream columns it is built from, and a
  graph view of who reads whom across the whole catalog.
- **Classification signals**: forbidden classifications (a column classified below its
  sources), undecided classifications (`TBD`), potential personal data awaiting review.
- **A seed query** per contract — a starting `SELECT` reflecting the declared structure,
  ready to paste into your database console.
- **An optional Metrics view** — KPIs declared in semantic model files (Apache Ossie or dbt),
  each with the table and columns it reads, their classification, and the declared formula.
  The catalog displays metrics as written; it never computes one, and never composes a
  variant.
- **Two home pages, same data**: analysts start from the analysis-ready tables; data
  stewards start from the columns that need review.
- **Shareable URLs**: every filter, grouping, and view state survives a reload and a copy
  to a colleague.

## What it is not

- Not a data quality tool: quality checks and SLAs are declared and displayed, never run.
- Not an access-control system: no authentication, no permissions. Markings and
  classifications are governance signals, not guards.
- Not a pipeline orchestrator: the repository contains contracts and their controls only —
  no dbt, no jobs, no data.
- Not a lineage discovery tool: lineage is declared in the contracts. If the declaration is
  wrong, the catalog shows the wrong thing, faithfully.
- Not a semantic layer or a query composer: metric formulas are declared in semantic model
  files and shown as written. The catalog computes no metric, composes no variant, and
  produces no query for a metric — a variant is another declared metric, reviewed by pull
  request.

## Who it is for

Two profiles use the same pages and the same data; only the home page and access to the
Trace view change.

| Profile | What they come for |
|---|---|
| **Analyst** — self-serve | Find the right table, check whether you can use it, see where its columns come from, copy a seed query. |
| **Data steward** — governance | Review the columns flagged for attention, each with its reason; trace a classification across all layers; catch columns classified below their sources. |

A third profile works behind the scenes: the **adopter** — another team pointing dataprodex
at its own contracts. Everything demo-specific is optional or configurable; the adoption
guide covers it ([06-adopting-dataprodex.md](06-adopting-dataprodex.md)).

## How to try it

> [!TIP]
> The fastest local run: clone the repository, `make install`, then `make catalog-open` —
> Python 3.12+ is the only prerequisite.

The public demo is built from the 26 real contracts of this repository, including deliberate
edge cases for every signal: [demo-dataprodex.camillelebrun.fr](https://demo-dataprodex.camillelebrun.fr).
Its perimeter and known limits are documented in [`docs/demo-lot1.md`](../demo-lot1.md).

---

Next: [02 — Concepts](02-concepts.md) · [All pages](README.md)
