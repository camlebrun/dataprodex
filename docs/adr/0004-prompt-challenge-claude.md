# Mandat de challenge — le PORTEUR de la couche KPI, puis le besoin (à donner à Claude Code)

Dépôt : `dataprodex` — branche : `feat/odps-fiche-produit-kpi`. Mission : **trancher par
l'attaque**. Tu es un produit/platform senior, mandaté comme contradicteur. Le propriétaire
n'a **pas** choisi le porteur de la couche KPI : ce mandat est ta saisine, point 1 en tête.
Aucune politesse, aucun rubber-stamping : si une option gagne, elle gagne sur des preuves.

## Le cadre (fixe, non challengeable)

- **ODCS est le socle** (décision du propriétaire, 2026-12-07) — la table, les colonnes, le
  lineage, la classification ; les extensions passent par `customProperties[].vendor`
  (RFC-0035) ; le format maison est interdit.
- **Créer une couche KPI est le point obligatoire de la première phase** : rendre lisible
  « quelle promesse, quels produits y contribuent, à quelles conditions » — registre de
  promesses déclarées, jamais un bilan de performance (aucune mesure, aucune jauge, aucun
  « achieved »).
- Sur le positionnement « data platform self-serve / data catalogue » : on doit avoir des
  **éléments concrets**, mais rien n'est encore gravé — ta mission inclut de dire lesquels
  il faut réunir et lesquels sont encore introuvables.

## POINT 1 — le porteur : ODPS 4.1, Ossie, les deux, ou autre ?

C'est **la première question**, avant toute autre. L'ADR-0004
(`docs/adr/0004-couche-kpi-odps-ossie.md`, **Proposé**, pas accepté) argumente l'option
« ODPS porteur + Ossie adaptateur de lecture ». Attaque-la à armes égales avec ses
concurrentes — aucune n'a de préséance :

| Option | À attaquer avec |
|---|---|
| **ODPS 4.1 porteur** (`productStrategy` : `contributesToKPI`, `productKPIs`, objectifs, statut) | Est-ce un coin mort que personne n'implémente ? Qui, dans le paysage, expose réellement `contributesToKPI` ? Si personne : la couche KPI serait un format maison déguisé en standard. Vérifie aussi : le roll-up par `contributesToKPI.id` a-t-il un équivalent ailleurs ? |
| **Ossie porteur** (modèle sémantique : métriques au calcul explicite, dimensions, joins) | Vérifie ce que la spec porte **réellement** (qualité par colonne, SLA, serveurs, équipe, lineage déclarée, prix, promesse/produit). Ossie a-t-il seulement une notion de « produit » ou de « contribue à » ? À 0.1.1 avec schéma « sujet à changement », quel est le coût réel d'un cœur couplé — et de celui d'un adaptateur isolé ? |
| **Les deux, chacun son rôle** (ODPS = l'offre et la promesse ; Ossie = la définition des métriques) | Qui du coup maintient quoi : deux fichiers par produit, trois demain ? Le principe « marcher chez l'adoptant » survit-il ? La jointure par id suffit-elle à éviter le glossaire-miroir ? |
| **Autre** (à toi de les trouver : pas de KPI déclarée du tout — juste la fiche produit ; attendre le premier retour adoptant avant de figer ; DCS l'écosystème datacontract-cli…) | L'ADR-0003 et l'ADR-0004 les ont-ils écartées pour de bonnes raisons ou par omission ? |

Pour chaque option : ce qu'elle perd, ce qu'elle gagne, ce qui la tue. Le tableau de
l'ADR-0004 (« ce que chaque spécification porte ») est un point de départ, **pas une
preuve** : vérifie chaque case contre les specs et le dépôt (le schéma ODCS local est dans
`schema/odcs-v3.2.0.schema.json`). Attaque aussi l'argument-mère de l'ADR-0004 — « un
catalogue n'est pas un moteur sémantique » — c'est une affirmation, pas une preuve :
Atlan et Collibra portent leurs KPI au glossaire, OpenMetadata a une entité metrics ;
sont-ils dans le mauvais, et pourquoi leur choix ne s'applique pas à nous ?

## POINT 2 — le besoin

La couche KPI est obligatoire, mais son besoin doit être éprouvé, pas décrété :

- Le persona P3 (décideur métier) est documenté dans `PRODUCT.md`, mais `Evidence on Hand`
  est explicite : aucun adoptant, aucun témoignage, aucune mesure d'usage ; les « juges »
  des specs sont des agents simulés. Le besoin est-il réel, transmissible du marché
  (DataGalaxy, Atlan, Collibra vendent ça — à d'autres acheteurs), ou spéculatif ?
- **Redevabilité ou théâtre déclaratif** : des promesses non vérifiées (`calculation`
  texte, contribution déclarée, aucun contrôle), est-ce que ça informe le décideur ou
  fabrique une impression de gouvernance contraire à « ne jamais rassurer à tort » ?
- Quels **éléments** faut-il réunir pour le positionnement « data platform self-serve /
  data catalogue », et lesquels manquent aujourd'hui ?

## POINT 3 — la version minimale du point obligatoire

Sachant que la couche KPI se construit, attaque la scope des lots 1–5 (`.kiro/specs/`
`tasks.md`) ligne par ligne : axe `?group=kpi` du registre et de l'arbre, section
`productStrategy` de la fiche, tableau de bord métier, troisième profil `business`,
roll-up multi-contributeurs, vitrine à trois boutons. Pour le besoin tel que prouvé au
point 2 : quel sous-ensemble est **noyau dur**, quel est **reportable** ? Que coupes-tu ?

## Munitions — lis dans cet ordre

1. `AGENTS.md` et `PRODUCT.md` — principes fondateurs, « Evidence on Hand », publics.
2. `docs/adr/0004-couche-kpi-odps-ossie.md` — **Proposé** : la proposition à attaquer en
   premier, avec son tableau comparatif et ses références.
3. `docs/adr/0003-fiche-produit-odps-marketplace.md` — la décision-mère (sidecar ODPS,
   garde-fous K001–K007, deux angles morts assumés).
4. `.kiro/specs/odps-fiche-produit-kpi/` — `requirements.md`, `design.md` (« Open
   decisions » D1–D4), `tasks.md` (lots 0–5).
5. `docs/adr/0003-maquette-v2.html` + `docs/adr/0003-captures/` + `docs/adr/0003-personas.md`
   — les écrans et personas déjà validés.
6. `schema/odcs-v3.2.0.schema.json` — le standard ODCS lu tel quel ; et le code :
   `tools/catalog_v2/logic.js`, `app.js`, le corpus `example/`.

## Règles du contradicteur

- Chaque affirmation : chemin de fichier (et ligne si tu peux). Sépare les **faits**
  (dépôt, specs publiées, sources officielles) des **opinions** (tes jugements) — jamais
  mélangés.
- Steelman chaque option avant de la critiquer ; aucune paille.
- Si une attaque dépend d'un fait que le dépôt ne prouve pas, marque-le « à vérifier » avec
  la source à consulter — n'invente rien.
- Le cadre (socle ODCS, point obligatoire) n'est pas re-discuté — sauf si ton attaque du
  point 1 rend une pièce du cadre absurde : dis-le alors comme attaque explicite.

## Livrable attendu

1. **Un verdict sur le porteur** : ODPS 4.1, Ossie, les deux, ou autre — avec, pour chaque
   option écartée, ce qui l'a tuée ; et pour l'option retenue, ce qui la fragilise encore.
2. **Un verdict sur le besoin** : prouvé / prouvable à bas coût / spéculatif — et la liste
   des éléments à réunir pour le positionnement, avec ceux qui manquent.
3. Un tableau **Constat / Gravité (bloquante, majeure, mineure) / Recommandation** — une
   ligne par attaque, y compris celles qui échouent (avec pourquoi elles échouent).
4. La **version minimale** de la couche KPI que ton verdict justifie : ce qu'on garde et
   ce qu'on reporte dans les lots 1–5.
5. Les preuves à collecter, classées par coût croissant, qui trancheraient tes points
   ouverts (et qui les collecte, où).
6. Une section « ce qui a failli me convaincre » : l'attaque la plus proche de réussir,
   et ce qui l'a arrêtée.
