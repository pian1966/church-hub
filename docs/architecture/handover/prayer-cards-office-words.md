# Prayer cards through the office – the words (for step `prayer-cards-office-words`)

> **Replaced (23 Dec 2026).** Don't run this step. Its documents (`docs/OFFICE-SETUP.md`, `js/office-config.js`, the list for a fluent
> speaker) were done in step `prayer-cards-office-ready`. Help, What's new and the setup tool come with the switch (step
> `prayer-cards-go-live`).

Written by the Senior builder (Claude Opus 5.5) in step `prayer-cards-office-data` (app 0.160.10), 21 Dec 2026.

**Run at Claude Haiku 5.5, effort low, on the same branch as the screens step (`prayer-cards-office-screens`), after it.**

## What the data step added in words

**Nothing a person sees.** Step `prayer-cards-office-data` built no screens and added no `T('…')` lines. The English lines the screens
will use are listed in `docs/architecture/handover/prayer-cards-office-screens-sonnet.md`, "New English lines". The screens step adds
them, with Afrikaans, isiZulu and isiXhosa in `js/i18n/support.js` and Sesotho in `js/lang/st.js` (CLAUDE.md).

## What this step does, once the screens are built

1. **Language files.** Don't add the screens' lines to the other 21 `js/lang/<code>.js` files: until Church & Trellis is released to other
   churches they are translated in one go (`docs/RELEASE.md`). Check that `node tests/i18n.test.js` passes (the five kept languages).
   List the isiZulu, isiXhosa and Sesotho lines in `docs/architecture/handover/prayer-cards-office-fluent-review.md` for a fluent speaker.
2. **Help.** Add answers to `docs/help/support.md` (or the page that covers Subscription), using the words on the screens in `**bold**`:
   - How do other churches see our prayer card? (Only the card as it shows under **How other churches see it**; Church & Trellis's
     office keeps it; Andy looks at every card before it goes out.)
   - How do I send our prayer card to other churches? (**Send it to the prayer circle**, signed in with the Google account that
     registered the church; not from the Android app – from a browser.)
   - Why does it say "Waiting to be checked"? / What does "Sent back" mean?
   - How do I take our card out of the prayer circle? (**Take our card out of the circle** – within a day, without waiting.)
   - Does a hidden church give anything away? (Only its wide region and its prayer points.)
   Describe only what the screens step actually built.
3. **`docs/OFFICE-SETUP.md`:** the office's promise now reads "never holds anything about a church's people – except a photo on a prayer
   card, when the church has ticked that everyone in it agreed" (as `office/firestore.rules`' header and `docs/POPIA.md` already say).
   Also change the same sentence in the comment at the top of `js/office-config.js`. Add to step 6 (publishing the office's rules) that
   the rules gained the prayer circle on 21 Dec 2026, so they must be published again after that pull request is merged.
4. **POPIA:** already written in this step (`docs/POPIA.md`, "The prayer circle through Church & Trellis's office"). Only change it if the
   screens step changed what is shared.
5. **What's new:** only once the owner turns `Coffee.CIRCLE_LIVE` on – not before (nothing changes for anyone while it is off).
6. **Setup tool:** no change while it is off. When it is turned on: a `GROW` item "Share your prayer card with other churches" (`mods`
   `support`, `since` that version).
7. **Changelog and version:** move the roadmap item's finished steps to `docs/CHANGELOG.md` when the owner says so; raise the version's last
   number; `node tools/stamp-files.js`; the quick tests.

## Words the robot and the owner's page use (English only, no translation)

The office robot's log (public – counts only, never a church, id, key or prayer point):
- `Prayer circle: no cards approved yet – nothing to do.`
- `Prayer circle: cards approved: {n} · going out: {n} · churches given cards: {n}`
- `Prayer circle: records written: {n} · removed: {n} · rounds read: {n} · rounds written: {n}`
- `Prayer circle stopped: {reason}`

The owner's page lines are in the screens note ("Owner's page (English only)").
