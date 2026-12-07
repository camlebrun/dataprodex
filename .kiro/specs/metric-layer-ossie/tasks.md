# Tasks — Metric layer (Apache Ossie)

Trancher D1 et D3 (`design.md`) avant le lot 1.

## Lot 0 — Préalable
- [ ] 0.1 Réparer les 4 tests qui cherchent encore `contracts/` (migration vers `example/`)
- [ ] 0.2 Passer un export d'un convertisseur (dbt) dans le schéma figé

## Lot 1 — Lecture et validation
- [ ] 1.1 Copier le schéma dans `schema/ossie-0.3.0.dev0.json` (commit `66438e7`) — Req. 1.2
- [ ] 1.2 `paths.ossie` dans la configuration (grep des appelants de `paths` avant) — Req. 1.1
- [ ] 1.3 `tools/metrics.py` : S001 à S005, jointure sur les tables — Req. 1, 2
- [ ] 1.4 Tests : chaque code, et « sans modèle = build identique » — Req. 1.1

## Lot 2 — Build
- [ ] 2.1 Colonnes lues et produits en aval depuis le lineage déclaré — Req. 3
- [ ] 2.2 Clé `metrics` dans le payload, golden vert — Req. 5.1

## Lot 3 — Interface
- [ ] 3.1 `logic.js` : vue et URL, tests `test_logic.mjs` — Req. 4
- [ ] 3.2 Liste et détail des métriques — Req. 4.1, 4.2, 4.4, 4.5
- [ ] 3.3 Section sur la fiche contrat — Req. 4.3

## Lot 4 — Démo et preuves
- [ ] 4.1 Modèle de démo dans `docs/semantic/` — D3
- [ ] 4.2 Rendu réel, clavier, 390 px — Req. 5.2
- [ ] 4.3 Docs produit et guide
- [ ] 4.4 Test de besoin : montrer l'écran à trois personnes et noter ce qu'elles en font
