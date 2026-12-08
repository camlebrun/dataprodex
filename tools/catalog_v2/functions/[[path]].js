// Garde-fou SaaS : 404 (page 404.html stylisee) pour toute vue inconnue (ex. ?view=doc,
// supprimé) et tout chemin qui n'est pas un asset statique connu. Les routes /api/* passent.
// L'app est mono-page : toutes les vues passent par "/" + query string.
// La vue Trace est l'outil du steward : sans as=steward (profil analyste par défaut),
// elle sert le même 404. Le front ajoute as=steward aux URL de Trace pour les stewards.
const ASSETS = new Set(["/", "/index.html", "/brand", "/brand.html", "/app.css", "/app.js", "/catalog.js", "/catalog.json", "/favicon.svg", "/logic.js", "/search.js"]);
const VIEWS = new Set(["info", "lineage", "trace", "ai", "search", "contracts", "metrics"]);

async function notFound(context) {
  try {
    const asset = await context.env.ASSETS.fetch(new URL("/404.html", context.request.url));
    if (asset.ok) {
      return new Response(asset.body, { status: 404, headers: { "content-type": "text/html; charset=utf-8" } });
    }
  } catch (e) { /* repli texte si l'asset est indisponible */ }
  return new Response("404 Not Found\n", { status: 404, headers: { "content-type": "text/plain; charset=utf-8" } });
}

export async function onRequest(context) {
  const url = new URL(context.request.url);
  if (url.pathname.startsWith("/api/")) return context.next();
  if (!ASSETS.has(url.pathname)) return notFound(context);
  const view = url.searchParams.get("view");
  if (view !== null && !VIEWS.has(view)) return notFound(context);
  /* Trace réservée au steward : le profil par défaut (analyste) et ?as=analyst ont le 404. */
  if (view === "trace" && url.searchParams.get("as") !== "steward") return notFound(context);
  return context.next();
}
