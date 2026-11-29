# Catalogue v2 (design « Register ») : note de conception

## Intention

Remplacer l'interface dbt-colibri par un frontend maison, sans perdre d'information sur les colonnes. Public : self-serve data et gouvernance d'abord, data engineers ensuite.

Maquette de référence : design A, page « Version 4 » de https://claude.ai/artifact/T48UWzQZ8qsE73Qh56y2H5

## Objectifs

- Deux sorties depuis le même dépôt : `demo-odcs` (Colibri, inchangé) et `demo-odcs-v2`.
- Reprendre le design A, l'onglet Doc actuel et ajouter un panneau « Business context ».
- Interface en anglais ; le contenu des contrats et du Doc reste dans sa langue.

## Non-objectifs

- Retirer Colibri ou modifier la sortie actuelle.
- Exécuter les contrôles qualité, mesurer la fraîcheur, calculer un score.
- Brancher un modèle d'IA (la vue reste un champ sans réponse, désactivée par défaut).
- Faire de la règle de classification un contrôle bloquant de `make check` (`kpis_monthly` doit rester en écart pour la démo).

## Approches considérées

| Approche | Contrepartie | Choix |
|---|---|---|
| Un dépôt, deux sorties | deux interfaces à maintenir le temps de la comparaison | **retenue** |
| Deux dépôts | contrats copiés, qui divergent | écartée |

Technique (choix de l'auteur) : HTML, CSS et JavaScript sans dépendance ni étape de bundling, générés par Python. Un framework ajouterait une chaîne Node à un dépôt Python pour une page et 22 contrats.

## Génération

- `make catalog-v2` valide les contrats (`schema`, `lineage`) puis écrit `dist/catalog-v2/`. Ne nécessite pas dbt-colibri.
- `tools/build_catalog_v2.py` réutilise `build_manifest` et ajoute ce que le manifest n'a pas : grain, `enum`, `examples`, `logicalTypeOptions`, `criticalDataElement`.
- Sortie : `index.html`, `app.js`, `app.css`, `catalog.json`, pages Doc.
- Variables d'environnement lues à la génération : `CATALOG_DB_TYPE` (`bigquery` par défaut, `snowflake`, `postgres`, `databricks`) et `CATALOG_DB_CONSOLE_URL` (gabarit `{project}`, `{dataset}`, `{table}`). Valeur inconnue : la génération échoue.

## Écrans

- **Accueil** : registre en 3 accordéons dans l'ordre sources, core, customer ; alertes de classification repliées avec un compteur ; état vide avec « Clear filters ».
- **Contrat** : arborescence à gauche ; onglets Model Info, Lineage, Trace, Doc.
- **Model Info** : en-tête (grain, propriétaire, statut), Usage, Limitations, colonnes dans un vrai `<table>` à en-tête figé, puis contrôles, SLA, propriété.
- **Lineage** : trois couloirs, global ou centré sur un contrat, colonnes dépliables.
- **Trace** : alerte éventuelle, une phrase « Declared / highest upstream », puis Customer → Core → Sources → Source system. Les noms dans « From » sont cliquables.
- **Settings** : AI view (éteint), filtre « Classified data (C3 and above) », Show SQL, thème de couleur.
- **Thèmes** : 4 au maximum, prédéfinis (Teal par défaut, Blue, Violet, Graphite), sans couleur libre. Ils changent l'accent et les fonds, jamais les couleurs de sensibilité ni d'alerte. Contraste AA vérifié pour chacun. Le choix est mémorisé dans le navigateur de l'utilisateur (`localStorage`).
- **URL** : `?model=&column=&view=` ; le bouton Retour fonctionne et les liens `view=trace` existants restent valides.

## Règle de classification

Une colonne ne doit pas être classée sous une **source directe**. Seule exception : un C3 haché en C2 portant le tag `pseudonymized`. Calcul à la génération. Une colonne sans niveau est affichée « Unclassified » (cas des champs imbriqués). La maquette comparait avec tout l'amont : la source directe évite d'accuser une colonne située après la pseudonymisation.

État attendu : 5 écarts, tous dans `kpis_monthly`.

## Query data

- Colonnes écartées de la requête, avec la raison affichée : niveau effectif C3 (maximum de la colonne, de ses champs imbriqués et de ses sources directes non pseudonymisées) ou non classée.
- Dernière date seulement quand une date fait partie de la clé primaire.
- Contrat à plusieurs tables : choix de la table. Nom complet inexploitable : bouton désactivé avec explication.
- Fenêtre en `<dialog>` natif (Échap, focus).

## Business context

Pas de cinquième onglet.

- Accueil : bouton « Business context » qui ouvre un panneau à droite, fermé par défaut. Contenu : l'enseigne (fictive), les cinq origines, les trois besoins avec liens, le rôle de `customer_key`.
- Contrats customer : accordéon avant Usage, tiré de `docs/use-cases/<id>.md` (décision supportée, sponsor, situation actuelle, consommateurs, limites ; métriques repliées). Les titres diffèrent selon les fiches : les sections sont lues telles quelles.
- Core et raw : ligne « Used by » dérivée du lineage.
- Grain, SLA et propriétaire viennent toujours du contrat.

## Doc

Contenu actuel (`lineage.html`, `lineage.fr.html`) conservé. La v2 en a sa propre copie, où seules les phrases devenues fausses changent : mentions de Colibri, `colibri-manifest.json`, « Filter models… », ⌘K, « Data engineer mode », et « un écart n'est pas une erreur ». La section client et le tutoriel n'existent qu'en français et le restent.

## Revue de design (sur code, sans rendu)

Les 10 constats sont repris ci-dessus. Une seconde revue aura lieu **sur captures réelles** de la v2, à 1280 et 1440 px, avec clavier et contraste.

## Publication (accord séparé requis avant d'y toucher)

1. Créer le projet Cloudflare Pages `demo-odcs-v2` (offre gratuite, 0 €/mois à ce trafic).
2. `make publish-v2`.
3. Ajouter dans `.github/workflows/pages.yml` la génération et le déploiement de la v2, sans modifier les étapes de la v1.

## Tests

- pytest : contenu de `catalog.json`, règle de classification (dont pseudonymisation et non classé), requête par type de base, variables invalides.
- Node : trace, lineage, lecture et écriture de l'URL.
- Les tests actuels restent verts.

## Limites connues

- Pas de ⌘K ni de vue YAML dans ce premier lot ; le graphe se parcourt par défilement et zoom.
- `@org`, `retail.example` et `retail-data-prod` sont fictifs : le lien vers la base n'ouvre pas de vraie table.

## Laissé à l'implémentation

Découpage des fichiers JavaScript, détails de mise en page sous 900 px (colonnes empilées).
