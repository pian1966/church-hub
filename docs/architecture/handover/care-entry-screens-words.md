# care-entry-screens: the new words

Branch `care-entry-screens`, version 0.156.4. English, Afrikaans, isiZulu and isiXhosa are in `js/i18n/visits.js` (the Home line in `js/i18n/tips.js`); Sesotho is in `js/lang/st.js`. **isiZulu, isiXhosa and Sesotho need a fluent speaker to read them** (Claude wrote them; Sesotho and isiZulu/isiXhosa have not been checked by a person). The old line "Nothing about them is deleted until a pastor lets it go." is gone (nothing uses it now).

| Where | English |
|---|---|
| Next of kin, last row of the find box | Use “{name}” (not in the church directory) |
| Keep for safeguarding, the **i** | Safeguarding means keeping people safe, especially children and vulnerable adults. |
| … | Normally everything about someone’s care is deleted a set time after their care ends (up to five years; the church chooses it in Settings → Pastoral care). |
| … | If you tick this box, nothing about this person is deleted: not their entry, their visits, their notes or what they need. It stays until a pastor unticks it. |
| … | Tick it when there is a safeguarding concern, a complaint or an investigation, so that the records are still there if they are needed. |
| … | Only pastors can see this box. |
| Under the tick box | Nothing about them is deleted, ever, until a pastor unticks this. |
| What they need, the By when button | By when |
| … its screen-reader name | Pick the day it is needed by (optional) |
| … the × beside it | Clear the date |
| Home → What's new | Pastoral care: Add someone is now a button on the page, next of kin’s name can be found by typing part of it, “What they need” is easier to fill in on a phone, and Keep for safeguarding now explains what it does. |

Already there and reused: Type part of their name, Change, What is needed, A few words, no health details, Add, Add someone, Keep for safeguarding.

**A change from the prompt:** the prompt's tooltip said "the pastors are reminded once a year to look at what is being kept". That reminder is in `docs/PASTORAL-VISITS-PLAN.md` section 10 but is **not built** (nothing in `js/visits.js`, Church health, Messages or the robot sends it), so the tooltip and the help page do not say it. It is on the roadmap.
