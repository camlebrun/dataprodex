# Cadrage — besoin, standards et features (à valider)

État au 2026-12-07. **Rien ici n'est prouvé** : aucun adoptant ni mesure d'usage.

## Besoins (hypothèses)

| # | Qui | Question | Standard | Preuve qui le confirmerait |
|---|---|---|---|---|
| B1 | Analyste | Comment se calcule cette métrique ? | Ossie | Il vient la chercher au lieu de demander à l'équipe |
| B2 | Data steward | Si je change cette colonne, quelles métriques et quels produits sont touchés ? | Ossie + lineage ODCS | Il s'en sert pour relire une pull request |
| B3 | Analyste | La même métrique est-elle définie deux fois différemment ? | Ossie | Un doublon réel trouvé chez un adoptant |
| B4 | Décideur métier | Quel objectif, porté par quels produits ? | ODPS | Un comité demande à suivre des objectifs |
| B5 | Producteur externe | Sous quelle licence, à quel prix, par quel accès ? | ODPS | Des données proposées hors de l'organisation |

B4 et B5 sont hors périmètre tant que leur preuve n'existe pas (ADR-0003).

## Features qui en découlent

| Feature | Besoin | Standard | Statut proposé |
|---|---|---|---|
| Liste et détail des métriques (formule, description) | B1 | Ossie | Tranche 1 |
| Colonnes lues par une métrique | B1, B2 | Ossie + ODCS | Tranche 1 |
| Métriques sur la fiche contrat, produits en aval | B2 | Ossie + ODCS | Tranche 2 |
| Signalement des métriques homonymes | B3 | Ossie | À cadrer, absent de la spec |
| Vue par objectif, cibles | B4 | ODPS | Non prévu |
| Fiche d'offre (licence, prix, accès) | B5 | ODPS | Non prévu |

## À trancher à la reprise

1. **Quel besoin passe en premier : B1 ou B2 ?** Proposition : B2, car le lineage colonne est ce que
   dataprodex apporte de plus qu'un fichier Ossie lu à la main. Dans ce cas, la tranche 1 doit
   inclure le lien colonne vers métriques.
2. **L'adoptant visé a-t-il déjà des métriques** (dbt, Cube, LookML) qu'un convertisseur Ossie sait
   exporter ? Sinon il les écrirait pour dataprodex.
3. **Qui interroger** pour le test de besoin : trois noms.
4. D1 (onglet « Metrics ») et D3 (métriques de démo), voir `design.md`.

## Prochaines actions

1. Réparer les 4 tests (`contracts/` vers `example/`).
2. Plan de commits, à valider avant tout commit.
3. Essayer un export dbt contre le schéma Ossie figé.
