# Requirements Document — Fiche produit ODPS (marketplace) + couche KPI

Spec Kiro (SDD) de la feature `odps-fiche-produit-kpi`. Décision d'architecture :
`docs/adr/0003-fiche-produit-odps-marketplace.md`. Standards : ODCS v3.2.0
(bitol-io/open-data-contract-standard) et ODPS v4.1 (Open-Data-Product-Initiative/v4.1).

## Introduction

dataprodex lit des contrats ODCS v3.2.0 et en construit un catalogue statique. La vue analyste
est une **data marketplace** : chaque data product y a une fiche (holder, licence, prix déclaré,
accès, contexte métier, stratégie). Cette feature ajoute le sidecar ODPS v4.1 par produit — la
fiche produit marketplace, dont la section `productStrategy` est la **couche KPI** — et passe le
produit à **trois profils à égalité** (analyste, steward, métier), la couche KPI étant disponible
partout. Tout ce qui s'affiche est déclaré dans un YAML validé au build ; rien n'est mesuré,
calculé à l'exécution, facturé ni exécuté.

## Glossary

- **Contrat ODCS** : fichier `*.odcs.yaml` sous `paths.contracts` (démo : `example/`). Source
  unique de la table, des colonnes, du lineage, de la classification, du `context` (RFC-0038) et
  du `price` contrat.
- **Sidecar ODPS** : fichier `docs/odps/<produit>.odps.yaml` (chemin `paths.odps`), validé contre
  le schéma officiel ODPS v4.1. Source unique de la fiche produit : identité, `dataHolder`,
  `license`, `terms`, `pricing`, `dataAccess`/`gateways`, `productStrategy`. Joint au contrat par
  `product.contract: { id, type: ODCS, contractVersion: v3.2.0 }`.
- **Couche KPI** : rendu de `productStrategy` — axe `?group=kpi` + section de la fiche produit +
  tableau de bord du profil métier. Déclarée, jamais mesurée.

## Requirements

### Requirement 1 — Lecture et validation des sidecars ODPS

**User Story:** En tant qu'adoptant, je veux déposer mes fichiers ODPS v4.1 tels quels dans
`paths.odps`, afin que dataprodex les valide contre le standard sans traducteur.

**Acceptance Criteria:**
1. WHEN the build runs with `paths.odps` set THEN each `*.odps.yaml` file SHALL be validated against the local copy `schema/odps.json` (ODPS v4.1); any violation SHALL fail the build with error code K001 naming the file and field path.
2. WHEN `paths.odps` is absent or empty THEN the build SHALL produce output byte-for-byte identical to a build without the feature, and no KPI axis or product card SHALL appear in the UI.
3. WHEN validation runs THEN no network call SHALL be made (offline schema copy, same discipline as the self-hosted fonts).

### Requirement 2 — Jointure sidecar ↔ contrat ODCS et garde-fous KPI

**User Story:** En tant que steward, je veux que chaque sidecar référence un contrat réel du corpus, afin qu'aucune fiche produit ne flotte sans contrat.

**Acceptance Criteria:**
1. WHEN a sidecar declares `product.contract.id` THEN a contract with that id SHALL exist under `paths.contracts` with `apiVersion: v3.2.0` and the sidecar SHALL declare `type: ODCS`; otherwise the build SHALL fail with K002.
2. WHEN a sidecar declares `productStrategy.contributesToKPI` without `name` THEN the build SHALL fail with K003 (Governance-by-Design "Required" gate of the standard).
3. WHEN a `productKPIs[]` entry lacks `unit`, `target` or `calculation` THEN the build SHALL emit a nominative warning K004 without failing.
4. WHEN the same `contributesToKPI.id` is declared by several sidecars with different `name` or `unit` THEN the build SHALL fail with K005.
5. WHEN two sidecars reference the same contract id THEN the build SHALL fail with K006.
6. WHEN a referenced contract carries a root `price` and the sidecar declares a contradictory pricing plan for the same unit THEN the build SHALL fail with K007; the two price levels (contract vs product) SHALL stay visually distinct.

### Requirement 3 — Axe de lecture KPI dans le registre

**User Story:** En tant qu'utilisateur, je veux regrouper le registre par KPI métier, afin de voir quels produits contribuent à quelle promesse déclarée.

**Acceptance Criteria:**
1. WHEN `?group=kpi` is selected THEN the register and the side tree SHALL group products by shared `contributesToKPI.id`, computed at build time from declarations only.
2. WHEN `?group=kpi` is active THEN no layer column SHALL be rendered at the same time (one axis at a time, ADR-0001).
3. WHEN a product has no sidecar THEN it SHALL remain listed in layer/flow views, and the KPI axis SHALL state "No strategy declared" for it.
4. WHEN the grouping changes THEN the state SHALL survive a reload via the shareable URL (`?group=`).

### Requirement 4 — Fiche produit marketplace

**User Story:** En tant qu'analyste ou décideur métier, je veux ouvrir la fiche d'un produit et y lire qui le propose, à quelles conditions, dans quel contexte métier, et quelle promesse KPI — le tout déclaré.

**Acceptance Criteria:**
1. WHEN a product page is opened THEN the card SHALL render the ODPS fields (identity, `dataHolder`, `license`, `terms`, `pricing`, `dataAccess`/`gateways`), the contract `context` (use-cases rendered as HTML via the existing markdown path), the contract root `price` labeled as contract-level, and the `productStrategy` section.
2. WHEN the card renders THEN it SHALL carry the mention "Declared in the contracts and the ODPS product file — not measured".
3. WHEN any KPI field renders THEN it SHALL show only declared values (unit, target, direction, timeframe, declared status, `calculation` formula); no actual value, progress bar, or computed green/red SHALL appear.
4. WHEN `relatedKPIs` render THEN they SHALL be marked informational.
5. WHEN a text comes from a contract or sidecar THEN it SHALL pass through `esc()`; only `data.business` and `context[].html` are HTML.

### Requirement 5 — Trois profils, couche KPI partout

**User Story:** En tant qu'utilisateur quel que soit mon profil, je veux accéder à la couche KPI partout, afin qu'aucun profil ne soit privé de la stratégie déclarée.

**Acceptance Criteria:**
1. WHEN the build ships THEN three profiles SHALL be available: `analyst`, `steward`, `business` (`PROFILES` in `logic.js`), selectable in Settings or via `?as=`.
2. WHEN the KPI layer renders THEN it SHALL be identical for all three profiles (register axis, product card section, home dashboard); it SHALL never be gated by profile.
3. WHEN the business profile opens `?view=home` THEN the dashboard SHALL start from business flows (`docs/flows.yaml` questions) and the declared KPIs answering them.
4. WHEN any profile is active THEN the Trace view SHALL remain steward-only (404 otherwise), unchanged.
5. WHEN the landing page renders with multiple profiles THEN it SHALL show one equal button per profile.

### Requirement 6 — Corpus de démo dans `example/`, `context` dans les contrats

**User Story:** En tant qu'adoptant, je veux un dépôt qui ressemble au sien, avec un corpus d'exemple isolé et des contrats auto-portants.

**Acceptance Criteria:**
1. WHEN the demo builds THEN `paths.contracts` SHALL point to `example/` containing the demo `*.odcs.yaml` files.
2. WHEN a demo contract declares a business use case THEN it SHALL live in the contract's root `context` block (RFC-0038, schema-valid) instead of `docs/use-cases/*.md`; the UI `context[].html` rendering SHALL read from the contract.
3. WHEN contracts move or gain `context` THEN the lineage/index rules (L001–L023) and the golden build SHALL stay green.

### Requirement 7 — Preuves et qualité

**User Story:** En tant que mainteneur, je veux que la feature soit prouvée au build et au rendu réel.

**Acceptance Criteria:**
1. WHEN the feature lands THEN `make catalog` and `make test` SHALL pass (pytest incl. K-code scenarios, `node --check`, `test_logic.mjs`, golden determinism).
2. WHEN any visual change ships THEN a real render SHALL be verified with headless Chrome driven over CDP (hit-test, computed states), per `.vibe/skills/catalog-craft/verify-rendu.md`.
3. WHEN sidecars exist THEN the demo SHALL include at least one `docs/odps/*.odps.yaml` per customer product.

## Non-goals (explicit)

- No runtime measurement, scoring, dashboard of actuals, or "KPI achieved" signal.
- No backend, authentication, tracking, or billing; pricing displayed is declared only.
- No KPI gating by profile or perimeter beyond what ADR-0002 already does for whole sites.
- ODPS catalog export (lot 2 of ADR-0003) is out of this spec.
- No new brand color, font, emoji, or gradient; single accent, flat style, WCAG 2.2 AA.
