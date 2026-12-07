# Guide d'utilisation du catalogue

Ce guide s'adresse aux personnes qui **consultent** le catalogue dataprodex : analystes, data stewards, décideurs métier, toute personne qui cherche une table, vérifie une donnée, revoit une classification ou lit la couche KPI. Aucune connaissance technique n'est requise.

La documentation produit complète — concepts, guides par profil, fonctionnement interne, adoption — est en anglais dans [`docs/product/`](product/README.md) ; ce guide en reste la version française.

## Le catalogue en une minute

Le catalogue recense les **data products** de l'entreprise : leurs tables, leurs colonnes, et le **lineage** — c'est-à-dire, pour chaque colonne, les colonnes amont dont elle est construite.

Une règle simple régit tout ce que vous voyez : **ce que vous voyez est ce que les contrats déclarent**. Si une arête de lineage existe, c'est parce qu'un contrat de données la déclare ; rien n'est mesuré ni observé à l'exécution.

Le catalogue est **en lecture seule** : il n'y a aucune action d'écriture, aucun bouton « modifier ». Pour changer une donnée ou sa définition, on modifie le contrat de données, puis le catalogue est reconstruit.

L'interface est en anglais ; le contenu des contrats (descriptions, finalités) reste dans sa langue d'origine.

## Trois profils, les mêmes données

Le catalogue sert trois usages, sans jamais séparer les données :

- **Analyste** — trouver la bonne table, vérifier si on peut l'utiliser, d'où viennent ses colonnes.
- **Data steward** — revoir les colonnes à examiner et tracer une classification dans le lineage ; la vue **Trace** lui est réservée.
- **Décideur métier** — parcourir la marketplace : fiches produits, questions métier des flux et couche KPI déclarée (quelle promesse, quels produits y contribuent). La couche KPI est disponible partout, pour tous les profils.

On change de profil dans **Settings**. L'accueil est **la vitrine du produit** : ce que dataprodex fait, comment il marche, ce qu'il ne fera jamais — aucune donnée des contrats n'y figure, et la page est la même pour tous. Le profil ne change que l'accès à la vue Trace (un lien de revue y mène pour le steward, sinon il ouvre la fiche de la colonne). Un analyste qui ouvre un lien vers la vue Trace obtient une page 404 explicite — c'est voulu.

## Trouver une table

### L'accueil : la vitrine

L'accueil présente le produit et propose trois entrées à égalité : **« Analyst »**, **« Data steward »** et **« Business »** — les trois mènent à un tableau de bord (`?view=home`), même URL, mêmes données, question différente. La recherche de l'en-tête (touche `/`) couvre contrats, colonnes et descriptions. Chaque affirmation de la page est vraie pour n'importe quel jeu de contrats : lineage colonne par colonne déclaré dans les contrats, classification et marquages par colonne, catalogue en lecture seule (corriger = une pull request), rien mesuré ni exécuté. Un build qui n'expose qu'un profil n'affiche qu'un bouton « Open the catalog ».

### Le tableau de bord analyste « Find the right table »

Il liste les **tables de la dernière couche** (« Analysis tables » / « Customer tables ») : le point de départ naturel d'une analyse. Pour chaque table : ce qu'elle contient, ses données personnelles déclarées, ses sources, et un lien direct vers son lineage. Sans flux métier déclaré, il propose le registre entier. Un bloc « Personal data along the lineage » montre les colonnes à données personnelles à chaque étage, des sources aux produits — chaque étage ouvre le registre réduit à lui. Les chiffres du catalogue (contrats, tables de sortie, colonnes PII directes, contrôles qualité déclarés) sont en tête, avec la mention « Declared in the contracts, nothing here is measured ».

Un bloc « Personal data along the lineage » montre combien de colonnes à données personnelles existent à chaque étage, des sources aux produits — chaque étage ouvre le registre réduit à lui.

### La recherche

Appuyez sur `/` (ou `Ctrl+K`/`Cmd+K`) de n'importe quelle page : la recherche couvre les **contrats, les colonnes et les descriptions**. On peut restreindre aux contrats ou aux colonnes seuls.

### Le registre (« All contracts »)

La vue « All contracts » liste tous les contrats. Chaque ligne indique :

| Colonne | Ce qu'elle dit |
|---|---|
| Name | L'identifiant du contrat (ex. `ventes_france_monthly`) |
| What it holds | La finalité déclarée du contrat |
| Owner | L'équipe propriétaire (ex. `team-customer`) |
| Columns | Le nombre de colonnes |
| Sensitivity | Le niveau le plus élevé du contrat, les PII directes ou pseudonymisées, le badge `Forbidden` le cas échéant, et les marquages de diffusion |
| Checks declared | Le nombre de contrôles qualité déclarés |

Cliquer sur une ligne ouvre la fiche du contrat. Les lignes portant un badge rouge `Forbidden` ont au moins une colonne classée sous sa source (voir plus bas).

## Lire la fiche d'un contrat

La fiche d'un contrat (« Model Info ») rassemble tout ce qui est déclaré :

- **Columns** — chaque colonne, sa description, sa sensibilité (C1, C2, C3, ou `TBD` si la classification n'est pas encore décidée), ses tags PII (*Direct PII*, *Pseudonymised*, *Potential PII*), et, pour le steward, un bouton *Trace this column*. Une colonne `TBD` reste hors de la requête de départ jusqu'à décision.
- **Lineage declared** — pour chaque colonne, les colonnes amont dont elle vient, avec leur type de transformation (voir les lettres ci-dessous). Avec le réglage *Show SQL* (Settings), l'expression déclarée s'affiche en dessous.
- **Quality** — les contrôles déclarés et la valeur attendue (ex. `rowCount > 0`).
- **Service levels** — les SLA déclarés.
- **Ownership and location** — domaine, flux métier, table physique, stratégie de chargement, fichier du contrat, contacts.

### La requête de départ

La fiche propose une **requête de départ** pour interroger la base de données : *Copy query* la copie, *Open in …* ouvre directement la console de la base avec les bons paramètres. La requête reflète la structure déclarée, pas le contenu réel des tables.

Si le contrat porte le badge `Forbidden`, une bannière prévient : la requête servira les données telles qu'elles sont ; corrigez le contrat avant de faire confiance au résultat.

## Suivre le lineage

La vue **Lineage** montre le graphe des contrats : qui lit qui, des sources jusqu'aux produits.

- **Un nœud par contrat**, organisé en colonnes : une colonne par couche (Sources → Core → Customer), ou par profondeur quand le catalogue est groupé par flux métier.
- **Survoler un nœud** met en évidence tout son **amont** (ce dont il dépend) et tout son **aval** (ce qui en dépend) — le reste du graphe s'estompe. Les menus restent lisibles.
- **Cliquer un nœud** ouvre sa fiche.
- Chaque colonne affichée dans un nœud porte une lettre :

| Lettre | Signification |
|---|---|
| T | Transformation : la colonne est calculée à partir d'au moins une colonne amont |
| R | Renommage : la colonne reprend une colonne amont sous un autre nom |
| P | Pass-through : la colonne est recopiée telle quelle d'une colonne amont |
| C | Création : la colonne n'a pas de lineage, le contrat la déclare lui-même |

- **Sélectionner une colonne** (depuis la fiche ou la recherche) allume, dans le graphe, le chemin de cette colonne : seules ses colonnes amont et les contrats concernés restent visibles. C'est le lineage au niveau colonne.
- Un filtre de recherche dans le lineage ne garde que les nœuds et colonnes qui correspondent.

Le même information existe toujours en texte : l'arbre de gauche et le registre reprennent toute la structure du graphe.

## Regrouper et filtrer

### Groupement : couches ou flux métier

Dans **Settings**, on regroupe le registre, l'arbre et le lineage :

- **By layer** (par défaut) : Sources → Core → Customer, une colonne par couche dans le graphe.
- **By business flow** : les produits sont regroupés par flux métier (acquisition, audiences, sales…), chacun avec sa question et son équipe. Le lineage d'un contrat devient le sous-graphe de son flux, lu par profondeur. Les contrats hors flux restent visibles dans la vue par couches.

### Filtre par système source

Sur le registre et le lineage, des cases à cocher **par source** (shopify, pos, ga4, finance…) réduisent le catalogue à la source choisie **et tout ce qui en dérive**, quel que soit le nombre de couches traversées.

### Filtre par nature de donnée

Le filtre *Data* restreint le catalogue selon la sensibilité :

| Filtre | Ce qu'il montre |
|---|---|
| All data | Tout |
| Personal data | Les contrats comportant des données personnelles |
| Potential PII | Les colonnes marquées PII potentielles — à confirmer |
| Classified (C3 and above) | Les colonnes classées C3 ou plus |
| Classification TBD | Les colonnes dont la classification n'est pas encore décidée |

Ces filtres **informent** : un marquage ou une classification dit ce qu'une donnée est déclarée être ; il ne protège rien et ne remplace pas une habilitation.

## Le métier du steward : revoir et tracer

### Les colonnes à revoir

L'onglet **Trace** (steward uniquement), ouvert sans colonne, liste les colonnes à examiner, chacune avec **son motif** :

- **Classified below its source** — colonnes déclarées sous la classification de leurs colonnes amont. Chaque ligne ouvre la trace de la colonne (la fiche de la colonne pour un analyste).
- **Classification TBD** — colonnes dont la classification n'est pas encore décidée (avis en cours) : à trancher, la trace montre l'amont pour décider.
- **Potential personal data** — colonnes à confirmer : PII potentielle déclarée mais non tranchée. La ligne ouvre la fiche à la bonne colonne.
- **Missing markings** — colonnes qui devraient porter un marquage de diffusion et ne le portent pas.

Chaque liste affiche « Nothing to review » quand il n'y a rien : une liste vide est une bonne nouvelle.

### La vue Trace

La vue **Trace** (steward uniquement) retrace une colonne à travers toutes les couches : sa classification déclarée, étage par étage, contre la classification la plus élevée de son amont.

- Le bouton *Trace this column* (fiche d'un contrat, profil steward) ouvre la trace d'une colonne.
- La trace se lit de gauche à droite, de la source au produit ; chaque étage montre la colonne correspondante et sa classification.
- Si la colonne est classée sous ses sources, une bannière rouge **Forbidden classification** l'explique en clair : « *A column cannot be classified below its sources.* » Le signal est **informatif** — il signale un problème de gouvernance à corriger dans le contrat, il n'empêche pas le catalogue de se construire.

### Les signaux Forbidden

Le badge `Forbidden` apparaît à trois endroits : sur les lignes du registre, sur les fiches de contrat, et dans l'alerte repliée du registre. Il désigne toujours la même chose : au moins une colonne est déclarée avec une classification inférieure à celle des colonnes dont elle provient. La cause est dans le contrat, pas dans le catalogue — et le catalogue ne la corrige pas tout seul.

### Les marquages de diffusion

En plus de la classification C0-C3, certaines colonnes portent un **marquage de diffusion**, posé à la source et transmis à toute colonne qui en dérive :

| Marquage | Signification |
|---|---|
| EC_C3 | Contrôle export : diffusion restreinte |
| COMEX only | Réservé au comité exécutif |

Les marquages s'affichent sur les lignes du registre et sur les fiches. Ils informent sur la diffusion prévue ; ils n'en contrôlent pas l'accès.

## Les réglages (Settings)

| Réglage | Effet |
|---|---|
| Profile | Analyste ou Data steward : change l'accueil et l'accès à la vue Trace |
| Group by | Layer ou Business flow : le groupement du registre, de l'arbre et du lineage |
| Source layer in tree | Affiche (ou non) les contrats de la couche source dans la barre de gauche, en vue flux |
| Show SQL | Affiche les expressions SQL déclarées sous les colonnes et les contrôles |

Les réglages sont mémorisés par le navigateur. Les URLs des pages restent partageables indépendamment des réglages de chacun.

## Partager une page

Chaque état de l'application a son URL : filtres, groupement, vue, colonne sélectionnée s'y retrouvent. Pour partager une recherche, un lineage filtré par source ou une trace, **copiez l'URL telle quelle** — le destinataire verra exactement la même page.

Quelques paramètres utiles à connaître :

| Paramètre | Effet |
|---|---|
| `?view=…` | Ouvre directement une vue (`contracts`, `lineage`, `trace`, `search`) |
| `?source=…` | Filtre par système source, cumulable (`?source=shopify&source=pos`) |
| `?show=…` | Filtre par nature de donnée (`personal`, `potential`, `c3` ou un marquage) |
| `?group=flow` | Regroupe par flux métier (`layer` par défaut) |
| `?as=steward` | Force le profil steward (nécessaire pour la vue Trace) |

## La vue IA (démo uniquement)

Certains déploiements activent une vue **AI powered view** : on pose une question en langage naturel, la réponse cite les pages sources du catalogue. Cette vue est optionnelle, éteinte par défaut, protégée par mot de passe et limitée en volume. Si elle est absente, c'est qu'elle n'a pas été activée — tout le reste du catalogue fonctionne sans elle.

## Ce que le catalogue ne fait pas

Pour l'utiliser en confiance, il faut savoir ce qu'il ne fait pas :

- **Il ne mesure rien.** Les contrôles qualité et les SLA sont déclarés par les contrats et jamais exécutés ; le lineage est déclaré, jamais observé.
- **Il ne protège rien.** Les classifications, profils et marquages informent sur ce qui est déclaré ; ils ne contrôlent aucun accès, et le catalogue n'a pas d'authentification.
- **Il n'écrit rien.** Aucune écriture n'est possible depuis l'interface ; toute correction passe par le contrat de données.
- **Il ne calcule pas de données.** La requête de départ reflète la structure déclarée ; les valeurs réelles vivent dans la base de données.

## Foire aux questions

**Je cherche une colonne précise mais je ne connais pas sa table.**
La recherche (`/`) couvre les colonnes et leurs descriptions ; tapez le nom, elle apparaît avec sa table.

**Une table porte un badge `Forbidden`. Puis-je l'utiliser ?**
Oui pour consulter sa fiche — mais la bannière vous prévient : au moins une colonne est mal classée par rapport à ses sources. Signalez-la au steward ou à l'équipe propriétaire ; faites corriger le contrat avant de bâtir une analyse sur la colonne concernée.

**Le lineage montre une flèche que je crois fausse.**
La flèche existe parce qu'un contrat la déclare. Le catalogue ne devine rien : la correction se fait dans le contrat, jamais dans l'interface.

**Je suis steward mais je ne vois pas la vue Trace.**
Vérifiez votre profil dans Settings, ou ouvrez le lien avec `?as=steward`. Un analyste qui atteint la vue Trace voit une page 404 : c'est le comportement attendu.

**Une page affiche 404.**
Soit l'URL désigne une vue ou un contrat inexistant, soit une vue qui n'existe pas pour votre profil. La page 404 du catalogue est stylée et explique le cas — vous n'êtes jamais devant un écran vide.
