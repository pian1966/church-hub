- ✅ **The trial page for automatic setup, and the guide to Church & Trellis's Google identity** (24 Dec 2026, branch and thread `setup-trial-page`,
  Opus 5.6, effort medium; tasks 001 and 002; waiting for the Architect's read; nothing in the app changes): `docs/HUB-IDENTITY.md`, the owner's clicks for
  the "Allow" window and its client id; `tools/trial/`, a page that tries every automatic setup step on a throw-away Google project it makes and
  deletes itself; `docs/architecture/SPIKE-RESULTS.md`, the table its results go in. The page keeps Google's permission in one variable, sends it only
  to Google (the browser enforces it too), and can act only on the project made in that visit (`tests/trial.test.js`, with a stand-in for Google).
