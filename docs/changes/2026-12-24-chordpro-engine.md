- ✅ **Songs, step 1: the ChordPro engine** (24 Dec 2026, branch and thread `chordpro-engine`, Sonnet 5.6, effort high): new
  `js/chordpro.js` reads a chord chart in ChordPro, changes its key (spelled to suit the new key), works out capo shapes and Nashville
  numbers, lays it out as data for a screen and as words only for slides, and writes it back. Code only: no screen uses it yet, so
  nothing people see changes. No rules, access or reads.

Roadmap:
- add under Service and worship planning: ⬜ Songs: the chart engine is built (`js/chordpro.js`, under "Song library and ChordPro"); still to build are the library's data and screens. The design decides what a file's `{capo}` means (the engine takes the chords written as the ones that sound) and adds the translations of the engine's problem messages
