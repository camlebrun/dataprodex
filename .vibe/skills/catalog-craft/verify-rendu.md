# Vérifier un changement visuel au rendu réel

Le catalogue est un site statique : on le sert localement, on le pilote dans un Chrome
headless via CDP, et on n'accepte un changement visuel que vu par de vrais événements
souris (hit-test). Des `dispatchEvent(new MouseEvent(...))` synthétiques ne re-déclenchent
pas les survols après un re-rendu : ils prouvent moins.

## 1. Servir le build

```bash
make catalog
.venv/bin/python -m http.server 8081 --directory dist/catalog-v2 --bind 127.0.0.1
```

Pour un one-shot, tout lancer dans le même appel shell (un processus détaché ne survit
pas à l'appel) :

```bash
nohup .venv/bin/python -m http.server 8081 --directory dist/catalog-v2 --bind 127.0.0.1 >/tmp/serve.log 2>&1 & SRV=$!
nohup "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" \
  --headless=new --remote-debugging-port=9222 --user-data-dir=/tmp/chrome-test about:blank \
  >/tmp/chrome.log 2>&1 & CHR=$!
sleep 2
node /tmp/mon-test.mjs; RC=$?; kill $CHR $SRV 2>/dev/null; exit $RC
```

## 2. Script CDP type (Node ≥ 22, WebSocket natif, zéro dépendance)

Squelette éprouvé — `/json/new` est capricieux, on navigue la cible existante et on
attend `Page.loadEventFired` :

```js
const BASE = "http://127.0.0.1:9222";
const PAGE_URL = "http://127.0.0.1:8081/index.html?view=lineage";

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
await send("Emulation.setDeviceMetricsOverride", { width: 1600, height: 1000, deviceScaleFactor: 1, mobile: false });

const loaded = new Promise(res => on("Page.loadEventFired", res));
await send("Page.navigate", { url: PAGE_URL });
await loaded;

async function evalPage(expression) {
  const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
  if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails));
  return r.result.result.value;
}
const mouse = (type, x, y) => send("Input.dispatchMouseEvent", { type, x, y, button: "none", pointerType: "mouse" });
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

/* Coordonnees visuelles d'un element, scroll recentre (hit-test = coordonnees, pas de selecteur). */
const center = (sel) => evalPage(`(() => {
  const el = document.querySelector(${JSON.stringify(sel)});
  el.scrollIntoView({ block: "center", inline: "center" });
  const r = el.getBoundingClientRect();
  return [r.x + r.width / 2, r.y + r.height / 2];
})()`);

/* ... scenarios : mouse("mouseMoved", x, y), assertions via evalPage ... */
console.log("Erreurs de page :", pageErrors.length ? pageErrors : "aucune");
ws.close(); process.exit(0);
```

## 3. Ce qu'on assert

- Des **états calculés**, pas des classes seules : `getComputedStyle(p).opacity`,
  `backgroundColor` d'une ligne surlignée, `aria-expanded` d'un dépliage.
- Les **deux directions** : survol qui pose l'état, éloignement qui le retire ;
  retour sur place qui ne re-rend plus (garde anti-oscillation).
- Les **deux profils** (`?as=steward`) et le petit écran
  (`Emulation.setDeviceMetricsOverride` ≤ 900 px de large).
- `pageErrors` vide à la fin — une erreur console invalide la passe.

## 4. Limites connues

- `browser.open`/`browser.read` peuvent être indisponibles : CDP headless est la voie
  de repli normale, pas un bricolage.
- Le serveur HTTP et Chrome meurent avec l'appel shell qui les a lancés : tout faire
  dans le même appel, ou passer par `tools.process.start`.
- Vérifier aussi `make catalog-open` à la main pour l'impression d'ensemble — les
  assertions CDP ne voient pas l'esthétique globale, seulement les états.
