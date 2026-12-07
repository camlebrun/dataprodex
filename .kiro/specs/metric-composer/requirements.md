# Requirements — Composeur de requête (self-serve)

## Question servie

« Je veux ce chiffre, découpé ainsi : quel SQL lancer, et à quoi faire attention ? »

## Req. 1 — Composer

1. The Metrics page SHALL let the user pick metrics, group-by columns, a date grain and one equality filter.
2. A metric is composable only when it is resolved, reads one contract table and reads no column
   excluded from the starter query (restricted mark, C3, potential PII, TBD, unclassified).
3. All picked metrics SHALL read the same table: picking from another table starts a new query.
   A metric that cannot be composed stays listed, with the reason.
4. Group-by and filter columns SHALL be top-level text, boolean or date columns of that table that are
   not excluded, not a primary key and carry no PII tag.
5. The selection SHALL live in the URL; an unknown value in the URL is ignored.
6. The filter value SHALL be escaped for the SQL dialect.
7. Everything SHALL be deterministic: the same declarations and the same selection give the same
   build and the same SQL, whatever the order of the clicks. No model generates or rewrites SQL.

## Req. 3 — Fiche métrique

1. The metric page SHALL show the query first, split by the first date column by default.
2. It SHALL list downstream aggregated columns with their grain and declared expression, and SHALL say
   they are not proven equivalent. "Same expression text" is a text comparison only.
3. The contract tree SHALL NOT show on metric screens.

## Req. 2 — Ne pas rassurer à tort

1. The screen SHALL say "Generated from the declarations. Not executed, not checked against your warehouse."
2. It SHALL show the contract's usage constraints, limitations and the highest sensitivity read.

## Hors périmètre

Jointures et métriques sur plusieurs tables (version suivante), exécution, graphiques, plusieurs
filtres, tri et limite au choix.
