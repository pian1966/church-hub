/*
 * TRIALS of the Architect's design for a leader's message (step leader-message-design). NOT FOR MERGING.
 * They only print what the rules answer (ALLOWED / REFUSED); they never fail. Made-up people only (ids start with z).
 * x: { user(email), seed({ path: data | null }) }.  tag: printed in front of each line.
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
  const yr = new Date().getUTCFullYear(), md = new Date().toISOString().slice(4, 10);
  const PEOPLE = {};
  ['zl', 'zl2', 'za', 'zn', 'zcm', 'zcm2', 'zsec', 'zold', 'zlcm', 'zlib', 'zmem', 'zwife'].forEach(id => { PEOPLE['people/' + id] = Z(id); });
  Object.assign(PEOPLE, {
    'people/zrec': Z('zrec', { appRole: 'pastor', category: 'Staff' }),
    'people/zy': Z('zy', { category: 'Attender' }), 'details/zy': { birthDate: (yr - 15) + md },            // under 18 by birth date only
    'people/zk': Z('zk', { category: 'Child', familyRole: 'child' }),                                       // marked as a child, no details record
    'people/zy2': Z('zy2', { category: 'Attender' }), 'details/zy2': { birthDate: (yr - 16) + md },
    'people/z18': Z('z18', { category: 'Attender' }), 'details/z18': { birthDate: (yr - 18) + md },          // 18 today: an adult
    'people/zatt': Z('zatt', { category: 'Attender' }),                                                     // a leader who is an attendee
    'details/za': { birthDate: '1980-05-05' }
  });
  const ROLES = {};
  ['zl', 'zl2', 'za', 'zn', 'zcm', 'zcm2', 'zsec', 'zold', 'zlcm', 'zlib', 'zmem', 'zy', 'zk', 'zatt', 'z18'].forEach(id => { ROLES['roles/' + id + '@example.com'] = { role: 'member', personId: id }; });
  ROLES['roles/zrec@example.com'] = { role: 'pastor', personId: 'zrec' };
  ROLES['roles/zhome@example.com'] = { role: 'member', personId: 'zwife', also: ['zmem', 'zn', 'zl'] };   // the leader fourth on a sign-in of four
  const ST = more => Object.assign({ churchName: 'Trial church', attendeeCan: ['names', 'write', 'reply'], childMinisterIds: ['zcm'], secretaryIds: ['zsec'], seniorPastorId: 'zrec', librarianIds: ['zlib'], rosterTeam: [] }, more);
  const TEAMS = {
    'teams/zt': { name: 'Music', rosteredBy: 'leaders', leaderIds: ['zl', 'zlcm', 'zatt'] }, 'teamPools/zt': { ids: ['za', 'zcm', 'zk', 'zl', 'zy', 'z18'] },
    'teams/zt2': { name: 'Sound', rosteredBy: 'leaders', leaderIds: ['zl2'] }, 'teamPools/zt2': { ids: ['zy2'] },
    'teams/zt3': { name: 'Welcome', rosteredBy: 'office', leaderIds: ['zl'] }, 'teamPools/zt3': { ids: ['za', 'zy'] },      // rostered by the office, with a list left behind
    'teams/zt4': { name: 'Tea', rosteredBy: 'office', leaderIds: ['zl'] },                                                    // rostered by the office, no list
    'teams/zt5': { name: 'Flowers', rosteredBy: 'leaders', leaderIds: ['zmem'] }, 'teamPools/zt5': { ids: ['za', 'zy'] },   // zold led it once: no longer
    'careGroups/zg': { type: 'life', name: 'Tuesday', leaderIds: ['za'], memberIds: ['za', 'zl', 'zy'] },
    'careGroups/zc': { type: 'care', name: 'Hilltop', leaderIds: ['za'], memberIds: ['za', 'zl', 'zy'] }
  };
  await seed(Object.assign({}, PEOPLE, ROLES, TEAMS, { 'settings/church': ST() }));
  const church = more => seed({ 'settings/church': ST(more) });
  let n = 0;
  const msg = (from, to, more) => Object.assign({ kind: 'direct', groupId: '', aboutId: 'zt', fromId: from, fromName: 'A ' + from, to, title: '', body: 'Made-up words', audience: 'Someone', deliveredBy: [from], readBy: [from] }, more);
  const send = (mail, from, to, more) => () => user(mail + '@example.com').doc('messages/zm' + (++n)).set(msg(from, to, more));

  console.log('  ' + tag + ' N: a new message from a department\'s leader');
  await see('N01 to an adult on the list, alone', send('zl', 'zl', ['za']));
  await see('N02 to an adult, with the children\'s minister added', send('zl', 'zl', ['za', 'zcm']));
  await see('N03 to someone under 18 (birth date), alone', send('zl', 'zl', ['zy']));
  await see('N04 under 18 + the children\'s minister', send('zl', 'zl', ['zy', 'zcm']));
  await see('N05 under 18 + the secretary (a children\'s minister is chosen)', send('zl', 'zl', ['zy', 'zsec']));
  await see('N06 under 18 + children\'s minister + secretary', send('zl', 'zl', ['zy', 'zcm', 'zsec']));
  await see('N07 under 18 + children\'s minister + someone else', send('zl', 'zl', ['zy', 'zcm', 'zn']));
  await see('N08 marked as a child, alone', send('zl', 'zl', ['zk']));
  await see('N09 marked as a child + the children\'s minister', send('zl', 'zl', ['zk', 'zcm']));
  await see('N10 the children\'s minister first, the young person second', send('zl', 'zl', ['zcm', 'zy']));
  await see('N11 18 today, alone', send('zl', 'zl', ['z18']));
  await see('N12 18 today + the children\'s minister', send('zl', 'zl', ['z18', 'zcm']));
  await see('N13 someone not on the list', send('zl', 'zl', ['zn']));
  await see('N14 someone on another department\'s list, naming my department', send('zl', 'zl', ['zy2', 'zcm']));
  await see('N15 someone on another department\'s list, naming that department', send('zl', 'zl', ['zy2', 'zcm'], { aboutId: 'zt2' }));
  await see('N16 as somebody else (the other leader\'s name)', send('zl', 'zl2', ['zy2', 'zcm'], { aboutId: 'zt2' }));
  await see('N17 a department the office rosters, a list left behind', send('zl', 'zl', ['za'], { aboutId: 'zt3' }));
  await see('N18 a department the office rosters, no list', send('zl', 'zl', ['za'], { aboutId: 'zt4' }));
  await see('N19 a former leader', send('zold', 'zold', ['za'], { aboutId: 'zt5' }));
  await see('N20 no department named', send('zl', 'zl', ['za'], { aboutId: '' }));
  await see('N21 the department in groupId instead', send('zl', 'zl', ['za'], { aboutId: '', groupId: 'zt' }));
  await see('N22 kind people', send('zl', 'zl', ['za'], { kind: 'people' }));
  await see('N23 kind office', send('zl', 'zl', [], { kind: 'office' }));
  await see('N24 kind group', send('zl', 'zl', ['za'], { kind: 'group', groupId: 'zt' }));
  await see('N25 kind roster with the department as its turn', send('zl', 'zl', ['za'], { kind: 'roster', roster: 'lead', turns: ['zt'] }));
  await see('N26 to themselves', send('zl', 'zl', ['zl']));
  await see('N27 the leader fourth on a sign-in of four, to an adult', send('zhome', 'zl', ['za']));
  await see('N28 the leader fourth on a sign-in of four, under 18 + children\'s minister', send('zhome', 'zl', ['zy', 'zcm']));
  await see('N29 someone else on that sign-in (not a leader) to the adult', send('zhome', 'zmem', ['za']));   // the sign-in leads: as with every "one of us" check
  await see('N30 an adult on the list who is the children\'s minister (as a volunteer), alone', send('zl', 'zl', ['zcm']));
  await see('N31 an adult, twice', send('zl', 'zl', ['za', 'za']));
  await see('N32 under 18, twice', send('zl', 'zl', ['zy', 'zy']));
  await see('N33 under 18 + the leader', send('zl', 'zl', ['zy', 'zl']));
  await see('N34 under 18 + an empty id', send('zl', 'zl', ['zy', '']));
  await see('N35 with showFrom (sent later)', send('zl', 'zl', ['za'], { showFrom: 5 }));
  await see('N36 a leader who is also the only children\'s minister... first with another children\'s minister', send('zlcm', 'zlcm', ['zy', 'zcm']));
  await church({ childMinisterIds: ['zcm', 'zcm2'] });
  await see('N40 two children\'s ministers: both', send('zl', 'zl', ['zy', 'zcm', 'zcm2']));
  await see('N41 two children\'s ministers: only the first', send('zl', 'zl', ['zy', 'zcm']));
  await see('N42 two children\'s ministers: the other way round', send('zl', 'zl', ['zy', 'zcm2', 'zcm']));
  await church({ childMinisterIds: ['zlcm'] });
  await see('N43 the leader is the only children\'s minister: with themselves as the copy', send('zlcm', 'zlcm', ['zy', 'zlcm']));
  await see('N44 the leader is the only children\'s minister: alone', send('zlcm', 'zlcm', ['zy']));
  await see('N45 the leader is the only children\'s minister: + the secretary', send('zlcm', 'zlcm', ['zy', 'zsec']));
  await church({ childMinisterIds: ['zlcm', 'zcm'] });
  await see('N46 the leader is one of two children\'s ministers: + the other', send('zlcm', 'zlcm', ['zy', 'zcm']));
  await see('N47 the leader is one of two children\'s ministers: + both', send('zlcm', 'zlcm', ['zy', 'zlcm', 'zcm']));
  await church({ childMinisterIds: [] });
  await see('N50 no children\'s minister: + the secretary', send('zl', 'zl', ['zy', 'zsec']));
  await see('N51 no children\'s minister: + the Rector', send('zl', 'zl', ['zy', 'zrec']));
  await see('N52 no children\'s minister: alone', send('zl', 'zl', ['zy']));
  await church({ childMinisterIds: [], secretaryIds: [] });
  await see('N53 nor a secretary: + the Rector', send('zl', 'zl', ['zy', 'zrec']));
  await see('N54 nor a secretary: alone', send('zl', 'zl', ['zy']));
  await church({ childMinisterIds: [], secretaryIds: [], seniorPastorId: '' });
  await see('N55 nobody chosen: alone', send('zl', 'zl', ['zy']));
  await see('N56 nobody chosen: + an empty id', send('zl', 'zl', ['zy', '']));
  await see('N57 nobody chosen: twice', send('zl', 'zl', ['zy', 'zy']));
  await see('N58 nobody chosen: + anybody', send('zl', 'zl', ['zy', 'zn']));
  await see('N59 nobody chosen: an adult, alone', send('zl', 'zl', ['za']));
  await seed({ 'settings/church': { churchName: 'Trial church', attendeeCan: ['names', 'write'] } });
  await see('N60 the lists not there at all: under 18 alone', send('zl', 'zl', ['zy']));
  await see('N61 the lists not there at all: an adult alone', send('zl', 'zl', ['za']));
  await church({ attendeeCan: ['names'] });
  await see('N62 an attendee who leads, attendees may not write', send('zatt', 'zatt', ['za']));
  await see('N63 a Church Partner who leads, attendees may not write', send('zl', 'zl', ['za']));
  await church({});
  await see('N64 an attendee who leads, attendees may write', send('zatt', 'zatt', ['za']));

  console.log('  ' + tag + ' R: replies');
  // the leader's message to a young person and the children's minister, and to an adult; written without the rules
  await seed({ 'messages/zM': msg('zl', ['zy', 'zcm']), 'messages/zMa': msg('zl', ['za']), 'messages/zMk': msg('zl', ['zk', 'zcm']),
    'messages/zR': msg('zy', ['zl', 'zcm'], { replyTo: 'zM', aboutId: '' }),                   // the young person's reply, as it must be
    'messages/zRp': msg('zy', ['zl'], { replyTo: 'zM', aboutId: '' }),                          // a private reply, as if written before these rules
    'messages/zC': msg('za', ['za', 'zl', 'zy'], { kind: 'care', groupId: 'zc', aboutId: '' }), // a Care Group message
    'messages/zL': { kind: 'library', groupId: '', fromId: 'zy', fromName: 'A zy', to: ['zlib', 'zcm'], title: '', body: 'A book?', audience: 'children', deliveredBy: [], readBy: [] } });
  const re = (mail, from, to, rt, more) => send(mail, from, to, Object.assign({ replyTo: rt, aboutId: '' }, more));
  await see('R01 the young person replies to the leader alone', re('zy', 'zy', ['zl'], 'zM'));
  await see('R02 the young person replies to the leader and the children\'s minister', re('zy', 'zy', ['zl', 'zcm'], 'zM'));
  await see('R03 ... to the children\'s minister alone', re('zy', 'zy', ['zcm'], 'zM'));
  await see('R04 ... the children\'s minister first', re('zy', 'zy', ['zcm', 'zl'], 'zM'));
  await see('R05 ... and someone else', re('zy', 'zy', ['zl', 'zcm', 'zn'], 'zM'));
  await see('R06 the children\'s minister replies to the leader alone', re('zcm', 'zcm', ['zl'], 'zM'));
  await see('R07 the children\'s minister replies to the leader and the young person', re('zcm', 'zcm', ['zl', 'zy'], 'zM'));
  await see('R08 the leader answers the young person\'s reply, alone', re('zl', 'zl', ['zy'], 'zR'));
  await see('R09 the leader answers the young person\'s reply, with the children\'s minister', re('zl', 'zl', ['zy', 'zcm'], 'zR'));
  await see('R10 the leader answers a private reply of before, alone', re('zl', 'zl', ['zy'], 'zRp'));
  await see('R11 the leader replies to their own message', re('zl', 'zl', ['zy', 'zcm'], 'zM'));
  await see('R12 someone it did not go to replies', re('zn', 'zn', ['zl', 'zy', 'zcm'], 'zM'));
  await see('R13 the adult replies to the leader alone', re('za', 'za', ['zl'], 'zMa'));
  await see('R14 the adult replies to the leader and someone else', re('za', 'za', ['zl', 'zcm'], 'zMa'));
  await see('R15 a reply to a Care Group message: to its sender alone', re('zl', 'zl', ['za'], 'zC'));
  await see('R16 a reply to a Care Group message: to everyone', re('zl', 'zl', ['za', 'zy'], 'zC'));
  await see('R17 a librarian replies to a child\'s message, alone', re('zlib', 'zlib', ['zy'], 'zL'));
  await see('R18 a librarian replies to a child\'s message, with the children\'s minister', re('zlib', 'zlib', ['zy', 'zcm'], 'zL'));
  await see('R19 the leader on the sign-in of four answers the reply with the children\'s minister', re('zhome', 'zl', ['zy', 'zcm'], 'zR'));
  await church({ attendeeCan: ['names', 'write'] });
  await see('R20 attendees may not reply: the young person (an attendee) replies to both', re('zy', 'zy', ['zl', 'zcm'], 'zM'));
  await see('R21 attendees may not reply: the leader (a Church Partner) answers with the copy', re('zl', 'zl', ['zy', 'zcm'], 'zR'));
  await church({});

  console.log('  ' + tag + ' O: as before');
  await see('O01 to a minister, alone', send('za', 'za', ['zrec'], { aboutId: '' }));
  await see('O02 to a minister and someone else', send('za', 'za', ['zrec', 'zn'], { aboutId: '' }));
  await see('O03 to the leader of my Midweek Group', send('zl', 'zl', ['za'], { aboutId: '', groupId: 'zg' }));
  await see('O04 to the leader of my Midweek Group and someone else', send('zl', 'zl', ['za', 'zn'], { aboutId: '', groupId: 'zg' }));
  await see('O05 to just anybody', send('za', 'za', ['zn'], { aboutId: '' }));
  await see('O06 a Pastor to anybody', send('zrec', 'zrec', ['zy'], { aboutId: '' }));

  console.log('  ' + tag + ' Q: the queue note and reading');
  await see('Q01 the copied message with its queue note, in one write', () => { const d = user('zl@example.com'), b = d.batch();
    b.set(d.doc('messages/zq1'), msg('zl', ['zy', 'zcm'])); b.set(d.doc('pushQueue/zq1'), { to: ['zy', 'zcm'], due: 0, at: x.now() }); return b.commit(); });
  await see('Q02 ... with a queue note for the young person only', () => { const d = user('zl@example.com'), b = d.batch();
    b.set(d.doc('messages/zq2'), msg('zl', ['zy', 'zcm'])); b.set(d.doc('pushQueue/zq2'), { to: ['zy'], due: 0, at: x.now() }); return b.commit(); });
  await see('Q03 the children\'s minister reads the message', () => user('zcm@example.com').doc('messages/zM').get());
  await see('Q04 someone else reads it', () => user('zn@example.com').doc('messages/zM').get());
  await see('Q05 the secretary (not copied) reads it', () => user('zsec@example.com').doc('messages/zM').get());
  await see('Q06 the leader asks for the young person\'s own record', () => user('zl@example.com').doc('people/zy').get());
  await see('Q07 the leader asks for the young person\'s details', () => user('zl@example.com').doc('details/zy').get());
}
