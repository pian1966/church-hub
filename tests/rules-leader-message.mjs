/*
 * Church & Trellis – a department leader's message (step leader-message, 31 Dec 2026; the design's own requests, claude/leader-message-design-fable.md).
 * A leader writes, inside the app, to someone with a published place in a department they lead (about turn, aboutId: the scheduled position). Someone
 * under 18: the first of the children's ministers, the church secretary and the Senior Pastor gets it too, and so does every answer; the message says which
 * (groupId). Here: who may be written to, who must be on it, the replies, what stays as it was, reading and deleting. One list of checks, run twice so
 * firestore.rules and its copy can't drift apart:
 *   tests/rules.test.mjs             against Google's Firestore emulator (the real rules; on GitHub)
 *   tests/rules-rostering.test.js    against tests/fake-firebase.js (the copy the browser test uses; a quick test)
 * tools/rule-steps.mjs counts the steps of the dearest of each (LM, LR). x is described in tests/rules-rostering.mjs. Made-up people only (ids start with z).
 * The letters and numbers are the design's: N a new message, R a reply, O as before, Q the queue note and reading, D deleting; X were added while building.
 */
export default async function (x) {
  const { t, can, cannot, user, seed, at } = x;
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
  const ST = more => Object.assign({ churchName: 'Test church', attendeeCan: ['names', 'write'], childMinisterIds: ['zcm'], secretaryIds: ['zsec'], seniorPastorId: 'zrec', librarianIds: ['zlib'], rosterTeam: [] }, more);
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
  const put = (mail, m) => user(mail + '@example.com').doc('messages/zm' + (++n)).set(m);
  const L = (to, t, label, more) => put('zl', led('zl', to, t, label, more));
  await t('a department\'s leader writes to someone with a published place in their department: to them alone, and for someone under 18 to exactly who is responsible for children too', async () => {
    await can(L(['za'], 'ta'));   // N01 to an adult with a place in my department, alone
    await cannot(L(['za', 'zcm'], 'ta'));   // N02 to an adult, with the children's minister added
    await cannot(L(['za', 'zcm'], 'ta', 'children'));   // N02b ... and labelled as copied
    await cannot(L(['za'], 'ta', 'children'));   // N02c an adult alone, labelled as copied
    await cannot(L(['zy'], 'ty'));   // N03 to someone under 18 (birth date), alone
    await cannot(L(['zy'], 'ty', 'children'));   // N03b under 18 alone, labelled as copied
    await can(L(['zy', 'zcm'], 'ty', 'children'));   // N04 under 18 + the children's minister, labelled
    await cannot(L(['zy', 'zcm'], 'ty'));   // N04b under 18 + the children's minister, no label
    await cannot(L(['zy', 'zcm'], 'ty', 'secretary'));   // N04c under 18 + the children's minister, the wrong label
    await can(L(['zcm', 'zy'], 'ty', 'children'));   // N04d the children's minister first, the young person second
    await cannot(L(['zy', 'zsec'], 'ty', 'secretary'));   // N05 under 18 + the secretary (a children's minister is chosen)
    await cannot(L(['zy', 'zcm', 'zsec'], 'ty', 'children'));   // N06 under 18 + children's minister + secretary
    await cannot(L(['zy', 'zcm', 'zn'], 'ty', 'children'));   // N07 under 18 + children's minister + someone else
    await cannot(L(['zk'], 'tk'));   // N08 marked as a child, alone
    await can(L(['zk', 'zcm'], 'tk', 'children'));   // N09 marked as a child + the children's minister
    await can(L(['zy', 'zcm'], 'tdecl', 'children'));   // N10 a place they said no to: under 18 + children's minister
    await can(L(['z18'], 't18'));   // N11 18 today, alone
    await cannot(L(['z18', 'zcm'], 't18', 'children'));   // N12 18 today + the children's minister
    await cannot(L(['zn'], 'ta'));   // N13 somebody else, naming the adult's place
    await cannot(L(['za', 'zn'], 'ta'));   // N13b the adult and somebody else, naming the adult's place
    await cannot(L(['zy2', 'zcm'], 'ty2', 'children'));   // N14 a place in a department I don't lead
    await cannot(put('zl', led('zl2', ['zy2', 'zcm'], 'ty2', 'children')));   // N15 as somebody else (that department's leader)
    await can(L(['za'], 'to3a'));   // N17 a department the church office rosters: an adult
    await cannot(L(['zy'], 'to3y'));   // N17b a department the church office rosters: under 18 alone
    await can(L(['zy', 'zcm'], 'to3y', 'children'));   // N17c a department the church office rosters: under 18 + children's minister
    await cannot(put('zold', led('zold', ['za'], 'told')));   // N19 a former leader
    await cannot(put('zl', base('zl', ['za'], { about: 'turn' })));   // N20 no place named
    await cannot(L(['za'], ''));   // N20b an empty place id
    await cannot(L(['za'], 'tnone'));   // N20c a place that isn't there
    await cannot(L([''], 'tempty'));   // N20d a place nobody is on
    await cannot(L(['za'], 'tdrafta'));   // N21 a draft place: an adult
    await cannot(L(['zy', 'zcm'], 'tdraft', 'children'));   // N21b a draft place: under 18 + children's minister
    await can(L(['za'], 'tnostate'));   // N21c a place from before drafts (no state)
    await cannot(L(['za'], 'tnoteam'));   // N21d a place with no department
    await cannot(L(['za'], 'tgone'));   // N21e a place whose department is gone
    await cannot(put('zl', led('zl', ['za'], 'ta', '', { kind: 'people' })));   // N22 kind people, about a place
    await cannot(put('zl', led('zl', ['za'], 'ta', '', { kind: 'roster', roster: 'lead', turns: ['ta'] })));   // N23 kind roster, about a place
    await cannot(put('zl', base('zl', ['za'], { aboutId: 'ta' })));   // N24 the same words without "about" (an ordinary direct message)
    await can(L(['zl'], 'tl'));   // N26 their own place, to themselves
    await can(put('zhome', led('zl', ['za'], 'ta')));   // N27 the leader fourth on a sign-in of four, to an adult
    await can(put('zhome', led('zl', ['zy', 'zcm'], 'ty', 'children')));   // N28 the leader fourth on a sign-in of four, under 18 + children's minister
    await can(put('zhome', led('zmem', ['za'], 'ta')));   // N29 someone else on that sign-in (not a leader) to the adult
    await can(L(['zcm'], 'tcm'));   // N30 the children's minister's own place (as a volunteer), alone
    await cannot(L(['za', 'za'], 'ta'));   // N31 an adult, twice
    await cannot(L(['zy', 'zy'], 'ty', 'children'));   // N32 under 18, twice
    await cannot(L(['zy', 'zl'], 'ty', 'children'));   // N33 under 18 + the leader
    await cannot(L(['zy', ''], 'ty', 'children'));   // N34 under 18 + an empty id
    await cannot(L(['zy', 'zcm', ''], 'ty', 'children'));   // N34b under 18 + children's minister + an empty id
    await cannot(L(['zy', 'zcm', 'zcm'], 'ty', 'children'));   // N34c under 18 + children's minister twice
    await can(L(['za'], 'ta', '', { showFrom: 5 }));   // N35 with showFrom (sent later)
    await can(L(['za'], 'ta', '', { replyTo: 'zm1' }));   // N35b with replyTo
    await cannot(put('zrec', led('zrec', ['zy'], 'ty')));   // N36 a Pastor who leads the department, about a place: under 18 alone
    await can(put('zrec', led('zrec', ['zy', 'zcm'], 'ty', 'children')));   // N36b a Pastor who leads the department, about a place: under 18 + children's minister
    await can(put('zrec', base('zrec', ['zy'])));   // N36c a Pastor, an ordinary direct message to the young person (as today)
    await can(L(['zy3', 'zcm'], 'ty3', 'children'));   // N37 a parent's child on the parent's sign-in: + children's minister
    await church({ childMinisterIds: ['zcm', 'zcm2'] });
    await can(L(['zy', 'zcm', 'zcm2'], 'ty', 'children'));   // N40 two children's ministers: both
    await cannot(L(['zy', 'zcm'], 'ty', 'children'));   // N41 two children's ministers: only the first
    await can(L(['zy', 'zcm2', 'zcm'], 'ty', 'children'));   // N42 two children's ministers: the other way round
    await church({ childMinisterIds: ['zlcm'] });
    const LC = (to, t, label) => put('zlcm', led('zlcm', to, t, label));
    await cannot(LC(['zy', 'zlcm'], 'ty', 'children'));   // N43 the leader is the only children's minister: with themselves as the copy
    await cannot(LC(['zy'], 'ty'));   // N44 the leader is the only children's minister: alone
    await can(LC(['zy', 'zsec'], 'ty', 'secretary'));   // N45 the leader is the only children's minister: + the secretary
    await church({ childMinisterIds: ['zlcm', 'zcm'] });
    await can(LC(['zy', 'zcm'], 'ty', 'children'));   // N46 the leader is one of two children's ministers: + the other
    await cannot(LC(['zy', 'zlcm', 'zcm'], 'ty', 'children'));   // N47 the leader is one of two children's ministers: + both
    await church({ childMinisterIds: [] });
    await can(L(['zy', 'zsec'], 'ty', 'secretary'));   // N50 no children's minister: + the secretary
    await cannot(L(['zy', 'zrec'], 'ty', 'rector'));   // N51 no children's minister: + the Rector
    await cannot(L(['zy'], 'ty'));   // N52 no children's minister: alone
    await church({ childMinisterIds: [], secretaryIds: [] });
    await can(L(['zy', 'zrec'], 'ty', 'rector'));   // N53 nor a secretary: + the Rector
    await cannot(L(['zy'], 'ty'));   // N54 nor a secretary: alone
    await church({ childMinisterIds: [], secretaryIds: [], seniorPastorId: '' });
    await cannot(L(['zy'], 'ty'));   // N55 nobody chosen: alone
    await cannot(L(['zy'], 'ty', 'rector'));   // N55b nobody chosen: alone, labelled rector
    await cannot(L(['zy', ''], 'ty', 'rector'));   // N56 nobody chosen: + an empty id
    await cannot(L(['zy', 'zy'], 'ty', 'rector'));   // N57 nobody chosen: twice
    await cannot(L(['zy', 'zn'], 'ty', 'rector'));   // N58 nobody chosen: + anybody
    await can(L(['za'], 'ta'));   // N59 nobody chosen: an adult, alone
    await church({ childMinisterIds: ['zy'] });
    await cannot(L(['zy'], 'ty', 'children'));   // N70 the young person is the only children's minister: alone, labelled children
    await can(L(['zy', 'zsec'], 'ty', 'secretary'));   // N71 the young person is the only children's minister: + the secretary
    await church({ childMinisterIds: ['zy', 'zcm'] });
    await can(L(['zy', 'zcm'], 'ty', 'children'));   // N72 the young person is one of two children's ministers: + the other
    await church({ childMinisterIds: [], secretaryIds: [], seniorPastorId: 'zy' });
    await cannot(L(['zy'], 'ty', 'rector'));   // N73 the young person is the only one chosen at all: alone, labelled rector
    await seed({ 'settings/church': { churchName: 'Test church', attendeeCan: ['names', 'write'] } });
    await cannot(L(['zy'], 'ty'));   // N60 the lists not there at all: under 18 alone
    await can(L(['za'], 'ta'));   // N61 the lists not there at all: an adult alone
    await church({ attendeeCan: ['names'] });
    await can(put('zatt', led('zatt', ['za'], 'ta')));   // N62 an attendee who leads, attendees may not write
    await can(L(['za'], 'ta'));   // N63 a Church Partner who leads, attendees may not write
    await can(put('zhome', led('zl', ['zy', 'zcm'], 'ty', 'children')));   // N63b the leader fourth on a sign-in of four, attendees may not write, under 18 + children's minister
    await church({});
  });
  const re = (mail, from, to, rt, more) => put(mail, base(from, to, Object.assign({ replyTo: rt }, more)));
  const del = (mail, id) => user(mail + '@example.com').doc('messages/' + id).delete();
  await t('…and every answer in that conversation goes to everyone in it; an ordinary reply is as it was', async () => {
    await seed({ 'messages/zM': led('zl', ['zy', 'zcm'], 'ty', 'children'), 'messages/zMa': led('zl', ['za'], 'ta'), 'messages/zM3': led('zl', ['zy3', 'zcm'], 'ty3', 'children'),
      'messages/zR': base('zy', ['zl', 'zcm'], { replyTo: 'zM' }),                   // the young person's reply, as it must be
      'messages/zRp': base('zy', ['zl'], { replyTo: 'zM' }),                          // a private reply, as if written before these rules
      'messages/zC': base('za', ['za', 'zl', 'zy'], { kind: 'care', groupId: 'zc' }), // a Care Group message
      'messages/zL': { kind: 'library', groupId: '', fromId: 'zy', fromName: 'A zy', to: ['zlib', 'zcm'], title: '', body: 'A book?', audience: 'children', deliveredBy: [], readBy: [] } });
    await cannot(re('zy', 'zy', ['zl'], 'zM'));   // R01 the young person replies to the leader alone
    await can(re('zy', 'zy', ['zl', 'zcm'], 'zM'));   // R02 the young person (an attendee; attendees may not reply) replies to the leader and the children's minister
    await cannot(re('zy', 'zy', ['zcm'], 'zM'));   // R03 ... to the children's minister alone
    await cannot(re('zy', 'zy', ['zcm', 'zl'], 'zM'));   // R04 ... the children's minister first
    await cannot(re('zy', 'zy', ['zl', 'zcm', 'zn'], 'zM'));   // R05 ... and someone else
    await cannot(re('zcm', 'zcm', ['zl'], 'zM'));   // R06 the children's minister replies to the leader alone
    await can(re('zcm', 'zcm', ['zl', 'zy'], 'zM'));   // R07 the children's minister replies to the leader and the young person
    await cannot(re('zl', 'zl', ['zy'], 'zR'));   // R08 the leader answers the young person's reply, alone
    await can(re('zl', 'zl', ['zy', 'zcm'], 'zR'));   // R09 the leader answers the young person's reply, with the children's minister
    await can(re('zl', 'zl', ['zy'], 'zRp'));   // R10 the leader answers a private reply of before, alone
    await cannot(re('zl', 'zl', ['zy', 'zcm'], 'zM'));   // R11 the leader replies to their own message
    await cannot(re('zn', 'zn', ['zl', 'zy', 'zcm'], 'zM'));   // R12 someone it did not go to replies to everyone
    await can(re('za', 'za', ['zl'], 'zMa'));   // R13 the adult replies to the leader alone
    await cannot(re('za', 'za', ['zl', 'zcm'], 'zMa'));   // R14 the adult replies to the leader and someone else
    await can(re('zl', 'zl', ['za'], 'zC'));   // R15 a reply to a Care Group message: to its sender alone
    await cannot(re('zl', 'zl', ['za', 'zy'], 'zC'));   // R16 a reply to a Care Group message: to everyone
    await can(re('zlib', 'zlib', ['zy'], 'zL'));   // R17 a librarian replies to a child's message, alone
    await cannot(re('zlib', 'zlib', ['zy', 'zcm'], 'zL'));   // R18 a librarian replies to a child's message, with the children's minister
    await can(re('zhome', 'zl', ['zy', 'zcm'], 'zR'));   // R19 the leader on the sign-in of four answers the reply with the children's minister
    await can(re('zpar', 'zy3', ['zl', 'zcm'], 'zM3'));   // R22 the child on a parent's sign-in replies to the leader and the children's minister
    await can(re('zpar', 'zpar', ['zl', 'zcm'], 'zM3'));   // R23 the parent on that sign-in replies in their own name to both
    await cannot(re('zy', 'zy', ['zl', 'zcm'], 'zM', { kind: 'people' }));   // R24 a reply to everyone, as kind people
    await cannot(re('zy', 'zy', ['zl', 'zcm'], 'zM', { about: 'turn', aboutId: 'ty', groupId: 'children' }));   // R25 a reply to everyone that calls itself about a place
  });
  await t('…and first messages to a minister, a Midweek Group leader and the librarians are as they were', async () => {
    await can(put('za', base('za', ['zrec'])));   // O01 to a minister, alone
    await cannot(put('za', base('za', ['zrec', 'zn'])));   // O02 to a minister and someone else
    await can(put('zl', base('zl', ['za'], { groupId: 'zg' })));   // O03 to the leader of my Midweek Group
    await cannot(put('zl', base('zl', ['za', 'zn'], { groupId: 'zg' })));   // O04 to the leader of my Midweek Group and someone else
    await cannot(put('za', base('za', ['zn'])));   // O05 to just anybody
    await can(put('zrec', base('zrec', ['zy'])));   // O06 a Pastor to anybody
    await can(user('zy@example.com').doc('messages/zlib1').set({ kind: 'library', fromId: 'zy', fromName: 'A zy', to: ['zlib', 'zcm'], title: '', body: 'A book?', audience: 'children', deliveredBy: ['zy'], readBy: ['zy'] }));   // O07 a child (attendee) to the librarians and the children's minister
    await cannot(user('zy@example.com').doc('messages/zlib2').set({ kind: 'library', fromId: 'zy', fromName: 'A zy', to: ['zlib'], title: '', body: 'A book?', audience: '', deliveredBy: ['zy'], readBy: ['zy'] }));   // O08 ... to the librarians alone
    await can(user('za@example.com').doc('messages/zlib3').set({ kind: 'library', fromId: 'za', fromName: 'A za', to: ['zlib'], title: '', body: 'A book?', audience: '', deliveredBy: ['za'], readBy: ['za'] }));   // O09 an adult to the librarians alone
    await cannot(user('za@example.com').doc('messages/zlib4').set({ kind: 'library', fromId: 'za', fromName: 'A za', to: ['zlib'], title: '', body: 'A book?', audience: 'children', deliveredBy: ['za'], readBy: ['za'] }));   // O10 an adult to the librarians, labelled children
  });
  await t('…the queue note names everyone it went to; only they, its sender, Administrators and Pastors read it', async () => {
    await can((() => { const d = user('zl@example.com'), b = d.batch(); b.set(d.doc('messages/zq1'), led('zl', ['zy', 'zcm'], 'ty', 'children')); b.set(d.doc('pushQueue/zq1'), { to: ['zy', 'zcm'], due: 0, at: at() }); return b.commit(); })());   // Q01 the copied message with its queue note, in one write
    await cannot((() => { const d = user('zl@example.com'), b = d.batch(); b.set(d.doc('messages/zq2'), led('zl', ['zy', 'zcm'], 'ty', 'children')); b.set(d.doc('pushQueue/zq2'), { to: ['zy'], due: 0, at: at() }); return b.commit(); })());   // Q02 ... with a queue note for the young person only
    await can(user('zcm@example.com').doc('messages/zM').get());   // Q03 the children's minister reads the message
    await cannot(user('zn@example.com').doc('messages/zM').get());   // Q04 someone else reads it
    await cannot(user('zsec@example.com').doc('messages/zM').get());   // Q05 the secretary (not copied) reads it
    await cannot(user('zl@example.com').doc('people/zy').get());   // Q06 the leader asks for the young person's own record
    await cannot(user('zl@example.com').doc('details/zy').get());   // Q07 the leader asks for the young person's details
    await can(user('zcm@example.com').doc('messages/zM').update({ readBy: ['zl', 'zcm'], deliveredBy: ['zl', 'zcm'] }));   // Q08 the children's minister marks the message as read
  });
  await t('…nobody deletes their own message in a shared conversation; Administrators and Pastors may', async () => {
    await seed({ 'messages/zD1': led('zl', ['zy', 'zcm'], 'ty', 'children'), 'messages/zD2': base('zy', ['zl', 'zcm'], { replyTo: 'zD1' }), 'messages/zD3': led('zl', ['zy', 'zcm'], 'ty', 'children'),
      'messages/zD4': base('za', ['za', 'zl', 'zy'], { kind: 'care', groupId: 'zc' }),
      'messages/zD5': { kind: 'library', groupId: '', fromId: 'zy', fromName: 'A zy', to: ['zlib', 'zcm'], title: '', body: 'A book?', audience: 'children', deliveredBy: [], readBy: [] },
      'messages/zD6': base('zl', ['za'], { replyTo: 'zx' }) });
    await cannot(del('zl', 'zD1'));   // D01 the leader deletes the copied message
    await cannot(del('zy', 'zD2'));   // D02 the young person deletes their reply to both
    await cannot(del('zcm', 'zD1'));   // D03 the children's minister deletes the leader's copied message
    await can(del('zrec', 'zD3'));   // D04 a Pastor deletes a copied message
    await can(del('za', 'zD4'));   // D05 a Care Group leader deletes their own message to the group
    await can(del('zy', 'zD5'));   // D06 a child deletes their own message to the librarians
    await can(del('zl', 'zD6'));   // D07 an ordinary reply to one person, deleted by its sender
    await can(del('zl', 'zMa'));   // D08 the leader deletes their message to an adult
  });
  await t('…a reply that names a message that is not there: refused, to one person and to several; a group or Care Group message that carries one still goes', async () => {
    await cannot(re('zy', 'zy', ['zl'], 'znothere')); await cannot(re('zy', 'zy', ['zl', 'zcm'], 'znothere')); await cannot(re('za', 'za', ['zl'], 'znothere')); await cannot(re('za', 'za', ['zrec'], 'znothere'));
    await cannot(re('zhome', 'zl', ['zy', 'zcm'], 'znothere'));
    await seed({ 'msgGroups/zmg': { name: 'Tea', leaderIds: ['za'], memberIds: ['za', 'zl', 'zy'] }, 'leaderBodies/zlb': { name: 'Council', memberIds: ['za', 'zl', 'zy'] } });
    await can(re('za', 'za', ['zl', 'zy'], 'znothere', { kind: 'care', groupId: 'zc' })); await can(re('za', 'za', ['zl', 'zy'], 'znothere', { kind: 'life', groupId: 'zg' }));
    await can(re('za', 'za', ['zl', 'zy'], 'znothere', { kind: 'group', groupId: 'zmg' })); await can(re('za', 'za', ['zl', 'zy'], 'znothere', { kind: 'leaders', groupId: 'zlb' }));
    await cannot(re('zn', 'zn', ['zl', 'zy'], 'znothere', { kind: 'group', groupId: 'zmg' })); await can(re('zrec', 'zrec', ['zy'], 'znothere'));   // a Pastor writes to anyone
  });
  await t('…the shared conversation stays whole over several answers, from every sign-in of up to four', async () => {
    await seed({ 'messages/zc1': base('zl', ['zy', 'zcm'], { replyTo: 'zR' }), 'messages/zc2': base('zcm', ['zl', 'zy'], { replyTo: 'zc1' }) });
    await can(re('zy', 'zy', ['zcm', 'zl'], 'zc2')); await cannot(re('zy', 'zy', ['zcm'], 'zc2')); await can(re('zl', 'zl', ['zcm', 'zy'], 'zc2')); await cannot(re('zl', 'zl', ['zcm'], 'zc2'));   // X1 the third and the fourth answer
    await can(re('zhome', 'zl', ['zcm', 'zy'], 'zc2')); await cannot(re('zhome', 'zl', ['zcm'], 'zc2')); await can(re('zhome', 'zwife', ['zcm', 'zy'], 'zc2'));   // X2 the leader's sign-in of four, whoever on it writes
    await cannot(re('zy', 'zy', ['zcm', 'zl', 'zl'], 'zc2')); await cannot(re('zy', 'zy', ['zcm', 'zl', ''], 'zc2')); await cannot(re('zy', 'zy', ['zcm', 'zl', 'zy'], 'zc2'));   // X3 nobody twice, nobody empty, not oneself
    await can(re('zrec', 'zrec', ['zy'], 'zc2'));   // X4 a Pastor writes to anyone, as today
  });
  // A shared conversation is known by its record: more than one person, and about (the first message) or replyTo (every answer). So none that a leader started may ever be without both
  await t('…and nobody can take a conversation out of that: no message to several without what marks it, and the mark can never be taken off', async () => {
    const gone = () => user('zl@example.com').doc('messages/zM');
    for (const more of [{ about: '' }, { groupId: '' }]) await cannot(put('zl', base('zl', ['zy', 'zcm'], more)));   // X8 a first message to several without about turn
    for (const more of [{ replyTo: '' }, {}]) { await cannot(put('zy', base('zy', ['zl', 'zcm'], more))); await cannot(put('zcm', base('zcm', ['zl', 'zy'], more))); await cannot(put('zl', base('zl', ['zy', 'zcm'], more))); }   // X9 an answer to several without replyTo
    const m = led('zl', ['zy', 'zcm'], 'ty', 'children'), bare = Object.assign({}, m); delete bare.about;
    await cannot(gone().set(bare)); await cannot(gone().set(Object.assign({}, m, { about: '' }))); await cannot(gone().update({ about: 'x' })); await cannot(gone().update({ to: ['zy'] })); await cannot(gone().set(Object.assign({}, m, { to: ['zy'] })));   // X10 the sender
    await cannot(user('zy@example.com').doc('messages/zM').update({ about: '' })); await cannot(user('zcm@example.com').doc('messages/zc1').update({ replyTo: '' })); await cannot(user('zrec@example.com').doc('messages/zM').update({ about: '' })); await cannot(user('zrec@example.com').doc('messages/zM').update({ to: ['zy'] }));   // X11 the others, a Pastor too
    await seed({ 'messages/zp1': base('zrec', ['zl', 'zy'], { replyTo: 'zM' }), 'messages/zp2': base('zrec', ['zl', 'zy'], { replyTo: '' }), 'messages/zp3': base('zrec', ['zl', 'zy']) });
    await cannot(re('zl', 'zl', ['zrec'], 'zp1')); await can(re('zl', 'zl', ['zrec', 'zy'], 'zp1')); await cannot(re('zl', 'zl', ['zrec'], 'zp2')); await can(re('zl', 'zl', ['zrec', 'zy'], 'zp2'));   // X12 a Pastor's answer in one keeps it whole; an empty replyTo counts too
    await can(re('zl', 'zl', ['zrec'], 'zp3')); await cannot(re('zl', 'zl', ['zy'], 'zp3'));   // X13 a Pastor's own message to several, made outside the app without either: answered to the Pastor alone, as before this step
  });
  await t('…what a leader\'s message may not carry, and who else can\'t send one', async () => {
    for (const more of [{ about: 'turns' }, { about: 'Turn' }, { about: 'rota' }, { about: ['turn'] }, { groupId: ['children'] }, { kind: 'care' }, { kind: 'life' }, { kind: 'event' }, { kind: 'library' }, { kind: 'office', to: [] }]) await cannot(L(['za'], 'ta', '', more));   // X5 a new word, or another kind
    await seed({ 'roles/zadm@example.com': { role: 'admin', personId: 'zadm' }, 'people/zadm': Z('zadm', { category: 'Staff' }), 'roles/zros@example.com': { role: 'rosters', personId: 'zros' }, 'people/zros': Z('zros', { category: 'Staff' }) });
    for (const [mail, id] of [['zadm', 'zadm'], ['zros', 'zros'], ['zrec', 'zrec']]) await cannot(put(mail, led(id, ['za'], 'told')));   // X6 the church office and a Pastor, as such, are not a department's leader
    await can(put('zadm', base('zadm', ['zy'])));   // X7 an Administrator's ordinary message is as it was
    await seed({ 'settings/church': { churchName: 'Test church', rosterTeam: ['p01', 'p05'], rosterExtra: ['p58', 'p59'], crewView: true, attendeeCan: ['names', 'write'] } });
  });
}
