- ✅ **The reminder robot’s messages reach Administrators and Pastors at once** (24 Dec 2026, branch and thread `robot-message-stamp`, Opus 5.6,
  effort medium): when “Ask the next free person” runs out of time, the hourly robot writes “Can you take their place?” or “A place is needed”.
  Those two messages now carry the database’s own time of change (`_at`), so a device that downloads only what changed gets them the next time
  the app is opened or looks for changes. Before, an Administrator or a Pastor could wait up to 14 days, until a full download. No other robot
  creates a record in such a list. No rules or access change, and no extra reads by the robot.
