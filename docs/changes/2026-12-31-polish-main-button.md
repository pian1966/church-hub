- ✅ **The main button is solid** (31 Dec 2026, branch and thread `polish-main-button`, Opus 5.6, effort high): the one main button in a
  page's heading, and at the foot of a window, is filled with the church's colour instead of a pale shade, so it is found at a glance.
  Its writing is always at least 4.5 to 1, worked out by one new rules file (`js/main-colour.js`, tested on every built-in colour and on
  281,216 others): most colours keep their own shade with white writing, orange and gold are a little deeper, a very light colour
  gets dark writing, and in the dark the button is a light shade with dark writing. New file `css/design.css`: the one place for shared
  styles, with the measures of `docs/DESIGN-SYSTEM.md`; the button rules moved there from `css/hub.css`, their look unchanged. No screen
  was rewritten and no words changed. Mended on the way: Leave's button stood behind the heading's picture and looked washed out.
  No rules or access change.
