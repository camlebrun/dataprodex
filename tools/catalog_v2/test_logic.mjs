// Listes de revue du steward et filtre "potential PII" (logic.js).
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const L = createRequire(import.meta.url)("./logic.js");

const data = {
  markings: [{ tag: "comex_only", short: "COMEX only" }],
  tables: {
    b: { cols: [{ n: "free", c: "C1", pii: ["pii_potential"] }, { n: "amount", c: "C1", missing: ["comex_only"] }, { n: "score", c: "TBD" }] },
    a: { cols: [{ n: "email", c: "C1", below: "C2" }, { n: "id", c: "C1" }] },
  },
};

assert.deepEqual(L.review(data), {
  below: [{ table: "a", col: "email", why: "C1 from C2" }],
  tbd: [{ table: "b", col: "score", why: "classification TBD" }],
  potential: [{ table: "b", col: "free", why: "potential PII, classified C1" }],
  missing: [{ table: "b", col: "amount", why: "missing COMEX only" }],
});
assert.equal(L.columnMatches(data.tables.b.cols[0], "potential"), true);
assert.equal(L.columnMatches(data.tables.a.cols[0], "potential"), false);
assert.equal(L.matches(data, "b", "potential"), true);
assert.equal(L.matches(data, "a", "potential"), false);
// Filtre TBD : les colonnes a classer, seulement elles.
assert.equal(L.columnMatches(data.tables.b.cols[2], "tbd"), true);
assert.equal(L.columnMatches(data.tables.b.cols[0], "tbd"), false);
assert.equal(L.matches(data, "b", "tbd"), true);
assert.equal(L.matches(data, "a", "tbd"), false);
assert.equal(L.parseUrl(data, "?view=contracts&show=tbd").show, "tbd");
assert.equal(L.parseUrl(data, "?view=contracts&show=nope").show, "");
assert.deepEqual(L.parseUrl(data, "?view=search&sens=pii_potential").sens, ["pii_potential"]);
// Filtre par source : la source et tout ce qui en derive, partout.
const graph = {
  markings: [{ tag: "comex_only", short: "COMEX only" }],
  tables: { raw_pos: { source: "pos", cols: [] }, raw_ga: { source: "ga4", cols: [] }, core: { cols: [] }, mart: { cols: [] }, web: { cols: [] } },
  edges: [["raw_pos", "", "core", ""], ["core", "", "mart", ""], ["raw_ga", "", "web", ""]],
};
assert.deepEqual([...L.fromSources(graph, ["pos"])].sort(), ["core", "mart", "raw_pos"]);
assert.deepEqual([...L.fromSources(graph, ["pos", "ga4"])].sort(), ["core", "mart", "raw_ga", "raw_pos", "web"]);
assert.equal(L.fromSources(graph, []).size, 0);

// Filtre "Data" partageable, valeurs inconnues ignorees, absent des autres vues.
assert.equal(L.parseUrl(graph, "?view=lineage&show=potential").show, "potential");
assert.equal(L.parseUrl(graph, "?view=contracts&show=comex_only").show, "comex_only");
assert.equal(L.parseUrl(graph, "?view=lineage&show=nope").show, "");
/* Metriques : vue absente sans modele, URL partageable, hidden hors liste mais joignable. */
const metric = { model: "m", dataset: "s", name: "net", hidden: true, datasets: [{ name: "s", contract: "core" }] };
const withMetrics = { ...graph, metrics: [metric] };
assert.equal(L.parseUrl(graph, "?view=metrics").view, "info");
const shop = {
  tables: {}, db: "BigQuery",
  metrics: [{ model: "m", name: "net", compose: "t", compiled: "SUM(a)", datasets: [] }, { model: "m", name: "other", compose: "u", compiled: "SUM(b)", datasets: [] }],
  composer: { t: { target: "`p.d.t`", dims: [{ n: "day", t: "DATE" }, { n: "at", t: "TIMESTAMP" }, { n: "kind", t: "STRING" }] } },
};
assert.equal(L.composeSql(shop, { pick: ["m.net", "m.other"], by: ["day", "at", "nope"], grain: "month", where: "kind", is: "l'x\\" }),
  "SELECT\n  DATE_TRUNC(day, MONTH) AS day_month,\n  TIMESTAMP_TRUNC(at, MONTH) AS at_month,\n  SUM(a) AS net\nFROM `p.d.t`\nWHERE kind = 'l\\'x\\\\'\nGROUP BY 1, 2\nORDER BY 1, 2;");
assert.equal(L.composeSql({ ...shop, db: "PostgreSQL" }, { pick: ["m.net"], by: ["day"], grain: "year", where: "kind", is: "l'x" }),
  "SELECT\n  DATE_TRUNC('year', day) AS day_year,\n  SUM(a) AS net\nFROM `p.d.t`\nWHERE kind = 'l''x'\nGROUP BY 1\nORDER BY 1;");
assert.equal(L.composeSql(shop, { pick: [] }), "");
assert.equal(L.composeSql(shop, { pick: ["m.net"], by: ["kind", "day"] }), L.composeSql(shop, { pick: ["m.net", "m.net"], by: ["day", "kind", "day"] }));
assert.equal(L.toUrl(shop, { view: "metrics", metric: "m.net", pick: ["m.net"], by: ["day"] }), "?view=metrics&metric=m.net&by=day");
assert.deepEqual(L.parseUrl(shop, "?view=metrics&metric=m.net&by=day").pick, ["m.net"]);
assert.equal(L.parseUrl(withMetrics, "?view=metrics&metric=m.s.net").metric, "m.s.net");
assert.equal(L.parseUrl(withMetrics, "?view=metrics&metric=nope").metric, null);
assert.equal(L.toUrl(withMetrics, { view: "metrics", metric: "m.s.net" }), "?view=metrics&metric=m.s.net");
assert.deepEqual(L.metricsFor(withMetrics, "core"), []);
assert.deepEqual(L.metricsFor({ metrics: [{ ...metric, hidden: false }] }, "core").length, 1);
assert.ok(L.viewsFor(withMetrics, "analyst", false, false).some((v) => v[0] === "metrics"));
assert.equal(L.toUrl(graph, { view: "lineage", show: "c3", source: ["pos"] }), "?view=lineage&source=pos&show=c3");
assert.equal(L.toUrl(graph, { view: "info", show: "c3" }), "?");

// La vue Trace porte as=steward quand le profil l'ecrit (garde-fou serveur), jamais sinon.
assert.equal(L.toUrl(graph, { view: "trace", model: "core" }, "steward"), "?as=steward&model=core&view=trace");
assert.equal(L.toUrl(graph, { view: "trace", model: "core" }, "analyst"), "?model=core&view=trace");
assert.equal(L.toUrl(graph, { view: "trace", model: "core" }), "?model=core&view=trace");

// Lettre du graphe : une colonne creee dans la table porte C.
assert.equal(L.columnKind({ k: "transformation" }), "T");
assert.equal(L.columnKind({ k: "rename" }), "R");
assert.equal(L.columnKind({ k: "pass-through" }), "P");
assert.equal(L.columnKind({ logic: "create" }), "C");
assert.equal(L.columnKind({}), "");
// ADR-0001 lot 3 : contrats libres (sans layer) et lecture par profondeur topologique.
// layerOf : le champ layer de l'index fait foi, plus de repli par prefixe d'id ; -1 = libre.
const layered = {
  layers: ["bronze", "silver", "marts"],
  config: { layers: { bronze: { label: "Bronze" } } },
  tables: {
    bronze_orders: { layer: "bronze", cols: [{ n: "order_id", c: "C1" }] },
    silver_orders: { layer: "silver", cols: [{ n: "customer_key", c: "C2" }] },
    monthly: { layer: "marts", flow: "acquisition", cols: [{ n: "customer_key", c: "C2" }] },
    scratch: { cols: [{ n: "customer_key", c: "C2" }] },
  },
  edges: [
    ["bronze_orders", "", "silver_orders", ""],
    ["silver_orders", "", "monthly", ""],
    ["silver_orders", "customer_key", "monthly", "customer_key"],
    ["bronze_orders", "", "scratch", ""],
  ],
};
assert.equal(L.layerOf(layered, "bronze_orders"), 0);
assert.equal(L.layerOf(layered, "silver_orders"), 1);
assert.equal(L.layerOf(layered, "monthly"), 2);
assert.equal(L.layerOf(layered, "scratch"), -1);  // libre : le prefixe ne devine plus rien
assert.equal(L.layerLabel(layered, 0), "Bronze");  // libelle de la config

// depthMap : plus long chemin depuis une source sur les aretes de contrat.
assert.deepEqual(L.depthMap(layered), { bronze_orders: 0, silver_orders: 1, monthly: 2, scratch: 1 });

// flowClosure : les produits du flux et toute leur amont, jamais les branches soeurs.
assert.deepEqual([...L.flowClosure(layered, "acquisition")].sort(), ["bronze_orders", "monthly", "silver_orders"]);
assert.equal(L.flowClosure(layered, "other").size, 0);

// Trace en catalogue couche : le contrat libre fini dans une etape "No layer".
const trLayered = L.trace(layered, "scratch", "customer_key");
assert.deepEqual(trLayered.steps.map((s) => s.layer), ["No layer"]);
// Trace en catalogue sans couche : les etapes suivent la profondeur des colonnes.
const freeCatalog = {
  layers: [],
  tables: {
    stg_orders: { cols: [{ n: "order_id", c: "C1" }] },
    dim_customer: { cols: [{ n: "customer_key", c: "C2" }] },
    fct_orders: { cols: [{ n: "customer_key", c: "C2" }] },
  },
  edges: [
    ["stg_orders", "", "dim_customer", ""],
    ["dim_customer", "", "fct_orders", ""],
    ["dim_customer", "customer_key", "fct_orders", "customer_key"],
  ],
};
assert.deepEqual(L.layersOf(freeCatalog), []);
assert.equal(L.layerOf(freeCatalog, "fct_orders"), -1);
assert.deepEqual(L.depthMap(freeCatalog), { stg_orders: 0, dim_customer: 1, fct_orders: 2 });
const trFree = L.trace(freeCatalog, "fct_orders", "customer_key");
assert.deepEqual(trFree.steps.map((s) => s.layer), ["Depth 1", "Depth 0"]);
console.log("test_logic.mjs : tous les tests passent");
