---
name: design-critique
description: Charger pour critiquer un écran, une maquette ou un rendu du catalogue dataprodex (« critique ce design », « review this design », « review cette maquette »), avant de valider une retouche UI, ou pour un avis structuré sur la hiérarchie, l'utilisabilité et la cohérence. Applique la grille de critique au produit : deux profils, vérité des contrats, marque plate, rendu réel obligatoire.
---

# Design critique — juger un écran du catalogue

Cette skill structure une passe de critique. Elle ne remplace pas `catalog-craft`
(vérités produit, patterns, vérification) : elle l'applique en mode revue. Avant toute
critique d'un écran réel, lire `PRODUCT.md`, puis la skill `catalog-craft`.

## Cadre — cinq passes, dans cet ordre

1. **Première impression (2 s)** — Qu'est-ce qui tire l'œil ? Le but de l'écran est-il
   clair sans lecture préalable ? Un écran du catalogue doit dire d'emblée sa vérité :
   ce que l'on voit est déclaré dans les contrats, ni mesuré ni inféré
   (« Declared in the contracts »).
2. **Utilisabilité** — Chaque profil (analyste self-serve, data steward) atteint-il son
   but ? Le survol dit-il la vérité (aperçu) et le clic la fixe-t-il (épingle) ?
   La passe inclut le petit écran (≤ 900 px, jusqu'à 390 px) : un catalogue dense doit
   rester lisible.
3. **Hiérarchie visuelle** — Ordre de lecture, poids des titres, respiration entre les
   cartes. Une seule chose en accent par écran ; le style reste plat (bordures 1 px,
   rayons 4 px). Quand une densité gêne, faire disparaître (opacité 0) plutôt
   qu'atténuer.
4. **Cohérence** — Tokens existants (`tools/catalog_v2/app.css`, bloc `:root`), mêmes
   formes, même langue de composants. Si un pattern existe (catalog-craft), l'utiliser ;
   n'en créer un nouveau que documenté. Marque : un seul accent, IBM Plex Sans/Mono,
   « dataprodex » en minuscules, aucun emoji, jamais de dégradé.
5. **Accessibilité** — Contrastes ≥ 4.5:1 (`--mute` jamais éclairci), cibles ≥ 34 px,
   focus visible partout, clavier = souris, WCAG 2.2 AA, utilisable à 390 px.

## Comment formuler un constat

- Être précis : « le badge Forbidden classification rivalise avec le titre du modèle »,
  pas « la mise en page est confuse ».
- Expliquer pourquoi : relier chaque constat à un principe produit (fidélité aux
  contrats, ne jamais rassurer à tort, servir les deux profils, marcher chez un adoptant).
- Proposer une alternative concrète, dans les tokens et patterns existants.
- Nommer ce qui fonctionne : une critique sans repères positifs ne dit pas où s'arrêter.
- Calibrer sur l'étape : une exploration n'exige pas le polissage final.

Interdits de la critique elle-même : ne jamais suggérer un bouton « modifier »
(catalogue en lecture seule, corriger = une pull request), une seconde couleur de marque,
un dégradé, un emoji, ni un rendu qui laisse croire que quelque chose est mesuré.

## Sortie

1. Un tableau Markdown : Constat / Gravité / Recommandation.
2. Une section « Recommandations prioritaires » : corriger par gravité décroissante.
   Les deux profils (analyste, steward) et le petit écran font partie de la passe.
3. Avant de déclarer une correction validée : `make catalog` puis `make test`, et
   **rendu réel obligatoire** pour tout changement visuel (recette complète dans
   `verify-rendu.md` de la skill `catalog-craft` : Chrome headless piloté par CDP,
   hit-test, états calculés vérifiés). Ne jamais écrire « vérifié » sans l'exécution
   correspondante dans la trajectoire ; si la vérification est impossible, le dire.
