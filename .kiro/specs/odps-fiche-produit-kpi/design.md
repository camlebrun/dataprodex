# Design Document — Fiche produit ODPS (marketplace) + couche KPI

Feature `odps-fiche-produit-kpi`. ADR de référence : `docs/adr/0003-fiche-produit-odps-marketplace.md`.
Specs : `requirements.md` (même dossier). Standards : ODCS v3.2.0, ODPS v4.1.

## Overview

Un sidecar ODPS v4.1 par data product (`paths.odps`, défaut `docs/odps/`) est validé au build,
joint au contrat ODCS par `product.contract.id`, et rendu dans le catalogue statique : fiche
produit marketplace + axe de registre `?group=kpi`. Le produit passe à trois profils (analyst,
steward, business) ; la couche KPI est disponible partout. Zéro mesure, zéro backend, 0 €.

## Architecture

```
docs/odps/*.odps.yaml ──► tools/validate_odps.py (K001–K007, schéma local schema/odps.json)
                                   │
example/**/*.odcs.yaml ──► tools/validate_schema.py + validate_lineage.py (inchangés)
                                   │
                                   ▼
                    tools/build_index.py + build_catalog_v2.py
                    extrait products[] / kpis[] ──► dist/.../catalog.json + catalog.js
                                   │
                                   ▼
        tools/catalog_v2/ : axe ?group=kpi, fiche produit, 3 profils (?as=business)
```

- **ODCS = la table** (source inchangée : colonnes, lineage, classification, `context`, `price`
  contrat). **ODPS = le produit** (fiche marketplace + `productStrategy`). Jointure au build sur
  l'id, jamais de réécriture croisée.
- Le schéma ODCS a `additionalProperties: false` à la racine : les extensions dataprodex passent
  par `customProperties[].vendor: dataprodex` (RFC-0035, partagé avec ODPS) et par le champ
  standard `context` (RFC-0038). Aucune extension racine maison.
- `dataProduct` étant déprécié côté ODCS depuis v3.1.0, le sidecar ODPS est le seul porteur de
  l'identité produit.

## Components and Interfaces

| Composant | Rôle | Interface |
|---|---|---|
| `tools/validate_odps.py` (nouveau) | Valide les sidecars contre `schema/odps.json`, applique K001–K007, jointure K002 sur le corpus | CLI/make, codes K001–K007 |
| `schema/odps.json` (nouveau) | Copie locale du schéma officiel ODPS v4.1 (`source/schema/odps.json` du dépôt v4.1) | lu offline au build |
| `tools/build_index.py` | Ajoute la section `products`/`kpis` à l'index (comme la section `flows`) | `contracts-index.yaml` + section dédiée |
| `tools/build_catalog_v2.py` | Sérialise `products[]`/`kpis[]` dans `catalog.json`/`catalog.js` ; lit `context` depuis le contrat (migration depuis `docs/use-cases/`) | payload statique |
| `tools/catalog_v2/logic.js` | `GROUPS` gagne `kpi` ; `PROFILES` gagne `business` ; `resolveGroup`, `toUrl` étendus | `?group=kpi`, `?as=business` |
| `tools/catalog_v2/app.js` | Rendu axe kpi, fiche produit, 3e bouton vitrine, dashboard métier `?view=home` | vues existantes + nouvelles sections |
| `dataprodex.config.yaml` | `paths.odps` (optionnel), `paths.contracts: example` pour la démo | YAML adoptant |

## Data Models

Sidecar (`docs/odps/<produit>.odps.yaml`, ODPS v4.1 valide) :

```yaml
schema: https://opendataproducts.org/v4.1/schema/odps.yaml
version: 4.1
product:
  id: audiences                # == product.contract.id ; 1 sidecar ↔ 1 contrat (K006)
  name: Audiences marketing
  contract: { id: audiences, type: ODCS, contractVersion: v3.2.0 }
  dataHolder: { orgName: ..., orgId: ... }
  license: { id: CC-BY-4.0 }
  pricing: ...                 # plans produit — distincts du price contrat (K007)
  dataAccess: ...              # gateways / parcours d'accès déclarés
  productStrategy:
    status: Active             # Planned|Active|At Risk|Achieved|Partially Achieved|Cancelled|Expired — texte déclaré
    objectives: [{ en: ... }]
    contributesToKPI: { id, name (requis, K003), unit, target, direction, timeframe }
    productKPIs: [{ id, name, unit, target, direction, frequency, calculation }]  # K004 warning
    relatedKPIs: [...]         # informatives
    strategicAlignment: [...]
```

`catalog.json` gagne (build-time, déclaratif) :

```json
"products": [{ "id", "contractId", "holder", "license", "terms", "pricing", "access", "strategy" }],
"kpis": [{ "id", "name", "unit", "target", "direction", "timeframe", "products": ["..."] }]
```

## Error Handling — codes build K001–K007

| Code | Niveau | Règle |
|---|---|---|
| K001 | bloquant | sidecar invalide contre le schéma ODPS v4.1 |
| K002 | bloquant | `product.contract.id` sans contrat correspondant (`apiVersion v3.2.0`, `type: ODCS`) |
| K003 | bloquant | `contributesToKPI.name` absent (porte "Required" du standard) |
| K004 | avertissement nominatif | `productKPIs[]` incomplet (unit/target/calculation) |
| K005 | bloquant | même `contributesToKPI.id`, name/unit contradictoires |
| K006 | bloquant | deux sidecars pour un même contrat |
| K007 | bloquant | `price` contrat vs plan produit contradictoires (même unité) |

Absence de `paths.odps` → build identique octet pour octet (invariant, testé en golden).

## Invariants

- Un seul axe de lecture à la fois (ADR-0001) : jamais `kpi` + colonnes de couches.
- La couche KPI n'est jamais réservée à un profil ; seule la Trace reste steward-only.
- Tout texte contrat/sidecar passe par `esc()` ; seuls `data.business` et `context[].html` sont HTML.
- Un accent, deux polices, style plat, WCAG 2.2 AA (cibles ≥ 34 px, focus visible, clavier = souris,
  utilisable à 390 px) — patterns existants du catalogue, pas de nouveaux.
- URLs partageables : `?view=`, `?group=kpi`, `?as=business` survivent au rechargement.

## Testing Strategy

- **Unit/build** : pytest — scénarios K001–K007 (sidecar invalide, id orphelin, id KPI en conflit,
  double sidecar, prix contradictoire), absence de sidecars = build identique, migration
  `example/` + `context` (L001–L023 et golden verts).
- **Front** : `node --check`, `test_logic.mjs` (resolveGroup/toUrl avec `kpi`/`business`).
- **Golden** : `make golden` — déterminisme du build, `dist/` cohérent, index commis à jour.
- **Rendu réel obligatoire** (tout changement visuel) : Chrome headless piloté par CDP, vrais
  événements souris (hit-test), états calculés vérifiés — recette
  `.vibe/skills/catalog-craft/verify-rendu.md`. Nouveaux écrans à couvrir : axe `?group=kpi`,
  fiche produit, vitrine à 3 boutons, dashboard métier, `?as=business`, 390 px, clavier seul.
- **Entrée** : `make ci` = check + test + golden.

## Non-goals

Pas de mesure runtime, pas de backend/auth/tracking, pas de facturation, pas de gating KPI par
profil, pas d'export catalogue ODPS (lot 2), pas de nouvelle couleur/police/emoji.

## Open decisions — tranchées le 2026-12-07

Décisions validées après deux maquettes — `docs/adr/0003-maquette.html` (écrans isolés) puis
`docs/adr/0003-maquette-v2.html` (shell réel du catalogue : onglets, registre à 6 colonnes,
arbre, Model Info) — vérifiées au rendu réel CDP (recette
`.vibe/skills/catalog-craft/verify-rendu.md` ; 32/32 asserts, hit-test, clavier, 390 px ;
captures dans `docs/adr/0003-captures/`), et passées au cadre de décision : principes >
précédents > personas > preuves, porte à un ou deux sens.

| # | Décision | Verdict retenu | Ce qui tranche |
|---|---|---|---|
| D1 | Où vit la fiche produit | **Option A : greffée dans Model Info** — le clic registre ouvre la même page enrichie (panneaux ODPS, contexte, `productStrategy`, table des colonnes) ; pas de nouvel onglet, rien de retiré | Principe 3 (mêmes pages, trois profils) ; le clic registre mène déjà à `info` (`app.js:1112`) |
| D2 | Lineage en `?group=kpi` | **Même traitement que l'axe flow** : sous-graphe des contributeurs de la KPI + fermeture amont, dessiné par profondeur | Précédent flow (`app.js:527`), ADR-0001 (un seul axe à la fois) |
| D3 | Produits sans sidecar dans l'axe kpi | **Section « No strategy declared » qui les liste** ; ils restent aussi dans les vues layer/flow | Req. 3.3 (lecture littérale) + besoin de revue steward/adoptant ; écart assumé avec le précédent flow (exclusion + note) |
| D4 | Accès dans le dashboard métier | **Chaque KPI card lie vers la section Data access de la fiche produit** | Persona décideur métier : « comment l'obtenir » est la question suivante |

Décisions différées (porte à un sens, évidence à produire par le lot 4 et la démo publique) :

- **Vocabulaire « marketplace »** : gardé, défini à l'écran (« dataprodex does not sell, meter
  or gate access »). Falsification : si un testeur non initié s'attend à une transaction, le
  mot change. À revoir avant la démo publique.
- **Lot 2 — export ODPS** : le pont ODCS↔ODPS est inoccupé côté marché (lecture du
  2026-12-07), rien n'est prouvé côté demande. ADR dédié après le lot 4, déclenché par une
  réaction du marché (issue, fork, courriel démo).
