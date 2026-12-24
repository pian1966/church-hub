/* Church & Trellis – words for email to a group (js/mailout.js): two group names and the last lines of every email.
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
    'I-Church & Trellis ithumelela ihhovisi lesonto ikhophi yayo yonke i-imeyili uMhleli wohlelo lokusebenza ayithumelela abantu abakhonzayo.', 'I-Church & Trellis ithumelela iofisi yecawa ikopi yayo yonke i-imeyile uMququzeleli woludwe lomsebenzi ayithumelela abantu abakhonzayo.']   // zu, xh: needs a fluent speaker
]);
