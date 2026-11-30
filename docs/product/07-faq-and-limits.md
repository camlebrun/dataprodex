# 07 — FAQ and limits

The honest page. dataprodex earns trust by saying precisely what it does not do — here is
that list, then the answers to the questions that come up most.

## What the catalog does not do

- **It measures nothing.** Quality checks and SLAs are declared by the contracts and never
  executed; lineage is declared, never observed. No check ever ran is ever shown as passed.
- **It protects nothing.** Classifications, profiles, and markings inform about what is
  declared; they control no access, and the catalog has no authentication. Access rights
  are set in the database.
- **It writes nothing.** No write action exists in the interface; every correction goes
  through the contract, by pull request, then a rebuild.
- **It computes no data.** The seed query reflects the declared structure; the real values
  live in the database.
- **It verifies nothing against reality.** No conformity check against the real tables;
  SQL expressions are shape-validated, never parsed or executed (see the demo's known limits
  in [`docs/demo-lot1.md`](../demo-lot1.md)).

## FAQ

**I am looking for a specific column but do not know its table.**
Search (`/`) covers columns and their descriptions. Type the name; it shows up with its
table.

**A table carries a `Forbidden` badge. Can I use it?**
Browsing its page is fine — the banner tells you at least one column is classified below its
sources. Treat that column with caution: report it to the steward or the owning team, and
get the contract fixed before building an analysis on it. The signal does not block
anything; it is a governance problem flagged in plain sight.

**The lineage shows an edge I believe is wrong.**
The edge exists because a contract declares it. The catalog never guesses; the correction
happens in the contract, never in the interface.

**I am a steward but I cannot see the Trace view.**
Check your profile in Settings, or open the link with `?as=steward`. An analyst reaching the
Trace view gets a styled 404 — on the published demo the server itself answers 404; that is
the intended behavior.

**A page shows 404.**
Either the URL names a view or a contract that does not exist, or a view that is not
available for your profile. The 404 page is styled and explains the case — you are never on
a blank screen.

**What does `TBD` mean on a column?**
The classification is not decided yet — typically awaiting a legal opinion. It is not a
fifth level: it never compares with C0-C3, never becomes the highest classification of a
contract, is never transmitted downstream, and stays out of the seed query. It feeds the
steward's review list until someone decides.

**What is the difference between a classification and a marking?**
Classification (C0-C3) is the sensitivity scale every property carries. A marking (e.g.
`EC_C3`, `COMEX only`) is an audience restriction on top of it, from a closed vocabulary,
posed at the source and transmitted to every derived column. Both inform; neither protects.

**Can I change the accent color, the layers, the grouping defaults?**
Yes — all of that is in `dataprodex.config.yaml`, created by `make config` and validated at
build time. Layers can be renamed, added, reduced to one, or dropped entirely
([ADR-0001](../adr/0001-layers-configurables-yaml.md)); the demo's raw/core/customer shape
is a default, not a law.

**Does the AI view send my data anywhere?**
The catalog makes no network call at all. The only exception is the optional AI view, which
sends the question you type to the demo function `/api/ask`; it is off by default, demo-only,
password-guarded and rate-limited. If it is not on your deployment, nothing leaves the page.

**Can I run the catalog fully offline?**
Yes. `make single` produces one self-contained HTML file — styles, scripts, and data
inlined — that runs from a double-click with no server, no network, nothing else.

**Where do I report something wrong in the catalog?**
In the contracts. The catalog is a faithful mirror of them: open a pull request on the
relevant contract (the contact is on the contract page), the next rebuild reflects it.

## Where to go next

- Usage, screen by screen: [03-analyst-guide.md](03-analyst-guide.md), [04-steward-guide.md](04-steward-guide.md)
- Every term defined: [02-concepts.md](02-concepts.md)
- The pipeline and its rules: [05-under-the-hood.md](05-under-the-hood.md)
- Your own deployment: [06-adopting-dataprodex.md](06-adopting-dataprodex.md)
