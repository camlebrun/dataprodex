# Mandat de challenge — le BESOIN de la couche KPI (à donner à Claude Code)

Dépôt : `dataprodex` — branche : `feat/odps-fiche-produit-kpi`. Mission : **challenger le
besoin, pas refaire l'architecture**. Tu es un produit/platform senior, mandaté comme
contradicteur. Le propriétaire a posé le cadre et il n'est pas challengeable ici :

- **ODCS est le socle** (décision du propriétaire, 2026-12-07) ;
- **ODPS v4.1 porte la couche KPI** (ADR-0004 accepté) ; Ossie = adaptateur de lecture futur ;
  format maison interdit ;
- **Créer une couche KPI est le point obligatoire de la première phase.**

Ce cadre posé, ton travail est d'attaquer **le besoin que cette couche prétend servir** —
parce qu'un point obligatoire construit sur un besoin mal prouvé donne un produit riche que
personne n'ouvre. Si le besoin est réel, dis quelle version minimale il justifie ; s'il est
spéculatif, dis-le frontalement et propose le moyen le moins cher de le prouver ou de le tuer.
Aucune politesse, aucun rubber-stamping.

## Le besoin tel que le dépôt le déclare

D'après `PRODUCT.md`, `docs/adr/0003-fiche-produit-odps-marketplace.md` (§ 3, philosophie
produit) et la spec `.kiro/specs/odps-fiche-produit-kpi/requirements.md` (Req. 3, 4, 5) :

- le décideur métier doit lire « quelle promesse, quels produits y contribuent, à quelles
  conditions » — la couche KPI rend **la redevabilité lisible** ;
- c'est un **registre de promesses déclarées, jamais un bilan de performance** (aucune mesure,
  aucune jauge, aucun « achieved ») ;
- livré en trois surfaces : axe `?group=kpi` du registre, section `productStrategy` de la
  fiche produit, tableau de bord `?view=home&as=business`.

## Munitions — lis dans cet ordre, tout est dans le dépôt

1. `AGENTS.md` et `PRODUCT.md` — principes fondateurs, **surtout « Evidence on Hand »** :
   aucun adoptant, aucun témoignage, aucune mesure d'usage ; les « juges » des specs sont des
   agents simulés, pas des utilisateurs.
2. `docs/adr/0004-couche-kpi-odps-ossie.md` (accepté) et
   `docs/adr/0004-prompt-challenge-claude.md` se lit comme trace des décisions déjà
   challengées (socle, porteur, Ossie) — contexte fixe pour toi.
3. `docs/adr/0003-fiche-produit-odps-marketplace.md` — la décision-mère, sa philosophie
   (« la marketplace déclare, elle ne facture pas »), les lots 0–5 et leur coût.
4. `.kiro/specs/odps-fiche-produit-kpi/` — `requirements.md`, `design.md` (« Open decisions »
   D1–D4), `tasks.md`.
5. `docs/adr/0003-maquette-v2.html` + `docs/adr/0003-captures/` — les écrans déjà validés au
   rendu réel : ce qui est construit et démontrable aujourd'hui.
6. `docs/adr/0003-personas.md` — les personas P1–P6, dont P3 (décideur métier) et P4
   (adoptant) : les seuls « utilisateurs » dont on dispose.
7. Le code : `tools/catalog_v2/logic.js`, `app.js`, et le corpus `example/` — la matière
   réelle d'un adoptant.

## Attaques attendues — cherche au minimum ces lignes, et d'autres si tu les vois

- **Le besoin est-il prouvé ou spéculatif ?** Le persona P3 est documenté dans `PRODUCT.md`,
  mais aucun utilisateur réel n'a jamais rien demandé (`Evidence on Hand` est explicite).
  Le besoin vient-il de quelque part d'autre que de la conviction de l'équipe ? Quelle est
  la falsification la moins chère : une question dans la démo publique, une issue ouverte,
  un échange avec une équipe data cible ?
- **Le besoin du marché s'applique-t-il à notre audience ?** Les marketplaces et KPI se
  vendent (DataGalaxy, Atlan, Collibra) — à des acheteurs d'outils payants. L'audience de
  dataprodex, ce sont des équipes data qui ont des contrats et pas de budget plateforme :
  leur demande-t-on jamais une couche KPI, ou leur demande-t-on un catalogue lisible ?
  Le besoin KPI est-il un besoin du *lecteur* ou un besoin du *vendeur d'outil* ?
- **Le point obligatoire justifie-t-il l'étendue des lots 1–5 ?** Attaque la scope, ligne par
  ligne : axe `?group=kpi` du registre et de l'arbre ; section `productStrategy` de la fiche ;
  tableau de bord métier avec les questions de flux ; troisième profil `business` ; roll-up
  multi-contributeurs ; vitrine à trois boutons. Pour le besoin tel que déclaré, quel
  sous-ensemble est **noyau dur** et quel sous-ensemble est **enrichissement reportable** ?
  Si tu ne devais garder que ce qui sert le besoin, que coupes-tu ?
- **Redevabilité ou théâtre déclaratif ?** La couche KPI affiche des promesses non vérifiées
  (`calculation` texte, contribution déclarée, aucun contrôle). Est-ce que ça informe
  réellement le décideur, ou est-ce que ça fabrique une impression de gouvernance — un
  « greenwashing déclaratif » — contraire au principe « ne jamais rassurer à tort » ? La
  mention à l'écran suffit-elle ? Le steward doit-il auditer les stratégies manquantes ?
- **Le coût du besoin** : lots 1–5 = un validateur ODPS (K001–K007), des sidecars par
  produit, trois surfaces UI, un troisième profil, une vitrine refaite. Que prouve-t-on en
  le construisant entier plutôt qu'en livrant le noyau et en mesurant si quelqu'un l'ouvre ?
- **Les options absentes** : fake door sur la démo (l'écran existe mais vide, on compte les
  clics — non, le site est statique sans tracking : alors quoi ?) ; fiche produit seule
  (section stratégie, sans axe ni dashboard) ; attente du premier retour adoptant avant le
  roll-up. L'ADR et la spec les ont-ils écartées pour de bonnes raisons ou par omission ?

## Règles du contradicteur

- Chaque affirmation : chemin de fichier (et ligne si tu peux). Sépare les **faits** (dépôt,
  sources publiques) des **opinions** (tes jugements) — jamais mélangés.
- Le cadre (socle ODCS, porteur ODPS, Ossie lecture, point obligatoire) n'est pas re-discuté :
  attaquer le besoin et l'étendue, pas les décisions déjà tranchées — sauf si le besoin
  lui-même rend une décision absurde : alors dis-le comme attaque explicite avec l'évidence.
- Steelman la version la plus forte de chaque ligne défendue par le dépôt avant de la
  critiquer. Si une attaque dépend d'un fait que le dépôt ne prouve pas, marque-le « à
  vérifier » avec la source — n'invente rien.

## Livrable attendu

1. Un tableau **Constat / Gravité (bloquante, majeure, mineure) / Recommandation** — une
   ligne par attaque, y compris celles qui échouent (avec pourquoi elles échouent).
2. Un verdict sur le besoin : **prouvé / prouvable à bas coût / spéculatif** — et, dans tous
   les cas, **la version minimale de la couche KPI** que le besoin justifie : la liste exacte
   de ce qu'on garde et de ce qu'on reporte dans les lots 1–5, sachant que le point
   « couche KPI » reste obligatoire.
3. La liste des preuves à collecter, classées par coût croissant, qui trancheraient le besoin
   (et qui les collecte, où).
4. Une section « ce qui a failli me convaincre » : l'attaque la plus proche de réussir, et
   ce qui l'a arrêtée.
