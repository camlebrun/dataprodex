# ADR-0002 — Un site statique par périmètre, authentification déléguée à l'hébergeur

- **Statut** : Proposé
- **Date** : 2026-12-05
- **Portée** : `docs/perimeters.yaml` (nouveau), `dataprodex.config.yaml`, `tools/build_catalog_v2.py`,
  `tools/build_corpus.py`, `tools/build_perimeters.py` (nouveau), `tools/build_access.py` (nouveau),
  `tools/check_golden.py`, `Makefile`, `tests/`, `tools/catalog_v2/`, `infra/access/` (nouveau),
  `wrangler.jsonc`, `PRODUCT.md`, `AGENTS.md`
- **Spec** : `docs/superpowers/specs/2026-12-05-perimetres-et-acces-design.md`

## Contexte

Demande reçue : une authentification à base de droits, avec un rôle admin et un rôle finance qui
ne voit que son périmètre. Elle touche deux principes fondateurs : le livrable statique sans
backend (principe 5) et « un profil ou un marquage informe et ne protège rien » (principe 2). La
spec profils du 2026-11-28 avait déjà écarté « comptes avec droits » (motif : « authentification
et serveur »).

Le mécanisme existant le plus proche est un filtre, pas un droit : `?as=steward` est un paramètre
d'URL vérifié par `tools/catalog_v2/functions/[[path]].js:26`, et n'importe qui ajoute le
paramètre. Le dépôt dispose en revanche du savoir-faire de réduction d'un corpus :
`tools/build_corpus.py:45` (`filter_index`), `:53` (`filter_data`), `:28` (`_closure`),
consommé par `build_catalog_v2.py:389-394`.

Le besoin réel — « les finances ne voient que leur truc » — se satisfait sans authentification
applicative : si les fichiers du périmètre marketing ne sont pas servis, personne ne les lit,
quel que soit le code JavaScript.

## Options considérées

| Option | Cloisonnement réel | Backend | Coût | Effort | Verdict |
|---|---|---|---|---|---|
| **A — Un site statique par périmètre, accès par groupe IdP devant l'hébergeur** | oui : absence de fichiers | non | 0 € jusqu'à 50 lecteurs, puis par lecteur | M | **Retenue** |
| B — Authentification applicative (sessions, rôles, révocation) | oui | oui | hébergement + maintenance | L | Rejetée : principe 5, et le backend ne ferait que filtrer des données déjà statiques |
| C — Basic auth par site | partiel | non | 0 € | S | POC uniquement : pas d'identité nominative, ni révocation, ni audit |
| D — Un site pour tous, masquage client par rôle | non (`catalog.json` contient tout) | non | 0 € | S | Rejetée : contraire au principe 2 |
| E — Corpus unique derrière le réseau privé | oui, par le réseau | non | 0 € | S | Complément : A avec un seul périmètre |

## Décision retenue

**L'authentification n'entre pas dans dataprodex. Le périmètre entre dans le build, un site par périmètre.**

### 1. Un dossier par périmètre, un manifeste, une topologie réglable

**Le build émet un dossier statique par périmètre (`dist/sites/<id>/`) et un manifeste
(`dist/sites/manifest.json`).** Le produit ne sait rien des hébergeurs : la publication passe
par des adaptateurs qui consomment le manifeste (wrangler pour la démo ; contrat documenté pour
tout le reste). Aucun SDK d'hébergeur dans le cœur.

La topologie est un réglage, pas une vérité du produit :

- `host` (défaut) : un nom d'hôte par périmètre. Tout l'hôte parle à une seule audience — le
  modèle de menace le plus simple, et le garde-fou 404 existant reste valide tel quel
  (`tools/catalog_v2/functions/[[path]].js:6` compare en égalité exacte, et Pages ne charge les
  Functions que depuis `/functions` à la racine du projet déployé).
- `path` : un chemin par périmètre sur un seul hôte. Ramène N projets, N domaines et N
  déploiements à un seul de chaque — au prix de pièges de canonicalisation (casse, slash,
  `//`, `%2f`) et d'un garde-fou 404 rendu préfixe-aware. **Conditionné à la recette étendue** :
  on n'adopte pas le mode sur une hypothèse de sémantique de matching.

La cible `publish` actuelle (`Makefile:90-91`, `wrangler.jsonc:8`) publie `dist/catalog-v2/`
complet : elle reste celle de la démo publique ; les périmètres prennent des cibles dédiées dont
la racine publiée est le bundle seul. Corollaire dans les deux modes : l'absence de projet — ou
de dossier — vaut absence de fichiers. C'est le seul mode d'échec qui ferme au lieu d'ouvrir.

### 2. Deux questions, deux fichiers

- **Qui es-tu ?** → un proxy d'identité devant le site (Cloudflare Access avec Google Workspace
  ou Microsoft Entra ID en OIDC, ou équivalent déjà présent). Aucun code dataprodex, aucun compte
  local, aucun mot de passe.
- **Quel périmètre ?** → `docs/perimeters.yaml`, lu au build. Un périmètre, un site.

`docs/perimeters.yaml` décide de la visibilité ; `infra/access/access.yaml` décide de l'entrée, et
la vérification est **bidirectionnelle** : périmètre sans application = échec, application sans
périmètre = échec. Un oubli doit fermer, pas ouvrir.

### 3. `docs/perimeters.yaml`

`default` obligatoire ; `perimeters[]` avec `id`, `label`, `profile`
(`both`/`analyst`/`steward`/`business`), `include` (`strict`/`closure`), `note`, et `contracts[]` sélectionnés
par `id`, `team`, `layer`, `flow`, ou `"*"` (réservé à `all`). Les sélecteurs sont évalués sur les
données construites, pas sur `contracts-index.yaml` (qui ne porte ni `team` ni `flow`,
`tools/build_index.py:82`) : `L023` et le golden restent intacts.

Codes de build : A001–A005, A007 et A008 sont bloquants (sélecteur inconnu, périmètre vide, id
dupliqué, énumération invalide, `demo: true` sur un périmètre, publication du catalogue complet
d'un déploiement réel sans confirmation explicite). A006 ne s'applique que si le fournisseur
d'accès est déclaré dans `infra/access/access.yaml`. A003 est un **avertissement nominatif** :
un contrat orphelin est servi au périmètre `default` et le build le dit — un nouveau contrat ne
doit pas tenir la CI d'une organisation en otage de ce fichier.

Le concept s'appelle **périmètre** : `audiences` est déjà un flux métier CRM (`docs/flows.yaml`).

### 4. `include: strict` par défaut

Mesuré sur le corpus de démo : en `closure`, `acquisition` embarque 18 contrats sur 26 et le
périmètre marketing 19, dont `core__ad_spend` et les sources publicitaires. Une équipe finance
recevrait donc, par `comex_monthly`, des contrats `team-marketing`. Le défaut est donc `strict`,
et `closure` est un choix explicite qui s'annonce à l'écran.

En `strict`, un contrat amont exclu devient un **nœud de périmètre** (id, couche, rien d'autre),
et au niveau colonne chaque vue dit la frontière — arête vers le nœud en Lineage, mention sur la
fiche, pas « Outside your perimeter » dans la trace, jamais le « no upstream column » actuel
(`app.js:737`). Cela exige de conserver les arêtes dont la source est hors périmètre —
`filter_data` les jette aujourd'hui (`build_corpus.py:62-63`). L'arête conservée ne porte que
`{outside, target, targetCol}` : jamais le nom de colonne source, qui serait une fuite. C'est du
code neuf : la réduction de corpus existante ne suffit pas pour ce lot.

### 5. Ce qui disparaît d'un site de périmètre

`config.counts`, `config.systems`, `config.paths` (ils décrivent l'organisation entière, et sont
présents aujourd'hui dans `dist/catalog-v2/catalog.json`), la clé `path:` de l'index servi (un
chemin de dépôt n'a rien à faire sur un site), `functions/api/` (la vue IA lit
`/catalog.json` à la racine, `ai/ask.js:293`), et le mono-fichier `dataprodex.html` (811 Ko sur un
bundle mesuré à 1,85 Mo). `demo: true` est refusé (A007) : une donnée réelle n'est pas une démo.

La configuration d'hébergement d'un périmètre est générée **hors de la racine publiée**
(`dist/sites/wrangler-<id>.jsonc`) : un site ne sert que l'attendu. Et la spec ne verrouille
personne sur un hébergeur : `provider: external` dans `infra/access/access.yaml` éteint A006 et
la mention de groupe à l'écran pour l'adoptant qui héberge ailleurs — tout proxy qui authentifie
et route par groupe fait l'affaire.

### 6. Ce qui reste codé en dur (non négociable)

Le produit ne trie pas les utilisateurs, n'émet pas de session, ne stocke pas d'identité, ne
journalise pas d'accès. Le catalogue reste en lecture seule : il n'y a pas d'« administration » à
protéger, donc le rôle admin est un périmètre de visibilité, jamais un droit d'écriture.

**Amendement proposé du principe 5** : « pas d'authentification *applicative* ; l'identité est
déléguée à l'hébergeur, sur demande de l'adoptant ». Le produit reste sans backend, sans session,
sans compte. `PRODUCT.md`, `AGENTS.md` et `docs/product/07-faq-and-limits.md` doivent porter cette
formulation, sinon le prochain agent lira l'interdit et refusera la fonctionnalité.

## Invariants

- Absence de `docs/perimeters.yaml` → build identique à aujourd'hui, et le README dit que
  l'absence signifie site public.
- Un site ne contient que son périmètre, vérifié par test fichier par fichier et clé par clé.
- Un contrat appartient à au moins un périmètre, vérifié nominativement (A003).
- Tout périmètre a son application d'accès, et réciproquement (A006, si un fournisseur d'accès est déclaré).
- La racine publiée d'un périmètre est son bundle, jamais `dist/` ; publier le catalogue complet
  d'un déploiement réel exige une confirmation explicite (A008).
- Déterminisme : mêmes entrées → même `dist/`, golden étendu aux périmètres.

## Conséquences

- **Positives** : le cloisonnement est satisfait sans backend ; la protection se vérifie par
  `grep` dans les fichiers servis, pas par confiance dans du JavaScript ; la config est un YAML
  que l'adoptant règle comme le reste (principe 4) ; le mode d'échec ferme.
- **Négatives** : N projets d'hébergement et N noms d'hôte à créer et maintenir (N applications
  d'accès aussi) ; un bundle pèse 1,05 Mo sans mono-fichier, donc 8,5 Mo à 8 périmètres et ~64 Mo
  à 60 (projection) ; les noms de contrats hors périmètre restent cités dans les textes des
  contrats inclus (fuite bornée, testée, non corrigeable à coût raisonnable) ; la granularité
  s'arrête au contrat ; au-delà de 50 lecteurs le coût devient par utilisateur, et l'offre
  gratuite bloque au lieu de facturer ; la traçabilité des accès n'est pas assurée (journaux 24 h,
  révocation à l'expiration de session, propriétaire des groupes non désigné).
- **Effort** : M au total, dont un lot 0 (topologie de publication) qu'il serait tentant de sauter
  et qui conditionne toutes les vérifications.

## Références

- Documentation consultée le 2026-12-05 : Cloudflare Pages « Known issues » et « Routing »
  (Access sur `*.pages.dev`, Functions depuis `/functions`, ordre domaine/Access, URL de
  prévisualisation), Cloudflare One « Identity providers » (Google, Entra ID, OIDC générique),
  page tarifaire Zero Trust (50 utilisateurs en gratuit, ~7 $/utilisateur/mois au-delà, journaux
  24 h) — chiffres à reconfirmer sur la page primaire avant publication.
- Code : `tools/build_corpus.py:28,45,53,62-63`, `tools/build_catalog_v2.py:281,389-394`,
  `tools/catalog_v2/functions/[[path]].js:6,21,22,26`, `tools/catalog_v2/app.js:46-52,372,377,737,1003`,
  `tools/catalog_v2/ai/ask.js:293`, `tools/build_index.py:82`, `wrangler.jsonc:8`, `Makefile:90-91`.
- Interdits et amendement : `PRODUCT.md`, `AGENTS.md` (tableau des demandes à refuser).
- Jugements en deux tours par les agents `.vibe/agents/judge-iam.toml`,
  `judge-perimetre-consommateur.toml` et `judge-adoption-ops.toml` (lecture seule, preuves
  vérifiées contre le dépôt) : v1 notée 5/10, 6/10, 4/10 ; v2 rejugée 8/10, 8/10, 8/10, les
  trois signatures obtenues sous conditions écrites, intégrées en v2.1. Table de traçabilité
  complète dans la spec, §13.
