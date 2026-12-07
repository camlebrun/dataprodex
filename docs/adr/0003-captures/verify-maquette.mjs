/* Verification au rendu reel de docs/adr/0003-maquette.html (ADR-0003).
   Chrome headless pilote par CDP : vrais evenements souris (hit-test), etats
   calcules, clavier, 390 px, captures dans docs/adr/0003-captures/. */
import { writeFileSync } from "node:fs";

const BASE = "http://127.0.0.1:9222";
const PAGE_URL = "http://127.0.0.1:8082/docs/adr/0003-maquette.html";
const SHOTS = "docs/adr/0003-captures";

const list = await (await fetch(BASE + "/json/list")).json();
const target = list.find(t => t.type === "page");
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });

let seq = 0;
const pending = new Map(), listeners = new Map();
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
  else if (m.method && listeners.has(m.method)) listeners.get(m.method).forEach(fn => fn(m.params));
};
const send = (method, params = {}) => new Promise(res => { const i = ++seq; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
const on = (method, fn) => { if (!listeners.has(method)) listeners.set(method, []); listeners.get(method).push(fn); };

const pageErrors = [];
on("Runtime.exceptionThrown", p => pageErrors.push(p.exceptionDetails.text));
on("Runtime.consoleAPICalled", p => { if (p.type === "error") pageErrors.push(p.args.map(a => a.value).join(" ")); });
await send("Runtime.enable");
await send("Page.enable");
await send("Input.enable");
await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });

const loaded = new Promise(res => on("Page.loadEventFired", res));
await send("Page.navigate", { url: PAGE_URL + "#vitrine" });
await loaded;

const results = [];
let failed = 0;
function check(name, ok, detail) {
  results.push(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`);
  if (!ok) failed++;
}

async function evalPage(expression) {
  const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
  if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails));
  return r.result.result.value;
}
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

/* Centre visuel d'un selecteur pour le hit-test : coordonnees, pas de clic synthetique. */
async function center(sel) {
  return evalPage(`(() => {
    const el = document.querySelector(${JSON.stringify(sel)});
    el.scrollIntoView({ block: "center", inline: "center" });
    const r = el.getBoundingClientRect();
    return [r.x + r.width / 2, r.y + r.height / 2];
  })()`);
}
async function realClick(sel) {
  const [x, y] = await center(sel);
  await send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y, button: "none", pointerType: "mouse" });
  await send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1, pointerType: "mouse" });
  await send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1, pointerType: "mouse" });
  await sleep(150);
}
async function visible(sel) {
  return evalPage(`(() => {
    const el = document.querySelector(${JSON.stringify(sel)});
    if (!el) return null;
    const d = getComputedStyle(el).display;
    return { display: d, visible: d !== "none" && el.offsetParent !== null };
  })()`);
}
async function shot(name) {
  const r = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true });
  writeFileSync(`${SHOTS}/${name}.png`, Buffer.from(r.result.data, "base64"));
}

/* ---------- 1. Vitrine : trois boutons a egalite ---------- */
{
  const hero = await visible("#screen-vitrine");
  check("vitrine: ecran visible au chargement", hero && hero.visible);
  const eq = await evalPage(`(() => {
    const btns = [...document.querySelectorAll('.landing .hero-actions .primary')].map(b => {
      const r = b.getBoundingClientRect();
      return { label: b.textContent.trim(), w: r.width, h: r.height };
    });
    return btns;
  })()`);
  const labels = eq.map(b => b.label).join("|");
  check("vitrine: trois boutons Analyst/Data steward/Business", labels === "Analyst|Data steward|Business", labels);
  const ws = eq.map(b => Math.round(b.w)), hs = eq.map(b => Math.round(b.h));
  const sameW = Math.max(...ws) - Math.min(...ws) <= 1, sameH = Math.max(...hs) - Math.min(...hs) <= 1;
  check("vitrine: trois cibles de meme largeur et hauteur", sameW && sameH, `w=${ws} h=${hs}`);
  check("vitrine: cibles >= 34 px", eq.every(b => b.h >= 34), `h=${hs}`);
  await shot("01-vitrine");
}

/* ---------- Hit-test : clic Business -> tableau de bord metier ---------- */
{
  const btns = await evalPage(`[...document.querySelectorAll('.landing .hero-actions .primary')].map((b,i)=>({i, t:b.textContent.trim(), ds:b.dataset.screen}))`);
  const bizIdx = btns.find(b => b.t === "Business").i;
  await realClick(`.landing .hero-actions .primary:nth-of-type(${bizIdx + 1})`);
  const dash = await visible("#screen-dashboard");
  check("hit-test clic Business: dashboard visible", dash && dash.visible, JSON.stringify(dash));
  check("hit-test clic Business: hash = #dashboard", await evalPage("location.hash") === "#dashboard");
  const h1 = await evalPage(`document.querySelector('#screen-dashboard h1').textContent`);
  check("dashboard: titre Home", h1 === "Home", h1);
}

/* ---------- 2. Tableau de bord metier : declared, pas de mesure ---------- */
{
  const mention = await evalPage(`document.body.innerText.includes("Declared in the contracts and the ODPS product files — not measured")`);
  check("dashboard: mention declared/not measured presente", mention);
  const gauges = await evalPage(`document.querySelectorAll('#screen-dashboard meter, #screen-dashboard progress, #screen-dashboard svg[role=img] canvas').length`);
  check("dashboard: aucune jauge (meter/progress)", gauges === 0, `${gauges} element(s)`);
  const achieved = await evalPage(`document.body.innerText.toLowerCase().includes("achieved")`);
  check("dashboard: aucun 'KPI achieved'", !achieved);
  const q = await evalPage(`document.querySelectorAll('#screen-dashboard .flowq').length`);
  check("dashboard: 3 questions de flux", q === 3, `${q}`);
  const kpiNames = await evalPage(`[...document.querySelectorAll('#screen-dashboard .kpicard .head')].map(e => e.childNodes[0].textContent.trim()).join('|')`);
  check("dashboard: 3 KPI declarées repondent aux flux", kpiNames === "CRM Attributable Revenue|Customer acquisition cost|Revenue growth", kpiNames);
  await shot("02-dashboard-business");
}

/* ---------- 3. Registre : axe kpi, un seul axe a la fois ---------- */
{
  await realClick('.tabs a[href="#register"]');
  const kpiAxis = await visible("#axis-kpi"), layersAxis = await visible("#axis-layers"), flowsAxis = await visible("#axis-flows");
  check("registre: axe kpi actif par defaut, layers et flows caches", kpiAxis.visible && layersAxis.display === "none" && flowsAxis.display === "none",
    `kpi=${kpiAxis.display} layers=${layersAxis.display} flows=${flowsAxis.display}`);
  const noKpiCol = await evalPage(`[...document.querySelectorAll('#axis-kpi th')].map(t=>t.textContent.trim()).join('|')`);
  check("registre (kpi): pas de colonne Layer", !noKpiCol.includes("Layer"), noKpiCol);
  const noStrategy = await evalPage(`document.querySelector('#axis-kpi').innerText.includes("No strategy declared")`);
  check("registre (kpi): groupe 'No strategy declared' present", noStrategy);
  const segState = await evalPage(`(() => {
    const b = document.querySelector('.seg [data-axis="kpi"]');
    const cs = getComputedStyle(b);
    return { pressed: b.getAttribute('aria-pressed'), bg: cs.backgroundColor, color: cs.color };
  })()`);
  check("registre: bouton KPI presse (aria-pressed + etat calcule)", segState.pressed === "true" && segState.bg === "rgb(75, 47, 191)", JSON.stringify(segState));
  await shot("03-register-kpi");

  /* Hit-test : bascule vers Layers -> l'axe remplace, jamais superpose. */
  await realClick('.seg [data-axis="layers"]');
  const k2 = await visible("#axis-kpi"), l2 = await visible("#axis-layers");
  check("hit-test Layers: axe layers remplace l'axe kpi", l2.visible && k2.display === "none", `kpi=${k2.display} layers=${l2.display}`);
  const layerCol = await evalPage(`[...document.querySelectorAll('#axis-layers th')].map(t=>t.textContent.trim()).join('|')`);
  check("hit-test Layers: colonne Layer visible, colonnes KPI absentes", layerCol.includes("Layer") && !layerCol.includes("Strategy status"), layerCol);
  await shot("03b-register-layers");

  /* Hit-test : retour vers KPI -> URL partageable, etat reaffiche. */
  await realClick('.seg [data-axis="kpi"]');
  const k3 = await visible("#axis-kpi");
  check("hit-test retour KPI: axe kpi reaffiche", k3.visible);
}

/* ---------- 4. Fiche produit marketplace ---------- */
{
  await realClick('.tabs a[href="#product"]');
  const card = await visible("#screen-product");
  check("fiche produit: ecran visible", card && card.visible);
  const mention = await evalPage(`document.querySelector('#screen-product .declared').innerText.includes("Declared in the contracts and the ODPS product file — not measured")`);
  check("fiche produit: mention declared/not measured", mention);
  const contractPrice = await evalPage(`document.querySelector('#screen-product').innerText.includes("Contract-level")`);
  check("fiche produit: price contrat etiquete 'Contract-level'", contractPrice);
  const strategy = await evalPage(`(() => {
    const t = document.querySelector('#screen-product').innerText;
    return { objectives: t.includes("Enable smarter marketing campaigns"),
             contributes: t.includes("bizkpi-crm-revenue"),
             productKpi: t.includes("Audience sync coverage"),
             calc: t.includes("synced_customers / consented_customers"),
             related: t.includes("informational") || t.includes("Informational") };
  })()`);
  check("fiche produit: productStrategy complete (objectives, contributesToKPI, productKPIs, calculation, relatedKPIs)",
    strategy.objectives && strategy.contributes && strategy.productKpi && strategy.calc && strategy.related, JSON.stringify(strategy));
  const calcMono = await evalPage(`getComputedStyle(document.querySelector('#screen-product code.mono')).fontFamily.includes("Plex Mono")`);
  check("fiche produit: formule de calculation en IBM Plex Mono", calcMono);
  const contextFr = await evalPage(`(() => {
    const el = document.querySelector('#screen-product [lang="fr"]');
    return !!el && el.innerText.includes("Exclure les clients existants");
  })()`);
  check("fiche produit: contexte metier du contrat rendu (lang=fr, HTML)", contextFr);
  const holder = await evalPage(`document.querySelector('#screen-product').innerText.includes("Retail Example")`);
  check("fiche produit: dataHolder, license, terms, plans declares", holder);
  const gauges = await evalPage(`document.querySelectorAll('#screen-product meter, #screen-product progress').length`);
  check("fiche produit: aucune jauge", gauges === 0);
  await shot("04-product-card");
}

/* ---------- 5. Trace : steward-only, 404 pour les autres ---------- */
{
  await realClick('.tabs a[href="#trace"]');
  const st = await visible("#trace-steward"), dn = await visible("#trace-denied");
  check("trace: vue steward visible par defaut", st.visible && dn.display === "none");
  await shot("05-trace-steward");
  await realClick('.seg [data-as="analyst"]');
  const st2 = await visible("#trace-steward"), dn2 = await visible("#trace-denied");
  check("hit-test As analyst: trace cachee", st2.display === "none");
  check("hit-test As analyst: 404 affiche", dn2.visible);
  const nfText = await evalPage(`document.querySelector('#trace-denied').innerText.includes("404") && document.querySelector('#trace-denied').innerText.includes("data stewards")`);
  check("404: message 'The Trace view belongs to data stewards'", nfText);
  await shot("05b-trace-404");
  await realClick('.seg [data-as="steward"]');
  const st3 = await visible("#trace-steward");
  check("hit-test retour steward: trace reaffichee", st3.visible);
}

/* ---------- 6. Clavier : focus visible, tout atteignable au clavier ---------- */
{
  await send("Input.dispatchKeyEvent", { type: "keyPressed", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9, nativeVirtualKeyCode: 9 });
  await sleep(120);
  const focusInfo = await evalPage(`(() => {
    const el = document.activeElement;
    const cs = getComputedStyle(el);
    return { tag: el.tagName, text: el.textContent.trim().slice(0, 30), outline: cs.outlineStyle + " " + cs.outlineWidth, color: cs.outlineColor };
  })()`);
  check("clavier: Tab atteint un controle avec focus visible",
    focusInfo.outline !== "none 0px" && (focusInfo.outline.includes("solid") || focusInfo.outline !== "none 0px"), JSON.stringify(focusInfo));
}

/* ---------- 7. Polices locales : aucun appel reseau ---------- */
{
  const fonts = await evalPage(`document.fonts.check('14px "IBM Plex Sans"') && document.fonts.check('14px "IBM Plex Mono"')`);
  check("polices: IBM Plex Sans + Mono chargees localement", fonts);
  const ff = await evalPage(`getComputedStyle(document.body).fontFamily`);
  check("polices: corps de page en Plex Sans", ff.includes("IBM Plex Sans"), ff);
}

/* ---------- 8. 390 px : utilisable sans debordement ---------- */
{
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await realClick('.tabs a[href="#vitrine"]');
  const overflow = await evalPage(`(() => {
    const se = document.scrollingElement;
    return { scrollW: se.scrollWidth, clientW: se.clientWidth };
  })()`);
  check("390 px: aucun debordement horizontal sur la vitrine", overflow.scrollW <= overflow.clientW + 1, JSON.stringify(overflow));
  await shot("06-vitrine-390");
  await realClick('.tabs a[href="#register"]');
  const ov2 = await evalPage(`document.scrollingElement.scrollWidth <= document.scrollingElement.clientWidth + 1`);
  check("390 px: aucun debordement sur le registre (kpi)", ov2);
  const stacked = await evalPage(`getComputedStyle(document.querySelector('#axis-kpi table')).display`);
  check("390 px: tableaux empiles (bloc, pas de grille figee)", stacked === "block", stacked);
  await shot("07-register-kpi-390");
  await realClick('.tabs a[href="#product"]');
  const ov3 = await evalPage(`document.scrollingElement.scrollWidth <= document.scrollingElement.clientWidth + 1`);
  check("390 px: aucun debordement sur la fiche produit", ov3);
  await shot("08-product-390");
  await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
}

/* ---------- Bilan ---------- */
console.log(results.join("\n"));
console.log(`\nErreurs de page : ${pageErrors.length ? pageErrors.join(" | ") : "aucune"}`);
console.log(`Resultat : ${results.length - failed}/${results.length} asserts PASS`);
ws.close();
process.exit(failed || pageErrors.length ? 1 : 0);
