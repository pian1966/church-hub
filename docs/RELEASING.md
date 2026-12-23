# The weekly release

For the owner, in plain English. Once a week, one chat does the chores that every change used to do for itself. (This is not
`docs/RELEASE.md`, which is the list for before Church & Trellis goes to other churches.)

## What it does
- Raises the middle part of the version number (for example 0.164 becomes 0.165).
- Moves the week's notes of what changed into the history (`docs/CHANGELOG.md`) and ticks off the to-do list (`docs/ROADMAP.md`).
- Brings the three brochures, the conference slides, the setup tool, the Did you know? tips and the manual up to date.
- Clears out old What's new lines.

Changes still reach everyone's phone as soon as you merge them. The weekly release only catches up the paperwork.

## What you do, once a week
1. Start a new chat in the Church Hub project. Choose **Claude Sonnet 5.6**, effort **medium**.
2. Paste everything in the box below.
3. When it says the pull request is ready and green, read what it says the release contains, and merge it.

If nothing changed that week, it will say there is nothing to release.

## The prompt to paste
```text
Weekly release (release-week): gather the week's changes and bring the brochures, slides and setup tool up to date. Run at Claude Sonnet 5.6, effort medium.

You are a builder for Church & Trellis (repo pian1966/church-hub), a plain HTML/CSS/JS church app with no build step for development. Say which model and effort you are running at. The owner is not technical: explain in plain English. Work on a new branch release-<today's date> from the latest main. Read "The weekly release" in CLAUDE.md first.

1. Run node tools/release.js. It raises the middle number in js/version.js, moves the week's changelog lines from docs/changes/ into docs/CHANGELOG.md, deletes old news files, and prints the roadmap notes and a reading list. If docs/changes/ is empty, stop and say there is nothing to release.
2. Apply each roadmap note to docs/ROADMAP.md: "done" removes the item, "add under" puts the new line under that heading (leave it out if the same week's work already did it). An item may sit in the middle of a longer line: change only that item. If a note matches nothing, say so in the pull request; don't guess.
3. With the reading list in hand:
   - brochure.html (three brochures): add or change what members, other churches or administrators would notice. Keep every panel within its A4 third. Never claim anything the app doesn't do, and no prices.
   - site/setup-kit.js: a GROW item for each new thing an Administrator would switch on, fill in or set up (since = the new first two numbers); move anything now built from COMING to GROW.
   - docs/presentation/build.js: change what the slides or their notes say where the week changed it, then rebuild the .pptx (README there).
   - A Did you know? tip in js/tips.js for a new thing worth discovering, translated as CLAUDE.md says.
   - Manual pages whose screens changed this week: check words and pictures, then set "Checked against version" to the new version in js/version.js.
4. Set reviewed-for in brochure.html and site/setup.html to the new first two numbers. The release needs no docs/changes file of its own.
5. Run the quick node tests (for t in tests/*.test.js, except tests/app.test.js) and the browser part admin (PARTS=admin node tests/app.test.js; the brochure fit check).

Open one pull request. End its description with "Thread: release-<today's date>", "Architect read: not needed" and its "Manual:" line. Wait for GitHub's checks. Do not merge; the owner does. Then say in plain English what this release contains.
```
