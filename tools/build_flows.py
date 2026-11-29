"""Déclaration des flux métiers : docs/flows.yaml (chemin configurable : paths.flows).

Le fichier est cree par le code (`make flows`, option --init : gabarit ci-dessous),
puis editable a la main — c'est la source de vérité des flux (question, owner).
Validation : tools/common.load_flows ; la regle L009 verifie que tout dossier
contracts/customer/<flux>/ y est déclaré, L023 via tools/build_index.py.
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

from tools.common import REPO_ROOT, flows_file, load_flows

TEMPLATE = """\
# Flux métiers : un flux regroupe les produits customer (le dossier des contrats,
# paths.contracts, contient un sous-dossier customer/<flux>/ par flux).
# Créé par `make flows` (tools/build_flows.py --init) ; éditable à la main ensuite.
# `reads` et `products` sont dérivés des contrats (L004/L009), jamais déclarés ici.
flows:
  - id: acquisition
    question: "Combien coûte un nouveau client par campagne, et que rapporte-t-il ?"
    owner: team-acquisition
  - id: audiences
    question: "Qui cibler, exclure ou relancer, parmi les clients consentants ?"
    owner: team-crm
  - id: sales
    question: "Comment évoluent la base clients et le chiffre d'affaires ?"
    owner: team-finance
"""


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--root", type=Path, default=REPO_ROOT, help="racine du projet")
    ap.add_argument("--init", action="store_true", help="cree le fichier des flux avec le gabarit s'il est absent")
    ap.add_argument("--reset", action="store_true", help="ecrase le fichier avec le gabarit (editions perdues)")
    args = ap.parse_args(argv)

    path = flows_file(args.root)
    if args.reset:
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(TEMPLATE, encoding="utf-8")
        print(f"OK flux regeneres avec le gabarit -> {path}")
    elif args.init and not path.is_file():
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(TEMPLATE, encoding="utf-8")
        print(f"OK flux crees -> {path}")
    elif args.init:
        print(f"OK {path} deja present (non ecrase ; --reset pour restaurer le gabarit)")

    flows = load_flows(args.root)
    print(f"OK {path} valide : {len(flows)} flux ({', '.join(flows)})")
    return 0


if __name__ == "__main__":
    sys.exit(main())
