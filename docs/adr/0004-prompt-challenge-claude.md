# Mandat de challenge — l'ADR-0004 (à donner à Claude)

Dépôt : `dataprodex` — branche : `feat/odps-fiche-produit-kpi`. Mission : **réfuter, pas
valider**. Tu es un architecte data platform senior, mandaté comme contradicteur. L'ADR-0004
est **accepté** ; l'ADR-0003 qu'il consolide est **proposé**. Ton travail est de les casser —
et si tu n'y arrives pas, de dire précisément pourquoi, et ce qui a failli te convaincre.

## Ce que tu attaques

La décision acceptée de `docs/adr/0004-couche-kpi-odps-ossie.md`, en cinq points :

1. ODPS v4.1 `productStrategy` reste l'unique porteur de la couche KPI (promesse, roll-up par
   `contributesToKPI.id`, fiche marketplace, dashboard métier).
2. **Un catalogue n'est pas un moteur sémantique** : le catalogue n'authorera jamais de
   définition de métrique ; il porte l'intention (cible, direction, statut, timeframe) et
   référence la définition là où elle vit (couche sémantique de l'adoptant).
3. Apache Ossie est un **adaptateur de lecture en périphérie** : ids sans contenu copié,
   jamais d'authoring, isolation totale du cœur — le churn de spec (0.1.1 → 0.2.0 → 1.0)
   s'absorbe dans l'adaptateur.
4. Les rejets : **B allégé** (dataprodex livre des modèles Ossie canoniques) rejeté pour
   erreur d'identité — devenir le domicile des définitions, c'est créer le glossaire-miroir
   dont la dérive est le vice cardinal, en concurrence avec la couche sémantique de
   l'adoptant ; **B dur** (Ossie remplace la couche KPI) rejeté pour format maison ; **C**
   (geler jusqu'à Ossie 1.0) rejeté pour timeline externe.
5. Le pari asymétrique : si Ossie meurt, on retire l'adaptateur (perte zéro) ; s'il gagne, on
   est premiers sur le pont. Falsification : Ossie publie une spec stable (≥ 1.0) **et** un
   outil du paysage visé l'expose, ou un adoptant le demande.

## Munitions — lis dans cet ordre, tout est dans le dépôt

1. `AGENTS.md` et `PRODUCT.md` — principes fondateurs (fidélité aux contrats, ne jamais
   rassurer à tort, marcher chez l'adoptant, statique 0 €), publics, preuves disponibles.
2. `docs/adr/0004-couche-kpi-odps-ossie.md` — l'objet du challenge, avec ses références.
3. `docs/adr/0003-fiche-produit-odps-marketplace.md` — la décision-mère : sidecar ODPS joint
   au contrat ODCS, garde-fous K001–K007, deux angles morts assumés (`calculation` texte, KPI
   métier sans domicile canonique).
4. `.kiro/specs/odps-fiche-produit-kpi/` — `requirements.md` (Req. 3, 4, 5), `design.md`
   (section « Open decisions » : D1–D4 tranchées), `tasks.md` (lots 0–5).
5. `docs/adr/0003-maquette-v2.html` et `docs/adr/0003-captures/` — les écrans validés au
   rendu réel (32/32 asserts CDP : vitrine 3 boutons, registre par sections d'axe, fiche
   greffée dans Model Info, dashboard métier, Trace steward-only).
6. Le schéma ODCS local : `schema/odcs-v3.2.0.schema.json` (le champ `context` RFC-0038,
   `SchemaBaseProperty.classification` — vérifie ce que le standard porte réellement).
7. Le code actuel : `tools/catalog_v2/logic.js` (`GROUPS`, `PROFILES`, `viewsFor`),
   `tools/catalog_v2/app.js` (registre, axes, lineage, vues), `tools/common.py`
   (`DEFAULT_PATHS`, `GROUPS`).

## Attaques attendues — cherche au minimum ces lignes, et d'autres si tu les vois

### Attaques de fondation (le socle lui-même, rien n'est au-dessus du challenge)

- **ODCS est-il le bon socle ?** Le produit lit ODCS v3.2.0 et rien d'autre. Attaques : (a)
  ODPS accepte `product.contract.type: ODCS | DCS` — le Data Contract Specification
  (écosystème datacontract-cli) est-il le futur, et faut-il le lire aussi, ou à la place ?
  (b) Ossie porte datasets, champs, relations — pourrait-il porter le schéma et rendre ODCS
  superflu ? Vérifie ce que chaque spec porte réellement (qualité par colonne, SLA, serveurs,
  équipe, lineage déclarée, prix contrat, classification) avant de conclure — et attaque ma
  prétention qu'Ossie ne remplace pas ODCS si elle ne tient pas.
- **Trois fichiers, trop lourds ?** ODCS (table) + ODPS (offre) + à terme Ossie (sens) : un
  adoptant doit-il vraiment maintenir deux fichiers par produit, trois demain ? Le principe
  « marcher chez un adoptant » (AGENTS.md, principe 4) survit-il à ce coût ? L'invariant
  « absence = build identique » suffit-il à le rendre acceptable ?
- **« Zéro format maison » — l'interdit lui-même.** Position du dépôt : jamais notre
  standard ; nos extensions passent par le mécanisme prévu (`customProperties[].vendor:
  dataprodex`, RFC-0035) ; le marché valide ODCS (registre Collibra, datacontract-cli
  natif, alignement OpenMetadata). Si tu penses qu'un format maison gagne malgré tout,
  attaque-le frontalement : dis le coût complet (adoption, maintenance, crédibilité) et
  pourquoi le gain le paie. Autocensure interdite ici aussi.

### Attaques sur la couche KPI (ADR-0003 + ADR-0004)

- **L'argument d'autorité interne** : « un catalogue n'est pas un moteur sémantique » est
  une affirmation, pas une preuve. Contre-exemples possibles : Atlan et Collibra portent
  leurs KPI au glossaire ; OpenMetadata a une entité metrics. Sont-ils dans le mauvais, et
  pourquoi leur échec ou leur succès ne s'applique pas à nous ?
- **Le pari de standard** : ODPS `productStrategy` est-il autre chose qu'un coin mort ? Qui
  l'implémente réellement (cherche : Entropy, OpenMetadata taxonomie) ? Le roll-up
  `contributesToKPI` a-t-il un équivalent ailleurs ? Si oui, la promesse d'ADR-0003 tient ;
  si non, la couche KPI de dataprodex est un format maison déguisé en standard — attaque
  frontale.
- **L'angle mort assumé** : `calculation` reste du texte non vérifiable **tant que
  l'adaptateur n'existe pas**, et l'adaptateur n'est pas lotifié. Un produit qui affiche
  des formules qu'il ne vérifie pas respecte-t-il « ne jamais rassurer à tort » ? La mention
  à l'écran suffit-elle ?
- **La falsification** : les déclencheurs (≥ 1.0 + outil du paysage, ou demande d'adoptant)
  sont-ils mesurables et surveillés par qui ? Une falsification que personne ne guette
  n'est pas une falsification.
- **Les options absentes** : pas de KPI du tout (juste la fiche marketplace) ; rejoindre un
  outil existant plutôt qu'un standard ; `productKPIs` limités aux intentions sans
  `calculation` ; attendre le lot 4 (sidecars réels) avant de figer `productStrategy`.
  L'ADR les a-t-il écartées pour de bonnes raisons ou par omission ?
- **Le timing** : la spec Kiro et les maquettes sont déjà validées ; quel biais de sunk cost
  pèse sur cette décision ? Dis-le si c'est le cas.

## Règles du contradicteur

- Chaque affirmation citée : chemin de fichier (et ligne si tu peux). Sépare les **faits**
  (dépôt, spécifications publiées) des **opinions** (tes jugements) — jamais mélangés.
- Aucune politesse, aucun rubber-stamping. « L'ADR tient » n'est acceptable qu'après avoir
  réellement cherché à le faire tomber.
- Attaque la version la plus forte de chaque option rejetée (steelman), pas une paille.
- Si une attaque dépend d'un fait que le dépôt ne prouve pas, marque-le « à vérifier » avec
  la source à consulter — n'invente rien.

## Livrable attendu

1. Un tableau **Constat / Gravité (bloquante, majeure, mineure) / Recommandation** — une
   ligne par attaque, y compris celles qui échouent (avec pourquoi elles échouent).
2. Un verdict : **tenir / amender / renverser** — si amender, la liste minimale de retouches
   à l'ADR-0004 (et à l'ADR-0003 si contagion).
3. La liste des faits à vérifier qui trancheraient tes attaques ouvertes, avec la source de
   chaque vérification.
4. Une section « ce qui a failli me convaincre » : l'attaque la plus proche de réussir, et
   ce qui l'a arrêtée.
