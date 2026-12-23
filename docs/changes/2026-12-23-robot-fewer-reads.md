- ✅ **The reminder robot reads far less** (23 Dec 2026, branch and thread `robot-fewer-reads`, Opus 5.6, effort medium): the hourly robot read every
  coming service, every department and, with reminders on, every published scheduled position, choice and note at every run. Now it reads the
  roster only when a reminder can have become due (`Remind.fullDue`: a reminder time, the end of quiet hours, a month published, changed settings,
  24 hours, a run by hand), and for a service that starts before the next such reading (`Remind.nearDay`). It asks only for the services, scheduled
  positions, notes and choices it needs. A run with nothing to do costs 5 reads. In a made-up church of 500 a week with reminders on went from
  about 93,000 reads to about 5,300, with the same emails in the same hours. People get the same reminders; someone put on an already published
  roster after that day's reminder time gets a due one at the next reminder time or within 24 hours, not within the hour. One rule line: the robot may read its
  own record `robotStatus/reminders`, no other robot's. Until that rule is published it reads fully at every daytime run.
