# ADR-0001 — Structure en couches configurable par le YAML, axe business flow découplé

- **Statut** : Accepté
- **Date** : 2026-11-29
- **Portée** : `tools/` (validation, index, catalogue), `dataprodex.config.yaml`, `contracts-index.yaml`, UI `tools/catalog_v2/`

## Contexte

La vue Lineage du catalogue montre trois couches Sources (raw) / Core / Customer, mais la structure est codée en dur :
`tools/validate_lineage.py` (`READS` :60, `RAW_RE`/`CORE_RE`/`CUSTOMER_RE` :69-71, parsing dossier :133-140, compteurs L001 :47-49, `FORBIDDEN_SQL` :88, dispatch :664-670) et `tools/build_index.py:21` (`LAYERS`). La section `layers:` de `dataprodex.config.yaml` n'est que cosmétique (`label`/`hint`, `tools/common.py:73-78`).

Exigence produit : le YAML doit permettre de définir la structure des couches, parce que tous les projets ne suivent pas raw/core/customer. Contrainte explicite : KISS et DRY — pas d'usine à gaz.

Analyse menée en réunion multi-agents (4 sous-agents spécialisés, lecture seule) ; report comparatif disponible à la racine de session (`report-layers-vs-custom.md`).

## Options considérées

| Option | KISS | DRY | Effort | Verdict |
|---|---|---|---|---|
| **A — Layers renommables** : couches déclarées dans le YAML (liste ordonnée), règles dérivées de la position | 7/10 | 9/10 | M (~200-250 lignes, 9 fichiers) | **Retenue** |
| **B — 100% custom** : plus de couches, DAG libre, groupement par flow/domain | 8/10 | 4/10 | L (3-4 semaines, ~640 lignes + migration des 26 contrats + UI) | Rejetée : supprime les garde-fous de gouvernance (L004/L006/L020/L012) qui sont le cœur du produit ; un customer pourrait lire un raw et recalculer `customer_key` |
| **C — Hybride** : `layer` optionnel par contrat, règles allégées hors couches | 7/10 | 6/10 | M | **Retenue au lot 3** (adoption « dbt docs » : des équipes ne veulent pas déclarer de couches) avec sa politique : un contrat sans `layer` est **libre** — soumis à tout l'universel (ODCS, C0-C3, `customer_key`, marquages, L005, L003), échappant aux seules règles structurelles qui exigent une couche (L002 préfixe, L004 matrice, L006, L019/L020, dataset L013) ; le trou « other » reste fermé car « libre » est un état explicite du champ, pas un fallback de dossier, et la matrice L004 continue de lier les contrats couchés (qui ne peuvent pas référencer un contrat libre) |
| **Axe flow** : business flow comme axe indépendant des couches | 8/10 | 7-8/10 | M (~3-4 j, surtout `app.js`) | **Retenu, combiné à A** : aujourd'hui le flow est soudé à la couche customer (dossier = flux, `validate_lineage.py:135-136`, L009) |

## Décision retenue

**Option A minimal + axe business flow découplé.**

### 1. Couches : liste ordonnée dans `dataprodex.config.yaml`

```yaml
layers:                    # liste ordonnée : l'ordre = ordre d'affichage et de lecture
  - id: raw                # index 0 = couche source : ids raw__<table>__<source>, dataset raw_<source>
    label: Sources
    hint: source tables
  - id: core               # couche intermédiaire : lit les couches d'index inférieur + elle-même
    label: Core
    noPii: true            # seul flag sémantique non dérivable (L020 + écriture du hachage canonique L012)
  - id: customer           # produits finaux : ids en snake_case sans préfixe
    label: Customer
    hint: ready for analysis
```

Le lien contrat ↔ couche est **un champ dans le contrat** (`layer: customer`), jamais le dossier. Les dossiers ne sont pas lus : rangement libre (l'arborescence actuelle du repo, un aplat sous `contracts/`, un autre découpage) sans effet sur la validation ni le rendu.

```yaml
# dans un contrat (champ racine, extension dataprodex)
id: kpis_monthly
layer: customer           # doit désigner un id déclaré dans layers: — sinon L002
flows: [sales]            # appartenance aux flux (décision 2)
```

Règles de dérivation (un champ dérivable n'existe pas dans le YAML) :

- `reads` implicite = **la couche précédente, plus elle-même si intermédiaire** (reproduit exactement `READS` actuel : core lit raw+core, customer ne lit que core, raw ne lit rien — jamais « toutes les couches inférieures », un produit ne lit pas une source) ;
- `naming` = préfixe `<id>__`, sauf la dernière couche (snake_case pur) ; la cohérence champ ↔ préfixe est contrôlée : un contrat `layer: gold` s'appelle `gold__<nom>`, divergence = L002 ;
- pour la couche source, le système source = 3e segment de l'id (`raw__orders__shopify` → shopify), garanti par le pattern de nommage — pas de champ supplémentaire ;
- `dataset` dérivé de la couche (`<id>_<source>` pour la source, `<id>` sinon) — c'est du physique (BigQuery), pas du métier ;
- **`domain` = champ métier libre déclaré par le contrat, sans aucun couplage avec la couche** : fin du `domain == layer` imposé par L013 (`validate_lineage.py:274-276`), qui faisait porter aux contrats un écho de couche (`domain: customer` sur `kpis_monthly` au lieu de `domain: sales`). L013 ne garde que présence, snake_case et `team = team-<domain>` ; pour les produits, la convention naturelle est `domain = flux`, non imposée.

Un `reads:` explicite par couche n'est ajouté que si un cas réel l'exige — pas avant.

**Une seule couche (`nL <= 1`) = mode structure libre** : la couche unique lit librement en elle-même (seule contrainte : L005, pas de cycle). Les règles structurelles s'éteignent faute de structure (L002 préfixe, L004 matrice de lecture, L006 contrat source, L019/L020 via `noPii` refusé hors couche intermédiaire) ; les règles universelles restent (schéma ODCS, L003/L007/L008/L010/L011/L013-L018/L021-L023, gouvernance `customer_key` L012/L016 adaptée : expression canonique ou reprise). Ce mode n'est pas un second chemin de code : le même validateur, les règles structurelles ne s'appliquent plus d'elles-mêmes.

**`layer` est facultatif — contrat libre (adoption « dbt docs », lot 3)** : un contrat sans champ `layer` est un contrat **libre**. Il reste soumis à tout l'universel (ODCS, C0-C3, `customer_key` : canonique ou repris de n'importe quel contrat, marquages, descriptions, L005 pas de cycle, L003 références valides, L009 flux déclarés) mais échappe aux règles qui exigent une couche (L002 préfixe, L004 — il lit ce qu'il veut, L006, L019/L020, dataset L013) ; l'UI le rend dans le DAG par profondeur, jamais dans une colonne de couche. Un contrat couché ne peut pas référencer un contrat libre (L004) : la matrice des équipes structurées reste étanche. `layers: []` est valide : catalogue 100% libre, à la dbt docs — la structure se lit du graphe, elle ne se déclare pas.

### 2. Business flow : axe de premier plan, indépendant des couches

- Registre inchangé : `docs/flows.yaml` (id, question, owner).
- Appartenance d'un contrat = champ `flows: [<flux>]` (liste) — même source de vérité que `layer:` : le champ, jamais le dossier. Tout flux référencé doit être déclaré dans `docs/flows.yaml` (L009).
- La vue lineage d'un flux = sous-graphe filtré du DAG (produits du flux + fermeture amont), déjà implémenté côté Python dans `tools/build_corpus.py:10-27`. Règle d'affichage : **un seul axe à la fois** — en `group=layer`, colonnes par couche ; en `group=flow`, le sous-graphe du flux se rend par profondeur topologique **sans aucune colonne de couche** (jamais un mélange flux + colonnes de couches) ; `group: flow` devient le groupement par défaut du mode sans couches.

### 3. Ce qui reste codé en dur (non négociable)

Schéma ODCS v3.2.0, codes de règles L001-L023, expression SHA256 de `customer_key` (sécurité), échelle C0-C3 et tags PII, vocabulaires fermés (marquages), règles de transmission transitive (L021), L023 (fraîcheur de l'index). Le trou « other » est fermé : tout contrat hors des couches déclarées = erreur L002, jamais un traitement allégé.

## Invariants validés au chargement de la config

ids de couches uniques, snake_case, non vides ; ordre déclaré = ordre d'affichage ; préfixes de nommage et datasets uniques par couche ; graphe de lecture acyclique (implicite par la dérivation positionnelle) ; zéro, une ou plusieurs couches (zéro = catalogue 100% libre) ; champ `layer` facultatif mais, s'il est présent, désignant une couche déclarée (sinon L002) ; champ ↔ préfixe cohérents (L002) ; tout flux référencé par un champ `flows:` déclaré dans `docs/flows.yaml` (L009).

## Conséquences

- **Positives** : un projet à N couches (ou 2, ou des noms différents) fonctionne sans patcher le Python ni le JS ; `contracts-index.yaml` reste identique octet pour octet sur le repo actuel (L023 vert) ; les 6 constantes de couches de `validate_lineage.py` fusionnent en un seul helper partagé (`common.resolve_layers()`), consommé par le validateur, l'index, le build catalogue et injecté dans `catalog.js`.
- **Négatives** : migration one-shot du format de config dict → liste (le fichier est versionné, `build_config.py --reset` régénère le modèle) ; ajout du champ `layer:` aux 26 contrats et de leurs vrais domaines métier (produits → leur flux : `sales`, `acquisition`, `audiences` ; core → `marketing`, `sales`, `web`… ; raw → système source, déjà correct) — mécanique, sans déplacer un seul fichier ; la sémantique « sans PII » (L020/L012) n'est pas dérivable de la position, d'où le flag `noPii` ; la convention « dernière couche = produits/flux » est atténuée par le découplage du flow (décision 2).
- **Effort** : M, ~200-250 lignes sur 9 fichiers + tests, majoritairement du rebaptisage de conditions dans `validate_lineage.py`.

## Comportement front si l'utilisateur ne veut pas de couches

« Sans couches » = **une seule couche déclarée** dans la config (l'invariant impose au moins une couche, index 0 = source), ex. `layers: [{ id: all, label: All }]`, chaque contrat portant `layer: all`. Le front applique une règle simple : `layers.length <= 1 → mode sans couches`.

- **Registre et arbre** : `group: flow` est le groupement par défaut (décision 2) → panneaux par flux métier, aucun panneau de couche. La vue « By layer » n'affiche qu'un seul panneau et la barre de filtres par couche est masquée (un seul choix n'est pas un filtre).
- **Vue Lineage** : plus de colonnes par couche. Les nœuds sont placés par **profondeur topologique** (plus long chemin depuis une source) au lieu de `X = 16 + i*360` par couche (`app.js:429-460`) ; les arêtes restent des courbes normales (le branche `a.x === b.x` couvre déjà les arêtes intra-colonne). Un badge de couche peut rester sur chaque nœud s'il est déclaré, sinon rien.
- **Conséquence** : un projet qui ne veut pas de couches déclare une ligne de YAML et obtient un catalogue groupé par flux avec un graphe DAG lisible — sans que le code front ait deux modes de rendu distincts (juste le calcul de X qui branche sur la profondeur quand `nL <= 1`).

Trois angles morts identifiés par la critique de la maquette (2026-11-29), tranchés ici :

- **Vue Trace du steward** : ses steps sont construits par couche (`logic.js:204-207`). En mode sans couches (`nL <= 1`), les steps de la Trace passent à la profondeur topologique — le même axe que le lineage — pour ne pas devenir un step unique empilé. En mode couches, inchangé.
- **`aria-label` du graphe** : « one lane per layer » (`app.js:490`) devient faux en mode sans couches ; le libellé se dérive du mode (« one lane per layer » / « one lane per depth »).
- **`noPii` et couche unique** : le flag ne peut s'appliquer qu'à une couche intermédiaire (0 < index < dernière), sinon il interdirait les e-mails là où ils vivent (sources) ou là où ils servent (produits). La validation de la config rejette `noPii` sur la première ou la dernière couche ; en `nL <= 1`, aucun intermédiaire n'existe, le flag est refusé et L012/L020 ne s'appliquent pas.

Preuves : `docs/adr/0001-maquette.html` (captures) et `docs/adr/0001-demo/demo.html` (démo interactive : le YAML à gauche, le vrai catalogue cliquable à droite, presets 3 couches / 4 couches / sans couches / vue flux), avec `docs/adr/0001-captures/` — captures du **vrai catalogue** (build réel, navigateur headless) avec `catalog.js` muté uniquement en données : N=4 couches renommées (bronze/silver/gold/marts), et mode sans couches où chaque contrat reçoit sa profondeur topologique réelle comme placement (15/5/4/2 contrats en profondeurs 0-3, `core__customers` en profondeur 2 avec les produits). Vérifié fonctionnellement avec le vrai `logic.js` sous node. Zéro ligne de code produit modifiée pour produire ces preuves.

## Automatisation (golden standard, zéro étape manuelle)

- `make check` = schéma + lineage strict (la validation de la config `layers:` vit dans `load_config`, fail-fast) ; `make test` = pytest (`tests/test_layers.py` : résolution, invariants, mode sans couches, fermeture L002, scénario complet de renommage core→silver → 0 erreur) + contrôles node + build catalogue ;
- `make ci` = check + test + golden, point d'entrée unique de la CI (`.github/workflows/ci.yml`) ;
- `make golden` = gate de qualité du build (`tools/check_golden.py`) : build **déterministe** (deux passes produisent la même charge utile), dist cohérent avec le build courant, index commis à jour — `dist/` n'étant pas commis, la rétrocompatibilité octet pour octet se vérifie par le déterminisme ;
- les scénarios (couche inconnue → L002, renommage → 0 erreur, N=4 au niveau des règles dérivées) vivent dans `tests/test_layers.py` plutôt qu'en cibles make séparées : un seul runner, `make ci` les couvre.

## Références

- Constats code : `tools/validate_lineage.py` (:47-88, :133-140, :664-670), `tools/build_index.py:21,104-105`, `tools/common.py:73-78`, `tools/catalog_v2/logic.js:7-27`, `tools/catalog_v2/app.js:186-299,426-460,776`.
- Expériences de vérification (copie /tmp) : contrat hors couches → devient « other » et échappe à toutes les règles (L002+L023 seuls) ; renommage core→silver → 66 erreurs en cascade.
- README.md:30-39 (modèle trois couches actuel), PRODUCT.md:37, `dataprodex.config.yaml:13-23` (labels actuels).
