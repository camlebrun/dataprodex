"""Champ ODCS `context` -> cle `guidance` (spec .kiro/specs/odcs-context)."""
from pathlib import Path

from tools.build_catalog_v2 import _guidance, build_data

ROOT = Path(__file__).resolve().parent.parent


def test_absent_rien():
    assert _guidance({}, [{"name": "t"}]) == []


def test_chaine_equivaut_a_instructions():
    assert _guidance({"context": "Lire ceci."}, [{"name": "t"}]) == [
        {"object": None, "instructions": "Lire ceci.", "statements": [], "constraints": []}]


def test_deux_niveaux_et_question_sans_reponse():
    contract = {"context": {"verifiedStatements": [{"question": "Q ?"}]}}
    objects = [{"name": "a", "context": {"constraints": [{"constraint": "Non."}]}}, {"name": "b"}]
    top, obj = _guidance(contract, objects)
    assert top["statements"] == [{"question": "Q ?", "answer": None}]
    assert (obj["object"], obj["constraints"]) == ("a", ["Non."])


def test_objet_unique_non_nomme():
    assert _guidance({}, [{"name": "t", "context": "x"}])[0]["object"] is None


def test_demo_et_tables_sans_context():
    tables = build_data(ROOT)["tables"]
    assert tables["core__sales_events"]["guidance"]
    assert "guidance" not in tables["core__customers"]


def test_objet_unique_fusionne_avec_le_contrat():
    entries = _guidance({"context": "a"}, [{"name": "t", "context": "b"}])
    assert [e["instructions"] for e in entries] == ["a\nb"]
