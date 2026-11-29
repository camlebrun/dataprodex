# Recherche du catalogue v2 Implementation Plan

> Exécution : directe, dans la session (superpowers:executing-plans), sans sous-agents. **Aucun commit** sans accord (CLAUDE.md).

**Goal:** Recherche rapide + page de résultats filtrable sur contrats, colonnes et descriptions.
**Architecture:** moteur pur dans `tools/catalog_v2/search.js` (testé avec Node), rendu dans `app.js`, synonymes injectés dans les données par le build.
**Tech Stack:** JavaScript sans dépendance, Python (build, pytest).
**Spec:** `docs/superpowers/specs/2026-11-28-catalog-v2-search-design.md`

## Global Constraints
- Aucune dépendance JS ni étape de build ; interface en anglais ; liens `model`/`column`/`view` inchangés.
- Tout texte de contrat passe par `esc()`.

## Review Focus
- Requête avec caractères spéciaux (`(`, `<`, `*`) : aucun plantage, rien d'injecté.
- Requête vide ou faite de mots vides seuls : pas de liste de tout le catalogue par accident.
- URL avec filtre ou `type` inconnu : valeur ignorée.
- Mot de 1 ou 2 lettres (« ca ») : mot entier seulement, sinon « campaign » remonte.
- Fichier de synonymes mal formé : le build échoue avec un message.

### Task 1: moteur
- [ ] Tests dans `tests/test_catalog_v2.py` : ordre libre et mots vides, accents, faute d'une lettre, synonyme, nom exact en tête, homonymes groupés, filtres et comptes, extrait, Review Focus 1, 2 et 4, 500 contrats < 200 ms.
- [ ] Vérifier l'échec, puis écrire `search.js` :
  - `query(data, text, {type, layer[], team[], sens[]}) -> {total, counts{all,contracts,columns}, items[], facets{layer,team,sens}, terms[]}` ; item = `{kind:"contract"|"column", table, name}` ou `{kind:"group", name, members[]}`
  - `snippet(text, terms, width) -> [[segment, estSurligné]]`

### Task 2: build et synonymes
- [ ] Tests : `data["synonyms"]`, `search.js` copié, fichier mal formé refusé.
- [ ] `docs/synonyms.yaml`, `_synonyms(root)` dans `build_catalog_v2.py`, `STATIC`, `index.html`.

### Task 3: URL
- [ ] Tests `parseUrl`/`toUrl` pour `view=search` (Review Focus 3).
- [ ] `logic.js` : vue `search` ; retirer `matchedColumns` et le paramètre texte de `matches` (appelants : `app.js`, un test).

### Task 4: interface
- [ ] `app.js`, `index.html`, `app.css` : panneau (combobox ARIA, `/`, Ctrl/⌘K, flèches, Entrée, Échap), page de résultats, ouverture sur la ligne de colonne, annonce du nombre de résultats.
- [ ] Aide dans `doc.html` et `doc.fr.html`, `CHANGELOG.md`.

### Task 5: vérification
- [ ] `make check`, build, parcours navigateur à 1280 et 390 px, temps par frappe à 500 contrats.
