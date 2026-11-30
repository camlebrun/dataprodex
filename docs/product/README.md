# dataprodex product documentation

dataprodex reads [ODCS](https://github.com/bitol-io/open-data-contract-standard/tree/v3.2.0) data
contracts and builds a data product catalog from them: tables, columns, and column-level
lineage. The catalog is a static site — no backend, no dependency, no tracking — generated
entirely from what the contracts declare.

**What you see is what the contracts say.** Nothing is measured, inferred, or observed at
runtime. If a lineage edge exists, it is because a contract declares it.

This documentation set covers the product end to end. Read it in the order that matches what
you are here for:

| You are… | Start with | Then |
|---|---|---|
| A data analyst looking for the right table | [03-analyst-guide.md](03-analyst-guide.md) | [02-concepts.md](02-concepts.md) when a term is unclear |
| A data steward reviewing classifications | [04-steward-guide.md](04-steward-guide.md) | [02-concepts.md](02-concepts.md), especially classification and markings |
| Adopting dataprodex on your own contracts | [06-adopting-dataprodex.md](06-adopting-dataprodex.md) | [05-under-the-hood.md](05-under-the-hood.md) |
| Curious what dataprodex is and is not | [01-what-is-dataprodex.md](01-what-is-dataprodex.md) | [07-faq-and-limits.md](07-faq-and-limits.md) |

## The pages

1. [01 — What is dataprodex](01-what-is-dataprodex.md) — positioning, what it does, what it deliberately does not do.
2. [02 — Concepts](02-concepts.md) — every term the catalog uses: data products, layers, flows, lineage, classification, PII, markings, and what each one does and does not guarantee.
3. [03 — Analyst guide](03-analyst-guide.md) — finding a table, reading a contract page, following lineage, filtering, sharing pages.
4. [04 — Steward guide](04-steward-guide.md) — the review lists, the Trace view, forbidden classification signals, and diffusion markings.
5. [05 — Under the hood](05-under-the-hood.md) — the full pipeline from YAML contracts to the static site, the validation rules, and the generated configuration files.
6. [06 — Adopting dataprodex](06-adopting-dataprodex.md) — step by step, from `git clone` to a catalog running on your own contracts.
7. [07 — FAQ and limits](07-faq-and-limits.md) — the honest list of what the catalog does not do, and answers to common questions.

## Companion documents

- [`docs/guide-utilisation.md`](../guide-utilisation.md) — the French user guide; the reference for francophone readers of the demo.
- [`docs/conventions.md`](../conventions.md) — the contract conventions (naming, lineage, classification); authoritative for anyone writing contracts.
- [`docs/demo-lot1.md`](../demo-lot1.md) — the public demo: perimeter, deliberate edge cases, known limits.
- [`docs/adr/0001-layers-configurables-yaml.md`](../adr/0001-layers-configurables-yaml.md) — why the layer structure is configurable and what stays non-negotiable.

The live demo runs on the real contracts of this repository:
[demo-dataprodex.camillelebrun.fr](https://demo-dataprodex.camillelebrun.fr).
