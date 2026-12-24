# Publishing the database rules automatically

The security rules (`firestore.rules`) decide who can see what in Church & Trellis. Until now, whenever they changed, someone had to
copy them into the Firebase console by hand (FIREBASE-SETUP.md step 7).

After this one-time setup, GitHub does it for you: when a pull request that changes the rules is merged into `main`, GitHub
tests the rules against Google's own Firestore emulator and, **only if every test passes**, publishes them to Firebase.
You can see each run under **Actions → Publish database rules**.

It needs a "service account": a sign-in for GitHub that may **only publish security rules** – it cannot read or change any
church information. Its key is kept as a GitHub secret, never in the repository (which is public).

Allow about 10 minutes. Use the Google account that owns the Firebase project.

## Step 1 – Create the service account
1. Open **https://console.cloud.google.com/iam-admin/serviceaccounts?project=church-hub-7ec02**, signed in with the Google
   account that owns the Firebase project. The top should show **Church & Trellis CCH**. Leave the existing
   *firebase-adminsdk* account alone – it can do everything, so it must never be given to GitHub.
2. Click **+ Create service account**.
3. Name: `GitHub rules publisher`. Click **Create and continue**.
4. Under **Grant this service account access to project**, add these three roles. Click in the role box and type each
   name in its **Search** field – don't pick from the "Currently used" list:
   - **Firebase Rules Admin** – publishes the rules
   - **Service Account User**
   - **Service Usage Consumer** – lets it check that the database is switched on before publishing
5. Click **Continue**, then **Done**. Don't give it any other roles.

## Step 2 – Make a key
1. In the list, click the new **GitHub rules publisher** account.
2. Open the **Keys** tab → **Add key** → **Create new key** → **JSON** → **Create**.
3. A small file (ending in `.json`) downloads straight away – check the browser's downloads (Ctrl+J) if you don't see it.
   It can't be downloaded again later: if it's lost, delete that key and make a new one. (The long number shown in the
   Keys list is only the key's ID, not the key.) Treat it like a password: don't email it, don't put it in a chat or on GitHub
   as a file.

## Step 3 – Give the key to GitHub
1. Open **https://github.com/pian1966/church-hub/settings/secrets/actions** → **New repository secret**.
2. Name: `FIREBASE_RULES_KEY`
3. Secret: open the downloaded `.json` file in a text editor (Notepad, TextEdit), select everything, copy, and paste it here.
4. Click **Add secret**.
5. Delete the downloaded file from your computer (and empty the Recycle Bin / Trash).

## Step 4 – Try it
1. Open **https://github.com/pian1966/church-hub/actions/workflows/publish-rules.yml** → **Run workflow** → **Run workflow**.
2. After two or three minutes it should show a green tick and the note **Rules published**.
3. In Firebase → **Firestore** → **Rules**, the latest version now says it was published a moment ago.

From now on you don't need to re-publish the rules after a merge. (Copying them by hand, step 7, still works if ever needed.)

After each publish the robot also reads back the **true compiled size** of the rules now live and shows it as a note,
**Compiled size** (two figures, the ruleset's id and the time; Firebase refuses rules of 256,000 bytes or more); **Actions → Rules size → Run workflow** reads it at any time.
It only reads, with a read-only permission, and changes nothing; if it can't read the size it shows a yellow warning and the publish still counts as done.

**For whoever changes the rules: the size test counts from that figure.** `TRUE_AT` in `tools/rules-size.mjs` holds two numbers from the
last **Publish database rules** run on `main`: the tokens and the V1 bytes in its **Compiled size** note. `tests/access.test.js` starts from
those bytes, adds 6.0 for each token more than that (or takes 4.7 off for each token fewer), and keeps the result at or under 247,000.
**Every pull request that changes `firestore.rules` sets `TRUE_AT` from the last such run on `main`** – the rules as they are before its own
change, never the Rules lab's reading of its own. The Rules lab below stays the judge: it reads the true size of the pull request's own rules.

## If something goes wrong
| What you see in the run | What to do |
| --- | --- |
| Yellow warning "Rules not published" | The secret is missing or misnamed – it must be exactly `FIREBASE_RULES_KEY` (step 3). |
| "Test the rules" failed (red) | A rules test failed, so nothing was published – that is the safety net working. Ask Claude to look at the log. |
| "Publish the rules" failed with "Permission denied" mentioning `serviceusage` | The role **Service Usage Consumer** is missing: IAM page → pencil next to github-rules-publisher → add it → re-run the failed job (wait a minute if it fails again). |
| Other "permission denied" while publishing | Check the three roles in step 1, and that the project at the top was **church-hub-7ec02** ("Church & Trellis CCH"). |
| The project isn't in Google Cloud's project list | You're signed in with a different Google account: use the one that owns the Firebase project (Firebase → ⚙️ → Project settings → Service accounts → "Manage service account permissions" opens the right place). |
| "This workflow does not exist" on GitHub | The workflow isn't in `main` yet – merge its pull request first. |
| "Key creation is not allowed" in step 2 | An organisation policy blocks keys; publish by hand (FIREBASE-SETUP.md step 7) and ask Claude about "Workload Identity Federation" instead. |

## The rules lab

Firebase has limits that the test on GitHub's emulator cannot show – above all the **compiled size** (it refuses rules of 256,000 bytes or
more) – and it can refuse a release for other reasons too. To find out *before* a change is merged, there is a second, separate Firebase
project, **church-trellis-rules-lab**. It holds **no church information at all**, only whatever rules were last published to it, and it can
be deleted at any time (a new one can be made later; nothing else depends on it).

- **What happens.** When a pull request changes `firestore.rules` (or `firebase.json`), GitHub tests the rules on the emulator and then
  publishes them to the lab, for real, as the check called **Rules lab** (Actions → Rules lab). Pull requests that change nothing about the
  rules skip it, and GitHub shows that as passed. The lab is never used for a merge to `main`: that is the church's own publish, above.
- **When it works** the run's summary page shows the **true compiled size** of the rules now live in the lab, beside our stop sign of
  247,000 (the test's guard, `tests/access.test.js`) and Firebase's 256,000, with the room left under each.
- **When Firebase refuses** the check fails (red) and shows Firebase's own status and message under **Firebase refused the rules**. That is
  the lab doing its job: the same rules would be refused in the church's project, so the pull request is not merged until it is fixed.
- **No key yet** (or a pull request from a fork, where GitHub gives no secrets): the check says "Rules lab not used" and passes. The rules
  were tested on the emulator but Firebase's own limits were not checked.
- **One at a time.** Publishes to the lab queue behind each other. If three arrive together, GitHub drops the middle one: open its **Checks**
  tab and **Re-run**.
- **The key** is the secret `FIREBASE_LAB_KEY`, made exactly as steps 1–3 above but in the **lab** project (the Google Cloud project at the
  top must read *church-trellis-rules-lab*; service account `rules-lab-publisher`, the same three roles, nothing more). It must never be the
  church's key, and the workflow names the lab project in its own text: it cannot reach the church's project (`tests/rules-true-size.test.js`
  checks that).
- **To make it block a merge**, the owner adds **Rules lab** to the required checks of the **Protect main** ruleset (GitHub → Settings →
  Rules → Rulesets → Protect main → *Require status checks to pass* → **Add checks** → type *Rules lab*). Until then it only warns.
- **By hand:** Actions → Rules lab → Run workflow, choosing a branch, publishes that branch's rules to the lab.

## Taking it away
Delete the secret on GitHub, and delete the service account (or just its key) in Google Cloud. Nothing else changes.
