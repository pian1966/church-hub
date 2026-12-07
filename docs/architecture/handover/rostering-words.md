# Rostering – new words (MODELS.md rule 2)

## Phase 1, rules and data (Opus, 0.138.2)
No new words on any screen. For Sonnet: the messages `js/store.js` gives when something can't be done are plain English; show them with `T(e.message)`, so each
needs a line in `js/i18n/rosters.js` and `js/lang/st.js` when the screens are built:
- Only an Administrator can prepare the rosters.
- Only the roster team can change this.
- Only the roster team can publish a roster.
- An Administrator must prepare the existing rosters first.
- This month is not a draft.
- Only this team’s leaders or the roster team can do this.

## Phase 1, screens (Sonnet adds its lines here)
The screens' new English lines (all four languages and Sesotho are in `js/i18n/rosters.js`, `messages.js`, `health.js`, `tips.js` and `js/lang/st.js`; the store's messages above are in rosters.js):
- Month steps: Draft · Ready · Published · Start a draft for {month} · Mark {month} ready · Check and publish · Publish · Not yet · Teams that aren’t ready yet · People on two teams at the same time · Places still empty
- Late changes: {n} change(s) since publishing · Send updates · Keep quiet · {name} hasn’t been told yet – use Send updates · Nobody is told until this month’s roster is published
- Teams: Who rosters this team? · Office · Team leaders · Add a leader · Who will lead this team? · Let {name} make this roster? · Yes, team leaders
- Team leader's roster: My team · Mark my team ready · Not ready after all · Who could serve? · Free · Possible · Can’t · learning · Add to learn · {team} is rostering them · Message · Can we share {name}?
- Roster settings: Roster settings · Allow leaders to edit after publishing · Prepare existing rosters
- Declining: Just tell my leader · Ask a person · Ask the whole team · The first person to say yes takes your place. · Anything you’d like them to know? (only they will see it) · They wrote: · Someone else took it
- Messages: Could you serve? · An invitation to serve · Welcome to the team · Someone has joined your team
- Church health: late changes, thin teams, trainees (js/i18n/health.js)
