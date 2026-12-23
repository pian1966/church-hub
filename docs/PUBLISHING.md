# Publishing the website

How a change gets from GitHub to everyone's phone, and what to click when something needs undoing. For the owner, in plain English.

## How it works now
When you merge a pull request, GitHub publishes the website by itself. It takes a minute or two. You can watch it under
**Actions → Publish the app**: https://github.com/pian1966/church-hub/actions/workflows/publish.yml

Each time, GitHub:
1. copies the files,
2. writes What’s new on Home from the small files in `news/` (those of the last 15 days),
3. gives the site its **version number, date and time** – always a higher number than the one phones already have,
4. marks every file that changed, so that phones download only those,
5. checks its own work, and only then puts it on the website.

If anything is wrong, nothing is published: the run is red, and the website stays exactly as it was.

- **The version number.** `0.163.4` means: weekly release 163, and the fourth time after it that something changed on the website.
  The first two numbers change once a week; the last one counts up by itself.
- **Nothing to update.** If a merge changed only documents, they are published but the version stays the same, so nobody is asked to
  update for nothing. The run then says "Nothing to update: still version …".
- **Where to see it.** Open the app → **About**. It shows the version, the date and time, and after the version a short code in
  brackets: the exact change on GitHub it was made from. The run's own page says the same: "Published version … (commit …)".
- **Several merges close together** are published one after the other. If three are waiting, GitHub may skip the middle one (grey,
  "cancelled"). Nothing is lost: the last one holds them all.

## The changeover – once, before merging the pull request that brought this
1. Open https://github.com/pian1966/church-hub/settings/pages (**Settings → Pages**).
2. Under **Build and deployment**, click the box under **Source** and choose **GitHub Actions**. It is saved at once.
   Don't click any of the suggested cards that appear.
3. Check that **Custom domain** still shows `app.churchandtrellis.com` and that **Enforce HTTPS** is still ticked.
4. Merge the pull request.
5. Open **Actions → Publish the app** and wait for the green tick (a minute or two).
6. Open the app → **About**: it shows the new version, with today's date and time.

Nobody notices the change of setting itself: the website stays as it is until step 4. If step 5 turns red, the website is still the old one and nothing
is broken: the red line says what to do, or use "The old way" below.

## Going back to an earlier version
When a change turns out to be bad:
1. Open **Actions → Publish the app**. Click the last run that was good – each run has the name of the merge it published.
2. At the top right, click **Re-run all jobs** → **Re-run jobs**. In about two minutes the good version is back, with a **higher** number, so that
   every phone is offered it.
3. Then open the bad pull request, press **Revert** at the bottom, and merge the pull request that makes.
   **Do this before you merge anything else:** the next merge publishes everything on main, and the bad change is still in there until it is reverted.

GitHub lets you re-run a run for 30 days. For anything older, use Revert only: that publishes too.

## Publishing again by hand
**Actions → Publish the app → Run workflow → Run workflow** (leave the branch on `main`). It is never needed normally, and does no harm.

## The old way (if publishing itself is broken)
**Settings → Pages → Source → Deploy from a branch**, branch **main**, folder **/ (root)** → **Save**. After a few minutes the website is made
straight from the files on GitHub again. The app works the same; it only uses a little more data. Some things to know:
- About then shows the release number with a 0 at the end (such as `0.163.0`), which can be lower than what phones had. They still get
  the newest files when they open the app, but no "Version … is ready" notice until the next weekly release.
- A copy made this way has no fingerprints, so an old file can linger for up to 10 minutes.
- **What's new** on Home is empty, because only publishing the new way writes it.
- **Publish the app** turns red after each merge while the setting is like this. That is only a reminder.

To go back to the new way, choose **GitHub Actions** again and run it by hand. The numbers then count on from the one the old way
showed, so phones that had a higher one get no "Version … is ready" notice until the number passes theirs.

## If a run is red
| What the red line says | What to do |
| --- | --- |
| Open Settings → Pages → Source, choose GitHub Actions, then press Re-run all jobs. | Exactly that: the website is not set to publish this way. |
| The live site can’t be read … | GitHub couldn't open the website to see which version it has. Wait a few minutes, then **Re-run all jobs**. |
| GitHub did not say how the website is published. | GitHub is having a bad moment. Wait a few minutes, then **Re-run all jobs**. |
| GitHub took the files, but … still shows version … | Usually only slow. Open the app → About in a few minutes; if it shows the new version, all is well. |
| The site is not right, so it is not published: … | Something was lost in a merge. The website is still the old one. Send Claude the whole line. |

## A church's own copy
A church that has its own copy on GitHub publishes in the same way, from its own address: the setup tool (`site/setup.html`) says what
to click. The last number is counted per website, so a church's copy may show another last number than ours for the same files; the code in
brackets on About says which files they are.

## For developers
The tool is `tools/publish-site.js` (Node, no packages; it also writes `js/news.js`), the workflow `.github/workflows/publish.yml`, the test `node tests/versions.test.js`. To make the site on
your own computer: `node tools/publish-site.js _site --live https://app.churchandtrellis.com --commit $(git rev-parse HEAD)`. The rules
for pull requests are in `CLAUDE.md`, "Version and fingerprints".
