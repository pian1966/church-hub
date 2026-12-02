# Petty cash – the part for Sonnet

**Stage 1's screens are built (0.128.0, `js/mod-petty.js`; choices in `docs/PETTY-CASH-PLAN.md` "Built so far (stage 1, screens)").** Still to do from the list below: the month summary, closing a month, the cash count, adjustments, print/CSV (stage 2); transfers, per-tin own-spend switch, Church health lines (stage 3).

**Model: Middle (Sonnet).** Screens and styling, following `docs/PETTY-CASH-PLAN.md`. **Wait for Opus** (`petty-cash-opus.md`), stage by stage (the plan's "Build in three stages": do the screens for the stage Opus has finished): the data
layer, the rules and `js/petty.js` (balance, "who must approve") must exist first. Do not touch `firestore.rules`, `js/store.js` or the
approval logic – if a screen needs a change there, stop and hand it up (`MODELS.md` rule 1). Use `Petty.*` for every balance and approval
decision; never re-work them in a screen.

## What Opus built for stage 1 (0.126.1)
- `js/petty.js` – use it for everything: `Petty.figures(tin, entries)` (cash in the tin, waiting, owed, low, slips to add), `Petty.money` /
  `Petty.cents` (amounts are whole cents), `Petty.mayApprove(entry, who, tin, settings)` ('keeper' | 'second' | ''), and the changes
  `newSpend`, `cashOut`, `submit`, `approve`, `sendBack`, `lostSlip`, `reimburse`, `voidEntry`, `newTopUp` – each returns the new entry or
  throws an Error whose message is for the person (show it through `T()`; add its words). `who` = `{ id, ids, admin, keeper, council }`.
- `Store.pettySave(entry, { slip, allowBelow })` saves it (and the slip photo, and the tin's running total) – a Promise; `Store.pettyTinSave(tin)`,
  `Store.pettySlip(id)`, `Store.pettyDeleteDraft(id)`; `Store.list('pettyTins')`, `Store.list('pettyEntries')` (already only what this
  person may see). Keepers: `Access.jobHolders('pettyKeepers', 'petty', settings, people)`; permissions `petty.use`, `petty.keep`, `petty.admin`.
- When the screens are built, remove `soon: true` from the `petty` part in `js/access.js` (then it appears in Settings → Apps) and change the
  line in `tests/access.test.js` that expects it to be a placeholder.
- **Offline:** decided (`docs/OFFLINE-SAVING-PLAN.md`): spends should wait on the device and be sent when back online. Opus adds petty cash to
  the waiting list (it needs `Store.pettySave` replayed as a transaction, not the box-by-box merge); until then the form says kindly that a
  spend needs a connection.

## Paste this to Sonnet
> You are working on Church & Trellis (read `CLAUDE.md`, `docs/PETTY-CASH-PLAN.md`, `docs/architecture/handover/petty-cash-sonnet.md`).
> Say which tier you are running at. Work on the same branch as Opus's part, from the latest `main`. New module `js/mod-petty.js`
> (`Hub.register`, off until switched on in Settings → Apps), `css/petty.css`, `js/i18n/petty.js` + `js/lang/st.js`, `docs/help/petty-cash.md`,
> `tests/app/petty.js` (add it to one of the four lists in `.github/workflows/tests.yml` and the default list in `tests/app.test.js`).
>
> **Screens** (follow CLAUDE.md "Screen layout": page-head, one main button, `Hub.menu` for the rest, friendly empty states, 390px wide):
> 1. **Petty cash home**: a card for each tin the person may use, each with its own gentle colour and a big friendly
>    **Cash in the tin** ("R1,240 in the office tin") with a smaller **Waiting for approval** figure under it (both from `Petty.*`), a warm warning colour under the tin's low level, and one main button **Record a spend**. Keepers also see
>    **Waiting for approval** (count) and **Waiting to be reimbursed** (amount). Keepers, the Treasurer and Council also see all tins with a
>    combined total.
> 2. **Record a spend**: one short form that **saves automatically as a draft** (no Save button): tin (pre-chosen if only one), two big
>    choices **I took cash** / **I paid and need reimbursing**, amount, what it was for, category, date (today), **slip photo – required**
>    (camera first; shrink before upload; works offline), optional note. The send button stays off until the photo is there. Over the level,
>    say plainly that a second approver will be asked. "I took cash" can be recorded **at once without the photo** as **Cash out – slip to
>    follow** (the cash has left the tin); the person comes back to add the photo, the real amount and any change back, and only then can
>    send it. Show these on the home page as "Slip to add". A small **Waiting to send** list shows spends and photos still on the phone,
>    and clearly says if one could not be sent.
> 3. **Waiting for approval** (Keeper and second approvers): approve, or send back with a note ("please retake the photo"). Show what an
>    entry still needs ("waiting for a second approver"). An Administrator also gets **Slip lost** with a required reason (marks the entry).
> 4. **Top up** and **Move cash between tins**; **Reimbursed** button for the Keeper.
> 5. **Month summary** per tin and combined: opening + top-ups − approved spends − reimbursements = closing; spends by category; a
>    **Cash counted in the tin** box that shows any difference, with **Record the difference** (an adjustment with a reason, approved by an
>    Administrator); **Close the month** (Keeper), then **Confirm the count** for a second person (Treasurer, Administrator or Council
>    member, not the Keeper who closed it) – "Waiting for confirmation" until then. A closed month is read only. Print or download as PDF and CSV (reuse the
>    roster PDF writer approach in `js/roster-pdf.js`; keep the writer pure and tested).
> 6. **Settings → Petty cash** (Administrators and the Rector): the Keepers, the second-approver level (R500), **People may approve their own
>    spends** (off by default; church-wide or per tin), the categories, tins (create, share, personal, colour, float, low level).
>    Spells out in one line what each switch does.
>
> **Design**: elegant and calm, not grey lists; a unique soft-watercolour page header (not like Me, Import, Settings or Languages), friendly
> pop-up errors in a colour that stands out from the person's theme, pressed-look buttons, no Save buttons, an Undo bar after changes.
>
> **Also, in the same pull request** (CLAUDE.md): words in English, Afrikaans, isiZulu, isiXhosa and Sesotho (`st.js`); not the other 21
> languages; a line in `NEWS` and a Did you know? tip; the help page and `Help.PAGES`; the brochure (members/administrators panels);
> the **setup tool** (`GROW` item and step: switch on petty cash, choose the Keeper, create the first tin and float, choose whether people
> may approve their own spends); the presentation if a slide changes; the public website (generic wording, no mention of other systems);
> Church health lines from the plan; the Finance line later; `docs/CHANGELOG.md` and `docs/ROADMAP.md`; version middle number up and
> `node tools/stamp-files.js`. Run the full browser test before pushing. Use made-up demo figures only (`js/sample.js`).

## Stage 2: month end – what Opus built (0.129.1) and the screens to build
The data and rules are done and tested; there are no screens yet. Use only these (never re-implement a sum or a rule on screen):
- `Petty.closable(tin, entries, today)` – the months a tin may close (oldest first; never this month). `Petty.unfinished(entries, tinId, month)` –
  what must be finished first (cash taken without a slip, waiting, sent back, "I paid" not paid back). `Petty.monthSummary(tin, entries, month)` –
  opening, top-ups, spent, adjusted, closing, and the month's entries (for the summary, print and download).
- **Close a month** (Keepers only): `Store.pettyClose(tinId, tin => Petty.closeMonth(tin, Store.list('pettyEntries'), month, countedCents, who, note, Store.now()))`.
  The count is compared with the tin's running total as the database has it at that moment; a difference needs a reason and makes an
  adjustment (`type: 'adjust'`, `kind: 'short'|'over'`) that waits for an Administrator. Resolves to `{ month, adjust }`.
- **Approve an adjustment** (an Administrator who didn't record it): `Store.pettySave(Petty.approve(e, who, tin, settings, now))` – `Petty.mayApprove`
  already says who may. To reject one, void it with a reason (`Petty.voidEntry`); adjustments are not sent back.
- **Confirm a month** (an Administrator or Council member, never whoever closed it): `Store.pettyConfirm(Petty.confirmMonth(month, who, now))`.
- Months are `Store.list('pettyMonths')` (id `tin_YYYY-MM`), loaded for Keepers, Administrators and the Council only. `tin.closedTo` is the last
  closed month; `Petty.isOpen(tin, date)` – nothing dated in or before it can be recorded, changed or voided (Store refuses it with
  "Its month is closed: put it right in this month instead.").
- Church health counts are in `Petty.health(tins, entries, settings, today, months)`: `adjustWaiting`, `adjustments`, `notClosed`, `notConfirmed`.
- The messages these throw are already translated (`js/i18n/petty.js`); add only the new screen words.
Screens to build: a **Month end** tab or More-menu item for Keepers (choose a tin and month from `closable`, show `unfinished` with links to
finish them, the summary, a box for the cash counted, a reason when it differs); the adjustment on Waiting for approval for Administrators;
**Confirm** on a closed month for Administrators and the Council; a month summary page with **Print** and **Download** (CSV); the spend form
should date a stale draft today. Then Help, What's new, brochure/setup notes and the browser test, as for stage 1.

**Done in 0.130.0 (Sonnet):** the stage 2 screens above – see `docs/PETTY-CASH-PLAN.md`, "Built so far (stage 2, month end screens …)". The new words are in `js/i18n/petty.js` and `js/lang/st.js`.

## Stage 3: what is left for Sonnet (Opus built the rules and data, 0.131.0)
Read `docs/PETTY-CASH-PLAN.md` "Built so far (stage 3…)" first. **Nothing below needs a change to `firestore.rules`, `plan()` in
`js/store.js`, `tests/fake-firebase.js` or who sees what** – if it turns out to, stop and hand it back to Opus. Screens ask `Petty`
for every sum and every "may this person…?"; never re-implement a rule on screen.

**What exists now (use it, don't rebuild it)**
- Transfers: `Petty.newTransfer(from, to, who, cents, why, now)` (throws `e.petty` with a message for `T()`), `Petty.mayApprove(e, who,
  tin, settings, toTin)` (pass the destination tin for transfers), `Petty.approve(e, who, tin, settings, now, toTin)`,
  `Petty.voidEntry(e, who, reason, now, tin, toTin)` (waiting transfers only), `Petty.effectOn(e, tinId)` (+ in / − out for one tin),
  `Petty.touching(entries, tinId)`, `Petty.transfersWaiting(entries, tinId)`, `Petty.monthSummary(...).transferredIn / transferredOut`.
  Save with `Store.pettySave(entry)` (it moves both tins in one transaction; online only).
- Own-spend per tin: `Petty.selfChoice(tin)` → `'on' | 'off' | 'church'`, `Petty.setSelf(tin, choice, who)` (who.admin or who.rector),
  `Store.pettyTinSwitch(tinId, true | false | null)` (writes only that field; audit-logged).
- Church health counts: `Petty.health(tins, entries, settings, today, months)` → `waitingLong, owedLong, slipToAdd, slipLost,
  ownApprovals, splits, mismatched, adjustWaiting, adjustments, transfersWaitingLong, selfOnTins, notClosed, notConfirmed`.
- Finance: `Petty.spentBetween(entries, from, to)` → `{ spent, topups, adjusted, byCategory }` for all tins (transfers left out).
- Low balance: `Petty.figures(tin, entries, Store.pettyPending(tin.id)).low` (cash under the tin's `low`).
- The minimum screens in `js/mod-petty.js`: **More → Move cash between tins…** (`transferDialog`, `transferSave`), a transfer's view
  (From / To, who still has to approve), and **Own spends, tin by tin** in **Petty cash settings…** (`settingsDialog`, `settingsSave`).

**1. Church health lines** (`js/health.js` `run(d)` and `js/health-ui.js`, words in `js/i18n/health.js` and `js/lang/st.js`, tests
`tests/health.test.js`, `tests/app/health.js`). Pass `d.petty = Petty.health(S.list('pettyTins'), S.list('pettyEntries'),
S.settings(), H.today(), S.list('pettyMonths'))` from `health-ui.js` – only when the petty module is on and the person sees every
entry (Keepers, Administrators, Council; others don't download them). In `run`, add counts only (never names), each opening the page
to put it right: weekly – `waitingLong` + `transfersWaitingLong` (#/petty/waiting), `owedLong`, `slipToAdd`, `mismatched` (say
"tell the developer", it should never happen); fortnightly – `splits`, `slipLost`, `ownApprovals`, `selfOnTins`, `adjustWaiting`;
monthly – `notClosed`, `notConfirmed` (#/petty/month), `adjustments`. Keep the card's existing look; a count of 0 shows nothing.

**2. The Finance line** – Finances (`docs/FINANCE-PLAN.md`) isn't built yet. Until it is, add the petty cash total for the year to date
to the month summary page (`summaryPage`): "Petty cash this financial year: R…", using `Petty.spentBetween(entries, yearStart, today)`
where the year starts in the month `settings.financeYearStart` (default May; read `FINANCE-PLAN.md` for the setting's name, or add the
setting there if it doesn't exist yet – no rules change, it's in `settings/church`). When Finances is built, its budget-vs-actual reads
the same function: note that in `FINANCE-PLAN.md`.

**3. The low-balance nudge** – when a save leaves a tin `low` (after `Store.pettySave` resolves, in `change()` in `mod-petty.js`), tell
the Keepers once: a To do item (`todos()`: "{n} tin is running low", Keepers and Administrators, opens #/petty) is enough and needs no
rules. A message in Messages as well: use `Msg` helpers and `S.put('messages', …)` with kind `'direct'` only if the messages rule's
`maySendTo` already lets that sender write to the Keepers – if a new `kind` or `about: 'petty'` is needed, that is a rules change for
Opus. The same goes for Messages about transfers ("waiting for your approval") and spends (approved, sent back, paid back).

**4. Polish** (`css/petty.css`, `js/mod-petty.js`, `tests/app/petty.js`, phone width 390px):
- Transfer dialog: show each tin's cash beside its name (it does, plainly), stop the same tin being chosen in both boxes, show "over
  R500, a second approver will be asked as well" as the spend form does (`P.level(S.settings())`), and say the From tin's cash after.
- A transfer's row in the lists: "From → To" under the title and a ⇄ sign instead of no sign; on the month summary, + for in and − for
  out (`Petty.effectOn(e, tinId)`); the printed summary's figures table gets *Moved in* / *Moved out* columns like the screen.
- Waiting for approval: put transfers under their own small heading after spends.
- Settings: make *Own spends, tin by tin* a friendly three-way switch rather than a plain select, and on a tin card show a small tag
  "Own spends allowed" / "Own spends not allowed" where the tin differs from the church.
- Help (`docs/help/petty-cash.md`): keep the answers "How do I move cash from one tin to another?" and "Why can't I approve my own
  spend?" true to whatever the screens say.

## Done by Sonnet (0.132.0) and left for Opus
Items 1, 2 and 4 are built; item 3 as a To do only.
1. **Messages** about a low tin, transfers waiting for approval, and spends approved, sent back or paid back: not built. Check
   whether the messages rule lets each sender write to each recipient, and whether a new `kind` or `about: 'petty'` is needed.
2. **`Petty.health` `notClosed`** counts a tin whose only entries are in the current month and has never been closed, though there
   is nothing to close yet (`Petty.closable` gives no month for it). Please make the count use the same test.
3. **`waitingLong` includes transfers** (and adjustments), so the "add `transfersWaitingLong`" note above would count them twice.
   The card uses `waitingLong` alone.
4. **Counts that never clear:** `slipLost`, `ownApprovals`, `splits` and `adjustments` cover all time, so once one happens its line
   stays on the card. Decide a window (for example the current financial year).

**Done by Opus (0.134.0):** 1 (Messages, with their own rule `pettyNote`, one person each and an id that can't be sent twice), 2
(`notClosed` uses `Petty.closable`), 4 (the four counts are kept to the current financial year). 3 needs nothing: the card uses
`waitingLong` alone. See `docs/PETTY-CASH-PLAN.md`, "Built so far (finishing …)".

