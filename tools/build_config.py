"""Configuration du catalogue : dataprodex.config.yaml, chargé et validé ici.

Le YAML est la source de vérité des options d'affichage (marque, habillage des couches,
défauts des réglages Settings). Ce module le lit, valide sa structure et l'injecte dans
le payload du catalogue (clé "config") ; sans fichier, les valeurs par défaut s'appliquent.
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

import yaml

from tools.common import REPO_ROOT, load_yaml

CONFIG_FILE = "dataprodex.config.yaml"
GROUPS = ("layer", "flow")

DEFAULTS: dict = {
    "brand": {"accent": "#4b2fbf"},
    "layers": {},  # label/hint par id de couche ; une couche absente affiche son id
    "settings": {"default": {"group": "layer", "treeRaw": True, "classFilter": True, "sql": False, "ai": False}},
}


def _fail(message: str) -> None:
    raise SystemExit(f"ERREUR: {CONFIG_FILE}: {message}")


def _validate(data: dict) -> dict:
    if not isinstance(data, dict):
        _fail("le document doit être un objet YAML")
    if data.get("apiVersion") not in (None, "dataprodex/v1") or data.get("kind") not in (None, "CatalogConfig"):
        _fail("apiVersion doit valoir dataprodex/v1 et kind CatalogConfig")

    brand = data.get("brand", {})
    if not isinstance(brand, dict):
        _fail("brand doit être un objet")
    accent = brand.get("accent", DEFAULTS["brand"]["accent"])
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
    ref = DEFAULTS["settings"]["default"]
    if defaults.get("group", ref["group"]) not in GROUPS:
        _fail(f"settings.default.group doit valoir {' ou '.join(GROUPS)}")
    for key in ("treeRaw", "classFilter", "sql", "ai"):
        if key in defaults and not isinstance(defaults[key], bool):
            _fail(f"settings.default.{key} doit être un booléen")
    defaults.setdefault("group", ref["group"])
    for key, value in ref.items():
        defaults.setdefault(key, value)
    settings["default"] = defaults

    return {"brand": brand, "layers": layers, "settings": settings}


def load_config(root: Path) -> dict:
    """Charge dataprodex.config.yaml (ou les défauts) puis valide sa structure."""
    path = root / CONFIG_FILE
    data = load_yaml(path) if path.is_file() else {}
    return _validate(data or {})


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--root", type=Path, default=REPO_ROOT, help="racine contenant contracts/ et " + CONFIG_FILE)
    args = ap.parse_args(argv)
    config = load_config(args.root)
    path = args.root / CONFIG_FILE
    if not path.is_file():
        print(f"OK configuration par defaut ({CONFIG_FILE} absent)")
    else:
        print(f"OK {CONFIG_FILE} valide")
    yaml.safe_dump(config, sys.stdout, sort_keys=False, allow_unicode=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
