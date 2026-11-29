# Catalogue v2 : viser 10/10

## Intention

Le jury de 7 agents donne 5,2/10 (data steward 4,5 ; marketplace, CDO, métier 5 ; self-serve, UI/UX 5,5 ; SaaS 6) et le CDO juge la démo « pas montrable ». Cette note traite tous leurs constats.

**Ce que « 10/10 » veut dire ici.** Une note d'agent n'est pas une mesure : elle varie d'un passage à l'autre, et trois juges sont des simulations. La cible vérifiable est : **tous les critères d'acceptation ci-dessous passent**, puis une réévaluation sans aucun constat Bloquant ni Important et une note d'au moins 9 par juge. Un 10/10 n'est pas garanti.

## Contraintes

Site statique, sans backend ni authentification, 0 €/mois, sans dépendance JavaScript. La v1 Colibri ne change pas.

## Non-objectifs

Droits d'accès réels, workflow d'approbation, exécution des contrôles, fraîcheur mesurée, usage. Ils relèvent d'IAM BigQuery et d'un outil de tickets : la page le dit au lieu de les simuler.

## Approches

| Approche | Contenu | Verdict |
|---|---|---|
| A. Corriger les défauts | lots 1 et 2 | démo sûre, parcours incomplet |
| **B. Catalogue complet statique** | lots 1 à 5 | **retenue (proposition)** |
| C. Ajouter un backend | accès, approbations, mesures | écartée : coût, authentification, hors démo |

## Décision à valider : les marquages

Les marquages sont contournables : le montant marqué reste lisible ailleurs.

- Poser le marquage sur `core__sales_events.amount_eur` le propagerait à presque tous les chiffres d'affaires : plus rien ne serait interrogeable. Ma recommandation précédente (« marquer à la source ») était donc mauvaise sur cette colonne.
- **Proposition :** marquer des données réellement distinctes. Nouvelle source `raw__targets__finance` (objectifs fictifs) → `core__targets` → `comex_monthly.revenue_target_amount` (`comex_only`) et `ventes_france_monthly.store_target_amount` (`ec_c3`). Le chiffre d'affaires réalisé redevient non marqué. Le marquage est posé à la source et se propage.
- Conséquence : 15 raw, 6 core, 5 customer ; `validate_lineage.py`, `CODEOWNERS`, README et conventions à mettre à jour.

## Lot 1 : justesse (Bloquant)

| Constat | Travail | Critère d'acceptation |
|---|---|---|
| Marquage non transitif | niveau et marques effectifs calculés dans l'ordre du lineage | test à deux sauts : la 3e colonne est signalée et exclue |
| Contournement | données marquées distinctes (ci-dessus) | aucune requête proposée ne contient une colonne descendant d'une colonne marquée |
| Dernier mois seulement | filtre « dernière date » réservé aux instantanés, déclarés par `customProperties.snapshotColumn` | `kpis_monthly` sans filtre ; `audiences` filtré |
| `pii_potential` | exclu des requêtes avec sa raison, documenté dans les conventions | `event_params` absent des requêtes |
| Pseudonymisation déclarative | l'exception exige la règle de hachage canonique | une copie d'e-mail taguée `pseudonymized` est signalée |
| Marquages hors CI | nouvelle règle dans `validate_lineage.py` | un marquage perdu fait échouer `make check` |
| Filtres et jointures non couverts | limite écrite dans Doc | phrase présente |

La règle de classification reste non bloquante (démo `kpis_monthly`).

## Lot 2 : crédibilité

- Bandeau permanent « Demo: fictitious organisation and data ».
- Alerte de `kpis_monthly` suivie de « Intentional, for the demo ».
- « Informs, does not protect » sur chaque fiche marquée et dans la fenêtre de requête, avec le motif.
- `EC_C3` accompagné de « handling marking, not level C3 » et d'une légende C0 à C3 sur l'accueil.
- `docs/markings.yaml` gagne `definition`, `owner`, `audience`, `review_date`, affichés en fiche.
- Date de génération et SHA du commit en pied de page.
- `conventions.md` aligné sur la règle de classification affichée.

## Lot 3 : décider et obtenir

- **Quel chiffre d'affaires ?** `kpis_monthly` est la référence (proposition). Chaque fiche porte « Revenue figures » : périmètre, écarts avec les autres tables, provisoire ou figé. Source : `docs/use-cases/`.
- **Puis-je l'utiliser ?** Encart en tête : public autorisé, valideur, contact.
- **Request access** : lien `mailto:` prérempli (table, finalité, durée), y compris quand aucune requête n'est proposée. Contacts cliquables.
- Résumé en tête : fréquence, latence déclarée, responsable, version.
- Contexte métier porté à cinq besoins.
- Requête : période modifiable en commentaire, rappel des limites.

## Lot 4 : trouver et naviguer

- Recherche mot à mot, insensible aux accents et apostrophes, synonymes dans `docs/synonyms.yaml` (« CA » = « chiffre d'affaires »). Résultats cliquables jusqu'à la colonne ; active sur tous les onglets ; `q` et `show` dans l'URL.
- Trace et Lineage sans contrat : l'arborescence et la recherche permettent d'en choisir un.
- Accueil : trois entrées par tâche (trouver une donnée, vérifier sa sensibilité, tracer une colonne). Ce ne sont pas des questions pré-répondues.
- Barre interne du Doc retirée.
- « What changed » : section de la page Doc générée depuis `CHANGELOG.md`.

## Lot 5 : accessibilité (WCAG 2.2 AA)

- Focus conservé après chaque action ; sur le titre après navigation ; rendu au déclencheur à la fermeture.
- Panneaux superposés et focalisés ; sur mobile, arborescence repliée et titre visible sans défiler.
- Graphe : liens à 3:1 au moins, zoom minimal 1 sous 900 px, cibles de 24 px, liste « fed by / feeds » par couche en alternative.
- Résultats de recherche et de filtre annoncés ; `dialog` nommé ; « ! » remplacé par « Forbidden » ; `lang="fr"` partout.
- Colonnes empilées avec leurs libellés sur mobile.

Critère : parcours des quatre tâches au clavier seul, scripté dans Chrome ; contrastes calculés en test.

## Avis des juges non repris (à confirmer)

| Avis | Proposition |
|---|---|
| Customer avant Sources | non : vous voulez sources, core, customer |
| Retirer la vue IA | non : vous l'avez demandée, éteinte par défaut |
| Renommer `EC_C3` | non : on l'explique (lot 2) |

Ces trois refus peuvent coûter des points auprès des juges SaaS, marketplace et CDO.

## Vérification finale

1. `make check`, tests Node et parcours Chrome (1280 et 390 px).
2. Même jury, mêmes consignes, avec en plus ce tableau d'acceptation.
3. Un essai par deux vraies personnes reste la seule validation d'usage.

## Ordre, publication

Lots 1 et 2, puis 3, 4, 5 ; un commit par lot au moins. La republication de `demo-odcs-v2` et la fusion se font sur accord explicite.

## Agents à déclarer dans Mistral Vibe

Format vérifié dans la documentation ([agents](https://docs.mistral.ai/vibe/code/cli/agents), [configuration](https://docs.mistral.ai/vibe/code/cli/configuration-reference)) : un fichier TOML par agent dans `./.vibe/agents/` ; un sous-agent a `agent_type = "subagent"` et une `description` obligatoire, son `instructions` remplace le prompt système, il rend du texte et ne peut pas interroger l'utilisateur. Vibe lit aussi `AGENTS.md` dans un dossier approuvé. Ces fichiers ne sont **pas encore créés ni essayés**.

À vérifier au premier lancement : la liste complète des noms d'outils n'est pas documentée (seuls `read_file`, `write_file`, `edit`, `bash`, `skill` sont repris ici), et rien ne dit que `read_file` sait lire une capture d'écran. Sinon les juges visuels travaillent sur le code seul, et le disent.

### `AGENTS.md` (racine)

```markdown
Catalogue v2 : frontend statique sans dépendance (tools/catalog_v2/), généré par tools/build_catalog_v2.py.
Spec : docs/superpowers/specs/2026-11-28-catalog-v2-10sur10-design.md. Suivre ses lots dans l'ordre.
- Écrire le test avant le code ; `make check` doit passer ; `make catalog-v2` pour générer.
- La v1 Colibri ne change pas. Contenu des contrats en français, interface en anglais.
- Jamais de commit, push, publication ni modification de .github/ sans accord explicite.
- Jamais `git add -A` : dépôt public, des fichiers locaux non suivis traînent à la racine.
- Après chaque lot, appeler les juges concernés et traiter leurs constats Bloquant et Important.
```

### Agent principal : `.vibe/agents/catalog-dev.toml`

Lancement : `vibe --agent catalog-dev`.

```toml
agent_type = "agent"
display_name = "Catalog dev"
description = "Implémente le catalogue v2, lot par lot."
safety = "neutral"
instructions = """
Lis AGENTS.md et la spec avant de coder. Un lot à la fois. Montre les tests qui passent avant
d'annoncer un lot terminé. Si deux essais échouent sur le même problème, arrête et demande.
"""

[tools.bash]
permission = "ask"
```

### Juges (sous-agents)

Chaque fichier reprend ce bloc commun à la fin de ses `instructions` :

```text
Lecture seule. Réponds en français. Note sur 10, 5 constats au maximum (Bloquant, Important,
Mineur) avec preuve (fichier:ligne), correction et effort S/M/L. Distingue vérifié et supposé.
Évalue aussi les critères d'acceptation de la spec qui relèvent de ton angle.
```

```toml
# .vibe/agents/judge-steward.toml  (lots 1 et 2)
agent_type = "subagent"
display_name = "Juge data steward"
description = "Après un changement de classification, marquage, requête ou contrat."
safety = "safe"
enabled_tools = ["read_file", "bash"]
instructions = """
Tu es data steward exigeant. Vérifie règle de classification, transmission des marquages et
cherche à obtenir une donnée sensible par une requête proposée (dist/catalog-v2/catalog.json).
<bloc commun>
"""

[tools.bash]
permission = "ask"
```

```toml
# .vibe/agents/judge-marketplace.toml  (lot 3)
agent_type = "subagent"
display_name = "Juge data marketplace"
description = "Après un changement des fiches produit, de l'accès ou du chiffre de référence."
safety = "safe"
enabled_tools = ["read_file"]
instructions = """
Tu es expert data marketplace. Parcours découvrir, comprendre, évaluer, demander l'accès, consommer.
<bloc commun>
"""
```

```toml
# .vibe/agents/judge-saas.toml  (lot 4)
agent_type = "subagent"
display_name = "Juge produit SaaS"
description = "Après un changement de navigation, recherche, accueil ou réglages."
safety = "safe"
enabled_tools = ["read_file"]
instructions = """
Tu es expert produit SaaS B2B data : prise en main, impasses, états vides, raisons de revenir.
<bloc commun>
"""
```

```toml
# .vibe/agents/judge-a11y.toml  (lot 5)
agent_type = "subagent"
display_name = "Juge UI/UX et accessibilité"
description = "Après un changement de tools/catalog_v2/ (HTML, CSS, JavaScript)."
safety = "safe"
enabled_tools = ["read_file", "bash"]
instructions = """
Tu es designer UI/UX, WCAG 2.2 AA : focus, clavier, mobile, graphe ; calcule les contrastes.
<bloc commun>
"""

[tools.bash]
permission = "ask"
```

```toml
# .vibe/agents/judge-selfserve.toml  (lots 3 et 4)
agent_type = "subagent"
display_name = "Juge utilisateur self-serve"
description = "Pour rejouer les quatre tâches d'un analyste. Simulation."
safety = "safe"
enabled_tools = ["read_file"]
instructions = """
Tu joues un analyste marketing : trouver le CA par magasin français, savoir si tu peux le
présenter, écrire une requête correcte, comprendre d'où il vient. Dis que c'est une simulation.
<bloc commun>
"""
```

```toml
# .vibe/agents/judge-cdo.toml  (lot 2 et vérification finale)
agent_type = "subagent"
display_name = "Juge CDO"
description = "Avant de montrer ou publier la démo. Simulation."
safety = "safe"
enabled_tools = ["read_file"]
instructions = """
Tu es Chief Data Officer : crédibilité, conformité, ce qui rassure à tort sur un site public.
<bloc commun>
"""
```

```toml
# .vibe/agents/judge-business.toml  (lot 3 et vérification finale)
agent_type = "subagent"
display_name = "Juge métier ventes"
description = "Après un changement des définitions de vente ou du contexte métier. Simulation."
safety = "safe"
enabled_tools = ["read_file"]
instructions = """
Tu es directeur commercial France, non technique : quelle table fait foi pour ton chiffre
d'affaires, ses limites, à qui tu peux le transmettre.
<bloc commun>
"""
```

`<bloc commun>` est à remplacer par le texte ci-dessus : le TOML ne sait pas l'inclure. N'appeler que les juges du lot en cours, pour limiter la consommation.

## Laissé à l'implémentation

Libellés exacts en anglais, forme du fichier de synonymes, découpage de `app.js`.
