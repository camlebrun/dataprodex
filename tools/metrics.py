"""Modeles Apache Ossie : validation, jointure avec les contrats, colonnes lues, aval.

Seul module qui connait la forme Ossie (ADR-0003). Rien n'est execute ni calcule, et il n'y a
pas d'analyseur SQL : seules les formes de « Name Resolution » sont reconnues, tout le reste
est signale non resolu.
"""
from __future__ import annotations

import json
import re
from pathlib import Path

import yaml
from jsonschema import Draft202012Validator
from jsonschema.exceptions import best_match

SCHEMA_PATH = Path(__file__).resolve().parent.parent / "schema" / "ossie-0.3.0.dev0.json"
VERSION = "0.3.0.dev0"
KEYWORDS = frozenset("""all and any as asc between by case cast date datetime day decimal desc distinct else end
    false filter float from group in int integer interval is like month not null numeric on or order over
    partition quarter string then timestamp true week when where year""".split())
NAME = r"[A-Za-z_]\w*"
AGG_RE = re.compile(rf"\bAGG\s*\(\s*({NAME})\.({NAME})\s*\)", re.IGNORECASE)
# Un nom suivi de « ( » est une fonction, pas une reference.
REF_RE = re.compile(rf"(?<![\w.]){NAME}(?:\.{NAME})*(?![\w.])(?!\s*\()")


class _Loader(yaml.SafeLoader):
    """SafeLoader qui refuse les cles dupliquees."""


def _mapping(loader, node):
    keys = [loader.construct_object(k) for k, _ in node.value]
    dup = sorted({str(k) for k in keys if keys.count(k) > 1})
    if dup:
        raise yaml.YAMLError(f"cle dupliquee : {', '.join(dup)}")
    return loader.construct_mapping(node)


_Loader.add_constructor(yaml.resolver.BaseResolver.DEFAULT_MAPPING_TAG, _mapping)


def _load(path: Path, validator) -> dict:
    try:
        data = yaml.load(path.read_text(encoding="utf-8"), Loader=_Loader)
    except yaml.YAMLError as exc:
        raise SystemExit(f"S001 {path.name}: {exc}") from None
    if isinstance(data, dict) and data.get("version") != VERSION:
        raise SystemExit(f"S001 {path.name}: version {data.get('version')!r}, seule {VERSION} est lue")
    error = best_match(validator.iter_errors(data))
    if error:
        where = ".".join(str(p) for p in error.absolute_path) or "<racine>"
        raise SystemExit(f"S001 {path.name}: {where}: {error.message}")
    return data


def _dataset(ds: dict, tables: list, path: Path, warnings: list) -> dict:
    source = ds["source"].strip().lower()
    found = [t for t in tables if t[0].lower() == source]
    if len(found) > 1:
        raise SystemExit(f"S003 {path.name}: {ds['source']} correspond a {', '.join(t[1] for t in found)}")
    if not found:
        warnings.append(f"S002 {path.name}: {ds['name']} : aucune table de contrat pour {ds['source']!r}")
    _, contract, columns = found[0] if found else (None, None, {})
    fields = {}
    for field in ds.get("fields") or []:
        sql = (field["expression"].get("sql") or "").strip().strip('`"')
        simple = re.fullmatch(NAME, sql) is not None
        column = columns.get(sql.lower()) if simple else None
        if contract and simple and column is None:
            warnings.append(f"S005 {path.name}: {ds['name']}.{field['name']} : colonne {sql!r} absente de {contract}")
        fields[field["name"].lower()] = column
    return {"name": ds["name"], "contract": contract, "columns": columns, "fields": fields,
            "metrics": {m["name"].lower(): m for m in ds.get("metrics") or []}}


def _reads(sql: str, datasets: dict, own: dict | None) -> tuple[set, set, bool]:
    """(colonnes lues, noms de datasets cites, tout est resolu) pour une expression de metrique."""
    columns, used, resolved = set(), set(), True
    text = re.sub(r"'(?:[^']|'')*'", " ", sql).replace("`", "").replace('"', "")

    def column(ds: dict, name: str | None) -> None:
        nonlocal resolved
        used.add(ds["name"])
        if name is None or ds["contract"] is None:
            resolved = False
        else:
            columns.add((ds["contract"], name))

    def aggregate(match) -> str:
        nonlocal resolved
        ds = datasets.get(match[1].lower())
        metric = ds and ds["metrics"].get(match[2].lower())
        if not metric:
            resolved = False
        else:
            sub = _reads(metric["expression"].get("sql") or "", datasets, ds)
            columns.update(sub[0])
            used.update(sub[1] | {ds["name"]})
            resolved = resolved and sub[2] and bool(metric["expression"].get("sql"))
        return " "

    if own is not None:
        used.add(own["name"])
    for ref in REF_RE.findall(AGG_RE.sub(aggregate, text)):
        parts = ref.lower().split(".")
        if own is not None and len(parts) == 1 and parts[0] in own["fields"]:
            column(own, own["fields"][parts[0]])
        elif own is not None and len(parts) == 2 and parts[0] == "source":
            column(own, own["columns"].get(parts[1]))
        elif own is None and len(parts) == 2 and parts[0] in datasets:
            column(datasets[parts[0]], datasets[parts[0]]["fields"].get(parts[1]))
        elif len(parts) > 1 or parts[0] not in KEYWORDS:
            resolved = False
    return columns, used, resolved


def _compile(sql: str, datasets: dict, own: dict | None) -> str:
    """Expression reecrite sur les colonnes de la table ; appelee seulement si tout est resolu."""

    def replace(match) -> str:
        if match["agg"]:
            ds = datasets[match["ds"].lower()]
            return "(" + _compile(ds["metrics"][match["metric"].lower()]["expression"]["sql"], datasets, ds) + ")"
        if not match["ref"]:
            return match[0]  # chaine entre quotes
        parts = match["ref"].lower().split(".")
        if own is not None and len(parts) == 1:
            return own["fields"].get(parts[0]) or match[0]
        if own is not None and parts[0] == "source":
            return own["columns"][parts[1]]
        if len(parts) == 2 and parts[0] in datasets:
            return datasets[parts[0]]["fields"][parts[1]]
        return match[0]

    pattern = (rf"'(?:[^']|'')*'|(?P<agg>(?i:\bAGG)\s*\(\s*(?P<ds>{NAME})\.(?P<metric>{NAME})\s*\))"
               rf"|(?P<ref>{REF_RE.pattern})")
    return re.sub(pattern, replace, sql.replace("`", "").replace('"', ""))


def _downstream(columns: set, edges: list, own: set) -> list[str]:
    seen, todo = set(columns), list(columns)
    while todo:
        node = todo.pop()
        for source, source_col, target, target_col in edges:
            if (source, source_col) == node and (target, target_col) not in seen:
                seen.add((target, target_col))
                todo.append((target, target_col))
    return sorted({table for table, _ in seen} - own)


def build_metrics(folder: Path, tables: list, edges: list) -> tuple[list[dict], list[str]]:
    """`tables` : (source physique, id de contrat, {colonne physique en minuscules: colonne du catalogue})."""
    paths = sorted(folder.rglob("*.ossie.yaml"))
    if not paths:
        return [], []
    validator = Draft202012Validator(json.loads(SCHEMA_PATH.read_text(encoding="utf-8")))
    out, warnings, names = [], [], {}
    for path in paths:
        model = _load(path, validator)
        if model["name"] in names:
            raise SystemExit(f"S004 {path.name}: modele {model['name']!r} deja declare par {names[model['name']]}")
        names[model["name"]] = path.name
        datasets = {d["name"].lower(): _dataset(d, tables, path, warnings) for d in model["datasets"]}
        scoped = [(m, datasets[d["name"].lower()]) for d in model["datasets"] for m in d.get("metrics") or []]
        for metric, own in scoped + [(m, None) for m in model.get("metrics") or []]:
            expression = metric["expression"]
            sql = expression.get("sql")
            columns, used, resolved = _reads(sql or "", datasets, own)
            linked = [{"name": d["name"], "contract": d["contract"]} for d in datasets.values() if d["name"] in used]
            out.append({
                "model": model["name"], "dataset": own["name"] if own else None, "name": metric["name"],
                "label": metric.get("display_name") or metric["name"], "datatype": metric.get("datatype"),
                "description": metric.get("description"),
                "hidden": bool((metric.get("extended_metadata") or {}).get("hidden")),
                "sql": sql, "dialects": expression.get("nonportable_dialects") or [],
                "datasets": linked,
                "columns": [{"contract": c, "column": n} for c, n in sorted(columns)],
                "resolved": bool(sql) and resolved,
                "compiled": _compile(sql, datasets, own)
                if sql and resolved and len({d["contract"] for d in linked}) == 1 else None,
                "downstream": _downstream(columns, edges, {d["contract"] for d in linked}),
            })
    return out, warnings
