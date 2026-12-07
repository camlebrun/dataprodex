# Requirements — Metric layer (Apache Ossie)

Décision : `docs/adr/0003-metric-layer-ossie.md`.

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
2. It SHALL hold metrics on core tables: at least one model-scoped, one dataset-scoped, and one
   whose columns are not fully resolved.
3. At least one metric SHALL read `core__sales_events` and have declared downstream products,
   so both profiles can follow the same path.

## Hors périmètre

Valeurs calculées, exécution de SQL, cibles et promesses, ODPS, unité et responsable de métrique,
profil métier, groupement `?group=` par métrique, recherche sur les métriques, export (le composeur a sa spec : `metric-composer`), vérification de la syntaxe SQL des expressions, ontologie et interfaces de requête Ossie.
