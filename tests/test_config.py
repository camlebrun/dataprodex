"""Tests de la configuration du catalogue (dataprodex.config.yaml, tools/build_config.py)."""
import sys
from pathlib import Path

import pytest

from tools.build_config import CONFIG_FILE, TEMPLATE, main
from tools.build_index import build_index
from tools.common import load_config

ROOT = Path(__file__).resolve().parent.parent


def test_config_chargee_et_valide():
    cfg = load_config(ROOT)
    assert cfg["brand"]["accent"] == "#4b2fbf"
    assert cfg["layers"]["customer"]["label"] == "Customer"
    assert cfg["layers"]["raw"]["hint"] == "source tables"
    assert cfg["settings"]["default"]["group"] == "layer"
    assert cfg["settings"]["default"]["treeRaw"] is True
    assert cfg["paths"] == {"contracts": "example", "flows": "docs/flows.yaml", "markings": "docs/markings.yaml", "ossie": "docs/semantic"}


def test_config_absente_valeurs_par_defaut(tmp_path):
    cfg = load_config(tmp_path)
    assert cfg["settings"]["default"]["group"] == "layer"
    assert cfg["settings"]["default"]["treeRaw"] is True
    assert cfg["settings"]["default"]["ai"] is False
    assert cfg["brand"]["accent"] == "#4b2fbf"
    assert [l["id"] for l in cfg["layers_list"]] == ["raw", "core", "customer"]  # triptyque par defaut
    assert cfg["layers"]["customer"]["label"] == "Customer"  # habillage resolu
    assert cfg["counts"] == {} and cfg["systems"] == {}  # regles L001/L006 eteintes par defaut


def test_init_cree_le_fichier(tmp_path):
    assert main(["--root", str(tmp_path), "--init"]) == 0
    assert (tmp_path / CONFIG_FILE).read_text(encoding="utf-8") == TEMPLATE
    cfg = load_config(tmp_path)
    assert cfg["brand"]["accent"] == "#4b2fbf"
    assert cfg["settings"]["default"]["group"] == "layer"


def test_init_n_ecrase_pas_un_fichier_existant(tmp_path):
    custom = TEMPLATE.replace("#4b2fbf", "#0a7a3d")
    (tmp_path / CONFIG_FILE).write_text(custom, encoding="utf-8")
    assert main(["--root", str(tmp_path), "--init"]) == 0
    assert (tmp_path / CONFIG_FILE).read_text(encoding="utf-8") == custom


def test_reset_restaura_les_defauts(tmp_path):
    custom = TEMPLATE.replace("group: layer", "group: flow")
    (tmp_path / CONFIG_FILE).write_text(custom, encoding="utf-8")
    assert main(["--root", str(tmp_path), "--reset"]) == 0
    assert (tmp_path / CONFIG_FILE).read_text(encoding="utf-8") == TEMPLATE


def test_config_invalide_rejetee(tmp_path):
    (tmp_path / CONFIG_FILE).write_text("settings:\n  default:\n    group: nope\n", encoding="utf-8")
    with pytest.raises(SystemExit):
        load_config(tmp_path)


def test_config_accent_invalide_rejetee(tmp_path):
    (tmp_path / CONFIG_FILE).write_text('brand:\n  accent: "violet"\n', encoding="utf-8")
    with pytest.raises(SystemExit):
        load_config(tmp_path)


def test_booleens_type_invalide_rejete(tmp_path):
    (tmp_path / CONFIG_FILE).write_text("settings:\n  default:\n    treeRaw: oui\n", encoding="utf-8")
    with pytest.raises(SystemExit):
        load_config(tmp_path)


MINIMAL_CONTRACT = """\
apiVersion: v3.2.0
kind: DataContract
id: {id}
name: {id}
domain: {domain}
customProperties:
  - {{ property: layer, value: {layer}, vendor: dataprodex }}
{flows_line}"""


def _projet_avec_dossier_custom(tmp_path, contracts="odcs", flows="gouvernance/flux.yaml"):
    (tmp_path / CONFIG_FILE).write_text(
        f"paths:\n  contracts: {contracts}\n  flows: {flows}\n", encoding="utf-8")
    raw = tmp_path / contracts / "raw" / "shopify"
    raw.mkdir(parents=True)
    (raw / "raw__orders__shopify.odcs.yaml").write_text(
        MINIMAL_CONTRACT.format(id="raw__orders__shopify", domain="shopify", layer="raw", flows_line=""),
        encoding="utf-8")
    cust = tmp_path / contracts / "customer" / "sales"
    cust.mkdir(parents=True)
    (cust / "kpis_monthly.odcs.yaml").write_text(
        MINIMAL_CONTRACT.format(id="kpis_monthly", domain="sales", layer="customer",
                                flows_line="  - { property: flows, value: [sales], vendor: dataprodex }\n"),
        encoding="utf-8")
    flows_dir = (tmp_path / flows).parent
    flows_dir.mkdir(parents=True, exist_ok=True)
    (tmp_path / flows).write_text(
        "flows:\n  - id: sales\n    question: Q\n    owner: team-finance\n", encoding="utf-8")


def test_chemin_des_contrats_configurable(tmp_path):
    _projet_avec_dossier_custom(tmp_path)
    idx = build_index(tmp_path)
    assert [e["id"] for e in idx["contracts"]] == ["kpis_monthly", "raw__orders__shopify"]
    assert all(e["path"].startswith("odcs/") for e in idx["contracts"])          # le path indexe suit le dossier
    assert idx["layers"] == ["raw", "customer"]
    assert idx["flows"][0]["products"] == ["kpis_monthly"]                        # flux lu depuis gouvernance/flux.yaml


def test_chemin_absolu_rejete(tmp_path):
    (tmp_path / CONFIG_FILE).write_text("paths:\n  contracts: /data/contracts\n", encoding="utf-8")
    with pytest.raises(SystemExit):
        load_config(tmp_path)


def test_chemin_avec_points_rejete(tmp_path):
    (tmp_path / CONFIG_FILE).write_text("paths:\n  contracts: ../contrats\n", encoding="utf-8")
    with pytest.raises(SystemExit):
        load_config(tmp_path)


def test_make_flows_cree_puis_ne_ecrase_pas(tmp_path):
    import subprocess
    run = lambda *a: subprocess.run([sys.executable, "-m", "tools.build_flows", *a, "--root", str(tmp_path)], check=True)
    run("--init")
    flows = tmp_path / "docs" / "flows.yaml"
    assert "acquisition" in flows.read_text(encoding="utf-8")
    custom = flows.read_text(encoding="utf-8").replace("team-acquisition", "team-growth")
    flows.write_text(custom, encoding="utf-8")
    run("--init")  # idempotent : ne doit pas ecraser
    assert "team-growth" in flows.read_text(encoding="utf-8")


def test_markings_valides_par_load(tmp_path):
    from tools.common import load_markings
    (tmp_path / "docs").mkdir()
    (tmp_path / "docs" / "markings.yaml").write_text(
        "- tag: a\n  label: A\n  short: A\n- tag: b\n  label: B\n  short: B\n", encoding="utf-8")
    assert [m["tag"] for m in load_markings(tmp_path)] == ["a", "b"]
    (tmp_path / "docs" / "markings.yaml").write_text(
        "- tag: a\n  label: A\n  short: A\n- tag: a\n  label: A2\n  short: A2\n", encoding="utf-8")
    with pytest.raises(SystemExit):  # tags dupliqués
        load_markings(tmp_path)
    (tmp_path / "docs" / "markings.yaml").write_text("- tag: a\n  short: A\n", encoding="utf-8")
    with pytest.raises(SystemExit):  # label manquant
        load_markings(tmp_path)


def test_chemin_markings_configurable(tmp_path):
    from tools.common import load_markings
    (tmp_path / CONFIG_FILE).write_text("paths:\n  markings: gouvernance/marquages.yaml\n", encoding="utf-8")
    (tmp_path / "gouvernance").mkdir()
    (tmp_path / "gouvernance" / "marquages.yaml").write_text("- tag: x\n  label: X\n  short: X\n", encoding="utf-8")
    assert load_markings(tmp_path)[0]["tag"] == "x"


def test_mention_demo_eteinte_par_defaut(tmp_path):
    assert load_config(tmp_path)["demo"] is False


def test_mention_demo_activee_dans_ce_depot():
    assert load_config(Path(__file__).resolve().parent.parent)["demo"] is True


def test_mention_demo_non_booleenne_rejetee(tmp_path):
    (tmp_path / CONFIG_FILE).write_text("demo: oui\n", encoding="utf-8")
    with pytest.raises(SystemExit):
        load_config(tmp_path)
