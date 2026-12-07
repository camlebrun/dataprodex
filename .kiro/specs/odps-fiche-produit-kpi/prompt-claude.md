# Passation — implémentation de la couche KPI (à donner à Claude Code)

Dépôt : `dataprodex` — branche : `feat/odps-fiche-produit-kpi` (déjà checkée).
Mission : implémenter la feature `odps-fiche-produit-kpi` — fiche produit ODPS marketplace +
couche KPI + trois profils — en suivant les lots 0 à 5 de `.kiro/specs/odps-fiche-produit-kpi/tasks.md`.

## Lis avant d'agir, dans cet ordre

1. `AGENTS.md` — principes fondateurs, marque, tableau des demandes à refuser, discipline de
   vérification. Il s'applique à tout ce que tu fais ici.
2. `PRODUCT.md` — publics, but, contraintes, preuves disponibles.
3. `docs/adr/0003-fiche-produit-odps-marketplace.md` — la décision d'architecture : deux
   fichiers, deux rôles, une jointure (ODCS = la table, ODPS = l'offre), garde-fous K001–K007.
4. `docs/adr/0004-couche-kpi-odps-ossie.md` — **accepté, cadre non négociable** : ODPS porte
   la couche KPI ; le catalogue n'authorera jamais de définition de métrique ; Apache Ossie
   est un adaptateur de lecture futur, **rien d'Ossie à implémenter dans cette feature**.
5. `.kiro/specs/odps-fiche-produit-kpi/` — `requirements.md`, `design.md` (y compris la
   section « Open decisions — tranchées le 2026-12-07 » : D1 fiche greffée dans Model Info,
   D2 lineage axe kpi = traitement flow, D3 section « No strategy declared », D4 lien accès
   dans le dashboard métier), `tasks.md` (lots 0–5, annotations de lot 3 déjà portées).
6. `docs/adr/0003-maquette-v2.html` — la maquette validée au rendu réel : le shell (onglets
   conservés), le registre à sections par axe, la fiche greffée dans Model Info, le dashboard
   métier, la garde Trace. Référence visuelle, pas code à copier.
7. `.vibe/skills/catalog-craft/verify-rendu.md` — la recette de vérification au rendu réel.

## État exact au démarrage (arbre de travail propre par ailleurs)

- Lot 0.2 **fait et committé** (réf. `716e462`) : `contracts/` déplacé en `example/`,
  `dataprodex.config.yaml` porte `paths.contracts: example`, `contracts-index.yaml`
  régénéré avec les chemins `example/`, `make check` vert sur cet état.
- Reste du lot 0.3 : migrer `docs/use-cases/*.md` dans le bloc racine `context` (RFC-0038,
  `instructions`) des 5 contrats customer (`audiences`, `acquisition_monthly`, `comex_monthly`,
  `kpis_monthly`, `ventes_france_monthly`) ; adapter `_use_case` dans
  `tools/build_catalog_v2.py:88-97,317` pour lire `context` depuis le contrat (même découpe
  « ## », même filtre `FROM_CONTRACT`, même markdown→HTML) ; supprimer `docs/use-cases/` ;
  `make check` + `make test` verts.
- Déjà committés (réfs. `8d0b063` et `716e462`) : maquettes v1/v2, personas
  `docs/adr/0003-personas.md`, captures et scripts CDP dans `docs/adr/0003-captures/`,
  décisions D1–D4 dans la spec, ADR-0004 accepté, ce prompt.

## Ce que tu implémentes (lots 1–4), en rappel des décisions déjà prises

- **Lot 1** : copie locale du schéma officiel ODPS v4.1 dans `schema/odps.json` (aucun appel
  réseau au build) ; `tools/validate_odps.py` (K001–K007, bloquants sauf K004 avertissement
  nominatif) ; câblage dans `make check`/`make ci` ; pytest des scénarios K001–K007 et du
  test « absence de `paths.odps` = build identique octet pour octet ».
- **Lot 2** : sections `products`/`kpis` dans `build_index.py` puis sérialisées dans
  `catalog.json`/`catalog.js` ; la mention « Declared in the contracts and the ODPS product
  file — not measured » rendue sur la fiche ; `make golden` vert.
- **Lot 3** : `logic.js` (`GROUPS` gagne `kpi`, `PROFILES` gagne `business`, `resolveGroup`/
  `toUrl` étendus) ; registre + arbre en `?group=kpi` (roll-up par `contributesToKPI.id`,
  **sections — jamais de colonne d'axe — les 6 colonnes du registre restent**, groupe
  « No strategy declared », note « un seul axe à la fois ») ; lineage en axe kpi = sous-graphe
  des contributeurs + fermeture amont, par profondeur (précédent flow, `app.js:527`) ; fiche
  produit **greffée dans Model Info** (panneaux ODPS au-dessus des colonnes existantes :
  identité, dataHolder, license, terms, plans de pricing + prix contrat étiqueté
  « Contract-level », dataAccess/gateways, contexte du contrat en HTML, section
  `productStrategy` avec `calculation` et `relatedKPIs` informatives) ; vitrine à trois
  boutons à égalité (Analyst / Data steward / Business) ; dashboard métier
  `?view=home&as=business` (questions de `docs/flows.yaml` → KPI déclarées qui y répondent,
  **avec lien vers la section Data access de la fiche**, décision D4) ; Trace reste
  steward-only (404 sinon) ; la couche KPI n'est jamais gated par profil.
- **Lot 4** : sidecars `docs/odps/*.odps.yaml` valides pour les produits customer — un par
  produit avec `contract.id` = id du contrat ; le roll-up doit être **démontré** : deux
  produits (p.ex. `comex_monthly` et `ventes_france_monthly`) partagent le même
  `contributesToKPI.id` (p.ex. `bizkpi-revenue-growth`) ; un produit reste sans sidecar
  (`kpis_monthly`) pour l'état « No strategy declared ». Données fictives cohérentes avec la
  maquette v2 ; deux niveaux de prix d'unités distinctes (K007 lisible sans explication).

## Interdits et invariants (le tableau d'AGENTS.md s'applique, rappels de la spec)

- Aucune mesure runtime, aucune jauge, aucun « KPI achieved », aucun vert/rouge calculé : le
  statut est un texte déclaré.
- Absence de `paths.odps` → build identique octet pour octet, rien de la fiche ni de l'axe kpi
  dans l'UI.
- Un seul axe de lecture à la fois (ADR-0001) : jamais `kpi` + sections/colonnes de couches.
- Tout texte issu d'un contrat ou sidecar passe par `esc()` ; seuls `data.business` et
  `context[].html` sont du HTML.
- Interface en anglais ; contenu des contrats dans sa langue (français, `lang="fr"` par bloc).
- Marque : un seul accent, IBM Plex Sans/Mono, style plat, aucun emoji, WCAG 2.2 AA.
- URLs partageables : `?view=`, `?model=`, `?group=kpi`, `?as=business` survivent au rechargement.
- **Rien d'Ossie** dans cette feature (ADR-0004 : l'adaptateur est un lot futur, non décidé).

## « Fait » veut dire prouvé

- `make ci` vert complet (check + test + golden), pytest couvrant K001–K007 et l'absence.
- `node --check` + `test_logic.mjs` verts sur les nouveaux chemins.
- **Rendu réel obligatoire** (`.vibe/skills/catalog-craft/verify-rendu.md`) : Chrome headless
  piloté par CDP, vrais clics (hit-test), états calculés (opacités, `aria-pressed`,
  transitions d'axes), vitrine à 3 boutons, fiche, axe kpi, dashboard business, `?as=steward`,
  390 px, clavier = souris. Captures dans `docs/adr/0003-captures/` avec préfixe `impl-`.
- Ne jamais écrire « vérifié » sans l'exécution correspondante dans ta trajectoire.
- À la fin : `docs/adr/0003` passe de « Proposé » à « Accepté » seulement si les lots 1–5 sont
  verts (tâche 6.2). Les guides produit (EN) et le guide d'utilisation (FR) restent à mettre à
  jour (tâche 6.1) — fais-le dans le même mouvement.

## Ce que tu ne décides pas seul

Tout ce qui contredit un principe d'`AGENTS.md`, un ADR accepté (0001–0004) ou une décision
tranchée D1–D4 : tu t'arrêtes, tu nommes le principe touché, tu proposes l'alternative
conforme. Les écrans neufs suivent les patterns existants du catalogue (`tools/catalog_v2/`),
pas d'invention non documentée dans `catalog-craft`.
