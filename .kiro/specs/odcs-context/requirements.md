# Requirements — Usage guidance (champ ODCS `context`)

## Question servie

« Comment dois-je utiliser cette table, et que ne faut-il pas en faire ? » Analyste et data steward,
mêmes pages.

## Req. 1 — Lecture

1. The build SHALL read the ODCS 3.2.0 `context` field at contract level and on each `schema[]` object.
2. WHEN `context` is a string THEN it SHALL be treated as `instructions`.
3. WHEN no `context` is declared THEN the table payload and the page SHALL be unchanged.
4. Validation stays the existing ODCS schema check; no new error code.

## Req. 2 — Affichage

1. The contract page SHALL show a panel titled "Usage guidance" with `instructions`,
   `verifiedStatements` (question, answer when declared) and `constraints`.
2. A question without `answer` SHALL be shown as a question, with no invented answer.
3. The panel SHALL say "Declared in the contract. Guidance only: nothing enforces it."
4. WHEN a table holds several schema objects THEN object-level entries SHALL name their object.
5. All text SHALL go through `esc()` and keep `lang="fr"`.
6. `verifiedStatements[].answer` SHALL NOT be presented as checked by dataprodex.
7. `id`, `tags`, `authoritativeDefinitions` and `customProperties` of entries are not shown.

## Hors périmètre

Lecture par `ai/ask.js`, recherche sur ce texte, édition, `context` de colonne (absent du schéma).
