<!-- Changelog, roadmap and What's new go in small files of your own, never in docs/CHANGELOG.md, docs/ROADMAP.md or a shared list
(CLAUDE.md, "Rules"). If a name is taken, add -2.

1. docs/changes/<date>-<thread>.md, one per pull request (needed for any change to the app). Example, docs/changes/2026-12-31-roster-one-page.md:

- ✅ **The roster prints on one page** (31 Dec 2026, branch and thread `roster-one-page`, Sonnet 5.6, effort high): the dates now
  run across the page, so a month fits on one sheet. No rules or access change.

Roadmap:
- done: ⬜ Print the roster on one page
- add under Phase 3 – Rosters: ⬜ Print two months side by side

2. news/<date>-<thread>.json, one per What's new line, only for something people would notice. Example, news/2026-12-31-roster-one-page.json:

{
  "date": "2026-12-31",
  "who": ["admin", "rosters"],
  "app": "rosters",
  "btn": ["Rosters"],
  "text": {
    "en": "The roster now prints on one page.",
    "af": "Die rooster word nou op een bladsy gedruk.",
    "zu": "Irosta manje iphrintwa ekhasini elilodwa.",
    "xh": "Irosta ngoku iprintwa kwiphepha elinye.",
    "st": "Lenane jwale le hatiswa leqepheng le le leng."
  }
}
-->

<!-- Keep the lines the Thread gate reads (Thread:, Depends on:, Architect read:) as CLAUDE.md says; this template adds only the Manual line. -->

Manual: <!-- the manual page(s) and screenshots you updated (docs/manual/, then: node tools/manual-shots.js), or write: no manual change -->
