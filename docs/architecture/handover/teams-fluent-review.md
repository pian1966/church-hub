# Teams – fluent speaker review (T6, the words check)

Written in step T6 (teams-words, 18 Dec 2026). **Every line below needs a fluent speaker** in isiZulu, isiXhosa and Sesotho. Nothing in this file has been checked by one. Afrikaans was checked by the step; the three Afrikaans lines changed are at the end.

## 1. Ordinals and "Certain Sundays" (first, as the changes document asks)

| English | isiZulu | isiXhosa | Sesotho |
|---|---|---|---|
| 1st | Owoku-1 | Owoku-1 | Wa 1 |
| 2nd | Owesi-2 | Owesi-2 | Wa 2 |
| 3rd | Owesi-3 | Owesi-3 | Wa 3 |
| 4th | Owesi-4 | Owesi-4 | Wa 4 |
| 5th | Owesi-5 | Owesi-5 | Wa 5 |
| Certain Sundays | Amanye amaSonto | Ezinye iiCawa | Disontaha tse ding |
| Tap the Sundays the team serves. | Thinta amaSonto iqembu elikhonza ngawo. | Cofa iiCawa iqela elikhonza ngazo. | Tobetsa Disontaha tseo sehlopha se sebeletsang ho tsona. |
| {which} Sunday | ISonto {which} | ICawa {which} | Sontaha {which} |
| {list} and {last} | {list} no-{last} | {list} no-{last} | {list} le {last} |

Notes for the fluent speaker: "1st" to "5th" are written as "Owoku-1" and "Owesi-2" in isiZulu and isiXhosa, which look like placeholders rather than the ordinal words. Please give the ordinal words used in church speech, and say whether "ISonto/ICawa {which}" reads well with a number. "{list} and {last}" joins the Sundays into a list ("1st and 3rd").

## 2. The printed roster row "Team" (question)

In `js/i18n/import.js` the key **Team** is the Leave Manager's word for its staff team: the balances note reads "Compare these with {team} in Leave Manager". The printed roster's **Team** row uses that same key, so on the printed roster it is the row label for a volunteer team.

**Question for the fluent speaker:** on the printed roster, isiZulu says **Ithimba** and the team screens say **iqembu**. Which word should the printed row use? The step has left the line as it is.

## 3. Grammar depends on the name

These lines start with a team's name, so the verb prefix depends on the name (its noun class), which the app cannot know. They are left as they are. Please suggest a sentence shape that works for any name, for example by putting the verb after "iqembu". Nothing has been guessed.

| English | isiZulu | isiXhosa | Sesotho |
|---|---|---|---|
| {team} serves one short: {name} is away | {team} lukhonza kushoda oyedwa: u-{name} akekho | {team} likhonza kusilele omnye: u-{name} akekho | {team} se sebeletsa ho haella a le mong: {name} ha a eo |
| {team} stands down: half or more of the team can’t serve | {team} luyahoxa: ingxenye noma ngaphezulu yeqembu ayikwazi ukukhonza | {team} liyarhoxa: isiqingatha okanye ngaphezulu seqela asinakukhonza | {team} se a ikgula: halofo kapa ho feta ya sehlopha ha e kgone ho sebeletsa |
| {team} stands down: {names} can’t serve | {team} luyahoxa: {names} abakwazi ukukhonza | {team} liyarhoxa: {names} abanakukhonza | {team} se a ikgula: {names} ha ba kgone ho sebeletsa |
| {team} serves two Sundays running: it stood in for {other} on {date} | {team} lukhonza amaSonto amabili alandelanayo: lungene esikhundleni se-{other} ngo-{date} | {team} likhonza iiCawa ezimbini zilandelelana: lingene endaweni ye-{other} ngo-{date} | {team} se sebeletsa Sontaha tse pedi ka tatellano: se emetse {other} ka {date} |
| {team} is rostering them | I-{team} iyabahlela | I-{team} iyabalungiselela | {team} e ba beha lenaneng |
| {team} is on {date}. Tap to take it off. | {team} lisebenza ngomhla ka-{date}. Thinta ukulisusa. | {team} lisebenza ngomhla we-{date}. Cofa ukulisusa. | {team} e sebetsa ka {date}. Tobetsa ho e tlosa. |
| {team} is on {date}. | {team} lisebenza ngomhla ka-{date}. | {team} lisebenza ngomhla we-{date}. | {team} e sebetsa ka {date}. |
| {team} will be offered first when the roster is filled. Nobody is told until a roster is published. | {team} lizonikezwa kuqala lapho uhlelo lugcwaliswa. Akekho ozaziswayo kuze kushicilelwe uhlelo. | {team} liza kunikezelwa kuqala xa uludwe lugcwaliswa. Akukho mntu uzaziswayo de kupapashwe uludwe. | {team} se tla fuwa pele ha lenane le tlatswa. Ha ho motho ya tsebiswang ho fihlela lenane le phatlalatswa. |
| {team} is deleted | I-{team} isisusiwe | I-{team} icinyiwe | {team} e hlakotswe |
| {team} is taking a break | I-{team} iyaphumula | I-{team} iyaphumla | {team} e a phomola |
| {team} will serve again | I-{team} izokhonza futhi | I-{team} iza kukhonza kwakhona | {team} e tla sebeletsa hape |
| {team} is set up | I-{team} imisiwe | I-{team} imisiwe | {team} e thehilwe |
| {team} is off {date}. | {team} isusiwe ngomhla ka-{date}. | {team} lisusiwe ngomhla we-{date}. | {team} e tlositsoe ka {date}. |
| {other} is taken off {date}, and {team} is put on. | {other} lisuswa ngomhla ka-{date}, bese kubekwa {team}. | {other} lisuswa ngomhla we-{date}, kubekwe {team}. | {other} e tlosoa ka {date}, ’me {team} e kenngoa. |
| {team} serves the {which} Sunday | {team} likhonza ngeSonto {which} | {team} likhonza ngeCawa {which} | {team} e sebeletsa Sontaha {which} |

Sesotho has the same problem with its concords (for example "{team} se sebeletsa" and "{team} e ba beha lenaneng"); those lines are listed in the table in section 4.

## 4. Every team line (all of T2, T4 and T5)

| Step | English | isiZulu | isiXhosa | Sesotho |
|---|---|---|---|---|
| T2 | with {team} | no-{team} | ne-{team} | le {team} |
| T2 | Team: {name} | Iqembu: {name} | Iqela: {name} | Sehlopha: {name} |
| T2 | Standing in with {team} for {name} | Umele u-{name} ku-{team} | Umela u-{name} kwi-{team} | O emela {name} le {team} |
| T2 | {team} serves one short: {name} is away | {team} lukhonza kushoda oyedwa: u-{name} akekho | {team} likhonza kusilele omnye: u-{name} akekho | {team} se sebeletsa ho haella a le mong: {name} ha a eo |
| T2 | {team} stands down: half or more of the team can’t serve | {team} luyahoxa: ingxenye noma ngaphezulu yeqembu ayikwazi ukukhonza | {team} liyarhoxa: isiqingatha okanye ngaphezulu seqela asinakukhonza | {team} se a ikgula: halofo kapa ho feta ya sehlopha ha e kgone ho sebeletsa |
| T2 | {team} stands down: {names} can’t serve | {team} luyahoxa: {names} abakwazi ukukhonza | {team} liyarhoxa: {names} abanakukhonza | {team} se a ikgula: {names} ha ba kgone ho sebeletsa |
| T2 | No room beside {team} | Asikho isikhala eceleni kwe-{team} | Akukho ndawo ecaleni kwe-{team} | Ha ho sebaka pela {team} |
| T2 | None of {team}’s positions are needed at this service | Akukho sikhundla se-{team} esidingekayo kule nkonzo | Akukho sikhundla se-{team} esifunekayo kule nkonzo | Ha ho le e nngwe ya maemo a {team} e hlokahalang tshebeletsong ena |
| T2 | no room: the position already has the people it needs | asikho isikhala: lesi sikhundla sesinabo abantu esibadingayo | akukho ndawo: esi sikhundla sele sinabo abantu esibafunayo | ha ho sebaka: boemo bona bo se bo na le batho bao bo ba hlokang |
| T2 | {team}: {name} isn’t with them on {date} | {team}: u-{name} akekho nabo ngo-{date} | {team}: u-{name} akakho nabo ngo-{date} | {team}: {name} ha a eo le bona ka {date} |
| T2 | {name} is no longer in {position} | u-{name} akasekho ku-{position} | u-{name} akasekho kwi-{position} | {name} ha a sa le ho {position} |
| T2 | {name} is taking a break from {position} | u-{name} uthatha ikhefu ku-{position} | u-{name} uthatha ikhefu kwi-{position} | {name} o nka phomolo ho {position} |
| T2 | {name} serves at other services | u-{name} ukhonza kwezinye izinkonzo | u-{name} ukhonza kwezinye iinkonzo | {name} o sebeletsa ditshebeletsong tse ding |
| T2 | {name} is also in {team} at the same service | u-{name} uphinde abe ku-{team} enkonzweni efanayo | u-{name} ukwakwi-{team} kwinkonzo efanayo | {name} o boetse a le ho {team} tshebeletsong e le nngwe |
| T2 | {name} chose Emergency only for {position} | u-{name} ukhethe Ezimeni eziphuthumayo kuphela ku-{position} | u-{name} ukhethe Kwiimeko ezingxamisekileyo kuphela kwi-{position} | {name} o kgethile Maemong a tshohanyetso feela bakeng sa {position} |
| T2 | {name} is asked more often than they chose for {position} | u-{name} ucelwa kaningi kunalokho akukhethile ku-{position} | u-{name} ucelwa rhoqo ngaphezu koko akukhethileyo kwi-{position} | {name} o kopuwa hangata ho feta kamoo a kgethileng bakeng sa {position} |
| T2 | Only one person is left in {team} | Kusele umuntu oyedwa ku-{team} | Kushiyeke umntu omnye kwi-{team} | Ho setse motho a le mong ho {team} |
| T2 | {team} serves two Sundays running: it stood in for {other} on {date} | {team} lukhonza amaSonto amabili alandelanayo: lungene esikhundleni se-{other} ngo-{date} | {team} likhonza iiCawa ezimbini zilandelelana: lingene endaweni ye-{other} ngo-{date} | {team} se sebeletsa Sontaha tse pedi ka tatellano: se emetse {other} ka {date} |
| T2 | Asking to join a team | Ukucela ukujoyina iqembu | Ukucela ukujoyina iqela | Ho kopa ho kena sehlopheng sa tshebeletso |
| T2 | {name} asks to join {team} | u-{name} ucela ukujoyina u-{team} | u-{name} ucela ukujoyina i-{team} | {name} o kopa ho kena ho {team} |
| T2 | {name} asks to form a new team in {department} | u-{name} ucela ukwakha iqembu elisha ku-{department} | u-{name} ucela ukwenza iqela elitsha kwi-{department} | {name} o kopa ho theha sehlopha se setjha ho {department} |
| T4 | Teams | Amaqembu | Amaqela | Dihlopha |
| T4 | People who always serve together, such as a band. | Abantu abahlala bekhonza ndawonye, njengebhendi. | Abantu abasoloko bekhonza kunye, njengebhendi. | Batho ba sebeletsang hammoho kamehla, joaloka sehlopha sa mmino. |
| T4 | New team | Iqembu elisha | Iqela elitsha | Sehlopha seseng |
| T4 | {department} team {letter} | Iqembu {letter} le-{department} | Iqela {letter} le-{department} | Sehlopha {letter} sa {department} |
| T4 | {department} team | Iqembu le-{department} | Iqela le-{department} | Sehlopha sa {department} |
| T4 | Who is in it? | Ubani ophakathi kwalo? | Ngubani okulo? | Ke bomang ba ka ho sona? |
| T4 | This department has no positions yet. | Lo mnyango awunazikhundla okwamanje. | Eli sebe alinazikhundla okwangoku. | Lefapha lena ha le na maemo ho fihlela jwale. |
| T4 | Which services? | Iziphi izinkonzo? | Zeziphi iinkonzo? | Ditshebeletso dife? |
| T4 | How often? | Kangaki? | Rhoqo kangakanani? | Hangata hakae? |
| T4 | Certain Sundays | Amanye amaSonto | Ezinye iiCawa | Disontaha tse ding |
| T4 | Tap the Sundays the team serves. | Thinta amaSonto iqembu elikhonza ngawo. | Cofa iiCawa iqela elikhonza ngazo. | Tobetsa Disontaha tseo sehlopha se sebeletsang ho tsona. |
| T4 | {which} Sunday | ISonto {which} | ICawa {which} | Sontaha {which} |
| T4 | {list} and {last} | {list} no-{last} | {list} no-{last} | {list} le {last} |
| T4 | If someone is away | Uma omunye engekho | Xa umntu engekho | Haeba motho a le hole |
| T4 | Find a stand-in | Thola ozongena esikhundleni | Fumana oya kungena endaweni | Fumana ya tla emela |
| T4 | Someone else in the same position fills the place. | Omunye osesikhundleni esifanayo ugcwalisa indawo. | Omnye osesikhundleni esinye ugcwalisa indawo. | Motho e mong boemong bona bo le bong o tlatsa sebaka. |
| T4 | Serve one short | Khonzani nincane umuntu oyedwa | Khonzani nincinci ngomntu omnye | Sebeletsang le tlase ka mong |
| T4 | The place stays empty and the rest of the team serves. | Indawo ihlala ingenalutho futhi abanye beqembu bayakhonza. | Indawo ihlala ingenanto yaye abanye beqela bayakhonza. | Sebaka se dula se se na motho mme ba setseng sehlopheng ba a sebeletsa. |
| T4 | The team stands down | Iqembu liyahoxa | Iqela liyarhoxa | Sehlopha se a ikgula |
| T4 | The next team is asked instead. | Iqembu elilandelayo liyacelwa kunalokho. | Iqela elilandelayo liyacelwa endaweni yoko. | Sehlopha se latelang se kopuwa ho e-na le seo. |
| T4 | Team leader | Inkokheli yeqembu | Inkokheli yeqela | Moetapele wa sehlopha |
| T4 | Team leader: {name} | Inkokheli yeqembu: {name} | Inkokheli yeqela: {name} | Moetapele wa sehlopha: {name} |
| T4 | Create team | Dala iqembu | Yenza iqela | Theha sehlopha |
| T4 | {team} will be offered first when the roster is filled. Nobody is told until a roster is published. | {team} lizonikezwa kuqala lapho uhlelo lugcwaliswa. Akekho ozaziswayo kuze kushicilelwe uhlelo. | {team} liza kunikezelwa kuqala xa uludwe lugcwaliswa. Akukho mntu uzaziswayo de kupapashwe uludwe. | {team} se tla fuwa pele ha lenane le tlatswa. Ha ho motho ya tsebiswang ho fihlela lenane le phatlalatswa. |
| T4 | Choose at least one person and one service. | Khetha okungenani umuntu oyedwa nenkonzo eyodwa. | Khetha ubuncinci umntu omnye nenkonzo enye. | Kgetha bonyane motho a le mong le tshebeletso e le nngwe. |
| T4 | Set up the team | Misa iqembu | Misa iqela | Theha sehlopha |
| T4 | Change {team} | Shintsha i-{team} | Tshintsha i-{team} | Fetola {team} |
| T4 | Change team | Shintsha iqembu | Tshintsha iqela | Fetola sehlopha |
| T4 | Take a break | Phumula | Phumla | Phomola |
| T4 | Serve again | Khonza futhi | Khonza kwakhona | Sebeletsa hape |
| T4 | Delete team | Susa iqembu | Cima iqela | Hlakola sehlopha |
| T4 | Delete {team}? | Susa i-{team}? | Cima i-{team}? | Hlakola {team}? |
| T4 | The team is removed. Scheduled positions already on the roster stay. | Iqembu liyasuswa. Izikhundla ezihleliwe ezisohlelweni ziyahlala. | Iqela liyasuswa. Izikhundla ezicwangcisiweyo esele ziluludwe ziyahlala. | Sehlopha se a tlosoa. Mabaka a seng a lenaneng a dula. |
| T4 | {n} request to join it is removed too. | Isicelo esi-{n} sokujoyina naso siyasuswa. | Isicelo esi-{n} sokujoyina nalo liyasuswa. | Kopo e {n} ya ho kena le yona e a tlosoa. |
| T4 | {n} requests to join it are removed too. | Izicelo ezi-{n} zokujoyina nazo ziyasuswa. | Izicelo ezi-{n} zokujoyina nazo ziyasuswa. | Dikopo tse {n} tsa ho kena le tsona di a tlosoa. |
| T4 | {team} is deleted | I-{team} isisusiwe | I-{team} icinyiwe | {team} e hlakotswe |
| T4 | {team} is taking a break | I-{team} iyaphumula | I-{team} iyaphumla | {team} e a phomola |
| T4 | {team} will serve again | I-{team} izokhonza futhi | I-{team} iza kukhonza kwakhona | {team} e tla sebeletsa hape |
| T4 | {team} is set up | I-{team} imisiwe | I-{team} imisiwe | {team} e thehilwe |
| T4 | A team needs at least one person. | Iqembu lidinga okungenani umuntu oyedwa. | Iqela lifuna ubuncinci umntu omnye. | Sehlopha se hloka bonyane motho a le mong. |
| T4 | A team needs at least one service. | Iqembu lidinga okungenani inkonzo eyodwa. | Iqela lifuna ubuncinci inkonzo enye. | Sehlopha se hloka bonyane tshebeletso e le nngwe. |
| T4 | {name} is in {team} | U-{name} ukwi-{team} | U-{name} ukwi-{team} | {name} o ho {team} |
| T4 | Good news about {role}: you are now in {team}. | Izindaba ezinhle mayelana ne-{role}: manje usuku-{team}. | Iindaba ezimnandi ngokuphathelele ku-{role}: ngoku ukwi-{team}. | Ditaba tse monate ka {role}: jwale o ho {team}. |
| T4 | {name} asks to join | U-{name} ucela ukujoyina | U-{name} ucela ukujoyina | {name} o kopa ho kena |
| T4 | {name} asks to form a new team | U-{name} ucela ukwakha iqembu elisha | U-{name} ucela ukwenza iqela elitsha | {name} o kopa ho theha sehlopha se seng |
| T4 | Add to the team | Engeza eqenjini | Yongeza kwiqela | Eketsa sehlopheng |
| T4 | Open the team’s card | Vula ikhadi leqembu | Vula ikhadi leqela | Bula karete ya sehlopha |
| T4 | with {names} | no-{names} | no-{names} | le {names} |
| T4 | My teams | Amaqembu ami | Amaqela am | Dihlopha tsa ka |
| T4 | You serve with {names}. | Ukhonza no-{names}. | Ukhonza no-{names}. | O sebeletsa le {names}. |
| T4 | Your position: {position} | Isikhundla sakho: {position} | Isikhundla sakho: {position} | Boemo ba hao: {position} |
| T4 | You are the team leader. | Uyinkokheli yeqembu. | Uyinkokheli yeqela. | Ke wena moetapele wa sehlopha. |
| T4 | Talk to the department’s leader or the church office: they answer. | Khuluma nenkokheli yomnyango noma ihhovisi lesonto: bayaphendula. | Thetha nenkokheli yesebe okanye iofisi yecawa: bayaphendula. | Bua le moetapele wa lefapha kapa ofising ya kereke: ba a araba. |
| T4 | To change your team, ask {name} or the church office. | Ukushintsha iqembu lakho, buza u-{name} noma ihhovisi lesonto. | Ukutshintsha iqela lakho, buza u-{name} okanye iofisi yecawa. | Ho fetola sehlopha sa hao, botsa {name} kapa ofisi ya kereke. |
| T4 | To change your team, ask the church office. | Ukushintsha iqembu lakho, buza ihhovisi lesonto. | Ukutshintsha iqela lakho, buza iofisi yecawa. | Ho fetola sehlopha sa hao, botsa ofisi ya kereke. |
| T4 | You asked to join {team}. | Ucele ukujoyina i-{team}. | Ucele ukujoyina i-{team}. | O kopile ho kena ho {team}. |
| T4 | You asked to form a new team in {department}. | Ucele ukwakha iqembu elisha ku-{department}. | Ucele ukwenza iqela elitsha kwi-{department}. | O kopile ho theha sehlopha se seng ho {department}. |
| T2 | with {team} | no-{team} | ne-{team} | le {team} |
| T4 | Some people here serve in teams ({teams}). | Abanye abantu lapha bakhonza emaqenjini ({teams}). | Abanye abantu apha bakhonza kumaqela ({teams}). | Batho ba bang mona ba sebeletsa dihlopheng ({teams}). |
| T4 | Ask to join a team | Cela ukujoyina iqembu | Cela ukujoyina iqela | Kopa ho kena sehlopheng |
| T4 | Which position? | Isikhundla sini? | Sisiphi isikhundla? | Boemo bofe? |
| T4 | Which team? | Liliphi iqembu? | Liliphi iqela? | Sehlopha sefe? |
| T4 | A new team | Iqembu elisha | Iqela elitsha | Sehlopha se seng |
| T4 | Who would you like to serve with? | Ungathanda ukukhonza nobani? | Ungathanda ukukhonza naye ngubani? | O ka rata ho sebeletsa le mang? |
| T4 | That is as many as a team can hold. | Lokho yikho okungangamela iqembu. | Oko kuninzi njengoko iqela lingamela. | Seo ke bongata boo sehlopha se ka bo tshwarang. |
| T4 | {who} and the church office will see this. Nothing changes until one of them answers. | U-{who} nehhovisi lesonto bazokubona lokhu. Akukho okushintshayo kuze omunye wabo aphendule. | U-{who} neofisi yecawa baza kukubona oku. Akukho nto itshintshayo de omnye wabo aphendule. | {who} le ofisi ya kereke ba tla bona sena. Ha ho letho le fetohang ho fihlela e mong wa bona a araba. |
| T4 | The church office will see this. Nothing changes until it answers. | Ihhovisi lesonto lizokubona lokhu. Akukho okushintshayo kuze liphendule. | Iofisi yecawa iza kukubona oku. Akukho nto itshintshayo de iphendule. | Ofisi ya kereke e tla bona sena. Ha ho letho le fetohang ho fihlela e araba. |
| T4 | Your note | Inothi lakho | Inqaku lakho | Tlhokomediso ya hao |
| T4 | In {team} ({department}), as {position} | Ku-{team} ({department}), njenge-{position} | Kwi-{team} ({department}), njenge-{position} | Ho {team} ({department}), e le {position} |
| T4 | Ask | Buza | Buza | Botsa |
| T5 | {team} is on {date}. Tap to take it off. | {team} lisebenza ngomhla ka-{date}. Thinta ukulisusa. | {team} lisebenza ngomhla we-{date}. Cofa ukulisusa. | {team} e sebetsa ka {date}. Tobetsa ho e tlosa. |
| T5 | Put {team} on {date} (it is due next) | Beka {team} ngomhla ka-{date} (yilo elilandelayo) | Beka {team} ngomhla we-{date} (yiyo elandelayo) | Kenya {team} ka {date} (ke yona e latelang) |
| T5 | Put {team} on {date} | Beka {team} ngomhla ka-{date} | Beka {team} ngomhla we-{date} | Kenya {team} ka {date} |
| T5 | {n} person told they’re no longer needed | Umuntu o-{n} waziswe ukuthi akasadingeki | Umntu o-{n} waziswe ukuba akasafuneki | Motho a {n} o tsebisitswe hore ha a sa hlokahala |
| T5 | {n} people told they’re no longer needed | Abantu abangu-{n} bazisiwe ukuthi abasadingeki | Abantu aba-{n} bazisiwe ukuba abasafuneki | Batho ba {n} ba tsebisitswe hore ha ba sa hlokahala |
| T5 | The change waits under Send updates, so nobody is told yet. | Ushintsho lulinde ngaphansi kokuthi Thumela izibuyekezo, ngakho akekho ozaziswe okwamanje. | Utshintsho lulinde phantsi kwe-Thumela uhlaziyo, ngoko akukho mntu uzaziswe okwangoku. | Phetoho e emetse tlas’a Romela lintlafatso, ka hona ha ho motho ea ntseng a tsebisitswe. |
| T5 | Anyone who was told is told they are no longer needed. | Wonke umuntu owazisiwe uzoziswa ukuthi akasadingeki. | Wonke umntu owazisiweyo uzakuziswa ukuba akasafuneki. | Mang kapa mang ea tsebisitsoeng o tla tsebisoa hore ha a sa hlokahala. |
| T5 | {name} can’t serve ({why}), so {position} is open. | U-{name} akakwazi ukukhonza ({why}), ngakho {position} uvuliwe. | U-{name} akakwazi ukukhonza ({why}), ngoko {position} uvuliwe. | {name} ha a khone ho sebeletsa ({why}), kahoo {position} e bulehile. |
| T5 | {team} is on {date}. | {team} lisebenza ngomhla ka-{date}. | {team} lisebenza ngomhla we-{date}. | {team} e sebetsa ka {date}. |
| T5 | {team} had its last turn on {date}, sooner than its rhythm allows. | Iqembu {team} libe nesikhathi salo sokugcina ngomhla ka-{date}, ngaphambi kwesikhathi esivamile. | Iqela {team} libe nexesha lalo lokugqibela ngomhla we-{date}, ngaphambi kwexesha eliqhelekileyo. | {team} e ile ea sebetsa la ho qetela ka {date}, pele ho nako ea eona e tloaelehileng. |
| T5 | Nobody from {team} could be put on {date}. | Akekho ku-{team} owakwazi ukubekwa ngomhla ka-{date}. | Akukho mntu we-{team} unokubekwa ngomhla we-{date}. | Ha ho motho oa {team} ea ka kenngoang ka {date}. |
| T5 | {team} is off {date}. | {team} isusiwe ngomhla ka-{date}. | {team} lisusiwe ngomhla we-{date}. | {team} e tlositsoe ka {date}. |
| T5 | Take {team} off {date} | Susa {team} ngomhla ka-{date} | Susa {team} ngomhla we-{date} | Tlosa {team} ka {date} |
| T5 | Its scheduled positions on {date} are taken off. Nobody else on the roster changes. | Izikhundla zalo ezihleliwe ngomhla ka-{date} ziyasuswa. Akekho omunye ohlwini oshintshayo. | Izikhundla zalo ezicwangcisiweyo ngomhla we-{date} ziyasuswa. Akukho mntu wumbi kuludwe utshintshayo. | Maemo a eona a hlophisitsoeng ka {date} a a tlosoa. Ha ho motho e mong lenaneng ea fetohang. |
| T5 | Put {team} on instead of {other}? | Beka {team} esikhundleni sika-{other}? | Beka {team} endaweni ye-{other}? | Kenya {team} sebakeng sa {other}? |
| T5 | {other} is taken off {date}, and {team} is put on. | {other} lisuswa ngomhla ka-{date}, bese kubekwa {team}. | {other} lisuswa ngomhla we-{date}, kubekwe {team}. | {other} e tlosoa ka {date}, ’me {team} e kenngoa. |
| T5 | Swap | Shintsha | Tshintsha | Fetola |
| T5 | {team} serves the {which} Sunday | {team} likhonza ngeSonto {which} | {team} likhonza ngeCawa {which} | {team} e sebeletsa Sontaha {which} |
| T5 | In {team} | Ku-{team} | Kwi-{team} | Ho {team} |
| T5 | Teams with someone missing | Amaqembu anomuntu ongekho | Amaqela anomntu ongekhoyo | Dihlopha tse nang le motho ea haellang |

## 5. Afrikaans changed in T6 (for the record)

- `{team} is off {date}.`: "{team} is af op {date}." → "{team} dien nie op {date} nie." (the old wording read badly).
- `Swap`: "Ruil" → "Verruil" (the button word).
- isiZulu `Take off the team`: "Susa ethimbeni" → "Susa eqenjini" (ithimba is the Leave Manager word, not the team word; the line is marked for a fluent speaker).


## 6. Added in T7 (teams-help, 18 Dec 2026): one Did you know? tip

Needs a fluent speaker in isiZulu, isiXhosa and Sesotho (Afrikaans was written by the step).

- English: Two bands in one department? Make each one a team (Rosters → Departments → New team). They take turns by themselves, and one tap under a date puts a team on a Sunday.
- isiZulu: Amaqembu amabili emnyangweni owodwa? Enza ngalinye iqembu (Uhlelo lokusebenza → Iminyango → Iqembu elisha). Athatha izikhathi ngokwawo, futhi ukuthinta kanye ngaphansi kosuku kubeka iqembu ngeSonto.
- isiXhosa: Amaqela amabini kwisebe elinye? Yenza ngalinye iqela (Uludwe lomsebenzi → Amasebe → Iqela elitsha). Athatha ithuba ngokwawo, kwaye ukuchukumisa kanye phantsi komhla kubeka iqela ngeCawa.
- Sesotho: Dihlopha tse pedi lefapheng le le leng? Etsa e nngwe le e nngwe sehlopha (Manane a tshebeletso → Mafapha → Sehlopha seseng). Di nka dikhato ka bodi, mme ho tobetsa hang tlasa letsatsi ho beha sehlopha ka Sontaha.
