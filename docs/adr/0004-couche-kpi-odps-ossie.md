# ADR-0004 — Le porteur de la couche KPI : proposition (ODPS), à trancher par le challenge

- **Statut** : **Proposé** — le propriétaire n'a **pas** choisi : ODPS 4.1, ou Ossie, ou les
  deux, ou une autre voie sont tous vivants. Ce document argumente l'option A (ODPS porteur,
  Ossie adaptateur de lecture) ; le mandat `docs/adr/0004-prompt-challenge-claude.md`
  l'attaque en premier, à armes égales avec les alternatives. Le choix sera acté sur le
  verdict du challenge, pas sur la force de cette rédaction.
- **Date** : 2026-12-07
- **Portée** : ADR-0003 (référencé, ses lots 1–5 inchangés), jointure Ossie (lot futur,
  non décidé ici), `docs/product/` (paysage à trois standards), veille Ossie
- **Spécifications analysées** : ODPS v4.1 (publiée) et Apache Ossie v0.1.1 / v0.2.0-draft
  (incubation Apache depuis le 2026-07-10 ; <https://ossie.apache.org>,
  <https://github.com/apache/ossie>)

## Contexte

L'ADR-0003 place la couche KPI dans `productStrategy` (sidecar ODPS v4.1) et assume deux angles
morts : `productKPIs[].calculation` est du texte non vérifiable, et la KPI métier
(`bizkpi-*`) n'a pas de domicile canonique — elle existe agrégée depuis les sidecars (K005
garantit la cohérence, pas la définition). Apache Ossie (ex-Open Semantic Interchange) entre à
l'Incubateur le 10 juillet 2026 : spéc déclarative YAML/JSON de **modèles sémantiques** —
datasets, champs, relations/joins, dimensions, **métriques au calcul explicite** — portée par
50+ organisations (Snowflake, Denodo, Kyvos…), spec 0.1.1 publiée, 0.2.0 en draft avec schéma
**explicitement sujet à changement avant release**. La question posée : ODPS ou Ossie porte la
couche KPI de dataprodex.

Le socle lui-même a été mis en challenge dans la même séance (ODCS vs DCS, vs Ossie comme
porteur de schéma, vs un format maison) et **maintenu par le propriétaire le 2026-12-07 :
ODCS est le socle** — les extensions restent cantonnées au mécanisme prévu
(`customProperties[].vendor`, RFC-0035). Le mandat complet du contradicteur, fondation
comprise, est dans `docs/adr/0004-prompt-challenge-claude.md`.

## Le principe qui tranche — un catalogue n'est pas un moteur sémantique

Dans toute organisation réelle, la définition d'un métrique **vit déjà ailleurs** : dbt
metrics, Cube, LookML, la couche sémantique maison. C'est là qu'elle est exécutée et testée.
Tout outil qui se met à **ré-authorer** des définitions — glossaire Collibra,_ODPS sidecar, ou
catalogue dataprodex — crée le n-ième endroit où elles divergent : c'est précisément le vice que
Ossie existe pour résoudre. Donc la question « qui **porte** la couche KPI » reçoit une réponse
plus radicale que le choix ODPS/Ossie : **la définition n'est jamais à nous**. Le catalogue
porte l'**intention** (qui promet quoi, cible, direction, statut, timeframe) et **référence**
la définition là où elle vit.

## Options considérées

| Option | La promesse KPI | La définition KPI | Verdict |
|---|---|---|---|
| **A durcie — ODPS porte l'intention, Ossie est un adaptateur de lecture** | ODPS `productStrategy` (ADR-0003 inchangé) | Jamais chez nous : texte déclaré + référence vers le modèle sémantique de l'adoptant (Ossie quand il en a un) | **Retenue** |
| B allégé — dataprodex livre des modèles Ossie canoniques | ODPS | Ossie, mais **autorisée par nous** : le produit devient le domicile des définitions | Rejetée : erreur d'identité — nous créerions le glossaire-miroir dont la dérive est le vice cardinal, en concurrence avec la couche sémantique de l'adoptant |
| B dur — Ossie remplace la couche KPI | Impossible : Ossie n'a ni produit ni promesse ; mapping maison hors standard | Ossie | Rejetée : « zéro format maison » (ADR-0003), roll-up sans portage standard |
| C — geler jusqu'à Ossie 1.0 | Gelée | — | Rejetée : les lots 3–5 validés (D1–D4, maquettes CDP) attendent une timeline externe |

## Décision

1. **ODPS v4.1 reste l'unique porteur de la couche KPI** (ADR-0003 inchangé) : promesses,
   roll-up par `contributesToKPI.id`, fiche marketplace, tableau de bord métier.
2. **Le catalogue n'authorera jamais de définition de métrique.** Il porte l'intention et
   référence la définition. `productKPIs[].calculation` reste du texte déclaré, affiché comme
   tel ; le jour où une référence sémantique existe, elle est **affichée comme un lien vers la
   définition**, pas comme notre définition.
3. **Apache Ossie est un adaptateur de lecture en périphérie** — pas un porteur, pas un
   domicile, pas une dépendance : lecture seule, derrière une interface (`paths.ossie`, même
   mécanique que `paths.odps`), **références d'id, jamais de contenu copié, jamais
   d'authoring**. L'isolation est totale : un changement de schéma Ossie (0.1.1 → 0.2.0 → 1.0)
   se absorbe dans l'adaptateur, ne touche jamais le cœur — la leçon de tout churn de standard
   (Iceberg v1→v2, Avro, OpenAPI) : c'est le couplage qui coûte, pas le standard.
4. **Pari asymétrique, assumé comme tel** : si Ossie meurt, on retire l'adaptateur (perte :
   zéro) ; si Ossie gagne, le pont sémantique existe déjà. Un pari dont le côté perdant coûte
   zéro se prend sans hésiter — mais petit.
5. **Gardes du lot jointure** (à écrire quand `paths.ossie` existera, codes O001+) : la
   référence désigne une métrique existante du modèle ; référence morte = avertissement
   nominatif, jamais bloquant ; une `calculation` référencée cesse d'être seule à l'écran —
   le lien vers la définition l'accompagne.
6. **Falsification — quand re-décider** : Ossie publie une spec stable (≥ 1.0) **et** un outil
   du paysage visé l'expose, ou un adoptant le demande. Tant que l'adaptateur reste la seule
   implication, c'est une porte à deux sens.

## Invariants

- Aucun modèle Ossie → build identique octet pour octet, rien d'Ossie dans l'UI.
- dataprodex ne définit, n'authorise, ni ne copie jamais une définition de métrique ; la
  jointure transporte des ids, pas du contenu.
- Le moat de dataprodex n'est ni ODPS ni Ossie : fidélité déclarée + livrable statique + être
  le pont. Le paysage produit se dit à trois standards — **ODCS la table, ODPS l'offre, Ossie
  le sens** — deux publiés, un en incubation ; le publié porte, l'incubé se lit.

## Conséquences

- **Positives** : l'angle mort `calculation` a une issue architecturale déclarée sans
  dépendance ni duplication ; aucune concurrence avec la couche sémantique de l'adoptant ;
  position « pont entre standards » lisible (bench 2026-12-07 : le pont sémantique est
  inoccupé) ; les lots 1–5 en cours ne changent pas.
- **Négatives** : l'angle mort reste entier tant que l'adaptateur n'existe pas (assumé) ; une
  veille Ossie à entretenir — le schéma va bouger ; un risque de divergence d'ids entre
  sidecars et modèle Ossie apparaîtra avec la jointure (garde O001+).
- **Effort** : nul maintenant — cet ADR déclare ; l'adaptateur est un lot futur, non chiffré ici.

## Références

- Apache Ossie : <https://ossie.apache.org> (entrée à l'Incubateur 2026-07-10, six blocs du
  modèle, YAML/JSON déclaratif), <https://github.com/apache/ossie> `docs/index.md` (extensions
  propriétaires préservées, convertisseurs d'import), spec v0.1.1 / v0.2.0-draft « subject to
  change before release » (analyses croisées du 2026-12-07).
- ODPS v4.1 : <https://github.com/Open-Data-Product-Initiative/v4.1> (`_strategy.md`,
  `source/schema/odps.json`).
- Décisions internes : ADR-0003 (angles morts en Conséquences, § 3 bis), ADR-0001 (un seul
  axe), ADR-0002 (absence = build identique), spec Kiro `odps-fiche-produit-kpi` (design
  « Open decisions » D1–D4), bench marché du 2026-12-07 (OpenMetadata aligné sur la taxonomie
  ODPS v4.1 ; Collibra sur ODCS ; pont sémantique inoccupé), discussion « seniorité data
  platform » du 2026-12-07 avec le propriétaire.
