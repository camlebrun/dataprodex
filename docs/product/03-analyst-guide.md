# 03 — Analyst guide

[All pages](README.md) — part **3** of 7

You need a table, you want to know what is in it, where its columns come from, and whether
you can use it. This page is the full walkthrough. Nothing here requires write access — the
catalog is read-only by design.

Terms in bold are defined in [02-concepts.md](02-concepts.md).

## On this page

- [Where you land: the analyst home](#where-you-land-the-analyst-home)
- [Finding a table](#finding-a-table)
- [Reading a contract page](#reading-a-contract-page)
- [Following lineage](#following-lineage)
- [Grouping and filtering](#grouping-and-filtering)
- [Settings](#settings)
- [Sharing what you found](#sharing-what-you-found)
- [When something looks wrong](#when-something-looks-wrong)

## Where you land: the analyst home

The analyst home lists the **final-layer tables** ("Analysis tables") — the natural starting
point of an analysis. For each table: what it holds, its declared personal data, its sources,
and a direct link to its lineage.

A "Personal data along the lineage" block shows how many personal-data columns exist at each
stage, from sources to products; each stage opens the register narrowed to it.

## Finding a table

Three ways in, whichever you prefer:

- **Search**: press <kbd>/</kbd> (or <kbd>Ctrl</kbd> + <kbd>K</kbd>, <kbd>Cmd</kbd> + <kbd>K</kbd> on a Mac)
  anywhere. Search covers contracts, columns, and descriptions; you can restrict it to
  contracts or columns only.
- **The register** ("All contracts"): every contract in the catalog, one row each.
- **The side tree**: the full structure, grouped by layer or by business flow.

### Reading the register

Each row of the register tells you:

| Column | What it says |
|---|---|
| Name | The contract id (e.g. `ventes_france_monthly`) |
| What it holds | The declared purpose of the contract |
| Owner | The owning team (e.g. `team-customer`) |
| Columns | The number of columns |
| Sensitivity | The highest classification, direct/pseudonymized PII badges, the `Forbidden` badge if any, diffusion markings |
| Checks declared | The number of declared quality checks |

Click a row to open the contract page.

> [!WARNING]
> A red `Forbidden` badge means at least one column is classified below its sources — see the
> [steward guide](04-steward-guide.md) for what that means. As an analyst, treat it as
> "check before you build on this".

## Reading a contract page

The contract page gathers everything declared about the product:

- **Columns** — every column with its description, its classification (C1, C2, C3… or `TBD`),
  and its PII tags (*Direct PII*, *Pseudonymized*, *Potential PII*).
- **Lineage declared** — for each column, the upstream columns it comes from, with the logic
  used (map, transform, create). With *Show SQL* on (Settings), the declared expression shows
  underneath.
- **Quality** — the declared checks and their expected values (e.g. `rowCount > 0`).
- **Service levels** — the declared SLAs.
- **Ownership and location** — domain, business flow, physical table, load strategy, the
  contract file, contacts.

### The seed query

The page provides a **starting query** for the database. *Copy query* copies it; *Open in …*
opens your database console with the right parameters. The query reflects the **declared
structure**, not the real content — and columns still classified `TBD` are excluded until
decided.

If the contract carries a `Forbidden` badge, a banner warns you: the query will serve the
data as it is; get the contract fixed before trusting the result.

## Following lineage

The **Lineage** view shows the graph of contracts: who reads whom, from sources to products.

- **One node per contract**, organized in lanes: one lane per layer — or by topological depth
  when the catalog is grouped by business flow.
- **Hover a node** to highlight everything **upstream** of it (what it depends on) and
  everything **downstream** (what depends on it); the rest fades but stays readable.
- **Click a node** to open its contract page.
- **Select a column** (from a contract page or search) and the graph lights up that column's
  path: only its upstream columns and the contracts involved stay visible. That is
  column-level lineage.
- A **search filter** inside the lineage keeps only the matching nodes and columns.

> [!NOTE]
> The graph is a picture, never the only access path: the same structure is always available
> in text — the side tree and the register carry it fully. Keyboard navigation works
> everywhere the mouse does; the graph carries a text equivalent for screen readers.

## Grouping and filtering

### Group by layer or by business flow

In **Settings**, you group the register, tree, and lineage:

| Grouping | What you see |
|---|---|
| **By layer** (default) | Sources → Core → Customer, one lane per layer in the graph |
| **By business flow** | Final products grouped by flow (acquisition, audiences, sales…), each with its question and its team; a flow's lineage is its subgraph, read by depth |

### Filter by source system

On the register and the lineage, checkboxes **per source** (shopify, pos, ga4, finance…)
narrow the catalog to the selected sources **and everything derived from them**, across
however many layers. Layer-agnostic: it works whatever your layer structure is.

### Filter by kind of data

The *Data* filter restricts by sensitivity:

| Filter | What it shows |
|---|---|
| All data | Everything |
| Personal data | Contracts with declared personal data |
| Potential PII | Columns marked potential personal data — to be confirmed |
| Classified (C3 and above) | Columns classified C3 or higher |
| Classification TBD | Columns whose classification is not decided yet |

> [!IMPORTANT]
> These filters **inform**: a marking or a classification says what the data is declared to
> be; it protects nothing and replaces no authorization.

## Settings

| Setting | Effect |
|---|---|
| Profile | Analyst or Data steward — changes the home page and Trace access |
| Group by | Layer or Business flow — grouping of register, tree, and lineage |
| Source layer in tree | Show (or not) the source contracts in the side tree, flow view |
| Show SQL | Show declared SQL expressions under columns and checks |

Settings are remembered by your browser. Page URLs stay shareable independently of anyone's
settings.

## Sharing what you found

> [!TIP]
> Every application state has its URL: filters, grouping, view, selected column. To share a
> search, a source-filtered lineage, or a contract page, **copy the URL as-is** — the
> recipient sees exactly the same page.

Useful parameters to know:

| Parameter | Effect |
|---|---|
| `?view=…` | Open a view directly (`contracts`, `lineage`, `trace`, `search`) |
| `?model=…`, `?column=…` | Open a contract page, optionally focused on a column |
| `?source=…` | Filter by source system, stackable (`?source=shopify&source=pos`) |
| `?show=…` | Filter by kind of data (`personal`, `potential`, `c3`, or a marking) |
| `?group=flow` | Group by business flow (`layer` is the default) |
| `?as=steward` | Force the steward profile (needed for the Trace view) |

## When something looks wrong

- A table carries a `Forbidden` badge: browsing is fine, but at least one column is classified
  below its sources. Report it to the steward or the owning team; get the contract fixed
  before building an analysis on that column.
- A lineage edge looks wrong: the edge exists because a contract declares it. The catalog
  does not guess; the fix happens in the contract, never in the interface.
- A page shows 404: either the URL names a view or contract that does not exist, or a view
  that is not available for your profile. The 404 page is styled and explains the case —
  you are never on a blank screen.

For the deeper answers (what TBD means, what markings guarantee), see
[02-concepts.md](02-concepts.md) and [07-faq-and-limits.md](07-faq-and-limits.md).

---

Previous: [02 — Concepts](02-concepts.md) · Next: [04 — Steward guide](04-steward-guide.md) · [All pages](README.md)
