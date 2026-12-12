# Mode SaaS — comparatif des trois lectures, sans trancher

- **Statut** : comparatif. Aucun choix n'est fait ici ; ce document pose les trois lectures de
  « un truc en mode SaaS » côte à côte pour permettre la décision.
- **Date** : 2026-12-05
- **Contexte** : spec périmètres v2.2 (`2026-12-05-perimetres-et-acces-design.md`), ADR-0002.
- **Règle du jeu** : deux lectures sont conformes aux principes fondateurs, une ne l'est pas.
  Ce document ne maquille pas la troisième : il dit ce qu'elle brise, et ce qu'elle coûte.

## 1. Les trois lectures

| | 1. Build-as-a-service | 2. Hébergement géré | 3. Vrai SaaS applicatif |
|---|---|---|---|
| Une phrase | « Connecte ton dépôt de contrats, on construit et on publie tes sites de périmètres » | « On opère tes sites statiques, chacun derrière ton IdP » | « Crée un compte, dépose tes contrats, utilise le catalogue en ligne » |
| Ce qui tourne au runtime | rien — des fichiers statiques | rien — des fichiers statiques | un backend multi-tenant, des sessions, une base |
| L'identité | IdP du client, proxy | IdP du client, proxy | le SaaS lui-même |
| Où vivent les contrats | dépôt du client, toujours | dépôt du client, toujours | chez l'opérateur |
| Conforme aux principes 2, 4, 5 | **oui** | **oui** | **non** (dérogation à écrire dans un ADR séparé) |
| Ce qui change dans le produit | rien : le manifeste et les adaptateurs de la v2.2 sont le contrat d'intégration | rien : les lots 0-4 suffisent | tout : le produit actuel devient un front ; le backend est un produit neuf |

## 2. Comparaison sur les dimensions qui décident

| Dimension | Build-as-a-service | Hébergement géré | Vrai SaaS |
|---|---|---|---|
| **Effort avant le premier client** | M : un pipeline (CI) + le runbook §9.0 du client ; les lots 0-4 de la spec restent le socle | M : les lots 0-4 + une main d'ops par client | L : backend, tenancy, comptes, facturation, conformité — un autre produit, un autre dépôt |
| **Ce que l'opérateur voit des données du client** | les métadonnées des contrats **au build** (transit) ; atténué si le build tourne dans le dépôt du client (CI de son repo, self-hosted runner) | les fichiers publiés, donc le périmètre de chaque site — pas les contrats privés hors périmètres | **tout**, en continu : contrats, contenus, usages |
| **Le principe 4 (« marcher chez un adoptant »)** | tenu : le client garde ses contrats, son IdP, son dépôt | tenu, à une condition : chaque client garde son compte d'hébergement | rompu : « nos serveurs, vos contrats » |
| **Le « 0 €/mois » du produit** | intact pour le client (il peut toujours s'auto-héberger) ; l'opérateur, lui, facture l'opération | idem | détruit pour tous : la valeur structurante du produit (« a catalog that costs nothing to run ») disparaît de la vitrine |
| **Économie unitaire** | temps de build + hébergement par client ; le client peut repartir (pas de lock-in) | idem + votre temps d'ops, qui est le vrai coût | infra + développement + support + conformité ; à amortir sur des clients qui n'existent pas encore |
| **Le piège du comptage** | — | **les utilisateurs se comptent par compte d'hébergeur** : mututaliser N clients sur un seul compte fait payer chaque lecteur de chaque client (≈ 7 $/utilisateur/mois au-delà de 50, relevé du 2026-12-05) ; la sortie est *bring your own account* — chaque client apporte son compte, l'opérateur n'en devient que l'intégrateur | facturation par tenant, à inventer |
| **Risque principal** | confiance : les contrats passent par le build → documenter le transit, offrir le mode « build dans ton repo » | on-call, N IdP à comprendre, support non technique | avant même le coût : **il n'existe aucun adoptant** (`PRODUCT.md`, « Evidence on Hand ») — bâtir un SaaS avant la première adoption inverse l'ordre du risque ; et le positionnement actuel (« declared, not run », lecture seule, statique) est structurellement inimitable par un SaaS, c'est-à-dire que le SaaS détruit ce qui différencie |
| **Scalabilité** | linéaire en clients, scriptable (manifeste) | linéaire, plafonnée par le temps d'ops humain | exponentielle en complexité (tenancy, isolation, facturation, SLA) |
| **Reversibilité pour le client** | totale : il garde repo, contrats, IdP, et peut publier lui-même | totale : les sites sont les siens | faible par construction |
| **Ce qu'il faut écrire dans le dépôt** | rien (le pipeline vit côté client ou dans un service d'intégration ; la spec actuelle suffit) | rien | tout le backend — la spec actuelle ne couvre pas ce périmètre |

## 3. Ce que les trois modèles ont en commun — et pourquoi le choix peut attendre

Le socle est identique : **les lots 0 à 4 de la spec périmètres**. Dossiers par périmètre,
manifeste, adaptateurs, `access.yaml`, recette §9.3. Aucun des trois modèles ne commence avant
ce socle, aucun ne l'invalidé après. Autrement dit : la décision « mode SaaS » n'est **pas un
prérequis du chantier** — le chantier est le prérequis de la décision. Construire les lots
0-4 pour un seul adoptant (toi, la démo) laisse les trois portes ouvertes et n'engage rien.

## 4. La preuve disponible, parce qu'elle commande l'ordre

`PRODUCT.md` le dit sans détour : aucun adoptant, aucun témoignage, aucun benchmark. Trois
conséquences honnêtes :

1. Le modèle 3 (vrai SaaS) se bâtirait sur une demande non prouvée — c'est le risque
   maximale, pas le minimum.
2. Les modèles 1 et 2 sont des **ventes d'opération** : ils se testent sur le premier adoptant
   réel, au moment où il demande de l'aide pour déployer. C'est le signal, pas une hypothèse.
3. Le signal d'entrée du modèle 3 serait observable : plusieurs adoptants qui refusent
   d'héberger et demandent un service géré. Il n'existe pas encore.

## 5. Chiffres cités et leur statut

| Chiffre | Statut |
|---|---|
| ≈ 7 $/utilisateur/mois au-delà de 50 utilisateurs (offre gratuite du proxy d'identité) | relevé le 2026-12-05 sur la page tarifaire Cloudflare, à reconfirmer avant publication |
| Temps de build et de publication à N périmètres | à mesurer au lot 0, aucune valeur avancée ici |
| Coût du backend du modèle 3 | volontairement absent : estimer le coût d'un produit qui contredit les principes avant d'avoir décidé de le faire serait déjà l'avoir commencé |

## 6. Si le choix tombe quand même maintenant

| Choix | Ce que j'écris ensuite | Ce que je refuse d'écrire avant confirmation |
|---|---|---|
| Modèle 1 | une spec du pipeline (déclencheur, secrets, transit des métadonnées, mode « build dans ton repo ») | un backend |
| Modèle 2 | un runbook d'exploitation multi-clients (onboarding, on-call, bring-your-own-account, revue d'accès) | un backend |
| Modèle 3 | un ADR de dérogation explicite (principes 2, 4, 5), un autre dépôt, et une spec de produit neuf — avec la mention de l'écart dans chaque résumé | la dérogation silencieuse : aucun « mode SaaS » ne sera glissé dans la spec actuelle |

Dans tous les cas, l'étape suivante du dépôt reste la même : **lot 0**. Il est commun aux trois
futurs, et il est le seul travail dont personne ne regrette l'exécution.
