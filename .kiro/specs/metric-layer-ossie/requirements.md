# Requirements — Metric layer (dbt et Apache Ossie)

Décisions : `docs/adr/0003-metric-layer-ossie.md`, `docs/adr/0004-kpi-gouverne-ossie-odps.md`.
Les Req. 1 à 6 décrivent Ossie `0.3.0.dev0` ; les Req. 7 à 12 les complètent et priment en cas de
contradiction.

## Question servie

« Comment cette métrique est-elle calculée, sur quelles colonnes, et quels produits sont en aval ? »

## Req. 1 — Lecture facultative des modèles

1. WHEN `paths.ossie` is not set, or holds no model file, THEN the build output SHALL be
   byte-for-byte identical to a build without the feature, and no metric UI SHALL appear.
2. WHEN model files exist THEN each SHALL be validated against the local copy
   `schema/ossie-0.3.0.dev0.json`, with no network call. A violation SHALL fail the build (S001),
   naming the file and the field path.
3. WHEN a file declares another `version` THEN the build SHALL fail with S001 and name the
   supported version.
4. One document holds one model. A YAML file with a duplicated key SHALL fail (S001).

## Req. 2 — Jointure avec les contrats

1. A `datasets[].source` SHALL match a contract table on `<project>.<dataset>.<physicalName>`
   (or the equivalent server fields of that contract).
2. WHEN a source matches no contract table, or is a query, THEN the build SHALL warn (S002) and the screen SHALL
   say "Not covered by a contract".
3. WHEN a source matches several contract tables THEN the build SHALL fail (S003).
4. A metric is identified by model, dataset (when dataset-scoped) and name. WHEN two models
   share a `name` THEN the build SHALL fail (S004).
5. WHEN a field maps to a column absent from the matched table THEN the build SHALL warn (S005).

## Req. 3 — Colonnes lues et aval

Les références suivent la section « Name Resolution » de la spec Ossie.

1. A model-scoped metric refers to `dataset.field`. A dataset-scoped metric refers to its fields
   by single name, and to source columns as `source.column`.
2. A field resolves to a column only when its `expression.sql` is a plain column name.
3. `AGG(dataset.metric)` SHALL resolve to the columns of that metric.
4. WHEN a reference cannot be resolved (computed field, `AGG(source.measure)`, query source,
   dialect-only expression) THEN the screen SHALL say "Columns not fully resolved". The build
   SHALL NOT guess.
5. Downstream products SHALL be computed from declared column lineage, and labelled
   "Downstream of the columns this metric reads. This does not mean they use this metric."

## Req. 4 — Affichage

1. A metrics list SHALL show `display_name` (else `name`), description, data type and the
   declared expression: `expression.sql` first, then `nonportable_dialects` labelled by dialect.
2. A metric detail SHALL add datasets, columns read (linked to the column) and downstream products.
3. The contract page SHALL list the metrics reading its tables.
4. Every metric screen SHALL carry "Declared in the semantic model files. Not computed."
5. All model text SHALL go through `esc()`. `ai_context` and `nonportable_extensions` SHALL NOT be shown.
6. Both profiles SHALL see the same metric pages.
7. WHEN `extended_metadata.hidden` is true THEN the metric SHALL be left out of lists and stay
   reachable by URL. The screen SHALL NOT present it as protected.
8. `desired_direction` and `group_labels` SHALL NOT be shown in this version.

## Req. 5 — Qualité

1. `make catalog` and `make test` SHALL pass.
2. New screens SHALL be verified on a real render (`.vibe/skills/catalog-craft/verify-rendu.md`),
   with keyboard access, visible focus, targets of at least 34 px, and a 390 px width.

## Req. 6 — Démo

1. The demo SHALL ship an Ossie model in `docs/semantic/`, enabled by `paths.ossie`.
2. It SHALL hold metrics on core tables: at least one model-scoped and one dataset-scoped.
   The unresolved case is carried by the dbt demo metric (2026-12-08: the Ossie `gross_sales`
   now reads contract columns directly, so no Ossie metric stays on a computed field).
3. At least one metric SHALL read `core__sales_events` and have declared downstream products,
   so both profiles can follow the same path.

## Req. 7 — Autres formats

1. Under `paths.ossie`, the build SHALL also read `*.json` Ossie `0.1.0`/`0.1.1` documents
   (validated against `schema/ossie-0.1.1.json`; only `ANSI_SQL` is analysed) and dbt YAML with
   `semantic_model` under `models` or top-level `metrics`.
2. A dbt model SHALL match a contract table by physical table name, narrowed by the model's
   declared `config.schema` when present (a name shared by a raw mirror stays ambiguous
   without it, and the build does not guess).
3. WHEN a dbt metric cannot be translated faithfully (filter, cumulative, conversion, offset,
   unknown aggregation) THEN its declared text SHALL be shown and it SHALL be unresolved.

## Req. 8 — Aucune variante

1. No screen SHALL compose, split, filter or re-grain a metric, nor produce a query for it.
2. A button SHALL copy the declared expression, unchanged, and nothing else. WHEN there is no
   expression THEN no button SHALL appear.
3. The metric page SHALL show the qualified table name, contract, columns read with their
   classification, contract cautions and the table's personal-data columns.

## Req. 9 — Propriétaire

1. WHEN a dbt metric declares `config.meta.owner` THEN the page SHALL show it.
2. Otherwise the page SHALL show "Owner: not declared". The contract team SHALL NOT be used.

## Req. 10 — Entrepôts

Voir `.kiro/specs/multi-warehouse/requirements.md`.

## Req. 11 — Un modèle fautif n'arrête pas le build

1. WHEN a model file is invalid, has an unsupported version, an ambiguous source or a duplicate
   model name THEN that model SHALL be left out, the build SHALL succeed and warn with the code
   (S001, S003, S004), and the Metrics page SHALL list the left-out file and the reason.
2. WITH `--strict` the build SHALL fail instead.
3. This replaces the "fail the build" clauses of Req. 1 and Req. 2.

## Req. 12 — Doublons

1. A command `make metrics-check` SHALL report, deterministically and as JSON: metrics with the
   same name or label and different expressions, and metrics with the same compiled expression
   over the same columns under different names.
2. It SHALL exit non-zero when it finds any, so a CI can block.
3. The Metrics page SHALL show the findings with "Text comparison only: equivalent calculations
   written differently are not detected."

## Hors périmètre

Valeurs calculées, exécution de SQL, dimensions et découpages, cibles et promesses, ODPS, unité,
profil métier, recherche sur les métriques, ancienne spec dbt (`semantic_models` et `measures`),
exécution de dbt, ontologie.
