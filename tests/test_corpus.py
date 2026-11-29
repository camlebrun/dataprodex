"""Sous-corpus d'un flux metier : le flux et tous les contrats qui ont contribue a le creer."""
import json
from pathlib import Path

import pytest

from tools.build_catalog_v2 import build_data, main
from tools.build_corpus import contract_closure, filter_data, filter_index, upstream_closure
from tools.build_index import build_index

ROOT = Path(__file__).resolve().parent.parent


@pytest.mark.parametrize("flow,raw,core,customer", [
    ("acquisition", 12, 5, 1),
    ("audiences", 8, 3, 1),
    ("sales", 9, 3, 3),
])
def test_closure_par_flux(flow, raw, core, customer):
    index = build_index(ROOT)
    keep = upstream_closure(index, flow)
    layers = [c["layer"] for c in index["contracts"] if c["id"] in keep]
    assert (layers.count("raw"), layers.count("core"), layers.count("customer")) == (raw, core, customer)


def test_flux_inconnu_liste_les_flux():
    with pytest.raises(SystemExit) as err:
        upstream_closure(build_index(ROOT), "nope")
    assert "acquisition, audiences, sales" in str(err.value)


def test_donnees_limitees_au_sous_corpus():
    index = build_index(ROOT)
    keep = upstream_closure(index, "acquisition")
    full = build_data(ROOT)
    data = filter_data(full, keep, "acquisition")

    assert set(data["tables"]) == keep
    assert all(e[0] in keep or e[0] not in full["tables"] for e in data["edges"])
    assert all(e[2] in keep for e in data["edges"])
    # aucune arete utile perdue : tout ce qui alimente un contrat garde est present
    assert data["edges"] == [e for e in full["edges"] if e[2] in keep]
    assert [f["id"] for f in data["flows"]] == ["acquisition"]
    assert data["business"] == ""  # le contexte metier decrit tous les flux
    used = {m for t in data["tables"].values() for c in t["cols"] for m in c.get("marks", []) + c.get("missing", [])}
    assert {m["tag"] for m in data["markings"]} == used
    assert data["corpus"] == {"flow": "acquisition", "included": 18, "total": 26}
    # niveaux effectifs calcules sur le graphe complet, donc identiques
    assert all(data["tables"][t] == full["tables"][t] for t in keep)
    assert len(full["tables"]) == 26 and "corpus" not in full  # l'entree n'est pas modifiee


def test_index_filtre():
    index = build_index(ROOT)
    keep = upstream_closure(index, "audiences")
    small = filter_index(index, keep)
    assert {c["id"] for c in small["contracts"]} == keep
    assert [f["id"] for f in small["flows"]] == ["audiences"]
    assert small["layers"] == ["raw", "core", "customer"]


def test_build_ecrit_uniquement_le_sous_corpus(tmp_path):
    assert main(["--flow", "acquisition", "--out", str(tmp_path)]) == 0
    data = json.loads((tmp_path / "catalog.json").read_text(encoding="utf-8"))
    assert len(data["tables"]) == 18
    index_text = (tmp_path / "contracts-index.yaml").read_text(encoding="utf-8")
    assert "kpis_monthly" not in index_text and "comex_monthly" not in index_text
    for outside in ("kpis_monthly", "comex_monthly", "ventes_france_monthly", "raw__targets__finance"):
        assert outside not in data["tables"]
        assert all(outside not in (e[0], e[2]) for e in data["edges"])


def test_build_d_un_seul_contrat_et_son_amont(tmp_path):
    index = build_index(ROOT)
    assert main(["--contract", "ventes_france_monthly", "--out", str(tmp_path)]) == 0
    data = json.loads((tmp_path / "catalog.json").read_text(encoding="utf-8"))
    by_id = {c["id"]: c for c in index["contracts"]}
    assert "ventes_france_monthly" in data["tables"]
    # tout l'amont table par table, meme les contrats dont aucune colonne n'arrive jusqu'ici
    assert set(data["tables"]) == {
        "ventes_france_monthly", "core__sales_events", "core__targets", "raw__customers__shopify",
        "raw__loyalty_members__pos", "raw__orders__shopify", "raw__refunds__shopify", "raw__stores__pos",
        "raw__targets__finance", "raw__tickets__pos"}
    assert all(e[0] in data["tables"] or e[0] not in by_id for e in data["edges"])
    assert [t for t, v in data["tables"].items() if v["layer"] == "customer"] == ["ventes_france_monthly"]
    assert [f["products"] for f in data["flows"]] == [["ventes_france_monthly"]]
    assert data["corpus"]["contract"] == "ventes_france_monthly"
    index_text = (tmp_path / "contracts-index.yaml").read_text(encoding="utf-8")
    for outside in ("kpis_monthly", "comex_monthly"):
        assert outside not in index_text


def test_contrat_inconnu():
    with pytest.raises(SystemExit) as err:
        contract_closure(build_index(ROOT), "nope")
    assert "nope" in str(err.value)
