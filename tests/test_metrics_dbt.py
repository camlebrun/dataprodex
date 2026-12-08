"""Fichiers semantiques dbt (spec « latest » : semantic_model sous models), lus sans lancer dbt."""
import pytest

from tools.metrics import build_metrics

TABLES = [("p.d.sales", "sales", {"amount": "amount", "kind": "kind"})]

DBT = """
models:
  - name: sales
    semantic_model: {enabled: true}
    columns:
      - {name: kind, dimension: {type: categorical}}
    metrics:
      - {name: net, type: simple, agg: sum, expr: amount, label: Net, description: Net amount,
         config: {meta: {owner: Data Platform}}}
      - {name: orders, type: simple, agg: count, expr: amount}
      - {name: web, type: simple, agg: sum, expr: amount, filter: "{{ Dimension('sale__kind') }} = 'web'"}
metrics:
  - {name: basket, type: ratio, numerator: net, denominator: orders}
  - {name: double, type: derived, expr: n * 2, input_metrics: [{name: net, alias: n}]}
  - {name: running, type: cumulative, input_metric: net}
"""


def run(tmp_path, text=DBT, name="schema.yml"):
    (tmp_path / name).write_text(text, encoding="utf-8")
    metrics, warnings, left = build_metrics(tmp_path, TABLES, [])
    return {m["name"]: m for m in metrics}, warnings, left


def test_table_colonnes_et_formule(tmp_path):
    metrics, warnings, left = run(tmp_path)
    net = metrics["net"]
    assert (net["label"], net["sql"], net["resolved"], net["source"]) == ("Net", "SUM(amount)", True, "dbt")
    assert net["datasets"] == [{"name": "sales", "contract": "sales"}]
    assert net["columns"] == [{"contract": "sales", "column": "amount"}]
    assert not warnings and left == []
    # Le bloc source affiché est le texte du fichier, pas une reconstruction.
    assert "agg: sum" in net["code"] and "expr: amount" in net["code"]


def test_config_schema_resserre_le_rapprochement(tmp_path):
    # Même nom physique dans deux datasets : sans config.schema, ambigu — le lecteur ne
    # devine pas ; avec config.schema déclaré, le dataset du contrat doit correspondre aussi.
    tables = [("p.d.sales", "sales", {"amount": "amount"}), ("p.raw.sales", "salesraw", {})]
    (tmp_path / "schema.yml").write_text(DBT, encoding="utf-8")
    metrics, warnings, left = build_metrics(tmp_path, tables, [])
    assert not {m["name"]: m for m in metrics}["net"]["resolved"]
    (tmp_path / "schema.yml").write_text(
        DBT.replace("semantic_model: {enabled: true}", "semantic_model: {enabled: true}\n    config: {schema: d}"),
        encoding="utf-8")
    metrics, warnings, left = build_metrics(tmp_path, tables, [])
    net = {m["name"]: m for m in metrics}["net"]
    assert net["resolved"] and net["datasets"] == [{"name": "sales", "contract": "sales"}]


def test_proprietaire_meta_owner_sinon_rien(tmp_path):
    # Req. 9 : config.meta.owner quand dbt le declare, sinon rien ; jamais l'equipe du contrat.
    metrics, warnings, left = run(tmp_path)
    assert metrics["net"]["owner"] == "Data Platform"
    for name in ("orders", "basket", "double"):
        assert metrics[name]["owner"] is None, name


def test_ratio_et_derivee(tmp_path):
    metrics = run(tmp_path)[0]
    assert metrics["basket"]["compiled"] == "(SUM(amount)) / NULLIF((COUNT(amount)), 0)"
    assert metrics["double"]["compiled"] == "(SUM(amount)) * 2"


def test_ce_qui_ne_se_traduit_pas_n_est_pas_invente(tmp_path):
    metrics = run(tmp_path)[0]
    for name in ("web", "running"):
        assert metrics[name]["sql"] is None and not metrics[name]["resolved"], name
        assert metrics[name]["dialects"][0]["dialect"] == "dbt"


def test_modele_sans_contrat_et_yaml_ordinaire(tmp_path):
    (tmp_path / "other.yml").write_text("sources: []\n", encoding="utf-8")
    metrics, warnings, left = run(tmp_path, DBT.replace("name: sales\n", "name: unknown\n"))
    assert any(w.startswith("S002") for w in warnings)
    assert not metrics["net"]["resolved"] and left == []


def test_yaml_casse_ecarte_sans_arreter_le_build(tmp_path):
    (tmp_path / "a_broken.yml").write_text("models: [", encoding="utf-8")
    metrics, warnings, left = run(tmp_path)
    assert metrics["net"]["resolved"] and len(left) == 1
    assert left[0]["file"] == "a_broken.yml" and left[0]["reason"].startswith("S001")
    with pytest.raises(SystemExit, match="S001"):
        (tmp_path / "a_broken.yml").write_text("models: [", encoding="utf-8")
        build_metrics(tmp_path, TABLES, [], strict=True)


# Exemple complet de https://docs.getdbt.com/docs/build/semantic-models?version=2 (descriptions abregees).
DOC = """
models:
  - name: fact_transactions
    semantic_model: {enabled: true}
    agg_time_dimension: transaction_date
    columns:
      - {name: transaction_id, entity: {type: primary, name: transaction}}
      - {name: customer_id, entity: {type: foreign, name: customer}}
      - {name: transaction_date, granularity: day, dimension: {type: time}}
      - {name: order_country, dimension: {type: categorical, name: transaction_location}}
    metrics:
      - {name: transaction_total, type: simple, label: Transaction Total, agg: sum, expr: transaction_total}
      - {name: average_transaction_total, type: simple, agg: average, expr: average_transaction_total}
      - {name: median_sales, type: simple, label: Median Sales, agg: median, expr: transaction_total}
  - name: dim_customers
    semantic_model: {enabled: true}
    columns:
      - {name: customer_id, entity: {type: primary, name: customer}}
      - {name: first_name, dimension: {type: categorical, name: first_name}}
"""


def test_exemple_de_la_documentation_dbt(tmp_path):
    columns = {c: c for c in ("transaction_id", "customer_id", "transaction_total", "average_transaction_total")}
    (tmp_path / "schema.yml").write_text(DOC, encoding="utf-8")
    metrics, warnings, left = build_metrics(tmp_path, [("p.d.fact_transactions", "transactions", columns)], [])
    assert {m["name"]: m["compiled"] for m in metrics} == {
        "transaction_total": "SUM(transaction_total)",
        "average_transaction_total": "AVG(average_transaction_total)",
        "median_sales": "MEDIAN(transaction_total)",
    }
    assert all(m["resolved"] for m in metrics)
    assert [w.split()[0] for w in warnings] == ["S002"]  # dim_customers sans contrat
