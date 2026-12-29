/* Church & Trellis – words for Rosters and services (js/mod-rosters.js, roster.js, serving.js).
 * One line per text: [English, Afrikaans, isiZulu, isiXhosa]. Keep every {…} part and <b>…</b> as it is.
 * Text used by one part of the app goes in that part's file; text used by several goes in common.js. Test: node tests/i18n.test.js */
I18n.rows([
    ["Service dates", "Diensdatums", "Izinsuku zezinkonzo", "Imihla yeenkonzo"],
    ["Add services", "Voeg dienste by", "Engeza izinkonzo", "Yongeza iinkonzo"],
    ["Change time or venue", "Verander tyd of plek", "Shintsha isikhathi noma indawo", "Tshintsha ixesha okanye indawo"],
    ["Give the service a time", "Gee die diens ’n tyd", "Nikeza inkonzo isikhathi", "Nika inkonzo ixesha"],
    ["Open Service dates", "Maak Diensdatums oop", "Vula Izinsuku zezinkonzo", "Vula Imihla yeenkonzo"],
    ["The Sundays and special services coming up. Add one, change its time or venue, or cancel it.", "Die komende Sondae en spesiale dienste. Voeg een by, verander sy tyd of plek, of kanselleer dit.", "AmaSonto nezinkonzo ezikhethekile ezizayo. Engeza eyodwa, shintsha isikhathi noma indawo yayo, noma uyikhansele.", "IiCawe neenkonzo ezikhethekileyo ezizayo. Yongeza ibe nye, tshintsha ixesha okanye indawo yayo, okanye uyirhoxise."],
    ["Removes the upcoming ones (and their rosters) from a date. The regular times and venues are under Settings → Church Services.", "Verwyder die komendes (en hul roosters) vanaf ’n datum. Die gewone tye en plekke is onder Instellings → Kerkdienste.", "Isusa ezizayo (nezinhlelo zazo) kusukela osukwini oluthile. Izikhathi nezindawo ezijwayelekile zingaphansi kokuthi Izilungiselelo → Izinkonzo Zesonto.", "Isusa ezizayo (kunye noludwe lwazo) ukususela kumhla othile. Amaxesha neendawo eziqhelekileyo ziphantsi kweeSeto → Iinkonzo zeCawe."],
    ["New times or venues are added under Settings → Church Services.", "Nuwe tye of plekke word onder Instellings → Kerkdienste bygevoeg.", "Izikhathi noma izindawo ezintsha zengezwa ngaphansi kokuthi Izilungiselelo → Izinkonzo Zesonto.", "Amaxesha okanye iindawo ezintsha zongezwa phantsi kweeSeto → Iinkonzo zeCawe."],
    ["Only this date changes. Nobody is sent a message, so please tell the people serving.", "Net hierdie datum verander. Niemand kry ’n boodskap nie, so sê asseblief vir die mense wat dien.", "Kushintsha lolu suku kuphela. Akekho othunyelelwa umlayezo, ngakho sicela utshele abakhonzayo.", "Kutshintsha lo mhla kuphela. Akukho mntu uthunyelelwa umyalezo, ngoko nceda uxelele abakhonzayo."],
    ["You can’t see who is serving, so no message goes from here. Please ask the church office to tell them.", "Jy kan nie sien wie dien nie, so geen boodskap gaan van hier af nie. Vra asseblief die kerkkantoor om hulle te laat weet.", "Awukwazi ukubona ukuthi ubani okhonzayo, ngakho awukho umlayezo ophuma lapha. Sicela ucele ihhovisi lebandla libatshele.", "Awukwazi ukubona ukuba ngubani okhonzayo, ngoko akukho myalezo uphuma apha. Nceda ucele iofisi yecawa ibaxelele."],
    ["Those you add can also set service dates (Rosters → Service dates).", "Dié wat jy byvoeg, kan ook diensdatums stel (Roosters → Diensdatums).", "Labo obengezayo bangabeka nezinsuku zezinkonzo (Izinhlelo → Izinsuku zezinkonzo).", "Abo ubongezayo banokumisela nemihla yeenkonzo (Uludwe → Imihla yeenkonzo)."],
    ["Upcoming Sundays and special services are added, changed and cancelled under Rosters → Service dates.", "Komende Sondae en spesiale dienste word onder Roosters → Diensdatums bygevoeg, verander en gekanselleer.", "AmaSonto nezinkonzo ezikhethekile ezizayo kwengezwa, kushintshwe futhi kukhanselwe ngaphansi kokuthi Izinhlelo → Izinsuku zezinkonzo.", "IiCawe neenkonzo ezikhethekileyo ezizayo zongezwa, zitshintshwe kwaye zirhoxiswe phantsi koLudwe → Imihla yeenkonzo."],
    ['Special', 'Spesiaal', 'Okukhethekile', 'Okhethekileyo'],
    ['Remove this service (and its roster)', 'Verwyder hierdie diens (en sy rooster)', 'Susa le nkonzo (nohlelo lwayo)', 'Susa le nkonzo (noludwe lwayo)'],
    ['Show fewer', 'Wys minder', 'Bonisa okumbalwa', 'Bonisa ezimbalwa'],
    ['Show all {n}', 'Wys al {n}', 'Bonisa konke okungu-{n}', 'Bonisa zonke ezi-{n}'],
    ['Stop holding a regular service…', 'Hou op om ’n gereelde diens te hou…', 'Yeka ukuba nenkonzo evamile…', 'Yeka ukubamba inkonzo eqhelekileyo…'],
    ['Remove these services', 'Verwyder hierdie dienste', 'Susa lezi zinkonzo', 'Susa ezi nkonzo'],
    ['For the next', 'Vir die volgende', 'Kwezi-', 'Kwi-'],
    ['4 weeks', '4 weke', 'amaviki angu-4', 'iiveki ezi-4'],
    ['8 weeks', '8 weke', 'amaviki angu-8', 'iiveki ezi-8'],
    ['13 weeks', '13 weke', 'amaviki angu-13', 'iiveki ezi-13'],
    ['Add these services', 'Voeg hierdie dienste by', 'Engeza lezi zinkonzo', 'Yongeza ezi nkonzo'],
    ['To the end of {months}', 'Tot die einde van {months}', 'Kuze kube sekupheleni kuka-{months}', 'Kude kube sekupheleni kuka-{months}'],   // needs a fluent speaker (zu, xh)
    ['Adds {n} {service} service, on {first}.', 'Voeg {n} {service}-diens by, op {first}.', 'Kwengeza inkonzo engu-{n} ye-{service}, ngo-{first}.', 'Yongeza inkonzo e-{n} ye-{service}, ngo-{first}.'],   // needs a fluent speaker (zu, xh)
    ['Adds {n} {service} services, from {first} to {last}.', 'Voeg {n} {service}-dienste by, van {first} tot {last}.', 'Kwengeza izinkonzo ezingu-{n} ze-{service}, kusukela ngo-{first} kuya ku-{last}.', 'Yongeza iinkonzo ezi-{n} ze-{service}, ukusukela ngo-{first} ukuya ku-{last}.'],   // needs a fluent speaker (zu, xh)
    ['Every date is already there.', 'Elke datum is reeds daar.', 'Zonke izinsuku sezikhona.', 'Yonke imihla sele ikhona.'],   // needs a fluent speaker (zu, xh)
    ['No services yet after {date}', 'Nog geen dienste na {date} nie', 'Azikabi bikho izinkonzo ngemva kuka-{date}', 'Akukabikho zinkonzo emva kuka-{date}'],   // needs a fluent speaker (zu, xh)
    ['Dates until {date} only', 'Datums slegs tot {date}', 'Izinsuku kuze kube ngu-{date} kuphela', 'Imihla kude kube ngu-{date} kuphela'],   // needs a fluent speaker (zu, xh)
    ['A special service', '’n Spesiale diens', 'Inkonzo ekhethekile', 'Inkonzo ekhethekileyo'],
    ['E.g. Maundy Thursday, Good Friday or Christmas Day. Choose one of the suggestions (the date is filled in) or type your own.', 'Bv. Witdonderdag, Goeie Vrydag of Kersdag. Kies een van die voorstelle (die datum word ingevul) of tik jou eie.', 'Isb. uLwesine Olungcwele, uLwesihlanu Oluhle noma uSuku lukaKhisimusi. Khetha esinye seziphakamiso (usuku luyagcwaliswa) noma ubhale okwakho.', 'Umz. uLwesine oNgcwele, uLwesihlanu oLungileyo okanye uMhla weKrisimesi. Khetha esinye sezindululo (umhla uyazaliswa) okanye ubhale owakho.'],
    ['e.g. Good Friday', 'bv. Goeie Vrydag', 'isb. uLwesihlanu Oluhle', 'umz. uLwesihlanu oLungileyo'],
    ['Departments like', 'Departemente soos', 'Iminyango efana na', 'Amasebe afana ne'],
    ['Add special service', 'Voeg spesiale diens by', 'Engeza inkonzo ekhethekile', 'Yongeza inkonzo ekhethekileyo'],
    ['Ideas by kind of church', 'Idees volgens soort kerk', 'Imibono ngohlobo lwebandla', 'Izimvo ngohlobo lwecawe'],
    ['{n} service added', '{n} diens bygevoeg', 'Inkonzo engu-{n} yengeziwe', 'Inkonzo e-{n} yongeziwe'],
    ['{n} services added', '{n} dienste bygevoeg', 'Izinkonzo ezingu-{n} zengeziwe', 'Iinkonzo ezi-{n} zongeziwe'],
    ['There are none of those from that date', 'Daar is niks daarvan vanaf daardie datum nie', 'Azikho lezo kusukela kulolo suku', 'Akukho zinjalo ukusukela kuloo mhla'],
    ['Remove {n} service?', 'Verwyder {n} diens?', 'Susa inkonzo engu-{n}?', 'Susa inkonzo e-{n}?'],
    ['Remove {n} services?', 'Verwyder {n} dienste?', 'Susa izinkonzo ezingu-{n}?', 'Susa iinkonzo ezi-{n}?'],
    ['{service} from {date}', '{service} vanaf {date}', '{service} kusukela ngo-{date}', '{service} ukusukela ngo-{date}'],
    ['Their rosters go too, and the people on them are no longer expected. This can’t be undone.', 'Hul roosters gaan ook, en die mense daarop word nie meer verwag nie. Dit kan nie ontdoen word nie.', 'Izinhlelo zazo nazo ziyahamba, futhi abantu abakuzo abasalindelwe. Lokhu akunakuhlehliswa.', 'Uludwe lwazo nalo luyahamba, kwaye abantu abakulo abasalindelwa. Oku akunakubuyiselwa.'],
    ['Remove {n} service', 'Verwyder {n} diens', 'Susa inkonzo engu-{n}', 'Susa inkonzo e-{n}'],
    ['Remove {n} services', 'Verwyder {n} dienste', 'Susa izinkonzo ezingu-{n}', 'Susa iinkonzo ezi-{n}'],
    ['Remove services', 'Verwyder dienste', 'Susa izinkonzo', 'Susa iinkonzo'],
    ['{n} service removed', '{n} diens verwyder', 'Inkonzo engu-{n} isusiwe', 'Inkonzo e-{n} isusiwe'],
    ['{n} services removed', '{n} dienste verwyder', 'Izinkonzo ezingu-{n} zisusiwe', 'Iinkonzo ezi-{n} zisusiwe'],
    ['Give the service a name, a date and a time', 'Gee die diens ’n naam, ’n datum en ’n tyd', 'Nika inkonzo igama, usuku nesikhathi', 'Nika inkonzo igama, umhla nexesha'],
    ['Choose a date from today on', 'Kies ’n datum van vandag af', 'Khetha usuku kusukela namuhla kuqhubeke', 'Khetha umhla ukusukela namhlanje'],
    ['There is already a service then', 'Daar is reeds ’n diens op daardie tyd', 'Sekuvele kunenkonzo ngaleso sikhathi', 'Sele ikhona inkonzo ngelo xesha'],
    ['{name} added – make its roster under Rosters', '{name} bygevoeg – maak sy rooster onder Roosters', 'I-{name} yengeziwe – yenza uhlelo lwayo ngaphansi kwe-Uhlelo lokusebenza', 'I-{name} yongeziwe – yenza uludwe lwayo phantsi kwe-Uludwe lomsebenzi'],
    ["Drag a department by its dots to change the order. It is the order on the roster too.", "Sleep ’n departement aan sy kolletjies om die volgorde te verander. Dit is ook die volgorde op die rooster.", "Donsa umnyango ngamachashazi awo ukuze ushintshe ukulandelana. Yikho nokulandelana ohlwini.", "Rhuqa isebe ngamachaphaza alo ukutshintsha ulandelelwano. Lukwalulo nakuluhlu."],
    ["Move {team}", "Skuif {team}", "Hambisa i-{team}", "Shukumisa i-{team}"],
    ["Drag to move, or use the arrow keys", "Sleep om te skuif, of gebruik die pyltjiesleutels", "Donsa ukuze uhambise, noma usebenzise okhiye bemicibisholo", "Rhuqa ukushukumisa, okanye usebenzise amaqhosha eentolo"],
    ["How people join", "Hoe mense aansluit", "Indlela abantu abajoyina ngayo", "Indlela abantu abajoyina ngayo"],
    ["How people join…", "Hoe mense aansluit…", "Indlela abantu abajoyina ngayo…", "Indlela abantu abajoyina ngayo…"],
    ["They ask first", "Hulle vra eers", "Bayacela kuqala", "Bayacela kuqala"],
    ["The department leader or roster coordinator says yes or not now.", "Die departementsleier of roosterkoördineerder sê ja of nie nou nie.", "Umholi womnyango noma umxhumanisi wohlelo uthi yebo noma hhayi manje.", "Inkokeli yesebe okanye umlungelelanisi woludwe uthi ewe okanye hayi ngoku."],
    ["Anyone can join", "Enigiemand kan aansluit", "Noma ubani angajoyina", "Nabani na unokujoyina"],
    ["They join at once, and the leader is told.", "Hulle sluit dadelik aan, en die leier word laat weet.", "Bajoyina ngaso leso sikhathi, bese umholi eyaziswa.", "Bajoyina kwangoko, inkokeli yaziswe."],
    ["Needs a child-protection check first", "Benodig eers ’n kinderbeskermingskontrole", "Kudingeka kuqale ukuhlolwa kokuvikelwa kwezingane", "Kufuneka kuqale uhlolo lokhuseleko lwabantwana"],
    ["People always have to ask for this role.", "Mense moet altyd vir hierdie rol vra.", "Abantu kufanele basicele njalo lesi sikhundla.", "Abantu kufuneka basicele rhoqo esi sikhundla."],
    ["Welcome to {role}! Three things to do:", "Welkom by {role}! Drie dinge om te doen:", "Siyakwamukela ku-{role}! Izinto ezintathu okufanele uzenze:", "Wamkelekile ku-{role}! Izinto ezintathu omawuzenze:"],
    ["Welcome sent", "Welkom gestuur", "Ukwamukelwa kuthunyelwe", "Ulwamkelo luthunyelwe"],
    ["Send a welcome", "Stuur ’n welkom", "Thumela ukwamukela", "Thumela ulwamkelo"],
    ["About your offer to serve", "Oor jou aanbod om te dien", "Mayelana nokuzinikela kwakho ukukhonza", "Malunga nokuzinikela kwakho ukukhonza"],
    ["Thank you for what you asked about {role}. The answer is: not now.", "Dankie vir wat jy oor {role} gevra het. Die antwoord is: nie nou nie.", "Siyabonga ngobukucelile mayelana ne-{role}. Impendulo ithi: hhayi manje.", "Enkosi ngento oyicelileyo malunga ne-{role}. Impendulo ithi: hayi ngoku."],
    ["{n} other person serving with you", "{n} ander persoon dien saam met jou", "Omunye umuntu ongu-{n} okhonza nawe", "Omnye umntu o-{n} okhonza nawe"],
    ["{n} others serving with you", "{n} ander dien saam met jou", "Abanye abangu-{n} abakhonza nawe", "Abanye aba-{n} abakhonza nawe"],
    ["your department", "jou departement", "umnyango wakho", "isebe lakho"],
    ["The roster will put them at the same service – not always in the same job.", "Die rooster sal hulle by dieselfde diens sit – nie altyd in dieselfde taak nie.", "Uhlelo luzobabeka enkonzweni efanayo – hhayi njalo emsebenzini ofanayo.", "Uludwe luza kubabeka kwinkonzo enye – hayi rhoqo kumsebenzi omnye."],
    ["Once a quarter (every 3 months or so)", "Een keer ’n kwartaal (so elke 3 maande)", "Kanye ngekota (cishe njalo ezinyangeni ezi-3)", "Kanye ngekota (malunga nyanga zonke ezi-3)"],
    ["Taking a break for now", "Vat vir eers ’n blaaskans", "Ngiphumule okwamanje", "Ndiphumle okwangoku"],
    ["Someone else is serving", "Iemand anders dien", "Omunye uyakhonza", "Omnye uyakhonza"],
    ["You asked for a break here.", "Jy het hier vir ’n blaaskans gevra.", "Ucele ukuphumula lapha.", "Ucele ukuphumla apha."],
    ["I’d like a break for now", "Ek wil graag vir eers ’n blaaskans hê", "Ngingathanda ukuphumula okwamanje", "Ndingathanda ukuphumla okwangoku"],
    ["You stay in the department, but aren’t asked until you change this back.", "Jy bly in die departement, maar word nie gevra totdat jy dit terugverander nie.", "Uhlala emnyangweni, kodwa awucelwa uze ukushintshe lokhu.", "Uhlala kwisebe, kodwa awucelwa ude uyitshintshe le nto."],
    ["Are you away soon?", "Is jy binnekort weg?", "Ingabe uzobe ungekho maduze?", "Ingaba uza kungabikho kungekudala?"],
    ["They’ve asked {name} to take their place.", "Hulle het {name} gevra om hul plek in te neem.", "Bacele u-{name} ukuba athathe indawo yabo.", "Bacele u-{name} ukuba athathe indawo yabo."],
    ["Can’t make it?", "Kan jy nie kom nie?", "Awukwazi ukufika?", "Awukwazi ukufika?"],
    ["Ask {name}", "Vra {name}", "Cela u-{name}", "Cela u-{name}"],
    ["Ask them", "Vra hulle", "Bacele", "Bacele"],
    ["Can you take my place?", "Kan jy my plek inneem?", "Ungathatha indawo yami?", "Ungathatha indawo yam?"],
    ["{name} can’t make it and asks if you could take their place:", "{name} kan nie kom nie en vra of jy hul plek kan inneem:", "U-{name} akakwazi ukufika futhi ubuza ukuthi ungathatha indawo yakhe yini:", "U-{name} akakwazi ukufika kwaye ubuza ukuba ungathatha indawo yakhe:"],
    ["{name} will take your place", "{name} sal jou plek inneem", "U-{name} uzothatha indawo yakho", "U-{name} uza kuthatha indawo yakho"],
    ["{name} can’t take your place", "{name} kan nie jou plek inneem nie", "U-{name} akakwazi ukuthatha indawo yakho", "U-{name} akakwazi ukuthatha indawo yakho"],
    ["{name} will take your place:", "{name} sal jou plek inneem:", "U-{name} uzothatha indawo yakho:", "U-{name} uza kuthatha indawo yakho:"],
    ["{name} can’t take your place. You could ask someone else on Me → Serving:", "{name} kan nie jou plek inneem nie. Jy kan iemand anders vra op Ek → Dien:", "U-{name} akakwazi ukuthatha indawo yakho. Ungacela omunye ku-Mina → Ukukhonza:", "U-{name} akakwazi ukuthatha indawo yakho. Ungacela omnye ku-Mna → Ukukhonza:"],
    ["{name} is taking {other}’s place", "{name} neem {other} se plek in", "U-{name} uthatha indawo ka-{other}", "U-{name} uthatha indawo ka-{other}"],
    ["{name} is taking {other}’s place:", "{name} neem {other} se plek in:", "U-{name} uthatha indawo ka-{other}:", "U-{name} uthatha indawo ka-{other}:"],
    // Two people swap their dates (js/store.js swapAsk…, js/notes.js swapApart)
    ["That date has just changed. Please choose again.", "Daardie datum het pas verander. Kies asseblief weer.", "Lolo suku lusanda kushintsha. Sicela ukhethe futhi.", "Loo mhla usandul’ ukutshintsha. Nceda ukhethe kwakhona."],   // needs a fluent speaker
    ["This request is no longer open.", "Hierdie versoek is nie meer oop nie.", "Lesi sicelo asisavuliwe.", "Esi sicelo asisavulekanga."],   // needs a fluent speaker
    ["You can’t take that date.", "Jy kan nie daardie datum neem nie.", "Awukwazi ukuthatha lolo suku.", "Awukwazi ukuthatha loo mhla."],   // needs a fluent speaker
    ["After the swap:", "Ná die ruil:", "Ngemva kokushintshisana:", "Emva kokutshintshisana:"],   // needs a fluent speaker
    ["Can we swap dates?", "Kan ons datums ruil?", "Singashintshisana ngezinsuku?", "Singatshintshisana ngemihla?"],   // needs a fluent speaker
    ["{name} would like to swap dates with you. Please answer by {time}.", "{name} wil graag datums met jou ruil. Antwoord asseblief teen {time}.", "U-{name} ufisa ukushintshisana nawe ngezinsuku. Sicela uphendule ngaphambi kuka-{time}.", "U-{name} unqwenela ukutshintshisana nawe ngemihla. Nceda uphendule phambi ko-{time}."],   // needs a fluent speaker
    ["{name} has swapped dates with you", "{name} het datums met jou geruil", "U-{name} ushintshisane nawe ngezinsuku", "U-{name} utshintshisene nawe ngemihla"],   // needs a fluent speaker
    ["{name} and {other} have swapped dates", "{name} en {other} het datums geruil", "U-{name} no-{other} bashintshisane ngezinsuku", "U-{name} no-{other} batshintshisene ngemihla"],   // needs a fluent speaker
    ["{name} can’t swap", "{name} kan nie ruil nie", "U-{name} akakwazi ukushintshisana", "U-{name} akakwazi ukutshintshisana"],   // needs a fluent speaker
    ["{name} can’t swap dates with you. You still have:", "{name} kan nie datums met jou ruil nie. Jy het steeds:", "U-{name} akakwazi ukushintshisana nawe ngezinsuku. Usenalolu suku:", "U-{name} akakwazi ukutshintshisana nawe ngemihla. Usenalo mhla:"],   // needs a fluent speaker
    ["Please check: two people to keep apart", "Kyk asseblief: twee mense wat uitmekaar gehou word", "Sicela uhlole: abantu ababili okufanele bahlukaniswe", "Nceda ujonge: abantu ababini ekufuneka bahlulwe"],   // needs a fluent speaker
    ["{name} and {other} have swapped dates. Please look at {date}:", "{name} en {other} het datums geruil. Kyk asseblief na {date}:", "U-{name} no-{other} bashintshisane ngezinsuku. Sicela ubheke u-{date}:", "U-{name} no-{other} batshintshisene ngemihla. Nceda ujonge u-{date}:"],   // needs a fluent speaker
    // The screens for swapping dates (js/swap-ui.js, step 21)
    ["Which date could you do instead?", "Watter datum kan jy eerder doen?", "Yiluphi usuku ongakwazi ukulwenza esikhundleni salolu?", "Nguwuphi umhla onokuwenza endaweni yalo?"],   // needs a fluent speaker
    ["Your date: {date}", "Jou datum: {date}", "Usuku lwakho: {date}", "Umhla wakho: {date}"],   // needs a fluent speaker
    ["Nobody can swap with you for this date. Tap I can’t make it instead.", "Niemand kan vir hierdie datum met jou ruil nie. Tik eerder Ek kan nie.", "Akekho ongashintshisana nawe ngalolu suku. Thepha ku-Angeke ngikwazi esikhundleni salokho.", "Akukho mntu unokutshintshisana nawe ngalo mhla. Cofa u-Andizukwazi endaweni yoko."],   // needs a fluent speaker
    ["Swap with {name}?", "Ruil met {name}?", "Ushintshisane no-{name}?", "Utshintshisane no-{name}?"],   // needs a fluent speaker
    ["{name} will be asked. If {name} says yes, you serve on {yours} and {name} serves on {mine}.", "{name} sal gevra word. As {name} ja sê, dien jy op {yours} en {name} op {mine}.", "U-{name} uzocelwa. Uma u-{name} evuma, wena uzokhonza ngo-{yours}, u-{name} akhonze ngo-{mine}.", "U-{name} uza kucelwa. Ukuba u-{name} uyavuma, wena uza kukhonza ngo-{yours}, u-{name} akhonze ngo-{mine}."],   // needs a fluent speaker
    ["Then your department leader and the church office are told.", "Daarna word jou departementsleier en die kerkkantoor ingelig.", "Bese umholi womnyango wakho nehhovisi lebandla bayaziswa.", "Emva koko inkokeli yesebe lakho ne-ofisi yecawa bayaziswa."],   // needs a fluent speaker
    ["You are away that day.", "Jy is daardie dag weg.", "Uzobe ungekho ngalolo suku.", "Awuzubakho ngaloo mhla."],   // needs a fluent speaker
    ["You are taking a break from this position.", "Jy vat ’n blaaskans van hierdie posisie.", "Uphumule kulesi sikhundla.", "Uphumle kwesi sikhundla."],   // needs a fluent speaker
    ["You don’t serve at the {time} service.", "Jy dien nie by die {time}-diens nie.", "Awukhonzi enkonzweni ka-{time}.", "Awukhonzi kwinkonzo ka-{time}."],   // needs a fluent speaker
    ["You are already serving at that service.", "Jy dien reeds by daardie diens.", "Usuvele uyakhonza kuleyo nkonzo.", "Sele ukhonza kuloo nkonzo."],   // needs a fluent speaker
    ["You are already serving that day.", "Jy dien reeds daardie dag.", "Usuvele uyakhonza ngalolo suku.", "Sele ukhonza ngaloo mhla."],   // needs a fluent speaker
    ["You are still learning this position.", "Jy leer nog hierdie posisie.", "Usasifunda lesi sikhundla.", "Usasifunda esi sikhundla."],   // needs a fluent speaker
    ["You no longer serve in this position.", "Jy dien nie meer in hierdie posisie nie.", "Awusakhonzi kulesi sikhundla.", "Awusakhonzi kwesi sikhundla."],   // needs a fluent speaker
    ["You said you can’t come to that service.", "Jy het gesê jy kan nie na daardie diens kom nie.", "Uthe ngeke ukwazi ukuza kuleyo nkonzo.", "Uthe akuzukwazi ukuza kuloo nkonzo."],   // needs a fluent speaker
    ["That service is not taking place.", "Daardie diens vind nie plaas nie.", "Leyo nkonzo ayizukuba khona.", "Loo nkonzo ayizubakho."],   // needs a fluent speaker
    ["Done. You now serve on {date}.", "Klaar. Jy dien nou op {date}.", "Sekwenziwe. Manje usukhonza ngo-{date}.", "Kwenziwe. Ngoku ukhonza ngo-{date}."],   // needs a fluent speaker
    ["You said no thanks.", "Jy het nee dankie gesê.", "Uthe cha, ngiyabonga.", "Uthe hayi, enkosi."],   // needs a fluent speaker
    ["{name} asks to swap: you take {theirs}, {name} takes your {yours}.", "{name} vra om te ruil: jy neem {theirs}, {name} neem jou {yours}.", "U-{name} ucela ukushintshisana: wena uthatha u-{theirs}, u-{name} athathe u-{yours} wakho.", "U-{name} ucela ukutshintshisana: wena uthatha u-{theirs}, u-{name} athathe u-{yours} wakho."],   // needs a fluent speaker
    ["{name} would like to swap dates with you.", "{name} wil graag datums met jou ruil.", "U-{name} ufisa ukushintshisana nawe ngezinsuku.", "U-{name} unqwenela ukutshintshisana nawe ngemihla."],   // needs a fluent speaker
    ["Please answer by {time}.", "Antwoord asseblief teen {time}.", "Sicela uphendule ngaphambi kuka-{time}.", "Nceda uphendule phambi ko-{time}."],   // needs a fluent speaker
    ["Yes, swap", "Ja, ruil", "Yebo, shintshisana", "Ewe, tshintshisana"],   // needs a fluent speaker
    ["You asked {name} to swap – waiting for an answer.", "Jy het {name} gevra om te ruil – ons wag vir ’n antwoord.", "Ucele u-{name} ukuthi nishintshisane – silindele impendulo.", "Ucele u-{name} ukuba nitshintshisane – silindele impendulo."],   // needs a fluent speaker
    ["Your {yours} for {theirs}", "Jou {yours} vir {theirs}", "U-{yours} wakho ngo-{theirs}", "U-{yours} wakho ngo-{theirs}"],   // needs a fluent speaker
    ["Your swap request to {name} was taken back, because you are now away on {date}.", "Jou ruilversoek aan {name} is teruggetrek, omdat jy nou op {date} weg is.", "Isicelo sakho sokushintshisana ku-{name} sihoxisiwe, ngoba manje uzobe ungekho ngo-{date}.", "Isicelo sakho sokutshintshisana ku-{name} sirhoxisiwe, kuba ngoku awuzubakho ngo-{date}."],   // needs a fluent speaker
    ["Your swap request to {name} was taken back, because you are already serving on {date}.", "Jou ruilversoek aan {name} is teruggetrek, omdat jy reeds op {date} dien.", "Isicelo sakho sokushintshisana ku-{name} sihoxisiwe, ngoba usuvele uyakhonza ngo-{date}.", "Isicelo sakho sokutshintshisana ku-{name} sirhoxisiwe, kuba sele ukhonza ngo-{date}."],   // needs a fluent speaker
    ["Your swap request to {name} was taken back, because you are now taking a break.", "Jou ruilversoek aan {name} is teruggetrek, omdat jy nou ’n blaaskans vat.", "Isicelo sakho sokushintshisana ku-{name} sihoxisiwe, ngoba manje usaphumule.", "Isicelo sakho sokutshintshisana ku-{name} sirhoxisiwe, kuba ngoku usaphumle."],   // needs a fluent speaker
    ["Your swap request to {name} was taken back, because you don’t serve at that service.", "Jou ruilversoek aan {name} is teruggetrek, omdat jy nie by daardie diens dien nie.", "Isicelo sakho sokushintshisana ku-{name} sihoxisiwe, ngoba awukhonzi kuleyo nkonzo.", "Isicelo sakho sokutshintshisana ku-{name} sirhoxisiwe, kuba awukhonzi kuloo nkonzo."],   // needs a fluent speaker
    ["Your swap request to {name} was taken back, because you no longer serve in that position.", "Jou ruilversoek aan {name} is teruggetrek, omdat jy nie meer in daardie posisie dien nie.", "Isicelo sakho sokushintshisana ku-{name} sihoxisiwe, ngoba awusakhonzi kuleso sikhundla.", "Isicelo sakho sokutshintshisana ku-{name} sirhoxisiwe, kuba awusakhonzi kweso sikhundla."],   // needs a fluent speaker
    ["Your swap request to {name} was taken back, because you are still learning that position.", "Jou ruilversoek aan {name} is teruggetrek, omdat jy nog daardie posisie leer.", "Isicelo sakho sokushintshisana ku-{name} sihoxisiwe, ngoba usasifunda leso sikhundla.", "Isicelo sakho sokutshintshisana ku-{name} sirhoxisiwe, kuba usasifunda eso sikhundla."],   // needs a fluent speaker
    ["Your swap request to {name} was taken back, because you said you can’t come to that service.", "Jou ruilversoek aan {name} is teruggetrek, omdat jy gesê het jy kan nie na daardie diens kom nie.", "Isicelo sakho sokushintshisana ku-{name} sihoxisiwe, ngoba uthe ngeke ukwazi ukuza kuleyo nkonzo.", "Isicelo sakho sokutshintshisana ku-{name} sirhoxisiwe, kuba uthe akuzukwazi ukuza kuloo nkonzo."],   // needs a fluent speaker
    ["Your swap request to {name} was taken back, because that service is not taking place.", "Jou ruilversoek aan {name} is teruggetrek, omdat daardie diens nie plaasvind nie.", "Isicelo sakho sokushintshisana ku-{name} sihoxisiwe, ngoba leyo nkonzo ayizukuba khona.", "Isicelo sakho sokutshintshisana ku-{name} sirhoxisiwe, kuba loo nkonzo ayizubakho."],   // needs a fluent speaker
    ["Your swap request to {name} was taken back, because you said you can’t make your own date.", "Jou ruilversoek aan {name} is teruggetrek, omdat jy gesê het jy kan nie jou eie datum doen nie.", "Isicelo sakho sokushintshisana ku-{name} sihoxisiwe, ngoba uthe ngeke ukwazi ukulwenza usuku lwakho.", "Isicelo sakho sokutshintshisana ku-{name} sirhoxisiwe, kuba uthe akuzukwazi ukuwenza umhla wakho."],   // needs a fluent speaker
    ["Your swap request to {name} was taken back, because someone else has one of the two dates now.", "Jou ruilversoek aan {name} is teruggetrek, omdat iemand anders nou een van die twee datums het.", "Isicelo sakho sokushintshisana ku-{name} sihoxisiwe, ngoba omunye umuntu manje unolunye lwalezi zinsuku ezimbili.", "Isicelo sakho sokutshintshisana ku-{name} sirhoxisiwe, kuba omnye umntu ngoku unomnye wale mihla mibini."],   // needs a fluent speaker
    ["Your swap request to {name} was taken back.", "Jou ruilversoek aan {name} is teruggetrek.", "Isicelo sakho sokushintshisana ku-{name} sihoxisiwe.", "Isicelo sakho sokutshintshisana ku-{name} sirhoxisiwe."],   // needs a fluent speaker
    ["You swapped this date with {name}.", "Jy het hierdie datum met {name} geruil.", "Ushintshisane no-{name} ngalolu suku.", "Utshintshisane no-{name} ngalo mhla."],   // needs a fluent speaker
    ["Open {date}", "Maak {date} oop", "Vula u-{date}", "Vula u-{date}"],   // needs a fluent speaker
    ["{name} may be overcommitted: {why}", "{name} is moontlik oorlaai: {why}", "U-{name} kungenzeka ulayishwe kakhulu: {why}", "U-{name} usenokuba uthwaliswe kakhulu: {why}"],   // needs a fluent speaker
    ["See the date", "Sien die datum", "Bona usuku", "Bona umhla"],   // needs a fluent speaker
    ["{n} person asks to swap dates with you", "{n} mens vra om datums met jou te ruil", "Umuntu o-{n} ucela ukushintshisana nawe ngezinsuku", "Umntu o-{n} ucela ukutshintshisana nawe ngemihla"],   // needs a fluent speaker
    ["{n} people ask to swap dates with you", "{n} mense vra om datums met jou te ruil", "Abantu abangu-{n} bacela ukushintshisana nawe ngezinsuku", "Abantu abangu-{n} bacela ukutshintshisana nawe ngemihla"],   // needs a fluent speaker
    ["Please check a swap: two people to keep apart", "Kyk asseblief na ’n ruil: twee mense wat uitmekaar gehou word", "Sicela uhlole ukushintshisana: abantu ababili okufanele bahlukaniswe", "Nceda ujonge utshintshiselwano: abantu ababini ekufuneka bahlulwe"],   // needs a fluent speaker
    ["People may swap dates between themselves", "Mense mag datums onder mekaar ruil", "Abantu bangashintshisana ngezinsuku ngokwabo", "Abantu banokutshintshisana ngemihla ngokwabo"],   // needs a fluent speaker
    ["Someone can ask another person in the same position to swap dates. It happens when that person says yes, and the department leader and the church office are told.", "Iemand kan ’n ander persoon in dieselfde posisie vra om datums te ruil. Dit gebeur wanneer daardie persoon ja sê, en die departementsleier en die kerkkantoor word ingelig.", "Umuntu angacela omunye osesikhundleni esifanayo ukuthi bashintshisane ngezinsuku. Kwenzeka lapho lowo muntu evuma, futhi umholi womnyango nehhovisi lebandla bayaziswa.", "Umntu angacela omnye okwisikhundla esifanayo ukuba batshintshisane ngemihla. Kwenzeka xa loo mntu evuma, kwaye inkokeli yesebe ne-ofisi yecawa bayaziswa."],   // needs a fluent speaker
    ["Your request was taken back.", "Jou versoek is teruggetrek.", "Isicelo sakho sihoxisiwe.", "Isicelo sakho sirhoxisiwe."],   // needs a fluent speaker
    ["{name} asks if you can take their place", "{name} vra of jy hul plek kan inneem", "U-{name} ubuza ukuthi ungathatha indawo yakhe yini", "U-{name} ubuza ukuba ungathatha indawo yakhe"],
    ["Sorry, I can’t", "Jammer, ek kan nie", "Uxolo, angikwazi", "Uxolo, andikwazi"],
    ["Yes, I’ll do it", "Ja, ek sal dit doen", "Yebo, ngizokwenza", "Ewe, ndiza kuyenza"],
    ["You’re serving", "Jy dien", "Uyakhonza", "Uyakhonza"],
    ["You asked {name} to take your place – waiting for their answer.", "Jy het {name} gevra om jou plek in te neem – ons wag vir hul antwoord.", "Ucele u-{name} ukuthi athathe indawo yakho – silindele impendulo yakhe.", "Ucele u-{name} ukuba athathe indawo yakho – silindele impendulo yakhe."],
    ["{name} is taking your place.", "{name} neem jou plek in.", "U-{name} uthatha indawo yakho.", "U-{name} uthatha indawo yakho."],
    ["{name} can’t take your place.", "{name} kan nie jou plek inneem nie.", "U-{name} akakwazi ukuthatha indawo yakho.", "U-{name} akakwazi ukuthatha indawo yakho."],
    ["Planning the roster for {dates}", "Beplanning van die rooster vir {dates}", "Kuhlelwa uhlelo lwe-{dates}", "Kucwangciswa uludwe lwe-{dates}"],
    ["Thank you – you said you’re free.", "Dankie – jy het gesê jy is vry.", "Siyabonga – uthe ukhululekile.", "Enkosi – uthe ukhululekile."],
    ["Thank you – your days away are noted.", "Dankie – jou dae weg is aangeteken.", "Siyabonga – izinsuku ongekho ngazo ziqoshiwe.", "Enkosi – iintsuku ongekho ngazo ziqatshelwe."],
    ["Are you away on any Sundays then? Please tell us before the roster is made.", "Is jy dan op enige Sondae weg? Laat weet ons asseblief voordat die rooster gemaak word.", "Ingabe uzobe ungekho noma yimaphi amaSonto ngaleso sikhathi? Sicela usazise ngaphambi kokuba uhlelo lwenziwe.", "Ingaba akuyi kubakho nangaziphi na iiCawa ngelo xesha? Nceda usazise ngaphambi kokuba uludwe lwenziwe."],
    ["I’m free – no days away", "Ek is vry – geen dae weg nie", "Ngikhululekile – azikho izinsuku engingekho ngazo", "Ndikhululekile – akukho ntsuku ndingekho ngazo"],
    ["Reminder: are you away soon?", "Herinnering: is jy binnekort weg?", "Isikhumbuzo: ingabe uzobe ungekho maduze?", "Isikhumbuzo: ingaba uza kungabikho kungekudala?"],
    ["We’re planning the roster for {dates}. Are you away on any Sundays then? Open Me → Serving to add your days away, or tap “I’m free”.", "Ons beplan die rooster vir {dates}. Is jy dan op enige Sondae weg? Maak Ek → Dien oop om jou dae weg by te voeg, of tik op “Ek is vry”.", "Sihlela uhlelo lwe-{dates}. Ingabe uzobe ungekho noma yimaphi amaSonto ngaleso sikhathi? Vula u-Mina → Ukukhonza ukuze ufake izinsuku ongekho ngazo, noma uthephe “Ngikhululekile”.", "Sicwangcisa uludwe lwe-{dates}. Ingaba akuyi kubakho nangaziphi na iiCawa ngelo xesha? Vula u-Mna → Ukukhonza ukuze wongeze iintsuku ongekho ngazo, okanye ucofe “Ndikhululekile”."],
    ["Days away for {dates}", "Dae weg vir {dates}", "Izinsuku ongekho ngazo ze-{dates}", "Iintsuku ongekho ngazo ze-{dates}"],
    ["{n} of {all} answered", "{n} van {all} het geantwoord", "{n} kwabangu-{all} baphendulile", "{n} kwaba-{all} baphendule"],
    ["{free} free, {away} away", "{free} vry, {away} weg", "{free} bakhululekile, {away} abekho", "{free} bakhululekile, {away} abekho"],
    ["Remind the others", "Herinner die ander", "Khumbuza abanye", "Khumbuza abanye"],
    ["{n} hasn’t answered yet", "{n} het nog nie geantwoord nie", "{n} akakaphenduli", "{n} akakaphenduli"],
    ["{n} haven’t answered yet", "{n} het nog nie geantwoord nie", "{n} abakaphenduli", "{n} abakaphenduli"],
    ["Ask who’s away…", "Vra wie weg is…", "Buza ukuthi ubani ongekho…", "Buza ukuba ngubani ongekhoyo…"],
    ["Ask who’s away", "Vra wie weg is", "Buza ukuthi ubani ongekho", "Buza ukuba ngubani ongekhoyo"],
    ["{n} taking a break", "{n} vat ’n blaaskans", "{n} baphumule", "{n} baphumle"],
    ["would like a break from {where} for now (staying in the department)", "wil vir eers ’n blaaskans van {where} hê (bly in die departement)", "angathanda ukuphumula ku-{where} okwamanje (esala emnyangweni)", "angathanda ukuphumla ku-{where} okwangoku (esahleli kwisebe)"],
    ["Are you away between {dates}? Tell the church office", "Is jy tussen {dates} weg? Laat weet die kerkkantoor", "Ingabe awukho phakathi kuka-{dates}? Yazisa ihhovisi lebandla", "Ingaba akukho phakathi kwe-{dates}? Yazisa i-ofisi yecawa"],
    ["{n} person asks if you can take their place", "{n} persoon vra of jy hul plek kan inneem", "Umuntu ongu-{n} ubuza ukuthi ungathatha indawo yakhe", "Umntu o-{n} ubuza ukuba ungathatha indawo yakhe"],
    ["{n} people ask if you can take their place", "{n} mense vra of jy hul plek kan inneem", "Abantu abangu-{n} babuza ukuthi ungathatha indawo yabo", "Abantu aba-{n} babuza ukuba ungathatha indawo yabo"],
    ["Thanks – we’ve asked {name}", "Dankie – ons het {name} gevra", "Siyabonga – sicele u-{name}", "Enkosi – sicele u-{name}"],
    ["Before you fill the roster: everyone serving in a department is asked to add their days away, or say they’re free.", "Voordat jy die rooster invul: almal wat in ’n departement dien, word gevra om hul dae weg by te voeg, of te sê hulle is vry.", "Ngaphambi kokugcwalisa uhlelo: wonke umuntu okhonza emnyangweni uyacelwa ukuba afake izinsuku angekho ngazo, noma athi ukhululekile.", "Phambi kokuzalisa uludwe: wonke umntu okhonza kwisebe uyacelwa ukuba ongeze iintsuku angekho ngazo, okanye athi ukhululekile."],
    ["{n} volunteer will be asked in Messages", "{n} vrywilliger sal in Boodskappe gevra word", "Ivolontiya elingu-{n} lizobuzwa ku-Imilayezo", "Ivolontiya eli-{n} liza kubuzwa kwi-Imiyalezo"],
    ["{n} volunteers will be asked in Messages", "{n} vrywilligers sal in Boodskappe gevra word", "Amavolontiya angu-{n} azobuzwa ku-Imilayezo", "Amavolontiya a-{n} aza kubuzwa kwi-Imiyalezo"],
    ["Choose the first and last day.", "Kies die eerste en laaste dag.", "Khetha usuku lokuqala nolokugcina.", "Khetha umhla wokuqala nowokugqibela."],
    ["Nobody serving in a department can sign in to Church & Trellis yet.", "Niemand wat in ’n departement dien, kan nog by Church & Trellis aanmeld nie.", "Akekho okhonza emnyangweni ongangena ku-Church & Trellis okwamanje.", "Akukho mntu okhonza kwisebe onokungena kwi-Church & Trellis okwangoku."],
    ["taking a break", "vat ’n blaaskans", "uphumule", "uphumle"],
    ["Not used at any service", "By geen diens gebruik nie", "Akusetshenziswa kunoma iyiphi inkonzo", "Akusetyenziswa kuyo nayiphi na inkonzo"],
    ["Needed at: {services}", "Nodig by: {services}", "Kuyadingeka ku: {services}", "Kuyafuneka ku: {services}"],
    ["Communion services only", "Slegs nagmaaldienste", "Ezinkonzweni zeSidlo SeNkosi kuphela", "Kwiinkonzo zoMthendeleko kuphela"],
    ["{n} any week", "{n} enige week", "{n} noma yiliphi isonto", "{n} nayiphi na iveki"],
    ["{n} once a month", "{n} een keer ’n maand", "{n} kanye ngenyanga", "{n} kanye ngenyanga"],
    ["{n} backup", "{n} rugsteun", "{n} abasekeli", "{n} abaxhasi"],
    ["Each position, the services it’s needed at, and who can fill it.", "Elke posisie, die dienste waar dit nodig is, en wie dit kan vul.", "Isikhundla ngasinye, izinkonzo esidingeka kuzo, nokuthi ubani ongasigcwalisa.", "Isikhundla ngasinye, iinkonzo esifuneka kuzo, nokuba ngubani onokusizalisa."],
    ["Finish rearranging", "Klaar herrangskik", "Qeda ukuhlela kabusha", "Gqiba ukulungelelanisa kwakhona"],
    ["Show the departments for", "Wys die departemente vir", "Bonisa iminyango ye-", "Bonisa amasebe e-"],
    ["Every service", "Elke diens", "Zonke izinkonzo", "Zonke iinkonzo"],
    ["No positions are needed at the {service} service yet. Choose them under Set up → Services.", "Nog geen posisies is by die {service}-diens nodig nie. Kies hulle onder Stel op → Dienste.", "Azikho izikhundla ezidingekayo enkonzweni ye-{service} okwamanje. Zikhethe ngaphansi kwe-Setha → Izinkonzo.", "Akukho zikhundla zifunekayo kwinkonzo ye-{service} okwangoku. Zikhethe phantsi kwe-Seka → Iinkonzo."],
    ["{n} needed at each service", "{n} nodig by elke diens", "{n} kudingeka enkonzweni ngayinye", "{n} kufuneka kwinkonzo nganye"],
    ["{n} needed at the {service} service", "{n} nodig by die {service}-diens", "{n} kudingeka enkonzweni ye-{service}", "{n} kufuneka kwinkonzo ye-{service}"],
    ["{n} at the {service} service", "{n} by die {service}-diens", "{n} enkonzweni ye-{service}", "{n} kwinkonzo ye-{service}"],
    ["{a}–{b} needed", "{a}–{b} nodig", "Kudingeka abangu-{a}–{b}", "Kufuneka aba-{a}–{b}"],
    ["Not at these services", "Nie by hierdie dienste nie", "Hhayi kulezi zinkonzo", "Akukho kwezi nkonzo"],
    ["No one at this service yet.", "Nog niemand by hierdie diens nie.", "Akekho kule nkonzo okwamanje.", "Akukabikho mntu kule nkonzo."],
    ["Services side by side", "Dienste langs mekaar", "Izinkonzo eceleni kwazo", "Iinkonzo ecaleni kwazo"],
    ["Side by side:", "Langs mekaar:", "Eceleni kwazo:", "Ecaleni kwazo:"],
    ["Show {n} service at a time", "Wys {n} diens op ’n slag", "Bonisa inkonzo engu-{n} ngesikhathi", "Bonisa inkonzo e-{n} ngexesha"],
    ["Show {n} services at a time", "Wys {n} dienste op ’n slag", "Bonisa izinkonzo ezingu-{n} ngesikhathi", "Bonisa iinkonzo ezi-{n} ngexesha"],
    ["<b>{n}</b> service", "<b>{n}</b> diens", "Inkonzo engu-<b>{n}</b>", "Inkonzo e-<b>{n}</b>"],
    ["<b>{n}</b> services", "<b>{n}</b> dienste", "Izinkonzo ezingu-<b>{n}</b>", "Iinkonzo ezi-<b>{n}</b>"],
    ["Fewer services", "Minder dienste", "Izinkonzo ezimbalwa", "Iinkonzo ezimbalwa"],
    ["More services", "Meer dienste", "Izinkonzo eziningi", "Iinkonzo ezingakumbi"],
    ["Fits your screen", "Pas op jou skerm", "Kulingana nesikrini sakho", "Kulingana nesikrini sakho"],
    ["Fit my screen", "Pas op my skerm", "Kulinganise nesikrini sami", "Kulungelelanise nesikrini sam"],
    ["1 month", "1 maand", "Inyanga e-1", "Inyanga e-1"],
    ["1 quarter", "1 kwartaal", "Ikota e-1", "Ikota e-1"],
    ["Every service is hidden. Tap one above to show it again.", "Elke diens is versteek. Tik op een hierbo om dit weer te wys.", "Zonke izinkonzo zifihliwe. Thepha eyodwa ngenhla ukuze uyibonise futhi.", "Zonke iinkonzo zifihliwe. Cofa enye ngentla ukuze uyibonise kwakhona."],
    ["Hide the {service} for now", "Versteek die {service} vir eers", "Fihla i-{service} okwamanje", "Fihla i-{service} okwangoku"],
    ["Show the {service} again", "Wys die {service} weer", "Bonisa i-{service} futhi", "Bonisa i-{service} kwakhona"],
    ["Hidden for now:", "Vir eers versteek:", "Kufihliwe okwamanje:", "Kufihliwe okwangoku:"],
    ["Show all", "Wys alles", "Bonisa konke", "Bonisa zonke"],
    ["Slide across to see more services", "Skuif dwars om meer dienste te sien", "Shelelisa uye eceleni ukuze ubone izinkonzo eziningi", "Tyibilikisa usiya ecaleni ukuze ubone iinkonzo ezingakumbi"],
    ["Move {team} up", "Skuif {team} op", "Hambisa i-{team} phezulu", "Shenxisa i-{team} phezulu"],
    ["Move {team} down", "Skuif {team} af", "Hambisa i-{team} phansi", "Shenxisa i-{team} ezantsi"],
    ["Move up", "Skuif op", "Hambisa phezulu", "Shenxisa phezulu"],
    ["Move down", "Skuif af", "Hambisa phansi", "Shenxisa ezantsi"],
    ["Join with another department…", "Voeg by ’n ander departement…", "Hlanganisa nomunye umnyango…", "Dibanisa nelinye isebe…"],
    ["Join with another department", "Voeg by ’n ander departement", "Hlanganisa nomunye umnyango", "Dibanisa nelinye isebe"],
    ["Delete department", "Skrap departement", "Susa umnyango", "Cima isebe"],
    ["More for {team}", "Meer vir {team}", "Okunye kwe-{team}", "Okungakumbi kwe-{team}"],
    ["Joining the departments…", "Voeg die departemente saam…", "Kuhlanganiswa iminyango…", "Kudityaniswa amasebe…"],
    ["{from} is now part of {to}", "{from} is nou deel van {to}", "I-{from} manje isiyingxenye ye-{to}", "I-{from} ngoku iyinxalenye ye-{to}"],
    ["Join {team} to", "Voeg {team} by", "Hlanganisa i-{team} ne", "Dibanisa i-{team} ne"],
    ["Its positions, the people on them and their place on the roster move across. A position with the same name is joined to the one already there, so nobody is listed twice. Then {team} is removed.", "Sy posisies, die mense daarop en hulle plek op die rooster skuif oor. ’n Posisie met dieselfde naam word saamgevoeg met die een wat reeds daar is, sodat niemand twee keer gelys word nie. Dan word {team} verwyder.", "Izikhundla zalo, abantu abakuzo nendawo yabo ohlelweni kuyadluliselwa. Isikhundla esinegama elifanayo sihlanganiswa nesikhona kakade, ukuze kungabikho muntu obhalwe kabili. Bese i-{team} iyasuswa.", "Izikhundla zalo, abantu abakuzo nendawo yabo kuludwe ziyafuduswa. Isikhundla esinegama elifanayo sidityaniswa nesele sikhona, ukuze kungabikho mntu udweliswe kabini. Emva koko i-{team} iyasuswa."],
    ["Join them", "Voeg hulle saam", "Bahlanganise", "Badibanise"],
    ["Add another time, or another campus or venue, under Settings → Church Services.", "Voeg nog ’n tyd, of nog ’n kampus of plek, by onder Instellings → Kerkdienste.", "Engeza esinye isikhathi, noma enye ikhampasi noma indawo, ngaphansi kwe-Izilungiselelo → Izinkonzo Zesonto.", "Yongeza elinye ixesha, okanye enye ikhampasi okanye indawo, phantsi kwe-Iisetingi → Iinkonzo zeCawe."],
    ['Away dates', 'Afwesigheidsdatums', 'Izinsuku ongekho ngazo', 'Imihla ongekho ngayo'],
    ['Your upcoming schedule. Please reply so the roster can be planned.', 'Jou komende rooster. Antwoord asseblief sodat die rooster beplan kan word.', 'Uhlelo lwakho oluzayo. Sicela uphendule ukuze uhlelo luhlelwe.', 'Uludwe lwakho oluzayo. Nceda uphendule ukuze uludwe lucwangciswe.'],
    ['My departments', 'My departemente', 'Iminyango yami', 'Amasebe am'],
    ['Not in a department yet – speak to the roster coordinator.', 'Nog nie in ’n departement nie – praat met die roosterkoördineerder.', 'Awukabi semnyangweni – khuluma nomhleli wohlelo.', 'Akukabikho kwisebe – thetha nomququzeleli woludwe.'],
    ['My away dates', 'My afwesigheidsdatums', 'Izinsuku zami engingekho ngazo', 'Imihla yam endingekho ngayo'],
    ['Reply to {n} serving request', 'Antwoord op {n} diensversoek', 'Phendula isicelo sokukhonza esingu-{n}', 'Phendula isicelo sokukhonza esisi-{n}'],
    ['Reply to {n} serving requests', 'Antwoord op {n} diensversoeke', 'Phendula izicelo zokukhonza ezingu-{n}', 'Phendula izicelo zokukhonza ezi-{n}'],
    ['{n} request to reply to', '{n} versoek om op te antwoord', 'Isicelo esi-{n} okufanele usiphendule', 'Isicelo esi-{n} ekufuneka usiphendule'],
    ['{n} requests to reply to', '{n} versoeke om op te antwoord', 'Izicelo ezingu-{n} okufanele uziphendule', 'Izicelo ezi-{n} ekufuneka uziphendule'],
    ['Your serving', 'Jou diens', 'Ukukhonza kwakho', 'Ukukhonza kwakho'],
    ['Families and friends who would like to serve at the same service.', 'Gesinne en vriende wat graag by dieselfde diens wil dien.', 'Imindeni nabangane abathanda ukukhonza enkonzweni efanayo.', 'Iintsapho nabahlobo abangathanda ukukhonza kwinkonzo enye.'],   // zu, xh: needs a fluent speaker
    ['Families and friends who want to serve at the same service – and people who mustn’t serve at the same time.', 'Gesinne en vriende wat by dieselfde diens wil dien – en mense wat nie gelyk mag dien nie.', 'Imindeni nabangane abafuna ukukhonza enkonzweni efanayo – nabantu okungafanele bakhonze ngesikhathi esisodwa.', 'Iintsapho nabahlobo abafuna ukukhonza kwinkonzo enye – nabantu ekungafanelekanga bakhonze ngexesha elinye.'],
    ['Ask to serve with someone', 'Vra om saam met iemand te dien', 'Cela ukukhonza nomunye umuntu', 'Cela ukukhonza nomnye umntu'],
    ['Serve together', 'Dien saam', 'Khonzani ndawonye', 'Khonzani kunye'],
    ['“Always” = rostered together or not at all (e.g. a family sharing a car). “When possible” = together when it works, otherwise separately.', '“Altyd” = saam op die rooster of glad nie (bv. ’n gesin wat ’n motor deel). “Wanneer moontlik” = saam as dit werk, anders apart.', '“Njalo” = bahlelwa ndawonye noma bangahlelwa nhlobo (isb. umndeni osebenzisa imoto eyodwa). “Uma kungenzeka” = ndawonye uma kulungile, uma kungenjalo ngokwehlukana.', '“Rhoqo” = bacwangciswa kunye okanye abacwangciswa kwaphela (umz. intsapho esebenzisa imoto enye). “Xa kunokwenzeka” = kunye xa kusebenza, kungenjalo ngokwahlukeneyo.'],
    ['Keep apart', 'Hou apart', 'Bahlukanise', 'Bahlule'],
    ['Never rostered at the same service – e.g. parents taking turns with a baby.', 'Nooit by dieselfde diens op die rooster nie – bv. ouers wat beurte maak met ’n baba.', 'Abahlelwa nanini enkonzweni efanayo – isb. abazali abashintshanayo ngokunakekela ingane.', 'Abaze bacwangciswe kwinkonzo enye – umz. abazali abatshintshanayo ngokukhathalela usana.'],
    ['Always together', 'Altyd saam', 'Njalo ndawonye', 'Rhoqo kunye'],
    ['Together when possible', 'Saam wanneer moontlik', 'Ndawonye uma kungenzeka', 'Kunye xa kunokwenzeka'],
    ['You’re not in a serving group yet. Ask to serve with family or a friend, and the roster will keep you together.', 'Jy is nog nie in ’n diensgroep nie. Vra om saam met familie of ’n vriend te dien, en die rooster sal julle bymekaar hou.', 'Awukabi seqenjini lokukhonza. Cela ukukhonza nomndeni noma umngane, futhi uhlelo luzonigcina ndawonye.', 'Akukabikho kwiqela lokukhonza. Cela ukukhonza nentsapho okanye nomhlobo, kwaye uludwe luya kunigcina kunye.'],
    ['The roster will put them at the same service.', 'Die rooster sal hulle by dieselfde diens sit.', 'Uhlelo luzobabeka enkonzweni efanayo.', 'Uludwe luya kubabeka kwinkonzo enye.'],
    ['e.g. Naidoo family, or Sam & Kavi', 'bv. Naidoo-gesin, of Sam & Kavi', 'isb. umndeni wakwa-Naidoo, noma uSam noKavi', 'umz. intsapho yakwa-Naidoo, okanye uSam noKavi'],
    ['How important is it?', 'Hoe belangrik is dit?', 'Kubaluleke kangakanani?', 'Kubaluleke kangakanani?'],
    ['If one can’t serve, none of them are rostered that week.', 'As een nie kan dien nie, is niemand van hulle daardie week op die rooster nie.', 'Uma omunye engakwazi ukukhonza, akekho kubo ohlelwayo ngalelo sonto.', 'Ukuba omnye akakwazi ukukhonza, akukho namnye kubo ocwangciswayo ngaloo veki.'],
    ['Otherwise they can be rostered separately.', 'Anders kan hulle apart op die rooster geplaas word.', 'Uma kungenjalo bangahlelwa ngokwehlukana.', 'Kungenjalo banokucwangciswa ngokwahlukeneyo.'],
    ['(teen)', '(tiener)', '(osemusha)', '(ulutsha)'],
    ['Why – helps whoever does the roster', 'Hoekom – help wie ook al die rooster doen', 'Kungani – kusiza noma ngubani ohlela uhlelo', 'Kutheni – kunceda nabani na owenza uludwe'],
    ['Choose at least two people.', 'Kies ten minste twee mense.', 'Khetha okungenani abantu ababili.', 'Khetha ubuncinane abantu ababini.'],
    ['Saved – the roster will follow this from now on', 'Gestoor – die rooster sal dit van nou af volg', 'Kulondoloziwe – uhlelo luzokulandela lokhu kusukela manje', 'Kugciniwe – uludwe luya kulandela oku ukusukela ngoku'],
    ['Dates people can’t serve. Approved leave from the Leave app is included automatically.', 'Datums wanneer mense nie kan dien nie. Goedgekeurde verlof uit die Verlof-deel is outomaties ingesluit.', 'Izinsuku abantu abangeke bakwazi ukukhonza ngazo. Ikhefu elivunyiwe livela ngokwalo kusukela engxenyeni yeKhefu.', 'Imihla abantu abangakwaziyo ukukhonza ngayo. Ikhefu elivunyiweyo lifakwa ngokuzenzekelayo kwicandelo leKhefu.'],
    ['Add away dates', 'Voeg afwesigheidsdatums by', 'Engeza izinsuku ongekho ngazo', 'Yongeza imihla ongekho ngayo'],
    ['No one is away soon.', 'Niemand is binnekort weg nie.', 'Akekho ozobe engekho maduze.', 'Akukho mntu uza kungabikho kungekudala.'],
    ['Tick the days you can’t serve. For a longer time away, such as a holiday, add the dates. You won’t be put on the roster on those days.', 'Merk die dae wat jy nie kan dien nie. Vir ’n langer tyd weg, soos ’n vakansie, voeg die datums by. Jy sal nie op daardie dae op die rooster wees nie.', 'Maka izinsuku ongeke ukwazi ukukhonza ngazo. Ngesikhathi eside ongekho, njengeholide, engeza izinsuku. Ngeke ufakwe ohlwini kulezo zinsuku.', 'Phawula iintsuku ongakwaziyo ukukhonza ngazo. Ngexesha elide ongekho, njengeholide, yongeza imihla. Akusayi kufakwa kuludwe kwezo ntsuku.'],
    ['Days you can’t serve', 'Dae wat jy nie kan dien nie', 'Izinsuku ongeke ukwazi ukukhonza ngazo', 'Iintsuku ongakwaziyo ukukhonza ngazo'],
    ['Longer time away', 'Langer tyd weg', 'Isikhathi eside ongekho', 'Ixesha elide ongekho'],
    ['(e.g. a holiday)', '(bv. ’n vakansie)', '(isb. iholide)', '(umz. iholide)'],
    ['Add dates', 'Voeg datums by', 'Engeza izinsuku', 'Yongeza imihla'],
    ['Reason', 'Rede', 'Isizathu', 'Isizathu'],
    ['e.g. holiday', 'bv. vakansie', 'isb. iholide', 'umz. iholide'],
    ['To', 'Tot', 'Kuze kube', 'Ukuya'],
    ['Each stretch needs a first day, and the last day can’t be before it.', 'Elke tydperk het ’n eerste dag nodig, en die laaste dag kan nie daarvoor wees nie.', 'Isikhathi ngasinye sidinga usuku lokuqala, futhi usuku lokugcina alunakuba ngaphambi kwalo.', 'Ixesha ngalinye lifuna usuku lokuqala, kwaye usuku lokugqibela alunakuba phambi kwalo.'],
    ['Tick at least one day, or add a stretch.', 'Merk ten minste een dag, of voeg ’n tydperk by.', 'Maka okungenani usuku olulodwa, noma wengeze isikhathi.', 'Phawula ubuncinane usuku olunye, okanye wongeze ixesha.'],
    // away-already-rostered (13c): isiZulu, isiXhosa and Sesotho (js/lang/st.js) // needs a fluent speaker
    ['{n} away date saved – you won’t be asked on those days', '{n} afwesigheidsdatum gestoor – jy sal nie op daardie dae gevra word nie', 'Usuku olu-{n} ongekho ngalo lulondoloziwe – ngeke ucelwe ngalezo zinsuku', 'Umhla o-{n} ongekho ngawo ugciniwe – awuyi kucelwa ngaloo mihla'],   // needs a fluent speaker
    ['{n} away dates saved – you won’t be asked on those days', '{n} afwesigheidsdatums gestoor – jy sal nie op daardie dae gevra word nie', 'Izinsuku ezingu-{n} ongekho ngazo zilondoloziwe – ngeke ucelwe ngalezo zinsuku', 'Imihla ema-{n} ongekho ngayo igciniwe – awuyi kucelwa ngaloo mihla'],   // needs a fluent speaker
    ['{n} away date saved – they won’t be asked on those days', '{n} afwesigheidsdatum gestoor – die persoon sal nie op daardie dae gevra word nie', 'Usuku olu-{n} angekho ngalo lulondoloziwe – ngeke acelwe ngalezo zinsuku', 'Umhla o-{n} angekho ngawo ugciniwe – akayi kucelwa ngaloo mihla'],   // needs a fluent speaker
    ['{n} away dates saved – they won’t be asked on those days', '{n} afwesigheidsdatums gestoor – die persoon sal nie op daardie dae gevra word nie', 'Izinsuku ezingu-{n} angekho ngazo zilondoloziwe – ngeke acelwe ngalezo zinsuku', 'Imihla ema-{n} angekho ngayo igciniwe – akayi kucelwa ngaloo mihla'],   // needs a fluent speaker
    ['You are already on the roster on one of these days', 'Jy is reeds op die rooster op een van hierdie dae', 'Usuvele usohlelweni ngolunye lwalezi zinsuku', 'Sele ukuludwe ngomnye wale mihla'],   // needs a fluent speaker
    ['You are already on the roster on {n} of these days', 'Jy is reeds op die rooster op {n} van hierdie dae', 'Usuvele usohlelweni ngezinsuku ezingu-{n} kulezi', 'Sele ukuludwe ngemihla ema-{n} kule'],   // needs a fluent speaker
    ['Days away stop new requests. These ones stay until you answer.', 'Afwesigheidsdae keer nuwe versoeke. Hierdie bly totdat jy antwoord.', 'Izinsuku ongekho ngazo zivimba izicelo ezintsha. Lezi zisala uze uphendule.', 'Imihla ongekho ngayo inqanda izicelo ezitsha. Ezi zihlala de uphendule.'],   // needs a fluent speaker
    ['I’ll still come', 'Ek kom steeds', 'Ngisazofika', 'Ndisaza kuza'],   // needs a fluent speaker
    ['on the roster', 'op die rooster', 'usohlelweni', 'ukuluhlu'],   // needs a fluent speaker
    ['Roster', 'Rooster', 'Uhlelo', 'Uludwe'],
    ['Who is serving at each service. Families and friends who asked to serve together are kept together.', 'Wie by elke diens dien. Gesinne en vriende wat gevra het om saam te dien, word bymekaar gehou.', 'Ukuthi ngubani okhonzayo enkonzweni ngayinye. Imindeni nabangane abacele ukukhonza ndawonye bagcinwa ndawonye.', 'Ngubani okhonzayo kwinkonzo nganye. Iintsapho nabahlobo abacele ukukhonza kunye bagcinwa kunye.'],
    ['Earlier services', 'Vroeër dienste', 'Izinkonzo zangaphambili', 'Iinkonzo zangaphambili'],
    ['Earlier', 'Vroeër', 'Ngaphambili', 'Ngaphambili'],
    ['Later services', 'Later dienste', 'Izinkonzo ezilandelayo', 'Iinkonzo ezilandelayo'],
    ['Later', 'Later', 'Kamuva', 'Kamva'],
    ['Fill the gaps for me', 'Vul die gapings vir my', 'Ngigcwalisela izikhala', 'Ndizalisele izithuba'],
    ['Also asks people who only help in emergencies', 'Vra ook mense wat net in noodgevalle help', 'Ibuye ibuze abantu abasiza kuphela ezimeni eziphuthumayo', 'Ikwabuza nabantu abanceda kuphela kwiimeko zikaxakeka'],
    ['A friendly nudge in Messages', '’n Vriendelike herinnering in Boodskappe', 'Isikhumbuzo esinobungane kuMilayezo', 'Isikhumbuzo esinobubele kwiMiyalezo'],
    ['Before you fill the roster', 'Voordat jy die rooster invul', 'Ngaphambi kokuba ugcwalise uhlelo', 'Phambi kokuba uzalise uludwe'],
    ['Emergency fill', 'Noodinvulling', 'Ukugcwalisa esimweni esiphuthumayo', 'Ukuzalisa kwimeko kaxakeka'],
    ['Emergency-only volunteers are included in these suggestions.', 'Vrywilligers vir noodgevalle is by hierdie voorstelle ingesluit.', 'Amavolontiya ezimo eziphuthumayo afakiwe kulezi ziphakamiso.', 'Amavolontiya angxamisekileyo aqukiwe kwezi zindululo.'],
    ['Emergency-only volunteers are included. Use this only to cover an emergency.', 'Vrywilligers vir noodgevalle is ingesluit. Gebruik dit net vir ’n noodgeval.', 'Amavolontiya ezimo eziphuthumayo afakiwe. Sebenzisa lokhu kuphela esimweni esiphuthumayo.', 'Amavolontiya angxamisekileyo aqukiwe. Sebenzisa oku kuphela xa kukho imeko kaxakeka.'],
    ['Only available in emergencies', 'Slegs beskikbaar in noodgevalle', 'Atholakala kuphela ezimweni eziphuthumayo', 'Afumaneka kuphela kwiimeko ezingxamisekileyo'],
    ['Emergency-only volunteer', 'Vrywilliger vir noodgevalle', 'Ivolontiya lezimo eziphuthumayo', 'Ivolontiya likaxakeka'],
    ['Show emergency helpers', 'Wys noodhelpers', 'Bonisa abasizi bezimo eziphuthumayo', 'Bonisa abancedisi abangxamisekileyo'],
    ['Show regular volunteers', 'Wys gewone vrywilligers', 'Bonisa amavolontiya avamile', 'Bonisa amavolontiya aqhelekileyo'],
    ['Emergency volunteer', 'Noodvrywilliger', 'Ivolontiya lesimo esiphuthumayo', 'Ivolontiya elingxamisekileyo'],
    ['only available in emergencies', 'slegs beskikbaar in noodgevalle', 'atholakala kuphela ezimweni eziphuthumayo', 'afumaneka kuphela kwiimeko ezingxamisekileyo'],
    ['{n} suggestion', '{n} voorstel', 'Isiphakamiso esingu-{n}', 'Isindululo esi-{n}'],
    ['{n} suggestions', '{n} voorstelle', 'Iziphakamiso ezingu-{n}', 'Izindululo ezi-{n}'],
    ['shown with a dashed border. Families and friends are kept together, people who are away are skipped, and scheduling is shared fairly.', 'met ’n stippelrand gewys. Gesinne en vriende word bymekaar gehou, mense wat weg is word oorgeslaan, en die roostering word regverdig verdeel.', 'kuboniswe ngomugqa wamachashazi. Imindeni nabangane bagcinwa ndawonye, abantu abangekho bayeqiwa, futhi ukuhlela kwabiwa ngokulinganayo.', 'kuboniswe ngomgca wamachaphaza. Iintsapho nabahlobo bagcinwa kunye, abantu abangekhoyo bayatsitywa, kwaye ukucwangciswa kwabelwana ngokulinganayo.'],
    ['Hover or tap a suggestion to see why.', 'Beweeg oor of tik op ’n voorstel om te sien hoekom.', 'Beka isikhombi noma uthinte isiphakamiso ukuze ubone ukuthi kungani.', 'Beka isalathisi okanye uchukumise isindululo ukuze ubone isizathu.'],
    ['{n} slot still can’t be filled', '{n} plek kan nog nie gevul word nie', 'Isikhala esingu-{n} asikakwazi ukugcwaliswa', 'Isithuba esi-{n} asikakwazi ukuzaliswa'],
    ['{n} slots still can’t be filled', '{n} plekke kan nog nie gevul word nie', 'Izikhala ezingu-{n} azikakwazi ukugcwaliswa', 'Izithuba ezi-{n} azikakwazi ukuzaliswa'],
    ['see below.', 'sien hieronder.', 'bona ngezansi.', 'jonga ngezantsi.'],
    ['Keep these and ask people', 'Hou hierdie en vra die mense', 'Gcina lezi bese ubuza abantu', 'Gcina ezi uze ubuze abantu'],
    ['Discard', 'Gooi weg', 'Lahla', 'Lahla'],
    ['Please check', 'Kyk asseblief', 'Sicela uhlole', 'Nceda ujonge'],
    ['Waiting for a reply', 'Wag vir ’n antwoord', 'Kulindwe impendulo', 'Kulindelwe impendulo'],
    ['Suggestion', 'Voorstel', 'Isiphakamiso', 'Isindululo'],
    ['Gap', 'Gaping', 'Isikhala', 'Isithuba'],
    ['Position', 'Posisie', 'Isikhundla', 'Isikhundla'],
    ['Not at {time}', 'Nie om {time} nie', 'Akukho ngo-{time}', 'Akukho ngo-{time}'],
    ['Add someone', 'Voeg iemand by', 'Engeza umuntu', 'Yongeza umntu'],
    ['Why some slots are still empty', 'Hoekom sommige plekke nog leeg is', 'Kungani ezinye izikhala zisengenalutho', 'Kutheni ezinye izithuba zisengenanto'],
    ['{n} more needed', 'Nog {n} nodig', 'Kusadingeka abangu-{n}', 'Kusafuneka aba-{n}'],
    ['Add more people to this position, or ask someone directly with “+ Add someone”.', 'Voeg meer mense by hierdie posisie, of vra iemand direk met “+ Voeg iemand by”.', 'Engeza abantu abaningi kulesi sikhundla, noma ubuze umuntu ngqo ngokuthi “+ Engeza umuntu”.', 'Yongeza abantu abaninzi kwesi sikhundla, okanye ubuze umntu ngqo ngokuthi “+ Yongeza umntu”.'],
    ['This is a suggestion. Keep the suggestions to ask them.', 'Dit is ’n voorstel. Hou die voorstelle om hulle te vra.', 'Lesi yisiphakamiso. Gcina iziphakamiso ukuze ubabuze.', 'Esi sisindululo. Gcina izindululo ukuze ubabuze.'],
    ['Remove suggestion', 'Verwyder voorstel', 'Susa isiphakamiso', 'Susa isindululo'],
    ["Sorry – you’re no longer needed for this:", "Jammer – jy is nie meer nodig vir dit nie:", "Uxolo – awusadingeki kulokhu:", "Uxolo – akusafuneki kule nto:"],
    ["{name} has been told they’re no longer needed", "{name} is laat weet dat hulle nie meer nodig is nie", "U-{name} wazisiwe ukuthi akasadingeki", "U-{name} wazisiwe ukuba akasafuneki"],
    ["the message to {name} was taken back", "die boodskap aan {name} is teruggetrek", "umlayezo oya ku-{name} uhoxisiwe", "umyalezo oya ku-{name} urhoxisiwe"],
    ["Change person", "Verander persoon", "Shintsha umuntu", "Tshintsha umntu"],
    ["Instead of {name}. They’ll be told, and the new person is asked.", "In plaas van {name}. Hulle sal laat weet word, en die nuwe persoon word gevra.", "Esikhundleni sika-{name}. Bazokwaziswa, futhi umuntu omusha uzocelwa.", "Endaweni ka-{name}. Baya kwaziswa, kwaye umntu omtsha uyacelwa."],
    ["Taken off the roster", "Van die rooster afgehaal", "Kususiwe ohlelweni", "Kususiwe kuludwe"],
    ["Changed to {name} – waiting for their reply", "Verander na {name} – wag vir hul antwoord", "Kushintshelwe ku-{name} – kulindwe impendulo yakhe", "Kutshintshelwe ku-{name} – kulindelwe impendulo yakhe"],
    ["One fewer for {position}", "Een minder vir {position}", "Oyedwa ngaphansi ku-{position}", "Omnye ngaphantsi ku-{position}"],
    ["One more for {position}", "Een meer vir {position}", "Oyedwa ngaphezulu ku-{position}", "Omnye ngaphezulu ku-{position}"],
    ["Go to a date", "Gaan na ’n datum", "Iya osukwini", "Yiya kumhla"],
    ['Take off the roster', 'Haal van die rooster af', 'Susa ohlelweni', 'Susa kuludwe'],
    ['Mark “can’t make it”', 'Merk “kan nie kom nie”', 'Phawula ukuthi “angeke akwazi”', 'Phawula ukuthi “akanakukwazi”'],
    ['Mark accepted', 'Merk aanvaar', 'Phawula ukuthi kwamukelwe', 'Phawula ukuthi kwamkelwe'],
    ['Roster slot', 'Roosterplek', 'Indawo ohlelweni', 'Indawo kuludwe'],
    ['Already serving that day', 'Dien reeds daardie dag', 'Usevele ukhonza ngalolo suku', 'Sele ekhonza ngaloo mini'],
    ['Said no for that day', 'Het nee gesê vir daardie dag', 'Wenqabile ngalolo suku', 'Walile ngaloo mini'],
    ['Kept apart from someone already serving', 'Word apart gehou van iemand wat reeds dien', 'Uhlukaniswe nomuntu osevele ekhonza', 'Uhlulwe kumntu osele ekhonza'],
    ['Available', 'Beskikbaar', 'Uyatholakala', 'Uyafumaneka'],
    ['Not available', 'Nie beskikbaar nie', 'Akatholakali', 'Akafumaneki'],
    ['No one is in this department yet. Add people under People and positions.', 'Niemand is nog in hierdie departement nie. Voeg mense onder Mense en posisies by.', 'Akekho okwamanje kulo mnyango. Engeza abantu ngaphansi kwethi Abantu nezikhundla.', 'Akukabikho mntu kweli sebe. Yongeza abantu phantsi kwethi Abantu nezikhundla.'],
    ['Manage departments', 'Bestuur departemente', 'Phatha iminyango', 'Lawula amasebe'],
    ['Who can serve in each position, and how often they’d like to.', 'Wie in elke posisie kan dien, en hoe gereeld hulle wil.', 'Ukuthi ngubani ongakhonza esikhundleni ngasinye, nokuthi bafuna kangaki.', 'Ngubani onokukhonza kwisikhundla ngasinye, nokuba bafuna kangaphi.'],
    ['New department', 'Nuwe departement', 'Umnyango omusha', 'Isebe elitsha'],
    ['Set up the church’s departments.', 'Stel die kerk se departemente op.', 'Sungula iminyango yebandla.', 'Seka amasebe ecawe.'],
    ['Adds {d} and {p} as a starter set:', 'Voeg {d} en {p} by as ’n beginstel:', 'Kwengeza {d} kanye no-{p} njengesethi yokuqala:', 'Yongeza {d} kunye no-{p} njengeseti yokuqala:'],   // zu, xh: needs a fluent speaker
    ['Adds {p} as a starter set:', 'Voeg {p} by as ’n beginstel:', 'Kwengeza {p} njengesethi yokuqala:', 'Yongeza {p} njengeseti yokuqala:'],   // zu, xh: needs a fluent speaker
    ['{d} and {p} added', '{d} en {p} bygevoeg', 'Kwengezwe {d} kanye no-{p}', 'Kongezwe {d} kunye no-{p}'],   // zu, xh: needs a fluent speaker
    ['{p} added', '{p} bygevoeg', 'Kwengezwe {p}', 'Kongezwe {p}'],   // zu, xh: needs a fluent speaker
    ['Undone. What people are already on stays.', 'Ontdoen. Waarop mense reeds is, bly.', 'Kubuyisiwe. Lokho abantu asebekukho kuyahlala.', 'Kubuyisiwe. Oko abantu sele bekuko kuyahlala.'],   // zu, xh: needs a fluent speaker
    ['{n} department', '{n} departement', 'Umnyango ongu-{n}', 'Isebe eli-{n}'],
    ['{n} departments', '{n} departemente', 'Iminyango engu-{n}', 'Amasebe ali-{n}'],
    ['{n} position', '{n} posisie', 'Isikhundla esingu-{n}', 'Isikhundla esi-{n}'],
    ['{n} positions', '{n} posisies', 'Izikhundla ezingu-{n}', 'Izikhundla ezi-{n}'],
    ['Nothing here is changed or removed.', 'Niks hier word verander of verwyder nie.', 'Akukho lapha okushintshwayo noma okususwayo.', 'Akukho nto apha itshintshwayo okanye isuswayo.'],
    ['Add them', 'Voeg hulle by', 'Bengeze', 'Bongeze'],
    ['{n} per service', '{n} per diens', '{n} enkonzweni ngayinye', '{n} kwinkonzo nganye'],
    ['Remove {name} from {position}', 'Verwyder {name} uit {position}', 'Susa u-{name} ku-{position}', 'Susa u-{name} ku-{position}'],
    ['Add a position', 'Voeg ’n posisie by', 'Engeza isikhundla', 'Yongeza isikhundla'],
    ['a position that has been removed', '’n posisie wat verwyder is', 'isikhundla esisusiwe', 'isikhundla esisusiweyo'],
    ['would like to stop serving on {where}', 'wil ophou dien by {where}', 'angathanda ukuyeka ukukhonza ku-{where}', 'angathanda ukuyeka ukukhonza ku-{where}'],
    ['at {times}', 'om {times}', 'ngo-{times}', 'ngo-{times}'],
    ['would like to serve on {where}', 'wil dien by {where}', 'angathanda ukukhonza ku-{where}', 'angathanda ukukhonza ku-{where}'],
    ['now {how}', 'nou {how}', 'manje {how}', 'ngoku {how}'],
    ['offers to help on {where}', 'bied aan om te help by {where}', 'uzinikela ukusiza ku-{where}', 'uzinikela ukunceda ku-{where}'],
    ['Offers to serve', 'Aanbiedinge om te dien', 'Abazinikela ukukhonza', 'Abazinikela ukukhonza'],
    ["People asked from Serve or their own Me page. Yes makes the change straight away; Not now sends them a short reply.", "Mense het via Dien of hul eie Ek-bladsy gevra. Ja maak die verandering dadelik; Nie nou nie stuur vir hulle ’n kort antwoord.", "Abantu bacele besekhasini elithi Ukukhonza noma elabo elithi Mina. Yebo yenza ushintsho ngokushesha; Hhayi manje ibathumelela impendulo emfushane.", "Abantu bacele kwiphepha elithi Ukukhonza okanye elabo elithi Mna. Ewe yenza utshintsho kwangoko; Hayi ngoku ibathumelela impendulo emfutshane."],
    ["People asked from Serve or their own Me page. The roster team answers them.", "Mense het via Dien of hul eie Ek-bladsy gevra. Die roosterspan antwoord hulle.", "Abantu bacele besekhasini elithi Ukukhonza noma elabo elithi Mina. Iqembu lohlelo yilo elibaphendulayo.", "Abantu bacele kwiphepha elithi Ukukhonza okanye elabo elithi Mna. Iqela loludwe lilo elibaphendulayo."],
    ['Keep people apart', 'Hou mense apart', 'Hlukanisa abantu', 'Hlula abantu'],
    ['They will never be rostered at the same service.', 'Hulle sal nooit by dieselfde diens op die rooster wees nie.', 'Ngeke babekwe ohlelweni enkonzweni efanayo.', 'Abasoze babekwe kuludwe kwinkonzo enye.'],
    ['e.g. Megan & David (baby at home)', 'bv. Megan & David (baba by die huis)', 'isb. uMegan noDavid (ingane isekhaya)', 'umz. uMegan noDavid (usana lusekhaya)'],
    ['Quick add a household', 'Voeg vinnig ’n huishouding by', 'Engeza ikhaya ngokushesha', 'Yongeza ikhaya ngokukhawuleza'],
    ['Choose a household…', 'Kies ’n huishouding…', 'Khetha ikhaya…', 'Khetha ikhaya…'],
    ['{n} gap on {date}', '{n} gaping op {date}', 'Isikhala esingu-{n} ngo-{date}', 'Isithuba esi-{n} ngo-{date}'],
    ['{n} gaps on {date}', '{n} gapings op {date}', 'Izikhala ezingu-{n} ngo-{date}', 'Izithuba ezi-{n} ngo-{date}'],
    ['All filled for {date}', 'Alles gevul vir {date}', 'Konke kugcwalisiwe ngo-{date}', 'Konke kuzalisiwe ngo-{date}'],
    ['No services planned', 'Geen dienste beplan nie', 'Azikho izinkonzo ezihleliwe', 'Akukho nkonzo zicwangcisiweyo'],
    ['{n} person has offered to serve – answer them', '{n} persoon het aangebied om te dien – antwoord hulle', 'Umuntu ongu-{n} uzinikele ukukhonza – mphendule', 'Umntu o-{n} uzinikele ukukhonza – mphendule'],
    ['{n} people have offered to serve – answer them', '{n} mense het aangebied om te dien – antwoord hulle', 'Abantu abangu-{n} bazinikele ukukhonza – baphendule', 'Abantu abali-{n} bazinikele ukukhonza – baphendule'],
    ['Fill {n} gap on the roster for {date}', 'Vul {n} gaping op die rooster vir {date}', 'Gcwalisa isikhala esingu-{n} ohlelweni lwango-{date}', 'Zalisa isithuba esi-{n} kuludwe lwango-{date}'],
    ['Fill {n} gaps on the roster for {date}', 'Vul {n} gapings op die rooster vir {date}', 'Gcwalisa izikhala ezingu-{n} ohlelweni lwango-{date}', 'Zalisa izithuba ezi-{n} kuludwe lwango-{date}'],
    ['Adding the departments…', 'Voeg die departemente by…', 'Kwengezwa iminyango…', 'Kongezwa amasebe…'],
    ['{n} suggestion ready – check and keep it', '{n} voorstel gereed – kyk en hou dit', 'Isiphakamiso esingu-{n} silungile – sihlole bese usigcina', 'Isindululo esi-{n} silungile – sijonge uze usigcine'],
    ['{n} suggestions ready – check and keep them', '{n} voorstelle gereed – kyk en hou hulle', 'Iziphakamiso ezingu-{n} zilungile – zihlole bese uzigcina', 'Izindululo ezi-{n} zilungile – zijonge uze uzigcine'],
    ['Nothing more can be filled automatically', 'Niks meer kan outomaties gevul word nie', 'Akukho okunye okungagcwaliswa ngokuzenzakalela', 'Akukho nto yongezelelweyo inokuzaliswa ngokuzenzekelayo'],
    ['Added. {name} always serves with {names} – use “{button}” to place them too.', 'Bygevoeg. {name} dien altyd saam met {names} – gebruik “{button}” om hulle ook in te deel.', 'Wengeziwe. U-{name} uhlala ekhonza no-{names} – sebenzisa “{button}” ukuze nabo ubabeke.', 'Wongeziwe. U-{name} uhlala ekhonza no-{names} – sebenzisa “{button}” ukuze nabo ubabeke.'],
    ['Added – waiting for their reply', 'Bygevoeg – wag vir hul antwoord', 'Wengeziwe – kulindwe impendulo yakhe', 'Wongeziwe – kulindelwe impendulo yakhe'],
    ['Name of the new department (e.g. Music)', 'Naam van die nuwe departement (bv. Musiek)', 'Igama lomnyango omusha (isb. Umculo)', 'Igama lesebe elitsha (umz. Umculo)'],
    ['Name of the position (e.g. Camera)', 'Naam van die posisie (bv. Kamera)', 'Igama lesikhundla (isb. Ikhamera)', 'Igama lesikhundla (umz. Ikhamera)'],
    ['How many people are needed per service?', 'Hoeveel mense is per diens nodig?', 'Bangaki abantu abadingekayo enkonzweni ngayinye?', 'Bangaphi abantu abafunekayo kwinkonzo nganye?'],
    ['Add to {position}', 'Voeg by {position}', 'Engeza ku-{position}', 'Yongeza ku-{position}'],
    ['(child/teen)', '(kind/tiener)', '(ingane/osemusha)', '(umntwana/ofikisayo)'],
    ['How often would they like to serve?', 'Hoe gereeld wil hulle dien?', 'Bafuna ukukhonza kangaki?', 'Bafuna ukukhonza kangaphi?'],
    ['Add someone to this position', 'Voeg iemand by hierdie posisie by', 'Engeza umuntu kulesi sikhundla', 'Yongeza umntu kwesi sikhundla'],
    ['A short reply for them (they will see it)', '’n Kort antwoord vir hulle (hulle sal dit sien)', 'Impendulo emfushane yabo (bazoyibona)', 'Impendulo emfutshane yabo (baya kuyibona)'],
    ['e.g. This position is full for now – we’ll ask you in the new year', 'bv. Hierdie posisie is nou vol – ons sal jou in die nuwe jaar vra', 'isb. Lesi sikhundla sigcwele okwamanje – sizokubuza ngonyaka omusha', 'umz. Esi sikhundla sizele okwangoku – siza kukubuza ngonyaka omtsha'],
    ['Send', 'Stuur', 'Thumela', 'Thumela'],
    ['Reply sent', 'Antwoord gestuur', 'Impendulo ithunyelwe', 'Impendulo ithunyelwe'],
    ['{n} needed', '{n} nodig', 'Kudingeka abangu-{n}', 'Kufuneka aba-{n}'],
    ['not active', 'nie aktief nie', 'akasebenzi', 'akasebenzi'],
    ['not in this position', 'nie in hierdie posisie nie', 'akekho kulesi sikhundla', 'akakho kwesi sikhundla'],
    ['serves at other services', 'dien by ander dienste', 'ukhonza kwezinye izinkonzo', 'ukhonza kwezinye iinkonzo'],
    ['already serving at this service', 'dien reeds by hierdie diens', 'usevele ekhonza kule nkonzo', 'sele ekhonza kule nkonzo'],
    // roster-conflicts-design.md: conflicts between positions, one service a day (the roster engine)
    ["already in this position at this service", "reeds in hierdie posisie by hierdie diens", "usevele usesikhundleni lesi kule nkonzo", "sele ekwesi sikhundla kule nkonzo"],
    ["{position} conflicts with {other}", "{position} bots met {other}", "{position} kungqubuzana no-{other}", "{position} ngquzulana no-{other}"],
    ["already scheduled at another service that day", "reeds by ’n ander diens daardie dag ingeskeduleer", "usevele uhlelelwe kwenye inkonzo ngalolo suku", "sele ecwangciselwe kwenye inkonzo ngaloo mini"],
    ["Nobody else was free. Also on {other} at this service.", "Niemand anders was beskikbaar nie. Ook op {other} by hierdie diens.", "Akekho omunye obekhululekile. Uphinde abe ku-{other} kule nkonzo.", "Akukho mntu wumbi ubekhululekile. Ukwakwi-{other} kule nkonzo."],
    ["{name}: {position} conflicts with {other}", "{name}: {position} bots met {other}", "{name}: {position} kungqubuzana no-{other}", "{name}: {position} ngquzulana no-{other}"],
    ["{name} hasn’t said they are happy to serve at more than one service a day", "{name} het nie gesê hulle is bereid om by meer as een diens per dag te dien nie", "{name} akakashongo ukuthi uyathanda ukukhonza ezinkonzweni ezingaphezu kweyodwa ngosuku", "{name} akakatsho ukuba uyavuya ukukhonza kwiinkonzo ezingaphezu kwenye ngemini"],
    ["On {position} and {other} at one service, and they conflict", "Op {position} en {other} by een diens, en hulle bots", "Ku-{position} naku-{other} enkonzweni eyodwa, futhi kuyangqubuzana", "Kwi-{position} nakwi-{other} kwinkonzo enye, kwaye ziyangquzulana"],
    ["At more than one service on one day, and hasn’t said yes to that", "By meer as een diens op een dag, en het nie ja daarvoor gesê nie", "Ezinkonzweni ezingaphezu kweyodwa ngosuku olulodwa, futhi akakavumi lokho", "Kwiinkonzo ezingaphezu kwenye ngomhla omnye, kwaye akakavumi oko"],
    ["{name} is on {position} and {other} at this service, which conflict.", "{name} is op {position} en {other} by hierdie diens, wat bots.", "{name} ukhona ku-{position} naku-{other} kule nkonzo, okungqubuzanayo.", "{name} ukwi-{position} nakwi-{other} kule nkonzo, ezingquzulanayo."],
    ["{name} is at more than one service on {date} and hasn’t said yes to that.", "{name} is by meer as een diens op {date} en het nie ja daarvoor gesê nie.", "{name} usezinkonzweni ezingaphezu kweyodwa ngo-{date} futhi akakavumi lokho.", "{name} ukwiinkonzo ezingaphezu kwenye ngo-{date} kwaye akakavumi oko."],
    ["Also on {position} at this service", "Ook op {position} by hierdie diens", "Uphinde abe ku-{position} kule nkonzo", "Ukwakwi-{position} kule nkonzo"],
    ['said no to this service', 'het nee gesê vir hierdie diens', 'wenqabile kule nkonzo', 'walile kule nkonzo'],
    ['kept apart from someone already serving', 'word apart gehou van iemand wat reeds dien', 'uhlukaniswe nomuntu osevele ekhonza', 'uhlulwe kumntu osele ekhonza'],
    ['served too recently', 'het te onlangs gedien', 'ukhonze kamuva nje', 'ukhonze kutsha nje'],
    ['Serving together: {name}', 'Dien saam: {name}', 'Ukukhonza ndawonye: {name}', 'Ukukhonza kunye: {name}'],
    ['Team: {name}', 'Span: {name}', 'Iqembu: {name}', 'Iqela: {name}'],   // teams (T2; needs a fluent speaker)
    ['with {team}', 'saam met {team}', 'no-{team}', 'ne-{team}'],   // the reminders robot: "Guitar with Band A"
    ['Standing in with {team} for {name}', 'Staan saam met {team} in vir {name}', 'Umele u-{name} ku-{team}', 'Umela u-{name} kwi-{team}'],
    ['{team} serves one short: {name} is away', '{team} dien een kort: {name} is weg', '{team} lukhonza kushoda oyedwa: u-{name} akekho', '{team} likhonza kusilele omnye: u-{name} akekho'],
    ['{team} stands down: half or more of the team can’t serve', '{team} staan terug: die helfte of meer van die span kan nie dien nie', '{team} luyahoxa: ingxenye noma ngaphezulu yeqembu ayikwazi ukukhonza', '{team} liyarhoxa: isiqingatha okanye ngaphezulu seqela asinakukhonza'],
    ['{team} stands down: {names} can’t serve', '{team} staan terug: {names} kan nie dien nie', '{team} luyahoxa: {names} abakwazi ukukhonza', '{team} liyarhoxa: {names} abanakukhonza'],
    ['No room beside {team}', 'Geen plek langs {team} nie', 'Asikho isikhala eceleni kwe-{team}', 'Akukho ndawo ecaleni kwe-{team}'],
    ['None of {team}’s positions are needed at this service', 'Nie een van {team} se posisies is by hierdie diens nodig nie', 'Akukho sikhundla se-{team} esidingekayo kule nkonzo', 'Akukho sikhundla se-{team} esifunekayo kule nkonzo'],
    ['no room: the position already has the people it needs', 'geen plek nie: die posisie het reeds die mense wat dit nodig het', 'asikho isikhala: lesi sikhundla sesinabo abantu esibadingayo', 'akukho ndawo: esi sikhundla sele sinabo abantu esibafunayo'],
    ['{team}: {name} isn’t with them on {date}', '{team}: {name} is nie op {date} saam met hulle nie', '{team}: u-{name} akekho nabo ngo-{date}', '{team}: u-{name} akakho nabo ngo-{date}'],
    ['{name} is no longer in {position}', '{name} is nie meer in {position} nie', 'u-{name} akasekho ku-{position}', 'u-{name} akasekho kwi-{position}'],
    // "how often" at each service, in plain lines (Serving.choice): "Monthly, at 8am or 10am"
    ['{how}, at {services}', '{how}, by {services}', '{how}, ku-{services}', '{how}, kwi-{services}'],   // zu, xh: needs a fluent speaker
    ['{list} or {last}', '{list} of {last}', '{list} noma {last}', '{list} okanye {last}'],   // zu, xh: needs a fluent speaker
    ['Taking a break until {date}', 'Neem ’n blaaskans tot {date}', 'Uphumule kuze kube {date}', 'Uphumle de kube {date}'],   // zu, xh: needs a fluent speaker
    ['as well', 'ook', 'futhi', 'kwakhona'],   // zu, xh: needs a fluent speaker
    ['Changed for {name}', 'Verander vir {name}', 'Kushintshiwe ku-{name}', 'Kutshintshiwe ku-{name}'],   // zu, xh: needs a fluent speaker
    ['{name} stopped serving as {position}', '{name} het opgehou dien as {position}', 'U-{name} uyekile ukukhonza njengo-{position}', 'U-{name} uyekile ukukhonza njengo-{position}'],   // zu, xh: needs a fluent speaker
    ['{name} was taken off {position}', '{name} is van {position} afgehaal', 'U-{name} ususiwe ku-{position}', 'U-{name} ususiwe kwi-{position}'],   // zu, xh: needs a fluent speaker
    ['{name} no longer serves as {position}', '{name} dien nie meer as {position} nie', 'U-{name} akasakhonzi njengo-{position}', 'U-{name} akasakhonzi njenge-{position}'],   // zu, xh: needs a fluent speaker
    ['You are now a leader of {department}.', 'Jy is nou ’n leier van {department}.', 'Manje usungumholi we-{department}.', 'Ngoku uyinkokeli ye-{department}.'],   // zu, xh: needs a fluent speaker
    ['You make the {department} roster and mark it ready; the church office publishes it.', 'Jy maak die {department}-rooster en merk dit gereed; die kerkkantoor publiseer dit.', 'Wenza uhlu lwe-{department} bese ulumaka njengolulungile; ihhovisi lebandla liyalushicilela.', 'Wenza uludwe lwe-{department} uze uluphawule njengolulungileyo; i-ofisi yecawa iyalupapasha.'],   // zu, xh: needs a fluent speaker
    ['The church office makes the {department} roster; you see who is serving, and answer people who ask to join.', 'Die kerkkantoor maak die {department}-rooster; jy sien wie dien, en antwoord mense wat vra om aan te sluit.', 'Ihhovisi lebandla lenza uhlu lwe-{department}; wena ubona ukuthi obani abakhonzayo, uphendule nabacela ukujoyina.', 'I-ofisi yecawa yenza uludwe lwe-{department}; wena ubona ukuba ngoobani abakhonzayo, uphendule nabacela ukujoyina.'],   // zu, xh: needs a fluent speaker
    ['Open your department', 'Maak jou departement oop', 'Vula umnyango wakho', 'Vula isebe lakho'],   // zu, xh: needs a fluent speaker
    ['{name} no longer serves as {position} at {services}', '{name} dien nie meer as {position} by {services} nie', 'U-{name} akasakhonzi njengo-{position} ku-{services}', 'U-{name} akasakhonzi njengo-{position} kwi-{services}'],   // zu, xh: needs a fluent speaker
    ['{n} draft place cleared', '{n} konsepplek uitgevee', 'Indawo eyi-{n} yohlaka isuliwe', 'Indawo eyi-{n} yoyilo icinyiwe'],   // zu, xh: needs a fluent speaker
    ['{n} draft places cleared', '{n} konsepplekke uitgevee', 'Izindawo ezingu-{n} zohlaka zisuliwe', 'Iindawo ezi-{n} zoyilo zicinyiwe'],   // zu, xh: needs a fluent speaker
    ['{n} published place stays until they say they can’t make it', '{n} gepubliseerde plek bly totdat hulle sê hulle kan nie', 'Indawo eyi-{n} eshicilelwe ihlala kuze kube bathi abakwazi', 'Indawo eyi-{n} epapashiweyo ihlala de bathi abakwazi'],   // zu, xh: needs a fluent speaker
    ['{n} published places stay until they say they can’t make it', '{n} gepubliseerde plekke bly totdat hulle sê hulle kan nie', 'Izindawo ezingu-{n} ezishicilelwe zihlala kuze kube bathi abakwazi', 'Iindawo ezi-{n} ezipapashiweyo zihlala de bathi abakwazi'],   // zu, xh: needs a fluent speaker
    ['{n} draft place to look at', '{n} konsepplek om na te kyk', 'Indawo eyi-{n} yohlaka okufanele ibhekwe', 'Indawo eyi-{n} yoyilo ekufuneka ijongwe'],   // zu, xh: needs a fluent speaker
    ['{n} draft places to look at', '{n} konsepplekke om na te kyk', 'Izindawo ezingu-{n} zohlaka okufanele zibhekwe', 'Iindawo ezi-{n} zoyilo ekufuneka zijongwe'],   // zu, xh: needs a fluent speaker
    ['Someone stopped serving', 'Iemand het opgehou dien', 'Othile uyekile ukukhonza', 'Umntu othile uyekile ukukhonza'],   // zu, xh: needs a fluent speaker
    ['Places that no longer match', 'Plekke wat nie meer pas nie', 'Izindawo ezingasahambisani', 'Iindawo ezingasahambelaniyo'],   // zu, xh: needs a fluent speaker
    ['Taking a break from {service}', 'Neem ’n blaaskans van {service}', 'Uphumule ku-{service}', 'Uphumle kwi-{service}'],   // zu, xh: needs a fluent speaker
    ['Taking a break from {service} until {date}', 'Neem ’n blaaskans van {service} tot {date}', 'Uphumule ku-{service} kuze kube {date}', 'Uphumle kwi-{service} de kube {date}'],   // zu, xh: needs a fluent speaker
    ['{name} is taking a break from {position}', '{name} neem ’n blaaskans van {position}', 'u-{name} uthatha ikhefu ku-{position}', 'u-{name} uthatha ikhefu kwi-{position}'],
    ['{name} serves at other services', '{name} dien by ander dienste', 'u-{name} ukhonza kwezinye izinkonzo', 'u-{name} ukhonza kwezinye iinkonzo'],
    ['{name} is also in {team} at the same service', '{name} is ook in {team} by dieselfde diens', 'u-{name} uphinde abe ku-{team} enkonzweni efanayo', 'u-{name} ukwakwi-{team} kwinkonzo efanayo'],
    ['{name} chose Emergency only for {position}', '{name} het Slegs in noodgevalle vir {position} gekies', 'u-{name} ukhethe Ezimeni eziphuthumayo kuphela ku-{position}', 'u-{name} ukhethe Kwiimeko ezingxamisekileyo kuphela kwi-{position}'],
    ['{name} is asked more often than they chose for {position}', '{name} word meer gereeld gevra as wat hulle vir {position} gekies het', 'u-{name} ucelwa kaningi kunalokho akukhethile ku-{position}', 'u-{name} ucelwa rhoqo ngaphezu koko akukhethileyo kwi-{position}'],
    ['Only one person is left in {team}', 'Net een persoon is oor in {team}', 'Kusele umuntu oyedwa ku-{team}', 'Kushiyeke umntu omnye kwi-{team}'],
    ['{team} serves two Sundays running: it stood in for {other} on {date}', '{team} dien twee Sondae na mekaar: dit het op {date} vir {other} ingestaan', '{team} lukhonza amaSonto amabili alandelanayo: lungene esikhundleni se-{other} ngo-{date}', '{team} likhonza iiCawa ezimbini zilandelelana: lingene endaweni ye-{other} ngo-{date}'],
    ['Asking to join a team', 'Vra om by ’n span aan te sluit', 'Ukucela ukujoyina iqembu', 'Ukucela ukujoyina iqela'],
    ['{name} asks to join {team}', '{name} vra om by {team} aan te sluit', 'u-{name} ucela ukujoyina u-{team}', 'u-{name} ucela ukujoyina i-{team}'],
    ['{name} asks to form a new team in {department}', '{name} vra om ’n nuwe span in {department} te vorm', 'u-{name} ucela ukwakha iqembu elisha ku-{department}', 'u-{name} ucela ukwenza iqela elitsha kwi-{department}'],
    ['(couldn’t place “{name}” together this time)', '(kon “{name}” nie hierdie keer saam indeel nie)', '(akukwazekanga ukubeka “{name}” ndawonye kulokhu)', '(akukwazekanga ukubeka “{name}” kunye ngeli xesha)'],
    ['their “must serve together” group can’t all serve', 'hul “moet saam dien”-groep kan nie almal dien nie', 'iqembu labo “okufanele likhonze ndawonye” alikwazi ukukhonza lonke', 'iqela labo “elifanele likhonze kunye” alikwazi ukukhonza lonke'],
    ['Fair scheduling: last served {n} week(s) before', 'Regverdige roostering: laas {n} week/weke tevore gedien', 'Ukuhlela okulinganayo: wagcina ukukhonza amaviki angu-{n} edlule', 'Ukucwangciswa okulinganayo: ugqibele ukukhonza kwiiveki ezi-{n} ezidlulileyo'],
    ['Fair scheduling: hasn’t served yet', 'Regverdige roostering: het nog nie gedien nie', 'Ukuhlela okulinganayo: akakakhonzi', 'Ukucwangciswa okulinganayo: akakakhonzi'],
    ['Learning: an extra beside {name}', 'Leer: ’n ekstra langs {name}', 'Uyafunda: ongezelelekile eduze kuka-{name}', 'Uyafunda: ongezelelekileyoecaleni luka-{name}'],
    ['still learning, so can’t fill a place alone', 'leer nog, so kan nie alleen ’n plek vul nie', 'usafunda, ngakho akakwazi ukugcwalisa isikhundla yedwa', 'usafunda, ngoko akanakuzalisa isikhundla yedwa'],
    ['{name} is away ({why}) but rostered for {position}.', '{name} is weg ({why}) maar is op die rooster vir {position}.', 'U-{name} akekho ({why}) kodwa usohlelweni lwe-{position}.', 'U-{name} akekho ({why}) kodwa ukuludwe lwe-{position}.'],
    ['{group}: {names} are both serving, but should be kept apart.', '{group}: {names} dien albei, maar moet apart gehou word.', '{group}: u-{names} bobabili bayakhonza, kodwa kufanele bahlukaniswe.', '{group}: u-{names} bobabini bayakhonza, kodwa kufuneka bahlulwe.'],
    ['{group}: only {names} rostered – they asked to serve together.', '{group}: slegs {names} op die rooster – hulle het gevra om saam te dien.', '{group}: kuphela u-{names} osohlelweni – bacele ukukhonza ndawonye.', '{group}: ngu-{names} kuphela okuludwe – bacele ukukhonza kunye.'],
    ['Choose a service, then tap a position you’d like to help with. The roster coordinator will be in touch before you’re put on the roster.', 'Kies ’n diens, tik dan op ’n pos waarmee jy wil help. Die roosterkoördineerder sal met jou in verbinding tree voordat jy op die rooster geplaas word.', 'Khetha inkonzo, bese uthepha isikhundla ongathanda ukusiza kuso. Umhleli wohlelo uzokuthinta ngaphambi kokuba ufakwe ohlelweni.', 'Khetha inkonzo, emva koko ucofe isikhundla ongathanda ukunceda kuso. Umququzeleli woludwe uya kuqhagamshelana nawe phambi kokuba ufakwe kuludwe.'],
    ['Nothing to sign up for yet.', 'Nog niks om voor in te skryf nie.', 'Akukho okokubhalisela okwamanje.', 'Akukho nto yokubhalisela okwangoku.'],
    ['You serve here', 'Jy dien hier', 'Ukhonza lapha', 'Ukhonza apha'],
    ['Asked', 'Gevra', 'Kuceliwe', 'Kuceliwe'],
    ['Serve at more than one service? Choose another one above.', 'Dien by meer as een diens? Kies nog een hierbo.', 'Ukhonza ezinkonzweni ezingaphezu kweyodwa? Khetha enye ngenhla.', 'Ukhonza kwiinkonzo ezingaphezu kwenye? Khetha enye ngentla.'],
    ['Held now and then (memorials and funerals)', 'Af en toe gehou (gedenkdienste en begrafnisse)', 'Iba khona ngezikhathi ezithile (izinkonzo zesikhumbuzo nemingcwabo)', 'Iba khona ngamaxesha athile (iinkonzo zesikhumbuzo nemingcwabo)'],
    ['How each service looks and feels, and which departments and positions it needs. Volunteers choose from this when they offer to help.', 'Hoe elke diens lyk en voel, en watter departemente en poste dit nodig het. Vrywilligers kies hieruit wanneer hulle aanbied om te help.', 'Ukuthi inkonzo ngayinye ibukeka futhi izwakala kanjani, neminyango nezikhundla ezidingayo. Amavolontiya akhetha kulokhu uma ethembisa ukusiza.', 'Indlela inkonzo nganye ekhangeleka nevakala ngayo, namasebe nezikhundla ezifunayo. Amavolontiya akhetha apha xa enikela ukunceda.'],
    ['Bring back {name}', 'Bring {name} terug', 'Buyisa i-{name}', 'Buyisa i-{name}'],
    ['Add another time, or another campus or venue, under Settings → Services and venues.', 'Voeg nog ’n tyd, of nog ’n kampus of plek, by onder Instellings → Dienste en plekke.', 'Engeza esinye isikhathi, noma enye ikhampasi noma indawo, ngaphansi kokuthi Izilungiselelo → Izinkonzo nezindawo.', 'Yongeza elinye ixesha, okanye enye ikhampasi okanye indawo, phantsi kweSeto → Iinkonzo neendawo.'],
    ['Look', 'Voorkoms', 'Ukubukeka', 'Inkangeleko'],
    ['Volunteers see this colour and picture, so each service is easy to tell apart.', 'Vrywilligers sien hierdie kleur en prentjie, sodat elke diens maklik uitmekaar te ken is.', 'Amavolontiya abona lo mbala nalesi sithombe, ukuze inkonzo ngayinye yehlukaniseke kalula.', 'Amavolontiya abona lo mbala nalo mfanekiso, ukuze inkonzo nganye yahlulwe lula.'],
    ['Mood', 'Stemming', 'Umoya', 'Umoya'],
    ['Tap the words that describe this service. Volunteers see them too.', 'Tik op die woorde wat hierdie diens beskryf. Vrywilligers sien dit ook.', 'Thepha amagama achaza le nkonzo. Amavolontiya awabona nawo.', 'Cofa amagama achaza le nkonzo. Amavolontiya ayawabona nawo.'],
    ['e.g. Bilingual', 'bv. Tweetalig', 'isb. Izilimi ezimbili', 'umz. Iilwimi ezimbini'],
    ['Add your own', 'Voeg jou eie by', 'Engeza okwakho', 'Yongeza okwakho'],
    ['Only Administrators can change the look and mood.', 'Net Administrateurs kan die voorkoms en stemming verander.', 'AbaPhathi kuphela abangashintsha ukubukeka nomoya.', 'AbaLawuli kuphela abanokutshintsha inkangeleko nomoya.'],
    ['Tap a position to switch it on or off at this service. Its volunteers stay as they are.', 'Tik op ’n pos om dit by hierdie diens aan of af te skakel. Sy vrywilligers bly soos hulle is.', 'Thepha isikhundla ukuze usivule noma usivale kule nkonzo. Amavolontiya aso asala injalo.', 'Cofa isikhundla ukuze usivule okanye usivale kule nkonzo. Amavolontiya aso ahlala injalo.'],
    ['Switch all on', 'Skakel almal aan', 'Vula konke', 'Vula konke'],
    ['Switch all off', 'Skakel almal af', 'Vala konke', 'Vala konke'],
    ['No departments yet. Add them under People and positions.', 'Nog geen departemente nie. Voeg hulle by onder Mense en posisies.', 'Ayikho iminyango okwamanje. Yengeze ngaphansi kokuthi Abantu nezikhundla.', 'Akukabikho masebe. Wongeze phantsi kwethi Abantu nezikhundla.'],
    ['Remove this service', 'Verwyder hierdie diens', 'Susa le nkonzo', 'Susa le nkonzo'],
    ['Type a word first', 'Tik eers ’n woord', 'Bhala igama kuqala', 'Bhala igama kuqala'],
    ['That one is already there', 'Daardie een is reeds daar', 'Leyo isivele ikhona', 'Elo sele likhona'],
    ['Not at any service', 'By geen diens nie', 'Akukho nkonzweni', 'Akukho nkonzweni'],
    ['Sunrise', 'Sonsopkoms', 'Ukuphuma kwelanga', 'Ukuphuma kwelanga'],
    ['Morning', 'Oggend', 'Ekuseni', 'Kusasa'],
    ['Midday', 'Middag', 'Emini', 'Emini emaqanda'],
    ['Sunset', 'Sonsondergang', 'Ukushona kwelanga', 'Ukutshona kwelanga'],
    ['Evening', 'Aand', 'Kusihlwa', 'Ngokuhlwa'],
    ['Candlelight', 'Kerslig', 'Ukukhanya kwekhandlela', 'Ukukhanya kwekhandile'],
    ['Children and families', 'Kinders en gesinne', 'Izingane nemindeni', 'Abantwana neentsapho'],
    ['Sunday school', 'Sondagskool', 'Isikole seSonto', 'Isikolo seCawa'],
    ['Young adults', 'Jong volwassenes', 'Abantu abadala abasebasha', 'Abantu abadala abaselula'],
    ['Seniors', 'Seniors', 'Abadala', 'Abadala'],
    ['Informal', 'Informeel', 'Okungahlelekile', 'Okungacwangciswanga'],
    ['Formal', 'Formeel', 'Okusemthethweni', 'Okusesikweni'],
    ['Lively', 'Lewendig', 'Okunempilo', 'Okunomdla'],
    ['Quiet', 'Stil', 'Okuthulile', 'Okuzolileyo'],
    ['Interactive', 'Interaktief', 'Okubandakanyayo', 'Okubandakanyayo'],
    ['Traditional', 'Tradisioneel', 'Okwesintu', 'Okwemveli'],
    ['Contemporary', 'Kontemporêr', 'Okwamanje', 'Okwangoku'],
    ['Kids’ songs', 'Kinderliedjies', 'Izingoma zezingane', 'Iingoma zabantwana'],
    ['Hymns', 'Gesange', 'Amahubo', 'Amaculo'],
    ['Modern songs', 'Moderne liedere', 'Izingoma zesimanje', 'Iingoma zale mihla'],
    ['Band', 'Orkes', 'Ibhendi', 'Ibhendi'],
    ['Reflective', 'Besinnend', 'Okokuzindla', 'Okokucamngca'],
    ['First choose which Sunday service you come to (or a special service), then tap a position you’d like to help with. The roster coordinator will be in touch before you’re put on the roster.', 'Kies eers na watter Sondagdiens jy gaan (of ’n spesiale diens), tik dan op ’n pos waarmee jy wil help. Die roosterkoördineerder sal met jou in verbinding tree voordat jy op die rooster geplaas word.', 'Qala ukhethe ukuthi iyiphi inkonzo yangeSonto oya kuyo (noma inkonzo ekhethekile), bese uthepha isikhundla ongathanda ukusiza kuso. Umhleli wohlelo uzokuthinta ngaphambi kokuba ufakwe ohlelweni.', 'Qala ukhethe ukuba yeyiphi inkonzo yangeCawa oya kuyo (okanye inkonzo ekhethekileyo), emva koko ucofe isikhundla ongathanda ukunceda kuso. Umququzeleli woludwe uya kuqhagamshelana nawe phambi kokuba ufakwe kuludwe.'],
    ['Which Sunday service?', 'Watter Sondagdiens?', 'Iyiphi inkonzo yangeSonto?', 'Yeyiphi inkonzo yangeCawa?'],
    ['Special services', 'Spesiale dienste', 'Izinkonzo ezikhethekile', 'Iinkonzo ezikhethekileyo'],
    ['Where at {service}?', 'Waar by {service}?', 'Kuphi e-{service}?', 'Phi kwi-{service}?'],
    ['Next: {date}', 'Volgende: {date}', 'Okulandelayo: {date}', 'Elandelayo: {date}'],
    ['Special service', 'Spesiale diens', 'Inkonzo ekhethekile', 'Inkonzo ekhethekileyo'],
    ['Choose its positions', 'Kies sy poste', 'Khetha izikhundla zayo', 'Khetha izikhundla zayo'],
    ['Sunday services', 'Sondagdienste', 'Izinkonzo zangeSonto', 'Iinkonzo zangeCawa'],
    ['Each special service only has the departments and positions you switch on for it.', 'Elke spesiale diens het net die departemente en poste wat jy daarvoor aanskakel.', 'Inkonzo ekhethekile ngayinye inayo kuphela iminyango nezikhundla ozivulela yona.', 'Inkonzo nganye ekhethekileyo inamasebe nezikhundla ozivulela yona kuphela.'],
    ['Add a special service', 'Voeg ’n spesiale diens by', 'Engeza inkonzo ekhethekile', 'Yongeza inkonzo ekhethekileyo'],
    ['e.g. Palm Sunday', 'bv. Palmsondag', 'isb. ISonto Lamagatsha', 'umz. ICawa yeMithi yesundu'],
    ['Type the name of the service first', 'Tik eers die naam van die diens', 'Bhala igama lenkonzo kuqala', 'Bhala igama lenkonzo kuqala'],
    ['Added – now choose its departments and positions', 'Bygevoeg – kies nou sy departemente en poste', 'Kungeziwe – manje khetha iminyango nezikhundla zayo', 'Yongeziwe – ngoku khetha amasebe nezikhundla zayo'],
    ['Its positions are the ones chosen for this service under Rosters → Set up → Services.', 'Sy poste is dié wat vir hierdie diens gekies is onder Roosters → Stel op → Dienste.', 'Izikhundla zayo yilezo ezikhethelwe le nkonzo ngaphansi kokuthi Uhlelo → Setha → Izinkonzo.', 'Izikhundla zayo zezo zikhethelwe le nkonzo phantsi koLudwe → Seka → Iinkonzo.'],
    ['Christmas star', 'Kersster', 'Inkanyezi kaKhisimusi', 'Inkwenkwezi yeKrisimesi'],
    ['Bread and wine', 'Brood en wyn', 'Isinkwa newayini', 'Isonka newayini'],
    ['The cross', 'Die kruis', 'Isiphambano', 'Umnqamlezo'],
    ['Easter morning', 'Paasoggend', 'Ukusa kwePhasika', 'Intsasa yePasika'],
    ['Sky', 'Lug', 'Isibhakabhaka', 'Isibhakabhaka'],
    ["{n} person asked to serve", "{n} persoon gevra om te dien", "Umuntu ongu-{n} ucelwe ukukhonza", "Umntu o-{n} ucelwe ukukhonza"],
    ["{n} people asked to serve", "{n} mense gevra om te dien", "Abantu abangu-{n} bacelwe ukukhonza", "Abantu abali-{n} bacelwe ukukhonza"],
    ["{n} person told in Messages", "{n} persoon in Boodskappe laat weet", "Umuntu ongu-{n} wazisiwe ku-Imilayezo", "Umntu o-{n} waziswe kwi-Imiyalezo"],
    ["{n} people told in Messages", "{n} mense in Boodskappe laat weet", "Abantu abangu-{n} bazisiwe ku-Imilayezo", "Abantu abali-{n} baziswe kwi-Imiyalezo"],
    ["{n} can’t sign in to Church & Trellis yet – reach them by email, WhatsApp or SMS", "{n} kan nog nie by Church & Trellis aanmeld nie – bereik hulle per e-pos, WhatsApp of SMS", "Abangu-{n} abakakwazi ukungena ku-Church & Trellis – bathinte nge-imeyili, i-WhatsApp noma i-SMS", "Aba-{n} abakakwazi ukungena kwi-Church & Trellis – baqhagamshele nge-imeyile, i-WhatsApp okanye i-SMS"],
    ["Remind those who haven’t replied", "Herinner dié wat nog nie geantwoord het nie", "Khumbuza labo abangakaphenduli", "Khumbuza abo bangekaphenduli"],
    ["Everyone on these services has replied", "Almal by hierdie dienste het geantwoord", "Wonke umuntu kulezi zinkonzo uphendulile", "Wonke umntu kwezi nkonzo uphendulile"],
    ["Remind {n} person?", "Herinner {n} persoon?", "Khumbuza umuntu ongu-{n}?", "Khumbuza umntu o-{n}?"],
    ["Remind {n} people?", "Herinner {n} mense?", "Khumbuza abantu abangu-{n}?", "Khumbuza abantu abali-{n}?"],
    ["Messages are switched off (Settings → Apps)", "Boodskappe is afgeskakel (Instellings → Toepassings)", "Imilayezo icishiwe (Izilungiselelo → Izingxenye)", "Imiyalezo icinyiwe (Iisetingi → Amacandelo)"],
    ["They get a message in Messages about the requests they haven’t replied to yet.", "Hulle kry ’n boodskap in Boodskappe oor die versoeke waarop hulle nog nie geantwoord het nie.", "Bathola umlayezo ku-Imilayezo mayelana nezicelo abangakaziphenduli.", "Bafumana umyalezo kwi-Imiyalezo malunga nezicelo abangekazaphenduli."],
    ["Send reminders", "Stuur herinnerings", "Thumela izikhumbuzo", "Thumela izikhumbuzo"],
    ["Communion", "Nagmaal", "Isidlo Esingcwele", "Isidlo esiNgcwele"],
    ["No communion", "Geen Nagmaal nie", "Asikho Isidlo Esingcwele", "Akukho Sidlo siNgcwele"],
    ["Holy Communion at this service: change it for this day", "Heilige Nagmaal by hierdie diens: verander dit vir hierdie dag", "Isidlo Esingcwele kule nkonzo: sishintshe ngalolu suku", "Isidlo esiNgcwele kule nkonzo: sitshintshe ngalo mhla"],
    ["Changed for this day only", "Net vir hierdie dag verander", "Kushintshwe ngalolu suku kuphela", "Kutshintshwe ngalo mhla kuphela"],
    ["Holy Communion", "Heilige Nagmaal", "Isidlo Esingcwele", "Isidlo esiNgcwele"],
    ["Communion, as usual for this service", "Nagmaal, soos gewoonlik by hierdie diens", "Isidlo Esingcwele, njengokujwayelekile kule nkonzo", "Isidlo esiNgcwele, njengesiqhelo kule nkonzo"],
    ["No communion, as usual for this service", "Geen Nagmaal nie, soos gewoonlik by hierdie diens", "Asikho Isidlo Esingcwele, njengokujwayelekile kule nkonzo", "Akukho Sidlo siNgcwele, njengesiqhelo kule nkonzo"],
    // The order of a service (js/order.js): what an item is called, and what changed since it was sent
    ["Song", "Lied", "Ingoma", "Ingoma"],   // zu, xh: needs a fluent speaker
    ["Reading", "Skriflesing", "Ukufundwa kwemiBhalo", "Ukufundwa kweziBhalo"],   // zu, xh: needs a fluent speaker
    ["Sermon", "Preek", "Intshumayelo", "Intshumayelo"],   // zu, xh: needs a fluent speaker
    ["Notices", "Aankondigings", "Izaziso", "Izaziso"],   // zu, xh: needs a fluent speaker
    ["Offering", "Kollekte", "Umnikelo", "Umnikelo"],   // zu, xh: needs a fluent speaker
    ["An item since taken out", "’n Item wat intussen uitgehaal is", "Into eseyikhishiwe", "Into esele ikhutshiwe"],   // zu, xh: needs a fluent speaker
    ["{item} was added", "{item} is bygevoeg", "Kwengezwe: {item}", "Kongezwe: {item}"],   // zu, xh: needs a fluent speaker
    ["{item} was taken out", "{item} is uitgehaal", "Kukhishiwe: {item}", "Kukhutshiwe: {item}"],   // zu, xh: needs a fluent speaker
    ["{item} moved to the start", "{item} het na die begin geskuif", "{item}: kuyiswe ekuqaleni", "{item}: kusiwe ekuqaleni"],   // zu, xh: needs a fluent speaker
    ["{item} moved to after {other}", "{item} kom nou ná {other}", "{item}: manje kuza ngemva kwalokhu: {other}", "{item}: ngoku kuza emva koku: {other}"],   // zu, xh: needs a fluent speaker
    ["The song for {item} is now {song}", "Die lied vir {item} is nou {song}", "{item}: ingoma manje ithi {song}", "{item}: ingoma ngoku ithi {song}"],   // zu, xh: needs a fluent speaker
    ["The song for {item} has changed", "Die lied vir {item} het verander", "{item}: ingoma ishintshile", "{item}: ingoma itshintshile"],   // zu, xh: needs a fluent speaker
    ["{item} is now in {key}", "{item} is nou in {key}", "{item}: ukhiye manje ngu-{key}", "{item}: isitshixo somculo ngoku ngu-{key}"],   // zu, xh: needs a fluent speaker
    ["{item} has no set key now", "{item} het nou geen vaste toonsoort nie", "{item}: awusekho ukhiye obekiwe", "{item}: akusekho sitshixo somculo simiselweyo"],   // zu, xh: needs a fluent speaker
    ["The passage for {item} is now {ref}", "Die gedeelte vir {item} is nou {ref}", "{item}: isiqephu manje sithi {ref}", "{item}: isicatshulwa ngoku sithi {ref}"],   // zu, xh: needs a fluent speaker
    ["{item} has no passage now", "{item} het nou geen gedeelte nie", "{item}: asisekho isiqephu", "{item}: akusekho sicatshulwa"],   // zu, xh: needs a fluent speaker
    ["Nobody is named to lead {item} now", "Niemand is nou aangewys om {item} te lei nie", "{item}: akekho obekelwe ukuhola manje", "{item}: akukho mntu umiselwe ukukhokela ngoku"],   // zu, xh: needs a fluent speaker
    ["{name} now leads {item}", "{name} lei nou {item}", "{item}: manje kuhola u-{name}", "{item}: ngoku kukhokela u-{name}"],   // zu, xh: needs a fluent speaker
    ["Who leads {item} has changed", "Wie {item} lei, het verander", "{item}: umuntu oholayo ushintshile", "{item}: umntu okhokelayo utshintshile"],   // zu, xh: needs a fluent speaker
    ["{item} is now {n} min long", "{item} is nou {n} min. lank", "{item}: manje imizuzu engu-{n}", "{item}: ngoku yimizuzu eyi-{n}"],   // zu, xh: needs a fluent speaker
    ["{item} has no set length now", "{item} het nou geen vaste lengte nie", "{item}: asisekho isikhathi esibekiwe", "{item}: akusekho xesha limiselweyo"],   // zu, xh: needs a fluent speaker
    ["{before} is now called {item}", "{before} heet nou {item}", "Igama elisha: {item} (belithi: {before})", "Igama elitsha: {item} (belisithi: {before})"],   // zu, xh: needs a fluent speaker
    ["The note for {item} has changed", "Die nota vir {item} het verander", "{item}: inothi lishintshile", "{item}: inqaku litshintshile"],   // zu, xh: needs a fluent speaker
    ["As usual", "Soos gewoonlik", "Njengokujwayelekile", "Njengesiqhelo"],
    ["Communion this time", "Nagmaal hierdie keer", "Isidlo Esingcwele kulokhu", "Isidlo esiNgcwele ngeli xesha"],
    ["Ask for communion servers and providers for this day", "Vra vir Nagmaal-bedienaars en -voorsieners vir hierdie dag", "Cela abasizi nabahlinzeki beSidlo Esingcwele ngalolu suku", "Cela abancedisi nababoneleli beSidlo esiNgcwele ngalo mhla"],
    ["No communion this time", "Geen Nagmaal hierdie keer nie", "Asikho Isidlo Esingcwele kulokhu", "Akukho Sidlo siNgcwele ngeli xesha"],
    ["Nobody is asked for communion on this day", "Niemand word op hierdie dag vir Nagmaal gevra nie", "Akekho ozocelwa ukusiza eSidlweni Esingcwele ngalolu suku", "Akukho mntu uza kucelwa ukunceda kwiSidlo esiNgcwele ngalo mhla"],
    ["{n} person is already on the roster for communion that day. They stay on it unless you take them off.", "{n} persoon is reeds op die rooster vir Nagmaal daardie dag. Hulle bly daarop tensy jy hulle afhaal.", "Umuntu ongu-{n} usevele esohlwini lweSidlo Esingcwele ngalolo suku. Uzohlala kulo ngaphandle uma umkhipha.", "Umntu o-{n} sele ekuludwe lweSidlo esiNgcwele ngaloo mhla. Uya kuhlala kulo ngaphandle kokuba umkhuphe."],
    ["{n} people are already on the roster for communion that day. They stay on it unless you take them off.", "{n} mense is reeds op die rooster vir Nagmaal daardie dag. Hulle bly daarop tensy jy hulle afhaal.", "Abantu abangu-{n} sebevele besohlwini lweSidlo Esingcwele ngalolo suku. Bazohlala kulo ngaphandle uma ubakhipha.", "Abantu aba-{n} sele bekuludwe lweSidlo esiNgcwele ngaloo mhla. Baya kuhlala kulo ngaphandle kokuba ubakhuphe."],
    ["The usual pattern for each service is under Rosters → Set up → Services.", "Die gewone patroon vir elke diens is onder Roosters → Stel op → Dienste.", "Iphethini ejwayelekile yenkonzo ngayinye ingaphansi kwe-Uhlelo lokusebenza → Setha → Izinkonzo.", "Ipatheni yesiqhelo yenkonzo nganye iphantsi kwe-Uludwe lomsebenzi → Seka → Iinkonzo."],
    ["Only when there is communion", "Slegs wanneer daar Nagmaal is", "Kuphela uma kukhona Isidlo Esingcwele", "Kuphela xa kukho iSidlo esiNgcwele"],
    ["1st", "1ste", "Owoku-1", "Owoku-1"],
    ["2nd", "2de", "Owesi-2", "Owesi-2"],
    ["3rd", "3de", "Owesi-3", "Owesi-3"],
    ["4th", "4de", "Owesi-4", "Owesi-4"],
    ["5th", "5de", "Owesi-5", "Owesi-5"],
    ["Last", "Laaste", "Owokugcina", "Owokugqibela"],
    ["Never", "Nooit", "Neze", "Soze"],
    ["Which weeks of the month is communion celebrated at this service? Communion servers and providers are only asked for then.", "In watter weke van die maand word Nagmaal by hierdie diens gevier? Nagmaal-bedienaars en -voorsieners word net dan gevra.", "Kumaviki aphi enyangeni lapho kugujwa khona Isidlo Esingcwele kule nkonzo? Abasizi nabahlinzeki beSidlo Esingcwele bacelwa ngaleso sikhathi kuphela.", "Kwezona veki zenyanga kubhiyozelwa iSidlo esiNgcwele kule nkonzo? Abancedisi nababoneleli beSidlo esiNgcwele bacelwa ngelo xesha kuphela."],
    ["No communion at this service", "Geen Nagmaal by hierdie diens nie", "Asikho Isidlo Esingcwele kule nkonzo", "Akukho Sidlo siNgcwele kule nkonzo"],
    ["For a one-off change, such as Christmas or a fifth Sunday, tap “Communion” under that date in the roster.", "Vir ’n eenmalige verandering, soos Kersfees of ’n vyfde Sondag, tik op “Nagmaal” onder daardie datum in die rooster.", "Ukuze ushintshe kanye nje, njengoKhisimusi noma iSonto lesihlanu, thepha ku-“Isidlo Esingcwele” ngaphansi kwalolo suku ohlelweni.", "Ukutshintsha kube kanye, njengeKrismesi okanye iCawe yesihlanu, cofa “Isidlo esiNgcwele” phantsi kwaloo mhla kuludwe."],
    ["Communion positions", "Nagmaalposte", "Izikhundla zeSidlo Esingcwele", "Izikhundla zeSidlo esiNgcwele"],
    ["none yet", "nog geen nie", "akukabi khona", "akukabikho"],
    ["Tap the positions that are only needed when there is communion.", "Tik op die poste wat net nodig is wanneer daar Nagmaal is.", "Thepha izikhundla ezidingeka kuphela uma kukhona Isidlo Esingcwele.", "Cofa izikhundla ezifunekayo kuphela xa kukho iSidlo esiNgcwele."],
    ["Also print positions that are still empty, to fill in by hand", "Druk ook poste wat nog leeg is, om met die hand in te vul", "Phrinta nezikhundla ezisengenalutho, ukuze uzigcwalise ngesandla", "Printa nezikhundla ezingekabinanto, ukuze uzigcwalise ngesandla"],
    ["Otherwise only positions with names on them are printed.", "Anders word net poste met name daarop gedruk.", "Uma kungenjalo kuphrintwa kuphela izikhundla ezinamagama.", "Ukuba akunjalo kuprintwa kuphela izikhundla ezinamagama."],
    ["Print or download the roster", "Druk of laai die rooster af", "Phrinta noma ulande uhlelo", "Printa okanye ukhuphele uludwe"],
    ["On A4, as a PDF to download or on paper. The dates run across the top and the positions down the side.", "Op A4, as ’n PDF om af te laai of op papier. Die datums loop bo oor en die poste af die kant.", "Ku-A4, njenge-PDF yokulanda noma ephepheni. Izinsuku ziya phezulu nezikhundla ziye eceleni.", "Kwi-A4, njenge-PDF yokukhuphela okanye epapasheni. Imihla ihamba ngaphezulu nezikhundla ziye ecaleni."],
    ["How long", "Hoe lank", "Isikhathi esingakanani", "Ixesha elingakanani"],
    ["Starting on", "Begin op", "Kuqala ngo", "Iqala ngo"],
    ["Page shape", "Bladsyvorm", "Isimo sekhasi", "Imilo yephepha"],
    ["Portrait", "Regop", "Ume mpo", "Imile nkqo"],
    ["Landscape", "Dwars", "Elele", "Ilathe"],
    ["6 weeks", "6 weke", "Amasonto ayi-6", "Iiveki ezi-6"],
    ["2 months", "2 maande", "Izinyanga ezi-2", "Iinyanga ezi-2"],
    ["A quarter", "’n Kwartaal", "Ikota", "Ikota"],
    ["6 months", "6 maande", "Izinyanga ezi-6", "Iinyanga ezi-6"],
    ["A year", "’n Jaar", "Unyaka", "Unyaka"],
    ["{n} week", "{n} week", "Isonto elingu-{n}", "Iveki e-{n}"],
    ["{n} weeks", "{n} weke", "Amasonto angu-{n}", "Iiveki ezi-{n}"],
    ["Download PDF", "Laai PDF af", "Landa i-PDF", "Khuphela i-PDF"],
    ["No service", "Geen diens", "Akukho nkonzo", "Akukho nkonzo"],
    ["The service is not taking place this Sunday", "Die diens vind nie hierdie Sondag plaas nie", "Inkonzo ayenzeki leli Sonto", "Inkonzo ayiqhubeki kule Cawa"],
    ["Cancelled: {reason}", "Gekanselleer: {reason}", "Kukhanselwe: {reason}", "Kurhoxisiwe: {reason}"],
    ["More for the {service} on {date}", "Meer vir die {service} op {date}", "Okwengeziwe ku-{service} ngo-{date}", "Ngaphezulu kwi-{service} ngomhla we-{date}"],
    ["Cancel this service…", "Kanselleer hierdie diens…", "Khansela le nkonzo…", "Rhoxisa le nkonzo…"],
    ["Put this service back…", "Sit hierdie diens terug…", "Buyisa le nkonzo…", "Buyisela le nkonzo…"],
    ["Cancel this service", "Kanselleer hierdie diens", "Khansela le nkonzo", "Rhoxisa le nkonzo"],
    ["Put this service back", "Sit hierdie diens terug", "Buyisa le nkonzo", "Buyisela le nkonzo"],
    ["The service goes back on the roster, and so does everyone who was on it.", "Die diens gaan terug op die rooster, en almal wat daarop was ook.", "Inkonzo ibuyela ohlwini, kanye nabo bonke ababekuyo.", "Inkonzo ibuyela kuluhlu, kunye nabo bonke ababekuyo."],
    ["Why? It is shown on the roster", "Hoekom? Dit word op die rooster gewys", "Kungani? Kuboniswa ohlwini", "Kutheni? Iboniswa kuluhlu"],
    ["e.g. Public holiday", "bv. Openbare vakansiedag", "isb. Iholide likahulumeni", "umz. Iholide yoluntu"],
    ["Everyone on the roster stays on it, out of sight, so you can put the service back at any time.", "Almal op die rooster bly daarop, uit sig, sodat jy die diens enige tyd kan terugsit.", "Wonke umuntu osohlwini uhlala kulo, engabonwa, ukuze ubuyise inkonzo noma yinini.", "Wonke umntu osekuluhlu uhlala kulo, engabonwa, ukuze ubuyisele inkonzo nanini na."],
    ["Only the {service}", "Net die {service}", "Kuphela i-{service}", "Yi-{service} kuphela"],
    ["All {n} services on {date}", "Al {n} dienste op {date}", "Zonke izinkonzo ezingu-{n} ngo-{date}", "Zonke iinkonzo ezi-{n} ngomhla we-{date}"],
    ["Let the people serving know", "Laat die mense wat dien weet", "Azisa abantu abakhonzayo", "Yazisa abantu abakhonzayo"],
    ["{n} person is on the roster. They get a friendly message in Church & Trellis.", "{n} persoon is op die rooster. Hulle kry ’n vriendelike boodskap in Church & Trellis.", "Umuntu ongu-{n} usohlwini. Uthola umyalezo onobungane ku-Church & Trellis.", "Umntu o-{n} usekuluhlu. Ufumana umyalezo onobubele kwi-Church & Trellis."],
    ["{n} people are on the roster. They get a friendly message in Church & Trellis.", "{n} mense is op die rooster. Hulle kry ’n vriendelike boodskap in Church & Trellis.", "Abantu abangu-{n} basohlwini. Bathola umyalezo onobungane ku-Church & Trellis.", "Abantu aba-{n} bakuluhlu. Bafumana umyalezo onobubele kwi-Church & Trellis."],
    ["Yes, cancel it", "Ja, kanselleer dit", "Yebo, yikhansele", "Ewe, yirhoxise"],
    ["Service cancelled", "Diens gekanselleer", "Inkonzo ikhanseliwe", "Inkonzo irhoxisiwe"],
    ["{n} services cancelled", "{n} dienste gekanselleer", "Izinkonzo ezingu-{n} zikhanseliwe", "Iinkonzo ezi-{n} zirhoxisiwe"],
    ["Service put back", "Diens teruggesit", "Inkonzo ibuyisiwe", "Inkonzo ibuyiselwe"],
    ["{n} services put back", "{n} dienste teruggesit", "Izinkonzo ezingu-{n} zibuyisiwe", "Iinkonzo ezi-{n} zibuyiselwe"],
    ["{n} person told", "{n} persoon laat weet", "Umuntu ongu-{n} wazisiwe", "Umntu o-{n} waziswe"],
    ["{n} people told", "{n} mense laat weet", "Abantu abangu-{n} bazisiwe", "Abantu aba-{n} baziswe"],
    ["{n} can’t open Church & Trellis yet – tell them yourself", "{n} kan nog nie Church & Trellis oopmaak nie – sê vir hulle self", "Abangu-{n} abakakwazi ukuvula i-Church & Trellis – ubatshele wena", "Aba-{n} abakakwazi ukuvula i-Church & Trellis – ubaxelele wena"],
    ["Your {service} on {date} is cancelled", "Jou {service} op {date} is gekanselleer", "I-{service} yakho ngo-{date} ikhanseliwe", "I-{service} yakho ngomhla we-{date} irhoxisiwe"],
    ["Good news: the {service} on {date} is back on", "Goeie nuus: die {service} op {date} vind weer plaas", "Izindaba ezinhle: i-{service} ngo-{date} iyabuya", "Iindaba ezimnandi: i-{service} ngomhla we-{date} iyabuya"],
    ["Hi {name}, just a friendly note that the {service} on {date} won’t be taking place{why}. You’re off the hook that day, and we’re so grateful for the way you serve. If it’s put back on, we’ll let you know. See you soon! 🙏", "Hallo {name}, net ’n vriendelike nota dat die {service} op {date} nie plaasvind nie{why}. Jy is daardie dag van diens vrygestel, en ons is baie dankbaar vir hoe jy dien. As dit weer op die program kom, laat ons jou weet. Sien jou binnekort! 🙏", "Sawubona {name}, siyakwazisa nje ukuthi i-{service} ngo-{date} ngeke yenzeke{why}. Awudingeki kuleso sikhathi, futhi siyabonga kakhulu ngendlela okhonza ngayo. Uma ibuyiselwa, sizokwazisa. Sizobonana maduze! 🙏", "Molo {name}, siyakwazisa nje ukuba i-{service} ngomhla we-{date} ayiyi kuqhubeka{why}. Awufuneki ngaloo mini, kwaye sinombulelo omkhulu ngendlela okhonza ngayo. Ukuba ibuyiselwa, siya kukwazisa. Singabonana kungekudala! 🙏"],
    ["Hi {name}, good news – the {service} on {date} is back on! You’re on the roster again for what you were asked to do. Thank you for serving! 🙏", "Hallo {name}, goeie nuus – die {service} op {date} vind weer plaas! Jy is weer op die rooster vir wat jy gevra is om te doen. Dankie dat jy dien! 🙏", "Sawubona {name}, izindaba ezinhle – i-{service} ngo-{date} iyabuya! Usohlwini futhi ngalokho obekucelwe ukukwenza. Siyabonga ngokukhonza! 🙏", "Molo {name}, iindaba ezimnandi – i-{service} ngomhla we-{date} iyabuya! Ukuluhlu kwakhona kwisinto obucelwe ukuyenza. Enkosi ngokukhonza! 🙏"],
    ["Which term", "Watter kwartaal", "Yiliphi ithemu", "Yeyiphi ikota"],
    ["Term {n} {year}", "Kwartaal {n} {year}", "Ithemu {n} {year}", "Ikota {n} {year}"],
    ["Which services", "Watter dienste", "Yiziphi izinkonzo", "Zeziphi iinkonzo"],
    ["There are no services between these dates.", "Daar is geen dienste tussen hierdie datums nie.", "Azikho izinkonzo phakathi kwalezi zinsuku.", "Akukho nkonzo phakathi kwale mihla."],
    ["{n} page", "{n} bladsy", "Ikhasi elingu-{n}", "Iphepha eli-{n}"],
    ["{n} pages", "{n} bladsye", "Amakhasi angu-{n}", "Amaphepha ali-{n}"],
    ["Nobody is on the roster for these services yet.", "Niemand is nog op die rooster vir hierdie dienste nie.", "Akekho osohlelweni lwalezi zinkonzo okwamanje.", "Akukho mntu ukuludwe lwezi nkonzo okwangoku."],
    ["page {n} of {total}", "bladsy {n} van {total}", "ikhasi {n} kwangu-{total}", "iphepha {n} kwali-{total}"],
    ["Printed {date}", "Gedruk {date}", "Kuphrintwe ngo-{date}", "Kuprintwe ngo-{date}"],
    ["Set tooltip", "Stel tooltip in", "Hlela i-tooltip", "Hlela i-tooltip"],
    ["Tooltip text for this position (shown when mouse hovers over it). Leave blank for no tooltip.", "Tooltip-tekst vir hierdie posisie (word gewys as die muis oor dit skyf). Laat leeg sonder 'n tooltip.", "Umbuzo we-tooltip kweli sikelelo (uyabonwa ngemuva kokuthi igwa libheke ngayo). Ningaki ngane ukuba kungaphandle komsebenzi we-tooltip.", "Umbuzo we-tooltip kweli sikelelo (uyabonwa ngemuva kokuthi igwa libheke ngayo). Ningaki ngane ukuba kungaphandle komsebenzi we-tooltip."],
    ["Tooltip text for {position} (shown when mouse hovers over it). Leave blank to remove.", "Tooltip-tekst vir {position} (word gewys as die muis oor dit skyf). Laat leeg om te verwyder.", "Umbuzo we-tooltip kwe-{position} (uyabonwa ngemuva kokuthi igwa libheke ngayo). Ningaki ngane ukuba ukususa.", "Umbuzo we-tooltip kwe-{position} (uyabonwa ngemuva kokuthi igwa libheke ngayo). Ningaki ngane ukuba ukususa."],
    ["tooltip set", "tooltip ingestel", "i-tooltip ihleliwe", "i-tooltip ihleliwe"],
    ["tooltip removed", "tooltip verwyder", "i-tooltip isusisiwe", "i-tooltip isusisiwe"],
    ["More for {position}", "Meer vir {position}", "Okunye kwe-{position}", "Okunye ye-{position}"],
    ["Edit the tooltip…", "Wysig die tooltip…", "Hlela i-tooltip…", "Hlela i-tooltip…"],
    ["Add a tooltip…", "Voeg 'n tooltip by…", "Engeza i-tooltip…", "Yongeza i-tooltip…"],
    ["Delete this position…", "Skrap hierdie posisie…", "Susa lesi sikhundla…", "Cima esi sikhundla…"],
    ["Tooltip for {position}", "Tooltip vir {position}", "I-tooltip ye-{position}", "I-tooltip ye-{position}"],
    ["Shown when someone points at this position on the roster.", "Word gewys wanneer iemand na hierdie posisie op die rooster wys.", "Iyabonakala uma umuntu ekhomba lesi sikhundla ohlwini.", "Iyabonakala xa umntu ekhomba esi sikhundla kuluhlu."],
    ["Tooltip", "Tooltip", "I-tooltip", "I-tooltip"],
    ["Remove tooltip", "Verwyder tooltip", "Susa i-tooltip", "Susa i-tooltip"],
    ["Delete {position}?", "Skrap {position}?", "Susa i-{position}?", "Cima i-{position}?"],
    ["{position} will be taken off every roster and deleted. This can’t be undone.", "{position} sal van elke rooster afgehaal en geskrap word. Dit kan nie ongedaan gemaak word nie.", "I-{position} izosuswa kuzo zonke izinhlu futhi isuswe. Lokhu akunakuphindiswa.", "I-{position} iya kususwa kuzo zonke iinkcukacha kwaye icinywe. Oku akunakuphindwa."],
    ["{n} person is on this position – they stay in People.", "{n} persoon is op hierdie posisie – hulle bly in Mense.", "Umuntu o-{n} usesikhundleni – uhlala ku-People.", "Umntu o-{n} usesikhundleni – uhlala kwi-People."],
    ["{n} people are on this position – they stay in People.", "{n} mense is op hierdie posisie – hulle bly in Mense.", "Abantu abangu-{n} basesikhundleni – bahlala ku-People.", "Abantu aba-{n} basesikhundleni – bahlala kwi-People."],
    ["{n} coming scheduled position on the roster will be removed.", "{n} komende geroosterde plek op die rooster sal verwyder word.", "Isikhundla esihleliwe esi-{n} esizayo ohlelweni sizosuswa.", "Isikhundla esicwangcisiweyo esi-{n} esizayo kuludwe siza kususwa."],
    ["{n} coming scheduled positions on the roster will be removed.", "{n} komende geroosterde plekke op die rooster sal verwyder word.", "Izikhundla ezihleliwe ezi-{n} ezizayo ohlelweni zizosuswa.", "Izikhundla ezicwangcisiweyo ezi-{n} ezizayo kuludwe ziza kususwa."],
    ["{n} past scheduled position will be removed from the history.", "{n} verlede geroosterde plek sal uit die geskiedenis verwyder word.", "Isikhundla esihleliwe esi-{n} esidlule sizosuswa emlandweni.", "Isikhundla esicwangcisiweyo esi-{n} esadlulayo siza kususwa kwimbali."],
    ["{n} past scheduled positions will be removed from the history.", "{n} verlede geroosterde plekke sal uit die geskiedenis verwyder word.", "Izikhundla ezihleliwe ezi-{n} ezidlule zizosuswa emlandweni.", "Izikhundla ezicwangcisiweyo ezi-{n} ezadlulayo ziza kususwa kwimbali."],
    ["If it is only not needed for a while, switch it off under Rosters → Set up → Services instead.", "As dit net 'n tydjie nie nodig is nie, skakel dit eerder af onder Roosters → Stel op → Dienste.", "Uma kungadingeki isikhashana nje, yivale ngaphansi kwe-Rosters → Setha → Services.", "Ukuba ayifuneki nje okwexeshana, yivale phantsi kwe-Rosters → Seka → Services."],
    ["Delete position", "Skrap posisie", "Susa isikhundla", "Cima isikhundla"],
    ["{position} deleted", "{position} geskrap", "I-{position} isusiwe", "I-{position} icinyiwe"],
    ["New position", "Nuwe posisie", "Isikhundla esisha", "Isikhundla esitsha"],
    ["optional", "opsioneel", "ngokuzithandela", "ukhetho"],
    ["May be overcommitted", "Kan oorlaai wees", "Kungenzeka ukuthi unemisebenzi eminingi kakhulu", "Kusenokwenzeka ukuba unemisebenzi emininzi kakhulu"],
    ["Rostered for two jobs at the same service", "Op die rooster vir twee take by dieselfde diens", "Ubhalelwe imisebenzi emibili enkonzweni efanayo", "Ubhalwe kwimisebenzi emibini kwinkonzo efanayo"],
    ["Only {n} days after they last served at {position} – they asked for one every {m} days", "Net {n} dae nadat hulle laas by {position} gedien het – hulle het een elke {m} dae gevra", "Kuphela ezinsukwini ezi-{n} emva kokuba bekhonze kokugcina e-{position} – bacele okukodwa njalo ngezinsuku ezi-{m}", "Kuphela kwiintsuku ezi-{n} emva kokuba bekhonze okokugqibela e-{position} – bacele enye yonke iintsuku ezi-{m}"],
    ["{n} person may be overcommitted – their name flashes", "{n} persoon kan oorlaai wees – hul naam flikker", "{n} umuntu kungenzeka ukuthi unemisebenzi eminingi kakhulu – igama lakhe liyakhanya", "{n} umntu usenokuba unemisebenzi emininzi kakhulu – igama lakhe liyakhanya"],
    ["{n} people may be overcommitted – their names flash", "{n} mense kan oorlaai wees – hul name flikker", "{n} abantu kungenzeka ukuthi banemisebenzi eminingi kakhulu – amagama abo ayakhanya", "{n} abantu basenokuba nemisebenzi emininzi kakhulu – amagama abo ayakhanya"],
    ["{name} hasn’t been told yet – use Send updates", "{name} is nog nie ingelig nie – gebruik Stuur opdaterings", "{name} akazaziswa okwamanje – sebenzisa Thumela izibuyekezo", "{name} akazaziswa okwangoku – sebenzisa Thumela uhlaziyo"],
    ["{n} change waiting – use Send updates to tell them", "{n} verandering wag – gebruik Stuur opdaterings om hulle in te lig", "Ushintsho olu-{n} lulindile – sebenzisa Thumela izibuyekezo ukubazisa", "Utshintsho olu-{n} lulindile – sebenzisa Thumela uhlaziyo ukubazisa"],
    ["{n} changes waiting – use Send updates to tell them", "{n} veranderinge wag – gebruik Stuur opdaterings om hulle in te lig", "Izinguquko ezingu-{n} zilindile – sebenzisa Thumela izibuyekezo ukubazisa", "Utshintsho olu-{n} lulindile – sebenzisa Thumela uhlaziyo ukubazisa"],
    ["Nobody is told until this month’s roster is published", "Niemand word ingelig voordat hierdie maand se rooster gepubliseer is nie", "Akekho ozaziswayo kuze kushicilelwe uhlelo lwale nyanga", "Akukho mntu uzaziswayo de kupapashwe uludwe lwale nyanga"],
    ["They’ve asked everyone in this position to take their place.", "Hulle het almal in hierdie posisie gevra om hulle plek in te neem.", "Bacele wonke umuntu kulesi sikhundla ukuthi athathe indawo yabo.", "Bacele wonke umntu kwesi sikhundla ukuba athathe indawo yabo."],
    ["Just tell my leader", "Sê net vir my leier", "Mane umtshele umholi wami", "Mane ubuyisele kumkhokheli wam"],
    ["Just tell the church office", "Sê net vir die kerkkantoor", "Mane utshele ihhovisi lebandla", "Mane ubuyisele kwi-ofisi yecawa"],  // needs a fluent speaker
    ["Your department leader, {name}, will be told and will find someone.", "Jou departementsleier, {name}, word ingelig en sal iemand kry.", "Umholi wakho womnyango, u-{name}, uzotshelwa futhi uzothola omunye.", "Inkokheli yakho yesebe, u-{name}, iya kuxelelwa kwaye iya kufumana omnye."],  // needs a fluent speaker
    ["The church office will be told and will find someone.", "Die kerkkantoor word ingelig en sal iemand kry.", "Ihhovisi lebandla lizotshelwa futhi lizothola omunye.", "I-ofisi yecawa iya kuxelelwa kwaye iya kufumana omnye."],  // needs a fluent speaker
    ["Published – volunteers can see it and answer.", "Gepubliseer – vrywilligers kan dit sien en antwoord.", "Kushicilelwe – abazinikele bangakubona futhi baphendule.", "Ipapashiwe – abaxhasi banokuyibona baphendule."],  // needs a fluent speaker
    ["This month’s roster is already out. Ask the church office if something needs to change.", "Hierdie maand se rooster is reeds uit. Vra die kerkkantoor as iets verander moet word.", "Irosta yale nyanga isivele ishicilelwe. Cela ihhovisi lebandla uma kukhona okudinga ukushintshwa.", "Irosta yeli nyanga sele ipapashiwe. Cela i-ofisi yecawa ukuba kukho into efuna ukutshintshwa."],  // needs a fluent speaker
    ["They’ll find someone.", "Hulle sal iemand kry.", "Bazothola omunye umuntu.", "Baza kufumana omnye umntu."],
    ["When someone can’t make it", "Wanneer iemand nie kan kom nie", "Uma othile engakwazi ukuza", "Xa umntu engakwazi ukuza"],
    ["Tell my leader", "Sê vir my leier", "Tshela umholi wami", "Yazisa umkhokheli wam"],
    ["Ask the next free person", "Vra die volgende vrye persoon", "Cela umuntu okhululekile olandelayo", "Cela umntu okhululekileyo olandelayo"],
    ["{name} has until {time} to answer", "{name} het tot {time} om te antwoord", "U-{name} unaze kuze kube yi-{time} ukuphendula", "U-{name} unexesha kude kube yi-{time} lokuphendula"],
    ["Asked: {names}", "Gevra: {names}", "Kucelwe: {names}", "Kucelwe: {names}"],
    ["Nobody could take {name}’s place", "Niemand kon {name} se plek inneem nie", "Akekho owakwazi ukuthatha indawo ka-{name}", "Akukho mntu wakwazi ukuthatha indawo ka-{name}"],
    ["Nobody could take {name}’s place:", "Niemand kon {name} se plek inneem nie:", "Akekho owakwazi ukuthatha indawo ka-{name}:", "Akukho mntu wakwazi ukuthatha indawo ka-{name}:"],
    ["{name} can’t make it. Could you take their place? Please answer by {time}:", "{name} kan nie kom nie. Kan jy hulle plek inneem? Antwoord asseblief teen {time}:", "U-{name} akakwazi ukuza. Ungathatha indawo yakhe? Sicela uphendule ngaphambi kwe-{time}:", "U-{name} akakwazi ukuza. Ungathatha indawo yakhe? Nceda uphendule ngaphambi kwe-{time}:"],
    ["We’ll ask the next free person to take your place, one at a time.", "Ons sal die volgende vrye persoon vra om jou plek in te neem, een op ’n slag.", "Sizocela umuntu okhululekile olandelayo ukuthi athathe indawo yakho, oyedwa ngesikhathi.", "Siza kucela umntu okhululekileyo olandelayo ukuba athathe indawo yakho, omnye ngexesha."],
    ["Nobody else is free that day, so your leader will find someone.", "Niemand anders is daardie dag vry nie, so jou leier sal iemand kry.", "Akekho omunye okhululekile ngalolo suku, ngakho umholi wakho uzothola omunye.", "Akukho mntu wumbi okhululekileyo ngalo mhla, ngoko umkhokheli wakho uza kufumana omnye."],
    ["Stopped: they can come after all", "Gestop: hulle kan tog kom", "Kumiswe: bangakwazi ukuza ekugcineni", "Kumisiwe: banokufika ekugqibeleni"],
    ["Nobody could take your place. Your leader and the church office have been told.", "Niemand kon jou plek inneem nie. Jou leier en die kerkkantoor is ingelig.", "Akekho owakwazi ukuthatha indawo yakho. Umholi wakho nehhovisi lebandla sebaziswe.", "Akukho mntu wakwazi ukuthatha indawo yakho. Umkhokheli wakho neofisi yecawe baziswe."],
    ["They can come after all", "Hulle kan tog kom", "Bangakwazi ukuza ekugcineni", "Banokufika ekugqibeleni"],
    ["I can come after all", "Ek kan tog kom", "Ngingakwazi ukuza ekugcineni", "Ndinokufika ekugqibeleni"],
    ["Stopped asking – they’re serving again", "Gestop met vra – hulle dien weer", "Siyekile ukucela – baphinde basebenze", "Siyekile ukucela – baphinde basebenze"],
    ["the next person", "die volgende persoon", "umuntu olandelayo", "umntu olandelayo"],
    ["Ask everyone in this position", "Vra almal in hierdie posisie", "Cela wonke umuntu kulesi sikhundla", "Cela wonke umntu kwesi sikhundla"],
    ["The first person to say yes takes your place.", "Die eerste persoon wat ja sê, neem jou plek in.", "Umuntu wokuqala osho ukuthi yebo uthatha indawo yakho.", "Umntu wokuqala owamkela uthatha indawo yakho."],
    ["Anything to tell your leader? (only your leader and the church office see it)", "Iets om jou leier te vertel? (net jou leier en die kerkkantoor sien dit)", "Kukhona ofuna ukukutshela umholi wakho? (umholi wakho nehhovisi lebandla kuphela abakubonayo)", "Ikho into ofuna ukuyixelela inkokeli yakho? (inkokeli yakho kuphela ne-ofisi yecawa abayibonayo)"],
    ["Your department leader and the church office are told, and can see who you asked.", "Jou departementsleier en die kerkkantoor word ingelig en kan sien wie jy gevra het.", "Umholi womnyango wakho nehhovisi lebandla bayaziswa, futhi bangabona ukuthi ucele bani.", "Inkokeli yesebe lakho ne-ofisi yecawa bayaziswa, kwaye banokubona ukuba ucele bani."],
    ["Your department leader and the church office will be told, and will find someone.", "Jou departementsleier en die kerkkantoor sal ingelig word en sal iemand vind.", "Umholi womnyango wakho nehhovisi lebandla bazokwaziswa, futhi bazothola umuntu.", "Umkhokheli wesebe lakho neofisi yecawa baya kwaziswa, kwaye baya kufumana umntu."],
    ["You’re offline, so nobody has been asked to take your place. Your answer is kept, and goes to your leader when you’re back online.", "Jy is aflyn, so niemand is gevra om jou plek in te neem nie. Jou antwoord word gehou, en gaan na jou leier wanneer jy weer aanlyn is.", "Awuxhunyiwe, ngakho akekho oceliwe ukuthi athathe indawo yakho. Impendulo yakho igciniwe, futhi izoya kumholi wakho uma usuxhunyiwe futhi.", "Akuqhagamshelwanga, ngoko akukho mntu ucelweyo ukuba athathe indawo yakho. Impendulo yakho igciniwe, kwaye iya kuya kumkhokeli wakho xa uphinde waqhagamshelwa."],   // zu, xh: needs a fluent speaker
    ["{name} can’t make it and asks if anyone could take their place:", "{name} kan nie kom nie en vra of iemand hulle plek kan inneem:", "{name} akakwazi ukuza futhi uyabuza ukuthi kukhona ongathatha indawo yakhe yini:", "{name} akakwazi ukuza kwaye ubuza ukuba ikho na ongathatha indawo yakhe:"],
    ["Someone else took it", "Iemand anders het dit geneem", "Omunye umuntu usethathile", "Omnye umntu uyithatyile"],
    ["You asked everyone in this position to take your place – waiting for someone to say yes.", "Jy het almal in hierdie posisie gevra om jou plek in te neem – wag vir iemand om ja te sê.", "Ucele wonke umuntu kulesi sikhundla ukuthi athathe indawo yakho – kulindwe umuntu oshoyo ukuthi yebo.", "Ucele wonke umntu kwesi sikhundla ukuba athathe indawo yakho – kulindwe umntu owamkelayo."],
    ["Ready", "Gereed", "Kulungile", "Kulungile"],
    ["Start a draft for {month}", "Begin ’n konsep vir {month}", "Qala okusalungiswayo kwe-{month}", "Qala uyilo lwe-{month}"],
    ["Mark {month} ready", "Merk {month} as gereed", "Maka i-{month} njengelungile", "Phawula i-{month} njengelungile"],
    ["Check and publish", "Gaan na en publiseer", "Hlola bese ushicilela", "Khangela uze upapashe"],
    ["Nobody sees this month yet. Names show in grey, and nobody is asked until you publish.", "Niemand sien hierdie maand nog nie. Name wys in grys, en niemand word gevra voordat jy publiseer nie.", "Akekho ubona le nyanga okwamanje. Amagama abonakala ngokumpunga, futhi akekho ocelwayo kuze kube ushicilela.", "Akukho mntu ubona le nyanga okwangoku. Amagama abonakala ngokumbhoxo, kwaye akukho mntu ucelwayo de upapashe."],
    ["Everything is ready to check. Nobody is told until you publish.", "Alles is gereed om na te gaan. Niemand word ingelig voordat jy publiseer nie.", "Konke kulungele ukuhlolwa. Akekho ozaziswayo kuze kube ushicilela.", "Yonke into ilungele ukukhangelwa. Akukho mntu uzaziswayo de upapashe."],
    ["no longer needed for", "word nie meer benodig vir", "akasadingeki ku-", "akasadingeki ku-"],
    ["asked to serve:", "gevra om te dien:", "ucelwe ukuthi akhonze:", "ucelwe ukuba akhonze:"],
    ["{n} change since publishing", "{n} verandering sedert publisering", "Ushintsho olu-{n} kusukela kushicilelwe", "Utshintsho olu-{n} ukusukela kwapapashwa"],
    ["{n} changes since publishing", "{n} veranderinge sedert publisering", "Izinguquko ezingu-{n} kusukela kushicilelwe", "Utshintsho olu-{n} ukusukela kwapapashwa"],
    ["Show list", "Wys lys", "Bonisa uhlu", "Bonisa uluhlu"],
    ["Hide list", "Versteek lys", "Fihla uhlu", "Fihla uluhlu"],
    ["Nobody has been told yet. These people will hear from you:", "Niemand is nog ingelig nie. Hierdie mense sal van jou hoor:", "Akekho ozaziswe okwamanje. Laba bantu bazozwa kuwe:", "Akukho mntu uzaziswe okwangoku. Aba bantu baza kuva kuwe:"],
    ["Send updates", "Stuur opdaterings", "Thumela izibuyekezo", "Thumela uhlaziyo"],
    ["Don’t tell them", "Moenie vir hulle sê nie", "Ungabatsheli", "Ungabaxeleli"],
    ["Don’t tell {n} person?", "Moenie {n} persoon vertel nie?", "Ungamtsheli umuntu o-{n}?", "Ungamxeleli umntu o-{n}?"],   // zu, xh: needs a fluent speaker
    ["Don’t tell {n} people?", "Moenie {n} mense vertel nie?", "Ungabatsheli abantu abangu-{n}?", "Ungabaxeleli abantu abayi-{n}?"],   // zu, xh: needs a fluent speaker
    ["They stay on the roster and can see it in the app, but get no message.", "Hulle bly op die rooster en kan dit in die toep sien, maar kry geen boodskap nie.", "Bahlala ohlelweni futhi bangalubona ku-app, kodwa abatholi mlayezo.", "Bahlala kuludwe kwaye banokulubona kwi-app, kodwa abafumani myalezo."],   // zu, xh: needs a fluent speaker
    ["Your changes stay and show in the app, but these people get no message.", "Jou veranderinge bly en wys in die toep, maar hierdie mense kry geen boodskap nie.", "Izinguquko zakho ziyahlala futhi ziyabonakala ku-app, kodwa laba bantu abatholi mlayezo.", "Utshintsho lwakho luhlala lubonakala kwi-app, kodwa aba bantu abafumani myalezo."],   // zu, xh: needs a fluent speaker
    ["{n} person was asked to serve.", "{n} persoon is gevra om te dien.", "Umuntu o-{n} ucelwe ukuthi akhonze.", "Umntu o-{n} ucelwe ukuba akhonze."],   // zu, xh: needs a fluent speaker
    ["{n} people were asked to serve.", "{n} mense is gevra om te dien.", "Abantu abangu-{n} bacelwe ukuthi bakhonze.", "Abantu abayi-{n} bacelwe ukuba bakhonze."],   // zu, xh: needs a fluent speaker
    ["{n} person was taken off after saying yes.", "{n} persoon is afgehaal nadat hulle ja gesê het.", "Umuntu o-{n} ukhishiwe ngemva kokuvuma.", "Umntu o-{n} ususiwe emva kokuvuma."],   // zu, xh: needs a fluent speaker
    ["{n} people were taken off after saying yes.", "{n} mense is afgehaal nadat hulle ja gesê het.", "Abantu abangu-{n} bakhishiwe ngemva kokuvuma.", "Abantu abayi-{n} basusiwe emva kokuvuma."],   // zu, xh: needs a fluent speaker
    ["They stay on the roster and can see it in the app.", "Hulle bly op die rooster en kan dit in die toep sien.", "Bahlala ohlelweni futhi bangalubona ku-app.", "Bahlala kuludwe kwaye banokulubona kwi-app."],   // zu, xh: needs a fluent speaker
    ["They get no message now. They are still reminded to answer before the day.", "Hulle kry nou geen boodskap nie. Hulle word steeds voor die dag herinner om te antwoord.", "Abatholi mlayezo manje. Basazokhunjuzwa ukuthi baphendule ngaphambi kosuku.", "Abafumani myalezo ngoku. Basaza kukhunjuzwa ukuba baphendule phambi kosuku."],   // zu, xh: needs a fluent speaker
    ["Your changes stay and show in the app. Nobody here gets a message now. Those asked to serve are still reminded to answer before the day.", "Jou veranderinge bly en wys in die toep. Niemand hier kry nou ’n boodskap nie. Dié wat gevra is om te dien, word steeds voor die dag herinner om te antwoord.", "Izinguquko zakho ziyahlala futhi ziyabonakala ku-app. Akekho lapha othola umlayezo manje. Abacelwe ukuthi bakhonze basazokhunjuzwa ukuthi baphendule ngaphambi kosuku.", "Utshintsho lwakho luhlala lubonakala kwi-app. Akukho mntu apha ufumana umyalezo ngoku. Abo bacelwe ukuba bakhonze basaza kukhunjuzwa ukuba baphendule phambi kosuku."],   // zu, xh: needs a fluent speaker
    ["You’re offline, so nothing has changed yet. Your changes stay on the list until you’re back online.", "Jy is van lyn af, so niks het nog verander nie. Jou veranderinge bly op die lys totdat jy weer aanlyn is.", "Awuxhunyiwe ku-inthanethi, ngakho akukho okushintshile okwamanje. Izinguquko zakho zihlala ohlwini uze uxhumeke futhi.", "Awukho kwi-intanethi, ngoko akukho nto itshintshileyo okwangoku. Utshintsho lwakho luhlala eluhlwini ude ubuyele kwi-intanethi."],   // zu, xh: needs a fluent speaker
    ["They will not hear about it.", "Hulle sal nie daarvan hoor nie.", "Ngeke bezwe ngalokhu.", "Abasayi kuva ngako."],   // zu, xh: needs a fluent speaker
    ["Send updates instead", "Stuur eerder opdaterings", "Kunalokho, thumela izibuyekezo", "Endaweni yoko, thumela uhlaziyo"],   // zu, xh: needs a fluent speaker
    ["{n} person could not be told. They stay on the list, so you can try again.", "{n} persoon kon nie ingelig word nie. Hulle bly op die lys, sodat jy weer kan probeer.", "Umuntu ongu-{n} akakwazanga ukwaziswa. Usala ohlwini, ngakho ungazama futhi.", "Umntu o-{n} akakwazanga ukwaziswa. Uhlala eluhlwini, ngoko ungazama kwakhona."],   // zu, xh: needs a fluent speaker
    ["{n} people could not be told. They stay on the list, so you can try again.", "{n} mense kon nie ingelig word nie. Hulle bly op die lys, sodat jy weer kan probeer.", "Abantu abangu-{n} abakwazanga ukwaziswa. Basala ohlwini, ngakho ungazama futhi.", "Abantu aba-{n} abakwazanga ukwaziswa. Bahlala eluhlwini, ngoko ungazama kwakhona."],   // zu, xh: needs a fluent speaker
    ["Nobody has been told yet", "Niemand is nog ingelig nie", "Akekho ozaziswe okwamanje", "Akukho mntu uzaziswe okwangoku"],   // zu, xh: needs a fluent speaker
    ["You’re offline, so nobody has been told yet. Your changes stay on the list until you’re back online.", "Jy is van lyn af, so niemand is nog ingelig nie. Jou veranderinge bly op die lys totdat jy weer aanlyn is.", "Awuxhunyiwe ku-inthanethi, ngakho akekho ozaziswe okwamanje. Izinguquko zakho zisala ohlwini uze uxhumeke futhi.", "Awukho kwi-intanethi, ngoko akukho mntu uzaziswe okwangoku. Utshintsho lwakho luhlala eluhlwini ude ubuyele kwi-intanethi."],   // zu, xh: needs a fluent speaker
    ["Sending…", "Stuur tans…", "Kuyathunyelwa…", "Kuyathunyelwa…"],   // zu, xh: needs a fluent speaker
    ["Allow leaders to edit after publishing", "Laat leiers toe om na publisering te wysig", "Vumela abaholi ukuthi bahlele ngemuva kokushicilela", "Vumela abakhokheli ukuba balungise emva kokupapasha"],
    ["Leaders can still change their own department’s roster once a month is published. You choose when people are told, with Send updates.", "Leiers kan steeds hul eie departement se rooster verander nadat ’n maand gepubliseer is. Jy kies wanneer mense ingelig word, met Stuur opdaterings.", "Abaholi basengakwazi ukushintsha uhlelo lomnyango wabo uma inyanga isishicilelwe. Wena ukhetha ukuthi abantu bazaziswa nini, nge-Thumela izibuyekezo.", "Abakhokheli basenako ukutshintsha uludwe lesebe labo emva kokuba inyanga ipapashiwe. Wena ukhetha ukuba abantu bazaziswa nini, nge-Thumela uhlaziyo."],
    ["Prepare existing rosters", "Berei bestaande roosters voor", "Lungisa izinhlelo ezikhona", "Lungisa uludwe olukhoyo"],
    ["Done – drafts are on. You can run this again safely.", "Klaar – konsepte is aan. Jy kan dit gerus weer laat loop.", "Kwenziwe – okusalungiswayo kuvuliwe. Ungakwenza futhi ngokuphepha.", "Kugqityiwe – uyilo luvuliwe. Ungaphinda ukwenze ngokukhuselekileyo."],
    ["Run this once to turn on drafts. Every scheduled position already on the roster stays as it is, and nobody is told anything.", "Doen dit een keer om konsepte aan te skakel. Elke geroosterde plek wat reeds op die rooster is, bly soos dit is, en niemand word iets vertel nie.", "Yenza lokhu kanye ukuvula okusalungiswayo. Isikhundla ngasinye esihleliwe esisohlelweni lihlala linjalo, futhi akekho ozaziswayo lutho.", "Yenza oku kanye ukuvula uyilo. Isikhundla ngasinye esicwangcisiweyo esele sikuludwe lihlala linjalo, kwaye akukho mntu uzaziswayo nto."],
    ["That didn’t work – please try again", "Dit het nie gewerk nie – probeer asseblief weer", "Lokho akusebenzanga – sicela uzame futhi", "Oko akusebenzanga – nceda uzame kwakhona"],
    ["Only an Administrator can prepare the rosters.", "Net ’n Administrateur kan die roosters voorberei.", "Umlawuli kuphela ongalungisa izinhlelo.", "Ngumlawuli kuphela onokulungisa uludwe."],
    ["Only the roster team can change this.", "Net die roosterspan kan dit verander.", "Iqembu lohlelo kuphela elingakushintsha lokhu.", "Liqela loludwe kuphela elinokutshintsha oku."],
    ["Only the roster team can publish a roster.", "Net die roosterspan kan ’n rooster publiseer.", "Iqembu lohlelo kuphela elingashicilela uhlelo.", "Liqela loludwe kuphela elinokupapasha uludwe."],
    ["An Administrator must prepare the existing rosters first.", "’n Administrateur moet eers die bestaande roosters voorberei.", "Umlawuli kufanele aqale alungise izinhlelo ezikhona.", "Umlawuli kufuneka aqale alungise uludwe olukhoyo."],
    ["This month is not a draft.", "Hierdie maand is nie ’n konsep nie.", "Le nyanga ayisona okusalungiswayo.", "Le nyanga ayiyondlela yoyilo."],
    ["Only this team’s leaders or the roster team can do this.", "Net hierdie span se leiers of die roosterspan kan dit doen.", "Abaholi beli qembu noma iqembu lohlelo kuphela abangakwenza lokhu.", "Abakhokheli beli qela okanye iqela loludwe kuphela abanokwenza oku."],
    ["Departments that aren’t ready yet", "Departemente wat nog nie gereed is nie", "Iminyango engakalungi", "Amasebe angekalungi"],
    ["People on two positions that conflict", "Mense op twee posisies wat bots", "Abantu abakwizikhundla ezimbili ezingqubuzanayo", "Abantu abakwizikhundla ezimbini ezingquzulanayo"],
    ["Places still empty", "Plekke wat nog leeg is", "Izindawo ezisalambile", "Iindawo ezisengenanto"],
    ["Worth a look before you publish – you can still publish if you are happy.", "Die moeite werd om na te kyk voor jy publiseer – jy kan steeds publiseer as jy tevrede is.", "Kufanele ukubheke ngaphambi kokushicilela – ungashicilela uma wanelisekile.", "Kufanelekile ukukhangela phambi kokupapasha – ungapapasha ukuba uyanelisekile."],
    ["Who rosters this department?", "Wie stel hierdie departement se rooster op?", "Ubani owenza uhlelo lalo mnyango?", "Ngubani owenza uludwe leli sebe?"],
    ["Department leaders", "Departementsleiers", "Abaholi bomnyango", "Abakhokheli besebe"],
    ["Remove {name} as a leader", "Verwyder {name} as leier", "Susa u-{name} njengomholi", "Susa u-{name} njengomkhokheli"],
    ["No leaders chosen yet.", "Nog geen leiers gekies nie.", "Akukakhethwa baholi.", "Akukakhethwa bakhokheli."],
    ["Add a leader", "Voeg ’n leier by", "Engeza umholi", "Yongeza umkhokheli"],
    ["Until a leader is chosen, the office still makes this roster.", "Totdat ’n leier gekies is, maak die kantoor steeds hierdie rooster.", "Kuze kukhethwe umholi, ihhovisi lisenza lolu hlelo.", "Side sikhethwe umkhokheli, iofisi isaluqulunqa olu ludwe."],
    ["Who will lead this department?", "Wie sal hierdie departement lei?", "Ubani oyoholi lo mnyango?", "Ngubani oza kukhokela eli sebe?"],
    ["Choose a person…", "Kies ’n persoon…", "Khetha umuntu…", "Khetha umntu…"],
    ["A leader can make this department’s roster and see other departments’ drafts (names and dates only). They need to be able to sign in to Church & Trellis.", "’n Leier kan hierdie departement se rooster maak en ander departemente se konsepte sien (net name en datums). Hulle moet by Church & Trellis kan aanmeld.", "Umholi angenza uhlelo lwalo mnyango futhi abone okusalungiswayo kwezinye iminyango (amagama nezinsuku kuphela). Kudingeka akwazi ukungena ku-Church & Trellis.", "Umkhokheli unokwenza uludwe leli sebe kwaye abone uyilo lamanye amasebe (amagama kunye neentsuku kuphela). Kufuneka akwazi ukungena kwi-Church & Trellis."],
    ["My department", "My departement", "Umnyango wami", "Isebe lam"],
    ["You don’t lead a department yet.", "Jy lei nog nie ’n departement nie.", "Awukaholi mnyango okwamanje.", "Awukakhokheli sebe okwangoku."],
    ["When you are chosen as a department’s leader, its roster is here.", "Wanneer jy as ’n departement se leier gekies word, is die rooster hier.", "Uma ukhethwa njengomholi womnyango, uhlelo lwawo lulapha.", "Xa ukhethwa njengomkhokheli wesebe, uludwe lwalo lulapha."],
    ["Who is serving in {team} each Sunday. You can only change your own department.", "Wie dien elke Sondag in {team}. Jy kan net jou eie departement verander.", "Obakhonza ku-{team} njalo ngeSonto. Ungashintsha kuphela umnyango wakho.", "Abo bakhonza kwi-{team} rhoqo ngeCawa. Unokutshintsha kuphela isebe lakho."],
    ["Your departments", "Jou departemente", "Iminyango yakho", "Amasebe akho"],
    ["Earlier month", "Vroeër maand", "Inyanga edlule", "Inyanga edlulileyo"],
    ["Later month", "Later maand", "Inyanga elandelayo", "Inyanga elandelayo"],
    ["Mark my department ready", "Merk my departement as gereed", "Maka umnyango wami ulungile", "Phawula isebe lam lilungile"],
    ["Not ready after all", "Tog nie gereed nie", "Alikalungi nakanani", "Alikalungi emva kwakho konke"],
    ["Your department is marked ready. The office will publish the month when every department is ready.", "Jou departement is as gereed gemerk. Die kantoor sal die maand publiseer wanneer elke departement gereed is.", "Umnyango wakho umakiwe ulungile. Ihhovisi lizoshicilela inyanga lapho yonke iminyango isilungile.", "Isebe lakho liphawulwe lilungile. Iofisi iza kupapasha inyanga xa onke amasebe elungile."],
    ["Nobody sees this yet, and nobody is asked until the office publishes the month.", "Niemand sien dit nog nie, en niemand word gevra voordat die kantoor die maand publiseer nie.", "Akekho obona lokhu okwamanje, futhi akekho ocelwayo kuze kushicilelwe inyanga ihhovisi.", "Akukho mntu ubona oku okwangoku, kwaye akukho mntu ucelwayo de iofisi ipapashe inyanga."],
    ["shown with a dashed border. Check them, then keep or discard.", "word met ’n stippellyn-rand gewys. Gaan dit na, behou dit dan of gooi dit weg.", "kuboniswa ngomphetho onamachashaza. Zihlole, bese uyazigcina noma uzilahle.", "kubonakala ngomgca onamachaphaza. Zikhangele, uze uzigcine okanye uzilahle."],
    ["View", "Bekyk", "Buka", "Jonga"],   // needs a fluent speaker
    ["See details", "Sien besonderhede", "Bona imininingwane", "Jonga iinkcukacha"],   // needs a fluent speaker
    ["{n} place filled", "{n} plek gevul", "isikhala esingu-{n} sigcwalisiwe", "isithuba esi-{n} sizalisiwe"],   // needs a fluent speaker
    ["{n} places filled", "{n} plekke gevul", "izikhala ezingu-{n} zigcwalisiwe", "izithuba ezingu-{n} zizalisiwe"],   // needs a fluent speaker
    ["{n} still empty", "{n} nog leeg", "{n} zisengenalutho", "{n} zisengenanto"],   // needs a fluent speaker
    ["{n} person asked now", "{n} persoon nou gevra", "umuntu ongu-{n} ubuziwe manje", "umntu o-{n} ubuziwe ngoku"],   // needs a fluent speaker
    ["{n} people asked now", "{n} mense nou gevra", "abantu abangu-{n} babuziwe manje", "abantu abangu-{n} babuziwe ngoku"],   // needs a fluent speaker
    ["Nobody is told until you publish.", "Niemand word ingelig voordat jy publiseer nie.", "Akekho otshelwayo uze ushicilele.", "Akukho bani uxelelwayo ude upapashe."],   // needs a fluent speaker
    ["Nobody is told until the church office publishes.", "Niemand word ingelig voordat die kerkkantoor publiseer nie.", "Akekho otshelwayo kuze kushicilele ihhovisi lebandla.", "Akukho bani uxelelwayo ide ipapashe iofisi yecawa."],   // needs a fluent speaker
    ["Add a person to this position", "Voeg iemand by hierdie posisie", "Faka umuntu kulesi sikhundla", "Yongeza umntu kwesi sikhundla"],   // needs a fluent speaker
    ["Ask someone directly", "Vra iemand direk", "Buza othile ngqo", "Buza umntu ngqo"],   // needs a fluent speaker
    ["Also ask emergency-only volunteers", "Vra ook vrywilligers wat net in noodgevalle help", "Buza namavolontiya asiza ngezimo eziphuthumayo kuphela", "Buza namavolontiya anceda kuphela kwimeko kaxakeka"],   // needs a fluent speaker
    ["Keep these", "Behou hierdie", "Gcina lezi", "Gcina ezi"],
    ["No services in this month yet.", "Nog geen dienste in hierdie maand nie.", "Azikho izinkonzo kule nyanga okwamanje.", "Akukho nkonzo kule nyanga okwangoku."],
    ["learning", "leer nog", "ufunda", "uyafunda"],
    ["{n} scheduled position in other departments (draft)", "{n} geroosterde plek in ander departemente (konsep)", "Isikhundla esihleliwe esi-{n} kweminye iminyango (okusalungiswayo)", "Isikhundla esicwangcisiweyo esi-{n} kwamanye amasebe (uyilo)"],
    ["{n} scheduled positions in other departments (draft)", "{n} geroosterde plekke in ander departemente (konsep)", "Izikhundla ezihleliwe ezingu-{n} kweminye iminyango (okusalungiswayo)", "Izikhundla ezicwangcisiweyo ezingu-{n} kwamanye amasebe (uyilo)"],
    ["Nothing needed here.", "Niks nodig hier nie.", "Akukho okudingekayo lapha.", "Akukho nto ifunekayo apha."],
    ["Can’t", "Kan nie", "Akakwazi", "Akanako"],
    ["Add to learn", "Voeg by om te leer", "Engeza ukuze afunde", "Yongeza ukuze afunde"],
    ["{team} is rostering them", "{team} plaas hulle op die rooster", "I-{team} iyabahlela", "I-{team} iyabalungiselela"],
    ["is on a draft for {teams}", "is op ’n konsep vir {teams}", "ukhona kuhlelo olusalungiswayo lwe-{teams}", "ukho kuyilo lwe-{teams}"],
    ["Show other departments’ drafts", "Wys ander departemente se konsepte", "Libonise okusalungiswayo kwezinye iminyango", "Bonisa uyilo lwamanye amasebe"],
    ["Other departments’ drafts are hidden to keep this page tidy. Tap to show them.", "Ander departemente se konsepte is versteek om hierdie bladsy netjies te hou. Tik om dit te wys.", "Okusalungiswayo kwezinye iminyango kufihliwe ukugcina leli khasi lihlanzekile. Thinta ukukubonisa.", "Uyilo lwamanye amasebe lufihliwe ukugcina eli phepha lilungile. Cofa ukulubonisa."],
    ["Tap to hide other departments’ drafts again.", "Tik om ander departemente se konsepte weer te versteek.", "Thinta ukufihla futhi okusalungiswayo kwezinye iminyango.", "Cofa ukufihla kwakhona uyilo lwamanye amasebe."],
    ["Who could serve?", "Wie kan dien?", "Ubani ongakhonza?", "Ngubani onokukhonza?"],
    ["Nobody is on this department’s list for this role yet.", "Niemand is nog op hierdie departement se lys vir hierdie rol nie.", "Akekho olwini lwalo mnyango lwalo msebenzi okwamanje.", "Akukho mntu kuluhlu lweli sebe lalo msebenzi okwangoku."],
    ["Let {name} make this roster?", "Laat {name} hierdie rooster maak?", "Mayenze u-{name} lolu hlelo?", "Makwenze u-{name} olu ludwe?"],
    ["Right now the office makes the {team} roster. You can let its leaders make it instead – the office still publishes every month.", "Tans maak die kantoor die {team}-rooster. Jy kan sy leiers dit laat maak – die kantoor publiseer steeds elke maand.", "Okwamanje ihhovisi lenza uhlelo lwe-{team}. Ungavumela abaholi bayo balwenze – ihhovisi lisazoshicilela njalo ngenyanga.", "Okwangoku iofisi yenza uludwe lwe-{team}. Ungavumela abakhokheli bayo balwenze – iofisi isaza kupapasha rhoqo ngenyanga."],
    ["Yes, department leaders", "Ja, departementsleiers", "Yebo, abaholi bomnyango", "Ewe, abakhokheli besebe"],
    ["{n} scheduled position prepared", "{n} geroosterde plek voorberei", "Isikhundla esihleliwe esi-{n} silungisiwe", "Isikhundla esicwangcisiweyo esi-{n} silungisiwe"],
    ["{n} scheduled positions prepared", "{n} geroosterde plekke voorberei", "Izikhundla ezihleliwe ezingu-{n} zilungisiwe", "Izikhundla ezicwangcisiweyo ezingu-{n} zilungisiwe"],
    ["{n} person added", "{n} persoon bygevoeg", "Umuntu ongu-{n} ongeziwe", "Umntu o-{n} yongeziwe"],
    ["{n} people added", "{n} mense bygevoeg", "Abantu abangu-{n} abangeziwe", "Abantu aba-{n} bongeziwe"],
    ["Added {name}", "{name} bygevoeg", "U-{name} wengeziwe", "U-{name} wongeziwe"],
    ["Draft – nobody has been asked yet.", "Konsep – niemand is nog gevra nie.", "Okusalungiswayo – akekho ocelwe okwamanje.", "Uyilo – akukho mntu ucelwe okwangoku."],
    ["Scheduled position", "Geroosterde plek", "Isikhundla esihleliwe", "Isikhundla esicwangcisiweyo"],
    ["Can we share {name}?", "Kan ons {name} deel?", "Singamabelana yini no-{name}?", "Singabelana na no-{name}?"],
    ["{name} is on your roster for {date}. Could {team} have them too? Please reply here.", "{name} is op jou rooster vir {date}. Kan {team} hulle ook hê? Antwoord asseblief hier.", "U-{name} usohlelweni lwakho lwe-{date}. Ingabe i-{team} ingaba naye? Sicela uphendule lapha.", "U-{name} ukuludwe lwakho lwe-{date}. Ngaba i-{team} ingamfumana naye? Nceda uphendule apha."],
    ["Your department is marked ready", "Jou departement is as gereed gemerk", "Umnyango wakho umakiwe ulungile", "Isebe lakho liphawulwe lilungile"],
    ["{month} is now a draft. Nobody is told until you publish.", "{month} is nou ’n konsep. Niemand word ingelig voordat jy publiseer nie.", "I-{month} manje iyisikhala sokulungiswa. Akekho ozaziswayo kuze kube ushicilela.", "I-{month} ngoku luyilo. Akukho mntu uzaziswayo de upapashe."],
    ["{month} is marked ready", "{month} is as gereed gemerk", "I-{month} imakiwe ilungile", "I-{month} iphawulwe ilungile"],
    ["{month} is published", "{month} is gepubliseer", "I-{month} isishicilelwe", "I-{month} ipapashiwe"],
    ["Nobody needed telling", "Niemand hoef ingelig te word nie", "Akekho owayedinga ukuzaziswa", "Akukho mntu wayefuna ukuzaziswa"],
    ["Nobody was told", "Niemand is ingelig nie", "Akekho ozisiwe", "Akukho mntu uzisiweyo"],
    ["Thanks – we’ve asked everyone in this position", "Dankie – ons het almal in hierdie posisie gevra", "Siyabonga – sicele wonke umuntu kulesi sikhundla", "Enkosi – sicele wonke umntu kwesi sikhundla"],
    ["This is a shared or public computer, so choose before you close this page.", "Dit is ’n gedeelde of openbare rekenaar, so kies voordat jy hierdie bladsy toemaak.", "Le yikhompyutha esetshenziswa abaningi, ngakho khetha ngaphambi kokuvala leli khasi.", "Le yikhompyutha esetyenziswa ngabantu abaninzi, ngoko khetha phambi kokuvala eli phepha."],
    ["Take {name} off {position}?", "Haal {name} van {position} af?", "Susa u-{name} ku-{position}?", "Susa u-{name} ku-{position}?"],
    ["They won’t be rostered for it any more.", "Hulle sal nie meer daarvoor op die rooster geplaas word nie.", "Ngeke besafakwa ohlelweni lwalo msebenzi.", "Abasayi kufakwa kuludwe lwalo msebenzi kwakhona."],
    ["{n} scheduled position not yet published will be cleared.", "{n} geroosterde plek wat nog nie gepubliseer is nie, sal uitgevee word.", "Isikhundla esihleliwe esi-{n} esingakashicilelwa sizosulwa.", "Isikhundla esicwangcisiweyo esi-{n} esingekapapashwa siza kucinywa."],
    ["{n} scheduled positions not yet published will be cleared.", "{n} geroosterde plekke wat nog nie gepubliseer is nie, sal uitgevee word.", "Izikhundla ezihleliwe ezingu-{n} ezingakashicilelwa zizosulwa.", "Izikhundla ezicwangcisiweyo ezingu-{n} ezingekapapashwa ziza kucinywa."],
    ["Nobody is told until you choose Send updates.", "Niemand word ingelig voordat jy Stuur opdaterings kies nie.", "Akekho ozaziswayo uze ukhethe u-Thumela izibuyekezo.", "Akukho mntu uzaziswayo ude ukhethe u-Thumela uhlaziyo."],
    ["If they have already been asked, they are told or the message is taken back.", "As hulle reeds gevra is, word hulle ingelig of die boodskap word teruggetrek.", "Uma sebecelwe kakade, bayaziswa noma umlayezo uyahoxiswa.", "Ukuba sele beceliwe, bayaziswa okanye umyalezo uyarhoxiswa."],
    ["Yes, take them off", "Ja, haal hulle af", "Yebo, basuse", "Ewe, basuse"],
    ["Take off the position", "Haal van die posisie af", "Susa esikhundleni", "Susa kwisikhundla"],
    ["Take off the team", "Haal uit die span", "Susa eqenjini", "Susa eqeleni"],   // zu, xh: needs a fluent speaker (zu changed from "ethimbeni" in T6)
    ["There are too many scheduled positions to prepare in one day on the free plan.", "Daar is te veel geroosterde plekke om op die gratis plan in een dag voor te berei.", "Zinengi kakhulu izikhundla ezihleliwe ukuthi zilungiswe ngosuku olulodwa ohlelweni lwamahhala.", "Zininzi kakhulu izikhundla ezicwangcisiweyo ukuba zilungiswe ngosuku olunye kwisicwangciso sasimahla."],
    ["This turns drafts on for the whole church.", "Dit skakel konsepte vir die hele kerk aan.", "Lokhu kuvula okusalungiswayo kwebandla lonke.", "Oku kuvula uyilo kwibandla lonke."],
    ["About {n} scheduled position will be updated", "Ongeveer {n} geroosterde plek sal bygewerk word", "Cishe isikhundla esihleliwe esi-{n} sizobuyekezwa", "Malunga nesikhundla esicwangcisiweyo esi-{n} siza kuhlaziywa"],
    ["About {n} scheduled positions will be updated", "Ongeveer {n} geroosterde plekke sal bygewerk word", "Cishe izikhundla ezihleliwe ezingu-{n} zizobuyekezwa", "Malunga nezikhundla ezicwangcisiweyo ezingu-{n} ziza kuhlaziywa"],
    ["Every scheduled position is already up to date", "Elke geroosterde plek is reeds op datum", "Zonke izikhundla ezihleliwe seziyabuyekezwa", "Zonke izikhundla ezicwangcisiweyo sele zihlaziyiwe"],
    ["That is more than the church’s free plan allows in one day, so it can’t start. Please ask the person who looks after Church & Trellis for help.", "Dit is meer as wat die kerk se gratis plan in een dag toelaat, so dit kan nie begin nie. Vra asseblief die persoon wat na Church & Trellis omsien vir hulp.", "Lokho kungaphezu kwalokho okuvunyelwa uhlelo lwamahhala lwebandla ngosuku olulodwa, ngakho akukwazi ukuqala. Sicela ucele usizo kumuntu onakekela i-Church & Trellis.", "Oko kungaphezu koko kuvunyelwa sisicwangciso sasimahla sebandla ngosuku olunye, ngoko akunakuqala. Nceda ucele uncedo kumntu ojongene ne-Church & Trellis."],
    ["Wait until nearly everyone has the new version", "Wag totdat byna almal die nuwe weergawe het", "Linda kuze kube cishe wonke umuntu unenguqulo entsha", "Linda de phantse wonke umntu abe nenguqulelo entsha"],
    ["{n} person is still on an older version", "{n} persoon is nog op ’n ouer weergawe", "Umuntu o-{n} usasebenzisa inguqulo endala", "Umntu o-{n} usasebenzisa uguqulelo lwakudala"],
    ["{n} people are still on an older version", "{n} mense is nog op ’n ouer weergawe", "Abantu abangu-{n} basasebenzisa inguqulo endala", "Abantu abangu-{n} basasebenzisa uguqulelo lwakudala"],
    ["Everyone is up to date", "Almal is op datum", "Wonke umuntu usebuyekeziwe", "Wonke umntu uhlaziyiwe"],
    ["Check under Usage", "Kyk onder Gebruik", "Hlola ngaphansi kokuthi Ukusetshenziswa", "Jonga phantsi koSetyenziso"],
    ["Pick a quiet time, not a Sunday", "Kies ’n stil tyd, nie ’n Sondag nie", "Khetha isikhathi esithulile, hhayi iSonto", "Khetha ixesha elizolileyo, hayi ngeCawa"],
    ["Every phone fetches the roster again the next time it opens.", "Elke foon haal die rooster weer wanneer dit volgende oopmaak.", "Ifoni ngayinye ilanda uhlelo futhi lapho ivulwa ngokuzayo.", "Ifowuni nganye ilanda uludwe kwakhona xa ivulwa kwixesha elizayo."],
    ["Older phones show an empty Serving list", "Fone op die ou weergawe wys ’n leë Dienslys", "Amafoni anenguqulo endala abonisa uhlu Lokukhonza olungenalutho", "Iifowuni ezinoguqulelo lwakudala zibonisa uluhlu lokuKhonza olungenanto"],
    ["It comes back as soon as they update. Their schedules are safe.", "Dit kom terug sodra hulle opdateer. Hulle roosters is veilig.", "Lubuya lapho nje bebuyekeza. Izinhlelo zabo ziphephile.", "Lubuya kamsinya nje bakuhlaziya. Amaludwe abo akhuselekile."],
    ["This can’t be undone", "Dit kan nie ontdoen word nie", "Lokhu akunakuhlehliswa", "Oku akunakurhoxiswa"],
    ["Nobody is sent a message, and every scheduled position stays as it is.", "Niemand kry ’n boodskap nie, en elke geroosterde plek bly soos dit is.", "Akekho othunyelelwa umlayezo, futhi isikhundla ngasinye esihleliwe sihlala sinjalo.", "Akukho mntu uthunyelelwa umyalezo, kwaye isikhundla ngasinye esicwangcisiweyo sihlala sinjalo."],
    ["Run it again", "Laat dit weer loop", "Kwenze futhi", "Phinda ukwenze"],
    ["Yes, prepare them", "Ja, berei hulle voor", "Yebo, zilungise", "Ewe, zilungise"],
    ["Drafts", "Konsepte", "Okungaqediwe", "Okungagqitywanga"],
    ["Include drafts", "Sluit konsepte in", "Faka nokungaqediwe", "Quka nokungagqitywanga"],
    ["Every page says DRAFT, and each name not yet published is marked. Please don’t pin it up.", "Elke bladsy sê KONSEP, en elke naam wat nog nie gepubliseer is nie, is gemerk. Moet dit asseblief nie ophang nie.", "Ikhasi ngalinye lithi OKUNGAQEDIWE, futhi igama ngalinye elingakashicilelwa liphawuliwe. Sicela ungalichomi obondeni.", "Iphepha ngalinye lithi OKUNGAGQITYWANGA, kwaye igama ngalinye elingekapapashwa liphawuliwe. Nceda ungalixhomi eludongeni."],
    ["Names not yet published are left out.", "Name wat nog nie gepubliseer is nie, word uitgelaat.", "Amagama angakashicilelwa ayashiywa ngaphandle.", "Amagama angekapapashwa ashiyelwa ngaphandle."],
    ["DRAFT", "KONSEP", "OKUNGAQEDIWE", "OKUNGAGQITYWANGA"],
    ["{name} (draft)", "{name} (konsep)", "{name} (akuqediwe)", "{name} (akugqitywanga)"],
    ["Ask for someone to join", "Vra dat iemand aansluit", "Cela ukuthi othile ajoyine", "Cela ukuba umntu ajoyine"],
    ["Not open yet", "Nog nie oop nie", "Akukavulwa", "Ayikavulwa"],
    ["The church office hasn’t opened {month} yet, so it can’t be changed here. Ask them if something needs to change.", "Die kerkkantoor het {month} nog nie oopgemaak nie, so dit kan nie hier verander word nie. Vra hulle as iets verander moet word.", "Ihhovisi lebandla alikayivuli i-{month}, ngakho ayikwazi ukushintshwa lapha. Babuze uma kukhona okudinga ukushintshwa.", "Iofisi yecawe ayikayivuli i-{month}, ngoko ayinakutshintshwa apha. Babuze ukuba kukho into efuna ukutshintshwa."],   // zu, xh: needs a fluent speaker
    ["The church office speaks to them first, and adds them if they say yes.", "Die kerkkantoor praat eers met hulle, en voeg hulle by as hulle ja sê.", "Ihhovisi lebandla likhuluma naye kuqala, bese limengeza uma evuma.", "Iofisi yecawe ithetha naye kuqala, ize imongeze ukuba uyavuma."],   // zu, xh: needs a fluent speaker
    ["Who do you have in mind?", "Wie het jy in gedagte?", "Ucabanga bani?", "Ucinga ngabani?"],
    ["Name and surname", "Naam en van", "Igama nesibongo", "Igama nefani"],
    ["For which role?", "Vir watter rol?", "Kuyiphi indima?", "Kweyiphi indima?"],
    ["A short note for the coordinator", "’n Kort nota vir die koördineerder", "Inothi elifushane lomxhumanisi", "Inqaku elifutshane lomlungelelanisi"],
    ["Ask the coordinator", "Vra die koördineerder", "Cela umxhumanisi", "Cela umlungelelanisi"],
    ["{name} would like {who} to join {role}. Please speak to them first, and add them under Rosters → People and positions if they say yes.", "{name} wil graag hê {who} moet by {role} aansluit. Praat asseblief eers met hulle, en voeg hulle onder Roosters → Mense en posisies by as hulle ja sê.", "U-{name} angathanda ukuthi u-{who} ajoyine {role}. Sicela ukhulume naye kuqala, bese umengeza ngaphansi kweZinhlelo → Abantu nezikhundla uma evuma.", "U-{name} angathanda ukuba u-{who} ajoyine {role}. Nceda uthethe naye kuqala, uze umongeze phantsi koLudwe → Abantu nezikhundla ukuba uyavuma."],
    ["The church office has been asked", "Die kerkkantoor is gevra", "Ihhovisi lebandla selicelwe", "Iofisi yecawe iceliwe"],   // zu, xh: needs a fluent speaker
    ["The church office has marked this roster ready. Mark your department ready when you are finished.", "Die kerkkantoor het hierdie rooster as gereed gemerk. Merk jou departement as gereed wanneer jy klaar is.", "Ihhovisi lebandla limake lolu hlelo njengolulungile. Maka umnyango wakho njengolungile uma usuqedile.", "Iofisi yecawe iluphawule olu ludwe njengolulungileyo. Phawula isebe lakho njengelilungileyo xa ugqibile."],   // zu, xh: needs a fluent speaker
    ["You make the {department} roster. You mark it ready; the church office publishes.", "Jy stel die {department}-rooster op. Jy merk dit as gereed; die kerkkantoor publiseer.", "Nguwe owenza uhlelo lwe-{department}. Uluphawula njengolulungile; ihhovisi lebandla liyashicilela.", "Nguwe owenza uludwe lwe-{department}. Uluphawula njengolulungileyo; iofisi yecawe iyapapasha."],   // zu, xh: needs a fluent speaker
    ["{name} is away on {date}", "{name} is op {date} weg", "U-{name} akekho ngomhla ka-{date}", "U-{name} akakho ngomhla we-{date}"],   // zu, xh: needs a fluent speaker
    ["Ask volunteers when they’ll be away", "Vra vrywilligers wanneer hulle weg sal wees", "Cela amavolontiya ukuthi azobe engekho nini", "Cela amavolontiya ukuba aza kuba ngekho nini"],
    ["Departments: {names}. Everyone who serves in them is asked for their dates away.", "Departemente: {names}. Almal wat daarin dien, word gevra vir die datums wanneer hulle weg is.", "Iminyango: {names}. Wonke umuntu okhonza kuyo ucelwa izinsuku azobe engekho ngazo.", "Amasebe: {names}. Wonke umntu okhonza kuwo ucelwa iintsuku aza kuba engekho ngazo."],   // zu, xh: needs a fluent speaker
    ["Not yet placed", "Nog nie ingedeel nie", "Abangakabekwa", "Abangekabekwa"],   // zu, xh: needs a fluent speaker
    ["Some people appear more than once because they serve in more than one place.", "Sommige mense verskyn meer as een keer omdat hulle op meer as een plek dien.", "Abanye abantu bavela kaningi ngoba bakhonza ezindaweni ezingaphezu kweyodwa.", "Abanye abantu bavela ngaphezu kwesihlandlo esinye kuba bakhonza kwiindawo ezingaphezu kwesinye."],   // zu, xh: needs a fluent speaker
    ["{n} person hasn’t replied yet", "{n} persoon het nog nie geantwoord nie", "{n} umuntu akakaphenduli", "{n} umntu akakaphenduli"],
    ["{n} people haven’t replied yet", "{n} mense het nog nie geantwoord nie", "{n} abantu abakaphenduli", "{n} abantu abakaphenduli"],
    ["The roster for {months} is due on {date}. The church office needs replies by then.", "Die rooster vir {months} is verskuldig op {date}. Die kerkkantoor het teen dan antwoorde nodig.", "Uhlelo lwe-{months} kumele lulungiswe ngomhla ka-{date}. Ihhovisi lebandla lidinga izimpendulo ngalolo suku.", "Uludwe lwe-{months} kufuneka lugqitywe ngomhla we-{date}. Iofisi yecawe ifuna iimpendulo ngelo xesha."],
    ["Ask your department for dates they are away", "Vra jou departement vir die datums wanneer hulle weg is", "Cela umnyango wakho izinsuku abazobe bengekho ngazo", "Cela isebe lakho imihla abaza kuba bengekho ngayo"],
    ["Ask my department", "Vra my departement", "Cela umnyango wami", "Cela isebe lam"],
    ["The roster for {months} is due on {date}.", "Die rooster vir {months} is verskuldig op {date}.", "Uhlelo lwe-{months} kumele lulungiswe ngomhla ka-{date}.", "Uludwe lwe-{months} kufuneka lugqitywe ngomhla we-{date}."],
    ["The roster for {months} was due on {date}. It’s not too late to ask.", "Die rooster vir {months} was verskuldig op {date}. Dit is nog nie te laat om te vra nie.", "Uhlelo lwe-{months} bekumele lulungiswe ngomhla ka-{date}. Kusekhona isikhathi sokucela.", "Uludwe lwe-{months} bekufuneka lugqitywe ngomhla we-{date}. Akukabikho kudala ukucela."],
    ["{first} to {last}", "{first} tot {last}", "{first} kuya ku-{last}", "{first} ukuya ku-{last}"],
    ["the departments the church office rosters", "die departemente wat die kerkkantoor rooster", "iminyango ehlelwa yihhovisi lebandla", "amasebe aludwa yiofisi yecawa"],
    ["{n} of {all} have replied", "{n} van {all} het geantwoord", "{n} kwabangu-{all} baphendulile", "{n} kwaba-{all} baphendule"],
    ["Everyone has answered", "Almal het geantwoord", "Bonke baphendulile", "Bonke baphendule"],
    ["They add their days away, or say they’re free. You will see how many have answered, never their dates.", "Hulle voeg hul dae weg by, of sê hulle is vry. Jy sien hoeveel geantwoord het, nooit hul datums nie.", "Bayangeza izinsuku abazobe bengekho, noma bathi bakhululekile. Uzobona ukuthi bangaki abaphendulile, awusoze ubone izinsuku zabo.", "Bayongeza imihla abaza kuba bengekho, okanye bathi bakhululekile. Uya kubona ukuba bangaphi abaphendulileyo, ungaze uyibone imihla yabo."],
    ["Rosters are made", "Roosters word gemaak", "Uhlelo lwenziwa", "Uludwe lwenziwa"],
    ["Every month", "Elke maand", "Njalo ngenyanga", "Rhoqo ngenyanga"],
    ["Every quarter", "Elke kwartaal", "Njalo ngekota", "Rhoqo ngekota"],
    ["A quarter is three months in a row, starting in January, April, July or October. They are opened and published together.", "’n Kwartaal is drie maande agtereenvolgens, wat in Januarie, April, Julie of Oktober begin. Hulle word saam oopgemaak en gepubliseer.", "Ikota yizinyanga ezintathu ezilandelanayo, eziqala ngoJanuwari, u-Apreli, uJulayi noma u-Okthoba. Ziyavulwa futhi zishicilelwe ndawonye.", "Ikota ziinyanga ezintathu ezilandelanayo, eziqala ngoJanuwari, ngo-Epreli, ngoJulayi okanye ngo-Oktobha. Ziyavulwa zipapashwe kunye."],
    ["Due on day {n} of the month before", "Verskuldig op dag {n} van die vorige maand", "Kumele kuphele ngosuku lwe-{n} lwenyanga edlule", "Kufuneka kugqitywe ngomhla we-{n} wenyanga edlulileyo"],
    ["Remind leaders {n} days before", "Herinner leiers {n} dae vooraf", "Khumbuza abaholi ngaphambi kwezinsuku ezingu-{n}", "Khumbuza abakhokheli kwiintsuku ezi-{n} ngaphambi"],
    ["Choose a number from 1 to 28.", "Kies ’n getal van 1 tot 28.", "Khetha inombolo kusuka ku-1 kuya ku-28.", "Khetha inani ukusuka kwi-1 ukuya kwi-28."],
    // The reminder robot's emails and SMS (robot/roster-reminders.js; catch-up plan step 6). Never a reason, never anyone else.
    // The day-before message in Messages (js/remind.js dayText; written by each person's own app, never by email or SMS)
    ["Tomorrow, {day}, you are serving at {time} as {role}.", "Môre, {day}, dien jy om {time} as {role}.", "Kusasa, {day}, ukhonza ngo-{time}: {role}.", "Ngomso, {day}, ukhonza ngo-{time}: {role}."],
    ["Tomorrow, {day}, you are serving:", "Môre, {day}, dien jy:", "Kusasa, {day}, ukhonza:", "Ngomso, {day}, ukhonza:"],
    ["You are serving on {role}, {when}.", "Jy dien as {role}, {when}.", "Ukhonza: {role}, {when}.", "Ukhonza: {role}, {when}."],
    ["You haven’t answered yet: you are on the roster for {role}, {when}.", "Jy het nog nie geantwoord nie: jy is op die rooster vir {role}, {when}.", "Awukaphenduli: usohlwini lokukhonza ({role}), {when}.", "Akukaphenduli: ukuludwe lokukhonza ({role}), {when}."],
    ["Can you take a place serving on {role}, {when}?", "Kan jy ’n plek inneem om te dien as {role}, {when}?", "Ungathatha indawo yokukhonza ({role}), {when}?", "Ungathatha indawo yokukhonza ({role}), {when}?"],
    ["Please open Church & Trellis to answer or change.", "Maak asseblief Church & Trellis oop om te antwoord of te verander.", "Sicela uvule i-Church & Trellis ukuze uphendule noma ushintshe.", "Nceda uvule i-Church & Trellis ukuze uphendule okanye utshintshe."],
    ["Answer now", "Antwoord nou", "Phendula manje", "Phendula ngoku"],   // zu, xh: needs a fluent speaker
    ["See my schedule", "Sien my rooster", "Bona uhlelo lwami", "Bona uludwe lwam"],   // zu, xh: needs a fluent speaker
    ["Tap to say Yes or I can’t make it. If you are asked to sign in, it is only this once on this phone.", "Tik om Ja of Ek kan nie te sê. As jy gevra word om aan te meld, is dit net hierdie een keer op hierdie foon.", "Thepha ukuze uthi Yebo noma Angeke ngikwazi. Uma ucelwa ukuthi ungene, kuzoba kanye kuphela kule foni.", "Cofa ukuze uthi Ewe okanye Andizukwazi. Ukuba ucelwa ukuba ungene, kuya kuba kanye kuphela kule fowuni."],   // zu, xh: needs a fluent speaker
    ["And {n} more.", "En nog {n}.", "Nokunye okungu-{n}.", "Nezinye ezi-{n}."],
    ["You are getting this email because you serve at church. You can choose how you are reminded on your Me page in Church & Trellis.", "Jy kry hierdie e-pos omdat jy by die kerk dien. Jy kan op jou Ek-blad in Church & Trellis kies hoe jy herinner word.", "Uthola le imeyili ngoba ukhonza esontweni. Ungakhetha ukuthi ukhunjuzwa kanjani ekhasini lakho elithi Mina ku-Church & Trellis.", "Ufumana le imeyile kuba ukhonza ecaweni. Ungakhetha indlela okhunjuzwa ngayo kwiphepha lakho elithi Mna kwi-Church & Trellis."],
    ["SMS reminders for people without email", "SMS-herinnerings vir mense sonder e-pos", "Izikhumbuzo ze-SMS zabantu abangenayo i-imeyili", "Izikhumbuzo ze-SMS zabantu abangenayo i-imeyile"],
    ["Reminders by SMS are only for people with no email address who agreed to them. Tell us here when someone in your department has.", "SMS-herinnerings is net vir mense sonder ’n e-posadres wat daartoe ingestem het. Sê ons hier wanneer iemand in jou departement dit gedoen het.", "Izikhumbuzo ze-SMS zabantu abangenalo ikheli le-imeyili abavumile kuphela. Sazise lapha uma othile osemnyangweni wakho evumile.", "Izikhumbuzo ze-SMS zabantu abangenalo ikheli le-imeyile abavumileyo kuphela. Sazise apha xa umntu osesebeni lakho evumile."],
    ['Rename…', 'Hernoem…', 'Qamba kabusha…', 'Thiya ngokutsha…'],   // zu, xh: needs a fluent speaker
    ['Rename department', 'Hernoem departement', 'Qamba kabusha umnyango', 'Thiya ngokutsha isebe'],   // zu, xh: needs a fluent speaker
    ['Rename position', 'Hernoem posisie', 'Qamba kabusha isikhundla', 'Thiya ngokutsha isikhundla'],   // zu, xh: needs a fluent speaker
    ['New name of the department', 'Nuwe naam van die departement', 'Igama elisha lomnyango', 'Igama elitsha lesebe'],   // zu, xh: needs a fluent speaker
    ['New name of the position', 'Nuwe naam van die posisie', 'Igama elisha lesikhundla', 'Igama elitsha lesikhundla'],   // zu, xh: needs a fluent speaker
    ['Everything that uses {old} will show {new}. Messages already sent keep the old name.', 'Alles wat {old} gebruik, sal {new} wys. Boodskappe wat reeds gestuur is, behou die ou naam.', 'Konke okusebenzisa u-{old} kuzobonisa u-{new}. Imiyalezo esivele ithunyelwe igcina igama elidala.', 'Yonke into esebenzisa u-{old} iya kubonisa u-{new}. Imiyalezo esele ithunyelwe igcina igama elidala.'],   // zu, xh: needs a fluent speaker
    ['Renamed to {name}', 'Hernoem na {name}', 'Kuqanjwe kabusha ku-{name}', 'Kuthiywe ngokutsha ku-{name}'],   // zu, xh: needs a fluent speaker
    ['Nothing to rename.', 'Niks om te hernoem nie.', 'Akukho okuzoqanjwa kabusha.', 'Akukho nto yokuthiya ngokutsha.'],   // zu, xh: needs a fluent speaker
    ['Type a name.', 'Tik ’n naam.', 'Thayipha igama.', 'Chwetheza igama.'],   // zu, xh: needs a fluent speaker
    ['Use 60 characters or fewer.', 'Gebruik 60 karakters of minder.', 'Sebenzisa izinhlamvu ezingu-60 noma ezimbalwa.', 'Sebenzisa oonobumba abangama-60 okanye ngaphantsi.'],   // zu, xh: needs a fluent speaker
    ['Use / or & instead of a comma.', 'Gebruik / of & in plaas van ’n komma.', 'Sebenzisa / noma & esikhundleni sekhomma.', 'Sebenzisa / okanye & endaweni yekoma.'],   // zu, xh: needs a fluent speaker
    ['That is already its name.', 'Dit is reeds die naam.', 'Leli kakade igama lalo.', 'Eli sele ligama lalo.'],   // zu, xh: needs a fluent speaker
    ['This department already has a position with that name.', 'Hierdie departement het reeds ’n posisie met daardie naam.', 'Lo mnyango usunesikhundla esinalelo gama.', 'Eli sebe selinesikhundla esinalo igama.'],   // zu, xh: needs a fluent speaker
    ['There is already a department with that name.', 'Daar is reeds ’n departement met daardie naam.', 'Sekukhona umnyango onalelo gama.', 'Sele kukho isebe elinalo igama.'],   // zu, xh: needs a fluent speaker
    ['Change the name. Everything that uses it shows the new name; messages already sent keep the old one.', 'Verander die naam. Alles wat dit gebruik, wys die nuwe naam; boodskappe wat reeds gestuur is, behou die ou een.', 'Shintsha igama. Konke okulisebenzisayo kubonisa igama elisha; imiyalezo esivele ithunyelwe igcina elidala.', 'Tshintsha igama. Yonke into eliyisebenzisayo iya kubonisa igama elitsha; imiyalezo esele ithunyelwe igcina elidala.'],   // zu, xh: needs a fluent speaker
    ['Teams', 'Spanne', 'Amaqembu', 'Amaqela'],   // zu, xh: needs a fluent speaker
    ['People who always serve together, such as a band.', 'Mense wat altyd saam dien, soos ’n orkes.', 'Abantu abahlala bekhonza ndawonye, njengebhendi.', 'Abantu abasoloko bekhonza kunye, njengebhendi.'],   // zu, xh: needs a fluent speaker
    ['New team', 'Nuwe span', 'Iqembu elisha', 'Iqela elitsha'],   // zu, xh: needs a fluent speaker
    ['{department} team {letter}', '{department}-span {letter}', 'Iqembu {letter} le-{department}', 'Iqela {letter} le-{department}'],   // zu, xh: needs a fluent speaker
    ['{department} team', '{department}-span', 'Iqembu le-{department}', 'Iqela le-{department}'],   // zu, xh: needs a fluent speaker
    ['Who is in it?', 'Wie is daarin?', 'Ubani ophakathi kwalo?', 'Ngubani okulo?'],   // zu, xh: needs a fluent speaker
    ['This department has no positions yet.', 'Hierdie departement het nog geen posisies nie.', 'Lo mnyango awunazikhundla okwamanje.', 'Eli sebe alinazikhundla okwangoku.'],   // zu, xh: needs a fluent speaker
    ['Which services?', 'Watter dienste?', 'Iziphi izinkonzo?', 'Zeziphi iinkonzo?'],   // zu, xh: needs a fluent speaker
    ['How often?', 'Hoe gereeld?', 'Kangaki?', 'Rhoqo kangakanani?'],   // zu, xh: needs a fluent speaker
    ['Certain Sundays', 'Sekere Sondae', 'Amanye amaSonto', 'Ezinye iiCawa'],   // zu, xh: needs a fluent speaker
    ['Tap the Sundays the team serves.', 'Tik op die Sondae waarop die span dien.', 'Thinta amaSonto iqembu elikhonza ngawo.', 'Cofa iiCawa iqela elikhonza ngazo.'],   // zu, xh: needs a fluent speaker
    ['{which} Sunday', '{which} Sondag', 'ISonto {which}', 'ICawa {which}'],   // zu, xh: needs a fluent speaker
    ['{list} and {last}', '{list} en {last}', '{list} no-{last}', '{list} no-{last}'],   // zu, xh: needs a fluent speaker
    ['If someone is away', 'As iemand weg is', 'Uma omunye engekho', 'Xa umntu engekho'],   // zu, xh: needs a fluent speaker
    ['Find a stand-in', 'Kry ’n plaasvervanger', 'Thola ozongena esikhundleni', 'Fumana oya kungena endaweni'],   // zu, xh: needs a fluent speaker
    ['Someone else in the same position fills the place.', 'Iemand anders in dieselfde posisie vul die plek.', 'Omunye osesikhundleni esifanayo ugcwalisa indawo.', 'Omnye osesikhundleni esinye ugcwalisa indawo.'],   // zu, xh: needs a fluent speaker
    ['Serve one short', 'Dien een man kort', 'Khonzani nincane umuntu oyedwa', 'Khonzani nincinci ngomntu omnye'],   // zu, xh: needs a fluent speaker
    ['The place stays empty and the rest of the team serves.', 'Die plek bly leeg en die res van die span dien.', 'Indawo ihlala ingenalutho futhi abanye beqembu bayakhonza.', 'Indawo ihlala ingenanto yaye abanye beqela bayakhonza.'],   // zu, xh: needs a fluent speaker
    ['The team stands down', 'Die span staan terug', 'Iqembu liyahoxa', 'Iqela liyarhoxa'],   // zu, xh: needs a fluent speaker
    ['The next team is asked instead.', 'Die volgende span word eerder gevra.', 'Iqembu elilandelayo liyacelwa kunalokho.', 'Iqela elilandelayo liyacelwa endaweni yoko.'],   // zu, xh: needs a fluent speaker
    ['Band leader', 'Bandleier', 'Umholi webhendi', 'Inkokheli yebhendi'],   // zu, xh: needs a fluent speaker
    ['Band leader: {name}', 'Bandleier: {name}', 'Umholi webhendi: {name}', 'Inkokheli yebhendi: {name}'],   // zu, xh: needs a fluent speaker
    ['Create team', 'Skep span', 'Dala iqembu', 'Yenza iqela'],   // zu, xh: needs a fluent speaker
    ['{team} will be offered first when the roster is filled. Nobody is told until a roster is published.', '{team} word eerste aangebied wanneer die rooster gevul word. Niemand word ingelig voordat ’n rooster gepubliseer word nie.', '{team} lizonikezwa kuqala lapho uhlelo lugcwaliswa. Akekho ozaziswayo kuze kushicilelwe uhlelo.', '{team} liza kunikezelwa kuqala xa uludwe lugcwaliswa. Akukho mntu uzaziswayo de kupapashwe uludwe.'],   // zu, xh: needs a fluent speaker
    ['Choose at least one person and one service.', 'Kies ten minste een persoon en een diens.', 'Khetha okungenani umuntu oyedwa nenkonzo eyodwa.', 'Khetha ubuncinci umntu omnye nenkonzo enye.'],   // zu, xh: needs a fluent speaker
    ['Set up the team', 'Stel die span op', 'Misa iqembu', 'Misa iqela'],   // zu, xh: needs a fluent speaker
    ['Change {team}', 'Verander {team}', 'Shintsha i-{team}', 'Tshintsha i-{team}'],   // zu, xh: needs a fluent speaker
    ['Change team', 'Verander span', 'Shintsha iqembu', 'Tshintsha iqela'],   // zu, xh: needs a fluent speaker
    ['Take a break', 'Neem ’n blaaskans', 'Phumula', 'Phumla'],   // zu, xh: needs a fluent speaker
    ['Serve again', 'Dien weer', 'Khonza futhi', 'Khonza kwakhona'],   // zu, xh: needs a fluent speaker
    ['Delete team', 'Vee span uit', 'Susa iqembu', 'Cima iqela'],   // zu, xh: needs a fluent speaker
    ['Delete {team}?', 'Vee {team} uit?', 'Susa i-{team}?', 'Cima i-{team}?'],   // zu, xh: needs a fluent speaker
    ['The team is removed. Scheduled positions already on the roster stay.', 'Die span word verwyder. Geroosterde plekke wat reeds op die rooster is, bly.', 'Iqembu liyasuswa. Izikhundla ezihleliwe ezisohlelweni ziyahlala.', 'Iqela liyasuswa. Izikhundla ezicwangcisiweyo esele ziluludwe ziyahlala.'],   // zu, xh: needs a fluent speaker
    ['{n} request to join it is removed too.', '{n} versoek om aan te sluit word ook verwyder.', 'Isicelo esi-{n} sokujoyina naso siyasuswa.', 'Isicelo esi-{n} sokujoyina nalo liyasuswa.'],   // zu, xh: needs a fluent speaker
    ['{n} requests to join it are removed too.', '{n} versoeke om aan te sluit word ook verwyder.', 'Izicelo ezi-{n} zokujoyina nazo ziyasuswa.', 'Izicelo ezi-{n} zokujoyina nazo ziyasuswa.'],   // zu, xh: needs a fluent speaker
    ['{team} is deleted', '{team} is uitgevee', 'I-{team} isisusiwe', 'I-{team} icinyiwe'],   // zu, xh: needs a fluent speaker
    ['{team} is taking a break', '{team} neem ’n blaaskans', 'I-{team} iyaphumula', 'I-{team} iyaphumla'],   // zu, xh: needs a fluent speaker
    ['{team} will serve again', '{team} sal weer dien', 'I-{team} izokhonza futhi', 'I-{team} iza kukhonza kwakhona'],   // zu, xh: needs a fluent speaker
    ['{team} is set up', '{team} is opgestel', 'I-{team} imisiwe', 'I-{team} imisiwe'],   // zu, xh: needs a fluent speaker
    ['A team needs at least one person.', '’n Span het ten minste een persoon nodig.', 'Iqembu lidinga okungenani umuntu oyedwa.', 'Iqela lifuna ubuncinci umntu omnye.'],   // zu, xh: needs a fluent speaker
    ['A team needs at least one service.', '’n Span het ten minste een diens nodig.', 'Iqembu lidinga okungenani inkonzo eyodwa.', 'Iqela lifuna ubuncinci inkonzo enye.'],   // zu, xh: needs a fluent speaker
    ['{name} is in {team}', '{name} is in {team}', 'U-{name} ukwi-{team}', 'U-{name} ukwi-{team}'],   // zu, xh: needs a fluent speaker
    ['Good news about {role}: you are now in {team}.', 'Goeie nuus oor {role}: jy is nou in {team}.', 'Izindaba ezinhle mayelana ne-{role}: manje usuku-{team}.', 'Iindaba ezimnandi ngokuphathelele ku-{role}: ngoku ukwi-{team}.'],   // zu, xh: needs a fluent speaker
    ['{name} asks to join', '{name} vra om aan te sluit', 'U-{name} ucela ukujoyina', 'U-{name} ucela ukujoyina'],   // zu, xh: needs a fluent speaker
    ['{name} asks to form a new team', '{name} vra om ’n nuwe span te vorm', 'U-{name} ucela ukwakha iqembu elisha', 'U-{name} ucela ukwenza iqela elitsha'],   // zu, xh: needs a fluent speaker
    ['Add to the team', 'Voeg by die span', 'Engeza eqenjini', 'Yongeza kwiqela'],   // zu, xh: needs a fluent speaker
    ['Open the team’s card', 'Maak die span se kaart oop', 'Vula ikhadi leqembu', 'Vula ikhadi leqela'],   // zu, xh: needs a fluent speaker
    ['with {names}', 'saam met {names}', 'no-{names}', 'no-{names}'],   // zu, xh: needs a fluent speaker
    ['My teams', 'My spanne', 'Amaqembu ami', 'Amaqela am'],   // zu, xh: needs a fluent speaker
    ['You serve with {names}.', 'Jy dien saam met {names}.', 'Ukhonza no-{names}.', 'Ukhonza no-{names}.'],   // zu, xh: needs a fluent speaker
    ['Your position: {position}', 'Jou posisie: {position}', 'Isikhundla sakho: {position}', 'Isikhundla sakho: {position}'],   // zu, xh: needs a fluent speaker
    ['You are the band leader.', 'Jy is die bandleier.', 'Uyinkokheli webhendi.', 'Uyinkokheli yebhendi.'],   // zu, xh: needs a fluent speaker
    ['A band leader has no extra rights. Department leaders make the roster.', 'ʼn Bandleier het geen ekstra regte nie. Departementsleiers maak die rooster.', 'Umholi webhendi akanawo amalungelo engeziwe. Abaholi bomnyango benza uhlelo.', 'Inkokheli yebhendi ayinalo amalungelo angaphezulu. Abakhokheli besebe benza uluhlu.'],   // zu, xh: needs a fluent speaker
    ['Talk to the department’s leader or the church office: they answer.', 'Praat met die departement se leier of die kerkkantoor: hulle antwoord.', 'Khuluma nenkokheli yomnyango noma ihhovisi lesonto: bayaphendula.', 'Thetha nenkokheli yesebe okanye iofisi yecawa: bayaphendula.'],   // zu, xh: needs a fluent speaker
    ['To change your team, ask {name} or the church office.', 'Om jou span te verander, vra {name} of die kerkkantoor.', 'Ukushintsha iqembu lakho, buza u-{name} noma ihhovisi lesonto.', 'Ukutshintsha iqela lakho, buza u-{name} okanye iofisi yecawa.'],   // zu, xh: needs a fluent speaker
    ['To change your team, ask the church office.', 'Om jou span te verander, vra die kerkkantoor.', 'Ukushintsha iqembu lakho, buza ihhovisi lesonto.', 'Ukutshintsha iqela lakho, buza iofisi yecawa.'],   // zu, xh: needs a fluent speaker
    ['You asked to join {team}.', 'Jy het gevra om by {team} aan te sluit.', 'Ucele ukujoyina i-{team}.', 'Ucele ukujoyina i-{team}.'],   // zu, xh: needs a fluent speaker
    ['You asked to form a new team in {department}.', 'Jy het gevra om ’n nuwe span in {department} te vorm.', 'Ucele ukwakha iqembu elisha ku-{department}.', 'Ucele ukwenza iqela elitsha kwi-{department}.'],   // zu, xh: needs a fluent speaker
    ['Some people here serve in teams ({teams}).', 'Sommige mense hier dien in spanne ({teams}).', 'Abanye abantu lapha bakhonza emaqenjini ({teams}).', 'Abanye abantu apha bakhonza kumaqela ({teams}).'],   // zu, xh: needs a fluent speaker
    ['Ask to join a team', 'Vra om by ’n span aan te sluit', 'Cela ukujoyina iqembu', 'Cela ukujoyina iqela'],   // zu, xh: needs a fluent speaker
    ['Which position?', 'Watter posisie?', 'Isikhundla sini?', 'Sisiphi isikhundla?'],   // zu, xh: needs a fluent speaker
    ['Which team?', 'Watter span?', 'Liliphi iqembu?', 'Liliphi iqela?'],   // zu, xh: needs a fluent speaker
    ['A new team', '’n Nuwe span', 'Iqembu elisha', 'Iqela elitsha'],   // zu, xh: needs a fluent speaker
    ['Who would you like to serve with?', 'Met wie wil jy saam dien?', 'Ungathanda ukukhonza nobani?', 'Ungathanda ukukhonza naye ngubani?'],   // zu, xh: needs a fluent speaker
    ['That is as many as a team can hold.', 'Dit is soveel as wat ’n span kan hou.', 'Lokho yikho okungangamela iqembu.', 'Oko kuninzi njengoko iqela lingamela.'],   // zu, xh: needs a fluent speaker
    ['{who} and the church office will see this. Nothing changes until one of them answers.', '{who} en die kerkkantoor sal dit sien. Niks verander totdat een van hulle antwoord nie.', 'U-{who} nehhovisi lesonto bazokubona lokhu. Akukho okushintshayo kuze omunye wabo aphendule.', 'U-{who} neofisi yecawa baza kukubona oku. Akukho nto itshintshayo de omnye wabo aphendule.'],   // zu, xh: needs a fluent speaker
    ['The church office will see this. Nothing changes until it answers.', 'Die kerkkantoor sal dit sien. Niks verander totdat dit antwoord nie.', 'Ihhovisi lesonto lizokubona lokhu. Akukho okushintshayo kuze liphendule.', 'Iofisi yecawa iza kukubona oku. Akukho nto itshintshayo de iphendule.'],   // zu, xh: needs a fluent speaker
    ['In {team} ({department}), as {position}', 'In {team} ({department}), as {position}', 'Ku-{team} ({department}), njenge-{position}', 'Kwi-{team} ({department}), njenge-{position}'],   // zu, xh: needs a fluent speaker
    ['{team} is on {date}. Tap to take it off.', '{team} is op {date}. Tik om dit af te haal.', '{team} lisebenza ngomhla ka-{date}. Thinta ukulisusa.', '{team} lisebenza ngomhla we-{date}. Cofa ukulisusa.'],   // zu, xh: needs a fluent speaker
    ['Put {team} on {date} (it is due next)', 'Sit {team} op {date} (dit is volgende aan die beurt)', 'Beka {team} ngomhla ka-{date} (yilo elilandelayo)', 'Beka {team} ngomhla we-{date} (yiyo elandelayo)'],   // zu, xh: needs a fluent speaker
    ['Put {team} on {date}', 'Sit {team} op {date}', 'Beka {team} ngomhla ka-{date}', 'Beka {team} ngomhla we-{date}'],   // zu, xh: needs a fluent speaker
    ['{n} person told they’re no longer needed', '{n} persoon is ingelig dat hy of sy nie meer nodig is nie', 'Umuntu o-{n} waziswe ukuthi akasadingeki', 'Umntu o-{n} waziswe ukuba akasafuneki'],   // zu, xh: needs a fluent speaker
    ['{n} people told they’re no longer needed', '{n} mense is ingelig dat hulle nie meer nodig is nie', 'Abantu abangu-{n} bazisiwe ukuthi abasadingeki', 'Abantu aba-{n} bazisiwe ukuba abasafuneki'],   // zu, xh: needs a fluent speaker
    ['The change waits under Send updates, so nobody is told yet.', 'Die verandering wag onder Stuur opdaterings, so niemand is nog ingelig nie.', 'Ushintsho lulinde ngaphansi kokuthi Thumela izibuyekezo, ngakho akekho ozaziswe okwamanje.', 'Utshintsho lulinde phantsi kwe-Thumela uhlaziyo, ngoko akukho mntu uzaziswe okwangoku.'],   // zu, xh: needs a fluent speaker
    ['Anyone who was told is told they are no longer needed.', 'Almal wat ingelig is, word ingelig dat hulle nie meer nodig is nie.', 'Wonke umuntu owazisiwe uzoziswa ukuthi akasadingeki.', 'Wonke umntu owazisiweyo uzakuziswa ukuba akasafuneki.'],   // zu, xh: needs a fluent speaker
    ['{name} can’t serve ({why}), so {position} is open.', '{name} kan nie dien nie ({why}), so {position} is oop.', 'U-{name} akakwazi ukukhonza ({why}), ngakho {position} uvuliwe.', 'U-{name} akakwazi ukukhonza ({why}), ngoko {position} uvuliwe.'],   // zu, xh: needs a fluent speaker
    ['{team} is on {date}.', '{team} is op {date}.', '{team} lisebenza ngomhla ka-{date}.', '{team} lisebenza ngomhla we-{date}.'],   // zu, xh: needs a fluent speaker
    ['{team} had its last turn on {date}, sooner than its rhythm allows.', '{team} se laaste beurt was op {date}, vroeër as wat sy ritme toelaat.', 'Iqembu {team} libe nesikhathi salo sokugcina ngomhla ka-{date}, ngaphambi kwesikhathi esivamile.', 'Iqela {team} libe nexesha lalo lokugqibela ngomhla we-{date}, ngaphambi kwexesha eliqhelekileyo.'],   // zu, xh: needs a fluent speaker
    ['Nobody from {team} could be put on {date}.', 'Niemand van {team} kon op {date} geplaas word nie.', 'Akekho ku-{team} owakwazi ukubekwa ngomhla ka-{date}.', 'Akukho mntu we-{team} unokubekwa ngomhla we-{date}.'],   // zu, xh: needs a fluent speaker
    ['{team} is off {date}.', '{team} dien nie op {date} nie.', '{team} isusiwe ngomhla ka-{date}.', '{team} lisusiwe ngomhla we-{date}.'],   // zu, xh: needs a fluent speaker
    ['Take {team} off {date}', 'Haal {team} af op {date}', 'Susa {team} ngomhla ka-{date}', 'Susa {team} ngomhla we-{date}'],   // zu, xh: needs a fluent speaker
    ['Its scheduled positions on {date} are taken off. Nobody else on the roster changes.', 'Sy ingeplande posisies op {date} word afgehaal. Niemand anders op die rooster verander nie.', 'Izikhundla zalo ezihleliwe ngomhla ka-{date} ziyasuswa. Akekho omunye ohlwini oshintshayo.', 'Izikhundla zalo ezicwangcisiweyo ngomhla we-{date} ziyasuswa. Akukho mntu wumbi kuludwe utshintshayo.'],   // zu, xh: needs a fluent speaker
    ['Put {team} on instead of {other}?', '{team} aan sit in plaas van {other}?', 'Beka {team} esikhundleni sika-{other}?', 'Beka {team} endaweni ye-{other}?'],   // zu, xh: needs a fluent speaker
    ['{other} is taken off {date}, and {team} is put on.', '{other} word op {date} afgehaal en {team} word aangesit.', '{other} lisuswa ngomhla ka-{date}, bese kubekwa {team}.', '{other} lisuswa ngomhla we-{date}, kubekwe {team}.'],   // zu, xh: needs a fluent speaker
    ['Swap', 'Verruil', 'Shintsha', 'Tshintsha'],   // zu, xh: needs a fluent speaker
    ['{team} serves the {which} Sunday', '{team} dien die {which} Sondag', '{team} likhonza ngeSonto {which}', '{team} likhonza ngeCawa {which}'],   // zu, xh: needs a fluent speaker
    ['In {team}', 'In {team}', 'Ku-{team}', 'Kwi-{team}'],   // zu, xh: needs a fluent speaker
    ['Teams with someone missing', 'Spanne met iemand wat ontbreek', 'Amaqembu anomuntu ongekho', 'Amaqela anomntu ongekhoyo'],   // zu, xh: needs a fluent speaker
    ['Conflicts with', 'Bots met', 'Ayangqubuzana na-', 'Ayangquzulana ne-'],   // zu, xh: needs a fluent speaker
    ['{position} and {other}', '{position} en {other}', '{position} no-{other}', '{position} no-{other}'],   // zu, xh: needs a fluent speaker
    ['Tap each position that one person can’t do at the same service as {position}. Tap again to clear it. It is saved as you go.', 'Tik op elke posisie wat een persoon nie by dieselfde diens as {position} kan doen nie. Tik weer om dit uit te vee. Dit word gestoor soos jy gaan.', 'Thinta isikhundla ngasinye umuntu oyedwa angasenzi enkonzweni efanayo no-{position}. Thinta futhi ukuze usisuse. Kugcinwa njengoba uqhubeka.', 'Cofa isikhundla ngasinye umntu omnye angasenzi kwinkonzo enye no-{position}. Cofa kwakhona ukuze usisuse. Kugcinwa njengoko uqhubeka.'],   // zu, xh: needs a fluent speaker
    ['There are no other positions yet.', 'Daar is nog geen ander posisies nie.', 'Awekho amanye amaqhaza okwamanje.', 'Akukho zinye izikhundla okwangoku.'],   // zu, xh: needs a fluent speaker
    ['Conflicts', 'Botsings', 'Ukungqubuzana', 'Ungquzulwano'],   // zu, xh: needs a fluent speaker
    ['Two positions one person can’t do at the same service, such as Tea duty and Drums. Suggest never breaks a conflict for a volunteer.', 'Twee posisies wat een persoon nie by dieselfde diens kan doen nie, soos Teediens en Tromme. Stel voor breek nooit ’n botsing vir ’n vrywilliger nie.', 'Izikhundla ezimbili umuntu oyedwa angazenzi enkonzweni efanayo, njengeTiye namaDrum. Isiphakamiso asibhidli ukungqubuzana komuntu ozinikelayo.', 'Izikhundla ezimbini umntu omnye angazenzi kwinkonzo enye, njengeTi neeDrum. Isiphakamiso asophuli ungquzulwano lomntu ozinikeleyo.'],   // zu, xh: needs a fluent speaker
    ['Remove this conflict', 'Verwyder hierdie botsing', 'Susa lokhu kungqubuzana', 'Susa olu ngquzulwano'],   // zu, xh: needs a fluent speaker
    ['More for {pair}', 'Meer vir {pair}', 'Okuningi ka-{pair}', 'Okungakumbi ku-{pair}'],   // zu, xh: needs a fluent speaker
    ['No conflicts yet. Add one when two positions can’t be done by the same person at the same service.', 'Nog geen botsings nie. Voeg een by wanneer twee posisies nie deur dieselfde persoon by dieselfde diens gedoen kan word nie.', 'Akukho kungqubuzana okwamanje. Engeza elilodwa uma izikhundla ezimbili zingenziwa umuntu oyedwa enkonzweni efanayo.', 'Akukho ngquzulwano okwangoku. Yongeza enye xa izikhundla ezimbini zingenziwa ngumntu omnye kwinkonzo enye.'],   // zu, xh: needs a fluent speaker
    ['Add a conflict', 'Voeg ’n botsing by', 'Engeza ukungqubuzana', 'Yongeza ungquzulwano'],   // zu, xh: needs a fluent speaker
    ['Add conflict', 'Voeg botsing by', 'Engeza ukungqubuzana', 'Yongeza ungquzulwano'],   // zu, xh: needs a fluent speaker
    ['Let Suggest give one person more than one position at a service', 'Laat Stel voor een persoon meer as een posisie by ’n diens gee', 'Vumela Isiphakamiso sinike umuntu oyedwa isikhundla esingaphezu kwesisodwa enkonzweni', 'Vumela Isiphakamiso sinike umntu omnye izikhundla ezingaphezu kwesinye kwinkonzo'],   // zu, xh: needs a fluent speaker
    ['It will never break a conflict for a volunteer, and it keeps volunteers to one service a day unless they said yes to more.', 'Dit sal nooit ’n botsing vir ’n vrywilliger breek nie, en hou vrywilligers tot een diens per dag tensy hulle ja gesê het vir meer.', 'Ngeke ibhidle ukungqubuzana komuntu ozinikelayo, futhi igcina abazinikelayo enkonzweni eyodwa ngosuku ngaphandle uma bevumile ukwengeziwe.', 'Ayisoze iwophule ungquzulwano lomntu ozinikeleyo, kwaye igcina abazinikeleyo kwinkonzo enye ngemini ngaphandle kokuba bavumile ngaphezulu.'],   // zu, xh: needs a fluent speaker
    ['Volunteers you trust to cover two positions that conflict when nobody else can. Suggest asks them last.', 'Vrywilligers wat jy vertrou om twee botsende posisies te dek wanneer niemand anders kan nie. Stel voor vra hulle laaste.', 'Abazinikelayo obathembayo ukuthi bangamboza izikhundla ezimbili ezingqubuzanayo uma kungekho omunye ongakwazi. Isiphakamiso sibabuza ekugcineni.', 'Abazinikeleyo ubathembileyo ukuba bangagubungela izikhundla ezimbini ezingquzulanayo xa kungekho omnye unokukwazi. Isiphakamiso sibabuza ekugqibeleni.'],   // zu, xh: needs a fluent speaker
    ['Take {name} off Happy to cover', 'Haal {name} van Bly om te dek af', 'Susa u-{name} ku-Ngijabulela ukumboza', 'Susa u-{name} kwi-Ndonwabele ukugubungela'],   // zu, xh: needs a fluent speaker
    ['Tap to take them off', 'Tik om hulle af te haal', 'Thinta ukubasusa', 'Cofa ukubasusa'],   // zu, xh: needs a fluent speaker
    ['Nobody is listed yet.', 'Niemand is nog op die lys nie.', 'Akekho oloswe ohlwini okwamanje.', 'Akukho mntu ubhalwe kuluhlu okwangoku.'],   // zu, xh: needs a fluent speaker
    ['Add someone who is happy to cover', 'Voeg iemand by wat bly is om te dek', 'Engeza umuntu ojabulela ukumboza', 'Yongeza umntu onwabele ukugubungela'],   // zu, xh: needs a fluent speaker
    ['They are told on their Me page and can take themselves off.', 'Hulle word op hul Ek-bladsy ingelig en kan hulself afhaal.', 'Bayatshelwa ekhasini labo lethi Mina futhi bangazisusa bona ngokwabo.', 'Bayaxelelwa kwiphepha labo lethi Mna kwaye bangazisusa ngokwabo.'],   // zu, xh: needs a fluent speaker
    ['Two positions one person can’t do at the same service', 'Twee posisies wat een persoon nie by dieselfde diens kan doen nie', 'Izikhundla ezimbili umuntu oyedwa angazenzi enkonzweni efanayo', 'Izikhundla ezimbini umntu omnye angazenzi kwinkonzo enye'],   // zu, xh: needs a fluent speaker
    ['Choose a position', 'Kies ’n posisie', 'Khetha isikhundla', 'Khetha isikhundla'],   // zu, xh: needs a fluent speaker
    ['By service', 'Per diens', 'Ngenkonzo', 'Ngenkonzo'],   // zu, xh: needs a fluent speaker
    ['As staff you may be scheduled at each service you chose.', 'As personeel kan jy by elke diens wat jy gekies het ingeroster word.', 'Njengesisebenzi ungahlelwa kunkonzo ngayinye oyikhethile.', 'Njengomsebenzi ungabekwa kwinkonzo nganye oyikhethileyo.'],   // zu, xh: needs a fluent speaker
    ['I’m happy to serve at more than one service on the same day', 'Ek dien graag by meer as een diens op dieselfde dag', 'Ngijabulela ukukhonza enkonzweni engaphezu kweyodwa ngosuku olufanayo', 'Ndonwabele ukukhonza kwiinkonzo ezingaphezu kwenye ngemini enye'],   // zu, xh: needs a fluent speaker
    ['On: you may be scheduled at more than one service on the same day.', 'Aan: jy kan by meer as een diens op dieselfde dag ingeroster word.', 'Vuliwe: ungahlelwa enkonzweni engaphezu kweyodwa ngosuku olufanayo.', 'Ivuliwe: ungabekwa kwiinkonzo ezingaphezu kwenye ngemini enye.'],   // zu, xh: needs a fluent speaker
    ['Off: you are only ever scheduled at one service a day.', 'Af: jy word net ooit by een diens per dag ingeroster.', 'Kuvaliwe: uhlala uhlelwa enkonzweni eyodwa kuphela ngosuku.', 'Ivaliwe: ubekwa kwinkonzo enye kuphela ngemini.'],   // zu, xh: needs a fluent speaker
    ['The church office listed you as happy to cover two positions that conflict, when nobody else can.', 'Die kerkkantoor het jou gelys as bly om twee botsende posisies te dek wanneer niemand anders kan nie.', 'Ihhovisi lebandla likufake ohlwini njengojabulela ukumboza izikhundla ezimbili ezingqubuzanayo uma kungekho omunye ongakwazi.', 'Iofisi yecawa ikubhale kuluhlu njengonwabele ukugubungela izikhundla ezimbini ezingquzulanayo xa kungekho omnye unokukwazi.'],   // zu, xh: needs a fluent speaker
    ['Take me off', 'Haal my af', 'Ngisuse', 'Ndisuse'],   // zu, xh: needs a fluent speaker
    ['{positions} conflict. Put {name} on both at {service}?', '{positions} bots. Plaas {name} op albei by {service}?', '{positions} ayangqubuzana. Faka u-{name} kokubili ku-{service}?', '{positions} ziyangquzulana. Beka u-{name} kuzo zombini kwi-{service}?'],   // zu, xh: needs a fluent speaker
    ['{name} is already scheduled at {service} that day and hasn’t said yes to more than one service. Put them on at {now} as well?', '{name} is reeds by {service} daardie dag ingeroster en het nie ja gesê vir meer as een diens nie. Plaas hulle ook by {now}?', 'U-{name} usehlelwe ku-{service} ngalolo suku futhi akavumanga ukukhonza enkonzweni engaphezu kweyodwa. Kufakwe naku-{now} futhi?', 'U-{name} sele ebekiwe kwi-{service} ngaloo mini kwaye akavumanga kwiinkonzo ezingaphezu kwenye. Ubeke naku-{now} na?'],   // zu, xh: needs a fluent speaker
    ['Only the church office or this department’s leaders can do that.', 'Net die kerkkantoor of hierdie departement se leiers kan dit doen.', 'Ihhovisi lebandla noma abaholi balesi sigaba kuphela abangakwenza lokho.', 'Iofisi yecawa okanye iinkokeli zesi sebe kuphela ezinokukwenza oko.'],   // zu, xh: needs a fluent speaker
    ['These positions conflict', 'Hierdie posisies bots', 'Lezi zikhundla ziyangqubuzana', 'Ezi zikhundla ziyangquzulana'],   // zu, xh: needs a fluent speaker
    ['More than one service that day', 'Meer as een diens daardie dag', 'Inkonzo engaphezu kweyodwa ngalolo suku', 'Inkonzo engaphezu kwenye ngaloo mini'],   // zu, xh: needs a fluent speaker
    ['You can do this, but the roster will mark them.', 'Jy kan dit doen, maar die rooster sal hulle merk.', 'Ungakwenza lokhu, kodwa uhlelo luzobamaka.', 'Ungakwenza oku, kodwa uludwe luza kubaphawula.'],   // zu, xh: needs a fluent speaker
    ['You can do this. They can say yes to it themselves on their Me page.', 'Jy kan dit doen. Hulle kan self ja daarvoor sê op hul Ek-bladsy.', 'Ungakwenza lokhu. Bangavuma bona ngokwabo ekhasini labo lethi Mina.', 'Ungakwenza oku. Bangavuma ngokwabo kwiphepha labo lethi Mna.'],   // zu, xh: needs a fluent speaker
    ['Okay', 'Goed so', 'Kulungile', 'Kulungile'],   // zu, xh: needs a fluent speaker
    ['{name} is on {positions} at {service} on {date}.', '{name} is op {positions} by {service} op {date}.', 'U-{name} ku-{positions} ku-{service} ngo-{date}.', 'U-{name} kwi-{positions} kwi-{service} ngo-{date}.'],   // zu, xh: needs a fluent speaker
    ['They conflict; nobody else was free.', 'Hulle bots; niemand anders was beskikbaar nie.', 'Ziyangqubuzana; akekho omunye owayekhululekile.', 'Ziyangquzulana; akukho omnye wayekhululekile.'],   // zu, xh: needs a fluent speaker
    ['{n} person may be overcommitted on the {month} roster', '{n} persoon is dalk te veel opgeneem op die {month}-rooster', 'Umuntu o-{n} ungase abe nokuzibophezela okuningi kuhlelo lwe-{month}', 'Umntu o-{n} unokuba nokuzibophelela okuninzi kuludwe lwe-{month}'],   // zu, xh: needs a fluent speaker
    ['{n} people may be overcommitted on the {month} roster', '{n} mense is dalk te veel opgeneem op die {month}-rooster', 'Abantu abangu-{n} bangase babe nokuzibophezela okuningi kuhlelo lwe-{month}', 'Abantu aba-{n} banokuba nokuzibophelela okuninzi kuludwe lwe-{month}'],   // zu, xh: needs a fluent speaker
    ['Please choose both positions.', 'Kies asseblief altwee posisies.', 'Sicela ukhethe zombili izikhundla.', 'Nceda ukhethe zozibini izikhundla.'],   // zu, xh: needs a fluent speaker
    ['Choose two different positions.', 'Kies twee verskillende posisies.', 'Khetha izikhundla ezimbili ezihlukene.', 'Khetha izikhundla ezimbini ezahlukeneyo.'],   // zu, xh: needs a fluent speaker
    ['Those two already conflict.', 'Daardie twee bots reeds.', 'Lezo ezimbili sezivele ziyangqubuzana.', 'Ezo zimbini sele ziyangquzulana.'],   // zu, xh: needs a fluent speaker
    ['{pair} now conflict', '{pair} bots nou', '{pair} manje ziyangqubuzana', '{pair} ngoku ziyangquzulana'],   // zu, xh: needs a fluent speaker
    ['Conflict removed', 'Botsing verwyder', 'Ukungqubuzana kususiwe', 'Ungquzulwano lususiwe'],   // zu, xh: needs a fluent speaker
    ['Suggest may now give one person more than one position at a service', 'Stel voor mag nou een persoon meer as een posisie by ’n diens gee', 'Isiphakamiso manje singanikeza umuntu oyedwa isikhundla esingaphezu kwesisodwa enkonzweni', 'Isiphakamiso ngoku singanika umntu omnye izikhundla ezingaphezu kwesinye kwinkonzo'],   // zu, xh: needs a fluent speaker
    ['Suggest gives each person one position at a service again', 'Stel voor gee weer elke persoon een posisie by ’n diens', 'Isiphakamiso siphinde sinike umuntu ngamunye isikhundla esisodwa enkonzweni', 'Isiphakamiso siphinde sinike umntu ngamnye isikhundla esinye kwinkonzo'],   // zu, xh: needs a fluent speaker
    ['Choose who to add first', 'Kies eers wie om by te voeg', 'Qala ukhethe ozomengeza', 'Qala ukhethe ozomongeza'],   // zu, xh: needs a fluent speaker
    ['{name} is happy to cover', '{name} is bly om te dek', 'U-{name} ujabulela ukumboza', 'U-{name} unwabele ukugubungela'],   // zu, xh: needs a fluent speaker
    ['{name} is off the list', '{name} is van die lys af', 'U-{name} akaseko ohlwini', 'U-{name} akaseko kuluhlu'],   // zu, xh: needs a fluent speaker
    ['Take yourself off?', 'Haal jouself af?', 'Uzisuse?', 'Uzisuse?'],   // zu, xh: needs a fluent speaker
    ['Take yourself off? Only the church office can put you back on.', 'Haal jouself af? Net die kerkkantoor kan jou weer byvoeg.', 'Uzisuse? Ihhovisi lebandla kuphela elingakubuyisela.', 'Uzisuse? Iofisi yecawa kuphela inokukubuyisela.'],   // zu, xh: needs a fluent speaker
    ['You are off the list. Ask the church office if you change your mind.', 'Jy is van die lys af. Vra die kerkkantoor as jy van gedagte verander.', 'Ususiwe ohlwini. Buza ihhovisi lebandla uma shintsha umqondo.', 'Ususiwe kuluhlu. Buza iofisi yecawa ukuba utshintshe ingqondo.'],   // zu, xh: needs a fluent speaker
    ['People at more than one service on a day', 'Mense by meer as een diens op ’n dag', 'Abantu enkonzweni engaphezu kweyodwa ngosuku', 'Abantu kwiinkonzo ezingaphezu kwenye ngemini'],   // zu, xh: needs a fluent speaker
    ['Needs an Okay', 'Het ’n Goed so nodig', 'Idinga Kulungile', 'Ifuna Kulungile'],   // zu, xh: needs a fluent speaker
    ['Conflicts with…', 'Bots met…', 'Ayangqubuzana na-…', 'Ayangquzulana ne-…'],   // zu, xh: needs a fluent speaker
    ['Add with an Okay…', 'Voeg by met ’n Goed so…', 'Engeza ngokuthi Kulungile…', 'Yongeza ngokuthi Kulungile…'],   // zu, xh: needs a fluent speaker
    ['Tap each service you could serve at.', 'Tik op elke diens waar jy kan dien.', 'Thinta inkonzo ngayinye ongakhonza kuyo.', 'Cofa inkonzo nganye ongakhonza kuyo.'],   // zu, xh: needs a fluent speaker
    ['Positions one person can’t do at the same service as this one', 'Posisies wat een persoon nie by dieselfde diens as hierdie een kan doen nie', 'Izikhundla umuntu oyedwa angazenzi enkonzweni efanayo nalesi', 'Izikhundla umntu omnye angazenzi kwinkonzo enye nesi'],   // zu, xh: needs a fluent speaker
    ["Every six months", "Elke ses maande", "Njalo ezinyangeni eziyisithupha", "Rhoqo kwiinyanga ezintandathu"],   // zu, xh: needs a fluent speaker
    ["Every year", "Elke jaar", "Njalo ngonyaka", "Rhoqo ngonyaka"],   // zu, xh: needs a fluent speaker
    ["Six months start in January or July, a year in January. Publishing a long roster tells everyone about all of its dates at once.", "Ses maande begin in Januarie of Julie, ’n jaar in Januarie. Wanneer jy ’n lang rooster publiseer, hoor almal op een slag van al sy datums.", "Izinyanga eziyisithupha ziqala ngoJanuwari noma ngoJulayi, unyaka uqala ngoJanuwari. Ukushicilela irosta ende kutshela wonke umuntu ngazo zonke izinsuku zayo ngesikhathi esisodwa.", "Iinyanga ezintandathu ziqala ngoJanuwari okanye ngoJulayi, unyaka uqala ngoJanuwari. Ukupapasha irosta ende kuxelela wonke umntu ngayo yonke imihla yayo ngaxeshanye."],   // zu, xh: needs a fluent speaker
    ["Start {month} early for {department}", "Begin {month} vroeg vir {department}", "Qala i-{month} kusenesikhathi ngo-{department}", "Qala i-{month} kwangethuba nge-{department}"],   // zu, xh: needs a fluent speaker
    ["Nobody sees it until the church office publishes.", "Niemand sien dit voordat die kerkkantoor publiseer nie.", "Akekho oyibonayo kuze kushicilele ihhovisi lebandla.", "Akukho mntu uyibonayo de ipapashe i-ofisi yecawa."],   // zu, xh: needs a fluent speaker
    ["{month} is open for {department}. Nobody sees it until the church office publishes.", "{month} is oop vir {department}. Niemand sien dit voordat die kerkkantoor publiseer nie.", "I-{month} ivuliwe ngo-{department}. Akekho oyibonayo kuze kushicilele ihhovisi lebandla.", "I-{month} ivuliwe nge-{department}. Akukho mntu uyibonayo de ipapashe i-ofisi yecawa."],   // zu, xh: needs a fluent speaker
    ["This month can’t be opened early. Ask the church office.", "Hierdie maand kan nie vroeg oopgemaak word nie. Vra die kerkkantoor.", "Le nyanga ayikwazi ukuvulwa kusenesikhathi. Buza ihhovisi lebandla.", "Le nyanga ayinakuvulwa kwangethuba. Buza i-ofisi yecawa."],   // zu, xh: needs a fluent speaker
    // Serving together, Keep apart and private requests (step S2)
    ["{asker} would like to serve with you", "{asker} wil graag saam met jou dien", "U-{asker} uthanda ukukhonza nawe", "U-{asker} uthanda ukukhonza nawe"],   // zu, xh: needs a fluent speaker
    ["The church office has put you in a serving group with {names}.", "Die kerkkantoor het jou in ’n diensgroep saam met {names} gesit.", "Ihhovisi lebandla likufake eqenjini lokukhonza no-{names}.", "I-ofisi yecawa ikufake kwiqela lokukhonza no-{names}."],   // zu, xh: needs a fluent speaker
    ["{asker} asked to serve at the same service as you: {how}.", "{asker} het gevra om by dieselfde diens as jy te dien: {how}.", "U-{asker} ucele ukukhonza enkonzweni efanayo nawe: {how}.", "U-{asker} ucele ukukhonza kwinkonzo enye nawe: {how}."],   // zu, xh: needs a fluent speaker
    ["{asker} asked to serve at the same service as you and {others}: {how}.", "{asker} het gevra om by dieselfde diens as jy en {others} te dien: {how}.", "U-{asker} ucele ukukhonza enkonzweni efanayo nawe no-{others}: {how}.", "U-{asker} ucele ukukhonza kwinkonzo enye nawe no-{others}: {how}."],   // zu, xh: needs a fluent speaker
    ["The roster will keep you together from now on.", "Die rooster sal julle van nou af bymekaar hou.", "Uhlelo luzonigcina ndawonye kusukela manje.", "Uludwe luya kunigcina kunye ukususela ngoku."],   // zu, xh: needs a fluent speaker
    ["If you would rather not, open Me → Serving and tap {button}.", "As jy liewer nie wil nie, maak Ek → Dien oop en tik op {button}.", "Uma ungathandi, vula u-Mina → Ukukhonza bese uthepha u-{button}.", "Ukuba akuthandi, vula u-Mna → Ukukhonza uze ucofe u-{button}."],   // zu, xh: needs a fluent speaker
    ["Leave this group", "Verlaat hierdie groep", "Phuma kuleli qembu", "Phuma kweli qela"],   // zu, xh: needs a fluent speaker
    ["{asker} asked to serve with {name}. {name} can’t be told in the app. Please check with them or their family.", "{asker} het gevra om saam met {name} te dien. {name} kan nie in die toep ingelig word nie. Vra asseblief vir hulle of hul gesin.", "U-{asker} ucele ukukhonza no-{name}. U-{name} akakwazi ukwaziswa ku-app. Sicela ubuze yena noma umndeni wakhe.", "U-{asker} ucele ukukhonza no-{name}. U-{name} akanakwaziswa kwi-app. Nceda ubuze yena okanye usapho lwakhe."],   // zu, xh: needs a fluent speaker
    ["Private request", "Privaat versoek", "Isicelo esiyimfihlo", "Isicelo esiyimfihlo"],   // zu, xh: needs a fluent speaker
    ["A private request about serving is waiting.", "’n Privaat versoek oor dien wag.", "Isicelo esiyimfihlo mayelana nokukhonza silindile.", "Isicelo esiyimfihlo malunga nokukhonza silindile."],   // zu, xh: needs a fluent speaker
    ["Only the church office can do this.", "Net die kerkkantoor kan dit doen.", "Ihhovisi lebandla kuphela elingakwenza lokhu.", "I-ofisi yecawa kuphela enokwenza oku."],   // zu, xh: needs a fluent speaker
    ["You can only ask for a serving group you are in yourself.", "Jy kan net vra vir ’n diensgroep waarin jy self is.", "Ungacela kuphela iqembu lokukhonza okulo wena uqobo.", "Ungacela kuphela iqela lokukhonza okulo wena ngokwakho."],   // zu, xh: needs a fluent speaker
    ["A serving group holds at most 12 people.", "’n Diensgroep het hoogstens 12 mense.", "Iqembu lokukhonza lithatha abantu abangu-12 kuphela.", "Iqela lokukhonza lithatha abantu abali-12 kuphela."],   // zu, xh: needs a fluent speaker
    ["You asked for this group, so you stay in it. You can delete it instead.", "Jy het vir hierdie groep gevra, so jy bly daarin. Jy kan dit eerder verwyder.", "Wena ucele leli qembu, ngakho uhlala kulo. Ungalisusa esikhundleni salokho.", "Nguwe ocele eli qela, ngoko uhlala kulo. Ungalicima endaweni yoko."],   // zu, xh: needs a fluent speaker
    ["Only the person who asked for this group, or the church office, can change it.", "Net die persoon wat vir hierdie groep gevra het, of die kerkkantoor, kan dit verander.", "Umuntu ocele leli qembu kuphela, noma ihhovisi lebandla, ongalishintsha.", "Umntu ocele eli qela kuphela, okanye i-ofisi yecawa, onokulitshintsha."],   // zu, xh: needs a fluent speaker
    ["You are not in this group.", "Jy is nie in hierdie groep nie.", "Awukho kuleli qembu.", "Awukho kweli qela."],   // zu, xh: needs a fluent speaker
    ["Choose the person first.", "Kies eers die persoon.", "Khetha umuntu kuqala.", "Khetha umntu kuqala."],   // zu, xh: needs a fluent speaker
    ["Choose someone other than yourself.", "Kies iemand anders as jouself.", "Khetha omunye umuntu, hhayi wena.", "Khetha omnye umntu, hayi wena."],   // zu, xh: needs a fluent speaker
    ["This person is part of the church office and would see this request. Please speak to a pastor instead.", "Hierdie persoon is deel van die kerkkantoor en sal hierdie versoek sien. Praat asseblief eerder met ’n pastoor.", "Lo muntu uyingxenye yehhovisi lebandla futhi uzosibona lesi sicelo. Sicela ukhulume nomfundisi esikhundleni salokho.", "Lo mntu uyinxalenye yeofisi yecawa kwaye uya kusibona esi sicelo. Nceda uthethe nomfundisi endaweni yoko."],   // zu, xh: needs a fluent speaker
    ["{name} is part of the church office and would see this request. Please speak to a pastor instead.", "{name} is deel van die kerkkantoor en sal hierdie versoek sien. Praat asseblief eerder met ’n pastoor.", "U-{name} uyingxenye yehhovisi lebandla futhi uzosibona lesi sicelo. Sicela ukhulume nomfundisi esikhundleni salokho.", "U-{name} uyinxalenye yeofisi yecawa kwaye uya kusibona esi sicelo. Nceda uthethe nomfundisi endaweni yoko."],   // zu, xh: needs a fluent speaker
    ["{name} shares a sign-in with someone in the church office and could see this request. Please speak to a pastor instead.", "{name} deel ’n aanmelding met iemand in die kerkkantoor en kan hierdie versoek sien. Praat asseblief eerder met ’n pastoor.", "U-{name} wabelana ngokungena nomuntu osehhovisi lebandla futhi angasibona lesi sicelo. Sicela ukhulume nomfundisi esikhundleni salokho.", "U-{name} wabelana ngokungena nomntu okwi-ofisi yecawa kwaye angasibona esi sicelo. Nceda uthethe nomfundisi endaweni yoko."],   // zu, xh: needs a fluent speaker
    ["This person shares a sign-in with someone in the church office and could see this request. Please speak to a pastor instead.", "Hierdie persoon deel ’n aanmelding met iemand in die kerkkantoor en kan hierdie versoek sien. Praat asseblief eerder met ’n pastoor.", "Lo muntu wabelana ngokungena nomuntu osehhovisi lebandla futhi angasibona lesi sicelo. Sicela ukhulume nomfundisi esikhundleni salokho.", "Lo mntu wabelana ngokungena nomntu okwi-ofisi yecawa kwaye angasibona esi sicelo. Nceda uthethe nomfundisi endaweni yoko."],   // zu, xh: needs a fluent speaker
    ["This phone can’t check yet who would see this request, so nothing was sent. Please try again later.", "Hierdie foon kan nog nie nagaan wie hierdie versoek sou sien nie, so niks is gestuur nie. Probeer asseblief later weer.", "Le foni ayikakwazi ukuhlola ukuthi ubani ozosibona lesi sicelo, ngakho akukho okuthunyelwe. Sicela uzame futhi kamuva.", "Le fowuni ayikakwazi ukujonga ukuba ngubani oza kusibona esi sicelo, ngoko akukho nto ithunyelweyo. Nceda uzame kwakhona kamva."],   // zu, xh: needs a fluent speaker
    ["This can only be sent while you’re online. Nothing was kept on this device.", "Dit kan net gestuur word terwyl jy aanlyn is. Niks is op hierdie toestel gehou nie.", "Lokhu kungathunyelwa kuphela uma uku-inthanethi. Akukho okugcinwe kule divayisi.", "Oku kungathunyelwa kuphela xa ukwi-intanethi. Akukho nto igcinwe kwesi sixhobo."],   // zu, xh: needs a fluent speaker
    ["Your request wasn’t sent. Please try again.", "Jou versoek is nie gestuur nie. Probeer asseblief weer.", "Isicelo sakho asithunyelwanga. Sicela uzame futhi.", "Isicelo sakho asithunyelwanga. Nceda uzame kwakhona."],   // zu, xh: needs a fluent speaker
    ["This request has already been answered.", "Hierdie versoek is reeds beantwoord.", "Lesi sicelo sesiphenduliwe kakade.", "Esi sicelo sele siphendulwe."],   // zu, xh: needs a fluent speaker
    ["You’re only viewing Church & Trellis as another role – nothing is saved. Switch back to Administrator to make changes.", "Jy kyk net na Church & Trellis as ’n ander rol – niks word gestoor nie. Skakel terug na Administrateur om veranderinge te maak.", "Ubuka i-Church & Trellis njengenye indima kuphela – akukho okulondolozwayo. Buyela kuMphathi ukuze wenze izinguquko.", "Ujonga i-Church & Trellis njengenye indima kuphela – akukho nto igcinwayo. Buyela kuMlawuli ukuze wenze utshintsho."],   // zu, xh: needs a fluent speaker
    // Serving together: the screens (step S4)
    ["{asker} asked on {date}", "{asker} het op {date} gevra", "U-{asker} ucele ngomhla ka-{date}", "U-{asker} ucele ngomhla we-{date}"],   // zu, xh: needs a fluent speaker
    ["Set up by the church office", "Deur die kerkkantoor opgestel", "Kusethwe yihhovisi lebandla", "Kusekwe yi-ofisi yecawa"],   // zu, xh: needs a fluent speaker
    ["Rather not serve with someone?", "Wil jy liewer nie saam met iemand dien nie?", "Ungathanda ukungakhonzi nothile?", "Ungathanda ukungakhonzi nomntu othile?"],   // zu, xh: needs a fluent speaker
    ["To serve with a child, ask the church office.", "Om saam met ’n kind te dien, vra die kerkkantoor.", "Ukuze ukhonze nengane, cela ihhovisi lebandla.", "Ukuze ukhonze nomntwana, buza i-ofisi yecawa."],   // zu, xh: needs a fluent speaker
    ["{names} will see a note in the app and can leave the group.", "{names} sal ’n nota in die toep sien en kan die groep verlaat.", "U-{names} uzobona inothi ku-app futhi angaphuma eqenjini.", "U-{names} uza kubona inqaku kwi-app kwaye angaphuma kwiqela."],   // zu, xh: needs a fluent speaker
    ["Saved. {names} will see a note the next time they open Church & Trellis, and can leave the group if they would rather not.", "Gestoor. {names} sal ’n nota sien die volgende keer dat hulle Church & Trellis oopmaak, en kan die groep verlaat as hulle liewer nie wil nie.", "Kulondoloziwe. U-{names} uzobona inothi ngokuzayo lapho evula i-Church & Trellis, futhi angaphuma eqenjini uma engathandi.", "Kugciniwe. U-{names} uza kubona inqaku ngexesha elizayo xa evula i-Church & Trellis, kwaye angaphuma kwiqela ukuba akathandi."],   // zu, xh: needs a fluent speaker
    ["Saved. {names} won’t get a note. Please tell them yourself.", "Gestoor. {names} sal nie ’n nota kry nie. Sê asseblief self vir hulle.", "Kulondoloziwe. U-{names} ngeke athole inothi. Sicela umtshele wena.", "Kugciniwe. U-{names} akazi kufumana nqaku. Nceda umxelele ngokwakho."],   // zu, xh: needs a fluent speaker
    ["Leave {group}? The roster will no longer keep you with {names}.", "Verlaat {group}? Die rooster sal jou nie meer saam met {names} hou nie.", "Uyaphuma ku-{group}? Uhlelo ngeke lusakugcina no-{names}.", "Uyaphuma ku-{group}? Uludwe alusayi kukugcina no-{names}."],   // zu, xh: needs a fluent speaker
    ["Places already on a roster stay.", "Plekke wat reeds op ’n rooster is, bly.", "Izindawo esezivele zisohlelweni zihlala.", "Iindawo esele zikuludwe zihlala zinjalo."],   // zu, xh: needs a fluent speaker
    ["{asker} is not sent a message. They will see on their own Me page that you are no longer in the group.", "{asker} kry nie ’n boodskap nie. Hulle sal op hul eie Ek-bladsy sien dat jy nie meer in die groep is nie.", "U-{asker} akathunyelelwa umlayezo. Uzobona ekhasini lakhe elithi Mina ukuthi awusekho eqenjini.", "U-{asker} akathunyelwa myalezo. Uza kubona kwiphepha lakhe elithi Mna ukuba awusekho kwiqela."],   // zu, xh: needs a fluent speaker
    ["This removes the group.", "Dit verwyder die groep.", "Lokhu kususa iqembu.", "Oku kususa iqela."],   // zu, xh: needs a fluent speaker
    ["You have left {group}.", "Jy het {group} verlaat.", "Uphumile ku-{group}.", "Uphumile ku-{group}."],   // zu, xh: needs a fluent speaker
    ["Ask not to serve with someone", "Vra om nie saam met iemand te dien nie", "Cela ukungakhonzi nothile", "Cela ukungakhonzi nomntu othile"],   // zu, xh: needs a fluent speaker
    ["This goes only to the church office. They decide. The other person is never told.", "Dit gaan net na die kerkkantoor. Hulle besluit. Die ander persoon word nooit ingelig nie.", "Lokhu kuya ehhovisi lebandla kuphela. Yilo elinqumayo. Lowo muntu omunye akatshelwa nanini.", "Oku kuya kwi-ofisi yecawa kuphela. Yiyo egqibayo. Loo mntu mnye akaze axelelwe."],   // zu, xh: needs a fluent speaker
    ["You don’t have to say why. Only the church office reads this. If you feel unsafe, please speak to a pastor.", "Jy hoef nie te sê hoekom nie. Net die kerkkantoor lees dit. As jy onveilig voel, praat asseblief met ’n pastoor.", "Akudingeki usho ukuthi kungani. Ihhovisi lebandla kuphela elifunda lokhu. Uma uzizwa ungaphephile, sicela ukhulume nomfundisi.", "Akunyanzelekanga uchaze ukuba kutheni. Yi-ofisi yecawa kuphela efunda oku. Ukuba uziva ungakhuselekanga, nceda uthethe nomfundisi."],   // zu, xh: needs a fluent speaker
    ["Send privately", "Stuur privaat", "Thumela ngasese", "Thumela ngasese"],   // zu, xh: needs a fluent speaker
    ["You need to be online to send this. Nothing is kept on this phone.", "Jy moet aanlyn wees om dit te stuur. Niks word op hierdie foon gehou nie.", "Kumele ube ku-inthanethi ukuze uthumele lokhu. Akukho okugcinwa kule foni.", "Kufuneka ube kwi-intanethi ukuze uthumele oku. Akukho nto igcinwa kule fowuni."],   // zu, xh: needs a fluent speaker
    ["Sent privately", "Privaat gestuur", "Kuthunyelwe ngasese", "Ithunyelwe ngasese"],   // zu, xh: needs a fluent speaker
    ["Sent privately to the church office. They will decide, and will speak to you if they need to. {name} is not told. To keep this private, nothing more about it shows in the app. If you would like to know what was decided, ask the church office.", "Privaat na die kerkkantoor gestuur. Hulle sal besluit, en met jou praat as dit nodig is. {name} word nie ingelig nie. Om dit privaat te hou, wys niks meer daarvan in die toep nie. As jy wil weet wat besluit is, vra die kerkkantoor.", "Kuthunyelwe ngasese ehhovisi lebandla. Lizonquma, futhi lizokhuluma nawe uma kudingeka. U-{name} akatshelwa. Ukuze lokhu kuhlale kuyimfihlo, akukho okunye mayelana nakho okuvela ku-app. Uma ufisa ukwazi ukuthi kunqunywe ini, buza ihhovisi lebandla.", "Ithunyelwe ngasese kwi-ofisi yecawa. Iza kugqiba, kwaye iza kuthetha nawe ukuba kuyimfuneko. U-{name} akaxelelwa. Ukuze oku kuhlale kuyimfihlo, akukho nto ngakumbi ngako ebonakala kwi-app. Ukuba ungathanda ukwazi ukuba kugqitywe ntoni, buza i-ofisi yecawa."],   // zu, xh: needs a fluent speaker
    ["Private requests", "Privaat versoeke", "Izicelo eziyimfihlo", "Izicelo eziyimfihlo"],   // zu, xh: needs a fluent speaker
    ["{asker} would rather not serve with {other}", "{asker} wil liewer nie saam met {other} dien nie", "U-{asker} ungathanda ukungakhonzi no-{other}", "U-{asker} ungathanda ukungakhonzi no-{other}"],   // zu, xh: needs a fluent speaker
    ["Keep them apart", "Hou hulle apart", "Bahlukanise", "Bahlule"],   // zu, xh: needs a fluent speaker
    ["Tell {asker} yourself, in person or by phone. Nothing is sent.", "Sê self vir {asker}, persoonlik of per telefoon. Niks word gestuur nie.", "Tshela u-{asker} wena, ubuso nobuso noma ngocingo. Akukho okuthunyelwayo.", "Xelela u-{asker} ngokwakho, ubuso ngobuso okanye ngefowuni. Akukho nto ithunyelwayo."],   // zu, xh: needs a fluent speaker
    ["{asker} and {other} will not be rostered at the same service. Nobody has been told.", "{asker} en {other} sal nie by dieselfde diens op die rooster wees nie. Niemand is ingelig nie.", "U-{asker} no-{other} ngeke bahlelwe enkonzweni efanayo. Akekho otsheliwe.", "U-{asker} no-{other} abayi kucwangciswa kwinkonzo enye. Akukho mntu uxelelweyo."],   // zu, xh: needs a fluent speaker
    ["Remove this request? Nothing is sent to {asker}.", "Verwyder hierdie versoek? Niks word aan {asker} gestuur nie.", "Susa lesi sicelo? Akukho okuthunyelwa ku-{asker}.", "Susa esi sicelo? Akukho nto ithunyelwa ku-{asker}."],   // zu, xh: needs a fluent speaker
    ["A private request about serving is waiting", "’n Privaat versoek oor dien wag", "Isicelo esiyimfihlo mayelana nokukhonza silindile", "Isicelo esiyimfihlo malunga nokukhonza silindile"],   // zu, xh: needs a fluent speaker
    ["See the group", "Sien die groep", "Bona iqembu", "Jonga iqela"],   // zu, xh: needs a fluent speaker
    ["Open the group", "Maak die groep oop", "Vula iqembu", "Vula iqela"],   // zu, xh: needs a fluent speaker
    ["Open Serving together", "Maak Dien saam oop", "Vula Ukukhonza ndawonye", "Vula Ukukhonza kunye"],   // zu, xh: needs a fluent speaker
    // Rosters in three tabs and the Set up page (23 Dec 2026)
    ["People and positions", "Mense en posisies", "Abantu nezikhundla", "Abantu nezikhundla"],   // zu, xh: needs a fluent speaker
    ["How often rosters are made", "Hoe gereeld roosters gemaak word", "Zenziwa kangaki izinhlelo", "Lwenziwa kangaphi uludwe"],   // zu, xh: needs a fluent speaker
    ["How long each roster is, when it is due, and when leaders are reminded.", "Hoe lank elke rooster is, wanneer dit verskuldig is, en wanneer leiers herinner word.", "Ubude bohlelo ngalunye, ukuthi kumele lube selulungile nini, nokuthi abaholi bakhunjuzwa nini.", "Ubude boludwe ngalunye, ukuba lufuneka nini, nokuba abakhokheli bakhunjuzwa nini."],   // zu, xh: needs a fluent speaker
    ["It opens by itself on {date}.", "Dit gaan vanself oop op {date}.", "Luzivulekela ngokwalo ngomhla ka-{date}.", "Luzivulekela ngokwalo ngomhla we-{date}."],   // zu, xh: needs a fluent speaker
    ["It is already open.", "Dit is reeds oop.", "Selivuliwe.", "Sele luvuliwe."],   // zu, xh: needs a fluent speaker
    ["How rosters work at your church. Set these once and change them when you need to.", "Hoe roosters by julle kerk werk. Stel dit een keer op en verander dit wanneer nodig.", "Indlela izinhlelo ezisebenza ngayo ebandleni lenu. Kusethe kanye, bese ukushintsha uma udinga.", "Indlela uludwe olusebenza ngayo ebandleni lenu. Kuseke kube kanye, uze utshintshe xa ufuna."],   // zu, xh: needs a fluent speaker
    ["How each service looks, and which positions it needs.", "Hoe elke diens lyk, en watter posisies dit nodig het.", "Ukuthi inkonzo ngayinye ibukeka kanjani, nokuthi idinga ziphi izikhundla.", "Indlela inkonzo nganye ebonakala ngayo, nezikhundla ezifunayo."],   // zu, xh: needs a fluent speaker
    ["Families and friends who serve at the same service, and people kept apart.", "Gesinne en vriende wat by dieselfde diens dien, en mense wat uitmekaar gehou word.", "Imindeni nabangane abakhonza enkonzweni efanayo, nabantu abahlukaniswayo.", "Iintsapho nabahlobo abakhonza kwinkonzo enye, nabantu abahlulwayo."],   // zu, xh: needs a fluent speaker
    ["Who rosters each department", "Wie stel elke departement se rooster op", "Ubani owenza uhlelo lomnyango ngamunye", "Ngubani owenza uludwe lwesebe ngalinye"],   // zu, xh: needs a fluent speaker
    ["The church office, or the department’s own leaders, and what happens when someone can’t make it.", "Die kerkkantoor, of die departement se eie leiers, en wat gebeur wanneer iemand nie kan kom nie.", "Ihhovisi lebandla, noma abaholi bomnyango uqobo, nokwenzekayo uma othile engakwazi ukuza.", "Iofisi yebandla, okanye abakhokheli besebe ngokwabo, nokwenzekayo xa umntu engakwazi ukuza."],   // zu, xh: needs a fluent speaker
    ["The office makes every roster until an Administrator has tapped Prepare existing rosters.", "Die kantoor maak elke rooster totdat ’n Administrateur op Berei bestaande roosters voor getik het.", "Ihhovisi lenza zonke izinhlelo kuze kube umphathi ethepha u-Lungisa izinhlelo ezikhona.", "Iofisi yenza lonke uludwe de umlawuli acofe u-Lungisa uludwe olukhoyo."],   // zu, xh: needs a fluent speaker
    ["Who rosters it:", "Wie stel die rooster op:", "Ubani owenza uhlelo:", "Ngubani owenza uludwe:"],   // zu, xh: needs a fluent speaker
    ["Change in Set up", "Verander onder Stel op", "Shintsha ku-Setha", "Tshintsha ku-Seka"],   // zu, xh: needs a fluent speaker
    ["A different number at one service", "’n Ander getal by een diens", "Inani elehlukile enkonzweni eyodwa", "Inani elahlukileyo kwinkonzo enye"],   // zu, xh: needs a fluent speaker
    ["How many are needed?", "Hoeveel is nodig?", "Kudingeka abangaki?", "Kufuneka abangaphi?"],   // zu, xh: needs a fluent speaker
    ["Choose the services under Set up → Services.", "Kies die dienste onder Stel op → Dienste.", "Khetha izinkonzo ngaphansi kwe-Setha → Izinkonzo.", "Khetha iinkonzo phantsi kwe-Seka → Iinkonzo."],   // zu, xh: needs a fluent speaker
    ["What it involves", "Wat dit behels", "Okubandakanyekayo", "Oko kubandakanyekayo"],   // zu, xh: needs a fluent speaker
    ["Volunteers read this on Serve, and when someone points at this position on the roster.", "Vrywilligers lees dit op Dien, en wanneer iemand na hierdie posisie op die rooster wys.", "Amavolontiya afunda lokhu ku-Khonza, nalapho umuntu ekhomba lesi sikhundla ohlelweni.", "Amavolontiya afunda oku ku-Khonza, naxa umntu esalatha esi sikhundla kuludwe."],   // zu, xh: needs a fluent speaker
    ["Position settings", "Posisie-instellings", "Izilungiselelo zesikhundla", "Iisetingi zesikhundla"],   // zu, xh: needs a fluent speaker
    ["Find a name", "Soek ’n naam", "Thola igama", "Fumana igama"],   // zu, xh: needs a fluent speaker
    ["Who would you like to add?", "Wie wil jy byvoeg?", "Ufuna ukwengeza bani?", "Ufuna ukongeza bani?"],   // zu, xh: needs a fluent speaker
    ["Everyone is on this position already.", "Almal is reeds op hierdie posisie.", "Wonke umuntu usevele ekulesi sikhundla.", "Wonke umntu sele ekwesi sikhundla."],   // zu, xh: needs a fluent speaker
    ["Department settings", "Departement-instellings", "Izilungiselelo zomnyango", "Iisetingi zesebe"],   // zu, xh: needs a fluent speaker
    ["Who rosters it", "Wie stel die rooster op", "Ubani owenza uhlelo", "Ngubani owenza uludwe"],   // zu, xh: needs a fluent speaker
    ["Let a leader roster {department}", "Laat ’n leier die rooster vir {department} opstel", "Vumela umholi enze uhlelo lwe-{department}", "Vumela inkokeli yenze uludwe lwe-{department}"],   // zu, xh: needs a fluent speaker
    ["A department can be deleted once it has no positions.", "’n Departement kan geskrap word sodra dit geen posisies het nie.", "Umnyango ungasuswa uma ungasenazo izikhundla.", "Isebe lingacinywa xa lingenazikhundla."],   // zu, xh: needs a fluent speaker
    ["Rostered by the office", "Die kantoor stel die rooster op", "Uhlelo lwenziwa yihhovisi", "Uludwe lwenziwa yiofisi"],   // zu, xh: needs a fluent speaker
    ["Rostered by {names}", "{names} stel die rooster op", "Uhlelo lwenziwa ngu-{names}", "Uludwe lwenziwa ngu-{names}"],   // zu, xh: needs a fluent speaker
    ["{services} {how}", "{services} {how}", "{services} {how}", "{services} {how}"],   // zu, xh: needs a fluent speaker
    ["On a break until {date}", "Met ruskans tot {date}", "Usekhefini kuze kube yi-{date}", "Usekhefini de kube ngu-{date}"],   // zu, xh: needs a fluent speaker
    ["On a break", "Met ruskans", "Usekhefini", "Usekhefini"],   // zu, xh: needs a fluent speaker
    ["{service}: {what}", "{service}: {what}", "{service}: {what}", "{service}: {what}"],   // zu, xh: needs a fluent speaker
    ["No departments yet.", "Nog geen departemente nie.", "Ayikabikho iminyango.", "Akukabikho masebe."],   // zu, xh: needs a fluent speaker
    ["Use the starter departments", "Gebruik die beginnerdepartemente", "Sebenzisa iminyango yokuqala", "Sebenzisa amasebe okuqalisa"],   // zu, xh: needs a fluent speaker
    ["Add the first department", "Voeg die eerste departement by", "Engeza umnyango wokuqala", "Yongeza isebe lokuqala"],   // zu, xh: needs a fluent speaker
    ["Department settings: {team}", "Departement-instellings: {team}", "Izilungiselelo zomnyango: {team}", "Iisetingi zesebe: {team}"],   // zu, xh: needs a fluent speaker
    ["Position settings: {position}", "Posisie-instellings: {position}", "Izilungiselelo zesikhundla: {position}", "Iisetingi zesikhundla: {position}"],   // zu, xh: needs a fluent speaker
    ["Still learning", "Leer nog", "Usafunda", "Usafunda"],   // zu, xh: needs a fluent speaker
    ["Add the first position", "Voeg die eerste posisie by", "Engeza isikhundla sokuqala", "Yongeza isikhundla sokuqala"],   // zu, xh: needs a fluent speaker
    ["They need to be able to sign in to Church & Trellis.", "Hulle moet by Church & Trellis kan aanmeld.", "Kumelwe bakwazi ukungena ku-Church & Trellis.", "Kufuneka bakwazi ukungena ku-Church & Trellis."],   // zu, xh: needs a fluent speaker
    ["Let {name} roster {department}?", "Laat {name} die rooster vir {department} opstel?", "Uvumele u-{name} enze uhlelo lwe-{department}?", "Uvumele u-{name} enze uludwe lwe-{department}?"],   // zu, xh: needs a fluent speaker
    ["{name} will make this department’s roster and will see other departments’ drafts (names and dates only). The church office still publishes.", "{name} sal hierdie departement se rooster opstel en sal ander departemente se konsepte sien (net name en datums). Die kerkkantoor publiseer steeds.", "U-{name} uzokwenza uhlelo lwalo mnyango futhi uzobona okusalungiswa kweminye iminyango (amagama nezinsuku kuphela). Ihhovisi lebandla yilo elisashicilelayo.", "U-{name} uza kwenza uludwe lweli sebe kwaye uza kubona iinguqulelo zokuqala zamanye amasebe (amagama nemihla kuphela). Iofisi yecawa yiyo esapapashayo."],   // zu, xh: needs a fluent speaker
    ["Let {name} roster", "Laat {name} dit opstel", "Vumela u-{name} enze uhlelo", "Vumela u-{name} enze uludwe"],   // zu, xh: needs a fluent speaker
    ["every week", "elke week", "masonto onke", "qho ngeveki"],   // zu, xh: needs a fluent speaker
    ["every 2 weeks", "elke 2 weke", "njalo emasontweni ama-2", "qho emva kweeveki ezi-2"],   // zu, xh: needs a fluent speaker
    ["once a month", "een keer ’n maand", "kanye ngenyanga", "kanye ngenyanga"],   // zu, xh: needs a fluent speaker
    ["once a quarter", "een keer per kwartaal", "kanye ngekota", "kanye ngekota"],   // zu, xh: needs a fluent speaker
    ["emergency only", "slegs in nood", "ezimweni eziphuthumayo kuphela", "kwiimeko ezingxamisekileyo kuphela"],   // zu, xh: needs a fluent speaker
    ["a break for now", "eers ’n ruskans", "ikhefu okwamanje", "ikhefu okwangoku"],   // zu, xh: needs a fluent speaker
    ["there too, at whichever service suits", "ook daar, by watter diens ook al pas", "nalapho, kunoma iyiphi inkonzo efanelekayo", "nalapho, kuyo nayiphi na inkonzo efanelekileyo"],   // zu, xh: needs a fluent speaker
    ["{position} · {service}: {what}", "{position} · {service}: {what}", "{position} · {service}: {what}", "{position} · {service}: {what}"],   // zu, xh: needs a fluent speaker
    ["on a break", "met ruskans", "usekhefini", "usekhefini"],   // zu, xh: needs a fluent speaker
    ["{name} can now make the {department} roster", "{name} kan nou die rooster vir {department} opstel", "U-{name} manje angenza uhlelo lwe-{department}", "U-{name} ngoku angenza uludwe lwe-{department}"],   // zu, xh: needs a fluent speaker
    ["Group people into a team", "Groepeer mense in ’n span", "Hlanganisa abantu babe yiqembu", "Dibanisa abantu babe liqela"],   // zu, xh: needs a fluent speaker
    ["Getting started with rosters", "Begin met roosters", "Ukuqala ngezinhlelo zokusebenza", "Ukuqalisa ngoludwe lomsebenzi"],   // zu, xh: needs a fluent speaker
    ["{n} of 7 done", "{n} van 7 klaar", "{n} kwezingu-7 kwenziwe", "{n} kwezi-7 zenziwe"],   // zu, xh: needs a fluent speaker
    ["Next step", "Volgende stap", "Isinyathelo esilandelayo", "Inyathelo elilandelayo"],   // zu, xh: needs a fluent speaker
    ["See all steps", "Sien al die stappe", "Bona zonke izinyathelo", "Bona onke amanyathelo"],   // zu, xh: needs a fluent speaker
    ["Hide this card", "Versteek hierdie kaart", "Fihla leli khadi", "Fihla eli khadi"],   // zu, xh: needs a fluent speaker
    ["Optional", "Opsioneel", "Uma uthanda", "Ukuba uyathanda"],   // zu, xh: needs a fluent speaker
    ["Who rosters", "Wie die rooster maak", "Obani abenza uhlelo", "Ngubani owenza uludwe"],   // zu, xh: needs a fluent speaker
    ["Fill the roster", "Vul die rooster", "Gcwalisa uhlelo lokusebenza", "Zalisa uludwe lomsebenzi"],   // zu, xh: needs a fluent speaker
    ["A roster needs dates: add the services that are coming.", "’n Rooster het datums nodig: voeg die komende dienste by.", "Uhlelo lokusebenza ludinga izinsuku: faka izinkonzo ezizayo.", "Uludwe lomsebenzi ludinga imihla: faka iinkonzo ezizayo."],   // zu, xh: needs a fluent speaker
    ["These are the jobs on the roster, such as welcoming or sound.", "Dit is die take op die rooster, soos verwelkoming of klank.", "Lezi yizibopho ezisohlelweni, njengokwamukela noma umsindo.", "Le yimisebenzi ekuludwe, njengokwamkela okanye isandi."],   // zu, xh: needs a fluent speaker
    ["Only people in a position can be put on the roster.", "Net mense in ’n posisie kan op die rooster geplaas word.", "Abantu abasesikhundleni kuphela abangafakwa ohlelweni.", "Ngabantu abakwisikhundla kuphela abanokufakwa kuludwe."],   // zu, xh: needs a fluent speaker
    ["The office makes every roster unless you choose a leader.", "Die kantoor maak elke rooster, tensy jy ’n leier kies.", "Ihhovisi lenza zonke izinhlelo, ngaphandle uma ukhetha umholi.", "I-ofisi yenza lonke uludwe, ngaphandle kokuba ukhetha inkokeli."],   // zu, xh: needs a fluent speaker
    ["Ask before you fill the roster, so nobody is put on a day they are away.", "Vra voordat jy die rooster vul, sodat niemand op ’n dag geplaas word wanneer hulle weg is nie.", "Buza ngaphambi kokugcwalisa uhlelo, ukuze kungabikho ofakwa ngosuku angekho ngalo.", "Buza phambi kokuzalisa uludwe, ukuze kungabikho mntu ofakwa ngomhla angekhoyo ngawo."],   // zu, xh: needs a fluent speaker
    ["Start a draft and put names on it. Volunteers don’t see a draft.", "Begin ’n konsep en sit name daarop. Vrywilligers sien nie ’n konsep nie.", "Qala uhlaka bese ufaka amagama. Amavolontiya alubone uhlaka.", "Qala uyilo uze ufake amagama. Amavolontiya akaluboni uyilo."],   // zu, xh: needs a fluent speaker
    ["Volunteers are told only when it is published.", "Vrywilligers hoor eers daarvan wanneer dit gepubliseer is.", "Amavolontiya atshelwa kuphela uma selushicilelwe.", "Amavolontiya axelelwa kuphela xa lupapashiwe."],   // zu, xh: needs a fluent speaker
    ["Hidden. You can bring it back from Help.", "Versteek. Jy kan dit van Hulp af terugbring.", "Lifihliwe. Ungalibuyisa ku-Usizo.", "Lifihliwe. Ungalibuyisa kuNcedo."],   // zu, xh: needs a fluent speaker
    ["You hid the Getting started with rosters card.", "Jy het die kaart “Begin met roosters” versteek.", "Ulifihlile ikhadi elithi Ukuqala ngezinhlelo zokusebenza.", "Ulifihlile ikhadi elithi Ukuqalisa ngoludwe lomsebenzi."],   // zu, xh: needs a fluent speaker
    ["Show it on Home again", "Wys dit weer op Tuis", "Libonise futhi Ekhaya", "Libonise kwakhona eKhaya"],   // zu, xh: needs a fluent speaker
    /* ---------- the summary above the roster, and a leader’s page (step 8a) ---------- */
    ["Draft – nobody else can see it yet.", "Konsep – niemand anders kan dit nog sien nie.", "Okungaqediwe – akekho omunye okubonayo okwamanje.", "Okungagqitywanga – akukho mntu wumbi ukubonayo okwangoku."],   // zu, xh: needs a fluent speaker
    ["Ready – nobody is told until you publish.", "Gereed – niemand word gesê voordat jy publiseer nie.", "Kulungile – akekho otshelwayo kuze kube ushicilela.", "Kulungile – akukho mntu uxelelwayo de upapashe."],   // zu, xh: needs a fluent speaker
    ["Published – volunteers see names as soon as you add them.", "Gepubliseer – vrywilligers sien name sodra jy hulle byvoeg.", "Kushicilelwe – amavolontiya abona amagama ngokushesha uma uwengeza.", "Kupapashwe – amavolontiya abona amagama kwakamsinya nje ukuba uwongeze."],   // zu, xh: needs a fluent speaker
    ["The dates below are already published.", "Die datums hieronder is reeds gepubliseer.", "Izinsuku ezingezansi sezivele zishicilelwe.", "Imihla engezantsi sele ipapashiwe."],   // zu, xh: needs a fluent speaker
    // Fill all of {month}, or one week at a time (step 13a)
    ["Fill all of {month}", "Vul die hele {month}", "Gcwalisa yonke inyanga: {month}", "Zalisa yonke inyanga: {month}"],   // zu, xh: needs a fluent speaker
    ["Fill {months}", "Vul {months}", "Gcwalisa {months}", "Zalisa {months}"],   // zu, xh: needs a fluent speaker
    ["One week at a time", "Een week op ’n slag", "Isonto ngalinye", "Iveki nganye"],   // zu, xh: needs a fluent speaker
    ["{n} place filled in {dates}", "{n} plek gevul in {dates}", "{dates}: isikhala esingu-{n} sigcwalisiwe", "{dates}: isithuba esi-{n} sizalisiwe"],   // zu, xh: needs a fluent speaker
    ["{n} places filled in {dates}", "{n} plekke gevul in {dates}", "{dates}: izikhala ezingu-{n} zigcwalisiwe", "{dates}: izithuba ezingu-{n} zizalisiwe"],   // zu, xh: needs a fluent speaker
    ["{n} place filled, {dates}", "{n} plek gevul, {dates}", "isikhala esingu-{n} sigcwalisiwe, {dates}", "isithuba esi-{n} sizalisiwe, {dates}"],   // zu, xh: needs a fluent speaker
    ["{n} places filled, {dates}", "{n} plekke gevul, {dates}", "izikhala ezingu-{n} zigcwalisiwe, {dates}", "izithuba ezingu-{n} zizalisiwe, {dates}"],   // zu, xh: needs a fluent speaker
    ["the week of {date}", "die week van {date}", "Isonto lika-{date}", "Iveki ka-{date}"],   // zu, xh: needs a fluent speaker
    ["Next: {week}", "Volgende: {week}", "Okulandelayo: {week}", "Okulandelayo: {week}"],   // zu, xh: needs a fluent speaker
    ["Fill this week", "Vul hierdie week", "Gcwalisa leli sonto", "Zalisa le veki"],   // zu, xh: needs a fluent speaker
    ["Go on to the next week", "Gaan na die volgende week", "Dlulela esontweni elilandelayo", "Dlulela kwiveki elandelayo"],   // zu, xh: needs a fluent speaker
    ["Every place in {months} is filled.", "Elke plek in {months} is gevul.", "{months}: zonke izikhala zigcwalisiwe.", "{months}: zonke izithuba zizalisiwe."],   // zu, xh: needs a fluent speaker
    ["That was the last week to fill in {months}.", "Dit was die laaste week om te vul in {months}.", "Lelo bekuyisonto lokugcina okufanele ligcwaliswe: {months}.", "Leyo ibiyiveki yokugqibela ekufuneka izalisiwe: {months}."],   // zu, xh: needs a fluent speaker
    ["This roster is already published. Volunteers will see the change at once.", "Hierdie rooster is reeds gepubliseer. Vrywilligers sal die verandering dadelik sien.", "Lolu hlelo seluvele lushicilelwe. Abazinikele bazolubona ushintsho ngaso leso sikhathi.", "Olu ludwe sele lupapashiwe. Amavolontiya aza kulubona utshintsho kwangoko."],   // zu, xh: needs a fluent speaker
    ["Suggests people for the next week that still has empty places. You check them before they are saved.", "Stel mense voor vir die volgende week wat nog oop plekke het. Jy kyk eers daarna voor dit gestoor word.", "Iphakamisa abantu besonto elilandelayo elisenezikhala. Uyabahlola ngaphambi kokuba bagcinwe.", "Icebisa abantu beveki elandelayo esenezithuba. Uyabajonga phambi kokuba bagcinwe."],   // zu, xh: needs a fluent speaker
    ["Show {month}", "Wys {month}", "Bonisa i-{month}", "Bonisa i-{month}"],   // zu, xh: needs a fluent speaker
    ["The roster for {months} opens by itself on {date}.", "Die rooster vir {months} gaan vanself oop op {date}.", "Uhlelo lwe-{months} luzivulekela ngokwalo ngomhla ka-{date}.", "Uludwe lwe-{months} luzivulekela ngokwalo ngomhla we-{date}."],   // zu, xh: needs a fluent speaker
    ["{n} position has nobody yet", "{n} posisie het nog niemand nie", "Isikhundla esingu-{n} asinamuntu okwamanje", "Isikhundla esi-{n} asinamntu okwangoku"],   // zu, xh: needs a fluent speaker
    ["{n} positions have nobody yet", "{n} posisies het nog niemand nie", "Izikhundla ezingu-{n} azinamuntu okwamanje", "Izikhundla ezi-{n} azinamntu okwangoku"],   // zu, xh: needs a fluent speaker
    ["{n} person hasn’t given days away", "{n} persoon het nog nie dae weg gegee nie", "Umuntu o-{n} akakazinikezi izinsuku angeke abe khona", "Umntu o-{n} akakazinikeli iintsuku angayi kubakho"],   // zu, xh: needs a fluent speaker
    ["{n} people haven’t given days away", "{n} mense het nog nie dae weg gegee nie", "Abantu abangu-{n} abakazinikezi izinsuku abangeke babe khona", "Abantu aba-{n} abakazinikeli iintsuku abangayi kubakho"],   // zu, xh: needs a fluent speaker
    ["{n} department still in draft", "{n} departement nog in konsep", "Umnyango ongu-{n} usengakaqedi", "Isebe eli-{n} alikagqibi"],   // zu, xh: needs a fluent speaker
    ["{n} departments still in draft", "{n} departemente nog in konsep", "Iminyango engu-{n} isengakaqedi", "Amasebe ali-{n} akakagqibi"],   // zu, xh: needs a fluent speaker
    ["Every department is ready", "Elke departement is gereed", "Yonke iminyango isilungile", "Onke amasebe alungile"],   // zu, xh: needs a fluent speaker
    ["{n} person hasn’t answered", "{n} persoon het nog nie geantwoord nie", "Umuntu o-{n} akakaphenduli", "Umntu o-{n} akakaphenduli"],   // zu, xh: needs a fluent speaker
    ["{n} people haven’t answered", "{n} mense het nog nie geantwoord nie", "Abantu abangu-{n} abakaphenduli", "Abantu aba-{n} abakaphenduli"],   // zu, xh: needs a fluent speaker
    ["{n} person may be overcommitted", "{n} persoon is dalk te veel opgeneem", "Umuntu o-{n} ungase abe nokuzibophezela okuningi", "Umntu o-{n} unokuba nokuzibophelela okuninzi"],   // zu, xh: needs a fluent speaker
    ["{n} people may be overcommitted", "{n} mense is dalk te veel opgeneem", "Abantu abangu-{n} bangase babe nokuzibophezela okuningi", "Abantu aba-{n} banokuba nokuzibophelela okuninzi"],   // zu, xh: needs a fluent speaker
    ["{department} is ready to check", "{department} is gereed om na te gaan", "I-{department} isilungele ukuhlolwa", "I-{department} ilungele ukukhangelwa"],   // zu, xh: needs a fluent speaker
    ["These changes are waiting on this device.", "Hierdie veranderinge wag op hierdie toestel.", "Lezi zinguquko zilindile kule divayisi.", "Olu tshintsho lulindile kwesi sixhobo."],   // zu, xh: needs a fluent speaker
    ["The people who can do that position and are free that day are asked one at a time.", "Die mense wat daardie posisie kan doen en daardie dag vry is, word een vir een gevra.", "Abantu abangakwazi ukwenza leso sikhundla futhi abakhululekile ngalolo suku bacelwa ngamunye ngamunye.", "Abantu abakwaziyo ukwenza eso sikhundla nabakhululekileyo ngaloo mini bacelwa ngamnye ngamnye."],   // zu, xh: needs a fluent speaker
    ["This works only when Messages is switched on.", "Dit werk net wanneer Boodskappe aangeskakel is.", "Lokhu kusebenza kuphela uma iMilayezo ivuliwe.", "Oku kusebenza kuphela xa iMiyalezo ivuliwe."],   // zu, xh: needs a fluent speaker
    ["Everyone who can do that position is asked at once, and the first to say yes takes the place.", "Almal wat daardie posisie kan doen, word gelyk gevra, en die eerste een wat ja sê, vat die plek.", "Wonke umuntu ongakwazi ukwenza leso sikhundla ucelwa kanyekanye, futhi owokuqala ovumayo uthatha leyo ndawo.", "Wonke umntu okwaziyo ukwenza eso sikhundla ucelwa ngaxeshanye, yaye owokuqala ovumayo uthatha loo ndawo."],   // zu, xh: needs a fluent speaker
    ["The person who can’t come tells their leader, and nobody else is asked.", "Die persoon wat nie kan kom nie, sê vir hul leier, en niemand anders word gevra nie.", "Umuntu ongakwazi ukuza utshela umholi wakhe, futhi akekho omunye ocelwayo.", "Umntu ongakwazi ukuza uxelela umkhokheli wakhe, yaye akukho wumbi ucelwayo."],   // zu, xh: needs a fluent speaker
    ["Marked ready", "As gereed gemerk", "Kumakwe njengokulungile", "Kuphawulwe njengokulungileyo"],   // zu, xh: needs a fluent speaker
    ["Not marked ready yet", "Nog nie as gereed gemerk nie", "Akukamakwa njengokulungile", "Akukaphawulwa njengokulungileyo"],   // zu, xh: needs a fluent speaker
    ["You mark your department ready. The church office publishes.", "Jy merk jou departement as gereed. Die kerkkantoor publiseer.", "Wena umaka umnyango wakho njengolungile. Ihhovisi lebandla liyashicilela.", "Wena uphawula isebe lakho njengelilungileyo. Iofisi yecawe iyapapasha."],   // zu, xh: needs a fluent speaker
    ["No longer matches", "Pas nie meer nie", "Akusahambisani", "Akusangqamani"],   // zu, xh: needs a fluent speaker
    /* Publishing a roster: the check, the publish window and what comes next (step 10) */
    ["Publish roster", "Publiseer rooster", "Shicilela uhlelo", "Papasha uludwe"],   // zu, xh: needs a fluent speaker
    ["Publish anyway", "Publiseer in elk geval", "Shicilela noma kunjalo", "Papasha nakunjalo"],   // zu, xh: needs a fluent speaker
    ["{n} person will be told in Messages now.", "{n} persoon word nou in Boodskappe ingelig.", "Umuntu o-{n} uzotshelwa kuMilayezo manje.", "Umntu o-{n} uza kuxelelwa kwiMiyalezo ngoku."],   // zu, xh: needs a fluent speaker
    ["{n} people will be told in Messages now.", "{n} mense word nou in Boodskappe ingelig.", "Abantu abangu-{n} bazotshelwa kuMilayezo manje.", "Abantu aba-{n} baza kuxelelwa kwiMiyalezo ngoku."],   // zu, xh: needs a fluent speaker
    ["Nobody will be told in Messages now.", "Niemand word nou in Boodskappe ingelig nie.", "Akekho ozotshelwa kuMilayezo manje.", "Akukho mntu uza kuxelelwa kwiMiyalezo ngoku."],   // zu, xh: needs a fluent speaker
    ["Messages are switched off (Settings → Apps), so nobody is told in the app.", "Boodskappe is afgeskakel (Instellings → Toepassings), so niemand word in die toepassing ingelig nie.", "IMilayezo icishiwe (Izilungiselelo → Ama-app), ngakho akekho ozaziswayo ku-app.", "IMiyalezo icimile (Iisetingi → Iiapps), ngoko akukho mntu uxelelwayo kwi-app."],   // zu, xh: needs a fluent speaker
    ["Email and SMS reminders follow before each service.", "E-pos- en SMS-herinneringe volg voor elke diens.", "Izikhumbuzo ze-imeyili neze-SMS zilandela ngaphambi kwenkonzo ngayinye.", "Izikhumbuzo ze-imeyile neze-SMS ziyalandela phambi kwenkonzo nganye."],   // zu, xh: needs a fluent speaker
    ["Email reminders follow before each service.", "E-posherinneringe volg voor elke diens.", "Izikhumbuzo ze-imeyili zilandela ngaphambi kwenkonzo ngayinye.", "Izikhumbuzo ze-imeyile ziyalandela phambi kwenkonzo nganye."],   // zu, xh: needs a fluent speaker
    ["{n} person can’t sign in yet and must be reached another way.", "{n} persoon kan nog nie aanmeld nie en moet op ’n ander manier bereik word.", "Umuntu o-{n} akakakwazi ukungena futhi kufanele athintwe ngenye indlela.", "Umntu o-{n} akakakwazi ukungena kwaye kufuneka kuqhagamshelwane naye ngenye indlela."],   // zu, xh: needs a fluent speaker
    ["{n} people can’t sign in yet and must be reached another way.", "{n} mense kan nog nie aanmeld nie en moet op ’n ander manier bereik word.", "Abantu abangu-{n} abakakwazi ukungena futhi kufanele bathintwe ngenye indlela.", "Abantu aba-{n} abakakwazi ukungena kwaye kufuneka kuqhagamshelwane nabo ngenye indlela."],   // zu, xh: needs a fluent speaker
    ["This tells {n} person about every Sunday up to {date}.", "Dit lig {n} persoon in oor elke Sondag tot {date}.", "Lokhu kwazisa umuntu o-{n} ngayo yonke iSonto kuze kube ngu-{date}.", "Oku kwazisa umntu o-{n} ngayo yonke iCawa kude kube ngu-{date}."],   // zu, xh: needs a fluent speaker
    ["This tells {n} people about every Sunday up to {date}.", "Dit lig {n} mense in oor elke Sondag tot {date}.", "Lokhu kwazisa abantu abangu-{n} ngayo yonke iSonto kuze kube ngu-{date}.", "Oku kwazisa abantu aba-{n} ngayo yonke iCawa kude kube ngu-{date}."],   // zu, xh: needs a fluent speaker
    ["Changes after publishing are sent separately.", "Veranderinge ná publisering word apart gestuur.", "Izinguquko ngemva kokushicilela zithunyelwa ngokwehlukana.", "Utshintsho emva kokupapasha luthunyelwa ngokwahlukeneyo."],   // zu, xh: needs a fluent speaker
    ["Everything looks good.", "Alles lyk goed.", "Konke kubukeka kuhle.", "Yonke into ibonakala ilungile."],   // zu, xh: needs a fluent speaker
    ["People who are away but scheduled", "Mense wat weg is maar geskeduleer is", "Abantu abangekho kodwa abahlelelwe", "Abantu abangekhoyo kodwa abacwangcisiweyo"],   // zu, xh: needs a fluent speaker
    ["People kept apart who are serving together", "Mense wat uitmekaar gehou word maar saam dien", "Abantu abahlukaniswayo abakhonza ndawonye", "Abantu abahlulwayo abakhonza kunye"],   // zu, xh: needs a fluent speaker
    ["People who may be overcommitted", "Mense wat dalk te veel opgeneem is", "Abantu abangase babe nokuzibophezela okuningi", "Abantu abanokuba nokuzibophelela okuninzi"],   // zu, xh: needs a fluent speaker
    ["Volunteers who can’t sign in yet", "Vrywilligers wat nog nie kan aanmeld nie", "Amavolontiya angakakwazi ukungena", "Amavolontiya angekakwazi ukungena"],   // zu, xh: needs a fluent speaker
    ["A message is waiting for them. That doesn’t mean they have read it.", "’n Boodskap wag vir hulle. Dit beteken nie dat hulle dit gelees het nie.", "Umlayezo ubalindile. Lokho akusho ukuthi sebewufundile.", "Umyalezo ubalindile. Oko akuthethi ukuba sebewufundile."],   // zu, xh: needs a fluent speaker
    ["{n} person couldn’t be reached in the app. Reach them by email, WhatsApp or SMS.", "{n} persoon kon nie in die toepassing bereik word nie. Bereik hulle per e-pos, WhatsApp of SMS.", "Umuntu o-{n} akakwazanga ukutholakala ku-app. Mthinte nge-imeyili, i-WhatsApp noma i-SMS.", "Umntu o-{n} akakwazanga ukufikelelwa kwi-app. Qhagamshelana naye nge-imeyile, i-WhatsApp okanye i-SMS."],   // zu, xh: needs a fluent speaker
    ["{n} people couldn’t be reached in the app. Reach them by email, WhatsApp or SMS.", "{n} mense kon nie in die toepassing bereik word nie. Bereik hulle per e-pos, WhatsApp of SMS.", "Abantu abangu-{n} abakwazanga ukutholakala ku-app. Bathinte nge-imeyili, i-WhatsApp noma i-SMS.", "Abantu aba-{n} abakwazanga ukufikelelwa kwi-app. Qhagamshelana nabo nge-imeyile, i-WhatsApp okanye i-SMS."],   // zu, xh: needs a fluent speaker
    ["Who are they?", "Wie is hulle?", "Obani?", "Ngoobani?"],   // zu, xh: needs a fluent speaker
    ["See who can’t make it", "Kyk wie nie kan kom nie", "Bona ukuthi obani abangeke bakwazi", "Jonga ukuba ngoobani abangenako"],   // zu, xh: needs a fluent speaker
    ["Nobody has said they can’t make it yet. When someone does, it shows on the roster as Said no.", "Niemand het nog gesê hulle kan nie kom nie. Wanneer iemand dit sê, wys dit op die rooster as Het nee gesê.", "Akekho oke wathi ngeke akwazi okwamanje. Uma othile esho, kuvela ohlelweni njengokuthi Uthe cha.", "Akukho mntu uthe akanako okwangoku. Xa umntu esitsho, kubonakala kuludwe njengokuthi Uthe hayi."],   // zu, xh: needs a fluent speaker
    ["Ask who’s away for {months}", "Vra wie weg is vir {months}", "Buza ukuthi ubani ongeke abe khona ngo-{months}", "Buza ukuba ngubani ongayi kubakho ngo-{months}"],   // zu, xh: needs a fluent speaker
    ["Days away for {months} have already been asked for.", "Dae weg vir {months} is reeds gevra.", "Izinsuku zokungabi khona zango-{months} sezicelwe kakade.", "Iintsuku zokungabikho zango-{months} sele ziceliwe."],   // zu, xh: needs a fluent speaker
    ["Start the next roster", "Begin die volgende rooster", "Qala uhlelo olulandelayo", "Qalisa uludwe olulandelayo"],   // zu, xh: needs a fluent speaker
    ["Open the roster for {months}", "Maak die rooster vir {months} oop", "Vula uhlelo lwango-{months}", "Vula uludwe lwango-{months}"],   // zu, xh: needs a fluent speaker,
    ["Make a roster", "Maak ’n rooster", "Yenza uhlelo lokusebenza", "Yenza uludwe lomsebenzi"],   // zu, xh: needs a fluent speaker
    ["The seven steps from an empty church to a published roster.", "Die sewe stappe van ’n leë kerk tot ’n gepubliseerde rooster.", "Izinyathelo eziyisikhombisa kusukela ebandleni elingenalutho kuya ohlelweni olushicilelwe.", "Amanyathelo asixhenxe ukusuka kwicawe engenanto ukuya kuludwe olupapashiweyo."],   // zu, xh: needs a fluent speaker
    ["The church office", "Die kerkkantoor", "Ihhovisi lebandla", "Iofisi yecawe"],   // zu, xh: needs a fluent speaker
    ["{name} has asked {department}", "{name} het {department} gevra", "U-{name} ubuze i-{department}", "U-{name} ubuze i-{department}"],   // zu, xh: needs a fluent speaker
    ["{name} has asked about days away", "{name} het oor dae weg gevra", "U-{name} ubuze ngezinsuku zokungabi khona", "U-{name} ubuze ngeentsuku zokungabikho"],   // zu, xh: needs a fluent speaker
    ["One department", "Een departement", "Umnyango owodwa", "Isebe elinye"],   // zu, xh: needs a fluent speaker
    ["Who will be asked", "Wie gevra sal word", "Obani abazobuzwa", "Ngoobani abaza kubuzwa"],   // zu, xh: needs a fluent speaker
    ["{n} volunteer serving in {departments}", "{n} vrywilliger wat in {departments} dien", "Ivolontiya eli-{n} elikhonza ku-{departments}", "Ivolontiya eli-{n} elikhonza kwi-{departments}"],   // zu, xh: needs a fluent speaker
    ["{n} volunteers serving in {departments}", "{n} vrywilligers wat in {departments} dien", "Amavolontiya angu-{n} akhonza ku-{departments}", "Amavolontiya angama-{n} akhonza kwi-{departments}"],   // zu, xh: needs a fluent speaker
    ["Nobody serving there can sign in to Church & Trellis yet.", "Niemand wat daar dien, kan nog by Church & Trellis aanmeld nie.", "Akekho okhonza lapho ongakwazi ukungena ku-Church & Trellis okwamanje.", "Akukho mntu ukhonza apho unokungena kwi-Church & Trellis okwangoku."],   // zu, xh: needs a fluent speaker
    ["How it arrives", "Hoe dit aankom", "Ufika kanjani", "Ufika njani"],   // zu, xh: needs a fluent speaker
    ["A message in Messages in Church & Trellis. They add days away under Me → Serving, or tap “I’m free”.", "’n Boodskap in Boodskappe in Church & Trellis. Hulle voeg dae weg by onder Ek → Dien, of tik op “Ek is vry”.", "Umlayezo kuMilayezo ku-Church & Trellis. Bafaka izinsuku zokungabi khona ku-Mina → Ukukhonza, noma bathephe “Ngikhululekile”.", "Umyalezo kwiMiyalezo kwi-Church & Trellis. Bongeza iintsuku zokungabikho phantsi ko-Mna → Ukukhonza, okanye bacofe “Ndikhululekile”."],   // zu, xh: needs a fluent speaker
    ["Reply by", "Antwoord teen", "Phendula ngo", "Phendula ngo"],   // zu, xh: needs a fluent speaker
    ["Has a leader already asked?", "Het ’n leier reeds gevra?", "Ingabe umholi usebuzile?", "Ingaba inkokeli sele ibuzile?"],   // zu, xh: needs a fluent speaker
    ["No.", "Nee.", "Cha.", "Hayi."],   // zu, xh: needs a fluent speaker
    ["The church office has already asked about these dates.", "Die kerkkantoor het reeds oor hierdie datums gevra.", "Ihhovisi lebandla selibuzile ngalezi zinsuku.", "Iofisi yecawe sele ibuzile ngale mihla."],   // zu, xh: needs a fluent speaker
    ["Choose a department.", "Kies ’n departement.", "Khetha umnyango.", "Khetha isebe."],   // zu, xh: needs a fluent speaker
    ["No service dates yet.", "Nog geen diensdatums nie.", "Azikho izinsuku zezinkonzo okwamanje.", "Akukho mihla yeenkonzo okwangoku."],   // zu, xh: needs a fluent speaker
    ["Each service has a name, a day, a time and a venue.", "Elke diens het ’n naam, ’n dag, ’n tyd en ’n plek.", "Inkonzo ngayinye inegama, usuku, isikhathi nendawo.", "Inkonzo nganye inegama, usuku, ixesha nendawo."],   // zu, xh: needs a fluent speaker
    ["{n} service coming", "{n} diens kom", "Inkonzo eyi-{n} iyeza", "Inkonzo eyi-{n} iyeza"],   // zu, xh: needs a fluent speaker
    ["{n} services coming", "{n} dienste kom", "Izinkonzo ezingu-{n} ziyeza", "Iinkonzo ezi-{n} ziyeza"],   // zu, xh: needs a fluent speaker
    ["To change how people join, tap a position, then <b>How people join</b>. Until you change it, they ask first.", "Om te verander hoe mense aansluit, tik op ’n posisie, dan <b>Hoe mense aansluit</b>. Tot jy dit verander, vra hulle eers.", "Ukuze ushintshe indlela abantu abajoyina ngayo, thepha isikhundla, bese uthepha <b>Indlela abantu abajoyina ngayo</b>. Kuze kube uyayishintsha, bacela kuqala.", "Ukuze utshintshe indlela abantu abajoyina ngayo, cofa isikhundla, uze ucofe <b>Indlela abantu abajoyina ngayo</b>. Ude uyitshintshe, bacela kuqala."],   // zu, xh: needs a fluent speaker
    ["Add departments and positions first.", "Voeg eers departemente en posisies by.", "Engeza iminyango nezikhundla kuqala.", "Yongeza amasebe nezikhundla kuqala."],   // zu, xh: needs a fluent speaker
    ["Can’t sign in yet", "Kan nog nie aanmeld nie", "Akakwazi ukungena okwamanje", "Akakabi nako ukungena"],   // zu, xh: needs a fluent speaker
    ["Signed off", "Afgeteken", "Uqinisekisiwe", "Uqinisekisiwe"],   // zu, xh: needs a fluent speaker
    ["Someone still learning never fills a place: they go as an extra, beside someone who is signed off.", "Iemand wat nog leer, vul nooit ’n plek nie: hulle gaan as ’n ekstra, saam met iemand wat afgeteken is.", "Osafunda akalokothi agcwalise indawo: uba ngowengeziwe, eceleni kothile oqinisekisiwe.", "Osafundayo akaze azalise indawo: uba ngowongezelelweyo, ecaleni kothile oqinisekisiweyo."],   // zu, xh: needs a fluent speaker
    ["While draft rosters are off, the church office makes every roster.", "Terwyl konsepte afgeskakel is, maak die kerkkantoor elke rooster.", "Ngenkathi okusalungiswayo kuvaliwe, ihhovisi lebandla lenza zonke izinhlelo.", "Ngelixa uyilo luvaliwe, iofisi yecawe yenza lonke uludwe."],   // zu, xh: needs a fluent speaker
    ["Add people who can sign in to a position first.", "Voeg eers mense wat kan aanmeld by ’n posisie.", "Engeza abantu abakwazi ukungena esikhundleni kuqala.", "Yongeza abantu abakwaziyo ukungena kwisikhundla kuqala."],   // zu, xh: needs a fluent speaker
    ["Every department the office rosters", "Elke departement wat die kantoor roosteer", "Yonke iminyango ehhovisi eliyihlelayo", "Onke amasebe iofisi ewacwangcisayo"],   // zu, xh: needs a fluent speaker
    ["Skip for now", "Slaan vir eers oor", "Yeqa okwamanje", "Tsiba okwangoku"],   // zu, xh: needs a fluent speaker
    ["Every department is rostered by its leaders, who can ask their own people.", "Elke departement se leiers maak sy rooster en kan hulle eie mense vra.", "Wonke umnyango uhlelwa abaholi bawo, abangabuza abantu babo.", "Isebe ngalinye licwangciswa ziinkokeli zalo, ezinokubuza abantu bazo."],   // zu, xh: needs a fluent speaker
    ["Add your service dates first.", "Voeg eers jou diensdatums by.", "Faka izinsuku zezinkonzo zakho kuqala.", "Yongeza imihla yeenkonzo zakho kuqala."],   // zu, xh: needs a fluent speaker
    ["Draft rosters aren’t on yet, so volunteers see names as soon as you add them.", "Konsepte is nog nie aan nie, so vrywilligers sien name sodra jy hulle byvoeg.", "Okusalungiswayo akukavulwa, ngakho abazinikele babona amagama lapho nje uwafaka.", "Uyilo alukavulwa, ngoko amavolontiya abona amagama nje ukuba uwongeze."],   // zu, xh: needs a fluent speaker
    ["Draft rosters aren’t on yet. An Administrator opening Rosters switches them on; then you can start a draft here.", "Konsepte is nog nie aan nie. ’n Administrateur wat Roosters oopmaak, skakel dit aan; dan kan jy hier ’n konsep begin.", "Okusalungiswayo akukavulwa. Umqondisi ovula Izinhlelo uzakuvula; khona-ke ungaqala okusalungiswayo lapha.", "Uyilo alukavulwa. Umlawuli ovula Uludwe uyaluvula; emva koko ungaqalisa uyilo apha."],   // zu, xh: needs a fluent speaker
    ["{month} is a draft. Volunteers don’t see it.", "{month} is ’n konsep. Vrywilligers sien dit nie.", "I-{month} isalungiswa. Abazinikele abayiboni.", "I-{month} iluyilo. Amavolontiya awaluboni."],   // zu, xh: needs a fluent speaker
    ["Add names to a month that is a draft. In other months volunteers see them at once.", "Voeg name by ’n maand wat ’n konsep is. In ander maande sien vrywilligers hulle dadelik.", "Faka amagama enyangeni esalungiswa. Kwezinye izinyanga abazinikele bawabona ngokushesha.", "Yongeza amagama kwinyanga eluyilo. Kwezinye iinyanga amavolontiya awabona ngoko nangoko."],   // zu, xh: needs a fluent speaker
    ["The coming months are already published.", "Die komende maande is reeds gepubliseer.", "Izinyanga ezizayo sezishicilelwe kakade.", "Iinyanga ezizayo sele zipapashiwe."],   // zu, xh: needs a fluent speaker
    ["Start a draft first. In a month that is not a draft, volunteers see names as soon as you add them.", "Begin eers ’n konsep. In ’n maand wat nie ’n konsep is nie, sien vrywilligers name sodra jy hulle byvoeg.", "Qala ngokusalungiswayo. Enyangeni engelona uhlaka, abazinikele babona amagama lapho nje uwafaka.", "Qalisa ngoyilo. Kwinyanga engeloyilo, amavolontiya abona amagama nje ukuba uwongeze."],   // zu, xh: needs a fluent speaker
    ["While draft rosters are off, volunteers see the roster as you make it.", "Terwyl konsepte afgeskakel is, sien vrywilligers die rooster soos jy dit maak.", "Ngenkathi okusalungiswayo kuvaliwe, abazinikele babona uhlelo njengoba ulwenza.", "Ngelixa uyilo luvaliwe, amavolontiya abona uludwe njengoko ulwenza."],   // zu, xh: needs a fluent speaker
    ["Start a draft and fill it first.", "Begin eers ’n konsep en vul dit.", "Qala okusalungiswayo ukugcwalise kuqala.", "Qalisa uyilo ulugcwalise kuqala."],   // zu, xh: needs a fluent speaker
    ["You see who will be told before anything is sent.", "Jy sien wie ingelig sal word voordat iets gestuur word.", "Ubona ukuthi obani abazotshelwa ngaphambi kokuthumela noma yini.", "Ubona ukuba ngoobani abaza kuxelelwa ngaphambi kokuba kuthunyelwe nantoni."],   // zu, xh: needs a fluent speaker
    ["When the names are in, mark it ready. Then check and publish.", "Wanneer die name in is, merk dit as gereed. Gaan dan na en publiseer.", "Lapho amagama esefakiwe, maka ukuthi usulungile. Bese uhlola ushicilela.", "Xa amagama engenile, phawula njengalungileyo. Emva koko khangela uze upapashe."],   // zu, xh: needs a fluent speaker
    ["Administrator: everything.", "Administrateur: alles.", "Umqondisi: konke.", "Umlawuli: yonke into."],   // zu, xh: needs a fluent speaker
    ["Roster coordinator: makes and publishes rosters.", "Roosterkoördineerder: maak en publiseer roosters.", "Umxhumanisi wezinhlelo: wenza futhi ashicilele izinhlelo.", "Umlungelelanisi woludwe: wenza aze apapashe uludwe."],   // zu, xh: needs a fluent speaker
    ["Pastor: the same as a roster coordinator while <b>Manage rosters, teams and services</b> is ticked for Pastors; never sees why someone can’t make it.", "Pastoor: dieselfde as ’n roosterkoördineerder solank <b>Bestuur roosters, spanne en dienste</b> vir pastore gemerk is; sien nooit waarom iemand nie kan kom nie.", "Umfundisi: njengomxhumanisi wezinhlelo uma nje <b>Phatha uhlu lomsebenzi, amaqembu nezinkonzo</b> kuphawuliwe kwabafundisi; akaboni nanini ukuthi kungani othile engeke akwazi.", "Umfundisi: njengomlungelelanisi woludwe logama <b>Lawula uluhlu lomsebenzi, amaqela neenkonzo</b> iphawuliwe kubafundisi; akaboni nanini ukuba kutheni umntu engenako."],   // zu, xh: needs a fluent speaker
    ["Department leader: makes their own department’s roster as a draft and marks it ready; the church office publishes.", "Departementleier: maak hul eie departement se rooster as ’n konsep en merk dit as gereed; die kerkkantoor publiseer.", "Umholi womnyango: wenza uhlelo lomnyango wakhe njengokusalungiswayo aluphawule njengolulungile; ihhovisi lebandla liyashicilela.", "Inkokeli yesebe: yenza uludwe lwesebe layo njengoyilo ize iluphawule njengolulungileyo; iofisi yecawe iyapapasha."],   // zu, xh: needs a fluent speaker
    ["Volunteer: joins, answers and gives days away.", "Vrywilliger: sluit aan, antwoord en gee dae weg.", "Ivolontiya: liyajoyina, liyaphendula futhi linikeza izinsuku zokungabi khona.", "Ivolontiya: liyajoyina, liphendule kwaye linike iintsuku zokungabikho."],   // zu, xh: needs a fluent speaker
    ["From an empty church to a published roster. Come back whenever you like: the ticks show where you are.", "Van ’n leë kerk tot ’n gepubliseerde rooster. Kom terug wanneer jy wil: die regmerkies wys waar jy is.", "Kusukela ebandleni elingenalutho kuya ohlelweni olushicilelwe. Buya noma nini: amaphawu abonisa lapho ufike khona.", "Ukusuka kwicawe engenanto ukuya kuludwe olupapashiweyo. Buya nanini: iimpawu zibonisa apho ufikelele khona."],   // zu, xh: needs a fluent speaker
    ["A roster needs service dates and positions first. Make a roster shows what to do, one step at a time.", "’n Rooster het eers diensdatums en posisies nodig. Maak ’n rooster wys wat om te doen, een stap op ’n slag.", "Uhlelo ludinga izinsuku zezinkonzo nezikhundla kuqala. Yenza uhlelo lokusebenza ikubonisa okufanele ukwenze, isinyathelo ngesinyathelo.", "Uludwe lufuna imihla yeenkonzo nezikhundla kuqala. Yenza uludwe lomsebenzi ikubonisa omawukwenze, inyathelo ngalinye."],   // zu, xh: needs a fluent speaker
    ["Let the church office roster {department}?", "Laat die kerkkantoor {department} rooster?", "Vumela ihhovisi lebandla lenze uhlelo lwe-{department}?", "Vumela iofisi yecawe yenze uludwe lwe-{department}?"],   // zu, xh: needs a fluent speaker
    ["The church office will make {department}’s roster.", "Die kerkkantoor sal {department} se rooster opstel.", "Ihhovisi lebandla lizokwenza uhlelo lwe-{department}.", "Iofisi yecawe iza kwenza uludwe lwe-{department}."],   // zu, xh: needs a fluent speaker
    ["{names} can no longer change it. Nobody is removed as a leader.", "{names} kan dit nie meer verander nie. Niemand word as leier verwyder nie.", "U-{names} ngeke esakwazi ukulushintsha. Akekho osuswayo ebuholini.", "U-{names} akasayi kukwazi ukulutshintsha. Akukho mntu ususwayo ebunkokelini."],   // zu, xh: needs a fluent speaker
    ["Drafts already made stay. Nobody is sent a message.", "Konsepte wat reeds gemaak is, bly. Niemand kry ’n boodskap nie.", "Okusalungiswayo osekwenziwe kuyahlala. Akekho othunyelelwa umlayezo.", "Uyilo olusele lwenziwe luyahlala. Akukho mntu uthunyelelwa umyalezo."],   // zu, xh: needs a fluent speaker
    ["Let the office roster", "Laat die kantoor rooster", "Vumela ihhovisi lenze uhlelo", "Vumela iofisi yenze uludwe"],   // zu, xh: needs a fluent speaker
    ["Let department leaders roster {department}?", "Laat departementsleiers {department} rooster?", "Vumela abaholi bomnyango benze uhlelo lwe-{department}?", "Vumela abakhokheli besebe benze uludwe lwe-{department}?"],   // zu, xh: needs a fluent speaker
    ["{names} will make {department}’s roster. The church office still publishes, and can still change it.", "{names} sal {department} se rooster opstel. Die kerkkantoor publiseer steeds en kan dit steeds verander.", "U-{names} uzokwenza uhlelo lwe-{department}. Ihhovisi lebandla yilo elisashicilelayo, futhi lisengalushintsha.", "U-{names} uza kwenza uludwe lwe-{department}. Iofisi yecawe yiyo esapapashayo, kwaye isenokulutshintsha."],   // zu, xh: needs a fluent speaker
    ["No leader is chosen yet, so the church office still makes this roster until one is.", "Geen leier is nog gekies nie, so die kerkkantoor stel hierdie rooster steeds op totdat een gekies is.", "Akakakhethwa umholi, ngakho ihhovisi lebandla lisalwenza lolu hlelo kuze kukhethwe.", "Akukho nkokeli ikhethiweyo okwangoku, ngoko iofisi yecawe isalwenza olu ludwe de ikhethwe."],   // zu, xh: needs a fluent speaker
    ["Let leaders roster", "Laat leiers rooster", "Vumela abaholi benze uhlelo", "Vumela iinkokeli zenze uludwe"],   // zu, xh: needs a fluent speaker
    ["Choose Department leaders", "Kies Departementsleiers", "Khetha Abaholi bomnyango", "Khetha Abakhokheli besebe"],   // zu, xh: needs a fluent speaker
    ["Remove {name} as a leader of {department}?", "Verwyder {name} as leier van {department}?", "Susa u-{name} ebuholini be-{department}?", "Susa u-{name} ebunkokelini be-{department}?"],   // zu, xh: needs a fluent speaker
    ["They lose this department’s roster and other departments’ drafts at once.", "Hulle verloor dadelik hierdie departement se rooster en ander departemente se konsepte.", "Balahlekelwa ngokushesha uhlelo lwalo mnyango nokusalungiswayo kweminye iminyango.", "Baphulukana ngoko nangoko noludwe lweli sebe noyilo lwamanye amasebe."],   // zu, xh: needs a fluent speaker
    ["They can no longer make this department’s roster.", "Hulle kan nie meer hierdie departement se rooster opstel nie.", "Ngeke besakwazi ukwenza uhlelo lwalo mnyango.", "Abasayi kukwazi ukwenza uludwe lweli sebe."],   // zu, xh: needs a fluent speaker
    ["They still lead {departments}, so they can still see drafts.", "Hulle lei steeds {departments}, so hulle kan steeds konsepte sien.", "Basahola u-{departments}, ngakho basengakwazi ukubona okusalungiswayo.", "Basakhokela i-{departments}, ngoko basenokulubona uyilo."],   // zu, xh: needs a fluent speaker
    ["Their other access stays, so they can still see drafts.", "Hulle ander toegang bly, so hulle kan steeds konsepte sien.", "Ukunye ukufinyelela kwabo kuyahlala, ngakho basengakwazi ukubona okusalungiswayo.", "Olunye ufikelelo lwabo luyahlala, ngoko basenokulubona uyilo."],   // zu, xh: needs a fluent speaker
    ["The church office already makes this roster. They stop seeing drafts at once.", "Die kerkkantoor stel reeds hierdie rooster op. Hulle sien dadelik nie meer konsepte nie.", "Ihhovisi lebandla selivele lenza lolu hlelo. Bayeka ngokushesha ukubona okusalungiswayo.", "Iofisi yecawe sele isenza olu ludwe. Bayayeka ngoko nangoko ukubona uyilo."],   // zu, xh: needs a fluent speaker
    ["The church office already makes this roster.", "Die kerkkantoor stel reeds hierdie rooster op.", "Ihhovisi lebandla selivele lenza lolu hlelo.", "Iofisi yecawe sele isenza olu ludwe."],   // zu, xh: needs a fluent speaker
    ["They are its only leader, so the church office makes this roster until another leader is chosen.", "Hulle is sy enigste leier, so die kerkkantoor stel hierdie rooster op totdat ’n ander leier gekies is.", "Nguye kuphela umholi wawo, ngakho ihhovisi lebandla lizokwenza lolu hlelo kuze kukhethwe omunye umholi.", "Nguye yedwa inkokeli yalo, ngoko iofisi yecawe iza kwenza olu ludwe de kukhethwe enye inkokeli."],   // zu, xh: needs a fluent speaker
    ["Scheduled positions already on the roster stay. Nobody is sent a message.", "Geroosterde plekke wat reeds op die rooster is, bly. Niemand kry ’n boodskap nie.", "Izikhundla ezihleliwe esezisohlelweni ziyahlala. Akekho othunyelelwa umlayezo.", "Izikhundla ezicwangcisiweyo ezisele zikuludwe ziyahlala. Akukho mntu uthunyelelwa umyalezo."],   // zu, xh: needs a fluent speaker
    ["Remove as leader", "Verwyder as leier", "Susa ebuholini", "Susa ebunkokelini"],   // zu, xh: needs a fluent speaker
    ["Change what happens when someone in {department} can’t make it?", "Verander wat gebeur wanneer iemand in {department} nie kan kom nie?", "Shintsha okwenzekayo lapho othile ku-{department} engeke akwazi?", "Tshintsha okwenzekayo xa umntu kwi-{department} engenako?"],   // zu, xh: needs a fluent speaker
    ["This applies from the next “I can’t make it”. Asks already running carry on.", "Dit geld vanaf die volgende “Ek kan nie”. Versoeke wat reeds loop, gaan voort.", "Lokhu kusebenza kusukela ku-“Angeke ngikwazi” olandelayo. Izicelo esezivele ziqhubeka ziyaqhubeka.", "Oku kusebenza ukususela ku-“Andizukwazi” olandelayo. Izicelo esele ziqhuba ziyaqhubeka."],   // zu, xh: needs a fluent speaker
    ["Nobody is sent a message.", "Niemand kry ’n boodskap nie.", "Akekho othunyelelwa umlayezo.", "Akukho mntu uthunyelelwa umyalezo."],   // zu, xh: needs a fluent speaker
    ["Change it", "Verander dit", "Kushintshe", "Kutshintshe"],   // zu, xh: needs a fluent speaker
    ["Remove the {service} service?", "Verwyder die {service}-diens?", "Susa inkonzo ye-{service}?", "Susa inkonzo ye-{service}?"],   // zu, xh: needs a fluent speaker
    ["{n} position is switched on for it ({departments}).", "{n} posisie is daarvoor aangeskakel ({departments}).", "Isikhundla esingu-{n} sivuliwe kuyo ({departments}).", "Isikhundla esi-{n} sivulelwe yona ({departments})."],   // zu, xh: needs a fluent speaker
    ["{n} positions are switched on for it ({departments}).", "{n} posisies is daarvoor aangeskakel ({departments}).", "Izikhundla ezingu-{n} zivuliwe kuyo ({departments}).", "Izikhundla ezi-{n} zivulelwe yona ({departments})."],   // zu, xh: needs a fluent speaker
    ["No positions are switched on for it.", "Geen posisies is daarvoor aangeskakel nie.", "Azikho izikhundla ezivuliwe kuyo.", "Akukho zikhundla zivulelwe yona."],   // zu, xh: needs a fluent speaker
    ["{n} scheduled position is on its coming dates.", "{n} geroosterde plek is op sy komende datums.", "Isikhundla esihleliwe esingu-{n} sisezinsukwini zayo ezizayo.", "Isikhundla esicwangcisiweyo esi-{n} sikwimihla yayo ezayo."],   // zu, xh: needs a fluent speaker
    ["{n} scheduled positions are on its coming dates.", "{n} geroosterde plekke is op sy komende datums.", "Izikhundla ezihleliwe ezingu-{n} zisezinsukwini zayo ezizayo.", "Izikhundla ezicwangcisiweyo ezi-{n} zikwimihla yayo ezayo."],   // zu, xh: needs a fluent speaker
    ["Nobody is scheduled on a coming date of it.", "Niemand is op ’n komende datum daarvan geroosteer nie.", "Akekho ohlelelwe usuku oluzayo lwayo.", "Akukho mntu ucwangciselwe umhla ozayo wayo."],   // zu, xh: needs a fluent speaker
    ["It comes off the list of services. Positions and their volunteers stay.", "Dit word van die lys dienste afgehaal. Posisies en hul vrywilligers bly.", "Iyasuswa ohlwini lwezinkonzo. Izikhundla namavolontiya azo kuyahlala.", "Iyasuswa kuluhlu lweenkonzo. Izikhundla namavolontiya azo ziyahlala."],   // zu, xh: needs a fluent speaker
    ["Dates already under Service dates stay, with everyone scheduled on them.", "Datums wat reeds onder Diensdatums is, bly, met almal wat daarop geroosteer is.", "Izinsuku esezivele ziku-Izinsuku zezinkonzo ziyahlala, nabo bonke abahlelelwe zona.", "Imihla esele iphantsi kweMihla yeenkonzo iyahlala, kunye nawo wonke umntu ocwangciselwe yona."],   // zu, xh: needs a fluent speaker
    ["Positions that serve at every Sunday service will then show on those dates too.", "Posisies wat by elke Sondagdiens dien, sal dan ook op daardie datums wys.", "Izikhundla ezikhonza kuzo zonke izinkonzo zangeSonto zizovela nakulezo zinsuku.", "Izikhundla ezisebenza kuzo zonke iinkonzo zeCawe ziya kuvela nakuloo mihla."],   // zu, xh: needs a fluent speaker
    ["You can bring it back later under Services.", "Jy kan dit later onder Dienste terugbring.", "Ungayibuyisa kamuva ku-Izinkonzo.", "Unokuyibuyisa kamva phantsi kweeNkonzo."],   // zu, xh: needs a fluent speaker
    ["There is no Undo. To have it again, add it with the same name.", "Daar is geen Ongedaan maak nie. Om dit weer te hê, voeg dit met dieselfde naam by.", "Akukho Ukuhlehlisa. Ukuze ube nayo futhi, yengeze ngegama elifanayo.", "Akukho kuBuyisela. Ukuze ube nayo kwakhona, yongeze ngegama elinye."],   // zu, xh: needs a fluent speaker
    ["Remove service", "Verwyder diens", "Susa inkonzo", "Susa inkonzo"],   // zu, xh: needs a fluent speaker
    ["People already waiting stay waiting.", "Mense wat reeds wag, bly wag.", "Abantu abasevele belindile bayaqhubeka nokulinda.", "Abantu abasele belindile baya kuqhubeka belinda."],   // zu, xh: needs a fluent speaker
    ["{n} draft place will be cleared.", "{n} konsepplek sal uitgevee word.", "Indawo eyi-{n} yohlaka izosulwa.", "Indawo eyi-{n} yoyilo iza kucinywa."],   // zu, xh: needs a fluent speaker
    ["{n} draft places will be cleared.", "{n} konsepplekke sal uitgevee word.", "Izindawo ezingu-{n} zohlaka zizosulwa.", "Iindawo ezi-{n} zoyilo ziza kucinywa."],   // zu, xh: needs a fluent speaker
    ["{n} published place stays until they tap “I can’t make it”.", "{n} gepubliseerde plek bly totdat hulle “Ek kan nie” tik.", "Indawo eshicilelwe eyi-{n} iyahlala baze bathinte “Angeke ngikwazi”.", "Indawo epapashiweyo eyi-{n} iyahlala de bacofe “Andizukwazi”."],   // zu, xh: needs a fluent speaker
    ["{n} published places stay until they tap “I can’t make it”.", "{n} gepubliseerde plekke bly totdat hulle “Ek kan nie” tik.", "Izindawo ezishicilelwe ezingu-{n} ziyahlala baze bathinte “Angeke ngikwazi”.", "Iindawo ezipapashiweyo ezi-{n} ziyahlala de bacofe “Andizukwazi”."],   // zu, xh: needs a fluent speaker
    ["{n} other draft place stays for the church office to look at.", "{n} ander konsepplek bly vir die kerkkantoor om na te kyk.", "Enye indawo yohlaka eyi-{n} iyahlala ukuze ihhovisi lebandla liyibheke.", "Enye indawo yoyilo eyi-{n} iyahlala ukuze iofisi yecawe iyijonge."],   // zu, xh: needs a fluent speaker
    ["{n} other draft places stay for the church office to look at.", "{n} ander konsepplekke bly vir die kerkkantoor om na te kyk.", "Ezinye izindawo zohlaka ezingu-{n} ziyahlala ukuze ihhovisi lebandla lizibheke.", "Ezinye iindawo zoyilo ezi-{n} ziyahlala ukuze iofisi yecawe izijonge."],   // zu, xh: needs a fluent speaker
    ["Nobody is sent a message. The church office sees a line about it.", "Niemand kry ’n boodskap nie. Die kerkkantoor sien ’n reël daaroor.", "Akekho othunyelelwa umlayezo. Ihhovisi lebandla libona umugqa ngalokhu.", "Akukho mntu uthunyelelwa umyalezo. Iofisi yecawe ibona umgca ngako."],   // zu, xh: needs a fluent speaker
    ["They aren’t scheduled on a coming date for it. Nobody is sent a message.", "Hulle is nie op ’n komende datum daarvoor geroosteer nie. Niemand kry ’n boodskap nie.", "Abahlelelwe usuku oluzayo lwawo. Akekho othunyelelwa umlayezo.", "Abacwangciselwanga umhla ozayo waso. Akukho mntu uthunyelelwa umyalezo."],   // zu, xh: needs a fluent speaker
    // Songs (js/songs.js): the names of a song’s sections, the set list, the CCLI report, and what is wrong with an imported file
    ["Verse", "Vers", "Ivesi", "Ivesi"],   // zu, xh: needs a fluent speaker
    ["Chorus", "Koor", "Ikhorasi", "Ikhorasi"],   // zu, xh: needs a fluent speaker
    ["Bridge", "Brug", "Ibhuloho lengoma", "Ibhulorho yengoma"],   // zu, xh: needs a fluent speaker
    ["Tab", "Tabulatuur", "I-tab yesiginci", "I-tab yesiginkci"],   // zu, xh: needs a fluent speaker
    ["Verse {n}", "Vers {n}", "Ivesi {n}", "Ivesi {n}"],   // zu, xh: needs a fluent speaker
    ["Chorus {n}", "Koor {n}", "Ikhorasi {n}", "Ikhorasi {n}"],   // zu, xh: needs a fluent speaker
    ["Bridge {n}", "Brug {n}", "Ibhuloho lengoma {n}", "Ibhulorho yengoma {n}"],   // zu, xh: needs a fluent speaker
    ["Part {n}", "Deel {n}", "Ingxenye {n}", "Icandelo {n}"],   // zu, xh: needs a fluent speaker
    ["CCLI number", "CCLI-nommer", "Inombolo ye-CCLI", "Inombolo ye-CCLI"],   // zu, xh: needs a fluent speaker
    ["Musical key", "Toonsoort", "Ukhiye womculo", "Isitshixo somculo"],   // zu, xh: needs a fluent speaker
    ["Tempo", "Tempo", "Isivinini", "Isantya"],   // zu, xh: needs a fluent speaker
    ["Time signature", "Tydmaat", "Isigqi", "Isingqi"],   // zu, xh: needs a fluent speaker
    ["Sections", "Afdelings", "Izigaba", "Amacandelo"],   // zu, xh: needs a fluent speaker
    ["{n} bpm", "{n} slae per minuut", "{n} ngomzuzu", "{n} ngomzuzu"],   // zu, xh: needs a fluent speaker
    ["Public domain", "Openbare domein", "Ayinalo ilungelo lobunikazi", "Ayinalungelo labunini"],   // zu, xh: needs a fluent speaker
    ["The tab was not changed: tab cannot be moved to another key.", "Die tabulatuur is nie verander nie: dit kan nie na ’n ander toonsoort geskuif word nie.", "I-tab ayishintshwanga: ayikwazi ukuyiswa kokunye ukhiye.", "I-tab ayitshintshwanga: ayinakusiwa kwesinye isitshixo."],   // zu, xh: needs a fluent speaker
    ["This song is too long: the end of it is left out.", "Hierdie lied is te lank: die einde daarvan is weggelaat.", "Le ngoma inde kakhulu: isiphetho sayo sishiywe ngaphandle.", "Le ngoma inde kakhulu: isiphelo sayo sishiyiwe."],   // zu, xh: needs a fluent speaker
    ["The first line is used as the title. It is still in the words too.", "Die eerste reël word as die titel gebruik. Dit is ook nog in die woorde.", "Umugqa wokuqala usetshenziswe njengesihloko. Usekhona nasemazwini.", "Umgca wokuqala usetyenziswe njengesihloko. Usekho nasemazwini."],   // zu, xh: needs a fluent speaker
    ["The song has no title in it, so the file’s name is used.", "Daar is geen titel in die lied nie, daarom word die lêer se naam gebruik.", "Ingoma ayinasihloko, ngakho kusetshenziswe igama lefayela.", "Ingoma ayinasihloko, ngoko kusetyenziswe igama lefayile."],   // zu, xh: needs a fluent speaker
    ["Some letters in this file could not be read. Check the words.", "Sommige letters in hierdie lêer kon nie gelees word nie. Gaan die woorde na.", "Ezinye izinhlamvu kuleli fayela azifundekanga. Hlola amazwi.", "Abanye oonobumba kule fayile abafundekanga. Khangela amazwi."],   // zu, xh: needs a fluent speaker
    ["The chords stand on lines of their own here, so they are read as words. Put each one inside the words, in square brackets, like [G].", "Die akkoorde staan hier op hul eie reëls, daarom word hulle as woorde gelees. Sit elkeen binne-in die woorde, in vierkantige hakies, soos [G].", "Amakhodi asemigqeni yawo lapha, ngakho afundwa njengamazwi. Faka ngalinye phakathi kwamazwi, kubakaki abayisikwele, njengokuthi [G].", "Iikhodi zikwimigca yazo apha, ngoko zifundwa njengamazwi. Faka nganye phakathi kwamazwi, kwizibiyeli ezisisikwere, njengo-[G]."],   // zu, xh: needs a fluent speaker
    ["The file does not say which key the song is in. It looks like {key}.", "Die lêer sê nie in watter toonsoort die lied is nie. Dit lyk soos {key}.", "Ifayela alisho ukuthi ingoma ikumuphi ukhiye. Kubukeka kungu-{key}.", "Ifayile ayitsho ukuba ingoma ikwesiphi isitshixo. Kukhangeleka ingu-{key}."],   // zu, xh: needs a fluent speaker
    // Days away that repeat, or for one service only (js/roster.js awayText, awayReason). zu, xh: every line needs a fluent speaker
    ["Away at {time}", "Weg om {time}", "Akekho ngo-{time}", "Akakho ngo-{time}"],   // zu, xh: needs a fluent speaker
    ["Not at {time}, {when}", "Nie om {time} nie, {when}", "Hhayi ngo-{time}, {when}", "Hayi ngo-{time}, {when}"],   // zu, xh: needs a fluent speaker
    ["{when}, every year", "{when}, elke jaar", "{when}, njalo ngonyaka", "{when}, rhoqo ngonyaka"],   // zu, xh: needs a fluent speaker
    ["{when}, until {date}", "{when}, tot {date}", "{when}, kuze kube {date}", "{when}, de kube {date}"],   // zu, xh: needs a fluent speaker
    ["all of {month}", "die hele {month}", "yonke inyanga ka-{month}", "inyanga yonke {month}"],   // zu, xh: needs a fluent speaker
    ["the 1st {day} of every month", "die 1ste {day} van elke maand", "{day} lokuqala enyangeni ngayinye", "{day} yokuqala kwinyanga nganye"],   // zu, xh: needs a fluent speaker
    ["the 2nd {day} of every month", "die 2de {day} van elke maand", "{day} lesi-2 enyangeni ngayinye", "{day} yesi-2 kwinyanga nganye"],   // zu, xh: needs a fluent speaker
    ["the 3rd {day} of every month", "die 3de {day} van elke maand", "{day} lesi-3 enyangeni ngayinye", "{day} yesi-3 kwinyanga nganye"],   // zu, xh: needs a fluent speaker
    ["the 4th {day} of every month", "die 4de {day} van elke maand", "{day} lesi-4 enyangeni ngayinye", "{day} yesi-4 kwinyanga nganye"],   // zu, xh: needs a fluent speaker
    ["the 5th {day} of every month that has one", "die 5de {day} van elke maand wat een het", "{day} lesi-5 enyangeni ngayinye enalo", "{day} yesi-5 kwinyanga nganye enayo"],   // zu, xh: needs a fluent speaker
    ["the last {day} of every month", "die laaste {day} van elke maand", "{day} lokugcina enyangeni ngayinye", "{day} yokugqibela kwinyanga nganye"],   // zu, xh: needs a fluent speaker
    // Days away that repeat, the screens (away-patterns-screens). zu, xh: every line needs a fluent speaker
    ["Just once", "Net een keer", "Kanye nje", "Kanye kuphela"],   // zu, xh: needs a fluent speaker
    ["Only one service", "Net een diens", "Inkonzo eyodwa kuphela", "Inkonzo enye kuphela"],   // zu, xh: needs a fluent speaker
    ["The whole day", "Die hele dag", "Usuku lonke", "Imini yonke"],   // zu, xh: needs a fluent speaker
    ["Which day", "Watter dag", "Yiluphi usuku", "Loluphi usuku"],   // zu, xh: needs a fluent speaker
    ["Tap which one: 1st to last.", "Tik watter een: 1ste tot laaste.", "Thepha ukuthi yikuphi: owoku-1 kuya kowokugcina.", "Cofa ukuba yeyiphi: eyoku-1 ukuya kweyokugqibela."],   // zu, xh: needs a fluent speaker
    ["A time away that comes every year must be shorter than a year.", "’n Tyd weg wat elke jaar kom, moet korter as ’n jaar wees.", "Isikhathi ongekho ngaso esibuya minyaka yonke kumele sibe sifushane kunonyaka.", "Ixesha ongekho ngalo elibuya minyaka le malibe lifutshane kunonyaka."],   // zu, xh: needs a fluent speaker
    ["Saved: {what}", "Gestoor: {what}", "Kulondoloziwe: {what}", "Kugciniwe: {what}"],   // zu, xh: needs a fluent speaker
    ["Still right? {what}", "Nog reg? {what}", "Kusalungile? {what}", "Kusalungile? {what}"],   // zu, xh: needs a fluent speaker
    // Serving today (Rostering step 17, js/today-ui.js)
    ["Serving today", "Dien vandag", "Abakhonza namuhla", "Abakhonza namhlanje"],   // zu, xh: needs a fluent speaker
    ["Needs someone", "Iemand is nodig", "Kudingeka umuntu", "Kufuneka umntu"],   // zu, xh: needs a fluent speaker
    ["Find someone", "Soek iemand", "Thola umuntu", "Fumana umntu"],   // zu, xh: needs a fluent speaker
    ["Find someone for {position}", "Soek iemand vir {position}", "Thola umuntu ku-{position}", "Fumana umntu ku-{position}"],   // zu, xh: needs a fluent speaker
    ["Not answered", "Nie geantwoord nie", "Akakaphenduli", "Akakaphenduli"],   // zu, xh: needs a fluent speaker
    ["Not told yet", "Nog nie laat weet nie", "Akakatshelwa", "Akakaxelelwa"],   // zu, xh: needs a fluent speaker
    ["Call", "Bel", "Shaya", "Fowunela"],   // zu, xh: needs a fluent speaker
    ["Call {name}", "Bel {name}", "Shayela u-{name}", "Fowunela u-{name}"],   // zu, xh: needs a fluent speaker
    ["Send {name} a WhatsApp", "Stuur {name} ’n WhatsApp", "Thumela u-{name} iWhatsApp", "Thumela u-{name} iWhatsApp"],   // zu, xh: needs a fluent speaker
    ["Who is on, who said no and what is empty.", "Wie dien, wie nee gesê het en wat leeg is.", "Ubani okhona, ubani owenqabile nokuthi yini engenamuntu.", "Ngubani okhoyo, ngubani owalileyo nokuba yintoni engenamntu."],   // zu, xh: needs a fluent speaker
    ["Your department with its answers; other departments as names only.", "Jou departement met sy antwoorde; ander departemente net as name.", "Umnyango wakho nezimpendulo zawo; eminye iminyango amagama kuphela.", "Isebe lakho neempendulo zalo; amanye amasebe ngamagama kuphela."],   // zu, xh: needs a fluent speaker
    ["There’s no service today.", "Daar is nie vandag ’n diens nie.", "Ayikho inkonzo namuhla.", "Akukho nkonzo namhlanje."],   // zu, xh: needs a fluent speaker
    ["The roster for this service hasn’t been published yet.", "Die rooster vir hierdie diens is nog nie gepubliseer nie.", "Uhlelo lwale nkonzo alukashicilelwa.", "Uludwe lwale nkonzo alukapapashwa."],   // zu, xh: needs a fluent speaker
    ["Nobody is on the roster for this service yet.", "Niemand is nog op die rooster vir hierdie diens nie.", "Akekho okwamanje ohlelweni lwale nkonzo.", "Akukho mntu okwangoku kuludwe lwale nkonzo."],   // zu, xh: needs a fluent speaker
    ["Someone you added hasn’t been told yet. Open the roster and use Send updates.", "Iemand wat jy bygevoeg het, is nog nie laat weet nie. Maak die rooster oop en gebruik Stuur opdaterings.", "Umuntu omfakile akakatshelwa. Vula uhlelo usebenzise inkinobho ethi Thumela izibuyekezo.", "Umntu omongezileyo akakaxelelwa. Vula uludwe usebenzise iqhosha elithi Thumela uhlaziyo."],   // zu, xh: needs a fluent speaker
    ["Serving today: {n} place needs someone", "Dien vandag: {n} plek benodig iemand", "Abakhonza namuhla: indawo engu-{n} idinga umuntu", "Abakhonza namhlanje: indawo e-{n} idinga umntu"],   // zu, xh: needs a fluent speaker
    ["Serving today: {n} places need someone", "Dien vandag: {n} plekke benodig iemand", "Abakhonza namuhla: izindawo ezingu-{n} zidinga umuntu", "Abakhonza namhlanje: iindawo ezi-{n} zidinga umntu"],   // zu, xh: needs a fluent speaker
    ["Serving today: every place is filled", "Dien vandag: elke plek is gevul", "Abakhonza namuhla: zonke izindawo zinabantu", "Abakhonza namhlanje: zonke iindawo zinabantu"],   // zu, xh: needs a fluent speaker
    ["Serving today: see who is serving", "Dien vandag: kyk wie dien", "Abakhonza namuhla: bona ukuthi ubani okhonzayo", "Abakhonza namhlanje: bona ukuba ngubani okhonzayo"],   // zu, xh: needs a fluent speaker
    ["Hide for today", "Versteek vir vandag", "Fihla namuhla", "Fihla namhlanje"],   // zu, xh: needs a fluent speaker
    ["Hidden until tomorrow.", "Versteek tot môre.", "Kufihliwe kuze kube kusasa.", "Kufihliwe kude kube ngomso."],   // zu, xh: needs a fluent speaker
    ["Send on WhatsApp", "Stuur op WhatsApp", "Thumela nge-WhatsApp", "Thumela ngeWhatsApp"],   // zu, xh: needs a fluent speaker
    ["Share", "Deel", "Yabelana", "Yabelana"],   // zu, xh: needs a fluent speaker
    ["This opens WhatsApp on your phone. Church & Trellis does not send it.", "Dit maak WhatsApp op jou foon oop. Church & Trellis stuur dit nie.", "Lokhu kuvula i-WhatsApp efonini yakho. I-Church & Trellis ayikuthumeli.", "Oku kuvula iWhatsApp kwifowuni yakho. IChurch & Trellis ayikuthumeli."],   // zu, xh: needs a fluent speaker
    ["This opens your phone’s share window. Church & Trellis does not send it.", "Dit maak jou foon se deelvenster oop. Church & Trellis stuur dit nie.", "Lokhu kuvula iwindi lokwabelana lefoni yakho. I-Church & Trellis ayikuthumeli.", "Oku kuvula ifestile yokwabelana yefowuni yakho. IChurch & Trellis ayikuthumeli."],   // zu, xh: needs a fluent speaker
    ["This copies the words for you to paste. Church & Trellis does not send it.", "Dit kopieer die woorde sodat jy dit kan plak. Church & Trellis stuur dit nie.", "Lokhu kukopisha amagama ukuze uwanamathisele. I-Church & Trellis ayikuthumeli.", "Oku kukopa amagama ukuze uwancamathisele. IChurch & Trellis ayikuthumeli."],   // zu, xh: needs a fluent speaker
    ["Copied. Paste it into WhatsApp.", "Gekopieer. Plak dit in WhatsApp.", "Kukopishiwe. Kunamathisele ku-WhatsApp.", "Kukotshiwe. Kuncamathisele kuWhatsApp."],   // zu, xh: needs a fluent speaker
    ["{church}: this is a reminder. You haven’t answered yet about serving:", "{church}: dit is ’n herinnering. Jy het nog nie oor diens geantwoord nie:", "{church}: lesi yisikhumbuzo. Awukaphenduli mayelana nokukhonza:", "{church}: esi sisikhumbuzo. Akukaphenduli malunga nokukhonza:"],   // zu, xh: needs a fluent speaker
    ["Please answer here:", "Antwoord asseblief hier:", "Sicela uphendule lapha:", "Nceda uphendule apha:"],   // zu, xh: needs a fluent speaker
]);
