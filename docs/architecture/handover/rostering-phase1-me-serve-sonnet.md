# Rostering Phase 1 – Me and the Serve page, for Sonnet

> **Use these (built by Opus, 0.139.2). `js/access.js` needs no further change:**
> - Permission: **`Hub.can('serve.view')`** – everyone who signs in, attendees too.
> - Menu id: **`serve`** – already in `Access.MENU` under "Church family and serving", just before Rosters.
> - Register it as `Hub.register({ id: 'serve', name: 'Serve', desc: 'See where you could help, and offer to join a team', roles: [], perm: 'serve.view', show: function () { return Hub.isOn('rosters'); }, … })`.
>   The name and description are already translated (`js/i18n/settings.js`, `js/lang/st.js`). No `optIn`: it goes with Rosters.
> - `serve.view` only opens the page. The rules decide the rest: a person adds a `skills` record only for themselves and only for a role with `signup: 'open'`; any other role is a
>   `serveOffers` record (`kind: 'join'`, with the role's `teamId`).
> - Once `js/mod-serve.js` is there, take the `NEXT` line out of `tests/access.test.js`.

**Model: Middle (Sonnet), normal effort.** The volunteer's side: Me and the new Serve page. **Wait for Opus** (`rostering-phase1-opus.md`); screens only – no
rules, `plan()` or `js/access.js` changes (hand those up, `MODELS.md` rule 1). Read `docs/ROSTERING-PLAN.md` ("Me and Serve", "Keeping it clean and
simple"). A different chat from `rostering-phase1-sonnet.md` keeps each one small; they share `js/mod-rosters.js`, so **one pull request at a time**.

## Paste this to Sonnet
> You are working on Church & Trellis (read `CLAUDE.md`, `docs/ROSTERING-PLAN.md`, `docs/architecture/handover/rostering-phase1-me-serve-sonnet.md`). Say
> which tier you are running at. Same branch as the other Phase 1 parts, from the latest `main`. Files: `js/mod-me.js`, a new `js/mod-serve.js`
> (`Hub.register`, placed under "Church family and serving" in `Access.MENU` – **confirm its place with the church before coding**), `js/serving.js` (pure
> Serve cards, trainee counts, open vs approval buttons) with `tests/serving.test.js`, `css/serve.css`, `js/i18n/me.js` and a new `js/i18n/serve.js` plus
> `js/lang/st.js`, `docs/help/` pages and `Help.PAGES`, `tests/app/roles.js`.
>
> 1. **Me** keeps: my status, my turns, my answers, notifications, days away. Top to bottom: one card to answer ("Please answer", one main **Yes**
>    button and **I can't make it**; a month of turns answered with one **Yes to all**), one quiet note about a declined offer (with the coordinator's
>    reply), then what is coming up. Volunteers never see drafts. The away prompt is one line. Trainee turns say "You're learning with Lindiwe."
>    Basic attendees stop seeing "Leave"; a **Volunteer** chip appears on Me for people who serve (the 5 Dec roadmap fixes).
> 2. **Serve** (every member): a card per role from position tooltips, teams and services – what it involves, which services, how often, who leads,
>    **child-protection check first** where `requirements` says so, trainees welcome. Buttons say what they do: **Offer to join** (`signup == 'open'`,
>    puts them on the team and tells the leader) or **Ask to join** (`approval`; a line such as "Zanele is asked first"). No "Open"/"Needs approval"
>    chips. Offering asks two questions, both pre-filled (how often, which service). Existing roles with no `signup` show **Ask to join**.
> 3. **Offer answers**: when a coordinator answers a serving offer "Not now" the volunteer gets a normal in-app message and a prominent card on Me.
> 4. **Onboarding**: after joining a team, a welcome message from the leader with a three-line checklist, and a first turn that says who they are
>    learning with. Pure helpers in `js/serving.js`.
> 5. **Tap budget** (plan): accept a turn 1; accept a month 1; can't make it and someone takes my place 3; just tell my leader 2; offer to join an open
>    role 3; add days away 3. Count them in `tests/app/roles.js`.
> 6. Trainees never reduce "needed" (`neededFor()` ignores them) – test it.
>
> Same release work as `rostering-phase1-sonnet.md` (NEWS, tip, help, brochure, setup tool, sample data, roadmap). Check every screen at 390px in the
> longest language, and show the screens to three volunteers before release ("How would you say you can't come?", "How would you offer to help with tea?").

## Added after Gemini's review (7 December 2026)
- **One list of "how often"** for every screen (Me → Serving, Rosters → Teams, People → Edit volunteering, and the Serve page): Weekly, Every 2 weeks
  (`fortnightly`), Monthly, Quarterly, Emergency only. Put it in one place in `js/serving.js`; the three screens use it and none keeps its own. Offering to
  join defaults to the church's usual answer, not a different one per screen. Old saved values keep working; test every old value still shows.
- Help said "Changes stay in your browser" while the demo banner says changes are not saved: make `docs/help/getting-started.md` agree with the banner.
