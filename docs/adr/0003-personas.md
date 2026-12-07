# Personas de revue — ADR-0003 (fiche produit ODPS + couche KPI)

Personas de design pour la revue de la maquette `docs/adr/0003-maquette.html` et, ensuite,
de l'implémentation réelle (lot 5 de la spec `odps-fiche-produit-kpi`). Construits
uniquement à partir de `PRODUCT.md` (§ Users), `AGENTS.md` (principes, marque) et de la
spec Kiro (Req. 1–7). Tous sont des outils fictifs : aucun ne représente un utilisateur
réel ni un témoignage (« Evidence on Hand » : aucun adoptant n'existe encore).

## Personas produits — trois profils à égalité (PRODUCT.md)

### P1 — Analyste self-serve

- **Source** : PRODUCT.md « Analyste self-serve ».
- **But** : trouver la bonne table/le bon produit, vérifier si elle peut l'utiliser et
  sous quelles conditions, d'où viennent les colonnes.
- **Parcours attendu** : vitrine (bouton Analyst) → registre → fiche produit
  (licence, termes, prix, accès) → Trace (404 attendu pour ce profil).
- **Critère de réussite** : repartir en sachant « puis-je, comment, à quelles
  conditions » sans demander à personne.
- **Refuse** : un prix ambigu (deux niveaux confondus), une fiche qui ressemble à un
  contrat juridique illisible.

### P2 — Data steward

- **Source** : PRODUCT.md « Data steward ».
- **But** : revoir les colonnes classées sous leur source, les PII potentielles, les
  marquages manquants ; tracer une classification.
- **Parcours attendu** : vitrine (bouton Data steward) → Trace (la sienne) → registre
  → fiche produit (contexte métier).
- **Critère de réussite** : la Trace s'ouvre pour lui et pour personne d'autre ;
  chaque niveau affiché est rattaché à une déclaration.
- **Refuse** : un écran qui laisse croire qu'un marquage ou un profil protège.

### P3 — Décideur métier (Business)

- **Source** : PRODUCT.md « Décideur métier », ADR-0003 § 3 bis (troisième profil).
- **But** : lire la marketplace : quelle promesse KPI, quels produits y contribuent, à
  quelles conditions — pas les colonnes.
- **Parcours attendu** : vitrine (bouton Business) → tableau de bord `?view=home&as=business`
  (questions de ses flux) → registre axe `?group=kpi` → fiche produit (section stratégie).
- **Critère de réussite** : comprendre qu'une cible est une intention déclarée, pas un
  résultat — et qui contribue à quoi.
- **Refuse** : un tableau de bord de performance : jauges, valeurs, « KPI achieved ».

## Personas de revue

### P4 — Adoptant

- **Source** : AGENTS.md principe 4 « Marcher chez un adoptant » ; PRODUCT.md
  « The tool is destined to be adopted by other teams ». Prospective : aucun adoptant
  réel n'existe (Evidence on Hand).
- **But** : brancher ses propres contrats ODCS et, s'il en a, ses fichiers ODPS v4.1.
- **Ce qu'il regarde** : les états quand il n'a pas de sidecar (« No strategy
  declared »), pas de KPI sur un flux, des prix absents ou différents ; rien de propre
  à la démo ne doit sembler nécessaire au fonctionnement.
- **Critère de réussite** : pouvoir projeter son corpus (partiel, imparfait) sur ce
  qu'il voit ; l'absence produit un build identique et des écrans explicites.

### P5 — Juge fidélité aux standards

- **Source** : AGENTS.md principe 1 « Fidélité aux contrats », principe 2 « Ne jamais
  rassurer à tort » ; spec Kiro Req. 1–7 ; ADR-0003 (garde-fous K001–K007).
- **But** : vérifier que chaque valeur affichée remonte à une déclaration ODCS/ODCS ;
  rien n'est mesuré, calculé au runtime, facturé ni exécuté.
- **Ce qu'il regarde** : mentions « Declared … not measured », étiquette
  « Contract-level » sur le prix du contrat, statuts affichés comme textes déclarés
  (pas des diagnostics), cohérence des ids KPI entre écrans (K005), distinction des
  deux niveaux de prix (K007), contenu des contrats dans sa langue (`lang`).
- **Critère de réussite** : aucune ligne de l'écran n'affirme ce qu'un YAML ne peut
  pas prouver.

### P6 — Auditeur accessibilité et marque

- **Source** : AGENTS.md « Marque — invariants » et « Accessibilité WCAG 2.2 AA » ;
  catalog-craft (grille de critique, recette verify-rendu.md).
- **But** : contrastes ≥ 4.5:1, cibles ≥ 34 px, focus visible, clavier = souris,
  utilisable à 390 px ; un seul accent, IBM Plex Sans + Mono, style plat (bordures
  1 px, rayons 4 px, pas d'ombre), aucun emoji, UI en anglais.
- **Ce qu'il regarde** : parcours clavier complet des écrans, états calculés
  (aria-pressed, aria-expanded, fonds), rendu 390 px sans débordement, tokens
  existants uniquement.
- **Critère de réussite** : chaque écran passable au clavier seul, lisible à 390 px,
  sans déroger aux tokens ni inventer de pattern non documenté.
