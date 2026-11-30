# The demo catalog (lot 1)

The public demo at [demo-dataprodex.camillelebrun.fr](https://demo-dataprodex.camillelebrun.fr) is built from the real contracts in this repository: 26 contracts across the three layers. This page lists what they are, which cases exist on purpose, and the known limits of lot 1.

## Perimeter: 26 contracts

- **15 raw contracts**, one per source table, named `raw__<table>__<source>`: shopify (4), pos (4), ga4 (2), googleads (2), metaads (2), finance (1).
- **6 core contracts** (`core__<name>`): shared business rules, written once. They read from raw or other core contracts.
- **5 customer contracts**, grouped by business flow (`acquisition/`, `audiences/`, `sales/`): `acquisition_monthly`, `audiences`, `kpis_monthly`, plus two marking demonstration cases — `ventes_france_monthly` (`ec_c3`) and `comex_monthly` (`comex_only`). The thread of fictional targets `raw__targets__finance` → `core__targets` carries the markings at the source. Customer contracts only read from core.

## Cases that exist on purpose

- **Forbidden classification**: `kpis_monthly` deliberately keeps classification gaps, so the catalog shows the *Forbidden classification* signal on a real example. The signal is informative — it does not block `make check`.
- **Classification TBD**: `audiences.churn_risk_score` (v3.1.0) is deliberately left `TBD` — a churn score awaiting a legal opinion. It feeds the steward's "Classification TBD" list and stays out of the starting query.
- **Marking demos**: `ventes_france_monthly` (`ec_c3`) and `comex_monthly` (`comex_only`) demonstrate the two audience-restriction markings; `raw__targets__finance` → `core__targets` shows markings declared at the source and propagated.

## Known limits of lot 1

- No conformity check against the real BigQuery tables; `quality` and `slaProperties` are declarative and never executed.
- Lineage is declared at the column level for core and customer contracts; SQL expressions are never executed or parsed, only their shape is validated.
- PII propagation to customer contracts is reviewed manually.
- Fictional values to replace before production: GitHub organization `@org`, GCP project `retail-data-prod`, `retail.example` addresses.

The complete list of limits is in `docs/conventions.md`.
