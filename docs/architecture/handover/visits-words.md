# Pastoral care and visits – the words (handover from step 2 to the screens, MODELS.md rule 2)

Step 2 (the data layer, 0.146.9) added only these English lines with their translations. Everything the screens say comes in steps 5
and 6, which add their own lines in English, Afrikaans, isiZulu, isiXhosa and Sesotho (`js/i18n/<area>.js` and `js/lang/st.js`; the
other 21 languages are translated before the release, `docs/RELEASE.md`).

## Already in the five languages (step 2)
| English | Where | File |
|---|---|---|
| Pastoral care coordinator and deputy | Designated jobs (`Access.POSITIONS.careCoord.label`) | `js/i18n/settings.js` |
| Pastoral care coordinator | the same, one person | `js/i18n/settings.js` |
| Communion assistants / Communion assistant | Designated jobs (`Access.POSITIONS.communion`) | `js/i18n/settings.js` |
| Concern contacts / Concern contact | Designated jobs (`Access.POSITIONS.careConcern`) | `js/i18n/settings.js` |
| Pastoral visitors / Pastoral visitor | the visitors' job (`Access.JOBS.carers`) | `js/i18n/settings.js` |
| Pastoral care | the part's name (`Access.PARTS` visits) | `js/i18n/settings.js` |
| The care list, visits and their notes, needs, and the communion round | the part's line in Settings → Apps | `js/i18n/settings.js` |
| A visit | a visit waiting on the phone to be sent (`Offline.WHAT`) | `js/i18n/common.js` |

isiZulu, isiXhosa and Sesotho are AI suggestions: a fluent speaker should check them.

## For the screens: the reminder sentences (`Visits.SENTENCES`, js/visits.js)
Messages shows a `pc_` message (kind `visits`, no words of its own) as `T(Visits.sentence(code, initials).text, { list })`, and the robot's
emails use the same English. `{list}` is initials only, joined with commas. Each needs a line in the five languages (put them in the
area file the Messages screen uses, `js/i18n/messages.js`, or a new `js/i18n/visits.js` loaded with the screens).

| Code | English |
|---|---|
| visit | Your visits this week: {list} |
| late | A visit is overdue: {list} |
| late3 | Still overdue (3 days): {list} |
| list | Care levels 1 and 2 – this week’s list is ready |
| contact | A contact is due: {list} |
| round | The communion round is next week |
| pray | Please pray and make contact tomorrow: {list} |
| help | You are helping tomorrow: {list} |
| record | A visit record is missing: {list} |
| return | Your monthly return is due |
| check | Your safeguarding check is due for renewal next month |
| ccheck | Is the list of concern contacts still right? |
| ask (message `pc_help_<need>`) | You have been asked to help: {list} |
| ack | Contact has been made with the person you told us about |
| done | Your concern has been dealt with |
| clist_in | You have been added to the concern contacts |
| clist_out | You are no longer one of the concern contacts |
| clist_same | The list of concern contacts has changed |

Never add a care level, a place, an illness or a reason to any of these: the plan says initials only (section 9).

## For the screens: names of things
- Care levels (`Visits.LEVELS`): Urgent, Seriously ill, Recovering, Long-term housebound – shown as "Care level 1 – Urgent" and so on.
- Note privacy (`Visits.PRIVACY`): Team, Leader and pastors, Pastors only – asked as "Who may read this?"; never shown as a number.
- Kinds of visit (`Visits.KINDS`), where (`Visits.WHERE`), why closed (`Visits.CLOSED_WHY`), needs (`Visits.NEEDS`): codes, each needs a label.
- Church health lines (`Visits.healthLines` ids): careLate, careLoad, careCheck, careReturn, careLeads, careConcernEmpty, careConcernCheck.

## Step 7 – the email robot (0.158.1, branch `visits-robot-opus`)
New lines, in English, Afrikaans, isiZulu, isiXhosa (`js/i18n/<file>`) and Sesotho (`js/lang/st.js`). The other 21 languages get them
before the release. The emails also use lines that were already there: "Reminder: {title}", "Pastoral care", "Dear {name},", and the
reminder sentences of `Visits.SENTENCES` (except the Monday list, below).

| English | Where | File |
|---|---|---|
| A concern is waiting for you in Church & Trellis. | the email about a concern (and a concern about a minister: the same words) | `visits.js` |
| Someone has asked the church to make contact with a person. Please open Church & Trellis. | the email about a referral – no "unwell" or other health word | `visits.js` |
| This week’s list is ready. | the Monday list in an email (the app's own line names care levels 1 and 2, which an email must never do) | `visits.js` |
| Please open Church & Trellis for the details. | every care email | `visits.js` |
| You are getting this email because you help with pastoral care at church. If you no longer want these emails, please tell the church office. | the foot of every care email | `visits.js` |
| Pastoral care reminders | Settings → Reminders, the panel's heading | `visits.js` |
| Church & Trellis emails each person the pastoral care reminders that are theirs, once a day, with initials only – never a name, a place or a reason. A concern or a referral is emailed at any hour, saying only that something is waiting. Reminders in Messages don’t need this. | the panel's line | `visits.js` |
| Before you switch this on, the robot must be set up as in ROSTER-REMINDERS.md: its sign-in and the Gmail secrets. | the panel's setup line | `visits.js` |
| Roster and pastoral care reminders by Messages, email and SMS | Settings → Reminders in the list of settings (was "Roster reminders by …") | `settings.js` |
| Pastoral care reminders can now go by email too: … | What's new on Home (Administrators and Pastors) | `tips.js` |

isiZulu, isiXhosa and Sesotho are AI suggestions: a fluent speaker should check them.
