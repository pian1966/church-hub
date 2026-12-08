/*
 * Church & Trellis – who may see and change draft rosters, and what a team leader may do (docs/ROSTERING-PLAN.md, Phase 1).
 * One list of checks, run twice so firestore.rules and its copy can't drift apart:
 *   tests/rules.test.mjs             against Google's Firestore emulator (the real rules; on GitHub)
 *   tests/rules-rostering.test.js    against tests/fake-firebase.js (the copy the browser test uses; a quick test)
 *
 * x: { t(name, fn), can(promise), cannot(promise), user(email) → a database as that person, seed({ path: data }) without rules,
 *      at: the server's time, as a save carries it, as: { admin, pastor, rosters, kids } }. Made-up people only.
 */
export default async function (x) {
  const { t, can, cannot, user, seed } = x, { admin, pastor, rosters, kids } = x.as;
  const person = (first, cat, more) => Object.assign({ firstName: 'A', lastName: first, familyRole: 'adult', category: cat || 'Church Partner' }, more);
  const turn = (o) => Object.assign({ serviceId: 'rjan', positionId: 'rdesk', personId: 'p51', status: 'pending', source: 'manual', state: 'draft', periodId: '2027-01', teamId: 'rsound' }, o);
  await seed({
    'settings/church': { churchName: 'Test church', rosterTeam: ['p01', 'p05'], rosterExtra: ['p58', 'p59'], crewView: true, attendeeCan: ['names', 'write'] },
    'people/p50': person('p50'), 'people/p51': person('p51'), 'people/p52': person('p52'), 'people/p53': person('p53', 'Attender'), 'people/p54': person('p54'),
    'roles/lead@example.com': { role: 'member', personId: 'p50' },       // leads Sound
    'roles/vol@example.com': { role: 'member', personId: 'p51' },        // a volunteer, a Church Partner
    'roles/lead2@example.com': { role: 'member', personId: 'p52' },      // leads Welcomers, which the office rosters
    'roles/visitor@example.com': { role: 'member', personId: 'p53' },    // an attendee who serves
    'roles/mate@example.com': { role: 'member', personId: 'p54' },       // another volunteer
    'people/p55': person('p55', 'Attender'), 'people/p56': person('p56', 'Attender'), 'people/p57': person('p57', 'Attender'),
    'roles/home@example.com': { role: 'member', personId: 'p55', also: ['p56', 'p57', 'p50'] },   // a household on one email address: the leader of Sound is the fourth
    'people/p58': person('p58'), 'people/p59': person('p59', 'Attender'), 'people/p60': person('p60'),
    'roles/secretary@example.com': { role: 'member', personId: 'p58' }, 'roles/helper@example.com': { role: 'member', personId: 'p59' },   // both chosen in Settings (rosterExtra); the second is an attendee
    'roles/carer@example.com': { role: 'member', personId: 'p60' }, 'careGroups/rcare': { name: 'Hilton', leaderIds: ['p60'], memberIds: ['p60'], names: {} },
    'roles/desk@example.com': { role: 'member', personId: 'p55', also: ['p56', 'p57', 'p58'] },     // the secretary, fourth on a shared sign-in
    'teams/rsound': { name: 'Sound' }, 'teams/rwel': { name: 'Welcomers' }, 'teams/rtea': { name: 'Tea' },
    'positions/rdesk': { teamId: 'rsound', name: 'Sound desk' }, 'positions/rdoor': { teamId: 'rwel', name: 'Door' }, 'positions/rcup': { teamId: 'rtea', name: 'Tea', signup: 'open' },
    'services/rjan': { date: '2027-01-10', time: '10:00', name: 'Morning' }, 'services/rfeb': { date: '2027-02-07', time: '10:00', name: 'Morning' },
    'assignments/old51': { serviceId: 'rfeb', positionId: 'rdesk', personId: 'p51', status: 'pending' },   // from before drafts: no state
    'assignments/old52': { serviceId: 'rfeb', positionId: 'rdoor', personId: 'p52', status: 'accepted' }
  });
  const lead = user('lead@example.com'), vol = user('vol@example.com'), lead2 = user('lead2@example.com'), visitor = user('visitor@example.com'), mate = user('mate@example.com'), home = user('home@example.com');
  const published = (db) => db.collection('assignments').where('state', '==', 'published');

  await t('rosters: before the existing rosters are prepared everything works as it did, and nothing can be a draft', async () => {
    await can(vol.collection('assignments').where('personId', '==', 'p51').get()); await can(vol.collection('assignments').get());
    await can(vol.doc('assignments/old51').get()); await can(vol.doc('assignments/old51').update({ status: 'accepted', updatedAt: 'x' }));
    await can(published(vol).get());                                                              // the newer question is always allowed
    await cannot(rosters.doc('assignments/early').set(turn())); await cannot(admin.doc('assignments/early').set(turn()));
    await cannot(rosters.doc('assignments/old51').update({ state: 'draft' }));
    await cannot(rosters.doc('rosterPeriods/2027-01').set({ state: 'draft', teams: {} }));
    await can(rosters.doc('assignments/plain').set({ serviceId: 'rfeb', positionId: 'rdoor', personId: 'p51', status: 'pending' }));   // an older app
    await can(rosters.doc('assignments/plain').delete());
  });

  await t('rosters: choosing a team’s leaders – Administrators, Pastors and Roster coordinators, together with the list of leaders', async () => {
    const appoint = (db, id, ids, by) => { const b = db.batch(); b.update(db.doc('teams/' + id), Object.assign({ leaderIds: ids }, by ? { rosteredBy: by } : {})); b.set(db.doc('rosterConfig/leaders'), { by: { [id]: ids.join(' ') } }, { merge: true }); return b.commit(); };
    await cannot(rosters.doc('teams/rsound').update({ leaderIds: ['p50'] }));                      // not without the list
    await cannot(appoint(lead, 'rsound', ['p50'], 'leaders')); await cannot(appoint(kids, 'rsound', ['p50']));   // nobody appoints themselves
    await can(appoint(pastor, 'rsound', ['p50'], 'leaders'));                                      // a Pastor without the rosters tick too
    await cannot(pastor.doc('teams/rsound').update({ name: 'Sound and light' }));                  // …but nothing else about a team
    await can(appoint(rosters, 'rwel', ['p52'])); await can(appoint(admin, 'rtea', ['p50', 'p52'], 'leaders'));
    await can(appoint(rosters, 'rtea', ['p50']));
    await cannot(lead.doc('teams/rsound').update({ rosteredBy: 'office' })); await cannot(lead.doc('rosterConfig/leaders').set({ by: {} }));
    await cannot(rosters.doc('teams/rsound').update({ rosteredBy: 'everyone' }));
    await can(rosters.doc('teams/rsound').update({ name: 'Sound' }));                              // an ordinary change needs nothing extra
    await cannot(rosters.doc('teams/rwel').delete());                                              // a led team goes with its line in the list
    await can(vol.doc('rosterConfig/main').get());
  });

  await t('rosters: the switches – drafts are switched on once, by an Administrator, and never off', async () => {
    await cannot(rosters.doc('rosterConfig/main').set({ draftsOn: true })); await cannot(lead.doc('rosterConfig/main').set({ allowLeaderPostPublishEdits: true }));
    await cannot(pastor.doc('rosterConfig/main').set({ allowLeaderPostPublishEdits: true }));
    await can(rosters.doc('rosterConfig/main').set({ allowLeaderPostPublishEdits: false }));
    await can(admin.doc('assignments/old51').update({ state: 'published' }));                      // what the preparation does
    await can(admin.doc('rosterConfig/main').set({ draftsOn: true }, { merge: true }));
    await can(admin.doc('rosterConfig/main').set({ draftsOn: true }, { merge: true }));            // again: harmless
    await cannot(admin.doc('rosterConfig/main').set({ draftsOn: false }, { merge: true })); await cannot(admin.doc('rosterConfig/main').set({ allowLeaderPostPublishEdits: true }));
    await cannot(admin.doc('rosterConfig/main').delete()); await cannot(admin.doc('rosterConfig/leaders').delete());
    await cannot(admin.doc('rosterConfig/main').set({ other: 1 }, { merge: true }));
  });

  await t('rosters: a month – the roster team opens it and publishes it; nobody deletes it', async () => {
    await can(rosters.doc('rosterPeriods/2027-01').set({ state: 'draft', teams: {} }));
    await cannot(rosters.doc('rosterPeriods/2027-13').set({ state: 'draft', teams: {} })); await cannot(rosters.doc('rosterPeriods/2027-03').set({ state: 'maybe', teams: {} }));
    await cannot(pastor.doc('rosterPeriods/2027-03').set({ state: 'draft', teams: {} })); await cannot(lead.doc('rosterPeriods/2027-03').set({ state: 'draft', teams: {} }));
    await can(vol.doc('rosterPeriods/2027-01').get()); await cannot(admin.doc('rosterPeriods/2027-01').delete());
  });

  await t('rosters: a volunteer never sees a draft – not their own, not someone else’s, not through who is serving where', async () => {
    await can(rosters.doc('assignments/d51').set(turn())); await can(rosters.doc('assignments/d54').set(turn({ personId: 'p54', positionId: 'rdoor', teamId: 'rwel' })));
    await cannot(vol.doc('assignments/d51').get()); await cannot(vol.doc('assignments/d54').get()); await cannot(visitor.doc('assignments/d51').get());
    await cannot(vol.collection('assignments').get()); await cannot(vol.collection('assignments').where('personId', '==', 'p51').get());
    await cannot(vol.collection('assignments').where('state', '==', 'draft').get()); await cannot(vol.collection('assignments').where('personId', '==', 'p51').where('state', '==', 'draft').get());
    await can(published(vol).get()); await can(published(vol).where('personId', '==', 'p51').get()); await can(published(visitor).get());
    await cannot(vol.doc('assignments/d51').update({ status: 'accepted', updatedAt: 'x' }));        // nor answers one
    await cannot(vol.doc('assignments/old51').update({ state: 'draft' })); await cannot(vol.doc('assignments/d51').update({ state: 'published' }));
    for (const db of [admin, pastor, rosters, kids, lead, lead2]) await can(db.doc('assignments/d51').get());   // the staff, and the team leaders
    await can(lead2.collection('assignments').get());                                             // leaders see every team's, so clashes show
  });

  await t('rosters: turns from before drafts stay readable, for the staff and for the person', async () => {
    await can(rosters.doc('assignments/old52').get()); await can(kids.collection('assignments').get());
    await can(vol.doc('assignments/old51').get()); await can(vol.doc('assignments/old52').get());   // no state: counts as published
    await can(vol.doc('assignments/old51').update({ status: 'declined', declinedAt: '2027-02-06 20:00', updatedAt: 'x' }));
    await cannot(vol.doc('assignments/old51').update({ status: 'declined', reason: 'Not well', updatedAt: 'y' }));   // never a reason on the turn
    await cannot(vol.doc('assignments/old51').update({ status: 'declined', declineReason: 'Not well' }));
    await cannot(rosters.doc('assignments/nostate').set({ serviceId: 'rfeb', positionId: 'rdoor', personId: 'p51', status: 'pending' }));   // a new turn must say what it is
  });

  await t('rosters: a leader rosters only their own team, and only while it is set to Team leaders', async () => {
    await can(lead.doc('assignments/L1').set(turn())); await can(lead.doc('assignments/L1').update({ personId: 'p54', updatedAt: 'x' }));
    await cannot(lead.doc('assignments/L2').set(turn({ positionId: 'rdoor', teamId: 'rwel' })));     // Welcomers isn't theirs
    await cannot(lead.doc('assignments/L3').set(turn({ positionId: 'rdoor' })));                     // …nor by calling it Sound
    await cannot(lead.doc('assignments/L4').set(turn({ periodId: '2027-02' }))); await cannot(lead.doc('assignments/L5').set(turn({ serviceId: 'rfeb' })));   // the service's own month
    await cannot(lead.doc('assignments/L6').set(turn({ state: 'published' })));                      // a leader never publishes a turn
    await cannot(lead.doc('assignments/L1').update({ state: 'published' })); await cannot(lead.doc('assignments/L1').update({ positionId: 'rdoor' }));
    await cannot(lead.doc('assignments/L1').update({ status: 'accepted' }));                         // nobody has been asked yet
    await cannot(lead.doc('assignments/L7').set(turn({ note: 'x' }))); await cannot(lead.doc('assignments/d54').update({ personId: 'p50' })); await cannot(lead.doc('assignments/d54').delete());
    await cannot(lead.doc('assignments/old52').update({ status: 'declined' })); await cannot(lead.doc('assignments/old52').delete());   // no team noted: the office's
    await cannot(lead2.doc('assignments/L8').set(turn({ positionId: 'rdoor', teamId: 'rwel' })));    // a leader of a team the office rosters
    await cannot(lead2.doc('assignments/d54').update({ personId: 'p52' })); await cannot(lead2.doc('assignments/d54').delete());
    await cannot(vol.doc('assignments/L9').set(turn())); await cannot(pastor.doc('assignments/L9').set(turn()));
    await can(lead.doc('assignments/L1').delete());
    // The same on a shared sign-in (four people): the checks must stay within Firestore's 1000 steps
    await can(home.doc('assignments/H1').set(turn())); await can(home.doc('assignments/H1').update({ personId: 'p57', updatedAt: 'x' })); await can(home.doc('assignments/H1').delete());
    await cannot(home.doc('assignments/H2').set(turn({ positionId: 'rdoor', teamId: 'rwel' })));
  });

  await t('rosters: a leader marks their own team ready, and never changes the month itself', async () => {
    const mark = (db, team, state, more) => db.doc('rosterPeriods/2027-01').set(Object.assign({ teams: { [team]: state }, lastTeam: team, updatedAt: 'x' }, more), { merge: true });
    await can(mark(lead, 'rsound', 'ready')); await can(mark(lead, 'rsound', 'draft')); await can(mark(lead, 'rsound', 'ready'));
    await cannot(mark(lead, 'rwel', 'ready')); await cannot(mark(lead2, 'rwel', 'ready')); await cannot(mark(vol, 'rsound', 'draft'));
    await cannot(mark(lead, 'rsound', 'published')); await cannot(mark(lead, 'rsound', 'ready', { state: 'published' })); await cannot(mark(lead, 'rsound', 'draft', { state: 'ready' }));
    await cannot(lead.doc('rosterPeriods/2027-01').set({ teams: { rsound: 'draft', rwel: 'ready' }, lastTeam: 'rsound' }, { merge: true }));
    await cannot(lead.doc('rosterPeriods/2027-01').update({ state: 'published' })); await cannot(pastor.doc('rosterPeriods/2027-01').update({ state: 'published' }));
  });

  await t('rosters: after publishing, a leader changes their own team’s turns only when the church allows it', async () => {
    await can(rosters.doc('assignments/d51').update({ state: 'published' })); await can(rosters.doc('rosterPeriods/2027-01').update({ state: 'published', publishedBy: 'p05' }));
    await can(vol.doc('assignments/d51').get()); await can(vol.doc('assignments/d51').update({ status: 'accepted', updatedAt: 'x' }));
    await cannot(vol.doc('assignments/d54').get());                                               // one left as a draft stays hidden
    await cannot(lead.doc('rosterPeriods/2027-01').set({ teams: { rsound: 'draft' }, lastTeam: 'rsound' }, { merge: true }));
    const note = (o) => Object.assign({ kind: 'roster', groupId: '', audience: '', title: '', body: 'Sound, 10 Jan', fromId: 'p50', fromName: 'A p50', to: ['p51'], deliveredBy: [], readBy: [], roster: 'ask', turns: ['d51'], createdAt: 'x', updatedAt: 'x' }, o);
    await cannot(lead.doc('assignments/d51').update({ personId: 'p54', status: 'pending' })); await cannot(lead.doc('assignments/P1').set(turn({ state: 'published' })));
    await cannot(lead.doc('assignments/P0').set(turn())); await cannot(lead.doc('messages/rn1').set(note()));
    await can(rosters.doc('rosterConfig/main').set({ allowLeaderPostPublishEdits: true }, { merge: true }));
    await can(lead.doc('messages/rn1').set(note())); await can(lead.doc('messages/rn2').set(note({ roster: 'off' })));
    await cannot(lead.doc('messages/rn3').set(note({ to: ['p54'] }))); await cannot(lead.doc('messages/rn3').set(note({ roster: 'remind' })));   // only the person on that turn
    await cannot(lead.doc('messages/rn3').set(note({ turns: ['old52'], to: ['p52'] }))); await cannot(lead2.doc('messages/rn3').set(note({ fromId: 'p52', fromName: 'A p52' })));
    await can(lead.doc('assignments/P1').set(turn({ state: 'published', personId: 'p54' }))); await cannot(lead.doc('assignments/P2').set(turn()));   // published, never a draft
    await can(lead.doc('assignments/d51').update({ personId: 'p54', status: 'pending' })); await can(lead.doc('assignments/d51').update({ personId: 'p51' }));
    await cannot(lead2.doc('assignments/P3').set(turn({ state: 'published', positionId: 'rdoor', teamId: 'rwel' }))); await cannot(lead.doc('assignments/d54').delete());
    await can(lead.doc('assignments/P1').delete());
    await can(rosters.doc('teams/rsound').update({ rosteredBy: 'office' }));                       // back to the office: still a leader, no more editing
    await cannot(lead.doc('assignments/d51').update({ personId: 'p54' })); await can(lead.doc('assignments/d51').get());
    await can(rosters.doc('teams/rsound').update({ rosteredBy: 'leaders' }));
  });

  await t('rosters: “no longer needed” – a leader may still send it once the turn is gone, only to the person who was on it', async () => {
    const off = (id, to, o) => Object.assign({ kind: 'roster', groupId: '', audience: '', title: '', body: 'Sound, 10 Jan', fromId: 'p50', fromName: 'A p50', to: [to], deliveredBy: [], readBy: [], roster: 'off', turns: [id], createdAt: 'x', updatedAt: 'x' }, o);
    const note = (id, o) => Object.assign({ c: 'assignments', id, _at: x.at(), personId: 'p54', teamId: 'rsound' }, o);
    const takeOff = (db, id, o) => { const b = db.batch(); b.delete(db.doc('assignments/' + id)); b.set(db.doc('goneStaff/assignments~' + id), note(id, o)); return b.commit(); };
    const pub = (o) => turn(Object.assign({ state: 'published', personId: 'p54' }, o));
    await seed({ 'assignments/T1': pub(), 'assignments/T2': pub(), 'assignments/T3': pub({ status: 'declined' }), 'assignments/T4': pub({ positionId: 'rdoor', teamId: 'rwel' }), 'assignments/T5': pub({ status: 'accepted' }),
      'assignments/T6': pub(), 'assignments/T7': turn({ personId: 'p54', periodId: '2027-03', serviceId: 'rmar' }), 'services/rmar': { date: '2027-03-07', time: '10:00', name: 'Morning' }, 'rosterPeriods/2027-03': { state: 'draft', teams: {} } });
    // The note is true, and only comes with the delete itself
    await cannot(lead.doc('goneStaff/assignments~T1').set(note('T1'))); await cannot(lead.doc('goneStaff/assignments~T99').set(note('T99')));
    await cannot(takeOff(lead, 'T1', { personId: 'p51' })); await cannot(takeOff(lead, 'T1', { teamId: 'rwel' })); await cannot(takeOff(lead, 'T1', { personId: '' })); await cannot(takeOff(lead, 'T1', { reason: 'Not well' }));
    await cannot(takeOff(lead, 'T3'));                                                             // they had already said no
    await cannot(takeOff(lead, 'T7')); await can(lead.doc('assignments/T7').delete());              // a draft goes without a word…
    await cannot(lead.doc('messages/of7').set(off('T7', 'p54')));                                   // …and nobody can be told about it
    await cannot(takeOff(lead, 'T4', { teamId: 'rwel' })); await cannot(takeOff(lead2, 'T1')); await cannot(takeOff(vol, 'T1')); await cannot(takeOff(mate, 'T1'));
    await can(takeOff(lead, 'T1')); await can(takeOff(home, 'T5'));                                 // and on a shared sign-in (Firestore's 1000 steps)
    await cannot(lead.doc('goneStaff/assignments~T1').get()); await cannot(mate.doc('goneStaff/assignments~T1').get()); await cannot(lead.doc('goneStaff/assignments~T1').set(note('T1', { personId: 'p51' })));
    // The message: that person, that turn, that team's leader
    await cannot(lead.doc('messages/of1').set(off('T1', 'p51'))); await cannot(lead.doc('messages/of1').set(off('T1', 'p54', { to: ['p54', 'p51'] }))); await cannot(lead.doc('messages/of1').set(off('T1', 'p54', { turns: ['T1', 'T2'] })));
    await cannot(lead.doc('messages/of1').set(off('T1', 'p54', { roster: 'ask' }))); await cannot(lead.doc('messages/of1').set(off('T1', 'p54', { roster: 'remind' })));
    await cannot(lead2.doc('messages/of1').set(off('T1', 'p54', { fromId: 'p52', fromName: 'A p52' }))); await cannot(vol.doc('messages/of1').set(off('T1', 'p54', { fromId: 'p51', fromName: 'A p51' })));
    await cannot(lead.doc('messages/of1').set(off('T99', 'p54')));                                  // a turn that never was
    await can(rosters.doc('assignments/T6').delete()); await cannot(lead.doc('messages/of1').set(off('T6', 'p54')));   // the office took them off: the office tells them
    await can(rosters.doc('rosterConfig/main').set({ allowLeaderPostPublishEdits: false }, { merge: true })); await cannot(lead.doc('messages/of1').set(off('T1', 'p54')));
    await can(rosters.doc('rosterConfig/main').set({ allowLeaderPostPublishEdits: true }, { merge: true }));
    await can(rosters.doc('teams/rsound').update({ rosteredBy: 'office' })); await cannot(lead.doc('messages/of1').set(off('T1', 'p54'))); await can(rosters.doc('teams/rsound').update({ rosteredBy: 'leaders' }));
    await can(lead.doc('messages/of1').set(off('T1', 'p54'))); await can(home.doc('messages/of5').set(off('T5', 'p54')));
    // A Roster coordinator, whoever sent the first message
    await can(rosters.doc('messages/of6').set(off('T6', 'p54', { fromId: 'p05', fromName: 'A p05' })));
  });

  await t('rosters: “can’t make it” – the roster team and that team’s leaders hear it; the reason never reaches a Pastor', async () => {
    const no = (o) => Object.assign({ kind: 'roster', groupId: '', audience: '', title: '', body: 'Sound, 10 Jan', fromId: 'p51', fromName: 'A p51', to: ['p01', 'p05', 'p50'], deliveredBy: [], readBy: [], roster: 'declined', turns: ['d51'], createdAt: 'x', updatedAt: 'x' }, o);
    const why = (o) => Object.assign({ fromId: 'p51', to: ['p01', 'p05', 'p50'], text: 'In hospital', createdAt: '2027-01-08 09:00', updatedAt: 'x' }, o);
    await can(vol.doc('messages/no1').set(no())); await cannot(vol.doc('messages/no2').set(no({ to: ['p50', 'p52'] }))); await cannot(vol.doc('messages/no2').set(no({ to: ['p54'] })));
    await cannot(vol.doc('messages/no2').set(no({ turns: ['old51'], to: ['p50'] })));               // a turn with no team noted: the roster team only
    await seed({ 'assignments/gone51': turn({ state: 'published', teamId: 'rgone' }) });             // its team was joined to another: still heard by the roster team
    await can(vol.doc('messages/no3').set(no({ turns: ['gone51'], to: ['p01', 'p05'] }))); await cannot(vol.doc('messages/no4').set(no({ turns: ['gone51'] })));
    await cannot(vol.doc('declineNotes/no9').set(why())); await cannot(vol.doc('declineNotes/no1').set(why({ to: ['p01', 'p02'] }))); await cannot(mate.doc('declineNotes/no1').set(why({ fromId: 'p54' })));
    await cannot(vol.doc('declineNotes/no1').set(why({ text: 'x'.repeat(301) })));
    await can(vol.doc('declineNotes/no1').set(why()));
    for (const db of [admin, rosters, lead, vol]) await can(db.doc('declineNotes/no1').get());
    for (const db of [pastor, kids, lead2, mate, visitor]) await cannot(db.doc('declineNotes/no1').get());
    await cannot(pastor.collection('declineNotes').get()); await can(lead.collection('declineNotes').where('to', 'array-contains', 'p50').get()); await can(admin.collection('declineNotes').get());
    await cannot(vol.doc('declineNotes/no1').update({ text: 'Other' })); await cannot(mate.doc('declineNotes/no1').delete());
    await can(pastor.doc('messages/no1').get()); await can(pastor.doc('declineNotes/no1').delete());  // a Pastor deleting the message clears it, unread
  });

  await t('rosters: joining a team – an open role at once, any other only through its leader or the roster team', async () => {
    const skill = (o) => Object.assign({ personId: 'p51', positionId: 'rcup', frequency: 'monthly', times: [] }, o);
    await can(vol.doc('skills/s1').set(skill())); await cannot(vol.doc('skills/s2').set(skill({ positionId: 'rdoor' }))); await cannot(vol.doc('skills/s2').set(skill({ positionId: 'rdesk' })));   // none chosen: needs approval
    await cannot(vol.doc('skills/s2').set(skill({ personId: 'p54' }))); await cannot(vol.doc('skills/s2').set(skill({ extra: 1 }))); await cannot(vol.doc('skills/s1').update({ frequency: 'weekly' })); await cannot(vol.doc('skills/s1').delete());
    await cannot(lead.doc('skills/s3').set(skill({ positionId: 'rdoor', personId: 'p54' }))); await can(lead.doc('skills/s3').set(skill({ positionId: 'rdesk', personId: 'p54', trainee: true })));
    await can(lead2.doc('skills/s4').set(skill({ positionId: 'rdoor', personId: 'p54' })));          // says yes for their team, even if the office rosters it
    await cannot(lead.doc('positions/rdesk').update({ signup: 'open' })); await cannot(pastor.doc('positions/rdesk').update({ signup: 'open' })); await cannot(rosters.doc('positions/rdesk').update({ signup: 'maybe' }));
    await can(pastor.doc('positions/rdesk').update({ tooltip: 'At the back', updatedAt: 'x' }));     // as the app saves it
    await can(rosters.doc('positions/rdesk').update({ requirements: ['child-protection'] }));
    await seed({ 'serveOffers/f0': { personId: 'p51', positionId: 'rdesk', teamId: 'rsound', kind: 'join', status: 'waiting' } });
    const offer = (o) => Object.assign({ personId: 'p54', positionId: 'rdoor', teamId: 'rwel', kind: 'join', frequency: 'monthly', note: '', status: 'waiting' }, o);
    await can(mate.doc('serveOffers/f1').set(offer())); await cannot(mate.doc('serveOffers/f2').set(offer({ teamId: 'rsound' }))); await cannot(mate.doc('serveOffers/f2').set(offer({ kind: 'stop' })));
    await can(lead2.doc('serveOffers/f1').get()); await can(lead2.collection('serveOffers').where('teamId', '==', 'rwel').get());
    await cannot(lead.doc('serveOffers/f1').get()); await cannot(lead2.collection('serveOffers').get()); await cannot(vol.doc('serveOffers/f1').get());
    await cannot(lead2.doc('serveOffers/f1').update({ status: 'waiting', frequency: 'weekly' })); await cannot(lead.doc('serveOffers/f1').delete());
    await can(lead2.doc('serveOffers/f1').update({ status: 'declined', reply: 'The team is full for now' }));
    const m = (o) => Object.assign({ kind: 'roster', groupId: '', audience: '', title: '', body: 'Hello', fromId: 'p52', fromName: 'A p52', to: ['p54'], deliveredBy: [], readBy: [], createdAt: 'x', updatedAt: 'x' }, o);
    await can(lead2.doc('messages/j1').set(m({ roster: 'offer', turns: ['f1'] }))); await cannot(lead.doc('messages/j2').set(m({ roster: 'offer', turns: ['f1'], fromId: 'p50', fromName: 'A p50' })));
    await cannot(lead2.doc('messages/j2').set(m({ roster: 'offer', turns: ['f1'], to: ['p51'] })));
    await can(rosters.doc('messages/j3').set(m({ roster: 'offer', turns: ['f1'], fromId: 'p05', fromName: 'A p05' })));
    await can(lead2.doc('messages/j4').set(m({ roster: 'welcome', turns: ['s4'] }))); await cannot(lead2.doc('messages/j5').set(m({ roster: 'welcome', turns: ['s3'] })));
    const joined = (to) => m({ roster: 'joined', turns: ['s1'], fromId: 'p51', fromName: 'A p51', to });
    await can(vol.doc('messages/j6').set(joined(['p05', 'p50']))); await cannot(vol.doc('messages/j7').set(joined(['p52']))); await cannot(mate.doc('messages/j7').set(Object.assign(joined(['p50']), { fromId: 'p54', fromName: 'A p54' })));
    const talk = (to) => m({ roster: 'lead', turns: ['rjan'], fromId: 'p50', fromName: 'A p50', to });
    await can(lead.doc('messages/j8').set(talk(['p52']))); await can(lead.doc('messages/j9').set(talk(['p05']))); await cannot(lead.doc('messages/j10').set(talk(['p51'])));
    await cannot(vol.doc('messages/j10').set(Object.assign(talk(['p52']), { fromId: 'p51', fromName: 'A p51' })));
  });

  await t('rosters: asking the whole team to take a turn – the first to say yes gets it', async () => {
    await can(rosters.doc('assignments/d51').update({ cover: ['p54', 'p50'], status: 'declined', declinedAt: '2027-01-08 09:00' }));
    const ask = (o) => Object.assign({ fromId: 'p51', fromName: 'A', toId: '', toName: '', toIds: ['p54', 'p50'], serviceId: 'rjan', positionId: 'rdesk', status: 'asked', createdAt: 'x', updatedAt: 'x' }, o);
    await cannot(vol.doc('serveSwaps/d51').set(ask({ toIds: ['p54', 'p52'] }))); await cannot(mate.doc('serveSwaps/d51').set(ask())); await can(vol.doc('serveSwaps/d51').set(ask()));
    await can(mate.collection('serveSwaps').where('toIds', 'array-contains', 'p54').get()); await cannot(lead2.doc('serveSwaps/d51').get());
    const cover = (o) => Object.assign({ kind: 'roster', groupId: '', audience: '', title: '', body: 'Please?', fromId: 'p51', fromName: 'A p51', to: ['p54', 'p50'], deliveredBy: [], readBy: [], roster: 'cover', turns: ['d51'], createdAt: 'x', updatedAt: 'x' }, o);
    await can(vol.doc('messages/c1').set(cover())); await cannot(vol.doc('messages/c2').set(cover({ to: ['p54', 'p52'] })));
    await cannot(lead2.doc('assignments/d51').update({ personId: 'p52', status: 'accepted' })); await cannot(mate.doc('serveSwaps/d51').update({ status: 'taken', toId: 'p54' }));   // the turn first
    await can(lead.doc('serveSwaps/d51').update({ nos: ['p50'] })); await cannot(mate.doc('serveSwaps/d51').update({ nos: ['p50', 'p51'] }));
    await cannot(mate.doc('assignments/d51').update({ personId: 'p50', status: 'accepted' }));
    await can(mate.doc('assignments/d51').update({ personId: 'p54', status: 'accepted', updatedAt: 'y' })); await can(mate.doc('serveSwaps/d51').update({ status: 'taken', toId: 'p54', toName: 'A' }));
    await cannot(vol.doc('assignments/d51').update({ status: 'accepted', updatedAt: 'z' }));         // it is theirs now
    // A shared sign-in: says no, tells the roster team and the leader with a reason, asks the team; another on it takes a turn over, joins an open role
    await can(rosters.doc('assignments/h50').set(turn({ personId: 'p50', state: 'published', cover: ['p54', 'p57'] }))); await can(home.doc('assignments/h50').update({ status: 'declined', declinedAt: '2027-01-08 09:00', updatedAt: 'x' }));
    await can(home.doc('messages/h1').set(cover({ roster: 'declined', turns: ['h50'], fromId: 'p50', fromName: 'A p50', to: ['p01', 'p05', 'p50'] })));
    await can(home.doc('declineNotes/h1').set({ fromId: 'p50', to: ['p01', 'p05', 'p50'], text: 'Away', createdAt: 'x' }));
    await can(home.doc('serveSwaps/h50').set(ask({ fromId: 'p50', toIds: ['p54', 'p57'] }))); await can(home.doc('messages/h2').set(cover({ turns: ['h50'], fromId: 'p50', fromName: 'A p50', to: ['p54', 'p57'] })));
    await can(home.doc('assignments/h50').update({ personId: 'p57', status: 'accepted', updatedAt: 'y' })); await can(home.doc('serveSwaps/h50').update({ status: 'taken', toId: 'p57', toName: 'A' }));
    await can(home.doc('skills/h3').set({ personId: 'p57', positionId: 'rcup', frequency: 'monthly', times: [] })); await can(home.doc('messages/h3').set(cover({ roster: 'joined', turns: ['h3'], fromId: 'p57', fromName: 'A p57', to: ['p05', 'p50'] })));
    await can(home.doc('messages/h4').set(cover({ roster: 'lead', turns: ['rjan'], fromId: 'p50', fromName: 'A p50', to: ['p52'] })));
    await can(home.doc('messages/h5').set(cover({ roster: 'ask', turns: ['h50'], fromId: 'p50', fromName: 'A p50', to: ['p57'] })));
  });

  await t('rosters: the Serve page – everyone who signs in reads the roles and offers for themselves; an attendee too, and never for someone else', async () => {
    const offer = (o) => Object.assign({ personId: 'p53', positionId: 'rdesk', teamId: 'rsound', kind: 'join', frequency: 'monthly', note: '', status: 'waiting' }, o), stranger = user('stranger@example.com');
    for (const c of ['teams', 'positions', 'services']) { await can(visitor.collection(c).get()); await can(vol.collection(c).get()); await cannot(stranger.collection(c).get()); }
    await can(visitor.doc('serveOffers/sv1').set(offer())); await cannot(visitor.doc('serveOffers/sv2').set(offer({ personId: 'p54' }))); await cannot(visitor.doc('serveOffers/sv2').set(offer({ status: 'accepted' })));
    await can(visitor.doc('skills/sv1').set({ personId: 'p53', positionId: 'rcup', frequency: 'monthly', times: [] }));   // an open role
    await cannot(visitor.doc('skills/sv2').set({ personId: 'p53', positionId: 'rdesk', frequency: 'monthly', times: [] })); await cannot(visitor.doc('skills/sv2').set({ personId: 'p54', positionId: 'rcup', frequency: 'monthly', times: [] }));
    await cannot(visitor.collection('skills').get()); await cannot(visitor.collection('serveOffers').get()); await cannot(stranger.doc('serveOffers/sv2').set(offer()));
  });

  await t('rosters: service dates – Administrators, Roster coordinators, Pastors and the church secretary; nobody else', async () => {
    const secretary = user('secretary@example.com'), helper = user('helper@example.com'), carer = user('carer@example.com'), desk = user('desk@example.com'), stranger = user('stranger@example.com');
    const day = (o) => Object.assign({ date: '2027-04-02', time: '09:00', name: 'Good Friday', special: true }, o);
    let n = 0;
    for (const db of [admin, rosters, pastor, secretary, desk]) {
      const id = 'services/rd' + (++n);
      await can(db.doc(id).set(day())); await can(db.doc(id).update({ time: '10:00' })); await can(db.doc(id).update({ cancelled: true, cancelReason: 'Snow' })); await can(db.doc(id).get());
      await can(db.doc(id).delete());
    }
    await seed({ 'services/rgf': day(), 'services/rbusy': day(), 'crews/rbusy': { people: ['p51'], list: [] } });
    for (const db of [lead, lead2, carer, vol, helper, visitor, kids]) {
      await cannot(db.doc('services/rno').set(day())); await cannot(db.doc('services/rgf').update({ time: '10:00' })); await cannot(db.doc('services/rgf').update({ cancelled: true })); await cannot(db.doc('services/rgf').delete());
      await can(db.doc('services/rgf').get()); await can(db.collection('services').get());           // reading stays as it was
    }
    await cannot(stranger.doc('services/rgf').get()); await cannot(stranger.doc('services/rno').set(day()));
    // People are serving there: the others cancel it, only the roster team deletes it
    await cannot(pastor.doc('services/rbusy').delete()); await cannot(secretary.doc('services/rbusy').delete()); await can(secretary.doc('services/rbusy').update({ cancelled: true })); await can(rosters.doc('services/rbusy').delete());
    // …and dates are all it gives: no roster, team, role or month
    for (const db of [secretary, pastor]) {
      await cannot(db.doc('assignments/rx').set(turn({ state: 'published' }))); await cannot(db.doc('rosterPeriods/2027-04').set({ state: 'draft', teams: {} })); await cannot(db.doc('positions/rdesk').update({ name: 'x' })); await cannot(db.doc('teams/rsound').update({ name: 'x' }));
    }
    await cannot(secretary.doc('assignments/d54').get()); await cannot(secretary.collection('assignments').get());   // nor a draft
  });

  await t('rosters: “Let the people serving know” – a Pastor or the secretary tells only people on a published turn, and only what is true', async () => {
    const secretary = user('secretary@example.com'), helper = user('helper@example.com'), carer = user('carer@example.com'), desk = user('desk@example.com');
    const on = (o) => turn(Object.assign({ serviceId: 'roff', state: 'published', personId: 'p54', periodId: '2027-05' }, o));
    const tell = (from, id, to, o) => Object.assign({ kind: 'roster', groupId: '', audience: '', title: '', body: 'The service is cancelled', fromId: from, fromName: 'A ' + from, to: [to], deliveredBy: [], readBy: [], roster: 'cancelled', turns: [id], createdAt: 'x', updatedAt: 'x' }, o);
    await seed({ 'services/roff': { date: '2027-05-02', time: '10:00', name: 'Morning', cancelled: true }, 'services/ron': { date: '2027-05-09', time: '10:00', name: 'Morning' },
      'assignments/C1': on(), 'assignments/C2': on({ state: 'draft' }), 'assignments/C3': on({ status: 'declined' }), 'assignments/C4': on({ serviceId: 'ron' }), 'assignments/C5': on({ status: 'accepted' }) });
    let n = 0;
    for (const [db, me] of [[pastor, 'p02'], [secretary, 'p58']]) {   // not desk (the secretary fourth on a shared sign-in): this message runs out of Firestore's 1000 steps there - on the roadmap
      const put = (id, to, o) => db.doc('messages/day' + (++n)).set(tell(me, id, to, o));
      await can(put('C1', 'p54')); await can(put('C5', 'p54')); await can(put('C4', 'p54', { roster: 'back' }));
      await cannot(put('C2', 'p54'));                                                      // a draft: they were never told
      await cannot(put('C3', 'p54'));                                                      // they had said no
      await cannot(put('C1', 'p51')); await cannot(put('C1', 'p54', { to: ['p54', 'p51'] })); await cannot(put('C1', 'p54', { turns: ['C1', 'C2'] })); await cannot(put('C99', 'p54'));
      await cannot(put('C4', 'p54')); await cannot(put('C1', 'p54', { roster: 'back' }));   // it isn't cancelled; it isn't back
      for (const k of ['ask', 'off', 'remind', 'awayask']) await cannot(put('C1', 'p54', { roster: k }));   // nothing else the roster team sends
    }
    for (const [db, me] of [[lead, 'p50'], [vol, 'p51'], [visitor, 'p53'], [helper, 'p59'], [carer, 'p60'], [kids, 'p04']]) await cannot(db.doc('messages/dayno').set(tell(me, 'C1', 'p54')));
    await can(rosters.doc('messages/dayros').set(tell('p05', 'C1', 'p54', { turns: ['C1', 'C5'] })));   // the roster team, as before
  });

  await t('rosters: a leader never reads people, contacts or pastoral records, and only their own team’s list', async () => {
    await seed({ 'teamPools/rsound': { people: [], skills: [], away: [], groups: [] }, 'teamPools/rwel': { people: [] }, 'blockouts/rb1': { personId: 'p51', from: '2027-01-10', to: '2027-01-10', reason: 'Away: operation' }, 'away/rl1': { personId: 'p02', from: '2027-01-10', to: '2027-01-10' },
      'notes/p51': { entries: [] }, 'contacts/p51': { shareAddress: 'x' }, 'details/p51': { familyRole: 'adult' } });
    for (const p of ['people/p51', 'details/p51', 'contacts/p51', 'notes/p51', 'blockouts/rb1', 'away/rl1', 'skills/s3', 'teamPools/rwel']) await cannot(lead.doc(p).get());
    await cannot(lead.collection('people').get()); await cannot(lead.collection('skills').get()); await cannot(lead.collection('teamPools').get());
    await can(lead.doc('teamPools/rsound').get()); await cannot(lead.doc('teamPools/rsound').set({ people: [] })); await cannot(lead2.doc('teamPools/rwel').get()); await cannot(vol.doc('teamPools/rsound').get());
    // No longer a leader: drafts are closed again at once
    const b = rosters.batch(); b.update(rosters.doc('teams/rwel'), { leaderIds: [] }); b.set(rosters.doc('rosterConfig/leaders'), { by: { rwel: '' } }, { merge: true }); await can(b.commit());
    await cannot(lead2.doc('assignments/d54').get()); await cannot(lead2.collection('assignments').get()); await can(rosters.doc('teams/rwel').delete());
  });
}
