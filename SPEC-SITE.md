# SPEC — Le site de dataprodex, de A à Z

Projet : site vitrine public de dataprodex (nouveau dépôt, distinct de l'outil catalogue).
Ce document est autonome : il embarque les vérités produit, la marque, les contenus, les
interdits et les critères d'acceptation. Il n'exige pas l'accès au dépôt de l'outil.

---

## 1. Objet et périmètre

**Le site vend le produit ; l'outil est le produit.** dataprodex lit des data contracts
ODCS v3.2.0 et en construit un catalogue de data products : tables, colonnes, lineage
colonne par colonne, classification. Le site a un seul travail : faire comprendre ça en
moins de deux minutes, donner envie, et mener à trois destinations réelles :

1. la démo publique : https://demo-dataprodex.camillelebrun.fr
2. le dépôt GitHub de l'outil (README = mode d'emploi complet)
3. le guide d'adoption (adopter dataprodex sur ses propres contrats)

**Le site n'est pas** : le catalogue lui-même (il vit dans l'outil), la documentation de
l'outil (dans le dépôt), un lieu de téléchargement (l'outil s'installe depuis GitHub).
Chaque page du site est statique et ne montre aucune donnée de contrat réelle — les
exemples éventuels sont étiquetés comme tels.

## 2. Publics et conversion

Trois personas, par ordre de priorité :

| Persona | Situation | Il cherche | Conversion |
|---|---|---|---|
| **Adoptant** (équipe data) | Contrats ODCS existants ou voulus, catalogue inexistant ou tableur | Est-ce que ça marche chez moi ? Combien ça coûte ? | Suivre le guide d'adoption, cloner le dépôt |
| **Analyste self-serve** | Il devine les tables depuis les noms de colonnes | La bonne table, l'autorisation d'usage, l'origine des colonnes | Visiter la démo |
| **Data steward** | Colonnes sous-classées, marquages manquants, avis en cours | Les listes de revue et la trace d'une classification | Visiter la démo (profil steward) |

La réussite du produit — et donc du site — est l'adoption par une autre équipe sur ses
propres contrats. Toute décision de contenu se juge à ça.

## 3. Message central

**« What you see is what the contracts say. »** — équivalent vitrine :
**« Data contracts you can actually read. »**

Le mécanisme est le différenciateur : chaque arête de lineage existe parce qu'un contrat
la déclare ; rien n'est mesuré ni inféré ; corriger le catalogue = une pull request sur
les contrats ; le tout est un site statique sans backend (0 €/mois) ou un fichier HTML
unique.

### Value props (titre ≤ 10 mots, anglais, voix active)

**Adoptant**
1. « Your contracts, readable by everyone » — Vos contrats deviennent le catalogue que
   toute l'équipe peut parcourir, sans projet d'infrastructure. Preuve : dépôt public,
   démo construite sur 26 contrats réels. (Vérifiée.)
2. « A catalog that costs nothing to run » — Site statique, zéro backend, zéro
   dépendance, hébergeable n'importe où, ou un seul fichier HTML. Preuve : fait
   technique observable (README + démo). (Vérifiée.)
3. « Fix the catalog by fixing the contracts » — Le catalogue ne se modifie pas dans
   l'interface : la vérité reste dans les contrats, versionnés comme du code.
   Preuve : aucune action d'écriture dans l'interface. (Vérifiée.)

**Analyste**
4. « Find the right table before you query it » — Finalité, grain, propriétaire,
   contrôles qualité et requête de départ, déclarés par table. Preuve : démo publique.
   (Vérifiée.)
5. « Follow any column back to its source » — Lineage colonne par colonne, des systèmes
   sources aux produits ; une arête existe parce qu'elle est déclarée. Preuve : démo.
   (Vérifiée.)

**Data steward**
6. « See what you are holding » — Classification, données personnelles et marquages
   déclarés par colonne, listes de revue avec motif, trace d'une classification contre
   son amont. Preuve : démo, profil steward. (Vérifiée.)

**Règle swap test** : si un catalogue générique pourrait dire la phrase mot pour mot
(souvent : « understand your data », « data discovery made easy »), elle est coupée.
Le triptyque déclaré / lecture seule / statique-à-coût-nul est inimitable car
structurel — c'est lui qu'on met en avant.

### Interdits de preuve (non négociables)

Aucun adoptant, témoignage, chiffre d'usage, benchmark ou logo de client n'existe
aujourd'hui. **Ne jamais en inventer.** Un manque de preuve se note « preuve à
collecter ». Les seules preuves disponibles : la démo publique, le dépôt public, le
brand board public, et les 26 contrats de démonstration (enseigne omnicanale fictive).

## 4. Arborescence

```
/                    Vitrine (voir §5)
/how-it-works        Le mécanisme : contrats -> validation -> build -> site statique
/adopt               Adopter : prérequis, 4 étapes, configuration, FAQ de démarrage
/limits              Ce que dataprodex ne fait pas (page de franchise, assumée)
/brand               Le brand board (peut être une copie de l'existant)
                     + liens sortants : démo, GitHub, docs du dépôt
404                  Page 404 stylée
```

Quatre pages réelles plus une page d'erreur. Pas de blog, pas de changelog, pas de
pricing (gratuit, open source), pas de page « team ». Chaque page tient en un scroll
raisonnable ; les détails vivent dans le dépôt.

## 5. Contenu page par page (copy en anglais)

### `/` — Vitrine

- **H1** : « Data contracts you can actually read. » (l'accent porte sur « actually read »)
- **Sous-titre** : ce que dataprodex construit depuis les contrats ODCS, et la vérité
  « what you see is what the contracts say ».
- **Deux CTA égaux** : « See the live demo » (primaire, vers la démo) et
  « Adopt it on your contracts » (secondaire, vers /adopt).
- **Trois sections de preuve** (une idée chacune, sans cartes icône+titre+texte en
  grille) : trouver la bonne table / suivre une colonne à sa source / voir ce qu'on
  détient (avec la mention « a marking informs, it does not protect »).
- **Une illustration plate du lineage déclarée** (style : trois blocs, colonnes
  reliées, un seul style de trait — arêtes déclarées, jamais de pointillé « deviné »).
- **Le mécanisme en trois étapes** : ODCS contracts → validated & built → a static
  catalog anyone can open.
- **Bandeau « What it will never do »** : run anything / write anything / protect
  anything. C'est la signature de franchise du produit ; elle reste.
- **Appel final** : démo + adoption.

### `/how-it-works`

- Le pipeline réel : YAML ODCS (un par data product) → validation (schéma officiel
  v3.2.0 + règles de lineage) → build Python → fichiers statiques (site complet ou
  fichier unique, polices et licence incluses).
- Ce qui est calculé au build (lineage, classification, index) et ce qui ne l'est
  jamais (exécution, mesure, inférence).
- Un schéma du flux (SVG plat, mêmes règles que l'illustration vitrine).

### `/adopt`

- Prérequis : Python 3.12+, des contrats ODCS v3.2.0 (le contrat modèle du dépôt sert
  de référence), un hébergement de fichiers.
- Quatre étapes : cloner → `make configs` (scaffold des fichiers de configuration) →
  `make catalog-open` (voir son propre catalogue) → publier (Pages, bucket, intranet —
  ou `make single` pour un fichier).
- Ce que l'adoptant règle sans toucher au code : accent de marque, libellés et
  indications des couches, chemins des contrats, réglages par défaut (fichier YAML).
- La démo n'est pas nécessaire au fonctionnement : rien de spécifique à la démo n'est
  requis chez l'adoptant.
- FAQ de démarrage : couches multiples ou aucune, trois profils ou un seul, la vue IA
  (optionnelle, éteinte par défaut, non requise).

### `/limits`

Page dédiée, assumée, sans honte — c'est un argument de confiance :
- Le catalogue est en lecture seule (corriger = une pull request).
- Rien n'est mesuré ni exécuté : les contrôles qualité sont déclarés, pas passés.
- Un profil ou un marquage informe et ne protège rien.
- Les consommateurs hors sous-corpus ne sont pas montrés dans un build de flux.
- La vue IA est une option de démonstration, éteinte par défaut.

### 404

Une page plate, utile, en marque : « This page does not exist. The contracts are the
catalog — everything real is in the demo or the repository. » + deux liens.

## 6. Design system (invariants de marque)

- **Nom** : « dataprodex », en minuscules, toujours.
- **Un seul logo** : le signe « o » — l'anneau et sa flèche (cercle + triangle de
  lecture), sur son carré arrondi violet. Utilisé du favicon (16 px) aux grandes
  surfaces. Jamais de second emblème, jamais les deux tailles de logo en concurrence
  sur une même surface.
- **Une seule couleur de marque** : `#4b2fbf` (violet). Jamais de seconde couleur de
  marque, jamais de dégradé. Couleurs d'état autorisées : rouge d'alerte
  (`#9b1c31`), focus (`#1d4ed8`). Neutres : `#17212b` (texte), `#4a5866`
  (texte secondaire, contraste 7.3:1 — ne jamais l'éclaircir), `#f4f3fa` (surface),
  `#dad8e8` (bordures), `#ebe7fb` (sélection).
- **Deux familles, auto-hébergées** : IBM Plex Sans (texte) et IBM Plex Mono (code,
  noms de colonnes, identifiants), licence SIL OFL, fichiers woff2 dans le dépôt avec
  le texte de licence joint (`OFL.txt`). **Aucun appel réseau externe au rendu** —
  pas de fonts CDN, pas d'analytics, pas de CDN de scripts.
- **Style plat** : bordures 1 px, rayons 4 px, aucune ombre portée, aucun verre dépoli,
  aucun dégradé.
- **Aucun emoji**, ni dans l'UI ni dans les textes. Icônes : SVG dessinés, un seul
  trait, un seul poids.
- **Langue** : le site est en anglais. « dataprodex » en minuscules dans les titres.
- **Accessibilité WCAG 2.2 AA** : contrastes ≥ 4.5:1, cibles ≥ 34 px desktop / 44 px
  tactile, focus visible (3 px), clavier = souris, utilisable à 390 px de large.
- **Rythme** : plus d'espace au-dessus d'un titre qu'en dessous ; une seule chose en
  accent par écran ; le scroll alterne densité et respiration. Pas de « kicker »
  au-dessus des titres, pas de numéros de section 01/02/03, pas de métriques en
  grand nombre sans source.
- **Référence visuelle** : le brand board de dataprodex (public :
  https://demo-dataprodex.camillelebrun.fr/brand) et la bannière README du dépôt.

## 7. Contraintes techniques

- **Site statique de A à Z** : HTML/CSS/JS sans dépendance, sans bundler, sans
  framework. Génération par script simple si besoin de templating ; sortir des
  fichiers qu'on pourrait servir depuis un dossier.
- **Zéro appel réseau externe** : polices auto-hébergées, aucune API, aucun tracker.
  La page doit fonctionner hors ligne (test de l'acceptation).
- **Déploiement** : n'importe quel hébergeur de fichiers (Cloudflare Pages pour la
  démo de l'outil ; le site n'exige rien), 0 €/mois.
- **Poids** : la vitrine complète (HTML+CSS+JS+polices utilisées) sous ~500 Ko ;
  first viewport sous 100 Ko de CSS+JS.
- **SEO minimal honnête** : title et meta description par page, une `og-image` (SVG
  ou PNG plat, en marque), sitemap simple, URLs propres (`/how-it-works`, pas
  `/how-it-works/`).
- **Favicon** : le signe « o » (SVG, carré arrondi violet).

## 8. Interdits absolus (rappel)

1. Ne jamais inventer de preuve : pas de témoignage, d'adoptant, de chiffre d'usage,
   de benchmark, de logo client. « Open source », « static », « no backend » sont
   prouvables ; « simple », « innovative », « powerful » ne le sont pas — coupés.
2. Ne jamais rassurer à tort : dire ce que l'outil ne fait pas (run/write/protect),
   sur chaque page où un bénéfice est affirmé.
3. Aucune promesse de protection : un profil ou un marquage informe, il ne protège.
4. Marque : un accent, deux familles, plat, minuscules, aucun emoji, anglais.
5. Aucune donnée de contrat réelle dans le site ; tout exemple est étiqueté
   (« demonstration data », « fictional retailer »).

## 9. Critères d'acceptation

Le site est fini quand **tout** ceci est vrai, vérifié au rendu réel (Chrome headless
piloté par CDP, vrais événements, pas d'assertion « au doigt mouillé ») :

**Contenu et franchise**
- [ ] En 2 secondes sur `/`, un nouveau visiteur sait ce qu'est dataprodex, ce que ça
      change, et où cliquer ; le mécanisme « déclaré » est dit dès le premier écran.
- [ ] Chaque affirmation est tracée à une preuve réelle (démo, dépôt, fait
      observable) ; audit de copy fait ligne par ligne.
- [ ] Aucun contenu contredisant §8.
- [ ] Les quatre pages + 404 existent, chaque lien sortant pointe vers un truc réel.

**Rendu et accessibilité (mesuré, pas supposé)**
- [ ] Zéro requête réseau externe sur chaque page (capture réseau CDP).
- [ ] Contrastes calculés ≥ 4.5:1 ; cibles ≥ 34 px (44 px tactile) ; focus visible
      au parcours clavier réel ; 390 px sans débordement horizontal.
- [ ] Une seule couleur de marque, zéro dégradé, zéro emoji (scan regex), IBM Plex
      chargée depuis le dépôt.
- [ ] Zéro erreur console ; poids total < 500 Ko.

**Revue croisée (agents, si disponibles dans le nouveau projet)**
- [ ] Deux revues indépendantes (une UI/UX + accessibilité, une « franchise produit »)
      notent la vitrine sur 10 ; tout constat Bloquant/Important corrigé puis
      re-vérifié ; les Mineurs corrigés ou explicitement assumés.
- [ ] `make`-équivalent vert : lint/HTML validate/CSS valide/JS `node --check`,
      liens internes vérifiés (pas de 404 interne).

## 10. Livrables

1. Dépôt du site (statique, autonome, polices incluses avec leur licence).
2. Quatre pages + 404, contenus relus selon §3 et §8.
3. `og-image` + favicon en marque.
4. Un fichier `VERIFICATION.md` listant les preuves de la passe d'acceptation (§9)
   avec dates et captures — ou, à défaut, la liste explicite de ce qui n'a pas pu
   être vérifié.

---

*Sources de vérité de cette spec : `PRODUCT.md`, le brand board public, le README du
dépôt de l'outil, et les verdicts des revues de la vitrine embarquée (10/10 sur les
deux axes). Toute évolution du produit invalide les passages correspondants — la spec
n'est pas un contrat figé, elle se re-synchronise sur les faits.*
