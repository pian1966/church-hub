- ✅ **Pages left open stop downloading everything again** (24 Dec 2026, branch and thread `reads-open-pages`, Opus 5.6; waiting for the Architect's
  read): Firebase charges everything a page listens to again when the computer has slept for more than 30 minutes. A page that opened with a full
  download (the first time, every 14 days, after a change of access) used to listen to whole lists for as long as it stayed open; now it goes on
  with only what changed, like any other page, without a flicker. What somebody else deletes now leaves an open page at once, no longer only at the next
  opening. And after many records of one list are saved together, only those of the last 15 seconds before the newest are read again at the next
  openings (it was a minute; deletion notes keep their minute). A change the database refuses puts the record back as it was. About → Speed
  check counts a wake by what it really costs. No rules or access change.
  The Architect's read (Fable 5.2) changed no code. It made the changed checks in `tests/app/changes.js` exact again (every list is still downloaded
  in full at a first opening; each place's notes are counted, not bounded by a round number; what a first opening could not know of is still asked
  for once) and added checks: a deletion heard of before the page goes over, a record deleted and put back in that moment, lists answered from the
  device's copy first, and a shared or public computer.
