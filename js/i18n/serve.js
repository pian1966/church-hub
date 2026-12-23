/* Church & Trellis – words for Serve: a card per role, and offering to help (js/mod-serve.js).
 * One line per text: [English, Afrikaans, isiZulu, isiXhosa]. Keep every {…} part and <b>…</b> as it is.
 * Text used by one part of the app goes in that part's file; text used by several goes in common.js. Test: node tests/i18n.test.js */
I18n.rows([
    ["{name} will be asked first", "{name} word eerste gevra", "Kuzobuzwa u-{name} kuqala", "Kuza kubuzwa u-{name} kuqala"],
    ["The church office will be asked first", "Die kerkkantoor word eerste gevra", "Kuzobuzwa ihhovisi lebandla kuqala", "Kuza kubuzwa i-ofisi yecawa kuqala"],
    ["On communion Sundays", "Op nagmaalsondae", "NgamaSonto esidlo seNkosi", "NgeeCawa zomthendeleko"],
    ["At special services", "By spesiale dienste", "Ezinkonzweni ezikhethekile", "Kwiinkonzo ezikhethekileyo"],
    ["You choose how often", "Jy kies hoe gereeld", "Nguwe okhetha ukuthi kangaki", "Nguwe okhetha ukuba kangaphi"],
    ["Child-protection check first", "Eers ’n kinderbeskermingskontrole", "Kuqala ukuhlolwa kokuvikelwa kwezingane", "Kuqala uhlolo lokhuseleko lwabantwana"],
    ["New to this? You can learn alongside someone.", "Nuut hiermee? Jy kan saam met iemand leer.", "Usemusha kulokhu? Ungafunda eceleni komunye.", "Umtsha koku? Ungafunda ecaleni komnye."],
    ["Offer to join", "Bied aan om aan te sluit", "Zinikele ukujoyina", "Zinikele ukujoyina"],
    ["You’ll join straight away.", "Jy sluit dadelik aan.", "Uzojoyina ngokushesha.", "Uza kujoyina kwangoko."],  // needs a fluent speaker
    ["Ask to join", "Vra om aan te sluit", "Cela ukujoyina", "Cela ukujoyina"],
    ["Which service?", "Watter diens?", "Iyiphi inkonzo?", "Yiyiphi inkonzo?"],
    ["Any of them", "Enige een", "Noma iyiphi", "Nayiphi na"],
    ["{name} has joined {role}.", "{name} het by {role} aangesluit.", "U-{name} ujoyine i-{role}.", "U-{name} ujoyine i-{role}."],
    ["Sent to {name}", "Aan {name} gestuur", "Kuthunyelwe ku-{name}", "Ithunyelwe ku-{name}"],
    ["Join", "Sluit aan", "Joyina", "Joyina"],   // zu, xh: needs a fluent speaker
    ["You’ve joined {role}.", "Jy het by {role} aangesluit.", "Usujoyine i-{role}.", "Ujoyine i-{role}."],   // zu, xh: needs a fluent speaker
]);
