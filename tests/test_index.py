"""Tests de l'index des contrats (contracts-index.yaml) et de la règle L023."""
from pathlib import Path

import pytest

from tools.build_index import build_index, render_index
from tools.common import load_flows
from tools.validate_lineage import run

ROOT = Path(__file__).resolve().parent.parent


def test_index_lineage_reads():
    idx = build_index(ROOT)
    by_id = {e["id"]: e for e in idx["contracts"]}
    assert by_id["comex_monthly"]["reads"] == ["core__ad_spend", "core__sales_events", "core__targets"]
    assert by_id["core__sales_events"]["reads"] == [
        "raw__customers__shopify", "raw__loyalty_members__pos", "raw__orders__shopify",
        "raw__refunds__shopify", "raw__stores__pos", "raw__tickets__pos"]
    assert "reads" not in by_id["raw__orders__shopify"]  # un raw ne lit que des systèmes externes
    # sources : systèmes d'origine, transitivement (fermeture sur reads)
    assert by_id["core__campaigns"]["sources"] == ["googleads", "metaads"]
    assert by_id["comex_monthly"]["sources"] == ["finance", "googleads", "metaads", "pos", "shopify"]
    assert "sources" not in by_id["raw__orders__shopify"]  # un raw porte son `source`, pas `sources`
    # impact : qui lit core__sales_events (directement) se calcule depuis reads
    direct = {e["id"] for e in idx["contracts"] if "core__sales_events" in (e.get("reads") or [])}
    assert direct == {"core__customers", "acquisition_monthly", "audiences", "comex_monthly",
                      "kpis_monthly", "ventes_france_monthly"}


def test_index_counts_and_shape():
    idx = build_index(ROOT)
    assert idx["layers"] == ["raw", "core", "customer"]  # ordre pilote par les donnees, extensible
    layers = [c["layer"] for c in idx["contracts"]]
    assert (layers.count("raw"), layers.count("core"), layers.count("customer")) == (15, 6, 5)
    assert all("source" in c for c in idx["contracts"] if c["layer"] == "raw")
    assert all(c["id"] == c["name"] for c in idx["contracts"])
    assert all({"id", "name", "domain", "layer", "path"} <= set(c) for c in idx["contracts"])
    assert all("source" in c for c in idx["contracts"] if c["layer"] == "raw")
    assert all("flow" in c for c in idx["contracts"] if c["layer"] == "customer")
    assert all("flow" not in c for c in idx["contracts"] if c["layer"] != "customer")


def test_flows_from_yaml_not_hardcoded():
    declared = load_flows(ROOT)
    idx = build_index(ROOT)
    assert {f["id"] for f in idx["flows"]} == set(declared)
    for f in idx["flows"]:
        assert f["question"] == declared[f["id"]]["question"]
        assert f["owner"] == declared[f["id"]]["owner"]
        assert f["reads"] == ["core"]  # L004 : un customer ne lit que des core
    assert sum(len(f["products"]) for f in idx["flows"]) == 5


def test_render_deterministic_and_committed():
    text = render_index(build_index(ROOT))
    assert render_index(build_index(ROOT)) == text  # déterministe
    assert (ROOT / "contracts-index.yaml").read_text(encoding="utf-8") == text  # L023 : à jour


def test_l023_passe_sur_le_repo():
    assert [e for e in run(ROOT) if e.code == "L023"] == []


def test_l023_detecte_un_index_obsolete(tmp_path):
    import tools.validate_lineage as vl

    stale = render_index(build_index(ROOT)) + "\n# commentaire parasite\n"
    (tmp_path / "contracts-index.yaml").write_text(stale, encoding="utf-8")
    # check_index lit root/contracts-index.yaml : on simule via un root piégé
    import shutil
    shutil.copytree(ROOT / "example", tmp_path / "contracts")
    shutil.copytree(ROOT / "docs", tmp_path / "docs")
    errs = vl.check_index(tmp_path)
    assert len(errs) == 1 and errs[0].code == "L023"


def test_flux_non_declare_rejete(tmp_path):
    import shutil
    shutil.copytree(ROOT / "example", tmp_path / "contracts")
    shutil.copytree(ROOT / "docs", tmp_path / "docs")
    # supprime le flux "sales" de la déclaration : les contrats customer/sales deviennent invalides
    flows = (tmp_path / "docs" / "flows.yaml").read_text(encoding="utf-8")
    (tmp_path / "docs" / "flows.yaml").write_text(flows.split("  - id: sales")[0], encoding="utf-8")
    with pytest.raises(SystemExit):
        build_index(tmp_path)
