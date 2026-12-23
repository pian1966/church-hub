- ✅ **Pastoral care: Count again, and a Council report that keeps its words** (23 Dec 2026, branch and thread `visits-screens-data-leftovers`, Opus 5.6,
  effort medium; items 13 to 15 of `docs/architecture/handover/visits-screens-opus.md`): on Reports, pastors and the coordinator can count a month's visits
  again – the difference first, then **Use the new counts**, with Undo (`Store.careRecount`). The Council report's three boxes and the fuel fund figure save by
  themselves and are kept with that half-year (`Store.careCouncilSave`, `careStats/council-…`). A visit counts under the household (`Visits.household`,
  `familyId` first), and one recorded late no longer puts the last date back. Church health's line on Care Group leaders' lists counts only lists that are
  really wrong: a pastor's phone loads `settings/careLeads`, and other phones know their own leaders from their Care Groups. No rules or access change.

Roadmap:
- done: ⬜ **Left from step 6** (Opus; `visits-screens-opus.md` items 13–17)
- add under Phase 2 – People and pastoral care: ⬜ **Pastoral care: a way in to the reports for Council members** (`visits-screens-opus.md` item 17; the rules already let them read the totals)
- add under Phase 2 – People and pastoral care: ⬜ **Pastoral care: Record a visit should offer the others in the household** (`visits-screens-opus.md` item 15b)
