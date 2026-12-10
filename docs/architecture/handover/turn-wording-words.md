# Turn wording – words for the light model (10 December 2026)

Part A of the "turn" wording change (see the project doc `turn-wording-planning-center-10-dec-2026.md`). English, Afrikaans, isiZulu, isiXhosa (`js/i18n/*.js`) and Sesotho (`js/lang/st.js`) are done. The other languages' files in `js/lang/<code>.js` still have the **old English text as their key**, so each line below needs its key changed (and its translation re-made, because the meaning moved from "turn" to the new word). Find a line by grepping for the old English; never read a whole language file. Don't copy English in as a translation.

**Rule used:** a person's own list is their **schedule**; something waiting for an answer is a **request**; one item in staff text and counts is a **scheduled position**; auto-fill's "Fair turn" is **Fair scheduling**. "Position" alone still means the role.

## Changed keys (old English → new English)

The English text is the key. For a pair of lines (singular/plural) both forms changed.

| # | Old English (the old key) | New English (the new key) | File |
|---|---|---|---|
| 1 | Answer your turns with Yes or I can’t make it. | Answer your requests with Yes or I can’t make it. | common.js |
| 2 | A roster turn | A scheduled position | common.js |
| 3 | Their turn is theirs again, and nobody else is asked. | Their place is theirs again, and nobody else is asked. | common.js |
| 4 | Your turns, where you serve, and when you can serve. | Your schedule, where you serve, and when you can serve. | me.js |
| 5 | Your turns on the roster, where you serve, and where you’d like to help. | Your schedule on the roster, where you serve, and where you’d like to help. | me.js |
| 6 | Without this, no church emails are sent – which can include reminders of roster duties and changes to the roster, so a turn to serve might be missed. | Without this, no church emails are sent – which can include reminders of roster duties and changes to the roster, so a request to serve might be missed. | people.js |
| 7 | Its positions, the people on them and their turns on the roster move across. A position with the same name is joined to the one already there, so nobody is listed twice. Then {team} is removed. | Its positions, the people on them and their place on the roster move across. A position with the same name is joined to the one already there, so nobody is listed twice. Then {team} is removed. | rosters.js |
| 8 | Your upcoming turns. Please reply so the roster can be planned. | Your upcoming schedule. Please reply so the roster can be planned. | rosters.js |
| 9 | {n} turn to reply to | {n} request to reply to | rosters.js |
| 10 | {n} turns to reply to | {n} requests to reply to | rosters.js |
| 11 | shown with a dashed border. Families and friends are kept together, people who are away are skipped, and turns are shared fairly. | shown with a dashed border. Families and friends are kept together, people who are away are skipped, and scheduling is shared fairly. | rosters.js |
| 12 | {old} becomes {new}; its people and turns stay. | {old} becomes {new}; its people and their scheduled positions stay. | rosters.js |
| 13 | Fair turn: last served {n} week(s) before | Fair scheduling: last served {n} week(s) before | rosters.js |
| 14 | Fair turn: hasn’t served yet | Fair scheduling: hasn’t served yet | rosters.js |
| 15 | They get a message in Messages about the turns they haven’t replied to yet. | They get a message in Messages about the requests they haven’t replied to yet. | rosters.js |
| 16 | {n} coming turn on the roster will be removed. | {n} coming scheduled position on the roster will be removed. | rosters.js |
| 17 | {n} coming turns on the roster will be removed. | {n} coming scheduled positions on the roster will be removed. | rosters.js |
| 18 | {n} past turn will be removed from the history. | {n} past scheduled position will be removed from the history. | rosters.js |
| 19 | {n} past turns will be removed from the history. | {n} past scheduled positions will be removed from the history. | rosters.js |
| 20 | Only {n} days after their last turn at {position} – they asked for one every {m} days | Only {n} days after they last served at {position} – they asked for one every {m} days | rosters.js |
| 21 | Run this once to turn on drafts. Every turn already on the roster stays as it is, and nobody is told anything. | Run this once to turn on drafts. Every scheduled position already on the roster stays as it is, and nobody is told anything. | rosters.js |
| 22 | Everything looks good. Publishing tells each person about their turns in one message. | Everything looks good. Publishing tells each person about their schedule in one message. | rosters.js |
| 23 | {n} turn in other teams (draft) | {n} scheduled position in other teams (draft) | rosters.js |
| 24 | {n} turns in other teams (draft) | {n} scheduled positions in other teams (draft) | rosters.js |
| 25 | {n} turn prepared | {n} scheduled position prepared | rosters.js |
| 26 | {n} turns prepared | {n} scheduled positions prepared | rosters.js |
| 27 | Serving turn | Scheduled position | rosters.js |
| 28 | {n} turn not yet published will be cleared. | {n} scheduled position not yet published will be cleared. | rosters.js |
| 29 | {n} turns not yet published will be cleared. | {n} scheduled positions not yet published will be cleared. | rosters.js |
| 30 | About {n} turn will be updated | About {n} scheduled position will be updated | rosters.js |
| 31 | About {n} turns will be updated | About {n} scheduled positions will be updated | rosters.js |
| 32 | Every turn is already up to date | Every scheduled position is already up to date | rosters.js |
| 33 | It comes back as soon as they update. Their turns are safe. | It comes back as soon as they update. Their schedules are safe. | rosters.js |
| 34 | Nobody is sent a message, and every turn stays as it is. | Nobody is sent a message, and every scheduled position stays as it is. | rosters.js |
| 35 | {n} upcoming roster turn is held by someone who is no longer at the church | {n} upcoming scheduled position is held by someone who is no longer at the church | health.js |
| 36 | {n} upcoming roster turns are held by people who are no longer at the church | {n} upcoming scheduled positions are held by people who are no longer at the church | health.js |
| 37 | {n} turn was given up on the day or the day before | {n} scheduled position was given up on the day or the day before | health.js |
| 38 | {n} turns were given up on the day or the day before | {n} scheduled positions were given up on the day or the day before | health.js |
| 39 | {n} roster turn | {n} scheduled position | health.js |
| 40 | {n} roster turns | {n} scheduled positions | health.js |
| 41 | Undone. Give them app access, teams and roster turns again if needed. | Undone. Give them app access, teams and their place on the roster again if needed. | edit.js |
| 42 | Names and jobs only, under each of their turns on Me → Serving – like the printed roster. No contact details. | Names and jobs only, under each of their scheduled positions on Me → Serving – like the printed roster. No contact details. | settings.js |
| 43 | Whatever is ticked here, attendees can always write to the librarians, tell the roster team when they can’t make a turn they are on, and apply to become a Church Partner. | Whatever is ticked here, attendees can always write to the librarians, tell the roster team when they can’t make a service they are scheduled for, and apply to become a Church Partner. | settings.js |
| 44 | Tell the roster team when they can’t make a turn they are on | Tell the roster team when they can’t make a service they are scheduled for | settings.js |
| 45 | Me is simpler: a turn waiting for your answer is at the top – Yes, I can’t make it, or Yes to all for the month. | Me is simpler: a request waiting for your answer is at the top – Yes, I can’t make it, or Yes to all for the month. | tips.js |
| 46 | Can’t make a turn? Tap Can’t make it and you can ask someone on your team who is free that day to take your place – they answer with one tap, and the roster team is told. | Can’t make it? Tap Can’t make it and you can ask someone on your team who is free that day to take your place – they answer with one tap, and the roster team is told. | tips.js |
| 47 | All your serving is now in one place: Me → Serving. It shows your turns to answer, each position you serve in with its services (8am, 10am, 5pm), your days away and who you serve with. | All your serving is now in one place: Me → Serving. It shows your requests to answer, each position you serve in with its services (8am, 10am, 5pm), your days away and who you serve with. | tips.js |
| 48 | When you’re put on a roster, you can accept or decline the turn under Me → Serving. | When you’re put on a roster, you can accept or decline the request under Me → Serving. | tips.js |
| 49 | Fill the gaps for me (on Rosters) suggests fair turns, keeping everyone’s days away and leave in mind. | Fill the gaps for me (on Rosters) suggests fair scheduling, keeping everyone’s days away and leave in mind. | tips.js |
| 50 | Administrators and Roster coordinators hear when someone can’t make a roster turn. To include someone else, such as the church secretary, add them under Settings → Church Services. | Administrators and Roster coordinators hear when someone can’t make a scheduled position. To include someone else, such as the church secretary, add them under Settings → Church Services. | tips.js |
| 51 | Administrators now have a Church health card on Home: a short list of things worth a look in the church’s records, such as people who can’t be reached, groups without a leader or roster turns held by people who have left. | Administrators now have a Church health card on Home: a short list of things worth a look in the church’s records, such as people who can’t be reached, groups without a leader or scheduled positions held by people who have left. | tips.js |
| 52 | Service dates: only the roster team deletes a service now. Pastors and the church secretary cancel it instead, so nobody’s turn is lost. | Service dates: only the roster team deletes a service now. Pastors and the church secretary cancel it instead, so nobody’s place on the schedule is lost. | tips.js |

## New key

- Wording: your list on Me → Serving is now your “schedule”, and something waiting for your answer is a “request” (it used to be called a “turn”). (`js/i18n/tips.js`, Home's What's new, version 0.146.4)

## Left on purpose (still the old English, not changed)

- (Done in 0.146.6) "There are too many turns to prepare in one day on the free plan." is now "There are too many scheduled positions to prepare in one day on the free plan." in `js/store.js`, English, Afrikaans, isiZulu, isiXhosa and Sesotho. No other language file had that line. The isiZulu, isiXhosa and Sesotho versions need a fluent speaker.
- Ordinary English: "taking turns with a baby", "turn it on/off", "turns blue/red", "in turn", "turns up".
- Yes / I can’t make it / Yes to all, and "days away".
- `js/i18n/tips.js`: the older "On each of your turns on Me → Serving you can now see who else is serving…" (history).

## isiZulu and isiXhosa: needs a fluent speaker

Every changed isiZulu and isiXhosa line above (all of them, plus the new key) is a best suggestion and **needs a fluent speaker**. Words used, for the speaker to confirm or replace:

| Idea | isiZulu used | isiXhosa used |
|---|---|---|
| request | isicelo / izicelo | isicelo / izicelo |
| schedule (a person's list) | uhlelo lwakho | uludwe lwakho |
| scheduled position | isikhundla esihleliwe / izikhundla ezihleliwe | isikhundla esicwangcisiweyo / izikhundla ezicwangcisiweyo |
| Fair scheduling | Ukuhlela okulinganayo | Ukucwangciswa okulinganayo |
| "a service they are scheduled for" | …ukuza enkonzweni abahlelelwe yona | …ukuza kwinkonzo abacwangcelwe yona |

Before this change both languages used "ithuba / amathuba" ("chance") for a turn. Note that for isiZulu and isiXhosa "schedule" and "roster" are the same word (uhlelo / uludwe); a speaker may know a better one.

## Afrikaans

request = versoek, schedule = rooster, scheduled position = geroosterde plek, Fair scheduling = Regverdige roostering. No existing Afrikaans line had a better word for the same idea.

## Sesotho (`js/lang/st.js`)

Not in the task's list, but its keys are the English text, so they had to change with the rest (`node tests/i18n.test.js` fails otherwise). Best suggestions, also **needs a fluent speaker**: request = kopo / dikopo, schedule = lenane, scheduled position = sebaka se lenaneng (dibaka tse lenaneng), Fair scheduling = Tlhophiso e lekanang.

## Other places touched (words only)

`docs/help/me.md`, `serve.md`, `rosters.md`, `messages.md`, `settings.md`, `getting-started.md`, `README.md`; `docs/ROSTERING-PLAN.md` (tap-budget lines, "my schedule"); `docs/architecture/handover/rostering-words.md`; `site/setup-kit.js` (one sentence); `tests/roster.test.js`, `tests/offline.test.js`, `tests/app/rostering.js`, `tests/app/roles.js` (words only). Help "Also asked:" lines keep the old "turn" phrasings beside the new ones, so people who still say "turn" find the answer.

## To review (translations still use the old "turn" word)

The English in these lines now says schedule, request, scheduled position or Fair scheduling, but each translation below still uses its old word for "turn" (or an old isiZulu/isiXhosa word), because a fresh translation was not done well enough to trust. The old translation is left in place. A fluent speaker, or a Sonnet pass, should translate each line afresh. Numbers are the rows in the table above.

| Language | Rows still using the old word |
|---|---|
| am | 5, 8, 9, 10, 11, 13, 14, 39, 40, 41 |
| de | 13, 14 |
| es | 5, 8, 9, 10, 11, 39, 40, 41 |
| fr | 5, 8, 9, 10, 11, 39, 40, 41 |
| it | 5, 8, 9, 10, 11, 39, 40, 41 |
| nl | 5, 8, 9, 10, 11, 13, 14, 39, 40, 41 |
| nr | 5, 8, 9, 10, 11, 13, 14, 39, 40, 41 |
| nso | 5, 8, 9, 10, 11, 13, 14, 41 |
| pl | 9, 10, 13, 14 |
| pt | 5, 8, 9, 10, 11, 13, 39, 40, 41 |
| sn | 5, 8, 9, 10, 11, 13, 14, 39, 40, 41 |
| ss | 5, 8, 9, 10, 13, 14, 39, 40, 41 |
| sw | 5, 8, 9, 10, 11, 13, 14, 39, 40, 41 |
| tn | 5, 8, 9, 10, 11, 13, 14, 41 |
| ts | 5, 8, 9, 10, 11, 13, 14, 39, 40, 41 |
| ve | 5, 8, 9, 10, 11, 13, 14, 39, 40, 41 |
| yo | 5, 8, 9, 10, 11, 13, 14, 39, 40, 41 |
| zh-Hans | 5, 49 |
| zh-Hant | 5, 49 |

- **zh-Hans / zh-Hant**: row 5 and row 49 use 轮值 / 輪值 (rotation). Row 48 is fine. **ja**: none flagged; 当番 (duty) was left as it is.
- **en-US**: the key and the value both now carry the new English (it is English, so no translation is needed).
- **de** Row 13 and 14 use "Wechsel" (change or rotation); the other German lines use Einsatz (a duty) and are fine.

