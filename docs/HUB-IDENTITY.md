# Church & Trellis's own Google identity – step by step (for the owner)

One day a church will set itself up by pressing **Sign in with Google** and **Allow**. Google insists that this "Allow" window belongs
to somebody. This guide gives it an owner: Church & Trellis itself, not you personally. It takes about 20 minutes, once.
You don't need to be technical: follow each step and click exactly what it says.
Google sometimes moves buttons around; if something isn't where this guide says, look for the same words nearby.

It costs nothing. **Never add a bank card and never switch on billing**, even if Google offers a free trial.
The new project made here holds only the "Allow" window. It never holds anything about a church or its people.

**Before you start**
- Use a computer, not a phone.
- Sign in to Google with **Church & Trellis's own account** – the one that owns the office project (`docs/OFFICE-SETUP.md`). Not your
  personal Gmail and not Christ Church Howick's. Open **https://console.cloud.google.com** and check the round picture at the top right.
- Google asks for **2-Step Verification** on that account. If it isn't on yet: **https://myaccount.google.com/security → 2-Step Verification**.
- On that same page, check that the account has a **recovery phone**, and as **recovery email** the address of a second person you trust.
- Have the email addresses of your **two trial accounts** at hand: one Google account that has **never** used Google Cloud (make a new
  one if you need to), and one that **has**. Neither may be a church's real account.

---

## Step 1 – Make the project
1. Open **https://console.cloud.google.com/projectcreate**.
2. If Google asks you to agree to its terms, agree. Leave any offer of a free trial alone.
3. **Project name**: type `church-trellis-setup`. Underneath, Google shows the **Project ID**; it should say the same. If Google added
   numbers, that is fine: write the ID down.
4. Leave everything else as it is and click **Create**.
5. When it is ready, choose **church-trellis-setup** in the project box at the top left. **Check that box before every step below.**
   ⚠️ It must never say *church-trellis-office* or *Church & Trellis CCH* while you follow this guide.

## Step 2 – The "Allow" window
1. Open **https://console.cloud.google.com/auth/overview?project=church-trellis-setup** (the menu calls it **Google Auth Platform**).
2. Click **Get started**.
3. **App information**: App name `Church & Trellis`. User support email: choose Church & Trellis's address. Click **Next**.
4. **Audience**: choose **External**. (Not *Internal*, and not *Personal mode*, which can't be changed later.) Click **Next**.
5. **Contact information**: type Church & Trellis's address. Click **Next**.
6. Tick that you agree to Google's user data policy → **Continue** → **Create**.
7. On the left, open **Audience**. It must say **Testing**. Leave it so: **don't** click *Publish app*.
8. On the same page, under **Test users**, click **Add users**, type the addresses of your two trial accounts, and click **Save**.
   Only these accounts can use the window for now.
9. On the left, open **Data access** → **Add or remove scopes**. In the box **Manually add scopes** at the bottom, paste this one line:
   ```
   https://www.googleapis.com/auth/cloud-platform
   ```
   Click **Add to table** → **Update** → **Save**. Add nothing else.

## Step 3 – Switch on the services the setup uses
Google counts each request of the setup against this project, so its services must be on here as well. This is free.
1. Open this link (all of it is one address):
   https://console.cloud.google.com/flows/enableapi?apiid=cloudresourcemanager.googleapis.com,serviceusage.googleapis.com,firebase.googleapis.com,firestore.googleapis.com,firebaserules.googleapis.com,identitytoolkit.googleapis.com,apikeys.googleapis.com,recaptchaenterprise.googleapis.com,firebaseappcheck.googleapis.com,firebasevertexai.googleapis.com&project=church-trellis-setup
2. Check that it says **church-trellis-setup**, click **Next**, then **Enable**. It can take a minute.
3. If Google asks for a bank card, stop and tell Claude which service it was for.

If the link doesn't work, open **https://console.cloud.google.com/apis/library?project=church-trellis-setup**, and for each of these ten names:
search for it, open it, click **Enable**.
`cloudresourcemanager.googleapis.com`, `serviceusage.googleapis.com`, `firebase.googleapis.com`, `firestore.googleapis.com`,
`firebaserules.googleapis.com`, `identitytoolkit.googleapis.com`, `apikeys.googleapis.com`, `recaptchaenterprise.googleapis.com`,
`firebaseappcheck.googleapis.com`, `firebasevertexai.googleapis.com`

## Step 4 – Make the client id
1. Open **https://console.cloud.google.com/auth/clients?project=church-trellis-setup** → **Create client**.
2. **Application type**: **Web application**. Name: `Church & Trellis website`.
3. Under **Authorised JavaScript origins** click **Add URI** and type exactly this, with nothing after it:
   ```
   https://app.churchandtrellis.com
   ```
4. Leave **Authorised redirect URIs** empty. Click **Create**.
5. Google shows the **Client ID**: a long line that ends in `.apps.googleusercontent.com`. Copy it.
   Google may also show a **client secret**. You don't need it: don't copy it, don't download the file, just close the window.

## Step 5 – Give Claude the client id
Paste the **client id** into the chat. It goes into `docs/architecture/SPIKE-RESULTS.md`, under "Client id".

**The client id is not a secret.** It is like the name on a door: every visitor's browser will see it, and it works only from
`https://app.churchandtrellis.com`. (A client *secret* is a different thing; never paste one anywhere.)

It can take from five minutes to a few hours before Google accepts a new client id.

---

## Then: the trial (about 15 minutes, twice)
The trial page tries every automatic setup step on a throw-away project, which it makes and deletes itself.
1. In a **private window** of the browser, open **https://app.churchandtrellis.com/tools/trial/**.
2. Fill in the boxes: the client id, the address of your trial account that has **never** used Google Cloud, what kind of account it is,
   and a made-up church name.
3. Press **Start** and choose that trial account. Google says it hasn't verified this app: that is right while the window is in Testing.
   Click **Continue**, then **Allow** (or **Continue** again).
4. Press **Run all**. If a step shows **Open Google's page**, open it, do what the line says, come back and press **Run what's left**.
5. When Google's own sign-in button appears, press it and choose the same trial account.
6. Press **Copy results** and paste them to Claude. They hold no password, no address and nothing that opens anything.
7. Press **Delete the trial project**. Do this **before** you close the page.
8. Close the private window. Do it all again in a new one with your trial account that **has** used Google Cloud before.

Six test emails (a seventh if you fill in a mailbox) go to the trial account's own address. That is part of the trial.

## If something goes wrong
| You see | Do this |
| --- | --- |
| "Access blocked" or "has not completed the Google verification process" | The account isn't on the list of test users: step 2, point 8. |
| "Error 400: origin_mismatch" or "invalid_client" | Step 4, point 3: the address must be exactly `https://app.churchandtrellis.com`. If it is right, wait an hour and try again. |
| Google's window doesn't open | Allow pop-ups for the page and press **Start** again. |
| "One of Google's services is not switched on in church-trellis-setup" | Do step 3 again, wait two minutes, press **Run what's left**. |
| "Google's permission has run out" | It lasts about an hour. Press **Start**, then **Run what's left**. |
| The page was closed before the project was deleted | Signed in with the **trial** account, open **https://console.cloud.google.com/cloud-resource-manager**, tick the project whose name starts with `ct-trial-` (and nothing else) → **Delete**. |

## Later, not now
When the setup helper works, Google must approve the "Allow" window before more than 100 accounts may use it. That needs proof that the
website is ours, a privacy policy page and a short video, and can take weeks to months (`docs/architecture/RISKS.md`, R1). Claude will write
those steps when the time comes.
