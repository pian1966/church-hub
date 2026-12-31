# The roster on small pages: the design

30 December 2026, Claude Opus 5.6 (thread `roster-pages-design`); built as `roster-pages-data`. Where the building differs from the design, section 12 says so. How it hangs together in the code:
`docs/ARCHITECTURE.md` "The roster on small pages".

## 1. In plain English
- Before this, every volunteer's phone downloaded every published scheduled position ever made, one record each, every time it opened after half an hour away.
- Now the published roster is **also** written onto one small page for each month. A phone reads this month's page and the coming ones: about 4 reads.
- **The scheduled positions themselves stay the real record.** The pages are a copy. If anything is wrong with them, the app works as it did before.
- A page can be a little behind. So each phone also asks one short question: "which scheduled positions changed since the pages were last put right?" That catches every yes, no, swap and change, whoever
  made it. **A member's phone never writes a page.**
- The church office's app puts the pages right, by itself.

What it does not do: it does not make the free plan enough for everyone. By the estimate a Sunday with 100 members goes from about 119,000 reads to about 58,000; the free allowance is 50,000.

## 2. What is kept
`rosterPages/{yyyy-mm}` = `{ v: 1, t: { <id of the scheduled position>: 'service|position|person|learning|team' }, _at }`
- Record numbers only; `t` when they are learning; the team they serve in. Empty ones at the end are left off. **No name, answer, reason or contact detail.** The name comes from the names list the phone already has.
- The month is that of the service's own date. Only published places of people who have not said no.

`rosterPages/now` = `{ v: 1, mark, months: ['2026-12', …], full, off, _at }`
- `mark`: every change up to this moment is on the pages; the short question starts from here. `months`: which pages there should be. `off`: switched off. `full`: when every page was last checked.
- One question brings it with the pages: ids from this month on (`now` sorts after every month).

Size: a month with 3 services of 20 places is about 11 KB, with the longest record numbers 33 KB; the rules allow 1,500 lines, 168 KB; Firestore allows 1 MB.

## 3. Who keeps the pages in step
Every change to a scheduled position carries the database's own time (`_at`), so a phone asks for *published places changed after `mark`* and lays them over the pages. Only a place that is **deleted** cannot be heard that way:
that is the only change that touches a page in the same write. "Folded in": the church office's app writes the change onto the page by itself, about 20 seconds after things go quiet, or the next time one of them opens the app.

| What happens | Page in the same write? | How other phones know |
|---|---|---|
| Publishing a month, or again | No; the same phone writes the page straight after | At once |
| The office or a leader adds or changes someone | No; folded in | At once, by the short question |
| **Taking someone off** (office or leader) | **Yes**: that one line | At once, from the page |
| A member says yes | No; the page doesn't say who answered | – |
| A member says no; two people swap; someone takes a place | No; folded in | At once |
| "Ask the next free person" | No; the robot moves only the request | When someone says yes |
| A service is deleted (the office) | Just after: once its places are gone and before the service goes, their lines come off that month's page in one write. A page that refuses, or isn't there, never stops the deletion | At once; if the service is put back with Undo, nobody is on it |
| A service is cancelled or moved | No; that is on the service's own record | At once |
| A person is deleted, has died, or a duplicate is joined | Their coming places are taken off one by one | At once; their name also leaves the names list |
| Someone is marked as left | No; as before their places stay until the office takes them off, their name goes | At once |
| An older copy of the app deletes a place | The line stays until the check | Within the hour that an office phone opens |

Looked at, and not chosen: members' phones writing the page too (an answer could be refused because of a page); no pages, each phone keeping its own copy (every new phone, and every phone each 14 days, still pays for all of it); a page for each service (39 reads instead of 4).

## 4. What a page must never show
- **A draft:** one pure function (`RosterCore.pageLine`) makes every line, only when the place says `published`.
- **A reason, or that someone said no:** the line has no room for it, and a place somebody said no to is left out.
- **Someone who may not be shown:** a page holds a number; a phone without that person's name shows nothing for them.
- **Anything, when "Volunteers see who else is serving" is off:** the database refuses the pages, and the app lets go of them.

## 5. What each screen needs
The person's own places stay as they were (a question of their own). A line that names the person using the phone is never used.
- **Print, "You're learning with …", Service plan (who leads), My part:** the same from the pages. Earlier months are fetched when chosen, 1 read each.
- **Swap:** also who said no at that service and who served at that regular service before: fetched when Swap is tapped (about 20 reads, and the pages of the past 12 months).
- **Service plan, "Practised", for a planner who isn't staff:** that service's places whole, when a plan opens.
- **Ask to join a team, "Who would you like to serve with?":** also the past 12 months. Someone who last served longer ago isn't offered any more (Andy, 30 December 2026).
- **A place from a page has no answer on it** (`brief`): no screen may show one for it, or save it back.
- Administrators, Pastors, Roster coordinators and Children's ministry already hold every place and ask only for what changed: nothing changes for them.

## 6. Department leaders
Instead of every place ever made: the pages from last month on and what changed since; **their own departments'** places from this month on, whole; **all drafts**; the coming places somebody **said no** to. None of the three extra
questions needs an index. When My department opens, also the pages of the past 12 months (back to the day their oldest team was made, 24 at most); an earlier month they look at: their department's places of that month.

## 7. The check, and when there are no pages
On the phones of the church office, never in View as, offline, or while something waits to be sent.

| When | What | Reads |
|---|---|---|
| About half a minute after opening, at most once an hour on a device | The coming pages, and the months of anything that changed | about 8, and 4 more when it writes |
| 20 seconds after changes go quiet | The same, for the months that changed. Nothing is written when no line changes, until 15 places have changed | about 8 to 12 |
| Every 30 days, and from `Store.rosterPagesCheck(true)` | Every page there is | about 20 after a year |

- It writes only the lines that differ. `mark` moves only to the newest change this phone has seen, and only once 20 seconds have passed since: a change may be heard twice, never missed.
- The first time it makes every page, reads them back, compares, and only then writes `now`. **Until `now` is there, nobody uses the pages.**
- As before the pages whenever: there are none, or they are switched off; a page `now` names is missing; the rules are the old ones; the index isn't made; drafts aren't switched on. With no signal, or with the allowance used up: the phone's own copy.
- Going back is one switch (`off`), or undoing the pull request. The scheduled positions were never moved.

## 8. The rules and the index
One new block (`firestore.rules` rosterPages). Read: exactly who may read everyone's published places. Write: the church office. Take one line off: anyone's app, but only when that place no longer exists after the same write.
Never deleted. The index: collection `assignments`, `state` Ascending, `_at` Ascending, scope Collection (`docs/FIREBASE-SETUP.md` step 7; made on 30 December 2026).

## 9. Why each full download happened
An opening counts as one full download when at least half of the big lists' records, and at least 50, came whole from the database. The first reason that fits: `v` View as; `c` a shared computer; `a` another account on this device;
`s` signed in again; `r` a changed role or ticks; `d` 14 days; `w` the copy looked wrong; `n` a new device or cleared browser. It goes in the day's counts that are sent already (`appUse/{person}.days[day].q.y`): no new write or read.
Andy's decision, 30 December 2026: Usage says it for the church as a whole and beside each name (step `roster-pages-screens`); only Administrators and Pastors see that page.

## 10. The reads, by the design's trial
At least 1 for each question, every record in an answer, 1.15 for the rules' look-ups. A made-up church of 500: 299 in the directory, 120 who serve. Opened again after more than 30 minutes:

| | 13 weeks: before | pages | After a year: before | pages |
|---|---|---|---|---|
| Member | 572 | 227 | 1,986 | 238 |
| Department leader | 589 | 341 | 2,015 | 393 |
| Attendee | 543 | 198 | 1,947 | 199 |

Measured again on the finished build, the same way (30 December 2026), "before" on the untouched `main`:

| Opened again | 13 weeks: before | pages | After a year: before | pages |
|---|---|---|---|---|
| Member | 572 | 227 | 1,986 | 238 |
| Department leader | 589 | 340 | 2,015 | 404 |
| Attendee | 543 | 198 | 1,947 | 199 |
| Administrator | 557 | 557 | 569 | 569 |

An Administrator's figure is without the check that follows half a minute later (about 8 by the design; not measured).

## 11. The steps
1. `roster-pages-data`: pages, rules, noted reasons. 2. `roster-pages-read`: the Architect's read. 3. `roster-pages-screens`: the sentence on Usage, **Check the roster pages**, the switch, a few words.

## 12. What the building decided or changed
- The check looks up **every** line that differs with no change since `mark` to explain it, not only a missing one (more than 20 in a month: with one question for that month). It writes only if nobody wrote `now` or those pages meanwhile.
- No first build while any published place lacks its change time (`_at`): an Administrator's app gives older records theirs first.
- A department leader's Home line "may be overcommitted" waits for the pages of the past 12 months, about 13 reads an opening. For a leader, places older than the months fetched no longer count there.
- Until the roster is here, Serving today shows no card on Home (and "Loading…" on its page) rather than a number that is still wrong.
- A phone with no signal and no pages yet shows the list it kept.
- The two characters left after signing out are not left on a shared or public computer. View as within half an hour of having the same lists isn't counted: Firebase doesn't charge them again.
