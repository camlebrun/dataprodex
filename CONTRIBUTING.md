# Contribuer à dataprodex

## Les deux YAML de la racine : qui les crée, qui les édite

| Fichier | Nature | Créé par | Édité à la main ? | Vérifié par |
|---|---|---|---|---|
| `contracts-index.yaml` | **généré** — résumé des contrats (id, name, domain, layer, source/flow, path, **reads** = lineage au niveau contrat) + section `flows:` | `make index` → `tools/build_index.py`, qui lit le dossier des contrats (**configurable** : `paths.contracts`, défaut `contracts/`) et le fichier des flux (`paths.flows`, défaut `docs/flows.yaml`). Le build copie aussi le fichier dans `dist/catalog-v2/`. | **Jamais.** Toute modification passe par les contrats ou le fichier des flux, puis `make index`. | Règle **L023** (`make check`) : le fichier committé doit être exactement le rendu du générateur, sinon la CI échoue. |
| `dataprodex.config.yaml` | **généré puis éditable** — options du site (accent de marque, libellés/astuces des couches, défauts des réglages Settings). | `make config` → `tools/build_config.py --init` : crée le fichier à partir du gabarit du code s'il est absent (ne l'écrase jamais ; `--reset` restaure les valeurs par défaut). | **Oui**, après sa création : c'est le point d'entrée des options. | `tools/build_config.py` valide sa structure au build (`SystemExit` si groupe inconnu, booléen mal typé, couleur non hexadécimale) et l'injecte dans `catalog.js`. Fichier absent : les défauts intégrés s'appliquent. |

En résumé : **les contrats ODCS gouvernent tout** ; les deux YAML de la racine sont créés par du code (`make index`, `make config`) ; seul `dataprodex.config.yaml` s'édite à la main après création.

## Branches

- Une branche par sujet, nommée `type/sujet` : `feat/vue-flux`, `fix/arbre-registre`, `docs/conventions`, `chore/makefile`.
- `main` reste toujours vert : `make check` et `pytest` doivent passer avant tout commit.
- Pas de `dist/` dans les commits (généré par `make catalog`, ignoré par `.gitignore`), pas d'état local (`.wrangler/`, `.vibe/`).

## Messages de commit (Conventional Commits, en français)

Format : `type(périmètre): sujet à l'impératif` (≤ 72 caractères), corps en puces si besoin du *pourquoi*.

Types : `feat` (fonctionnalité), `fix` (correction), `docs`, `test`, `chore` (outillage, build), `refactor`.
Périmètres usuels : `catalogue`, `lineage`, `index`, `config`, `validation`, `a11y`.

Exemple :

```
fix(catalogue): barre de gauche visible sur le registre

- #tree s'affiche aussi sur ?view=contracts, pas seulement sur les pages contrat
- le réglage Raw sources in tree ne porte que sur la vue business flow
```

## Avant de proposer une modification

1. `make check` — schéma ODCS + lineage strict (L001–L023, l'index doit être à jour), en un seul process.
2. `pytest` — tests Python (`tests/`).
3. `make catalog` puis un coup d'œil au site généré ; `make test` pour tout enchaîner.
4. Modifier un flux métier : éditer `docs/flows.yaml` et/ou déplacer le contrat dans `contracts/customer/<flux>/`, puis `make index` avant de committer (sinon L023 bloque).

## Performance des commandes (grands corpus, 500–10 000 contrats)

Les outils partagent un cache local contenu-adresse, `.cache/dataprodex/` (jamais commis) :
un contrat modifié — ou un schéma modifié — est seul retraité, les autres sont relus depuis
le cache. L'invalidation est automatique (empreinte SHA-256 du contenu), les entrées périmées
sont supprimées à chaque parcours complet.

L'essentiel en trois lignes :

- Désactiver le cache (diagnostic, mesure) : `DATAPRODEX_NO_CACHE=1 make check`.
- Déplacer le cache (poste Windows verrouillé, dossier synchronisé/quotaé) :
  `DATAPRODEX_CACHE_DIR=<chemin>`.
- Sans `make` (PowerShell) : `python -m tools.check` depuis la racine du projet.

Détails complets — causes mesurées, quatre leviers, postes verrouillés, runners CI,
garanties : **`docs/performance.md`**.
