# 041 – Android app for any church

**Model:** Middle.

**Goal:** one Android app for every church. It is the installed website (a Trusted Web Activity), like Howick's own app
(`docs/ANDROID.md`): it asks "which church?" once (paste the link or scan the QR), then behaves as the website does.

**Needs:** 010, 040.

**Files:** `android/` (a second product flavour: new `applicationId`, e.g. `com.churchandtrellis.app`, name "Church & Trellis",
`DEFAULT_URL` = the address with no church), `.well-known/assetlinks.json`, `.github/workflows/build-android.yml`,
`docs/ANDROID.md`, `docs/PLAY-STORE.md`; the website, only for the "which church?" question.

**Steps:**
1. Flavours `howick` (unchanged id – existing installs keep updating) and `hub`. Only the id, the name, the address and
   `asset_statements` differ; there is no Java.
2. "Which church?" is a website screen: `js/church.js` already reads `?c=` and remembers it in the browser. The app has no
   screen of its own. Links of the form `<address>/?c=…` open in the app through its existing link filter.
3. Add a second block to `.well-known/assetlinks.json` for the new id, with the fingerprint the build prints (and Google's,
   once it is in the Play Store).
4. The build makes both flavours' `.apk` and `.aab`, and checks each one's fingerprint against the file.

**Acceptance:** both flavours build in GitHub Actions; `hub` shows no address bar and opens a church from a tapped link;
`howick` behaves exactly as before.

**Do not:** change `org.christchurchhowick.churchhub` or its signing key; add native code to the app.
