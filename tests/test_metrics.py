"""Liaison ODCS <-> Ossie (spec .kiro/specs/metric-layer-ossie)."""
import pytest

from tools.metrics import build_metrics

TABLES = [("p.d.sales", "sales", {"amount": "amount", "kind": "kind"}),
          ("p.d.kpis", "kpis", {"revenue": "revenue"})]
EDGES = [["sales", "amount", "kpis", "revenue"]]

MODEL = """version: 0.3.0.dev0
name: m
datasets:
  - name: s
    source: p.d.sales
    fields:
      - {name: amount, expression: {sql: amount}}
      - {name: kind, expression: {sql: kind}}
      - {name: sold, expression: {sql: "CASE WHEN kind = 'x' THEN amount END"}}
    metrics:
      - {name: net, expression: {sql: SUM(amount)}}
      - {name: raw_ref, expression: {sql: "SUM(source.amount)"}}
      - {name: computed, expression: {sql: SUM(sold)}}
      - {name: vendor, expression: {nonportable_dialects: [{dialect: DAX, expression: X}]}}
metrics:
  - {name: again, expression: {sql: "AGG(s.net) / COUNT(DISTINCT s.kind)"}}
  - {name: unqualified, expression: {sql: SUM(amount)}}
"""


def run(tmp_path, *models):
    for i, text in enumerate(models):
        (tmp_path / f"m{i}.ossie.yaml").write_text(text, encoding="utf-8")
    return build_metrics(tmp_path, TABLES, EDGES)


def by_name(metrics):
    return {m["name"]: m for m in metrics}


def cols(metric):
    return [(c["contract"], c["column"]) for c in metric["columns"]]


def test_colonnes_et_aval(tmp_path):
    metrics = by_name(run(tmp_path, MODEL)[0])
    for name in ("net", "raw_ref"):
        assert cols(metrics[name]) == [("sales", "amount")] and metrics[name]["resolved"]
        assert metrics[name]["downstream"] == ["kpis"]
    assert cols(metrics["again"]) == [("sales", "amount"), ("sales", "kind")]
    assert metrics["again"]["resolved"]
    assert metrics["net"]["datasets"] == [{"name": "s", "contract": "sales"}]


def test_non_resolu_sans_deviner(tmp_path):
    metrics = by_name(run(tmp_path, MODEL)[0])
    for name in ("computed", "vendor", "unqualified"):
        assert not metrics[name]["resolved"], name


def test_source_hors_contrat_s002(tmp_path):
    metrics, warnings = run(tmp_path, MODEL.replace("p.d.sales", "p.d.other"))
    assert any(w.startswith("S002") for w in warnings)
    assert by_name(metrics)["net"]["datasets"] == [{"name": "s", "contract": None}]
    assert not by_name(metrics)["net"]["resolved"]


def test_colonne_absente_s005(tmp_path):
    _, warnings = run(tmp_path, MODEL.replace("expression: {sql: amount}}", "expression: {sql: nope}}"))
    assert any(w.startswith("S005") for w in warnings)


@pytest.mark.parametrize("code,models", [
    ("S001", [MODEL.replace("0.3.0.dev0", "0.1.1")]),
    ("S001", [MODEL + "name: dup\n"]),
    ("S004", [MODEL, MODEL]),
])
def test_erreurs(tmp_path, code, models):
    with pytest.raises(SystemExit, match=code):
        run(tmp_path, *models)


def test_source_ambigue_s003(tmp_path):
    (tmp_path / "m.ossie.yaml").write_text(MODEL, encoding="utf-8")
    with pytest.raises(SystemExit, match="S003"):
        build_metrics(tmp_path, TABLES + [("p.d.sales", "other", {})], EDGES)


def test_demo_et_sans_ossie():
    from pathlib import Path

    from tools.build_catalog_v2 import build_data

    metrics = {m["name"]: m for m in build_data(Path(__file__).resolve().parent.parent)["metrics"]}
    assert {"net_revenue", "gross_sales", "ad_cost_ratio"} <= set(metrics)
    assert metrics["net_revenue"]["resolved"] and "kpis_monthly" in metrics["net_revenue"]["downstream"]
    assert not metrics["gross_sales"]["resolved"]
    assert metrics["ad_cost_ratio"]["resolved"] and len(metrics["ad_cost_ratio"]["datasets"]) == 2


def test_dossier_sans_modele(tmp_path):
    assert build_metrics(tmp_path, TABLES, EDGES) == ([], [])


def test_compilation_sur_une_table(tmp_path):
    metrics = by_name(run(tmp_path, MODEL.replace("{name: amount, expression: {sql: amount}}", "{name: total, expression: {sql: amount}}")
                          .replace("SUM(amount)}}", "SUM(total) + COUNT(CASE WHEN total > 0 THEN 'total' END)}}"))[0])
    assert metrics["net"]["compiled"] == "SUM(amount) + COUNT(CASE WHEN amount > 0 THEN 'total' END)"
    assert metrics["raw_ref"]["compiled"] == "SUM(amount)"
    assert metrics["computed"]["compiled"] is None


def test_composeur_de_la_demo():
    from pathlib import Path

    from tools.build_catalog_v2 import build_data

    data = build_data(Path(__file__).resolve().parent.parent)
    metrics = {m["name"]: m for m in data["metrics"]}
    assert metrics["net_revenue"]["compose"] == "core__sales_events"
    assert "compose" not in metrics["ad_cost_ratio"] and "compose" not in metrics["gross_sales"]
    table = data["composer"]["core__sales_events"]
    names = [d["n"] for d in table["dims"]]
    assert {"event_date", "channel", "source_system"} <= set(names)
    assert not {"event_id", "customer_key", "amount_eur"} & set(names)
    assert next(d for d in table["dims"] if d["n"] == "channel")["values"] == ["store", "web"]


def test_deja_calcule_en_aval():
    from pathlib import Path

    from tools.build_catalog_v2 import build_data

    metrics = {m["name"]: m for m in build_data(Path(__file__).resolve().parent.parent)["metrics"]}
    found = {(c["contract"], c["column"]): c for c in metrics["net_revenue"]["computed"]}
    assert found[("kpis_monthly", "net_revenue_amount")]["same"]
    assert not found[("kpis_monthly", "gross_sales_amount")]["same"]
    assert metrics["net_revenue"]["computed"][0]["same"]  # les memes textes d'abord
