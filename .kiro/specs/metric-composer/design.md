# Design — Composeur de requête

- `tools/metrics.py` compile l'expression d'une métrique résolue sur une table (champs remplacés par
  les colonnes) : `compiled`.
- `tools/build_catalog_v2.py` ajoute `compose` à la métrique et `composer[<contrat>]` au payload
  (cible SQL, colonnes de découpage, valeurs autorisées déclarées). Mêmes exclusions que la requête de départ.
- `tools/catalog_v2/logic.js` : `composeSql`, fonction pure, testée. `app.js` : le formulaire.
- Les valeurs proposées au filtre viennent des contrôles `validValues` déclarés.
