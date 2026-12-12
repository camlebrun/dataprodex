# ADR-0004 — KPI gouverné : Ossie seul, ODPS seul, ou les deux

- **Statut** : Accepté (propriétaire, 2026-12-07)
- **Date** : 2026-12-07
- **Liens** : ADR-0003 (metric layer Ossie),
  `.kiro/specs/metric-layer-ossie/recherche.md`,
  [dbt : Ossie semantic layer documents](https://docs.getdbt.com/docs/build/ossie-semantic-models?version=2)
- **Méthode** : recherche documentaire du 2026-12-07 sur les dépôts, schémas et documentations
  cités en fin de document. Les schémas ODPS 4.1 et 4.2 ont été exécutés (jsonschema). Les autres
  faits sont lus, et la source de chacun est donnée.

## Décision

1. **Formats de métriques** : couche sémantique dbt ou Apache Ossie, une seule source par métrique.
   Lus : YAML dbt ([spec](https://docs.getdbt.com/docs/build/semantic-models?version=2)), Ossie
   `0.3.0.dev0`, Ossie `0.1.0`/`0.1.1` en JSON
   ([dossier `osi/` de dbt](https://docs.getdbt.com/docs/build/ossie-semantic-models?version=2)).
   Ni ODPS 4.2 ni ODPS Bitol pour l'instant.
2. **Exigence** : le catalogue ne fabrique aucune variante non déclarée. Le composeur est
   supprimé. Une variante légitime est une métrique déclarée, relue par pull request. Une requête
   écrite hors du catalogue reste possible, et l'outil ne le voit pas.
3. **La fiche dit** la table, les colonnes et leur classification, la formule déclarée, les
   précautions du contrat et les colonnes personnelles de la table. Un bouton copie la formule seule.
4. **Entrepôts** : BigQuery, Snowflake, PostgreSQL, ClickHouse (Databricks conservé).
5. **Propriétaire** : `config.meta.owner` quand dbt le déclare, sinon « not declared ». Jamais
   l'équipe du contrat par défaut.
6. **Doublons** : lot suivant, en commande utilisable dans la CI de l'adoptant. Même nom avec des
   formules différentes, ou même formule sous deux noms. La comparaison de texte et de colonnes ne
   prouve pas l'équivalence, et l'écran le dit.

| Élément | État au 2026-12-07 |
|---|---|
| Retrait du composeur, fiche métrique, entrepôts, trois formats | Codé, testé, non commité |
| Propriétaire, bouton « copier la formule », modèle fautif écarté, doublons | À faire |
| Essai sur un entrepôt et un projet dbt réels | À faire |

Tâches : `.kiro/specs/metric-layer-ossie/tasks.md`. Note produit :
`docs/superpowers/specs/2026-12-07-metriques-note-produit.md`.

## Contexte

Le propriétaire a posé deux exigences le 2026-12-07 :

1. **Savoir quelle table et quelles colonnes servent au calcul** d'un KPI.
2. **Le catalogue ne doit pas permettre de dériver un KPI.** Le composeur « Build your query »
   (onglet Metrics) permettait de choisir un découpage, un filtre et une maille de date, puis de copier
   la requête. Chacun repart ainsi avec sa propre variante de « Net revenue », que personne n'a
   définie ni relue.

La question d'ODPS est donc rouverte, alors que l'ADR-0003 l'avait écartée.

## Constat commun : aucun standard n'empêche la dérive

- **Ossie** n'a aucune propriété pour restreindre les dimensions d'une métrique ou interdire un
  découpage. Un filtre peut être figé dans l'expression (`FILTER (WHERE …)`,
  `core-spec/expression_language.md`), mais aucune propriété dédiée ne l'impose. Une métrique se
  découpe par tout champ atteignable via les relations (`core-spec/wide_table_semantics.md`, §5.3).
  `extended_metadata.hidden` est explicitement « not access control » (`core-spec/ossie-schema.json`,
  commit `66438e7`).
- **ODPS** (4.1 et 4.2) et **ODCS 3.2.0** n'ont rien de tel non plus.
- **Outils établis** : dbt/MetricFlow, Cube et Looker s'appuient sur un nom unique, des filtres
  fixés dans la définition de la mesure et une revue Git. DataHub et OpenMetadata ajoutent un
  propriétaire (et des relecteurs pour OpenMetadata) ; DataHub déclare aussi la dépréciation. Le seul modèle de verrouillage trouvé est Tableau Pulse : les
  filtres de définition sont fixes, les dimensions ajustables forment une liste fermée, et
  l'édition de la définition peut être restreinte par un administrateur.
- **Retours d'expérience** : Airbnb (Minerva) décrit des définitions en code, relues ; Uber
  (uMetric) une définition unique par métrique, validée par des comités ; LinkedIn (UMP) une source
  unique. Uber laisse le consommateur choisir dimensions et filtres à l'exécution, et compose les
  ratios à partir de métriques existantes. Ces retours sont décrits par les entreprises
  elles-mêmes : aucun ne mesure l'effet sur la dérive. Une opinion (Stancil, 2021) signale un risque
  qui vise directement le retrait du composeur : faute d'accès depuis SQL à la couche de métriques,
  l'analyste recrée la métrique à la main.

**Conséquences, quelle que soit l'option :**

1. Le composeur est supprimé.
2. Une variante légitime devient une métrique déclarée, avec son nom, relue par pull request.
3. Le catalogue cesse de produire des variantes, mais n'empêche personne d'en écrire une dans
   l'entrepôt. L'écran ne promet pas davantage (principe « Ne jamais rassurer à tort »).

## Ce que disent les standards (état au 2026-12-07)

| | Ossie `0.3.0.dev0` | ODPS 4.2 (Linux Foundation) | ODCS 3.2.0, mesures |
|---|---|---|---|
| Publication | Brouillon non publié, « do not depend on this version in production ». Seul tag : `osi-0.1.1-rc1`. Aucune release planifiée trouvée | « Production Version » sur le site (26 oct. 2026). Aucun tag ni release GitHub | Publié le 2026-09-08 |
| Table lue | `datasets[].source` (table physique ou requête) | Non : les KPI sont au niveau produit | Oui : l'objet de schéma qui contient la mesure |
| Colonnes lues | Dans les expressions, à analyser ; aucun lien structuré | Non | Dans `transformLogic`, à analyser ; `transformSourceObjects` liste des objets |
| Formule | `metrics[].expression` (multi-dialecte) | `calculation` : texte libre, « Human-readable formula » ; un objet est rejeté | `transformLogic` |
| Propriétaire | Non (issue #305 ouverte, sans réponse) | `KPI.owner`, texte libre | Non au niveau colonne ; `team` au niveau contrat |
| Unité | Non (discussion #42, sur la feuille de route, sans décision) | `unit`, texte libre, requis | Non relevé |
| Cible, sens | `desired_direction` seulement | `target` requis, `direction` (enum), `timeframe` | Non |
| Dimensions autorisées | Non | Non | Non (`semanticType: dimension` est un rôle, il ne restreint rien) |
| Lien au contrat ODCS | Aucun dans la spec. Discussion #128 close sans décision. Notre jointure par `source` est une convention de dataprodex | `product.contract` : un contrat en 4.1, des profils nommés ou un package référencé (`default` requis) en 4.2 | Natif |

ODPS Bitol 1.1.0 (même fondation qu'ODCS) n'a aucun champ KPI, metric, objective ou target. Il
se relie aux contrats par `outputPorts[].contractId`.

### Faits ODPS vérifiés par exécution (schémas 4.1 et 4.2, résultats identiques)

- `productStrategy` exige `contributesToKPI` et `productKPIs`. Un KPI exige `id`, `name`, `unit` et
  `target`. Chaque `productKPIs[]` exige en plus `calculation`.
- La FAQ officielle (`odps-knowledge-base/faq/productKPIs.md`, qui traite la 4.1) dit
  `productKPIs` et `calculation` optionnels, contrairement au schéma : on se fie au schéma.
- `productStrategy.status` accepte `Achieved` et `Partially Achieved`. C'est le statut de la
  stratégie, une valeur constatée que dataprodex ne pourrait pas afficher sans contredire
  « Declared, not run ».
- Les clés inconnues sont acceptées. Un champ `table` ou `columns` ajouté à un KPI passe la
  validation, mais aucun outil ne sait le lire.
- La forme 4.1 de `product.contract` n'est plus valide en 4.2 (migration vers `contract.default`).

### Usage observé

- **KPI ODPS** : `Accenture/odps-python` (validation). OpenMetadata importe ODPS 4.1, mais son
  `odpsProductStrategy` réduit les KPI à des objets libres. `gh search code contributesToKPI` ne
  remonte que de petits dépôts de démonstration. Aucun catalogue ne les affiche, et aucun usage
  réel de cibles attachées à des data products n'a été trouvé.
- **Ossie** : `apache/ossie-converters` vise `0.3.0.dev0` dans une trentaine de convertisseurs (dbt, Cube, Snowflake,
  LookML…). Le paquet `apache-ossie` n'est pas publié sur PyPI. Les convertisseurs gardent la
  description. Un propriétaire ne survit que dans `nonportable_extensions` (dbt, Holistics), donc
  pas de façon portable.

## Options

### A. Ossie seul (retenue, étendue aux fichiers dbt)

La fiche métrique montre la table, les colonnes et leur classification, la formule, les tables en
aval et les précautions d'usage du contrat. Plus de cases, de filtre ni de requête à composer.

- **Pour** : répond à l'exigence 1 avec ce qui existe (`tools/metrics.py` résout les colonnes et
  l'aval). Une seule source pour la formule, ce qui correspond au consensus des retours
  d'expérience. Une métrique peut lire plusieurs datasets reliés. Les convertisseurs permettent à
  un adoptant d'exporter ses métriques dbt ou Cube.
- **Contre** : ni propriétaire, ni unité, ni cible, ni version de métrique, et rien n'est décidé
  côté Ossie. Le format est un brouillon qui peut changer. Le lien aux contrats est notre
  convention, pas celle d'Ossie.

### B. ODPS 4.2 seul

La metric layer Ossie est retirée ; chaque produit déclare ses KPI dans un fichier ODPS.

- **Pour** : propriétaire, unité, cible, sens et échéance. Version déclarée « production ».
- **Contre** : **ne répond pas à l'exigence 1.** `calculation` est du texte libre et le KPI ne
  désigne ni table ni colonne : pas d'aval ni de classification. Aucun catalogue ne l'affiche
  aujourd'hui. Le schéma et la FAQ se contredisent. Le travail Ossie (module, 20 métriques, tests)
  est perdu.

### C. Ossie et ODPS

Ossie porte la formule et ses colonnes, ODPS la cible, l'unité et le propriétaire.

- **Pour** : couvre tous les champs.
- **Contre** : `calculation` est requis par le schéma (vérifié), donc la formule est écrite deux
  fois. Cela crée une seconde source de définition du KPI, exactement le risque que décrivent les
  retours d'expérience. Mettre le nom de la métrique Ossie dans `calculation` serait une
  convention maison que rien ne vérifie, ce que l'ADR-0003 interdit. Deux fichiers par produit. Le
  besoin de cible n'est pas démontré : aucun comité ne la demande, et aucun usage n'a été trouvé.

### D. Mesures ODCS 3.2.0 (apparue pendant la recherche)

La RFC-0034 « Measures and Dimensions », approuvée dans ODCS 3.2.0, permet de déclarer une mesure
dans le contrat : `semanticType: measure`, avec la formule dans `transformLogic`.

- **Pour** : standard publié, même maison que les contrats, pas de second format. La table est
  donnée par construction.
- **Contre** : une mesure appartient à une table ; les jointures et grains passent par
  `customProperties`, donc par des clés maison. Les colonnes lues restent à extraire du texte. Pas
  de propriétaire ni de cible. Aucun convertisseur depuis dbt ou Cube n'a été cherché.
  L'ADR-0003 l'avait écartée parce qu'elle « décrit une colonne, pas une métrique réutilisable
  avec ses jointures ».
- **Rôle proposé** : solution de repli si Ossie casse sa forme ou n'aboutit pas, pour les
  métriques qui lisent une seule table.

## Architecture

Données en central (ODCS), règles de calcul par domaine (dbt ou Ossie).

### Alimentation depuis dbt et multi-dépôt

```
dépôt domaine A (dbt) ── YAML sémantique ──┐
dépôt domaine B (sans dbt) ── Ossie ───────┼──> build du catalogue ──> fiches
dépôt central ── contrats ODCS ────────────┘
```

- La collecte des fichiers relève de la CI de l'adoptant. Deux modèles Ossie de même nom font
  échouer le build (`S004`).
- Le YAML sémantique dbt est lu directement : aucun export n'est nécessaire.

#### Ossie vu par dbt ([doc](https://docs.getdbt.com/docs/build/ossie-semantic-models?version=2), lue le 2026-12-07)

| Sujet | dbt | Conséquence pour dataprodex |
|---|---|---|
| Versions de dbt | 1.12 ; « v2 support is coming soon » | Un adoptant en v2 n'a que le YAML dbt |
| Versions Ossie | `0.1.0` ou `0.1.1`, sinon erreur de parsing | dataprodex lit les deux ; dbt, lui, ne lit pas la `0.3.0.dev0` |
| Format et place | `.json` dans `osi/` (ou `osi-paths`) | Lus par dataprodex (`tools/metrics_ossie01.py`) ; seul le dialecte `ANSI_SQL` est analysé |
| `source` | `database.schema.alias` d'un modèle dbt ; ni source, ni seed, ni snapshot, ni table externe | Le nom qualifié correspond à notre jointure, hors ClickHouse (`database.table`) |
| Packages | Fichiers Ossie des dépendances ignorés | En multi-dépôt, dbt ne les agrège pas : la collecte se fait au build du catalogue |
| Éléments non pris en charge | Abandonnés avec l'avertissement `I078` | Des métriques peuvent manquer sans erreur |

Dans l'autre sens, dbt 1.12 écrit `target/osi_document.json` à partir des semantic models natifs
([artefact](https://docs.getdbt.com/reference/artifacts/sl-manifest#osi-document)) ; la version
Ossie produite n'est pas documentée. **Non essayé.**

- Une métrique à cheval sur plusieurs projets dbt n'est pas prise en charge, et la référence entre
  projets exige un plan Enterprise.

## Conséquences

- Un modèle fautif ne doit plus arrêter le build de tous : il sera écarté et signalé.
- L'ADR-0003 est complété par celui-ci. Deux de ses phrases sont à corriger : il n'y a pas de
  version `0.3.0-incubating` annoncée, et pas de release `0.1.1` publiée (seul le tag
  `osi-0.1.1-rc1`). La jointure par `datasets[].source` est une convention de dataprodex.
- Dimensions autorisées par métrique : aucun des formats ne les déclare, elles ne sont pas affichées.

## Niveau de preuve

Aucun adoptant, aucune mesure d'usage. Les retours d'expérience sont décrits par les entreprises
elles-mêmes, sans évaluation de leur effet. La littérature évaluée par les pairs (Diamantini 2025,
Maté 2017) établit seulement que l'écart entre la définition métier et son implémentation produit
des incohérences.

## Conditions de réexamen

- Ossie ajoute propriétaire (#305), unité (#42) ou certification (#53) : mettre à jour la fiche.
- Ossie change de forme ou publie une release : revoir le module `tools/metrics.py`. Le figement à
  `66438e7` est encore le dernier commit au 2026-12-07, mais le dépôt change chaque jour.
- Un comité ou un adoptant demande des cibles par produit : réexaminer C. La formule resterait
  doublée tant qu'ODPS ne permet pas de référencer une métrique.
- Ossie abandonne ou casse sa forme : réexaminer D.

## Sources

**Apache Ossie** (commit `66438e7`)
- <https://github.com/apache/ossie> : `core-spec/spec.md`, `core-spec/ossie-schema.json`,
  `docs/spec_changes.md`, `ROADMAP.md`
- Propriétaire : <https://github.com/apache/ossie/issues/305>
- Unités : <https://github.com/apache/ossie/discussions/42>
- Certification : <https://github.com/apache/ossie/discussions/53>
- Lien avec ODCS : <https://github.com/apache/ossie/discussions/128>
- Convertisseurs : <https://github.com/apache/ossie-converters> (commit `637375a`)

**ODPS (Linux Foundation)**
- Versions : <https://opendataproducts.org/>
- Schéma 4.2 : <https://opendataproducts.org/v4.2/schema/odps.json>
- Dépôts : `Open-Data-Product-Initiative/v4.1` et `v4.2`, fichier `source/schema/odps.json`
- FAQ : `Open-Data-Product-Initiative/odps-knowledge-base`, `faq/productKPIs.md`

**Bitol**
- ODCS 3.2.0 : `bitol-io/open-data-contract-standard`, `schema/odcs-json-schema-v3.2.0.json`
- RFC-0034 : `bitol-io/tsc`, `rfcs/approved/odcs-v3.2.0/0034-measures-and-dimensions.md`
- ODPS Bitol 1.1.0 : `bitol-io/open-data-product-standard`,
  `schema/odps-json-schema-v1.1.0.json`

**dbt**
- Ossie : <https://docs.getdbt.com/docs/build/ossie-semantic-models?version=2>
- Semantic models : <https://docs.getdbt.com/docs/build/semantic-models?version=2>
- Schéma Ossie 0.1.1 : `apache/ossie`, tag `osi-0.1.1-rc1`, copié dans `schema/ossie-0.1.1.json`

**Outils**
- dbt : <https://docs.getdbt.com/docs/build/metrics-overview>
- Cube : <https://docs.cube.dev/reference/data-modeling/measures>
- Looker : <https://docs.cloud.google.com/looker/docs/reference/param-field-filters>
- OpenMetadata : <https://docs.open-metadata.org/v2.0.x/api-reference/governance/metrics/create>
- DataHub (sa page de compatibilité vise `0.2.0.dev0` et ne lit pas encore le YAML Ossie) :
  <https://docs.datahub.com/docs/generated/metamodel/entities/metric>,
  <https://docs.datahub.com/docs/features/feature-guides/ossie-compatibility>
- Power BI : <https://learn.microsoft.com/en-us/power-bi/collaborate-share/service-endorsement-overview>
- Tableau Pulse : <https://docs.salesforce.com/tableau/current/en-us/online/pulse_create_metrics.md>

**Retours d'expérience et littérature**
- Uber : <https://www.uber.com/blog/umetric/> (2021)
- LinkedIn UMP :
  <https://engineering.linkedin.com/teams/data/analytics-platform-apps/analytics-platforms/ump>
- Airbnb : « How Airbnb Achieved Metric Consistency at Scale » (lu via un miroir, l'original
  Medium renvoie une erreur 403)
- Stancil, « Is Minerva the answer? » (2021, opinion) : <https://benn.substack.com/p/minerva-metrics-layer>
- Diamantini et al., *Semantic Models of Performance Indicators: A Systematic Survey*, ACM
  Computing Surveys, 2025 (résumé lu)
- Maté et al., *Data and Knowledge Engineering*, 2017 (résumé lu)
