## Le client

Une enseigne de commerce omnicanal (cas fictif) : 40 magasins, une boutique web, et le même client qui commence sur le web et paie en caisse. Chaque équipe y vit une question quotidienne : le marketing veut savoir quelle campagne ramène vraiment de nouveaux clients, le CRM veut cibler sans toucher un client qui a refusé, la finance veut suivre la base clients et le chiffre d'affaires, et le comité de direction suit ses propres indicateurs.

## D'où viennent les données

| Origine | Ce qu'on y trouve | Contrats |
|---|---|---|
| Caisse des magasins | tickets et lignes de ticket, magasins, cartes de fidélité | `raw__…__pos` |
| Shopify | commandes et lignes, retours, clients web | `raw__…__shopify` |
| Google Analytics 4 | pages vues et achats sur le site | `raw__…__ga4` |
| Google Ads | campagnes et dépenses | `raw__…__googleads` |
| Meta Ads | campagnes et dépenses | `raw__…__metaads` |
| Comptabilité | objectifs de CA et de magasin | `raw__targets__finance` |

## Le voyage en trois couches

26 contrats, 473 colonnes, 112 contrôles qualité déclarés.

- **Sources** : les données telles qu'importées, un contrat par table source (15 contrats). Rien n'y est nettoyé ni dédoublonné : c'est la mémoire fidèle de chaque système.
- **Core** : les objets métier consolidés — événements de vente, clients, dépenses publicitaires, campagnes, événements web, objectifs (6 contrats). C'est la mémoire commune du catalogue : un produit client y lit, il ne relit jamais les sources.
- **Customer** : les produits de données, un par décision (5 contrats). Chaque produit déclare ses colonnes, sa sensibilité et ses contrôles ; sa fiche dit le grain d'une ligne et la question à laquelle il répond.

## Trois flux métier

| Flux | Question posée | Produits |
|---|---|---|
| acquisition | Combien coûte un nouveau client par campagne, et que rapporte-t-il ? | `acquisition_monthly` |
| audiences | Qui cibler, exclure ou relancer, parmi les clients consentants ? | `audiences` |
| sales | Comment évoluent la base clients et le chiffre d'affaires ? | `kpis_monthly`, `ventes_france_monthly`, `comex_monthly` |

Le regroupement par flux se voit dans le registre et l'arbre des contrats (`?group=flow`).

## Le fil conducteur

`customer_key` relie un même client entre la caisse et le web : l'e-mail normalisé puis haché. C'est lui qui dédoublonne les ventes revendiquées par les plateformes publicitaires et qui reconnaît un nouveau client. Cela reste une donnée personnelle : 28 colonnes du catalogue sont des PII directes, d'autres pseudonymisées, et la vue Trace suit une colonne jusqu'à sa source.

## Classification et marquages

Chaque colonne porte un niveau de sensibilité, de C0 à C3. Une colonne ne peut pas être classée en dessous de ce dont elle vient — le catalogue le signale. En plus, un marquage limite la diffusion (exemples fictifs) :

| Marquage | Sens | Où le voir |
|---|---|---|
| `EC_C3` | contrôle export | `ventes_france_monthly` |
| `COMEX only` | réservé au comité exécutif | `comex_monthly` |

Un marquage se transmet aux colonnes dérivées. Il informe, il ne protège pas : les droits d'accès se règlent dans la base de données.

## Le défaut volontaire

`kpis_monthly` contient cinq colonnes classées `C1` alors qu'elles viennent de données `C2` — interdit. C'est intentionnel, pour la démo : l'alerte « Forbidden classification » apparaît sur l'accueil et la fiche du contrat, la trace d'une colonne incriminée montre le chemin jusqu'à sa source, et la requête de départ sert la table telle quelle. Corriger revient à rouvrir la pull request du contrat.

## Explorer le catalogue

- Chercher une table ou une colonne avec `/` (ou `Ctrl+K`).
- Survoler un nœud du lineage : tout ce dont il dépend et tout ce qui dépend de lui s'éclairent, le reste s'efface.
- Ouvrir un contrat pour voir ses colonnes, d'où vient chacune, et la requête de départ prête à copier.
- Le profil (Settings) bascule entre l'analyste, qui cherche la bonne table, le data steward, qui corrige les classifications, et le décideur métier, qui lit la marketplace et la couche KPI déclarée.
