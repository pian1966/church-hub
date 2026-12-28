- ✅ **Tests that work on any day of the year** (28 Dec 2026, branch and thread `steady-tests-3`, Opus 5.6, effort medium): some roster tests
  failed on Sundays and in the last days of a month, because the made-up church's next Sunday then falls elsewhere. The app was right each
  time. The tests now go to the service's date first, start from an empty next month where that matters, and expect "was due" once a roster's
  date has passed. No check was removed. Nothing in the app changed.
