/* Church & Trellis – words for email to a group (js/mailout.js): two group names and the last lines of every email.
 * One line per text: [English, Afrikaans, isiZulu, isiXhosa]. Keep every {…} part as it is; {stop} is the word STOP in every language.
 * Sesotho is in js/lang/st.js. Test: node tests/mailout.test.js */
I18n.rows([
  ['Everyone who comes (adults)', 'Almal wat kom (volwassenes)', 'Bonke abezayo (abantu abadala)', 'Bonke abezayo (abantu abadala)'],   // zu, xh: needs a fluent speaker
  ['Everyone who serves', 'Almal wat dien', 'Bonke abakhonzayo', 'Bonke abakhonzayo'],   // zu, xh: needs a fluent speaker
  ['You get this email because you agreed to get emails from {church}.', 'Jy kry hierdie e-pos omdat jy ingestem het om e-posse van {church} te kry.',
    'Uthola le imeyili ngoba uvumile ukuthola ama-imeyili avela ku-{church}.', 'Ufumana le imeyile kuba uvumile ukufumana iiimeyile ezivela ku-{church}.'],   // zu, xh: needs a fluent speaker
  ['You get this email because you chose to get the weekly notices of {church} by email.', 'Jy kry hierdie e-pos omdat jy gekies het om die weeklikse kennisgewings van {church} per e-pos te kry.',
    'Uthola le imeyili ngoba ukhethe ukuthola izaziso zamasonto onke ze-{church} nge-imeyili.', 'Ufumana le imeyile kuba ukhethe ukufumana izaziso zeveki ze-{church} nge-imeyile.'],   // zu, xh: needs a fluent speaker
  ['To stop these emails, reply with the word {stop}.', 'Om hierdie e-posse te stop, antwoord met die woord {stop}.',
    'Ukuze umise la ma-imeyili, phendula ngegama elithi {stop}.', 'Ukuze umise ezi imeyile, phendula ngegama elithi {stop}.'],   // zu, xh: needs a fluent speaker
  ['If you use Church & Trellis, you can also open Me and tap Change my choices.', 'As jy Church & Trellis gebruik, kan jy ook Ek oopmaak en op Verander my keuses tik.',
    'Uma usebenzisa i-Church & Trellis, ungavula nokuthi Mina bese uthepha okuthi Shintsha ukukhetha kwami.', 'Ukuba usebenzisa i-Church & Trellis, unokuvula nokuthi Mna uze ucofe okuthi Tshintsha ukhetho lwam.'],   // zu, xh: needs a fluent speaker
  ['It can take two days before the emails stop.', 'Dit kan twee dae neem voordat die e-posse stop.',
    'Kungathatha izinsuku ezimbili ngaphambi kokuthi ama-imeyili ame.', 'Kunokuthatha iintsuku ezimbini phambi kokuba iiimeyile zime.'],   // zu, xh: needs a fluent speaker
  ['friend', 'vriend', 'mngane', 'mhlobo']   // zu, xh: needs a fluent speaker
]);
