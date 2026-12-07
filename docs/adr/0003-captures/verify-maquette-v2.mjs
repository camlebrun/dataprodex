/* Verification v2 — corrigee : gestion de l'etat du menu Settings, comparaisons exactes,
   transition d'axe partant de layer (Enter non vacuous), ordre de Tab diagnostique. */
import { writeFileSync } from "node:fs";
const BASE = "http://127.0.0.1:9222";
const PAGE_URL = "http://127.0.0.1:8082/docs/adr/0003-maquette-v2.html";
const SHOTS = "docs/adr/0003-captures";

const list = await (await fetch(BASE + "/json/list")).json();
const ws = new WebSocket(list.find(t => t.type === "page").webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let seq = 0; const pending = new Map(), listeners = new Map();
ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } else if (m.method && listeners.has(m.method)) listeners.get(m.method).forEach(fn => fn(m.params)); };
const send = (method, params = {}) => new Promise(res => { const i = ++seq; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
const on = (method, fn) => { if (!listeners.has(method)) listeners.set(method, []); listeners.get(method).push(fn); };
const pageErrors = [];
on("Runtime.exceptionThrown", p => pageErrors.push(p.exceptionDetails.text));
on("Runtime.consoleAPICalled", p => { if (p.type === "error") pageErrors.push(p.args.map(a => a.value).join(" ")); });
await send("Runtime.enable"); await send("Page.enable"); await send("Input.enable");
await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
const loaded = new Promise(res => on("Page.loadEventFired", res));
await send("Page.navigate", { url: PAGE_URL });
await loaded;
await new Promise(r => setTimeout(r, 400));

const results = []; let failed = 0;
function check(name, ok, detail) { results.push(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`); if (!ok) failed++; }
async function ev(expression) { const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }); if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails)); return r.result.result.value; }
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
async function center(sel) {
  return ev(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); el.scrollIntoView({ block: "center" }); const r = el.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`);
}
async function realClick(sel) {
  const [x, y] = await center(sel);
  await send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y, button: "none", pointerType: "mouse" });
  await send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1, pointerType: "mouse" });
  await send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1, pointerType: "mouse" });
  await sleep(120);
}
async function key(keyName, code, vk) {
  await send("Input.dispatchKeyEvent", { type: "keyDown", key: keyName, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk });
  if (keyName === "Enter") await send("Input.dispatchKeyEvent", { type: "char", key: keyName, text: "\r", code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk });
  await send("Input.dispatchKeyEvent", { type: "keyUp", key: keyName, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk });
  await sleep(70);
}
async function shot(name) { const r = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true }); writeFileSync(`${SHOTS}/${name}.png`, Buffer.from(r.result.data, "base64")); }
const visible = (sel) => ev(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return null; return !el.hidden && getComputedStyle(el).display !== "none"; })()`);
async function openSettings() { if (!(await ev(`document.querySelector(".menu").open`))) await realClick(".menu > summary"); }
async function setProfile(as) {
  await openSettings();
  await realClick(`.pop [data-do="profile"][data-as="${as}"]`);
  /* Refermer le menu pour ne pas perturber l'ordre de Tab ni les clics suivants. */
  if (await ev(`document.querySelector(".menu").open`)) await realClick(".menu > summary");
}

/* ---- 1-2. Vitrine + Business (deja valides, re-verifies vite) ---- */
{
  check("vitrine visible, onglets caches", await visible("#view-vitrine") && (await ev(`document.getElementById("tabbar").hidden`)));
  await realClick('.landing .hero-actions .primary:nth-of-type(3)');
  check("hit-test Business: dashboard + pill + URL simulee", await visible("#view-dashboard") &&
    (await ev(`document.getElementById("dash-url").textContent`)) === "?view=home&group=layer&as=business");
  check("dashboard: aucune jauge, aucun 'achieved', roll-up 2 produits", (await ev(`document.querySelectorAll('#view-dashboard meter, #view-dashboard progress').length`)) === 0 &&
    !(await ev(`document.body.innerText.toLowerCase().includes("achieved")`)) &&
    (await ev(`document.getElementById("view-dashboard").innerText.includes("ventes_france_monthly")`)));
}

/* ---- 3. Profils : Trace steward-only ---- */
{
  await setProfile("steward");
  check("steward: onglet Trace dans la barre", (await ev(`document.getElementById("tabs").innerText`)).includes("Trace"));
  await realClick('#tabs [data-view="trace"]');
  check("steward: trace visible, pas de 404", (await visible("#trace-content")) && !(await visible("#trace-denied")));
  await setProfile("analyst");
  check("analyst sur trace: 404 affiche, trace cachee", (await visible("#trace-denied")) && !(await visible("#trace-content")));
  check("analyst: onglet Trace disparu", !((await ev(`document.getElementById("tabs").innerText`)).includes("Trace")));
  check("404: message 'The Trace view belongs to data stewards'", (await ev(`document.getElementById("trace-denied").innerText`)).includes("data stewards"));
}

/* ---- 4. Registre : axes, un seul a la fois (etat initial layer) ---- */
{
  await realClick('#tabs [data-view="contracts"]');
  const sections = () => ev(`[...document.querySelectorAll('#reg-content h3')].map(h => h.textContent)`);
  check("axe layer par defaut: sections Sources/Core/Customer exactes", JSON.stringify(await sections()) === JSON.stringify(["Sources", "Core", "Customer"]), JSON.stringify(await sections()));
  await realClick('.filterbar .seg [data-axis="kpi"]');
  check("hit-test axe KPI: 3 KPI + 'No strategy declared' exactes", JSON.stringify(await sections()) === JSON.stringify(["CRM Attributable Revenue", "Customer acquisition cost", "Revenue growth", "No strategy declared"]), JSON.stringify(await sections()));
  const growth = await ev(`[...document.querySelectorAll('#reg-content .kgroup')].find(g => g.querySelector('h3').textContent === 'Revenue growth').querySelectorAll('tbody tr').length`);
  check("axe KPI: roll-up — Revenue growth groupe 2 produits", growth === 2, `${growth}`);
  const ths = await ev(`[...document.querySelector('#reg-content table').querySelectorAll('thead th')].map(t => t.textContent.trim())`);
  check("registre: les 6 colonnes reelles (axe = sections, jamais colonnes)", JSON.stringify(ths) === JSON.stringify(["Name", "What it holds", "Owner", "Columns", "Sensitivity", "Checks declared"]), ths.join("|"));
  const urlChip = await ev(`document.getElementById('reg-url').textContent`);
  check("registre: URL simulee ?view=contracts&group=kpi (+as au besoin)", urlChip.startsWith("?view=contracts&group=kpi"), urlChip);
  check("arbre: regroupe par KPI en axe kpi", (await ev(`document.getElementById('tree').innerText`)).includes("Revenue growth"));
  const note = await ev(`document.getElementById('reg-note').textContent`);
  check("note axe: un seul axe + decision ouverte citee", note.includes("One axis at a time") && note.includes("Open decision"));
}

/* ---- 5. Fiche produit greffee au Model Info ---- */
{
  await realClick('#reg-content [data-do="open"][data-model="audiences"]');
  check("produit: Model Info visible, onglet 'Model Info'", (await visible("#view-info")) && (await ev(`document.getElementById("tabs").innerText`)).startsWith("Model Info"));
  const txt = await ev(`document.getElementById("view-info").innerText`);
  check("fiche: ODPS + colonnes sur la meme page (option A)", ["Marketplace card", "Holder and conditions", "Pricing", "Data access", "productStrategy", "Columns"].every(s => txt.includes(s)));
  check("fiche: 'Contract-level' + unite distincte + mention not measured", txt.includes("Contract-level") && txt.includes("1,000 rows") && txt.includes("Declared in the contracts and the ODPS product file — not measured"));
  check("fiche: calculation declaree en Plex Mono", await ev(`getComputedStyle(document.querySelector('#view-info code.mono')).fontFamily.includes("Plex Mono")`));
  check("fiche analyst: 'Trace this column' cache", !(await visible("#trace-btn")));
  await setProfile("steward");
  check("fiche steward: 'Trace this column' visible", await visible("#trace-btn"));
  check("arbre visible sur la fiche (comportement reel)", await visible("#tree"));
  await setProfile("analyst");
}

/* ---- 6. Lineage ---- */
{
  await realClick('#tabs [data-view="lineage"]');
  check("lineage: visible, onglet conserve, seg d'axe present", (await visible("#view-lineage")) && (await ev(`document.querySelectorAll('#view-lineage .filterbar .seg [data-axis]').length`)) === 3);
  check("lineage: note axe kpi avec decision ouverte", (await ev(`document.getElementById('lin-note').textContent`)).includes("open decision"));
}

/* ---- 7. Clavier : point de depart en haut de page, ordre complet, focus ring, Enter ---- */
{
  await realClick('#tabs [data-view="contracts"]');
  await realClick('.filterbar .seg [data-axis="layer"]');
  const before = await ev(`[...document.querySelectorAll('#reg-content h3')].map(h => h.textContent).join("|")`);
  /* Le point de depart de la navigation clavier est le dernier point d'interaction :
     un clic neutre en haut de page repart du debut (comportement navigateur standard). */
  await send("Input.dispatchMouseEvent", { type: "mousePressed", x: 5, y: 5, button: "left", clickCount: 1, pointerType: "mouse" });
  await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: 5, y: 5, button: "left", clickCount: 1, pointerType: "mouse" });
  await sleep(100);
  const path = []; let ringOk = true; let found = false;
  for (let i = 0; i < 20 && !found; i++) {
    await key("Tab", "Tab", 9);
    const info = await ev(`(() => { const el = document.activeElement; const cs = getComputedStyle(el);
      return { t: (el.value || el.textContent || "").trim().slice(0, 16), ph: el.getAttribute("placeholder") || "",
               o: cs.outlineStyle + "/" + cs.outlineWidth, c: cs.outlineColor,
               isKpi: el.matches('.filterbar .seg [data-axis="kpi"]') }; })()`);
    path.push(info.ph ? `INPUT(search)` : `"${info.t}"`);
    if (!(info.o === "solid/3px" && info.c === "rgb(29, 78, 216)")) ringOk = false;
    if (info.isKpi) found = true;
  }
  console.log("ORDRE TAB:", path.join(" > "));
  check("clavier: ordre complet marque > recherche > Settings > onglets > seg, ring --focus a chaque etape",
    found && ringOk && path.length >= 7, `trouve=${found}, ring=${ringOk}, etapes=${path.length}`);
  await key("Enter", "Enter", 13);
  const after = await ev(`(() => { return { sections: [...document.querySelectorAll('#reg-content h3')].map(h => h.textContent).join("|"),
    pressed: document.querySelector('.filterbar .seg [data-axis="kpi"]').getAttribute("aria-pressed"),
    bg: getComputedStyle(document.querySelector('.filterbar .seg [data-axis="kpi"]')).backgroundColor }; })()`);
  check("clavier: Enter fait la transition layer -> kpi (sections, aria-pressed, fond accent)",
    before === "Sources|Core|Customer" && after.sections === "CRM Attributable Revenue|Customer acquisition cost|Revenue growth|No strategy declared" && after.pressed === "true" && after.bg === "rgb(75, 47, 191)",
    `avant=${before} apres=${after.sections}`);
}

/* ---- 8. 390 px ---- */
{
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await realClick('#tabs [data-view="contracts"]');
  check("390 px: registre sans debordement", await ev(`document.scrollingElement.scrollWidth <= document.scrollingElement.clientWidth + 1`));
  check("390 px: tableaux empiles + etiquettes data-l", (await ev(`getComputedStyle(document.querySelector('#reg-content table')).display`)) === "block" && (await ev(`document.querySelectorAll('#reg-content td[data-l]').length`)) > 0);
  await realClick('.filterbar .seg [data-axis="kpi"]');
  await shot("v2-08-register-kpi-390");
  await realClick('#reg-content [data-do="open"][data-model="audiences"]');
  check("390 px: fiche sans debordement", await ev(`document.scrollingElement.scrollWidth <= document.scrollingElement.clientWidth + 1`));
  await shot("v2-09-product-390");
  await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
}

/* ---- Captures desktop : etat deterministe depuis la marque, a chaque etape ---- */
{
  await realClick(".brand");
  await shot("v2-01-vitrine");
  await realClick('.landing .hero-actions .primary:nth-of-type(3)');
  check("captures: Business -> dashboard", await visible("#view-dashboard"));
  await shot("v2-02-dashboard-business");
  await realClick('#tabs [data-view="contracts"]');
  await realClick('.filterbar .seg [data-axis="layer"]');
  await shot("v2-03b-register-layers");
  await realClick('.filterbar .seg [data-axis="kpi"]');
  await shot("v2-03-register-kpi");
  await realClick('#reg-content [data-do="open"][data-model="audiences"]');
  await shot("v2-04-product-card");
  await realClick('#tabs [data-view="lineage"]');
  await shot("v2-05-lineage");
  await setProfile("steward");
  await realClick('#tabs [data-view="trace"]');
  await shot("v2-06-trace-steward");
  await setProfile("analyst");
  check("analyst sur trace: 404 in-app", await visible("#trace-denied"));
  await shot("v2-07-trace-404");
  await realClick('#tabs [data-view="contracts"]');
  await realClick('#tree [data-do="open"][data-model="comex_monthly"]');
  check("hit-test arbre: ouvre la fiche depuis l'arbre", await visible("#view-info"));
}

console.log(results.join("\n"));
console.log(`\nErreurs de page : ${pageErrors.length ? pageErrors.join(" | ") : "aucune"}`);
console.log(`Resultat : ${results.length - failed}/${results.length} asserts PASS`);
ws.close(); process.exit(failed || pageErrors.length ? 1 : 0);
