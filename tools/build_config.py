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

# Gabarit ecrit par --init/--reset : creation du fichier par le code, jamais a la main.
TEMPLATE = """\
# dataprodex.config.yaml — configuration du catalogue dataprodex.
# Cree par `make config` (tools/build_config.py --init) ; valide et injecte dans catalog.js
# a chaque build. Editable a la main ensuite ; `--reset` restaure les valeurs par defaut.
apiVersion: dataprodex/v1
kind: CatalogConfig

# Couleur de marque (liens, boutons actifs, focus de selection) — un seul accent.
brand:
  accent: "#4b2fbf"

# Habillage des couches (contracts-index.yaml porte l'ordre et la liste ; ici le libelle
# et l'astuce affiches). Une couche non listee affiche son id tel quel.
layers:
  raw:
    label: Sources
    hint: source tables
  core:
    label: Core
    hint: shared business rules
  customer:
    label: Customer
    hint: ready for analysis

# Defauts des reglages Settings (le choix de l'utilisateur en localStorage l'emporte).
settings:
  default:
    group: layer      # layer | flow : groupement par defaut du registre et de l'arbre
    treeRaw: true     # afficher les sources (raw__) dans la barre de gauche, vue flux
    classFilter: true # filtre de donnees (personnel, C3, marquages)
    sql: false        # afficher le SQL
    ai: false         # vue IA (necessite aussi la fonction /api/ask deployee)
"""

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
    ap.add_argument("--init", action="store_true", help=f"cree {CONFIG_FILE} avec les valeurs par defaut s'il est absent")
    ap.add_argument("--reset", action="store_true", help=f"ecrase {CONFIG_FILE} avec les valeurs par defaut (editions perdues)")
    args = ap.parse_args(argv)

    path = args.root / CONFIG_FILE
    if args.reset:
        path.write_text(TEMPLATE, encoding="utf-8")
        print(f"OK {CONFIG_FILE} regenere avec les valeurs par defaut -> {path}")
    elif args.init and not path.is_file():
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(TEMPLATE, encoding="utf-8")
        print(f"OK {CONFIG_FILE} cree -> {path}")
    elif args.init:
        print(f"OK {CONFIG_FILE} deja present (non ecrase ; --reset pour restaurer les defauts)")

    config = load_config(args.root)
    if not path.is_file():
        print(f"OK configuration par defaut ({CONFIG_FILE} absent)")
    else:
        print(f"OK {CONFIG_FILE} valide")
    yaml.safe_dump(config, sys.stdout, sort_keys=False, allow_unicode=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
