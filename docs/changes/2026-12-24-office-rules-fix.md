- ✅ **The owner confirms each church before it counts** (24 Dec 2026, branch and thread `office-rules-fix`, Opus 5.6, effort high; many churches 4b, from the Architect's read of the office's
  rules): on Church & Trellis's own page (`office.html`) a new part, **Churches to confirm**, shows who registered a church, when, and its contact address, with **Confirm this church**,
  **Remove this registration** (asked twice) and **Find a church by its id**. Nothing a church sends is accepted or counted before it is confirmed; a prayer card from a church not confirmed yet
  shows no photo and can't be sent out. The office's rules (`office/firestore.rules`): only the owner sets `verified` or removes a registration (never a confirmed one); an owner's address can't
  stand for a church; a report's lists hold only short part names; licences are closed until something issues one; a church reading its own entry costs one read, not two. The office robot reads
  confirmed churches only, one record that fails no longer stops the others (the run ends red), its public log says only how much work was done, and long text is cut by whole characters. The
  owner's page signs in under a name of its own, apart from the church app. **The owner publishes `office/firestore.rules` again by hand** (`docs/OFFICE-SETUP.md` step 6). Nothing changes for a church.
