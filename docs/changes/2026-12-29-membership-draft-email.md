- ✅ **The reminder for a Church Partner form that was started and not sent also goes by email** (29 Dec 2026, branch and thread `membership-draft-email`, Opus 5.6, effort medium): after 60 days the person gets the
  Message as before, and one email with the same words if they agreed to email (`draftSent` and `emailDraft` in `js/people/apply.js`, through `Store.mailQueue`). Only the phone whose "sent" mark the database accepted asks for it, so
  there is never a second one; a refused email changes nothing about the Message or the deletion. The link to the form (also in invitations, the poster and the QR code) now names the church where it is opened by a link of its own (`?c=`).
  No rules or access change.
