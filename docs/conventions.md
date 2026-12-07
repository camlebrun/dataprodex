# Conventions des data contracts dataprodex

Ce document fait foi pour les conventions du dépôt : couches, nommage, lineage, gouvernance.
Les codes d'erreur (L001-L023) sont listés en tête de `tools/validate_lineage.py` ; ici, le pourquoi.

## 1. Contrats ODCS et champ de couche

Les contrats sont des ODCS v3.2.0 (`schema/odcs-v3.2.0.schema.json`, `make schema`). Le schéma
interdit les champs racine libres (`additionalProperties: false`) : la couche et les flux d'un
contrat vivent dans `customProperties` (racine), avec `vendor: dataprodex`.

```yaml
customProperties:
  - { property: layer, value: core, vendor: dataprodex }
  - { property: flows, value: [sales], vendor: dataprodex }   # produits finaux seulement
```

- `layer` (facultatif) : la couche du contrat. Inconnue → **L002** ; absente → **contrat libre**
  (mode « dbt docs », ADR-0001) : les règles structurelles s'éteignent (L002 préfixe, L004,
  L006, L019/L020, dataset L013), les règles universelles restent (ODCS, C0-C3, `customer_key`
  canonique ou repris, marquages, L003/L005/L007/L008/L009, `id == name == fichier`).
  Un contrat couché ne peut pas référencer un contrat libre (**L004**) — l'inverse est permis.
- `flows` (liste) : les flux métiers du contrat ; chacun doit être déclaré dans le fichier des
  flux (`paths.flows`, défaut `docs/flows.yaml`) → **L009**.
- **Les dossiers ne sont jamais lus** : `contracts/` peut être organisé librement (l'arborescence
  actuelle n'est qu'une organisation humaine). Le lien contrat ↔ couche, c'est le champ.

## 2. Couches : déclarées dans `dataprodex.config.yaml`

```yaml
layers:                     # liste ordonnée ; l'ordre porte la sémantique
  - id: raw                 # index 0 = couche source : miroirs des systèmes externes
    label: Sources
    hint: source tables
  - id: core                # couche intermédiaire
    label: Core
    noPii: true             # sans donnée personnelle directe (L020, hachage L012)
  - id: customer            # dernière = produits finaux
    label: Customer
    hint: ready for analysis
```

Champs : `id` (technique — préfixe d'id, dataset, `team-`), `label`/`hint` (affichage, libres),
`noPii` (seul flag sémantique, couche intermédiaire uniquement). Un champ dérivable de la
position n'existe pas dans le YAML :

- **`reads`** (L004) : une couche lit **la couche précédente**, plus elle-même si intermédiaire
  (core : raw+core ; customer : core ; la couche source ne lit rien). Jamais « toutes les
  couches inférieures » : un produit ne lit pas une source.
- **nommage** (L002) : couche source `<id>__<table>__<source>` (le 3e segment = système source),
  intermédiaires `<id>__<nom>`, dernière couche en snake_case sans préfixe d'une autre couche.
- **dataset** (L013) : `<id>_<source>` pour la couche source, `<id>` sinon.
- **`domain`** : champ **métier libre** (snake_case, `team-<domain>`) — plus aucun écho de couche.
  Convention : le domaine d'un produit = son flux.

Le format hérité `{<id>: {label, hint}}` reste valide : il habille le triptyque par défaut
(raw/core/customer) sans le redéclarer. Pour déclarer d'autres couches : la liste ordonnée.

**Une seule couche = mode « sans couches »** (structure libre) : lectures libres dans la couche
(seule contrainte L005 : pas de cycle), nommage libre ; L002 préfixe, L004, L006, L019/L020
s'éteignent faute de structure ; tout le reste reste (ODCS, C0-C3, `customer_key`, marquages,
L023). Pas de second mode de code : les règles structurelles ne s'appliquent plus d'elles-mêmes.

**`layers: []`** est valide : catalogue 100 % contrats libres. Les deux modes se mélangent —
dans un catalogue couché, les contrats libres restent libres (jamais rattachés à une couche),
le validateur applique à chacun son régime. En front : les libres ne figurent jamais dans une
colonne de couche (panneau/groupe « No layer » en vue couches), et le graphe en mode flux ou
sans couches se lit par **profondeur topologique** — calculée des arêtes, jamais déclarée.

Invariants validés au chargement (erreur immédiate) : ids uniques snake_case, `noPii` interdit
sur la première ou la dernière couche, clés inconnues rejetées, `counts`/`systems` limités aux
couches déclarées.

## 3. Décomptes et systèmes (facultatifs)

```yaml
counts:                    # L001 ; section absente = règle éteinte
  raw: { total: 15, shopify: 4, pos: 4, ga4: 2, googleads: 2, metaads: 2, finance: 1 }
  core: { total: 6 }
systems:                   # L006 : système externe cité dans transformSourceObjects
  shopify: shopify_admin_api
```

Un nouveau projet n'a besoin d'aucun des deux.

## 4. Serveurs et entrepôts pris en charge

Le champ ODCS `servers` (L013) désigne l'entrepôt d'une table. Types lus, forme du nom
qualifié — aussi ce qu'attend `datasets[].source` d'Ossie — et ce qu'écrit la requête de
départ dans son `FROM` :

| Type de serveur | Nom qualifié | Dans un `FROM` |
|---|---|---|
| `bigquery` | `project.dataset.table` | `` `project.dataset.table` `` |
| `snowflake` | `database.schema.table` | `database.schema.table` |
| `postgres`, `postgresql` | `database.schema.table` | `"schema"."table"` |
| `clickhouse` | `database.table` | `` `database`.`table` `` |
| `databricks` | `catalog.schema.table` | `` `catalog`.`schema`.`table` `` |

- Le dialecte des requêtes de départ se déduit des serveurs quand tous les contrats sont
  d'accord ; `CATALOG_DB_TYPE` force le choix ; un catalogue mixte retombe sur BigQuery.
- L013 exige au moins un serveur de ce tableau, et compare le dataset de la couche au
  schéma déclaré (à la base, pour ClickHouse). L015 accepte les types physiques équivalents
  de l'entrepôt, précision ignorée.
- Seul le premier serveur d'un contrat est lu ; le lien « ouvrir dans la console » n'est
  généré par défaut que pour BigQuery (`CATALOG_DB_CONSOLE_URL` pour les autres).
- Aucune requête n'a été exécutée sur un entrepôt réel : les formes ci-dessus sont celles
  des dialectes documentés, pas d'une exécution constatée.

## 5. Lineage par colonne

- Couche source (L006) : chaque champ de premier niveau est `map` depuis exactement 1 source
  externe `<systeme>#<objet>.<champ>` ; champs techniques `meta_loaded_at`/`meta_source_file`
  en `create` sans source.
- Couches calculées (L003/L007/L008/L011) : `map` = renommage ou cast trivial, `transform`
  exige sources + `transformExpression`, `create` n'accepte aucune source ; toute référence
  `<contrat>#<objet>.<property>` doit exister ; pas de cycle (L005).

Écart assumé avec l'ODCS officiel : la norme documente `transformSourceObjects` comme une liste
d'objets sources (son exemple est `table_name_1`). La syntaxe `<contrat>#<objet>.<property>` — et
`<systeme>#<objet>.<champ>` en couche source — est une convention dataprodex : les contrats
restent valides contre le schéma officiel (liste de chaînes libres), mais un lecteur ODCS
générique lira les chaînes sans leur sens colonne. Le site vitrine le signale comme un écart
assumé (pages How it works et Limits).

## 6. `customer_key` (L012/L016)

L'identité pseudonymisée canonique : `IF(NULLIF(TRIM(email), '') IS NULL, NULL,
TO_HEX(SHA256(LOWER(TRIM(email)))))`. Elle est **écrite une seule fois**, dans une couche
`noPii` ; les couches en aval la **reprennent telle quelle** sans la recalculer. Toute colonne
`*customer_key` est C2 + tag `pseudonymized` (L016).

## 7. Classification et PII (L010/L014)

C0 public, C1 interne, C2 confidentiel, C3 restreint ; tag `pii` ⟺ C3, obligatoirement.
Chaque property de premier niveau porte une classification ; toutes sont documentées (≤ 350
caractères, L017).

`TBD` = classification pas encore décidée (L014 l'admet). Ce n'est pas un niveau : jamais le
plus haut d'un contrat, jamais un écart *Forbidden*, pas de transmission à l'aval. Elle sort
de la requête de départ et figure dans la liste « Classification TBD » de l'accueil steward.
`pii` exige toujours C3, `customer_key` toujours C2 (L010/L016).

## 8. Marquages de diffusion (L021)

Vocabulaire fermé dans `docs/markings.yaml` ; transmission transitive : une colonne dérivée
d'une colonne marquée porte le marquage. Un marquage informe, il ne protège pas : les droits
se règlent dans la base.
