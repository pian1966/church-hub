# Plan: Petty cash – a simple tin system for staff

Status: planned (27 Nov 2026), reviewed by Opus (1 Dec 2026, see "Changes after review"). **Stages 1 and 2 are built:
rules and data (0.126.1: `js/petty.js`, `firestore.rules` "Petty cash", `Store.pettySave`), screens (0.128.0: `js/mod-petty.js`) and month end (data and rules 0.129.1, screens 0.130.0). Stage 3's rules and data are built (0.131.0): transfers between tins and the
per-tin own-spend switch, with minimum screens; Church health lines, the Finance line and the low-balance nudge are Sonnet's next.** See "Built so far" at the end. Asked for by the Rector on 27 Nov 2026. A module `petty`
(`js/mod-petty.js`, rules file `js/petty.js` – pure and tested), off until an Administrator switches it on in
**Settings → Apps**. Handover: `docs/architecture/handover/petty-cash-opus.md` (rules and data) and
`petty-cash-sonnet.md` (screens). All questions are decided; made-up demo figures only (the repository is public).

## The idea
Staff spend small amounts of church money. Petty cash gives one place to see what is in each tin, what went out, who took it and why.
1. There are **several tins**. A tin is **shared** (several people use it) or **personal** (one person). Each has its own float,
   balance, low-balance level and month close.
2. Staff **record a spend** against a tin: amount, what for, category, date and a **photo of the slip (always required)**.
3. The **Keeper** checks the slip and approves it. The first Keeper is the church secretary; Administrators can change or add Keepers.
4. When a tin is low the Keeper **tops it up**. Cash moved between tins is a **transfer** (out of one, into the other).
5. At month end the Keeper **closes the month** for each tin; the Treasurer and Council see a one-page summary.

## Who sees what
- **Staff** (Administrators, Pastors, Roster coordinators, Children's ministry): record spends on the tins they may use; see those
  tins' balances and their own spends.
- **Keeper** (job `keepers` in `js/access.js`): sees every tin; approves, tops up, transfers, creates tins, closes months.
- **Treasurer and Council**: every tin, entry and summary, **read only** (only the Council sees finances to begin with; may widen later).
- Members and attendees: nothing.

## Approval rules (decided)
- Up to **R500**: the Keeper's approval is enough. **Over R500**: a second approver as well – an Administrator or a Council member,
  never the person who spent it, never the Keeper who gave the first approval. The R500 level is a setting (church's own currency).
- **May someone approve their own spend?** The Administrator's choice: a switch **"People may approve their own spends"**, **off by
  default**, set for the whole church or per tin. On: up to R500 on that tin. Over R500 always needs someone else. The app records who
  approved each spend so the Council can see it. Only Administrators (and the Rector) change the switch and the R500 level; changes
  go into the history.

## Two kinds of spend (decided: both)
- **"I took cash from the tin"**: cash leaves the tin **when it is taken**, not when the spend is approved. The person records the amount
  taken straight away, with no slip yet: the entry is **Cash out – slip to follow**. Once they have the slip they add the photo, the real
  amount and any change back, and only then can it be sent for approval. (This is the one time an entry exists without a slip; it can
  never be approved without one, except a lost slip below.)
- **"I paid and need reimbursing"**: paid with their own money; once approved the Keeper pays them back from the tin and marks it
  **Reimbursed**. The balance drops when the reimbursement is paid; the Keeper sees what is still owed.

## Slip photo (decided: compulsory)
- Every spend needs a photo of the slip, whatever the amount and kind. It cannot be sent for approval without it ("Cash out – slip
  to follow" is recorded first but waits for the photo before it can be sent).
- Photos are kept with the app's existing file storage (`saveFile`, files in parts in the database – no paid Firebase Storage),
  shrunk on the phone to about 300 KB or less.
- Works offline: kept on the phone, sent when there is signal. Shrunk before upload to save data.
- The Keeper may send a spend back ("please retake the photo").
- **Lost slip (exception):** only an **Administrator** may approve a spend whose slip is lost, and must write a reason. It is marked
  **Slip lost** on the entry, in the month summary and in Church health; over R500 it still needs a second approver. The Keeper cannot
  do this alone.

## Money rules
- Amounts in the church's own currency, set once in Settings.
- Amounts are kept in whole cents, so rounding never drifts.
- A spend cannot take a tin below zero unless the Keeper agrees.
- Nothing is silently deleted: a mistake is **voided** with a reason (Undo and Version history apply).
- A balance is always **worked out from the entries**, never typed in. Each tin card shows two figures: **Cash in the tin** (what
  should physically be there: drops as soon as cash is taken or a reimbursement is paid) and **Waiting for approval** (spends not yet
  approved).
- **Adjustments** (shortage or surplus): when the cash counted differs from what the app expects, the difference is recorded as an
  adjustment entry with a reason ("short R40 – cannot account for it"), approved by an **Administrator** (not the Keeper). Without this
  a shortage would carry forward forever.
- **A closed month is locked.** Its entries cannot be changed or voided, and nothing can be recorded with a date inside it. A mistake
  found later is corrected in the current month (a void or adjustment with a reason that names the earlier entry).
- **Closing a month needs two people.** The Keeper counts the cash and closes the month; a second person – the Treasurer, an
  Administrator or a Council member, not the Keeper – confirms the count and the month's top-ups. The month shows "Waiting for
  confirmation" until then.
- **The Keeper's own spends** are approved by someone else: another Keeper or an Administrator (unless own-spend approval is switched on
  for that tin and the amount is within the level).
- Categories (starter list, the Keeper edits): Stationery and printing · Refreshments · Cleaning and maintenance · Travel and fuel ·
  Children's ministry · Hospitality and gifts · Other.

## Ties with the rest of the app
- **Messages** (built 0.134.0 – see the last section): Keeper told of a spend waiting; the person told of approved / sent back /
  reimbursed; second approvers asked for anything over the level; a low-balance nudge to the Keeper.
- **Finance** (`docs/FINANCE-PLAN.md`): petty cash totals (all tins) as a line in budget vs actual.
- **Church health**: spends waiting over a week; reimbursements owed over a week; cash taken with no slip added yet; a month not yet
  closed on any tin; a closed month not yet confirmed by a second person; slips marked lost; adjustments (shortages and surpluses);
  own-spend approvals where that switch is on; **possible split spends** (several spends by the same person on the same tin within two
  days that together go over the second-approver level).
- Financial year starts in May (a setting); summaries can show the year to date. Usage dashboard counts it like any part.
- **Setup tool**: a step "Switch on petty cash, choose the Keeper, create the first tin, set its float, choose whether people may
  approve their own spends".
- Offline and data-saving: spends and photos are saved on the phone and sent later. The database sends queued changes by itself, but
  photos need the app's own "waiting to send" list on the phone; the person must see clearly if a spend or photo is still waiting or
  could not be sent (for example, the rules refused it), so nothing quietly disappears.

## Build in three stages
So the secretary can start using it sooner, each stage is its own pull request:
1. **Core**: tins, both kinds of spend (with "Cash out – slip to follow"), the slip photo, approvals (Keeper, second approver, lost
   slip), top-ups, the two figures on each tin card.
2. **Month end**: closing a month, the cash count, the second person's confirmation, adjustments, the month summary, print and download.
3. **Extras**: transfers between tins, the per-tin own-spend switch (stage 1 has the church-wide switch only), Church health lines,
   the Finance line, the low-balance nudge.

## Records and privacy
- Keep petty cash records as long as the church keeps its financial records – usually **at least five years** in South Africa;
  the Treasurer or auditor confirms. A setting, so other churches set their own.
- Slip photos can show names or card details: staff are told not to photograph card numbers, and photos are readable only by those
  who may read the entry (POPIA section "Petty cash").
- A shared tin's members see the tin's figures and their own spends; the Keeper, Treasurer and Council see every entry.

## Changes after review (1 Dec 2026)
Opus reviewed the plan before building and these were agreed: "I took cash" leaves the tin when taken ("Cash out – slip to follow");
two figures on each tin card; adjustments for shortages and surpluses (Administrator approves); a closed month is locked; closing a
month needs a second person to confirm the count and top-ups; the Keeper's own spends are approved by someone else; a Church health
line for possible split spends; slip photos in the existing file storage, about 300 KB; a visible "waiting to send" list for offline
photos; amounts in cents; building in three stages; records kept at least five years (Treasurer confirms).

## Reports (built 0.133.0 – asked 2 Dec 2026)
Built: Petty cash → Reports (`#/petty/reports`), sums in `js/petty-report.js` (`tests/petty-report.test.js`). Decided when building: *Both* is the default; voided entries and drafts are not listed;
opening and closing are always the real cash, with a note of what a Confirmed or Unconfirmed choice leaves out; in an all-tins report a transfer is confirmed only when both tins' months are.
Entries still waiting are listed but not counted. Council members who are not staff can already open the page – no access change was needed. As asked:
- **A Reports page** (Keepers, Administrators, Council members; read only) with the usual Print and Download (CSV), in the style of the month summary and the roster print.
- **The period:** a financial year (it starts in May – a setting – so "this year", "last year"), a quarter, a month, or any two dates.
- **Which tins:** one tin or all of them.
- **Which transactions – the person chooses:** **Confirmed**, **Unconfirmed** or **Both**. An entry is *confirmed* when its month is closed and a second person has confirmed it (`pettyMonths.confirmedBy`);
  it is *unconfirmed* when its month is closed but not confirmed, or not closed yet. The heading and the file name say which was chosen, and "Both" marks the unconfirmed amounts, so the year
  can be matched with what the Treasurer signed off. (Open to decide when building: the default – suggested *Both*; and whether voided entries are listed, suggested no.)
- **What it shows:** opening and closing cash for the period, top-ups, spending, adjustments and transfers, totals by category and by person, and every entry.
- **How:** a new pure, tested rules file (for example `js/petty-report.js`) that only reads `pettyEntries`, `pettyMonths` and `pettyTins`, with the screen in `js/mod-petty.js`; **Sonnet**. No new data, so
  no change to `firestore.rules`; if that turns out to be wrong, stop and hand it to Opus. Update Help, What's new, the brochure's `reviewed-for` and the setup tool as the usual rules say.

## Out of scope
Bank reconciliation, the church's main accounts, payroll, anything with real bank details.

## Built so far (stage 1, data and rules – 1 Dec 2026, Opus)
Choices made while building (the plan's open points):
- **The running total:** each tin keeps `cash` (cents), `steps` and `lastEntry`. An entry that moves the cash must change the tin in the same
  write, one step on and pointing at itself, by exactly what the entry does (`Petty.effect`); the rules allow no other change to it. No
  server function (which would need Firebase's paid plan). `Store.pettySave` does it in a transaction, so two people spending from one tin
  at once can't spoil the total; Church health also compares it with the sum of the entries.
- **Approvals** are two fields: `keeperOk` (the first: a Keeper or Administrator who didn't spend it; the spender only where own-spend
  approval is on and within the level; a lost slip only an Administrator) and `secondOk` (over the level: an Administrator or Council
  member, neither the spender nor whoever gave `keeperOk`). Either may come first; the entry says approved exactly when complete.
- **Who sees what:** Keepers, Administrators and Council members everything (the Treasurer is on the Council); the people who use a tin see
  the tin and their own entries only – not each other's on a shared tin. Members and attendees nothing.
- **Version history:** not used for petty cash. An entry can't be changed once it is sent, and it carries its own record (who recorded,
  approved, sent back, voided, and why); tin changes and petty cash settings go to the audit log.
- **Settings:** `pettyLevel` (cents, default 50000), `pettySelfApprove` (default off), `keepers.petty` – only Administrators and the Rector
  change these; `pettyKeepYears` (default 5).
- **Offline:** decided 1 Dec 2026 for the whole app (`docs/OFFLINE-SAVING-PLAN.md`, 0.127.0): everyday changes wait on the device and
  are sent box by box when back online. Petty cash spends join once their screens exist: a spend waits as a whole and is saved with
  `Store.pettySave` (a transaction) when back online, so the tin's total is worked out from the database as it is then.
- **Shared sign-ins:** Firestore allows 1000 rule steps for a whole write (the entry, its tin and its slip together), so the petty cash
  rules look up the person once and act as the sign-in's main person only. Someone who shares an email address with their spouse
  records and approves petty cash as the main person on that sign-in.
- Not yet: transfers, adjustments, closing a month (stage 2–3); the rules refuse those entries until then.

## Built so far (stage 1, screens – 1 Dec 2026, Sonnet)
`js/mod-petty.js` (routes `#/petty`, `#/petty/waiting`, `#/petty/spends`), `css/petty.css`, `js/i18n/petty.js`, `docs/help/petty-cash.md`, `tests/app/petty.js`.
Choices made while building:
- **Where things are:** the page's **More** menu holds *Top up a tin…* and *Tins…* (Keepers and Administrators) and *Petty cash settings…* (Administrators and
  the Rector), rather than a separate Settings page; the app's menu entry opens for anyone with `petty.use` and for Council members (read only).
- **Drafts:** a spend is saved by itself as a draft once anything is filled in (`Store.pettySave`, one write at a time). The kind (I took cash / I
  paid) can't change once saved (the rules forbid it), so changing it throws that draft away and starts a fresh one, carrying the photo.
- **Photos:** shrunk on the phone to at most 1,400 pixels and under about 390,000 characters; the photo goes up with the entry (`opts.slip`).
- **Below zero:** if a spend or payment would take a tin below zero the message says so, and a Keeper or Administrator gets *Let it go below zero*.
- **Offline:** see "Built so far (offline spends)" below.
- **Who may spend:** only people listed as a tin's users (the rules require it), so a Keeper who also spends must be added to the tin.
- **Not yet:** (the month summary, closing a month and the cash count came with stage 2, 0.130.0); transfers between tins, the per-tin own-spend switch, Church health lines, the
  Finance line and the low-balance nudge (stage 3). No Undo bar: petty cash isn't versioned (an entry can't be changed once sent; mistakes are voided with a reason).

## Built so far (offline spends – 1 Dec 2026, Opus, 0.129.0)
- **What may wait** (`Offline.WAIT.pettyEntries`, `js/offline.js`): only a person's own spend in their own hands – a draft, cash taken
  ("slip to follow"), sent for approval with its slip, or fixed after being sent back. Approving, sending back, paying back, voiding,
  top-ups, tins and settings need a connection (Church & Trellis says so). Never on a shared or public computer.
- **How it waits** (`js/store.js`, `pettyQueue`): as a whole – the entry and its slip photo together – in the device's waiting list
  (`{ path, petty: true, before, mine, slip }`). A draft made and thrown away offline leaves nothing to send. Back online it is saved
  with `pettySave` (one transaction), so the tin's total is worked out from the database as it is then and the rules check it as usual.
- **Before it waits:** the same sum is done on the phone with the tin's total less what is already waiting, so taking more than the
  tin holds is refused at once rather than later.
- **Someone else changed it meanwhile** (a Keeper voided it, an Administrator marked its slip lost): the transaction compares the
  status with the one the person last saw and saves nothing; the spend stays under "couldn't be sent" with the reason ("Someone else
  changed this spend while you were offline."). Any other refusal (for example the tin went too low meanwhile) shows its reason too.
- **The tin card** shows the tin's running total (`tin.cash`) plus what the person's waiting spends do to it (`Petty.pendingFor`).
  This also fixed a stage 1 mistake: a person on a shared tin (who sees only their own entries) was shown the sum of their own entries.

## Built so far (stage 2, data and rules – 1 Dec 2026, Opus, 0.129.1; the screens are in the next section)
Choices made while building:
- **Months:** `pettyMonths/{tin}_{YYYY-MM}` keeps the count: expected (the tin's running total when counted – the rules check it is the
  database's own figure), counted, the difference, who closed it and why it differs, and later who confirmed it. Closing moves the tin's
  `closedTo` on to that month in the same write; it never moves back.
- **What a count is compared with:** the tin's cash *at the moment of counting* (which may include a few days of the next month), not the
  sum of the month's entries – the cash in the tin is what can be counted. The month summary (by dates) is shown alongside.
- **Only past months**, and only once nothing in them is still moving (cash taken without a slip, waiting, sent back, "I paid" not yet paid
  back) – checked by the app (`Petty.unfinished`); the rules can't count a collection, so they lock whatever is there.
- **Locked:** nothing dated in or before a closed month can be recorded, changed or voided – a draft may still be moved to today or thrown
  away. A mistake found later is put right in the current month.
- **Adjustments** are made only together with the month's count that found the difference (dated today, so in the open month), by its
  Keeper; an Administrator who didn't record it approves it, and only then does it move the cash. To reject one, an Administrator or
  another Keeper voids it with a reason (the difference then shows again at the next count).
- **Confirming:** once, by an Administrator or Council member who didn't close it; nothing else in the record can change. No reopening.

## Built so far (stage 2, month end screens – 1 Dec 2026, Sonnet, 0.130.0)
`js/mod-petty.js` (routes `#/petty/month` and `#/petty/summary/<tin>/<YYYY-MM>`), `css/petty.css`, `js/i18n/petty.js` and `js/lang/st.js`, `docs/help/petty-cash.md`,
`tests/app/petty.js`, `tests/petty.test.js`. Nothing in `js/petty.js`, `firestore.rules`, `plan()` or the fake database changed. Choices made while building:
- **Month end tab** (Keepers, Administrators and the Council; a badge counts what is waiting for the person): a card for each tin (closed up to which month, what is
  ready to count, or how many spends must be finished first) and, below, the closed months, each marked Confirmed or Waiting to be confirmed. Only Keepers get
  **Count the cash…** (on the tin's card, not in the page head: the page's one main button stays *Record a spend*).
- **Counting the cash** (`Store.pettyClose`): choose the month (the latest that has ended is offered first; closing a later month closes the earlier ones with it – a note says so),
  see the month's figures and what the tin should hold now, write the cash counted; the page says the count matches, or how much it is short or over and then asks why.
  **Close the month** stays off until there is a count, a reason when it differs, nothing left unfinished (those spends are listed, each opens), and a connection.
  A tin with no entries is never offered a month.
- **The adjustment** shows on Waiting for approval as *The cash count was short/over*; only an Administrator who didn't record it can approve (the page says so to everyone else,
  including the Keeper who counted). Only then does the tin's cash move. Rejecting is *Void this…* with a reason; an adjustment is never sent back.
- **Confirm** (`Store.pettyConfirm`): on the month summary the one main button is *Confirm the count…* for an Administrator or Council member who didn't close the month; it asks once
  and says it can't be undone. For everyone else the main button is *Print*. The rules decide who may (`Petty.confirmMonth`).
- **Month summary:** the figures, who counted and who confirmed, the adjustment from the count (listed by its month: it is dated in the open month), and every entry of the month.
  *Print* uses the roster's way (`#print-only`, A4 portrait, ruled table, a place to sign); *Download as a spreadsheet* is a CSV (a cell that starts like a formula is protected).
  Both are audit-logged.
- **Closed months:** a tin card says *Closed up to …*; an entry in a closed month shows a gentle note ("put it right in this month instead") and offers no buttons; the spend form's date
  can't be set into a closed month, and a draft dated in one is dated today when opened.
- **To-do list:** Keepers are told which tins are ready for their count, and approvers which months wait to be confirmed.
- **Not yet:** Church health lines for month end on the Home card (the counts are in `Petty.health`), the Finance line, transfers between tins and the per-tin own-spend switch (stage 3).

## Built so far (stage 3, rules and data – 2 Dec 2026, Opus, 0.131.0; minimum screens, Sonnet polishes)
Choices made while building:
- **A transfer** is one entry (`type: 'transfer'`): `tin` (where the cash comes from), `toTin` (where it goes), `amount`, `note` (why –
  required), `by`, `keeperOk` / `secondOk`, `step` and `toStep`. No kind, slip or category: it is not a spend.
- **Who records one:** a Keeper or an Administrator (the plan: "the Keeper … transfers"). Staff and the Council don't.
- **Who approves it:** never the person who recorded it – not even when they are also an Administrator. First approval: another Keeper
  or an Administrator. Over the level (R500): also a second approver as for spends – an Administrator or Council member who is neither
  the recorder nor the first approver. Either may come first. Own-spend approval never applies to transfers.
- **When the cash moves:** only when it is approved – recording moves nothing. Then both tins move in the **same write** (one transaction in
  `Store.pettySave`, `Petty.transferMove`): the tin it comes from down by the amount, the other up by it, each one step on with
  `lastEntry` pointing at the transfer; the entry's `step` matches the first tin's new step and `toStep` the second's. The rules check
  both tins (old total ± amount = new total), so the 1000-steps-per-write and the running-total guarantees still hold. A transfer can
  **never** take a tin below zero (there is no "let it go below zero" for transfers). The Keeper moves the physical cash once it is
  approved (the screen says so).
- **Closed months:** a transfer dated in a closed month of **either** tin is refused – by the app (`Petty.newTransfer`, `isOpen` on both)
  and by the rules (on creating, approving and voiding). A waiting transfer also stops either tin's month from closing
  (`Petty.unfinished` counts transfers into a tin as well as out of it).
- **Mistakes:** a waiting transfer may be voided with a reason by a Keeper or Administrator – including whoever recorded it (nothing has
  moved). An approved transfer is **never voided**: the cash is moved back with another transfer whose reason names the first. (Voiding
  one would mean moving two tins back after either might have closed a month; a second transfer keeps both months' records true.)
- **Offline: online only, deliberately.** Spends may wait on a phone because they are a person's own record and the waiting list's check
  (`pettyQueue`) works on one tin. A transfer is a Keeper's change to two tins that someone else approves – approving already needs a
  connection, a transfer is desk work rather than something done in a shop with no signal, and a transfer refused later (a tin closed
  or emptied meanwhile) would be confusing to sort out. `Offline.mayWait` refuses it (tested), and the screen says it needs a connection.
- **Balances and summaries:** `Petty.effectOn(entry, tin)` and `Petty.touching` count a transfer out of one tin and into the other, so
  `cashIn` (and Church health's running-total check) stays exact for both; `monthSummary` has `transferredIn` and `transferredOut`.
- **Audit and history:** each transfer is audit-logged when recorded, first approved, approved and voided (`Store.pettySave`). Petty cash
  is still not in Version history: an entry can't be changed once sent, and it carries its own record of who did what.
- **The per-tin own-spend switch: both ways, as the plan says** ("set for the whole church or per tin"). A tin's `selfApprove` is
  `true` (**Allowed on this tin** – even when the church's setting is off), `false` (**Not allowed on this tin** – even when the church's
  is on) or absent (**As the church's setting**). The church-wide `pettySelfApprove` stays **off by default**: the rules read it as
  false when it isn't there, and a tin without its own choice follows it. Over the level, someone else always approves, whatever the switch.
- **Who sets it:** only Administrators and the Rector (the rules: a Keeper can't create a tin with it or change it; the Rector may change
  that one field and nothing else). It is set in **More → Petty cash settings…** under *Own spends, tin by tin* (`Petty.setSelf`,
  `Store.pettyTinSwitch`, which writes only `selfApprove` and is audit-logged). A Rector who isn't a Keeper or on the Council can't read
  the tins, so sees no tins there.
- **Church health** (counts ready in `Petty.health`, the Home card lines are Sonnet's): `transfersWaitingLong` (a transfer waiting over
  a week) and `selfOnTins` (tins allowed own approval while the church's setting is off).
- **Not yet (Sonnet, `docs/architecture/handover/petty-cash-sonnet.md` "Stage 3: what is left for Sonnet"):** the Church health lines on
  the Home card, the Finance line, the low-balance nudge, Messages for transfers, and polish of the transfer and per-tin screens.

## Built so far (stage 3, screens – 2 Dec 2026, Sonnet, 0.132.0)
- **Church health lines** on the Administrator's Home from `Petty.health`, only when Petty cash is on and the entries have arrived
  (`js/health-ui.js` `pettyCounts`). Counts only. The weekly "waiting" line uses `waitingLong` alone, which already includes
  transfers (adding `transfersWaitingLong` would count them twice). "Totals don't match" is not judged while offline or while a
  spend waits to be sent.
- **Finance line** on the month summary: spent from all tins this financial year (`Petty.yearStart`, `Petty.spentBetween`);
  `settings.financeYearStart` (month 1–12, May unless set), chosen by Administrators in Petty cash settings.
- **Low-balance nudge:** a To do for Keepers and Administrators, marked priority (Home shows only eight). No Messages.
- **Polish:** Move cash dialog (two tins with an arrow, never the same twice, what each holds afterwards, second-approver note);
  ⇄ and "From → To" in lists, + / − on a tin's month summary and print, *Moved in / Moved out* on paper; transfers under their own
  heading on Waiting for approval; a three-way switch per tin and a tag on tins that differ from the church.

## Built so far (finishing – 2 Dec 2026, Opus, 0.134.0)
- **Messages** (`Petty.notices`, `Petty.noteWords`; `js/mod-petty.js` `tell`; `Store.onPettySaved`, `Store.pettyNote`; `firestore.rules`
  `pettyNote`). The old messages rules let none of these through (a spender may only write to a minister or a Midweek Group leader), so
  a petty cash message is its own kind: `kind: 'direct'`, `about: 'petty'`, `aboutId` (the entry, or the tin when low), `petty` (what it
  says). Who is told:
  - **waiting** – a spend sent for approval → the Keepers (an Administrator when the spender is the only Keeper); not when the spender
    may approve it themselves (own approval on, within the level) – from the spender.
  - **transfer** – a transfer recorded → the other Keepers and the Administrators.
  - **second** – the first approval given on something over the level → Administrators and Council members (never the spender or the
    first approver) – from the first approver. A second approver who goes first needs no message: the Keeper was already told.
  - **approved / back / paid** → the spender (for a transfer, whoever recorded it; for a count difference, the Keeper who counted).
  - **low** – the change took a tin below its low mark → its Keepers and Administrators (the To do stays too).
  Nobody is told about their own change.
- **Never twice:** each message goes to **one** person (so the rules can check that person may be told) and its id is made from what
  it is about: `petty_<entry>_<note>[_<round>]_<person>` – the round (the digits of `decidedAt`, once the spend has a "sent back" note)
  lets a spend sent back and sent again be told about again; a low tin's id carries the tin's step. The database refuses a second
  message with the same id, so a retry, two open tabs or a spend sent from the waiting list can never send it twice (`Store.pettyNote`
  is quiet about that refusal).
- **Offline:** messages are worked out only once the database has the change (`Store.onPettySaved` is called after the transaction –
  also when the phone sends a spend from its waiting list). A spend saved offline is told about when it is sent, by the spender's own
  phone; nothing waits on the phone for messages.
- **POPIA:** the stored message holds only its title and what it is about – no amount, description or names (Pastors read every
  message and don't see petty cash); the words are made for the reader from the entry when Messages opens (`PettyUI.note`).
- **Names (`pettyNames/{personId}`: name):** a Council member who isn't staff can't read the people list, and people who have left may
  be removed, so reports and screens showed "Someone". Each person now writes their own name when they use Petty cash, and a Keeper
  or Administrator writes the names of the people on the records they can see; read by the Keepers, Administrators and Council.
- **Church health:** `notClosed` uses `Petty.closable` (a tin whose only entries are in this month has nothing to close yet);
  `slipLost`, `ownApprovals`, `splits` and `adjustments` count the current financial year only (`yearStart`), and their lines say so.
- **Reports, checked as a Treasurer would:** a month's report gives exactly the month summary's figures and entries on each tin, and a
  year is its twelve months added up (tested on a whole made-up year with transfers both ways, cash taken, "I paid", count differences,
  drafts, voided and waiting entries). Changed: a count difference's title names the month counted ("The cash count for April 2026 was
  short"); the report says when it lists a count difference for a month before the period, and when a month in the period has one dated
  after it (`countsBefore`, `countsAfter` – e.g. April's count closed in May, in the next financial year); the unconfirmed note now
  includes count differences and cash moved. Transfers and Confirmed / Unconfirmed were right (a transfer is confirmed on all tins only
  when both tins' months are).
- **A Keeper who isn't on the staff** (a volunteer Treasurer, say) can't read the people list, so couldn't tell who the Administrators
  are. The Administrators' app now keeps the second approvers in Settings, as it does the ministers: `settings.pettyApprovers` =
  `{ admins, council }` (ids only; `Store.pettyApprovers`, kept up to date when people or Leadership groups change, once Petty cash is
  on). No rules change: `pettyNote` still checks each person told is really an Administrator or on the Council.
- **Still to do** (`docs/ROADMAP.md`): see "Petty cash – what is left".

