# Roster conflicts – the isiZulu, isiXhosa and Sesotho lines for a fluent speaker (T8d)

For the fluent-speaker check. These are the isiZulu, isiXhosa and Sesotho lines changed in step 0.160.1 (words only, `docs/architecture/handover/roster-conflicts-words.md`). Each is marked "needs a fluent speaker" in the code. Nothing here changes how the app works.

## The one word for conflict in each language

| Language | Noun (conflict) | Verb (they conflict) | Where it is used |
|---|---|---|---|
| Afrikaans | botsing | bots | `js/i18n/rosters.js` (not changed in this step) |
| isiZulu | ukungqubuzana | kungqubuzana, ngqubuzana | `js/i18n/rosters.js`, `js/i18n/tips.js` |
| isiXhosa | ungquzulwano | ngquzulana | `js/i18n/rosters.js`, `js/i18n/tips.js` |
| Sesotho | khanyetso (plural likhanyetso) | hanyetsana | `js/lang/st.js` |

Before this step each language used several words for conflict (for example isiZulu ukuxabana and kungqubana; isiXhosa ukuphikisana and ngqubana; Sesotho thulana and ditshitiso). They were made the same on every line.

## isiZulu and isiXhosa lines changed (`js/i18n/rosters.js`, `js/i18n/tips.js`)

| English | isiZulu | isiXhosa |
|---|---|---|
| {position} conflicts with {other} | {position} kungqubuzana no-{other} | {position} ngquzulana no-{other} |
| {name}: {position} conflicts with {other} | {name}: {position} kungqubuzana no-{other} | {name}: {position} ngquzulana no-{other} |
| On {position} and {other} at one service, and they conflict | Ku-{position} naku-{other} enkonzweni eyodwa, futhi kuyangqubuzana | Kwi-{position} nakwi-{other} kwinkonzo enye, kwaye ziyangquzulana |
| {name} is on {position} and {other} at this service, which conflict. | {name} ukhona ku-{position} naku-{other} kule nkonzo, okungqubuzanayo. | {name} ukwi-{position} nakwi-{other} kule nkonzo, ezingquzulanayo. |
| People on two positions that conflict | Abantu abakwizikhundla ezimbili ezingqubuzanayo | Abantu abakwizikhundla ezimbini ezingquzulanayo |
| Conflicts with | Ayangqubuzana na- | Ayangquzulana ne- |
| Conflicts | Ukungqubuzana | Ungquzulwano |
| Two positions one person can’t do at the same service, such as Tea duty and Drums. Suggest never breaks a conflict for a volunteer. | Izikhundla ezimbili umuntu oyedwa angazenzi enkonzweni efanayo, njengeTiye namaDrum. Isiphakamiso asibhidli ukungqubuzana komuntu ozinikelayo. | Izikhundla ezimbini umntu omnye angazenzi kwinkonzo enye, njengeTi neeDrum. Isiphakamiso asophuli ungquzulwano lomntu ozinikeleyo. |
| Remove this conflict | Susa lokhu kungqubuzana | Susa olu ngquzulwano |
| No conflicts yet. Add one when two positions can’t be done by the same person at the same service. | Akukho kungqubuzana okwamanje. Engeza elilodwa uma izikhundla ezimbili zingenziwa umuntu oyedwa enkonzweni efanayo. | Akukho ngquzulwano okwangoku. Yongeza enye xa izikhundla ezimbini zingenziwa ngumntu omnye kwinkonzo enye. |
| Add a conflict | Engeza ukungqubuzana | Yongeza ungquzulwano |
| Add conflict | Engeza ukungqubuzana | Yongeza ungquzulwano |
| It will never break a conflict for a volunteer, and it keeps volunteers to one service a day unless they said yes to more. | Ngeke ibhidle ukungqubuzana komuntu ozinikelayo, futhi igcina abazinikelayo enkonzweni eyodwa ngosuku ngaphandle uma bevumile ukwengeziwe. | Ayisoze iwophule ungquzulwano lomntu ozinikeleyo, kwaye igcina abazinikeleyo kwinkonzo enye ngemini ngaphandle kokuba bavumile ngaphezulu. |
| Volunteers you trust to cover two positions that conflict when nobody else can. Suggest asks them last. | Abazinikelayo obathembayo ukuthi bangamboza izikhundla ezimbili ezingqubuzanayo uma kungekho omunye ongakwazi. Isiphakamiso sibabuza ekugcineni. | Abazinikeleyo ubathembileyo ukuba bangagubungela izikhundla ezimbini ezingquzulanayo xa kungekho omnye unokukwazi. Isiphakamiso sibabuza ekugqibeleni. |
| The church office listed you as happy to cover two positions that conflict, when nobody else can. | Ihhovisi lebandla likufake ohlwini njengojabulela ukumboza izikhundla ezimbili ezingqubuzanayo uma kungekho omunye ongakwazi. | Iofisi yecawa ikubhale kuluhlu njengonwabele ukugubungela izikhundla ezimbini ezingquzulanayo xa kungekho omnye unokukwazi. |
| {positions} conflict. Put {name} on both at {service}? | {positions} ayangqubuzana. Faka u-{name} kokubili ku-{service}? | {positions} ziyangquzulana. Beka u-{name} kuzo zombini kwi-{service}? |
| These positions conflict | Lezi zikhundla ziyangqubuzana | Ezi zikhundla ziyangquzulana |
| They conflict; nobody else was free. | Ziyangqubuzana; akekho omunye owayekhululekile. | Ziyangquzulana; akukho omnye wayekhululekile. |
| Those two already conflict. | Lezo ezimbili sezivele ziyangqubuzana. | Ezo zimbini sele ziyangquzulana. |
| {pair} now conflict | {pair} manje ziyangqubuzana | {pair} ngoku ziyangquzulana |
| Conflict removed | Ukungqubuzana kususiwe | Ungquzulwano lususiwe |
| Conflicts with… | Ayangqubuzana na-… | Ayangquzulana ne-… |
| Rosters → Departments now has Conflicts: tap ☰ beside a position, then Conflicts with…, for two positions one person can’t do at the same service. When you add someone by hand to both, you are asked for an Okay, and Fill the gaps for me never does it for a volunteer. Administrators can also list volunteers as Happy to cover. | Izinhlelo → Izigaba manje inokungqubuzana: thinta ☰ eceleni kwesikhundla, bese uthinta Ayangqubuzana na-…, ngezikhundla ezimbili umuntu oyedwa angazenzi enkonzweni efanayo. Uma ungeza umuntu ngesandla kuzo zombili, uyacelwa Kulungile, futhi Ngigcwalisele izikhala akwenzi lokho ngomuntu ozinikelayo. Abaphathi bangabeka abazinikelayo ohlwini lwabajabulela ukumboza. | Uludwe → Amacandelo ngoku linoNgquzulwano: cofa ☰ ecaleni kwesikhundla, emva koko Ayangquzulana ne-…, kwizikhundla ezimbini umntu omnye angazenzi kwinkonzo enye. Xa wongeza umntu ngesandla kuzo zozibini, uyacelwa Kulungile, kwaye Ndizalisele izikhewu ayilokothi ikwenze oko komntu ozinikeleyo. Abalawuli banokubhala abazinikeleyo njengabonwabele ukugubungela. |
| Two positions that one person can’t do at the same service, such as Tea duty and Drums? Tap ☰ beside either under Rosters → Departments, then Conflicts with…. The roster then asks you for an Okay before it puts one person on both. | Izikhundla ezimbili umuntu oyedwa angazenzi enkonzweni efanayo, njengeTiye namaDrum? Thinta ☰ eceleni kwesinye ngaphansi kokuthi Izinhlelo → Izigaba, bese Ayangqubuzana na-…. Uhlelo lubeselukucela Kulungile ngaphambi kokufaka umuntu oyedwa kuzo zombili. | Izikhundla ezimbini umntu omnye angazenzi kwinkonzo enye, njengeTi neeDrum? Cofa ☰ ecaleni kwesinye phantsi kwethi Uludwe → Amacandelo, emva koko Ayangquzulana ne-…. Uludwe luya kukucela Kulungile ngaphambi kokubeka umntu omnye kuzo zombini. |

## Sesotho lines changed (`js/lang/st.js`)

| English | Sesotho |
|---|---|
| {position} conflicts with {other} | {position} e hanyetsana le {other} |
| {name}: {position} conflicts with {other} | {name}: {position} e hanyetsana le {other} |
| On {position} and {other} at one service, and they conflict | Ho {position} le ho {other} tshebeletsong e le nngwe, mme di a hanyetsana |
| {name} is on {position} and {other} at this service, which conflict. | {name} o ho {position} le ho {other} tshebeletsong ena, tse hanyetsanang. |
| People on two positions that conflict | Batho ditulong tse pedi tse hanyetsanang |
| Conflicts | Likhanyetso |
| Rosters → Departments now has Conflicts: tap ☰ beside a position, then Conflicts with…, for two positions one person can’t do at the same service. When you add someone by hand to both, you are asked for an Okay, and Fill the gaps for me never does it for a volunteer. Administrators can also list volunteers as Happy to cover. | Mananeo → Mafapha jwale a na le Likhanyetso: tobetsa ☰ haufi le boemo, ebe o tobetsa E hanyetsana le…, bakeng sa mebaka e mmedi eo motho a le mong a sa kang a e etsa tshebeletsong e le nngwe. Ha o kenya motho ka letsoho ho tsona ka bobedi, o kopuwa Ho lokile, ’me Tlatsa mekoti bakeng sa ka mohla ha e etse jwalo ho moithaopi. Batsamaisi ba ka ngola baithaopi e le ba thabelang ho koahela. |

## What to check

- Each isiZulu and isiXhosa line keeps its `{…}` parts as they are, and reads naturally on a phone.
- The conflict word is the one in the table above on every line, with no English word copied in.
- The English lines with a `…` at the end keep their ellipsis.
- Replace any line that a fluent speaker rewrites, and keep the `// needs a fluent speaker` note until the check is done.

Architect read: not needed
