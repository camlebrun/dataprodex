# Catalogue v2 — Lot 1 (justesse) : plan d'implémentation

> Exécution : un lot à la fois, test qui échoue d'abord, puis code, puis `make check`, `make catalog-v2`.
> Spec de référence : `docs/superpowers/specs/2026-11-28-catalog-v2-10sur10-design.md` (prime en cas de désaccord).
> Aucun commit, push, publication, ni modification de `.github/` sans accord explicite. Jamais `git add -A`.

**Objectif du lot.** Le marquage devient réel et contournable nulle part : posé à la source, propagé de
façon transitive, exclu des requêtes, et contrôlé par `make check`. Les requêtes ne proposent ni
donnée marquée, ni C3/non classé, ni `pii_potential`, et ne filtrent « dernière date » que pour les
instantanés déclarés.

**Décisions actées** (voir la spec et la session) :

- Marquages sur un fil fictif distinct : `raw__targets__finance` → `core__targets` →
  `comex_monthly.revenue_target_amount` (`comex_only`) et `ventes_france_monthly.store_target_amount`
  (`ec_c3`). Le chiffre d'affaires réalisé redevient non marqué.
- Conséquence assumée du niveau-colonne : pour que les deux marquages distincts existent, la source
  brute porte **deux colonnes distinctes** (`revenue_target_amount`, `store_target_amount`), chacune
  avec son marquage. Un `target_amount` unique filtré par périmètre ne permet pas de marquage
  différent aval (le marquage est par colonne, pas par ligne).
- `kpis_monthly` reste la table de référence du chiffre d'affaires (développée au lot 3) ; sa règle de
  classification reste non bloquante (5 écarts assumés pour la démo).
- L'ordre sources, core, customer est conservé ; la vue IA reste éteinte par défaut ; le libellé
  `EC_C3` est conservé et expliqué au lot 2.

## Tâche 1 : le fil des objectifs (contrats, docs, comptage)

**Fichiers :** `contracts/raw/finance/raw__targets__finance.odcs.yaml` (nouveau),
`contracts/core/core__targets.odcs.yaml` (nouveau), `contracts/customer/sales/comex_monthly.odcs.yaml`,
`contracts/customer/sales/ventes_france_monthly.odcs.yaml`, `docs/use-cases/{comex_monthly,ventes_france_monthly}.md`,
`docs/conventions.md`, `docs/markings.yaml` (inchangé), `CODEOWNERS`, `README.md`, `Makefile` (commentaire),
`CHANGELOG.md`, `tools/validate_lineage.py` (comptage seul).

- [ ] `raw__targets__finance` : domaine `finance`, dataset `raw_finance`, équipe `team-finance`
      (`@org/team-finance`), système externe `finance_export` (à ajouter à la liste des systèmes des
      conventions). Table `targets`, grain : une ligne par mois (périmètre France, données fictives).
      Colonnes : `month_date` (DATE, C1, PK), `currency` (STRING, C1), `revenue_target_amount`
      (NUMERIC, C2, `tags: [comex_only]`), `store_target_amount` (NUMERIC, C2, `tags: [ec_c3]`),
      plus `meta_loaded_at` et `meta_source_file`. Champs `map` avec source externe
      `finance_export#targets.<champ>` (L006), contrôles qualité raw habituels (L010/L014).
- [ ] `core__targets` : objet `targets`, PK `month_date`, mêmes quatre colonnes métier en `map`
      depuis `raw__targets__finance#targets.<champ>`, chacune portant **son** marquage (la
      transmission n'est pas une raison pour ne pas l'écrire : L021 le contrôlera).
- [ ] `comex_monthly` : retirer `comex_only` des quatre colonnes existantes (`month_date`,
      `net_revenue_amount`, `ad_spend_amount`, `meta_computed_at`), ajouter `revenue_target_amount`
      en `map` depuis `core__targets#targets.revenue_target_amount` avec `tags: [comex_only]`, C2.
      Bump MINOR (nouvelle colonne rétrocompatible).
- [ ] `ventes_france_monthly` : retirer `ec_c3` de `net_revenue_amount`, ajouter
      `store_target_amount` en `map` depuis `core__targets#targets.store_target_amount` avec
      `tags: [ec_c3]`, C2. Bump MINOR.
- [ ] `docs/conventions.md` : sources du lot 1 + `finance` ; ligne du tableau domaines/datasets
      (`finance`, `raw_finance`, `team-finance`, `@org/team-finance`) ; système `finance_export` ;
      section marquages mise à jour (transmission **et** contrôle L021, voir tâche 4) ; documenter
      `pii_potential` (exclu des requêtes v2, contenu libre susceptible de contenir des données
      personnelles) ; documenter `snapshotColumn` (customProperties d'objet, filtre « dernière date »).
- [ ] `docs/use-cases/` : les deux fiches disent aujourd'hui « toutes les colonnes portent
      `comex_only` » / « le CA porte `ec_c3` » — réécrire : seul l'objectif est marqué, le réalisé
      ne l'est pas, le marquage vient de la source `raw__targets__finance`.
- [ ] `CODEOWNERS` : `contracts/raw/finance/ @org/team-finance`.
- [ ] Comptage : `tools/validate_lineage.py` `RAW_COUNTS["finance"] = 1` (15 raw), `CORE_COUNT = 6` ;
      même comptage dans le commentaire du `Makefile`, la ligne `make check` du `README.md` et
      l'en-tête de `validate_lineage.py`. Entrée `CHANGELOG.md`.
- [ ] `make check` passe (schema + lineage strict + tests existants adaptés : les tests
      `test_markings_are_read_and_never_lost` et `test_marked_columns_never_reach_a_query` de
      `tests/test_catalog_v2.py` codent l'ancienne répartition des marquages et sont mis à jour
      dans cette tâche).

## Tâche 2 : niveau et marquages effectifs, transitifs (Bloquant)

**Fichiers :** `tools/build_catalog_v2.py`, `tests/test_catalog_v2.py`.

- [ ] Test d'abord (copie tmp des contrats, style existant) :
  - marquage perdu au saut 2 : retirer `comex_only` de `core__targets.revenue_target_amount` →
    `comex_monthly.revenue_target_amount` porte `missing == ["comex_only"]` **et** est exclue de la
    requête (critère : test à deux sauts, la 3e colonne est signalée et exclue) ;
  - classification sur deux sauts : passer `raw__orders__shopify#orders.total_amount` en C3 →
    `core__sales_events.amount_eur` **et** `kpis_monthly.net_revenue_amount` sont signalées
    `below: C3` et exclues.
- [ ] Code : ordonner les arêtes du lineage (raw → core → client, acyclique par L005), puis propager
      au fil de l'eau le niveau effectif (max de la colonne et de ses sources directes) et les
      marquages effectifs (union) ; `below` et `missing` comparent le déclaré à l'effectif. Les
      fonctions `_flag_below_sources` / `_flag_missing_markings` fusionnent en une passe unique.
- [ ] Invariant global ajouté : aucune colonne retenue par une requête ne porte `marks` ni
      `missing` (couvre le critère « aucune requête proposée ne contient une colonne descendant
      d'une colonne marquée »).

## Tâche 3 : requêtes honnêtes (instantanés, pii_potential, pseudonymisation)

**Fichiers :** `tools/build_catalog_v2.py`, `contracts/customer/audiences/audiences.odcs.yaml`,
`tests/test_catalog_v2.py`.

- [ ] `audiences` : déclarer l'instantané sur l'objet de schéma
      (`customProperties: [{property: snapshotColumn, value: audience_date}]`).
- [ ] Test d'abord :
  - `kpis_monthly` : aucune clause `WHERE <date> = (SELECT MAX(...))` dans sa requête (ce n'est pas
    un instantané, chaque mois compte) ; `audiences` garde le filtre ;
  - `event_params` (et toute colonne `pii_potential`, imbriquée comprise) absente de toutes les
    requêtes, avec sa raison dans `excluded` ;
  - copie d'e-mail taguée `pseudonymized` : ajouter dans une copie tmp une colonne C2 `map` depuis
    `raw__orders__shopify#orders.email` avec `tags: [pseudonymized]` → signalée `below: C3` et
    exclue (l'exception n'accepte que la règle de hachage canonique).
- [ ] Code : le filtre « dernière date » ne s'applique qu'aux tables dont l'objet déclare
      `snapshotColumn` (colonne existante, sinon échec de génération) ; `_exclusion` écarte
      `pii_potential` avec sa raison ; l'exception C3→C2 `pseudonymized` exige que
      `transformExpression` soit la forme canonique `IF(NULLIF(TRIM(<col>), '') IS NULL, NULL,
      TO_HEX(SHA256(LOWER(TRIM(<col>)))))` (espacements libres, nom de colonne de la source),
      définie dans `docs/conventions.md` §4.

## Tâche 4 : les marquages entrent dans la CI

**Fichiers :** `tools/validate_lineage.py`, `tests/test_validators.py`, `tests/fixtures/`.

- [ ] L021 — marquages : vocabulaire fermé (`docs/markings.yaml` : un tag de marquage inconnu est
      une erreur) et transmission (une colonne dérivée d'une colonne marquée porte le marquage ;
      la propagation est transitive sur `transformSourceObjects`, mêmes deux sauts qu'en tâche 2).
      Un marquage perdu fait échouer `make check` (critère d'acceptation).
- [ ] L022 — `snapshotColumn` : la propriété désigne une colonne existante de l'objet (et une
      colonne de clé primaire DATE), sinon erreur.
- [ ] `tests/fixtures/broken/` : un cas par règle (`l021_marking_lost`, `l022_snapshot_column`),
      `expect.txt` avec code et extrait ; `test_each_rule_has_a_broken_fixture` passe de
      `range(1, 21)` à `range(1, 23)`.
- [ ] La règle de classification reste non bloquante (aucune règle CI sur l'écart `kpis_monthly`).

## Tâche 5 : limite écrite dans le Doc

**Fichiers :** `tools/catalog_v2/doc.html`, `tools/catalog_v2/doc.fr.html`, `tests/test_catalog_v2.py`.

- [ ] Test d'abord : phrase présente dans les deux pages Doc — les requêtes de départ ne couvrent ni
      filtres ni jointures ; elles listent des colonnes, l'analyse est à écrire (critère :
      « phrase présente »).
- [ ] Code : ajouter la phrase dans les deux langues, sans toucher au reste du Doc (le contenu
      actuel est conservé par la spec d'origine).

## Vérification du lot

1. `make check` (schema, lineage strict 15/6/5, pytest) puis `make catalog-v2` : génération OK.
2. Reprise un à un des critères d'acceptation du lot 1 de la spec :
   - [ ] test à deux sauts : la 3e colonne est signalée et exclue ;
   - [ ] aucune requête proposée ne contient une colonne descendant d'une colonne marquée ;
   - [ ] `kpis_monthly` sans filtre « dernière date » ; `audiences` filtré ;
   - [ ] `event_params` absent des requêtes ;
   - [ ] une copie d'e-mail taguée `pseudonymized` est signalée ;
   - [ ] un marquage perdu fait échouer `make check` ;
   - [ ] la limite « filtres et jointures » est écrite dans le Doc.
3. Juge du lot : `judge-steward` (constats Bloquant et Important traités avant clôture).
4. Résumé de ce qui est vérifié (tests, commandes lancées) et de ce qui ne l'est pas (notamment :
   rien n'est vu dans un navigateur au lot 1), puis arrêt sur accord.

## Points ouverts signalés à la validation du plan

- Deux colonnes distinctes dans `raw__targets__finance` (conséquence du marquage par colonne) —
  voir « Décisions actées ».
- Classification C2 proposée pour les montants d'objectifs (donnée sensible pour le business).
- Nouveau domaine `finance` : dataset `raw_finance`, équipe `team-finance`, `CODEOWNERS` associé.

## Commits

Aucun sans accord. Proposition au moment venu : un commit par tâche ou un commit pour le lot 1.
