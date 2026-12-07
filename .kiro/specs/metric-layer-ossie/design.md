# Design — Metric layer (Apache Ossie)

## Compléments (ADR-0004)

| Module | Rôle |
|---|---|
| `tools/metrics.py` | Forme interne, jointure, résolution, aval |
| `tools/metrics_ossie01.py` | Ossie 0.1.x JSON vers la forme interne |
| `tools/metrics_dbt.py` | YAML dbt vers la forme interne |
| `tools/common.py` | `namespace()`, `qualified()` pour les entrepôts |

## Flux

```
paths.ossie/*.ossie.yaml ─► tools/metrics.py (S001–S005, jointure, colonnes lues)
paths.contracts          ─►        │
                                   ▼
                     tools/build_catalog_v2.py : clé `metrics` (absente sans modèle)
                                   │
                                   ▼
                     tools/catalog_v2/ : vue Metrics + section sur la fiche contrat
```

## Composants

| Composant | Changement |
|---|---|
| `schema/ossie-0.3.0.dev0.json` | Copie de `core-spec/ossie-schema.json` au commit `66438e7` |
| `tools/metrics.py` (nouveau) | Seul module qui connaît la forme Ossie |
| `tools/common.py` | Clé `paths.ossie`. `DEFAULT_PATHS` filtre les clés inconnues (`common.py:236-237`) : l'ajouter là, sans activer la fonction par défaut |
| `tools/build_catalog_v2.py` | Ajoute `metrics` au payload |
| `tools/catalog_v2/logic.js` | Vue `metrics`, URL `?view=metrics&metric=<model>.<name>` (`<model>.<dataset>.<name>` si portée dataset) |
| `tools/catalog_v2/app.js` | Liste, détail, section sur la fiche contrat |

La découverte des contrats suit `CONTRACT_GLOB` (`common.py:386`). Les modèles vivent à part
(démo : `docs/semantic/`).

## Exemple de modèle (validé contre le schéma du commit `66438e7`, 0 erreur)

```yaml
version: 0.3.0.dev0
name: sales
datasets:
  - name: sales_events
    source: retail-data-prod.core.sales_events
    fields:
      - name: amount_eur
        expression: {sql: amount_eur}
      - name: event_type
        expression: {sql: event_type}
    metrics:
      - name: net_revenue
        display_name: Net revenue
        description: Revenue net of returns, VAT included, in EUR.
        datatype: Decimal
        expression: {sql: SUM(amount_eur)}
```

## Liaison ODCS et Ossie

ODCS fait foi pour la donnée, Ossie pour le calcul. La liaison est calculée au build, rien n'est
recopié d'un fichier dans l'autre.

| Ossie | ODCS | Règle |
|---|---|---|
| `datasets[].source` = `a.b.c` | `servers[]` (BigQuery : `project`, `dataset`) + `schema[].physicalName` | Jointure de table (S002, S003). Les autres types de serveur sont à définir |
| `fields[].expression.sql` (colonne simple) | `properties[].physicalName`, sinon `name` | Jointure de colonne (S005). Le lineage utilise ensuite `contrat#objet.colonne` |
| `primary_key`, `unique_keys` | `primaryKey`, `unique` | Proposé : avertissement si contradiction |
| `relationships[]` | `relationships` (objet et colonne) | Proposé : avertissement si contradiction |
| aucune | `classification` | Proposé : « Reads columns classified up to C2 » sur la métrique. Informe, ne protège pas, et ne classe pas le résultat |
| `description` | `description` | Chacune affichée à sa place, jamais fusionnées |

**Sens de la liaison.** Le build part d'Ossie (`source`) : aucun changement dans les contrats.
Un contrat peut en plus pointer vers un modèle avec `authoritativeDefinitions`, champ standard
ODCS, que dataprodex ne lit pas aujourd'hui et dont la jointure ne dépend pas.

Les lignes « Proposé » sont hors de cette version.

## Payload

```json
"metrics": [{
  "model": "sales", "dataset": "sales_events", "name": "net_revenue",
  "label": "Net revenue", "datatype": "Decimal", "description": "…", "hidden": false,
  "sql": "SUM(amount_eur)", "dialects": [],
  "datasets": [{"name": "sales_events", "contract": "core__sales_events"}],
  "columns": [{"contract": "core__sales_events", "column": "amount_eur"}],
  "resolved": true,
  "downstream": ["kpis_monthly"]
}]
```

## Choix de conception

- **Résolution volontairement limitée** : pas d'analyseur SQL (aucune dépendance ; le validateur
  officiel utilise `sqlglot`). On reconnaît les formes de « Name Resolution » quand le champ est
  une colonne simple ; tout le reste est signalé non résolu. Les chaînes entre quotes sont
  ignorées et les identifiants comparés sans tenir compte de la casse.
- **Deux portées** : métriques de modèle (`metrics`) et de dataset (`datasets[].metrics`).
- **Pas de nouvel axe** : la vue Metrics est une liste à part (ADR-0001 inchangé).

## Décisions (2026-12-07)

| # | Question | Décision |
|---|---|---|
| D1 | Onglet « Metrics » ou section dans le registre ? | Onglet : une métrique n'est pas un contrat |
| D2 | Brouillon `0.3.0.dev0` ou 0.1.1 publiée ? | Brouillon figé (ADR-0003, point 7) |
| D3 | Combien de métriques de démo ? | Trois (Req. 6) |
