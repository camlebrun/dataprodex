# Recherche du catalogue v2

Complète et remplace, pour la recherche, le lot 4 de `2026-11-28-catalog-v2-10sur10-design.md`.

## Intention

À 500 data contracts, retrouver vite le bon contrat ou la bonne colonne en cherchant dans les noms, les descriptions de colonnes et les descriptions de contrats.

Aujourd'hui (`logic.js`, `matches`) : la requête doit apparaître telle quelle, aucun classement, au plus 3 noms de colonnes sans extrait ni lien.

## Approches

| Option | Pour | Contre |
|---|---|---|
| **A. Moteur maison dans le navigateur (retenue)** | aucune dépendance, 0 €, classement maîtrisé, testable avec Node | tolérance aux fautes à écrire et maintenir |
| B. MiniSearch copiée dans le dépôt | classement et fautes de frappe fournis | première dépendance JavaScript ; regroupement et synonymes restent à écrire |
| C. Recherche serveur (Worker + D1) | tient bien au-delà de 500 | infrastructure inutile à ce volume |

A a été choisie par l'utilisateur : volume d'environ 9 000 colonnes à 500 contrats (extrapolé de 473 colonnes pour 26 contrats).

## Objectifs

### Recherche rapide (panneau)

- Le champ d'en-tête l'ouvre, depuis tous les onglets ; raccourcis `/` et Ctrl/⌘K. `/` est ignoré quand on tape dans un champ.
- Au plus 5 contrats et 8 colonnes. Contrat : nom, couche, équipe. Colonne : nom, table, niveau C, extrait.
- Flèches, Entrée (ouvre le résultat), Échap (ferme, rend le focus). Dernière ligne : « See all N results », choisie par défaut tant qu'aucune flèche n'a été utilisée.

### Page de résultats

- `view=search`, avec `q`, `type` (all, contracts, columns) et les filtres dans l'URL. Précédent/Suivant du navigateur fonctionnent.
- Onglets All / Contracts / Columns avec leur compte.
- Filtres à cocher avec compte : couche, équipe, sensibilité (C1, C2, C3, PII, pseudonymisé, marquages de `docs/markings.yaml`). OU à l'intérieur d'un groupe, ET entre groupes.
- Chaque résultat : extrait surligné ; clic sur une colonne = fiche du contrat, ligne de la colonne dépliée et visible.
- 50 résultats, puis « Show more ».
- Aucun résultat : le dire, proposer de retirer les filtres s'il y en a.
- Nombre de résultats annoncé aux lecteurs d'écran ; tout au clavier.

### Moteur

- Insensible à la casse, aux accents et aux apostrophes. Noms découpés sur `_` et `.` (`amount_eur` répond à `amount` et à `amount_eur`).
- Mots dans n'importe quel ordre, tous requis, par début de mot. Mots vides ignorés (de, des, du, la, le, les, d, l, of, the).
- Textes fouillés. Contrat : nom, identifiant complet, purpose, usage, limitations. Colonne : nom, description ; le nom de sa table compte seulement si au moins un mot touche la colonne elle-même.
- Une faute de frappe tolérée (lettre en trop, manquante, remplacée ou inversée) sur les mots d'au moins 5 lettres, uniquement quand le mot ne trouve rien tel quel.
- Synonymes dans `docs/synonyms.yaml` : liste de groupes équivalents, par exemple `[ca, "chiffre d'affaires", revenue]`. Fichier absent = pas de synonymes.
- Classement : nom exact, début du nom, mot du nom, description ; un mot exact passe avant un synonyme, puis avant une correction. À égalité : ordre alphabétique.
- **Colonnes homonymes regroupées** : dès 2 résultats de même nom, une ligne « customer_id, in 142 contracts » dépliable, classée au rang de son meilleur élément. Le compte affiché reste celui des colonnes.
- Index construit une fois, à la première recherche.

### Performance

- Cible : moins de 50 ms par frappe sur un catalogue fictif de 500 contrats (généré dans le test à partir des vrais).
- Le test automatique échoue au-delà de 200 ms, pour ne pas être instable en CI ; la cible de 50 ms est mesurée et rapportée à la main.

## Changements de comportement

- Taper ne filtre plus le tableau d'accueil ni l'arborescence. Le filtre « Show » existant reste pour eux.
- La page de résultats a ses propres filtres et n'utilise pas « Show ». Ses filtres sont visibles sans le réglage « Data filter ».
- Le texte d'aide de `doc.fr.html` et `doc.html` est mis à jour. Il cite `/`, pas « ⌘K » (un test l'interdit dans le Doc).

## Hors périmètre

- Recherche par IA ou sémantique ; classement par popularité (aucune donnée d'usage).
- Tableau d'accueil et arborescence à 500 contrats : ils satureront, sujet à part.
- Poids de `catalog.js` (environ 5 Mo avant compression à 500 contrats, extrapolé).
- La v1.

## Contraintes

- JavaScript sans dépendance ni étape de build ; le site reste statique.
- Interface en anglais ; les textes des contrats restent en français.
- Fonctions pures, sans DOM, testées avec Node comme `logic.js`.
- Les liens existants (`model`, `column`, `view`) continuent de fonctionner.

## Laissé au réalisateur

- Moteur dans un nouveau fichier `tools/catalog_v2/search.js` (proposé : `logic.js` mélange déjà trace et lineage), à copier par le build.
- Pondérations exactes, style du panneau dans les 4 thèmes, adaptation mobile.

## Critères d'acceptation

1. « montant ventes » trouve une description « montant des ventes ».
2. « reactivation » et « réactivation » donnent les mêmes résultats.
3. Une faute d'une lettre sur un mot long retrouve la colonne.
4. « CA » trouve « chiffre d'affaires » avec le fichier de synonymes.
5. Un résultat colonne ouvre la fiche sur la bonne ligne.
6. Une URL de recherche copiée redonne la même page.
7. Parcours complet au clavier, vérifié dans Chrome à 1280 et 390 px.
8. `make check` passe.
