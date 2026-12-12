# Design — Usage guidance

| Composant | Changement |
|---|---|
| `tools/build_catalog_v2.py` | Clé `guidance` sur la table, absente sans `context` |
| `tools/catalog_v2/app.js` (`info`) | Panneau « Usage guidance », près de « Usage » et « Limitations » |
| `example/core/core__sales_events.odcs.yaml` | `context` de démo : contrat et objet |

La clé s'appelle `guidance` car `context` désigne déjà, dans le payload, les sections de
`docs/use-cases/*.md` (panneau « Business context »), qui ne changent pas.

```json
"guidance": [{"object": null, "instructions": "…",
              "statements": [{"question": "…", "answer": "…"}], "constraints": ["…"]}]
```

La démo ne déclare que des consignes vraies au regard des colonnes et descriptions du contrat.
