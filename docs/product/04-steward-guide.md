# 04 — Steward guide

[All pages](README.md) — part **4** of 7

You own the governance of the data products. The catalog gives you review lists that each
say **why** a column needs attention, and a Trace view to follow a classification across
every layer. Everything here is a signal about the contracts — the fix always happens in the
contract, by pull request.

> [!TIP]
> Switch your profile to **Data steward** in Settings, or open links with `?as=steward`.

## On this page

- [The Trace view: the review lists](#the-trace-view-the-review-lists)
- [The Trace view](#the-trace-view)
- [Forbidden classification signals](#forbidden-classification-signals)
- [Classification TBD](#classification-tbd)
- [Diffusion markings](#diffusion-markings)
- [Metric definitions to review](#metric-definitions-to-review)
- [Your daily loop, in short](#your-daily-loop-in-short)

## The steward dashboard: the review lists

The home page is the product's landing — no catalog data on it. The **Data steward** button
opens your dashboard ("To review"): the columns to examine, each with its reason (the Trace
tab opened without a column shows the same lists):

| Review list | What it flags | Where a row takes you |
|---|---|---|
| **Classified below its source** | Columns declared with a classification lower than the upstream columns they are built from | The column's trace (the column page for an analyst) |
| **Classification TBD** | Columns whose classification is not decided yet (an opinion is pending) | The trace, showing the upstream classifications to decide against |
| **Potential personal data** | Columns flagged `pii_potential`, declared but not confirmed | The contract page, focused on the right column |
| **Missing markings** | Columns that should carry a diffusion marking and do not | The column |

> [!TIP]
> Every list shows "Nothing to review" when there is nothing: **an empty list is good news.**

## The Trace view

The **Trace** view — steward only — follows one column through all the layers: its declared
classification, stage by stage, against the highest classification of its upstream.

- Open it with *Trace this column* on a contract page (steward profile), or from a review
  row.
- The trace reads left to right, from source to product; each stage shows the corresponding
  column and its classification.
- If the column is classified below its sources, a red **Forbidden classification** banner
  explains it in plain words: "A column cannot be classified below its sources."

> [!NOTE]
> Without the steward profile, the Trace view answers a styled 404 — that is the designed
> behavior, enforced **server-side** on the published demo, not just in the page. An analyst
> reaching a trace URL sees the same 404 page with the explanation.

## Forbidden classification signals

A `Forbidden` badge means exactly one thing: at least one column is declared with a
classification **lower** than the classification of the upstream columns it derives from.
Governance-wise, that is a downgrade nobody should perform silently.

The badge appears in three places, and always means the same thing:

1. Register rows — the whole contract is flagged,
2. Contract pages — the banner explains which columns,
3. The home page alerts.

> [!IMPORTANT]
> The signal is **informative**: it flags a governance problem to fix in the contract; it
> never blocks the build. The cause is in the contract, and the catalog will not correct it
> by itself.

## Classification TBD

`TBD` is the honest state of "not decided yet" — not a fifth classification level. While a
column is TBD:

- it feeds your "Classification TBD" review list, so nothing undecided slips through;
- it stays **out of the seed query** — nobody queries a column whose status is not settled;
- it is never the highest classification of a contract, never a forbidden gap, and never
  transmitted downstream.

When you settle it, edit the contract's classification and open a pull request; the next
build clears the list.

## Diffusion markings

Beyond C0-C3, some columns carry a **diffusion marking** — an audience restriction from a
closed vocabulary (in the demo: `EC_C3`, export control; `COMEX only`, executive committee
only). Two rules matter for you:

- A marking is **posed at the source** and **transmitted transitively**: any column derived
  from a marked column carries the marking, and the validator (rule L021) enforces the
  propagation in the contracts.
- A marking **informs about intended diffusion; it controls nothing**. Actual access rights
  are set in the database. If a marked column is readable by the wrong people, the fix is
  an access-control change, not a contract change.

Markings show on register rows and contract pages, and the `?show=<marking>` filter isolates
them.

## Metric definitions to review

When the Metrics view is configured, two lists are yours to review on its front page:

- **Left out of the build** — semantic model files that were invalid, of an unsupported
  version, with an ambiguous source or a duplicate name. A faulty file never silently
  disappears: the build succeeds and names the file and the reason (`--strict` fails the
  build instead, for a CI that wants it hard).
- **Possible duplicates** — metrics sharing a name or a label with different expressions,
  or the same compiled expression over the same columns under different names. The finding
  is **text comparison only**: equivalent calculations written differently are not
  detected, and the page says so. `make metrics-check` prints the same findings as JSON
  and exits non-zero, so your CI can block on them.

Both profiles see the same lists; the fix is always a pull request on the semantic model
files, never a click in the catalog.

## Your daily loop, in short

```text
Open the steward home
  -> read the review lists
  -> for each flagged column: open its trace, compare declared vs upstream
  -> decide, edit the contract, open a pull request
  -> the next build refreshes the lists — an empty list is the goal
```

What the catalog shows you is always what the contracts declare; your job is to make the
declarations true. For the terms, see [02-concepts.md](02-concepts.md); for the validation
rules that guard these declarations, [05-under-the-hood.md](05-under-the-hood.md).

---

Previous: [03 — Analyst guide](03-analyst-guide.md) · Next: [05 — Under the hood](05-under-the-hood.md) · [All pages](README.md)
