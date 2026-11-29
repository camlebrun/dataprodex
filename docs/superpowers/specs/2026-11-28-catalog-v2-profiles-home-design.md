# Catalogue v2 : profils et page d'accueil

Maquette : `dist/mockups/home.html` (locale, non versionnée). Elle montre le sélecteur dans l'en-tête ; il passe dans Settings.

## Intention

L'outil sert deux publics : le self-serve (analyste) et le data steward. Chacun arrive sur un accueil qui répond à sa question, au lieu du tableau « All contracts ».

## Approches

| Option | Pour | Contre |
|---|---|---|
| Un seul accueil à deux sections | plus simple | chacun saute la moitié de la page |
| **Deux profils de vue (retenue)** | un accueil par question, un seul code | deux accueils à maintenir |
| Comptes avec droits | cloisonnement réel | authentification et serveur |

## Objectifs

### Build

`tools/build_catalog_v2.py [--profile analyst|steward]`

| Commande | Résultat |
|---|---|
| `make catalog-v2` | les deux profils, choix dans Settings |
| `make catalog-v2 ARGS="--profile analyst"` | profil analyste seul, aucun choix |
| `make catalog-v2 ARGS="--profile steward"` | profil steward seul, aucun choix |

- Valeur inconnue : le build échoue et cite les valeurs admises.
- `make publish-v2 ARGS=...` publie ce qui vient d'être construit (aujourd'hui toujours sur `demo-odcs-v2`).
- Les données portent la liste des profils disponibles.

### Choix du profil (build à deux profils)

- Dans Settings : « Profile : Analyst / Data steward ». Pas de sélecteur dans l'en-tête.
- Analyst par défaut ; choix mémorisé dans le navigateur.
- `?as=steward` dans l'adresse l'emporte sur la mémoire, pour envoyer un lien.
- Build à un profil : `?as=` et la mémoire sont ignorés.
- Changer de profil garde la page courante.

### Accueil analyste : « Find the right table »

1. Alerte de classification interdite, repliée (si elle existe).
2. Tables Customer : nom, données personnelles, provenance (nombre de sources et de tables core, lien Lineage), restrictions.
3. Données personnelles le long du lineage : Sources → Core → Customer (PII directes, pseudonymisées).
4. Consultés récemment : 5 au plus, dans le navigateur seulement ; bloc absent s'il est vide.

### Accueil steward : « To review »

1. Colonnes classées sous leur source, lien Trace.
2. Colonnes « PII potentielle » à trancher, lien Lineage.
3. Marquages manquants, lien Trace (aujourd'hui : aucun).
4. Données personnelles le long du lineage.

Une liste vide dit « Nothing to review ».

### Commun aux deux

- Aucun filtre propre à un profil.
- Les deux ont lineage et données personnelles.
- Mêmes pages, onglets, recherche et données ; seul l'accueil diffère.
- Style : `app.css` existant, 4 thèmes, mobile à 390 px.

### Navigation

- `?` : accueil. « All contracts » passe à `?view=contracts`.
- Clic sur « Data catalog » : accueil.
- Onglet Model Info sans contrat : « All contracts ».
- L'accueil n'a pas le filtre « Show ».
- Un clic sur une couche (bloc des données personnelles) ouvre « All contracts » réduit à cette couche : `?view=contracts&layer=Core`.
- Les liens existants (`model`, `column`, `view`) continuent de fonctionner.

## Limite à annoncer

**Un profil ne protège rien.** Même construit pour un seul profil, le site envoie tout le catalogue au navigateur et toutes les pages restent accessibles. Pour cacher des données, il faudrait filtrer au build, ce qui n'est pas prévu ici.

## Hors périmètre

- Comptes, droits, authentification.
- Correction depuis l'outil (elle se fait dans les contrats, via pull request).
- Ordre différent des blocs sur la fiche d'un contrat.
- CI (`pages.yml`) : inchangée, elle construit donc les deux profils.
- Un site publié par profil (second projet Cloudflare).
- Refonte du style général.

## Décisions et hypothèses

Décidé par l'utilisateur : deux publics ; pas de filtre propre ; l'analyste a lineage et PII ; accueil différent par profil ; argument de build ; choix dans Settings quand les deux sont présents.

Mes choix, à vérifier : noms `analyst` et `steward` ; Analyst par défaut ; `?as=` ; contenu exact des deux accueils ; marquages manquants chez le steward ; fiche contrat inchangée.

## Contraintes

JavaScript sans dépendance ; interface en anglais ; textes de contrats échappés ; fonctions de calcul pures, testées avec Node.

## Critères d'acceptation

1. Sans argument, les deux profils sont choisissables dans Settings ; avec argument, aucun choix n'apparaît.
2. `--profile nope` fait échouer le build avec les valeurs admises.
3. Chaque profil affiche son accueil ; les chiffres correspondent aux contrats.
4. `?as=steward` fonctionne dans un build à deux profils et est ignoré dans un build analyste.
5. Les liens existants fonctionnent ; `?view=contracts` ouvre la liste.
6. Parcours au clavier dans Chrome à 1280 et 390 px, sans erreur.
7. La recherche et ses tests restent inchangés ; `make check` passe.
