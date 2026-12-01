# Performance des commandes make (grands corpus)

Ce document explique comment les outils dataprodex restent rapides entre 500 et 10 000
contrats : les causes mesurées, les quatre leviers mis en place (PR #6), le cache local,
les variables d'environnement, et les postes verrouillés (Windows/PowerShell) et runners
CI. Le pourquoi des règles de validation est dans `docs/conventions.md` ; ici, le comment
ça tient la charge.

## 1. Le problème mesuré

Banc d'essai : clones renommés du corpus (graphe de références fermé, règles vertes),
100 colonnes par objet. Avant optimisation, chaque commande relisait et réanalysait
**tout** le corpus, à chaque exécution :

| Commande | Avant (1 066 contrats) | Après, à froid | Après, à chaud | Incrémental (1 modifié) |
|---|---|---|---|---|
| `make check` | 302 s | 40 s | 1,9 s | 1,9 s |
| `make index` | 37 s | 1,9 s | 0,6 s | — |
| `make catalog` (check + build) | ~310 s | ~46 s | ~8 s | — |

Le profilage (cProfile) pointait trois causes :

1. le parsing YAML en pur Python (`yaml.SafeLoader`) : ~90 % du temps de `lineage`
   et `index` — le venv disposait déjà de libyaml, non utilisé ;
2. `jsonschema.iter_errors` : le coût n°1 de `make schema` (schéma ODCS oneOf/anyOf,
   ~180 ms par contrat) ;
3. des relectures : `check_flows` relisait `docs/flows.yaml` une fois **par contrat**,
   la règle L023 reconstruisait tout l'index dans `make lineage`, et chaque commande
   était un process séparé qui reparse tout.

## 2. Les quatre leviers

**Parser C (libyaml).** `tools/common.py` : le loader dérive de `CSafeLoader`
(~10x plus rapide que le parser Python), en conservant le comportement qui garde les
dates en chaînes (le schéma ODCS les type `string`). Sans libyaml, repli automatique
sur `SafeLoader` : mêmes résultats, plus lent.

**Un seul parse par run.** `parse_contracts()` (`tools/common.py`) parse chaque
contrat une seule fois et partage le résultat entre les outils du même process :
`make check` (`tools/check.py`) fait schéma + lineage en un seul process, et L023
réutilise le parse déjà fait au lieu de reconstruire l'index. `docs/flows.yaml` est
lu une fois par run, plus une fois par contrat.

**Cache contenu-adresse.** `tools/cache.py` : deux sections sous `.cache/dataprodex/`
(dossier local, jamais commis — déjà dans `.gitignore`) :

- `parsed/<sha>.pickle` : le dict YAML d'un contrat, clé = SHA-256 du **contenu** du fichier ;
- `schema/<sha>.pickle` : les messages de validation ODCS, clé = SHA-256 (empreinte du
  schéma JSON + contenu du fichier).

L'invalidation est par construction : un fichier (ou le schéma) modifié produit une
autre clé, jamais de résultat périmé. Les entrées devenues inutiles sont supprimées à
chaque parcours complet. La lecture d'un pickle est ~17x plus rapide qu'un parse C.
C'est ce qui rend le second passage quasi immédiat, y compris incrémental (1 contrat
modifié sur 1 066 : seuls ce contrat et ses messages sont recalculés).

**Parallélisation.** Les fichiers absents du cache sont parsés en parallèle par des
ouvriers (`ProcessPoolExecutor`, un par cœur) qui écrivent directement le pickle du
cache — les données ne transitent jamais par l'IPC, seulement les erreurs. La
validation du schéma des absents est elle aussi parallèle, le schéma étant compilé une
fois par ouvrier. Environnement sans multi-process : repli en série, résultats
identiques.

## 3. Variables d'environnement

| Variable | Effet |
|---|---|
| *(aucune)* | Cache actif, parallélisation si utile : le comportement par défaut. |
| `DATAPRODEX_NO_CACHE=1` | Traite tout, sans cache ni parallélisme de remplissage. Diagnostic, mesure de performance, résultat identique. |
| `DATAPRODEX_CACHE_DIR=<chemin>` | Déplace le cache hors du projet (postes verrouillés : profil quotaé, dossier synchronisé OneDrive/Dropbox). Chaque racine de projet a son sous-dossier : le nettoyage d'un projet ne supprime jamais les entrées d'un autre. |

Le cache est un artefact local : le supprimer (`rm -rf .cache`) est toujours sûr, il
se reconstruit au passage suivant. Une écriture impossible (système en lecture seule)
n'échoue jamais la validation : le repli est silencieux.

## 4. Postes verrouillés (Windows, PowerShell restreint, sans admin)

Rien à installer côté système : le venv est un dossier, les wheels PyYAML Windows
embarquent libyaml, et la politique d'exécution PowerShell bloque les `.ps1`, pas
`python.exe`. Sans `make`, les cibles se lancent en module depuis la racine du projet :

| make | PowerShell (racine du projet) |
|---|---|
| `make check` | `python -m tools.check` |
| `make index` | `python -m tools.build_index` |
| `make catalog` | `python -m tools.build_catalog_v2` |

Installation hors ligne (sans accès PyPI) : wheelhouse interne (Artifactory/Nexus ou
partage réseau) → `pip install --no-index --find-links <wheelhouse> -e .`. Si Python
lui-même manque : la distribution « embeddable » est un zip sans installateur ni
droits admin.

## 5. Runners CI

Un runner repart d'un cache froid à chaque job ; le gain « froid » (~7x) reste acquis
par le parser C, la lecture unique et la parallélisation. Pour retrouver le gain
« chaud », demander au runner de conserver le dossier entre les jobs — sûr car le
cache est contenu-adresse et auto-nettoyant :

```yaml
check:
  script: [make install, make ci]
  cache:
    key: dataprodex-contracts   # une seule clé : l'invalidation vit dans le contenu
    paths: [.cache/dataprodex/]
```

Recommandations d'architecture :

- **pull** sur les MR, **pull-push** sur la branche principale (les MR héritent du
  cache chaud sans le polluer) ;
- un **passage nocturne sans cache** (`DATAPRODEX_NO_CACHE=1`) : garde-fou anti-régression
  (pipeline valide de zéro, cache corrompu ou absent) et budget de performance mesuré ;
- `interruptible: true` sur les pipelines de MR : une pipeline dépassée ne coûte rien ;
- runner à 4 vCPU, cache sur disque local (pas de NFS). Le cas chaud ne dépend pas du
  nombre de cœurs ; les cœurs ne servent qu'au premier passage ;
- la CI porte la validation complète — en local, un poste verrouillé ou lent ne valide
  que ce qu'il touche (cache chaud, quelques secondes).

## 6. Garanties

Les sorties sont **identiques avec ou sans cache** : `make test` (46 tests),
`make golden` (déterminisme du build), et `contracts-index.yaml` octet pour octet.
Un contrat cassé ou invalide est détecté au premier passage comme en relisant le
cache ; la correction restaure le vert sans intervention (auto-invalidation).

Limites connues : le premier passage à froid reste proportionnel au corpus
(~40 s pour 1 066 contrats × 100 colonnes sur 8 cœurs ; l'index seul est à
~2 s car il ne fait que parser) ; les règles de lineage elles-mêmes ne sont pas
encore parallélisées (~1,5 s par tranche de 1 000 contrats, en single-cœur —
piste si le besoin apparaît).
