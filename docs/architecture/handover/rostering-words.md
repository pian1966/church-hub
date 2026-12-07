# Rostering – new words (MODELS.md rule 2)

## Phase 1, rules and data (Opus, 0.138.2)
No new words on any screen. For Sonnet: the messages `js/store.js` gives when something can't be done are plain English; show them with `T(e.message)`, so each
needs a line in `js/i18n/rosters.js` and `js/lang/st.js` when the screens are built:
- Only an Administrator can prepare the rosters.
- Only the roster team can change this.
- Only the roster team can publish a roster.
- An Administrator must prepare the existing rosters first.
- This month is not a draft.
- Only this team’s leaders or the roster team can do this.

## Phase 1, screens (Sonnet adds its lines here)
