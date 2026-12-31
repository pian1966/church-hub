- ✅ **One look for lists, cards, tags and chips** (31 Dec 2026, branch and thread `polish-lists-cards`, Opus 5.6, effort medium): the styles
  of cards, rows, tags, people's names that can be tapped, notes, numbers and "nothing here yet" moved from `css/hub.css` to `css/design.css`.
  Cards have rounder corners, 16 px inside on a phone, and every card's title is one size (several were larger). A tag has squarer corners; a
  person's name that can be tapped is a round-ended chip, 40 px high. A row that is tapped keeps its name and its line to one line each, cut
  with "…"; a row that is only read (a consent, a request to answer) keeps all its words. A tag or a ⋯ at the right never squeezes the name.
  New and not used by a screen yet: `chip-pill`, and the list of sections (`list sections`, `sec-ico`, `sec-gl`, `chev`) for Settings on a
  phone. The shared rules are written with `:where()`, so a part's own class always wins over them. No words, rules or access change.
  Also a test mended (`tests/app/roster-pages.js`): on the last day of a month its made-up service was "today at 19:00", so it failed after 19:00.
