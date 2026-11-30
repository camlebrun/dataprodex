#!/usr/bin/env python3
"""Valide chaque contrat contracts/**/*.odcs.yaml contre le JSON Schema ODCS v3.2.0.

Code retour 0 si tout est valide, 1 sinon. Un message par erreur, avec le chemin du champ.

Les messages de validation sont mis au cache par contenu (tools/cache.py) : un
contrat modifie ou un schema modifie est revalide, les autres sont relus depuis
le cache local. Les absents au cache sont valides en parallele (un process par
cœur, les donnees restent sur disque : chaque ouvrier lit le pickle du cache).
"""
from __future__ import annotations

import argparse
import json
import os
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import yaml
from jsonschema import Draft201909Validator
from jsonschema.exceptions import best_match

from tools import cache
from tools.common import Parsed, REPO_ROOT, find_contracts, parse_contracts, parse_text

SCHEMA_PATH = REPO_ROOT / "schema" / "odcs-v3.2.0.schema.json"


def format_path(error) -> str:
    out = ""
    for part in error.absolute_path:
        out += f"[{part}]" if isinstance(part, int) else (f".{part}" if out else str(part))
    return out or "<racine>"


def leaf(error):
    """Descend dans les sous-erreurs (oneOf, anyOf, if/then) pour un message lisible."""
    while error.context:
        error = best_match(error.context)
    return error


def validate_data(data, validator: Draft201909Validator) -> list[str]:
    """Messages d'erreur d'un contrat deja parse (dict YAML) contre le schema."""
    if not isinstance(data, dict):
        return ["le contrat doit etre un objet YAML"]
    messages = []
    for err in sorted(validator.iter_errors(data), key=lambda e: list(map(str, e.absolute_path))):
        err = leaf(err)
        message = f"{format_path(err)}: {err.message}"
        if message not in messages:
            messages.append(message)
    return messages


def validate_file(path: Path, validator: Draft201909Validator) -> list[str]:
    """Variante autonome : lit et parse le fichier, puis valide (sans cache)."""
    try:
        data = yaml.safe_load(path.read_text(encoding="utf-8"))
    except yaml.YAMLError as exc:
        return [f"YAML invalide: {exc}"]
    return validate_data(data, validator)


# Validation distribuee : le schema est compile une fois par ouvrier (initialisateur),
# le contrat vient du pickle du cache par contenu — jamais par IPC.

_validator: Draft201909Validator | None = None


def _init_worker(schema_bytes: bytes) -> None:
    global _validator
    _validator = Draft201909Validator(json.loads(schema_bytes))


def _validate_from_cache(payload: tuple[str, str, str]) -> tuple[str, list[str]]:
    root, path, sha = payload
    data = cache.load(Path(root), "parsed", sha)
    if data is None:  # cache defaillant (lecture seule) : parse direct en dernier recours
        data, _ = parse_text(Path(path).read_bytes())
    return path, validate_data(data, _validator)


def _validate_misses(root: Path, misses: list[tuple[str, str, str]], validator, schema_bytes: bytes) -> dict[str, list[str]]:
    out: dict[str, list[str]] = {}
    if len(misses) >= 16:
        try:
            with ProcessPoolExecutor(max_workers=os.cpu_count() or 4,
                                     initializer=_init_worker, initargs=(schema_bytes,)) as pool:
                for path, msgs in pool.map(_validate_from_cache, misses):
                    out[path] = msgs
            return out
        except Exception:  # noqa: BLE001 - environnement sans processus : en serie
            pass
    for _root_s, path, sha in misses:
        data = cache.load(root, "parsed", sha)
        if data is None:
            data, _ = parse_text(Path(path).read_bytes())
        out[path] = validate_data(data, validator)
    return out


def run(root: Path, schema_path: Path = SCHEMA_PATH, parsed: list[Parsed] | None = None) -> dict[Path, list[str]]:
    """Valide tous les contrats. `parsed` : contrats deja parsés dans le process
    appelant (tools/check.py) ; sinon lecture directe, via le cache contenu-adresse."""
    schema_bytes = schema_path.read_bytes()
    validator = Draft201909Validator(json.loads(schema_bytes))
    schema_sha = cache.digest(schema_bytes)
    results: dict[Path, list[str]] = {}
    keep: set[str] = set()
    misses: list[tuple[str, str, str]] = []  # (root, chemin, sha)
    miss_keys: dict[str, str] = {}
    for pc in parsed if parsed is not None else parse_contracts(root):
        if pc.error is not None:
            results[pc.path] = [f"YAML invalide: {pc.error}"]
            continue
        if not isinstance(pc.data, dict):
            results[pc.path] = ["le contrat doit etre un objet YAML"]
            continue
        key = cache.digest(schema_sha, pc.sha)
        keep.add(key)
        messages = validate_data(pc.data, validator) if not cache.enabled() else cache.load(root, "schema", key)
        if messages is not None:
            results[pc.path] = messages
        else:
            misses.append((str(root), str(pc.path), pc.sha))
            miss_keys[str(pc.path)] = key
    for path, messages in _validate_misses(root, misses, validator, schema_bytes).items():
        results[Path(path)] = messages
        cache.store(root, "schema", miss_keys[path], messages)
    cache.prune(root, "schema", keep)
    return results


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, default=REPO_ROOT)
    parser.add_argument("--schema", type=Path, default=SCHEMA_PATH)
    args = parser.parse_args(argv)

    results = run(args.root, args.schema)
    if not results:
        print(f"ERREUR: aucun contrat *.odcs.yaml sous {args.root / 'contracts'}", file=sys.stderr)
        return 1
    failed = 0
    for path, messages in results.items():
        rel = path.relative_to(args.root)
        for msg in messages:
            print(f"[SCHEMA] {rel}: {msg}")
        failed += bool(messages)
    if failed:
        print(f"\n{failed} contrat(s) invalide(s) sur {len(results)}.", file=sys.stderr)
        return 1
    print(f"OK schema ODCS v3.2.0: {len(results)} contrat(s) valide(s).")
    return 0


if __name__ == "__main__":
    sys.exit(main())
