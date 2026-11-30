"""Tests des couches configurables (ADR-0001, docs/conventions.md).

Couvre la resolution (defaults, format liste, format herite), les invariants, les regles
derivees (reads, nommage, dataset, SQL interdit), le mode sans couches, la fermeture du
trou « autre » (L002) et le scenario complet de renommage de couche (core -> silver).
"""
import shutil
from pathlib import Path

import pytest

from tools.build_index import build_index, render_index
from tools.common import CONFIG_FILE, load_config, resolve_layers
from tools.validate_lineage import run

ROOT = Path(__file__).resolve().parent.parent


def test_triptyque_par_defaut():
    """Le repo actuel, sans config `layers:` personnalisee, resout le triptyque historique."""
    layers = resolve_layers(ROOT)
    assert layers.ids == ["raw", "core", "customer"]
    assert layers.is_source("raw") and not layers.is_source("core") and not layers.is_source("customer")
    assert layers.is_intermediate("core") and not layers.is_intermediate("customer")
    assert layers.is_last("customer")
    assert layers.reads("raw") == ()
    assert layers.reads("core") == ("raw", "core")
    assert layers.reads("customer") == ("core",)  # jamais raw : un produit ne lit pas une source
    assert layers.no_pii("core") and not layers.no_pii("customer")
    assert layers.dataset("raw", "shopify") == "raw_shopify"
    assert layers.dataset("core") == "core"
    forbidden = layers.forbidden_sql("core")
    assert forbidden.search("customer.foo") and not forbidden.search("core.foo")
    forbidden = layers.forbidden_sql("customer")
    assert forbidden.search("raw_shopify.orders") and not forbidden.search("core.foo")


def test_format_liste_4_couches(tmp_path):
    (tmp_path / CONFIG_FILE).write_text(
        "layers:\n"
        "  - { id: bronze }\n"
        "  - { id: silver }\n"
        "  - { id: gold, noPii: true }\n"
        "  - { id: marts, label: Marts }\n",
        encoding="utf-8",
    )
    layers = resolve_layers(tmp_path)
    assert layers.ids == ["bronze", "silver", "gold", "marts"]
    assert layers.label("marts") == "Marts" and layers.label("bronze") == "bronze"  # label defaut = id
    assert layers.reads("silver") == ("bronze", "silver")
    assert layers.reads("gold") == ("silver", "gold")
    assert layers.reads("marts") == ("gold",)
    assert layers.is_source("bronze") and layers.is_last("marts")
    assert layers.no_pii("gold")
    assert layers.dataset("bronze", "shopify") == "bronze_shopify"
    cfg = load_config(tmp_path)
    assert cfg["layers"]["marts"]["label"] == "Marts"  # habillage resolu pour le JS


def test_sans_couches(tmp_path):
    """Une seule couche : mode structure libre (ADR-0001)."""
    (tmp_path / CONFIG_FILE).write_text("layers:\n  - { id: all }\n", encoding="utf-8")
    layers = resolve_layers(tmp_path)
    assert layers.ids == ["all"]
    assert not layers.is_source("all")      # L006 eteinte : pas de contrat miroir impose
    assert layers.derived("all")            # lineage par colonne actif
    assert layers.reads("all") == ("all",)  # lectures libres dans la couche
    assert layers.forbidden_sql("all") is None
    assert layers.is_last("all")            # nommage libre


def test_format_herite_habille_les_defauts(tmp_path):
    """Le format {<id>: {label, hint}} reste valide : habillage du triptyque, rien de plus."""
    (tmp_path / CONFIG_FILE).write_text(
        "layers:\n  raw:\n    label: Sources\n  core:\n    label: Noyau\n", encoding="utf-8")
    layers = resolve_layers(tmp_path)
    assert layers.ids == ["raw", "core", "customer"]
    assert layers.label("core") == "Noyau"
    assert layers.label("customer") == "Customer"


@pytest.mark.parametrize("config, message", [
    ("layers:\n  - { id: core }\n  - { id: core }\n", "dupliqué"),
    ("layers:\n  - { id: raw, noPii: true }\n  - { id: core }\n", "noPii est interdit"),
    ("layers:\n  - { id: core, noPii: true }\n  - { id: raw }\n", "noPii est interdit"),
    ("layers:\n  - { id: 'Core!' }\n", "snake_case"),
    ("layers:\n  - { id: core, reads: [raw] }\n", "clés inconnues"),
    ("layers:\n  - { id: core }\n  - { id: silver }\ncounts:\n  bronze: { total: 1 }\n", "non déclarée"),
    ("layers:\n  raw:\n    label: Sources\n  silver:\n    label: Silver\n", "inconnu"),
])
def test_invariants_rejetes(tmp_path, config, message):
    (tmp_path / CONFIG_FILE).write_text(config, encoding="utf-8")
    with pytest.raises(SystemExit, match=message):
        resolve_layers(tmp_path)


def _mini_projet(tmp_path: Path, layer: str | None, flows: str = ""):
    flows_file = tmp_path / "docs" / "flows.yaml"
    flows_file.parent.mkdir(parents=True, exist_ok=True)
    flows_file.write_text("flows:\n  - id: sales\n    question: Q\n    owner: team-sales\n", encoding="utf-8")
    cp = f"customProperties:\n  - {{ property: layer, value: {layer}, vendor: dataprodex }}\n" if layer else ""
    cp += flows
    (tmp_path / CONFIG_FILE).write_text(
        "paths:\n  flows: docs/flows.yaml\n", encoding="utf-8")
    contracts = tmp_path / "contracts"
    contracts.mkdir(parents=True, exist_ok=True)
    (contracts / "orders.odcs.yaml").write_text(
        f"apiVersion: v3.2.0\nkind: DataContract\nid: orders\nname: orders\nversion: 1.0.0\n"
        f"status: active\ndomain: sales\n{cp}", encoding="utf-8")


def test_couche_inconnue_l002_et_contrat_libre(tmp_path):
    """Couche declaree mais inconnue = L002 (typo) ; champ absent = contrat libre, aucune erreur L002."""
    _mini_projet(tmp_path, layer="silver")  # couche non declaree (config sans layers: -> defauts)
    errors = run(tmp_path, count=False)
    assert any(e.code == "L002" and "inconnue" in e.message for e in errors)
    _mini_projet(tmp_path, layer=None)  # champ layer absent : contrat libre (dbt docs, ADR lot 3)
    errors = run(tmp_path, count=False)
    assert not [e for e in errors if e.code == "L002"]
    idx = build_index(tmp_path)
    assert "layer" not in idx["contracts"][0]  # libre : pas de couche dans l'index
    assert idx["layers"] == []  # catalogue 100% libre


def test_scenario_renommage_core_vers_silver(tmp_path):
    """Le scenario qui cassait tout (66 erreurs) : renommer une couche via la config + le champ."""
    shutil.copytree(ROOT / "contracts", tmp_path / "contracts")
    (tmp_path / "docs").mkdir()
    shutil.copy(ROOT / "docs" / "flows.yaml", tmp_path / "docs" / "flows.yaml")
    shutil.copy(ROOT / "docs" / "markings.yaml", tmp_path / "docs" / "markings.yaml")
    (tmp_path / CONFIG_FILE).write_text(
        "layers:\n"
        "  - { id: raw, label: Sources }\n"
        "  - { id: silver, label: Silver, noPii: true }\n"
        "  - { id: customer, label: Customer }\n"
        "counts:\n"
        "  raw: { total: 15, shopify: 4, pos: 4, ga4: 2, googleads: 2, metaads: 2, finance: 1 }\n"
        "  silver: { total: 6 }\n"
        "  customer: { total: 5 }\n"
        "systems:\n"
        "  shopify: shopify_admin_api\n  pos: pos_export\n  ga4: ga4_bigquery_export\n"
        "  googleads: googleads_api\n  metaads: metaads_api\n  finance: finance_export\n"
        "paths:\n  flows: docs/flows.yaml\n  markings: docs/markings.yaml\n",
        encoding="utf-8",
    )
    for p in (tmp_path / "contracts").rglob("*.odcs.yaml"):
        text = p.read_text(encoding="utf-8")
        if "value: core" in text:  # contrats core : champ, dataset
            text = text.replace("value: core", "value: silver").replace("dataset: core", "dataset: silver")
        if "core__" in text:  # prefixe d'id et references, dans tous les contrats
            text = text.replace("core__", "silver__")
            p.write_text(text, encoding="utf-8")
            if p.name.startswith("core__"):
                p.rename(p.with_name(p.name.replace("core__", "silver__")))
    index = render_index(build_index(tmp_path))
    (tmp_path / "contracts-index.yaml").write_text(index, encoding="utf-8")
    errors = run(tmp_path, count=True)
    assert not errors, [str(e) for e in errors]
