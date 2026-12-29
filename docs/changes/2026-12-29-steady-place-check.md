- ✅ **Two checks that failed now and then on GitHub made steady** (29 Dec 2026, branch and thread `steady-place-check`, Opus 5.6,
  effort medium; tests only, nothing in the app changed): "a missing minus sign is caught before OpenStreetMap is asked"
  (`tests/app/place.js`) and "Plan a round: a picked household opens the route in Google or Apple Maps"
  (`tests/app/visits-screens.js`). In both, one of the app's own first saves after signing in drew the page again in the middle of the
  check. They now wait for those saves first (`atRest`), and the first one also proves that OpenStreetMap was not asked.
