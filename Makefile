# Validation des data contracts et generation du catalogue pour dataprodex.
VENV   ?= .venv
PYTHON ?= $(VENV)/bin/python

.PHONY: install venv schema lineage lineage-wip check check-wip index config flows markings configs test catalog corpus catalog-open publish preview serve golden ci metrics-check

install:
	python3 -m venv $(VENV)
	$(PYTHON) -m pip install --upgrade pip
	$(PYTHON) -m pip install -e .

# Garde-fou idempotent : cree le venv s'il manque.
venv:
	@test -x $(VENV)/bin/python || $(MAKE) install

# --- Validation des contrats ---

schema: venv
	PYTHONPATH=$(CURDIR) $(PYTHON) tools/validate_schema.py

# Strict : exige le decompte final.
lineage: venv
	PYTHONPATH=$(CURDIR) $(PYTHON) tools/validate_lineage.py

# Travail en cours : memes regles, sans le decompte.
lineage-wip: venv
	PYTHONPATH=$(CURDIR) $(PYTHON) tools/validate_lineage.py --no-count

# Controle final (CI) : schema + lineage strict, en un seul process (une seule lecture
# des contrats, cache local contenu-adresse : tools/check.py, tools/cache.py).
check: venv
	PYTHONPATH=$(CURDIR) $(PYTHON) tools/check.py

# Point d'entree unique d'integration (CI GitHub Actions incluse) : validation, tests, gate build.
ci: check test golden

# Gate de qualite du build (ADR-0001) : determinisme, coherence du dist, fraicheur de l'index.
golden: venv
	PYTHONPATH=$(CURDIR) $(PYTHON) tools/check_golden.py

# Doublons de definitions de metriques (Req. 12) : sortie JSON deterministe, code non nul
# si un doublon est trouve — une CI d'adoptant peut bloquer dessus. Comparaison de texte.
metrics-check: venv
	PYTHONPATH=$(CURDIR) $(PYTHON) tools/metrics_check.py $(ARGS)

# Controle pendant la construction du repo (decompte desactive).
check-wip: venv
	PYTHONPATH=$(CURDIR) $(PYTHON) tools/check.py --no-count

# Index resume des contrats (contracts-index.yaml, racine) ; la regle L023 de `make lineage`
# verifie qu'il est a jour. Le catalogue embarque la section flows (vue ?group=flow).
index: venv
	PYTHONPATH=$(CURDIR) $(PYTHON) tools/build_index.py

# Configuration du site (dataprodex.config.yaml, racine) : creee par le code si absente,
# validee a chaque build. Presente : rien n'est ecrase (voir --reset).
config: venv
	PYTHONPATH=$(CURDIR) $(PYTHON) tools/build_config.py --init

# Fichiers de gouvernance, crees par le code puis editables a la main.
flows: venv
	PYTHONPATH=$(CURDIR) $(PYTHON) tools/build_flows.py --init

markings: venv
	PYTHONPATH=$(CURDIR) $(PYTHON) tools/build_markings.py --init

# Tous les fichiers de configuration : scaffold + validation + index.
configs: venv
	$(MAKE) config flows markings index

# --- Catalogue (frontend maison) : dist/catalog-v2/ ---
# Env : CATALOG_DB_TYPE (bigquery/snowflake/postgres/databricks) et CATALOG_DB_CONSOLE_URL.

# Genere le catalogue sans l'ouvrir.
catalog: venv
	$(MAKE) check
	PYTHONPATH=$(CURDIR) $(PYTHON) tools/build_catalog_v2.py $(OPEN) $(ARGS)

# Sous-corpus (dist/corpus-<id>/) : make corpus FLOW=acquisition (un flux metier)
# ou make corpus CONTRACT=ventes_france_monthly (un contrat et tout son amont).
corpus: venv
	@test -n "$(FLOW)$(CONTRACT)" || { echo "Usage : make corpus FLOW=<flux> | CONTRACT=<id>"; exit 2; }
	$(MAKE) check
	PYTHONPATH=$(CURDIR) $(PYTHON) tools/build_catalog_v2.py $(if $(FLOW),--flow $(FLOW)) $(if $(CONTRACT),--contract $(CONTRACT)) $(ARGS)

# Genere et ouvre le catalogue dans le navigateur (OPEN= pour desactiver : make catalog-open OPEN=).
catalog-open: OPEN = --open
catalog-open: catalog

# Variante mono-fichier : tout (CSS, JS, donnees) inlined dans dist/catalog-v2/dataprodex.html.
single: catalog
	PYTHONPATH=$(CURDIR) $(PYTHON) tools/build_catalog_v2.py --single

# Publie sur Cloudflare Pages (projet dataprodex, voir wrangler.jsonc ; necessite wrangler login).
publish: catalog
	cd dist/catalog-v2 && wrangler pages deploy . --project-name dataprodex --branch main

# Apercu Cloudflare Pages de la branche courante (hors main) : https://<branche-slugifiee>.dataprodex.pages.dev
# BRANCH=xxx pour etiqueter autrement. Redeployer remplace l'apercu ; la vue IA y fonctionne aussi.
preview: catalog
	cd dist/catalog-v2 && wrangler pages deploy . --project-name dataprodex --branch $(or $(BRANCH),$(shell git branch --show-current))

# Sert le catalogue genere en local : http://127.0.0.1:8080
serve: catalog
	$(PYTHON) -m http.server 8080 --directory dist/catalog-v2 --bind 127.0.0.1

# --- Tests ---
# Build + validation (via catalog -> check), tests Python (couches, config, index, corpus,
# scénarios ADR-0001), syntaxe JS, tests node de la fonction IA /api/ask, eval du retrieval
# sur le catalogue genere, sanity du favicon.
test: catalog
	$(PYTHON) -m pytest tests/ -q
	node --check tools/catalog_v2/app.js
	node --check tools/catalog_v2/logic.js
	node --check tools/catalog_v2/search.js
	node --check tools/catalog_v2/ai/ask.js
	node tools/catalog_v2/test_logic.mjs
	node tools/catalog_v2/ai/test_ask.mjs
	node tools/catalog_v2/ai/eval.mjs dist/catalog-v2/catalog.json
	node tools/catalog_v2/functions/test_404.mjs
	$(PYTHON) -c "import xml.dom.minidom as m; [m.parse(f) for f in ('tools/catalog_v2/favicon.svg','dist/catalog-v2/favicon.svg')]; print('OK favicon.svg (source et dist) XML valide')"
