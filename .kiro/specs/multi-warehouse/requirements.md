# Requirements — Entrepôts pris en charge

BigQuery, Snowflake, PostgreSQL, ClickHouse (et Databricks, déjà prévu par le build).

| Type de serveur ODCS | Nom qualifié (aussi `datasets[].source` d'Ossie) | Dans un `FROM` |
|---|---|---|
| `bigquery` | `project.dataset.table` | `` `project.dataset.table` `` |
| `snowflake` | `database.schema.table` | `database.schema.table` |
| `postgres`, `postgresql` | `database.schema.table` | `"schema"."table"` |
| `clickhouse` | `database.table` | `` `database`.`table` `` |
| `databricks` | `catalog.schema.table` | `` `catalog`.`schema`.`table` `` |

1. The build SHALL derive the SQL dialect from the contracts' server type when all agree;
   `CATALOG_DB_TYPE` overrides it. Mixed types fall back to BigQuery.
2. L013 SHALL accept any server of the table above; the layer's dataset name is compared with the
   schema (the database for ClickHouse).
3. L015 SHALL accept the warehouse's equivalent physical types, precision ignored. BigQuery rules
   are unchanged.

## Limites

- Only the first server of a contract is read.
- A catalogue mixing warehouses gets one dialect for every query.
- Aucune requête n'a été exécutée sur un entrepôt réel.
- Le lien « ouvrir dans la console » n'est généré par défaut que pour BigQuery.
