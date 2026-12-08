"""Les quatre entrepots : espace de noms du serveur ODCS, requete de depart, jointure metrique."""
import pytest

from tools.build_catalog_v2 import _dialect, _queries
from tools.common import REPO_ROOT, namespace, qualified, resolve_layers
from tools.validate_lineage import check_property_names, load_contracts

SERVERS = {
    "bigquery": ({"type": "bigquery", "project": "p", "dataset": "d"}, "p.d.sales", "`p.d.sales`"),
    "snowflake": ({"type": "snowflake", "account": "a", "database": "db", "schema": "s"}, "db.s.sales", "db.s.sales"),
    "postgres": ({"type": "postgres", "host": "h", "database": "db", "schema": "s"}, "db.s.sales", '"s"."sales"'),
    "clickhouse": ({"type": "clickhouse", "host": "h", "database": "db"}, "db.sales", "`db`.`sales`"),
}


@pytest.mark.parametrize("db", SERVERS)
def test_nom_qualifie(db):
    server, name, _ = SERVERS[db]
    assert qualified(*namespace(server), "sales") == name


@pytest.mark.parametrize("db", SERVERS)
def test_requete_de_depart(db):
    server, name, target = SERVERS[db]
    table = {"cols": [{"n": "amount", "t": "number", "c": "C1"}]}
    query = _queries(table, [{"name": "sales"}], namespace(server), db, "", {})[0]
    assert query["fqn"] == name
    assert f"FROM {target}\n" in query["sql"]


def test_dialecte_deduit_des_contrats():
    assert _dialect([{"type": "snowflake"}, {"type": "snowflake"}]) == "snowflake"
    assert _dialect([{"type": "postgresql"}]) == "postgres"
    assert _dialect([{"type": "snowflake"}, {"type": "clickhouse"}]) == "bigquery"
    assert _dialect([]) == "bigquery"


@pytest.mark.parametrize("db,number,ok", [("snowflake", "NUMBER(18,2)", True), ("clickhouse", "Decimal(18,2)", True),
                                          ("postgres", "numeric", True), ("snowflake", "VARCHAR", False),
                                          ("bigquery", "DECIMAL", False)])
def test_type_physique_par_entrepot(db, number, ok):
    layers = resolve_layers(REPO_ROOT)
    derived = next(c for c in load_contracts(REPO_ROOT, layers)[0] if c.layer and layers.derived(c.layer))
    derived.data = {"servers": [{"type": db}], "schema": [{"name": "t", "properties": [
        {"name": "net_amount", "physicalType": number}]}]}
    assert (check_property_names(derived, layers) == []) is ok
