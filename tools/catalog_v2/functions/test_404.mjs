// Tests du garde-fou 404 (functions/[[path]].js). Sortie 0 si tout passe.
import assert from "node:assert";
import { readFileSync } from "node:fs";
import { onRequest } from "./[[path]].js";

const page404 = readFileSync(new URL("../404.html", import.meta.url), "utf8");

function ctx(pathAndQuery) {
  return {
    request: new Request("https://demo-dataprodex.camillelebrun.fr" + pathAndQuery),
    env: { ASSETS: { fetch: async () => new Response(page404, { status: 200, headers: { "content-type": "text/html; charset=utf-8" } }) } },
    next: async () => new Response("asset", { status: 200 }),
  };
}

const ok = [
  ["/", 200],
  ["/?view=info", 200],
  ["/?view=lineage&model=core__sales_events", 200],
  ["/?view=trace&as=steward", 200],
  ["/?model=kpis_monthly&column=omnichannel_customers_count&view=trace&as=steward&group=flow", 200],
  ["/catalog.js", 200],
  ["/favicon.svg", 200],
  ["/brand.html", 200],
  ["/brand", 200],
  ["/api/ask", 200],
];
const ko = [
  "/?view=doc",
  "/?view=Doc",
  /* La vue Trace est reservee au steward : 404 pour l'analyste, avec ou sans as=analyst. */
  "/?view=trace",
  "/?model=kpis_monthly&column=omnichannel_customers_count&view=trace&group=flow",
  "/?view=trace&as=analyst",
  "/doc.html",
  "/doc",
  "/nope.js",
];

for (const [p, expected] of ok) {
  const res = await onRequest(ctx(p));
  assert.equal(res.status, expected, p + " -> " + res.status + ", attendu " + expected);
  console.log("ok", JSON.stringify(p), "->", res.status);
}
for (const p of ko) {
  const res = await onRequest(ctx(p));
  assert.equal(res.status, 404, p + " -> " + res.status + ", attendu 404");
  assert.match(res.headers.get("content-type") || "", /text\/html/, p + " doit servir la page 404 HTML");
  const body = await res.text();
  assert.match(body, /404/, p + " : le corps doit contenir la page 404 stylisee");
  assert.match(body, /glyph-o/, p + " : la page 404 doit porter le wordmark");
  console.log("ok", JSON.stringify(p), "-> 404 (page 404.html)");
}
console.log("[[path]].js : tous les tests passent");
