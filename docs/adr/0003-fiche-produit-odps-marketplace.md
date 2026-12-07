# ADR-0003 — La fiche produit marketplace : sidecar ODPS v4.1 joint aux contrats ODCS, couche KPI incluse

- **Statut** : Proposé
- **Date** : 2026-12-07 (révisé le 2026-12-07 après lecture du dépôt source Bitol)
- **Portée** : `example/` (migration du corpus de démo, `paths.contracts`), bloc `context` des
  contrats, `docs/odps/` (nouveau), `dataprodex.config.yaml` (`paths.odps`), `schema/odps.json`
  (copie locale), `tools/build_index.py`, `tools/validate_odps.py` (nouveau),
  `tools/build_catalog_v2.py`, `tools/catalog_v2/` (fiche produit + axe `?group=kpi` +
  troisième profil `business` dans `logic.js` `PROFILES`), `tests/`, `PRODUCT.md`, `AGENTS.md`
- **Specs analysées** : ODPS v4.1 (<https://github.com/Open-Data-Product-Initiative/v4.1>) et
  ODCS v3.2.0 (<https://github.com/bitol-io/open-data-contract-standard>, « Peter Flook », APPROVED).

## Contexte

Deux constats amont, vérifiés dans les dépôts sources :

1. **Nos contrats ne sont pas de l'ODCS 3.2.0 « stock » — et c'est prévu par le standard.** Le
   schéma officiel a `additionalProperties: false` à la racine : toute extension passe par les
   points d'extension du standard. `customProperties[].vendor` est exactement ce mécanisme
   (RFC-0035, partagé avec ODPS v1.1.0) : nos extensions `layer`, `flows`, `loadStrategy`,
   `snapshotColumn`, `transformExpression` portent `vendor: dataprodex` et restent valides au
   schéma. De même, `context` n'est **pas** une extension maison : c'est un champ racine standard
   de l'ODCS v3.2.0 (RFC-0038 : `instructions`, `verifiedStatements`, `constraints`), présent
   aussi au niveau objet de schéma. On ajoute ce bloc `context` à nos contrats, et le corpus de
   démo migre dans `example/` (`paths.contracts: example`) pour que le dépôt ressemble à celui
   d'un adoptant. Les use-cases (`docs/use-cases/*.md`, rendus aujourd'hui en `context[].html` par
   `tools/build_catalog_v2.py:88-97`) migrent dans le `context` du contrat : chaque contrat
   devient auto-portant.
2. **La vue analyste de dataprodex est une data marketplace.** L'analyste ne parcourt pas des
   tables, il choisit des produits : qui propose, dans quel contexte métier, à quelles
   conditions (licence, prix déclaré, accès), pour quel objectif (KPI). La fiche produit est donc
   le cœur de la vue analyste.

Côté standard, la couche produit appartient à l'ODPS, pas à l'ODCS : le champ racine `dataProduct`
de l'ODCS est **déprécié depuis la v3.1.0** (« The name of the data product. DEPRECATED since
v3.1.0 »), et l'ODCS v3.2.0 ne garde au niveau contrat qu'un `price` simple
(`priceAmount`/`priceCurrency`/`priceUnit`). L'ODPS v4.1, de son côté, définit le produit complet
— identité, `dataHolder`, `license`, `terms`, `pricing` (plans), `dataAccess`/`gateways`,
`product.contract` (référence typée `ODCS`) — plus, en 4.1, `productStrategy` : `objectives`,
`contributesToKPI` (KPI métier unique, `name` requis), `productKPIs` (`unit`, `target`,
`direction`, `frequency`, `calculation`), `relatedKPIs`, `strategicAlignment`, `status`, dates.

La demande : interfacer l'ODPS v4.1 avec nos contrats et créer la couche KPI. Principes en jeu :
fidélité aux déclarations (rien n'est mesuré), ne jamais rassurer à tort, un seul axe de lecture
(ADR-0001), marcher chez l'adoptant, livrable statique 0 €.

## Options considérées

| Option | Conformité ODPS | Conformité ODCS | Effort | Verdict |
|---|---|---|---|---|
| **A — Sidecar ODPS par produit, jointure au build sur l'id du contrat** | totale | totale : le contrat ne change pas, le sidecar référence `type: ODCS` | M | **Retenue** |
| B — Tout dans le contrat ODCS (`context` + `price` + KPI en `customProperties`) | nulle : `customProperties` est plat, `dataProduct` est déprécié — le standard route le produit vers l'ODPS | le contrat gonfle d'un rôle qui ne lui appartient plus | S | Rejetée |
| C — Catalogue ODPS généré en **sortie** (dataprodex émetteur) | totale, sens inverse | aucune | S-M | **Lot 2** |
| D — La KPI layer comme 4e couche structurelle du lineage | sans objet | confusion couche/axe | M | Rejetée : ADR-0001 |
| E — Tableau de bord de performance KPI (avancement, tendances) | — | mesuré au runtime | — | Rejetée d'office : principe 1 |

## Décision retenue

**Deux fichiers, deux rôles, une jointure. Le contrat ODCS (dans `example/` pour la démo) porte la
table, son `context` métier et son `price` contrat ; le sidecar ODPS porte la fiche produit de la
marketplace, dont la section `productStrategy` est la couche KPI.**

### 1. L'interface : sidecar ODPS par produit, jointure sur l'id du contrat

Un fichier ODPS v4.1 par data product dans `docs/odps/<produit>.odps.yaml` (chemin `paths.odps`,
même mécanique que `paths.flows`, `tools/common.py:26`) :

```yaml
schema: https://opendataproducts.org/v4.1/schema/odps.yaml
version: 4.1
product:
  id: audiences
  name: Audiences marketing
  contract:
    id: audiences            # id du contrat ODCS (kind: DataContract) dans paths.contracts
    type: ODCS
    contractVersion: v3.2.0
  dataHolder: { orgName: Retail Example, orgId: retail-example }
  license: { id: CC-BY-4.0 }
  productStrategy:
    status: Active
    objectives: [{ en: Enable smarter marketing campaigns }]
    contributesToKPI:
      id: bizkpi-crm-revenue
      name: CRM Attributable Revenue
      unit: percent
      target: 5
      direction: increase
      timeframe: "2026-Q4"
    productKPIs:
      - id: kpi-audience-sync-coverage
        name: Audience sync coverage
        unit: percentage
        target: 95
        direction: at_least
        frequency: daily
        calculation: synced_customers / consented_customers
```

La jointure est `product.contract.id` ↔ id du contrat chargé depuis `paths.contracts` (K002).
Le contrat ODCS **ne gagne aucun champ KPI** : la stratégie vit exclusivement dans le sidecar.
Les extensions `vendor: dataprodex` du contrat restent tolérées et documentées — jamais
présentées comme du ODCS stock.

### 2. La fiche produit de la marketplace (vue analyste)

La fiche d'un produit rend, tous déclarés : identité ODPS (name, description, catégorie,
visibilité), `dataHolder`, `license`, `terms`, `pricing` (plans), `dataAccess`/`gateways` (comment
y accéder), le `price` du contrat ODCS affiché comme tel (niveau contrat, distinct des plans
produit), le `context` du contrat (use-cases rendus en HTML, `context[].html`), et la section
`productStrategy`. **Rien n'est facturé, vendu ni mesuré par dataprodex** : un prix affiché est un
prix déclaré dans un YAML. La fiche porte la mention « Declared in the contracts and the ODPS
product file — not measured ».

### 3. La couche KPI = la section stratégie de la fiche + l'axe `?group=kpi`

En `?group=kpi`, le registre regroupe les produits par `contributesToKPI.id` partagé (roll-up
**déclaré** du standard). Un seul axe à la fois (ADR-0001) : jamais kpi + colonnes de couches.
Les produits sans sidecar restent dans les vues layer/flow ; l'axe kpi le dit (« No strategy
declared »), comme la vue flow pour les contrats hors flux (`app.js:214`). La fiche KPI affiche
nom, unité, cible, direction, timeframe, statut **déclaré**, objectifs, `productKPIs` des
contributeurs (avec formule `calculation`), `relatedKPIs` marquées informatives. Jamais de
valeur réelle, de jauge, de vert/rouge calculé : le statut est un texte déclaré, pas un
diagnostic.

### 3 bis. Trois profils, la couche KPI partout

Le produit passe à **trois profils à égalité** : analyste, data steward, et **métier**
(`business`) — le décideur qui parcourt la marketplace. La couche KPI est **disponible
partout** : axe `?group=kpi` du registre, section stratégie de chaque fiche produit, et
tableau de bord d'accueil du profil métier, qui démarre sur les questions métier des flux
(`docs/flows.yaml`) et les KPI déclarés qui y répondent. Elle n'est **jamais réservée à un
profil** : seule la vue Trace reste steward-only (`logic.js:430`). Implémentation : `PROFILES`
gagne `business` (`logic.js:10`), la vitrine gagne un troisième bouton à égalité, `?as=business`
devient un choix valide — mêmes pages, mêmes données (principe 3 révisé en « trois profils à
égalité », `AGENTS.md`/`PRODUCT.md`).

### 4. Garde-fous au build (codes K001–K007)

Appliqués seulement si `paths.odps` existe et désigne des fichiers ; bloquants sauf K004.

- **K001** : chaque sidecar valide contre le schéma officiel ODPS v4.1 (copie locale
  `schema/odps.json`, aucun appel réseau au build).
- **K002** : `product.contract.id` désigne un contrat du corpus (`paths.contracts`) avec
  `apiVersion: v3.2.0`, et `type: ODCS`.
- **K003** : `productStrategy.contributesToKPI.name` présent (porte « Required » du standard).
- **K004** (avertissement nominatif) : `productKPIs` sans `unit`, `target` ou `calculation`.
- **K005** : cohérence des ids KPI partagés — même `contributesToKPI.id` ⇒ même `name`/`unit`.
- **K006** : un sidecar par produit ; deux sidecars ne référencent pas le même contrat.
- **K007** : si le contrat référencé porte un `price`, le sidecar ne déclare pas de plan de
  pricing contradictoire pour la même unité — les deux niveaux (contrat / produit) restent
  distincts à l'écran.

### 5. L'adoptant : l'absence ne change rien

Pas de `paths.odps` → build identique, pas d'axe kpi, rien de la fiche marketplace dans
`catalog.json`. Le corpus de démo vit dans `example/` ; un adoptant pointe `paths.contracts` sur
ses propres contrats et, s'il a des fichiers ODPS v4.1, les dépose tels quels dans
`paths.odps`. Rien de propre à la démo n'est nécessaire au fonctionnement.

### 6. Lot 2 (non décidé ici) : l'export ODPS

Le build pourrait émettre un objet catalogue ODPS v4.1 à côté du site — dataprodex lecteur **et**
émetteur du standard, publiable vers une marketplace tierce. Le domicile sémantique des métriques
(Apache Ossie) et la place qu'y occupe la couche KPI sont tranchés par l'ADR-0004 : ODPS porte,
Ossie se joint.

## Philosophie produit — « la marketplace déclare, elle ne facture pas »

1. **La vue analyste est une marketplace en lecture seule.** On y choisit un produit comme sur une
   place de marché : fiche complète — contexte métier (`context` du contrat), qui propose
   (`dataHolder`), à quelles conditions (licence, prix déclaré, accès), pour quel objectif
   (`productStrategy`). Tout remonte à une ligne de YAML reviewable en pull request. La
   marketplace se parcourt à trois profils à égalité (analyste, steward, métier) ; la couche KPI
   est partout — registre, fiches, tableaux de bord.
2. **Le « pourquoi » (KPI) est une section de la fiche produit, pas un tableau de bord séparé.**
   « Declared, not run » s'étend de la donnée à la stratégie et au commerce : une cible est une
   intention, un prix est une déclaration — dataprodex ne mesure ni ne facture jamais rien.
3. **Un KPI déclare, comme un marquage informe** (principe 2) : la couche KPI rend la
   redevabilité lisible, elle ne prouve pas la valeur. Registre de promesses, pas bilan de
   performance.
4. **Deux standards ouverts, deux rôles, zéro format maison.** ODCS v3.2.0 pour la table — y
   compris via ses propres points d'extension (`customProperties[].vendor`, RFC-0035 ; `context`,
   RFC-0038), qu'on utilise tels quels — et ODPS v4.1 pour le produit, ce que le standard ODCS
   lui-même prescrit en dépréciant `dataProduct` depuis la v3.1.0.

## Invariants

- Absence de sidecars ODPS → build identique octet pour octet, axe kpi absent de l'UI.
- La fiche produit n'affiche que du déclaré (contrat ODCS + sidecar ODPS validés) : aucune
  mesure, aucun calcul de performance, aucune facturation.
- Les extensions dataprodex dans les contrats portent toujours `vendor: dataprodex` et ne sont
  jamais présentées comme du ODCS stock ; le schéma officiel reste la validation de référence
  (`additionalProperties: false` à la racine, extensions via `customProperties`/`context`).
- Un seul axe de lecture à la fois (ADR-0001) ; les trois profils voient les mêmes pages, la
  couche KPI comprise — elle n'est jamais réservée à un profil (seule la vue Trace reste
  steward-only).
- Le contrat ODCS reste l'unique source de la table, des colonnes, du lineage, de la
  classification, du `context` et du `price` contrat ; le sidecar ODPS l'unique source de la
  fiche produit et de la stratégie.

## Conséquences

- **Positives** : la vue analyste devient une vraie marketplace statique — fiche produit complète
  sans backend ni compte ; la couche KPI y trouve sa place naturelle (section stratégie + axe
  roll-up) ; `dataProduct` déprécié côté ODCS trouve son remplaçant standard ; les extensions
  vendored de nos contrats sont le mécanisme prévu par le standard, pas une dérive ; un adoptant
  avec des fichiers ODPS existants les branche tels quels.
- **Négatives** : un fichier de plus par produit qui déclare une fiche ; granularité 1 sidecar ↔
  1 produit ↔ 1 contrat (un produit métier multi-contrats n'a pas encore de réponse — le lot 2
  pourra lever l'ambiguïté) ; deux niveaux de prix à ne pas confondre (contrat ODCS vs plans ODPS,
  d'où K007) ; la formule `calculation` est du texte lisible, pas un mapping vérifiable vers les
  colonnes — angle mort noté, non décidé.
- **Effort** : M — migration du corpus vers `example/` et des use-cases vers le `context` des
  contrats (mécanique), `validate_odps.py` (~150 lignes), extraction dans `build_index.py`, fiche
  produit + axe `?group=kpi` dans `catalog_v2` (le pattern de l'axe flow se duplique), sidecars
  de démo sur les produits customer.

## Références

- ODCS v3.2.0 source : <https://github.com/bitol-io/open-data-contract-standard> — CHANGELOG
  (v3.2.0 « Peter Flook » APPROVED ; RFC-0038 `context` au niveau contrat et objet de schéma ;
  RFC-0035 `vendor` sur `customProperties`, partagé avec ODPS v1.1.0 ; RFC-0034 `semanticType`
  measure/dimension) ; schéma local `schema/odcs-v3.2.0.schema.json` (racine :
  `additionalProperties: false` ; `context`, `price`, `dataProduct` « DEPRECATED since v3.1.0 »).
- ODPS v4.1 : <https://github.com/Open-Data-Product-Initiative/v4.1> — README (`productStrategy`),
  `source/includes/_strategy.md` (attributs, portes Governance-by-Design), `_datacontract.md`
  (`contract.type: ODCS|DCS`), `_catalog.md`, `source/schema/odps.json`.
- Code : `tools/common.py:26` (`DEFAULT_PATHS`), `tools/validate_schema.py:27`
  (`SCHEMA_PATH`, validation stricte), `tools/validate_lineage.py:59-60` (extensions
  `vendor: dataprodex`), `tools/build_index.py:82-94`, `tools/build_catalog_v2.py:88-97`
  (`_use_case` → migration vers `context` du contrat), `:331-342` (`data.business`),
  `tools/catalog_v2/app.js:42,185-214,527-559,766` (axes de groupement).
- Décisions : ADR-0001 (un seul axe, couches configurables), ADR-0002 (registres `docs/*.yaml`,
  « absence = build identique »). `PRODUCT.md` (principes 1, 2, 4).
