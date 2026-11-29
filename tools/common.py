"""Utilitaires partages par les outils de validation."""
from __future__ import annotations

from pathlib import Path

import yaml

REPO_ROOT = Path(__file__).resolve().parent.parent
CONTRACT_GLOB = "*.odcs.yaml"


class _Loader(yaml.SafeLoader):
    """SafeLoader qui garde les dates/timestamps en chaines (le schema ODCS les type string)."""


_Loader.yaml_implicit_resolvers = {
    key: [(tag, rx) for tag, rx in resolvers if tag != "tag:yaml.org,2002:timestamp"]
    for key, resolvers in yaml.SafeLoader.yaml_implicit_resolvers.items()
}


def load_yaml(path: Path):
    with path.open(encoding="utf-8") as fh:
        return yaml.load(fh, Loader=_Loader)  # noqa: S506 - loader derive de SafeLoader


def find_contracts(root: Path) -> list[Path]:
    """Tous les contrats sous <root>/contracts, tries."""
    return sorted((root / "contracts").rglob(CONTRACT_GLOB))


FLOWS_FILE = "docs/flows.yaml"


def load_flows(root: Path) -> dict[str, dict]:
    """Flux métiers déclarés dans docs/flows.yaml : {id: {question, owner}}."""
    path = root / FLOWS_FILE
    if not path.is_file():
        raise SystemExit(f"ERREUR: {FLOWS_FILE} absent — déclarez-y au moins les flux de contracts/customer/")
    data = load_yaml(path) or {}
    flows = data.get("flows") if isinstance(data, dict) else None
    if not isinstance(flows, list) or not all(isinstance(f, dict) and isinstance(f.get("id"), str) for f in flows):
        raise SystemExit(f"ERREUR: {FLOWS_FILE} doit contenir une liste `flows:` d'objets avec un `id`")
    return {f["id"]: {"question": str(f.get("question") or ""), "owner": str(f.get("owner") or "")} for f in flows}
