# Handover: Find a Midweek Group – the screens (for Sonnet)

Written 16 Dec 2026 by the Opus step `find-midweek-group` (branch `find-midweek-group-opus`, version 0.157.1).
The rules, the data and the tests are done; **nothing a person sees has changed yet**. This page says what `Store`,
`Access`, `Care` and `Msg` now give the screens, and what the screens must not do.

Read first: `claude/find-midweek-group-design-fable.md` **section 7** (the owner's answers – where the earlier sections
differ, section 7 wins), `docs/GROUPS-PLAN.md` "Decided (16 Dec 2026)", and `docs/POPIA.md` "Finding a Midweek Group".

## What the owner decided

1. A list of Midweek Groups for **everyone who signs in**, attendees too. Only groups someone has switched on. No members' names.
2. The list is kept by the apps of Administrators and Pastors, so a leader's change shows the next time one of them has the app open.
3. **A home's address is never shown.** A group at the host's home shows only the town: "At a home in Howick".
4. **Ask to join** on each card, with room for a short note. The office is told.
5. The group's leaders, Administrators and Pastors answer: **Add to the group**, or **Not now** with a kind sentence.
   The church secretary sees requests but does not answer them.
6. **Under-18s are not offered Ask to join.**

## What the data layer gives you

### The list

| Call | What it gives you |
|---|---|
| `Store.lifeListNeed()` → promise of the list | Call it when the **Midweek Groups page opens**. One read a visit; Administrators and Pastors pay none (they build it from the groups they already hold). |
| `Store.lifeList()` | The list as this app knows it, now: `{ groupId: { name, day, time, freq, where, leaders } }`. Empty until `lifeListNeed()` has answered. |
| `Care.isListed(group)` | Is this group switched on? (`group.listed === true`.) |
| `Care.listEntry(group, host)` / `Care.listOf(groups, people)` | How a line is built. **Screens don't call these** – they are for `Store.syncLifeList`. |

One line's fields: `name`; `day` (0 = Sunday … 6, may be missing); `time` ("19:00"); `freq` (`weekly`, `fortnightly`, `monthly` –
the same words as `g.when.freq`, so reuse `FREQ` in `js/mod-life.js`); `leaders` (the leaders' names as one string, already joined
with ", "); and `where`, which is **either** `{ home: true, town }` **or** `{ place, address }`. Any field may be missing.

**Drawing `where`:** `home` → "At a home in {town}", or "At a host's home" when the town is empty. **Never** show or ask for a
street address for a home, and never add a map link to a home. `{ place, address }` → the place and address as typed, with the
usual `H.mapLink`.

**Switching a group on:** the switch is `listed` on the group record itself, saved with `S.put('lifeGroups', …)` from the "When and
where" window (`js/mod-life.js` `saveDetails` / `detailsDialog`) – Administrators, Pastors and that group's leaders. A Care Group
never gets the switch. Say plainly beside it that only the town is shown for a home.

### Asking to join

| Call | What it does |
|---|---|
| `Store.lifeAsk(groupId, note)` | Saves the request **and** tells the office. Rejects with `under18`, `not listed`, `nobody` or `view only`. |
| `Store.lifeAskWithdraw(groupId)` | The person withdraws their own. |
| `Store.lifeAskAnswer(groupId, personId, 'added' \| 'notnow', reply)` | `added` puts the person in the group **and** marks the request, in one write. `notnow` records the kind sentence. |
| `Store.lifeAskSweep()` | Tidying: removes answered requests 30 days after the answer. Call it once where the Midweek Groups page or the to-do list is drawn; it is quiet and needs no reads. |
| `Store.lifeWho()` | The `who` to pass to the `Access` questions below. |
| `S.all('lifeAsks')` / `S.get('lifeAsks', Store.lifeAskId(gid, pid))` | The requests this app holds. |

A request: `{ id, groupId, personId, name, note, status, reply, by, createdAt, updatedAt }`. `status` is `asked`, then `added` or `notnow`.

Who holds which requests is already arranged (`plan()` and `extras()`): a person their own; a Midweek Group's leader those for the
groups they lead; Administrators, Pastors and the church secretary all of them. **A screen never filters by role itself** – ask:

| Question | Call |
|---|---|
| May this person answer requests for this group? | `Access.lifeAnswers(Store.lifeWho(), group)` |
| Does this person see every request (the office)? | `Access.lifeAskOffice(Store.lifeWho())` |
| Does this person see this request at all? | `Access.lifeAskSees(Store.lifeWho(), group, request)` |
| Is this person under 18? | `Access.under18(S.get('people', pid), today)` |

## What the screens must not do

- **Never work out who may see or answer anything** from roles, `leaderIds` or `secretaryIds` – always the `Access` questions above.
- **Never show a home's street address** in Find a group, and never offer a "the host agreed" tick: that decision was set aside.
- **Never offer Ask to join to someone under 18** – `Store.lifeAsk` refuses it, but the button should not be there either.
- **Never offer the church secretary Add to the group or Not now** – `Access.lifeAnswers` says no, and so do the rules.
- **Don't fetch the list at start-up**: `Store.lifeListNeed()` when the page opens, as the Library fetches its books.
- **Don't write `settings/lifeList` from a screen.** `Store.syncLifeList()` does it, by itself, on Administrators' and Pastors' apps.
- **Don't send the note to the Office yourself** – `Store.lifeAsk` already does (`Msg.officeNotice('lifeAsk', …)`).

## Still to build (the screens)

- **Midweek Groups page, under "Open to everyone": a Find a group panel** – a card for each listed group with the name,
  "Tuesday · 19:00 · Every week", where it meets, "Led by …", a **You're in this group** tag on their own, and **Ask to join**
  with room for a short note. With nothing listed: one friendly empty state ("No groups are looking for new people just now.
  Please ask the church office.").
- **"Asked on {date}" with Withdraw** on the card, and the answer on the person's **Me** page.
- **A Find a Midweek Group card** on Me and on Groups → My groups for someone in no Midweek Group.
- **A line under To do on Home, and a badge**, for the group's leaders and for the office, with **Add to the group** and
  **Not now** (a kind sentence, up to 300 characters).
- **"Show in Find a group"** in the "When and where" window, off until switched on, with the note about the town.
- **Words** through `T('…')` in `js/i18n/life.js` (and `common.js` where shared) with the four languages and `js/lang/st.js`,
  then `docs/architecture/handover/find-midweek-group-words.md` for the light model.
- **Help, brochures, What's new and the setup tool** when the screens land: this pull request changed nothing a person sees.

## Things the Opus step was unsure of

- **Version history.** `Add to the group` writes the group through `Store.careOps` so that both changes land together, which skips
  the version-history record an ordinary `S.put('lifeGroups', …)` would write. Membership added this way is therefore not in
  Version history. The request itself records who answered and when. Worth a word with the Architect.
- **How quickly the list catches up** depends on how often an Administrator or a Pastor opens the app. If the church finds it too
  slow, the next step is a record for each group, written by its leaders (about 550 bytes of rules more).
