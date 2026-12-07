# Implementation Plan — odps-fiche-produit-kpi

Feature : fiche produit ODPS (marketplace) + couche KPI, 3 profils. ADR-0003, spec Kiro
(`requirements.md`, `design.md`). Branche : `feat/odps-fiche-produit-kpi`.

## Lot 0 — Socle (branche, décision, migration du corpus)

- [ ] 0.1 Créer la branche `feat/odps-fiche-produit-kpi` et la spec Kiro (ce dossier) — Réf. Req. 7
- [ ] 0.2 Migrer le corpus de démo `contracts/` → `example/` et régler `paths.contracts: example` dans `dataprodex.config.yaml` — Réf. Req. 6.1
- [ ] 0.3 Migrer les use-cases `docs/use-cases/*.md` dans le bloc `context` (RFC-0038) de chaque contrat ; `build_catalog_v2.py` lit `context` depuis le contrat pour `context[].html` — Réf. Req. 6.2
  - [ ] 0.3.1 `make check` + `make test` verts après migration (L001–L023, golden) — Réf. Req. 6.3

## Lot 1 — Validation des sidecars ODPS

- [ ] 1.1 Copier le schéma officiel ODPS v4.1 (`source/schema/odps.json` du dépôt Open-Data-Product-Initiative/v4.1) dans `schema/odps.json` — Réf. Req. 1.1, 1.3
- [ ] 1.2 Créer `tools/validate_odps.py` : validation offline (K001), jointure `product.contract.id` sur le corpus (K002), portes KPI (K003 bloquant, K004 warning, K005, K006, K007) — Réf. Req. 2
- [ ] 1.3 Câbler dans `make check` / `make ci` ; règle : `paths.odps` absent → aucune validation, build identique — Réf. Req. 1.2
- [ ] 1.4 Tests pytest des scénarios K001–K007 + test "absence = build identique octet pour octet" — Réf. Req. 1, 2, 7.1

## Lot 2 — Extraction build (index + catalogue)

- [ ] 2.1 `tools/build_index.py` : section `products`/`kpis` dérivée des sidecars + contrats (comme la section `flows`) — Réf. Req. 3.1, 4.1
- [ ] 2.2 `tools/build_catalog_v2.py` : sérialiser `products[]`/`kpis[]` dans `catalog.json`/`catalog.js` ; mention « Declared in the contracts and the ODPS product file — not measured » — Réf. Req. 4.2
- [ ] 2.3 `make golden` vert (déterminisme, index commis à jour) — Réf. Req. 7.1

## Lot 3 — UI catalogue (axe KPI, fiche produit, 3 profils)

- [ ] 3.1 `logic.js` : `GROUPS` gagne `kpi`, `PROFILES` gagne `business`, `resolveGroup`/`toUrl` couvrent `?group=kpi` et `?as=business` — Réf. Req. 3.4, 5.1
- [ ] 3.2 `app.js` : registre + arbre en `?group=kpi` (roll-up par `contributesToKPI.id`, un seul axe à la fois, « No strategy declared ») — Réf. Req. 3.1–3.3 — tranché D3/D2 : les produits sans sidecar forment une section « No strategy declared » ; l'axe s'exprime en sections (les 6 colonnes du registre restent), jamais en colonne ; le lineage en axe kpi suit le traitement flow (sous-graphe des contributeurs + fermeture amont, par profondeur)
- [ ] 3.3 `app.js` : fiche produit marketplace (champs ODPS + `context` du contrat + `price` contrat étiqueté + section `productStrategy` ; `relatedKPIs` informatives ; `esc()` partout) — Réf. Req. 4 — tranché D1 : la fiche est greffée dans Model Info (panneaux ODPS au-dessus des colonnes existantes), pas de nouvel onglet
- [ ] 3.4 Vitrine : un bouton à égalité par profil (Analyst / Data steward / Business) — Réf. Req. 5.5
- [ ] 3.5 Dashboard métier `?view=home&as=business` : questions des flux + KPI déclarés qui y répondent — Réf. Req. 5.3 — tranché D4 : chaque KPI card lie vers la section Data access de la fiche produit
- [ ] 3.6 Garde-fous d'UI : Trace reste steward-only (404), KPI jamais gérée par profil, cibles ≥ 34 px, focus visible, clavier = souris, 390 px — Réf. Req. 5.2, 5.4
- [ ] 3.7 `node --check` + `test_logic.mjs` verts sur les nouveaux chemins — Réf. Req. 7.1

## Lot 4 — Démo

- [ ] 4.1 Écrire `docs/odps/<produit>.odps.yaml` pour chaque produit customer de la démo (sidecars ODPS v4.1 valides, `contract.id` = id du contrat, `productStrategy` complet) — Réf. Req. 7.3
- [ ] 4.2 `make catalog` vert avec les sidecars ; spot-check du rendu (fiche + axe kpi + 3 profils) — Réf. Req. 7

## Lot 5 — Vérification au rendu réel (obligatoire, tout changement visuel)

- [ ] 5.1 Chrome headless piloté par CDP, vrais événements souris (hit-test) : axe `?group=kpi`, fiche produit, vitrine 3 boutons, dashboard business, `?as=business`, états calculés (classes, opacités) — recette `.vibe/skills/catalog-craft/verify-rendu.md` — Réf. Req. 7.2
- [ ] 5.2 Passe accessibilité : contrastes ≥ 4.5:1, focus visible, clavier = souris, 390 px — Réf. Req. 7.2
- [ ] 5.3 `make ci` vert complet (check + test + golden) — Réf. Req. 7.1

## Lot 6 — Docs

- [ ] 6.1 Mettre à jour les guides produit (EN) et le guide d'utilisation (FR) avec la fiche produit, l'axe `?group=kpi` et le profil Business — Réf. Req. 5
- [ ] 6.2 ADR-0003 passé de « Proposé » à « Accepté » une fois les lots 1–5 verts

## Hors périmètre (lot 2 de l'ADR-0003, spec séparée)

- [ ] Export d'un objet catalogue ODPS v4.1 en sortie du build (dataprodex émetteur)
