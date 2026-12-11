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
