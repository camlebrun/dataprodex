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
| **C — Hybride** : `layer` optionnel par contrat, règles allégées hors couches | 7/10 | 6/10 | M | En réserve (YAGNI) : `layer: null` rouvre le trou « other » (contrat qui échappe à toutes les règles) ; à n'envisager que sur un cas d'usage réel, avec politique d'audit |
| **Axe flow** : business flow comme axe indépendant des couches | 8/10 | 7-8/10 | M (~3-4 j, surtout `app.js`) | **Retenu, combiné à A** : aujourd'hui le flow est soudé à la couche customer (dossier = flux, `validate_lineage.py:135-136`, L009) |

## Décision retenue

**Option A minimal + axe business flow découplé.**

### 1. Couches : liste ordonnée dans `dataprodex.config.yaml`

```yaml
layers:                    # liste ordonnée : l'ordre = ordre d'affichage et de lecture
  - id: raw                # index 0 = couche source : dossiers contracts/raw/<source>/, ids raw__<table>__<source>, dataset raw_<source>
    label: Sources
    hint: source tables
  - id: core               # couche intermédiaire : dossier plat, lit les couches d'index inférieur + elle-même
    label: Core
    noPii: true            # seul flag sémantique non dérivable (L020 + écriture du hachage canonique L012)
  - id: customer           # produits finaux : ids en snake_case sans préfixe
    label: Customer
    hint: ready for analysis
```

Règles de dérivation (un champ dérivable n'existe pas dans le YAML) :

- `reads` implicite = couches d'index inférieur, plus elle-même si intermédiaire (reproduit exactement `READS` actuel : core lit raw+core, customer lit core, raw ne lit rien) ;
- `naming` = préfixe `<id>__`, sauf la dernière couche (snake_case pur) ;
- dossiers = profondeur selon le rôle (source : 3 segments, intermédiaire : 2, produits : 2 + flux) ;
- `dataset`/`domain`/`team` dérivés du rôle et de l'id (`<id>_<source>` pour la source, `<id>` sinon).

Un `reads:` explicite par couche n'est ajouté que si un cas réel l'exige — pas avant.

### 2. Business flow : axe de premier plan, indépendant des couches

- Registre inchangé : `docs/flows.yaml` (id, question, owner).
- Appartenance d'un contrat = champ `customProperties.flows: [<flux>]` (liste, ODCS-native) ; le dossier `contracts/<layer>/<flux>/` reste un sucre syntaxique rétrocompatible. Champ et dossier divergents = erreur L009.
- La vue lineage d'un flux = sous-graphe filtré du DAG (produits du flux + fermeture amont), déjà implémenté côté Python dans `tools/build_corpus.py:10-27` ; côté UI, les couches deviennent de l'habillage (couleur/étiquette), `group: flow` devient le groupement par défaut.

### 3. Ce qui reste codé en dur (non négociable)

Schéma ODCS v3.2.0, codes de règles L001-L023, expression SHA256 de `customer_key` (sécurité), échelle C0-C3 et tags PII, vocabulaires fermés (marquages), règles de transmission transitive (L021), L023 (fraîcheur de l'index). Le trou « other » est fermé : tout contrat hors des couches déclarées = erreur L002, jamais un traitement allégé.

## Invariants validés au chargement de la config

ids de couches uniques, snake_case, non vides ; ordre déclaré = ordre d'affichage ; préfixes de nommage et datasets uniques par couche ; graphe de lecture acyclique (implicite par la dérivation positionnelle) ; au moins une couche source (index 0) ; tout flux référencé (champ ou dossier) déclaré dans `docs/flows.yaml` ; cohérence champ/dossier (L009).

## Conséquences

- **Positives** : un projet à N couches (ou 2, ou des noms différents) fonctionne sans patcher le Python ni le JS ; `contracts-index.yaml` reste identique octet pour octet sur le repo actuel (L023 vert) ; les 6 constantes de couches de `validate_lineage.py` fusionnent en un seul helper partagé (`common.resolve_layers()`), consommé par le validateur, l'index, le build catalogue et injecté dans `catalog.js`.
- **Négatives** : migration one-shot du format de config dict → liste (le fichier est versionné, `build_config.py --reset` régénère le modèle) ; la sémantique « sans PII » (L020/L012) n'est pas dérivable de la position, d'où le flag `noPii` ; la convention « dernière couche = produits/flux » est atténuée par le découplage du flow (décision 2).
- **Effort** : M, ~200-250 lignes sur 9 fichiers + tests, majoritairement du rebaptisage de conditions dans `validate_lineage.py`.

## Comportement front si l'utilisateur ne veut pas de couches

« Sans couches » = **une seule couche déclarée** dans la config (l'invariant impose au moins une couche, index 0 = source), ex. `layers: [{ id: all, label: All }]`. Le front applique une règle simple : `layers.length <= 1 → mode sans couches`.

- **Registre et arbre** : `group: flow` est le groupement par défaut (décision 2) → panneaux par flux métier, aucun panneau de couche. La vue « By layer » n'affiche qu'un seul panneau et la barre de filtres par couche est masquée (un seul choix n'est pas un filtre).
- **Vue Lineage** : plus de colonnes par couche. Les nœuds sont placés par **profondeur topologique** (plus long chemin depuis une source) au lieu de `X = 16 + i*360` par couche (`app.js:429-460`) ; les arêtes restent des courbes normales (le branche `a.x === b.x` couvre déjà les arêtes intra-colonne). Un badge de couche peut rester sur chaque nœud s'il est déclaré, sinon rien.
- **Conséquence** : un projet qui ne veut pas de couches déclare une ligne de YAML et obtient un catalogue groupé par flux avec un graphe DAG lisible — sans que le code front ait deux modes de rendu distincts (juste le calcul de X qui branche sur la profondeur quand `nL <= 1`).

## Automatisation (golden standard, zéro étape manuelle)

- `make check` = schéma + lineage strict + validation de la config layers ; `make test` = pytest (`tests/`, ajout `test_layers.py` + scénarios) + contrôles node + build catalogue ;
- `make ci` = check + test + golden, point d'entrée unique d'une CI GitHub Actions (`.github/workflows/ci.yml`) ;
- `make golden` = gate de rétrocompatibilité : `contracts-index.yaml` et `catalog.json` régénérés doivent être identiques octet pour octet (hors `generated_at`) ;
- `make test-scenarios` = pytest sur copies temporaelles du repo (4e couche inconnue → L002 ; renommage core→silver + config adaptée → 0 erreur ; config invalide → invariants rejetés) ;
- `make fixture-alt` = projet factice à 4 couches (bronze/silver/gold/marts) prouvant le support N couches sans toucher au code.

## Références

- Constats code : `tools/validate_lineage.py` (:47-88, :133-140, :664-670), `tools/build_index.py:21,104-105`, `tools/common.py:73-78`, `tools/catalog_v2/logic.js:7-27`, `tools/catalog_v2/app.js:186-299,426-460,776`.
- Expériences de vérification (copie /tmp) : contrat hors couches → devient « other » et échappe à toutes les règles (L002+L023 seuls) ; renommage core→silver → 66 erreurs en cascade.
- README.md:30-39 (modèle trois couches actuel), PRODUCT.md:37, `dataprodex.config.yaml:13-23` (labels actuels).
