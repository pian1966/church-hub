- ✅ **Songs: where they are kept, and four small mends** (25 Dec 2026, branch and thread `songs-data`, Opus 5.6, effort high; step 21.2): the song library has its place in the database, a few
  pages of about 40 songs each (`songs/p0001…`), and the Store's functions for the coming Songs screens. A phone asks for songs only when a page needs them, then only for what changed, and keeps them
  for use without a connection. Administrators, Pastors, Roster coordinators and the service planners keep the songs (`order.songs`); everyone signed in may read them. The demo has six
  public-domain hymns. Also: **I've practised it** is there in departments whose own leaders make the roster, and for a leader's own reading; **Save** on a service plan writes the plan only, so
  somebody else's change to the service is neither undone nor in the way, and a plan that could not be saved stays on the page, which says so; deleting a person takes their key off the songs; and the Library's
  star scores are kept within tidier limits. **Database rules change:** `songs` is new; one word more in the leaders' roster rule, one more limit on the star scores. New in `docs/POPIA.md`: a singer's key.

Roadmap:
- done: ⬜ Service plan: "I've practised it" also in departments whose leaders make the roster
- add under Service and worship planning: ⬜ Song library: the rules and the data are built (`js/songs.js`, `Store.songsOpen`); still to build are the Songs screens (21.3), the music stand (21.4) and the slides (21.5)
