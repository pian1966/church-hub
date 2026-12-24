- ✅ **The office's own check of the church directory waits for the database** (24 Dec 2026, branch and thread `directory-check-waits`, Opus 5.6; waiting
  for the Architect's read): an Administrator's or a Pastor's app checks everyone's directory entry when it opens. On a slow connection it could do
  so from its own older copy: somebody who had just said no was put back in the directory and the names, and somebody who had just agreed was
  taken out. Now everything the app does to the directory by itself at an opening, on the office's phones and on a person's own, waits until the
  database has answered every list it works from; without an answer within a minute it leaves it to the next opening. What people save
  themselves is unchanged. Also: when the Rector takes back somebody's approved leave, the days away now leave every other phone at once
  (no deletion note was left, so roster makers could see that person as away for up to 14 days). From the Architect's read (Fable 5.2): the
  check also waits for each place's deletion notes to answer, so that somebody deleted for good on another device in the very seconds of
  an opening is not put back in the directory. No rules or access change.

Roadmap:
- done: ⬜ The office's own check of the directory at an opening waits
