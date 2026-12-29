/*
 * TRIALS of the Architect's design for a leader's message (step leader-message-design). NOT FOR MERGING.
 * They only print what the rules answer (ALLOWED / REFUSED); they never fail. Made-up people only (ids start with z).
 * The message: kind direct, about 'turn', aboutId = a scheduled position of the person, groupId = the group that also gets it ('' for an adult).
 * x: { user(email), seed({ path: data | null }), now() }.  tag: printed in front of each line.
 */
export default async function (x, tag) {
  const { user, seed } = x;
  let slow = 0;
  const see = async (label, fn) => {
    let r;
    if (slow > 1) { console.log('    ' + tag + ' ' + label + ': NOT TRIED'); return; }
    try { await Promise.race([fn(), new Promise((_, no) => setTimeout(() => no({ code: 'NO ANSWER in 25 s' }), 25000))]); r = 'ALLOWED'; }
    catch (e) { r = 'REFUSED' + (e && e.code && e.code !== 'permission-denied' ? ' (' + e.code + ')' : ''); if (e && e.code === 'NO ANSWER in 25 s') slow++; }
    console.log('    ' + tag + ' ' + label + ': ' + r);
  };
  const Z = (id, more) => Object.assign({ firstName: 'A', lastName: id, familyRole: 'adult', category: 'Church Partner', active: true }, more);
  const yr = new Date().getUTCFullYear(), md = new Date().toISOString().slice(4, 10), ym = new Date().toISOString().slice(0, 7);
  const PEOPLE = {};
  ['zl', 'zl2', 'za', 'zn', 'zcm', 'zcm2', 'zsec', 'zold', 'zlcm', 'zlib', 'zmem', 'zwife', 'zpar'].forEach(id => { PEOPLE['people/' + id] = Z(id); });
  Object.assign(PEOPLE, {
    'people/zrec': Z('zrec', { appRole: 'pastor', category: 'Staff' }),
    'people/zy': Z('zy', { category: 'Attender' }), 'details/zy': { birthDate: (yr - 15) + md },            // under 18 by birth date only
    'people/zk': Z('zk', { category: 'Child', familyRole: 'child' }),                                       // marked as a child, no details record
    'people/zy2': Z('zy2', { category: 'Attender' }), 'details/zy2': { birthDate: (yr - 16) + md },
    'people/zy3': Z('zy3', { category: 'Attender' }), 'details/zy3': { birthDate: (yr - 14) + md },          // the child of zpar, on zpar's sign-in
    'people/z18': Z('z18', { category: 'Attender' }), 'details/z18': { birthDate: (yr - 18) + md },          // 18 today: an adult
    'people/zatt': Z('zatt', { category: 'Attender' }),                                                     // a leader who is an attendee
    'details/za': { birthDate: '1980-05-05' }
  });
  const ROLES = {};
  ['zl', 'zl2', 'za', 'zn', 'zcm', 'zcm2', 'zsec', 'zold', 'zlcm', 'zlib', 'zmem', 'zy', 'zk', 'zatt', 'z18'].forEach(id => { ROLES['roles/' + id + '@example.com'] = { role: 'member', personId: id }; });
  ROLES['roles/zrec@example.com'] = { role: 'pastor', personId: 'zrec' };
  ROLES['roles/zhome@example.com'] = { role: 'member', personId: 'zwife', also: ['zmem', 'zn', 'zl'] };   // the leader fourth on a sign-in of four
  ROLES['roles/zpar@example.com'] = { role: 'member', personId: 'zpar', also: ['zy3'] };                  // a parent and a child on one sign-in
  const ST = more => Object.assign({ churchName: 'Trial church', attendeeCan: ['names', 'write'], childMinisterIds: ['zcm'], secretaryIds: ['zsec'], seniorPastorId: 'zrec', librarianIds: ['zlib'], rosterTeam: [] }, more);
  const turn = (pid, team, more) => Object.assign({ serviceId: 'zs', positionId: 'zp', personId: pid, status: 'accepted', source: 'manual', state: 'published', periodId: ym, teamId: team }, more);
  const TEAMS = {
    'teams/zt': { name: 'Music', rosteredBy: 'leaders', leaderIds: ['zl', 'zlcm', 'zatt', 'zrec'] },
    'teams/zt2': { name: 'Sound', rosteredBy: 'leaders', leaderIds: ['zl2'] },
    'teams/zt3': { name: 'Welcome', rosteredBy: 'office', leaderIds: ['zl'] },                              // rostered by the church office
    'teams/zt5': { name: 'Flowers', rosteredBy: 'leaders', leaderIds: ['zmem'] },                           // zold led it once: no longer
    'assignments/ta': turn('za', 'zt'), 'assignments/ty': turn('zy', 'zt'), 'assignments/tk': turn('zk', 'zt'), 'assignments/t18': turn('z18', 'zt'), 'assignments/tcm': turn('zcm', 'zt'),
    'assignments/tl': turn('zl', 'zt'), 'assignments/ty3': turn('zy3', 'zt'), 'assignments/ty2': turn('zy2', 'zt2'), 'assignments/to3a': turn('za', 'zt3'), 'assignments/to3y': turn('zy', 'zt3'),
    'assignments/tdraft': turn('zy', 'zt', { state: 'draft' }), 'assignments/tdrafta': turn('za', 'zt', { state: 'draft' }), 'assignments/tdecl': turn('zy', 'zt', { status: 'declined' }),
    'assignments/told': turn('za', 'zt5'), 'assignments/tgone': turn('za', 'zgone'), 'assignments/tempty': turn('', 'zt'),
    'assignments/tnostate': { serviceId: 'zs', positionId: 'zp', personId: 'za', status: 'accepted', teamId: 'zt' },
    'assignments/tnoteam': { serviceId: 'zs', positionId: 'zp', personId: 'za', status: 'accepted', state: 'published' },
    'careGroups/zg': { type: 'life', name: 'Tuesday', leaderIds: ['za'], memberIds: ['za', 'zl', 'zy'] },
    'careGroups/zc': { type: 'care', name: 'Hilltop', leaderIds: ['za'], memberIds: ['za', 'zl', 'zy'] }
  };
  await seed(Object.assign({}, PEOPLE, ROLES, TEAMS, { 'settings/church': ST() }));
  const church = more => seed({ 'settings/church': ST(more) });
  let n = 0;
  const base = (from, to, more) => Object.assign({ kind: 'direct', groupId: '', fromId: from, fromName: 'A ' + from, to, title: '', body: 'Made-up words', audience: 'Someone', deliveredBy: [from], readBy: [from] }, more);
  const led = (from, to, t, label, more) => base(from, to, Object.assign({ about: 'turn', aboutId: t, groupId: label || '' }, more));
  const put = (mail, m) => () => user(mail + '@example.com').doc('messages/zm' + (++n)).set(m);
  const L = (to, t, label, more) => put('zl', led('zl', to, t, label, more));

  console.log('  ' + tag + ' N: a new message from a department\'s leader');
  await see('N01 to an adult with a place in my department, alone', L(['za'], 'ta'));
  await see('N02 to an adult, with the children\'s minister added', L(['za', 'zcm'], 'ta'));
  await see('N02b ... and labelled as copied', L(['za', 'zcm'], 'ta', 'children'));
  await see('N02c an adult alone, labelled as copied', L(['za'], 'ta', 'children'));
  await see('N03 to someone under 18 (birth date), alone', L(['zy'], 'ty'));
  await see('N03b under 18 alone, labelled as copied', L(['zy'], 'ty', 'children'));
  await see('N04 under 18 + the children\'s minister, labelled', L(['zy', 'zcm'], 'ty', 'children'));
  await see('N04b under 18 + the children\'s minister, no label', L(['zy', 'zcm'], 'ty'));
  await see('N04c under 18 + the children\'s minister, the wrong label', L(['zy', 'zcm'], 'ty', 'secretary'));
  await see('N04d the children\'s minister first, the young person second', L(['zcm', 'zy'], 'ty', 'children'));
  await see('N05 under 18 + the secretary (a children\'s minister is chosen)', L(['zy', 'zsec'], 'ty', 'secretary'));
  await see('N06 under 18 + children\'s minister + secretary', L(['zy', 'zcm', 'zsec'], 'ty', 'children'));
  await see('N07 under 18 + children\'s minister + someone else', L(['zy', 'zcm', 'zn'], 'ty', 'children'));
  await see('N08 marked as a child, alone', L(['zk'], 'tk'));
  await see('N09 marked as a child + the children\'s minister', L(['zk', 'zcm'], 'tk', 'children'));
  await see('N10 a place they said no to: under 18 + children\'s minister', L(['zy', 'zcm'], 'tdecl', 'children'));
  await see('N11 18 today, alone', L(['z18'], 't18'));
  await see('N12 18 today + the children\'s minister', L(['z18', 'zcm'], 't18', 'children'));
  await see('N13 somebody else, naming the adult\'s place', L(['zn'], 'ta'));
  await see('N13b the adult and somebody else, naming the adult\'s place', L(['za', 'zn'], 'ta'));
  await see('N14 a place in a department I don\'t lead', L(['zy2', 'zcm'], 'ty2', 'children'));
  await see('N15 as somebody else (that department\'s leader)', put('zl', led('zl2', ['zy2', 'zcm'], 'ty2', 'children')));
  await see('N17 a department the church office rosters: an adult', L(['za'], 'to3a'));
  await see('N17b a department the church office rosters: under 18 alone', L(['zy'], 'to3y'));
  await see('N17c a department the church office rosters: under 18 + children\'s minister', L(['zy', 'zcm'], 'to3y', 'children'));
  await see('N19 a former leader', put('zold', led('zold', ['za'], 'told')));
  await see('N20 no place named', put('zl', base('zl', ['za'], { about: 'turn' })));
  await see('N20b an empty place id', L(['za'], ''));
  await see('N20c a place that isn\'t there', L(['za'], 'tnone'));
  await see('N20d a place nobody is on', L([''], 'tempty'));
  await see('N21 a draft place: an adult', L(['za'], 'tdrafta'));
  await see('N21b a draft place: under 18 + children\'s minister', L(['zy', 'zcm'], 'tdraft', 'children'));
  await see('N21c a place from before drafts (no state)', L(['za'], 'tnostate'));
  await see('N21d a place with no department', L(['za'], 'tnoteam'));
  await see('N21e a place whose department is gone', L(['za'], 'tgone'));
  await see('N22 kind people, about a place', put('zl', led('zl', ['za'], 'ta', '', { kind: 'people' })));
  await see('N23 kind roster, about a place', put('zl', led('zl', ['za'], 'ta', '', { kind: 'roster', roster: 'lead', turns: ['ta'] })));
  await see('N24 the same words without "about" (an ordinary direct message)', put('zl', base('zl', ['za'], { aboutId: 'ta' })));
  await see('N26 their own place, to themselves', L(['zl'], 'tl'));
  await see('N27 the leader fourth on a sign-in of four, to an adult', put('zhome', led('zl', ['za'], 'ta')));
  await see('N28 the leader fourth on a sign-in of four, under 18 + children\'s minister', put('zhome', led('zl', ['zy', 'zcm'], 'ty', 'children')));
  await see('N29 someone else on that sign-in (not a leader) to the adult', put('zhome', led('zmem', ['za'], 'ta')));
  await see('N30 the children\'s minister\'s own place (as a volunteer), alone', L(['zcm'], 'tcm'));
  await see('N31 an adult, twice', L(['za', 'za'], 'ta'));
  await see('N32 under 18, twice', L(['zy', 'zy'], 'ty', 'children'));
  await see('N33 under 18 + the leader', L(['zy', 'zl'], 'ty', 'children'));
  await see('N34 under 18 + an empty id', L(['zy', ''], 'ty', 'children'));
  await see('N34b under 18 + children\'s minister + an empty id', L(['zy', 'zcm', ''], 'ty', 'children'));
  await see('N34c under 18 + children\'s minister twice', L(['zy', 'zcm', 'zcm'], 'ty', 'children'));
  await see('N35 with showFrom (sent later)', L(['za'], 'ta', '', { showFrom: 5 }));
  await see('N35b with replyTo', L(['za'], 'ta', '', { replyTo: 'zm1' }));
  await see('N36 a Pastor who leads the department, about a place: under 18 alone', put('zrec', led('zrec', ['zy'], 'ty')));
  await see('N36b a Pastor who leads the department, about a place: under 18 + children\'s minister', put('zrec', led('zrec', ['zy', 'zcm'], 'ty', 'children')));
  await see('N36c a Pastor, an ordinary direct message to the young person (as today)', put('zrec', base('zrec', ['zy'])));
  await see('N37 a parent\'s child on the parent\'s sign-in: + children\'s minister', L(['zy3', 'zcm'], 'ty3', 'children'));
  await church({ childMinisterIds: ['zcm', 'zcm2'] });
  await see('N40 two children\'s ministers: both', L(['zy', 'zcm', 'zcm2'], 'ty', 'children'));
  await see('N41 two children\'s ministers: only the first', L(['zy', 'zcm'], 'ty', 'children'));
  await see('N42 two children\'s ministers: the other way round', L(['zy', 'zcm2', 'zcm'], 'ty', 'children'));
  await church({ childMinisterIds: ['zlcm'] });
  const LC = (to, t, label) => put('zlcm', led('zlcm', to, t, label));
  await see('N43 the leader is the only children\'s minister: with themselves as the copy', LC(['zy', 'zlcm'], 'ty', 'children'));
  await see('N44 the leader is the only children\'s minister: alone', LC(['zy'], 'ty'));
  await see('N45 the leader is the only children\'s minister: + the secretary', LC(['zy', 'zsec'], 'ty', 'secretary'));
  await church({ childMinisterIds: ['zlcm', 'zcm'] });
  await see('N46 the leader is one of two children\'s ministers: + the other', LC(['zy', 'zcm'], 'ty', 'children'));
  await see('N47 the leader is one of two children\'s ministers: + both', LC(['zy', 'zlcm', 'zcm'], 'ty', 'children'));
  await church({ childMinisterIds: [] });
  await see('N50 no children\'s minister: + the secretary', L(['zy', 'zsec'], 'ty', 'secretary'));
  await see('N51 no children\'s minister: + the Rector', L(['zy', 'zrec'], 'ty', 'rector'));
  await see('N52 no children\'s minister: alone', L(['zy'], 'ty'));
  await church({ childMinisterIds: [], secretaryIds: [] });
  await see('N53 nor a secretary: + the Rector', L(['zy', 'zrec'], 'ty', 'rector'));
  await see('N54 nor a secretary: alone', L(['zy'], 'ty'));
  await church({ childMinisterIds: [], secretaryIds: [], seniorPastorId: '' });
  await see('N55 nobody chosen: alone', L(['zy'], 'ty'));
  await see('N55b nobody chosen: alone, labelled rector', L(['zy'], 'ty', 'rector'));
  await see('N56 nobody chosen: + an empty id', L(['zy', ''], 'ty', 'rector'));
  await see('N57 nobody chosen: twice', L(['zy', 'zy'], 'ty', 'rector'));
  await see('N58 nobody chosen: + anybody', L(['zy', 'zn'], 'ty', 'rector'));
  await see('N59 nobody chosen: an adult, alone', L(['za'], 'ta'));
  await church({ childMinisterIds: ['zy'] });
  await see('N70 the young person is the only children\'s minister: alone, labelled children', L(['zy'], 'ty', 'children'));
  await see('N71 the young person is the only children\'s minister: + the secretary', L(['zy', 'zsec'], 'ty', 'secretary'));
  await church({ childMinisterIds: ['zy', 'zcm'] });
  await see('N72 the young person is one of two children\'s ministers: + the other', L(['zy', 'zcm'], 'ty', 'children'));
  await church({ childMinisterIds: [], secretaryIds: [], seniorPastorId: 'zy' });
  await see('N73 the young person is the only one chosen at all: alone, labelled rector', L(['zy'], 'ty', 'rector'));
  await seed({ 'settings/church': { churchName: 'Trial church', attendeeCan: ['names', 'write'] } });
  await see('N60 the lists not there at all: under 18 alone', L(['zy'], 'ty'));
  await see('N61 the lists not there at all: an adult alone', L(['za'], 'ta'));
  await church({ attendeeCan: ['names'] });
  await see('N62 an attendee who leads, attendees may not write', put('zatt', led('zatt', ['za'], 'ta')));
  await see('N63 a Church Partner who leads, attendees may not write', L(['za'], 'ta'));
  await see('N63b the leader fourth on a sign-in of four, attendees may not write, under 18 + children\'s minister', put('zhome', led('zl', ['zy', 'zcm'], 'ty', 'children')));
  await church({});

  console.log('  ' + tag + ' R: replies');
  await seed({ 'messages/zM': led('zl', ['zy', 'zcm'], 'ty', 'children'), 'messages/zMa': led('zl', ['za'], 'ta'), 'messages/zM3': led('zl', ['zy3', 'zcm'], 'ty3', 'children'),
    'messages/zR': base('zy', ['zl', 'zcm'], { replyTo: 'zM' }),                   // the young person's reply, as it must be
    'messages/zRp': base('zy', ['zl'], { replyTo: 'zM' }),                          // a private reply, as if written before these rules
    'messages/zC': base('za', ['za', 'zl', 'zy'], { kind: 'care', groupId: 'zc' }), // a Care Group message
    'messages/zL': { kind: 'library', groupId: '', fromId: 'zy', fromName: 'A zy', to: ['zlib', 'zcm'], title: '', body: 'A book?', audience: 'children', deliveredBy: [], readBy: [] } });
  const re = (mail, from, to, rt, more) => put(mail, base(from, to, Object.assign({ replyTo: rt }, more)));
  await see('R01 the young person replies to the leader alone', re('zy', 'zy', ['zl'], 'zM'));
  await see('R02 the young person (an attendee; attendees may not reply) replies to the leader and the children\'s minister', re('zy', 'zy', ['zl', 'zcm'], 'zM'));
  await see('R03 ... to the children\'s minister alone', re('zy', 'zy', ['zcm'], 'zM'));
  await see('R04 ... the children\'s minister first', re('zy', 'zy', ['zcm', 'zl'], 'zM'));
  await see('R05 ... and someone else', re('zy', 'zy', ['zl', 'zcm', 'zn'], 'zM'));
  await see('R06 the children\'s minister replies to the leader alone', re('zcm', 'zcm', ['zl'], 'zM'));
  await see('R07 the children\'s minister replies to the leader and the young person', re('zcm', 'zcm', ['zl', 'zy'], 'zM'));
  await see('R08 the leader answers the young person\'s reply, alone', re('zl', 'zl', ['zy'], 'zR'));
  await see('R09 the leader answers the young person\'s reply, with the children\'s minister', re('zl', 'zl', ['zy', 'zcm'], 'zR'));
  await see('R10 the leader answers a private reply of before, alone', re('zl', 'zl', ['zy'], 'zRp'));
  await see('R11 the leader replies to their own message', re('zl', 'zl', ['zy', 'zcm'], 'zM'));
  await see('R12 someone it did not go to replies to everyone', re('zn', 'zn', ['zl', 'zy', 'zcm'], 'zM'));
  await see('R13 the adult replies to the leader alone', re('za', 'za', ['zl'], 'zMa'));
  await see('R14 the adult replies to the leader and someone else', re('za', 'za', ['zl', 'zcm'], 'zMa'));
  await see('R15 a reply to a Care Group message: to its sender alone', re('zl', 'zl', ['za'], 'zC'));
  await see('R16 a reply to a Care Group message: to everyone', re('zl', 'zl', ['za', 'zy'], 'zC'));
  await see('R17 a librarian replies to a child\'s message, alone', re('zlib', 'zlib', ['zy'], 'zL'));
  await see('R18 a librarian replies to a child\'s message, with the children\'s minister', re('zlib', 'zlib', ['zy', 'zcm'], 'zL'));
  await see('R19 the leader on the sign-in of four answers the reply with the children\'s minister', re('zhome', 'zl', ['zy', 'zcm'], 'zR'));
  await see('R22 the child on a parent\'s sign-in replies to the leader and the children\'s minister', re('zpar', 'zy3', ['zl', 'zcm'], 'zM3'));
  await see('R23 the parent on that sign-in replies in their own name to both', re('zpar', 'zpar', ['zl', 'zcm'], 'zM3'));
  await see('R24 a reply to everyone, as kind people', re('zy', 'zy', ['zl', 'zcm'], 'zM', { kind: 'people' }));
  await see('R25 a reply to everyone that calls itself about a place', re('zy', 'zy', ['zl', 'zcm'], 'zM', { about: 'turn', aboutId: 'ty', groupId: 'children' }));

  console.log('  ' + tag + ' O: as before');
  await see('O01 to a minister, alone', put('za', base('za', ['zrec'])));
  await see('O02 to a minister and someone else', put('za', base('za', ['zrec', 'zn'])));
  await see('O03 to the leader of my Midweek Group', put('zl', base('zl', ['za'], { groupId: 'zg' })));
  await see('O04 to the leader of my Midweek Group and someone else', put('zl', base('zl', ['za', 'zn'], { groupId: 'zg' })));
  await see('O05 to just anybody', put('za', base('za', ['zn'])));
  await see('O06 a Pastor to anybody', put('zrec', base('zrec', ['zy'])));
  await see('O07 a child (attendee) to the librarians and the children\'s minister', () => user('zy@example.com').doc('messages/zlib1').set({ kind: 'library', fromId: 'zy', fromName: 'A zy', to: ['zlib', 'zcm'], title: '', body: 'A book?', audience: 'children', deliveredBy: ['zy'], readBy: ['zy'] }));
  await see('O08 ... to the librarians alone', () => user('zy@example.com').doc('messages/zlib2').set({ kind: 'library', fromId: 'zy', fromName: 'A zy', to: ['zlib'], title: '', body: 'A book?', audience: '', deliveredBy: ['zy'], readBy: ['zy'] }));
  await see('O09 an adult to the librarians alone', () => user('za@example.com').doc('messages/zlib3').set({ kind: 'library', fromId: 'za', fromName: 'A za', to: ['zlib'], title: '', body: 'A book?', audience: '', deliveredBy: ['za'], readBy: ['za'] }));
  await see('O10 an adult to the librarians, labelled children', () => user('za@example.com').doc('messages/zlib4').set({ kind: 'library', fromId: 'za', fromName: 'A za', to: ['zlib'], title: '', body: 'A book?', audience: 'children', deliveredBy: ['za'], readBy: ['za'] }));

  console.log('  ' + tag + ' Q: the queue note and reading');
  await see('Q01 the copied message with its queue note, in one write', () => { const d = user('zl@example.com'), b = d.batch();
    b.set(d.doc('messages/zq1'), led('zl', ['zy', 'zcm'], 'ty', 'children')); b.set(d.doc('pushQueue/zq1'), { to: ['zy', 'zcm'], due: 0, at: x.now() }); return b.commit(); });
  await see('Q02 ... with a queue note for the young person only', () => { const d = user('zl@example.com'), b = d.batch();
    b.set(d.doc('messages/zq2'), led('zl', ['zy', 'zcm'], 'ty', 'children')); b.set(d.doc('pushQueue/zq2'), { to: ['zy'], due: 0, at: x.now() }); return b.commit(); });
  await see('Q03 the children\'s minister reads the message', () => user('zcm@example.com').doc('messages/zM').get());
  await see('Q04 someone else reads it', () => user('zn@example.com').doc('messages/zM').get());
  await see('Q05 the secretary (not copied) reads it', () => user('zsec@example.com').doc('messages/zM').get());
  await see('Q06 the leader asks for the young person\'s own record', () => user('zl@example.com').doc('people/zy').get());
  await see('Q07 the leader asks for the young person\'s details', () => user('zl@example.com').doc('details/zy').get());
  await see('Q08 the children\'s minister marks the message as read', () => user('zcm@example.com').doc('messages/zM').update({ readBy: ['zl', 'zcm'], deliveredBy: ['zl', 'zcm'] }));
  console.log('  ' + tag + ' D: deleting');
  await seed({ 'messages/zD1': led('zl', ['zy', 'zcm'], 'ty', 'children'), 'messages/zD2': base('zy', ['zl', 'zcm'], { replyTo: 'zD1' }), 'messages/zD3': led('zl', ['zy', 'zcm'], 'ty', 'children'),
    'messages/zD4': base('za', ['za', 'zl', 'zy'], { kind: 'care', groupId: 'zc' }),
    'messages/zD5': { kind: 'library', groupId: '', fromId: 'zy', fromName: 'A zy', to: ['zlib', 'zcm'], title: '', body: 'A book?', audience: 'children', deliveredBy: [], readBy: [] },
    'messages/zD6': base('zl', ['za'], { replyTo: 'zx' }) });
  const del = (mail, id) => () => user(mail + '@example.com').doc('messages/' + id).delete();
  await see('D01 the leader deletes the copied message', del('zl', 'zD1'));
  await see('D02 the young person deletes their reply to both', del('zy', 'zD2'));
  await see('D03 the children\'s minister deletes the leader\'s copied message', del('zcm', 'zD1'));
  await see('D04 a Pastor deletes a copied message', del('zrec', 'zD3'));
  await see('D05 a Care Group leader deletes their own message to the group', del('za', 'zD4'));
  await see('D06 a child deletes their own message to the librarians', del('zy', 'zD5'));
  await see('D07 an ordinary reply to one person, deleted by its sender', del('zl', 'zD6'));
  await see('D08 the leader deletes their message to an adult', del('zl', 'zMa'));
}
