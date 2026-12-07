"""Fichiers Ossie 0.1.x en JSON, le format que dbt 1.12 lit dans osi/."""
import json

import pytest

from tools.metrics import build_metrics

TABLES = [("db.sch.fct_orders", "orders", {"amount": "amount"})]


def sql(text, dialect="ANSI_SQL"):
    return {"dialects": [{"dialect": dialect, "expression": text}]}


def document(version="0.1.1", dialect="ANSI_SQL"):
    return {"version": version, "semantic_model": [{
        "name": "orders",
        "datasets": [{"name": "o", "source": "db.sch.fct_orders",
                      "fields": [{"name": "total", "expression": sql("amount")}]}],
        "metrics": [{"name": "net", "description": "Net", "expression": sql("SUM(o.total)", dialect)}],
    }]}


def run(tmp_path, data, strict=False):
    (tmp_path / "osi").mkdir(exist_ok=True)
    (tmp_path / "osi" / "orders.json").write_text(json.dumps(data), encoding="utf-8")
    metrics, warnings, left = build_metrics(tmp_path, TABLES, [], strict)
    return {m["name"]: m for m in metrics}, warnings, left


@pytest.mark.parametrize("version", ["0.1.0", "0.1.1"])
def test_table_colonnes_et_formule(tmp_path, version):
    metrics, warnings, left = run(tmp_path, document(version))
    net = metrics["net"]
    assert net["datasets"] == [{"name": "o", "contract": "orders"}]
    assert net["source"] == f"Ossie {version}"  # le tag dit le format de declaration
    # La stdlib JSON ne donne pas de positions : le bloc est reecrit depuis l'objet declare.
    assert '"dialects"' in net["code"] and "SUM(o.total)" in net["code"]
    assert (net["model"], net["compiled"], net["resolved"], warnings, left) == ("orders", "SUM(amount)", True, [], [])


def test_version_inconnue_ecartee(tmp_path):
    metrics, warnings, left = run(tmp_path, document(version="0.2.0"))
    assert metrics == {} and len(left) == 1 and left[0]["reason"].startswith("S001")
    with pytest.raises(SystemExit, match="S001"):
        run(tmp_path, document(version="0.2.0"), strict=True)


def test_dialecte_proprietaire_affiche_non_resolu(tmp_path):
    net = run(tmp_path, document(dialect="SNOWFLAKE"))[0]["net"]
    assert net["sql"] is None and not net["resolved"] and net["dialects"][0]["dialect"] == "SNOWFLAKE"


def test_invalide_ecarte_et_json_ordinaire_ignore(tmp_path):
    (tmp_path / "package.json").write_text('{"version": "1.0.0"}', encoding="utf-8")
    broken = document()
    del broken["semantic_model"][0]["datasets"]
    metrics, warnings, left = run(tmp_path, broken)
    assert metrics == {} and len(left) == 1 and left[0]["reason"].startswith("S001")
