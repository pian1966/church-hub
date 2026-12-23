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
  except you; payments are the robot's alone.
- `js/office-config.js` – the office's public settings (like a street address: not secret).
- `robot/office.js` – the office robot. Once a day GitHub runs it; it turns what each church sends into your dashboard's rows.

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
   **The rules gained the prayer circle on 21 and 22 December 2026, so they must be published again.**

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
2. After a minute it should be green, and its log says something like *Churches in the office: 0*. That is right: no church
   sends its counts yet (that comes with "Register your church", task 062). The log also has a line that starts
   *Prayer circle:* – counts only, never a church's name or a prayer point.

---

**What happens next (Claude's side):** task 062 lets a church register itself and send its counts; task 064 puts your Google
sign-in and the real figures on `office.html` in place of the sample data; licences and payments follow (061, 063, 067).

**If you stop using it:** deleting the office project in Firebase removes everything in it. Churches keep working – nothing about
their people was ever there, except a photo on a prayer card, when the church had ticked that everyone in it agreed.
