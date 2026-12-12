# Décrire un KPI : dbt MetricFlow ou ODPS 4.1

Date : 2026-12-08. Lié à l'[ADR-0004](adr/0004-kpi-gouverne-ossie-odps.md).

## En bref

- **dbt MetricFlow** décrit ce que le KPI mesure et comment il est calculé.
- **ODPS 4.1** décrit l'objectif qu'on lui fixe.

L'un ne remplace pas l'autre.

## Comparaison

| | dbt MetricFlow | ODPS 4.1 |
|---|---|---|
| Calcul | Structuré et exécutable : simple, ratio, dérivé, cumulatif, conversion | Texte libre |
| Filtres | Déclarés dans la métrique | Au mieux dans le texte |
| Table | Par le semantic model, rattaché à un modèle dbt | Non |
| Dimensions et jointures | Dimensions et entités déclarées | Non |
| Nom, description | Oui | Oui |
| Propriétaire | Par convention, `config.meta.owner` | Champ prévu |
| Unité, cible, sens, échéance | Pas de champ dédié | Oui |

## Exemple : le taux de retour

- **MetricFlow** : montant retourné divisé par montant vendu, avec le filtre de chaque terme.
- **ODPS 4.1** : « taux de retour, en %, à garder sous 5 % » (cible donnée pour l'illustration).

## Pour dataprodex

L'ADR-0004 retient la couche sémantique dbt ou Apache Ossie, et ni ODPS 4.2 ni ODPS Bitol pour
l'instant. ODPS 4.1 est remplacée par la 4.2.

Un ODPS deviendrait utile dans l'un de ces cas :

- des cibles fixes par KPI sont demandées ;
- un data product est publié comme une offre (licence, prix, SLA) ;
- un adoptant a déjà des fichiers ODPS et veut les voir dans le catalogue.

Le cas échéant, viser la 4.2. La formule serait alors écrite deux fois, `calculation` étant requis.
