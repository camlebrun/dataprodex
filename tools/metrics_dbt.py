"""Fichiers semantiques dbt (spec « latest » : `semantic_model` sous `models`), lus sans lancer dbt.

Traduit vers la forme interne de tools/metrics.py. Ce qui ne se traduit pas fidelement (filtre
Jinja, metrique cumulative ou de conversion) garde le texte declare et reste non resolu.
"""
from __future__ import annotations

import re

AGGS = {"sum": "SUM({})", "average": "AVG({})", "count": "COUNT({})", "count_distinct": "COUNT(DISTINCT {})",
        "min": "MIN({})", "max": "MAX({})", "median": "MEDIAN({})", "sum_boolean": "SUM(CASE WHEN {} THEN 1 ELSE 0 END)"}


def is_semantic(data) -> bool:
    """Un YAML de projet dbt qui declare des semantic models ou des metriques."""
    if not isinstance(data, dict) or "version" in data and "datasets" in data:
        return False
    return bool(data.get("metrics")) or any(m.get("semantic_model") for m in data.get("models") or [])


def _ref(value) -> tuple[str, bool]:
    """(nom, filtre present) d'une reference de metrique : chaine ou objet."""
    if isinstance(value, dict):
        return value.get("name"), bool(value.get("filter") or value.get("offset_window") or value.get("offset_to_grain"))
    return value, False


def _expression(metric: dict, owners: dict) -> str | None:
    """SQL Ossie de la metrique, ou None si la traduction serait infidele."""
    if metric.get("filter"):
        return None
    kind = metric.get("type")
    if kind == "simple":
        template = AGGS.get(str(metric.get("agg")).lower())
        return template.format(metric.get("expr") or metric["name"]) if template else None

    def agg(value) -> str | None:
        name, filtered = _ref(value)
        return None if filtered or name not in owners else f"AGG({owners[name]}.{name})"

    if kind == "ratio":
        top, bottom = agg(metric.get("numerator")), agg(metric.get("denominator"))
        return f"{top} / NULLIF({bottom}, 0)" if top and bottom else None
    if kind == "derived":
        names = {}
        for item in metric.get("input_metrics") or []:
            names[item.get("alias") or item.get("name")] = agg(item)
        if not names or None in names.values() or not metric.get("expr"):
            return None
        pattern = r"\b(" + "|".join(map(re.escape, names)) + r")\b"
        return re.sub(pattern, lambda m: names[m[1]], str(metric["expr"]))
    return None


def _metric(metric: dict, owners: dict) -> dict:
    sql = _expression(metric, owners)
    declared = ", ".join(f"{k}: {v}" for k, v in metric.items() if k not in ("name", "description", "label"))
    # Req. 9 : proprietaire declare par config.meta.owner, sinon rien (jamais l'equipe du contrat).
    owner = ((metric.get("config") or {}).get("meta") or {}).get("owner")
    return {"name": metric["name"], "display_name": metric.get("label"), "description": metric.get("description"),
            "owner": owner,
            "expression": {"sql": sql} if sql else {"nonportable_dialects": [{"dialect": "dbt", "expression": declared}]}}


def to_model(name: str, data: dict, tables: list) -> dict:
    """Le YAML dbt ne donne que le nom du modele : il est rapproche du nom physique des tables.
    Quand le modele declare config.schema (champ standard dbt), le dataset du contrat doit
    correspondre aussi — sinon un nom physique partage (core et son miroir raw) reste ambigu."""
    models = [m for m in data.get("models") or [] if (m.get("semantic_model") or {}).get("enabled", True)
              and m.get("semantic_model")]
    # Seules les metriques simples peuvent etre reprises par un ratio ou une derivee.
    owners = {x["name"]: m["name"] for m in models for x in m.get("metrics") or [] if x.get("type") == "simple"}
    datasets = []
    for model in models:
        schema = str((model.get("config") or {}).get("schema") or "").strip().lower()
        found = [t for t in tables if t[0].split(".")[-1].lower() == model["name"].lower()
                 and (not schema or len(t[0].split(".")) > 1 and t[0].split(".")[-2].lower() == schema)]
        datasets.append({
            "name": model["name"],
            "source": found[0][0] if len(found) == 1 else model["name"],
            "fields": [{"name": c, "expression": {"sql": c}} for c in (found[0][2] if len(found) == 1 else {})],
            "metrics": [_metric(x, owners) for x in model.get("metrics") or []],
        })
    return {"name": name, "datasets": datasets, "metrics": [_metric(x, owners) for x in data.get("metrics") or []]}
