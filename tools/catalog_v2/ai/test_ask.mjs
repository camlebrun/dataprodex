// Tests node de la Pages Function /api/ask (tools/catalog_v2/ai/ask.js).
// Lancés par tests/test_ai_function.py via `node test_ask.mjs`. Sortie 0 si tout passe.
import assert from "node:assert";
import { onRequestPost, select, _resetForTests } from "./ask.js";

const CATALOG = {
  tables: {
    ventes_france_monthly: {
      fqn: "retail-data-prod.customer.customer_ventes_france_monthly",
      grain: "Une ligne par mois x magasin francais.",
      parts: { purpose: "Chiffre d'affaires en magasin en France, par mois et par magasin." },
      cols: [
        { n: "month_date", c: "C1", d: "Premier jour du mois calendaire." },
        { n: "store_code", c: "C1", d: "Code du magasin." },
        { n: "net_revenue_amount", c: "C1", d: "Chiffre d'affaires net de retours, en EUR TTC." },
        { n: "store_target_amount", c: "C2", d: "Objectif de chiffre d'affaires en magasin du mois.", marks: ["ec_c3"] },
      ],
    },
    raw__targets__finance: {
      fqn: "retail-data-prod.raw_finance.targets",
      grain: "Une ligne par mois (objectifs France).",
      parts: { purpose: "Objectifs mensuels fictifs de chiffre d'affaires." },
      cols: [{ n: "month_date", c: "C1", d: "Premier jour du mois vise par l'objectif." }],
    },
    audiences: {
      fqn: "retail-data-prod.customer.customer_audiences",
      grain: "Une ligne par client x segment x jour.",
      parts: { purpose: "Audiences marketing." },
      cols: [
        { n: "customer_key", c: "C2", d: "Cle client pseudonymisee." },
        { n: "orders_12m_count", c: "C2", d: "Nombre de ventes du client sur les 365 derniers jours, tous canaux.",
          td: "Nombre de ventes distinctes du client sur les 365 jours precedant le calcul, rattachees par customer_key.",
          e: "COUNT(DISTINCT IF(event_type = 'sale', event_id, NULL))" },
      ],
    },
    kpis_monthly: {
      fqn: "retail-data-prod.customer.customer_kpis_monthly",
      grain: "Une ligne par mois.",
      parts: { purpose: "Indicateurs mensuels." },
      cols: [
        { n: "active_customers_count", c: "C1", d: "Nombre de clients actifs du mois." },
        { n: "new_customers_count", c: "C1", d: "Nombre de nouveaux clients du mois." },
        { n: "repeat_customers_count", c: "C1", d: "Nombre de clients recurrents du mois." },
        { n: "omnichannel_customers_count", c: "C1", d: "Nombre de clients omnicanal du mois." },
        { n: "sales_orders_count", c: "C1", d: "Nombre de ventes du mois." },
      ],
    },
    raw__orders__shopify: {
      fqn: "retail-data-prod.raw_shopify.orders",
      grain: "Une ligne par commande.",
      parts: { purpose: "Commandes Shopify, bruit pour le test." },
      cols: [
        { n: "test", c: "C1", d: "Commande de test." },
        { n: "closed_at", c: "C1", d: "Date de cloture de la commande." },
      ],
    },
  },
  synonyms: [["ca", "chiffre d'affaires", "revenue"]],
  edges: [
    ["raw__orders__shopify", "total_price", "audiences", "orders_12m_count"],
    ["raw__orders__shopify", "", "kpis_monthly", ""],
  ],
};

function env(overrides = {}) {
  return {
    MISTRAL_API_KEY: "sk-demo",
    AI_DEMO_PASSWORD: "mot-de-passe-demo",
    ASSETS: { fetch: async () => Response.json(CATALOG) },
    ...overrides,
  };
}

let sentToMistral = null;
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  sentToMistral = { url, body: JSON.parse(init.body) };
  return Response.json({
    choices: [{ message: { content: "Reponse de la maquette." } }],
    usage: { total_tokens: 42 },
  });
};

function ask(e, question, password = "mot-de-passe-demo") {
  const headers = { "Content-Type": "application/json" };
  if (password !== null) headers.Authorization = `Basic ${btoa(`demo:${password}`)}`;
  return onRequestPost({
    request: new Request("https://demo.example/api/ask", { method: "POST", headers, body: JSON.stringify({ question }) }),
    env: e,
  });
}

async function test(name, fn) {
  _resetForTests();
  globalThis.fetch = async (url, init) => {
    sentToMistral = { url, body: JSON.parse(init.body) };
    return Response.json({
      choices: [{ message: { content: "Reponse de la maquette." } }],
      usage: { total_tokens: 42 },
    });
  };
  try {
    await fn();
    console.log(`ok ${name}`);
  } catch (err) {
    console.error(`ECHEC ${name}\n${err && err.stack ? err.stack : err}`);
    process.exit(1);
  }
}

await test("401 sans mot de passe ou mot de passe faux, avec popup navigateur", async () => {
  const noAuth = await ask(env(), "chiffre d'affaires par magasin", null);
  assert.equal(noAuth.status, 401);
  assert.equal(noAuth.headers.get("WWW-Authenticate"), 'Basic realm="Catalog AI demo", charset="UTF-8"');
  const wrong = await ask(env(), "chiffre d'affaires par magasin", "mauvais");
  assert.equal(wrong.status, 401);
});

await test("400 question vide, json invalide ou trop longue", async () => {
  assert.equal((await ask(env(), "   ")).status, 400);
  assert.equal((await ask(env(), "x".repeat(501))).status, 400);
  const bad = await onRequestPost({
    request: new Request("https://demo.example/api/ask", {
      method: "POST",
      headers: { Authorization: `Basic ${btoa("demo:mot-de-passe-demo")}` },
      body: "pas du json",
    }),
    env: env(),
  });
  assert.equal(bad.status, 400);
});

await test("200 : reponse, sources, contexte RAG dans le prompt Mistral", async () => {
  const res = await ask(env(), "chiffre d'affaires par magasin francais");
  assert.equal(res.status, 200);
  const payload = await res.json();
  assert.equal(payload.answer, "Reponse de la maquette.");
  assert(payload.sources.some((s) => s.table === "ventes_france_monthly"), JSON.stringify(payload.sources));
  assert.equal(sentToMistral.url, "https://api.mistral.ai/v1/chat/completions");
  assert.equal(sentToMistral.body.model, "mistral-small-latest");
  assert(sentToMistral.body.messages[0].content.includes("ventes_france_monthly"), "le contexte contient la table");
  assert(sentToMistral.body.messages[0].content.includes("net_revenue_amount"), "le contexte contient la colonne");
  assert.equal(typeof payload.tokens_left_today, "number");
});

await test("200 sans correspondance : reponse honnete, aucun appel au modele", async () => {
  sentToMistral = null;
  const res = await ask(env(), "astrologie quantique");
  assert.equal(res.status, 200);
  const payload = await res.json();
  assert.equal(payload.sources.length, 0);
  assert.equal(sentToMistral, null);
});

await test("une question qui cite une colonne la retrouve, malgre le volume des autres", async () => {
  // Regresse deux defauts reels : "est" matchait "test" par hasard, puis les cinq colonnes
  // *_count de kpis_monthly noyaient audiences.orders_12m_count (volume contre precision).
  const res = await ask(env(), "Comment est calculé orders_12m_count ?");
  assert.equal(res.status, 200);
  const payload = await res.json();
  assert.equal(payload.sources[0].table, "audiences", JSON.stringify(payload.sources));
  assert(payload.sources[0].columns.includes("orders_12m_count"));
  const prompt = sentToMistral.body.messages[0].content;
  assert(prompt.includes("orders_12m_count"), "la colonne citee est dans le contexte");
  assert(prompt.includes("365"), "le contexte dit comment elle est calculee (transform)");
  assert(prompt.includes("COUNT(DISTINCT"), "le contexte contient l'expression SQL");
});

await test("429 au-dela de la limite de debit", async () => {
  const e = env({ AI_RATE_LIMIT: "2" });
  assert.equal((await ask(e, "question un")).status, 200);
  assert.equal((await ask(e, "question deux")).status, 200);
  assert.equal((await ask(e, "question trois")).status, 429);
});

await test("429 quand le plafond de tokens du jour est epuise", async () => {
  const e = env({ AI_DAILY_TOKEN_BUDGET: "60" }); // 42 tokens par reponse : la 1re passe, la 2e est coupee
  assert.equal((await ask(e, "chiffre d'affaires par magasin")).status, 200); // left: 18
  assert.equal((await ask(e, "chiffre d'affaires par magasin")).status, 429); // 18 < 50 tokens minimum
});

await test("502 si l'API echoue, 500 si un secret manque", async () => {
  globalThis.fetch = async () => new Response("boom", { status: 500 });
  const failing = await ask(env(), "chiffre d'affaires par magasin");
  assert.equal(failing.status, 502);
  const noSecrets = await ask(env({ MISTRAL_API_KEY: "" }), "chiffre d'affaires par magasin");
  assert.equal(noSecrets.status, 500);
});

await test("select calcule la provenance et les contrats relies, le modele recopie", async () => {
  const out = select(CATALOG, "Comment est calculé orders_12m_count ?");
  assert(out.sources.some((s) => s.table === "audiences"), JSON.stringify(out.sources));
  const path = out.paths.find((p) => p.table === "audiences" && p.column === "orders_12m_count");
  assert(path, JSON.stringify(out.paths));
  assert.deepEqual(path.up, [["raw__orders__shopify", "total_price"]]); // remontee complete, pas 1-2 sauts
  assert.deepEqual(path.down, []);
  const related = out.related.find((r) => r.table === "raw__orders__shopify");
  assert(related, JSON.stringify(out.related));
  assert(related.down.includes("kpis_monthly"));
});

await test("select passe par search.js : synonymes et repli sur les sous-ensembles", async () => {
  // "Quel CA par magasin ?" : CA est un synonyme de chiffre d'affaires (search.js), pas de mot vide.
  const out = select(CATALOG, "Quel CA par magasin ?");
  assert.equal(out.sources[0].table, "ventes_france_monthly", JSON.stringify(out.sources));
  assert(out.sources[0].columns.includes("net_revenue_amount"));
  // Une question longue dont un mot ne matche nulle part ne doit pas echouer : repli par sous-ensemble.
  const plein = select(CATALOG, "c'est quoi le chiffre d'affaires par magasin francais du mois dernier");
  assert(plein.sources.some((s) => s.table === "ventes_france_monthly"), JSON.stringify(plein.sources));
});

await test("la reponse du handler transporte provenance et contrats relies", async () => {
  const res = await ask(env(), "Comment est calculé orders_12m_count ?");
  const payload = await res.json();
  assert(payload.paths.some((p) => p.table === "audiences" && p.column === "orders_12m_count"
    && JSON.stringify(p.up) === JSON.stringify([["raw__orders__shopify", "total_price"]])), JSON.stringify(payload.paths));
  assert(Array.isArray(payload.related));
  const prompt = sentToMistral.body.messages[0].content;
  assert(prompt.includes("lineage"), "le modele recoit les chaines calculees");
  assert(prompt.includes("raw__orders__shopify"), "la chaine amont est dans le contexte du modele");
});

globalThis.fetch = realFetch;
console.log("ask.js : tous les tests passent");
