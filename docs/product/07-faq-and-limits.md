# 07 — FAQ and limits

[All pages](README.md) — part **7** of 7

The honest page. dataprodex earns trust by saying precisely what it does not do — here is
that list, then the answers to the questions that come up most.

## What the catalog does not do

> [!IMPORTANT]
> - **It measures nothing.** Quality checks and SLAs are declared by the contracts and never
>   executed; lineage is declared, never observed. No check ever ran is ever shown as passed.
> - **It protects nothing.** Classifications, profiles, and markings inform about what is
>   declared; they control no access, and the catalog has no authentication. Access rights
>   are set in the database.
> - **It writes nothing.** No write action exists in the interface; every correction goes
>   through the contract, by pull request, then a rebuild.
> - **It computes no data.** The seed query reflects the declared structure; the real values
>   live in the database. Metric formulas are displayed as declared, never executed.
> - **It composes no metric variant.** No screen splits, filters, or re-grains a metric, and
>   none produces a query for one. Someone can always write their own in the warehouse —
>   the catalog does not see it.
> - **It verifies nothing against reality.** No conformity check against the real tables;
>   SQL expressions are shape-validated, never parsed or executed (see the demo's known
>   limits in [`docs/demo-lot1.md`](../demo-lot1.md)).
> - **The metric layer has not been tried on a real dbt project or a real warehouse.** The
>   formats are read from their documentation and schemas; no pipeline, no warehouse was
>   ever connected.

## FAQ

<details>
<summary><strong>I am looking for a specific column but do not know its table.</strong></summary>

Search (<kbd>/</kbd>) covers columns and their descriptions. Type the name; it shows up with
its table.

</details>

<details>
<summary><strong>A table carries a <code>Forbidden</code> badge. Can I use it?</strong></summary>

Browsing its page is fine — the banner tells you at least one column is classified below its
sources. Treat that column with caution: report it to the steward or the owning team, and
get the contract fixed before building an analysis on it. The signal does not block
anything; it is a governance problem flagged in plain sight.

</details>

<details>
<summary><strong>The lineage shows an edge I believe is wrong.</strong></summary>

The edge exists because a contract declares it. The catalog never guesses; the correction
happens in the contract, never in the interface.

</details>

<details>
<summary><strong>I am a steward but I cannot see the Trace view.</strong></summary>

Check your profile in Settings, or open the link with `?as=steward`. An analyst reaching the
Trace view gets a styled 404 — on the published demo the server itself answers 404; that is
the intended behavior.

</details>

<details>
<summary><strong>A page shows 404.</strong></summary>

Either the URL names a view or a contract that does not exist, or a view that is not
available for your profile. The 404 page is styled and explains the case — you are never on
a blank screen.

</details>

<details>
<summary><strong>What does <code>TBD</code> mean on a column?</strong></summary>

The classification is not decided yet — typically awaiting a legal opinion. It is not a fifth
level: it never compares with C0-C3, never becomes the highest classification of a contract,
is never transmitted downstream, and stays out of the seed query. It feeds the steward's
review list until someone decides.

</details>

<details>
<summary><strong>What is the difference between a classification and a marking?</strong></summary>

Classification (C0-C3) is the sensitivity scale every property carries. A marking (e.g.
`EC_C3`, `COMEX only`) is an audience restriction on top of it, from a closed vocabulary,
posed at the source and transmitted to every derived column. Both inform; neither protects.

</details>

<details>
<summary><strong>Can I change the accent color, the layers, the grouping defaults?</strong></summary>

Yes — all of that is in `dataprodex.config.yaml`, created by `make config` and validated at
build time. Layers can be renamed, added, reduced to one, or dropped entirely
([ADR-0001](../adr/0001-layers-configurables-yaml.md)); the demo's raw/core/customer shape
is a default, not a law.

</details>

<details>
<summary><strong>Does the AI view send my data anywhere?</strong></summary>

The catalog makes no network call at all. The only exception is the optional AI view, which
sends the question you type to the demo function `/api/ask`; it is off by default, demo-only,
password-guarded and rate-limited. If it is not on your deployment, nothing leaves the page.

</details>

<details>
<summary><strong>Where does a metric's formula come from, and who owns it?</strong></summary>

From the semantic model files under `paths.ossie` — Apache Ossie or dbt — displayed as
written and copied unchanged by *Copy formula*. The owner appears only when dbt declares
`config.meta.owner`; otherwise the page says "not declared" (never the contract's team).
Nothing is computed, and the catalog composes no variant: a new definition is a pull
request on those files.

</details>

<details>
<summary><strong>The Metrics page lists duplicates. Are they really the same metric?</strong></summary>

Not necessarily. The findings come from **text comparison only**: same name or label with
different expressions, or the same compiled expression over the same columns under
different names. Equivalent calculations written differently are not detected, and
different-looking texts may still mean the same thing. The check (`make metrics-check`)
is a review signal for your CI, not a proof.

</details>

<details>
<summary><strong>Can I run the catalog fully offline?</strong></summary>

Yes. `make single` produces one self-contained HTML file — styles, scripts, and data
inlined — that runs from a double-click with no server, no network, nothing else.

</details>

<details>
<summary><strong>Where do I report something wrong in the catalog?</strong></summary>

In the contracts. The catalog is a faithful mirror of them: open a pull request on the
relevant contract (the contact is on the contract page), the next rebuild reflects it.

</details>

## Where to go next

- Usage, screen by screen: [03-analyst-guide.md](03-analyst-guide.md), [04-steward-guide.md](04-steward-guide.md)
- Every term defined: [02-concepts.md](02-concepts.md)
- The pipeline and its rules: [05-under-the-hood.md](05-under-the-hood.md)
- Your own deployment: [06-adopting-dataprodex.md](06-adopting-dataprodex.md)

---

Previous: [06 — Adopting dataprodex](06-adopting-dataprodex.md) · [All pages](README.md)
