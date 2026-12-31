- ✅ **A check that measures every screen against the design** (31 Dec 2026, branch and thread `polish-check`, Opus 5.6, effort high): every
  pull request now opens about 500 screens of the demo church at phone width – as an Administrator, a Pastor, a Roster coordinator and a
  volunteer in English, and as an Administrator and a volunteer in isiXhosa – and measures twelve things on each (one main button, at
  most two buttons and a ☰, at most four tabs on one row, nothing wider than the phone, no button too small to tap …). What breaks a
  rule today stands on a list, `tests/fixtures/design-exceptions.json`, that may only get shorter; so do the loose colours, text sizes
  and corners of each style file, `tests/fixtures/design-budget.json`. Tests only: nothing in the app changed.
