/*
 * Church & Trellis – teams (people who serve together within a department): the Architect's own requests, from the read of step T2
 * (step T3, 17 Dec 2026; docs/architecture/handover/teams-design.md sections 6, 7 and 13). Written separately from the builder's checks in
 * tests/rules-rostering.mjs, with its own made-up church, so the two can't share a blind spot. Run twice, like those:
 *   tests/rules.test.mjs             against Google's Firestore emulator (the real rules; on GitHub)
 *   tests/rules-rostering.test.js    against tests/fake-firebase.js (the copy the browser test uses; a quick test)
 * x: as tests/rules-rostering.mjs. Runs last: it sets its own settings/church, rosterConfig/main and rosterConfig/leaders.
 */
export default async function (x) {
  const { t, can, cannot, user, seed } = x, { admin, rosters, kids } = x.as;
  const person = (id, cat) => ({ firstName: 'Q', lastName: id, familyRole: 'adult', category: cat || 'Church Partner' });
  const ids = ['qd1', 'qd2', 'qd3', 'qm1', 'qm2', 'qm3', 'qm4', 'qas', 'qp1', 'qp2', 'qp3', 'qx1', 'qx2', 'qx3'], docs = {};
  ids.forEach(id => { docs['people/' + id] = person(id); });
  docs['people/qat'] = person('qat', 'Attender');
  const role = (email, personId, more) => { docs['roles/' + email] = Object.assign({ role: 'member', personId }, more); };
  role('t3lead@example.com', 'qd1');            // leads Music, which its leaders roster
  role('t3lead2@example.com', 'qd2');           // leads Hospitality, which the church office rosters
  role('t3lead3@example.com', 'qd3');           // leads Kids, which its leaders roster: another department's leader
  role('t3m1@example.com', 'qm1');              // a volunteer, in Band One
  role('t3m2@example.com', 'qm2');              // Band One's own leader
  role('t3m3@example.com', 'qm3');              // Band Two's own leader
  role('t3m4@example.com', 'qm4');              // a volunteer who is not on Music's list
  role('t3ask@example.com', 'qas');             // a volunteer who asks to join a team
  role('t3att@example.com', 'qat');             // an attendee who sings in Band Two
  role('t3pastor@example.com', 'qp1', { role: 'pastor' });                          // a Pastor without the Manage rosters tick
  role('t3pastor2@example.com', 'qp2', { role: 'pastor', can: ['rosters'] });       // a Pastor with it
  role('t3rector@example.com', 'qp3', { role: 'pastor' });                          // the Rector
  role('t3four@example.com', 'qx1', { also: ['qx2', 'qx3', 'qm3'] });               // four on one sign-in: Band Two's leader is the fourth
  role('t3four2@example.com', 'qx1', { also: ['qx2', 'qx3', 'qd1'] });              // …and Music's leader is the fourth
  await seed(Object.assign(docs, {
    'settings/church': { churchName: 'Read church', rosterTeam: ['p01', 'p05'], crewView: true, attendeeCan: ['names', 'write'], seniorPastorId: 'qp3' },
    'rosterConfig/main': { draftsOn: true },
    'rosterConfig/leaders': { by: { qmus: 'qd1', qhos: 'qd2', qkid: 'qd3', qtwo: 'qd1', qnop: 'qd1' }, lastTeam: 'qmus' },
    'teams/qmus': { name: 'Music', rosteredBy: 'leaders', leaderIds: ['qd1'] },
    'teams/qhos': { name: 'Hospitality', rosteredBy: 'office', leaderIds: ['qd2'] },
    'teams/qkid': { name: 'Kids', rosteredBy: 'leaders', leaderIds: ['qd3'] },
    'teams/qtwo': { name: 'Second music', rosteredBy: 'leaders', leaderIds: ['qd1'] },   // the same person leads two departments
    'teams/qnop': { name: 'No list yet', rosteredBy: 'leaders', leaderIds: ['qd1'] },    // a department whose list the office's app has not made yet
    'teamPools/qmus': { ids: ['qd1', 'qm1', 'qm2', 'qm3', 'qas', 'qat'], people: [], skills: [], away: [], groups: [] },
    'teamPools/qhos': { ids: ['qd2', 'qm1'], people: [], skills: [], away: [], groups: [] },
    'teamPools/qkid': { ids: ['qd3', 'qm1', 'qm2'], people: [], skills: [], away: [], groups: [] },
    'teamPools/qtwo': { ids: ['qd1', 'qm1', 'qm2'], people: [], skills: [], away: [], groups: [] },
    'positions/qsing': { teamId: 'qmus', name: 'Singer' }, 'positions/qcup': { teamId: 'qhos', name: 'Cups' }, 'positions/qsto': { teamId: 'qkid', name: 'Story' },
    'groups/qfam': { name: 'The Q family', kind: 'together', strength: 'prefer', memberIds: ['qm1', 'qm4'] },
    'services/qsv': { date: '2027-03-07', time: '10:00', name: 'Morning' }, 'rosterPeriods/2027-03': { state: 'draft', teams: {} }
  }));
  const lead = user('t3lead@example.com'), lead2 = user('t3lead2@example.com'), lead3 = user('t3lead3@example.com'), m1 = user('t3m1@example.com'), m2 = user('t3m2@example.com'),
    m3 = user('t3m3@example.com'), m4 = user('t3m4@example.com'), asker = user('t3ask@example.com'), att = user('t3att@example.com'), pastor = user('t3pastor@example.com'),
    pastor2 = user('t3pastor2@example.com'), rector = user('t3rector@example.com'), four = user('t3four@example.com'), four2 = user('t3four2@example.com');
  const seat = id => ({ id, p: 'qsing', n: 'Q ' + id });
  const L = (o) => Object.assign({ kind: 'lineup', name: 'Band One', teamId: 'qmus', memberIds: ['qm1', 'qm2'], seats: [seat('qm1'), seat('qm2')], times: ['10:00'], every: 'fortnightly', weeks: '',
    ifAway: 'standin', leaderId: 'qm2', order: 1, note: '' }, o);
  const lineups = (db, dept) => db.collection('groups').where('kind', '==', 'lineup').where('teamId', '==', dept).get();

  await t('teams (the read): a department’s leader, in a department its leaders roster, with people on its list', async () => {
    await can(lead.doc('groups/qb1').set(L()));
    await can(lead.doc('groups/qb2').set(L({ name: 'Band Two', memberIds: ['qm3', 'qat'], seats: [seat('qm3'), seat('qat')], leaderId: 'qm3', order: 2 })));
    await can(lead.doc('groups/qb3').set(L({ name: 'Band Three', memberIds: ['qm1'], seats: [seat('qm1')], leaderId: '', order: 3 })));
    await can(lead.doc('groups/qb1').update({ name: 'Band One (10am)', memberIds: ['qm1', 'qm2', 'qas'], seats: [seat('qm1'), seat('qm2'), seat('qas')], updatedAt: 'x' }));
    await can(lead.doc('groups/qb1').update({ memberIds: ['qm1', 'qm2'], seats: [seat('qm1'), seat('qm2')], rest: true, ifAway: 'short', updatedAt: 'y' }));
    await can(lead.doc('groups/qb1').update({ rest: false, weeks: '24', updatedAt: 'z' }));
    await can(four2.doc('groups/qb4').set(L({ name: 'Band Four', leaderId: '' }))); await can(four2.doc('groups/qb4').delete());   // the leader as the fourth person on one sign-in
    await can(lead.doc('groups/qb1').get()); await can(lineups(lead, 'qmus')); await can(lineups(four2, 'qmus'));
  });
  await t('teams (the read): …and never with someone who is not on the list, in another department, or where the office rosters', async () => {
    await cannot(lead.doc('groups/qn1').set(L({ memberIds: ['qm1', 'qm4'], seats: [seat('qm1'), seat('qm4')], leaderId: '' })));           // qm4 is not on Music's list
    await cannot(lead.doc('groups/qb1').update({ memberIds: ['qm1', 'qm2', 'qm4'], updatedAt: 'x' }));                                        // …nor added later
    await cannot(lead.doc('groups/qn2').set(L({ teamId: 'qkid', memberIds: ['qm1'], seats: [seat('qm1')], leaderId: '' })));                 // a department they do not lead
    await cannot(lead.doc('groups/qn3').set(L({ teamId: 'qhos', memberIds: ['qm1'], seats: [seat('qm1')], leaderId: '' })));
    await cannot(lead2.doc('groups/qn4').set(L({ teamId: 'qhos', memberIds: ['qm1'], seats: [seat('qm1')], leaderId: '' })));                // their own, but the office rosters it
    await cannot(lead.doc('groups/qn5').set(L({ teamId: 'qnop', memberIds: ['qm1'], seats: [seat('qm1')], leaderId: '' })));                 // no list yet: nobody can be checked
    await cannot(lead.doc('groups/qn6').set(L({ teamId: 'nosuch', memberIds: ['qm1'], seats: [seat('qm1')], leaderId: '' })));
    await cannot(lead3.doc('groups/qb1').get()); await cannot(lead3.doc('groups/qb1').update({ name: 'Theirs now', updatedAt: 'x' })); await cannot(lead3.doc('groups/qb1').delete());
    await cannot(lead3.doc('groups/qb1').update({ teamId: 'qkid', updatedAt: 'x' }));                                                         // …nor by taking it into their own department
    await cannot(lineups(lead3, 'qmus')); await can(lineups(lead3, 'qkid')); await cannot(lineups(lead2, 'qhos'));
    await cannot(lead.collection('groups').where('kind', '==', 'lineup').get()); await cannot(lead.collection('groups').get());             // both parts of the question, or nothing
    await cannot(lead.doc('groups/qb1').update({ teamId: 'qtwo', updatedAt: 'x' }));                                                          // a leader of both departments still can't move a team
    await can(rosters.doc('groups/qb1').update({ teamId: 'qtwo', updatedAt: 'x' })); await can(rosters.doc('groups/qb1').update({ teamId: 'qmus', updatedAt: 'y' }));   // the church office can (two departments joined)
    // the department goes back to the office: its leader no longer reads or changes its teams
    await seed({ 'teams/qmus': { name: 'Music', rosteredBy: 'office', leaderIds: ['qd1'] } });
    await cannot(lead.doc('groups/qb1').get()); await cannot(lineups(lead, 'qmus')); await cannot(lead.doc('groups/qb1').update({ name: 'Still mine?', updatedAt: 'x' }));
    await cannot(lead.doc('groups/qb3').delete()); await cannot(lead.doc('groups/qn7').set(L({ name: 'Band Seven', leaderId: '' })));
    await seed({ 'teams/qmus': { name: 'Music', rosteredBy: 'leaders', leaderIds: ['qd1'] } });
    await can(lead.doc('groups/qb1').get());
  });
  await t('teams (the read): a volunteer never makes, changes or deletes a team, not even their own; they read their own', async () => {
    await cannot(m1.doc('groups/qv1').set(L({ memberIds: ['qm1'], seats: [seat('qm1')], leaderId: 'qm1' })));
    await cannot(m4.doc('groups/qv2').set(L({ memberIds: ['qm4'], seats: [seat('qm4')], leaderId: '' })));
    await cannot(att.doc('groups/qv3').set(L({ memberIds: ['qat'], seats: [seat('qat')], leaderId: '' })));
    await can(m1.doc('groups/qb1').get()); await can(m2.doc('groups/qb1').get()); await can(att.doc('groups/qb2').get());
    await cannot(m4.doc('groups/qb1').get()); await cannot(m1.doc('groups/qb2').get()); await cannot(lineups(m1, 'qmus')); await cannot(lineups(m4, 'qmus'));
    await can(m1.collection('groups').where('memberIds', 'array-contains', 'qm1').get());                                                      // "the groups I am in", as today
    await cannot(m1.doc('groups/qb1').update({ name: 'Ours', updatedAt: 'x' })); await cannot(m1.doc('groups/qb1').update({ memberIds: ['qm1'], updatedAt: 'x' }));
    await cannot(m1.doc('groups/qb1').update({ leaderId: 'qm1', updatedAt: 'x' })); await cannot(m1.doc('groups/qb1').update({ kind: 'together', updatedAt: 'x' }));
    await cannot(m1.doc('groups/qb1').delete());
    await cannot(m2.doc('groups/qb1').update({ every: 'weekly', updatedAt: 'x' })); await cannot(m2.doc('groups/qb1').delete());            // the team's own leader has no extra rights (Q6)
    await cannot(m2.doc('groups/qb1').set(L({ memberIds: ['qm2'], seats: [seat('qm2')] })));
  });
  await t('teams (the read): a family or friends group works as today, and never becomes a team, nor a team a group', async () => {
    await can(m1.doc('groups/qfam').get()); await cannot(m1.doc('groups/qfam').update({ name: 'Q family (10am)', updatedAt: 'x' }));                 // since step S2 only the asker (byId) changes a group
    await can(m1.doc('groups/qf2').set({ name: 'Friends', kind: 'together', strength: 'must', memberIds: ['qm1', 'qas'], byId: 'qm1', byName: 'M' }));
    await can(m1.doc('groups/qf2').update({ memberIds: ['qm1', 'qas', 'qm2'], updatedAt: 'x' })); await can(m1.doc('groups/qf2').delete());
    await cannot(m4.doc('groups/qf3').set({ name: 'Apart', kind: 'apart', strength: 'must', memberIds: ['qm4', 'qm1'] }));                    // since step S2 nobody makes a Keep apart group here
    await cannot(m4.doc('groups/qf4').set({ name: 'Not mine', kind: 'together', strength: 'prefer', memberIds: ['qm1', 'qm2'] }));          // as today: only a group you are in
    await cannot(m1.doc('groups/qfam').update({ kind: 'lineup', updatedAt: 'x' })); await cannot(m1.doc('groups/qfam').set(L({ memberIds: ['qm1', 'qm4'], seats: [], leaderId: '' })));
    await cannot(lead.doc('groups/qfam').set(L({ memberIds: ['qm1'], seats: [seat('qm1')], leaderId: '' })));
    await cannot(rosters.doc('groups/qfam').set(L({ memberIds: ['qm1'], seats: [seat('qm1')], leaderId: '' }))); await cannot(admin.doc('groups/qfam').update({ kind: 'lineup', teamId: 'qmus', seats: [], updatedAt: 'x' }));
    await cannot(rosters.doc('groups/qb3').update({ kind: 'together', updatedAt: 'x' })); await cannot(admin.doc('groups/qb3').update({ kind: 'apart', updatedAt: 'x' }));
    await cannot(admin.doc('groups/qb3').set({ name: 'Band Three', strength: 'prefer', memberIds: ['qm1', 'qm2'] }));                         // …nor by leaving the kind out
    await cannot(lead.doc('groups/qb3').update({ kind: 'together', updatedAt: 'x' }));
    await can(rosters.doc('groups/qfam').update({ name: 'The Q family', updatedAt: 'y' }));                                                  // the office still changes a serving group
  });
  await t('teams (the read): the staff – the church office sets up teams; a Pastor without the tick and Children’s ministry only read', async () => {
    await can(pastor2.doc('groups/qs1').set(L({ name: 'Band S', memberIds: ['qm4'], seats: [seat('qm4')], leaderId: '' })));                 // the office is not held to the department's list
    await can(pastor2.doc('groups/qs1').delete());
    await can(pastor.doc('groups/qb1').get()); await can(kids.doc('groups/qb1').get());
    await cannot(pastor.doc('groups/qs2').set(L({ name: 'Band S', leaderId: '' }))); await cannot(pastor.doc('groups/qb1').update({ name: 'Renamed', updatedAt: 'x' })); await cannot(pastor.doc('groups/qb1').delete());
    await cannot(kids.doc('groups/qs3').set(L({ name: 'Band S', leaderId: '' }))); await cannot(kids.doc('groups/qb1').delete());
    await cannot(rector.doc('groups/qs4').set(L({ name: 'Band S', leaderId: '' })));                                                           // the Rector reads; no tick, no changes
  });
  await t('teams (the read): malformed values are refused, for the church office too; the edges are allowed', async () => {
    const many = n => Array.from({ length: n }, (_, i) => 'qz' + i);
    for (const bad of [{ every: 'yearly' }, { every: 'emergency' }, { every: 7 }, { memberIds: many(13), leaderId: '' }, { memberIds: 'qm1', leaderId: '' }, { seats: Array(17).fill(seat('qm1')) }, { seats: 'qm1' },
      { name: 'n'.repeat(61) }, { name: '' }, { name: 7 }, { teamId: '' }, { teamId: 7 }, { teamId: 't'.repeat(41) }, { times: many(13) }, { times: '10:00' }, { ifAway: 'cancel' }, { leaderId: 'qm3' }, { rest: 'yes' },
      { note: 'n'.repeat(301) }, { note: 7 }, { colour: 'blue' }, { strength: 'must' }, { weeks: '6' }, { weeks: '0' }, { weeks: 'ab' }, { weeks: '1 3' }, { weeks: '123451' }, { weeks: 13 }])
      await cannot(admin.doc('groups/qbad').set(L(bad)));
    await can(admin.doc('groups/qok').set(L({ name: 'n'.repeat(60), memberIds: many(12).concat([]), leaderId: 'qz0', seats: Array(16).fill(seat('qz0')), times: many(12), note: 'n'.repeat(300) })));
    for (const weeks of ['13', '', '5', '12345', '24']) await can(admin.doc('groups/qok').update({ weeks, updatedAt: 'w' + weeks }));
    for (const every of ['weekly', 'fortnightly', 'monthly', 'quarterly']) await can(admin.doc('groups/qok').update({ every, updatedAt: 'e' + every }));
    await cannot(admin.doc('groups/qok').update({ weeks: '6', updatedAt: 'x' })); await cannot(admin.doc('groups/qok').update({ memberIds: many(13), updatedAt: 'x' }));
    await can(admin.doc('groups/qok').delete());
  });
  await t('teams (the read): a leader changes only the team names, their leaders and “when someone can’t make it” on their own department', async () => {
    await can(lead.doc('teams/qmus').update({ lineupNames: { qb1: 'Band One (10am)', qb2: 'Band Two' }, lineupLeads: { qb1: 'qm2', qb2: 'qm3' }, updatedAt: 'x' }));
    await can(lead.doc('teams/qmus').update({ onDecline: 'team', updatedAt: 'y' })); await can(four2.doc('teams/qmus').update({ lineupNames: { qb1: 'Band One (10am)', qb2: 'Band Two', qb3: 'Band Three' }, updatedAt: 'z' }));
    for (const more of [{ name: 'Worship' }, { leaderIds: ['qd1', 'qm1'] }, { rosteredBy: 'office' }, { order: 1 }, { aka: ['Music'] }, { onDecline: 'everyone' }])
      await cannot(lead.doc('teams/qmus').update(Object.assign({ lineupNames: { qb1: 'Band One' }, updatedAt: 'x' }, more)));
    await cannot(lead.doc('teams/qmus').update({ lineupNames: 'Band One', updatedAt: 'x' }));
    await cannot(lead.doc('teams/qmus').update({ lineupNames: Object.fromEntries(Array.from({ length: 21 }, (_, i) => ['q' + i, 'Team ' + i])), updatedAt: 'x' }));
    await cannot(lead.doc('teams/qkid').update({ lineupNames: { qb1: 'Mine' }, updatedAt: 'x' })); await cannot(lead2.doc('teams/qhos').update({ lineupNames: { q: 'Tea team' }, updatedAt: 'x' }));
    await cannot(m2.doc('teams/qmus').update({ lineupNames: { qb1: 'Our band' }, updatedAt: 'x' })); await cannot(m1.doc('teams/qmus').update({ lineupLeads: { qb1: 'qm1' }, updatedAt: 'x' }));
    // a team and its name in one write, as the app sends them; and deleted the same way
    const b = lead.batch(); b.set(lead.doc('groups/qb5'), L({ name: 'Band Five', leaderId: 'qm1' })); b.update(lead.doc('teams/qmus'), { lineupNames: { qb1: 'Band One (10am)', qb2: 'Band Two', qb3: 'Band Three', qb5: 'Band Five' }, lineupLeads: { qb1: 'qm2', qb2: 'qm3', qb5: 'qm1' }, updatedAt: 'b' });
    await can(b.commit());
    const d = lead.batch(); d.delete(lead.doc('groups/qb5')); d.update(lead.doc('teams/qmus'), { lineupNames: { qb1: 'Band One (10am)', qb2: 'Band Two', qb3: 'Band Three' }, lineupLeads: { qb1: 'qm2', qb2: 'qm3' }, updatedAt: 'd' });
    await can(d.commit());
  });
  await t('teams (the read): a leader’s scheduled position may say which team it is part of', async () => {
    const turn = (o) => Object.assign({ serviceId: 'qsv', positionId: 'qsing', personId: 'qm1', status: 'pending', source: 'manual', reason: 'Team: Band One', state: 'draft', periodId: '2027-03', teamId: 'qmus', updatedBy: 'qd1', lineupId: 'qb1' }, o);
    await can(lead.doc('assignments/qa1').set(turn())); await can(lead.doc('assignments/qa1').update({ personId: 'qm2', updatedAt: 'x' }));
    await can(lead.doc('assignments/qa2').set(turn({ lineupId: 'q'.repeat(40) }))); await can(lead.doc('assignments/qa2').delete());
    await cannot(lead.doc('assignments/qa3').set(turn({ lineupId: 'q'.repeat(41) }))); await cannot(lead.doc('assignments/qa3').set(turn({ lineupId: 7 }))); await cannot(lead.doc('assignments/qa3').set(turn({ lineupId: ['qb1'] })));
    await cannot(lead.doc('assignments/qa1').update({ lineupId: 'q'.repeat(41), updatedAt: 'y' }));
    await cannot(lead3.doc('assignments/qa4').set(turn({ updatedBy: 'qd3' }))); await cannot(m2.doc('assignments/qa5').set(turn({ personId: 'qm2', updatedBy: 'qm2' })));   // not Music's leader; the team's own leader has no rights
    await can(lead.doc('assignments/qa1').delete());
  });
  await t('teams (the read): asking to join a team, or to form one – only for yourself, naming that team’s own leader', async () => {
    const ask = (o) => Object.assign({ personId: 'qas', positionId: 'qsing', teamId: 'qmus', kind: 'team', lineupId: 'qb2', leadId: 'qm3', note: 'May I sing with you?', status: 'waiting', frequency: '', times: [] }, o);
    await can(asker.doc('serveOffers/qo1').set(ask()));
    await can(asker.doc('serveOffers/qo2').set(ask({ lineupId: 'qb3', leadId: '' })));                                                        // a team with no leader of its own
    await can(asker.doc('serveOffers/qo3').set(ask({ lineupId: '', leadId: '', withIds: Array.from({ length: 11 }, (_, i) => 'qz' + i) })));   // a new team: 11 people tapped
    await can(asker.doc('serveOffers/qo4').set(ask({ lineupId: '', leadId: '' })));                                                           // …or nobody tapped
    await can(asker.doc('serveOffers/qo6').set(ask({ lineupId: 'qb1', leadId: 'qm2' })));                                                     // and Band One, whose leader is someone else
    for (const bad of [{ personId: 'qm1' }, { leadId: 'qm2' }, { leadId: '' }, { leadId: 'qas' }, { leadId: 'qd1' }, { lineupId: 'qb3', leadId: 'qm3' }, { lineupId: 'nosuch', leadId: '' }, { lineupId: '', leadId: 'qm3' },
      { lineupId: '', leadId: '', withIds: Array.from({ length: 12 }, (_, i) => 'qz' + i) }, { lineupId: '', leadId: '', withIds: 'qm1' }, { lineupId: '', leadId: '', withIds: { a: 'qm1' } }, { status: 'accepted' },
      { status: 'declined', reply: 'no' }, { urgent: true }, { teamId: 'qhos' }, { teamId: '' }, { positionId: 'qcup' }, { kind: 'lineup' }, { kind: 'join', lineupId: '', leadId: 'qm3' }, { kind: 'change', teamId: '', leadId: 'qm3' }])
      await cannot(asker.doc('serveOffers/qbad').set(ask(bad)));
    await cannot(m4.doc('serveOffers/qbad').set(ask()));                                                                                      // somebody else's name on it
    await can(asker.doc('serveOffers/qo5').set(ask({ kind: 'join', lineupId: '', leadId: '' }))); await can(asker.doc('serveOffers/qo5').delete());   // an offer to join the department, as today
    // the asker can't change it afterwards (to name another reader, say); they may withdraw it
    await cannot(asker.doc('serveOffers/qo1').update({ leadId: 'qm2', updatedAt: 'x' })); await cannot(asker.doc('serveOffers/qo1').update({ note: 'Changed', updatedAt: 'x' }));
    await can(asker.doc('serveOffers/qo4').delete());
  });
  await t('teams (the read): the team’s own leader reads a request that names them, and only reads; nobody else new does', async () => {
    const named = (db, id) => db.collection('serveOffers').where('leadId', '==', id).get();
    await can(m3.doc('serveOffers/qo1').get()); await can(named(m3, 'qm3')); await can(four.doc('serveOffers/qo1').get()); await can(named(four, 'qm3'));
    await cannot(m3.doc('serveOffers/qo1').update({ status: 'declined', reply: 'Not now', updatedAt: 'x' })); await cannot(m3.doc('serveOffers/qo1').update({ leadId: 'qm2', updatedAt: 'x' }));
    await cannot(m3.doc('serveOffers/qo1').delete()); await cannot(four.doc('serveOffers/qo1').delete());
    await cannot(m3.doc('serveOffers/qo2').get()); await cannot(m3.doc('serveOffers/qo3').get()); await cannot(m3.collection('serveOffers').get());   // not the requests for other teams, and never the whole list
    await cannot(m2.doc('serveOffers/qo1').get()); await cannot(named(m2, 'qm3')); await cannot(named(four, 'qm2'));                           // another team's leader
    await can(m2.doc('serveOffers/qo6').get()); await can(named(m2, 'qm2')); await cannot(m3.doc('serveOffers/qo6').get());                    // …who reads the request for their own team
    await cannot(lead3.doc('serveOffers/qo1').get()); await cannot(lead2.doc('serveOffers/qo1').get()); await cannot(m4.doc('serveOffers/qo1').get()); await cannot(att.doc('serveOffers/qo1').get());
    await cannot(pastor.doc('serveOffers/qo1').get());                                                                                         // a Pastor who is not the Rector, without the tick: as today
    await can(asker.doc('serveOffers/qo1').get()); await can(asker.collection('serveOffers').where('personId', '==', 'qas').get());
    // an offer saved before leadId existed: the Rector and the department's leader still read it; a team's leader does not
    await seed({ 'serveOffers/qold': { personId: 'qas', positionId: 'qsing', teamId: 'qmus', kind: 'join', status: 'waiting' } });
    await can(rector.doc('serveOffers/qold').get()); await can(rector.doc('serveOffers/qo1').get()); await can(rector.collection('serveOffers').get());
    await can(lead.doc('serveOffers/qold').get()); await cannot(m3.doc('serveOffers/qold').get()); await cannot(pastor.doc('serveOffers/qold').get());
    await cannot(rector.doc('serveOffers/qo1').delete());                                                                                      // the Rector only reads
  });
  await t('teams (the read): the department’s leader answers – not now, or the person added and the request gone in one write', async () => {
    await can(lead.doc('serveOffers/qo1').get()); await can(lead.collection('serveOffers').where('teamId', '==', 'qmus').get());
    await can(lead.doc('serveOffers/qo2').update({ status: 'declined', reply: 'Not this term', updatedAt: 'x' }));
    await cannot(lead.doc('serveOffers/qo3').update({ status: 'accepted', updatedAt: 'x' })); await cannot(lead.doc('serveOffers/qo3').update({ status: 'declined', leadId: 'qd1', updatedAt: 'x' }));
    const add = (db) => { const b = db.batch(); b.update(db.doc('groups/qb2'), { memberIds: ['qm3', 'qat', 'qas'], seats: [seat('qm3'), seat('qat'), seat('qas')], updatedAt: 'a' }); b.delete(db.doc('serveOffers/qo1')); return b.commit(); };
    await cannot(add(m3)); await cannot(add(asker)); await cannot(add(lead3));                                                                 // not the team's own leader, not the asker, not another department's leader
    await can(add(lead));
    await can(m3.doc('groups/qb2').get()); await can(asker.doc('groups/qb2').get());                                                           // the new member now reads their team
    await can(rosters.doc('serveOffers/qo3').delete()); await can(lead.doc('serveOffers/qo2').delete()); await can(asker.doc('serveOffers/qo6').delete());
  });
}
