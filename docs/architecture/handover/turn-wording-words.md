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

## Translations redone (10 December 2026, Sonnet pass, branch `turn-wording-translations`)

Each translation below was rewritten to match the new English, using the words the same file already had for request, roster, serve and position. Only the translated value changed; the keys are as before. 148 lines in 19 languages. Numbers are the rows in the table above.

### Done

| Language | Rows rewritten |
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

Left alone on purpose: **ja** (当番 kept), **en-US** (English, key and value already new), the isiZulu, isiXhosa, Afrikaans and Sesotho lines (done earlier).

### Needs a fluent speaker

Every line above is a best suggestion by an AI, built from words already in the same file. Words used (the same word is used on every row of that language; "Fair scheduling" is rows 13 and 14, and in some languages 11 as well):

| Language | request | schedule (a person's own list) | scheduled position | Fair scheduling | Rows |
|---|---|---|---|---|---|
| am (Amharic) | ጥያቄ | የአገልግሎት ፕሮግራም | የፕሮግራም ቦታ | ፍትሃዊ ፕሮግራም | all 10 |
| de (German) | – | – | – | Faire Einteilung | 13, 14 |
| es (Spanish) | solicitud | programación | puesto programado | – | all 8 |
| fr (French) | demande | programme | poste planifié | planification (row 11) | all 8 |
| it (Italian) | richiesta | programmazione | incarico programmato | programmazione (row 11) | all 8 |
| nl (Dutch) | verzoek | rooster | ingeroosterde plek | Eerlijk inroosteren | all 10 |
| nr (Ndebele) | isibawo / iimbawo | uhlelo lakho | isikhundla / izikhundla ohlelweni | Ukuhlela okulinganako | all 10 |
| nso (Northern Sotho) | kgopelo / dikgopelo | lenaneo la gago | dibaka (row 11), sebaka (row 41); rows 39 and 40 were already done | Peakanyo ya toka | all 8 |
| pl (Polish) | prośba | – | – | Sprawiedliwy grafik | 9, 10, 13, 14 |
| pt (Portuguese) | pedido | escala | função na escala | Escala justa | all 9 |
| sn (Shona) | chikumbiro / zvikumbiro | chirongwa | chigaro / zvigaro pachirongwa | Kurongwa kwakaenzana | all 10 |
| ss (Swati) | sicelo / ticelo | luhlelo | sikhundla / tikhundla eluhlelweni | Kuhlela lokulinganako | all 9 |
| sw (Swahili) | ombi / maombi | ratiba | nafasi kwenye ratiba | Upangaji wa haki | all 10 |
| tn (Tswana) | kopo / dikopo | lenaane | sebaka (rows 11 and 41; 39 and 40 were already done) | Thulaganyo ya tekatekano | all 8 |
| ts (Tsonga) | xikombelo / swikombelo | nongonoko | xikhundla / swikhundla eka nongonoko | Nongonoko lowu ringanaka | all 10 |
| ve (Venda) | khumbelo | mutevhe | tshiimo / zwiimo kha mutevhe | Mudzudzanyo wo linganaho | all 10 |
| yo (Yoruba) | ìbéèrè | ètò iṣẹ́ | ipò / àwọn ipò nínú ètò iṣẹ́ | Ìṣètò títọ́ | all 10 |
| zh-Hans | – | 服事安排 | – | 服事安排 (row 49) | 5, 49 |
| zh-Hant | – | 服事安排 | – | 服事安排 (row 49) | 5, 49 |

Points a speaker should look at first:

- **es, fr, it, pt, nl, am, sw, ve, ts, tn, nr, ss, yo, sn, nso:** in these files the same word already means the whole roster, so a person's "schedule" and "the roster" read alike in rows 5 and 8 (as for isiZulu and isiXhosa). A speaker may know a better word for "your own schedule".
- **es** keeps "turnos" where the file already uses it for the roster itself (rows 5 and 41); only the meaning of "turn" was removed from the lines.
- **pl** keeps "dyżur" (duty) in rows 5, 8, 11, 39, 40 and 41, which the table did not list; it means a duty, like German "Einsatz".
- **Chinese:** 服事安排 follows the file's 服事 (serve). Row 48 (接受 / 拒绝) was already fine.

### Found but not changed (not in the old table)

These lines still use the old "turn" word. They were not in the "To review" table, so they were left alone as instructed:

| Language | Row | Line now |
|---|---|---|
| es | 13, 14 | "Turno justo: …" |
| fr | 13, 14 | "Tour équitable : …" |
| it | 13, 14 | "Turno equo: …" |
| pt | 14 | "Vez justa: …" (row 13 is now "Escala justa") |
| ss | 11 | "…emathuba ahlukaniswa ngekulingana" ("emathuba" = chances) |

Rows 13 and 14 for **es, fr, it** and row 14 for **pt** could be done the same way as the others (Fair scheduling = fair roster-making); **ss** row 11 likewise.
