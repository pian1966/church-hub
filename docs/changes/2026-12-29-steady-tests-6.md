- ✅ **Waiting until the app is at rest, on a slow start too** (29 Dec 2026, branch and thread `steady-tests-6`, Opus 5.6, effort medium):
  the tests' shared wait counted from the opening of the page, so on a busy computer the app's own last start-up job could land after it. It
  now counts from the moment the church is loaded. Nothing in the app changed.
