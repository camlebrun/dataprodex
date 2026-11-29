// Listes de revue du steward et filtre "potential PII" (logic.js).
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const L = createRequire(import.meta.url)("./logic.js");

const data = {
  markings: [{ tag: "comex_only", short: "COMEX only" }],
  tables: {
    b: { cols: [{ n: "free", c: "C1", pii: ["pii_potential"] }, { n: "amount", c: "C1", missing: ["comex_only"] }] },
    a: { cols: [{ n: "email", c: "C1", below: "C2" }, { n: "id", c: "C1" }] },
  },
};

assert.deepEqual(L.review(data), {
  below: [{ table: "a", col: "email", why: "C1 from C2" }],
  potential: [{ table: "b", col: "free", why: "potential PII, classified C1" }],
  missing: [{ table: "b", col: "amount", why: "missing COMEX only" }],
});
assert.equal(L.columnMatches(data.tables.b.cols[0], "potential"), true);
assert.equal(L.columnMatches(data.tables.a.cols[0], "potential"), false);
assert.equal(L.matches(data, "b", "potential"), true);
assert.equal(L.matches(data, "a", "potential"), false);
assert.deepEqual(L.parseUrl(data, "?view=search&sens=pii_potential").sens, ["pii_potential"]);
// Lettre du graphe : une colonne creee dans la table porte C.
assert.equal(L.columnKind({ k: "transformation" }), "T");
assert.equal(L.columnKind({ k: "rename" }), "R");
assert.equal(L.columnKind({ k: "pass-through" }), "P");
assert.equal(L.columnKind({ logic: "create" }), "C");
assert.equal(L.columnKind({}), "");
console.log("test_logic.mjs : tous les tests passent");
