# ADR-0003 — La metric layer : Ossie définit la métrique, ODCS décrit la donnée

- **Statut** : Accepté, complété par [ADR-0004](0004-kpi-gouverne-ossie-odps.md)
- **Date** : 2026-12-07
- **Spec** : `.kiro/specs/metric-layer-ossie/`

## Contexte

Le catalogue doit montrer les métriques partagées et leur calcul. ODCS décrit des tables et des
colonnes : ce n'est pas une couche de métriques. La piste précédente (couche KPI et fiche produit
sur ODPS 4.1, jamais fusionnée) a été retirée de la branche après un challenge.

Le besoin n'est pas prouvé : aucun adoptant, aucune mesure d'usage (`PRODUCT.md`, « Evidence on
Hand »). Le périmètre est donc minimal.

## Décision

### Responsabilités

| Standard | Responsabilité | Ne fait pas |
|---|---|---|
| **ODCS 3.2.0** | La donnée : tables, colonnes, lineage, classification | Définir une métrique |
| **Apache Ossie `0.3.0.dev0`** | La métrique : expression, datasets, champs, relations | Fixer une cible, nommer un produit |
| **ODPS** | Aucune dans ce produit aujourd'hui | — |

1. Les modèles Ossie sont **facultatifs** et lus tels quels (`paths.ossie`). Sans eux, le build
   est identique octet pour octet.
2. dataprodex **ne calcule aucune valeur** et n'exécute aucune expression.
3. Aucune clé maison : seuls des champs Ossie sont lus.
4. La jointure se fait sur `datasets[].source`, qui désigne la table physique d'un contrat.
   C'est une convention de dataprodex : la spec Ossie ne définit aucun lien aux contrats ODCS.
5. La lecture d'Ossie est isolée dans un module : un changement de version ne touche que lui.
6. **Pas de promesse ni de cible.** L'exigence « quelle promesse » est levée par le propriétaire
   le 2026-12-07.
7. **Version lue : `0.3.0.dev0`, figée au commit `66438e7`** (copie locale du schéma). C'est un
   brouillon non publié, mais les convertisseurs d'`apache/ossie-converters` le visent. Aucune
   release n'est publiée : seul le tag `osi-0.1.1-rc1` existe, sous une forme (JSON, dialectes)
   que le schéma `0.3.0.dev0` refuse ; dataprodex la lit à part (`tools/metrics_ossie01.py`,
   complément amené par l'ADR-0004).

## Options écartées

| Option | Motif |
|---|---|
| ODPS 4.1 (Linux Foundation) pour les cibles | Seule plus-value utile : déclarer une cible et les produits engagés. Aucun besoin prouvé, un fichier de plus par produit, formule à réécrire en texte |
| ODPS Bitol 1.1 | Pas de champ KPI trouvé dans les pages lues |
| ODCS comme couche de métriques (`semanticType: measure`) | Décrit une colonne, pas une métrique réutilisable avec ses jointures |
| Lien seul (`authoritativeDefinitions`) | Pointe vers le calcul sans le montrer |
| Format maison | Interdit |

## Conditions de réexamen

- **ODPS** : un comité veut suivre des objectifs par produit, des données sont proposées à
  l'extérieur (licence, tarif), ou un adoptant a des fichiers ODPS.
- **Version d'Ossie** : une release est publiée, ou un adoptant fournit une autre version
  (aucune `0.3.0-incubating` n'est annoncée à ce jour). D'ici là, le brouillon peut changer à
  tout moment.
- **Catalogues** : le groupe « Catalog Integration » d'Ossie prévoit découverte et versionnage
  des modèles (`ROADMAP.md`). À suivre avant d'aller plus loin que la lecture.

## Conséquences

- Les profils restent deux (analyste, data steward). La fiche marketplace et le profil métier
  sont abandonnés.
- Ossie est en incubation : une migration de format est probable.
- Une métrique Ossie ne porte ni unité ni responsable (les unités sont sur la feuille de route) :
  l'écran n'en affiche pas.
- `datasets[].source` peut être une requête et non une table : elle n'est alors pas jointe.
- La jointure ne vaut que si `source` correspond à une table de contrat. Sinon l'écran le dit.

## Références

- Apache Ossie : <https://github.com/apache/ossie>, commit `66438e7` : `core-spec/spec.md`,
  `core-spec/ossie-schema.json`, `docs/spec_changes.md`, `ROADMAP.md`
- Convertisseurs : <https://github.com/apache/ossie-converters>
- ADR-0001 (un seul axe de lecture), `PRODUCT.md`, `AGENTS.md`
