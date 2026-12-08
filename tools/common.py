"""Utilitaires partages par les outils de validation.

Porte aussi la configuration du site (dataprodex.config.yaml) : chargement, validation
des sections (brand, layers, settings, paths) et resolution des chemins configurables
(dossier des contrats, fichier des flux) avec valeurs par defaut. Les couches structurelles
(vue tools/common.Layers) sont resolues par resolve_layers() : liste ordonnee dont
l'ordre porte la semantique (index 0 = source, derniere = produits), voir docs/conventions.md.
"""
from __future__ import annotations

import os
import re
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
from typing import NamedTuple

import yaml

from tools import cache

REPO_ROOT = Path(__file__).resolve().parent.parent
CONTRACT_GLOB = "*.odcs.yaml"
CONFIG_FILE = "dataprodex.config.yaml"
GROUPS = ("layer", "flow")

DEFAULT_PATHS = {"contracts": "contracts", "flows": "docs/flows.yaml", "markings": "docs/markings.yaml"}
DEFAULT_SETTINGS = {"group": "layer", "treeRaw": True, "classFilter": True, "sql": False, "ai": False}

# Couches par defaut : le triptyque actuel (docs/conventions.md). Un fichier de config sans
# `layers:` (ou au format herite {<id>: {label, hint}}) se resout exactement ainsi.
DEFAULT_LAYERS = [
    {"id": "raw", "label": "Sources", "hint": "source tables"},
    {"id": "core", "label": "Core", "hint": "shared business rules", "noPii": True},
    {"id": "customer", "label": "Customer", "hint": "ready for analysis"},
]
SNAKE_ID_RE = re.compile(r"^[a-z][a-z0-9]*(?:_[a-z0-9]+)*$")


class Layers:
    """Couches resolues depuis la config : liste ordonnee + regles derivees des positions.

    L'ordre declare est semantique : index 0 = couche source (contracts miroirs des systemes
    externes), derniere couche = produits finaux. `reads` se deduit des positions (une couche
    lit les couches d'index inferieur, plus elle-meme si intermediaire). Une seule couche
    declaree (mode sans couches) : lectures libres dans la couche, regles structurelles eteintes.
    """

    def __init__(self, items: list[dict], counts: dict | None = None, systems: dict | None = None):
        self.items = items
        self.ids = [l["id"] for l in items]
        self.counts = counts or {}
        self.systems = systems or {}
        self._idx = {lid: i for i, lid in enumerate(self.ids)}

    def idx(self, lid: str) -> int | None:
        return self._idx.get(lid)

    def label(self, lid: str) -> str:
        return next(l["label"] for l in self.items if l["id"] == lid)

    def no_pii(self, lid: str) -> bool:
        return bool(next((l.get("noPii") for l in self.items if l["id"] == lid), False))

    def no_pii_ids(self) -> list[str]:
        return [l["id"] for l in self.items if l.get("noPii")]

    def is_source(self, lid: str) -> bool:
        """Couche source (contrats miroirs des systemes externes) : index 0, sauf mode sans couches."""
        return len(self.ids) > 1 and self.idx(lid) == 0

    def is_last(self, lid: str) -> bool:
        """Derniere couche : ids libres en snake_case (en mode sans couches, la couche unique l'est)."""
        return self.idx(lid) == len(self.ids) - 1

    def is_intermediate(self, lid: str) -> bool:
        i = self.idx(lid)
        return len(self.ids) > 1 and i is not None and 0 < i < len(self.ids) - 1

    def derived(self, lid: str) -> bool:
        """Couche calculee (lineage par colonne vers le depot) : index > 0, ou couche unique."""
        return len(self.ids) == 1 or (self.idx(lid) or 0) > 0

    def reads(self, lid: str) -> tuple[str, ...]:
        """Couches lisibles (L004) : la couche precedente, plus elle-meme si intermediaire ;
        en mode sans couches : toute la couche. Reproduit READS actuel — core: (raw, core), customer: (core,)."""
        if len(self.ids) == 1:
            return tuple(self.ids)
        i = self.idx(lid)
        if i == 0:
            return ()
        out = [self.ids[i - 1]]
        if self.is_intermediate(lid):
            out.append(lid)
        return tuple(out)

    def reads_label(self, lid: str) -> str:
        names = [self.label(x) for x in self.reads(lid)]
        return " ou ".join(f"des {n}" for n in names)

    def dataset(self, lid: str, source: str = "") -> str:
        """Dataset BigQuery derive de la couche (et du systeme source pour la couche source)."""
        return f"{lid}_{source}" if self.is_source(lid) and source else lid

    def forbidden_sql(self, lid: str) -> re.Pattern | None:
        """Datasets interdits au SQL de la couche (L004) ; None si aucun controle (mode sans couches)."""
        if len(self.ids) == 1:
            return None
        allowed = set(self.reads(lid))
        pats = [
            (rf"\b{re.escape(x)}(_[a-z0-9]+)?\.[a-z_]" if self.is_source(x) else rf"\b{re.escape(x)}\.[a-z_]")
            for x in self.ids if x not in allowed
        ]
        return re.compile("|".join(pats)) if pats else None


try:  # parser C (libyaml) : ~10x plus rapide que le parser pur Python, meme comportement
    from yaml import CSafeLoader as _SafeBase
except ImportError:  # environnements sans libyaml : parser pur Python
    from yaml import SafeLoader as _SafeBase


class _Loader(_SafeBase):
    """SafeLoader qui garde les dates/timestamps en chaines (le schema ODCS les type string)."""


_Loader.yaml_implicit_resolvers = {
    key: [(tag, rx) for tag, rx in resolvers if tag != "tag:yaml.org,2002:timestamp"]
    for key, resolvers in _SafeBase.yaml_implicit_resolvers.items()
}


def load_yaml(path: Path):
    with path.open(encoding="utf-8") as fh:
        return yaml.load(fh, Loader=_Loader)  # noqa: S506 - loader derive de SafeLoader


class Parsed(NamedTuple):
    """Un contrat analyse : `data` vaut None si le YAML est illisible (`error`)."""
    path: Path
    data: dict | None
    sha: str  # sha256 du contenu du fichier : cle du cache contenu-adresse
    error: str | None


def _parse_and_cache(payload: tuple[str, str]) -> tuple[str, str | None]:
    """Ouvrier : lit, parse et met au cache un contrat ; retourne (chemin, erreur|None).
    Les donnees ne passent jamais par l'IPC : elles sont ecrites dans le cache pickle."""
    root, path = payload
    try:
        raw = Path(path).read_bytes()
        digest = cache.digest(raw)
        if cache.load(Path(root), "parsed", digest) is None:
            data = yaml.load(raw.decode("utf-8"), Loader=_Loader)
            cache.store(Path(root), "parsed", digest, data)
        return path, None
    except Exception as exc:  # noqa: BLE001 - l'erreur remonte comme L002/L013 lisible
        return path, str(exc)


def parse_text(raw: bytes):
    """Parse du YAML depuis des octets ; retourne (donnees, erreur)."""
    try:
        return yaml.load(raw.decode("utf-8"), Loader=_Loader), None
    except Exception as exc:  # noqa: BLE001 - remonte comme L002 « YAML illisible »
        return None, str(exc)


def parse_contracts(root: Path, parallel: bool = True) -> list[Parsed]:
    """Parse tous les contrats, une seule fois, en remplissant le cache au passage.

    Chaque fichier est lu une fois ; les contrats deja en cache (contenu identique)
    sont charges depuis leur pickle (plus rapide que libyaml). Les absents sont
    parses en parallele par des ouvriers qui ecrivent le cache directement — le
    parent ne recoit jamais les donnees par IPC, seulement les erreurs.
    DATAPRODEX_NO_CACHE=1 force un traitement integral, en serie, sans cache.
    """
    paths = find_contracts(root)
    if not cache.enabled():
        out = []
        for p in paths:
            data, err = parse_text(p.read_bytes())
            out.append(Parsed(p, data, cache.digest(p.read_bytes()), err))
        return out
    shas = {p: cache.digest(p.read_bytes()) for p in paths}
    out, misses = [], []
    for p in paths:
        data = cache.load(root, "parsed", shas[p])
        if isinstance(data, dict):
            out.append(Parsed(p, data, shas[p], None))
        else:
            misses.append(p)
    if misses:
        args = [(str(root), str(p)) for p in misses]
        results: list[tuple[str, str | None]]
        pooled = False
        if parallel and len(misses) >= 16:
            try:
                with ProcessPoolExecutor(max_workers=os.cpu_count() or 4) as pool:
                    results = list(pool.map(_parse_and_cache, args))
                pooled = True
            except Exception:  # noqa: BLE001 - environnement sans processus : en serie
                pooled = False
        if not pooled:
            results = [_parse_and_cache(a) for a in args]
        errors = {Path(path): err for path, err in results if err is not None}
        for p in misses:  # le cache vient d'etre ecrit : lecture directe (pas d'IPC)
            data = cache.load(root, "parsed", shas[p])
            if not isinstance(data, dict):  # cache defaillant ou YAML non objet
                data, err = parse_text(p.read_bytes())
                if err is not None or not isinstance(data, dict):
                    out.append(Parsed(p, data if isinstance(data, dict) else None, shas[p], err or errors.get(p)))
                    continue
            out.append(Parsed(p, data, shas[p], errors.get(p)))
        out.sort(key=lambda pc: pc.path)
    cache.prune(root, "parsed", set(shas.values()))
    return out


def _fail(message: str) -> None:
    raise SystemExit(f"ERREUR: {CONFIG_FILE}: {message}")


def _validate_paths(data: dict) -> dict:
    paths = data.get("paths", {})
    if not isinstance(paths, dict):
        _fail("paths doit être un objet {contracts: <dossier>, flows: <fichier>}")
    for key in ("contracts", "flows", "ossie"):  # ossie : facultatif, absent de DEFAULT_PATHS
        if key not in paths:
            continue
        value = paths[key]
        if not isinstance(value, str) or not value.strip():
            _fail(f"paths.{key} doit être un chemin relatif non vide")
        p = Path(value)
        if p.is_absolute() or ".." in p.parts:
            _fail(f"paths.{key} doit être relatif à la racine du projet, sans '..' (pas {value!r})")
    merged = dict(DEFAULT_PATHS)
    merged.update({k: v for k, v in paths.items() if k in DEFAULT_PATHS or k == "ossie"})
    return merged


def _validate_layers(data: dict) -> tuple[dict, list[dict]]:
    """Valide `layers:` et retourne (habillage {id: {label, hint}}, liste structurelle ordonnee).

    Deux formats : la liste ordonnee (declare des couches : id, label, hint, noPii) ou le format
    herite {<id>: {label, hint}} qui n'habille que les couches par defaut. Un champ derivable
    de la position (reads, nommage, dossiers, dataset) n'existe pas dans le YAML.
    """
    raw = data.get("layers")
    if raw is None:
        items = [dict(l) for l in DEFAULT_LAYERS]
    elif isinstance(raw, list):
        items, seen = [], set()
        for i, entry in enumerate(raw):
            if not isinstance(entry, dict):
                _fail(f"layers[{i}] doit être un objet {{id, label, hint, noPii}}")
            lid = entry.get("id")
            if not isinstance(lid, str) or not SNAKE_ID_RE.match(lid):
                _fail(f"layers[{i}].id doit être un id snake_case (trouvé {lid!r})")
            if lid in seen:
                _fail(f"layers: id '{lid}' dupliqué")
            seen.add(lid)
            unknown = set(entry) - {"id", "label", "hint", "noPii"}
            if unknown:
                _fail(f"layers.{lid}: clés inconnues ({', '.join(sorted(unknown))}) ; un champ dérivable de la position n'existe pas")
            item = {"id": lid, "label": entry.get("label") or lid, "hint": str(entry.get("hint") or "")}
            if entry.get("noPii"):
                item["noPii"] = True
            items.append(item)
        # Liste vide valide : catalogue 100% libre (« dbt docs », ADR-0001 lot 3) — la
        # structure se lit du graphe (transformSourceObjects), elle ne se déclare pas.
        for pos, item in enumerate(items):
            if item.get("noPii") and pos in (0, len(items) - 1):
                _fail(f"layers.{item['id']}: noPii est interdit sur la première ou la dernière couche (il cible une couche intermédiaire)")
    elif isinstance(raw, dict):
        items = [dict(l) for l in DEFAULT_LAYERS]
        for lid, meta in raw.items():
            base = next((l for l in items if l["id"] == lid), None)
            if base is None:
                _fail(f"layers.{lid} inconnu ; pour déclarer ou renommer des couches, utilisez la liste ordonnée (docs/conventions.md)")
            if not isinstance(meta, dict) or not isinstance(meta.get("label"), str):
                _fail(f"layers.{lid} doit être un objet avec un `label` texte")
            base["label"] = meta["label"]
            if meta.get("hint") is not None:
                if not isinstance(meta["hint"], str):
                    _fail(f"layers.{lid}.hint doit être un texte")
                base["hint"] = meta["hint"]
    else:
        _fail("layers doit être une liste ordonnée d'objets {id, label, hint, noPii} (ou le format hérité {<id>: {label, hint}})")
    display = {l["id"]: {"label": l["label"], "hint": l["hint"]} for l in items}
    return display, items


def _validate_counts(data: dict, layer_ids: list[str]) -> dict:
    """Decomptes facultatifs (L001) : {<couche>: {total: n, <source>: n}} ; absent = regle eteinte."""
    counts = data.get("counts") or {}
    if not isinstance(counts, dict):
        _fail("counts doit être un objet {<couche>: {total: n, <source>: n}}")
    for lid, spec in counts.items():
        if lid not in layer_ids:
            _fail(f"counts.{lid} : couche non déclarée dans layers")
        if not isinstance(spec, dict):
            _fail(f"counts.{lid} doit être un objet {total: n, <source>: n}")
        for key, value in spec.items():
            if isinstance(value, bool) or not isinstance(value, int) or value < 0:
                _fail(f"counts.{lid}.{key} doit être un entier positif")
    return counts


def _validate_systems(data: dict) -> dict:
    """Systemes sources externes (L006) : {<source>: <systeme>#deja cite dans transformSourceObjects}."""
    systems = data.get("systems") or {}
    if not isinstance(systems, dict):
        _fail("systems doit être un objet {<source>: <systeme externe>}")
    for src, system in systems.items():
        if not SNAKE_ID_RE.match(str(src)) or not isinstance(system, str) or not system.strip():
            _fail(f"systems.{src} doit pointer un système externe texte")
    return systems


def _validate(data: dict) -> dict:
    if not isinstance(data, dict):
        _fail("le document doit être un objet YAML")
    if data.get("apiVersion") not in (None, "dataprodex/v1") or data.get("kind") not in (None, "CatalogConfig"):
        _fail("apiVersion doit valoir dataprodex/v1 et kind CatalogConfig")

    brand = data.get("brand", {})
    if not isinstance(brand, dict):
        _fail("brand doit être un objet")
    accent = brand.get("accent", "#4b2fbf")
    if not isinstance(accent, str) or not (accent.startswith("#") and len(accent) in (4, 7)):
        _fail(f"brand.accent doit être une couleur hexadécimale (#rgb ou #rrggbb), pas {accent!r}")
    brand["accent"] = accent

    layers_display, layers_list = _validate_layers(data)

    settings = data.get("settings", {})
    defaults = settings.get("default", {}) if isinstance(settings, dict) else {}
    if not isinstance(defaults, dict):
        _fail("settings.default doit être un objet")
    if defaults.get("group", DEFAULT_SETTINGS["group"]) not in GROUPS:
        _fail(f"settings.default.group doit valoir {' ou '.join(GROUPS)}")
    for key in ("treeRaw", "classFilter", "sql", "ai"):
        if key in defaults and not isinstance(defaults[key], bool):
            _fail(f"settings.default.{key} doit être un booléen")
    for key, value in DEFAULT_SETTINGS.items():
        defaults.setdefault(key, value)
    settings["default"] = defaults

    demo = data.get("demo", False)
    if not isinstance(demo, bool):
        _fail("demo doit être un booléen")

    paths = _validate_paths(data)
    counts = _validate_counts(data, [l["id"] for l in layers_list])
    systems = _validate_systems(data)
    return {
        "brand": brand, "layers": layers_display, "layers_list": layers_list,
        "settings": settings, "paths": paths, "demo": demo, "counts": counts, "systems": systems,
    }


def resolve_layers(root: Path) -> Layers:
    """Couches structurelles resolues depuis dataprodex.config.yaml (voir docs/conventions.md)."""
    config = load_config(root)
    return Layers(config["layers_list"], config["counts"], config["systems"])


def load_config(root: Path) -> dict:
    """Charge dataprodex.config.yaml (ou les défauts) puis valide sa structure."""
    path = root / CONFIG_FILE
    data = load_yaml(path) if path.is_file() else {}
    return _validate(data or {})


def paths_of(root: Path) -> dict:
    """Chemins configurables : dossier des contrats et fichier des flux métiers."""
    return load_config(root)["paths"]


def contracts_dir(root: Path) -> Path:
    return root / paths_of(root)["contracts"]


def find_contracts(root: Path) -> list[Path]:
    """Tous les contrats sous le dossier configuré (paths.contracts, défaut contracts/), triés."""
    return sorted(contracts_dir(root).rglob(CONTRACT_GLOB))


def flows_file(root: Path) -> Path:
    return root / paths_of(root)["flows"]


def markings_file(root: Path) -> Path:
    return root / paths_of(root)["markings"]


def load_markings(root: Path) -> list[dict]:
    """Marquages de diffusion declares dans le fichier configure (paths.markings)."""
    path = markings_file(root)
    if not path.is_file():
        return []
    markings = load_yaml(path) or []
    if not isinstance(markings, list) or not all(
            isinstance(m, dict) and all(isinstance(m.get(k), str) and m.get(k) for k in ("tag", "label", "short"))
            for m in markings):
        raise SystemExit(f"ERREUR: {path} doit être une liste d'objets avec `tag`, `label` et `short` texte")
    tags = [m["tag"] for m in markings]
    if len(tags) != len(set(tags)):
        raise SystemExit(f"ERREUR: {path} : tags dupliqués ({', '.join(sorted(t for t in tags if tags.count(t) > 1))})")
    return markings


def load_flows(root: Path) -> dict[str, dict]:
    """Flux métiers déclarés dans le fichier configuré (paths.flows) : {id: {question, owner}}."""
    path = flows_file(root)
    if not path.is_file():
        raise SystemExit(f"ERREUR: {path} absent — déclarez-y au moins les flux de la couche customer")
    data = load_yaml(path) or {}
    flows = data.get("flows") if isinstance(data, dict) else None
    if not isinstance(flows, list) or not all(isinstance(f, dict) and isinstance(f.get("id"), str) for f in flows):
        raise SystemExit(f"ERREUR: {path} doit contenir une liste `flows:` d'objets avec un `id`")
    return {f["id"]: {"question": str(f.get("question") or ""), "owner": str(f.get("owner") or "")} for f in flows}


def namespace(server: dict) -> tuple[str | None, str | None]:
    """(base, schema) d'un serveur ODCS. BigQuery dit project/dataset, Databricks catalog/schema,
    Snowflake et Postgres database/schema ; ClickHouse n'a qu'une base."""
    return (server.get("project") or server.get("catalog") or server.get("database"),
            server.get("dataset") or server.get("schema"))


def qualified(base: str | None, schema: str | None, table: str) -> str:
    return ".".join(str(x) for x in (base, schema, table) if x)
