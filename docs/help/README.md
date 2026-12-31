# Church & Trellis help – questions and answers

These pages answer the questions people are likely to ask about using Church & Trellis. They are written for the
church (not for developers), in plain English, and are meant to be used two ways:

1. **Read as they are** – a searchable help / FAQ page.
2. **By Help in the app** (js/help.js, js/mod-help.js) – a person types or says a question; Church & Trellis finds the
   matching answers here and, if the church has switched on AI (Settings → Apps), an AI writes a reply for that person's question,
   kind of access, language and the church's own words, using **only** these pages, and shows the pages it used. Without AI the
   matching pages are shown as they are. **Help reads these files straight from the website, so a change here is live as soon as it is
   merged; every page must be listed in `Help.PAGES` in js/help.js** (`node tests/help.test.js` checks it).

## Pages
| Page | Covers |
| --- | --- |
| [getting-started.md](getting-started.md) | Signing in, shared email addresses, the phone app, offline, language, light/dark, updates, using Help (and its privacy), the Home page, why something isn't visible, what the words mean, birthdays and anniversaries |
| [me.md](me.md) | The Me page: my details, consent, days away, my serving, the teams I serve in, taking someone's place, offers to serve, how I am reminded about serving, becoming a Church Partner |
| [serve.md](serve.md) | Serve: a card per role, joining or asking to join a position or a team, the child-protection check, the welcome; for coordinators and department leaders: how people join, answering requests |
| [rosters.md](rosters.md) | Replying to requests; draft, ready and published, Department and Band leaders; for roster coordinators: the roster view, asking who's away (and the Home card that asks a department), roster settings (every month or quarter), departments, teams (setting up, putting on a Sunday, taking turns, certain Sundays, someone away, being in two), services, communion, reminders, together/apart |
| [service-plan.md](service-plan.md) | Service plan: seeing a service's plan and your part, planning and saving one, sending it to the people serving, the changes since, “I’ve practised it”, service planners, printing, the Bible translation, the Google Slides file for each service |
| [songs.md](songs.md) | Service plan → Songs, the song library: who sees it, finding a song and its chords in any key, adding, changing and importing songs, choosing one for a plan, the set list, the CCLI report and the song settings |
| [music-stand.md](music-stand.md) | Service plan → Music stand: a service's songs full screen, turning pages (tap, swipe, foot pedal, half pages), words only, text size, dark stage, without a connection |
| [leave.md](leave.md) | Staff leave: requesting, changing, cancelling; for Administrators: approving, settings, reports |
| [care-groups.md](care-groups.md) | Care groups for members, carers and staff |
| [pastoral-care.md](pastoral-care.md) | Pastoral care: telling the church about someone unwell, recording a visit, who may read a note, the care list, closing care, mistakes and concerns, My people, the team, the communion round, the Seriously ill list and Settings |
| [midweek-groups.md](midweek-groups.md) | Midweek groups (Bible studies, life groups) for members, leaders and staff |
| [leadership.md](leadership.md) | Leadership groups (the Council, elders, leaders): roles, titles and portfolios |
| [archive.md](archive.md) | Library → Archives: minutes, plans, contracts and other church records, and who can see them |
| [library.md](library.md) | The church Library: finding, borrowing and returning books; for librarians |
| [petty-cash.md](petty-cash.md) | Petty cash wallets: recording a spend with a slip photo, cash taken with the slip to follow, approvals and the second approver, paying back, topping up, wallets and the settings |
| [messages.md](messages.md) | Reading and sending messages inside Church & Trellis, and the roster reminders in them |
| [notifications.md](notifications.md) | Phone notifications: switching on and off, what one says, iPhone and the older Android app, late ones, and for Administrators the church's key |
| [people.md](people.md) | For staff: adding and editing people, households, children, duplicates, searching, a death |
| [email-a-group.md](email-a-group.md) | For Administrators and Pastors: emailing a group, who is left out and why, the link that stops the emails, what was sent, an email that came back, this week's notices, following up a message |
| [email-the-people-who-serve.md](email-the-people-who-serve.md) | For Roster coordinators: emailing the people who serve, who gets it, the church office's copy, why one waits |
| [bible-reading.md](bible-reading.md) | Bible reading: starting M'Cheyne's plan, ticking the day's readings, how it's going and catching up, changing the start date or stopping, who can see it |
| [private-on-this-phone.md](private-on-this-phone.md) | Me → Keep it private on this phone: the optional fingerprint, face or screen-lock on one phone or computer; when it asks, what if it fails (Use another way to sign in), why it may be hidden, what is and is not kept, and its honest limit |
| [my-information.md](my-information.md) | Me → My information: who to ask about your information, asking for it to be deleted, what the church must keep, what happens after sending, withdrawing |
| [events.md](events.md) | Events: signing up, guests, reminders; for organisers: putting up an event, who's coming, the sign-up report, adding people, a photo of a sheet, cancelling |
| [community-board.md](community-board.md) | The Community board: pinning, renewing and reporting notices; for keepers: checking notices, choosing keepers |
| [marketplace.md](marketplace.md) | The Marketplace: listing, the rules, contacting a seller, marking sold; for keepers: checking listings |
| [usage.md](usage.md) | For Administrators and Pastors: the Usage page – who is on the app, who is on right now, versions, the most used parts, and Database use: whether the free allowance is enough |
| [undo.md](undo.md) | Undo straight after a change, and Version history on a person's page (Administrators and Pastors) |
| [subscription.md](subscription.md) | For Administrators: the price of a coffee, paying, payment holidays, praying instead, gifts, the prayer circle and prayer card, registering the church |
| [privacy.md](privacy.md) | Consent, what others can see, and the Privacy pages for Administrators |
| [settings.md](settings.md) | For Administrators: settings, apps, services, wording, roles, View as, imports, setting up Church & Trellis at another church |
| [translations.md](translations.md) | Languages and suggesting better wording |

## How each answer is written
```
## How do I …?            ← the question, as a person would ask it
For: Members              ← who it applies to (Everyone, Members, Staff, Carers, Group leaders,
                            Roster coordinators, Children's ministry, Pastors, Administrators)
Also asked: …             ← other ways people say the same thing (helps search and dictation)
Go: me                    ← (optional) the screen its "Open …" button takes people to: the id of a part of the app
                            (me, people, settings, about, import, home…). Without it, the button opens the screen the page is about
                            (set in Help.PAGES); the button shows only to people who may open that screen.

The answer: short steps using the exact words on the screen, in **bold**.
```

Rules for writing and updating answers:
- Use the words the screens use (the buttons are in `T('…')` in the code). If a screen changes, change its answer here
  in the same pull request.
- Never describe something Church & Trellis doesn't do. If it's planned, say "not yet".
- Churches can rename words (Settings → Terminology), e.g. *Church Partner* may show as *Parishioner*, and *Pastor* as
  *Rector*. These pages use the built-in words; the helper should use the church's own words when it answers.
- No real names or church data – the repository is public.
- Menus: on a computer the apps are in the menu on the left; on a phone, the tabs at the bottom and **All apps** for the rest; a person's own photo or initials at the top right open **Me**. Both have a **Search the menu** box at the top.
