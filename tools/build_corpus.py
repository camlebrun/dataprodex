"""Sous-corpus d'un flux metier : ses produits et tous les contrats qui ont contribue a les creer.

Le filtrage se fait apres la generation complete : niveaux et marquages effectifs restent ceux du
graphe entier. Ce qui est hors du sous-corpus n'est pas envoye au navigateur ; les textes des
contrats gardes sont repris tels quels et peuvent citer d'autres tables.
"""
from __future__ import annotations


def upstream_closure(index: dict, flow: str) -> set[str]:
    """Ids des produits du flux et de tout leur amont (fermeture transitive sur `reads`)."""
    known = [f["id"] for f in index["flows"]]
    if flow not in known:
        raise SystemExit(f"--flow inconnu : {flow!r} (flux disponibles : {', '.join(known)})")
    todo = [c["id"] for c in index["contracts"] if c.get("flow") == flow]
    if not todo:
        raise SystemExit(f"--flow {flow} : aucun contrat dans ce flux")
    return _closure(index, todo)


def contract_closure(index: dict, contract: str) -> set[str]:
    """Le contrat et tout son amont (fermeture transitive sur `reads`, le `+modele` de dbt)."""
    if contract not in {c["id"] for c in index["contracts"]}:
        raise SystemExit(f"--contract inconnu : {contract!r} (ids dans contracts-index.yaml)")
    return _closure(index, [contract])


def _closure(index: dict, todo: list[str]) -> set[str]:
    by_id = {c["id"]: c for c in index["contracts"]}
    keep: set[str] = set()
    while todo:
        cid = todo.pop()
        if cid not in keep:
            keep.add(cid)
            todo += by_id[cid].get("reads", [])
    return keep


def _kept_flows(flows: list[dict], keep: set[str]) -> list[dict]:
    """Flux ayant au moins un produit garde, limites a ces produits."""
    kept = [dict(f, products=[p for p in f["products"] if p in keep]) for f in flows]
    return [f for f in kept if f["products"]]


def filter_index(index: dict, keep: set[str]) -> dict:
    contracts = [dict(c, reads=[r for r in c["reads"] if r in keep]) if "reads" in c else c
                 for c in index["contracts"] if c["id"] in keep]
    found = {c["layer"] for c in contracts}
    return dict(index, contracts=contracts, layers=[layer for layer in index["layers"] if layer in found],
                flows=_kept_flows(index["flows"], keep))


def filter_data(data: dict, keep: set[str], flow: str = "", contract: str = "") -> dict:
    """Donnees du catalogue reduites au sous-corpus, sans modifier `data`."""
    tables = {tid: table for tid, table in data["tables"].items() if tid in keep}
    used = {mark for table in tables.values() for column in table["cols"]
            for mark in column.get("marks", []) + column.get("missing", [])}
    found = {table["layer"] for table in tables.values()}
    metrics = [dict(m, downstream=[t for t in m["downstream"] if t in keep]) for m in data.get("metrics", [])
               if all(d["contract"] in keep for d in m["datasets"])]
    if "metrics" in data:
        data = dict(data, metrics=metrics)
    return dict(
        data,
        tables=tables,
        edges=[edge for edge in data["edges"]
               if edge[2] in keep and (edge[0] in keep or edge[0] not in data["tables"])],
        flows=_kept_flows(data["flows"], keep),
        layers=[layer for layer in data["layers"] if layer in found],
        markings=[m for m in data["markings"] if m["tag"] in used],
        # Le contexte metier decrit tous les flux : il sort du sous-corpus.
        business="",
        corpus={**({"contract": contract} if contract else {"flow": flow}), "included": len(tables), "total": len(data["tables"])},
    )
