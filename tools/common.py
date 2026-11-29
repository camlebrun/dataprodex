"""Utilitaires partages par les outils de validation.

Porte aussi la configuration du site (dataprodex.config.yaml) : chargement, validation
des sections (brand, layers, settings, paths) et resolution des chemins configurables
(dossier des contrats, fichier des flux) avec valeurs par defaut.
"""
from __future__ import annotations

from pathlib import Path

import yaml

REPO_ROOT = Path(__file__).resolve().parent.parent
CONTRACT_GLOB = "*.odcs.yaml"
CONFIG_FILE = "dataprodex.config.yaml"
GROUPS = ("layer", "flow")

DEFAULT_PATHS = {"contracts": "contracts", "flows": "docs/flows.yaml", "markings": "docs/markings.yaml"}
DEFAULT_SETTINGS = {"group": "layer", "treeRaw": True, "classFilter": True, "sql": False, "ai": False}


class _Loader(yaml.SafeLoader):
    """SafeLoader qui garde les dates/timestamps en chaines (le schema ODCS les type string)."""


_Loader.yaml_implicit_resolvers = {
    key: [(tag, rx) for tag, rx in resolvers if tag != "tag:yaml.org,2002:timestamp"]
    for key, resolvers in yaml.SafeLoader.yaml_implicit_resolvers.items()
}


def load_yaml(path: Path):
    with path.open(encoding="utf-8") as fh:
        return yaml.load(fh, Loader=_Loader)  # noqa: S506 - loader derive de SafeLoader


def _fail(message: str) -> None:
    raise SystemExit(f"ERREUR: {CONFIG_FILE}: {message}")


def _validate_paths(data: dict) -> dict:
    paths = data.get("paths", {})
    if not isinstance(paths, dict):
        _fail("paths doit être un objet {contracts: <dossier>, flows: <fichier>}")
    for key in ("contracts", "flows"):
        if key not in paths:
            continue
        value = paths[key]
        if not isinstance(value, str) or not value.strip():
            _fail(f"paths.{key} doit être un chemin relatif non vide")
        p = Path(value)
        if p.is_absolute() or ".." in p.parts:
            _fail(f"paths.{key} doit être relatif à la racine du projet, sans '..' (pas {value!r})")
    merged = dict(DEFAULT_PATHS)
    merged.update({k: v for k, v in paths.items() if k in DEFAULT_PATHS})
    return merged


def _validate(data: dict) -> dict:
    if not isinstance(data, dict):
        _fail("le document doit être un objet YAML")
    if data.get("apiVersion") not in (None, "dataprodex/v1") or data.get("kind") not in (None, "CatalogConfig"):
        _fail("apiVersion doit valoir dataprodex/v1 et kind CatalogConfig")

    brand = data.get("brand", {})
    if not isinstance(brand, dict):
        _fail("brand doit être un objet")
    accent = brand.get("accent", "#4b2fbf")
    if not isinstance(accent, str) or not (accent.startswith("#") and len(accent) in (4, 7)):
        _fail(f"brand.accent doit être une couleur hexadécimale (#rgb ou #rrggbb), pas {accent!r}")
    brand["accent"] = accent

    layers = data.get("layers", {})
    if not isinstance(layers, dict):
        _fail("layers doit être un objet {<id>: {label, hint}}")
    for lid, meta in layers.items():
        if not isinstance(meta, dict) or not isinstance(meta.get("label"), str):
            _fail(f"layers.{lid} doit être un objet avec un `label` texte")

    settings = data.get("settings", {})
    defaults = settings.get("default", {}) if isinstance(settings, dict) else {}
    if not isinstance(defaults, dict):
        _fail("settings.default doit être un objet")
    if defaults.get("group", DEFAULT_SETTINGS["group"]) not in GROUPS:
        _fail(f"settings.default.group doit valoir {' ou '.join(GROUPS)}")
    for key in ("treeRaw", "classFilter", "sql", "ai"):
        if key in defaults and not isinstance(defaults[key], bool):
            _fail(f"settings.default.{key} doit être un booléen")
    for key, value in DEFAULT_SETTINGS.items():
        defaults.setdefault(key, value)
    settings["default"] = defaults

    demo = data.get("demo", False)
    if not isinstance(demo, bool):
        _fail("demo doit être un booléen")

    paths = _validate_paths(data)
    return {"brand": brand, "layers": layers, "settings": settings, "paths": paths, "demo": demo}


def load_config(root: Path) -> dict:
    """Charge dataprodex.config.yaml (ou les défauts) puis valide sa structure."""
    path = root / CONFIG_FILE
    data = load_yaml(path) if path.is_file() else {}
    return _validate(data or {})


def paths_of(root: Path) -> dict:
    """Chemins configurables : dossier des contrats et fichier des flux métiers."""
    return load_config(root)["paths"]


def contracts_dir(root: Path) -> Path:
    return root / paths_of(root)["contracts"]


def find_contracts(root: Path) -> list[Path]:
    """Tous les contrats sous le dossier configuré (paths.contracts, défaut contracts/), triés."""
    return sorted(contracts_dir(root).rglob(CONTRACT_GLOB))


def flows_file(root: Path) -> Path:
    return root / paths_of(root)["flows"]


def markings_file(root: Path) -> Path:
    return root / paths_of(root)["markings"]


def load_markings(root: Path) -> list[dict]:
    """Marquages de diffusion declares dans le fichier configure (paths.markings)."""
    path = markings_file(root)
    if not path.is_file():
        return []
    markings = load_yaml(path) or []
    if not isinstance(markings, list) or not all(
            isinstance(m, dict) and all(isinstance(m.get(k), str) and m.get(k) for k in ("tag", "label", "short"))
            for m in markings):
        raise SystemExit(f"ERREUR: {path} doit être une liste d'objets avec `tag`, `label` et `short` texte")
    tags = [m["tag"] for m in markings]
    if len(tags) != len(set(tags)):
        raise SystemExit(f"ERREUR: {path} : tags dupliqués ({', '.join(sorted(t for t in tags if tags.count(t) > 1))})")
    return markings


def load_flows(root: Path) -> dict[str, dict]:
    """Flux métiers déclarés dans le fichier configuré (paths.flows) : {id: {question, owner}}."""
    path = flows_file(root)
    if not path.is_file():
        raise SystemExit(f"ERREUR: {path} absent — déclarez-y au moins les flux de la couche customer")
    data = load_yaml(path) or {}
    flows = data.get("flows") if isinstance(data, dict) else None
    if not isinstance(flows, list) or not all(isinstance(f, dict) and isinstance(f.get("id"), str) for f in flows):
        raise SystemExit(f"ERREUR: {path} doit contenir une liste `flows:` d'objets avec un `id`")
    return {f["id"]: {"question": str(f.get("question") or ""), "owner": str(f.get("owner") or "")} for f in flows}
