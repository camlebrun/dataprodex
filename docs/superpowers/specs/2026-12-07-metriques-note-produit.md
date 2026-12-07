# Métriques dans dataprodex — note produit

Pour les PM. Validé le 2026-12-07. Détail technique : ADR-0004.

## Le problème

Un même indicateur finit calculé de plusieurs façons selon l'équipe. Les chiffres divergent, et
parfois les tendances. L'écran actuel « Build your query » aggrave le risque : chacun y fabrique sa
propre variante.

## Pour qui

| Profil | Sa question |
|---|---|
| Analyste self-serve | Comment ce chiffre se calcule-t-il, à partir de quelle table, et que ne faut-il pas faire avec ? |
| Data steward | Existe-t-il deux définitions du même indicateur ? Que touche un changement de colonne ? |

## La promesse

**Une métrique, une définition écrite, et on voit d'où elle vient.**

Ce que le produit ne fait pas : il ne calcule rien, n'exécute rien, n'accorde aucun accès, et
n'empêche personne d'écrire un autre calcul dans l'entrepôt.

## Périmètre

| Lot | Contenu | État |
|---|---|---|
| 1 | Retrait du composeur. Fiche métrique : description, table, colonnes et classification, formule, tables en aval, précautions | Fait, non publié |
| 2 | Signalement des doublons entre équipes (même nom et calculs différents, ou même calcul sous deux noms) | À construire |
| Plus tard | Arbre de métriques ; regroupement par produit et équipe | Sur demande d'un adoptant |
| Hors périmètre | Valeurs, graphiques, cibles, demande d'accès, marketplace, contexte personnalisé | |

## Comment une équipe l'alimente

- Elle a **déjà dbt** : le catalogue lit son YAML sémantique, sans lancer dbt.
- Elle **n'a pas dbt** : elle écrit un fichier de métriques (format ouvert Apache Ossie).
- Dans les deux cas, **une seule source par métrique**, modifiée par pull request.
- Sans métriques, le catalogue fonctionne comme aujourd'hui.

## Ce qu'on ne sait pas

- Aucun adoptant ni mesure d'usage. Des grandes entreprises décrivent le problème, personne n'a
  demandé cette solution.
- La lecture du YAML dbt n'a pas été essayée sur un projet réel.
- Le format Ossie est un brouillon qui peut changer.
- Les métriques de la démo ne sont pas relues.

## Comment on saura que ça sert

Test à faire auprès de trois personnes (deux analystes, un steward), après le lot 1 :

1. Retrouver sans aide la formule et la table d'un indicateur.
2. Dire une chose à ne pas faire avec ce chiffre.
3. Dire si elles reviendraient chercher une définition ici plutôt que de demander à l'équipe.

Pour le lot 2 : trouver au moins un doublon réel chez un adoptant.

## Décidé

Composeur retiré, bouton « copier la formule », propriétaire lu dans dbt sinon « not declared »,
doublons en lot suivant. Reste à nommer les trois personnes à interroger.
