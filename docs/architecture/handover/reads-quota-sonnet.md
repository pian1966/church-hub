# Fewer reads: the screen parts – for Sonnet (roadmap 031, 032 quick wins)

**Model: Middle (Sonnet).** Opus has built the data part (0.127.1, `docs/architecture/handover/reads-quota-opus.md`): the audit log and
the library's books are fetched only when their page opens, Speed check counts what was downloaded, and the day's free allowance
being used up is recognised. Do not edit `js/store.js`, `firestore.rules`, `robot/` or any sign-in code; if that seems needed, stop and
tell the owner (that part goes up to Opus, `MODELS.md`).

**Ask the owner to confirm every new or changed sentence people will see before you merge** (his standing rule), then translate into
English, Afrikaans, isiZulu and isiXhosa (`js/i18n/*.js`) and Sesotho (`js/lang/st.js`); the other 21 languages wait for a release.

## What the data layer now gives you (js/store.js)
- `Store.auditLoad(more)` → Promise `{ more }`; `Store.auditLoaded()`; `Store.auditMore()` – the audit log, 150 at a time (live).
  The demo has every entry and resolves at once.
- `Store.need('books')` → Promise (once a visit); `Store.needed('books')` – has the list arrived? The demo: always true.
- `Store.QUOTA_MSG` – the English sentence with `{time}`; `Store.quotaReset()` – when the allowance starts again, in this device's
  own time ("10:00"); `Store.quotaView()` – opened from the device's copy because the allowance is used up (view-only meanwhile).
  `Store.onError` listeners receive the sentence with the time already filled in (`QUOTA_MSG.replace('{time}', …)`); the sign-in
  screen gets `{ stage: 'error', reason: 'quota', message }`.

## Paste this to Sonnet
> You are working on Church & Trellis (read `CLAUDE.md`, `docs/architecture/MODELS.md` and `docs/architecture/handover/reads-quota-opus.md`).
> Work on your own branch from the latest `main` (check it first). Say which tier you are running at; this task is Middle (Sonnet).
>
> 1. **Privacy → Audit log** (`js/mod-privacy.js` `renderAudit`, already working in a plain way): a quiet, attractive loading state while
>    the first page arrives (instead of the bare "Loading…"), and the "Load more" button showing it is busy while the next page comes.
>    Say under the table how many entries are shown. Keep `data-act="privacy:auditmore"` and the 150-row first page (tests/app/admin.js).
> 2. **Library** (`js/mod-library.js` `page`, the line returning `data-lib-loading`): a short loading state in the Library's own style
>    while the books arrive (the watercolour header stays). Nothing else in the Library changes.
> 3. **The data allowance message (031).** In `js/app.js` `Store.onError(…)`: when the message is the quota sentence (compare with
>    `Store.QUOTA_MSG.replace('{time}', Store.quotaReset())`), show `T(Store.QUOTA_MSG, { time: Store.quotaReset() })` as a calm notice
>    (not an alarming red error; this is not the person's fault), at most once a minute. On the sign-in/loading screen
>    (`renderLive`, `st.stage === 'error'`), when `st.reason === 'quota'` show the same sentence in the person's language with a friendly
>    heading instead of "Something went wrong". While `Store.quotaView()` is true, the bar under the title says Church & Trellis is
>    view-only until about {time} (like the offline bar). Draft wording for the owner to confirm:
>    - "Church & Trellis has used today’s free data allowance. It starts again at about {time}. Nothing is lost."
>    - Bar: "Today’s free data allowance is used up – you can look, but changes wait until about {time}."
> 4. **Elvanto robot wording** (`js/mod-import.js` and `js/i18n/import.js`): the robot now reads Elvanto's dates every day at about
>    10:37 (just after the allowance starts again), not "every night at about 3am". Update "The robot hasn’t read Elvanto yet – it does so
>    every night at about 3am." and "Read Elvanto’s unavailable dates every night" (find every place it appears, including the help pages
>    in `docs/help/`) – wording confirmed by the owner first.
> 5. **What's new** (`js/tips.js` `NEWS`, for Administrators and Pastors), wording confirmed by the owner first. Draft:
>    "Church & Trellis now downloads less: the audit log and the library's books are only fetched when you open them, and About →
>    Speed check shows how many records your device has downloaded today."
> 6. Raise the version (minor), `node tools/stamp-files.js`, a line in `docs/CHANGELOG.md`, the quick tests, and the browser test
>    parts you touched (`tests/app/admin.js`, `records.js`, `signin.js`). Add a browser test where the fake answers
>    `resource-exhausted` (see `tests/fake-firebase.js`) and the message appears in Afrikaans.
>
> Finish by listing the new lines in `docs/architecture/handover/reads-quota-words.md` for the light model (the 21 other languages).
