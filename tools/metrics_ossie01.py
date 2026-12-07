"""Ossie 0.1.x en JSON (le format que dbt 1.12 lit dans osi/), traduit vers la forme interne."""
from __future__ import annotations

import json
from pathlib import Path

from jsonschema import Draft202012Validator
from jsonschema.exceptions import best_match

SCHEMA_PATH = Path(__file__).resolve().parent.parent / "schema" / "ossie-0.1.1.json"
VERSIONS = ("0.1.0", "0.1.1")


def _expression(expression: dict) -> dict:
    """Seul ANSI_SQL est analyse ; un dialecte proprietaire est affiche tel quel."""
    for item in expression["dialects"]:
        if item["dialect"] == "ANSI_SQL":
            return {"sql": item["expression"]}
    return {"nonportable_dialects": expression["dialects"]}


def load(folder: Path) -> tuple[list[tuple[Path, dict, str, dict]], list[tuple[Path, str]]]:
    """(modeles, fichiers ecartes) : un fichier fautif est ecarte et signale, pas leve (Req. 11).
    Le bloc source des metriques est reecrit depuis l'objet declare (la stdlib JSON ne donne
    pas de positions) : meme contenu, meme ordre."""
    validator = Draft202012Validator(json.loads(SCHEMA_PATH.read_text(encoding="utf-8")))
    out, errors = [], []
    for path in sorted(folder.rglob("*.json")):
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
        except ValueError as exc:
            errors.append((path, f"S001 {path.name}: {exc}"))
            continue
        if not isinstance(data, dict) or "semantic_model" not in data:
            continue
        if data.get("version") not in VERSIONS:
            errors.append((path, f"S001 {path.name}: version {data.get('version')!r}, attendu {' ou '.join(VERSIONS)}"))
            continue
        error = best_match(validator.iter_errors({**data, "version": "0.1.1"}))
        if error:
            where = ".".join(str(p) for p in error.absolute_path) or "<racine>"
            errors.append((path, f"S001 {path.name}: {where}: {error.message}"))
            continue
        for model in data["semantic_model"]:
            datasets = [{**d, "fields": [{**f, "expression": _expression(f["expression"])} for f in d.get("fields") or []]}
                        for d in model["datasets"]]
            metrics = [{**m, "expression": _expression(m["expression"])} for m in model.get("metrics") or []]
            blocks = {(d["name"], m["name"]): json.dumps(m, ensure_ascii=False, indent=2)
                      for d in model["datasets"] for m in d.get("metrics") or []}
            blocks.update({(None, m["name"]): json.dumps(m, ensure_ascii=False, indent=2)
                           for m in model.get("metrics") or []})
            out.append((path, {"name": model["name"], "datasets": datasets, "metrics": metrics},
                        f"Ossie {data['version']}", blocks))  # le tag du format de declaration
    return out, errors
