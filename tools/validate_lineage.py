#!/usr/bin/env python3
"""Valide le lineage et les conventions des data contracts (voir docs/conventions.md).

Les couches sont declarees dans dataprodex.config.yaml (tools/common.resolve_layers) et chaque
contrat porte sa couche dans customProperties (property: layer, vendor dataprodex) : les dossiers
ne sont jamais lus. L'ordre des couches porte la semantique (index 0 = source, derniere = produits).

Regles (code dans la sortie) :
  L001 decompte par couche depuis la config (`counts:`, facultatif ; absent = regle eteinte) ; desactivable avec --no-count
  L002 champ layer (customProperties) present et declare dans la config, nommage par couche, id == name == nom de fichier
  L003 references transformSourceObjects (contrat, objet, property, chemins imbriques)
  L004 couches : une couche ne reference que les couches autorisees (derivees des positions) ; le SQL aussi
  L005 cycle dans le graphe de references
  L006 couche source : chaque champ de premier niveau est `map` depuis 1 champ de la source externe
       (<systeme>#<objet>.<champ>), sauf meta_loaded_at / meta_source_file en `create` sans source
  L007 coherence de transformLogic (map / transform / create) et des sources
  L008 transformLogic et transformDescription presents sur tout champ des couches calculees
  L009 les flux declares par un contrat (customProperties.flows) existent dans le fichier des flux (paths.flows)
  L010 PII : tag `pii` ET classification `C3`
  L011 map : renommage ou cast trivial uniquement
  L012 *customer_key : regle canonique dans les couches noPii ; reprise sans recalcul dans les autres couches calculees
  L013 metadonnees (apiVersion, status, version, domain metier libre, servers, team-<domain>, support)
  L014 documentation et classification des properties
  L015 nommage des properties (snake_case, suffixes _at/_date/_amount/_eur/is_/has_ vs type physique)
  L016 *customer_key : classification C2 et tag pseudonymized
  L017 description du contrat (purpose, usage, limitations) et des objets : 350 caracteres maximum (5 lignes)
  L018 objet de schema : physicalType table|view ; customProperties loadStrategy (full_refresh|incremental|append) facultatif,
       incrementalKey (property existante) obligatoire si incremental
  L019 chaque objet d'une couche intermediaire declare au moins une property primaryKey
  L020 aucune donnee personnelle directe dans les couches noPii (config layers, noPii: true)
  L021 marquages de diffusion (docs/markings.yaml) : vocabulaire ferme (tout tag de colonne hors
       pii/pseudonymized/pii_potential doit y être déclaré) et transmission transitive : une colonne
       dérivée d'une colonne marquée porte le marquage
  L022 customProperties.snapshotColumn d'un objet : désigne une property primaryKey DATE de l'objet
  L023 contracts-index.yaml (racine) a jour : rendu exact de tools/build_index.py (`make index`)

Code retour 1 s'il y a au moins une erreur.
"""
from __future__ import annotations

import argparse
import re
import sys
from dataclasses import dataclass
from pathlib import Path
from typing import Iterator

from tools.common import (
    namespace,
    CONTRACT_GLOB, REPO_ROOT, Layers, Parsed, contracts_dir, find_contracts, load_flows,
    load_yaml, parse_contracts, resolve_layers,
)

STATUSES = ("proposed", "draft", "active", "deprecated", "retired")
CLASSIFICATIONS = ("C0", "C1", "C2", "C3", "TBD")  # confidentialite : public, interne, confidentiel, restreint ; TBD = pas encore tranchee
PII_TAG = "pii"
PII_CLASSIFICATION = "C3"
PII_TAGS = ("pii", "pseudonymized", "pii_potential")  # tags de colonne hors marquages de diffusion
TECH_FIELDS = ("meta_loaded_at", "meta_source_file")
LAYER_PROP = "layer"  # customProperties racine : couche du contrat (vendor dataprodex)
FLOWS_PROP = "flows"  # customProperties racine : flux metiers du contrat (liste)
LOGICS = ("map", "transform", "create")
OBJECT_TYPES = ("table", "view")
LOAD_STRATEGIES = ("full_refresh", "incremental", "append")
API_VERSION = "v3.2.0"
DESCRIPTION_MAX = 350  # caracteres : 5 lignes dans le catalogue

SNAKE = r"[a-z][a-z0-9]*(?:_[a-z0-9]+)*"
SEMVER_RE = re.compile(r"^\d+\.\d+\.\d+$")
REF_RE = re.compile(r"^(?P<contract>[^#\s]+)#(?P<obj>[^.\s#]+)\.(?P<path>[^\s#]+)$")

# Regle customer_key (docs/conventions.md, section "customer_key"). {c} = colonne email.
CUSTOMER_KEY_CANONICAL = "IF(NULLIF(TRIM({c}), '') IS NULL, NULL, TO_HEX(SHA256(LOWER(TRIM({c})))))"
_ck_parts = re.sub(r"\s+", "", CUSTOMER_KEY_CANONICAL).split("{c}")
CUSTOMER_KEY_SQL_RE = re.compile(  # la meme regle, cherchee dans un SQL complet
    re.escape(_ck_parts[0])
    + r"(?P<c>[A-Za-z_][\w.]*)"
    + re.escape(_ck_parts[1])
    + r"(?P=c)"
    + re.escape(_ck_parts[2])
)
CUSTOMER_KEY_RE = re.compile(CUSTOMER_KEY_SQL_RE.pattern + "$")
HASHED_KEY = "customer_key"  # suffixe : customer_key, user_id_customer_key
# map : identifiant (renommage) ou [SAFE_]CAST(identifiant AS type), rien d'autre.
TRIVIAL_MAP_RE = re.compile(
    r"^\s*(?:(?:SAFE_)?CAST\(\s*[A-Za-z_][\w.]*\s+AS\s+[A-Za-z0-9_]+\s*\)|[A-Za-z_][\w.]*)\s*$",
    re.IGNORECASE,
)


@dataclass(frozen=True)
class Err:
    code: str
    where: str
    message: str

    def __str__(self) -> str:
        return f"[{self.code}] {self.where}: {self.message}"


@dataclass
class Contract:
    path: Path
    rel: str
    data: dict
    layer: str | None  # couche declaree par le contrat (customProperties.layer) ; None = manquante/inconnue
    flows: list[str]  # flux metiers declares par le contrat (customProperties.flows)
    source: str  # systeme source (3e segment de l'id : raw__<table>__<source>), vide sinon

    @property
    def cid(self):
        return self.data.get("id")


@dataclass
class Prop:
    path: str  # ex. orders.event_params.key
    node: dict
    top: bool  # property de premier niveau d'un objet


def load_contracts(root: Path, layers: Layers, parsed: list[Parsed] | None = None) -> tuple[list[Contract], list[Err]]:
    """Charge les contrats ; la couche vient du champ customProperties.layer, jamais du dossier.
    `parsed` (tools.common.parse_contracts) evite de relire les fichiers quand un
    appelant du meme process les a deja parses (tools/check.py)."""
    contracts, errors = [], []
    for pc in parsed if parsed is not None else parse_contracts(root):
        rel = pc.path.relative_to(root).as_posix()
        if pc.error is not None:
            errors.append(Err("L002", rel, f"YAML illisible: {pc.error}"))
            continue
        data = pc.data
        if not isinstance(data, dict):
            errors.append(Err("L002", rel, "le contrat doit etre un objet YAML"))
            continue
        layer = custom_prop(data, LAYER_PROP)
        declared = ", ".join(layers.ids)
        if layer is None or layer == "":
            layer = None  # contrat libre (ADR-0001 lot 3) : pas de couche declaree, regles universelles
        elif not isinstance(layer, str) or layers.idx(layer) is None:
            errors.append(Err("L002", rel, f"layer '{layer}' inconnue (couches declarees : {declared})"))
            layer = None
        flows = custom_prop(data, FLOWS_PROP)
        if isinstance(flows, str):
            flows = [flows]
        if not isinstance(flows, list) or not all(isinstance(f, str) for f in flows):
            if flows is not None:
                errors.append(Err("L002", rel, "champ flows : liste de flux attendue (customProperties.flows)"))
            flows = []
        cid = data.get("id")
        source = cid.split("__")[2] if isinstance(cid, str) and cid.count("__") >= 2 else ""
        contracts.append(Contract(pc.path, rel, data, layer, list(flows), source))
    return contracts, errors


def children(node: dict) -> list[dict]:
    """Sous-properties d'une property : object.properties, array.items.properties, map.value.properties."""
    kids = node.get("properties")
    if not isinstance(kids, list):
        items = node.get("items")
        kids = items.get("properties") if isinstance(items, dict) else None
    if not isinstance(kids, list):
        mp = node.get("map")
        value = mp.get("value") if isinstance(mp, dict) else None
        kids = value.get("properties") if isinstance(value, dict) else None
    return [k for k in kids if isinstance(k, dict)] if isinstance(kids, list) else []


def schema_objects(c: Contract) -> list[dict]:
    objs = c.data.get("schema")
    return [o for o in objs if isinstance(o, dict)] if isinstance(objs, list) else []


def walk(props: list, prefix: str, top: bool = True) -> Iterator[Prop]:
    for p in props:
        if not isinstance(p, dict):
            continue
        path = f"{prefix}.{p.get('name', '?')}"
        yield Prop(path, p, top)
        yield from walk(children(p), path, top=False)


def all_props(c: Contract) -> Iterator[Prop]:
    for obj in schema_objects(c):
        yield from walk(obj.get("properties") or [], str(obj.get("name", "?")))


def resolve_path(obj: dict, path: str) -> bool:
    """Vrai si `a.b.c` existe sous l'objet (traverse properties, items.properties, map.value)."""
    level = obj.get("properties") if isinstance(obj.get("properties"), list) else []
    node = obj
    for part in path.split("."):
        match = next((p for p in level if isinstance(p, dict) and p.get("name") == part), None)
        if match is None:
            return False
        node = match
        level = children(node)
    return True


def custom_prop(node: dict, name: str):
    for cp in node.get("customProperties") or []:
        if isinstance(cp, dict) and cp.get("property") == name:
            return cp.get("value")
    return None


def sources_of(node: dict) -> list:
    src = node.get("transformSourceObjects")
    return src if isinstance(src, list) else ([] if src is None else [src])


# ---------------------------------------------------------------- regles


def check_count(contracts: list[Contract], layers: Layers) -> list[Err]:
    """L001 : decomptes declares dans la config (`counts:`) ; section absente = regle eteinte."""
    errs = []
    for lid, spec in layers.counts.items():
        expected = spec.get("total", 0)
        n = sum(1 for c in contracts if c.layer == lid)
        if n != expected:
            errs.append(Err("L001", f"layers:{lid}", f"{n} contrat(s) '{lid}' trouve(s), {expected} attendus (config counts:)"))
        for key, want in spec.items():
            if key == "total":
                continue
            n = sum(1 for c in contracts if c.layer == lid and c.source == key)
            if n != want:
                errs.append(Err("L001", f"layers:{lid}/{key}", f"{n} contrat(s) trouve(s), {want} attendus (config counts:)"))
    return errs


def check_naming(c: Contract, layers: Layers) -> list[Err]:
    errs = []
    stem = c.path.name[: -len(".odcs.yaml")]
    cid, name = c.cid, c.data.get("name")
    lid = c.layer
    if cid != stem:
        errs.append(Err("L002", c.rel, f"id '{cid}' different du nom de fichier '{stem}'"))
    if name != cid:
        errs.append(Err("L002", c.rel, f"name '{name}' different de id '{cid}'"))
    if not isinstance(cid, str):
        return errs + [Err("L002", c.rel, "id manquant ou non texte")]
    if c.layer is None:  # contrat libre : nommage libre en snake_case
        if not re.fullmatch(SNAKE, cid):
            errs.append(Err("L002", c.rel, f"id '{cid}' ne respecte pas le snake_case"))
        return errs
    if layers.is_source(lid):
        m = re.fullmatch(rf"{re.escape(lid)}__(?P<table>{SNAKE})__(?P<source>[a-z0-9]+)", cid)
        if not m:
            errs.append(Err("L002", c.rel, f"id '{cid}' ne respecte pas {lid}__<table>__<source>"))
    elif layers.is_last(lid):
        others = [x for x in layers.ids if x != lid]
        prefixed = next((x for x in others if cid.startswith(f"{x}__")), None)
        if prefixed:
            errs.append(Err("L002", c.rel, f"id '{cid}' ne peut pas porter le prefixe d'une autre couche ('{prefixed}__')"))
        if not re.fullmatch(SNAKE, cid) or "__" in cid:
            errs.append(Err("L002", c.rel, f"id '{cid}' ne respecte pas <nom> en snake_case, sans '__'"))
    else:
        if not re.fullmatch(rf"{re.escape(lid)}__(?P<name>{SNAKE})", cid):
            errs.append(Err("L002", c.rel, f"id '{cid}' ne respecte pas {lid}__<nom>"))
    return errs


def check_metadata(c: Contract, layers: Layers) -> list[Err]:
    errs, d = [], c.data
    if c.layer is None:
        return errs
    if d.get("apiVersion") != API_VERSION:
        errs.append(Err("L013", c.rel, f"apiVersion '{d.get('apiVersion')}' (attendu {API_VERSION})"))
    if d.get("kind") != "DataContract":
        errs.append(Err("L013", c.rel, f"kind '{d.get('kind')}' (attendu DataContract)"))
    if d.get("status") not in STATUSES:
        errs.append(Err("L013", c.rel, f"status '{d.get('status')}' hors de {', '.join(STATUSES)}"))
    if not isinstance(d.get("version"), str) or not SEMVER_RE.match(d["version"]):
        errs.append(Err("L013", c.rel, f"version '{d.get('version')}' n'est pas du semver MAJOR.MINOR.PATCH"))
    domain = d.get("domain")  # champ metier libre (voir docs/conventions.md) : snake_case, plus d'echo de couche
    if not isinstance(domain, str) or not re.fullmatch(SNAKE, domain):
        errs.append(Err("L013", c.rel, f"domain '{domain}' : champ metier libre en snake_case requis"))
    expected_dataset = layers.dataset(c.layer, c.source) if c.layer else None
    servers = d.get("servers") if isinstance(d.get("servers"), list) else []
    spaces = [namespace(s) for s in servers if isinstance(s, dict) and s.get("type") in WAREHOUSES]
    if not spaces:
        errs.append(Err("L013", c.rel, f"servers: au moins un serveur {', '.join(WAREHOUSES)} attendu"))
    elif expected_dataset is not None and not any((schema or base) == expected_dataset for base, schema in spaces):
        errs.append(Err("L013", c.rel, f"servers: serveur avec dataset ou schema '{expected_dataset}' attendu"))
    team = d.get("team")
    if not isinstance(team, dict) or team.get("name") != f"team-{domain}":
        errs.append(Err("L013", c.rel, f"team.name doit valoir 'team-{domain}' (objet Team ODCS)"))
    elif not any(isinstance(m, dict) and m.get("role") == "owner" for m in team.get("members") or []):
        errs.append(Err("L013", c.rel, "team.members doit contenir un membre avec role 'owner'"))
    if not isinstance(d.get("support"), list) or not d.get("support"):
        errs.append(Err("L013", c.rel, "support: liste non vide attendue"))
    return errs


def check_load_strategy(c: Contract) -> list[Err]:
    """L018 : type de l'objet et strategie de chargement (affiches dans le catalogue)."""
    errs = []
    for obj in schema_objects(c):
        where = f"{c.rel} {obj.get('name', '?')}"
        if obj.get("physicalType") not in OBJECT_TYPES:
            errs.append(Err("L018", where, f"physicalType '{obj.get('physicalType')}' hors de {', '.join(OBJECT_TYPES)}"))
        strategy = custom_prop(obj, "loadStrategy")
        if strategy is None:
            continue
        if strategy not in LOAD_STRATEGIES:
            errs.append(Err("L018", where, f"loadStrategy '{strategy}' hors de {', '.join(LOAD_STRATEGIES)}"))
            continue
        key = custom_prop(obj, "incrementalKey")
        names = {p.get("name") for p in obj.get("properties") or [] if isinstance(p, dict)}
        if strategy == "incremental" and key not in names:
            errs.append(Err("L018", where, f"incremental exige customProperties.incrementalKey, une property de l'objet (trouve '{key}')"))
        if strategy != "incremental" and key is not None:
            errs.append(Err("L018", where, "incrementalKey n'a de sens qu'avec loadStrategy incremental"))
    return errs


def check_docs(c: Contract) -> list[Err]:
    errs, d = [], c.data
    if c.layer is None:
        return errs
    desc = d.get("description")
    if not isinstance(desc, dict) or not str(desc.get("purpose", "")).strip():
        errs.append(Err("L014", c.rel, "description.purpose manquant"))
    for part in ("purpose", "usage", "limitations"):
        text = str(desc.get(part, "")) if isinstance(desc, dict) else ""
        if len(text) > DESCRIPTION_MAX:
            errs.append(Err("L017", c.rel, f"description.{part} : {len(text)} caracteres (maximum {DESCRIPTION_MAX}, soit 5 lignes)"))
    for obj in schema_objects(c):
        if not str(obj.get("description", "")).strip():
            errs.append(Err("L014", f"{c.rel} {obj.get('name')}", "description de l'objet manquante"))
        elif len(str(obj.get("description"))) > DESCRIPTION_MAX:
            errs.append(Err("L017", f"{c.rel} {obj.get('name')}", f"description de l'objet : {len(str(obj.get('description')))} caracteres (maximum {DESCRIPTION_MAX})"))
    for p in all_props(c):
        where = f"{c.rel} {p.path}"
        if not str(p.node.get("description", "")).strip():
            errs.append(Err("L014", where, "description manquante"))
        cls = p.node.get("classification")
        if cls is None:
            if p.top:
                errs.append(Err("L014", where, "classification manquante"))
        elif cls not in CLASSIFICATIONS:
            errs.append(Err("L014", where, f"classification '{cls}' hors de {', '.join(CLASSIFICATIONS)}"))
    return errs


PROP_NAME_RE = re.compile(r"^[a-z][a-z0-9]*(?:_[a-z0-9]+)*$")
WAREHOUSES = ("bigquery", "snowflake", "postgres", "postgresql", "clickhouse", "databricks")
# Types equivalents hors BigQuery, compares sans precision : NUMBER(18,2) vaut NUMBER.
SAME_TYPES = {
    "snowflake": {"TIMESTAMP": ("TIMESTAMP_NTZ", "TIMESTAMP_TZ", "TIMESTAMP_LTZ"), "NUMERIC": ("NUMBER", "DECIMAL"), "BOOL": ("BOOLEAN",)},
    "postgres": {"TIMESTAMP": ("TIMESTAMPTZ",), "NUMERIC": ("DECIMAL",), "BOOL": ("BOOLEAN",)},
    "clickhouse": {"TIMESTAMP": ("DATETIME", "DATETIME64"), "DATE": ("DATE32",), "NUMERIC": ("DECIMAL",), "BOOL": ("BOOLEAN",)},
    "databricks": {"NUMERIC": ("DECIMAL",), "BOOL": ("BOOLEAN",)},
}
SAME_TYPES["postgresql"] = SAME_TYPES["postgres"]
# Suffixes ou prefixes de nom customer imposant un type physique (docs/conventions.md, section 3).
CUSTOMER_TYPE_RULES = (
    ("suffix", "_at", ("TIMESTAMP",)),
    ("suffix", "_date", ("DATE",)),
    ("suffix", "_amount", ("NUMERIC",)),
    ("suffix", "_eur", ("NUMERIC",)),
    ("prefix", "is_", ("BOOL",)),
    ("prefix", "has_", ("BOOL",)),
)


def check_property_names(c: Contract, layers: Layers) -> list[Err]:
    errs: list[Err] = []
    if c.layer is None:
        return errs
    for p in all_props(c):
        name = str(p.node.get("name", ""))
        where = f"{c.rel} {p.path}"
        if not PROP_NAME_RE.match(name):
            errs.append(Err("L015", where, f"nom '{name}' : snake_case minuscule ASCII, commence par une lettre"))
            continue
        if (c.layer is not None and not layers.derived(c.layer)) or not p.top:
            continue
        ptype = str(p.node.get("physicalType", "")).upper()
        servers = c.data.get("servers") or [{}]
        same = SAME_TYPES.get(servers[0].get("type"), {})
        for kind, token, types in CUSTOMER_TYPE_RULES:
            hit = name.endswith(token) if kind == "suffix" else name.startswith(token)
            allowed = types + tuple(x for t in types for x in same.get(t, ()))
            if hit and (ptype.split("(")[0].strip() if same else ptype) not in allowed:
                errs.append(Err("L015", where, f"'{name}' impose physicalType {'/'.join(types)} (trouve '{ptype}')"))
        if name.startswith("meta_") and p.node.get("transformLogic") != "create":
            errs.append(Err("L015", where, f"'{name}' : un champ meta_ est un champ technique en transformLogic create"))
    return errs


def check_customer_key_class(c: Contract, layers: Layers) -> list[Err]:
    errs: list[Err] = []
    if c.layer is not None and not layers.derived(c.layer):
        return errs
    for p in all_props(c):
        if not str(p.node.get("name", "")).endswith(HASHED_KEY):
            continue
        where = f"{c.rel} {p.path}"
        if p.node.get("classification") != "C2" or "pseudonymized" not in (p.node.get("tags") or []):
            errs.append(Err("L016", where, f"{p.node.get('name')} doit etre C2 avec le tag pseudonymized"))
    return errs


def check_pii(c: Contract) -> list[Err]:
    errs = []
    for p in all_props(c):
        tags = p.node.get("tags") if isinstance(p.node.get("tags"), list) else []
        has_tag = PII_TAG in tags
        has_cls = p.node.get("classification") == PII_CLASSIFICATION
        if has_tag and not has_cls:
            errs.append(Err("L010", f"{c.rel} {p.path}", f"tag '{PII_TAG}' sans classification '{PII_CLASSIFICATION}'"))
        if has_cls and not has_tag:
            errs.append(Err("L010", f"{c.rel} {p.path}", f"classification '{PII_CLASSIFICATION}' sans tag '{PII_TAG}'"))
    return errs


def check_raw_transform(c: Contract, layers: Layers) -> list[Err]:
    """L006 : chaque champ de premier niveau d'un contrat de la couche source porte son lineage externe."""
    errs = []
    system = layers.systems.get(c.source)
    if system is None:
        return [Err("L006", c.rel, f"source '{c.source}' absente de la section systems: du fichier de config")]
    for p in all_props(c):
        if not p.top:
            continue
        n = p.node
        where = f"{c.rel} {p.path}"
        logic = n.get("transformLogic")
        srcs = sources_of(n)
        if not logic:
            errs.append(Err("L006", where, "transformLogic manquant sur un champ raw"))
            continue
        if not str(n.get("transformDescription", "")).strip():
            errs.append(Err("L006", where, "transformDescription manquante sur un champ raw"))
        if n.get("name") in TECH_FIELDS:
            if logic != "create" or srcs:
                errs.append(Err("L006", where, "un champ technique raw doit etre transformLogic: create, sans transformSourceObjects"))
            continue
        if logic != "map":
            errs.append(Err("L006", where, f"un champ raw est transformLogic: map (aucun calcul), pas '{logic}'"))
            continue
        if len(srcs) != 1:
            errs.append(Err("L006", where, f"map exige exactement 1 source externe ({len(srcs)} trouvee(s))"))
            continue
        m = REF_RE.match(str(srcs[0]))
        if not m or m["contract"] != system:
            errs.append(Err("L006", where, f"source '{srcs[0]}' invalide (attendu {system}#<objet>.<champ>)"))
    return errs


def check_primary_key(c: Contract) -> list[Err]:
    """L019 : le grain d'une couche intermediaire est declare par une cle primaire."""
    return [
        Err("L019", f"{c.rel} {obj.get('name', '?')}", "un objet de couche intermediaire a au moins une property primaryKey")
        for obj in schema_objects(c)
        if not any(isinstance(p, dict) and p.get("primaryKey") for p in obj.get("properties") or [])
    ]


def reuses_hashed_key(expr: str, name: str, srcs: list, by_id: dict[str, Contract], accept=None) -> bool:
    """L012 : la cle hachee est reprise telle quelle (d'une couche noPii, ou de n'importe quel
    contrat pour un contrat libre) ; le hachage n'est ecrit qu'a sa source."""
    if not re.fullmatch(rf"(?:\w+\.)?{re.escape(name)}", expr):
        return False
    matches = [REF_RE.match(str(src)) for src in srcs]
    return any(
        m and m["path"] == name and by_id.get(m["contract"])
        and (accept is None or by_id[m["contract"]].layer in accept)
        for m in matches
    )


def core_key_is_canonical(c: Contract, expr: str, name: str) -> bool:
    """L012 : expression canonique, ou nom de colonne dont le SQL intermediaire porte la regle canonique."""
    if CUSTOMER_KEY_RE.match(expr):
        return True
    inputs = re.sub(r"\s+", "", str(custom_prop(c.data, "transformInputs") or ""))
    return expr == name and bool(CUSTOMER_KEY_SQL_RE.search(inputs))


def check_layer_sql(c: Contract, layers: Layers) -> list[Err]:
    """L004 : le SQL declare (transformInputs, transformExpression) respecte aussi les couches."""
    forbidden = layers.forbidden_sql(c.layer)
    if forbidden is None:
        return []
    texts = [("transformInputs", custom_prop(c.data, "transformInputs"))]
    texts += [(p.path, custom_prop(p.node, "transformExpression")) for p in all_props(c)]
    return [
        Err("L004", f"{c.rel} {where}", f"le SQL d'un {c.layer} lit une table interdite ({forbidden.search(str(sql)).group(0)}...)")
        for where, sql in texts
        if forbidden.search(str(sql or ""))
    ]


def check_no_email(c: Contract) -> list[Err]:
    """L020 : les e-mails restent dans raw."""
    return [
        Err("L020", f"{c.rel} {p.path}", "aucun e-mail ni donnee personnelle directe en core")
        for p in all_props(c)
        if p.node.get("name") == "email" or PII_TAG in (p.node.get("tags") or []) or p.node.get("classification") == PII_CLASSIFICATION
    ]


def check_derived_fields(c: Contract, by_id: dict[str, Contract], layers: Layers) -> tuple[list[Err], set[str]]:
    """L003, L004, L007, L008, L011, L012 pour une couche calculee. Retourne aussi les ids references."""
    errs, referenced = [], set()
    for p in all_props(c):
        n, where = p.node, f"{c.rel} {p.path}"
        logic = n.get("transformLogic")
        if logic is None:
            if p.top:
                errs.append(Err("L008", where, "transformLogic manquant"))
            continue
        if p.top and not str(n.get("transformDescription", "")).strip():
            errs.append(Err("L008", where, "transformDescription manquante"))
        if logic not in LOGICS:
            errs.append(Err("L007", where, f"transformLogic '{logic}' hors de {', '.join(LOGICS)}"))
            continue
        srcs = sources_of(n)
        expr = custom_prop(n, "transformExpression")
        expr_ok = isinstance(expr, str) and expr.strip() != ""
        if logic == "map" and len(srcs) != 1:
            errs.append(Err("L007", where, f"map exige exactement 1 source ({len(srcs)} trouvee(s))"))
        if logic == "transform":
            if len(srcs) < 1:
                errs.append(Err("L007", where, "transform exige au moins 1 source"))
            if not expr_ok:
                errs.append(Err("L007", where, "transform exige customProperties.transformExpression non vide"))
        if logic == "create" and srcs:
            errs.append(Err("L007", where, f"create n'accepte aucune source ({len(srcs)} trouvee(s))"))
        if logic == "map" and expr_ok and not TRIVIAL_MAP_RE.match(expr):
            errs.append(Err("L011", where, f"map limite a un renommage ou un cast trivial, pas '{expr}' (utiliser transform)"))
        name = str(n.get("name", ""))
        if name.endswith(HASHED_KEY) and p.top:
            norm = re.sub(r"\s+", "", expr) if expr_ok else ""
            if c.layer and layers.no_pii(c.layer):
                if not core_key_is_canonical(c, norm, name):
                    errs.append(Err("L012", where, f"{name} doit suivre la regle canonique: {CUSTOMER_KEY_CANONICAL}"))
            elif c.layer is None:
                if not (core_key_is_canonical(c, norm, name) or reuses_hashed_key(norm, name, srcs, by_id)):
                    errs.append(Err("L012", where, f"{name} doit suivre la regle canonique ou etre repris tel quel, sans le recalculer"))
            elif not reuses_hashed_key(norm, name, srcs, by_id, accept=layers.no_pii_ids()):
                errs.append(Err("L012", where, f"{name} doit etre repris tel quel d'une couche noPii, sans le recalculer"))
        for ref in srcs:
            m = REF_RE.match(ref) if isinstance(ref, str) else None
            if not m:
                errs.append(Err("L003", where, f"reference '{ref}' invalide (attendu <contract_id>#<objet>.<property>)"))
                continue
            target = by_id.get(m["contract"])
            if target is None:
                errs.append(Err("L003", where, f"contrat '{m['contract']}' introuvable (reference '{ref}')"))
                continue
            referenced.add(target.cid)
            if c.layer is not None and (target.layer is None or target.layer not in layers.reads(c.layer)):
                what = "un contrat sans couche" if target.layer is None else f"'{target.cid}'"
                errs.append(Err("L004", where, f"un {c.layer} ne reference que {layers.reads_label(c.layer)}, pas {what}"))
            obj = next((o for o in schema_objects(target) if o.get("name") == m["obj"]), None)
            if obj is None:
                errs.append(Err("L003", where, f"objet de schema '{m['obj']}' introuvable dans '{target.cid}'"))
            elif not resolve_path(obj, m["path"]):
                errs.append(Err("L003", where, f"property '{m['path']}' introuvable dans '{target.cid}#{m['obj']}'"))
    return errs, referenced


def check_flows(c: Contract, allowed: frozenset[str]) -> list[Err]:
    """L009 : les flux declares par le contrat (customProperties.flows) existent dans le fichier des flux.
    `allowed` : ids declares (frozenset(load_flows(root))), charges une fois pour tout le corpus."""
    return [
        Err("L009", c.rel, f"flux '{flow}' non declare dans le fichier des flux (paths.flows ; attendu parmi {', '.join(sorted(allowed))})")
        for flow in c.flows
        if flow not in allowed
    ]


def check_index(root: Path, parsed: list[Parsed] | None = None, layers: Layers | None = None) -> list[Err]:
    """L023 : contracts-index.yaml doit etre exactement le rendu de tools/build_index.py."""
    from tools.build_index import build_index, render_index  # import local : evite le cycle d'imports
    try:
        want = render_index(build_index(root, parsed=parsed, layers=layers))
    except SystemExit as exc:
        return [Err("L023", "docs/flows.yaml", str(exc))]
    target = root / "contracts-index.yaml"
    if not target.is_file():
        return [Err("L023", target.name, "index absent : lancez `make index`")]
    if target.read_text(encoding="utf-8") != want:
        return [Err("L023", target.name, "index obsoletes : regenerez avec `make index` (tools/build_index.py)")]
    return []


def marking_tags(root: Path) -> set[str]:
    """Vocabulaire des marquages de diffusion declares dans docs/markings.yaml."""
    path = root / "docs" / "markings.yaml"
    if not path.is_file():
        return set()
    return {m.get("tag") for m in load_yaml(path) or [] if isinstance(m, dict) and m.get("tag")}


def check_markings(contracts: list[Contract], root: Path, layers: Layers) -> list[Err]:
    """L021 : vocabulaire ferme et transmission transitive des marquages de diffusion."""
    errs: list[Err] = []
    vocabulary = marking_tags(root)
    by_id = {c.cid: c for c in contracts if isinstance(c.cid, str)}
    declared: dict[tuple[str, str], set[str]] = {}
    for c in contracts:
        for p in all_props(c):
            tags = [t for t in (p.node.get("tags") or []) if isinstance(t, str)]
            unknown = sorted(t for t in tags if t not in PII_TAGS and t not in vocabulary)
            if unknown:
                errs.append(Err("L021", f"{c.rel} {p.path}", f"tag de marquage inconnu dans docs/markings.yaml : {', '.join(unknown)}"))
            declared[(c.cid, p.path)] = {t for t in tags if t in vocabulary}
    edges = []
    for c in contracts:
        if c.layer is not None and not layers.derived(c.layer):
            continue
        for p in all_props(c):
            # Y compris les properties imbriquees : un marquage ne doit pas pouvoir se perdre
            # hors du controle CI parce que la cible est un champ imbrique.
            for ref in sources_of(p.node):
                m = REF_RE.match(str(ref))
                if m:
                    edges.append(((m["contract"], f"{m['obj']}.{m['path']}"), (c.cid, p.path)))
    # Marquages effectifs au point fixe : un marquage traverse les sauts, meme si une colonne
    # intermediaire l'a perdu.
    effective = {key: set(marks) for key, marks in declared.items()}
    changed = True
    while changed:
        changed = False
        for source, target in edges:
            missing = effective.get(source, set()) - effective[target]
            if missing:
                effective[target] |= missing
                changed = True
    for source, target in edges:
        lost = effective.get(source, set()) - declared[target]
        if lost:
            contract = by_id.get(target[0])
            where = f"{contract.rel} {target[1]}" if contract else target[0]
            errs.append(Err("L021", where, f"marquage(s) transmis non porte(s) : {', '.join(sorted(lost))}"))
    return errs


def check_snapshot_column(c: Contract) -> list[Err]:
    """L022 : snapshotColumn designe une property primaryKey DATE de l'objet."""
    errs = []
    for obj in schema_objects(c):
        snap = custom_prop(obj, "snapshotColumn")
        if snap is None:
            continue
        where = f"{c.rel} {obj.get('name', '?')}"
        match = next((p for p in obj.get("properties") or [] if isinstance(p, dict) and p.get("name") == snap), None)
        if match is None:
            errs.append(Err("L022", where, f"snapshotColumn '{snap}' n'est pas une property de l'objet"))
        elif not match.get("primaryKey") or match.get("physicalType") != "DATE":
            errs.append(Err("L022", where, f"snapshotColumn '{snap}' doit etre une property primaryKey DATE"))
    return errs


def find_cycles(graph: dict[str, set[str]]) -> list[list[str]]:
    cycles, state, stack = [], {}, []

    def dfs(node: str) -> None:
        state[node] = 1
        stack.append(node)
        for nxt in sorted(graph.get(node, ())):
            if state.get(nxt) == 1:
                cycles.append(stack[stack.index(nxt):] + [nxt])
            elif nxt not in state:
                dfs(nxt)
        stack.pop()
        state[node] = 2

    for n in sorted(graph):
        if n not in state:
            dfs(n)
    return cycles


# ---------------------------------------------------------------- orchestration


def run(root: Path, count: bool = True, parsed: list[Parsed] | None = None, layers: Layers | None = None) -> list[Err]:
    """`parsed`/`layers` deja disponibles dans le process appelant (tools/check.py) :
    passes tels quels, les contrats ne sont relus ni revalide une seconde fois."""
    if layers is None:
        layers = resolve_layers(root)
    contracts, errors = load_contracts(root, layers, parsed)
    by_id = {c.cid: c for c in contracts if isinstance(c.cid, str)}
    if count:
        errors += check_count(contracts, layers)
    flows_declared = frozenset(load_flows(root))
    graph: dict[str, set[str]] = {}
    for c in contracts:
        errors += check_naming(c, layers)
        errors += check_metadata(c, layers)
        errors += check_docs(c)
        errors += check_load_strategy(c)
        errors += check_pii(c)
        errors += check_property_names(c, layers)
        errors += check_customer_key_class(c, layers)
        errors += check_flows(c, flows_declared)
        if c.layer is None:
            # contrat libre (ADR-0001 lot 3) : regles universelles + lineage, jamais de couche
            errs, referenced = check_derived_fields(c, by_id, layers)
            errors += errs
            if isinstance(c.cid, str):
                graph[c.cid] = referenced
            continue
        if layers.is_source(c.layer):
            errors += check_raw_transform(c, layers)
        elif layers.derived(c.layer):
            errs, referenced = check_derived_fields(c, by_id, layers)
            errors += errs
            errors += check_layer_sql(c, layers)
            if layers.is_intermediate(c.layer):
                errors += check_primary_key(c)
            if layers.no_pii(c.layer):
                errors += check_no_email(c)
            if isinstance(c.cid, str):
                graph[c.cid] = referenced
    for cycle in find_cycles(graph):
        errors.append(Err("L005", "contracts", f"cycle de references: {' -> '.join(cycle)}"))
    errors += check_markings(contracts, root, layers)
    for c in contracts:
        errors += check_snapshot_column(c)
    errors += check_index(root, parsed=parsed, layers=layers)
    return errors


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--root", type=Path, default=REPO_ROOT, help="racine contenant contracts/")
    parser.add_argument("--no-count", action="store_true", help="desactive le decompte strict L001 (repo en construction)")
    args = parser.parse_args(argv)

    if not find_contracts(args.root):
        print(f"ERREUR: aucun contrat {CONTRACT_GLOB} sous {contracts_dir(args.root)}", file=sys.stderr)
        return 1
    errors = run(args.root, count=not args.no_count)
    for e in sorted(errors, key=lambda e: (e.code, e.where, e.message)):
        print(e)
    if errors:
        print(f"\n{len(errors)} erreur(s) de lineage/convention.", file=sys.stderr)
        return 1
    print("OK lineage et conventions" + (" (decompte non verifie)." if args.no_count else " (decompte inclus)."))
    return 0


if __name__ == "__main__":
    sys.exit(main())
