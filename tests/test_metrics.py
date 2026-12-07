"""Liaison ODCS <-> Ossie (spec .kiro/specs/metric-layer-ossie)."""
import pytest

from tools.metrics import build_metrics, find_duplicates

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


def run(tmp_path, *models, strict=False):
    for i, text in enumerate(models):
        (tmp_path / f"m{i}.ossie.yaml").write_text(text, encoding="utf-8")
    return build_metrics(tmp_path, TABLES, EDGES, strict=strict)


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
    assert metrics["net"]["source"] == "Ossie 0.3.0.dev0"


def test_non_resolu_sans_deviner(tmp_path):
    metrics = by_name(run(tmp_path, MODEL)[0])
    for name in ("computed", "vendor", "unqualified"):
        assert not metrics[name]["resolved"], name


def test_source_hors_contrat_s002(tmp_path):
    metrics, warnings, left = run(tmp_path, MODEL.replace("p.d.sales", "p.d.other"))
    assert any(w.startswith("S002") for w in warnings)
    assert by_name(metrics)["net"]["datasets"] == [{"name": "s", "contract": None}]
    assert not by_name(metrics)["net"]["resolved"]
    assert left == []


def test_colonne_absente_s005(tmp_path):
    _, warnings, _ = run(tmp_path, MODEL.replace("expression: {sql: amount}}", "expression: {sql: nope}}"))
    assert any(w.startswith("S005") for w in warnings)


# Req. 11 : un modele fautif est ecarte et signale, le build reussit ; --strict echoue.
@pytest.mark.parametrize("code,models", [
    ("S001", [MODEL.replace("0.3.0.dev0", "0.1.1")]),
    ("S001", [MODEL + "name: dup\n"]),
    ("S004", [MODEL, MODEL]),
])
def test_modele_fautif_ecarte_le_build_reussit(tmp_path, code, models):
    metrics, warnings, left = run(tmp_path, *models)
    assert len(left) == 1 and left[0]["reason"].startswith(code) and left[0]["file"]
    if code == "S004":
        assert len(metrics) == 6  # le premier fichier reste, le doublon est ecarte
    else:
        assert metrics == [] and warnings == []


def test_strict_echoue_a_la_place(tmp_path):
    with pytest.raises(SystemExit, match="S004"):
        run(tmp_path, MODEL, MODEL, strict=True)


def test_source_ambigue_s003(tmp_path):
    (tmp_path / "m.ossie.yaml").write_text(MODEL, encoding="utf-8")
    metrics, warnings, left = build_metrics(tmp_path, TABLES + [("p.d.sales", "other", {})], EDGES)
    assert metrics == [] and len(left) == 1 and left[0]["reason"].startswith("S003")
    with pytest.raises(SystemExit, match="S003"):
        build_metrics(tmp_path, TABLES + [("p.d.sales", "other", {})], EDGES, strict=True)


def test_demo_et_sans_ossie():
    from pathlib import Path

    from tools.build_catalog_v2 import build_data

    metrics = {m["name"]: m for m in build_data(Path(__file__).resolve().parent.parent)["metrics"]}
    assert {"net_revenue", "gross_sales", "ad_cost_ratio"} <= set(metrics)
    assert metrics["net_revenue"]["resolved"] and "kpis_monthly" in metrics["net_revenue"]["downstream"]
    assert not metrics["gross_sales"]["resolved"]
    assert metrics["ad_cost_ratio"]["resolved"] and len(metrics["ad_cost_ratio"]["datasets"]) == 2


def test_demo_modele_dbt():
    from pathlib import Path

    from tools.build_catalog_v2 import build_data

    metrics = {m["name"]: m for m in build_data(Path(__file__).resolve().parent.parent)["metrics"]}
    # Le modèle dbt de la démo (exemple de la doc, adapté aux tables du corpus) est joint
    # au contrat sales_events ; le tag dit le format de déclaration de chaque métrique.
    assert metrics["net_revenue"]["source"] == "Ossie 0.3.0.dev0"
    assert metrics["median_sale_amount"]["source"] == "dbt"
    assert metrics["median_sale_amount"]["datasets"] == [{"name": "sales_events", "contract": "core__sales_events"}]
    assert metrics["median_sale_amount"]["compiled"] == "MEDIAN(amount_eur)"
    # Req. 9 : le propriétaire vient de config.meta.owner du fichier dbt, sinon « not declared ».
    assert metrics["median_sale_amount"]["owner"] == "team-growth"
    assert metrics["average_sale_amount"]["owner"] is None
    # Le filtre dbt n'est pas traduit : non résolu, texte déclaré affiché (Req. 7.3).
    assert not metrics["online_sales_amount"]["resolved"]
    assert metrics["online_sales_amount"]["dialects"][0]["dialect"] == "dbt"


def test_dossier_sans_modele(tmp_path):
    assert build_metrics(tmp_path, TABLES, EDGES) == ([], [], [])


def test_compilation_sur_une_table(tmp_path):
    metrics = by_name(run(tmp_path, MODEL.replace("{name: amount, expression: {sql: amount}}", "{name: total, expression: {sql: amount}}")
                          .replace("SUM(amount)}}", "SUM(total) + COUNT(CASE WHEN total > 0 THEN 'total' END)}}"))[0])
    assert metrics["net"]["compiled"] == "SUM(amount) + COUNT(CASE WHEN amount > 0 THEN 'total' END)"
    assert metrics["raw_ref"]["compiled"] == "SUM(amount)"
    assert metrics["computed"]["compiled"] is None


def test_deja_calcule_en_aval():
    from pathlib import Path

    from tools.build_catalog_v2 import build_data

    metrics = {m["name"]: m for m in build_data(Path(__file__).resolve().parent.parent)["metrics"]}
    found = {(c["contract"], c["column"]): c for c in metrics["net_revenue"]["computed"]}
    assert found[("kpis_monthly", "net_revenue_amount")]["same"]
    assert not found[("kpis_monthly", "gross_sales_amount")]["same"]
    assert metrics["net_revenue"]["computed"][0]["same"]  # les memes textes d'abord


# Req. 12 : doublons par comparaison de texte, jamais de sens.
def metric(name, label=None, sql="SUM(amount)", compiled="SUM(amount)", columns=(("sales", "amount"),)):
    return {"model": "m", "dataset": "s", "name": name, "label": label or name, "sql": sql,
            "dialects": [], "compiled": compiled,
            "columns": [{"contract": c, "column": n} for c, n in columns]}


def test_doublons_meme_nom_ou_label_expressions_differentes():
    dupes = find_duplicates([metric("net"), metric("net", sql="COUNT(amount)", compiled="COUNT(amount)")])
    assert len(dupes) == 1 and dupes[0]["kind"] == "same name or label, different expressions"
    assert [m["key"] for m in dupes[0]["metrics"]] == ["m.s.net", "m.s.net"]
    dupes = find_duplicates([metric("net", label="Revenue"), metric("ca", label="Revenue",
                             sql="COUNT(amount)", compiled="COUNT(amount)")])
    assert len(dupes) == 1 and dupes[0]["kind"] == "same name or label, different expressions"


def test_doublons_meme_calcul_memes_colonnes_noms_differents():
    dupes = find_duplicates([metric("net"), metric("ca")])
    assert len(dupes) == 1 and dupes[0]["kind"] == "same calculation over the same columns, different names"
    # memes colonnes mais calcul different : pas un doublon
    assert find_duplicates([metric("net"), metric("ca", compiled="COUNT(amount)")]) == []
    # meme calcul mais colonnes differentes : pas un doublon
    assert find_duplicates([metric("net"), metric("ca", columns=(("sales", "kind"),))]) == []


def test_doublons_aucun():
    same = [metric("net"), metric("net", sql="sum( amount )")]  # meme texte au blanc pres
    assert find_duplicates(same) == []
    assert find_duplicates([metric("net"), metric("orders", sql="COUNT(amount)",
                             compiled="COUNT(amount)", columns=(("sales", "kind"),))]) == []


def test_metrics_check_demo_sans_doublon():
    import contextlib
    import io
    import json
    from pathlib import Path

    from tools import metrics_check

    out = io.StringIO()
    with contextlib.redirect_stdout(out):
        code = metrics_check.main(["--root", str(Path(__file__).resolve().parent.parent)])
    payload = json.loads(out.getvalue())
    assert code == 0 and payload["count"] == 0 and payload["duplicates"] == []
