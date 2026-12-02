---
name: value-proposition-mapper
description: Charger pour mapper les capacités de dataprodex aux difficultés de ses publics et rédiger des propositions de valeur prouvées — site vitrine, pitch deck, argumentaire — ou pour convaincre une équipe d'adopter l'outil sur ses propres contrats ODCS (« rédige les value props », « mappe les features sur les pain points », « écris le pitch »).
---

# Value proposition mapper — dataprodex

Transformer des fonctionnalités, des difficultés client et des preuves en propositions
de valeur classées, par persona.

## Personas cibles

- **Analyste self-serve** — cherche la bonne table, vérifie s'il peut l'utiliser et
  d'où viennent ses colonnes.
- **Data steward** — revoit les colonnes sous leur source, les PII potentielles et les
  marquages manquants, trace une classification dans le lineage.
- **Adoptant (équipe data)** — branche l'outil open source sur ses propres contrats
  ODCS v3.2.0 ; c'est la réussite du produit. Il règle accent, libellés de couches et
  chemins des contrats dans `dataprodex.config.yaml`, sans toucher au code.

## Déclencheurs

- On demande de mapper des fonctionnalités sur des pain points, ou d'écrire des value
  props pour un persona.
- Le site, un pitch deck ou une one-pager doit argumenter en bénéfices et non en liste
  de fonctionnalités.
- Un message existant sonne interchangeable avec un autre outil et doit être affûté.

## Workflow

1. Collecter les entrées : description de la capacité, persona(s), citations, cas,
   concurrents. Persona manquante ? Poser 2 à 3 questions sur le rôle, le déclencheur,
   l'alternative actuelle. Sources internes : `PRODUCT.md`, `docs/use-cases/`,
   `docs/business-context.md`.
2. Écrire les pain points du point de vue du client : une situation concrète par
   douleur, avec un coût tangible (temps, argent, risque). Aucun langage produit.
3. Traduire chaque fonctionnalité en capacité : ce que le client peut maintenant faire
   qui était difficile avant.
4. Matrice de mapping : tester chaque capacité contre chaque douleur, ne garder que
   les paires avec un lien causal direct. Le reste va en parking lot.
5. Rédiger 3 à 5 value props par persona avec le motif : résultat + mécanisme +
   contraste avec le statu quo.
6. Attacher une preuve : au moins un élément vérifiable par prop (démo publique,
   fait technique observable, citation, mesure). **Ne jamais inventer de preuve** :
   aucun adoptant, témoignage, benchmark ni mesure d'usage n'existe aujourd'hui ; un
   manque est marqué « preuve à collecter ».
7. Swap test : le concurrent le plus proche pourrait-il le dire mot pour mot ?
   Si oui, affiner ou couper.
8. Classer par pertinence d'adoption et différenciation ; la prop la plus forte devient
   candidate au titre.
9. Livrer les formats d'usage : titre + sous-titre pour le site vitrine, puces pour le
   pitch deck, elevator pitch en 2 phrases.

## Différenciateurs natifs — à mobiliser, pas à galvauder

- Ce que l'on voit est ce que les contrats déclarent : rien n'est mesuré ni inféré.
- Site statique sans backend ni dépendance : 0 €/mois, hébergeable sur n'importe quel
  serveur de fichiers, ou un fichier HTML unique.
- Corriger = une pull request sur les contrats ; le catalogue ne ment pas sur ce qu'il
  ne fait pas.
- Analyste et steward servis par les mêmes pages et les mêmes données.

Ne jamais transformer ces différenciateurs en promesses de protection : un profil ou un
marquage informe et ne protège rien.

## Règles de qualité

1. Le sujet de chaque prop est le client ou son résultat, jamais le produit ni une
   fonctionnalité.
2. Les adjectifs ne survivent qu'avec une preuve dans la même phrase : « open source »
   est prouvable (dépôt public) ; « simple » ou « innovant » ne le sont pas.
3. Les chiffres ne viennent que de sources fournies ; une valeur manquante est
   « preuve à collecter », jamais estimée.
4. Un seul bénéfice central par prop ; trois bénéfices dans une phrase, ce sont trois
   candidates.
5. Le résultat du swap test est documenté en une phrase par prop.
6. Titres max 10 mots, versions longues max 2 phrases, voix active. En anglais pour le
   site et l'interface ; le contenu des contrats reste dans sa langue.
7. « dataprodex » en minuscules, aucun emoji. Aucune phrase ne commence par
   « We offer » : le résultat client d'abord.

## Format de sortie

- Table de mapping : douleur / capacité / value prop / preuve / statut (vérifiée ou
  à collecter).
- 3 à 5 value props par persona : titre court (max 10 mots) + version longue
  (max 2 phrases).
- Parking lot des fonctionnalités sans douleur associée.
- Manques de preuve, avec une suggestion de sourcing pour chacun.
