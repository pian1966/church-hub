# The Church & Trellis manual

Two online manuals with pictures, shown at `/manual/` (the app's website, `manual/index.html`):

- **Volunteer manual** – `docs/manual/volunteer/`
- **Roster coordinator manual** – `docs/manual/coordinator/` (includes the part for department leaders)

Nothing is built or copied. `manual/index.html` reads `manual.json` and the Markdown pages from the website, the same way Help reads `docs/help/`,
so a page is live as soon as it is merged.

## Keeping it true (the rule is in `CLAUDE.md`, "The manual")

Change a screen, a button, tab or menu name, or a step a page describes → in the same pull request, update the page and take its pictures again,
or write `no manual change` on the pull request's `Manual:` line.

| Command | What it does |
|---|---|
| `node tools/manual-shots.js` | Takes every picture again from the **demo church** (390px wide, made-up people) into `docs/manual/img/` |
| `node tools/manual-shots.js --verify` | Follows every tap and checks the words, saves nothing (the browser test runs this) |
| `node tools/manual-shots.js --only home-volunteer` | One picture |
| `node tests/manual.test.js` | The quick check ("manual:check", no browser, also in GitHub's checks): pictures exist, every **bold** name is in the app's words, every page has its version line, links work |
| `PARTS=manual node tests/app.test.js` | The same on real screens: every tap, every **bold** name on a screen, and the manual page itself at phone width |

The robot needs Playwright, like the browser test: `npm i --no-save playwright && npx playwright install chromium` (or `CHROME=/path/to/chrome`).

## Writing a page

1. Add `docs/manual/<manual>/<name>.md` and list it in `docs/manual/manual.json` (the order there is the order of "Next page").
2. First line `# Title`. Short sentences, one job per page, the exact taps, for people who are not technical.
3. A button, tab or menu is written in **bold**, exactly as it is on the screen (`**Sign in with Google**`; a path as `**Me → Serving**`). Ordinary emphasis is *italic*. Notes start with `> `.
4. A picture is `![What it shows.](img/name.png)`. Add it to `docs/manual/shots.json` (below), then run the robot.
5. End the page with `Checked against version 0.160.7.` (the version of the app you checked it against).
6. **Describe only what is built.** A planned feature is not described, not even as "coming".

## Adding a picture (`shots.json`)

```json
{ "id": "home-volunteer", "file": "home-volunteer.png", "who": "volunteer", "route": "home",
  "steps": [ { "click": { "text": "Sign in with my number" } } ],
  "ring": { "text": "Me", "exact": true },
  "mustShow": ["Good morning"] }
```

- `who`: `volunteer`, `coordinator`, `leader` or `admin` (made-up people signed in to the demo church; `people` at the top of the file), or `signed-out` (the real sign-in screen; add `"user": "x@example.com"` to see **No access yet**).
- `today`: the one day the robot always works on (a Sunday: 20 Dec 2026). It sets the browser's clock to it on every page it opens, because the demo church's dates are made from today's date and some screens change with the weekday (the volunteer's **Coming up** heading shows only on the Sunday of their one turn). Without it the picture check failed on every day but a Sunday. `node tests/manual.test.js` checks that it is a real Sunday.
- `leads`: a department id (for example `"tech"`) that the signed-in person leads and rosters themselves. The demo church has no department leader and its data is shared with the browser tests, so the robot adds this for that one page only (nothing on disk changes).
- `route`: where to go after signing in (`rosters`, `serve`, `me/serve`…).
- `steps`: taps in order: `click` (by `text`, or `css`), `fill` with a `value`, `goto`, `wait`.
- `ring`: the button the page is talking about, by `text` (add `"exact": true` for a short word) or `css`.
- `mustShow`: words the screen must show, so a picture that no longer shows what the page says fails.
- `sourceOnly`: a name that cannot be reached on a screen in the demo (it needs a real sign-in code, say) may be listed here with the reason; it is then checked only against the app's words.

Pictures show demo data only. Never put a real name, number or key in a page or a picture: the repository is public.
