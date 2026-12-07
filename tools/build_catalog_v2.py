"""Catalogue v2 : frontend statique maison, sans dbt-colibri.

Reutilise `build_manifest` (lineage declare dans les contrats), ajoute ce que le manifest ne porte
pas, calcule les ecarts de classification et les requetes de depart, puis copie l'interface de
tools/catalog_v2/. Sortie : dist/catalog-v2/.

Variables d'environnement :
  CATALOG_DB_TYPE         bigquery (defaut), snowflake, postgres, databricks
  CATALOG_DB_CONSOLE_URL  gabarit de lien, avec {project}, {dataset}, {table}
"""
from __future__ import annotations

import argparse
import html
import json
import os
import re
import shutil
import sys
from pathlib import Path
from urllib.parse import quote

from tools.metrics import build_metrics
from tools.manifest import build_manifest
from tools.build_config import load_config
from tools.build_index import build_index, render_index
from tools.build_corpus import contract_closure, filter_data, filter_index, upstream_closure
from tools.common import REPO_ROOT, load_markings, load_yaml
from tools.common import resolve_layers
from tools.validate_lineage import CUSTOMER_KEY_RE, custom_prop, load_contracts, schema_objects

ASSETS = Path(__file__).parent / "catalog_v2"
DEFAULT_OUT = REPO_ROOT / "dist" / "catalog-v2"
STATIC = ("index.html", "404.html", "brand.html", "app.css", "app.js", "logic.js", "search.js", "favicon.svg", "fonts.css")
DB_NAMES = {"bigquery": "BigQuery", "snowflake": "Snowflake", "postgres": "PostgreSQL", "databricks": "Databricks"}
BIGQUERY_URL = "https://console.cloud.google.com/bigquery?project={project}&p={project}&d={dataset}&t={table}&page=table"
# Echelle connue, de la moins a la plus sensible. La comparaison, le filtre et les requetes reposent
# dessus : un niveau hors echelle doit arreter la generation, jamais passer en silence.
LEVELS = ("C0", "C1", "C2", "C3")
# TBD = classification pas encore tranchee : acceptee a la porte (revue steward), mais hors echelle :
# jamais un niveau comparable, jamais le plus haut d'un contrat, jamais un ecart de classification.
KNOWN_CLASSIFICATIONS = LEVELS + ("TBD",)
# Tags de colonne hors marquages. Tout autre tag inconnu arrete la generation : une faute de frappe
# dans un marquage ne doit pas le faire disparaitre des requetes.
PII_TAGS = ("pii", "pseudonymized", "pii_potential")
# Profils de vue (accueil different, memes donnees) : sans --profile, le site porte les deux.
PROFILES = ("analyst", "steward")
# Sections des fiches use-case deja portees par le contrat : jamais reprises du Markdown.
FROM_CONTRACT = ("grain", "sla")


def markdown(text: str) -> str:
    """Sous-ensemble Markdown des fiches : paragraphes, listes, tableaux, gras, code. Tout est echappe."""

    def inline(value: str) -> str:
        value = html.escape(value, quote=False)
        value = re.sub(r"`([^`]+)`", r"<code>\1</code>", value)
        return re.sub(r"\*\*([^*]+)\*\*", r"<strong>\1</strong>", value)

    out = []
    for block in re.split(r"\n\s*\n", text.strip()):
        lines = [line.rstrip() for line in block.split("\n") if line.strip()]
        if not lines:
            continue
        if lines[0].startswith("#"):
            out.append(f"<h3>{inline(lines[0].lstrip('# '))}</h3>")
            lines = lines[1:]
            if not lines:
                continue
        if lines[0].startswith("|"):
            rows = [[c.strip() for c in line.strip("|").split("|")] for line in lines]
            rows = [r for r in rows if not all(re.fullmatch(r":?-+:?", c) for c in r)]
            head = "".join(f"<th>{inline(c)}</th>" for c in rows[0])
            body = "".join("<tr>" + "".join(f"<td>{inline(c)}</td>" for c in r) + "</tr>" for r in rows[1:])
            out.append(f"<table><thead><tr>{head}</tr></thead><tbody>{body}</tbody></table>")
        elif re.match(r"(-|\d+\.) ", lines[0]):
            items = []
            for line in lines:
                if re.match(r"(-|\d+\.) ", line):
                    items.append(re.sub(r"^(-|\d+\.) ", "", line))
                else:
                    items[-1] += " " + line.strip()
            out.append("<ul>" + "".join(f"<li>{inline(i)}</li>" for i in items) + "</ul>")
        else:
            out.append(f"<p>{inline(' '.join(lines))}</p>")
    return "".join(out)


def _use_case(root: Path, contract_id: str) -> list[dict]:
    path = root / "docs" / "use-cases" / f"{contract_id}.md"
    if not path.is_file():
        return []
    sections = []
    for chunk in re.split(r"(?m)^## ", path.read_text(encoding="utf-8"))[1:]:
        title, _, body = chunk.partition("\n")
        if title.strip().lower() not in FROM_CONTRACT and body.strip():
            sections.append({"title": title.strip(), "html": markdown(body)})
    return sections


def _guidance(contract: dict, objects: list) -> list[dict]:
    """Champ ODCS `context` du contrat puis de chaque objet ; une chaine vaut `instructions`."""
    several = len(objects) > 1
    out = []
    for name, node in [(None, contract)] + [(o.get("name") if several else None, o) for o in objects]:
        ctx = node.get("context")
        if isinstance(ctx, str):
            ctx = {"instructions": ctx}
        ctx = ctx or {}
        entry = {"object": name, "instructions": ctx.get("instructions"),
                 "statements": [{"question": s["question"], "answer": s.get("answer")}
                                for s in ctx.get("verifiedStatements") or []],
                 "constraints": [c["constraint"] for c in ctx.get("constraints") or []]}
        if entry["instructions"] or entry["statements"] or entry["constraints"]:
            out.append(entry)
    if not several and len(out) > 1:  # une seule table : contrat et objet se lisent d'un bloc
        out = [{"object": None, "instructions": "\n".join(e["instructions"] for e in out if e["instructions"]) or None,
                "statements": [s for e in out for s in e["statements"]],
                "constraints": [c for e in out for c in e["constraints"]]}]
    return out


def _metrics(root: Path, folder: str | None, manifest: dict, objects: dict, edges: list) -> list[dict]:
    """Metriques Ossie jointes aux tables des contrats ; vide sans paths.ossie ni modele."""
    if not folder:
        return []
    tables = []
    for tid, node in manifest["nodes"].items():
        for obj in objects[tid]:
            prefix = f"{obj.get('name')}." if len(objects[tid]) > 1 else ""
            columns = {str(p.get("physicalName") or p["name"]).lower(): prefix + p["name"]
                       for p in obj.get("properties") or []}
            source = f"{node.get('database')}.{node.get('schema')}.{obj.get('physicalName') or obj.get('name')}"
            tables.append((source, tid, columns))
    metrics, warnings = build_metrics(root / folder, tables, edges)
    for warning in warnings:
        print(f"[METRICS] {warning}", file=sys.stderr)
    return metrics


DIMENSION_TYPES = ("string", "text", "varchar", "bool", "boolean", "date", "datetime", "timestamp")


def _composer(metrics: list, tables: dict, objects: dict, manifest: dict, db_type: str, shorts: dict) -> dict:
    """Ce qu'il faut pour composer une requete, par contrat a un seul objet. Memes exclusions que
    la requete de depart : une colonne ecartee n'entre ni dans une metrique ni dans un decoupage."""
    out = {}
    for metric in metrics:
        contracts = {d["contract"] for d in metric["datasets"]}
        tid = next(iter(contracts), None)
        if not metric["compiled"] or tid is None or len(objects[tid]) != 1 or not tables[tid]["queries"]:
            continue
        cols = tables[tid]["cols"]
        excluded = {c["n"] for c in cols if _exclusion(c, cols, shorts)}
        if excluded & {c["column"] for c in metric["columns"]}:
            continue
        metric["compose"] = tid
        node = manifest["nodes"][tid]
        name = objects[tid][0].get("physicalName") or objects[tid][0].get("name")
        project, dataset = node.get("database"), node.get("schema")
        target = {"bigquery": f"`{project}.{dataset}.{name}`",
                  "databricks": f"`{project}`.`{dataset}`.`{name}`"}.get(db_type, f'"{dataset}"."{name}"')
        allowed = {}
        for check in tables[tid]["checks"]:
            values = (json.loads(check["rule"] or "{}").get("arguments") or {}).get("validValues")
            if values and check["col"]:
                allowed[check["col"]] = [str(v) for v in values]
        out[tid] = {"target": target, "dims": [
            {"n": c["n"], "t": c["t"], "values": allowed.get(c["n"], [])} for c in cols
            if "." not in c["n"] and c["n"] not in excluded and not c.get("pk") and not c.get("pii")
            and str(c.get("t")).lower() in DIMENSION_TYPES]}
    return out


AGGREGATE_RE = re.compile(r"\b(SUM|COUNT|AVG|MIN|MAX|LOGICAL_AND|LOGICAL_OR)\s*\(", re.IGNORECASE)


def _already_computed(metrics: list, tables: dict, edges: list) -> None:
    """Colonnes agregees en aval des colonnes lues, avec leur expression declaree. Mises cote a cote :
    `same` compare le texte, jamais le sens (filtres et grain peuvent differer)."""
    after = {}
    for source, source_col, target, target_col in edges:
        after.setdefault((source, source_col), []).append((target, target_col))
    flat = lambda text: re.sub(r"\s+", "", text or "").lower()  # noqa: E731
    for metric in metrics:
        todo = [(c["contract"], c["column"]) for c in metric["columns"]]
        seen = set(todo)
        found = []
        while todo:
            for node in after.get(todo.pop(), []):
                if node in seen:
                    continue
                seen.add(node)
                todo.append(node)
                column = next((c for c in tables[node[0]]["cols"] if c["n"] == node[1]), {})
                if AGGREGATE_RE.search(column.get("e") or ""):
                    found.append({"contract": node[0], "column": node[1], "expr": column["e"],
                                  "same": flat(column["e"]) == flat(metric["compiled"] or metric["sql"])})
        metric["computed"] = sorted(found, key=lambda c: (not c["same"], c["contract"], c["column"]))


def _walk(props, prefix=""):
    for prop in props or []:
        path = prefix + prop["name"]
        yield path, prop
        yield from _walk(prop.get("properties"), path + ".")
        yield from _walk((prop.get("items") or {}).get("properties"), path + ".")


def _check(test: dict, column: str | None = None) -> dict:
    kw = test.get("kwargs") or {}
    rule = {k: v for k, v in kw.items() if k in ("metric", "arguments") or k.startswith("mustBe")}
    return {"col": column, "name": test.get("name"), "d": kw.get("description"), "q": kw.get("query"),
            "dim": kw.get("dimension"), "rule": json.dumps(rule, ensure_ascii=False) if rule else "",
            "sev": (test.get("config") or {}).get("severity")}


def _markings(root: Path) -> list[dict]:
    """Marquages de diffusion declares dans le fichier configure (paths.markings), valides."""
    return load_markings(root)


def _synonyms(root: Path) -> list[list[str]]:
    """Groupes de termes equivalents de la recherche (docs/synonyms.yaml, facultatif)."""
    path = root / "docs" / "synonyms.yaml"
    groups = (load_yaml(path) or []) if path.is_file() else []
    if not isinstance(groups, list) or not all(
            isinstance(g, list) and all(isinstance(term, str) for term in g) for g in groups):
        raise SystemExit("docs/synonyms.yaml : une liste de groupes de termes est attendue")
    return groups


def _column(name: str, entry: dict, yaml_prop: dict, markings: tuple) -> dict:
    meta = entry.get("meta") or {}
    column = {
        "n": name,
        "t": entry.get("dataType"),
        "lt": entry.get("contractType"),
        "c": meta.get("classification"),
        "d": entry.get("description"),
        "k": entry.get("lineageType"),
        "e": meta.get("transformExpression"),
        "td": meta.get("transformDescription"),
        "logic": meta.get("transformLogic"),
        "ext": meta.get("externalSources"),
        "pk": meta.get("primaryKeyPosition") if meta.get("primaryKey") else None,
        "req": meta.get("required"),
        "uq": meta.get("unique"),
        "pii": [t for t in entry.get("tags") or [] if t in PII_TAGS],
        "marks": [t for t in entry.get("tags") or [] if t in markings],
        "enum": [v.get("value") if isinstance(v, dict) else v for v in yaml_prop.get("enum") or []],
        "ex": [str(v) for v in yaml_prop.get("examples") or []],
        "fmt": json.dumps(yaml_prop["logicalTypeOptions"], ensure_ascii=False) if yaml_prop.get("logicalTypeOptions") else None,
        "cde": yaml_prop.get("criticalDataElement"),
    }
    return {k: v for k, v in column.items() if v not in (None, "", [])}


def _is_canonical_hash(expr) -> bool:
    """Vrai si l'expression est la regle de hachage canonique (docs/conventions.md, customer_key).
    L'exception C3 -> C2 pseudonymized ne l'accepte que celle-la : une simple copie taggee
    pseudonymized reste signalee."""
    return isinstance(expr, str) and bool(CUSTOMER_KEY_RE.match(re.sub(r"\s+", "", expr)))


def _flag_effective_levels_and_marks(tables: dict, edges: list) -> None:
    """Niveau et marquages effectifs, calcules au point fixe sur tout le lineage (transitifs).

    Une colonne ne doit pas etre classee sous une source directe ; seule exception : un C3 hache en
    C2 portant le tag pseudonymized. Un marquage se transmet : une colonne derivee d'une colonne
    marquee doit le porter. Les deux traversent les sauts : la perte en amont d'un marquage ne
    doit pas laisser la colonne de bout de chaine interrogeable.
    """
    columns = {(t, c["n"]): c for t, table in tables.items() for c in table["cols"]}
    changed = True
    while changed:
        changed = False
        for src, scol, tgt, tcol in edges:
            source, target = columns.get((src, scol)), columns.get((tgt, tcol))
            if not source or not target:
                continue
            # Marquages effectifs : les siens, ceux que la source n'a pas declares compris.
            lost = (set(source.get("marks", [])) | set(source.get("missing", []))) - set(target.get("marks", []))
            if lost - set(target.get("missing", [])):
                target["missing"] = sorted(set(target.get("missing", [])) | lost)
                changed = True
            # Niveau effectif de la source : le sien, ou le plus haut signale en amont.
            # TBD = classification pas encore tranchee : ni un niveau qui contraint l'aval
            # (une colonne TBD ne cree pas d'ecart), ni comparable cote cible (undecided != below).
            level = source.get("below") or source.get("c")
            target_c = target.get("c")
            if not level or level == "TBD" or not target_c or target_c == "TBD" or level <= target_c:
                continue
            if target["c"] == "C2" and level == "C3" and "pseudonymized" in target.get("pii", []) \
                    and _is_canonical_hash(target.get("e")):
                continue
            if level > target.get("below", ""):
                target["below"] = level
                changed = True


def _exclusion(column: dict, cols: list, shorts: dict) -> str | None:
    """Raison d'ecarter une colonne de la requete de depart, ou None."""
    children = [c for c in cols if c["n"].startswith(column["n"] + ".")]
    levels = [column.get("c")] + [c.get("c") for c in children]
    marks = sorted({m for c in [column, *children] for m in [*c.get("marks", []), *c.get("missing", [])]})
    if marks:
        return "restricted: " + ", ".join(shorts[m] for m in marks)
    if "C3" in levels:
        return "C3, restricted"
    if column.get("below") == "C3" or any(c.get("below") == "C3" for c in children):
        return "comes from C3 data without pseudonymisation"
    if any("pii_potential" in c.get("pii", []) for c in [column, *children]):
        return "potential PII, unverified free text"
    if column.get("c") == "TBD":
        return "classification TBD"
    if not column.get("c"):
        return "unclassified"
    return None


def _queries(table: dict, objects: list, fqn_parts: tuple, db_type: str, console_url: str,
             shorts: dict) -> list[dict]:
    project, dataset = fqn_parts
    if not project or not dataset:
        return []
    multi = len(objects) > 1
    template = console_url or (BIGQUERY_URL if db_type == "bigquery" else "")
    queries = []
    for obj in objects:
        name = str(obj.get("physicalName") or obj.get("name"))
        prefix = f"{obj.get('name')}." if multi else ""
        cols = [dict(c, n=c["n"][len(prefix):]) for c in table["cols"] if c["n"].startswith(prefix)]
        top = [c for c in cols if "." not in c["n"]]
        excluded = [{"col": c["n"], "why": why} for c in top if (why := _exclusion(c, cols, shorts))]
        left_out = {e["col"] for e in excluded}
        picked = [c["n"] for c in top if c["n"] not in left_out]
        if db_type == "bigquery":
            target = f"`{project}.{dataset}.{name}`"
        elif db_type == "databricks":
            target = f"`{project}`.`{dataset}`.`{name}`"
        else:
            target = f'"{dataset}"."{name}"'
        lines = []
        grain = obj.get("dataGranularityDescription")
        if grain:
            lines.append("-- One row is: " + " ".join(str(grain).split()))
        if excluded:
            lines.append("-- Left out: " + ", ".join(e["col"] for e in excluded))
        if not picked:
            # Tout est restreint : on le dit, on ne propose aucune requete.
            queries.append({"table": name, "fqn": f"{project}.{dataset}.{name}", "sql": "", "excluded": excluded, "url": ""})
            continue
        lines += ["SELECT\n  " + ",\n  ".join(picked), f"FROM {target}"]
        # Filtre « dernière date » : reserve aux instantanes declares par l'objet
        # (customProperties.snapshotColumn). Un historique mensuel se lit sur tous les mois.
        snapshot = custom_prop(obj, "snapshotColumn")
        if snapshot:
            if snapshot not in {c["n"] for c in top}:
                raise SystemExit(f"snapshotColumn '{snapshot}' introuvable dans {project}.{dataset}.{name}")
            lines.append(f"WHERE {snapshot} = (SELECT MAX({snapshot}) FROM {target}) -- latest {snapshot} only")
        lines.append("LIMIT 100;")
        url = template
        for key, value in (("project", project), ("dataset", dataset), ("table", name)):
            url = url.replace("{" + key + "}", quote(value, safe=""))
        queries.append({"table": name, "fqn": f"{project}.{dataset}.{name}", "sql": "\n".join(lines),
                        "excluded": excluded, "url": url})
    return queries


def build_data(root: Path, db_type: str = "bigquery", console_url: str = "", profile: str = "") -> dict:
    if db_type not in DB_NAMES:
        raise SystemExit(f"CATALOG_DB_TYPE inconnu : {db_type!r} (attendu : {', '.join(DB_NAMES)})")
    if console_url and not console_url.startswith("https://"):
        raise SystemExit("CATALOG_DB_CONSOLE_URL doit commencer par https://")
    if profile and profile not in PROFILES:
        raise SystemExit(f"--profile inconnu : {profile!r} (attendu : {' ou '.join(PROFILES)})")
    profiles = (profile,) if profile else PROFILES
    manifest = build_manifest(root)
    layers = resolve_layers(root)
    contracts = {c.cid: c for c in load_contracts(root, layers)[0]}
    index = build_index(root)  # section flows + flux de chaque produit customer (vue ?group=flow)
    edges = [[e["source"], e["sourceColumn"], e["target"], e["targetColumn"]] for e in manifest["lineage"]["edges"]]

    markings = _markings(root)
    known = tuple(m["tag"] for m in markings)
    stray = sorted(f"{tid}.{name} : {tag}" for tid, node in manifest["nodes"].items()
                   for name, entry in node["columns"].items() for tag in entry.get("tags") or []
                   if not tag.startswith("classification:") and tag not in PII_TAGS + known)
    if stray:
        raise SystemExit("Tag de colonne inconnu (docs/markings.yaml) : " + "; ".join(stray))
    tables, objects = {}, {}
    for tid, node in manifest["nodes"].items():
        meta = node.get("meta") or {}
        objects[tid] = schema_objects(contracts[tid])
        yaml_props = {}
        for obj in objects[tid]:
            for path, prop in _walk(obj.get("properties")):
                yaml_props[path] = yaml_props[f"{obj['name']}.{path}"] = prop
        cols, checks = [], [_check(t) for t in node.get("tests") or []]
        for name, entry in node["columns"].items():
            column = _column(name, entry, yaml_props.get(name, {}), known)
            own = [_check(t, name) for t in entry.get("tests") or []]
            if own:
                column["nc"] = len(own)
            checks += own
            cols.append(column)
        parts = meta.get("descriptionParts") or ({"purpose": node.get("description")} if node.get("description") else {})
        tables[tid] = {
            "path": node.get("path"), "fqn": node.get("relationName"), "version": meta.get("contractVersion"),
            "status": meta.get("contractStatus"), "team": meta.get("team"), "domain": meta.get("domain"),
            "flow": contracts[tid].flows[0] if contracts[tid].flows else None,
            "layer": contracts[tid].layer,
            "source": contracts[tid].source if contracts[tid].layer and layers.is_source(contracts[tid].layer) else None,
            "load": meta.get("loadStrategy"), "type": meta.get("objectType"), "parts": parts,
            "grain": " / ".join(str(o["dataGranularityDescription"]) for o in objects[tid] if o.get("dataGranularityDescription")),
            "support": [[s.get("channel"), s.get("url")] for s in meta.get("support") or []],
            "sla": [[s.get(k) for k in ("property", "value", "unit", "description", "element")] for s in meta.get("slaProperties") or []],
            "cols": cols, "checks": checks, "context": _use_case(root, tid),
        }
        guidance = _guidance(contracts[tid].data, objects[tid])
        if guidance:
            tables[tid]["guidance"] = guidance

    unknown = sorted(f"{t}.{c['n']} = {c['c']}" for t, table in tables.items() for c in table["cols"]
                     if c.get("c") and c["c"] not in KNOWN_CLASSIFICATIONS)
    if unknown:
        raise SystemExit("Classification hors echelle " + ", ".join(KNOWN_CLASSIFICATIONS) + " : " + "; ".join(unknown))
    _flag_effective_levels_and_marks(tables, edges)
    shorts = {m["tag"]: m["short"] for m in markings}
    for tid, table in tables.items():
        node = manifest["nodes"][tid]
        table["queries"] = _queries(table, objects[tid], (node.get("database"), node.get("schema")),
                                    db_type, console_url, shorts)

    config = load_config(root)
    metrics = _metrics(root, config["paths"].get("ossie"), manifest, objects, edges)
    _already_computed(metrics, tables, edges)
    composer = _composer(metrics, tables, objects, manifest, db_type, shorts)
    context = root / "docs" / "business-context.md"
    return {
        **({"metrics": metrics, "composer": composer} if metrics else {}),
        "db": DB_NAMES[db_type],
        "profiles": list(profiles),
        "markings": markings,
        "synonyms": _synonyms(root),
        "tables": tables,
        "edges": edges,
        "layers": index["layers"],
        "flows": index["flows"],
        "config": config,  # dataprodex.config.yaml : marque, habillage des couches, défauts Settings
        "business": markdown(context.read_text(encoding="utf-8")) if context.is_file() else "",
    }


def write_single(out: Path, payload: str) -> None:
    """Variante mono-fichier : CSS, scripts et donnees inlines dans un seul dataprodex.html,
    ouvrable en double-clic depuis le disque, partageable tel quel."""
    doc = (ASSETS / "index.html").read_text(encoding="utf-8")
    doc = doc.replace('<link rel="stylesheet" href="app.css">',
                      "<style>\n" + (ASSETS / "app.css").read_text(encoding="utf-8") + "\n</style>")
    # Polices inlinees en data: URIs : le mono-fichier reste ouvrable seul, hors ligne.
    import base64
    fonts_css = (ASSETS / "fonts.css").read_text(encoding="utf-8")
    for fname in sorted((ASSETS / "fonts").glob("*.woff2")):
        fonts_css = fonts_css.replace(
            f"fonts/{fname.name}",
            "data:font/woff2;base64," + base64.b64encode(fname.read_bytes()).decode("ascii"))
    doc = doc.replace('<link rel="stylesheet" href="fonts.css">', "<style>\n" + fonts_css + "\n</style>")
    # Les polices embarquees en data: URIs restent une redistribution : le texte de
    # licence SIL OFL les accompagne dans le fichier meme.
    ofl = (ASSETS / "fonts" / "OFL.txt").read_text(encoding="utf-8")
    doc = doc.replace("</head>", "<!--\n" + ofl + "\n-->\n</head>")
    fav = quote((ASSETS / "favicon.svg").read_text(encoding="utf-8"), safe="")
    doc = doc.replace('href="favicon.svg"', 'href="data:image/svg+xml,' + fav + '"')
    parts = {"catalog.js": f"window.CATALOG={payload};\n"}
    for name in ("logic.js", "search.js", "app.js"):
        parts[name] = (ASSETS / name).read_text(encoding="utf-8")
    for name, body in parts.items():
        doc = doc.replace(f'<script src="{name}"></script>', "<script>\n" + body + "\n</script>")
    (out / "dataprodex.html").write_text(doc, encoding="utf-8")


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--root", type=Path, default=REPO_ROOT)
    ap.add_argument("--out", type=Path, help="dossier de sortie (defaut : dist/catalog-v2, ou dist/corpus-<flux|contrat>)")
    subset = ap.add_mutually_exclusive_group()
    subset.add_argument("--flow", help="sous-corpus d'un flux metier : ses produits et tous les contrats qui les alimentent")
    subset.add_argument("--contract", help="sous-corpus d'un contrat : lui et tous les contrats qui l'alimentent")
    ap.add_argument("--open", action="store_true", help="ouvre le catalogue dans le navigateur")
    ap.add_argument("--profile", help="profil de vue unique (analyst ou steward) ; sans l'option, le site porte les deux")
    ap.add_argument("--single", action="store_true", help="emet en plus le mono-fichier dataprodex.html (CSS, JS et donnees inlines)")
    args = ap.parse_args(argv)

    data = build_data(args.root, os.environ.get("CATALOG_DB_TYPE") or "bigquery",
                      os.environ.get("CATALOG_DB_CONSOLE_URL") or "", args.profile or "")
    index = build_index(args.root)
    subset_id = args.flow or args.contract
    if subset_id:
        keep = upstream_closure(index, args.flow) if args.flow else contract_closure(index, args.contract)
        data = filter_data(data, keep, flow=args.flow, contract=args.contract)
        index = filter_index(index, keep)
    args.out = args.out or (REPO_ROOT / "dist" / f"corpus-{subset_id}" if subset_id else DEFAULT_OUT)
    args.out.mkdir(parents=True, exist_ok=True)
    for name in STATIC:
        shutil.copyfile(ASSETS / name, args.out / name)
    # Polices auto-hebergees (SIL OFL) : aucun appel reseau au rendu.
    shutil.copytree(ASSETS / "fonts", args.out / "fonts", dirs_exist_ok=True)
    # Pages Function de la vue IA (facultative, demo) : functions/api/ask.js + le moteur de
    # recherche qu'elle importe. Les secrets (MISTRAL_API_KEY, AI_DEMO_PASSWORD) restent cote
    # Cloudflare, hors du depot.
    api_dir = args.out / "functions" / "api"
    api_dir.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(ASSETS / "ai" / "ask.js", api_dir / "ask.js")
    shutil.copyfile(ASSETS / "search.js", api_dir.parent / "search.js")
    # Garde-fou 404 (vue inconnue / chemin inconnu) : fonction catch-all.
    shutil.copyfile(ASSETS / "functions" / "[[path]].js", args.out / "functions" / "[[path]].js")
    payload = json.dumps(data, ensure_ascii=False, separators=(",", ":"))
    (args.out / "catalog.json").write_text(payload, encoding="utf-8")
    # En .js et non en fetch : la page s'ouvre aussi depuis le disque.
    (args.out / "catalog.js").write_text(f"window.CATALOG={payload};\n", encoding="utf-8")
    # Index resume telechargeable a cote du catalogue (meme contenu que la racine, verifie par L023).
    (args.out / "contracts-index.yaml").write_text(render_index(index), encoding="utf-8")
    if args.single:
        write_single(args.out, payload)
        print(f"OK mono-fichier -> {args.out}/dataprodex.html")
    print(f"OK catalogue v2 : {len(data['tables'])} contrats -> {args.out}/index.html")
    if args.open:
        import webbrowser

        webbrowser.open((args.out / "index.html").resolve().as_uri())
    return 0


if __name__ == "__main__":
    sys.exit(main())
