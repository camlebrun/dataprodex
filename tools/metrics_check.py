"""`make metrics-check` : doublons de definitions de metriques (Req. 12).

Compare les textes : meme nom ou label avec des expressions declarees differentes, ou meme
expression compilee sur les memes colonnes sous deux noms. La comparaison de texte ne prouve
pas l'equivalence. Sortie JSON deterministe ; code de sortie non nul si un doublon est
trouve, pour qu'une CI d'adoptant puisse bloquer.
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

from tools.build_catalog_v2 import build_data
from tools.common import REPO_ROOT


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--root", type=Path, default=REPO_ROOT)
    args = ap.parse_args(argv)
    duplicates = build_data(args.root).get("metricsDuplicates", [])
    print(json.dumps({"duplicates": duplicates, "count": len(duplicates)}, ensure_ascii=False, indent=2))
    return 1 if duplicates else 0


if __name__ == "__main__":
    sys.exit(main())
