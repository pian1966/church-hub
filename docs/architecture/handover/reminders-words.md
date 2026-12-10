# Roster reminders – new words (catch-up plan step 5)

Step 5 (rules, data, pure rules) adds **no words people see**: nothing is shown or sent until the screens (step 7) and the robot (step 6) are built,
and reminders stay off until the roster team switches them on. No lines for `js/i18n/*.js` or `js/lang/*.js` in this step.

The words still to come are listed in `reminders-sonnet.md` (the screens and the new message kinds) and `reminders-robot-opus.md` (the emails and SMS).

## Step 6 – the reminder robot (0.145.8)

The robot's emails and SMS (`robot/roster-reminders.js`) use six new lines, added to `js/i18n/rosters.js` with English, Afrikaans, isiZulu and isiXhosa.
**Still to do (light model):** add the six to `js/lang/st.js` (Sesotho; grep for a neighbouring line such as `"Reminder: {title}"`), keeping each `{role}`, `{when}`
and `{n}`. Until then Sesotho speakers get these in English. (`tests/i18n.test.js` doesn't check them: it reads only `js/*.js`, and the robot lives in `robot/`.)
The isiZulu and isiXhosa lines were drafted by Claude: a fluent speaker should check them. SMS drops accents and curly quotes, so keep each line short.

- `You are serving on {role}, {when}.`
- `You haven’t answered yet: you are on the roster for {role}, {when}.`
- `Can you take a place serving on {role}, {when}?`
- `Please open Church & Trellis to answer or change.`
- `And {n} more.`
- `You are getting this email because you serve at church. You can choose how you are reminded on your Me page in Church & Trellis.`

Also used, already translated: `Reminder: {title}`, `Dear {name},` and `Serving`.
