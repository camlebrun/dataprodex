/* Recherche du catalogue v2 : fonctions pures (aucun acces au DOM), testees avec node. */
(function (root) {
  "use strict";

  var LAYERS = ["Sources", "Core", "Customer"];
  var LAYER_IDS = ["raw", "core", "customer"];
  var LAYER_LABELS = { raw: "Sources", core: "Core", customer: "Customer" };
  function setLayers(data) { if (data.layers && data.layers.length) LAYER_IDS = data.layers; }
  var STOPWORDS = ["de", "des", "du", "la", "le", "les", "d", "l", "of", "the"];
  var DIRECT = 2, SYNONYM = 1, TYPO = 0;
  var TYPO_FROM = 5;
  var cache = new WeakMap();

  function fold(text) {
    return String(text || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/œ/g, "oe").replace(/æ/g, "ae");
  }
  function tokens(text) { return fold(text).split(/[^a-z0-9]+/).filter(Boolean); }
  function words(text) {
    var all = tokens(text);
    return all.filter(function (w) { return STOPWORDS.indexOf(w) < 0; });
  }
  function haystack(parts) { return " " + tokens(parts.join(" ")).join(" ") + " "; }
  function layerName(table, id) {
    var lid = table && table.layer ? table.layer : (id.indexOf("raw__") === 0 ? "raw" : id.indexOf("core__") === 0 ? "core" : "customer");
    var i = LAYER_IDS.indexOf(lid);
    var id2 = LAYER_IDS[i < 0 ? LAYER_IDS.length - 1 : i];
    return LAYER_LABELS[id2] || id2;
  }
  function sensitivity(c) { return [c.c].concat(c.pii || [], c.marks || []).filter(Boolean); }
  function unique(list) { return Array.from(new Set(list)); }

  function entry(kind, id, name, table, own, all) {
    return {
      kind: kind, table: id, name: name, key: tokens(name).join(" "),
      named: haystack([name]), own: own, all: all,
      layer: layerName(table, id), team: table.team, source: table.source || "", sens: []
    };
  }

  function build(data) {
    var entries = [];
    var vocabulary = new Set();
    Object.keys(data.tables).sort().forEach(function (id) {
      var t = data.tables[id];
      var text = haystack([id, t.fqn || "", t.parts.purpose || "", t.parts.usage || "", t.parts.limitations || ""]);
      var contract = entry("contract", id, id, t, text, text);
      contract.sens = unique([].concat.apply([], t.cols.map(sensitivity)));
      entries.push(contract);
      t.cols.forEach(function (c) {
        var own = haystack([c.n, c.d || ""]);
        var column = entry("column", id, c.n, t, own, own + haystack([id]));
        column.sens = sensitivity(c);
        entries.push(column);
      });
    });
    entries.forEach(function (e) { e.all.split(" ").forEach(function (w) { if (w) vocabulary.add(w); }); });
    return {
      entries: entries,
      vocabulary: Array.from(vocabulary),
      synonyms: (data.synonyms || []).map(function (group) {
        return group.map(words).filter(function (p) { return p.length; });
      })
    };
  }

  function indexOf(data) {
    if (!cache.has(data)) cache.set(data, build(data));
    return cache.get(data);
  }

  /* Une lettre en trop, manquante, remplacee ou inversee avec sa voisine. */
  function oneEditApart(a, b) {
    if (Math.abs(a.length - b.length) > 1) return false;
    var i = 0;
    while (i < a.length && i < b.length && a[i] === b[i]) i++;
    if (a.length === b.length) {
      return a.slice(i + 1) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
    }
    return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
  }

  /* Un mot de 1 ou 2 lettres ne vaut que pour lui-meme ("ca" ne doit pas trouver "campaign"). */
  function found(text, word) { return text.indexOf(" " + word + (word.length <= 2 ? " " : "")) >= 0; }

  function samePhrase(list, at, phrase) {
    return phrase.every(function (w, i) { return list[at + i] === w; });
  }

  /* Un "slot" par mot (ou expression a synonymes) de la requete ; tous sont requis. */
  function slots(index, text) {
    var list = words(text);
    var out = [];
    for (var at = 0; at < list.length;) {
      var best = null, others = [];
      index.synonyms.forEach(function (group) {
        group.forEach(function (phrase) {
          if (!samePhrase(list, at, phrase) || (best && best.length > phrase.length)) return;
          if (!best || phrase.length > best.length) others = [];
          best = phrase;
          others = others.concat(group.filter(function (p) { return p !== phrase; }));
        });
      });
      var said = best || [list[at]];
      var alternatives = [{ words: said, quality: DIRECT }]
        .concat(others.map(function (p) { return { words: p, quality: SYNONYM }; }));
      var word = said[0];
      if (!best && word.length >= TYPO_FROM && !index.vocabulary.some(function (v) { return v.indexOf(word) === 0; })) {
        index.vocabulary.forEach(function (v) {
          if (oneEditApart(word, v)) alternatives.push({ words: [v], quality: TYPO });
        });
      }
      out.push(alternatives);
      at += said.length;
    }
    return out;
  }

  /* Meilleure qualite avec laquelle le slot est present dans le texte, -1 sinon. */
  function quality(slot, text) {
    for (var i = 0; i < slot.length; i++) {
      if (slot[i].words.every(function (w) { return found(text, w); })) return slot[i].quality;
    }
    return -1;
  }

  function matchEntry(e, wanted, key) {
    var worst = DIRECT, named = 0, touches = false;
    for (var i = 0; i < wanted.length; i++) {
      var q = quality(wanted[i], e.all);
      if (q < 0) return null;
      worst = Math.min(worst, q);
      if (quality(wanted[i], e.own) >= 0) touches = true;
      if (quality(wanted[i], e.named) >= 0) { named++; touches = true; }
    }
    if (!touches) return null;
    var tier = e.key === key ? 3 : e.key.indexOf(key) === 0 ? 2 : named ? 1 : 0;
    return { entry: e, quality: worst, tier: tier, named: named };
  }

  function order(a, b) {
    return b.quality - a.quality || b.tier - a.tier || b.named - a.named ||
      a.entry.name.localeCompare(b.entry.name) || a.entry.table.localeCompare(b.entry.table);
  }

  /* OU a l'interieur d'un groupe de filtres, ET entre groupes ; "skip" ignore un groupe (pour ses comptes). */
  function passes(e, options, skip) {
    var layer = options.layer || [], team = options.team || [], sens = options.sens || [], source = options.source || [];
    if (skip !== "layer" && layer.length && layer.indexOf(e.layer) < 0) return false;
    if (skip !== "team" && team.length && team.indexOf(e.team) < 0) return false;
    if (skip !== "sens" && sens.length && !sens.some(function (s) { return e.sens.indexOf(s) >= 0; })) return false;
    if (skip !== "source" && source.length && source.indexOf(e.source) < 0) return false;
    return true;
  }

  function facet(matched, options, group) {
    var counts = {};
    matched.forEach(function (m) {
      if (!passes(m.entry, options, group)) return;
      [].concat(m.entry[group]).forEach(function (value) { if (!value) return; counts[value] = (counts[value] || 0) + 1; });
    });
    return counts;
  }

  /* Les colonnes de meme nom tiennent sur une ligne, au rang de la mieux classee. */
  function grouped(list) {
    var byName = new Map();
    list.forEach(function (m) {
      if (m.entry.kind !== "column") return;
      if (!byName.has(m.entry.name)) byName.set(m.entry.name, []);
      byName.get(m.entry.name).push({ kind: "column", table: m.entry.table, name: m.entry.name });
    });
    var done = new Set();
    var items = [];
    list.forEach(function (m) {
      var e = m.entry;
      if (e.kind === "contract") { items.push({ kind: "contract", table: e.table, name: e.name }); return; }
      if (done.has(e.name)) return;
      done.add(e.name);
      var members = byName.get(e.name);
      items.push(members.length > 1 ? { kind: "group", name: e.name, members: members } : members[0]);
    });
    return items;
  }

  function query(data, text, options) {
    setLayers(data);
    options = options || {};
    var index = indexOf(data);
    var wanted = slots(index, text);
    var key = tokens(text).join(" ");
    /* Sans requete mais avec des filtres actifs : la recherche devient navigable (browse des
       contrats/colonnes filtres), sinon une URL comme ?view=search&type=columns&source=shopify
       resterait une impasse ("tapez un mot"). */
    var filtersOn = ((options.layer || []).length + (options.team || []).length + (options.sens || []).length +
      (options.source || []).length + (options.type && options.type !== "all" ? 1 : 0)) > 0;
    var matched = [];
    if (wanted.length) {
      index.entries.forEach(function (e) {
        var m = matchEntry(e, wanted, key);
        if (m) matched.push(m);
      });
    } else if (filtersOn) {
      index.entries.forEach(function (e) { matched.push({ entry: e, quality: 0, tier: 0, named: 0 }); });
    }
    matched.sort(order);

    var type = options.type === "contracts" ? "contract" : options.type === "columns" ? "column" : "";
    var ofType = function (m) { return !type || m.entry.kind === type; };
    var kept = matched.filter(function (m) { return passes(m.entry, options); });
    var contracts = kept.filter(function (m) { return m.entry.kind === "contract"; }).length;
    var shown = kept.filter(ofType);
    var typed = matched.filter(ofType);
    var terms = [];
    wanted.forEach(function (slot) { slot.forEach(function (a) { terms = terms.concat(a.words); }); });
    return {
      total: shown.length,
      counts: { all: kept.length, contracts: contracts, columns: kept.length - contracts },
      items: grouped(shown),
      facets: { layer: facet(typed, options, "layer"), team: facet(typed, options, "team"), sens: facet(typed, options, "sens"), source: facet(typed, options, "source") },
      terms: unique(terms)
    };
  }

  /* Extrait autour du premier mot trouve : [[morceau, estSurligne], ...], a echapper par l'appelant. */
  function snippet(text, terms, width) {
    var source = String(text || "").normalize("NFC");
    var hits = [];
    var re = /[\p{L}\p{N}]+/gu;
    var match;
    while ((match = re.exec(source))) {
      var word = fold(match[0]);
      if (terms.some(function (t) { return t.length <= 2 ? word === t : word.indexOf(t) === 0; })) {
        hits.push([match.index, match.index + match[0].length]);
      }
    }
    var start = 0, end = source.length;
    if (source.length > width) {
      start = Math.max(0, (hits.length ? hits[0][0] : 0) - Math.floor(width / 3));
      if (start) start = source.lastIndexOf(" ", start) + 1;
      end = Math.min(source.length, start + width);
      var space = source.indexOf(" ", end);
      end = space < 0 ? source.length : space;
    }
    var parts = start ? [["…", false]] : [];
    var at = start;
    hits.forEach(function (h) {
      if (h[0] < start || h[1] > end) return;
      if (h[0] > at) parts.push([source.slice(at, h[0]), false]);
      parts.push([source.slice(h[0], h[1]), true]);
      at = h[1];
    });
    if (at < end) parts.push([source.slice(at, end), false]);
    if (end < source.length) parts.push(["…", false]);
    return parts;
  }

  var api = { LAYERS: LAYERS, query: query, snippet: snippet };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.CatalogSearch = api;
})(typeof window !== "undefined" ? window : this);
