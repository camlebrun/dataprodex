## Le client

Une enseigne de commerce omnicanal (cas fictif) : 40 magasins et une boutique web. Ses données viennent de cinq endroits.

| Origine | Ce qu'on y trouve | Contrats |
|---|---|---|
| Caisse des magasins | tickets, magasins, cartes de fidélité | `raw__…__pos` |
| Shopify | commandes, retours, clients web | `raw__…__shopify` |
| Google Analytics 4 | pages vues et achats sur le site | `raw__…__ga4` |
| Google Ads | campagnes et dépenses | `raw__…__googleads` |
| Meta Ads | campagnes et dépenses | `raw__…__metaads` |

## Ses trois besoins

| Table | Pour qui | Question posée |
|---|---|---|
| `acquisition_monthly` | acquisition payante | Combien coûte un nouveau client par campagne, et que rapporte-t-il ? |
| `audiences` | CRM et marketing | Qui cibler, exclure ou relancer, parmi les clients consentants ? |
| `kpis_monthly` | finance | Comment évoluent la base clients et le chiffre d'affaires ? |

## Le fil conducteur

`customer_key` est l'e-mail normalisé puis haché, qui relie un même client entre caisse et web. Cela reste une donnée personnelle.

## Les marquages de diffusion

En plus de la classification C0 à C3, une colonne peut porter un marquage qui limite sa diffusion (exemples fictifs).

| Marquage | Sens | Table de démonstration |
|---|---|---|
| `EC_C3` | contrôle export | `ventes_france_monthly` |
| `COMEX only` | réservé au comité exécutif | `comex_monthly` |

Un marquage se transmet aux colonnes dérivées. Il informe, il ne protège pas : les droits d'accès se règlent dans la base de données.
