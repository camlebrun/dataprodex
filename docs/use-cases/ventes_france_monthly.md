# Use case : ventes en magasin en France (`ventes_france_monthly`)

## Sponsor

Direction commerciale France (cas fictif). Équipe propriétaire : `team-customer`.

## Décision supportée

Piloter les magasins français : lesquels progressent, lesquels reculent.

## Consommateurs

Direction commerciale France et responsables de magasin habilités.

## Marquage

L'objectif par magasin (`store_target_amount`) porte `ec_c3` (contrôle export). Le marquage est posé à la source (`raw__targets__finance`) et transmis jusqu'ici. Le chiffre d'affaires réalisé n'est pas marqué. C'est un exemple de démonstration : il ne correspond à aucune réglementation réelle.

## Limites assumées du lot 1

Le web n'est pas inclus : ses ventes n'ont pas de magasin.
