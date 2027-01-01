- ✅ **A leader chosen by a Pastor is told too** (1 Jan 2027, branch and thread `leader-welcome-rules`, Opus 5.6, effort high; Rostering F4): a Pastor who may not manage rosters could
  already choose a department's leaders, but not write since when they lead (`teams.leadSince`), so the new leader got no "You are now a leader of …". Now that Pastor's app writes it with the
  choice, and takes it out again. Rules: `leadSince` added to what such a Pastor may change on a department; nobody else may do more. While the database still has the rules from before, the
  choice is saved without it, as until now. Also: the `rules` job in the tests may take 45 minutes (30 before), and POPIA says plainly that nobody can delete their own message in a
  department leader's shared conversation, read or not.

Roadmap:
- done: ⬜ A leader chosen by a Pastor without the roster tick gets no welcome message
