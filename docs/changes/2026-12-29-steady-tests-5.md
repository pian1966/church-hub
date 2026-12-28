- ✅ **Two unsteady offline tests** (29 Dec 2026, branch and thread `steady-tests-5`, Opus 5.6, effort medium): the tests' stand-in database
  accepted a transaction with no signal, which the real one refuses, so a notification switch could be sent early. It now refuses it, and a
  new check covers a signal that goes halfway through sending. Another test looked before the app sends, and now waits for it. Nothing in
  the app changed.
