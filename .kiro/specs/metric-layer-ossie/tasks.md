# Tasks — Metric layer

## Fait (non commité)
- [x] Lecture Ossie 0.3.0.dev0, jointure, colonnes lues, aval (Req. 1 à 3)
- [x] Entrepôts (Req. 10)
- [x] Ossie 0.1.x JSON et YAML dbt (Req. 7)
- [x] Composeur supprimé, fiche métrique (Req. 8.1, 8.3)
- [x] Modèle sémantique dbt dans la démo (`docs/semantic/sales.yml` : exemple de la doc 1.12 adapté aux tables du corpus), propriétaire déclaré, tag du format (dbt / Ossie) sur chaque métrique
- [x] Bloc source exact (« Declared code ») sur la fiche, extrait du fichier tel qu'écrit (JSON 0.1.x : réécrit depuis l'objet déclaré)
- [x] Démo doublée : les mêmes métriques déclarées en Ossie (`retail.ossie.yaml`) et en dbt (`retail_dbt.yml`) — choix du propriétaire, contraire à « une seule source par métrique » (ADR-0004), la section doublons les montre ; rapprochement dbt affiné par `config.schema`
- [x] Fiche : sélecteur « Also declared in » — chaque déclaration jumelle (même nom, même dataset, autre fichier) est proposée, un clic bascule (URL partageable), pas de fusion des listes
- [x] `gross_sales` Ossie relit les colonnes du contrat (CASE inline, plus de champ calculé `sale_amount`) : résolue ; le cas non résolu de la démo est porté par la métrique dbt filtrée (Req. 6.2 amendée)

## À faire, dans l'ordre
- [x] T1 Modèle fautif écarté et signalé, option `--strict` (Req. 11)
- [x] T2 Propriétaire `config.meta.owner` (Req. 9)
- [x] T3 Bouton « Copy formula » (Req. 8.2)
- [x] T4 Doublons : `make metrics-check` et section sur la page Metrics (Req. 12)
- [x] T5 Rendu réel, clavier, 390 px sur les écrans touchés (Req. 5.2)
- [x] T6 `PRODUCT.md`, `docs/product/`, deux phrases de l'ADR-0003, serveurs dans `docs/conventions.md`

## Dépend du propriétaire
- [ ] Un vrai projet dbt et un entrepôt réel pour essai
- [ ] Montrer la fiche à trois personnes
