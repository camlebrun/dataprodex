"""Cache local contenu-adresse (accelere les commandes make sur de grands corpus).

Deux sections sous <root>/.cache/dataprodex/ (dossier local, jamais commis) :
  parsed/<sha>.pickle  : le dict YAML d'un contrat, cle = sha256 du contenu du fichier ;
  schema/<sha>.pickle  : les messages de validation ODCS d'un contrat, cle = sha256
                         (empreinte du schema JSON + sha du contenu).

L'invalide par construction : le contenu (ou le schema) change => une autre cle,
jamais de resultat perime. Les entrees devenuees inutiles (fichier supprime ou
modifie) sont supprimees a chaque parcours complet. Desactive par
DATAPRODEX_NO_CACHE=1 (les outils retombent alors sur un traitement integral).

DATAPRODEX_CACHE_DIR deplace le cache (postes verrouilles : quota du profil,
dossier projets synchronise OneDrive/Dropbox) — ex. %LOCALAPPDATA%\dataprodex\cache.
"""
from __future__ import annotations

import hashlib
import os
import pickle
from pathlib import Path

CACHE_DIR = ".cache/dataprodex"


def enabled() -> bool:
    return not os.environ.get("DATAPRODEX_NO_CACHE")


def root_dir(root: Path) -> Path:
    """Emplacement du cache : DATAPRODEX_CACHE_DIR si definie, sinon <root>/.cache/.
    Le dossier deplace est espace par racine de projet : le prune d'un projet ne
    supprime jamais les entrees d'un autre (autres checkouts, tests pytest)."""
    override = os.environ.get("DATAPRODEX_CACHE_DIR")
    if not override:
        return root / CACHE_DIR
    return Path(override) / digest(str(root.resolve()))[:16]


def digest(*parts: bytes | str) -> str:
    h = hashlib.sha256()
    for part in parts:
        h.update(part if isinstance(part, bytes) else part.encode("utf-8"))
    return h.hexdigest()


def _file(root: Path, kind: str, key: str) -> Path:
    return root_dir(root) / kind / f"{key}.pickle"


def load(root: Path, kind: str, key: str):
    """Entree du cache, ou None si absente/desactivee/illisible (retrait en douceur)."""
    if not enabled():
        return None
    try:
        with _file(root, kind, key).open("rb") as fh:
            return pickle.load(fh)  # noqa: S301 - artefact local ecrit par nos propres outils
    except (OSError, EOFError, pickle.UnpicklingError):
        return None


def store(root: Path, kind: str, key: str, value) -> None:
    """Ecrit une entree (remplacement atomique : jamais de cache a moitie ecrit).
    Un cache non inscriptible ne doit jamais faire echouer la validation : echec muet."""
    if not enabled():
        return
    target = _file(root, kind, key)
    tmp = target.with_name(f"{key}.{os.getpid()}.tmp")
    try:
        target.parent.mkdir(parents=True, exist_ok=True)
        with tmp.open("wb") as fh:
            pickle.dump(value, fh, protocol=5)
        tmp.replace(target)
    except OSError:
        return
    finally:
        tmp.unlink(missing_ok=True)


def prune(root: Path, kind: str, keep: set[str]) -> None:
    """Supprime les entrees hors du jeu de cles courant (fichiers disparus ou modifies)."""
    d = root_dir(root) / kind
    if not d.is_dir():
        return
    for f in d.iterdir():
        stale = f.suffix == ".tmp" or (f.suffix == ".pickle" and f.stem not in keep)
        if stale:
            f.unlink(missing_ok=True)
