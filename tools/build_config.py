"""Configuration du catalogue : dataprodex.config.yaml.

Le fichier est cree par le code (`make config`, option --init : gabarit ci-dessous),
puis editable a la main. Chargement et validation vivent dans tools/common.py
(load_config) ; ce module expose la CLI : --init (cree si absent), --reset (defauts),
sans option : valide et affiche la configuration resolue.
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

import yaml

from tools.common import CONFIG_FILE, REPO_ROOT, load_config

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

# Couches structurelles (docs/conventions.md) : liste ordonnee, l'ordre porte la semantique —
# index 0 = couche source (miroirs des systemes externes), derniere = produits. Chaque contrat
# declare sa couche dans customProperties (property: layer, vendor dataprodex) ; les dossiers
# ne sont jamais lus. Un champ derivable de la position n'existe pas ici. noPii : couche
# intermediaire sans donnee personnelle directe (L020, ecriture du hachage L012).
layers:
  - id: raw
    label: Sources
    hint: source tables
  - id: core
    label: Core
    hint: shared business rules
    noPii: true
  - id: customer
    label: Customer
    hint: ready for analysis

# Decomptes attendus (regle L001, facultatifs) ; section absente = regle eteinte.
# Par couche : total, puis la repartition par source pour la couche source.
# counts:
#   raw: { total: 15, shopify: 4 }

# Systemes sources externes (regle L006), cites dans les transformSourceObjects des
# contrats de la couche source : <systeme>#<objet>.<champ>.
# systems:
#   shopify: shopify_admin_api

# Mention « demo » a cote des alertes de classification : reservee a un catalogue de demonstration.
demo: false

# Chemins configurables : dossier des data contracts et fichiers de gouvernance.
# Relatifs a la racine du projet, sans '..'.
paths:
  contracts: contracts     # dossier des contrats (*.odcs.yaml) ; l'organisation interne est libre
  flows: docs/flows.yaml    # declaration des flux metiers
  markings: docs/markings.yaml  # marquages de diffusion

# Defauts des reglages Settings (le choix de l'utilisateur en localStorage l'emporte).
settings:
  default:
    group: layer      # layer | flow : groupement par defaut du registre et de l'arbre
    treeRaw: true     # afficher les sources (raw__) dans la barre de gauche, vue flux
    classFilter: true # filtre de donnees (personnel, C3, marquages)
    sql: false        # afficher le SQL
    ai: false         # vue IA (necessite aussi la fonction /api/ask deployee)
"""


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--root", type=Path, default=REPO_ROOT, help="racine du projet (contient " + CONFIG_FILE + ")")
    ap.add_argument("--init", action="store_true", help=f"cree {CONFIG_FILE} avec les valeurs par defaut s'il est absent")
    ap.add_argument("--reset", action="store_true", help=f"ecrase {CONFIG_FILE} avec les valeurs par defaut (editions perdues)")
    args = ap.parse_args(argv)

    path = args.root / CONFIG_FILE
    if args.reset:
        path.parent.mkdir(parents=True, exist_ok=True)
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
