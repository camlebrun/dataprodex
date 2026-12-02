---
name: catalog-craft
description: Charge pour tout travail sur l'UI/UX ou le produit dataprodex : concevoir, retoucher, critiquer ou polir un écran du catalogue (tools/catalog_v2), toucher à la marque, aux patterns d'interaction, à la micro-copie ou à l'accessibilité, et avant tout changement qui altère le rendu. Encode les vérités produit, les règles de marque absolues, les patterns UX établis du projet, la grille de critique et la discipline de vérification au rendu réel.
---

# Catalog craft — une UI/UX et un produit justes

Rendre le produit « parfait » ici ne veut pas dire l'embellir : chaque écran doit rester
fidèle à ce que les contrats déclarent, navigable au clavier, lisible sur un catalogue
dense, et vérifié au rendu réel. Cette skill est le garde-fou.

## Lire avant de dessiner

1. `PRODUCT.md` — les deux publics, le but, les interdits.
2. `docs/adr/0001-layers-configurables-yaml.md` — les décisions d'axes (un seul axe à la fois).
3. `tools/catalog_v2/app.css` — les tokens (`:root`) et les patterns existants.
4. Le fichier visé, en entier, avant la moindre retouche.

## Vérités produit qui cadrent chaque écran

- **Ce que l'on voit est ce que les contrats déclarent.** Rien n'est mesuré ni inféré ;
  un écran ne doit jamais laisser croire le contraire, et le rappelle quand c'est utile
  (« declared, not run », « Declared in the contracts »).
- **Catalogue en lecture seule** : aucune écriture, aucun bouton « modifier ». Corriger
  = une pull request sur les contrats.
- **Un profil ou un marquage informe et ne protège rien** : l'interface continue à le dire.
- **Interface en anglais ; le contenu des contrats reste dans sa langue** (français dans
  la démo, `lang="fr"` sur les blocs concernés).
- **Site statique, zéro dépendance** : HTML/CSS/JS générés par Python, pas de bundler,
  pas de backend, pas de tracking — toute interaction doit rester à 0 €/mois.

## Marque — contraintes absolues

- Un seul accent : `#4b2fbf` par défaut, configurable par l'adoptant via
  `dataprodex.config.yaml` → `--accent`. Jamais de seconde couleur de marque, jamais de
  dégradé, jamais de couleur sémantique hors `--bad`.
- IBM Plex Sans + IBM Plex Mono (SIL OFL), rien d'autre.
- Style plat : bordures 1 px, rayons 4 px, pas d'ombre sur les logos. `--mute`
  (#4a5866) doit rester ≥ 4.5:1 sur blanc — ne jamais l'éclaircir.
- « dataprodex » en minuscules. Aucun emoji, ni dans l'UI ni dans les textes, jamais.
- Référence visuelle : `tools/catalog_v2/brand.html`.

## Patterns UX établis — ne pas les réinventer

- **Survol = aperçu, clic = épingle.** Le survol ne fait que poser des classes
  (`.hl`, `.hover`) sur des éléments rendus à l'avance ; seul un re-rendu (`render()`)
  change la structure, et il préserve zoom et scroll du graphe. Si un survol doit
  ouvrir quelque chose, le re-rendu n'a lieu que si l'état change vraiment — jamais en
  boucle.
- **Fermeture par direction, depuis l'élément survolé seulement** : propager l'amont et
  l'aval depuis chaque nœud atteint éclairerait la quasi-totalité d'un catalogue dense.
- **Un seul axe à la fois** (ADR-0001) : une colonne par couche, ou profondeur
  topologique, ou flux métier — jamais deux axes superposés.
- **Retirer avant d'ajouter** : quand une densité gêne, faire disparaître (opacité 0)
  plutôt qu'atténuer ; le halo est un bug, pas un état (cf. arêtes `.cl` hors trace).
- Tout texte issu d'un contrat passe par `esc()`. Seuls `data.business` et
  `context[].html` sont du HTML, produit par `build_catalog_v2.markdown`.
- Les actions portent `data-do` + `data-model`/`data-column` ; après re-rendu, le focus
  revient au déclencheur (même `id`), sinon au `h1` de la vue, sinon au nœud du graphe.
- **Clavier = souris** : tout ce qui s'allume au `mouseover` s'allume au `focusin`.
- `aria-pressed` pour les toggles, `aria-expanded` pour les dépliage, `aria-label` dès
  qu'un bouton n'a que des icônes.
- **URLs partageables** : `?view=`, `?model=`, `?column=`, `?source=`, `?show=`,
  `?as=`, `?group=` — un état d'écran doit survivre à un rechargement.
- Chaque état vide ou réduit s'explique (« No contract matches these filters », la
  note de sous-corpus), chaque limite est dite à l'écran.

## Grille de critique — avant de valider une retouche

Noter chaque constat dans un tableau Constat / Gravité / Recommandation, puis corriger
par gravité décroissante. Les deux profils (analyste, steward) et le petit écran
(≤ 900 px) font partie de la passe.

1. **Première impression (2 s)** — qu'est-ce qui tire l'œil ? Le but de l'écran est-il
   clair sans lecture préalable ?
2. **Utilisabilité** — chaque profil atteint-il son but ? Le survol dit-il la vérité
   (aperçu) et le clic la fixe-t-il (épingle) ?
3. **Hiérarchie** — ordre de lecture, poids des titres, respiration entre les cartes,
   une seule chose en accent par écran.
4. **Cohérence** — tokens existants, mêmes formes, même langue de composants. Si un
   pattern existe, l'utiliser ; n'en créer un nouveau que documenté ici même.
5. **Accessibilité** — contraste ≥ 4.5:1, cibles ≥ 34 px, focus visible partout,
   `role="img"` + équivalent textuel sur les graphes.

## Vérification — rien n'est « fini » sans preuve

1. `make catalog` puis `make test` — pytest, `node --check`, `test_logic.mjs` et les
   garde-fous listés dans la cible `test` du Makefile. Vert obligatoire.
2. **Rendu réel obligatoire pour tout changement visuel** : Chrome headless piloté par
   CDP avec de vrais événements souris (hit-test), pas des événements synthétiques.
   La recette complète (lancement, script type, assertions) est dans
   [verify-rendu.md](verify-rendu.md). Vérifier les états calculés (opacités, classes),
   pas seulement la présence des éléments.
3. Ne jamais écrire « vérifié » ou « working » sans l'exécution correspondante dans la
   trajectoire ; si la vérification est impossible, le dire.
