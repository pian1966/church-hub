# Connecting Church & Trellis to Firebase – step by step

**Easier: the setup tool** at https://app.churchandtrellis.com/site/setup.html walks through all of this one step at a time (and the church's Google account and its own copy of the website before it), remembers where you were, and afterwards keeps a list of everything else the church can switch on. This page is the same steps written out in full.

This connects Church & Trellis to the church's own database, stored in Johannesburg. It takes about 30 minutes.
You don't need to be technical: follow each step and click exactly what it says.
Google sometimes moves buttons around; if something isn't where this guide says, look for the same words nearby.

**About the web addresses below:** `pian1966.github.io` is where this copy of Church & Trellis was first published. A church with its
own copy uses its own GitHub address instead. Christ Church Howick now uses `app.churchandtrellis.com` (see `NEW-ADDRESS.md`),
which must be allowed in steps 3 and 8 as well.

**A church with its own copy of the website:** wherever this page says `pian1966`, use the church's GitHub username (its address, and the
files in its copy), and wherever it says `church-hub-cch`, use the church's own project ID. Do **step 11** before anyone joins.

**Before you start**
- Use a computer, not a phone.
- Sign in to Google with **the church's Google account** (the one the church office controls), not a personal account.
  The account that creates the project owns it and all the church's data in it.
- Never paste passwords, keys or real church information into this repository or into a chat. Where this guide asks
  you to copy something, it says exactly where it goes.

---

## Step 1 – Create the project
1. Go to **https://console.firebase.google.com** and check the round picture at the top right is the church's account.
2. Click **Create a project** (or **Add project**).
3. Project name: type `Church & Trellis CCH` (a brand new account may first show **Get started by setting up a Firebase project**). Firebase shows a project ID underneath (e.g. `church-hub-cch`); write it down. Click **Continue**.
4. If it asks about Gemini / AI assistance or the Google Developer Program, switch them off (they may start switched on). Click **Continue**.
5. **Google Analytics: switch it OFF** (Church & Trellis doesn't need it, and POPIA says collect only what you need). Click **Create project**.
6. Wait until it says the project is ready, then click **Continue**.

The project stays on the free **Spark** plan. Don't add a credit card; a church this size stays well inside the free limits.

## Step 2 – Create the database in Johannesburg
1. In the menu on the left, open **Databases & Storage**, then click **Firestore** (on older screens: **Build → Firestore Database**).
2. Click **Create database**.
3. If asked for an edition, choose **Standard edition**. Click **Next**.
4. Database ID: leave it as **(default)**.
5. Location: choose **africa-south1 (Johannesburg)**, then **Next**.
   ⚠️ **This can't be changed later.** Check it says Johannesburg before you continue.
6. Security rules: choose **Start in production mode** (this locks everything until step 7). Click **Create**.

## Step 3 – Switch on sign-in
1. In the left menu, open **Security**, then click **Authentication** (older screens: **Build → Authentication**). Click **Get started**.
2. On the **Sign-in method** tab, click **Google** → switch **Enable** on → choose the church's email as the
   **Project support email** → **Save**.
3. Click **Add new provider** → **Email/Password** → switch on **Email/Password** *and* **Email link (passwordless sign-in)** → **Save**.
   (The first switch is also what lets members with no email sign in with their cellphone number and a PIN.)
4. Click **Add new provider** → **Anonymous** → switch it on → **Save**. (This lets members with no email use a sign-in
   code from the church to choose their PIN. On its own it lets nobody see anything.) Leave any clean-up box unticked.
   Check that **Google**, **Email/Password** and **Anonymous** all say Enabled: without the last two, sign-in codes and PINs don't work.
5. Click the **Settings** tab → **Authorized domains** → **Add domain** → type `pian1966.github.io` → **Add**.

## Step 4 – Register the website and get its settings
1. Click the **gear icon** next to **Project Overview** (top left) → **Project settings**.
2. Scroll down to **Your apps** and click the **web** icon, which looks like `</>`.
3. App nickname: `Church & Trellis website`. **Don't** tick "Firebase Hosting". Click **Register app**.
4. Firebase shows some code (if it offers **npm**, **CDN** or **Config**, choose **Config**) containing `const firebaseConfig = { ... }`. Leave this page open: you need four of its lines in step 6:
   `apiKey`, `authDomain`, `projectId` and `appId`. Click **Continue to console**.

## Step 5 – Add yourself as the first Administrator
Church & Trellis only lets in people on its access list. The first name goes on it by hand; after that, Administrators give access inside Church & Trellis.
1. Go back to **Firestore** (step 2, point 1) and click the **Data** tab.
2. Click **+ Start collection**. Collection ID: `roles` → **Next**.
3. Document ID: type **the email address you will sign in with**, all in small letters (e.g. `office@example.org`).
4. Add a field: Field name `role`, Type **string**, Value `admin`. Click **Save**.

## Step 6 – Connect the website (on GitHub)
1. Open **https://github.com/pian1966/church-hub/blob/main/js/firebase-config.js** and sign in to GitHub.
2. Click the **pencil icon** (Edit this file).
3. Between the quotes, fill in the four values from step 4, for example:
   ```
   apiKey: 'AIza…',
   authDomain: 'church-hub-cch.firebaseapp.com',
   projectId: 'church-hub-cch',
   appId: '1:1234…:web:abcd…'
   ```
   Copy each value from the Firebase page directly into GitHub; don't paste them into emails or chats.
4. Click **Commit changes…** → **Commit changes**.

**Is it safe to put these in a public repository?** Yes. They are not passwords: they only tell the website which project
to talk to, and every visitor's browser receives them anyway. The church's information is protected by sign-in, the
access list and the security rules (step 7). Step 8 also stops other websites from using them.

## Step 7 – Publish the security rules
These decide who can see what (POPIA). Without them nobody can use Church & Trellis.
1. Open **https://github.com/pian1966/church-hub/blob/main/firestore.rules** and click the **Copy raw file** icon (two overlapping squares, top right of the file).
2. In Firebase, go to **Firestore** → **Rules** tab.
3. Select everything in the editor (Ctrl+A, or ⌘+A on a Mac) and paste (Ctrl+V / ⌘+V), replacing what was there.
4. Click **Publish**.

Whenever `firestore.rules` changes on GitHub, repeat this step – or let GitHub do it for you after every merge: see
**RULES-AUTOPUBLISH.md** (a one-time setup of about 10 minutes). A church with its own copy always does this: step 11.

**One index for the roster** (once, about 3 minutes; made for Christ Church Howick on 30 December 2026). With it, phones ask only which scheduled positions
changed. Without it everything works as before, but each phone fetches the whole roster every time, which uses up the free allowance.
1. In Firebase, go to **Firestore** → **Indexes** → **Composite** → **Create index**.
2. **Collection ID:** `assignments`.
3. **Fields:** first `state` – **Ascending**; then **Add field**: `_at` (with the line in front) – **Ascending**.
4. **Query scope:** **Collection** → **Create**. It's ready when it shows **Enabled**.

(The roster reminders have an index of their own on the same collection: `docs/ROSTER-REMINDERS.md` step 5. Keep both.)

## Step 8 – Only let the church's website use the key
1. Open **https://console.cloud.google.com/apis/credentials** (signed in as the church's account) and choose the
   Church & Trellis project in the project picker at the top.
2. Under **API Keys**, click **Browser key (auto created by Firebase)**.
3. Under **Application restrictions**, choose **Websites**, then **Add** each of these two lines (use your project ID from step 1):
   - `https://pian1966.github.io/*`
   - `https://church-hub-cch.firebaseapp.com/*`
4. Click **Save**. It can take a few minutes to take effect.

## Step 9 – First sign-in and setting up
1. Wait two minutes after step 6, then open **https://pian1966.github.io/church-hub/**. You should see **Sign in**
   (not the demo). The demo with made-up people is still at **https://pian1966.github.io/church-hub/?demo**.
2. Click **Sign in with Google** and choose the email from step 5 (or use **Email me a link**).
3. Church & Trellis asks you to **Set up Church & Trellis**: check the church name, type your name, click **Set up**.
   This creates the church settings and the leave rules (same as Leave Manager). It adds no departments: under
   **Rosters → Volunteers and positions**, **Use the starter departments** adds a short set in one tap.
4. You're in. Go to **Privacy** and fill in the Information Officer and privacy notice before adding anyone.

## Step 10 – Give other people access
1. **People → Add person** (or open someone), fill in their **email address**, choose **App access**
   (Administrator, Pastor, Roster coordinator, Children's ministry or Member) and **Save**.
2. Tell them to go to the website and sign in with that email address (Google, or "Email me a link").
3. To take access away, choose **No access**, or **Mark as left**. It works at once.

People added without access stay on the church records but can't sign in.

## Step 11 – A church with its own copy: let GitHub publish the website and the rules
A church's website and its database rules must always change together, so do both of these before anyone joins.

1. **The website.** In the church's copy, **Actions** → **I understand my workflows, go ahead and enable them**. Then **Settings → Pages** →
   **Source: GitHub Actions**, and **Actions → Publish the app → Run workflow** (PUBLISHING.md).
2. **The rules.** Follow **RULES-AUTOPUBLISH.md** with the church's own project (not the one named in that guide) and the church's own
   copy: the secret `FIREBASE_RULES_KEY` goes into the copy, and **Publish database rules** is run from the copy's **Actions** tab. The
   project's name at the top of Google Cloud is the church's own. The setup tool has these steps with the church's own links.
3. **About once a month**, in the copy: **Sync fork → Update branch**. The website and the rules then update by themselves. If GitHub says
   there is a conflict or offers to discard anything, don't: discarding would remove the church's `js/firebase-config.js`.
4. Send the church's website address to the person helping you: Church & Trellis's office needs it before the church can send its prayer
   card or its counts, once those are switched on (OFFICE-SETUP.md, "For each church on its own website").

## Later – App Check for the database (optional)

App Check lets Firebase answer only Church & Trellis's own website and app, not someone's script (for example one that tries
cellphone numbers or PINs over and over). It is already used for AI search (`appCheckKey`). For the database:
1. In `js/firebase-config.js` set `appCheckFirestore: true` (every phone then loads Google's reCAPTCHA – a little more data).
2. In Firebase → **App Check** → **APIs** → **Cloud Firestore**, watch "Verified requests" for a week. Don't click **Enforce** yet:
   the Elvanto robot and the email robot can't prove themselves to App Check, and enforcing would stop them (roadmap: give the
   robots an App Check debug token first). Two parts of Church & Trellis itself send plain requests without this proof and would be refused
   too, without a message: the page behind the link that stops group emails (`stop.html`), and the reminder about, and the deletion of,
   an application to become a Church Partner that was never sent (`Store.draftEnd` in `js/store.js`). Give them the proof in the same step.

## If something goes wrong
| You see | Do this |
| --- | --- |
| "No access yet" | Their email isn't on the access list, or is spelt differently. Check their email in People and their App access. For yourself: check step 5. |
| "Setting up didn't work" | The security rules aren't published – do step 7. |
| Google sign-in window closes straight away | Check step 3 (Google enabled, `pian1966.github.io` authorised) and step 8 (both website lines). |
| The email link doesn't arrive | Check the spam folder; check step 3 point 3. |
| "We couldn't send the link" with `(auth/operation-not-allowed)` | Email links aren't switched on: Authentication → Sign-in method → Email/Password → switch on **both** Email/Password and Email link (passwordless sign-in) → Save. |
| "Signing in with a PIN isn't switched on for this church yet" | Authentication → Sign-in method → Email/Password → switch on **Email/Password** (the first switch) → Save. For "Sign-in codes aren't switched on", switch on **Anonymous** too. |
| "...isn't allowed from this web address" (`auth/unauthorized-continue-uri` or `unauthorized-domain`) | Authentication → Settings → Authorised domains → add `pian1966.github.io`. |
| "We couldn't send the link" with another code | Check step 8: if the key is limited to certain APIs, **Identity Toolkit API** must be on its list. Tell Claude the code in brackets. |
| Still the demo, not "Sign in" | Step 6 isn't saved yet, or the browser kept the old page: wait two minutes and refresh. |

## Before real church information goes in
- The Information Officer reviews `docs/POPIA.md`, approves the privacy notice, and accepts Google's data processing terms
  (Firebase console → **Project settings** → look for **Data privacy / Data processing terms**) – the operator agreement POPIA s21 asks for.
- Do a trial with two or three staff and made-up people first.
