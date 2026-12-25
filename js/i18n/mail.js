/* Church & Trellis – words for email to a group: two group names and the last lines of every email (js/mailout.js), and the page.
 * One line per text: [English, Afrikaans, isiZulu, isiXhosa]. Keep every {…} part as it is.
 * Sesotho is in js/lang/st.js. Test: node tests/mailout.test.js */
I18n.rows([
  ['Everyone who comes (adults)', 'Almal wat kom (volwassenes)', 'Bonke abezayo (abantu abadala)', 'Bonke abezayo (abantu abadala)'],   // zu, xh: needs a fluent speaker
  ['Everyone who serves', 'Almal wat dien', 'Bonke abakhonzayo', 'Bonke abakhonzayo'],   // zu, xh: needs a fluent speaker
  ['You get this email because you agreed to get emails from {church}.', 'Jy kry hierdie e-pos omdat jy ingestem het om e-posse van {church} te kry.',
    'Uthola le imeyili ngoba uvumile ukuthola ama-imeyili avela ku-{church}.', 'Ufumana le imeyile kuba uvumile ukufumana iiimeyile ezivela ku-{church}.'],   // zu, xh: needs a fluent speaker
  ['You get this email because you chose to get the weekly notices of {church} by email.', 'Jy kry hierdie e-pos omdat jy gekies het om die weeklikse kennisgewings van {church} per e-pos te kry.',
    'Uthola le imeyili ngoba ukhethe ukuthola izaziso zamasonto onke ze-{church} nge-imeyili.', 'Ufumana le imeyile kuba ukhethe ukufumana izaziso zeveki ze-{church} nge-imeyile.'],   // zu, xh: needs a fluent speaker
  ['Sent by {church}. Write to the church office: {email}', 'Gestuur deur {church}. Skryf aan die kerkkantoor: {email}',
    'Kuthunyelwe yi-{church}. Bhalela ihhovisi lesonto: {email}', 'Ithunyelwe yi-{church}. Bhalela iofisi yecawa: {email}'],   // zu, xh: needs a fluent speaker
  ['Sent by {church}.', 'Gestuur deur {church}.',
    'Kuthunyelwe yi-{church}.', 'Ithunyelwe yi-{church}.'],   // zu, xh: needs a fluent speaker
  ['To stop these emails, open this link and tap the button:', 'Om hierdie e-posse te stop, maak hierdie skakel oop en tik op die knoppie:',
    'Ukuze umise la ma-imeyili, vula lesi sixhumanisi bese uthepha inkinobho:', 'Ukuze umise ezi imeyile, vula eli khonkco uze ucofe iqhosha:'],   // zu, xh: needs a fluent speaker
  ['Stop these emails', 'Stop hierdie e-posse',
    'Misa la ma-imeyili', 'Misa ezi imeyile'],   // zu, xh: needs a fluent speaker
  ['It stops them for everyone who uses this email address.', 'Dit stop dit vir almal wat hierdie e-posadres gebruik.',
    'Kuwamisa kubo bonke abasebenzisa leli kheli le-imeyili.', 'Kuzimisa kubo bonke abasebenzisa le dilesi ye-imeyile.'],   // zu, xh: needs a fluent speaker
  ['If you use Church & Trellis, you can also open Me and tap Change my choices.', 'As jy Church & Trellis gebruik, kan jy ook Ek oopmaak en op Verander my keuses tik.',
    'Uma usebenzisa i-Church & Trellis, ungavula nokuthi Mina bese uthepha okuthi Shintsha ukukhetha kwami.', 'Ukuba usebenzisa i-Church & Trellis, unokuvula nokuthi Mna uze ucofe okuthi Tshintsha ukhetho lwam.'],   // zu, xh: needs a fluent speaker
  ['If an email was already on its way, one more may still reach you in the next two days.', 'As ’n e-pos reeds op pad was, kan nog een jou dalk in die volgende twee dae bereik.',
    'Uma i-imeyili ibisivele isendleleni, eyodwa isengafika kuwe ezinsukwini ezimbili ezizayo.', 'Ukuba i-imeyile ibisele isendleleni, enye isenokufika kuwe kwiintsuku ezimbini ezizayo.'],   // zu, xh: needs a fluent speaker
  ['friend', 'vriend', 'mngane', 'mhlobo'],   // zu, xh: needs a fluent speaker
  // the church office's copy of a Roster coordinator's email
  ['Copy for the church office: {subject}', 'Afskrif vir die kerkkantoor: {subject}',
    'Ikhophi yehhovisi lesonto: {subject}', 'Ikopi yeofisi yecawa: {subject}'],   // zu, xh: needs a fluent speaker
  ['{name} is sending this email. People: {n}. Group: {group}.', '{name} stuur hierdie e-pos. Mense: {n}. Groep: {group}.',
    '{name} uthumela le imeyili. Abantu: {n}. Iqembu: {group}.', '{name} uthumela le imeyile. Abantu: {n}. Iqela: {group}.'],   // zu, xh: needs a fluent speaker
  ['A Roster coordinator', '’n Roosterkoördineerder',
    'Umhleli wohlelo lokusebenza othile', 'Umququzeleli othile woludwe lomsebenzi'],   // zu, xh: needs a fluent speaker
  ['Church & Trellis sends the church office a copy of every email a Roster coordinator sends to people who serve.', 'Church & Trellis stuur vir die kerkkantoor ’n afskrif van elke e-pos wat ’n Roosterkoördineerder stuur aan mense wat dien.',
    'I-Church & Trellis ithumelela ihhovisi lesonto ikhophi yayo yonke i-imeyili uMhleli wohlelo lokusebenza ayithumelela abantu abakhonzayo.', 'I-Church & Trellis ithumelela iofisi yecawa ikopi yayo yonke i-imeyile uMququzeleli woludwe lomsebenzi ayithumelela abantu abakhonzayo.'] ,  // zu, xh: needs a fluent speaker
  // the page Email a group and Email volunteers (js/people/mail.js), and what the Store says when it will not send
  ['Volunteers', 'Vrywilligers', 'Amavolontiya', 'Amavolontiya'],   // zu, xh: needs a fluent speaker
  ['Did not agree to email', 'Het nie tot e-pos ingestem nie', 'Abavumanga i-imeyili', 'Abayivumanga i-imeyile'],   // zu, xh: needs a fluent speaker
  ['No working email address', 'Geen werkende e-posadres nie', 'Alikho ikheli le-imeyili elisebenzayo', 'Akukho dilesi ye-imeyile isebenzayo'],   // zu, xh: needs a fluent speaker
  ['Email came back', 'E-pos het teruggekom', 'I-imeyili ibuyile', 'I-imeyile ibuyile'],   // zu, xh: needs a fluent speaker
  ['Under 18', 'Onder 18', 'Abangaphansi kuka-18', 'Abangaphantsi kwe-18'],   // zu, xh: needs a fluent speaker
  ['Died or left', 'Oorlede of weg', 'Abashonile noma abahambile', 'Ababhubhileyo okanye abahambileyo'],   // zu, xh: needs a fluent speaker
  ['A Roster coordinator may only email people who serve.', '’n Roosterkoördineerder mag net mense wat dien e-pos.', 'UMhleli wohlelo lokusebenza angathumelela abantu abakhonzayo kuphela.', 'UMququzeleli woludwe lomsebenzi unokuthumelela abantu abakhonzayo kuphela.'],   // zu, xh: needs a fluent speaker
  ['It was sent by someone who is not a Roster coordinator now.', 'Dit is gestuur deur iemand wat nie nou ’n Roosterkoördineerder is nie.', 'Ithunyelwe umuntu ongeyena uMhleli wohlelo lokusebenza manje.', 'Ithunyelwe ngumntu ongenguye uMququzeleli woludwe lomsebenzi ngoku.'],   // zu, xh: needs a fluent speaker
  ['The subject or the message is missing or too long.', 'Die onderwerp of die boodskap ontbreek of is te lank.', 'Isihloko noma umlayezo awukho noma mude kakhulu.', 'Umxholo okanye umyalezo awukho okanye mde kakhulu.'],   // zu, xh: needs a fluent speaker
  ['The attachment is too big.', 'Die aanhegsel is te groot.', 'Ifayela elinamathiselwe likhulu kakhulu.', 'Ifayile encanyathiselweyo inkulu kakhulu.'],   // zu, xh: needs a fluent speaker
  ['It goes to more people than serve there now.', 'Dit gaan na meer mense as wat nou daar dien.', 'Iya kubantu abaningi kunalabo abakhonza lapho manje.', 'Iya kubantu abaninzi kunabo bakhonza apho ngoku.'],   // zu, xh: needs a fluent speaker
  ['Email a group', 'E-pos ’n groep', 'Thumela iqembu i-imeyili', 'Thumela iqela i-imeyile'],   // zu, xh: needs a fluent speaker
  ['Email volunteers', 'E-pos vrywilligers', 'Thumela amavolontiya i-imeyili', 'Thumela amavolontiya i-imeyile'],   // zu, xh: needs a fluent speaker
  ['This email is waiting. The church office has no email address in Settings yet, and it gets a copy of every email you send. Ask an Administrator to fill it in.', 'Hierdie e-pos wag. Die kerkkantoor het nog geen e-posadres in Instellings nie, en dit kry ’n afskrif van elke e-pos wat jy stuur. Vra ’n Administrateur om dit in te vul.', 'Le imeyili ilindile. Ihhovisi lebandla alikabi nalo ikheli le-imeyili Kuzilungiselelo, futhi lithola ikhophi yayo yonke i-imeyili oyithumelayo. Cela uMphathi alifake.', 'Le imeyile ilindile. I-ofisi yecawa ayikabinayo idilesi ye-imeyile Kwiisetingi, yaye ifumana ikopi yayo yonke i-imeyile oyithumelayo. Cela uMlawuli ayifake.'],   // zu, xh: needs a fluent speaker
  ['1 email by a Roster coordinator is waiting for the church office’s email address. Fill it in under Settings → Templates → Church email address.', '1 e-pos deur ’n Roosterkoördineerder wag vir die kerkkantoor se e-posadres. Vul dit in onder Instellings → Sjablone → Kerk se e-posadres.', 'I-imeyili eyi-1 yoMhleli wohlelo lokusebenza ilinde ikheli le-imeyili lehhovisi lebandla. Lifake ngaphansi kwe-Izilungiselelo → Izifanekiso → Ikheli le-imeyili lebandla.', 'I-imeyile eyi-1 yoMququzeleli woludwe lomsebenzi ilinde idilesi ye-imeyile ye-ofisi yecawa. Yifake phantsi kweeSetingi → Iitemplate → Idilesi ye-imeyile yecawa.'],   // zu, xh: needs a fluent speaker
  ['People chosen one by one', 'Mense een vir een gekies', 'Abantu abakhethwe ngabanye', 'Abantu abakhethwe ngamnye'],   // zu, xh: needs a fluent speaker
  ['{n} people you chose', '{n} mense wat jy gekies het', 'Abantu abangu-{n} obakhethile', 'Abantu abayi-{n} obakhethileyo'],   // zu, xh: needs a fluent speaker
  ['Who gets it', 'Wie dit kry', 'Ngubani oyitholayo', 'Ngubani oyifumanayo'],   // zu, xh: needs a fluent speaker
  ['Choose who gets it.', 'Kies wie dit kry.', 'Khetha ukuthi ubani oyitholayo.', 'Khetha ukuba ngubani oyifumanayo.'],   // zu, xh: needs a fluent speaker
  ['{n} will get it', '{n} sal dit kry', 'Abangu-{n} bazoyithola', 'Abayi-{n} baza kuyifumana'],   // zu, xh: needs a fluent speaker
  ['{n} left out', '{n} uitgelaat', 'Abangu-{n} bashiywe ngaphandle', 'Abayi-{n} bashiywe ngaphandle'],   // zu, xh: needs a fluent speaker
  ['Left out', 'Uitgelaat', 'Abashiywe ngaphandle', 'Abashiywe ngaphandle'],   // zu, xh: needs a fluent speaker
  ['Send to their parents instead', 'Stuur eerder aan hul ouers', 'Thumela kubazali babo esikhundleni salokho', 'Thumela kubazali babo endaweni yoko'],   // zu, xh: needs a fluent speaker
  ['{n} will get this email', '{n} sal hierdie e-pos kry', 'Abangu-{n} bazoyithola le imeyili', 'Abayi-{n} baza kuyifumana le imeyile'],   // zu, xh: needs a fluent speaker
  ['Only people who are 18 or older, agreed to email and have a working address get it. For someone under 18, ask the church office: it can email their parents instead.', 'Net mense van 18 of ouer wat tot e-pos ingestem het en ’n werkende adres het, kry dit. Vir iemand onder 18, vra die kerkkantoor: dit kan eerder hul ouers e-pos.', 'Itholwa abantu abaneminyaka engu-18 noma ngaphezulu kuphela, abavume i-imeyili futhi abanekheli elisebenzayo. Ukuze uthole ongaphansi kuka-18, cela ihhovisi lebandla: lingathumelela abazali bakhe.', 'Ifunyanwa ngabantu abaneminyaka eyi-18 nangaphezulu kuphela, abavume i-imeyile nabanedilesi esebenzayo. Ngomntu ongaphantsi kwe-18, cela i-ofisi yecawa: ingathumelela abazali bakhe.'],   // zu, xh: needs a fluent speaker
  ['Attach a file', 'Heg ’n lêer aan', 'Namathisela ifayela', 'Ncamathisela ifayile'],   // zu, xh: needs a fluent speaker
  ['From the Archive', 'Uit die Argief', 'Kusuka Kungobo yomlando', 'Kuvimba weenkcukacha'],   // zu, xh: needs a fluent speaker
  ['One file, 3 MB at most.', 'Een lêer, hoogstens 3 MB.', 'Ifayela elilodwa, elingedluli ku-3 MB.', 'Ifayile enye, engadluliyo kwi-3 MB.'],   // zu, xh: needs a fluent speaker
  ['That didn’t work. Please try again.', 'Dit het nie gewerk nie. Probeer asseblief weer.', 'Akusebenzanga. Sicela uzame futhi.', 'Ayisebenzanga. Nceda uzame kwakhona.'],   // zu, xh: needs a fluent speaker
  ['An Administrator or a Pastor needs to open Church & Trellis once before you can email the people who serve.', '’n Administrateur of ’n Pastoor moet Church & Trellis een keer oopmaak voordat jy die mense wat dien kan e-pos.', 'UMphathi noma uMfundisi kumele avule i-Church & Trellis kanye ngaphambi kokuba uthumele abantu abakhonzayo i-imeyili.', 'UMlawuli okanye uMfundisi kufuneka avule i-Church & Trellis kube kanye phambi kokuba uthumele abantu abakhonzayo i-imeyile.'],   // zu, xh: needs a fluent speaker
  ['This goes only to those the last one did not reach.', 'Dit gaan net aan dié wat die vorige een nie bereik het nie.', 'Lokhu kuya kuphela kulabo eyokugcina engafikanga kubo.', 'Oku kuya kuphela kwabo eyokugqibela ingafikanga kubo.'],   // zu, xh: needs a fluent speaker
  ['Attach the file again.', 'Heg die lêer weer aan.', 'Namathisela ifayela futhi.', 'Ncamathisela ifayile kwakhona.'],   // zu, xh: needs a fluent speaker
  ['The list of who may be emailed was last brought up to date on {date}. Someone who agreed since then is missed until an Administrator or a Pastor opens Church & Trellis.', 'Die lys van wie ge-e-pos mag word, is laas op {date} bygewerk. Iemand wat sedertdien ingestem het, word gemis totdat ’n Administrateur of ’n Pastoor Church & Trellis oopmaak.', 'Uhlu lwabangathunyelelwa i-imeyili lugcine ukubuyekezwa ngo-{date}. Ovume kusukela lapho uyeqiwa kuze kube uMphathi noma uMfundisi evula i-Church & Trellis.', 'Uluhlu lwabo banokuthunyelelwa i-imeyile lugqibele ukuhlaziywa ngo-{date}. Ovumileyo ukususela ngoko uyatsitywa de kube uMlawuli okanye uMfundisi uvula i-Church & Trellis.'],   // zu, xh: needs a fluent speaker
  ['{firstName} becomes each person’s first name.', '{firstName} word elke persoon se voornaam.', 'U-{firstName} uba yigama lokuqala lomuntu ngamunye.', 'U-{firstName} uba ligama lokuqala lomntu ngamnye.'],   // zu, xh: needs a fluent speaker
  ['You are offline. You can write, and send when you are online again.', 'Jy is vanlyn. Jy kan skryf, en stuur wanneer jy weer aanlyn is.', 'Awuxhunyiwe ku-inthanethi. Ungabhala, bese uthumela lapho usuxhunyiwe futhi.', 'Awukho kwi-intanethi. Ungabhala, uze uthumele xa usuqhagamshelekile kwakhona.'],   // zu, xh: needs a fluent speaker
  ['Look under Sent', 'Kyk onder Gestuur', 'Bheka ngaphansi kwe-Ithunyelwe', 'Jonga phantsi kwe-Ithunyelwe'],   // zu, xh: needs a fluent speaker
  ['{sent} of {n} sent', '{sent} van {n} gestuur', 'Kuthunyelwe {sent} kwangu-{n}', 'Kuthunyelwe {sent} kwi-{n}'],   // zu, xh: needs a fluent speaker
  ['Being put together', 'Word saamgestel', 'Iyahlanganiswa', 'Iyahlanganiswa'],   // zu, xh: needs a fluent speaker
  ['Waiting for the robot – usually within a few hours', 'Wag vir die robot – gewoonlik binne ’n paar uur', 'Ilinde irobhothi – ngokuvamile emahoreni ambalwa', 'Ilinde irobhothi – ngesiqhelo kwiiyure ezimbalwa'],   // zu, xh: needs a fluent speaker
  ['Gmail is turning this one away. The robot tries again later. You can stop it.', 'Gmail wys hierdie een af. Die robot probeer later weer. Jy kan dit stop.', 'I-Gmail iyayenqaba le. Irobhothi lizozama futhi kamuva. Ungayimisa.', 'I-Gmail iyayikhaba le. Irobhothi iya kuzama kwakhona kamva. Unokuyimisa.'],   // zu, xh: needs a fluent speaker
  ['Gmail stopped the robot part of the way. It carries on with its next run.', 'Gmail het die robot halfpad gestop. Dit gaan voort met sy volgende lopie.', 'I-Gmail imise irobhothi endleleni. Lizoqhubeka ekuhambeni kwalo okulandelayo.', 'I-Gmail imise irobhothi endleleni. Iya kuqhubeka kuhambo lwayo olulandelayo.'],   // zu, xh: needs a fluent speaker
  ['Not sent: its file could not be used', 'Nie gestuur nie: die lêer kon nie gebruik word nie', 'Ayithunyelwanga: ifayela layo alikwazanga ukusetshenziswa', 'Ayithunyelwanga: ifayile yayo ayikwazanga ukusetyenziswa'],   // zu, xh: needs a fluent speaker
  ['Stopped: Gmail did not accept this email. Often it is the attachment, or a link in the text. Write it again without it.', 'Gestop: Gmail het hierdie e-pos nie aanvaar nie. Dikwels is dit die aanhegsel, of ’n skakel in die teks. Skryf dit weer daarsonder.', 'Imisiwe: I-Gmail ayiyamukelanga le imeyili. Ngokuvamile yifayela elinamathiselwe, noma isixhumanisi embhalweni. Yibhale futhi ngaphandle kwalokho.', 'Imisiwe: I-Gmail ayiyamkelanga le imeyile. Ngokuqhelekileyo yifayile encanyathiselweyo, okanye ikhonkco kumbhalo. Yibhale kwakhona ngaphandle koko.'],   // zu, xh: needs a fluent speaker
  ['The church office can send it to those who are left.', 'Die kerkkantoor kan dit stuur aan dié wat oor is.', 'Ihhovisi lebandla lingayithumela kulabo abasele.', 'I-ofisi yecawa ingayithumela kwabo baseleyo.'],   // zu, xh: needs a fluent speaker
  ['Stopped', 'Gestop', 'Imisiwe', 'Imisiwe'],   // zu, xh: needs a fluent speaker
  ['may not have received it', 'het dit dalk nie ontvang nie', 'kungenzeka ukuthi akayitholanga', 'usenokuba akayifumananga'],   // zu, xh: needs a fluent speaker
  ['Open their page', 'Maak die persoon se bladsy oop', 'Vula ikhasi lalo muntu', 'Vula iphepha lalo mntu'],   // zu, xh: needs a fluent speaker
  ['Stop sending', 'Hou op stuur', 'Misa ukuthumela', 'Yeka ukuthumela'],   // zu, xh: needs a fluent speaker
  ['{of} serve here · {n} will get it', '{of} dien hier · {n} sal dit kry', 'Abakhonza lapha: {of} · abazoyithola: {n}', 'Abakhonza apha: {of} · abaza kuyifumana: {n}'],   // zu, xh: needs a fluent speaker
  ['{n} people · {of} serve there', '{n} mense · {of} dien daar', 'Abantu: {n} · abakhonza lapho: {of}', 'Abantu: {n} · abakhonza apho: {of}'],   // zu, xh: needs a fluent speaker
  ['Check this one', 'Kyk na hierdie een', 'Hlola le', 'Jonga le'],   // zu, xh: needs a fluent speaker
  ['Send to these again', 'Stuur weer aan hierdie mense', 'Thumela laba futhi', 'Thumela aba kwakhona'],   // zu, xh: needs a fluent speaker
  ['No emails to a group yet.', 'Nog geen e-posse aan ’n groep nie.', 'Awekho ama-imeyili eqembu okwamanje.', 'Akukabikho zimeyile zeqela okwangoku.'],   // zu, xh: needs a fluent speaker
  ['You haven’t emailed the people who serve yet.', 'Jy het nog nie die mense wat dien ge-e-pos nie.', 'Awukabathumeli abantu abakhonzayo i-imeyili.', 'Awukabathumeli abantu abakhonzayo i-imeyile.'],   // zu, xh: needs a fluent speaker
  ['Write an email', 'Skryf ’n e-pos', 'Bhala i-imeyili', 'Bhala i-imeyile'],   // zu, xh: needs a fluent speaker
  ['This page is for Administrators, Pastors and Roster coordinators.', 'Hierdie bladsy is vir Administrateurs, Pastore en Roosterkoördineerders.', 'Leli khasi elabaPhathi, abaFundisi nabaHleli bohlelo lokusebenza.', 'Eli phepha lelabaLawuli, abaFundisi nabaQuquzeleli boludwe lomsebenzi.'],   // zu, xh: needs a fluent speaker
  ['One email to each person in a group who agreed to email.', 'Een e-pos aan elke persoon in ’n groep wat tot e-pos ingestem het.', 'I-imeyili eyodwa kumuntu ngamunye osequqembini ovume i-imeyili.', 'I-imeyile enye kumntu ngamnye okwiqela ovume i-imeyile.'],   // zu, xh: needs a fluent speaker
  ['One email to each person who serves and agreed to email.', 'Een e-pos aan elke persoon wat dien en tot e-pos ingestem het.', 'I-imeyili eyodwa kumuntu ngamunye okhonzayo novume i-imeyili.', 'I-imeyile enye kumntu ngamnye okhonzayo novume i-imeyile.'],   // zu, xh: needs a fluent speaker
  ['This file is too big. It may be 3 MB at most.', 'Hierdie lêer is te groot. Dit mag hoogstens 3 MB wees.', 'Leli fayela likhulu kakhulu. Kumele lingedluli ku-3 MB.', 'Le fayile inkulu kakhulu. Mayingadluli kwi-3 MB.'],   // zu, xh: needs a fluent speaker
  ['That file couldn’t be read.', 'Daardie lêer kon nie gelees word nie.', 'Lelo fayela alikwazanga ukufundwa.', 'Loo fayile ayikwazanga ukufundwa.'],   // zu, xh: needs a fluent speaker
  ['A copy goes with the email.', '’n Afskrif gaan saam met die e-pos.', 'Kuhamba ikhophi ne-imeyili.', 'Kuhamba ikopi kunye ne-imeyile.'],   // zu, xh: needs a fluent speaker
  ['[Stop these emails – each person gets their own link here]', '[Stop hierdie e-posse – elke persoon kry hier sy eie skakel]', '[Misa la ma-imeyili – umuntu ngamunye uthola isixhumanisi sakhe lapha]', '[Misa ezi imeyile – umntu ngamnye ufumana elakhe ikhonkco apha]'],   // zu, xh: needs a fluent speaker
  ['As you would receive it.', 'Soos jy dit sou ontvang.', 'Njengoba ungayithola.', 'Njengoko unokuyifumana.'],   // zu, xh: needs a fluent speaker
  ['Send this email?', 'Stuur hierdie e-pos?', 'Thumela le imeyili?', 'Thumela le imeyile?'],   // zu, xh: needs a fluent speaker
  ['Write a subject and a message.', 'Skryf ’n onderwerp en ’n boodskap.', 'Bhala isihloko nomlayezo.', 'Bhala umxholo nomyalezo.'],   // zu, xh: needs a fluent speaker
  ['It goes with the robot’s next run, usually within a few hours. The church office gets a copy. Send?', 'Dit gaan met die robot se volgende lopie, gewoonlik binne ’n paar uur. Die kerkkantoor kry ’n afskrif. Stuur?', 'Ihamba nokuhamba kwerobhothi okulandelayo, ngokuvamile emahoreni ambalwa. Ihhovisi lebandla lithola ikhophi. Thumela?', 'Ihamba nohambo lwerobhothi olulandelayo, ngesiqhelo kwiiyure ezimbalwa. I-ofisi yecawa ifumana ikopi. Thumela?'],   // zu, xh: needs a fluent speaker
  ['{n} today', '{n} vandag', '{n} namuhla', '{n} namhlanje'],   // zu, xh: needs a fluent speaker
  ['{n} tomorrow', '{n} môre', '{n} kusasa', '{n} ngomso'],   // zu, xh: needs a fluent speaker
  ['{n} on later days', '{n} op later dae', '{n} ngezinsuku ezizayo', '{n} ngeentsuku ezizayo'],   // zu, xh: needs a fluent speaker
  ['Send?', 'Stuur?', 'Thumela?', 'Thumela?'],   // zu, xh: needs a fluent speaker
  ['Checking who still wants email…', 'Kyk wie nog e-pos wil hê…', 'Sihlola ukuthi ubani osafuna i-imeyili…', 'Sijonga ukuba ngubani osafuna i-imeyile…'],   // zu, xh: needs a fluent speaker
  ['Your email is waiting for the robot.', 'Jou e-pos wag vir die robot.', 'I-imeyili yakho ilinde irobhothi.', 'I-imeyile yakho ilinde irobhothi.'],   // zu, xh: needs a fluent speaker
  ['This email wasn’t sent. Please try again.', 'Hierdie e-pos is nie gestuur nie. Probeer asseblief weer.', 'Le imeyili ayithunyelwanga. Sicela uzame futhi.', 'Le imeyile ayithunyelwanga. Nceda uzame kwakhona.'],   // zu, xh: needs a fluent speaker
  ['Nobody is left to send to.', 'Niemand is oor om aan te stuur nie.', 'Akusekho muntu ongathunyelelwa.', 'Akusekho mntu unokuthunyelelwa.'],   // zu, xh: needs a fluent speaker
  ['Stop sending?', 'Hou op stuur?', 'Misa ukuthumela?', 'Yeka ukuthumela?'],   // zu, xh: needs a fluent speaker
  ['Emails already sent cannot be taken back.', 'E-posse wat reeds gestuur is, kan nie teruggetrek word nie.', 'Ama-imeyili asethunyelwe ngeke abuyiswe.', 'Ii-imeyile esele zithunyelwe azinakubuyiswa.'],   // zu, xh: needs a fluent speaker
  ['It had already finished.', 'Dit was reeds klaar.', 'Ibisivele isiqedile.', 'Ibisele igqibile.'],   // zu, xh: needs a fluent speaker
  ['Email these people', 'E-pos hierdie mense', 'Thumela laba bantu i-imeyili', 'Thumela aba bantu i-imeyile'],   // zu, xh: needs a fluent speaker
  ['Email is working again', 'E-pos werk weer', 'I-imeyili iyasebenza futhi', 'I-imeyile iyasebenza kwakhona'],   // zu, xh: needs a fluent speaker
  ['{n} person serves here', '{n} persoon dien hier', 'Umuntu ongu-{n} ukhonza lapha', 'Umntu oyi-{n} ukhonza apha'],   // zu, xh: needs a fluent speaker
  ['{n} people serve here', '{n} mense dien hier', 'Abantu abangu-{n} bakhonza lapha', 'Abantu abayi-{n} bakhonza apha'],   // zu, xh: needs a fluent speaker
  ['Send to {n} person', 'Stuur aan {n} persoon', 'Thumela kumuntu ongu-{n}', 'Thumela kumntu oyi-{n}'],   // zu, xh: needs a fluent speaker
  ['Send to {n} people', 'Stuur aan {n} mense', 'Thumela kubantu abangu-{n}', 'Thumela kubantu abayi-{n}'],   // zu, xh: needs a fluent speaker
  ['{n} email was not sent', '{n} e-pos is nie gestuur nie', 'I-imeyili engu-{n} ayithunyelwanga', 'I-imeyile eyi-{n} ayithunyelwanga'],   // zu, xh: needs a fluent speaker
  ['{n} emails were not sent', '{n} e-posse is nie gestuur nie', 'Ama-imeyili angu-{n} awathunyelwanga', 'Ii-imeyile eziyi-{n} azithunyelwanga'],   // zu, xh: needs a fluent speaker
  ['{n} email address came back', '{n} e-posadres het teruggekom', 'Ikheli le-imeyili elingu-{n} libuyile', 'Idilesi ye-imeyile eyi-{n} ibuyile'],   // zu, xh: needs a fluent speaker
  ['{n} email addresses came back', '{n} e-posadresse het teruggekom', 'Amakheli e-imeyili angu-{n} abuyile', 'Iidilesi ze-imeyile eziyi-{n} zibuyile'],   // zu, xh: needs a fluent speaker
  ['This can’t be done now.', 'Dit kan nie nou gedoen word nie.', 'Lokhu ngeke kwenziwe manje.', 'Oku akunakwenziwa ngoku.'],   // zu, xh: needs a fluent speaker
  ['You can’t send this email.', 'Jy kan nie hierdie e-pos stuur nie.', 'Awukwazi ukuthumela le imeyili.', 'Awukwazi ukuthumela le imeyile.'],   // zu, xh: needs a fluent speaker
  ['Church & Trellis is still loading. Please try again in a moment.', 'Church & Trellis laai nog. Probeer asseblief netnou weer.', 'I-Church & Trellis isalayisha. Sicela uzame futhi emzuzwini.', 'I-Church & Trellis isalayisha. Nceda uzame kwakhona emzuzwini.'],   // zu, xh: needs a fluent speaker
  ['Nobody in this group can get an email now.', 'Niemand in hierdie groep kan nou ’n e-pos kry nie.', 'Akekho kuleli qembu ongathola i-imeyili manje.', 'Akukho mntu kweli qela unokufumana i-imeyile ngoku.'],   // zu, xh: needs a fluent speaker
  ['This email was stopped.', 'Hierdie e-pos is gestop.', 'Le imeyili imisiwe.', 'Le imeyile imisiwe.'],   // zu, xh: needs a fluent speaker
  ['The list of who may be emailed has just changed. Please send it again.', 'Die lys van wie ge-e-pos mag word, het pas verander. Stuur dit asseblief weer.', 'Uhlu lwabangathunyelelwa i-imeyili lusanda kushintsha. Sicela uyithumele futhi.', 'Uluhlu lwabo banokuthunyelelwa i-imeyile lusandul’ ukutshintsha. Nceda uyithumele kwakhona.'],   // zu, xh: needs a fluent speaker
  ['We can’t tell if this email is on its way. Look under Sent before you send it again.', 'Ons kan nie sê of hierdie e-pos op pad is nie. Kyk onder Gestuur voordat jy dit weer stuur.', 'Asikwazi ukusho ukuthi le imeyili isendleleni yini. Bheka ngaphansi kwe-Ithunyelwe ngaphambi kokuyithumela futhi.', 'Asikwazi ukutsho ukuba le imeyile isendleleni na. Jonga phantsi kwe-Ithunyelwe phambi kokuyithumela kwakhona.'],   // zu, xh: needs a fluent speaker
  ['You can’t stop this email.', 'Jy kan nie hierdie e-pos stop nie.', 'Awukwazi ukumisa le imeyili.', 'Awukwazi ukumisa le imeyile.'],   // zu, xh: needs a fluent speaker
  ['You can only email people who serve.', 'Jy kan net mense wat dien e-pos.', 'Ungathumela abantu abakhonzayo kuphela i-imeyili.', 'Unokuthumela abantu abakhonzayo kuphela i-imeyile.'],   // zu, xh: needs a fluent speaker
  ['This group is no longer there.', 'Hierdie groep bestaan nie meer nie.', 'Leli qembu alisekho.', 'Eli qela alisekho.'],   // zu, xh: needs a fluent speaker
  ['Write a subject and a message. One of them may be too long.', 'Skryf ’n onderwerp en ’n boodskap. Een van hulle is dalk te lank.', 'Bhala isihloko nomlayezo. Okunye kwakho kungase kube kude kakhulu.', 'Bhala umxholo nomyalezo. Enye yazo isenokuba inde kakhulu.'],   // zu, xh: needs a fluent speaker
  ['This file can’t be sent. It may be bigger than 3 MB.', 'Hierdie lêer kan nie gestuur word nie. Dit is dalk groter as 3 MB.', 'Leli fayela alikwazi ukuthunyelwa. Kungenzeka likhulu kuno-3 MB.', 'Le fayile ayinakuthunyelwa. Isenokuba inkulu kune-3 MB.']   // zu, xh: needs a fluent speaker
]);
