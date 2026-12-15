# Departments rename (D5) – the new English lines, for the light model

English is the key. Afrikaans is a normal translation (already in `js/i18n/rosters.js` and `js/i18n/tips.js`). The isiZulu, isiXhosa and Sesotho lines are best suggestions and **all need a fluent speaker to check**; they carry a `// needs a fluent speaker` mark in `js/i18n/rosters.js`, `js/i18n/tips.js` and `js/lang/st.js`. The other 21 `js/lang/` files were **not** touched: they are translated in one go before a release.

Vocabulary as in D2: department = departement / umnyango / isebe / lefapha; position = posisie / isikhundla / isikhundla / boemo.

## New lines (15)
| English (the key) | Where |
|---|---|
| Rename… | beside a department (a pencil) and under the ☰ of a position |
| Rename department | the window's title |
| Rename position | the window's title |
| New name of the department | the box |
| New name of the position | the box |
| Everything that uses {old} will show {new}. Messages already sent keep the old name. | under the box |
| Renamed to {name} | the toast after saving |
| Nothing to rename. | a refusal (safety net) |
| Type a name. | a refusal: empty |
| Use 60 characters or fewer. | a refusal: too long (the box also stops at 60) |
| Use / or & instead of a comma. | a refusal: a comma in a position's name, also under New position |
| That is already its name. | a refusal: no change |
| This department already has a position with that name. | a refusal |
| There is already a department with that name. | a refusal |
| Change the name. Everything that uses it shows the new name; messages already sent keep the old one. | the tooltip on Rename… (`js/polish.js`) |

## Home (`js/i18n/tips.js`, `js/lang/st.js`) – 2 more lines
| English (the key) | Where |
|---|---|
| You can now rename a department or a position: on Rosters → Departments, use Rename… beside it. Everything that uses it shows the new name; messages already sent keep the old one. | What's new (0.155) |
| To rename a department or a position, use Rename… beside it on Rosters → Departments. It keeps its people and settings. | Did you know? |

Already in the words files and reused: **Cancel**, **Rename** (`js/i18n/common.js`).
