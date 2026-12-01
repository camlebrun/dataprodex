"""Index du catalogue : contracts-index.yaml, resume pre-rempli de tous les contrats.

Genere depuis le dossier des data contracts (configurable : paths.contracts, defaut
contracts/) — source de verite, inchangee par l'index — et le fichier des flux
(paths.flows, defaut docs/flows.yaml) : id, name, domain, layer, path, plus source
(raw) ou flow (customer). Le fichier commite a la racine du depot est verifie par la
regle L023 de tools/validate_lineage.py : le regenerer doit produire le meme contenu
(`make index`). Le catalogue embarque aussi la section flows dans catalog.js.
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

import yaml

from tools.common import Layers, Parsed, REPO_ROOT, flows_file, load_flows, parse_contracts, resolve_layers
from tools.validate_lineage import REF_RE, all_props, load_contracts, sources_of

HEADER = """\
# contracts-index.yaml — index pré-rempli de tous les contrats (généré, jamais édité à la main).
# Source de vérité : le dossier des contrats (paths.contracts, défaut contracts/) et le
# fichier des flux (paths.flows). Régénérer avec `make index` (tools/build_index.py) ;
# la règle L023 de tools/validate_lineage.py bloque la CI si ce fichier n'est pas à jour.
# `reads` = lineage au niveau contrat (ids lus directement) ; les flux et couches nourrissent
# la vue ?group=flow du catalogue (lecture seule).
"""


def _reads(c, known: set[str]) -> list[str]:
    """Lineage au niveau contrat : ids des contrats lus directement (transformSourceObjects),
    tries. Un raw ne lit rien (systeme externe only) ; l'ensemble vide est omis."""
    out = set()
    for prop in all_props(c):
        for ref in sources_of(prop.node) or []:
            m = REF_RE.match(str(ref))
            if m and m["contract"] in known:
                out.add(m["contract"])
    return sorted(out)


def build_index(root: Path, parsed: list[Parsed] | None = None, layers: Layers | None = None) -> dict:
    """Index dérivé des contrats + de docs/flows.yaml : une entrée par contrat + la section flows.
    `parsed` : contrats déjà parsés dans le process appelant (validation, catalogue)."""
    if layers is None:
        layers = resolve_layers(root)
    contracts, errors = load_contracts(root, layers, parsed)
    bad = [e for e in errors if e.code == "L002"]
    if bad:
        raise SystemExit("ERREUR: " + " ; ".join(str(e) for e in bad))
    flow_meta = load_flows(root)
    known = {c.cid for c in contracts if isinstance(c.cid, str)}
    # Lineage au niveau contrat, calcule en premier : reads (ids lus) puis sources (systemes
    # d'origine, transitivement) ont besoin du graphe complet.
    reads_of = {}
    for c in contracts:
        reads = _reads(c, known)
        if reads:
            reads_of[c.cid] = reads
    raw_system = {c.cid: c.source for c in contracts if c.layer and layers.is_source(c.layer)}
    sources_cache: dict[str, set[str]] = {}

    def systems_of(cid: str, seen: set[str]) -> set[str]:
        """Systemes sources dont un contrat derive (fermeture transitive sur reads)."""
        if cid in sources_cache:
            return sources_cache[cid]
        if cid in seen:  # L005 interdit les cycles ; garde-fou au cas ou
            return set()
        seen.add(cid)
        if cid in raw_system:
            out = {raw_system[cid]}
        else:
            out = set()
            for target in reads_of.get(cid, []):
                out |= systems_of(target, seen)
        sources_cache[cid] = out
        return out

    entries = []
    for c in sorted(contracts, key=lambda c: c.rel):
        entry = {"id": c.cid, "name": c.data.get("name"), "domain": c.data.get("domain"), "layer": c.layer, "path": c.rel}
        if c.layer is None:
            del entry["layer"]  # contrat libre (ADR-0001 lot 3) : pas de couche, pas de cle
        reads = reads_of.get(c.cid, [])
        if reads:
            entry["reads"] = reads
        if c.layer and layers.is_source(c.layer):
            entry["source"] = c.source
        if c.flows:
            for flow in c.flows:
                if flow not in flow_meta:
                    raise SystemExit(f"ERREUR: flux '{flow}' ({c.rel}) non déclaré dans {flows_file(root)}")
            entry["flow"] = c.flows[0]  # premier flux ; les contrats multi-flux arrivent avec la vue UI (ADR-0001)
        if c.layer and layers.derived(c.layer):
            systems = sorted(systems_of(c.cid, set()))
            if systems:
                entry["sources"] = systems
        entries.append(entry)
    by_id_layer = {c.cid: c.layer for c in contracts}
    flows = []
    for fid, meta in flow_meta.items():
        products = [e["id"] for e in entries if e.get("flow") == fid]
        # Couches que lit le flux : union des couches lisibles par celles de ses produits.
        reads = []
        for pid in products:
            product_layer = by_id_layer.get(pid)
            for lid in (layers.reads(product_layer) if product_layer else []):
                if lid not in reads:
                    reads.append(lid)
        flows.append({
            "id": fid,
            "question": meta["question"],
            "owner": meta["owner"],
            "reads": sorted(reads),
            "products": products,
        })
    # Ordre des couches pour le catalogue : celui de la config (dataprodex.config.yaml, layers:).
    found = {e["layer"] for e in entries if "layer" in e}
    return {
        "apiVersion": "dataprodex/v1", "kind": "CatalogIndex",
        "layers": [l for l in layers.ids if l in found],
        "contracts": entries, "flows": flows,
    }


def render_index(index: dict) -> str:
    """Rendu YAML déterministe (ordre des cles conserve, contrats tries par chemin)."""
    return HEADER + yaml.safe_dump(index, sort_keys=False, allow_unicode=True, width=140)


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--root", type=Path, default=REPO_ROOT, help="racine contenant contracts/")
    ap.add_argument("--check", action="store_true", help="verifie que contracts-index.yaml est a jour, sans ecrire")
    args = ap.parse_args(argv)

    index = build_index(args.root)
    text = render_index(index)
    target = args.root / "contracts-index.yaml"
    if args.check:
        if not target.is_file() or target.read_text(encoding="utf-8") != text:
            print(f"ERREUR: {target.name} est absent ou obsoletes — lancez `make index`", file=sys.stderr)
            return 1
        print(f"OK {target.name} a jour ({len(index['contracts'])} contrats, {len(index['flows'])} flux)")
        return 0
    target.write_text(text, encoding="utf-8")
    print(f"OK index -> {target} ({len(index['contracts'])} contrats, {len(index['flows'])} flux)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
