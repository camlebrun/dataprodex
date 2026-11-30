#!/usr/bin/env python3
"""Controle complet — schema ODCS + lineage — en un seul process.

`make check` : equivalent de `make schema lineage` sans lire les contrats deux
fois (une seule passe de parsing, partagee, via tools.common.parse_contracts —
cache contenu-adresse compris). Sorties identiques aux deux outils separes.
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

from tools.common import CONTRACT_GLOB, REPO_ROOT, contracts_dir, find_contracts, parse_contracts
from tools.validate_lineage import run as lineage_run
from tools.validate_schema import SCHEMA_PATH, run as schema_run


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--root", type=Path, default=REPO_ROOT, help="racine contenant contracts/")
    parser.add_argument("--schema", type=Path, default=SCHEMA_PATH)
    parser.add_argument("--no-count", action="store_true", help="desactive le decompte strict L001 (repo en construction)")
    args = parser.parse_args(argv)

    if not find_contracts(args.root):
        print(f"ERREUR: aucun contrat {CONTRACT_GLOB} sous {contracts_dir(args.root)}", file=sys.stderr)
        return 1
    parsed = parse_contracts(args.root)

    ok = True
    results = schema_run(args.root, args.schema, parsed=parsed)
    failed = 0
    for path, messages in results.items():
        rel = path.relative_to(args.root)
        for msg in messages:
            print(f"[SCHEMA] {rel}: {msg}")
        failed += bool(messages)
    if failed:
        print(f"\n{failed} contrat(s) invalide(s) sur {len(results)} (schema ODCS).", file=sys.stderr)
        ok = False
    else:
        print(f"OK schema ODCS v3.2.0: {len(results)} contrat(s) valide(s).")

    errors = lineage_run(args.root, count=not args.no_count, parsed=parsed)
    for e in sorted(errors, key=lambda e: (e.code, e.where, e.message)):
        print(e)
    if errors:
        print(f"\n{len(errors)} erreur(s) de lineage/convention.", file=sys.stderr)
        ok = False
    else:
        print("OK lineage et conventions" + (" (decompte non verifie)." if args.no_count else " (decompte inclus)."))
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
