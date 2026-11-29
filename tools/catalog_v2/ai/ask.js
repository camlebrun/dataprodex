// Pages Function : POST /api/ask — la vue IA du catalogue, pour la demo.
//
// Vue d'ensemble (voir README, section Catalogue v2) : le site est statique et autonome ; cette
// fonction facultative est le seul morceau serveur, deploye avec la demo. Trois verrous :
//   1. un mot de passe : authentification Basic, la popup native du navigateur le demande une
//      fois puis le retient (rien a taper dans la page) ;
//   2. une limite de debit par IP ;
//   3. un plafond de tokens par jour.
// La cle Mistral ne quitte jamais cette fonction. Cote compte Mistral : une cle dediee a la demo,
// a budget faible, revocable.
//
// Secrets Cloudflare (jamais dans le depot) :
//   wrangler pages secret put MISTRAL_API_KEY
//   wrangler pages secret put AI_DEMO_PASSWORD
// Reglages facultatifs : AI_RATE_LIMIT (appels/min/IP, 12), AI_DAILY_TOKEN_BUDGET (50000),
// AI_MAX_TOKENS (400), AI_MODEL ("mistral-small-latest").
//
// Limites assumees : debit et plafond sont en memoire, donc par isolate Cloudflare — meilleur
// effort, suffisant pour une demo mono-utilisatrice ; la garantie forte reste la cle a budget
// limite cote Mistral.

import S from "../search.js";

const MAX_QUESTION = 500;
const MIN_ANSWER_TOKENS = 50;
const MAX_TABLES = 3;
const MAX_COLUMNS = 8;
const MAX_PATHS = 3;
const MAX_WALK = 16; // gardien : une remontee complete fait au plus 9 ancetres aujourd'hui

const hits = new Map(); // ip -> horodatages de la derniere minute
let budget = null; // { day, left } — tokens restants pour le jour en cours

export function _resetForTests() {
  hits.clear();
  budget = null;
}

// Petits mots qui ne font que du bruit : "est" matche "test" par hasard et fait perdre les
// bonnes tables (constat reel : "orders_12m_count" introuvable face a des colonnes bruitees).
const STOPWORDS = new Set([
  "comment", "est", "quel", "quelle", "quels", "quelles", "quoi", "ou", "dans", "pour", "avec",
  "sur", "par", "pas", "plus", "tout", "tous", "cette", "ce", "cet", "cette", "le", "la", "les",
  "un", "une", "des", "sous", "suis", "je", "tu", "il", "elle", "nous", "vous", "ils", "elles",
  "the", "what", "how", "which", "where", "is", "are", "and", "for", "in", "of", "to", "a",
  "combien", "cherche", "trouve", "trouver", "montre", "donne", "utilise", "qui", "quand",
  "donnees", "data", "sont", "etes", "ete", "sera", "peut", "doit", "fait",
]);

function deaccent(s) {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

function words(s) {
  return deaccent(String(s).toLowerCase()).split(/[^a-z0-9]+/).filter((t) => t.length >= 3 && !STOPWORDS.has(t));
}

/* Termes pour search.js : a partir de 2 lettres ("ca" doit atteindre le moteur de synonymes,
   qui gere les mots courts en mot entier) et hors mots vides. */
function searchWords(s) {
  return deaccent(String(s).toLowerCase()).split(/[^a-z0-9]+/).filter((t) => t.length >= 2 && !STOPWORDS.has(t));
}

function safeEqual(a, b) {
  const A = new TextEncoder().encode(String(a));
  const B = new TextEncoder().encode(String(b));
  if (A.length !== B.length) return false;
  let diff = 0;
  for (let i = 0; i < A.length; i++) diff |= A[i] ^ B[i];
  return diff === 0;
}

function fail(status, error) {
  return Response.json({ error }, { status });
}

// Le refus porte l'en-tete WWW-Authenticate : c'est lui qui fait ouvrir la popup native du
// navigateur, qui rejoue ensuite la requete avec Authorization: Basic <base64(user:pass)>.
function unauthorized() {
  return Response.json({ error: "unauthorized" }, {
    status: 401,
    headers: { "WWW-Authenticate": 'Basic realm="Catalog AI demo", charset="UTF-8"' },
  });
}

function squished(s) {
  return deaccent(String(s)).toLowerCase().replace(/[^a-z0-9]+/g, "");
}

// Retrieval de la vue IA, construit sur la recherche du catalogue (search.js) :
//   - la question est filtree de ses mots vides, puis passee a search.js (slots, synonymes,
//     tolerance aux fautes) ; si l'intersection "tous les mots" est vide, on retente en retirant
//     un mot, puis mot par mot du plus long au plus court — une phrase complete ne doit jamais
//     echouer parce qu'un verbe ne matche nulle part ;
//   - une question qui CITE une colonne ou une table la retrouve (bonus massif) ;
//   - les colonnes affichees de chaque table retenue sont celles que la question touche ;
//   - la provenance (remontee et descente completes, arbre de lineage) et les contrats relies
//     sont CALCULES ici : le modele les recopie, il ne les invente pas.
export function select(catalog, question) {
  const terms = words(question);
  const searchTerms = searchWords(question);
  const qs = squished(question);
  const found = new Map(); // "kind|table|name" -> { kind, table, name, score }
  const collect = (text, weight) => {
    let res = null;
    try { res = S.query(catalog, text); } catch { res = null; }
    if (!res || !res.total) return false;
    res.items.forEach((item, i) => {
      (item.kind === "group" ? item.members : [item]).forEach((e) => {
        const key = e.kind + "|" + e.table + "|" + e.name;
        const prev = found.get(key) || { kind: e.kind, table: e.table, name: e.name, score: 0 };
        prev.score += weight * (1 / (1 + i)) * (e.kind === "contract" ? 2 : 1);
        found.set(key, prev);
      });
    });
    return true;
  };
  const full = searchTerms.join(" ");
  if (!collect(full, 3)) {
    const subsets = searchTerms.map((_, i) => searchTerms.filter((_, j) => j !== i).join(" "));
    if (!subsets.some((s) => collect(s, 2))) {
      [...searchTerms].sort((a, b) => b.length - a.length).forEach((t) => collect(t, 1));
    }
  }

  const tableScore = new Map();
  for (const f of found.values()) tableScore.set(f.table, (tableScore.get(f.table) || 0) + f.score);
  const citedColumns = [];
  for (const id of Object.keys(catalog.tables)) {
    if (qs.includes(squished(id))) tableScore.set(id, (tableScore.get(id) || 0) + 10);
    for (const c of catalog.tables[id].cols || []) {
      if (qs.includes(squished(c.n))) {
        tableScore.set(id, (tableScore.get(id) || 0) + 10);
        citedColumns.push([id, c.n]);
      }
    }
  }
  const best = [...tableScore.entries()]
    .filter(([, s]) => s > 0)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, MAX_TABLES)
    .map(([id]) => id);

  // Colonnes retenues par table : celles que la question touche (nom > description, citation en
  // plus). Les synonymes declenches etendent le remplissage ("CA" touche les colonnes chiffre
  // d'affaires, meme si le mot "ca" ne matche aucune description).
  const extraTerms = new Set();
  for (const group of catalog.synonyms || []) {
    const phrases = group.map((phrase) => deaccent(String(phrase).toLowerCase()).split(/[^a-z0-9]+/).filter(Boolean));
    if (!phrases.some((phrase) => phrase.length && phrase.every((w) => searchTerms.includes(w)))) continue;
    phrases.flat().forEach((w) => { if (w.length >= 3) extraTerms.add(w); });
  }
  const columnTerms = [...terms, ...extraTerms];
  const topColumns = (table) => (table.cols || [])
    .map((c) => {
      const name = deaccent(c.n).toLowerCase();
      const desc = deaccent(`${c.d || ""} ${c.td || ""}`).toLowerCase();
      let score = 0;
      for (const t of columnTerms) {
        if (name.includes(t)) score += 3;
        else if (desc.includes(t)) score += 1;
      }
      if (qs.includes(squished(c.n))) score += 5;
      return { c, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || a.c.n.localeCompare(b.c.n))
    .slice(0, MAX_COLUMNS)
    .map((x) => x.c);
  const columnsByTable = new Map(best.map((id) => [id, topColumns(catalog.tables[id])]));

  // Provenance calculee : remontee et descente completes des colonnes citees (ou, a defaut,
  // de la meilleure colonne de la meilleure table).
  const focus = citedColumns.length
    ? citedColumns.slice(0, MAX_PATHS)
    : best.length && columnsByTable.get(best[0]).length
      ? [[best[0], columnsByTable.get(best[0])[0].n]]
      : [];
  const { up, down } = columnEdges(catalog);
  const paths = focus.map(([t, c]) => ({ table: t, column: c, up: walkFrom([t, c], up), down: walkFrom([t, c], down) }));

  // Contrats directement relies a chaque table retenue (aretes de contrat a contrat).
  const related = best.map((id) => {
    const r = { table: id, up: [], down: [] };
    for (const [s, sc, t, tc] of catalog.edges || []) {
      if (sc || tc) continue;
      if (t === id && !r.up.includes(s)) r.up.push(s);
      if (s === id && !r.down.includes(t)) r.down.push(t);
    }
    r.up.sort();
    r.down.sort();
    return r;
  });

  const context = best.map((id) => {
    const table = catalog.tables[id];
    return {
      table: id,
      fqn: table.fqn,
      purpose: (table.parts || {}).purpose,
      grain: table.grain,
      columns: columnsByTable.get(id).map((c) => ({
        name: c.n,
        description: c.d,
        classification: c.c,
        markings: c.marks,
        transform: c.td,
        expression: c.e,
      })),
    };
  });
  return { context, sources: best.map((id) => ({ table: id, columns: columnsByTable.get(id).map((c) => c.n) })), paths, related };
}

/* Arete de colonne a colonne : clef "table|colonne" -> parents (ou enfants). */
function columnEdges(catalog) {
  const up = new Map(), down = new Map();
  for (const [s, sc, t, tc] of catalog.edges || []) {
    if (!sc || !tc) continue;
    const k = t + "|" + tc, k2 = s + "|" + sc;
    if (!up.has(k)) up.set(k, []);
    up.get(k).push([s, sc]);
    if (!down.has(k2)) down.set(k2, []);
    down.get(k2).push([t, tc]);
  }
  return { up, down };
}

/* Parcours complet depuis une colonne, par vagues, deduplique et borne (le garde-fou ne limite
   pas la profondeur : la remontee va jusqu'a la source, 3 sauts aujourd'hui). */
function walkFrom(start, map) {
  const seen = new Set([start[0] + "|" + start[1]]);
  const frontier = [start];
  const acc = [];
  while (frontier.length && acc.length < MAX_WALK) {
    const next = [];
    for (const node of frontier) {
      for (const p of map.get(node[0] + "|" + node[1]) || []) {
        const key = p[0] + "|" + p[1];
        if (seen.has(key)) continue;
        seen.add(key);
        acc.push(p);
        next.push(p);
      }
    }
    frontier.length = 0;
    frontier.push(...next);
  }
  acc.sort((a, b) => a[0].localeCompare(b[0]) || a[1].localeCompare(b[1]));
  return acc;
}

export async function onRequestPost({ request, env }) {
  const key = env.MISTRAL_API_KEY;
  const password = env.AI_DEMO_PASSWORD;
  if (!key || !password) return fail(500, "missing secrets (MISTRAL_API_KEY, AI_DEMO_PASSWORD)");

  const auth = request.headers.get("authorization") || "";
  if (!auth.startsWith("Basic ")) return unauthorized();
  let sent = "";
  try {
    sent = atob(auth.slice(6));
  } catch {
    return unauthorized();
  }
  const colon = sent.indexOf(":"); // le nom d'utilisateur est libre, seul le mot de passe compte
  if (colon === -1 || !safeEqual(sent.slice(colon + 1), password)) return unauthorized();

  let question;
  try {
    question = (await request.json()).question;
  } catch {
    return fail(400, "invalid json body");
  }
  if (typeof question !== "string" || !question.trim()) return fail(400, "empty question");
  if (question.length > MAX_QUESTION) return fail(400, `question too long (max ${MAX_QUESTION})`);

  const ip = request.headers.get("cf-connecting-ip") || "unknown";
  const limit = Number(env.AI_RATE_LIMIT || 12);
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((t) => now - t < 60_000);
  if (recent.length >= limit) return fail(429, "rate limit, retry in a minute");
  recent.push(now);
  hits.set(ip, recent);

  const day = new Date().toISOString().slice(0, 10);
  if (!budget || budget.day !== day) budget = { day, left: Number(env.AI_DAILY_TOKEN_BUDGET || 50_000) };
  const maxTokens = Math.min(Number(env.AI_MAX_TOKENS || 400), budget.left);
  if (maxTokens < MIN_ANSWER_TOKENS) return fail(429, "daily token budget reached");

  let catalog;
  try {
    const asset = await env.ASSETS.fetch(new URL("/catalog.json", request.url));
    catalog = await asset.json();
  } catch {
    return fail(500, "catalog.json unreadable");
  }
  const { context, sources, paths, related } = select(catalog, question);
  if (sources.length === 0) {
    return Response.json({ answer: "No table in this catalog matches the question.", sources: [], paths: [], related: [], tokens_left_today: budget.left });
  }

  const system =
    "You answer questions about the data catalog of a fictitious retail organisation (demo data, not real). " +
    "Use ONLY the JSON context provided. Answer briefly, in the language of the question. " +
    "For each column the context gives its description and, when available, how it is computed " +
    "('transform' in plain words, 'expression' in SQL) : use them to answer \"how is it calculated\" questions. " +
    "Name the tables you rely on (their 'table' field). Say clearly what the context does not contain. " +
    "The catalog informs, it does not grant any access. " +
    "Format: short paragraphs, '- ' bullet lists, `backticks` for identifiers, one ```sql fenced block for SQL. " +
    "No markdown headings, no tables, no bold labels on their own line. " +
    "The context also carries 'related' (contracts directly feeding or reading each table) and " +
    "'lineage' (complete chains of ancestors and descendants of some columns, as [table, column] pairs, computed by the catalog) : " +
    "use them verbatim for \"where does it come from\" and \"who uses it\" questions, never invent a table or column outside the context.";
  const response = await fetch("https://api.mistral.ai/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: env.AI_MODEL || "mistral-small-latest",
      messages: [
        { role: "system", content: `${system}\n${JSON.stringify({ tables: context, related, lineage: paths })}` },
        { role: "user", content: question },
      ],
      max_tokens: maxTokens,
      temperature: 0.2,
    }),
  });
  if (!response.ok) return fail(502, `model call failed (${response.status})`);
  const payload = await response.json();
  budget.left = Math.max(0, budget.left - ((payload.usage || {}).total_tokens || 0));
  return Response.json({
    answer: ((payload.choices || [])[0] || {}).message?.content || "",
    sources,
    paths,
    related,
    tokens_left_today: budget.left,
  });
}
