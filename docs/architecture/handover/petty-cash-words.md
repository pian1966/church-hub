# Petty cash – new words (MODELS.md rule 2)

## Stage 1 (Opus, 0.126.1)
Already in `js/i18n/settings.js` (English, Afrikaans, isiZulu, isiXhosa) and `js/lang/st.js` (Sesotho); not yet in the other 21
`js/lang/<code>.js` files (they are translated in one go before a release, `docs/RELEASE.md`):
- Petty cash
- Cash tins for small spends, with slip photos, approvals and top-ups
- Petty cash keepers
- Petty cash keeper

## For Sonnet's screens: the messages `js/petty.js` throws
**Done in 0.128.0:** every line below, and all the words of the screens, are in `js/i18n/petty.js` (English, Afrikaans, isiZulu, isiXhosa) and `js/lang/st.js` (Sesotho).
They are plain English in `js/petty.js` (a pure file). The screens show them with `T(e.message)`, so each needs a line in
`js/i18n/petty.js` and `js/lang/st.js` when the screens are built:
- A top-up needs an amount.
- Only a new "I took cash" spend can be recorded as cash out.
- How much did you take?
- This has already been sent.
- Add a photo of the slip first.
- How much was it?
- It cost more than you took: record the rest as "I paid and need reimbursing".
- You can’t approve this one.
- Only a spend waiting for approval can be sent back.
- Only the Keeper or an approver can send this back.
- Say what is needed.
- Only an Administrator can approve a spend whose slip is lost.
- Someone else must approve your own spend.
- This one can’t be marked as slip lost.
- You have already approved this one.
- Write why the slip is lost.
- Only the Keeper can pay someone back.
- Only an approved "I paid" spend can be paid back.
- Only the Keeper or an Administrator can void an entry.
- This is already voided.
- Someone else must void your own spend.
- Write why it is being voided.
- There is only {amount} in this tin.  (today `js/petty.js` writes the amount into the sentence; change it to pass `{amount}` when the screen translates it)

And from `js/store.js`: "The photo is too big. Please take it again.", "This tin no longer exists.", "Only a draft can be thrown away."

## Added with offline spends (0.129.0, Opus)
- A petty cash spend (`js/i18n/common.js` – what a waiting change is about)
- Someone else changed this spend while you were offline.
- You’re offline: this spend is kept on your phone and sent when you’re back online.
- Spends need a connection on a shared or public computer.
- This needs a connection. Please try again when you’re back online.
- Kept on your phone – it will be sent when you’re back online.
- Draft kept on your phone
- Petty cash now works without a signal: … (NEWS, `js/i18n/tips.js`)
Removed: "Spends need a connection for now. Fill this in when you are back online."

## Added with stage 2 data and rules (0.129.1, Opus) – messages js/petty.js and Store throw (all translated)
Its month is closed: put it right in this month instead. · Only a Keeper can close a month. · This month is already closed. ·
A month can be closed once it has ended. · Finish the spends still open in this month first. · Write the cash you counted, like 850. ·
Say why the cash counted is different. · An Administrator or a Council member confirms the count. ·
Someone other than the Keeper who closed the month must confirm it. · This month is already confirmed.
