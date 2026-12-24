- ✅ **Design: sharing answers to prayer with the churches that prayed** (24 Dec 2026, branch and thread
  `prayer-cards-thanks-design`, Fable 5.2, effort high): documents only – `docs/architecture/handover/prayer-cards-thanks-design.md`.
  A church ticks an answer, sees exactly what will go and sends it; the owner reads each one; on Monday the office robot gives it to
  the churches that were shown that very request (known from a weekly record the robot starts keeping, because `rounds` holds only
  the last date); it shows on Home that week and on Churches to pray for for four weeks. A hidden church's answer carries no name and
  no id, and going hidden, leaving the circle or having the card removed takes a church's answers down within a day. The churches'
  own rules do not change. With the owner's yes-or-no questions and the build prompts for steps 6a to 6c. Nothing is built; no
  rules, code or tests changed.

Roadmap:
- add under Phase 7 – Church & Trellis for every church: ⬜ Share answers to prayer with the churches that prayed (design `docs/architecture/handover/prayer-cards-thanks-design.md`, 24 Dec 2026). Left, in this order: 6a rules, robot and data (Opus) – before the prayer circle is switched on, so the robot's weekly record is complete; 6b the Architect's read; the office's rules published again; 6c screens (Sonnet); switched on with the circle (`Coffee.THANKS_LIVE`, step `prayer-cards-go-live`).
