# Use case : synthèse du comité exécutif (`comex_monthly`)

## Sponsor

Secrétariat du comité exécutif (cas fictif). Équipe propriétaire : `team-customer`.

## Décision supportée

Arbitrer le budget publicitaire au regard du chiffre d'affaires du mois.

## Consommateurs

Les membres du comité exécutif uniquement.

## Marquage

L'objectif de chiffre d'affaires (`revenue_target_amount`) porte `comex_only` : diffusion réservée au COMEX. Le marquage est posé à la source (`raw__targets__finance`) et transmis jusqu'ici. Le chiffre d'affaires réalisé n'est pas marqué. C'est le cas de démonstration d'une diffusion restreinte.

## Limites assumées du lot 1

Aucune habilitation n'est appliquée par le dépôt ni par le catalogue : le marquage informe, il ne protège pas.
