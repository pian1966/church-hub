- ✅ **The Architect's approval without the owner's clicks** (24 Dec 2026, branch and thread `architect-approval-by-chat`, Opus 5.6; the owner's
  yes, 24 Dec; nothing in the app changes): the chat that runs a run sheet may approve and merge a pull request after a separate Architect's
  read says it is safe and every check is green (`CLAUDE.md`, "Approving after the Architect's read"). The Thread gate now takes an approval
  for one commit only: a later commit locks Merge again ("changed since the Architect read") and takes the old label off.
