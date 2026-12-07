/* Fonctions pures du catalogue v2 (aucun acces au DOM) : testees avec node. */
(function (root) {
  "use strict";

  var VIEWS = ["info", "home", "lineage", "trace", "ai", "search", "contracts", "metrics"];
  var TYPES = ["all", "contracts", "columns"];
  var LAYERS = ["Sources", "Core", "Customer"];
  var LAYER_IDS = ["raw", "core", "customer"];
  var LAYER_LABELS = { raw: "Sources", core: "Core", customer: "Customer" };
  var PROFILES = ["analyst", "steward"];
  var GROUPS = ["layer", "flow"];  /* regroupement du registre et de l'arbre : couches ou flux metier */

  /* Les couches sont pilotees par les donnees (data.layers, alimente par contracts-index.yaml) :
     un projet peut avoir plus de couches que le triptyque, ou aucune (contrats libres, ADR-0001
     lot 3 : la structure se lit du graphe). Repli LAYER_IDS : catalogue construit sans layers. */
  function layersOf(data) { return data.layers ? data.layers : LAYER_IDS; }
  /* Libelle d'une couche : dataprodex.config.yaml (data.config.layers) d'abord, repli sur les connues. */
  function layerLabel(data, i) {
    var id = layersOf(data)[i];
    var meta = data.config && data.config.layers && data.config.layers[id];
    return (meta && meta.label) || LAYER_LABELS[id] || id;
  }
  /* Indice de la colonne de la couche du contrat ; -1 = contrat libre (sans couche declaree).
     Le champ layer de l'index fait foi : plus de repli par prefixe d'id (ADR-0001 lot 3). */
  function layerOf(data, id) {
    var t = data.tables[id];
    if (!t || !t.layer) return -1;
    var i = layersOf(data).indexOf(t.layer);
    return i < 0 ? -1 : i;
  }
  /* Source systeme d'un contrat raw (raw__<table>__<source>), sinon "". */
  function sourceOf(data, id) { return (data.tables[id] && data.tables[id].source) || ""; }
  function sourcesOf(data) {
    var out = [];
    Object.keys(data.tables).forEach(function (id) { var s = sourceOf(data, id); if (s && out.indexOf(s) < 0) out.push(s); });
    return out.sort();
  }
  /* Filtre par source : les contrats des sources choisies et tout ce qui en derive (aretes de contrat). */
  function fromSources(data, sources) {
    var keep = new Set(Object.keys(data.tables).filter(function (id) { return sources.indexOf(sourceOf(data, id)) >= 0; }));
    var queue = Array.from(keep);
    while (queue.length) {
      var current = queue.pop();
      data.edges.forEach(function (e) {
        if (!e[1] && e[0] === current && !keep.has(e[2])) { keep.add(e[2]); queue.push(e[2]); }
      });
    }
    return keep;
  }
  /* Filtre "Data" venu d'une URL : "personal", "potential", "c3" ou un marquage, sinon "". */
  function showValue(data, value) {
    var known = ["personal", "potential", "c3", "tbd"].concat((data.markings || []).map(function (m) { return m.tag; }));
    return known.indexOf(value) >= 0 ? value : "";
  }
  /* Lettre d'une colonne dans le graphe ; "create" n'a pas de lineage mais le contrat le declare. */
  var KINDS = { transformation: "T", rename: "R", "pass-through": "P" };
  function columnKind(c) { return KINDS[c.k] || (c.logic === "create" ? "C" : ""); }
  /* Profondeur topologique de chaque contrat : plus long chemin depuis une source sur les
     aretes de contrat (transformSourceObjects). La structure lue du graphe, jamais declaree. */
  function depthMap(data) {
    var deps = {};
    data.edges.forEach(function (e) {
      if (e[1]) return;
      (deps[e[2]] = deps[e[2]] || []).push(e[0]);
    });
    var depth = {};
    function of(id) {
      if (id in depth) return depth[id];
      depth[id] = 0;
      var up = deps[id] || [];
      depth[id] = up.length ? Math.max.apply(null, up.map(of)) + 1 : 0;
      return depth[id];
    }
    Object.keys(data.tables).forEach(function (id) { of(id); });
    return depth;
  }
  /* Sous-graphe d'un flux metier : ses produits et toute leur amont (fermeture sur les aretes). */
  function flowClosure(data, flow) {
    var links = data.edges.filter(function (e) { return !e[1]; }).map(function (e) { return [e[0], e[2]]; });
    var queue = Object.keys(data.tables).filter(function (id) { return flowOf(data, id) === flow; });
    var keep = new Set(queue);
    while (queue.length) {
      var current = queue.pop();
      links.forEach(function (l) {
        if (l[1] === current && !keep.has(l[0])) { keep.add(l[0]); queue.push(l[0]); }
      });
    }
    return keep;
  }

  /* Indice de la couche qui porte les flux metiers, -1 si aucune. */
  function flowLayer(data) {
    var ids = Object.keys(data.tables);
    for (var i = 0; i < ids.length; i++) if (data.tables[ids[i]].flow) return layerOf(data, ids[i]);
    return -1;
  }
  /* Flux metier d'un produit customer (contracts-index.yaml, champ flow de la table), sinon null. */
  function flowOf(data, id) { return (data.tables[id] && data.tables[id].flow) || null; }
  function flowsOf(data) { return data.flows || []; }
  function column(data, t, name) {
    return (data.tables[t] && data.tables[t].cols.filter(function (c) { return c.n === name; })[0]) || null;
  }
  function parents(data, t, name) {
    return data.edges.filter(function (e) { return e[2] === t && e[3] === name && e[1]; }).map(function (e) { return [e[0], e[1]]; });
  }
  function children(data, t, name) {
    return data.edges.filter(function (e) { return e[0] === t && e[1] === name && e[3]; }).map(function (e) { return [e[2], e[3]]; });
  }
  /* Un champ imbrique sans source propre herite de celle de son parent. */
  function parentField(data, t, c) {
    return c.n.indexOf(".") < 0 ? null : column(data, t, c.n.slice(0, c.n.lastIndexOf(".")));
  }
  function externalOf(data, t, c) {
    if (c.ext) return c.ext;
    var up = parentField(data, t, c);
    return up ? externalOf(data, t, up) : [];
  }

  /* Valeurs de filtre existant dans le catalogue ; les autres, venues d'une URL, sont ignorees. */
  function searchState(data, params) {
    var teams = Object.keys(data.tables).map(function (id) { return data.tables[id].team; });
    var sens = ["C1", "C2", "C3", "pii", "pseudonymized", "pii_potential"].concat((data.markings || []).map(function (m) { return m.tag; }));
    var layers = layersOf(data).map(function (_, i) { return layerLabel(data, i); });
    var pick = function (name, known) { return params.getAll(name).filter(function (v) { return known.indexOf(v) >= 0; }); };
    var type = params.get("type");
    return {
      model: null, column: null, view: "search", q: params.get("q") || "",
      type: TYPES.indexOf(type) >= 0 ? type : "all",
      layer: pick("layer", layers), team: pick("team", teams), sens: pick("sens", sens),
      source: pick("source", sourcesOf(data))
    };
  }

  /* Identifiant d'une metrique dans l'URL : modele, dataset si la portee est un dataset, nom. */
  function metricKey(m) { return [m.model, m.dataset, m.name].filter(Boolean).join("."); }
  /* Metriques listees (hidden reste joignable par URL), au besoin celles qui lisent un contrat. */
  function metricsFor(data, model) {
    return (data.metrics || []).filter(function (m) {
      return !m.hidden && (!model || m.datasets.some(function (d) { return d.contract === model; }));
    });
  }

  var GRAINS = ["day", "week", "month", "quarter", "year"];
  function composable(data, key) {
    return (data.metrics || []).filter(function (m) { return m.compose && !m.hidden && metricKey(m) === key; })[0];
  }
  /* Selection du composeur reduite a ce qui est permis : une seule table, ses colonnes de decoupage. */
  function selection(data, pick, by, grain, where, is) {
    var chosen = (pick || []).filter(function (k) { return composable(data, k); });
    var table = chosen.length ? composable(data, chosen[0]).compose : null;
    /* Ordre canonique (celui des declarations) : l'ordre des clics ne change jamais le SQL. */
    chosen = (data.metrics || []).map(metricKey).filter(function (k) { return chosen.indexOf(k) >= 0 && composable(data, k).compose === table; });
    var dims = table ? data.composer[table].dims.map(function (d) { return d.n; }) : [];
    var filter = dims.indexOf(where) >= 0 ? where : null;
    return {
      pick: chosen, by: dims.filter(function (n) { return (by || []).indexOf(n) >= 0; }),
      grain: GRAINS.indexOf(grain) >= 0 ? grain : "month", where: filter, is: filter ? is || "" : ""
    };
  }
  /* SQL genere depuis les declarations : jamais execute ni verifie ici. */
  function composeSql(data, state) {
    var s = selection(data, state.pick, state.by, state.grain, state.where, state.is);
    if (!s.pick.length) return "";
    var metrics = s.pick.map(function (k) { return composable(data, k); });
    var table = data.composer[metrics[0].compose];
    var dim = function (name) { return table.dims.filter(function (d) { return d.n === name; })[0]; };
    var bigquery = data.db === "BigQuery";
    var groups = s.by.map(function (name) {
      var type = String(dim(name).t).toUpperCase();
      if (!/^(DATE|DATETIME|TIMESTAMP)/.test(type)) return name;
      var cut = bigquery ? type.split(/\W/)[0] + "_TRUNC(" + name + ", " + s.grain.toUpperCase() + ")" : "DATE_TRUNC('" + s.grain + "', " + name + ")";
      return cut + " AS " + name + "_" + s.grain;
    });
    var lines = ["SELECT\n  " + groups.concat(metrics.map(function (m) { return m.compiled + " AS " + m.name; })).join(",\n  "), "FROM " + table.target];
    if (s.where && s.is) {
      var bool = /^BOOL/i.test(dim(s.where).t) && /^(true|false)$/i.test(s.is);
      var text = bigquery || data.db === "Databricks" ? s.is.replace(/\\/g, "\\\\").replace(/'/g, "\\'") : s.is.replace(/'/g, "''");
      lines.push("WHERE " + s.where + " = " + (bool ? s.is.toUpperCase() : "'" + text.replace(/[\r\n]+/g, " ") + "'"));
    }
    if (groups.length) {
      var positions = groups.map(function (_, i) { return i + 1; }).join(", ");
      lines.push("GROUP BY " + positions, "ORDER BY " + positions);
    }
    return lines.join("\n") + ";";
  }

  function parseUrl(data, search) {
    var params = new URLSearchParams(search || "");
    if (params.get("view") === "search") return searchState(data, params);
    var model = params.get("model");
    if (!model || !Object.prototype.hasOwnProperty.call(data.tables, model)) model = null;
    var name = params.get("column");
    var view = params.get("view");
    /* Trace sans contrat : accueil de la vue (listes de revue) — l'entree steward de la
       vitrine (?as=steward&view=trace) survit ainsi au rechargement et aux liens partages.
       Le garde-fou reste entier : un analyste qui l'ouvre voit la page 404 in-app, et le
       serveur repond 404 sans ?as=steward. */
    if (VIEWS.indexOf(view) < 0 || (view === "metrics" && !data.metrics)) view = "info";
    var state = { model: model, column: model && column(data, model, name) ? name : null, view: view };
    if (view === "metrics") {
      var wanted = params.get("metric");
      state.metric = data.metrics.some(function (m) { return metricKey(m) === wanted; }) ? wanted : null;
      Object.assign(state, selection(data, state.metric ? [state.metric] : params.getAll("pick"), params.getAll("by"), params.get("grain"), params.get("where"), params.get("is")));
    }
    /* group absent de l'URL : null, la valeur par defaut (Settings, memoire) est resolue par resolveGroup. */
    state.group = GROUPS.indexOf(params.get("group")) >= 0 ? params.get("group") : null;
    state.source = params.getAll("source").filter(function (v) { return sourcesOf(data).indexOf(v) >= 0; });
    state.show = view === "contracts" || view === "lineage" ? showValue(data, params.get("show")) : "";
    if (view === "contracts") {
      state.layer = params.getAll("layer").filter(function (v) { return layersOf(data).map(function (_, i) { return layerLabel(data, i); }).indexOf(v) >= 0; });
    }
    return state;
  }

  function toUrl(data, state, profile) {
    var params = new URLSearchParams();
    /* La vue Trace est reservee au steward : son URL porte as=steward pour que le garde-fou
       serveur (functions/[[path]].js) laisse passer les rechargements et les liens partages. */
    if (state.view === "trace" && profile === "steward") params.set("as", "steward");
    if (state.model) params.set("model", state.model);
    if (state.column) params.set("column", state.column);
    if (state.view && state.view !== "info") params.set("view", state.view);
    if (state.view === "metrics" && state.metric) params.set("metric", state.metric);
    if (state.view === "metrics") {
      if (!state.metric) (state.pick || []).forEach(function (v) { params.append("pick", v); });
      (state.by || []).forEach(function (v) { params.append("by", v); });
      if (state.grain && state.grain !== "month") params.set("grain", state.grain);
      if (state.where) params.set("where", state.where);
      if (state.where && state.is) params.set("is", state.is);
    }
    if (state.view === "search") {
      if (state.q) params.set("q", state.q);
      if (state.type && state.type !== "all") params.set("type", state.type);
      ["layer", "team", "sens", "source"].forEach(function (name) { (state[name] || []).forEach(function (v) { params.append(name, v); }); });
    }
    if (state.view === "contracts") {
      (state.layer || []).forEach(function (v) { params.append("layer", v); });
    }
    /* Le filtre par source s'applique au registre, a l'arbre et au lineage : URL partageable. */
    if (state.view === "contracts" || state.view === "lineage") {
      (state.source || []).forEach(function (v) { params.append("source", v); });
      if (state.show) params.set("show", state.show);
    }
    /* Le groupement couche/flux ne concerne pas la recherche : on ne le traine pas dans son URL. */
    if (state.group && state.group !== "layer" && state.view !== "search") params.set("group", state.group);
    var text = params.toString();
    return text ? "?" + text : "?";
  }

  /* Profils de vue. Un build a un profil l'impose : ?as= et la memoire du navigateur sont ignores.
     Sinon ?as= (lien envoye) l'emporte sur la memoire, puis la memoire, puis analyst. */
  function resolveProfile(data, search, remembered) {
    var available = (data.profiles && data.profiles.length ? data.profiles : PROFILES)
      .filter(function (p) { return PROFILES.indexOf(p) >= 0; });
    if (!available.length) available = [PROFILES[0]];
    if (available.length === 1) return available[0];
    var asked = new URLSearchParams(search || "").get("as");
    if (asked && available.indexOf(asked) >= 0) return asked;
    return remembered && available.indexOf(remembered) >= 0 ? remembered : available[0];
  }

  /* Groupement par defaut (Settings) : ?group= de l'URL l'emporte, puis la memoire, puis "layer". */
  function resolveGroup(search, remembered) {
    var asked = new URLSearchParams(search || "").get("group");
    if (GROUPS.indexOf(asked) >= 0) return asked;
    return GROUPS.indexOf(remembered) >= 0 ? remembered : "layer";
  }

  /* filter : "" (tout), "personal", "c3", ou le tag d'un marquage (docs/markings.yaml). */
  function columnMatches(c, filter) {
    if (!filter) return true;
    if (filter === "personal") return !!(c.pii && c.pii.length);
    if (filter === "c3") return c.c === "C3";
    if (filter === "tbd") return c.c === "TBD";
    if (filter === "potential") return (c.pii || []).indexOf("pii_potential") >= 0;
    return (c.marks || []).indexOf(filter) >= 0;
  }

  function matches(data, id, filter) {
    return !filter || data.tables[id].cols.some(function (c) { return columnMatches(c, filter); });
  }

  /* Colonne choisie puis tout ce dont elle vient : Customer, Core, Sources, systemes sources. */
  function trace(data, model, name) {
    if (!column(data, model, name)) return null;
    var nodes = new Map();
    function visit(t, col) {
      var key = t + "|" + col;
      if (nodes.has(key)) return nodes.get(key).depth;
      var node = { t: t, col: col, depth: 0, parents: parents(data, t, col) };
      nodes.set(key, node);
      node.depth = node.parents.reduce(function (d, p) { return Math.max(d, visit(p[0], p[1]) + 1); }, 0);
      return node.depth;
    }
    visit(model, name);
    var list = Array.from(nodes.values());
    var highest = "";
    var external = new Map();
    var rows = list.map(function (n) {
      var c = column(data, n.t, n.col) || { n: n.col };
      var selected = n.t === model && n.col === name;
      if (!selected && c.c && c.c !== "TBD" && c.c > highest) highest = c.c;
      var ext = n.parents.length ? [] : externalOf(data, n.t, c);
      ext.forEach(function (e) { external.set(e, n.t + "." + n.col); });
      var up = parentField(data, n.t, c);
      return {
        table: n.t, col: n.col, depth: n.depth, layer: layerOf(data, n.t), selected: selected,
        level: c.c || "", pii: c.pii || [], marks: c.marks || [], missing: c.missing || [], logic: c.logic || "", below: c.below || "",
        how: c.td || (up && up.td) || c.d || "", sql: c.e || "",
        from: n.parents.map(function (p) { return { table: p[0], col: p[1] }; }),
        external: ext
      };
    });
    var byDepth = function (a, b) { return b.depth - a.depth || a.table.localeCompare(b.table); };
    var steps;
    if (layersOf(data).length <= 1) {
      /* Sans couches (ADR-0001) : les etapes de lecture suivent la profondeur des colonnes. */
      var seen = {};
      rows.forEach(function (r) { seen[r.depth] = true; });
      steps = Object.keys(seen).map(Number).sort(function (a, b) { return b - a; }).map(function (d) {
        return { layer: "Depth " + d, rows: rows.filter(function (r) { return r.depth === d; }).sort(byDepth) };
      });
    } else {
      steps = layersOf(data).map(function (_, i) { return i; }).reverse().map(function (layer) {
        return {
          layer: layerLabel(data, layer),
          rows: rows.filter(function (r) { return r.layer === layer; }).sort(byDepth)
        };
      }).filter(function (s) { return s.rows.length; });
      var free = rows.filter(function (r) { return r.layer < 0; }).sort(byDepth);
      if (free.length) steps.push({ layer: "No layer", rows: free });  /* contrat libre */
    }
    if (external.size) {
      steps.push({
        layer: "Source system",
        rows: Array.from(external.keys()).sort().map(function (e) {
          return { table: "source system", col: e, level: "", pii: [], marks: [], missing: [], logic: "", how: "Declared by " + external.get(e) + ".", sql: "", from: [], external: [] };
        })
      });
    }
    var own = column(data, model, name);
    return { declared: own.c || "", highest: highest, below: own.below || "", steps: steps };
  }

  function walk(links, start, up) {
    var seen = new Set();
    var queue = [start];
    while (queue.length) {
      var current = queue.pop();
      links.forEach(function (l) {
        var next = up ? (l[1] === current ? l[0] : null) : (l[0] === current ? l[1] : null);
        if (next && !seen.has(next)) { seen.add(next); queue.push(next); }
      });
    }
    return seen;
  }

  /* Noeuds, liens entre tables et colonnes eclairees quand une colonne est choisie. */
  function lineage(data, model, name, focus) {
    var links = data.edges.filter(function (e) { return !e[1]; }).map(function (e) { return [e[0], e[2]]; });
    var keep = Object.keys(data.tables).sort();
    if (focus && model) {
      var near = new Set([model]);
      walk(links, model, true).forEach(function (x) { near.add(x); });
      walk(links, model, false).forEach(function (x) { near.add(x); });
      keep = keep.filter(function (id) { return near.has(id); });
    }
    var lit = new Set();
    if (model && name) {
      [parents, children].forEach(function (next) {
        var seen = new Set();
        (function mark(t, col) {
          var key = t + "|" + col;
          if (seen.has(key)) return;
          seen.add(key);
          lit.add(key);
          next(data, t, col).forEach(function (p) { mark(p[0], p[1]); });
        })(model, name);
      });
    }
    var kept = new Set(keep);
    return {
      nodes: keep.map(function (id) { return { id: id, layer: layerOf(data, id) }; }),
      links: links.filter(function (l) { return kept.has(l[0]) && kept.has(l[1]); }),
      lit: Array.from(lit)
    };
  }

  /* Tables en amont d'un contrat, par couche, transitivement. sources = 1re couche, core = couches intermediaires. */
  function upstreamOf(data, id) {
    var links = data.edges.filter(function (e) { return !e[1]; }).map(function (e) { return [e[0], e[2]]; });
    var n = layersOf(data).length;
    var counts = { sources: 0, core: 0 };
    walk(links, id, true).forEach(function (up) {
      var layer = layerOf(data, up);
      if (layer === 0) counts.sources++;
      else if (layer < n - 1) counts.core++;
    });
    return counts;
  }

  /* Contrats directement relies a une table : qui l'alimente, qui la lit (arete de contrat a contrat). */
  function relatedOf(data, id) {
    var up = [], down = [];
    data.edges.forEach(function (e) {
      if (!e[1] && e[2] === id && up.indexOf(e[0]) < 0) up.push(e[0]);
      if (!e[1] && e[0] === id && down.indexOf(e[2]) < 0) down.push(e[2]);
    });
    return { up: up.sort(), down: down.sort() };
  }

  function escHtml(text) {
    return String(text === undefined || text === null ? "" : text)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  /* Sous-ensemble Markdown des reponses de la vue IA : gras, italique, code. Echappe d'abord.
     Comme toute fonction du module, prend data en premier (convention du harnais de test). */
  function mdInline(data, text) {
    var s = escHtml(text);
    s = s.replace(/`([^`]+)`/g, "<code>$1</code>");
    s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    s = s.replace(/\*([^*]+)\*/g, "<em>$1</em>");
    return s;
  }

  /* Rendu par blocs des reponses de la vue IA : paragraphes, listes a puces, blocs de code
     delimites par ```. Le modele ecrit ce format (voir le prompt systeme de ask.js) ; tout est
     echappe, seul le rendu produit du HTML. */
  function mdAnswer(data, text) {
    var out = [], para = [], list = [], code = [], inFence = false;
    function flushPara() {
      if (para.length) out.push("<p>" + para.map(function (p) { return mdInline(data, p); }).join("<br>") + "</p>");
      para = [];
    }
    function flushList() {
      if (list.length) out.push("<ul>" + list.map(function (i) { return "<li>" + mdInline(data, i) + "</li>"; }).join("") + "</ul>");
      list = [];
    }
    function flushCode() {
      if (code.length) out.push("<pre><code>" + escHtml(code.join("\n")) + "</code></pre>");
      code = [];
    }
    String(text === undefined || text === null ? "" : text).split(/\r?\n/).forEach(function (line) {
      if (/^\s*```/.test(line)) {
        if (inFence) { flushCode(); inFence = false; }
        else { flushPara(); flushList(); inFence = true; }
        return;
      }
      if (inFence) { code.push(line); return; }
      if (/^\s*[-•] /.test(line)) { flushPara(); list.push(line.replace(/^\s*[-•] /, "")); return; }
      if (!line.trim()) { flushPara(); flushList(); return; }
      flushList();
      para.push(line);
    });
    flushPara(); flushList();
    if (inFence) flushCode();
    return out.join("");
  }

  /* Donnees personnelles par couche : colonnes PII directes et pseudonymisees. */
  function personalByLayer(data) {
    return layersOf(data).map(function (_, layer) {
      var counts = { layer: layerLabel(data, layer), direct: 0, pseudo: 0 };
      Object.keys(data.tables).forEach(function (id) {
        if (layerOf(data, id) !== layer) return;
        data.tables[id].cols.forEach(function (c) {
          var pii = c.pii || [];
          if (pii.indexOf("pii") >= 0) counts.direct++;
          if (pii.indexOf("pseudonymized") >= 0) counts.pseudo++;
        });
      });
      return counts;
    });
  }

  /* Listes a trancher du data steward : classees sous leur source, PII potentielle, marquages perdus. */
  function review(data) {
    var lists = { below: [], tbd: [], potential: [], missing: [] };
    Object.keys(data.tables).sort().forEach(function (t) {
      data.tables[t].cols.forEach(function (c) {
        if (c.below) lists.below.push({ table: t, col: c.n, why: c.c + " from " + c.below });
        if (c.c === "TBD") lists.tbd.push({ table: t, col: c.n, why: "classification TBD" });
        if ((c.pii || []).indexOf("pii_potential") >= 0) lists.potential.push({ table: t, col: c.n, why: "potential PII, " + (c.c ? "classified " + c.c : "unclassified") });
        if ((c.missing || []).length) lists.missing.push({ table: t, col: c.n, why: "missing " + c.missing.map(function (tag) {
          return (data.markings || []).filter(function (m) { return m.tag === tag; }).map(function (m) { return m.short; })[0] || tag;
        }).join(", ") });
      });
    });
    return lists;
  }

  /* Onglets de la barre : l'analyste n'a pas Trace, outil du steward (listes a trancher). */
  function viewsFor(data, profile, model, ai) {
    var views = [[model ? "info" : "contracts", model ? "Model Info" : "All contracts"], ["lineage", "Lineage"]];
    if (profile === "steward") views.push(["trace", "Trace"]);
    if (data.metrics) views.push(["metrics", "Metrics"]);
    if (ai) views.push(["ai", "AI view"]);
    return views;
  }

  /* SQL d'une colonne : un transform ou un create se voit d'office, un map (renommage, cast)
     suit le reglage Show SQL. Une expression egale au nom de la colonne n'est pas du SQL :
     jamais affichee. */
  function showSql(data, column, setting) {
    var real = column && column.e && column.e.trim() !== column.n;
    return !!(real && (setting || column.logic === "transform" || column.logic === "create"));
  }

  /* Regle d'un controle (JSON des contrats) en clair : "rowCount > 0", "result = 0". */
  var OPERATORS = {
    mustBe: "=", mustNotBe: "≠", mustBeGreaterThan: ">", mustBeGreaterOrEqualTo: "≥",
    mustBeLessThan: "<", mustBeLessOrEqualTo: "≤", mustBeBetween: "between", mustNotBeBetween: "not between"
  };
  function ruleText(data, rule) {
    if (!rule) return "";
    var r = JSON.parse(rule);
    var plain = function (v) { return Array.isArray(v) ? v.map(plain).join(", ") : v && typeof v === "object" ? JSON.stringify(v) : String(v); };
    var args = Object.keys(r.arguments || {}).map(function (k) { return k + ": " + plain(r.arguments[k]); }).join("; ");
    var tests = Object.keys(r).filter(function (k) { return OPERATORS[k]; })
      .map(function (k) { return OPERATORS[k] + " " + plain(r[k]); }).join(" and ");
    return [(r.metric || "result") + (args ? " (" + args + ")" : ""), tests].filter(Boolean).join(" ");
  }

  var api = {
    fromSources: fromSources, columnKind: columnKind,
    LAYERS: LAYERS, PROFILES: PROFILES, GROUPS: GROUPS,
    layersOf: layersOf, layerLabel: layerLabel, sourceOf: sourceOf, sourcesOf: sourcesOf, flowLayer: flowLayer,
    layerOf: function (data, id) { return layerOf(data, id); }, flowOf: flowOf, flowsOf: flowsOf,
    depthMap: depthMap, flowClosure: flowClosure,
    column: column, parents: parents, children: children, externalOf: externalOf,
    GRAINS: GRAINS, selection: selection, composeSql: composeSql, metricKey: metricKey, metricsFor: metricsFor, parseUrl: parseUrl, toUrl: toUrl, resolveGroup: resolveGroup, columnMatches: columnMatches, matches: matches,
    trace: trace, lineage: lineage, resolveProfile: resolveProfile, viewsFor: viewsFor,
    upstreamOf: upstreamOf, personalByLayer: personalByLayer, review: review,
    relatedOf: relatedOf, mdInline: mdInline, mdAnswer: mdAnswer, showSql: showSql, ruleText: ruleText
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.CatalogLogic = api;
})(typeof window !== "undefined" ? window : this);
