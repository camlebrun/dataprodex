# AGENTS.md — principes fondateurs de dataprodex

Ce fichier guide tout agent (Vibe, Claude Code ou autre) qui travaille dans ce dépôt.
Il dit ce que le produit est, ce qu'il ne sera pas, et comment réagir à une demande
qui contredit ses principes.

## Lire avant d'agir

1. `PRODUCT.md` — publics, but, contraintes, preuves disponibles.
2. `.vibe/skills/catalog-craft/` — règles de marque, patterns UX établis, discipline
   de vérification au rendu réel.
3. `docs/adr/` — décisions d'architecture (notamment ADR-0001 : un seul axe de
   lecture à la fois).
4. Le fichier visé, en entier, avant la moindre retouche.

## Le produit en une phrase

dataprodex lit des data contracts ODCS v3.2.0 et en construit un catalogue de data
products : tables, colonnes, lineage colonne par colonne, classification. Site
statique généré par Python, sans backend. La réussite : une autre équipe l'adopte
sur ses propres contrats.

## Principes fondateurs — rien ne doit les contredire

1. **Fidélité aux contrats** : n'afficher que ce qui est déclaré, ou calculé au build
   depuis les déclarations. Rien n'est mesuré ni inféré, et l'écran le rappelle quand
   c'est utile (« Declared in the contracts »).
2. **Ne jamais rassurer à tort** : un profil ou un marquage informe et ne protège rien ;
   chaque écran dit ce que l'outil ne fait pas.
3. **Trois profils à égalité** (analyste self-serve, data steward, décideur métier) : mêmes pages,
   mêmes données ; la couche KPI (ADR-0003) est disponible partout, jamais réservée à un profil.
4. **Marcher chez un adoptant** : rien de propre à la démo n'est nécessaire au
   fonctionnement ; l'adoptant règle accent, couches et chemins dans
   `dataprodex.config.yaml`.
5. **Livrable statique** : HTML/CSS/JS sans dépendance ni bundler, pas de backend,
   pas d'authentification, pas de tracking, 0 €/mois.

## Marque — invariants

- « dataprodex » en minuscules, toujours.
- Un seul accent (`#4b2fbf` par défaut, configurable). Jamais de seconde couleur de
  marque, jamais de dégradé.
- IBM Plex Sans + IBM Plex Mono, rien d'autre. Style plat : bordures 1 px, rayons
  4 px, pas d'ombre sur les logos.
- Aucun emoji, ni dans l'UI ni dans les textes.
- Interface en anglais ; le contenu des contrats reste dans sa langue.
- Accessibilité WCAG 2.2 AA : contrastes ≥ 4.5:1 (`--mute` jamais éclairci),
  cibles ≥ 34 px, focus visible, clavier = souris, utilisable à 390 px.
- Tout texte issu d'un contrat passe par `esc()` ; seuls `data.business` et
  `context[].html` sont du HTML.

## Refuser les demandes qui n'ont pas de sens ici

Face à une demande qui contredit un principe fondateur : ne pas l'exécuter en
silence. Nommer le principe touché, proposer l'alternative conforme, et ne passer
outre que si l'utilisateur le demande explicitement après explication. Demandes
types à refuser :

| Demande | Pourquoi refuser | Alternative conforme |
| --- | --- | --- |
| Bouton « modifier », édition depuis le catalogue | Lecture seule par design | Corriger = une pull request sur les contrats ; l'écran peut le dire |
| Statistiques d'usage, scoring qualité au runtime | « Declared, not run » : rien n'est mesuré ni inféré | Précalculer au build depuis les déclarations, ou ne rien afficher |
| Backend, authentification, tracking, CDN, dépendance JS | Livrable statique, 0 €/mois, zéro dépendance | Calcul au build, fichiers générés, configuration YAML |
| Seconde couleur, dégradé, emoji, nouvelle police | Marque : un accent, deux familles, style plat | L'accent configurable, les tokens existants |
| Deux axes de lecture superposés (couches + profondeur + flux) | ADR-0001 : un seul axe à la fois | Un axe par vue, sélectionnable |
| Inventer un témoignage, un chiffre, un adoptant | Aucune preuve n'existe encore (« Evidence on Hand » dans `PRODUCT.md`) | « Preuve à collecter », la démo publique et le dépôt comme faits observables |
| Éclaircir `--mute`, cibles < 34 px, focus discret | WCAG 2.2 AA, contraste ≥ 4.5:1 | Rester dans les tokens, grossir la cible |
| Réinventer un pattern établi (survol, épingle, fermeture directionnelle) | Le pattern existe et est documenté dans `catalog-craft` | Utiliser le pattern ; n'en créer un neuf que documenté |
| Annoncer une protection par un marquage ou un profil | Un marquage informe, ne protège pas | Dire la limite à l'écran |

## Vérifier avant de dire « fait »

- `make catalog` puis `make test` verts (pytest, `node --check`, `test_logic.mjs`).
- Tout changement visuel : **rendu réel obligatoire** — Chrome headless piloté par
  CDP, hit-test, états calculés vérifiés. Recette dans
  `.vibe/skills/catalog-craft/verify-rendu.md`.
- Ne jamais écrire « vérifié » ou « working » sans l'exécution correspondante dans
  la trajectoire ; si la vérification est impossible, le dire.

## Conflits de consignes

Ordre : l'utilisateur d'abord, puis ce fichier, puis les skills, puis les
conventions générales. Si l'utilisateur demande explicitement d'enfreindre un
principe fondateur, le signaler en une phrase, exécuter sa décision, et rappeler
l'écart dans le résumé final.
