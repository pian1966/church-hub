# Sharing answers to prayer – what the go-live step does (`prayer-cards-go-live`)

Written in step `prayer-cards-thanks-screens` (25 Dec 2026). The rules, the robot, the data and the screens are built and switched off.
The owner's answer to question 12 of the design: switched on together with the prayer circle.

**Before:** the office's rules published again (`docs/OFFICE-SETUP.md` step 6), with the `thanks` part.

## 1. The one line

In `js/coffee.js`: `THANKS_LIVE = false` → `THANKS_LIVE = true`. It needs `CIRCLE_LIVE = true` as well.

## 2. Help: `docs/help/subscription.md`

In the answer about answers to prayer, replace **Nothing is sent to other churches.** with:

> You can share an answer with the churches that prayed for you. Under a point that is **Answered** or **Partly answered**, tick **Share this answer with the churches that prayed for us**; you see exactly what they will see. Nothing is ticked for you, and you can share three answers each time. Tap **Done**, then **Send to the prayer circle** – only the Google account that registered your church can send. Church & Trellis reads each answer before it goes out, and it goes out on a Monday to the churches that were given that request. Don't name anyone, or share one person's health or troubles in a way that shows who they are. A hidden church stays hidden. To take an answer back, untick it and tap **Done**, or tap **Take it back** in **Our past prayer cards**. Answers from other churches show on **Home** in the week they arrive and on **Churches to pray for** for four weeks.

Check it against `tests/help.test.js`, and add to **Also asked**: Share an answer to prayer. Who sees our answer?

## 3. What's new: `news/<date>-prayer-cards-thanks.json`

```json
{
  "date": "<date>",
  "who": ["admin"],
  "app": "support",
  "btn": ["Done", "Send to the prayer circle"],
  "text": {
    "en": "You can now share an answer to prayer with the churches that prayed for you: tick it, tap <b>Done</b>, then <b>Send to the prayer circle</b>.",
    "af": "Julle kan nou ’n verhoorde gebed deel met die kerke wat vir julle gebid het: merk dit, tik op <b>Klaar</b>, dan <b>Stuur na die gebedskring</b>.",
    "zu": "Manje ningabelana ngomthandazo ophendulwe namasonto anithandazelayo: wuphawuleni, nithephe u-<b>Kwenziwe</b>, bese <b>Thumela esiyingini somthandazo</b>.",
    "xh": "Ngoku ningabelana ngomthandazo ophendulweyo neecawe ezinithandazeleyo: wuphawuleni, nicofe u-<b>Kwenziwe</b>, ze <b>Thumela kwisangqa somthandazo</b>.",
    "st": "Jwale le ka arolelana thapelo e arabilweng le dikereke tse le rapelletseng: e tshwaeng, le tobetse <b>Ho entswe</b>, ebe <b>Romela sedikadikweng sa thapelo</b>."
  }
}
```

Check the button words against `js/i18n` and `js/lang/st.js` (they must be the app's own), and have a fluent speaker read the lines.

## 4. Tests that then change

- `tests/coffee.test.js`: any check that `THANKS_LIVE` is false.
- `tests/app/support.js`: "screens, sharing off" and "Switched off – by its own switch…" must set the switch to false in the page first; "the demo, sharing off: no answers on Home" becomes the demo's two answers.

## 5. `docs/POPIA.md`

Under **Answers shared with the churches that prayed**, replace "built but switched off – `Coffee.THANKS_LIVE`, which also needs `Coffee.CIRCLE_LIVE`" with:

> in use since <date>: a church shares an answer only by ticking it and tapping Send; the demo church's two answers are made up.

## Also worth knowing

- Members can't open **Churches to pray for** (it sits under Subscription), so their Home has **Show the other {n}** instead of **See all**.
- `docs/ARCHITECTURE.md`, under "Sharing an answer with the churches that prayed for it", still says "the data only, no screens yet": the screens step
  left that file alone because another open pull request (742) was changing it. Put it right after 742 is merged.
