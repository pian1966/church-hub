/* Church & Trellis – made-up sample data for the demo. No real people. */
function makeSampleData() {
  'use strict';
  var C = LeaveCore, today = new Date(), yr = today.getFullYear();
  var iso = function (d) { return C.iso(d); };
  var day0 = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 12);
  var off = function (n) { return iso(C.addDays(day0, n)); };
  // Next Sunday and the 7 after it
  var sun = C.addDays(day0, (7 - day0.getDay()) % 7 || 7);
  var sundays = []; for (var i = -2; i < 8; i++) sundays.push(iso(C.addDays(sun, i * 7)));

  var fam = [
    ['f1', 'Naidoo'], ['f2', 'Jacobs'], ['f3', 'Smith'], ['f4', 'Botha'], ['f5', 'Nkosi'], ['f6', 'van der Merwe'], ['f7', 'Mokoena'], ['f8', 'Mokoena']
  ].map(function (f) { return { id: f[0], name: f[1] + ' family' }; });

  // id, first, last, family, role, category, email?, mobile?, birth, staff [category, startYearsAgo, workDays?], role in app
  var P = [
    ['p01', 'Linda', 'Pillay', '', 'adult', 'staff', 'Administrator', 6, '', 'admin'],
    ['p02', 'Thandi', 'Mokoena', 'f7', 'adult', 'staff', 'Pastoral Staff', 8, '', 'pastor'],
    ['p03', 'Pieter', 'van Wyk', '', 'adult', 'staff', 'Pastoral Staff', 3, '', 'pastor'],
    ['p04', 'Grace', 'Ndlovu', '', 'adult', 'staff', 'Pastoral Staff', 2, '', 'kids'],
    ['p05', 'Sipho', 'Dlamini', '', 'adult', 'staff', 'Support Staff', 4, '', 'rosters'],
    ['p06', 'Lerato', 'Khumalo', '', 'adult', 'staff', 'Support Staff', 2, '', 'member'],
    ['p07', 'Nomvula', 'Zulu', '', 'adult', 'staff', 'Cleaning Staff', 1, '', 'member'],
    ['p08', 'Ruan', 'Botha', 'f4', 'adult', 'staff', 'Part-Time Technical Staff', 2, '', 'member'],
    ['p09', 'Anja', 'Botha', 'f4', 'adult', 'member'],
    ['p10', 'Jason', 'Naidoo', 'f1', 'adult', 'visitor'],
    ['p11', 'Priya', 'Naidoo', 'f1', 'adult', 'visitor'],
    ['p12', 'Aisha', 'Naidoo', 'f1', 'child', 'visitor', 2019],
    ['p13', 'Ravi', 'Naidoo', 'f1', 'child', 'visitor', 2022],
    ['p14', 'Tim', 'Jacobs', 'f2', 'adult', 'member'],
    ['p15', 'Clare', 'Jacobs', 'f2', 'adult', 'member'],
    ['p16', 'Liam', 'Jacobs', 'f2', 'child', 'member', 2011],
    ['p17', 'Megan', 'Smith', 'f3', 'adult', 'member'],
    ['p18', 'David', 'Smith', 'f3', 'adult', 'member'],
    ['p19', 'Sam', 'Peters', '', 'adult', 'member'],
    ['p20', 'Kavi', 'Govender', '', 'adult', 'member'],
    ['p21', 'Thabo', 'Nkosi', 'f5', 'adult', 'member'],
    ['p22', 'Ayanda', 'Nkosi', 'f5', 'adult', 'member'],
    ['p23', 'Johan', 'van der Merwe', 'f6', 'adult', 'member'],
    ['p24', 'Elsa', 'van der Merwe', 'f6', 'adult', 'member'],
    ['p25', 'Faith', 'Adams', '', 'adult', 'member'],
    ['p26', 'Bongani', 'Mthembu', '', 'adult', 'member'],
    ['p27', 'Ruth', 'Daniels', '', 'adult', 'member'],
    ['p28', 'Noah', 'Mokoena', 'f7', 'child', 'member', 2016],
    ['p29', 'Musa', 'Mokoena', 'f8', 'adult', 'member']          // Noah's father: separated, Noah lives in both homes
  ];
  var ymAgo = function (k) { var d = new Date(); return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - k, 1)).toISOString().slice(0, 7); };
  var people = P.map(function (r, i) {
    var staff = r[5] === 'staff';
    var p = {
      id: r[0], firstName: r[1], lastName: r[2], preferredName: '', familyId: r[3], familyRole: r[4],
      category: staff ? 'Staff' : r[5] === 'visitor' ? 'Attender' : 'Church Partner',
      email: r[4] === 'child' ? '' : (r[1] + '.' + r[2].replace(/ /g, '')).toLowerCase() + '@example.com',
      mobile: r[4] === 'child' ? '' : '082 000 ' + String(1000 + i * 37).slice(-4),
      birthDate: r[4] === 'child' ? (r[6] || 2015) + '-0' + (1 + (i % 9)) + '-1' + (i % 9) : '',
      keyDates: [], active: true, appRole: staff ? r[9] : 'member', source: 'sample', createdAt: off(-(P.length - i) * 25) + ' 09:00'
    };
    if (staff) p.staff = { category: r[6], start: (yr - r[7]) + '-02-01', workDays: '' };
    // Employed staff, yes or no, on the card as an Administrator's app writes it (js/roster.js employed: set up in Leave, and Leave tracks
    // their leave – everyone but Leave's Administrator category), so Roster coordinators' and Children's ministry phones know too
    if (staff && !/^administrators?$/i.test(r[6].trim())) p.employed = true;
    if (r[0] === 'p10') p.keyDates = [{ label: 'First visit', date: off(-20) }];
    if (r[0] === 'p14') p.keyDates = [{ label: 'Baptised', date: '2015-04-05' }, { label: 'Wedding anniversary', date: '2008-11-22' }];
    return p;
  });
  // Made-up places near Howick for the pastoral care map (couples share one address; nothing here is a real address)
  [['p10', 'p11'], ['p23', 'p24'], ['p25'], ['p26']].forEach(function (pair, i) {
    var at = { street: (10 + i * 7) + ' Fern Street', city: 'Howick', lat: Math.round((-29.47 + ((i * 7) % 5 - 2) * 0.012) * 1e4) / 1e4, lng: Math.round((30.23 + ((i * 3) % 5 - 2) * 0.014) * 1e4) / 1e4 };
    pair.forEach(function (id) { people.filter(function (p) { return p.id === id; })[0].address = Object.assign({}, at); });
  });
  people.filter(function (p) { return p.id === 'p12'; })[0].medical = { allergies: 'Nuts (carries an EpiPen)', notes: '' };
  people.filter(function (p) { return p.id === 'p13'; })[0].medical = { allergies: '', notes: 'Asthma pump in bag' };
  // Marital status (adults): couples in a family are married; two left blank so the to-do list shows it
  people.forEach(function (p) {
    if (p.familyRole === 'child' || p.id === 'p26' || p.id === 'p27') return;
    var adults = people.filter(function (q) { return p.familyId && q.familyId === p.familyId && q.familyRole === 'adult'; }).length;
    p.maritalStatus = adults === 2 ? 'Married' : p.id === 'p25' ? 'Widowed' : p.id === 'p02' ? 'Married' : 'Single';
  });

  // Noah lives with his mother Thandi (f7) and his father Musa (f8)
  people.filter(function (p) { return p.id === 'p28'; })[0].householdIds = ['f8'];
  people.filter(function (p) { return p.id === 'p29'; })[0].maritalStatus = 'Separated';
  people.filter(function (p) { return p.id === 'p02'; })[0].maritalStatus = 'Separated';
  // Adults responsible for each child (who may consent, gets messages, may collect)
  var G = function (id, childId, adultId, rel, extra) { return Object.assign({ id: id, childId: childId, adultId: adultId, relationship: rel, canConsent: true, primary: true, mayCollect: true, confirmed: true }, extra || {}); };
  var guardians = [
    G('g1', 'p12', 'p10', 'Father'), G('g2', 'p12', 'p11', 'Mother'), G('g3', 'p13', 'p10', 'Father'), G('g4', 'p13', 'p11', 'Mother'),
    G('g5', 'p16', 'p14', 'Father'), G('g6', 'p16', 'p15', 'Mother'),
    G('g7', 'p28', 'p02', 'Mother'), G('g8', 'p28', 'p29', 'Father'),
    G('g9', 'p12', '', 'Trusted collector', { name: 'Granny Naidoo (made up)', phone: '031 000 0000', canConsent: false, primary: false })
  ];
  var noCollect = [{ id: 'nc1', childId: 'p13', personId: '', name: 'J. Example (made up)', note: 'Made-up example: a court order – call Jason or Priya.' }];

  var consents = [];
  people.forEach(function (p, i) {
    var gl = p.familyRole === 'child' ? guardians.filter(function (g) { return g.childId === p.id && g.canConsent; })[0] : null;
    var guardian = gl ? { id: gl.adultId } : null;
    if (p.id === 'p27') return;                         // no consent yet: shows on the to-do list
    var add = function (purpose, given) { consents.push({ id: 'c' + p.id + purpose.replace(/\W/g, ''), personId: p.id, purpose: purpose, given: given, date: off(-200 + i), method: i % 2 ? 'Paper connect card' : 'Online form', recordedBy: 'Linda Pillay', guardianId: guardian ? guardian.id : '' }); };
    add('Church records', true);
    if (p.familyRole === 'adult') { add('Email', true); add('SMS', i % 3 !== 0); add('Church directory', i % 4 !== 0); add('Photos', i % 5 !== 0); }
    if (p.medical) add('Children’s medical notes', true);
  });

  var teams = [['welcome', 'Welcome'], ['worship', 'Worship'], ['tech', 'Technical'], ['kids', 'Children'], ['hosp', 'Hospitality'], ['word', 'Readings and prayers']]
    .map(function (t) { return { id: t[0], name: t[1] }; });
  var positions = [
    ['door', 'welcome', 'Door', 2], ['greet', 'welcome', 'Greeter', 1], ['steward', 'welcome', 'Collection stewards', 4],
    ['keys', 'worship', 'Keys', 1], ['guitar', 'worship', 'Guitar', 1], ['vocals', 'worship', 'Vocals', 2],
    ['sound', 'tech', 'Sound desk', 1], ['proj', 'tech', 'Projection', 1],
    ['ss', 'kids', 'Sunday School', 2],
    ['tea', 'hosp', 'Tea & coffee', 2],
    ['read', 'word', 'Reading', 2], ['prayer', 'word', 'Prayer', 1]
  ].map(function (p) { return { id: p[0], teamId: p[1], name: p[2], needed: p[3] }; });
  // Conflicts between positions (roster-conflicts-design.md, the owner's example): one person can't do both at the same service. Tea & coffee
  // conflicts with Vocals, Guitar and Greeter; Reading with Prayer and Sound desk. Saved on both positions, as the screens do.
  var clash = { tea: ['vocals', 'guitar', 'greet'], read: ['prayer', 'sound'] };
  Object.keys(clash).forEach(function (a) { clash[a].forEach(function (b) { positions.forEach(function (p) { if (p.id === a || p.id === b) p.clash = (p.clash || []).concat([p.id === a ? b : a]); }); }); });
  // How people join from the Serve page: anyone may join the greeters; Sunday School needs a check first
  positions.forEach(function (p) { if (p.id === 'greet') p.signup = 'open'; if (p.id === 'ss') p.requirements = ['child-protection']; });
  // more: which services (times), a service's own "how often" (at) or a break (pause) – js/serving.js choice
  var S = function (personId, positionId, f, more) { return Object.assign({ id: 'k' + personId + positionId, personId: personId, positionId: positionId, frequency: f || 'fortnightly' }, more || {}); };
  var skills = [
    S('p10', 'door'), S('p11', 'tea'), S('p19', 'door'), S('p20', 'door'), S('p23', 'door', 'monthly'), S('p25', 'greet'), S('p26', 'greet'), S('p09', 'greet'),
    S('p02', 'keys', 'monthly'), S('p15', 'keys'), S('p03', 'guitar'), S('p21', 'guitar'), S('p22', 'vocals'), S('p24', 'vocals'), S('p17', 'vocals'), S('p06', 'vocals'),
    S('p10', 'steward'), S('p19', 'steward'), S('p23', 'steward', 'monthly'), S('p26', 'steward'), S('p09', 'steward', 'monthly'),
    S('p08', 'sound', 'weekly'), S('p14', 'sound'), S('p16', 'proj'), S('p26', 'proj'),
    S('p04', 'ss'), S('p17', 'ss'), S('p18', 'ss'), S('p09', 'ss'),
    S('p11', 'tea'), S('p24', 'tea', 'fortnightly', { pause: { '*': '' } }), S('p25', 'tea'),   // Elsa is taking a break with no end
    S('p07', 'tea', 'monthly'), S('p22', 'tea'),
    // Readings and prayers. Kavi serves on several positions (Door, Tea & coffee, Reading, Prayer); Ruan, employed staff, reads too (Reading conflicts
    // with his Sound desk, so Suggest gives him both only as a last resort); Musa prays at 10am and reads at 5pm (he said yes to more than one service a day)
    S('p20', 'tea'), S('p20', 'read'), S('p20', 'prayer', 'monthly'), S('p08', 'read', 'monthly'),
    S('p29', 'prayer', 'fortnightly', { times: ['10:00'] }), S('p29', 'read', 'fortnightly', { times: ['17:00'] }),
    // "How often" at each service. Ruth serves in three places, each on its own rhythm: she reads once a month at 10am, plays guitar every week at 5pm,
    // and makes tea every 2 weeks at either. Johan prays once a month at whichever of the two suits (as every record was saved before) – and has asked for
    // 5pm every 2 weeks (serveOffers so3). Faith is taking a break from reading until the date given
    S('p27', 'read', 'monthly', { times: ['10:00'] }), S('p27', 'guitar', 'weekly', { times: ['17:00'] }), S('p27', 'tea', 'fortnightly', { times: ['10:00', '17:00'] }),
    S('p23', 'prayer', 'monthly', { times: ['10:00', '17:00'] }), S('p25', 'read', 'fortnightly', { pause: { '*': off(45) } })
  ];
  people.forEach(function (p) {
    if (p.id === 'p29') p.serveMany = true;    // Musa: his own yes to more than one service a day (Me)
    if (p.id === 'p22') p.serveDouble = true;  // Ayanda: listed by an Administrator as happy to cover two positions that conflict (Vocals and Tea & coffee)
  });
  var groups = [
    { id: 'g1', name: 'Naidoo family', kind: 'together', strength: 'must', memberIds: ['p10', 'p11'], note: 'Jason and Priya share one car.' },
    { id: 'g2', name: 'Tim & Liam Jacobs (father and son)', kind: 'together', strength: 'must', memberIds: ['p14', 'p16'], note: 'Liam is learning projection with his dad.' },   // from before who asked was kept
    { id: 'g3', name: 'Sam & Kavi', kind: 'together', strength: 'prefer', memberIds: ['p19', 'p20'], note: 'Friends who like to serve on the door together.', byId: 'p19', byName: 'Sam Peters', askedAt: off(-3), createdAt: off(-3) + ' 09:00', updatedAt: off(-3) + ' 09:00' }
  ];
  // Keep apart groups, and a member's private request not to serve with someone (otherId): the church office only (js/store.js, "serving together")
  var apart = [
    { id: 'g4', kind: 'apart', name: 'Megan & David Smith', memberIds: ['p17', 'p18'], note: 'One stays with the baby.', createdAt: off(-60) + ' 09:00', updatedAt: off(-60) + ' 09:00' },
    { id: 'demorequestone', personId: 'p25', otherId: 'p26', note: 'A made-up reason.', createdAt: off(-1) + ' 10:00' }
  ];
  // Teams (people who serve together within a department; teams-design.md): two bands in Worship that take turns every 2 weeks.
  // One of Band B's singers is away on one of its Sundays, and Band B's keys player chose monthly – so its card has something to show.
  var short = function (id) { var p = people.filter(function (q) { return q.id === id; })[0] || {}; return ((p.preferredName || p.firstName || '') + (p.lastName ? ' ' + p.lastName.charAt(0) + '.' : '')).trim(); };
  var band = function (id, name, order, seats, leaderId) {
    seats = seats.map(function (x) { return { id: x[0], p: x[1], n: short(x[0]) }; });
    return { id: id, kind: 'lineup', name: name, teamId: 'worship', order: order, memberIds: seats.map(function (x) { return x.id; }).filter(function (x, i, a) { return a.indexOf(x) === i; }), seats: seats,
      times: ['10:00'], every: 'fortnightly', weeks: '', ifAway: 'standin', leaderId: leaderId || '', note: '', createdAt: off(-30) + ' 09:00' };
  };
  groups.push(band('gbanda', 'Band A', 1, [['p15', 'keys'], ['p03', 'guitar'], ['p22', 'vocals'], ['p24', 'vocals']], ''),
    band('gbandb', 'Band B', 2, [['p02', 'keys'], ['p21', 'guitar'], ['p17', 'vocals'], ['p06', 'vocals']], 'p21'));
  teams.forEach(function (t) { if (t.id === 'worship') { t.lineupNames = { gbanda: 'Band A', gbandb: 'Band B' }; t.lineupLeads = { gbandb: 'p21' }; } });
  // An offer to serve, waiting for the roster coordinator (Rosters → Teams)
  var serveOffers = [{ id: 'so1', personId: 'p15', positionId: 'tea', teamId: 'hosp', kind: 'join', frequency: 'monthly', note: 'Happy to help after the service.', status: 'waiting', createdAt: '2026-10-20 09:00' },
    // …and someone asking to join Band B (a team; its leader reads it, the church office answers)
    { id: 'so2', personId: 'p24', positionId: 'vocals', teamId: 'worship', kind: 'team', lineupId: 'gbandb', leadId: 'p21', note: 'I’d love to sing with Band B as well.', status: 'waiting', frequency: '', times: [], createdAt: off(-2) + ' 18:00' },
    // …and someone asking to serve more often at one service (slot): the others stay as they are
    { id: 'so3', personId: 'p23', positionId: 'prayer', kind: 'change', slot: '17:00', frequency: 'fortnightly', note: 'I am usually there in the evening anyway.', status: 'waiting', createdAt: off(-1) + ' 19:00' }];
  // Two services every Sunday, at two of the church's regular times (settings has none of its own, so they are 8am, 10am and 5pm: js/serving.js DEFAULT_SLOTS)
  var services = sundays.map(function (d, i) { return { id: 'sv' + i, date: d, time: '10:00', slot: '10:00', name: 'Morning service' }; })
    .concat(sundays.map(function (d, i) { return { id: i === 7 ? 'sv10' : 'se' + i, date: d, time: '17:00', slot: '17:00', name: 'Evening service' }; }));   // Musa is signed up at both on the last but two
  // Service plan (switched on in Settings → Apps): next Sunday 10:00 is planned and sent, and is the usual one; the Sunday after is a draft
  var I = function (id, k, m, more) { return Object.assign({ id: id, k: k, t: '', m: m }, more); };
  Object.assign(services[2], { pattern: true, orderOk: { at: C.addDays(day0, -1).getTime(), by: 'p02' }, orderLog: [], order: [
    I('d1', 'welcome', 5, { who: 'p03' }), I('d2', 'song', 5, { t: 'Be Thou My Vision', song: 'sg2', pos: 'vocals', key: 'D', note: 'Please ask everyone to stand.' }),
    I('d3', 'prayer', 5, { pos: 'prayer' }), I('d4', 'song', 5, { t: 'Amazing Grace', song: 'sg1', pos: 'vocals', key: 'G' }), I('d5', 'notices', 5, { who: 'p05' }),
    I('d6', 'offering', 5), I('d7', 'reading', 5, { pos: 'read', ref: 'John 3:1-17' }), I('d8', 'sermon', 25, { who: 'p02', ref: 'John 3:16' }),
    I('d9', 'song', 5, { t: 'Holy, Holy, Holy', song: 'sg3', pos: 'vocals', key: 'D' }), I('d10', 'other', 0, { t: 'Count the offering', team: true })] });
  services[3].order = [I('e1', 'welcome', 5, { who: 'p03' }), I('e2', 'song', 5, { t: 'O God, Our Help in Ages Past', song: 'sg4', pos: 'vocals' }), I('e3', 'reading', 5, { pos: 'read', ref: 'Psalm 23' }),
    I('e4', 'sermon', 25, { who: 'p02' }), I('e5', 'song', 5, { pos: 'vocals' })];
  // The song library (js/songs.js: about 40 songs to a page): six hymns, all in the public domain. The charts are simple ones made for the demo;
  // five of them hold the chords only.
  var bars = function (key, verses, lines) {
    return '{key: ' + key + '}\n' + Array.apply(null, Array(verses)).map(function (_, i) { return '{start_of_verse: Verse ' + (i + 1) + '}\n' + lines + '\n{end_of_verse}'; }).join('\n\n');
  };
  var hymn = function (t, by, key, bpm, time, tags, cp, keys) { return Object.assign({ t: t, by: by, c: 'Public domain', pd: true, key: key, bpm: bpm, time: time, cp: '{title: ' + t + '}\n' + cp, tags: tags, lang: 'en' }, keys ? { keys: keys } : {}); };
  var songs = [{ id: 'p0001', v: 1, s: {
    sg1: hymn('Amazing Grace', 'John Newton', 'G', 72, '3/4', ['Grace'],
      '{artist: Traditional}\n{lyricist: John Newton}\n{copyright: Public domain}\n{ccli: 0000000}\n{key: G}\n{tempo: 72}\n{time: 3/4}\n# A test chart. The words are in the public domain (John Newton, 1779); the chords are made up for the test.\n{x_church_note: piano starts}\n\n{start_of_part: Intro}\n[G] [C] [G/D] [D7]\n{end_of_part}\n\n{start_of_verse: Verse 1}\nA[G]mazing [G/B]grace, how [C]sweet the [G]sound\nThat [G]saved a [Em]wretch like [D]me\nI [G]once was [G/B]lost, but [C]now am [G]found\nWas [Em]blind, but [D7]now I [G]see\n{end_of_verse}\n\n{start_of_chorus}\n[C]Praise, praise, [G]praise [*softly]\n[Am7]Sing it a[D7sus4]gain [D7]\n{end_of_chorus}\n\n{start_of_verse: Verse 2}\n’Twas [G]grace that [G/B]taught my [C]heart to [G]fear\nAnd [G]grace my [Em]fears re[D]lieved [N.C.]\n{end_of_verse}\n\n{chorus}\n\n{start_of_bridge}\n[Em]Through [B7]many [Em]dangers [F#dim]\n{end_of_bridge}\n\n{start_of_tab}\ne|---1---3---|\nB|---1---1---|\n{end_of_tab}', { p22: 'A' }),
    sg2: hymn('Be Thou My Vision', 'Irish, 8th century; English words by Mary Byrne and Eleanor Hull', 'D', 100, '3/4', ['Prayer'], bars('D', 4, '[D] [D] [G] [D]\n[A] [A] [G] [A]\n[G] [D] [Bm] [G]\n[D] [A] [G] [D]'), { p22: 'C' }),
    sg3: hymn('Holy, Holy, Holy', 'Reginald Heber; tune by John B. Dykes', 'D', 92, '4/4', ['Praise', 'Trinity'], bars('D', 4, '[D] [Bm] [A] [D]\n[G] [D] [Em] [A]\n[D] [Bm] [A] [D]\n[Bm] [G] [A] [D]')),
    sg4: hymn('O God, Our Help in Ages Past', 'Isaac Watts; tune by William Croft', 'C', 84, '4/4', ['Psalm 90', 'New Year'], bars('C', 6, '[C] [F] [G] [C]\n[Am] [D] [G]\n[C] [F] [Dm] [E]\n[Am] [G] [C]')),
    sg5: hymn('When I Survey the Wondrous Cross', 'Isaac Watts; tune by Edward Miller', 'E', 80, '3/4', ['Good Friday', 'Communion'], bars('E', 4, '[E] [B] [E] [A]\n[E] [C#m] [F#m] [B]\n[E] [A] [E] [B]\n[E] [A] [B] [E]')),
    sg6: hymn('Abide with Me', 'Henry F. Lyte; tune by William H. Monk', 'Eb', 72, '4/4', ['Evening', 'Funeral'], bars('Eb', 5, '[Eb] [Bb] [Cm] [Eb]\n[Ab] [Eb] [Fm] [Bb]\n[Eb] [Bb] [Cm] [G]\n[Ab] [Eb] [Bb] [Eb]'))
  } }];
  var A = function (sv, pos, person, status) { return { id: 'as' + sv + pos + person, serviceId: sv, positionId: pos, personId: person, status: status, source: 'manual' }; };
  var assignments = [
    // two past Sundays, so fair turns have history
    A('sv0', 'door', 'p19', 'accepted'), A('sv0', 'door', 'p20', 'accepted'), A('sv0', 'keys', 'p15', 'accepted'), A('sv0', 'sound', 'p08', 'accepted'), A('sv0', 'ss', 'p04', 'accepted'), A('sv0', 'tea', 'p24', 'accepted'),
    A('sv1', 'door', 'p23', 'accepted'), A('sv1', 'keys', 'p02', 'accepted'), A('sv1', 'sound', 'p14', 'accepted'), A('sv1', 'proj', 'p16', 'accepted'), A('sv1', 'tea', 'p25', 'accepted'),
    // next Sunday, partly filled
    A('sv2', 'keys', 'p15', 'accepted'), A('sv2', 'guitar', 'p03', 'pending'), A('sv2', 'vocals', 'p22', 'accepted'), A('sv2', 'sound', 'p08', 'accepted'), A('sv2', 'ss', 'p04', 'accepted'), A('sv2', 'greet', 'p25', 'declined')
  ];
  var third = iso(new Date(yr, 0, 21 - new Date(yr, 0, 21, 12).getDay(), 12));   // January's 3rd Sunday
  var blockouts = [
    { id: 'b1', personId: 'p19', from: sundays[4], to: sundays[4], reason: 'Away: family wedding' },
    { id: 'b2', personId: 'p26', from: sundays[2], to: sundays[3], reason: 'Away: work travel' },
    { id: 'b3', personId: 'p06', from: sundays[5], to: sundays[5], reason: 'Away: visiting family' },   // on one of Band B's Sundays
    // Days away that repeat, and one service only (js/roster.js "days away"): the 3rd Sunday of every month, all of December, and not at the earlier
    // service in winter. from and to are the first time
    { id: 'b4', personId: 'p09', from: third, to: third, every: 'month', nth: 3, weekday: 0, reason: 'Away: visiting my parents' },
    { id: 'b5', personId: 'p07', from: yr + '-12-01', to: yr + '-12-31', every: 'year', reason: 'Away: family holiday' },
    { id: 'b6', personId: 'p27', from: yr + '-06-01', to: yr + '-08-31', every: 'year', slot: '10:00', reason: 'Away: children’s sport' }
  ];
  var notes = [{ id: 'n1', personId: 'p10', text: 'Moved from Durban in September. Looking for a home group near Howick.', by: 'Thandi Mokoena', at: off(-12) }];

  // Leave (same format and rules as Leave Manager)
  var staffPeople = people.filter(function (p) { return p.staff; });
  var plan = [
    ['p02', 'PSL', 3, 6, 'Approved', 'Family visit in George'], ['p05', 'SSL', 9, 3, 'Pending', 'Brother’s wedding'],
    ['p03', 'WO', 12, 2, 'Pending', 'Anniversary weekend'], ['p06', 'SSL', 15, 4, 'Approved', 'Drakensberg hike'],
    ['p04', 'SL', -4, 0, 'Approved', 'Flu'], ['p08', 'TSL', 20, 1, 'Approved', '']
  ];
  var leave = {
    settings: { CompanyName: 'Christ Church Howick (demo)', LeaveYearStartMonth: 1, OpenDays: 'Mon, Wed, Thu, Fri, Sat, Sun', TermsIncludeHolidays: 'TRUE', FirstLeaveYear: yr - 1, ProRata: 'TRUE', AllowNegative: 'FALSE' },
    rules: [{ name: 'Sunday cover', kind: 'Minimum on duty', category: 'Pastoral Staff', days: 'Sun', from: '', to: '', min: 1, action: 'Warn', message: 'At least one pastor must be on duty every Sunday.', active: true }],
    terms: [['Term 4 ' + (yr - 1), (yr - 1) + '-10-07', (yr - 1) + '-12-10'], ['Term 1 ' + yr, yr + '-01-14', yr + '-03-27'], ['Term 2 ' + yr, yr + '-04-08', yr + '-06-26'],
      ['Term 3 ' + yr, yr + '-07-21', yr + '-09-23'], ['Term 4 ' + yr, yr + '-10-06', yr + '-12-11'], ['Term 1 ' + (yr + 1), (yr + 1) + '-01-13', (yr + 1) + '-03-19']]
      .map(function (t) { return { name: t[0], start: t[1], end: t[2] }; }),
    types: [
      { code: 'PSL', name: 'Pastoral Staff Leave', colour: '#2F80C0', deducts: true, halfDay: true, proRata: true, needsApproval: true, unit: 'Days', useBy: '1 Feb' },
      { code: 'SSL', name: 'Support Staff Leave', colour: '#3A86A8', deducts: true, halfDay: true, proRata: true, needsApproval: true, unit: 'Days', useBy: '1 Feb' },
      { code: 'CSL', name: 'Cleaning Staff Leave', colour: '#4C9A6A', deducts: true, halfDay: true, proRata: true, needsApproval: true, unit: 'Days', useBy: '1 Feb' },
      { code: 'TSL', name: 'Technical Staff Leave', colour: '#B0527A', deducts: true, halfDay: true, proRata: true, needsApproval: true, unit: 'Days', useBy: '1 Feb' },
      { code: 'SL', name: 'Sick Leave', colour: '#D1495B', deducts: true, halfDay: true, proRata: false, needsApproval: true, unit: 'Days' },
      { code: 'WO', name: 'Weekend Off (Fri–Sun)', colour: '#E09F3E', deducts: true, halfDay: false, proRata: false, needsApproval: true, unit: 'Weekends', allowedDays: 'Fri, Sat, Sun', perTerm: 1 },
      { code: 'WA', name: 'Working Away from Office', colour: '#2A9D8F', deducts: true, halfDay: true, proRata: false, needsApproval: true, unit: 'Days' },
      { code: 'UL', name: 'Unpaid Leave', colour: '#64748B', deducts: false, halfDay: true, proRata: false, needsApproval: true, unit: 'Days' }
    ],
    levels: [
      { level: 'Pastoral Staff', label: 'Pastoral Staff', workDays: 'Mon, Wed, Thu, Fri, Sat, Sun', ent: { PSL: 24, SL: 7, WO: 4, WA: 21 } },
      { level: 'Support Staff', label: 'Support Staff', workDays: 'Mon, Wed, Thu, Fri', ent: { SSL: 20, SL: 7 } },
      { level: 'Cleaning Staff', label: 'Cleaning Staff', workDays: 'Fri', ent: { CSL: 3, SL: 7 } },
      { level: 'Part-Time Technical Staff', label: 'Part-Time Technical Staff', workDays: 'Mon, Wed, Thu, Fri, Sun', ent: { TSL: 20, SL: 7 } },
      { level: 'Administrator', label: 'Administrator', workDays: 'Mon, Wed, Thu, Fri', ent: {} }
    ],
    holidays: [yr - 1, yr, yr + 1].reduce(function (all, y) { return all.concat(C.saPublicHolidays(y)); }, []),
    adjustments: [],
    requests: plan.map(function (q, i) {
      var s = off(q[2]), e = off(q[2] + q[3]);
      if (q[1] === 'WO') { var d = C.parse(s); while (d.getDay() !== 5) d = C.addDays(d, 1); s = iso(d); e = iso(C.addDays(d, 2)); }
      return { id: 'L' + (100 + i), staffId: q[0], type: q[1], start: s, end: e, half: 'None', reason: q[5], status: q[4], submitted: off(-5), decidedBy: q[4] === 'Approved' ? 'Linda Pillay' : '', note: '', source: 'App' };
    })
  };

  // Pastoral care (js/visits.js): two made-up people on the care list – Sam on the Seriously ill list (care level 2), Elsa housebound (care level 4: not on it)
  var care = [
    { id: 'p19', open: true, level: 2, why: 'ill', where: 'hospital', place: '', ward: 'Ward 4', visitors: ['p17'], consent: 'person', forList: true, forGroup: '', gid: '', comm: false, two: false, last: off(-3), lastBy: 'p17', due: off(4), card: { name: 'Sam Peters', ini: 'SP' }, log: [] },
    { id: 'p24', open: true, level: 4, why: 'housebound', where: 'home', place: '', ward: '', visitors: ['p17'], consent: 'kin', forList: false, forGroup: '', gid: '', comm: true, two: false, last: off(-20), lastBy: 'p17', due: off(-2), card: { name: 'Elsa van der Merwe', ini: 'EV' }, log: [] }
  ];
  return {
    version: 1,
    settings: {
      // The card in use: the same words as the newest entry of prayerCards below (Our past prayer cards leaves that one out)
      prayerCard: { place: 'Howick, KwaZulu-Natal', points: ['Our Christmas services', 'The holiday club for children'], discreet: false, needsHelp: false, photo: '', photoOk: false, updated: off(-27) },
      churchName: 'Christ Church Howick', demo: true, keepers: { petty: ['p05'] }, location: { lat: -29.47, lng: 30.23, place: 'KwaZulu-Natal, South Africa', checked: '2026-11-29' }, dataVersion: 5,
      modules: { people: true, rosters: true, leave: true, privacy: true, import: true, settings: true, board: true, market: true, events: true },
      informationOfficer: { name: '[Information Officer]', email: '[email]', phone: '[phone]', registered: false, deputy: '' },
      retentionMonths: 24,
      privacyNotice: 'Christ Church Howick collects your personal information to keep church records, care for you, organise serving rosters and keep in touch. We only use it for these purposes, keep it secure, and store it in South Africa. We do not sell your information or pass it on, and it is handled only by the services the church uses. You may ask to see, correct or delete your information at any time by contacting our Information Officer.'
    },
    people: people, families: fam, consents: consents, notes: notes, teams: teams, positions: positions, skills: skills,
    services: services, songs: songs, assignments: assignments, groups: groups, apart: apart, blockouts: blockouts, serveOffers: serveOffers, guardians: guardians, noCollect: noCollect,
    dsr: [{ id: 'd1', personId: 'p23', kind: 'Access', received: off(-6), due: off(24), status: 'Open', notes: 'Asked for a copy of everything we hold.' }],
    breaches: [], audit: [], leave: leave,
    // Draft rosters (docs/ROSTERING-PLAN.md): switched on in the demo, so Rosters shows the month steps. Every turn above has no state, which counts as published.
    rosterConfig: { draftsOn: true, allowLeaderPostPublishEdits: false }, rosterPeriods: [],
    // Messages (js/messages.js): one message group and a message to the staff, so the Messages page has something to show
    msgGroups: [{ id: 'mg1', name: 'Welcome team', leaderIds: ['p17'], memberIds: ['p17', 'p14', 'p20'] }],
    messages: [{ id: 'ms1', kind: 'staff', groupId: '', audience: 'Staff', title: 'Staff meeting moved', body: 'This week’s staff meeting is on Thursday at 9:00 instead of Tuesday. Tea and rusks in the hall.',
      fromId: 'p03', fromName: 'Pieter van Wyk', to: ['p01', 'p02', 'p03', 'p04', 'p05', 'p06', 'p07', 'p08'], readBy: ['p03', 'p05'], createdAt: off(-1) + ' 08:30', updatedAt: off(-1) + ' 08:30' }],
    // The church's earlier prayer cards (js/store.js cardHistory): the words, whether there was a photo, who saved it – never the photo itself
    prayerCards: { cards: [
      [-270, ['Rain for the farmers in our valley', 'Our winter soup kitchen'], 'p01'],
      [-236, ['The soup kitchen, now open twice a week', 'A new roof for the hall'], 'p01', { hadPhoto: true }],
      [-201, ['The youth camp in the holidays', 'Money for the hall roof'], 'p02'],
      [-167, ['Peace in our town before the elections', 'Wisdom for our leaders'], 'p02', { discreet: true }],
      [-132, ['Thanks for a finished hall roof', 'More helpers for the children’s ministry'], 'p01', { hadPhoto: true }],
      [-98, ['Jobs for young people in our town', 'Our Alpha course, which starts soon'], 'p02'],
      [-61, ['The people who came to the Alpha course', 'Good rain for the planting season'], 'p01', { needsHelp: true }],
      [-27, ['Our Christmas services', 'The holiday club for children'], 'p02']
    ].reduce(function (all, c) { all[off(c[0])] = Object.assign({ place: 'Howick, KwaZulu-Natal', points: c[1], discreet: false, needsHelp: false, hadPhoto: false, by: c[2] }, c[3]); return all; }, {}), updatedAt: off(-27) + ' 09:00',
      // … and that they were sent to the prayer circle, so that sharing an answer can be seen in the demo once it is switched on
      sent: { v: off(-27), sig: 'demo', at: off(-27), by: 'p02', out: false, vs: [-270, -236, -201, -167, -132, -98, -61, -27].map(off) } },
    // Community board and Marketplace (js/community.js): a few made-up notices and listings, and one of each waiting for a keeper
    board: communitySample('board'), market: communitySample('market'),
    // Events (js/events.js): a breakfast in 5 days that Tim and Clare signed up for (reminders start 3 days before), one for Church
    // Partners, and a carol service without sign-up
    events: [
      { id: 'ev1', title: 'Men’s breakfast', about: 'Bacon, eggs and a short talk. Bring a friend!', date: off(5), time: '07:30', end: '09:00', place: 'Church hall', address: '', who: 'all', signup: true, closes: '', guests: 2, email: true, status: 'live', byId: 'p03', byName: 'Pieter van Wyk', createdAt: off(-7) + ' 09:00', updatedAt: off(-7) + ' 09:00' },
      { id: 'ev2', title: 'Church Partners’ evening', about: 'Hearing the vision for next year, with supper.', date: off(10), time: '18:30', end: '20:30', place: 'Church hall', address: '', who: 'partners', signup: true, closes: off(8), guests: 0, email: true, status: 'live', byId: 'p03', byName: 'Pieter van Wyk', createdAt: off(-3) + ' 09:00', updatedAt: off(-3) + ' 09:00' },
      { id: 'ev3', title: 'Carols by candlelight', about: '', date: off(20), time: '19:00', end: '', place: 'Howick Falls park', address: 'Falls Drive, Howick', who: 'all', signup: false, closes: '', guests: 0, email: false, status: 'live', byId: 'p03', byName: 'Pieter van Wyk', createdAt: off(-1) + ' 09:00', updatedAt: off(-1) + ' 09:00' }
    ],
    // Petty cash (js/petty.js; off until switched on in Settings → Apps): two wallets with made-up spends. The office wallet holds
    // 150,000 − 17,550 (tea, approved) − 20,000 (cash taken, slip to follow) cents; the Keeper is Sipho (p05).
    pettyTins: [
      { id: 'pt1', name: 'The office wallet', kind: 'shared', users: ['p01', 'p02', 'p04', 'p05'], float: 150000, low: 30000, colour: '#2F7D6B', active: true, cash: 112450, steps: 3, lastEntry: 'pe4', by: 'p05', createdAt: off(-30) + ' 09:00', updatedAt: off(-3) + ' 09:00' },
      { id: 'pt2', name: 'Grace’s wallet', kind: 'personal', users: ['p04'], float: 50000, low: 10000, colour: '#8E3FB5', active: true, cash: 50000, steps: 1, lastEntry: 'pe6', by: 'p05', createdAt: off(-30) + ' 09:00', updatedAt: off(-20) + ' 09:00' }
    ],
    pettyEntries: [
      { id: 'pe1', tin: 'pt1', type: 'topup', amount: 150000, what: '', category: '', date: off(-20), by: 'p05', status: 'approved', keeperOk: 'p05', secondOk: '', note: 'Float for the new year', step: 1, createdAt: off(-20) + ' 09:00' },
      { id: 'pe2', tin: 'pt1', type: 'spend', kind: 'cash', taken: 18000, amount: 17550, what: 'Tea, milk and biscuits', category: 'Refreshments', date: off(-9), by: 'p02', status: 'approved', keeperOk: 'p05', secondOk: '', slipAt: off(-9) + ' 11:00', note: '', step: 2, createdAt: off(-9) + ' 10:00' },
      { id: 'pe3', tin: 'pt1', type: 'spend', kind: 'paid', taken: 0, amount: 32000, what: 'Printing the Christmas service booklets', category: 'Stationery and printing', date: off(-2), by: 'p02', status: 'waiting', keeperOk: '', secondOk: '', slipAt: off(-2) + ' 15:00', note: '', step: 0, createdAt: off(-2) + ' 15:00' },
      { id: 'pe4', tin: 'pt1', type: 'spend', kind: 'cash', taken: 20000, amount: 20000, what: 'Craft supplies for the children', category: 'Children’s ministry', date: off(-3), by: 'p04', status: 'cash-out', keeperOk: '', secondOk: '', note: '', step: 3, createdAt: off(-3) + ' 09:00' },
      { id: 'pe5', tin: 'pt1', type: 'spend', kind: 'paid', taken: 0, amount: 85000, what: 'New projector lamp', category: 'Cleaning and maintenance', date: off(-4), by: 'p02', status: 'waiting', keeperOk: 'p05', secondOk: '', slipAt: off(-4) + ' 12:00', note: 'Over the level: needs a second approver', step: 0, createdAt: off(-4) + ' 12:00' },
      { id: 'pe6', tin: 'pt2', type: 'topup', amount: 50000, what: '', category: '', date: off(-20), by: 'p05', status: 'approved', keeperOk: 'p05', secondOk: '', note: '', step: 1, createdAt: off(-20) + ' 09:00' }
    ],
    // Pastoral care (js/visits.js; off until switched on in Settings → Apps): two made-up people on the care list, one visit and one need
    care: care,
    // The Seriously ill list's small records (decision D3), made from the entries by the app's own rule, so the two never disagree
    careIll: care.map(function (e) { var r = typeof Visits !== 'undefined' ? Visits.illRecord(e) : null; return r ? Object.assign({ id: e.id }, r) : null; }).filter(Boolean),
    visits: [{ id: 'sv1', pid: 'p19', day: off(-3), kind: 'visit', where: 'hospital', createdBy: 'p17', by: [], privacy: 1, ill: true, gid: '', writerRole: 'other', voided: false }],
    visitNotes: [{ id: 'sv1', pid: 'p19', text: 'A made-up note: we prayed together.', privacy: 1, createdBy: 'p17', writerRole: 'other', gid: '', about: '' }],
    careTeam: [{ id: 'p17', since: off(-120), trained: off(-110), check: off(-100), renew: off(260), state: 'active' }],
    careRounds: [{ id: off(0).slice(0, 7), week: off(7), rows: { p24: { name: 'Elsa van der Merwe', addr: '', area: 'Hilltop', place: '' } }, done: {} }],
    visitPlaces: [{ id: 'sp1', name: 'Mercy Hospital (made up)', kind: 'hospital' }],
    // The counts the overview, the graphs and the map read (js/visits.js; each is one small record): each household's last visit, and a month's visits by kind
    careTally: [{ id: 'last', v: 'sv1', h: { p19: off(-3), p24: off(-20), p10: off(-45), p14: off(-300) } }].concat([0, 1, 2, 3, 4, 5].map(function (k) {
      return { id: ymAgo(k), v: 'sv1', n: { visit: 9 - k, hospital: 3, call: 4 + (k % 3), prayer: 2, communion: k % 2 ? 0 : 3 }, by: { p17: 12 - k, p02: 3 } };
    })),
    careStats: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(function (k) {
      return { id: ymAgo(k), ym: ymAgo(k), people: { 1: 0, 2: 2, 3: 1, 4: 2 }, visits: 18 - (k % 4), kinds: { visit: 9, hospital: 3, call: 4, prayer: 2 }, onTime: 90, contacts: 2, overdue: 0, needs: 3, needsMet: 100, communions: 3, bereave: 1, bereaveOn: 100, load5: 0, joined: 1, left: k % 3 === 0 ? 1 : 0, help: 3 };
    }),
    careNeeds: [{ id: 'sn1', pid: 'p24', kind: 'meal', text: 'A meal on Thursday', who: 'p17', by: off(3), done: false, createdBy: 'p02', gid: '' }],
    eventSignups: [{ id: 'ev1_p14', eventId: 'ev1', by: 'p14', people: ['p14', 'p15'], names: ['Tim Jacobs', 'Clare Jacobs'], guests: 1, email: '', lang: 'en', mailed: [], createdAt: off(-2) + ' 10:00', updatedAt: off(-2) + ' 10:00' }]
  };
  function communitySample(part) {
    var D = 864e5, t = Date.now(), at = function (d) { return off(d) + ' 09:00'; };
    var item = function (id, d, x) { return Object.assign({ id: id, body: '', personId: '', name: '', status: 'live', endsAt: t + (30 + d) * D, renews: 0, note: '', by: x.status === 'waiting' ? '' : 'Linda', decidedAt: x.status === 'waiting' ? 0 : t + d * D, doneAt: 0, reports: [], createdAt: at(d), updatedAt: at(d) }, x); };
    if (part === 'board') return [
      item('bn1', -6, { kind: 'need', title: 'I need a plumber', body: 'Our geyser is leaking. Can anyone recommend a reliable plumber in Howick?', personId: 'p14', name: 'Tim', phone: '' }),
      item('bn2', -4, { kind: 'offer', title: 'Lifts to the 10am from Hilton', body: 'I drive past Hilton College every Sunday and have three empty seats.', personId: 'p17', name: 'Megan', phone: '' }),
      item('bn3', -2, { kind: 'thanks', title: 'Thank you for the meals!', body: 'To everyone who brought meals after our operation – we felt so loved. Thank you.', personId: 'p15', name: 'Clare', phone: '' }),
      item('bn4', -1, { kind: 'notice', title: 'Lost: a blue umbrella', body: 'Left in the hall after the 10am service last Sunday.', personId: 'p20', name: 'Kavi', phone: '' }),
      item('bn5', 0, { kind: 'offer', title: 'Free to a good home: kittens', body: 'Two playful kittens, 10 weeks old, litter-trained.', personId: 'p19', name: 'Sam', phone: '', status: 'waiting', endsAt: t + 30 * D })
    ];
    return [
      item('mk1', -5, { kind: 'sale', title: 'Pine bookshelf', body: 'Five shelves, 1.8 m tall. Collect in Merrivale.', personId: 'p27', name: 'Ruth', price: 450, offer: true, condition: 'good', category: 'furniture', area: 'Merrivale', photos: 0, thumb: '' }),
      item('mk2', -3, { kind: 'free', title: 'Baby clothes, 0–6 months', body: 'A big bag of clean baby clothes – boys and girls.', personId: 'p18', name: 'David', price: 0, offer: false, condition: 'good', category: 'children', area: 'Howick', photos: 0, thumb: '' }),
      item('mk3', -2, { kind: 'wanted', title: 'Bicycle for a 10-year-old', body: 'Looking for a second-hand bicycle for our son.', personId: 'p25', name: 'Faith', price: 800, offer: false, condition: 'good', category: 'children', area: 'Hilton', photos: 0, thumb: '' }),
      item('mk4', -1, { kind: 'sale', title: 'Children’s Bible storybooks', body: 'Set of 6, hardly read.', personId: 'p23', name: 'Johan', price: 120, offer: false, condition: 'likenew', category: 'books', area: 'Howick', photos: 0, thumb: '' }),
      item('mk5', 0, { kind: 'sale', title: 'Electric kettle', body: '1.7 litre, works perfectly.', personId: 'p09', name: 'Anja', price: 150, offer: false, condition: 'good', category: 'household', area: 'Howick', photos: 0, thumb: '', status: 'waiting', endsAt: t + 30 * D })
    ];
  }
}

/* Made-up churches for the demo's prayer circle and "pay for another church" (js/mod-support.js). No real churches.
 * Once Church & Trellis opens to other churches, the real list comes from Church & Trellis's office (TARGET.md section 10). */
// Answers to prayer as other churches share them (shown in the demo only while sharing is switched on; js/mod-support.js gives them this week's dates)
var SampleThanks = [
  { id: '0000000d0001', discreet: false, title: 'Hope Chapel', place: 'Mangochi, Malawi', region: 'East Africa', point: 'Clean water for the village borehole', state: 'yes', thanks: 'The borehole is pumping again. Thank you for praying with us.' },
  { id: '0000000d0002', discreet: true, title: '', place: '', region: 'East Asia', point: 'That we would keep meeting and keep growing', state: 'part', thanks: 'We are still meeting, and two more families have joined.' }
];
var SampleChurches = [
  { id: 'demo-ch-1', where: { lat: -14.48, lng: 35.26 }, name: 'Hope Chapel', town: 'Mangochi', country: 'MW', countryName: 'Malawi', continent: 'Africa', card: { place: 'Mangochi', points: ['Clean water for the village borehole, which broke in October', 'Our three new Sunday-school teachers'], needsHelp: true } },
  { id: 'demo-ch-2', where: { lat: -37.56, lng: 143.85 }, name: 'St Andrew’s', town: 'Ballarat', country: 'AU', countryName: 'Australia', continent: 'Oceania', card: { points: ['Young families moving into the new estate near the church', 'Wisdom as we look for a youth worker'] } },
  { id: 'demo-ch-3', name: 'Grace Fellowship', town: 'Kano', country: 'NG', countryName: 'Nigeria', continent: 'Africa', card: { points: ['Safety as we gather on Sundays', 'Courage and joy for believers who are new to the faith'], needsHelp: true } },
  { id: 'demo-ch-4', where: { lat: 39.76, lng: -84.19 }, name: 'Riverside Community Church', town: 'Dayton', country: 'US', countryName: 'United States', continent: 'Americas', card: { points: ['Our food pantry, which now serves 200 families a week'] } },
  { id: 'demo-ch-5', where: { lat: -29.82, lng: 27.26 }, name: 'Bethel Church', town: 'Mafeteng', country: 'LS', countryName: 'Lesotho', continent: 'Africa', card: { points: ['Rain for the farmers in our district', 'Our pastor, who walks to three villages each month'], needsHelp: true } },
  { id: 'demo-ch-6', name: 'House church', town: '', country: 'CN', countryName: 'China', continent: 'Asia', card: { discreet: true, points: ['Wisdom for the leaders', 'That we would keep meeting and keep growing'] } }
];
