/* Rendu du catalogue v2. Les donnees viennent de window.CATALOG (genere), la logique de logic.js et search.js.
   Tout texte issu des contrats passe par esc() ; seuls data.business et context[].html sont du HTML,
   produit et echappe par build_catalog_v2.markdown. */
(function () {
  "use strict";
  var data = window.CATALOG;
  var L = window.CatalogLogic;
  var S = window.CatalogSearch;
  var PAGE = 50;
  var TYPES = [["all", "All"], ["contracts", "Contracts"], ["columns", "Columns"]];
  var SENSITIVITY = [["C1", "C1"], ["C2", "C2"], ["C3", "C3"], ["pii", "Direct PII"], ["pseudonymized", "Pseudonymised"], ["pii_potential", "Potential PII"]]
    .concat(data.markings.map(function (m) { return [m.tag, m.short]; }));
  var ids = Object.keys(data.tables).sort();
  var LOGIC_TEXT = { map: "copied", transform: "computed", create: "created here" };

  function stored(key, fallback) {
    try { var v = localStorage.getItem("catalog-v2-" + key); return v === null ? fallback : JSON.parse(v); } catch (e) { return fallback; }
  }
  function store(key, value) {
    try { localStorage.setItem("catalog-v2-" + key, JSON.stringify(value)); } catch (e) { /* navigation privee */ }
  }

  var state = L.parseUrl(data, location.search);
  /* Defauts des reglages Settings : dataprodex.config.yaml (payload config), puis localStorage. */
  var cfg = (data.config && data.config.settings && data.config.settings.default) || {};
  if (data.config && data.config.brand && data.config.brand.accent) {
    document.documentElement.style.setProperty("--accent", data.config.brand.accent);
  }
  var ui = {
    filter: "", limit: PAGE, groups: {}, palette: null, choice: 0, moved: false, side: null, open: {}, rows: {}, ask: "",
    answer: null, sources: null, asking: false, aiError: null,
    focus: true, zoom: 0, expanded: {},
    ai: stored("ai", !!cfg.ai), classFilter: stored("classFilter", cfg.classFilter !== false), sql: stored("sql", !!cfg.sql),
    treeRaw: stored("treeRaw", cfg.treeRaw !== false), groupDefault: stored("group", cfg.group || "layer"),
    profile: L.resolveProfile(data, location.search, stored("profile", null))
  };
  /* ?show= d'un lien vers le registre ou le lineage. */
  if (ui.classFilter) ui.filter = state.show || "";
  /* Un lien ?as= impose son profil a l'arrivee : ce choix devient aussi le choix memoire. */
  if (new URLSearchParams(location.search).get("as") === ui.profile) store("profile", ui.profile);
  /* Groupement par defaut : ?group= de l'URL l'emporte, sinon le reglage Settings (memoire). */
  state.group = L.resolveGroup(location.search, ui.groupDefault);

  function $(id) { return document.getElementById(id); }
  function narrow() { return window.matchMedia("(max-width:900px)").matches; }
  /* Sous-corpus (make corpus FLOW=... ou CONTRACT=...) : dire ce qui manque, et retirer le contexte metier absent. */
  if (data.corpus) {
    $("corpus").textContent = "Subset: " + (data.corpus.contract || data.corpus.flow) + ", " + data.corpus.included + " of " + data.corpus.total +
      " contracts. Consumers outside this subset are not shown.";
    $("corpus").hidden = false;
    document.querySelector('header [data-do="business"]').hidden = true;
  }
  function esc(value) {
    return String(value === undefined || value === null ? "" : value)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function attr(name, value) { return value === undefined || value === null ? "" : " data-" + name + '="' + esc(value) + '"'; }
  function button(cls, action, label, extra) { return '<button type="button" class="' + cls + '" data-do="' + action + '"' + (extra || "") + ">" + label + "</button>"; }
  function level(c) { return c ? '<span class="level ' + esc(c) + '">' + esc(c) + "</span>" : '<span class="mute">Unclassified</span>'; }
  function pii(list) {
    return (list || []).map(function (p) { return p === "pii" ? "direct PII" : p === "pii_potential" ? "potential PII" : "pseudonymised"; }).join(", ");
  }
  function plural(n, word) { return n + " " + word + (n === 1 ? "" : "s"); }
  function short(tag) { return data.markings.filter(function (m) { return m.tag === tag; }).map(function (m) { return m.short; })[0] || tag; }
  function marks(list) { return (list || []).map(function (m) { return '<span class="mark restricted">' + esc(short(m)) + "</span>"; }).join(""); }
  function missing(list) { return (list || []).map(function (m) { return '<span class="mark bad">Missing marking: ' + esc(short(m)) + "</span>"; }).join(""); }
  function tableMarks(id) {
    return data.markings.map(function (m) { return m.tag; }).filter(function (tag) { return data.tables[id].cols.some(function (c) { return L.columnMatches(c, tag); }); });
  }
  /* Identifiant(s) complet(s) projet.dataset.table ; un contrat a plusieurs tables en a plusieurs. */
  function tableIds(id) {
    var t = data.tables[id];
    return t.queries.length ? t.queries.map(function (q) { return q.fqn; }) : t.fqn ? [t.fqn] : [];
  }
  var demo = !!(data.config && data.config.demo);
  function demoNote() { return demo ? " (intentional, for the demo)" : ""; }
  function icon(path) { return '<svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><path d="' + path + '"/></svg>'; }
  var ICONS = { down: "M4 6l4 4 4-4", close: "M4 4l8 8M12 4l-8 8", plus: "M8 3v10M3 8h10", minus: "M3 8h10", reset: "M3 8a5 5 0 1 0 1.6-3.7M3 2.5v3h3" };
  function dataOptions() {
    return [["", "All data"], ["personal", "Personal data"], ["potential", "Potential PII"], ["c3", "Classified (C3 and above)"], ["tbd", "Classification TBD"]]
      .concat(data.markings.map(function (m) { return [m.tag, m.label]; }));
  }
  function dataLabel(value) { return dataOptions().filter(function (o) { return o[0] === value; }).map(function (o) { return o[1]; })[0] || value; }
  /* Menu deroulant d'un filtre : <details>, son etat d'ouverture survit au re-rendu (ui.open). */
  function menu(key, label, value, active, body) {
    return '<details class="menu"' + attr("key", "menu-" + key) + (ui.open["menu-" + key] ? " open" : "") + '><summary id="menu-' + key + '"' + (active ? ' class="active"' : "") + "><span>" +
      label + ": <strong>" + esc(value) + "</strong></span>" + icon(ICONS.down) + '</summary><div class="pop">' + body + "</div></details>";
  }
  function choice(type, name, id, value, checked, label, count, extra) {
    return '<label><input type="' + type + '" name="' + name + '" id="' + esc(id) + '" value="' + esc(value) + '"' + (checked ? " checked" : "") + (extra || "") + "> <span>" +
      esc(label) + "</span><span>" + count + "</span></label>";
  }
  function sourceMenu() {
    var sources = L.sourcesOf(data);
    if (!sources.length) return "";
    var chosen = state.source || [];
    var value = !chosen.length ? "All" : chosen.length === 1 ? chosen[0] : chosen.length + " selected";
    return menu("source", "Source", value, chosen.length > 0, '<fieldset><legend class="sr-only">Source systems</legend>' + sources.map(function (x) {
      return choice("checkbox", "source", "f-source-" + x, x, chosen.indexOf(x) >= 0, x, plural(L.fromSources(data, [x]).size, "contract"), attr("facet", "source"));
    }).join("") + "</fieldset><p>Includes everything derived from the source.</p>");
  }
  function dataMenu() {
    if (!ui.classFilter) return "";
    return menu("show", "Data", ui.filter ? dataLabel(ui.filter) : "All", !!ui.filter, '<fieldset><legend class="sr-only">Kind of data</legend>' + dataOptions().map(function (o) {
      return choice("radio", "show", "show-" + (o[0] || "all"), o[0], ui.filter === o[0], o[1], plural(ids.filter(function (id) { return L.matches(data, id, o[0]); }).length, "contract"));
    }).join("") + "</fieldset>");
  }
  /* Filtres actifs, un par pastille supprimable. */
  function chips() {
    var list = (state.source || []).map(function (x) { return ["unsource", x, "Source: " + x]; });
    if (ui.filter) list.push(["unshow", ui.filter, "Data: " + dataLabel(ui.filter)]);
    if (!list.length) return "";
    return '<div class="chips"><span class="mute">Filtered by</span>' + list.map(function (c) {
      return button("chip", c[0], "<span>" + esc(c[2]) + "</span>" + icon(ICONS.close), attr("value", c[1]) + ' aria-label="Remove filter ' + esc(c[2]) + '"');
    }).join("") + button("link", "clear", "Clear all") + "</div>";
  }
  /* Une seule barre pour le registre et le lineage : filtres a droite. */
  function filterBar(view, count) {
    return '<div class="filterbar">' + (view ? '<div class="viewctl">' + view + '</div>' : '') + '<div class="filtermenus">' + sourceMenu() + dataMenu() +
      '<span class="count" id="count">' + esc(count) + "</span></div></div>" + chips();
  }
  /* TBD n'est pas un niveau : jamais le plus haut d'un contrat, ni un ecart de classification. */
  function maxLevel(id) { return data.tables[id].cols.map(function (c) { return c.c || ""; }).filter(function (v) { return v && v !== "TBD"; }).sort().pop(); }
  function flagged(id) { return data.tables[id].cols.filter(function (c) { return c.below; }); }
  function shown() {
    var from = state.source && state.source.length ? L.fromSources(data, state.source) : null;
    return ids.filter(function (id) { return L.matches(data, id, ui.filter) && (!from || from.has(id)); });
  }
  function inLayer(list, layer) { return list.filter(function (id) { return L.layerOf(data, id) === layer; }); }
  function panel(key, title, hint, body, openByDefault) {
    var open = ui.open[key] === undefined ? openByDefault : ui.open[key];
    return '<details class="panel"' + attr("key", key) + (open ? " open" : "") + "><summary><span>" + title + "</span><span>" + (hint || "") + "</span></summary>" + body + "</details>";
  }
  function pairs(list) {
    return "<dl>" + list.filter(function (p) { return p[1]; }).map(function (p) { return "<dt>" + esc(p[0]) + "</dt><dd>" + esc(p[1]) + "</dd>"; }).join("") + "</dl>";
  }
  /* Table plus large que l'ecran : conteneur focusable, pour la faire defiler au clavier. */
  function scroller(label, body) {
    return '<div class="scroll-x" role="region" tabindex="0" aria-label="' + esc(label) + '">' + body + "</div>";
  }

  function go(patch, replace) {
    var next = { model: state.model, column: state.column, view: state.view, group: state.group || "layer", source: state.source || [] };
    if (state.view === "search") ["q", "type", "layer", "team", "sens", "source"].forEach(function (k) { next[k] = state[k]; });
    Object.keys(patch).forEach(function (k) { next[k] = patch[k]; });
    next.show = patch.show !== undefined ? patch.show : ui.filter;
    ui.filter = next.show;
    if (next.view !== state.view || next.model !== state.model) closeMenus();
    if (next.view === "contracts" && next.layer === undefined) next.layer = (state.view === "contracts" && state.layer) || [];
    if (next.view === "contracts" && next.source === undefined) next.source = (state.view === "contracts" && state.source) || [];
    if (next.model !== state.model) { ui.expanded = {}; ui.zoom = 0; ui.focus = true; }
    state = next;
    try { history[replace ? "replaceState" : "pushState"](null, "", L.toUrl(data, state, ui.profile)); } catch (e) { /* file:// */ }
    render();
    if (!replace) $("main").scrollTop = 0;
  }

  /* ---------- Registre ---------- */
  /* Alerte de classification interdite, reutilisee par l'accueil analyste ; repliee par defaut. */
  function alertHtml(key) {
    var bad = ids.filter(function (id) { return flagged(id).length; });
    var total = bad.reduce(function (n, id) { return n + flagged(id).length; }, 0);
    if (!total) return "";
    return '<details class="alert"' + attr("key", key) + (ui.open[key] ? " open" : "") + "><summary>Forbidden classification: " +
      plural(total, "column") + " in " + plural(bad.length, "contract") + demoNote() + "</summary><ul>" + bad.map(function (id) {
        return "<li>" + button("link", "open", esc(id + ": " + flagged(id).map(function (c) { return c.n; }).join(", ")), attr("model", id)) + "</li>";
      }).join("") + "</ul></details>";
  }

  function register() {
    var list = shown();
    var checks = ids.reduce(function (n, id) { return n + data.tables[id].checks.length; }, 0);
    var reduced = state.layer && state.layer.length;
    var html = '<div class="page"><div><h1>All contracts</h1><p class="mute">' + ids.length + " contracts, " + checks +
      " quality checks declared. Declared in the contracts, nothing here is measured.</p>" +
      (reduced ? '<p>Layer: ' + esc(state.layer.join(", ")) + ". " + button("link", "alllayers", "Show all layers") + "</p>" : "") +
      "</div>";
    /* ?view=contracts&layer=Core : le registre se reduit aux couches demandees. */
    var layerIds = L.layersOf(data);
    var wanted = reduced ? layerIds.map(function (_, l) { return l; }).filter(function (l) { return state.layer.indexOf(L.layerLabel(data, l)) >= 0; }) : layerIds.map(function (_, l) { return l; });
    var drawn = 0;
    var counted = list.filter(function (id) { return state.group === "flow" ? !!L.flowOf(data, id) : L.layerOf(data, id) < 0 ? !reduced : wanted.indexOf(L.layerOf(data, id)) >= 0; }).length;
    html += filterBar("", counted + " of " + plural(ids.length, "contract")) + alertHtml("alert");
    if (!list.length) return html + '<p>No contract matches these filters. ' + button("link", "clear", "Clear filters") + "</p></div>";
    if (state.group === "flow") {
      /* ?group=flow : comme dans l'arbre, seuls les flux sont affiches (les autres couches, elles, en vue par couche). */
      L.flowsOf(data).forEach(function (f) {
        var frows = list.filter(function (id) { return L.flowOf(data, id) === f.id; });
        if (!frows.length) return;
        drawn++;
        html += panel("regflow" + f.id, f.id, plural(frows.length, "contract") + (f.question ? " — " + esc(f.question) : ""),
          contractTable("All contracts, flow " + f.id, frows), true);
      });
    } else {
      /* Le reglage "Raw sources in tree" ne porte que sur la barre de gauche, jamais sur le registre. */
      wanted.forEach(function (layer) {
        var rows = inLayer(list, layer);
        if (!rows.length) return;
        drawn++;
        html += panel("reg" + layer, L.layerLabel(data, layer), plural(rows.length, "contract"),
          contractTable("All contracts, " + L.layerLabel(data, layer) + " layer", rows), true);
      });
      /* Contrats libres (ADR-0001) : sans couche declaree, jamais dans un panneau de couche.
         Invisible quand un filtre de couche (?) est actif : ils ne sont d'aucune couche. */
      var inFree = !reduced ? list.filter(function (id) { return L.layerOf(data, id) < 0; }) : [];
      if (inFree.length) {
        drawn++;
        html += panel("regnolayer", "No layer", plural(inFree.length, "contract"),
          contractTable("All contracts, no layer", inFree), true);
      }
    }
    if (!drawn) html += "<p>No contract matches in this layer. " + button("link", "alllayers", "Show all layers") +
      (ui.filter ? " " + button("link", "clear", "Clear filters") : "") + "</p>";
    if (state.group === "flow") html += '<p class="mute">Contracts outside business flows are listed in the layer view — change the grouping in Settings.</p>';
    return html + "</div>";
  }

  function contractRow(id) {
    var t = data.tables[id];
    var direct = t.cols.filter(function (c) { return (c.pii || []).indexOf("pii") >= 0; }).length;
    var pseudo = t.cols.some(function (c) { return (c.pii || []).indexOf("pseudonymized") >= 0; });
    return '<tr class="clickable" data-do="open"' + attr("model", id) + '><td class="name">' + button("link", "open", esc(id), attr("model", id)) +
      '</td><td data-l="What it holds" lang="fr">' + esc(String(t.parts.purpose || "").split(". ")[0]) + '</td><td data-l="Owner">' + esc(t.team) + '</td><td data-l="Columns">' + t.cols.length +
      '</td><td data-l="Sensitivity">' + level(maxLevel(id)) + ' <span class="mute">' + (direct ? direct + " direct PII" : pseudo ? "pseudonymised" : "") + "</span>" +
      (flagged(id).length ? '<br><span class="mark bad">Forbidden</span>' : "") + (tableMarks(id).length ? "<br>" + marks(tableMarks(id)) : "") + '</td><td data-l="Checks declared">' + t.checks.length + "</td></tr>";
  }

  /* Colonnes de largeur fixe : les sections du registre s'alignent entre elles. */
  function contractTable(label, rows) {
    return scroller(label, '<table class="regtable"><colgroup><col style="width:18%"><col style="width:26%"><col style="width:16%"><col style="width:10%"><col style="width:17%"><col style="width:13%"></colgroup><thead><tr><th scope="col">Name</th><th scope="col">What it holds</th><th scope="col">Owner</th><th scope="col">Columns</th><th scope="col">Sensitivity</th><th scope="col">Checks declared</th></tr></thead><tbody>' +
      rows.map(contractRow).join("") + "</tbody></table>");
  }

  /* ---------- Tableaux de bord par profil (?view=home) ---------- */
  /* La vitrine mene ici : un tableau de bord par profil, memes donnees, question differente.
     Chiffres et blocs restent declares (contracts, tables de sortie, PII, checks) et la
     verite « declared, not measured » reste dite ; rien ne depend du navigateur ni de la
     forme des contrats (repli registre sans flux metier). */
  function dashboardHead(steward) {
    var customers = ids.filter(function (id) { return !!L.flowOf(data, id); }).length;
    var direct = 0, checks = 0;
    ids.forEach(function (id) {
      data.tables[id].cols.forEach(function (c) { if ((c.pii || []).indexOf("pii") >= 0) direct++; });
      checks += data.tables[id].checks.length;
    });
    var stats = [["Contracts", ids.length], ["Customer tables", customers], ["Direct PII columns", direct], ["Quality checks declared", checks]]
      .map(function (x) { return '<span><span class="mute">' + x[0] + ':</span> <strong>' + esc(x[1]) + "</strong></span>"; }).join("");
    return '<div><h1>' + (steward ? "To review" : "Find the right table") + '</h1><p class="row">' + stats + "</p>" +
      '<p class="mute">Declared in the contracts, nothing here is measured.</p></div>';
  }

  /* Donnees personnelles le long du lineage : chaque couche ouvre le registre reduit a elle.
     Le grand chiffre n'apparait que s'il y a des colonnes a compter ; sinon la couche dit
     sa verite (« No direct PII », « None declared ») en taille normale. */
  function personalBlock() {
    var layers = L.personalByLayer(data);
    if (!layers.length) return "";  /* catalogue sans couches (ADR-0001) : pas d'axe par couche */
    return panel("homePersonal", "Personal data along the lineage",
      L.layersOf(data).map(function (_, i) { return esc(L.layerLabel(data, i)); }).join(" \u2192 "),
      '<div class="cols3">' + layers.map(function (s) {
        var body = "<strong>" + esc(s.layer) + "</strong>" +
          (s.direct ? '<span class="big">' + s.direct + "</span>direct PII columns"
            : '<span class="none">' + (s.pseudo ? "No direct PII" : "None declared") + "</span>") +
          (s.pseudo ? '<div class="mute">' + plural(s.pseudo, "pseudonymised column") + "</div>" : "");
        return button("step", "layercontracts", body, attr("layer", s.layer));
      }).join("") + "</div>", true);
  }

  /* Point de depart de l'analyste : les tables de sortie ; sans flux metier declares, le
     tableau de bord ne disparait pas — il propose le registre entier. */
  function customerTables() {
    var customers = ids.filter(function (id) { return !!L.flowOf(data, id); });
    if (!customers.length) {
      return panel("homeAll", "All contracts", "no business flow declared",
        contractTable("All contracts, dashboard", ids), true);
    }
    var ids2 = L.layersOf(data);
    var title = (ids2.length ? L.layerLabel(data, ids2.length - 1) : "Analysis") + " tables";
    return panel("homeCustomers", title, "the starting point for analysis",
      scroller(title, '<table class="home"><thead><tr><th scope="col">Name</th><th scope="col">What it holds</th><th scope="col">Personal data</th><th scope="col">Comes from</th><th scope="col">Notice</th></tr></thead><tbody>' +
      customers.map(function (id) {
        var t = data.tables[id];
        var up = L.upstreamOf(data, id);
        var direct = t.cols.filter(function (c) { return (c.pii || []).indexOf("pii") >= 0; }).length;
        var pseudo = t.cols.filter(function (c) { return (c.pii || []).indexOf("pseudonymized") >= 0; }).length;
        var notice = (flagged(id).length ? '<span class="mark bad">Forbidden</span>' : "") + marks(tableMarks(id));
        return '<tr class="clickable" data-do="open"' + attr("model", id) + '><td class="name">' +
          button("link", "open", esc(id), attr("model", id)) + '</td><td data-l="What it holds" lang="fr">' + esc(String(t.parts.purpose || "").split(". ")[0]) +
          '</td><td data-l="Personal data">' +
          esc(direct ? plural(direct, "direct PII column") : pseudo ? plural(pseudo, "pseudonymised column") : "None declared") +
          '</td><td data-l="Comes from">' + plural(up.sources, "source") + ", " + plural(up.core, "core table") + " " +
          button("link", "lineage", "Lineage", attr("model", id)) + '</td><td>' + notice + '</td></tr>';
      }).join("") + "</tbody></table>"), true);
  }

  function dashboardView() {
    var steward = ui.profile === "steward";
    var html = '<div class="page">' + dashboardHead(steward);
    if (steward) return html + reviewPanels(true) + personalBlock() + "</div>";
    return html + alertHtml("homealert") + customerTables() + personalBlock() + "</div>";
  }

  /* ---------- Accueil : la vitrine du produit ---------- */
  /* Aucune donnee des contrats n'y figure : la vitrine dit ce que dataprodex fait,
     comment il marche et ce qu'il ne fera jamais. Le catalogue commence au clic —
     « Open the catalog » ou la recherche. Meme page pour les deux profils. */
  function landingFigure() {
    return '<figure><svg viewBox="0 0 480 300" role="img" aria-label="Column-level lineage: a source column declared into a shared model, then into a product table">' +
      '<rect x="8" y="26" width="140" height="76" fill="#fff" stroke="var(--field)" rx="4"/>' +
      '<rect x="8" y="26" width="140" height="24" fill="var(--surface)" rx="4"/>' +
      '<text x="16" y="42" font-size="13" font-weight="700" fill="var(--ink)">source system</text>' +
      '<rect x="16" y="54" width="124" height="20" fill="var(--sel)" rx="2"/>' +
      '<text x="22" y="68" font-size="13" font-family="var(--mono, IBM Plex Mono, monospace)" fill="var(--accent)">raw column</text>' +
      '<rect x="16" y="78" width="124" height="20" fill="none" stroke="var(--line)" rx="2"/>' +
      '<text x="22" y="92" font-size="13" font-family="var(--mono, IBM Plex Mono, monospace)" fill="var(--mute)">raw column</text>' +
      '<rect x="170" y="88" width="140" height="76" fill="#fff" stroke="var(--field)" rx="4"/>' +
      '<rect x="170" y="88" width="140" height="24" fill="var(--surface)" rx="4"/>' +
      '<text x="178" y="104" font-size="13" font-weight="700" fill="var(--ink)">shared model</text>' +
      '<rect x="178" y="116" width="124" height="20" fill="var(--sel)" rx="2"/>' +
      '<text x="184" y="130" font-size="13" font-family="var(--mono, IBM Plex Mono, monospace)" fill="var(--accent)">computed column</text>' +
      '<rect x="178" y="140" width="124" height="20" fill="none" stroke="var(--line)" rx="2"/>' +
      '<text x="184" y="154" font-size="13" font-family="var(--mono, IBM Plex Mono, monospace)" fill="var(--mute)">computed column</text>' +
      '<rect x="332" y="150" width="140" height="76" fill="#fff" stroke="var(--accent)" stroke-width="2" rx="4"/>' +
      '<rect x="332" y="150" width="140" height="24" fill="var(--sel)" rx="4"/>' +
      '<text x="340" y="166" font-size="13" font-weight="700" fill="var(--ink)">product table</text>' +
      '<rect x="340" y="178" width="124" height="20" fill="var(--sel)" rx="2"/>' +
      '<text x="346" y="192" font-size="13" font-family="var(--mono, IBM Plex Mono, monospace)" fill="var(--accent)">product column</text>' +
      '<rect x="340" y="202" width="124" height="20" fill="none" stroke="var(--line)" rx="2"/>' +
      '<text x="346" y="216" font-size="13" font-family="var(--mono, IBM Plex Mono, monospace)" fill="var(--mute)">product column</text>' +
      /* Un seul style de trait : toutes les aretes sont declarees, l'accent marque le
         chemin mis en avant, le pointille n'existe pas ici. */
      '<path d="M148 64 C162 64 156 126 170 126" fill="none" stroke="var(--accent)" stroke-width="1.5"/>' +
      '<path d="M148 88 C162 88 156 150 170 150" fill="none" stroke="var(--field)" stroke-width="1"/>' +
      '<path d="M310 126 C324 126 318 188 332 188" fill="none" stroke="var(--accent)" stroke-width="1.5"/>' +
      '<path d="M310 150 C324 150 318 212 332 212" fill="none" stroke="var(--field)" stroke-width="1"/>' +
      '<g transform="translate(196,248)"><rect width="28" height="28" rx="7" fill="var(--accent)"/><circle cx="14" cy="14" r="5.5" fill="none" stroke="#fff" stroke-width="3.5"/><path d="M17.2 14 12.7 11.3v5.4Z" fill="#fff"/></g>' +
      '<text x="234" y="267" font-size="13" fill="var(--mute)">every edge declared, none guessed</text>' +
      '</svg><figcaption>Column-level lineage: the catalog draws what the contracts declare — nothing more.</figcaption></figure>';
  }

  /* Entrees de la vitrine : le build a deux profils -> deux boutons egaux, chacun entre
     dans le catalogue sous son profil (registre pour l'analyste, Trace pour le steward,
     URL ?as=steward pour que le lien survive au garde-fou serveur). Sinon, un seul bouton.
     Aucun champ de recherche ici : celui de l'en-tete, avec sa palette, est l'unique. */
  function homeActions() {
    var profiles = data.profiles && data.profiles.length > 1;
    if (!profiles) return '<div class="hero-actions">' + button("primary", "contracts", "Open the catalog") + "</div>";
    return '<div class="hero-actions">' +
      button("primary", "homeas", "Analyst", attr("profile-id", "analyst")) +
      button("primary", "homeas", "Data steward", attr("profile-id", "steward")) +
      '</div><p class="hero-note">Both profiles see the same catalog — the data steward also gets the Trace view. Switch anytime in Settings.</p>';
  }

  function homeView() {
    return '<div class="page landing">' +
      '<section class="hero"><h1>Data contracts you can <em>actually read</em>.</h1>' +
      '<p>dataprodex turns your ODCS data contracts into a catalog your whole team can browse: every table, every column, every lineage edge. What you see is what the contracts say.</p>' +
      homeActions() + "</section>" +
      '<section class="statement"><h2>Find the right table before you query it.</h2>' +
      '<p class="lead">What a table holds, who owns it, what one row is, which quality checks come with it — written in the contract, shown on the page.</p>' +
      '<p>No guessing from column names, no tribal knowledge — and the declared limitations to read before you use it.</p></section>' +
      '<section class="statement"><h2>Follow any column back to its source.</h2>' +
      '<p class="lead">Column-level lineage, from the source systems through the shared models to the product tables.</p>' +
      '<p>An edge exists because a contract declares it — never because someone remembers a pipeline. Pick a column, read its whole story.</p></section>' +
      '<section class="statement"><h2>See what you are holding.</h2>' +
      '<p class="lead">Classification, personal data and diffusion markings, declared per column — and the review lists that catch what is still undecided.</p>' +
      '<p>A marking informs. It does not protect. The interface keeps saying so, because a catalog that reassures is a catalog that lies.</p></section>' +
      landingFigure() +
      '<section class="statement"><h2>Your contracts, read as written.</h2>' +
      '<ol class="flow"><li><b>ODCS contracts</b><span>YAML, one per data product, versioned like code.</span></li>' +
      '<li><b>Validated, then built</b><span>Official JSON Schema, lineage rules, then a static build.</span></li>' +
      '<li><b>A catalog anyone can open</b><span>Plain files. No backend, no login, no cost.</span></li></ol></section>' +
      '<section class="band"><h2>What it will never do</h2>' +
      '<p><span class="no">Run anything.</span> Quality checks, freshness, usage: nothing is measured here. The page shows what your contracts declare — declared, not run.</p>' +
      '<p><span class="no">Write anything.</span> The catalog is read-only by design. To correct it, correct the contracts — by pull request.</p>' +
      '<p><span class="no">Protect anything.</span> A profile or a marking tells you what the data is. Guarding it happens in your warehouse, not on this page.</p></section>' +
      '<section class="close"><h2>The contracts are the catalog.</h2><p>Everything is one click away.</p>' +
      button("primary", "contracts", "Open the catalog") + "</section></div>";
  }

  /* Le lien d'une revue ouvre la preuve : la trace pour le steward, la fiche a la colonne
     (action "result") sinon — la vue Trace lui est interdite. Une PII potentielle ouvre
     toujours la fiche : sa mention n'apparait que la. */
  function reviewRows(list, action) {
    if (!list.length) return '<p class="inner">Nothing to review.</p>';
    return '<table class="review"><tbody>' + list.map(function (r) {
      var open = attr("model", r.table) + attr("column", r.col);
      return '<tr class="clickable" data-do="' + action + '"' + open + '><td class="name">' +
        button("link", action, esc(r.table + "." + r.col), open) + "</td><td>" + esc(r.why) + '</td><td class="go">' +
        button("link", action, action === "trace" ? "Trace" : "Open column", open) + "</td></tr>";
    }).join("") + "</tbody></table>";
  }

  function reviewPanels(traceAction) {
    var act = traceAction ? "trace" : "result";
    var lists = L.review(data);
    return panel("homeBelow", "Classified below its source", plural(lists.below.length, "column") + " to fix", reviewRows(lists.below, act), true) +
      panel("homeTbd", "Classification TBD", plural(lists.tbd.length, "column") + " to decide", reviewRows(lists.tbd, act), true) +
      panel("homePotential", "Potential personal data", plural(lists.potential.length, "column") + " to decide", reviewRows(lists.potential, "result"), true) +
      panel("homeMissing", "Missing markings", plural(lists.missing.length, "column") + " to fix", reviewRows(lists.missing, act), true);
  }

  /* ---------- Model Info ---------- */
  function details(id, c) {
    var checks = data.tables[id].checks.filter(function (k) { return k.col === c.n; });
    var up = L.parents(data, id, c.n).map(function (p) { return p[0] + "." + p[1]; });
    var list = [
      ["Logical type", c.lt], ["Format", c.fmt], ["Allowed values", (c.enum || []).join(", ")], ["Examples", (c.ex || []).join(", ")],
      ["Constraints", [c.pk ? "primary key, position " + c.pk : "", c.req ? "required" : "", c.uq ? "unique" : "", c.cde ? "critical data element" : ""].filter(Boolean).join(", ")],
      ["Transformation", LOGIC_TEXT[c.logic]], ["How it is built", c.td],
      ["Sources", up.join(", ") || L.externalOf(data, id, c).join(", ")],
      ["Used by", L.children(data, id, c.n).map(function (p) { return p[0] + "." + p[1]; }).join(", ")]
    ].concat(checks.map(function (k) { return ["Check (" + k.sev + ", declared)", (k.d || k.name) + (k.rule ? " Expected: " + L.ruleText(data, k.rule) : "")]; }));
    return pairs(list) + (L.showSql(data, c, ui.sql) ? "<pre>" + esc(c.e) + "</pre>" : "") +
      '<p class="row">' + (ui.profile === "steward" ? button("primary", "trace", "Trace this column", attr("column", c.n)) : "") +
      button("secondary", "lineage", "Show in Lineage", attr("column", c.n)) + "</p>";
  }

  function marksBadges(c) { return marks(c.marks) + missing(c.missing); }

  function columnsTable(id) {
    var body = data.tables[id].cols.map(function (c) {
      var open = ui.rows[id + "." + c.n];
      var up = L.parents(data, id, c.n).map(function (p) { return p[0] + "." + p[1]; });
      var ext = L.externalOf(data, id, c);
      var from = up.length ? up.slice(0, 2).join(", ") + (up.length > 2 ? " and " + (up.length - 2) + " more" : "") : ext.length ? ext.join(", ") : c.logic === "create" ? "Created in this table" : "No source declared";
      var marks = [c.pk ? "PK" : "", c.req ? "Required" : "", c.uq ? "Unique" : "", c.cde ? "CDE" : "", c.nc ? plural(c.nc, "check") : ""].filter(Boolean)
        .map(function (m) { return '<span class="mark">' + esc(m) + "</span>"; }).join("") +
        (c.below ? '<span class="mark bad">Forbidden: ' + esc(c.c) + " from " + esc(c.below) + "</span>" : "") +
        marksBadges(c);
      return '<tr id="' + esc("c-" + id + "." + c.n) + '"' + (open ? ' class="open"' : "") + '><td class="name" style="padding-left:' + (12 + 14 * (c.n.split(".").length - 1)) + 'px">' +
        button("link", "row", esc(c.n).replace(/_/g, "_<wbr>"), ' id="' + esc("r-" + id + "." + c.n) + '"' + attr("column", c.n) + ' aria-expanded="' + !!open + '"') + "<div>" + marks + '</div></td><td lang="fr">' + esc(c.d) +
        "</td><td>" + esc(c.t) + "</td><td>" + level(c.c) + " <small>" + esc(pii(c.pii)) + '</small></td><td class="from">' + esc(from).replace(/\./g, ".<wbr>") + "</td></tr>" +
        (open ? '<tr class="more"><td colspan="5">' + details(id, c) + "</td></tr>" : "");
    }).join("");
    return '<table class="columns"><thead><tr><th scope="col">Column</th><th scope="col">Description</th><th scope="col">Type</th><th scope="col">Sensitivity</th><th scope="col">Comes from</th></tr></thead><tbody>' + body + "</tbody></table>";
  }

  /* Champ ODCS `context` : consignes declarees, que rien ne fait respecter. */
  function guidancePanel(entries) {
    return '<div class="inner"><p class="mute">Declared in the contract. Guidance only: nothing enforces it.</p>' + entries.map(function (g) {
      return (g.object ? "<h3><code>" + esc(g.object) + "</code></h3>" : "") +
        (g.instructions || "").split("\n").filter(Boolean).map(function (line) { return '<p lang="fr">' + esc(line) + "</p>"; }).join("") +
        (g.statements.length ? "<h3>Questions</h3><ul>" + g.statements.map(function (s) {
          return '<li><strong lang="fr">' + esc(s.question) + "</strong>" + (s.answer ? '<div lang="fr">' + esc(s.answer) + "</div>" : '<div class="mute">No answer declared</div>') + "</li>";
        }).join("") + "</ul>" : "") +
        (g.constraints.length ? '<h3>Do not</h3><ul lang="fr">' + g.constraints.map(function (c) { return "<li>" + esc(c) + "</li>"; }).join("") + "</ul>" : "");
    }).join("") + "</div>";
  }

  /* ---------- Metriques (Apache Ossie) : declarees, jamais calculees. ---------- */
  var METRICS_NOTE = '<p class="mute">Declared in the semantic model files. Not computed.</p>';
  function metricLink(m) { return button("link", "metric", esc(m.label), attr("metric", L.metricKey(m))); }
  function metricItems(list) {
    return '<ul class="checks">' + list.map(function (m) {
      return "<li><div><strong>" + metricLink(m) + "</strong> " + (m.datatype ? '<span class="mark">' + esc(m.datatype) + "</span>" : "") +
        (m.resolved ? "" : '<span class="mark">Columns not fully resolved</span>') + "</div>" +
        (m.description ? '<div lang="fr">' + esc(m.description) + "</div>" : "") + metricExpression(m) + "</li>";
    }).join("") + "</ul>";
  }
  function metricExpression(m) {
    return (m.sql ? "<pre>" + esc(m.sql) + "</pre>" : "") + m.dialects.map(function (d) {
      return '<div class="mute">' + esc(d.dialect) + "</div><pre>" + esc(d.expression) + "</pre>";
    }).join("");
  }
  /* Composeur : une metrique et un decoupage donnent un SQL a copier. */
  function composed() {
    return { pick: state.metric ? [state.metric] : state.pick, by: state.by, grain: state.grain, where: state.where, is: state.is };
  }
  function composerForm() {
    var s = L.selection(data, composed().pick, state.by, state.grain, state.where, state.is);
    var listed = L.metricsFor(data);
    var table = null;
    listed.forEach(function (m) { if (s.pick.indexOf(L.metricKey(m)) >= 0) table = m.compose; });
    var box = function (kind, value, label, checked) {
      var id = "q-" + kind + "-" + value;
      return '<label class="choice"><input type="checkbox" id="' + esc(id) + '" data-compose="' + kind + '" value="' + esc(value) + '"' + (checked ? " checked" : "") + "> <span>" + esc(label) + "</span></label>";
    };
    if (!table) return '<p class="mute">Choose a metric below with "Add to query". You get the SQL to run in your warehouse.</p>';
    var html = state.metric ? "" : "<fieldset><legend>I want, from " + esc(table) + "</legend>" + listed.filter(function (m) { return m.compose === table; }).map(function (m) {
      return box("pick", L.metricKey(m), m.label, s.pick.indexOf(L.metricKey(m)) >= 0);
    }).join("") + "</fieldset>";
    var t = data.tables[table], c = data.composer[table];
    var dated = c.dims.some(function (d) { return s.by.indexOf(d.n) >= 0 && /^(date|datetime|timestamp)/i.test(d.t); });
    var select = function (kind, label, options, value) {
      return '<label class="choice">' + label + ' <select id="q-' + kind + '" data-compose="' + kind + '">' + options.map(function (o) {
        return '<option value="' + esc(o) + '"' + (o === value ? " selected" : "") + ">" + esc(o || "no filter") + "</option>";
      }).join("") + "</select></label>";
    };
    var values = (c.dims.filter(function (d) { return d.n === s.where; })[0] || {}).values || [];
    html += "<fieldset><legend>Split by</legend>" + c.dims.map(function (d) { return box("by", d.n, d.n, s.by.indexOf(d.n) >= 0); }).join("") +
      (dated ? select("grain", "Date grain", L.GRAINS, s.grain) : "") + "</fieldset><fieldset><legend>Filter</legend>" +
      select("where", "Column", [""].concat(c.dims.map(function (d) { return d.n; })), s.where || "") +
      (s.where ? '<label class="choice">Equals <input type="text" id="q-is" data-compose="is" list="q-values" value="' + esc(s.is) + '"></label><datalist id="q-values">' +
        values.map(function (v) { return '<option value="' + esc(v) + '">'; }).join("") + "</datalist>" : "") + "</fieldset>";
    var sql = L.composeSql(data, composed());
    var levels = [];
    listed.forEach(function (m) {
      if (s.pick.indexOf(L.metricKey(m)) < 0) return;
      m.columns.map(function (x) { return x.column; }).concat(s.by, s.where || []).forEach(function (name) {
        t.cols.forEach(function (col) { if (col.n === name && col.c) levels.push(col.c); });
      });
    });
    var constraints = (t.guidance || []).reduce(function (all, g) { return all.concat(g.constraints); }, []);
    var url = (t.queries[0] || {}).url;
    return html + "<pre>" + esc(sql) + '</pre><p class="mute">Generated from the declarations. Not executed, not checked against your warehouse.</p>' +
      '<p class="row">' + button("primary", "copycomposed", "Copy query") + (url ? '<a class="secondary" href="' + esc(url) + '" target="_blank" rel="noopener">Open in ' + esc(data.db) + "</a>" : "") + '<span id="composed" aria-live="polite"></span></p>' +
      "<h3>Before you run it</h3><ul>" + constraints.map(function (x) { return '<li lang="fr">' + esc(x) + "</li>"; }).join("") +
      (t.parts.limitations ? '<li lang="fr">' + esc(t.parts.limitations) + "</li>" : "") +
      (levels.length ? "<li>Reads columns classified up to " + esc(levels.sort().pop()) + ". This informs, it protects nothing.</li>" : "") + "</ul>";
  }

  /* Vue d'ensemble : une carte par metrique, rangee par table lue. */
  function metricCards() {
    var all = L.metricsFor(data), groups = {};
    all.forEach(function (m) {
      var key = m.datasets.length > 1 ? "Across tables" : (m.datasets[0] && m.datasets[0].contract) || "Not covered by a contract";
      (groups[key] = groups[key] || []).push(m);
    });
    return Object.keys(groups).map(function (key) {
      return "<h3>" + esc(key) + ' <span class="mute">' + plural(groups[key].length, "metric") + '</span></h3><ul class="cards">' + groups[key].map(function (m) {
        var id = L.metricKey(m);
        return "<li><div><strong>" + metricLink(m) + "</strong></div>" + (m.description ? '<p lang="fr">' + esc(m.description) + "</p>" : "") +
          '<p class="mute">' + (m.resolved ? plural(m.columns.length, "column") + " read, " + plural(m.downstream.length, "product") + " downstream" : "Columns and downstream products unknown") + "</p>" +
          (m.compose ? button("secondary", "usemetric", "Add to query", attr("metric", id) + ' aria-label="Add ' + esc(m.label) + ' to the query"')
            : '<span class="mark">' + (!m.resolved ? "Columns not fully resolved" : m.datasets.length > 1 ? "Spans several tables" : "Restricted columns") + "</span>") + "</li>";
      }).join("") + "</ul>";
    }).join("");
  }
  function metricsSummary() {
    var all = L.metricsFor(data), tables = {};
    all.forEach(function (m) { m.datasets.forEach(function (d) { if (d.contract) tables[d.contract] = true; }); });
    return "<p><strong>" + plural(all.length, "metric") + "</strong> on " + plural(Object.keys(tables).length, "table") + ", <strong>" +
      all.filter(function (m) { return m.compose; }).length + "</strong> ready to query.</p>";
  }

  function metricsView() {
    var m = (data.metrics || []).filter(function (x) { return L.metricKey(x) === state.metric; })[0];
    if (!m) return '<div class="page metric-links"><div><h1>Metrics</h1>' + metricsSummary() + METRICS_NOTE + '</div><section class="composer" id="composer"><h2>Build your query</h2>' + composerForm() + "</section><section><h2>All metrics</h2>" + metricCards() + "</section></div>";
    var contract = function (id) { return button("link", "open", esc(id), attr("model", id)); };
    var column = function (c) { return button("link", "result", esc(c.contract + "." + c.column), attr("model", c.contract) + attr("column", c.column)); };
    var list = function (items, empty) { return items.length ? "<ul>" + items.map(function (x) { return "<li>" + x + "</li>"; }).join("") + "</ul>" : '<p class="mute">' + empty + "</p>"; };
    var query = m.compose ? '<section class="composer"><h2>Get this number</h2>' + composerForm() + "</section>"
      : '<p><span class="mark">' + (!m.resolved ? "Columns not fully resolved" : m.datasets.length > 1 ? "Spans several tables" : "Restricted columns") + "</span> No query is generated for this metric.</p>";
    var computed = !m.resolved ? "<p>Unknown: the columns are not fully resolved.</p>" : !m.computed.length ? '<p class="mute">No aggregated column declared downstream.</p>' :
      scroller("Columns already aggregated downstream", '<table class="columns"><thead><tr><th scope="col">Column</th><th scope="col">One row is</th><th scope="col">Declared expression</th></tr></thead><tbody>' + m.computed.map(function (c) {
        return "<tr><td>" + column(c) + (c.same ? ' <span class="mark">Same expression text</span>' : "") + '</td><td lang="fr">' + esc(data.tables[c.contract].grain) + "</td><td><code>" + esc(c.expr) + "</code></td></tr>";
      }).join("") + "</tbody></table>");
    return '<div class="page metric-links"><div><p>' + button("link", "view", "All metrics", attr("view", "metrics")) + "</p><h1>" + esc(m.label) + "</h1>" +
      (m.description ? '<p lang="fr">' + esc(m.description) + "</p>" : "") + metricExpression(m) + METRICS_NOTE + "</div>" + query +
      '<section><h2>Already computed somewhere?</h2><p class="mute">Aggregated columns built from the same data. Side by side, not proven equivalent: filters and grain may differ.</p>' + computed + "</section>" +
      panel("metricLineage", "Where it comes from and goes", plural(m.columns.length, "column") + " read", '<div class="inner"><h3>Datasets</h3>' +
        list(m.datasets.map(function (d) { return esc(d.name) + ": " + (d.contract ? contract(d.contract) : '<span class="mark">Not covered by a contract</span>'); }), "No dataset referenced") +
        "<h3>Columns read</h3>" + list(m.columns.map(column), "None resolved") +
        '<h3>Downstream products</h3><p class="mute">Downstream of the columns this metric reads. This does not mean they use this metric.</p>' +
        (m.resolved || m.downstream.length ? list(m.downstream.map(contract), "None declared") : "<p>Unknown: the columns are not fully resolved.</p>") + "</div>", false) + "</div>";
  }

  function info(id) {
    var t = data.tables[id];
    var bad = flagged(id);
    var count = function (tag) { return t.cols.filter(function (c) { return (c.pii || []).indexOf(tag) >= 0; }).length; };
    var html = '<div class="page"><div><div class="row spread"><h1>' + esc(id) + "</h1>" +
      (t.queries.length ? button("primary", "query", "Query data") : '<span class="mute">No queryable table declared</span>') +
      '</div>' + tableIds(id).map(function (fqn) {
        return '<p class="tableid"><span class="mute">Table ID:</span> <code>' + esc(fqn) + "</code> " + button("secondary", "copyid", "Copy", attr("fqn", fqn) + ' aria-label="Copy table ID ' + esc(fqn) + '"') + "</p>";
      }).join("") + '<span id="idcopied" aria-live="polite"></span><p lang="fr">' + esc(t.parts.purpose) + '</p><div class="row">' +
      [["One row is", t.grain], ["Owner", t.team], ["Status", t.status], ["Version", t.version], ["Highest level", maxLevel(id)],
       ["Quality checks", t.checks.length ? plural(t.checks.length, "check") + " declared" : ""],
       ["Service levels", t.sla.length ? plural(t.sla.length, "service level") + " declared" : ""]]
        .filter(function (x) { return x[1]; }).map(function (x) { return '<span><span class="mute">' + x[0] + ":</span> <strong>" + esc(x[1]) + "</strong></span>"; }).join("") + "</div>" + (tableMarks(id).length ? "<div>" + marks(tableMarks(id)) + "</div>" : "") + "</div>";
    if (bad.length) {
      html += '<details class="alert" open><summary>Forbidden classification: ' + plural(bad.length, "column") + " below the data " + (bad.length === 1 ? "it comes" : "they come") + " from" + demoNote() + "</summary><ul>" +
        bad.map(function (c) {
          var text = esc(c.n + " is " + c.c + " but comes from " + c.below + " data.");
          return "<li>" + (ui.profile === "steward" ? button("link", "trace", text + " Open its trace.", attr("column", c.n)) : text) + "</li>";
        }).join("") + "</ul></details>";
    }
    if (t.context.length) {
      html += panel("context", "Business context", "use case", '<div class="inner" lang="fr">' + t.context.map(function (s) { return "<h3>" + esc(s.title) + "</h3>" + s.html; }).join("") + "</div>", false);
    } else {
      var used = L.lineage(data, id, null, true).nodes.map(function (n) { return n.id; })
        .filter(function (other) { return data.tables[other].context.length && downstream(id, other); });
      if (used.length) html += "<p>Used by " + used.map(function (u) { return button("link", "open", esc(u), attr("model", u)); }).join(", ") + "</p>";
    }
    if (t.parts.usage) html += panel("usage", "Usage", "", '<div class="inner" lang="fr">' + esc(t.parts.usage) + "</div>", true);
    if (t.parts.limitations) html += panel("limits", "Limitations, read before use", "", '<div class="inner" lang="fr">' + esc(t.parts.limitations) + "</div>", true);
    if (t.guidance) html += panel("guidance", "Usage guidance", "declared", guidancePanel(t.guidance), true);
    var reading = L.metricsFor(data, id);
    if (reading.length) html += panel("metrics", "Metrics", plural(reading.length, "metric") + " declared, not computed", '<div class="inner">' + METRICS_NOTE + "</div>" + metricItems(reading), true);
    var potential = count("pii_potential");
    html += panel("columns", "Columns", plural(t.cols.length, "column") + ", " + count("pii") + " direct PII, " + count("pseudonymized") + " pseudonymised" + (potential ? ", " + potential + " potential" : ""), columnsTable(id), true);
    /* ---------- Data quality : regles et SLA declarees dans le contrat, jamais executes ici. ---------- */
    var dims = {};
    t.checks.forEach(function (k) { if (k.dim) dims[k.dim] = (dims[k.dim] || 0) + 1; });
    var dimSummary = Object.keys(dims).sort(function (a, b) { return dims[b] - dims[a] || (a < b ? -1 : 1); })
      .map(function (d) { return '<span class="mark">' + esc(d) + " " + dims[d] + "</span>"; }).join("");
    if (t.checks.length) {
      html += panel("checks", "Data quality", plural(t.checks.length, "check") + " declared, not run",
        '<div class="inner"><p class="row">' + dimSummary + '</p><p class="mute">Declared in the contract; dataprodex does not run them. Fixing a rule means changing the contract, by pull request.</p></div>' +
        '<ul class="checks">' + t.checks.map(function (k) {
          /* Une regle de colonne ouvre la ligne de cette colonne dans la table Columns (action "result", URL partageable). */
          var scope = k.col ? button("link", "result", esc(k.col), attr("model", id) + attr("column", k.col)) : "Whole table";
          return "<li><div><strong>" + scope + "</strong> " + (k.sev ? '<span class="mark">' + esc(k.sev) + "</span>" : "") +
            (k.dim ? '<span class="mark">' + esc(k.dim) + "</span>" : "") +
            '</div><div lang="fr">' + esc(k.d || k.name) + "</div>" + (k.rule ? '<div class="mute">Expected: <code>' + esc(L.ruleText(data, k.rule)) + "</code></div>" : "") +
            (ui.sql && k.q ? "<pre>" + esc(k.q) + "</pre>" : "") + "</li>";
        }).join("") + "</ul>", true);
    }
    if (t.sla.length) {
      html += panel("sla", "Service levels", "declared", '<div class="inner">' + pairs(t.sla.map(function (s) {
        return [s[0] + ": " + s[1] + " " + (s[2] || ""), (s[3] || "") + (s[4] ? " Applies to " + s[4] + "." : "")];
      })) + "</div>", true);
    }
    html += panel("owner", "Ownership and location", "", '<div class="inner">' + pairs([["Domain", t.domain], ["Business flow", t.flow], ["Table", t.fqn], ["Object type", t.type], ["Load strategy", t.load], ["Contract file", t.path]]
      .concat(t.support.map(function (s) { return ["Contact (" + (s[0] || "support") + ")", String(s[1] || "").replace("mailto:", "")]; }))) + "</div>", false);
    return html + "</div>";
  }

  function downstream(from, to) {
    var links = data.edges.filter(function (e) { return !e[1]; });
    var seen = new Set([from]);
    var queue = [from];
    while (queue.length) {
      var current = queue.pop();
      links.forEach(function (e) { if (e[0] === current && !seen.has(e[2])) { seen.add(e[2]); queue.push(e[2]); } });
    }
    return seen.has(to);
  }

  /* ---------- Lineage ---------- */
  /* Aretes et noeuds du dernier lineage rendu : le survol s'en sert pour explorer l'amont
     et l'aval d'un noeud ou d'une colonne, le bouton Expand all pour deplier tout le graphe. */
  var hoverLinks = [];
  var hoverCols = [];
  var hoverLit = new Set();
  var hoverNodes = [];
  var hoverAllOpen = false;
  function lineageView() {
    var graph = L.lineage(data, state.model, state.column, ui.focus);
    /* Filtre par source (?source=) : les sources choisies et tout ce qui en derive. */
    if (state.source && state.source.length) {
      var keep = L.fromSources(data, state.source);
      graph = {
        nodes: graph.nodes.filter(function (n) { return keep.has(n.id); }),
        links: graph.links.filter(function (l) { return keep.has(l[0]) && keep.has(l[1]); }),
        lit: graph.lit.filter(function (k) { return keep.has(k.split("|")[0]); })
      };
    }
    /* Un seul axe a la fois (ADR-0001) : en group=flow, le lineage du contrat selectionne
       est le sous-graphe de son flux (produits du flux + fermeture amont), par profondeur. */
    if (state.group === "flow" && state.model) {
      var flowId = L.flowOf(data, state.model);
      if (flowId) {
        var fkeep = L.flowClosure(data, flowId);
        graph = {
          nodes: graph.nodes.filter(function (n) { return fkeep.has(n.id); }),
          links: graph.links.filter(function (l) { return fkeep.has(l[0]) && fkeep.has(l[1]); }),
          lit: graph.lit.filter(function (k) { return fkeep.has(k.split("|")[0]); })
        };
      }
    }
    var lit = new Set(graph.lit);
    var litTables = new Set(graph.lit.map(function (k) { return k.split("|")[0]; }));
    hoverLit = litTables;
    var active = !!(state.model && state.column);
    function isOpen(id) { return ui.expanded[id] === undefined ? litTables.has(id) : ui.expanded[id]; }
    function visible(id) {
      if (!isOpen(id)) return [];
      var cols = data.tables[id].cols;
      if (active && litTables.has(id) && ui.expanded[id] === undefined) return cols.filter(function (c) { return lit.has(id + "|" + c.n); });
      var wanted = cols.filter(function (c) { return L.columnMatches(c, ui.filter); });
      return ui.filter && wanted.length ? wanted : cols;
    }
    hoverNodes = graph.nodes.map(function (n) { return n.id; });
    hoverAllOpen = graph.nodes.every(function (n) { return isOpen(n.id); });
    var layerIds = L.layersOf(data);
    var nL = layerIds.length;
    /* Un seul axe a la fois (ADR-0001) : group=flow ou catalogue sans couche -> DAG par
       profondeur topologique (jamais declaree, lue des aretes), aucune colonne de couche ;
       sinon une colonne par couche, +1 colonne "No layer" pour les contrats libres. */
    var depthMode = state.group === "flow" || nL <= 1;
    var depth = depthMode ? L.depthMap(data) : null;
    var lanes = [];
    graph.nodes.forEach(function (n) {
      var d = depthMode ? (depth[n.id] || 0) : n.layer;
      if (lanes.indexOf(d) < 0) lanes.push(d);
    });
    lanes.sort(function (a, b) { return a - b; });
    if (lanes[0] === -1) lanes.push(lanes.shift());  /* la colonne des libres va en dernier */
    var X = {};
    lanes.forEach(function (lane, i) { X[lane] = 16 + i * 360; });
    var pos = {};
    var height = 0;
    function score(id) {
      var ys = graph.links.filter(function (l) { return l[1] === id && pos[l[0]]; }).map(function (l) { return pos[l[0]].y; });
      return ys.length ? ys.reduce(function (a, b) { return a + b; }, 0) / ys.length : 0;
    }
    lanes.forEach(function (lane) {
      var list = graph.nodes.filter(function (n) { return (depthMode ? (depth[n.id] || 0) : n.layer) === lane; }).map(function (n) { return n.id; });
      if (lane) list.sort(function (a, b) { return score(a) - score(b); });  /* la premiere colonne garde l'ordre declare */
      var y = 36;
      list.forEach(function (id) {
        var h = 50 + visible(id).length * 26; pos[id] = { x: X[lane], y: y, h: h }; y += h + 18;
      });
      height = Math.max(height, y);
    });
    var width = 16 + Math.max(lanes.length - 1, 0) * 360 + 260 + 60;
    function curve(a, ya, b, yb) {
      if (a.x === b.x) return "M" + (a.x + 260) + " " + ya + " C" + (a.x + 320) + " " + ya + " " + (b.x + 320) + " " + yb + " " + (b.x + 260) + " " + yb;
      var x = a.x + 260, m = (x + b.x) / 2;
      return "M" + x + " " + ya + " C" + m + " " + ya + " " + m + " " + yb + " " + b.x + " " + yb;
    }
    function rowY(id, name) {
      var i = visible(id).map(function (c) { return c.n; }).indexOf(name);
      return i < 0 ? pos[id].y + 24 : pos[id].y + 50 + i * 26 + 13;
    }
    /* Aretes table a table : portent data-f/data-t, le survol d'un noeud y pose .hl.
       Toutes les aretes de colonne sont rendues, mais masquees : celles du chemin de la
       colonne choisie portent .on (le clic fixe la trace), le survol d'une ligne de
       colonne eclaire celle-la seulement (data-a/data-b, .hl). Elles s'ancrent sur la
       ligne de la colonne quand elle est visible — le survol ouvre justement les
       tables de la trace — et sur la tete du noeud sinon. */
    hoverLinks = graph.links;
    var colEdges = data.edges.filter(function (e) { return e[1] && pos[e[0]] && pos[e[2]]; });
    hoverCols = colEdges;
    var paths = graph.links.map(function (l) {
      var near = !active && (l[0] === state.model || l[1] === state.model);
      return '<path class="lk' + (near ? " near" : "") + '" data-f="' + esc(l[0]) + '" data-t="' + esc(l[1]) + '" d="' + curve(pos[l[0]], pos[l[0]].y + 24, pos[l[1]], pos[l[1]].y + 24) + '"/>';
    }).concat(colEdges.map(function (e) {
      var on = lit.has(e[0] + "|" + e[1]) && lit.has(e[2] + "|" + e[3]);
      return '<path class="cl' + (on ? " on" : "") + '" data-f="' + esc(e[0]) + '" data-t="' + esc(e[2]) + '" data-a="' + esc(e[0] + "|" + e[1]) + '" data-b="' + esc(e[2] + "|" + e[3]) + '" d="' + curve(pos[e[0]], rowY(e[0], e[1]), pos[e[2]], rowY(e[2], e[3])) + '"/>';
    }));
    var nodes = graph.nodes.map(function (n) {
      var p = pos[n.id], t = data.tables[n.id];
      var personal = t.cols.filter(function (c) { return c.pii; }).length;
      var dim = (active && !litTables.has(n.id)) || (!!ui.filter && !t.cols.some(function (c) { return L.columnMatches(c, ui.filter); }));
      var flow = L.flowOf(data, n.id);
      return '<div class="node' + (n.id === state.model ? " current" : dim ? " dim" : "") + '" data-id="' + esc(n.id) + '" style="left:' + p.x + "px;top:" + p.y + "px;height:" + p.h + 'px"><div class="head">' +
        button("title", "node", "<span>" + esc(n.id) + "</span><small><span>" + t.cols.length + " columns, " + esc(maxLevel(n.id)) + (personal ? ", " + personal + " personal" : "") + esc(tableMarks(n.id).map(function (m) { return ", " + short(m); }).join("")) + (flow ? ", flow " + esc(flow) : "") + "</span></small>", attr("model", n.id)) +
        button("", "expand", isOpen(n.id) ? "−" : "+", attr("model", n.id) + ' style="width:34px" aria-expanded="' + isOpen(n.id) + '" aria-label="' + (isOpen(n.id) ? "Hide" : "Show") + " columns of " + esc(n.id) + '"') + "</div>" +
        visible(n.id).map(function (c) {
          var kind = { transformation: "transformation", rename: "rename", "pass-through": "pass-through" }[c.k] || (c.logic === "create" ? "created here" : "");
          return button("col", "litcolumn", "<span>" + esc(c.n) + "</span><span>" + esc(c.c || "") + "</span>", attr("model", n.id) + attr("column", c.n) + (kind ? ' title="' + esc(kind) + '"' : "") + ' aria-pressed="' + lit.has(n.id + "|" + c.n) + '"');
        }).join("") + "</div>";
    }).join("");
    var room = $("main").clientWidth || width;
    var zoom = ui.zoom || Math.max(narrow() ? 1 : 0.6, Math.min(1, (room - 16) / width));
    ui.shownZoom = zoom;
    var focused = ui.focus && !!state.model;
    var scope = state.model ? '<div class="seg" role="group" aria-label="Scope"><button type="button" data-do="global"' + (focused ? ' aria-pressed="false"' : ' class="on" aria-pressed="true"') +
      '>Global</button><button type="button" data-do="focus"' + (focused ? ' class="on" aria-pressed="true"' : ' aria-pressed="false"') + ">This contract</button></div>" : "";
    var count = (active ? "Column " + state.model + "." + state.column + " · " : "") + graph.nodes.length + " of " + plural(ids.length, "contract");
    if (ui.filter) count += ", " + graph.nodes.filter(function (n) { return L.matches(data, n.id, ui.filter); }).length + " highlighted";
    var zoomButton = function (action, label, path) { return button("iconbtn", action, icon(path), ' id="z-' + action + '" aria-label="' + label + '" title="' + label + '"'); };
    var expandButton = graph.nodes.length ? button("iconbtn wide", "expandall", hoverAllOpen ? "Collapse all" : "Expand all",
      ' id="z-expandall" aria-pressed="' + hoverAllOpen + '" title="Show or hide the columns of every contract"') : "";
    var body = !graph.nodes.length
      ? '<div class="graph is-empty"><div class="empty"><p>No contract matches these filters.</p>' + button("secondary", "clear", "Clear filters") + "</div></div>"
      : '<div class="graph' + (active ? " col" : "") + '" role="img" aria-label="Lineage graph, one lane per ' + (depthMode ? "depth" : "layer") + '. The same information is available as text in the contract tree and the register.">' +
      '<div style="width:' + Math.ceil(width * zoom) + "px;height:" + Math.ceil(height * zoom) + 'px;margin:0 auto;overflow:hidden"><div class="canvas" style="width:' + width + "px;height:" + height + "px;transform:scale(" + zoom + ')"><svg aria-hidden="true" width="' + width + '" height="' + height + '">' + paths.join("") + "</svg>" +
      (depthMode ? "" : lanes.map(function (lane) {
        var n = graph.nodes.filter(function (x) { return (depthMode ? (depth[x.id] || 0) : x.layer) === lane; }).length;
        return '<div class="lane" style="left:' + X[lane] + 'px">' + (lane < 0 ? "No layer" : esc(L.layerLabel(data, lane))) + " · " + n + "</div>";
      }).join("")) +
      nodes + "</div></div></div>";
    return filterBar(scope, count) + body +
      '<div class="graphfoot"><span class="zoom">' +
      expandButton + zoomButton("zoomout", "Zoom out", ICONS.minus) + zoomButton("zoomin", "Zoom in", ICONS.plus) + zoomButton("reset", "Reset view", ICONS.reset) + "</span></div>";
  }

  /* Survol (ou focus clavier) d'un noeud du lineage : le noeud, tout ce dont il depend
     (amont, jusqu'aux sources) et tout ce qui depend de lui (aval, jusqu'aux produits)
     passent en avant, le reste s'efface — le +model+ de dbt, tables seulement.
     Survol d'une ligne de colonne : la colonne, tout ce qui l'alimente et tout ce
     qu'elle alimente, aretes de colonnes vives et lignes surlignees — un apercu de
     ce que le clic fixe. Les tables de la trace s'ouvrent au passage, pour ancrer
     les aretes sur les lignes plutot que sur les tetes. Chaque direction est
     fermee depuis l'element survole seulement : propager dans les deux sens
     depuis chaque noeud atteint remonterait les raws soeurs des contrats aval
     et, sur un catalogue dense, eclairerait la quasi-totalite des tables. */
  function lineageHover(graph) {
    var feed = {}, fed = {};
    hoverLinks.forEach(function (l) {
      (feed[l[1]] = feed[l[1]] || []).push(l[0]);
      (fed[l[0]] = fed[l[0]] || []).push(l[1]);
    });
    var colFeed = {}, colFed = {};
    hoverCols.forEach(function (e) {
      var a = e[0] + "|" + e[1], b = e[2] + "|" + e[3];
      (colFeed[b] = colFeed[b] || []).push(a);
      (colFed[a] = colFed[a] || []).push(b);
    });
    function closure(id, next) {
      var seen = new Set(), queue = [id];
      while (queue.length) {
        var cur = queue.pop();
        (next[cur] || []).forEach(function (x) { if (!seen.has(x)) { seen.add(x); queue.push(x); } });
      }
      return seen;
    }
    function each(selector, fn) { Array.prototype.forEach.call(graph.querySelectorAll(selector), fn); }
    function apply(id, col) {
      var near = new Set([id]);
      var nearCols = null;
      if (col) {
        nearCols = new Set([col]);
        closure(col, colFeed).forEach(function (x) { nearCols.add(x); });
        closure(col, colFed).forEach(function (x) { nearCols.add(x); });
        nearCols.forEach(function (k) { near.add(k.split("|")[0]); });
        /* Les tables de la trace s'ouvrent au passage : les aretes de colonnes s'ancrent
           sur leurs lignes, pas sur les tetes. Elles restent ouvertes ensuite — Collapse
           all les referme. Le re-rendu n'a lieu que si quelque chose s'ouvre ; apres lui,
           le survol se redeclenche sur le graphe frais et ne fait qu'eclairer. */
        var missing = [];
        near.forEach(function (t) { if (!(ui.expanded[t] !== undefined ? ui.expanded[t] : hoverLit.has(t))) missing.push(t); });
        if (missing.length) {
          missing.forEach(function (t) { ui.expanded[t] = true; });
          render();
          return;
        }
      } else {
        closure(id, feed).forEach(function (x) { near.add(x); });
        closure(id, fed).forEach(function (x) { near.add(x); });
      }
      graph.classList.add("hover");
      each(".node", function (n) { n.classList.toggle("hl", near.has(n.dataset.id)); });
      each("path.lk", function (p) { p.classList.toggle("hl", near.has(p.dataset.f) && near.has(p.dataset.t)); });
      each("path.cl", function (p) { p.classList.toggle("hl", !!nearCols && nearCols.has(p.dataset.a) && nearCols.has(p.dataset.b)); });
      each(".node .col", function (r) { r.classList.toggle("hl", !!nearCols && nearCols.has(r.closest(".node").dataset.id + "|" + r.dataset.column)); });
    }
    function clear() {
      graph.classList.remove("hover");
      each(".hl", function (el) { el.classList.remove("hl"); });
    }
    function nodeOf(target) { return target && target.closest ? target.closest(".node") : null; }
    /* Une ligne de colonne cache le survol du noeud : c'est elle qu'on veut lire. */
    function hovered(target) {
      var c = target && target.closest ? target.closest(".node .col") : null;
      if (c) { apply(c.dataset.model, c.dataset.model + "|" + c.dataset.column); return; }
      var n = nodeOf(target);
      if (n) apply(n.dataset.id, null);
    }
    graph.addEventListener("mouseover", function (e) { hovered(e.target); });
    graph.addEventListener("mouseout", function (e) { if (nodeOf(e.target) && !nodeOf(e.relatedTarget)) clear(); });
    graph.addEventListener("focusin", function (e) { hovered(e.target); });
    graph.addEventListener("focusout", function (e) { if (nodeOf(e.target) && !nodeOf(e.relatedTarget)) clear(); });
  }

  /* ---------- Trace ---------- */
  function traceView(id) {
    var t = data.tables[id];
    var list = '<div class="collist"><p style="font-weight:700;overflow-wrap:anywhere">' + esc(id) + "</p>" + t.cols.map(function (c) {
      return button("", "trace", "<span>" + esc(c.n).replace(/_/g, "_<wbr>") + (c.below || c.missing ? ' <span class="mark bad">!</span>' : "") + marks(c.marks) + "</span>" + (c.c ? level(c.c) : ""), attr("column", c.n) + ' aria-current="' + (c.n === state.column) + '"');
    }).join("") + "</div>";
    var tr = state.column && L.trace(data, id, state.column);
    if (!tr) return '<div class="trace">' + list + '<div class="grow"><p>Select a column to see what feeds it, down to the source systems.</p></div></div>';
    var html = '<div class="grow"><h2>' + esc(state.column) + "</h2>";
    if (tr.below) html += '<div class="alert" role="status"><strong>Forbidden classification.</strong> ' + esc(state.column + " is " + tr.declared + " but comes directly from " + tr.below + " data. A column cannot be classified below its sources.") + "</div>";
    html += "<p>Declared " + level(tr.declared) + " " + (tr.highest ? "highest level upstream " + level(tr.highest) : "no upstream column") + '</p><p class="mute">Read from top to bottom: the selected column, then everything it comes from.</p>';
    tr.steps.forEach(function (step, i) {
      html += panel("step." + id + "." + state.column + "." + step.layer, (i + 1) + ". " + step.layer, plural(step.rows.length, "column"),
        "<table><tbody>" + step.rows.map(function (r) {
          var from = r.from.length ? "From " + r.from.map(function (f) { return button("link", "jump", esc(f.table + "." + f.col), attr("model", f.table) + attr("column", f.col)); }).join(", ")
            : r.external.length ? "From source system " + esc(r.external.join(", ")) : r.logic === "create" ? "Created in this table" : "";
          return "<tr" + (r.selected ? ' class="selected"' : "") + ' id="t-' + esc(r.table + "." + r.col) + '" tabindex="-1"><td class="name">' + esc(r.col) + '<div class="mute" style="font-weight:400">' + esc(r.table) + (r.selected ? " (selected column)" : "") + "</div>" +
            (data.tables[r.table] ? tableIds(r.table).map(function (fqn) { return '<code class="tid">' + esc(fqn).replace(/\./g, ".<wbr>") + "</code>"; }).join("") : "") + "</td>" +
            '<td style="overflow-wrap:anywhere">' + (from ? "<div>" + from + "</div>" : "") + '<div lang="fr">' + esc(r.how) + "</div></td>" +
            '<td class="meta">' + (r.level ? level(r.level) : "") + marks(r.marks) + missing(r.missing) + "<div><small>" + esc(pii(r.pii)) + "</small></div><div><small>" + esc(LOGIC_TEXT[r.logic] || "") + "</small></div>" +
            (tr.below && !r.selected && r.level > tr.declared && r.level !== "TBD" ? '<span class="mark bad">Higher than selected</span>' : "") + "</td></tr>";
        }).join("") + "</tbody></table>", true);
    });
    html += '<p class="row">' + (t.queries.length ? button("secondary", "query", "Query data") : "") + button("secondary", "copylink", "Copy link") + '<span id="copied" aria-live="polite"></span></p></div>';
    return '<div class="trace">' + list + html + "</div>";
  }

  /* ---------- Panneaux ---------- */
  function sidePanel() {
    if (ui.side === "business") return '<div class="row spread"><h2>Business context</h2>' + button("secondary", "business", "Close") + '</div><div lang="fr">' + data.business + "</div>";
    var setting = function (key, label, help) {
      return button("setting", "toggle", "<span><strong>" + label + "</strong><small>" + help + "</small></span><span>" + (ui[key] ? "On" : "Off") + "</span>", attr("key", key) + ' aria-pressed="' + ui[key] + '"');
    };
    var profiles = data.profiles && data.profiles.length > 1 ? data.profiles : [];
    return '<div class="row spread"><h2>Settings</h2>' + button("secondary", "settings", "Close") + "</div><p></p>" +
      setting("ai", "AI powered view", "Adds an AI view tab.") + setting("classFilter", "Data filter", "Personal data, C3, markings.") + setting("sql", "Show SQL", "For data engineers.") +
      setting("treeRaw", "Source layer in tree", "Show the first-layer contracts in the left bar, business flow view only.") +
      '<h3>Group contracts by</h3>' + '<div class="themes">' + L.GROUPS.map(function (g) {
        var labels = L.layersOf(data).map(function (_, i) { return L.layerLabel(data, i); }).join(" / ");
        return button("", "setgroupdefault", g === "layer" ? (labels ? "Layers (" + esc(labels) + ")" : "Layers") : "Business flows", attr("group", g) + ' aria-pressed="' + (ui.groupDefault === g) + '"');
      }).join("") + '</div><p class="mute">Default grouping of the register and the left bar. The ?group= URL parameter overrides it.</p>' +
      (profiles.length ? "<h3>Profile</h3>" + '<div class="themes">' + profiles.map(function (p) {
        return button("", "profile", esc(p === "steward" ? "Data steward" : "Analyst"), attr("profile-id", p) + ' aria-pressed="' + (ui.profile === p) + '"');
      }).join("") + '</div><p class="mute">Adds the Trace tab for data stewards. The home page is the same for both profiles; an analyst opening a Trace link gets a 404.</p>' : "");
  }

  function queryDialog(index) {
    var queries = data.tables[state.model].queries;
    var q = queries[index] || queries[0];
    $("query").innerHTML = '<div class="row spread"><h2>Query ' + esc(state.model) + "</h2>" + button("secondary", "closequery", "Close") + "</div>" +
      (queries.length > 1 ? '<p><label>Table <select id="querytable">' + queries.map(function (x, i) { return '<option value="' + i + '"' + (x === q ? " selected" : "") + ">" + esc(x.table) + "</option>"; }).join("") + "</select></label></p>" : "") +
      "<p><strong>" + esc(data.db) + "</strong> " + esc(q.fqn) + "</p>" +
      (flagged(state.model).length ? '<div class="alert" role="status"><strong>' + (demo ? "Demo." : "Forbidden classification.") + "</strong> " + plural(flagged(state.model).length, "column") +
        " of this contract " + (flagged(state.model).length === 1 ? "is " : "are ") + (demo ? "intentionally " : "") + "classified below the source; the starting query serves the data as it is. Fix the contract before trusting " + (demo ? "a real" : "the") + " result.</div>" : "") +
      (q.sql ? '<pre id="sql">' + esc(q.sql) + "</pre>" : '<div class="alert">No query is proposed: every column of this table is restricted.</div>') +
      (q.excluded.length ? "<p>Left out of the query: " + esc(q.excluded.map(function (e) { return e.col + " (" + e.why + ")"; }).join(", ")) + ".</p>" : "") +
      '<p class="row">' + (q.sql ? button("primary", "copysql", "Copy query") : "") + (q.url ? '<a class="secondary" href="' + esc(q.url) + '" target="_blank" rel="noopener">Open in ' + esc(data.db) + "</a>" : "") + '<span id="sqlcopied" aria-live="polite"></span></p>';
  }

  function copy(text, target, done) {
    var fail = function () { $(target).textContent = "Copy is blocked here. Select the text and copy it."; };
    try { navigator.clipboard.writeText(text).then(function () { $(target).textContent = done; }, fail); } catch (e) { fail(); }
  }

  /* ---------- Rendu ---------- */
  /* ---------- Recherche ---------- */
  function columnOf(hit) { return L.column(data, hit.table, hit.name); }
  function marked(text, terms, width) {
    return S.snippet(text, terms, width).map(function (p) { return p[1] ? "<mark>" + esc(p[0]) + "</mark>" : esc(p[0]); }).join("");
  }
  function excerpt(hit, terms, width) {
    if (hit.kind === "column") return marked(columnOf(hit).d, terms, width);
    var t = data.tables[hit.table];
    var texts = [t.parts.purpose, t.parts.usage, t.parts.limitations, t.fqn].filter(Boolean);
    var best = texts.filter(function (text) { return S.snippet(text, terms, width).some(function (p) { return p[1]; }); })[0];
    return marked(best || texts[0], terms, width);
  }
  function where(hit) { return L.layerLabel(data, L.layerOf(data, hit.table)) + " · " + data.tables[hit.table].team; }

  function option(i, action, extra, body) {
    return '<div role="option" id="opt-' + i + '" aria-selected="false" data-do="' + action + '"' + extra + ">" + body + "</div>";
  }
  function paletteHtml(text) {
    var found = S.query(data, text, {});
    var n = 0, html = "";
    var contracts = found.items.filter(function (x) { return x.kind === "contract"; }).slice(0, 5);
    var columns = found.items.filter(function (x) { return x.kind !== "contract"; }).slice(0, 8);
    if (contracts.length) {
      html += '<div role="presentation" class="section">Contracts</div>' + contracts.map(function (x) {
        return option(n++, "open", attr("model", x.table), "<strong>" + esc(x.table) + '</strong> <span class="mute">' + esc(where(x)) + "</span>");
      }).join("");
    }
    if (columns.length) {
      html += '<div role="presentation" class="section">Columns</div>' + columns.map(function (x) {
        if (x.kind === "group") return option(n++, "seegroup", attr("column", x.name), "<strong>" + esc(x.name) + '</strong> <span class="mute">in ' + x.members.length + " contracts</span>");
        var c = columnOf(x);
        return option(n++, "result", attr("model", x.table) + attr("column", x.name),
          "<strong>" + esc(x.name) + '</strong> <span class="mute">' + esc(x.table) + "</span> " + level(c.c) + '<span class="excerpt" lang="fr">' + excerpt(x, found.terms, 80) + "</span>");
      }).join("");
    }
    var all = n;
    html += option(n++, "seeall", "", found.total ? "See all " + plural(found.total, "result") : "No result. Open the search page");
    return { html: html, count: n, all: all, total: found.total };
  }
  function highlight() {
    var options = $("palette").querySelectorAll('[role="option"]');
    Array.prototype.forEach.call(options, function (el, i) { el.setAttribute("aria-selected", String(i === ui.choice)); });
    if (options[ui.choice]) {
      $("search").setAttribute("aria-activedescendant", options[ui.choice].id);
      if (ui.moved) options[ui.choice].scrollIntoView({ block: "nearest" });
    }
  }
  function openPalette() {
    var text = $("search").value;
    if (!text.trim()) { closePalette(); return; }
    ui.palette = paletteHtml(text);
    ui.choice = ui.palette.all;
    ui.moved = false;
    $("palette").innerHTML = ui.palette.html;
    $("palette").hidden = false;
    $("palette").scrollTop = 0;
    $("search").setAttribute("aria-expanded", "true");
    $("status").textContent = plural(ui.palette.total, "result");
    highlight();
  }
  function closePalette() {
    ui.palette = null;
    $("palette").hidden = true;
    $("palette").innerHTML = "";
    $("search").setAttribute("aria-expanded", "false");
    $("search").removeAttribute("aria-activedescendant");
  }
  function focusOn(id) { var el = document.getElementById(id); if (el) el.focus(); }
  function announce() {
    if (state.view === "search") $("status").textContent = plural(S.query(data, state.q, state).total, "result");
    else if ($("count")) $("status").textContent = $("count").textContent;
  }
  /* Menus de filtre : un seul ouvert ; fermes au clic dehors, a Echap et quand le focus en sort. */
  function closeMenus(except) {
    Object.keys(ui.open).forEach(function (k) { if (k.indexOf("menu-") === 0) ui.open[k] = false; });
    Array.prototype.forEach.call(document.querySelectorAll("details.menu[open]"), function (m) {
      if (m === except) ui.open[m.dataset.key] = true;
      else m.open = false;
    });
  }
  /* Panneau d'un menu : ouvert du cote du bouton ou il tient dans l'ecran. Les boutons changent
     de cote selon la vue (lineage sans contrat : a gauche ; avec contrat : a droite), un cote fixe
     en CSS sortirait de l'ecran dans l'un des deux cas. Le petit ecran reprend la regle CSS pleine largeur. */
  function placeMenu(menu) {
    var pop = menu.querySelector(".pop");
    if (!pop) return;
    if (narrow()) { pop.style.left = ""; pop.style.right = ""; return; }
    var btn = menu.querySelector("summary").getBoundingClientRect();
    pop.style.left = "0";
    pop.style.right = "auto";
    var w = pop.getBoundingClientRect().width;
    if (window.innerWidth - btn.left < w && btn.right >= w) {
      pop.style.left = "auto";
      pop.style.right = "0";
    }
  }
  function seeAll(type) {
    var text = $("search").value;
    closePalette();
    ui.limit = PAGE;
    go({ model: null, column: null, view: "search", q: text, type: type, layer: [], team: [], sens: [] });
    $("search").blur();
    focusOn("results-title");
    announce();
  }
  function refine(patch) {
    ui.limit = PAGE;
    go(patch, true);
    announce();
  }
  /* Fiche du contrat, ligne de la colonne depliee et visible. */
  function reveal() {
    if (state.view !== "info" || !state.model || !state.column) return;
    ui.rows[state.model + "." + state.column] = true;
    ui.open.columns = true;
    render();
    var row = document.getElementById("c-" + state.model + "." + state.column);
    if (row) { row.scrollIntoView({ block: "center" }); row.querySelector("button").focus({ preventScroll: true }); }
  }
  function openColumn(model, column) {
    closePalette();
    $("search").blur();
    go({ model: model, column: column, view: "info" });
    reveal();
  }

  function hitHtml(hit, terms) {
    var column = hit.kind === "column";
    var c = column ? columnOf(hit) : null;
    var title = column ? button("link", "result", esc(hit.name), attr("model", hit.table) + attr("column", hit.name)) + ' <span class="mute">' + esc(hit.table) + "</span> " + level(c.c) + " <small>" + esc(pii(c.pii)) + "</small> " + marks(c.marks)
      : button("link", "open", esc(hit.table), attr("model", hit.table)) + ' <span class="mute">contract · ' + esc(where(hit)) + "</span>";
    return '<div class="hit">' + title + '<div class="excerpt" lang="fr">' + excerpt(hit, terms, 180) + "</div></div>";
  }
  function facetBox(name, title, values, counts) {
    var rows = values.filter(function (v) { return counts[v[0]] || state[name].indexOf(v[0]) >= 0; });
    if (!rows.length) return "";
    return "<fieldset><legend>" + title + "</legend>" + rows.map(function (v) {
      var id = "f-" + name + "-" + v[0];
      return '<label><input type="checkbox" id="' + esc(id) + '"' + attr("facet", name) + ' value="' + esc(v[0]) + '"' + (state[name].indexOf(v[0]) >= 0 ? " checked" : "") + "> " +
        esc(v[1]) + ' <span class="mute">' + (counts[v[0]] || 0) + "</span></label>";
    }).join("") + "</fieldset>";
  }
  function searchView() {
    var found = S.query(data, state.q, state);
    var teams = ids.map(function (id) { return data.tables[id].team; }).filter(function (t, i, all) { return all.indexOf(t) === i; }).sort();
    var filtered = state.layer.length + state.team.length + state.sens.length + state.source.length > 0;
    /* Sur petit ecran les filtres sont replies, sinon ils repoussent les resultats hors de vue. */
    var openFacets = ui.open.facets === undefined ? !window.matchMedia("(max-width:900px)").matches : ui.open.facets;
    var chosen = state.layer.length + state.team.length + state.sens.length + state.source.length;
    var html = '<div class="page"><h1 id="results-title" tabindex="-1">' + (state.q.trim()
      ? plural(found.total, "result") + " for “" + esc(state.q) + "”"
      : found.total ? plural(found.total, "result") + " (filtered)" : "Search") + "</h1>" +
      '<div class="row types">' + TYPES.map(function (t) {
        return button("pill", "type", t[1] + " " + found.counts[t[0]], ' id="type-' + t[0] + '"' + attr("type", t[0]) + ' aria-pressed="' + (state.type === t[0]) + '"');
      }).join("") + '</div><div class="search"><details class="facets"' + attr("key", "facets") + (openFacets ? " open" : "") + "><summary>Filters" + (chosen ? " (" + chosen + ")" : "") + "</summary>" +
      facetBox("layer", "Layer", L.layersOf(data).map(function (_, i) { var l = L.layerLabel(data, i); return [l, l]; }), found.facets.layer) +
      facetBox("team", "Team", teams.map(function (t) { return [t, t]; }), found.facets.team) +
      facetBox("source", "Source", L.sourcesOf(data).map(function (s) { return [s, s]; }), found.facets.source) +
      facetBox("sens", "Sensitivity", SENSITIVITY, found.facets.sens) +
      (filtered ? "<p>" + button("link", "unfilter", "Remove filters") + "</p>" : "") + '</details><div class="grow">';
    if (!found.total) {
      return html + "<p>" + (state.q.trim() ? "No result." + (filtered ? " Try removing the filters." : " Check the spelling or try another word.") : "Type a word in the search field, then press Enter.") + "</p></div></div></div>";
    }
    html += '<ul class="results">' + found.items.slice(0, ui.limit).map(function (item) {
      if (item.kind !== "group") return "<li>" + hitHtml(item, found.terms) + "</li>";
      var open = !!ui.groups[item.name];
      return "<li>" + button("link group", "group", (open ? "▾ " : "▸ ") + esc(item.name) + ", in " + item.members.length + " contracts", ' id="' + esc("g-" + item.name) + '"' + attr("column", item.name) + ' aria-expanded="' + open + '"') +
        (open ? item.members.map(function (m) { return hitHtml(m, found.terms); }).join("") : "") + "</li>";
    }).join("") + "</ul>";
    if (found.items.length > ui.limit) html += "<p>" + button("secondary", "more", "Show more") + "</p>";
    return html + "</div></div></div>";
  }

  // Vue AI (demo) : la reponse vient de la Pages Function /api/ask, protegee par une
  // authentification Basic — le navigateur ouvre sa popup au premier refus, puis la retient.
  function aiResult() {
    if (ui.asking) return '<p>Asking the model…</p>';
    if (ui.aiError) return "<p>" + esc(ui.aiError) + "</p>";
    if (ui.answer === null) return "";
    var html = "<h2>Answer</h2>" + L.mdAnswer(data, ui.answer);
    if (ui.sources && ui.sources.length) {
      html += "<h2>Sources</h2><ul>" + ui.sources.map(function (s) {
        var rel = L.relatedOf(data, s.table);
        var line = "<li>" + button("link", "open", esc(s.table), attr("model", s.table)) +
          (s.columns && s.columns.length ? " — " + s.columns.map(esc).join(", ") : "");
        if (rel.up.length) {
          line += '<br><span class="mute">fed by: ' +
            rel.up.map(function (u) { return button("link", "open", esc(u), attr("model", u)); }).join(", ") + "</span>";
        }
        if (rel.down.length) {
          line += '<br><span class="mute">feeds: ' +
            rel.down.map(function (d) { return button("link", "open", esc(d), attr("model", d)); }).join(", ") + "</span>";
        }
        return line + "</li>";
      }).join("") + "</ul>";
    }
    return html;
  }

  /* Page 404 in-app, meme contenu que 404.html : pour la vue Trace atteinte par un analyste
     sans rechargement (le garde-fou serveur couvre l'acces direct par URL). */
  function notFoundView() {
    return '<div class="page nf"><div class="code" aria-hidden="true">404</div><h1>Page not found</h1>' +
      '<p>This view does not exist for your profile. The Trace view belongs to data stewards.</p>' +
      '<p>' + button("primary", "home", "Back to the catalog") + "</p></div>";
  }

  function render() {
    if (state.view === "ai" && !ui.ai) state.view = "info";
    /* La vitrine n'affiche aucune donnee des contrats : le bandeau de sous-corpus (noms,
       compteurs) n'y parait pas. Il reste visible sur toutes les vues du catalogue. */
    if (data.corpus) $("corpus").hidden = !state.model && state.view === "info";
    /* La vue Trace est l'outil du steward : un analyste qui y arrive sans rechargement
       (bascule de profil, lien ancien en file://) voit la page 404 ; en acces direct par
       URL, c'est le garde-fou serveur (functions/[[path]].js) qui repond 404. */
    var denied = state.view === "trace" && ui.profile !== "steward";
    /* Sans contrat, le premier onglet est le registre ; l'accueil (?) n'est l'onglet d'aucune vue. */
    var views = L.viewsFor(data, ui.profile, !!state.model, ui.ai);
    /* La vitrine ne rend ni la barre ni les onglets : ses boutons d'entree suffisent, et
       l'onglet Trace ne doit pas trahir le profil du steward sur une page identique
       pour tous — ni a l'ecran ni dans le DOM. */
    var vitrine = !state.model && state.view === "info";
    document.querySelector(".bar").hidden = vitrine;
    $("tabs").innerHTML = vitrine ? "" : views.map(function (v) { return button("", "view", v[1], attr("view", v[0]) + (state.view === v[0] ? ' aria-current="page"' : "")); }).join("");
    /* Les filtres Source / Data ne servent que sur la fiche (info) : ni lineage, ni trace, ni recherche. */
    $("filters").innerHTML = state.model && state.view !== "lineage" && state.view !== "search" && state.view !== "trace" && state.view !== "metrics" ? sourceMenu() + dataMenu() : "";
    if (state.view === "search" && document.activeElement !== $("search")) $("search").value = state.q;

    var tree = $("tree");
    var treeScroll = tree.scrollTop;
    /* La barre de gauche s'affiche sur les pages contrat et sur le registre. */
    tree.hidden = denied || state.view === "metrics" || !(state.model || state.view === "contracts");
    if (!tree.hidden) {
      var list = shown();
      var layerIds = L.layersOf(data);
      var rawIndex = layerIds.length ? 0 : -1;  /* couche source = premiere couche (ADR-0001) */
      var treeBody;
      /* Un groupe de couche de l'arbre ; le reglage treeRaw masque Sources dans les deux modes. */
      var layerDetails = function (layer) {
        var group = inLayer(list, layer);
        var open = ui.filter || ui.open["tree" + layer] !== false;
        return "<details" + attr("key", "tree" + layer) + (open ? " open" : "") + "><summary><span>" + (layer < 0 ? "No layer" : L.layerLabel(data, layer)) + "</span><span>" + group.length + "</span></summary>" +
          group.map(function (id) { return button("", "open", esc(id), attr("model", id) + ' aria-current="' + (id === state.model) + '"'); }).join("") + "</details>";
      };
      if (state.group === "flow") {
        /* Vue flux : les flux metiers ; le groupe Sources n'apparait que si treeRaw est on. */
        treeBody = (ui.treeRaw && rawIndex >= 0 ? layerDetails(rawIndex) : "") + L.flowsOf(data).map(function (f) {
          var group = list.filter(function (id) { return L.flowOf(data, id) === f.id; });
          if (!group.length) return "";
          var open = ui.filter || ui.open["treeflow" + f.id] !== false;
          return "<details" + attr("key", "treeflow" + f.id) + (open ? " open" : "") + "><summary><span>" + esc(f.id) + "</span><span>" + group.length + "</span></summary>" +
            group.map(function (id) { return button("", "open", esc(id), attr("model", id) + ' aria-current="' + (id === state.model) + '"'); }).join("") + "</details>";
        }).join("");
      } else {
        /* Vue par couche : toutes les couches, toujours — le reglage treeRaw ne porte que sur la vue flux.
           Les contrats libres (sans couche) ferment la marche dans un groupe "No layer". */
        var laneList = layerIds.map(function (_, layer) { return layer; });
        if (list.some(function (id) { return L.layerOf(data, id) < 0; })) laneList.push(-1);
        treeBody = laneList.map(layerDetails).join("");
      }
      tree.innerHTML = button("secondary treetoggle", "tree", "Contracts", 'id="treetoggle" aria-expanded="' + !!ui.tree + '"') + treeBody + (list.length ? "" : "<p>No contract matches. " + button("link", "clear", "Clear filters") + "</p>");
      tree.scrollTop = treeScroll;
      tree.classList.toggle("closed", !ui.tree);
    }

    var side = $("side");
    side.hidden = !ui.side;
    side.innerHTML = ui.side ? sidePanel() : "";
    document.querySelector('header [data-do="settings"]').setAttribute("aria-expanded", ui.side === "settings");

    var main = $("main");
    var scroll = main.scrollTop;
    main.className = state.view === "lineage" ? "fill" : "";
    if (state.view === "lineage") {
      var graph = main.querySelector(".graph");
      var at = graph ? [graph.scrollLeft, graph.scrollTop] : [0, 0];
      main.innerHTML = lineageView();
      main.querySelector(".graph").scrollLeft = at[0];
      main.querySelector(".graph").scrollTop = at[1];
      /* Le survol s'applique dans les deux scopes : en mode This contract, il distingue
         les voisins directs du noeud survole au sein du sous-graphe deja affiche. */
      lineageHover(main.querySelector(".graph"));
    } else if (state.view === "ai") {
      main.innerHTML = '<div class="page"><h1>AI view</h1><label for="ask">Your question about the contracts</label><textarea id="ask" rows="3">' + esc(ui.ask) + "</textarea><p>" + button("primary", "ask", ui.asking ? "Asking…" : "Ask") + "</p>" +
        aiResult() + "</div>";
    } else if (state.view === "metrics") {
      main.innerHTML = metricsView();
    } else if (state.view === "search") {
      main.innerHTML = searchView();
    } else if (state.view === "home") {
      main.innerHTML = dashboardView();
    } else if (state.view === "contracts") {
      main.innerHTML = register();
    } else if (state.view === "trace") {
      main.innerHTML = denied ? notFoundView() : state.model ? traceView(state.model) : '<div class="page"><div><h1>Trace</h1><p class="mute">Pick a column to review, or open any contract from ' +
        button("link", "contracts", "All contracts") + ".</p></div>" + reviewPanels(true) + "</div>";
    } else {
      main.innerHTML = state.model ? info(state.model) : homeView();
    }
    if (state.view === "metrics" || state.view === "info" || state.view === "home" || state.view === "trace" || state.view === "search" || state.view === "contracts") main.scrollTop = scroll;
    document.title = denied ? "404 — dataprodex" : (state.model ? state.model + " | " : "") + "dataprodex";
  }

  function toggleSide(name) {
    var opened = ui.side !== name;
    ui.side = opened ? name : null;
    render();
    var next = opened ? $("side").querySelector("button") : document.querySelector('header [data-do="' + name + '"]');
    if (next) next.focus();
  }

  var actions = {
    home: function () { ui.filter = ""; $("search").value = ""; closePalette(); go({ model: null, column: null, view: "info" }); },
    /* Entrer dans le catalogue sous un profil choisi depuis la vitrine : le choix devient
       le profil memoire, et chacun tombe sur son tableau de bord (?view=home). */
    homeas: function (el) {
      ui.profile = el.dataset.profileId;
      store("profile", ui.profile);
      go({ model: null, column: null, view: "home" });
    },
    view: function (el) { go({ view: el.dataset.view }); },
    tree: function () { ui.tree = !ui.tree; render(); },
    open: function (el) { ui.tree = false; if (ui.palette) { closePalette(); $("search").blur(); } go({ model: el.dataset.model, column: null, view: state.view === "ai" || state.view === "search" || state.view === "contracts" || state.view === "metrics" || !state.model ? "info" : state.view }); },
    metric: function (el) {
      var key = el.dataset.metric;
      var m = data.metrics.filter(function (x) { return L.metricKey(x) === key; })[0];
      var dims = m && m.compose ? data.composer[m.compose].dims : [];
      var date = dims.filter(function (d) { return /^date/i.test(d.t); })[0];
      var patch = L.selection(data, [key], date ? [date.n] : []);
      patch.view = "metrics"; patch.metric = key; patch.column = null;
      go(patch);
    },
    /* Une couche du bloc « Personal data along the lineage » ouvre le registre reduit a elle. */
    layercontracts: function (el) { go({ model: null, column: null, view: "contracts", layer: [el.dataset.layer] }); },
    contracts: function () { go({ model: null, column: null, view: "contracts" }); },
    alllayers: function () { go({ view: "contracts", layer: [] }, true); },
    /* Reglage Settings : groupement par defaut, memorise et applique tout de suite. */
    setgroupdefault: function (el) { ui.groupDefault = el.dataset.group; store("group", ui.groupDefault); go({ group: ui.groupDefault }, true); },
    /* Choisir son profil garde la page courante ; le focus revient sur le bouton presse. */
    profile: function (el) {
      ui.profile = el.dataset.profileId;
      store("profile", ui.profile);
      render();
      var again = document.querySelector('#side [data-do="profile"][data-profile-id="' + ui.profile + '"]');
      if (again) again.focus();
    },
    clear: function () { go({ show: "", source: [] }, true); focusOn("menu-source"); announce(); },
    unsource: function (el) { var gone = el.dataset.value; go({ source: state.source.filter(function (x) { return x !== gone; }) }, true); focusOn("menu-source"); announce(); },
    unshow: function () { go({ show: "" }, true); focusOn("menu-show"); announce(); },
    result: function (el) { openColumn(el.dataset.model, el.dataset.column); },
    seeall: function () { seeAll("all"); },
    seegroup: function (el) { ui.groups[el.dataset.column] = true; seeAll("columns"); },
    type: function (el) { refine({ type: el.dataset.type }); focusOn("type-" + el.dataset.type); },
    group: function (el) { ui.groups[el.dataset.column] = !ui.groups[el.dataset.column]; render(); focusOn(el.id); },
    more: function () {
      var first = ui.limit;
      ui.limit += PAGE;
      render();
      var next = document.querySelectorAll(".results>li")[first];
      if (next) next.querySelector("button").focus();
    },
    unfilter: function () { refine({ layer: [], team: [], sens: [], source: [] }); focusOn("type-" + state.type); },
    row: function (el) { var k = state.model + "." + el.dataset.column; ui.rows[k] = !ui.rows[k]; render(); },
    /* Depuis un accueil, data-model porte le contrat ; depuis une fiche, c'est le contrat courant. */
    trace: function (el) { go({ model: el.dataset.model || state.model, column: el.dataset.column || null, view: "trace" }); },
    lineage: function (el) { ui.expanded = {}; go({ model: el.dataset.model || state.model, column: el.dataset.column || null, view: "lineage" }); },
    jump: function (el) {
      var row = document.getElementById("t-" + el.dataset.model + "." + el.dataset.column);
      if (row) { row.closest("details").open = true; row.focus(); row.scrollIntoView({ block: "center" }); }
    },
    /* Clic sur un noeud du graphe : la fiche du contrat, pas seulement un changement de focus. */
    node: function (el) { go({ model: el.dataset.model, column: null, view: "info" }); },
    expand: function (el) { ui.expanded[el.dataset.model] = el.getAttribute("aria-expanded") !== "true"; render(); },
    /* Deplier tout le graphe : les aretes de colonnes du survol s'ancrent alors sur les lignes. */
    expandall: function () {
      hoverNodes.forEach(function (id) { ui.expanded[id] = !hoverAllOpen; });
      render();
    },
    litcolumn: function (el) {
      var same = state.model === el.dataset.model && state.column === el.dataset.column;
      var keepFocus = ui.focus, keepZoom = ui.zoom;
      go({ model: el.dataset.model, column: same ? null : el.dataset.column });
      ui.focus = keepFocus; ui.zoom = keepZoom; ui.expanded = {};
      render();
    },
    global: function () { ui.focus = false; ui.zoom = 0; render(); },
    focus: function () { ui.focus = true; ui.zoom = 0; render(); },
    zoomin: function () { ui.zoom = Math.min(1.3, ui.shownZoom + 0.15); render(); },
    zoomout: function () { ui.zoom = Math.max(0.45, ui.shownZoom - 0.15); render(); },
    reset: function () { ui.expanded = {}; ui.zoom = 0; go({ column: null }); },
    settings: function () { toggleSide("settings"); },
    business: function () { toggleSide("business"); },
    toggle: function (el) {
      var key = el.dataset.key;
      ui[key] = !ui[key];
      store(key, ui[key]);
      if (key === "classFilter" && !ui[key]) ui.filter = "";
      render();
    },
    query: function () { queryDialog(0); $("query").showModal(); },
    closequery: function () { $("query").close(); },
    copysql: function () { copy($("sql").textContent, "sqlcopied", "Query copied"); },
    copylink: function () { copy(location.href, "copied", "Link copied"); },
    usemetric: function (el) {
      var picked = (state.pick || []).filter(function (k) { return k !== el.dataset.metric; });
      var next = L.selection(data, [el.dataset.metric].concat(picked), state.by, state.grain, state.where, state.is);
      if (next.pick.length === 1) next = L.selection(data, next.pick);
      go(next, true);
      $("composer").scrollIntoView();
      focusOn("q-pick-" + el.dataset.metric);
    },
    copycomposed: function () { copy(L.composeSql(data, composed()), "composed", "Query copied"); },
    copyid: function (el) { copy(el.dataset.fqn, "idcopied", "Table ID copied"); },
    ask: function () {
      ui.ask = $("ask").value;
      var question = ui.ask.trim();
      if (!question || ui.asking) return;
      ui.asking = true; ui.answer = null; ui.sources = null; ui.aiError = null; render();
      fetch("/api/ask", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ question: question }) })
        .then(function (res) {
          return res.json().then(function (payload) { return { status: res.status, payload: payload }; })
            .catch(function () { return { status: res.status, payload: {} }; });
        })
        .then(function (out) {
          ui.asking = false;
          if (out.status === 200) { ui.answer = out.payload.answer || ""; ui.sources = out.payload.sources || []; }
          else if (out.status === 401) ui.aiError = "Password refused. Reload the page and ask again: the browser will show its password prompt.";
          else if (out.status === 429) ui.aiError = out.payload.error || "Rate limit reached, retry in a minute.";
          else ui.aiError = out.payload.error || ("AI unavailable (HTTP " + out.status + "). The demo needs the /api/ask function, deployed with make publish-v2.");
          render();
        })
        .catch(function () {
          ui.asking = false;
          ui.aiError = "AI unavailable: the page must be served over HTTP(S) with the demo function /api/ask deployed.";
          render();
        });
    },
  };

  document.addEventListener("click", function (event) {
    var el = event.target.closest("[data-do]");
    if (!el || !actions[el.dataset.do]) return;
    var main = $("main");
    var before = state.view + "|" + state.model + "|" + state.metric;
    var id = el.id, model = el.dataset.model;
    actions[el.dataset.do](el);
    /* Le declencheur, detruit par le re-rendu, laissait le focus au body. Ordre de restitution :
       le meme element re-rendu (ligne depliee), la tete de la nouvelle vue, le noeud du graphe. */
    var focused = document.activeElement;
    if (focused && focused !== document.body && focused.isConnected) return;
    if (id) { var again = document.getElementById(id); if (again) { again.focus(); return; } }
    if (state.view + "|" + state.model + "|" + state.metric !== before) {
      var head = main.querySelector("h1") || document.getElementById("results-title");
      if (head) { head.setAttribute("tabindex", "-1"); head.focus(); return; }
    }
    if (model) {
      var node = main.querySelector('[data-do="node"][data-model="' + model + '"]');
      if (node) node.focus();
    }
  });
  document.addEventListener("click", function (event) {
    var inside = event.target.closest("details.menu");
    if (!inside || event.target.closest("summary")) closeMenus(inside);
  }, true);
  document.addEventListener("focusout", function (event) {
    var inside = event.target.closest && event.target.closest("details.menu");
    if (inside && event.relatedTarget && !inside.contains(event.relatedTarget)) closeMenus();
  });
  document.addEventListener("keydown", function (event) {
    var open = event.key === "Escape" && document.querySelector("details.menu[open]");
    if (!open) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    closeMenus();
    open.querySelector("summary").focus();
  });
  /* "toggle" ne remonte pas : capture. */
  document.addEventListener("toggle", function (event) {
    var key = event.target.dataset && event.target.dataset.key;
    if (key) ui.open[key] = event.target.open;
    if (event.target.open && event.target.classList && event.target.classList.contains("menu")) placeMenu(event.target);
  }, true);
  document.addEventListener("change", function (event) {
    if (event.target.id === "querytable") queryDialog(Number(event.target.value));
    if (event.target.name === "show") { var id = event.target.id; go({ show: event.target.value }, true); focusOn(id); announce(); }
  });
  var returnFocus = null;
  $("search").addEventListener("input", openPalette);
  $("search").addEventListener("focus", function (event) {
    if (event.relatedTarget) returnFocus = event.relatedTarget;
    openPalette();
  });
  $("search").addEventListener("blur", closePalette);
  /* Le clic dans le panneau ne doit pas retirer le focus du champ avant d'agir. */
  $("palette").addEventListener("mousedown", function (event) { event.preventDefault(); });
  $("search").addEventListener("keydown", function (event) {
    if (event.key === "Escape") {
      event.preventDefault();
      closePalette();
      if (returnFocus && returnFocus.isConnected) returnFocus.focus();
      else $("search").blur();
      return;
    }
    if (!ui.palette) {
      if (event.key === "ArrowDown" || event.key === "Enter") { event.preventDefault(); openPalette(); }
      return;
    }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      /* Depuis "See all" (derniere ligne), bas reboucle sur le premier et haut remonte d'un cran. */
      ui.choice = (ui.choice + (event.key === "ArrowDown" ? 1 : -1) + ui.palette.count) % ui.palette.count;
      ui.moved = true;
      highlight();
    } else if (event.key === "Enter") {
      event.preventDefault();
      var chosen = document.getElementById("opt-" + ui.choice);
      if (chosen) chosen.click();
    }
  });
  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape" && ui.side && !$("query").open && event.target !== $("search")) { event.preventDefault(); toggleSide(ui.side); }
  });
  document.addEventListener("keydown", function (event) {
    var combo = (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k";
    var typing = /^(INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName) || event.target.isContentEditable;
    if (!combo && (event.key !== "/" || typing || event.ctrlKey || event.metaKey || event.altKey)) return;
    if ($("query").open) return;
    event.preventDefault();
    if (document.activeElement !== $("search")) {
      returnFocus = document.activeElement === document.body ? null : document.activeElement;
      $("search").focus();
    }
    $("search").select();
  });
  document.addEventListener("change", function (event) {
    var kind = event.target.dataset && event.target.dataset.compose;
    if (!kind) return;
    var value = event.target.value, id = event.target.id;
    var next = { pick: composed().pick || [], by: state.by || [], grain: state.grain, where: state.where, is: state.is };
    if (kind === "pick" || kind === "by") next[kind] = next[kind].filter(function (v) { return v !== value; }).concat(event.target.checked ? [value] : []);
    else next[kind] = value;
    if (kind === "where") next.is = "";
    var patch = L.selection(data, next.pick, next.by, next.grain, next.where, next.is);
    patch.metric = state.metric;
    go(patch, true);
    focusOn(id);
  });
  document.addEventListener("change", function (event) {
    var name = event.target.dataset && event.target.dataset.facet;
    if (!name) return;
    var value = event.target.value;
    var patch = {};
    patch[name] = state[name].filter(function (v) { return v !== value; }).concat(event.target.checked ? [value] : []);
    var id = event.target.id;
    refine(patch);
    focusOn(id);
  });
  window.addEventListener("popstate", function () {
    state = L.parseUrl(data, location.search);
    if (ui.classFilter && (state.view === "lineage" || state.view === "contracts")) ui.filter = state.show;
    closeMenus();
    /* Retour sur une URL ?as=steward : le profil suit l'URL, pas la memoire. */
    ui.profile = L.resolveProfile(data, location.search, stored("profile", null));
    ui.expanded = {};
    closePalette();
    render();
    reveal();
  });
  render();
  reveal();
})();
