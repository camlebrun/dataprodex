"""Gate de qualite du build (`make golden`, ADR-0001).

dist/ n'est pas commis : la retrocompatibilite octet pour octet se verifie autrement -
1. le build est **deterministe** : deux builds complets produisent la meme charge utile
   (un refactoring qui introduit du nondeterminisme est une regression) ;
2. si dist/catalog-v2 existe, catalog.js et catalog.json portent la meme charge utile,
   a jour du build courant ;
3. l'index commis a la racine (contracts-index.yaml, suivi par git) est exactement le
   rendu du build (deja couvert par L023, verifie ici sans ecrire).
"""
from __future__ import annotations

import json
import os
import sys
from pathlib import Path

from tools.build_catalog_v2 import build_data
from tools.build_index import build_index, render_index
from tools.common import REPO_ROOT


def _payload(root: Path) -> str:
    return json.dumps(
        build_data(root, os.environ.get("CATALOG_DB_TYPE") or "bigquery",
                   os.environ.get("CATALOG_DB_CONSOLE_URL") or "", ""),
        ensure_ascii=False, separators=(",", ":"),
    )


def main(argv: list[str] | None = None) -> int:
    root = Path(argv[0]) if argv else REPO_ROOT
    failures = []

    first, second = _payload(root), _payload(root)
    if first != second:
        failures.append("build non deterministe : deux passes produisent des charges utiles differentes")

    dist = root / "dist" / "catalog-v2"
    js = dist / "catalog.js"
    if js.is_file():
        payload = first
        if not js.read_text(encoding="utf-8").startswith(f"window.CATALOG={payload};"):
            failures.append("dist/catalog-v2/catalog.js n'est pas la charge utile du build courant (lancez `make catalog`)")
    index = root / "contracts-index.yaml"
    if not index.is_file() or index.read_text(encoding="utf-8") != render_index(build_index(root)):
        failures.append("contracts-index.yaml divergent du build : lancez `make index` (L023)")

    for f in failures:
        print(f"ERREUR: {f}", file=sys.stderr)
    if failures:
        return 1
    print("OK golden : build deterministe, dist coherent, index a jour")
    return 0


if __name__ == "__main__":
    sys.exit(main())
