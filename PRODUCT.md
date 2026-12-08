# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Deux publics à égalité :

- **Analyste self-serve** : cherche la bonne table, vérifie s'il peut l'utiliser et d'où viennent ses colonnes.
- **Data steward** : revoit les colonnes classées sous leur source, les PII potentielles et les marquages manquants, et trace une classification dans le lineage.

L'outil est destiné à être adopté par d'autres équipes, qui le branchent sur leurs propres contrats ODCS.

## Product Purpose

dataprodex lit des data contracts ODCS v3.2.0 et en construit un catalogue de data products : tables, colonnes, lineage colonne par colonne, classification. La réussite : l'outil open source est adopté par une autre équipe sur ses propres contrats. La démo publique sert de vitrine.

## Positioning

Ce que l'on voit est ce que les contrats disent. Une arête de lineage existe parce qu'un contrat la déclare ; rien n'est mesuré ni inféré. Le catalogue est un site statique généré depuis les contrats, sans backend.

## Operating Context

- Les contrats sont écrits en YAML, validés (schéma officiel et règles de lineage), puis modifiés par pull request. Le catalogue ne permet aucune écriture.
- Le build produit un site à héberger sur n'importe quel serveur de fichiers, ou un fichier HTML unique.
- L'adoptant règle la couleur d'accent, les libellés des couches, les chemins des contrats et les réglages par défaut dans `dataprodex.config.yaml`.
- Un build peut proposer les deux profils (choix dans Settings, ou `?as=steward`) ou un seul. L'accueil est la vitrine du produit, sans aucune donnée des contrats, identique pour tous ; le profil ne change que l'accès à la vue Trace (un lien de revue ouvre la trace pour le steward, sinon la fiche de la colonne).

## Capabilities and Constraints

- `make corpus FLOW=<flux>` construit le sous-corpus d'un flux métier : ses produits et tous les contrats qui les alimentent. Les consommateurs hors du flux n'y figurent pas, et la page le dit.
- Recherche sur contrats, colonnes et descriptions (`/`, `Ctrl+K`), lineage, trace de classification, signaux *Forbidden classification* (non bloquants), regroupement par couche ou par flux métier, requête de départ pour la base de données.
- Section Metrics facultative (`paths.ossie`) : modèles sémantiques Apache Ossie ou dbt lus tels quels. La fiche dit la table, les colonnes lues et leur classification, la formule déclarée (copiée telle quelle par un bouton), le propriétaire quand dbt le déclare. Le catalogue ne compose, ne découpe et ne filtre aucune métrique : une variante est une autre métrique déclarée, relue par pull request. Un modèle fautif est écarté et signalé (`--strict` pour échouer) ; `make metrics-check` signale les doublons en JSON, comparaison de texte seulement.
- Trois couches : raw (Sources), core, customer.
- HTML, CSS et JavaScript sans dépendance ni bundler, générés par Python (3.12+). Pas de backend, pas d'authentification, 0 €/mois pour la démo.
- La vue IA est optionnelle, éteinte par défaut, et réservée à la démo (elle demande une Pages Function).
- Un profil ou un marquage informe et ne protège rien : l'interface doit continuer à le dire.
- Interface en anglais ; le contenu des contrats reste dans sa langue (français dans la démo).

## Brand Commitments

- Nom : dataprodex, en minuscules.
- Un seul accent, `#4b2fbf` par défaut (configurable par l'adoptant). Pas de seconde couleur de marque ni de dégradé.
- Deux familles : IBM Plex Sans et IBM Plex Mono (SIL OFL).
- Style plat : bordures 1 px, petits rayons, pas d'ombre sur les logos.
- Un seul logo, le signe « o » (l'anneau et sa flèche) : du favicon aux grandes surfaces, jamais d'emblème concurrent.
- Référence : `tools/catalog_v2/brand.html`. La cible et les attributs de marque qui y figurent en pied de page restent à valider.

## Evidence on Hand

- 26 contrats de démonstration (`contracts/`), enseigne omnicanale fictive (`docs/business-context.md`).
- Des modèles sémantiques de démonstration (`docs/semantic/` : Ossie `0.3.0.dev0`, YAML dbt 1.12), joints aux tables core : formules déclarées, colonnes lues, aval, propriétaire déclaré côté dbt. La démo déclare volontairement les mêmes métriques deux fois (Ossie et dbt) — choix du propriétaire, contraire à « une seule source par métrique » (ADR-0004) — et la section doublons les affiche. Rien n'a été exécuté sur un projet dbt réel ni sur un entrepôt réel.
- Fiches d'usage (`docs/use-cases/`), flux (`docs/flows.yaml`), marquages (`docs/markings.yaml`), synonymes (`docs/synonyms.yaml`).
- Inventaire et limites de la démo : `docs/demo-lot1.md`. Démo publique : https://demo-dataprodex.camillelebrun.fr
- Aucun adoptant, témoignage, benchmark ni mesure d'usage : ne pas en inventer. Les notes de « juges » dans les specs viennent d'agents simulés, pas d'utilisateurs.

## Product Principles

1. Fidélité aux contrats : n'afficher que ce qui est déclaré ou calculé au build depuis les déclarations.
2. Ne jamais rassurer à tort : dire ce que l'outil ne protège pas et ne mesure pas.
3. Servir analyste et steward avec les mêmes pages et les mêmes données.
4. Marcher chez un adoptant : rien de propre à la démo ne doit être nécessaire au fonctionnement.
5. Rester livrable en fichiers statiques, sans dépendance ni coût.

## Accessibility & Inclusion

WCAG 2.2 AA : parcours au clavier seul, focus conservé, contrastes vérifiés, utilisable à 390 px de large.
