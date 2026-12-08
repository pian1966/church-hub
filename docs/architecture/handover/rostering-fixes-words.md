# Rostering fixes – new words (MODELS.md rule 2)

Branch `rostering-fixes-opus`. English, Afrikaans, isiZulu and isiXhosa are in `js/i18n/`. **Sesotho is in `js/lang/st.js` too**: without it GitHub's
check stops at "Languages" and never reaches Google's rules test, which this branch needs. Please read the Sesotho over.

## For the light model, on this branch, after Fable's read
1. Version: raise the last number (these are fixes) in `js/version.js`, then `node tools/stamp-files.js`. Opus left the number at 0.142.0.
2. `docs/CHANGELOG.md`: one entry (the six fixes; see "Decisions after the final review" in `docs/ROSTERING-PLAN.md`).
3. `docs/help/rosters.md`, where it is no longer true or complete:
   - *How do I print or download the roster?* – drafts are left out; **Include drafts** shows when the dates hold some, and then every page says DRAFT.
   - Line about **Prepare existing rosters** – it now opens a window that says how many turns are updated and what to know first; tap **Yes, prepare them**.
   - *Can a team's leaders make their own roster?* – a month the coordinator hasn't opened says **Not open yet**; **Allow leaders to edit after publishing**
     works only in a month that was opened and published; **Ask for someone to join** sends a name to the roster team.
   - *How do I add or remove a regular service time?* – Pastors and the church secretary can't remove a service any more, they cancel it.
4. `docs/help/serve.md`: a leader adds only people who offered; the welcome is sent once.
5. The other language files wait for the release, as always (`docs/RELEASE.md`).
6. Run `node tests/i18n.test.js`, `node tests/versions.test.js`, `node tests/help.test.js`.

## New lines
`js/i18n/rosters.js`
- There are too many turns to prepare in one day on the free plan.
- This turns drafts on for the whole church.
- About {n} turn will be updated
- About {n} turns will be updated
- Every turn is already up to date
- That is more than the church’s free plan allows in one day, so it can’t start. Please ask the person who looks after Church & Trellis for help.
- Wait until nearly everyone has the new version
- {n} person is still on an older version
- {n} people are still on an older version
- Everyone is up to date
- Check under Usage
- Pick a quiet time, not a Sunday
- Every phone fetches the roster again the next time it opens.
- Older phones show an empty Serving list
- It comes back as soon as they update. Their turns are safe.
- This can’t be undone
- Nobody is sent a message, and every turn stays as it is.
- Run it again
- Yes, prepare them
- Drafts
- Include drafts
- Every page says DRAFT, and each name not yet published is marked. Please don’t pin it up.
- Names not yet published are left out.
- DRAFT
- {name} (draft)
- Ask for someone to join
- Not open yet
- The roster coordinator hasn’t opened {month} yet, so it can’t be changed here. Ask them if something needs to change.
- The roster coordinator speaks to them first, and adds them if they say yes.
- Who do you have in mind?
- Name and surname
- For which role?
- A short note for the coordinator
- Ask the coordinator
- {name} would like {who} to join {role}. Please speak to them first, and add them under Rosters → Teams if they say yes.
- The roster coordinator has been asked

`js/i18n/messages.js`
- Someone for a team
- They have already been welcomed

`js/i18n/tips.js` (What's new)
- Rosters: a printed or downloaded roster now leaves out drafts, unless you choose Include drafts.
- Service dates: only the roster team deletes a service now. Pastors and the church secretary cancel it instead, so nobody’s turn is lost.
