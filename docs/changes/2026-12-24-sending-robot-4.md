- ✅ **Email to a group, step 4d: a fault at Gmail that passes does not set an email aside** (24 Dec 2026, branch and thread `sending-robot-4`, Opus 5.6,
  effort medium): when Gmail answers "try again later" (a code that begins with 4), the email waits for the next run, however long the fault lasts.
  Only refusals that are final (a code that begins with 5) count towards setting it aside: five in a row, at two runs one after the other. One "try
  later" among the five, and it waits. Nothing is sent yet. No database rule or access change.
