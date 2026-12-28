# Phone notifications: the screens (from step push-data-opus)

For step 7: Me ("How should we remind you?"), Settings → Reminders → "Notifications on phones", Church health. Call only what `push-device-opus.md` lists, and what `js/push-device.js` (step 4) offers. No screen reads `pushTo`. What `js/push-device.js` offers is in the table at the end of `push-device-opus.md`.

1. **Before anything can be switched on: the church office's note.** `js/mod-messages.js` `rosterPart` shows a `remindoff` note by the way in its id, and knows only `sms` and email. For `ro_push_…` it would say "switched off reminders by email", **which is untrue**. Add
   the way `push`: "{name} has switched off phone notifications about serving." (the words exist), then "Email still reaches them." or "Email doesn’t reach them." – from `Store.remindPrefs(m.fromId).email !== false` and the
   person's email when this phone holds them, otherwise the message's own words (`m.body`) – and then the usual "You may want to phone them before they serve." Never a word about the other switches.
2. **Me.** Offer only when `Store.pushWhy() === ''` and step 4 says this device can. One gentle ask after sign-in, then only from Me. The three switches with `Store.pushMine()` and `Store.pushSwitch`; the devices by kind and month ("This phone", `here`), never an address.
   `pushMine` is one read: call it when the card is opened, not when Me is drawn.
3. **The pastoral care switch** is shown to **everyone** in the same way, whether or not they receive pastoral care, so that its being there tells nobody anything.
4. **Settings** (Administrators): `Store.setPush`. The wait is whole hours, 1 to 12. The rules let a Pastor with the "settings" tick write the church's settings, so the screen and the Store are what keeps this to Administrators.
5. **Church health:** counts from the robot's own status only. How many people have a device can't be counted by an Administrator's app, and mustn't be.
6. The isiZulu, isiXhosa and Sesotho of the three new sentences (`js/i18n/common.js`, `js/lang/st.js`) need a fluent speaker.
7. Add the plan's sentence to the privacy notice, the help and manual pages, and What's new, when it is switched on.
