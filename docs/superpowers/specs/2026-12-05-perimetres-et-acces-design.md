# Périmètres et accès — cloisonnement au build, identité déléguée

- **Statut** : proposition, version 2.1. Rien n'est codé.
- **Date** : 2026-12-05 (v1), 2026-12-05 (v2 : constats des trois juges intégrés),
  2026-12-05 (v2.1 : conditions des trois signatures intégrées, §13)
- **Portée** : `dataprodex.config.yaml`, `docs/perimeters.yaml` (nouveau), `tools/build_catalog_v2.py`,
  `tools/build_corpus.py`, `tools/build_perimeters.py` (nouveau), `tools/build_access.py` (nouveau),
  `tools/check_golden.py`, `Makefile`, `tests/`, `tools/catalog_v2/` (copie d'écran, garde-fou 404),
  `infra/access/` (nouveau), `wrangler.jsonc`, `PRODUCT.md`, `AGENTS.md`, `docs/product/`.

## 1. La demande, le principe touché, la réponse

Demandé : une authentification par droits, avec un rôle admin et un rôle finance qui ne voit
que son périmètre.

**Contradiction assumée** : `PRODUCT.md` (« Pas de backend, pas d'authentification »), le
principe 5 d'`AGENTS.md` et son tableau des demandes à refuser. La spec profils de 2026-11-28
avait déjà écarté « comptes avec droits » (motif : « authentification et serveur »).

**Résolution** : le cloisonnement se fait au **build**, l'identité se délègue à un **proxy
d'identité**. Google Workspace ou Microsoft Entra ID répondent « qui es-tu » ; le nom d'hôte
répond « quel périmètre » ; `dataprodex` ne fait ni l'un ni l'autre.

| Question | Où elle se règle | Qui la règle | Code dans dataprodex |
|---|---|---|---|
| Qui es-tu ? | devant le site | Google Workspace / Microsoft Entra ID via un proxy OIDC | aucun |
| Quel périmètre ? | au build | `docs/perimeters.yaml`, un site par périmètre | build statique |
| Quelle vue ? | dans l'app | profil existant (`analyst` / `steward`) | déjà là |
| Qui entre ? | dans le proxy | `infra/access/access.yaml` | fichier de config, aucun déploiement |

Ce que cela donne concrètement : `finance.catalogue.exemple.fr` **ne contient pas** les contrats
marketing. Ce n'est pas un masquage, c'est une absence de fichier.

Ce que l'on ne fait pas : un compte dans dataprodex, une session, un mot de passe, un backend.

**Amendement proposé du principe 5** (formulation exacte, à valider par le mainteneur) :
« pas d'authentification *applicative* ; l'identité est déléguée à l'hébergeur, sur demande de
l'adoptant ». Le produit reste sans backend, sans session, sans compte ; un déploiement privé
peut se trouver derrière un proxy d'identité qui ne lui appartient pas.

## 2. Vocabulaire — quatre notions à ne jamais confondre

| Notion | Sens | Décidé par | Protège ? |
|---|---|---|---|
| **Identité** | qui parle : `camille@exemple.fr`, groupe `finance` | l'IdP de l'organisation | oui, hors du produit |
| **Périmètre** | quels contrats existent dans le site servi | `docs/perimeters.yaml`, au build | **oui**, c'est le cloisonnement |
| **Profil de vue** | quelle interface : accueil analyste, liste de revue steward, Trace | le build, ou `?as=` | **non** (`PRODUCT.md`) |
| **Marquage** | étiquette sur une colonne (`comex_only`, `ec_c3`) | les contrats | **non**, informatif |

Le concept s'appelle **périmètre**, pas « audience » : `audiences` est déjà un flux métier CRM
(`docs/flows.yaml`, propriétaire `team-crm`).

## 3. Options comparées

| Option | Cloisonnement réel | Backend | Coût | Effort | Verdict |
|---|---|---|---|---|---|
| **A — Un site statique par périmètre, accès par groupe IdP** | oui : absence de fichiers | non | 0 € jusqu'à 50 lecteurs, puis par lecteur | M | **Retenue** |
| B — Authentification applicative (sessions, rôles, révocation) | oui | **oui** | hébergement + maintenance + surface d'attaque | L | Rejetée : principe 5, et le backend ne ferait que filtrer des données déjà statiques |
| C — Basic auth par site | partiel | non | 0 € | S | **POC uniquement** : pas d'identité nominative, pas de révocation, pas d'audit. Le dépôt le fait déjà pour la démo IA (`tools/catalog_v2/ai/ask.js:258`) |
| D — Un site pour tous, masquage client par rôle | **non**, `catalog.json` contient tout | non | 0 € | S | Rejetée : contraire au principe 2 |
| E — Corpus unique derrière le réseau privé | oui, par le réseau | non | 0 € | S | Complément : A avec un seul périmètre |

## 4. Topologie de publication — un dossier par périmètre, une topologie réglable

**Le build émet un dossier statique par périmètre (`dist/sites/<id>/`) et un manifeste
(`dist/sites/manifest.json`). C'est tout ce que dataprodex sait faire, et c'est agnostique : un
dossier de fichiers statiques se sert partout. La façon de le découper en hôtes ou en chemins
appartient à la configuration, pas au produit.**

Le manifeste décrit ce que le déploiement doit savoir, par périmètre : `id`, `label`, `note`,
groupe attendu (lu dans `infra/access/access.yaml`), dossier, taille, hash du catalogue. Les
adaptateurs de publication le consomment. L'adaptateur Cloudflare (wrangler) est fourni pour la
démo ; tout autre hébergeur écrit le sien en ~30 lignes (rsync, rclone, SDK S3…). Le produit ne
dépend d'aucun SDK d'hébergeur — `wrangler` reste la config de la démo, pas du cœur.

Deux topologies, réglées dans `infra/access/access.yaml` :

| | `topology: host` (défaut) | `topology: path` |
|---|---|---|
| Découpage | un nom d'hôte par périmètre (`finance.catalogue.exemple.fr`) | un chemin par périmètre (`catalogue.exemple.fr/finance/`) |
| Quand | N petit (≤ ~10) : tout l'hôte = une seule audience, modèle de menace minimal | N grand : **un** projet, **un** domaine, **une** zone DNS, **un** déploiement |
| Garde-fou 404 | inchangé (égalité exacte à la racine, `functions/[[path]].js:6`) | **préfixe-aware** : `ASSETS` recalculé depuis la base du chemin (lot 0), sinon 404 partout |
| Risque propre | N projets, N hôtes, N applications proxy, N déploiements séquentiels | canonicalisation des chemins (casse, `/finance` sans slash, `//`, `%2f`) : recette §9.3 étendue |

Pourquoi le défaut reste `host` : c'est le mode dont le modèle de menace est le plus simple —
tout l'hôte ne parle qu'à une audience, aucun piège de chemin à tester. `path` est opt-in, et
son adoption est **conditionnée à la recette §9.3 étendue aux pièges de canonicalisation** : on
ne le choisit pas sur une hypothèse de sémantique de matching, on le choisit sur des tests
passés.

Invariants communs aux deux topologies :

1. La racine publiée d'un périmètre est son bundle, jamais `dist/` (A008 garde le sens inverse).
2. Rien de partagé servi entre périmètres : chaque dossier porte ses propres assets, la racine
   du site (en `path`) est refusée ou une page d'aiguillage sans donnée.
3. L'absence de projet — ou de dossier — vaut l'absence de fichiers. C'est le seul mode d'échec
   qui ferme au lieu d'ouvrir.
4. Un test refuse qu'un `dist/sites/<id>/` contienne autre chose que la liste des fichiers attendus.

| Cible | Résultat |
|---|---|
| `make catalog` | inchangé : `dist/catalog-v2/`, corpus complet, public (démo) |
| `make perimeters` | `dist/sites/<id>/` par périmètre déclaré + `dist/sites/manifest.json` |
| `make perimeter ID=finance` | `dist/sites/finance/` seul |
| `make publish-perimeter ID=finance` | déploie via l'adaptateur configuré (`provider`) |
| `make publish` | inchangé pour la démo (`demo: true`) ; **refuse** le catalogue complet d'un déploiement réel (`demo: false`) sauf confirmation explicite (A008) |

La configuration d'hébergement d'un périmètre est générée **hors de la racine publiée**
(`dist/sites/wrangler-<id>.jsonc`, reprise au moment du déploiement) : un site ne sert que
l'attendu.

## 5. Modèle déclaré — `docs/perimeters.yaml`

Créé et validé par le code, comme les autres fichiers de configuration
(`make configs`, `build_flows.py --init`, `build_markings.py --init`) : `make perimeters-init`
écrit un squelette, `--reset` le régénère. Aucun fichier de sécurité écrit à la main sans
modèle.

```yaml
# docs/perimeters.yaml — un périmètre = un site statique, servi derrière une identité.
# Ce fichier décide de ce qui EXISTE dans les fichiers. Il ne filtre rien à l'exécution.

default: all          # périmètre des contrats non déclarés (obligatoire) : le filet, pas le verrou

perimeters:
  - id: all           # le "admin" : tout voir, rien écrire
    label: Everything
    profile: analyst  # both | analyst | steward — "steward" ouvre la vue Trace
    include: closure
    contracts: ["*"]
    note: "Every contract of this catalogue."

  - id: finance
    label: Finance
    profile: analyst
    include: strict   # strict (défaut) | closure
    contracts:
      - team: team-finance      # core__targets, raw__targets__finance
      - id: kpis_monthly        # team-sales, désigné explicitement
      - id: comex_monthly       # team-sales, désigné explicitement
    note: "Budgets, revenue and margin."

  - id: marketing
    label: Marketing
    profile: analyst
    include: strict
    contracts:
      - flow: acquisition
      - flow: audiences
      - team: team-marketing
    note: "Campaigns, audiences and acquisition cost."
```

Sélecteurs admis dans `contracts` (ET dans une entrée, OU entre entrées) :

| Clé | Sens | Source |
|---|---|---|
| `id` | un id de contrat | données servies |
| `team` | `team.name` du contrat (`team-finance`) | données servies — **absent de `contracts-index.yaml`** |
| `layer` | un id de couche | données servies |
| `flow` | un flux métier déclaré | données servies |
| `"*"` | tout le corpus, réservé à `all` | — |

Les sélecteurs sont évalués sur les données construites (`data.tables[].team`), **pas** sur
`contracts-index.yaml`, qui ne porte ni `team` ni `flow` (`tools/build_index.py:82`). C'est une
ligne de code, pas une extension de l'index : `L023` et le golden restent intacts.

Règles au build :

| Code | Règle | Portée |
|---|---|---|
| A001 | sélecteur inconnu, ou contrat / équipe / couche / flux inexistant : échec, avec les valeurs admises | bloquante |
| A002 | périmètre sans contrat : échec | bloquante |
| A003 | contrat dans aucun périmètre : **avertissement nominatif** (« servi au seul périmètre `default` ») | avertissement |
| A004 | id dupliqué, ou id hors `[a-z0-9-]` : échec | bloquante |
| A005 | `include`, `profile` hors énumération : échec | bloquante |
| A006 | périmètre sans application dans `infra/access/access.yaml`, et application sans périmètre : échec (seulement si `provider: cloudflare-access`, §9.1) | bloquante |
| A007 | build de périmètre avec `demo: true` : échec | bloquante |
| A008 | `make publish` du catalogue complet avec `demo: false` : refus, sauf confirmation explicite | bloquante |

Pourquoi A003 est un avertissement et non un échec : un nouveau contrat ne doit pas mettre la
CI d'une organisation en otage de `perimeters.yaml` (et d'`access.yaml` via A006) à chaque
ajout. `default` est le filet ; A003 rend visible qu'un contrat n'a que l'audience « tout
voir », au lieu de le laisser disparaître du périmètre de son équipe. Les garde-fous bloquants
sont A006, A007 et A008 — ceux qui, en cas d'oubli, **ouvrent** au lieu de fermer. A008 est le
miroir d'A007 : aujourd'hui, un adoptant avec de vrais contrats qui suit le README
(`make publish … deploys to Cloudflare Pages`) publie l'intégralité de son corpus publiquement,
sur `*.pages.dev` de surcroît.

## 6. Ce que le build produit

`build_catalog_v2.py` gagne `--perimeter <id>` et `--perimeters`, réutilisant
`filter_index` (`tools/build_corpus.py:45`), `filter_data` (`:53`) et `_closure` (`:28`).

### Contenu d'un site de périmètre

| Fichier | Note |
|---|---|
| `index.html`, `app.js`, `app.css`, `logic.js`, `search.js`, `brand.html`, `favicon.svg`, `fonts/` | identiques partout (même produit, même marque) |
| `catalog.js`, `catalog.json` | réduits au périmètre |
| `contracts-index.yaml` | réduit au périmètre, **sans la clé `path:`** : le chemin d'un contrat dans le dépôt n'a rien à faire sur un site servi |
| `404.html`, `functions/[[path]].js` | garde-fou, à la racine de ce site |
| `dataprodex.html` | **absent par défaut** (mono-fichier sur demande, `--single`) |
| `functions/api/ask.js` | **absent** : la vue IA est une seconde vue non filtrée du corpus (`ai/ask.js:293` lit `/catalog.json` à la racine) |

Retirés de la charge utile d'un périmètre, parce qu'ils décrivent l'organisation entière :
`config.counts` (total par couche et par système source), `config.systems` (noms des systèmes),
`config.paths` (chemins du dépôt). Vérifié présents aujourd'hui dans `dist/catalog-v2/catalog.json` ;
aucun champ du front ne les lit.

Poids mesurés sur le bundle actuel : 31 fichiers, 1,85 Mo, dont 811 Ko de mono-fichier, 252 Ko
de `catalog.json` et 252 Ko de `catalog.js` (même charge utile deux fois), 300 Ko de polices,
151 Ko de code. Un site de périmètre sans mono-fichier : ≈ 1,05 Mo. Projection : 8 périmètres
≈ 8,5 Mo, 60 ≈ 64 Mo (projection, non mesurée). `catalog.json` reste pour les tests et le
mono-fichier ; à supprimer du site si le poids devient un sujet.

### `include: strict` (défaut) — cloison dur

Seuls les contrats déclarés entrent. Un contrat amont exclu devient un **nœud de périmètre** :
id, couche, rien d'autre. Pas de description, pas de colonnes, pas de tests qualité, pas de
requête de départ, pas de propriétaire.

**Au niveau colonne**, la provenance ne doit pas s'évaporer, et ce dans toutes les vues, pas
seulement celle du steward :

- **vue Lineage** : une arête est dessinée vers le nœud de périmètre — jamais un blanc ;
- **fiche de colonne** : une mention « Outside your perimeter — `{id}` » — jamais un silence ;
- **trace** (réservée au steward, `functions/[[path]].js:26`) : un pas « Outside your
  perimeter », jamais le message actuel « no upstream column » (`app.js:737`).

Cela demande de **garder** les arêtes dont la cible est dans le périmètre et la source hors
périmètre — `filter_data` les jette aujourd'hui (`build_corpus.py:62-63`). L'arête conservée ne
porte que `{outside: <id>, target, targetCol}` : **jamais le nom de la colonne source**, qui
serait une fuite de colonne (§8). C'est du code neuf, pas une réutilisation : le lot 3 est un
vrai lot, pas une formalité.

### `include: closure` — lineage complet, à assumer

Le périmètre inclut son amont transitif. Le lineage fonctionne entièrement, et l'équipe reçoit
des contrats d'autres équipes : mesuré sur le corpus de démo, `acquisition` en closure = 18
contrats sur 26, `sales` = 15, le périmètre marketing de l'exemple = 19 (dont `core__ad_spend`
et les sources publicitaires). Le périmètre finance y gagnerait `core__ad_spend`
(`team: team-marketing`) par `comex_monthly`.

Pour cette raison, **`closure` n'est pas le défaut**. Quand il est choisi, la note d'écran
l'annonce : « +N upstream contracts were added so lineage can be followed ».

## 7. Copie d'écran — ce que l'interface dit

L'interface continue de dire ses limites (principe 2). Elle ne réutilise pas un « pied de page »
qui n'existe pas : la note s'accroche au bandeau `#corpus` existant (`index.html:24`,
`app.js:46-52`), dont le libellé devient « Perimeter: … » au lieu de « Subset: … », et qui
**reste visible sur la vitrine** pour un site de périmètre (aujourd'hui masqué, `app.js:1003`).

Placeholders, format exact : `{label}` = libellé du périmètre ; `{table}` et `{id}` = id d'un
contrat exclu (divulgation assumée, §8) ; `{q}` = requête de recherche, échappée.

| Emplacement | Texte |
|---|---|
| Bandeau `#corpus` (toutes vues) | `Perimeter: Finance — 4 of 26 contracts. The others are not published on this site.` |
| Bandeau, 2e ligne (champ `note`) | `Budgets, revenue and margin.` |
| Bandeau, groupe attendu (lu dans `access.yaml` au build ; absent si `provider: external`) | `This site is served to accounts from group finance@exemple.fr.` |
| Nœud hors périmètre | `Outside your perimeter` + `Declared upstream of {table}; not published on this site.` |
| Trace, pas hors périmètre | `Outside your perimeter — {id}, not published on this site.` |
| Fiche de colonne, amont exclu | `Outside your perimeter — {id}` |
| Recherche, filtres actifs | `No contract in this perimeter matches these filters.` + *Clear filters* |
| Recherche, aucun filtre | `No contract named "{q}" is part of the Finance perimeter.` |
| Accueil d'un site de périmètre | la ligne du bandeau remplace « identique pour tous » : le lecteur sait qu'il lit un sous-ensemble |

La phrase d'accès n'est écrite que sur un site de périmètre, jamais sur la démo publique :
`Access to this site is decided by your identity provider. dataprodex has no account system.`

Trois textes de la vitrine deviennent faux sur un site fermé et reçoivent une variante
(`app.js:362-364`, `:372`, `:376`) :

| Aujourd'hui | Variante pour un site de périmètre |
|---|---|
| « A catalog anyone can open — Plain files. No backend, no login, no cost. » | « A catalog served as plain files. No backend in dataprodex; who enters is decided by your identity provider. » |
| « Follow any column back to its source. … Pick a column, read its whole story. » | « Follow any column back to its source. Upstream contracts outside your perimeter appear as boundaries — the story is whole, not all of it is on this site. » |
| « Protect anything. … Guarding it happens in your warehouse, not on this page. » | « Protect anything. … A profile or a marking protects nothing; your perimeter decides what exists here, your identity provider who enters. » |

Formulations interdites : « secure », « restricted access », « you are not authorized », et
tout énoncé d'un fait que le produit ne peut pas vérifier (« entered as… »). Le produit ne
décide d'aucune autorisation, et ne doit pas le prétendre dans un sens ni dans l'autre.

## 8. Sécurité — non exposé, exposé mais non listé, exposé

| Élément | Statut | Preuve / raison |
|---|---|---|
| Contrats d'un autre périmètre (tables, colonnes, SQL, tests, propriétaires) | **non exposé** | absents de `catalog.json`, de l'index, du site |
| Colonnes d'un contrat amont exclu en `strict` | **non exposé** | l'arête conservée (§6) ne porte que `{outside, target, targetCol}` : jamais le nom de colonne source |
| **Id** d'un contrat amont exclu en `strict` | **exposé mais non listé** | le nœud de périmètre porte son id ; assumé, c'est ce qui évite une colonne orpheline |
| **Noms** de contrats hors périmètre cités dans les textes repris | **exposé mais non listé** | vérifié sur un bundle réel : `raw__orders__shopify` cite `raw__order_lines__shopify` dans ses `limitations`. Le dépôt le documente (`build_corpus.py:3-5`, `README.md`) ; `strict` ne le corrige pas |
| Total du corpus (`included` / `total`) | **exposé, décision assumée** | on garde « 4 of 26 » : sans le total, l'analyste qui cherche « ad spend » et ne le trouve pas ignore qu'il existe ailleurs — cacher le total recrée l'angle mort que le bandeau doit combler |
| `config.counts`, `config.systems`, `config.paths`, clé `path:` de l'index servi | **exposé** en v1, **retiré** en v2 | §6 |
| Groupe IdP attendu | **exposé** | affiché à l'écran, c'est voulu (§7) |
| `/api/ask` (vue IA) | **exposé** en v1, **retiré** des sites de périmètre en v2 | §6 |
| `dist/catalog-v2/` et `dist/corpus-*/` | **exposé** si publiés | la racine publiée d'un périmètre est son propre bundle (§4) ; la démo publique reste publique et séparée ; A008 protège le sens inverse |
| Hôtes alternatifs du déploiement | **exposé** tant qu'ils ne sont pas couverts | `*.pages.dev`, alias de branche, et les URL de prévisualisation par déploiement (§9) |

Ce qu'un ayant-droit peut faire, et qu'on ne prétend pas empêcher : exporter son périmètre
(`catalog.json`, `Ctrl+S`) ; partager un lien, qui exigera quand même une identité ; lire tout son
périmètre, y compris les colonnes sensibles qu'il contient — la granularité s'arrête au contrat.

Ce qui n'est pas garanti : la traçabilité. Voir §10 et la question ouverte 1.

## 9. Accès — le proxy d'identité

La spec ne verrouille personne sur un hébergeur : tout proxy qui authentifie et route par
groupe fait l'affaire — Cloudflare Access, Google IAP, Microsoft Entra Private Access,
`oauth2-proxy` ou Authelia devant nginx/traefik/Caddy, ou le réseau privé de l'organisation.
Le cœur du fichier est la table générique périmètre → groupe ; `provider:` choisit un
**émetteur** : `cloudflare-access` (produit le JSON attendu par son API), ou `external`
(n'émet rien, valide seulement — et désactive A006 et la mention de groupe à l'écran, §7).
La topologie (`host` ou `path`, §4) vit ici aussi, puisqu'elle commande les règles du proxy.

### 9.0 Ce que l'adoptant doit obtenir de son IT, avant tout

1. Un domaine dont la zone DNS est **active dans le compte de l'hébergeur** (délégation de
   nameservers ou sous-zone déléguée) — décision de gouvernance DNS, prérequis du proxy.
2. Un client OAuth côté Google Workspace (projet GCP, Admin SDK API, écran de consentement) ou
   une app registration Entra ID. Compter une à deux journées d'administration, pas une ligne de
   YAML.
3. L'ordre des opérations : **domaine d'abord, politique d'accès ensuite** — il n'est pas
   possible d'ajouter un domaine personnalisé à un projet Pages sur lequel une politique Access
   est déjà active.
4. Un projet d'hébergement par périmètre, chacun avec son domaine.
5. Les groupes : qui les possède, qui les modifie, à quelle fréquence ils sont revus.
6. Node + `wrangler` + compte d'hébergement pour publier (`make publish` en a déjà besoin).
7. Les déploiements de prévisualisation : les désactiver, ou les couvrir par une politique —
   chaque déploiement crée un hôte supplémentaire.
8. La décision de rétention des journaux (24 h sur l'offre gratuite) et la durée de session.

### 9.1 Configuration as code — `infra/access/access.yaml`

```yaml
# infra/access/access.yaml — qui entre dans quel périmètre. Aucun secret.
provider: cloudflare-access        # ou "external" : pas d'émission, validation seule (A006 éteinte)
topology: host                    # host | path — voir spec §4 ; commande le découpage des règles
account_id: "<id>"                # non secret
idp:
  google: { workspace_domain: exemple.fr, identity_provider_id: "<id>" }
  entra:  { tenant: exemple.onmicrosoft.com, groups: true }
session_duration: 8h
applications:
  - hostname: finance.catalogue.exemple.fr
    group: finance@exemple.fr           # affiché à l'écran (§7)
  - hostname: all.catalogue.exemple.fr
    group: data-platform@exemple.fr
catch_all: deny                          # toute autre route du site : refus
```

Trois garanties que `--check` doit apporter, parce qu'un oubli ouvre au lieu de fermer :

1. **Dans les deux sens** : périmètre sans application → échec (A006) ; application sans
   périmètre → échec.
2. Malgré son nom, `catch_all: deny` **ne ferme rien tout seul** : dans Access, une route
   couverte par aucune application est servie. La clé est conservée avec ce commentaire, et
   `--print` émet explicitement une application *catch-all* sur chaque hôte. Une politique
   déclarative non appliquée n'est pas une protection, et le fichier doit le dire.
3. `--print` émet le JSON attendu par l'API, `--check` ne sort rien en cas de succès. Le dépôt
   **n'emploie aucun identifiant d'API** : appliquer reste une action humaine ou une CI avec
   secret hors dépôt, et le README le dit en une phrase.

### 9.2 Pièges vérifiés dans la documentation de l'hébergeur

1. **`*.pages.dev` reste public** même quand le domaine personnalisé est derrière Access :
   supprimer le joker du *Public hostname*, ou couvrir aussi l'hôte par défaut. Sinon tout le
   dispositif est décoratif.
2. **Domaines et Access** : pas de domaine personnalisé après une politique Access (ordre, §9.0).
3. **Hôtes alternatifs** : alias de branche et URL de prévisualisation par déploiement sont
   d'autres noms d'hôte ; ils se désactivent ou se couvrent, ils ne s'ignorent pas.
4. **Journaux 24 h** en gratuit ; **révocation** à l'expiration de la session (8 h ci-dessus).
   Les deux se disent à l'adoptant, pas se masquent.

### 9.3 Recette — condition d'emploi du mot « protégé »

Pour **chaque** hôte du périmètre, et depuis deux réseaux :

1. `/` et `/catalog.json` sans cookie → 302 vers l'IdP, jamais 200.
2. Après une visite autorisée, rafraîchir **sans cookie** (cache de bord) → 302 de nouveau.
3. L'hôte par défaut de l'hébergeur (`<projet>.pages.dev`) → 302 également.
4. URL de prévisualisation du dernier déploiement → 302 ou 404, jamais 200.
5. Compte du groupe finance sur son site → 200, contenu conforme au périmètre.
6. Compte finance sur le site d'un autre périmètre → refus de l'IdP (302/403), jamais 200.
7. `grep` des **ids et des noms de colonnes** des contrats exclus sur **chaque** fichier servi du
   site (pas seulement `catalog.json`) → ne doit apparaître que dans les textes repris (fuite
   connue, §8) et dans les nœuds de périmètre.
8. Compte retiré du groupe → accès fermé à l'expiration de la session ; le dire, le dater.
9. En `topology: path` seulement : `/finance` sans slash final, `/Finance/`, `//finance/`,
   `/finance%2f` → refus ou redirection vers la forme canonique, jamais le contenu. Ces quatre
   variantes sont la **condition d'adoption** du mode `path` (§4).

Aucune de ces étapes n'est facultative. Une recette partielle passée au vert sur un site ouvert
est pire que pas de recette : elle autorise une phrase fausse.

## 10. Coûts

| Poste | Montant | Source |
|---|---|---|
| Hébergement statique | 0 € | dépôt |
| Proxy d'identité, offre gratuite | 0 €, **50 utilisateurs identifiés**, sans limite de durée | page tarifaire Cloudflare, relevé du 2026-12-05 |
| Au-delà de 50 | ~7 $ par utilisateur et par mois | idem |
| 200 lecteurs | ~1 400 $/mois, ~16 800 $/an | calcul |
| 1 000 lecteurs | ~7 000 $/mois | calcul |
| Repli sans IdP (basic auth) | 0 € | POC uniquement |
| Repli sans IdP (réseau privé, option E) | 0 € | supprime l'exigence de périmètre |
| Coût opérationnel | 1 à 2 jours d'administration IdP + N applications à créer et maintenir + N enregistrements DNS + N déploiements séquentiels (temps à mesurer au lot 0) | §9.0 |

Au-delà de 50 utilisateurs, l'offre gratuite **refuse les nouveaux comptes** ; elle ne facture
pas. La phrase « 0 €/mois » de `PRODUCT.md` reste vraie pour le produit et pour la démo, elle ne
l'est plus pour un déploiement privé à plus de 50 lecteurs : à écrire ainsi dans le README.

Chiffres relevés sur la page tarifaire de l'hébergeur le 2026-12-05 ; à reconfirmer avant
publication, et la définition de « utilisateur » (une personne qui ouvre le catalogue ?) n'est
pas tranchée par la page.

## 11. Critères d'acceptation

1. Absence de `docs/perimeters.yaml` → build inchangé, `dist/catalog-v2/` comme aujourd'hui, et
   le README dit que l'absence signifie **site public**.
2. Fichier invalide → A001–A008, avec les valeurs admises.
3. `make perimeters` produit `dist/sites/<id>/` triés ; chaque dossier ne contient que la liste
   attendue de fichiers (§6) ; ni mono-fichier, ni `functions/api/`, ni `wrangler.jsonc`.
4. `catalog.json` d'un périmètre : clés de `tables` **exactement** l'ensemble attendu (test) ;
   ni `counts`, ni `systems`, ni `paths` dans `config` ; `demo` absent ou faux.
5. Le bandeau affiche `included` **et** `total` (« 4 of 26 »), décision du §8.
6. `strict` : chaque contrat amont exclu est un nœud de périmètre sans contenu ; chaque colonne
   dont l'amont est exclu affiche « Outside your perimeter » — un pas dans la trace, une arête
   vers le nœud en vue Lineage, une mention sur la fiche de colonne. Jamais « no upstream
   column », jamais un blanc.
7. Aucun contrat hors périmètre n'est **atteignable** — « atteignable » signifiant : la recherche
   ne retourne que des éléments du périmètre ; aucune fiche, aucun index, aucune URL ; les ids
   cités dans les textes sont couverts par le critère 8.
8. Fuite de noms bornée : un test liste les ids **et les noms de colonnes** hors périmètre cités
   dans les fichiers servis et échoue si un nouveau apparaît (référence acceptée, comme un golden).
9. `make test` et `make golden` verts, **golden étendu aux périmètres** (`check_golden.py:39-47`
   ne compare aujourd'hui que `dist/catalog-v2/catalog.js`).
10. Rendu réel (recette `catalog-craft/verify-rendu.md`) sur deux périmètres, dont un à 390 px :
    bandeau visible sur la vitrine, contrastes ≥ 4.5:1, focus visible, nœud hors périmètre
    atteignable au clavier et lu par un lecteur d'écran (équivalent textuel du graphe inclus).
11. Recette §9.3 intégralement passée sur un périmètre réellement déployé, y compris l'hôte par
    défaut et une URL de prévisualisation. Sans cette preuve, le mot « protégé » n'est pas employé.
12. `make publish` avec `demo: false` refuse et le dit (A008) ; avec `demo: true`, il publie
    comme aujourd'hui.

## 12. Découpage

| Lot | Contenu | Effort |
|---|---|---|
| **0** | Topologie et publication : `dist/sites/`, `manifest.json`, adaptateurs de publication (wrangler + contrat d'adaptateur documenté pour `external`), garde-fou 404 — préfixe-aware si `topology: path` —, test de contenu de dossier, A008, **mesure du temps de build et de publication à 8 et 60 périmètres** | M |
| 1 | `docs/perimeters.yaml` + `make perimeters-init` + A001–A005 + `tools/build_perimeters.py` (lecture des sélecteurs sur les données) | S |
| 2 | `--perimeter` / `--perimeters`, `dist/sites/<id>/`, retrait de `counts`/`systems`/`paths`/`path:`/`api`/mono-fichier, `demo: false` obligatoire (A007) | M |
| 3 | Nœuds de périmètre **et** arêtes `{outside}` dans toutes les vues (Lineage, fiche, trace), copie, accessibilité | M |
| 4 | `infra/access/access.yaml` + `tools/build_access.py --check/--print` + A006 + `provider: external` + `topology` + runbook §9.0 + recette §9.3 + **diff en CI entre l'état déclaré et l'export assaini de l'IdP** (revue d'accès, limite la divergence silencieuse groupes ↔ périmètres) | M |
| 5 | Amendements : `PRODUCT.md`, `AGENTS.md`, `docs/product/06`, `docs/product/07`, README | S |

L'ordre importe : le lot 0 avant les autres, parce que sans racine de publication décidée, tous
les critères de vérification sont vacants.

## 13. Constats des juges

### Premier tour (v1 → v2)

Trois agents de `.vibe/agents/` ont jugé la v1 en lecture seule. Notes : IAM 5/10, consommateur
6/10, adoption 4/10. La v2 a traité, constat par constat :

| Constat | Juge | Traitement en v2 |
|---|---|---|
| B1 Racine de publication non traitée (`wrangler.jsonc:8`, `Makefile:90-91` publient `dist/catalog-v2`) | IAM, adoption | §4 : un site par périmètre, racine publiée = le bundle, cible dédiée, lot 0 |
| B2 `deny_by_default` a une sémantique inversée ; un oubli ouvre | IAM | §9.1 : `catch_all` renommé et commenté, A006 dans les deux sens, application catch-all émise |
| B3 Recette ne testant aucun chemin qui fuit | IAM | §9.3 : huit étapes, hôte par défaut, prévisualisation, cache, `grep` par fichier |
| B4 `functions/[[path]].js` incompatible avec des sous-dossiers | IAM, adoption, consommateur | §4 : un site à la racine de son hôte ; le garde-fou reste valide ; lot 0 |
| B5 §8 affirmait une non-énumération fausse | IAM, adoption | §8 réécrit en trois colonnes, avec la fuite de noms mesurée |
| `closure` par défaut fait entrer le marketing dans la finance | consommateur | §5 : `strict` par défaut ; `closure` chiffré (18/26, 19/26) |
| En `strict`, la provenance d'une colonne disparaît sans un mot | consommateur | §6 : arêtes hors périmètre conservées et marquées, pas de trace « no upstream column » |
| `config.counts`/`systems` fuient dans chaque bundle | IAM, adoption | §6 : retirés, critère 4 |
| `all` = `default` rend A003 mort ; `all` en `both` ouvre la Trace | IAM | §5 : `all` en `analyst`, A006 sur `all` aussi |
| `/api/ask` lit `/catalog.json` à la racine, hors de toute règle | IAM, adoption | §6 : `functions/api` absent des sites de périmètre, critère 3 |
| Hôtes alternatifs non énumérés | IAM, adoption | §9.2, §9.3, runbook §9.0 point 7 |
| Divergence périmètres ↔ groupes invisible | IAM | §7 : groupe attendu affiché à l'écran |
| La copie existante dit « no login » et « protects nothing » dans chaque bundle | IAM | §7 : variantes de texte |
| Le bandeau serait masqué sur la vitrine | IAM, consommateur | §7 : visible sur toutes les vues d'un site de périmètre |
| `make golden` ne couvre pas les périmètres | IAM, adoption | critère 9, lot 0 |
| « 0 €/mois » faux à 51 lecteurs ; l'offre bloque, ne facture pas | adoption | §10 : 50/200/1 000, distinction bloquer/facturer, coût ops chiffré |
| `team` absent de l'index ; exemple invalide | consommateur, adoption | §5 : sélecteurs évalués sur les données servies ; exemple corrigé avec de vrais ids |
| Premier fichier de config écrit à la main | adoption | §5 : `make perimeters-init`, `--reset` |
| Les documents qui font autorité disent le contraire | adoption | §1 amendement du principe 5 ; lot 5 étendu |
| Note de périmètre sans emplacement réel | consommateur | §7 : `#corpus` (`index.html:24`) |
| Une seule phrase pour deux causes de recherche vide | consommateur | §7 : deux phrases |
| Champ `note` non rendu | consommateur | §7 : rendu sous le bandeau |
| Références de lignes périmées | tous | v2 reprises une à une, revérifiées par les juges |
| Poids et fichiers non chiffrés | adoption | §6 : mesures réelles et projections |
| `demo: true` hérité par un bundle réel | consommateur | A007 |

### Deuxième tour (v2 → v2.1)

Rejugement de la v2 par les mêmes agents. Notes : IAM 8/10, consommateur 8/10, adoption 8/10 —
les trois **signent**, chacun sous conditions. Toutes les conditions sont des corrections de
texte ; aucune ne rouvre l'architecture. Traitement v2.1 :

| Condition de signature | Juge | Traitement v2.1 |
|---|---|---|
| A003 contradictoire : échec, « rend visible » et `default` comme filet ne peuvent pas être vrais ensemble ; l'exemple échouerait à sa propre validation (18 contrats orphelins sur 26) | IAM N1, adoption N1 | A003 devient un **avertissement nominatif**, `default` reste le filet ; les bloquantes sont A006–A008 (§5) |
| L'arête conservée ne disait pas si elle garde le nom de colonne source ; §8 la justifiait par le code même que le lot 3 remplace | IAM N2, consommateur N2 | §6 : `{outside, target, targetCol}`, jamais la colonne source ; §8 rejustifié ; critère 8 et recette étape 7 étendus aux noms de colonnes |
| Miroir d'A007 manquant : `make publish` publie le corpus complet d'un adoptant réel sans aucune garde | IAM N3 | A008 (§4, §5, critère 12) |
| La v2 verrouillait l'adoptant sur Cloudflare : A006 ferait échouer le build de qui héberge ailleurs | adoption N2 | §9 : indépendance d'hébergeur rétablie ; `provider: external` éteint A006 et la mention de groupe |
| « Follow any column back to its source » : promesse cassée par `strict`, non variée | consommateur N1 | 3e variante de vitrine (§7) |
| Le remède colonne était spécifié dans la seule vue que l'analyste finance ne peut pas ouvrir (Trace = steward) | consommateur N3 | §6 et critère 6 : Lineage, fiche de colonne et trace |
| Compteur faux : « 5 contracts » alors que l'exemple en produit 4 | IAM N4, consommateur N4, adoption N3 | « 4 of 26 » partout |
| `total` en trois états (à trancher / tranché par l'exemple / renvoyé au §8) | IAM N9, consommateur | décision unique au §8 : on garde le total, raison écrite |
| « Entered with an account from group » affirme un fait que le produit ne peut pas vérifier | IAM N8, consommateur N5 | « This site is served to accounts from group … » (§7) |
| `wrangler.jsonc` généré dans la racine publiée, donc servi | IAM N6 | généré hors racine (§4), exclu du critère 3 |
| `path:` servi dans l'index alors que `config.paths` est retiré | IAM N7 | clé `path:` retirée de l'index servi (§6, lot 2) |
| « atteignable » non défini au critère 7 : il sera plaidé à la recette | adoption N4 | définition écrite (critère 7) |
| Temps de build et de publication à N périmètres non mesurés | adoption N5 | à mesurer au lot 0 (§4, §12) |
| Référence `app.js:377` fausse : « Protect anything » est en `:376` | IAM N5 | corrigée (§7) |
| Placeholders `{table}`/`{q}` sans format | IAM M4 | définis en tête du §7 |
| « not included in this build » : vocabulaire du dépôt, pas du lecteur | consommateur M3 | « not published on this site » partout |
| Étiquettes flottantes dans la table de traçabilité | adoption N6 | table réétiquetée ci-dessus |

Non traités, et pourquoi : la neutralisation des noms de contrats cités dans les textes d'un
contrat inclus (effort L, traitement approximatif — la spec la documente comme fuite bornée et
la teste par golden plutôt que de promettre l'inverse), et la « configuration as code » des
politiques d'accès qui ne serait pas appliquée (assumé : le dépôt n'a aucun identifiant d'API ;
le fichier est un état déclaré et vérifié dans les deux sens, pas un déploiement).

### Révision scalability / agnosticisme (v2.2)

Exigence reçue après les deux tours : « un truc scalable, le plus agnostic possible ». Ce qui a
changé, et pourquoi c'est compatible avec les signatures :

| Changement | Motif | Ce qui ne change pas |
|---|---|---|
| Le build émet un **manifeste** (`dist/sites/manifest.json`) ; la publication passe par des **adaptateurs** (wrangler pour la démo, contrat documenté pour tout le reste) | le produit ne doit dépendre d'aucun SDK d'hébergeur ; l'ajout d'un périmètre reste O(1) ligne de YAML | les dossiers, leur contenu, tous les critères 1-12 |
| La topologie devient un réglage : `host` (défaut) ou `path` | à N grand, N projets/hôtes/déploiements est le plafond réel ; `path` le ramène à un projet, un domaine, un déploiement | le défaut reste `host` — le modèle de menace le plus simple, celui que le juge IAM avait salué |
| `path` est **conditionné** à la recette §9.3 étape 9 (casse, slash, `//`, `%2f`) | la sémantique de matching par chemin était le « supposé, non testé » du juge IAM : on ne l'adopte pas sur une hypothèse | en `host`, aucune nouvelle surface |
| Le cœur d'`access.yaml` (périmètre → groupe) devient générique ; `provider:` est un émetteur | IdP et proxy interchangeables ; `external` valide sans émettre | A006, la bidirectionnalité, le runbook |
| Diff en CI entre état déclaré et export assaini de l'IdP (lot 4) | la divergence groupes ↔ périmètres est le risque qui grandit avec N | aucun secret dans le dépôt |

Ce qui n'a pas été fait : rendre le nombre de périmètres invisible de l'exploitation (N règles
proxy existent dans les deux topologies — `host` les met sur N applications, `path` sur une).
Le compteur est honnête : scaler ici, c'est scripter le déploiement et gouverner les groupes,
pas faire disparaître la liste.

## 14. Questions ouvertes

1. **Traçabilité.** Qui a ouvert quel périmètre, il y a six mois ? Les journaux du proxy sont
   conservés 24 h en gratuit, la révocation prend jusqu'à la durée de session, et personne ne
   possède la liste des groupes face à `perimeters.yaml`. Sans réponse écrite (propriétaire,
   rétention achetée, revue périodique), le mot « protégé » reste interdit — et c'est la
   question que posera un responsable sécurité.
2. **Contrat partagé entre deux périmètres** : défaut à corriger (propriétaire unique) ou
   situation normale ? Le build le tolère aujourd'hui.
3. **`dist/corpus-*`** (`make corpus FLOW=...`) est distribué à des tiers dans certains usages :
   doit-il passer par le même dispositif ? Aujourd'hui non, et la spec ne le change pas.
4. **Amendement du principe 5** : la formulation du §1 est-elle celle que le mainteneur accepte,
   ou préfère-t-il un principe séparé « l'identité ne nous appartient pas » ?

(Résolue en v2.1 : l'affichage du `total` — décision au §8, « 4 of 26 », pour que l'absence
d'un contrat luise au lieu d'être invisible.)
