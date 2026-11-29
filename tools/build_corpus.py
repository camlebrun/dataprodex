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
    by_id = {c["id"]: c for c in index["contracts"]}
    todo = [c["id"] for c in index["contracts"] if c.get("flow") == flow]
    if not todo:
        raise SystemExit(f"--flow {flow} : aucun contrat dans ce flux")
    keep: set[str] = set()
    while todo:
        cid = todo.pop()
        if cid not in keep:
            keep.add(cid)
            todo += by_id[cid].get("reads", [])
    return keep


def filter_index(index: dict, keep: set[str], flow: str) -> dict:
    contracts = [c for c in index["contracts"] if c["id"] in keep]
    found = {c["layer"] for c in contracts}
    return dict(index, contracts=contracts, layers=[layer for layer in index["layers"] if layer in found],
                flows=[f for f in index["flows"] if f["id"] == flow])


def filter_data(data: dict, keep: set[str], flow: str) -> dict:
    """Donnees du catalogue reduites au sous-corpus, sans modifier `data`."""
    tables = {tid: table for tid, table in data["tables"].items() if tid in keep}
    used = {mark for table in tables.values() for column in table["cols"]
            for mark in column.get("marks", []) + column.get("missing", [])}
    found = {table["layer"] for table in tables.values()}
    return dict(
        data,
        tables=tables,
        edges=[edge for edge in data["edges"] if edge[2] in keep],
        flows=[f for f in data["flows"] if f["id"] == flow],
        layers=[layer for layer in data["layers"] if layer in found],
        markings=[m for m in data["markings"] if m["tag"] in used],
        # Le contexte metier decrit tous les flux : il sort du sous-corpus.
        business="",
        corpus={"flow": flow, "included": len(tables), "total": len(data["tables"])},
    )
