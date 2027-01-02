# The shared design: how every screen looks and works

**31 Dec 2026 (step polish-2, Claude Fable 5.2, effort high). The owner chose on 31 Dec 2026:** at most four short tabs, the rest
inside a tab or behind ☰; Settings on a phone as a list of sections with coloured icons; a person's own picture or initials at
the top right opens Me. **Built so far: all of it** (finished 1 Jan 2027, step polish-5). Every screen in the menu follows this page, and the
list of exceptions is empty. What each step did is in the project document `claude/polish-build-prompts.md`.
Read all of this before you build or change a screen. `CLAUDE.md` "Screen layout" still holds; where this page says more, this page wins.
The older brief is `docs/architecture/COHESION-PLAN.md`.

The app is warm and has its own character. That stays. What this page adds is **order and sameness**: every screen puts the same
things in the same place, shows what is used most, and keeps the rest one step down.

## The nine rules (the check measures them, see "The check")

1. What needs the person comes first. News, tips and pictures come after.
2. **One main button** on a screen, always first in the heading.
3. At most **two buttons and a ☰** in a heading.
4. At most **four tabs, on one row**, in all five languages.
5. Common jobs within 2 taps of the bottom bar. Occasional ones under ☰. Once-only ones in Settings or Set up.
6. One line of explanation at most. The rest goes behind the "i" or in Help.
7. Long lists show about 30, then **Show more**.
8. Nothing floats over a button.
9. Empty and "all clear" cards hide themselves.

## Where shared styles live

**`css/design.css`** is the one place for everything on this page. It loads straight after `css/hub.css` and before every other
style file. `css/hub.css` keeps the frame of the app (menu, top bar, bottom bar) and the older styles of single parts;
a part's own file (`css/petty.css` …) holds only what no other part has.

How it moved there, and how the rest moves when its screen is next changed:
- The shared steps (2a to 2c) each move **their** part (buttons; tabs and headings; lists, cards and tags) out of
  `css/hub.css` and `css/polish.css` into `css/design.css`, unchanged in look except where this page says so.
- A screen's own step deletes that screen's own copies and overrides.
- Nothing else moves. No step rewrites `css/hub.css` as a whole.
- Two lists that may only get shorter keep it honest: the screens that still break a rule (`tests/fixtures/design-exceptions.json`),
  and how many loose colours, text sizes and corners each style file still has (`tests/fixtures/design-budget.json`).

## Measures

Use the names, never a new number. Drawings (page pictures, season pictures, the corkboard, service colours, initials) keep
their own colours and are not counted.

| What | Names | Values |
|---|---|---|
| Corners | `--r-sm` `--r-md` `--r-lg` `--r-full` | 8 px (tags, small things) · 12 px (buttons, boxes, rows) · 16 px (cards, windows, the heading strip) · round (chips, initials) |
| Text | `--t-xs` `--t-sm` `--t-md` `--t-body` `--t-lg` `--t-xl` `--t-title` | 12 (tags, small capitals) · 13 (hints, second lines) · 14 (buttons, tabs) · 15 (reading) · 18 (a card's title) · 22 (a window's or section's title) · 24 on a phone, 28 on a computer (the page's title) |
| Weights | – | 400 reading · 600 names, buttons, tabs · 700 titles |
| Space | `--s1` … `--s6` | 4 · 8 · 12 · 16 · 24 · 32 px |
| Touch | – | 44 px high for anything tapped; 40 px in a tight row; never under 36 px |
| Shadows | `--shadow` `--shadow-pop` | cards · menus and windows |

Colours, all with a light and a dark value (`css/hub.css` `:root` has most):

| For | Names |
|---|---|
| Page and cards | `--bg` `--surface` `--surface-2` |
| Writing | `--ink` `--muted` |
| Lines | `--line` `--line-2` `--line-strong` |
| The church's colour (set by `applyTheme` in `js/app.js`) | `--accent` `--accent-ink` `--accent-soft` `--accent-on`, and new: `--main` `--main-on` (the solid button) |
| Good, careful, wrong, for your information | `--ok` `--ok-soft` · `--warn` `--warn-soft` · `--bad` `--bad-soft` · `--info` `--info-soft` |
| Something to fix (the opposite of the church's colour) | `--alert` `--alert-soft` `--alert-ink` |
| The menu | `--side` `--side-2` `--side-ink` `--side-muted` |

Drawings and printing apart, the style files still hold loose colours, text sizes and corners of their own; how many is in
`tests/fixtures/design-budget.json`, and it may only go down.

## Buttons

| Kind | Looks like | Use it for | Class | Replaces |
|---|---|---|---|---|
| **Main** | Solid, in the church's colour | The one thing this screen is for. One per screen, one per window | `btn main` | the pale `btn primary` in a heading, `btn save` and `btn primary` at the foot of a window |
| **Card button** | Pale shade of the church's colour | The one thing a card asks for ("I'll be there"). One per card | `btn soft` | `btn primary` inside a card |
| **Ordinary** | White with a thin edge | Everything else that is offered openly | `btn` | – |
| **Quiet** | Words only | Cancel, Show more, Back | `btn quiet` | `link` used as a button, `btn ghost` outside a menu |
| **Yes** | Solid green | The yes of a yes-or-no answer (Approve, Yes) beside an ordinary no | `btn ok` | – |
| **Dangerous** | Red writing; solid red only for the last tap | Deleting and what can't be undone. Behind ☰ or ⋯, never open on every row | `btn danger` | – |
| **Icon only** | A square with an icon and a tooltip | A row's actions (up to three), ☰ | `icon-btn`, made by `Hub.menu` | – |

- **Order in a heading:** main button, then at most one ordinary button, then ☰ (`Hub.menu(T('More'), […])`) last. On a phone
  they sit in the heading strip under the title. `css/design.css` puts them in this order whatever order the screen wrote them in; write
  them in the same order all the same, so that the keyboard goes the way the eye does.
- **Colour of the main button** (`--main`, `--main-on`; worked out in one pure function with a test for every colour): the
  church's colour with white writing. Where white would be hard to read (orange, gold) the button is a little deeper. A very
  light colour keeps its colour and gets dark writing. In the dark the button is a light shade with dark writing. Writing on
  the button is always at least 4.5 to 1.
- **While the app moves over:** every screen looks right; only some names in the code are still the old ones. `btn primary` directly in a
  heading's `.btns`, and `btn primary` or `btn save` in `.dlg-foot`, are drawn solid; anywhere else they are pale. What is left is mostly in
  `js/app.js`, `js/mod-petty.js` and `js/people/`. New code writes `btn main` and `btn soft`; rename the old ones when you change their file.
- Never two solid buttons side by side, except Yes beside nothing else solid.

## The page heading

`page-head` (made slim on phones by `js/banners.js`):

- **A phone:** the strip with the picture, the title and the "i" (the one-line introduction opens under it). If the page has
  buttons they sit under the title inside the strip. The title and its "i" keep to three quarters of the strip; a longer title
  is written a size smaller (22 px), or wraps if that is not enough, and where they reach the picture it fades out beside them. No buttons: 54 px. With buttons: about 100 px. Never taller than 160 px.
- **A computer:** title, one-line introduction, the buttons under it, the picture on the right.
- Tabs come **under** the heading, never inside it.
- **A way back** comes above it: `Hub.back('#/…', T('People'))`, an arrow and the name of the page it goes to, 36 px high. It is the same on every
  page that is opened from a tab, a card or ☰. Never a "Back" button among the heading's buttons, never under the title.
  A second link beside it (Service dates, for those who set them) stands at the right, in a `crumb-bar`.
- **A person's page:** the photo or initials (48 px), the name and the tags in the strip; then **Edit details** (main),
  **Message**, and ☰ with everything else (name badge, invitation, groups, photo, version history, export, a death …).
  About 155 px instead of 380 to 520.
- Settings are not actions: a switch goes inside ☰ (`menu-sw`) or in Settings, not among the buttons.

## Tabs

One look, one row: the pale track with a white pill (`nav.seg`, links with an address each).

- **Aim for three, never more than four.** Short names: one word where the language allows.
- On a phone the tabs share the width and have no icons.
- **The fallback for long languages:** if the names can't fit, the row slides sideways, its end fades to show there is more,
  and the tab that is open is brought into view (`rows` in `js/polish.js`, for every `.seg`; a screen does nothing for it). It never wraps onto a second row.
- Between the tabs and what follows: `--s4`. A number on a tab (`badge`) keeps `--s1` away from the name.
- What is not a tab:
  - **A filter** (Everyone, Church Partners, Attenders …) is one box that opens a list (`<select>`), beside the sort box.
  - **A view of the same thing** (Wallchart, Calendar, List) is a small `seg` of buttons inside the page. At most three.
  - **Something to do** (Write) is a button.
  - **Set-up and once-only pages** go under ☰.
- **Where the extra ones go** (the owner's choice): into the tab they belong to, or behind ☰. Never a "More" tab.
- The tabs of every screen that used to have more than four are in "The tabs, screen by screen" at the end.

## Lists, rows, cards, tags and chips

- **A card** (`panel`): white, `--r-lg`, 16 px inside on a phone. A title (`--t-lg`), one line of explanation at most, and at
  most one card button. Cards that ask the person for something come before cards that tell.
- **A list** (`list` of `item`): one row is a picture, initials or icon; a name (600); one line under it (`--t-sm`, grey);
  and at the right a tag or an arrow. 60 px high. The whole row is tapped.
  A row that is tapped keeps its name and its line to one line each, cut with "…" (the page behind it has the rest), so put what matters
  first. A row that is only read (what a consent means, a request to answer) keeps all its words. What stands at the right takes at
  most 44% of the row. A row's own actions: up to three icon buttons
  (`Hub.menu('⋯', …, 'row-menu', label)`), four or more behind ⋯.
- **Tick boxes** appear only after **Choose several** in ☰. They are not on every row all the time.
- **A long list** shows 30, then **Show more** (`btn quiet`), as the Library does.
- **A tag** (`tag`) says what something is (Church Partner, Draft, No consent). It is small, has `--r-sm` corners and can't be
  tapped. Colour only where it warns or confirms: `tag ok`, `tag warn`, `tag bad`; otherwise grey.
- **A chip** can be tapped: a choice (`chip-pill`) or a person's name that opens their page (`name-chip`): round ends, a thin edge,
  40 px high. A place on the roster (`chip`) has a look of its own. (`Hub.nameChip` is something else: a button's name inside a sentence,
  in Help and What's new.)
- **A list of sections** (`list sections`; Settings on a phone, the owner's choice): under each group's small heading (`sec-gl`), rows (`item`) with
  a small coloured icon (`sec-ico`, 36 px, `--r-md`, the icon white on the colour in `--c`), a name, one line, and an arrow (`chev`). A tap opens the section, with
  **‹ Settings** above its title to go back. Search stays at the top. On a computer Settings keeps its list down the side.
  The colours are the nine theme colours of `THEMES` in `js/app.js`, in order; not new ones.
- **A page opened from inside a tab** gets a card row (`Hub.cardRow`), never a bare underlined link.
- **Numbers** (`stat`): a figure with a few words. At most four in a row of two on a phone.

## Empty and "all clear"

- A page with nothing yet shows **one** friendly block (`empty`): a few words and the main button. Never two. It never touches the card above or below it.
- A card with nothing to say is not drawn. "All clear" is said once, in one grey line, only where its absence would worry
  (To do on Home).
- No empty sections, no empty tabs, no filter that finds nothing by design.

## Forms

- One column on a phone. `field` with its label above the box; `field req` shades what must be filled in, with a solid edge on the left (no stars of any kind, never "(optional)"; a screen reader hears `aria-required`).
- A hint is one short line under the label. Anything longer goes behind an "i".
- A plain `<select>` everywhere (`findables()` turns it into a box you can type in). `class="findable"` for a list of names. One that stays plain
  (`data-plain`, a filter of a few words) gets the same arrow from `css/design.css`: in a rule of its own write `background-color`, never `background`.
- Dates through `js/datebox.js`.
- **Save** is the main button, last at the foot; **Cancel** is quiet, before it.
- A page that saves as you go has no Save button and says "Saved" in a small line.

## Choosing people

- **One person:** `<select class="findable">`, with the microphone and "Sounds like".
- **Several:** the find box with the chosen people under it as chips (`chip-pill`), each with a ✕.
- **A place on the roster:** Rosters' own picker. Other parts open it, they don't build another.

## Windows and confirmations

- A window is `Hub.modal(Hub.dialogHead(title, oneLine) + '<div class="dlg-body">…</div><div class="dlg-foot">…</div>')`.
  One main button, at the right of the foot, with Cancel before it.
- A window is for one job. A second window never opens on top of the first: the first is replaced.
- **Undo instead of asking**, wherever the change can be put back (`js/history.js`).
- **A second tap** (`Hub.confirmBtn`) for small things that can't be put back.
- **A window that says what will happen**, with a red last button, for what is big or can't be undone (a death, deleting a person).

## Messages after saving

- **Done:** a toast (`Hub.toast`), about three seconds, with the tick. A few words: "Saved", not a sentence.
- **Done, and can be put back:** the Undo bar.
- **Something the person must read or do:** a note on the page (`note info`, `note warn`, `note bad`), beside what it is about.
- **Something went wrong:** `Hub.toast(msg, true)`, in plain words, saying what to do next.
- Never a browser's own `alert`.

## Dark, the three looks, the church year

- Every colour comes from the names above, so dark needs no rules of its own. A rule that begins `html[data-mode=dark]` in a
  part's own file is a sign that a loose colour was used.
- The three looks (Soft watercolour, Warm line art, Plain) and the season pictures change only the heading strip. Buttons,
  tabs, cards and lists are the same in all of them.
- The main button on a season's strip keeps its own colours, with a thin light edge on the dark strips (Advent, Christmas, Good
  Friday); the check reads its contrast on every season.

## Reading, keyboard and screen readers

- Writing against its background: at least 4.5 to 1 (3 to 1 for a title of 24 px or more). The check reads it.
- Everything can be reached and worked with the keyboard, in the order it is seen. The ring round what has focus stays.
- An icon-only button has a name (`aria-label`) and a tooltip. Tabs say which one is open (`aria-current="page"`).
- Nothing is told by colour alone: a tag has words, a warning has an icon or words.
- Text can be made bigger in the phone's settings without anything being cut off: no fixed heights on boxes that hold words.
- Less motion when the device asks for it.

## The bottom bar and the top bar (phones)

- The bottom bar: Home, three places chosen by what the person does, and **All apps**. Names on one line; a long name is cut with "…".
- **Me** (the owner's choice): the person's own picture or initials (`Hub.avatar`, 40 px, with the name "Me") at the top right
  opens Me, for everyone. It takes the place of the second **All apps** button there. The bottom bar keeps its places,
  Me included for members. "View as" stays beside it for those who have it.

## The check

A browser test, `tests/app/design.js`, measures every screen against the rules in every pull request, so the app can't drift again.

- **What it visits:** the demo church with every part switched on, at 390 px, as an Administrator, a Pastor, a Roster
  coordinator and a volunteer in English, and as an Administrator and a volunteer in isiXhosa (the longest words). Every page
  in the menu, every tab (four levels deep), and the first page of each kind linked from a page (two levels, at most 14 kinds in a
  part): about 500 screens. Out of season, like the other tests, and always on the same day (the one in `docs/manual/shots.json`).
- **What it measures on each:**

  | Rule | Fails when |
  |---|---|
  | One main button (`main`) | more than one solid main button outside a window; or not exactly one at the foot of a window (one window is opened: People → Add person) |
  | The heading's buttons (`head`) | more than two buttons besides ☰, or ☰ not last, or the main button not first, as the eye reads them |
  | Tabs (`tabs`, `rows`, `slide`) | a tab row with more than four tabs; tabs on more than one row, in either language; a tab row that slides, in English |
  | The heading's height (`start`) | the content starts more than 220 px below the top of the page: under the heading, and under the tabs that follow it |
  | Nothing wider than the phone (`wide`) | anything sticks out past 390 px, in English or isiXhosa |
  | Nothing floats over a button (`over`) | something fixed covers the middle of a button in sight (not the bottom bar, the Undo bar or a short message). Home and Me are given 2.5 seconds to settle first |
  | Long lists (`long`) | more than 60 rows drawn in one list |
  | Empty (`empty`) | two "nothing here" blocks on one screen |
  | Touch (`touch`) | a button under 36 px high (not in a menu's list, and not a link inside a sentence) |
  | Reading (`contrast`) | the main button's writing under 4.5 to 1 against its fill |
- **It sees what it looks for:** each run also measures one made-up screen that breaks all twelve, and fails if one is missed.
- **Told, not failed** (printed with the run, for the owner's eye): the number of controls open at once and the page's
  length in phone screens. They are judged per screen in that screen's own step.
- **Exceptions:** none since 1 Jan 2027 (444 on 31 Dec 2026). `tests/fixtures/design-exceptions.json` is the list: one line for each screen and rule that is broken,
  `who|language|address|rule`, made by the test itself (`DESIGN_WRITE=1 PARTS=design node tests/app.test.js`). A screen that breaks a rule and is not on the list fails. A line
  whose screen now keeps the rule also fails, with "take this line off": so the list is always exactly today's.
- **Only shorter:** the quick `checks` job compares the list with main's: a pull request may take lines off, never add one
  (`tests/design-exceptions.test.js`, which passes when main's copy can't be read). The same test holds
  `tests/fixtures/design-budget.json`: for each style file, how many different loose colour codes, text sizes and corners it has
  outside the measures; no number may rise, and each is exactly what the file has (`DESIGN_WRITE=1 node tests/design-exceptions.test.js`
  lowers them). A new style file may have none. Not counted: what is only for paper (`@media print`), and the files named there as
  drawings: the corkboard and photo cards (`css/community.css`), the church year (`css/polish.css`), the certificate and letters (`css/templates.css`).
- **The same on every computer:** the app's own letters (Inter) come from `tests/fixtures/font`, the clock stands still and nothing
  moves. Without that, one computer finds a screen 1 px too tall that another does not.
  A few addresses hold a year or a record's number, so a change of that day, or of a record's number in the demo church, can rename a line:
  don't change either without need.
- **Where it runs:** list **G** of the eight browser lists in `.github/workflows/tests.yml`, the shortest since list H was also given
  the roster pages (31 Dec 2026). **Cost:** just under 2 minutes, there and on the
  builder's machine; list G now takes about 12 minutes.
- **When a builder adds a screen:** nothing to do; the test finds it through the menu and its links. A page that can only
  be reached by a button is added to the short list `EXTRA` at the top of the test.

## The tabs, screen by screen

The nine tab rows that had more than four tabs until 31 Dec 2026, and Rosters, whose four long names wrapped, as they are now.
A tab is there only for those who may open it. The new names are given in full. A fluent speaker should check them.

| Screen | Before | Now | Where the rest went |
|---|---|---|---|
| Me | 5: My details, Consent, Days away, Serving, Appearance | **My details** · **Serving** · **Consent** | Days away is inside Serving (it is there already). Appearance behind ☰ |
| Messages | 5: Inbox, Write, Sent, All messages, Message groups | **Inbox** · **Sent** · **All messages** (Administrators and Pastors) | **Write** is the main button. Message groups behind ☰ |
| Marketplace | 5: Everything, For sale, Wanted, Free, Waiting for approval | **Marketplace** · **My listings** · **Waiting for approval** (keepers, with its number) | For sale, Wanted and Free are a filter box |
| People | 7 filters | no tabs | One filter box (Everyone …) beside the sort box |
| Groups | 5: My groups, Care Groups, Midweek Groups, Staff Group, Leadership | **My groups** · **All groups** | On All groups, a box chooses the kind of group |
| Leave | 6: Dashboard, Approvals, Team balances, Who's away, Settings, Elvanto | **Dashboard** · **Approvals** · **Who's away** · **Team balances** | Settings and Elvanto behind ☰ |
| Petty cash | 5: Wallets, Waiting for approval, All spends, Month end, Reports | **Wallets** · **Waiting** (with its number) · **All spends** · **Month end** | Reports behind ☰ |
| Privacy | 5: Overview, Requests, Retention, Breaches, Audit log | **Overview** · **Requests** · **Breaches** · **Audit log** | Retention is a card on Overview |
| Pastoral care | 8: Care list, Overview, Map, Reports, Referrals, Team, Communion round, Concerns | **Care list** · **Referrals** · **Communion round** · **Concerns** | Overview, Map, Reports and Team behind ☰ |
| Rosters | 4: Roster, Volunteers and positions, Set up, Service dates | **Roster** · **Volunteers** · **Set up** · **Dates** | Nothing moves; two names get shorter. The page's own title stays "Volunteers and positions" |

| New name | English | Afrikaans | isiZulu | isiXhosa | Sesotho |
|---|---|---|---|---|---|
| All groups | All groups | Alle groepe | Wonke amaqembu | Onke amaqela | Dihlopha tsohle |
| Dates (a tab) | Dates | Datums | Izinsuku | Imihla | Matsatsi |

In isiZulu and isiXhosa four tabs often can't share a phone's width (Leave, Privacy, Pastoral care): there the row slides,
as "Tabs" says. Three tabs fit in all five languages on every screen measured.
