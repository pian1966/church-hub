/* Church & Trellis – words for the page behind the link at the end of every email to a group (stop.html, js/stop-page.js).
 * One line per text: [English, Afrikaans, isiZulu, isiXhosa]. "Stop these emails", its button, is in js/i18n/mail.js.
 * Sesotho is in js/lang/st.js. Test: node tests/i18n.test.js */
I18n.rows([
  ['Stop emails from your church?', 'Stop e-posse van jou kerk?',
    'Misa ama-imeyili avela esontweni lakho?', 'Misa iiimeyile ezivela kwicawa yakho?'],   // zu, xh: needs a fluent speaker
  ['You will get no more emails that your church sends to groups. The weekly notices have their own link.', 'Jy sal geen e-posse meer kry wat jou kerk aan groepe stuur nie. Die weeklikse kennisgewings het hul eie skakel.',
    'Ngeke usawathola ama-imeyili isonto lakho eliwathumela emaqenjini. Izaziso zamasonto onke zinesixhumanisi sazo.', 'Awusayi kuphinda ufumane iiimeyile icawa yakho ezithumela kumaqela. Izaziso zeveki zinekhonkco lazo.'],   // zu, xh: needs a fluent speaker
  ['Stop the weekly notices by email?', 'Stop die weeklikse kennisgewings per e-pos?',
    'Misa izaziso zamasonto onke nge-imeyili?', 'Misa izaziso zeveki nge-imeyile?'],   // zu, xh: needs a fluent speaker
  ['You will get no more weekly notices by email. Other emails from your church have their own link.', 'Jy sal geen weeklikse kennisgewings meer per e-pos kry nie. Ander e-posse van jou kerk het hul eie skakel.',
    'Ngeke usazithola izaziso zamasonto onke nge-imeyili. Amanye ama-imeyili avela esontweni lakho anesixhumanisi sawo.', 'Awusayi kuphinda ufumane izaziso zeveki nge-imeyile. Ezinye iiimeyile ezivela kwicawa yakho zinekhonkco lazo.'],   // zu, xh: needs a fluent speaker
  ['This stops them for everyone who uses this email address.', 'Dit stop hulle vir almal wat hierdie e-posadres gebruik.',
    'Lokhu kuwamisa kubo bonke abasebenzisa leli kheli le-imeyili.', 'Oku kuzimisa kubo bonke abasebenzisa le dilesi ye-imeyile.'],   // zu, xh: needs a fluent speaker
  ['Stopping…', 'Besig om te stop…', 'Iyamisa…', 'Iyamisa…'],   // zu, xh: needs a fluent speaker
  ['Done. You will get no more of these emails.', 'Klaar. Jy sal nie meer hierdie e-posse kry nie.',
    'Kwenziwe. Ngeke usawathola la ma-imeyili.', 'Kwenziwe. Awusayi kuphinda uzifumane ezi imeyile.'],   // zu, xh: needs a fluent speaker
  ['If one was already on its way, it may still arrive in the next two days.', 'As een reeds op pad was, kan dit nog in die volgende twee dae aankom.',
    'Uma eyodwa ibisivele isendleleni, isengafika ezinsukwini ezimbili ezizayo.', 'Ukuba enye ibisele isendleleni, isenokufika kwiintsuku ezimbini ezizayo.'],   // zu, xh: needs a fluent speaker
  ['Changed your mind? Sign in to Church & Trellis, open Me and tap Change my choices, or tell the church office.', 'Van plan verander? Meld aan by Church & Trellis, maak Ek oop en tik op Verander my keuses, of sê vir die kerkkantoor.',
    'Ushintshe umqondo? Ngena ku-Church & Trellis, vula okuthi Mina bese uthepha okuthi Shintsha ukukhetha kwami, noma utshele ihhovisi lesonto.', 'Utshintshe ingqondo? Ngena ku-Church & Trellis, vula okuthi Mna uze ucofe okuthi Tshintsha ukhetho lwam, okanye uxelele iofisi yecawa.'],   // zu, xh: needs a fluent speaker
  ['This link has already been used, or it is too old.', 'Hierdie skakel is reeds gebruik, of dit is te oud.',
    'Lesi sixhumanisi sesivele sisetshenzisiwe, noma sesisidala kakhulu.', 'Eli khonkco sele lisetyenzisiwe, okanye lidala kakhulu.'],   // zu, xh: needs a fluent speaker
  ['If emails still come, use the link in the newest one, or tell the church office.', 'As e-posse steeds kom, gebruik die skakel in die nuutste een, of sê vir die kerkkantoor.',
    'Uma ama-imeyili esafika, sebenzisa isixhumanisi esikwentsha kakhulu, noma utshele ihhovisi lesonto.', 'Ukuba iiimeyile zisafika, sebenzisa ikhonkco elikweyona intsha, okanye uxelele iofisi yecawa.'],   // zu, xh: needs a fluent speaker
  ['This link is not complete.', 'Hierdie skakel is nie volledig nie.',
    'Lesi sixhumanisi asiphelele.', 'Eli khonkco aliphelelanga.'],   // zu, xh: needs a fluent speaker
  ['Open it again from the email.', 'Maak dit weer uit die e-pos oop.',
    'Sivule futhi usuka ku-imeyili.', 'Livule kwakhona ukusuka kwi-imeyile.'],   // zu, xh: needs a fluent speaker
  ['There is no internet connection, or it is too weak. Check it and tap the button again.', 'Daar is geen internetverbinding nie, of dit is te swak. Kyk dit na en tik weer op die knoppie.',
    'Akukho ukuxhumana kwe-inthanethi, noma kubuthakathaka kakhulu. Kuhlole bese uthepha inkinobho futhi.', 'Akukho qhagamshelo lwe-intanethi, okanye lubuthathaka kakhulu. Lujonge uze ucofe iqhosha kwakhona.'],   // zu, xh: needs a fluent speaker
  ['This page could not reach the church this link belongs to, so the emails have not been stopped. Try again later, or tell the church office.', 'Hierdie bladsy kon nie die kerk bereik waaraan hierdie skakel behoort nie, so die e-posse is nie gestop nie. Probeer later weer, of sê vir die kerkkantoor.',
    'Leli khasi alikwazanga ukufinyelela isonto lesi sixhumanisi esingesalo, ngakho ama-imeyili awakamiswa. Zama futhi ngemva kwesikhathi, noma utshele ihhovisi lesonto.', 'Eli phepha alikwazanga ukufikelela kwicawa eli khonkco eliyeyayo, ngoko ke iiimeyile azikamiswa. Zama kwakhona kamva, okanye uxelele iofisi yecawa.']   // zu, xh: needs a fluent speaker
]);
