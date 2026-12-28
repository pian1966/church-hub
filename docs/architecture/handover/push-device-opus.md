# Phone notifications: what the phone's part and the screens may call (from step push-data-opus)

For step 4 (`js/push-device.js`, `sw.js`) and step 7 (the screens). Built 25 Dec 2026; the design and the owner's 12 answers are in the project's plan. The pure rules are `js/push.js`.
**Never write `pushTo` or `pushQueue` any other way, and never read `pushTo` for anyone but the signed-in person.**

| Call | What it does |
|---|---|
| `Store.pushSettings()` | `{ on, key, wait }`: the church's switch, the public half of its key (87 letters, the first a B; `''` when none), hours before the email. `on` is false while there is no proper key |
| `Store.pushWhy()` | Why notifications can't be offered here: `''` (they can), `'demo'`, `'signedOut'`, `'viewAs'`, `'shared'` or `'off'`. Ask this before offering anything |
| `Store.pushSave({ address, p256dh, auth, kind })` | After the phone itself said yes: saves this device for **everyone on the sign-in** (never for someone who has left or died; when that is all of them, this device stops and it is refused with `left`). `address` is the subscription's endpoint, the keys are base64url without `=`, `kind` is `'android'`, `'ios'` or `'desk'`. Resolves true. Call it again **once a month** (it renews the month; in the same month it reads but writes nothing) and when the browser changed the address (the new one takes the old one's place). Refused with the word from `pushWhy`, or a sentence in English for the log – a screen says its own |
| `Store.pushRemove()` | Takes this device off, for everyone on the sign-in. Resolves true when there was one |
| `Store.pushHere()` | The address this device is saved under, or `''`. Compare it with the browser's own subscription; never show or log it |
| `Store.pushMine(fresh)` | Resolves `{ r, m, c, devices: [{ kind, month, here }] }` for the signed-in person (`r` serving, `m` messages, `c` pastoral care). One read the first time; `fresh` asks again |
| `Store.pushSwitch('r' \| 'm' \| 'c', on)` | One switch, of the signed-in person only. Also while the church has notifications off |
| `Store.onPushForget(fn)` | **Step 4 must use this.** `fn()` is called whenever this device must stop at once: `pushRemove`, signing out (offline too), a wipe, the shared-computer tick, access taken away, the deletion of one's own information. End the browser's subscription there (`subscription.unsubscribe()`), clear the number on the icon and whatever `sw.js` keeps |
| `Store.setPush({ on, key, wait })` | Administrators only (the screen of step 7, with the key step 4 makes). `wait` 1 to 12. The private half never goes near the Store |

- **The Store does by itself:** the device goes at sign-out (within the 3 seconds sign-out already allows) and at the shared-computer tick; `seen` (when a message arrives in front of them, at most every 5 minutes); the
  audit lines; the church office's note; the queue note of every message. A screen adds none of these.
- **A new key** makes every saved device useless (the services refuse it): `js/push-device.js` compares the key its subscription was made with and subscribes again. Say so before a second key is made.
- **Only the browsers' own services** are accepted as an address (`Push.SERVICES`: Google, Apple, Mozilla, Microsoft). `Push.make` gives `''` for any other: say that this browser can't do it.
- **Offline:** a switch, a save or a removal waits as a change (`Store.waiting()` lists `pushTo/…` as "Your details") and is laid on the record as it is then. It never makes a clash to settle. Waiting changes are lost at sign-out, as all are.
- **Reads and writes.** Opening the app: none. `pushMine`: 1 read, once. A save, removal or switch: 1 read and 1 write for each person on the sign-in, and 1 for the audit log; the first time a device is saved for someone, 1 read more each (have they left or died?). `seen`: 1 read, once after opening, if a message is new to this person; then for someone with a
  device at most 1 write in 5 minutes.

## What `js/push-device.js` offers the screens (built in step 4, push-device)
A screen uses `PushDevice` to switch a device on and off, and the `Store` for the three switches and the settings.

| Call | What it does |
|---|---|
| `PushDevice.why()` | `''` when this device can have notifications, or why not: the words of `Store.pushWhy()` (`demo`, `signedOut`, `viewAs`, `shared`, `off`), then `oldApp` (the older Android app: install the new one), `iphone` (add Church & Trellis to the Home Screen first), `browser` (it has none), `blocked` (they said no: only the phone's or browser's own settings can change that) |
| `PushDevice.isOn()` | Notifications are on, on this device, for whoever is signed in |
| `PushDevice.on()` | **Call it straight from the tap**, with nothing awaited before it: it asks the phone's own question at once. Resolves (never rejects) `'on'`, a word of `why()`, `'tap'` (no tap), `'offline'`, `'dismissed'` (closed without an answer: may be offered again) or `'failed'` (try again later) |
| `PushDevice.off()` | Off on this device. Resolves true when it was on. Refused as `Store.pushRemove` is |
| `PushDevice.makeKeys()` | Administrators only: `{ key, secret }`. `key` goes to `Store.setPush({ key })`. `secret`, 43 letters, is the private half, for the GitHub secret `PUSH_KEY`: show it once and let it go; never store, log or send it. A new pair stops every device until its owner next opens the app, so ask first when there is a key already |

`opened`, `sync` and `unread` are for `js/app.js` and `js/mod-messages.js`; a screen doesn't need them.

**For the robot:** the sealed content is one letter as plain text, `m`, `r` or anything else for the plain sentence (send `c` or `x` for pastoral care: the phone treats them alike). `PUSH_KEY` is the private number of the P-256 key as
base64url (32 bytes, 43 letters); its public half is `settings.push.key`.
