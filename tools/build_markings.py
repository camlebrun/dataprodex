"""Marquages de diffusion : docs/markings.yaml (chemin configurable : paths.markings).

Le fichier est cree par le code (`make markings`, option --init : gabarit ci-dessous),
puis editable a la main — c'est la source de vérité des marquages (tag, label, short).
Validation : tools/common.load_markings ; la regle L021 verifie le vocabulaire ferme
et la transmission des marquages aux colonnes dérivées.
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

from tools.common import REPO_ROOT, load_markings, markings_file

TEMPLATE = """\
# Marquages de diffusion, en plus de la classification C0-C3.
# Créé par `make markings` (tools/build_markings.py --init) ; éditable à la main ensuite.
# Un marquage se pose comme tag sur une colonne et se transmet a toute colonne qui en derive.
- tag: ec_c3
  label: Export control (EC_C3)
  short: EC_C3
- tag: comex_only
  label: COMEX only
  short: COMEX only
"""


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--root", type=Path, default=REPO_ROOT, help="racine du projet")
    ap.add_argument("--init", action="store_true", help="cree le fichier des marquages avec le gabarit s'il est absent")
    ap.add_argument("--reset", action="store_true", help="ecrase le fichier avec le gabarit (editions perdues)")
    args = ap.parse_args(argv)

    path = markings_file(args.root)
    if args.reset:
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(TEMPLATE, encoding="utf-8")
        print(f"OK marquages regeneres avec le gabarit -> {path}")
    elif args.init and not path.is_file():
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(TEMPLATE, encoding="utf-8")
        print(f"OK marquages crees -> {path}")
    elif args.init:
        print(f"OK {path} deja present (non ecrase ; --reset pour restaurer le gabarit)")

    markings = load_markings(args.root)
    print(f"OK {path} valide : {len(markings)} marquages ({', '.join(m['tag'] for m in markings)})")
    return 0


if __name__ == "__main__":
    sys.exit(main())
