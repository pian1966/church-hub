# Setting up the Church & Trellis office (for the owner)

The **office** is a small, separate Firebase project that belongs to Church & Trellis itself – not to any church. It keeps a short
list of the churches that use Church & Trellis (each church's name, country, the Google account that set it up and a contact
address) and **counts for each church as a whole** for your dashboard (`office.html`). It never holds anything about a church's
people, except a photo on a prayer card, when the church has ticked that everyone in it agreed. It costs nothing (Firebase's free
plan).

You do the clicks below once. It takes about 30 minutes. **Nobody – not Claude, not anyone else – needs your password at any
point**, and the one file marked *secret* (step 8) goes only into GitHub.

What the pieces are, so the steps make sense:
- `office/firestore.rules` – the office's security rules: a church may add only its own entry; nobody can list the churches
  except you; only you can confirm a church or remove a registration; payments are the robot's alone. A church's prayer card (`cards/`) and the
  answers to prayer it shares (`thanks/`) wait there until you have read them.
- `js/office-config.js` – the office's public settings (like a street address: not secret).
- `robot/office.js` – the office robot. Once a day GitHub runs it; it turns what each church you have confirmed sends into your
  dashboard's rows.

---

### 1. Use Church & Trellis's own Google account, with two-step sign-in
1. Sign in to Google with **Church & Trellis's own account** (not your personal Gmail and not Christ Church Howick's).
2. Go to **myaccount.google.com → Security → 2-Step Verification** and turn it on, if it isn't already.
   Anyone who gets into this account can see every church's email address, so this matters.

### 2. Create the office project
1. Go to **console.firebase.google.com** → **Create a project** (or **Add project**).
2. Name it **church-trellis-office** (Google may add a few letters to make it unique – that is fine).
3. **Google Analytics: turn it off.** Click **Create project**, then **Continue**.
4. Leave it on the free **Spark** plan. Never add a bank card to this project.

### 3. Turn on the database
1. In the left menu: **Build → Firestore Database → Create database**.
2. Choose a location close to South Africa – **africa-south1 (Johannesburg)** if it is offered – then **Next**.
3. Choose **Start in production mode** → **Create**.

### 4. Turn on Google sign-in (and nothing else)
1. **Build → Authentication → Get started**.
2. **Sign-in method → Google → Enable**. Pick Church & Trellis's address as the support email → **Save**.
   Do not turn on any other sign-in method.
3. **Authentication → Settings → Authorized domains → Add domain** → `app.churchandtrellis.com` → **Add**.

### 5. Copy the public settings into `js/office-config.js`
1. Click the **gear** beside *Project Overview* → **Project settings**.
2. Under **Your apps**, click the **web** button (`</>`). Nickname: **office** → leave *Firebase Hosting* unticked → **Register app**.
3. You'll see a box with `apiKey`, `authDomain`, `projectId`, `appId`. These are **not passwords** – every visitor's browser
   receives them.
4. On GitHub, open **js/office-config.js** → the **pencil** (Edit) → fill in the four values between the quotes → **Commit changes**
   (on a new branch, then merge the pull request as usual). Or ask Claude to put them in for you.

### 6. Publish the office's rules
1. On GitHub, open **office/firestore.rules** → the **Copy raw file** button (two overlapping squares, top right of the file).
2. In Firebase: **Firestore Database → Rules** → select everything in the box → paste → **Publish**.
3. Do this again whenever a pull request changes `office/firestore.rules` (Claude will say so).
   **The rules changed on 24 December 2026 (you confirm each church; you can remove a registration), so they must be published
   again.** Then run the Office robot once (step 10).
   **They changed again with "answers to prayer" (`thanks/`, December 2026): publish them once more after that is merged, before the
   prayer circle is switched on.**

### 7. Make yourself the owner
1. **Firestore Database → Data → Start collection**. Collection ID: **owners** → **Next**.
2. **Document ID**: your Google address exactly as you sign in with it (all small letters, e.g. `name@churchandtrellis.com`).
3. Add one field: name **since**, type *string*, value today's date (e.g. `2026-11-30`) → **Save**.
   Only addresses in this list can see every church. Your address is kept here, in your own project – never in the public repository.

### 8. A key for the office robot (this one IS secret)
1. Go to **console.cloud.google.com**, and at the top choose the **church-trellis-office** project.
2. **IAM & Admin → Service accounts → Create service account**. Name: **office-robot** → **Create and continue**.
3. **Role**: search for **Cloud Datastore User** and choose it → **Continue** → **Done**.
4. Click the new **office-robot** account → **Keys → Add key → Create new key → JSON → Create**. A file downloads.
   - If Google says *key creation is disabled* (an organisation policy), stop here and tell Claude – there is a fix.
5. On GitHub: **pian1966/church-hub → Settings → Secrets and variables → Actions → New repository secret**.
   Name: **OFFICE_KEY**. Secret: open the downloaded file in Notepad (or TextEdit), copy **everything**, paste → **Add secret**.
6. **Delete the downloaded file** from your computer (and empty the Recycle Bin / Bin). Never email it, never paste it into a
   chat – not even with Claude. If it ever leaks, delete that key in step 4's screen and make a new one.

### 9. Restrict the office's web key (like FIREBASE-SETUP.md step 8)
1. **console.cloud.google.com** (office project) → **APIs & Services → Credentials**.
2. Click the key called **Browser key (auto created by Firebase)** → **Application restrictions → Websites** →
   **Add** `https://app.churchandtrellis.com/*` → **Save**.

### 10. Run the robot once to check
1. On GitHub: **Actions → Office robot → Run workflow → Run workflow**.
2. After a minute it should be green, and its log says something like *Confirmed churches: 0*. That is right until you have
   confirmed one. The log is public, so it says only how much work was done (how many churches, records read and written) – never
   a church's figures, name, address or a date. Your figures are on your own page.
3. **If it is red:** its last lines say how many records failed, with Google's error number. Everything else was still done, and the
   next night's run tries again. Tell Claude if it is red twice.

---

## For each church on its own website

A church that uses its own copy of Church & Trellis (its own web address) needs two entries in the office before it can register.
Both are in Church & Trellis's Google account, about five minutes:
1. **console.firebase.google.com** (office project) → **Authentication → Settings → Authorized domains → Add domain** → the church's
   address without `https://`, for example `gracechurch.github.io` → **Add**.
2. **console.cloud.google.com** (office project) → **APIs & Services → Credentials → Browser key** → **Websites → Add** →
   the church's address with `https://` in front and `/*` after it, for example `https://gracechurch.github.io/*` → **Save**.

Three rules to keep:
- **The church's full address, exactly.** Never a shared name such as `github.io` on its own: that is every website kept there.
- **Sign in to the office as the owner only on your own page**, `app.churchandtrellis.com/office.html` – never on a church's
  website, also when you are helping them. The church signs in there with its own Google account.
- **When a church leaves, or moves to the shared address, take its address out again** in both places.

## Confirm each church

A church that registers is not counted until you have confirmed it, one click for each church:
1. Open your page (`office.html`) and sign in. **Churches to confirm** is near the top when there is one; it shows who registered it
   (the Google address), when, and the contact address.
2. **Only confirm a church you set up yourself, or whose address you have checked with the church** (phone them). Then press
   **Confirm this church**. Its figures appear after the robot's next run (each night, or run it by hand as in step 10).
3. A registration you don't know, or a church that asks to be taken out: its **⋯** menu → **Remove this registration** (it asks
   twice). It removes the registration and everything else kept for it: its counts, its prayer card and what you decided about it,
   and any free year.
4. **Find a church by its id** shows one church. A confirmed church is there under **Not confirmed any more**: press that first if
   you want to remove it. Its row on your page goes at the robot's next run.

Always use these buttons. Don't type the tick into the Firebase console.

---

**What happens next (Claude's side):** your page with the real figures is built (`office.html`), and an Administrator can
register a church under **Subscription → Register your church** (its counts wait until you have confirmed it). Still to come: the robot checking a church's own public card in place of your click, and licences and payments, if they are wanted.

**If you stop using it:** deleting the office project in Firebase removes everything in it. Churches keep working – nothing about
their people was ever there, except a photo on a prayer card, when the church had ticked that everyone in it agreed.
