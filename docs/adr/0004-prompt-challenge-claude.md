# Mandat de challenge — l'architecture à trois standards et la couche KPI (à donner à Claude Code)

Dépôt : `dataprodex` — branche : `feat/odps-fiche-produit-kpi`. Mission : **réfuter, pas
valider**. Tu es un architecte data platform senior, mandaté comme contradicteur. Rien de ce
qui suit ne t'est donné pour acquis : chaque rôle, chaque chiffre de maturité, chaque rejet —
tu vérifies tout contre les sources, et tu cherches à faire tomber la décision. Si tu n'y
arrives pas, tu diras précisément pourquoi, et ce qui a failli te convaincre.

## L'objet du challenge — l'architecture acceptée

Le produit repose sur trois standards ouverts articulés, aucun authored par nous :

| Standard | Rôle accepté dans dataprodex | Statut |
|---|---|---|
| **ODCS v3.2.0** | **Le socle** : la seule source de la table, des colonnes, du lineage, de la classification (`example/*.odcs.yaml`) | Publié ; le marché s'y rallie (registre Collibra, datacontract-cli natif, OpenMetadata sur v3.1.0) — **à vérifier par toi** |
| **ODPS v4.1** | **Le sidecar de l'offre** : fiche marketplace jointe au contrat par `product.contract.id` (ADR-0003) ; porte la couche KPI via `productStrategy` (ADR-0004) ; absence = build identique | Publié ; adopté côté marché (Entropy natif, taxonomie reprise par OpenMetadata) — **à vérifier par toi** |
| **Apache Ossie v0.1.1** | **L'adaptateur de lecture** : futur `paths.ossie`, références d'id, jamais de contenu copié, jamais d'authoring (ADR-0004) | Incubating (Apache depuis 2026-07-10, 50+ organisations, Snowflake/Denodo/Kyvos) ; spec 0.1.1 publiée, 0.2.0 en draft, schéma « explicitement sujet à changement » — **à vérifier par toi** |

La lecture acceptée, en une phrase : ODCS dit ce que la table contient, ODPS à quelles
conditions l'offre se prend, Ossie ce que les métriques veulent dire — le publié porte,
l'incubé se lit, le maison n'existe pas.

Cinq points décisionnels à attaquer (détail dans `docs/adr/0004-couche-kpi-odps-ossie.md`,
accepté) :

1. ODPS v4.1 `productStrategy` reste l'unique porteur de la couche KPI : promesses, roll-up
   par `contributesToKPI.id`, fiche marketplace, dashboard métier.
2. **Un catalogue n'est pas un moteur sémantique** : le catalogue n'authorera jamais de
   définition de métrique ; il porte l'intention (cible, direction, statut, timeframe) et
   référence la définition là où elle vit (couche sémantique de l'adoptant).
3. Ossie est un adaptateur de lecture en périphérie : ids sans contenu, pas d'authoring,
   isolation du cœur — le churn de spec s'absorbe dans l'adaptateur.
4. Les rejets : **B allégé** (livrer des modèles Ossie canoniques) rejeté pour erreur
   d'identité — devenir le domicile des définitions, c'est créer le glossaire-miroir dont la
   dérive est le vice cardinal ; **B dur** (Ossie remplace la couche KPI) rejeté pour format
   maison ; **C** (geler jusqu'à Ossie 1.0) rejeté pour timeline externe.
5. Pari asymétrique : si Ossie meurt, on retire l'adaptateur (perte zéro) ; s'il gagne, on
   est premiers sur le pont. Falsification : Ossie publie une spec stable (≥ 1.0) **et** un
   outil du paysage visé l'expose, ou un adoptant le demande.

## Munitions — lis dans cet ordre, tout est dans le dépôt

1. `AGENTS.md` et `PRODUCT.md` — principes fondateurs (fidélité aux contrats, ne jamais
   rassurer à tort, marcher chez l'adoptant, statique 0 €), publics, preuves disponibles.
2. `docs/adr/0004-couche-kpi-odps-ossie.md` — l'objet du challenge, avec ses références.
3. `docs/adr/0003-fiche-produit-odps-marketplace.md` — la décision-mère : sidecar ODPS joint
   au contrat ODCS, garde-fous K001–K007, deux angles morts assumés (`calculation` texte non
   vérifiable, KPI métier sans domicile canonique).
4. `.kiro/specs/odps-fiche-produit-kpi/` — `requirements.md` (Req. 3, 4, 5), `design.md`
   (section « Open decisions » : D1–D4 tranchées), `tasks.md` (lots 0–5).
5. `docs/adr/0003-maquette-v2.html` et `docs/adr/0003-captures/` — les écrans validés au
   rendu réel (32/32 asserts CDP : vitrine 3 boutons, registre par sections d'axe, fiche
   greffée dans Model Info, dashboard métier, Trace steward-only).
6. `schema/odcs-v3.2.0.schema.json` — le standard lu tel quel : champ `context` (RFC-0038),
   `SchemaBaseProperty.classification`, `dataProduct` déprécié, `customProperties[].vendor`
   (RFC-0035). Vérifie ce que le standard porte réellement avant de conclure quoi que ce soit.
7. Le code actuel : `tools/catalog_v2/logic.js` (`GROUPS`, `PROFILES`, `viewsFor`),
   `tools/catalog_v2/app.js` (registre, axes, lineage, vues), `tools/common.py`
   (`DEFAULT_PATHS`, `GROUPS`).

## Attaques attendues — cherche au minimum ces lignes, et d'autres si tu les vois

### A. Fondation — le socle lui-même

> **Décision du propriétaire, 2026-12-07 : ODCS est le socle.** Ce n'est plus un vide à
> explorer mais une décision explicite à éprouver : renverser exige l'évidence qui ferait
> revenir le propriétaire, pas une préférence d'architecte. Conséquence immédiate : lire DCS
> « à la place » d'ODCS est exclu ; le lire « en plus » (capacité adoptant) reste une
> question ouverte.

- **ODCS est-il le bon socle ?** (a) ODPS accepte `product.contract.type: ODCS | DCS` — le
  Data Contract Specification (écosystème datacontract-cli) : faut-il le lire **en plus**
  d'ODCS pour les adoptants qui l'utilisent ? (b) Ossie porte datasets, champs, relations —
  pourrait-il porter le schéma et rendre ODCS superflu ? Vérifie ce que chaque spec porte
  réellement (qualité par colonne, SLA, serveurs, équipe, lineage déclarée, prix contrat,
  classification) avant de conclure — et attaque la prétension qu'Ossie ne remplace pas ODCS
  si elle ne tient pas.
- **Trois fichiers, trop lourds ?** Un adoptant doit-il maintenir deux fichiers par
  produit (contrat + sidecar), trois demain (modèle sémantique) ? Le principe « marcher chez
  un adoptant » survit-il à ce coût ? L'invariant « absence = build identique » suffit-il à
  le rendre acceptable ?
- **« Zéro format maison » — l'interdit lui-même.** Position du dépôt : jamais notre
  standard ; nos extensions passent par le mécanisme prévu (`vendor: dataprodex`, RFC-0035) ;
  le marché valide ODCS. Si tu penses qu'un format maison gagne malgré tout, attaque
  frontalement : dis le coût complet (adoption, maintenance, crédibilité) et pourquoi le
  gain le paie. Autocensure interdite ici aussi.

### B. Couche KPI — ADR-0003 et ADR-0004

- **L'argument d'autorité interne** : « un catalogue n'est pas un moteur sémantique » est une
  affirmation, pas une preuve. Contre-exemples : Atlan et Collibra portent leurs KPI au
  glossaire ; OpenMetadata a une entité metrics. Sont-ils dans le mauvais, et pourquoi leur
  échec ou leur succès ne s'applique pas à nous ?
- **Le pari de standard** : `productStrategy` est-il un coin mort que personne n'implémente ?
  Qui utilise réellement `contributesToKPI` ? Si personne, la couche KPI de dataprodex est un
  format maison déguisé en standard — attaque frontale.
- **L'angle mort assumé** : `calculation` reste du texte non vérifiable tant que
  l'adaptateur n'existe pas, et il n'est pas lotifié. Un produit qui affiche des formules
  qu'il ne vérifie pas respecte-t-il « ne jamais rassurer à tort » ? La mention à l'écran
  suffit-elle ?
- **La falsification non guettée** : les déclencheurs (≥ 1.0 + outil du paysage, ou demande
  d'adoptant) sont-ils mesurables, et surveillés par qui ? Une falsification que personne ne
  guette n'est pas une falsification.
- **Les options absentes** : pas de KPI du tout (fiche marketplace seule) ; rejoindre un
  outil existant plutôt qu'un standard ; `productKPIs` limités aux intentions sans
  `calculation` ; attendre le lot 4 avant de figer `productStrategy`. L'ADR les a-t-il
  écartées pour de bonnes raisons ou par omission ?
- **Le sunk cost** : spec Kiro validée, maquettes vérifiées CDP, décisions D1–D4 prises —
  quel biais pèse sur cette décision ? Dis-le si c'est le cas.

## Règles du contradicteur

- Chaque affirmation : chemin de fichier (et ligne si tu peux). Sépare les **faits** (dépôt,
  spécifications publiées, sources officielles) des **opinions** (tes jugements) — jamais
  mélangés.
- Aucune politesse, aucun rubber-stamping. « L'architecture tient » n'est acceptable
  qu'après avoir réellement cherché à la faire tomber.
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
