# Notes de recherche — session du 2026-12-07

Branche `feat/odps-fiche-produit-kpi` (son nom ne correspond plus au contenu). Ordre de lecture à
la reprise : `cadrage.md`, `docs/adr/0003-metric-layer-ossie.md`, `design.md`, ce fichier.

## Cheminement des décisions

1. Départ : mandat de challenge sur le porteur d'une couche KPI (ODPS 4.1, Ossie, les deux).
2. Verdict du challenge : ODPS LF réduit à `productStrategy`, pas d'adaptateur Ossie.
3. Le propriétaire : ODCS n'est pas une metric layer, il faut répartir les responsabilités.
4. Le propriétaire retire ODPS (« oui »), la cible et la promesse sont abandonnées.
5. Metric layer Ossie. Anciens ADR, maquettes, captures et spec supprimés.
6. Lecture du dépôt Ossie : version 0.1.1 abandonnée au profit de `0.3.0.dev0`.

## ODPS : ce qui a été établi (utile si on y revient)

- **Deux standards portent le sigle ODPS** : Open Data Product *Specification* (Linux Foundation,
  4.x, `product.productStrategy`) et Open Data Product *Standard* (Bitol, 1.1.0, même maison
  qu'ODCS, `outputPorts[].contractId`, pas de champ KPI dans les pages lues).
- LF 4.2 annoncé « final » sur le site, dépôt marqué « RC 1.0 » sans release : à vérifier.
- 4.2 remplace `product.contract: {id}` par des profils (`product.contract.default` ou `$ref`).
  `productStrategy` garde les mêmes champs.
- Schéma 4.1 exécuté : `productStrategy` exige `contributesToKPI` et `productKPIs` ;
  `contributesToKPI` exige `id`, `name`, `unit`, `target` ; chaque `productKPIs[]` exige en plus
  `calculation`.
- Schéma permissif : clés inconnues acceptées, `product: {}` valide.
- Dès que `product.details.<lang>` existe : `name`, `productID`, `visibility`, `status`, `type`
  requis.
- `productStrategy.status` autorise `Achieved` : ne pas l'afficher si ODPS revient.
- Un KPI partagé devrait avoir les mêmes `name`, `unit`, `target`, `direction`, `timeframe`.
- `gh search code contributesToKPI` : base de connaissances de la spec, `Accenture/odps-python`
  (lecture et validation), quelques petits projets. Aucun catalogue vu. Chemins lus seulement.
- OpenMetadata importe et exporte l'ODPS 4.1 ; aucun mapping KPI vu dans la page lue.
- Fichier minimal validé (4.1, 0 erreur) :

```yaml
schema: https://opendataproducts.org/v4.1/schema/odps.yaml
version: "4.1"
product:
  details:
    en: {name: Monthly customer KPIs, productID: kpis_monthly,
         visibility: organisation, status: production, type: dataset}
  contract: {id: kpis_monthly, type: ODCS, contractVersion: v3.2.0}
  productStrategy:
    contributesToKPI: {id: bizkpi-revenue-growth, name: Revenue growth,
                       unit: percent, target: 8, direction: increase, timeframe: "2026"}
    productKPIs:
      - {id: kpi-identified-share, name: Identified revenue share,
         unit: percent, target: 60, calculation: identified_net_revenue / net_revenue}
```

## Ossie : ce qui a été établi

- Dépôt lu au commit `66438e7` (`apache/ossie`). Convertisseurs : `apache/ossie-converters`,
  commit `637375a` (dbt, BigQuery, Snowflake, Databricks, Cube, Atlan, Polaris, GoodData…).
  Leur version cible vient d'une recherche de chaînes, pas d'une exécution.
- Seul tag : `osi-0.1.1-rc1`. Pas de 0.2.0 ; prochaine prévue `0.3.0-incubating`.
- Ruptures du brouillon : un modèle par document, `custom_extensions` devenu
  `nonportable_extensions`, `expression.dialects` devenu `nonportable_dialects`, `expression.sql`,
  les expressions de métriques désignent des champs et non des colonnes.
- Le validateur officiel (`validation/validate.py`) vérifie noms uniques, références, SQL via
  `sqlglot` (dépendance que dataprodex évite).
- Couches : 1 modèle, 2 requête relationnelle, 3 table large, 4 ontologie. Seule la 1 nous sert.
- Lu : `spec.md`, `spec_changes.md`, `spec_layers.md`, README ; en partie
  `expression_language.md`, `ROADMAP.md`, `validate.py`. Non lu : ontologie, interfaces de requête.

## Besoin et positionnement

- Aucun adoptant, témoignage ni mesure. Besoin spéculatif, testable à bas coût.
- « Data platform self-serve » n'est pas tenable (ni accès ni provisionnement) ; dire « data
  catalogue built from your contracts ».
- Manquent : un build sur un corpus étranger, le temps clone vers premier catalogue, une
  comparaison avec datacontract-cli, Entropy Data, OpenMetadata.

## ODCS : points relevés

- `transformLogic` contient ici `transform` ; la formule est dans la propriété maison
  `transformExpression`. ODCS prévoit `semanticType: measure` avec la formule dans
  `transformLogic`. Non retenu comme metric layer ; changement non étudié (lineage, build).
- Aucun contrat n'a de bloc `context` : les use-cases restent dans `docs/use-cases/`, qui citent
  encore `contracts/`.

## État du dépôt à la fermeture

- Rien de commité. Suppressions préparées (`git rm`).
- Nouveaux, non suivis : `docs/adr/0003-metric-layer-ossie.md`, `.kiro/specs/metric-layer-ossie/`.
- Docs modifiées (profil métier retiré) : `AGENTS.md`, `PRODUCT.md`, `README.md`,
  `docs/business-context.md`, `docs/guide-utilisation.md`, `docs/product/02`, `05`, `06`.
- **Antérieurs à la session, à ne pas mêler au commit** : `.gitignore`, `docs/conventions.md`,
  `.impeccable/`, `.vibe/agents/`, `.vibe/skills/impeccable/`, `ONBOARDING.md`, `SPEC-SITE.md`,
  `docs/adr/0002-*`, `docs/superpowers/specs/2026-12-05-*`.
- `make test` : 4 échecs, 42 succès (`test_config`, `test_index` x2, `test_layers`) ; les erreurs
  affichées viennent de `contracts/` absent.

## Plan de commits proposé (non validé)

1. `docs: retire la couche KPI ODPS et le profil métier` (suppressions et docs).
2. `docs: ADR-0003 et spec de la metric layer Ossie`.
3. `test: suit la migration du corpus vers example/`.
