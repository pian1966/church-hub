/*
 * Church & Trellis – who may see and change draft rosters, and what a team leader may do (docs/ROSTERING-PLAN.md, Phase 1).
 * One list of checks, run twice so firestore.rules and its copy can't drift apart:
 *   tests/rules.test.mjs             against Google's Firestore emulator (the real rules; on GitHub)
 *   tests/rules-rostering.test.js    against tests/fake-firebase.js (the copy the browser test uses; a quick test)
 *
 * x: { t(name, fn), can(promise), cannot(promise), user(email) → a database as that person, seed({ path: data }) without rules,
 *      at: the server's time, as a save carries it, as: { admin, pastor, rosters, kids } }. Made-up people only.
 */
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const LESS = createRequire(import.meta.url)('./fixtures/serving-less.js');
const read = (f) => readFileSync(new URL('../js/' + f, import.meta.url), 'utf8');
const DEMO = new Function(read('leave-core.js') + '\n' + read('sample.js') + '\nreturn makeSampleData();')();   // the demo church, as the app makes it

export default async function (x) {
  const { t, can, cannot, user, seed } = x, { admin, pastor, rosters, kids } = x.as;
  const person = (first, cat, more) => Object.assign({ firstName: 'A', lastName: first, familyRole: 'adult', category: cat || 'Church Partner' }, more);
  const turn = (o) => Object.assign({ serviceId: 'rjan', positionId: 'rdesk', personId: 'p51', status: 'pending', source: 'manual', state: 'draft', periodId: '2027-01', teamId: 'rsound' }, o);
  const mine = (o) => turn(Object.assign({ updatedBy: 'p50' }, o));        // a turn as the leader of Sound (p50) saves it: it says who set it
  const church = { churchName: 'Test church', rosterTeam: ['p01', 'p05'], rosterExtra: ['p58', 'p59'], crewView: true, attendeeCan: ['names', 'write'] };
  // A leader says yes to an offer: the skill and the end of the offer in one write, as the app sends it
  const sayYes = (db, offerId, k) => { const b = db.batch(); b.set(db.doc('skills/' + k.personId + '_' + k.positionId), Object.assign({ frequency: 'monthly', times: [], offerId }, k)); b.delete(db.doc('serveOffers/' + offerId)); return b.commit(); };
  await seed({
    'settings/church': church,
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
    'roles/four@example.com': { role: 'member', personId: 'p55', also: ['p56', 'p57', 'p53'] },   // four attendees on one sign-in, nobody a leader
    'roles/pair@example.com': { role: 'member', personId: 'p55', also: ['p54'] },                   // a couple: an attendee, then a Church Partner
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
    const appoint = (db, id, ids, by) => { const b = db.batch(); b.update(db.doc('teams/' + id), Object.assign({ leaderIds: ids }, by ? { rosteredBy: by } : {})); b.set(db.doc('rosterConfig/leaders'), { by: { [id]: ids.join(' ') }, lastTeam: id }, { merge: true }); return b.commit(); };
    await cannot(rosters.doc('teams/rsound').update({ leaderIds: ['p50'] }));                      // not without the list
    await cannot(appoint(lead, 'rsound', ['p50'], 'leaders')); await cannot(appoint(kids, 'rsound', ['p50']));   // nobody appoints themselves
    await can(appoint(pastor, 'rsound', ['p50'], 'leaders'));                                      // a Pastor without the rosters tick too
    await cannot(pastor.doc('teams/rsound').update({ name: 'Sound and light' }));                  // …but nothing else about a team
    await can(appoint(rosters, 'rwel', ['p52'])); await can(appoint(admin, 'rtea', ['p50', 'p52'], 'leaders'));
    await cannot(admin.doc('teams/rtea').update({ leaderIds: ['p50 p52'] })); await cannot(appoint(admin, 'rtea', ['p50 p54']));   // one made-up id that would read as two people in the list
    await cannot(appoint(admin, 'rtea', Array(20).fill('x'.repeat(1001))));                        // the list stays small
    await can(appoint(rosters, 'rtea', ['p50']));
    await cannot(lead.doc('teams/rsound').update({ rosteredBy: 'office' })); await cannot(lead.doc('rosterConfig/leaders').set({ by: {}, lastTeam: 'rsound' }));
    await cannot(rosters.doc('teams/rsound').update({ rosteredBy: 'everyone' }));
    await can(rosters.doc('teams/rsound').update({ name: 'Sound' }));                              // an ordinary change needs nothing extra
    // Since when a new leader leads (leadSince, step 13f): written with the choice by whoever may choose – the roster team, and since leader-welcome-rules a Pastor
    // without the rosters tick too, who may also take it out; a department's leader, Children's ministry and a member never
    const since = (db, ids, map) => { const b = db.batch(); b.update(db.doc('teams/rtea'), { leaderIds: ids, leadSince: map }); b.set(db.doc('rosterConfig/leaders'), { by: { rtea: ids.join(' ') }, lastTeam: 'rtea' }, { merge: true }); return b.commit(); };
    const p52 = { p52: '2026-12-24 09:00' };
    await can(since(pastor, ['p50', 'p52'], p52)); await can(since(pastor, ['p50'], x.del()));
    await can(since(rosters, ['p50', 'p52'], p52)); await can(appoint(pastor, 'rtea', ['p50']));
    await can(pastor.doc('teams/rtea').update({ rosteredBy: 'leaders', leadSince: x.del() }));      // one that is over goes with any change they make there
    await cannot(pastor.doc('teams/rtea').update({ leadSince: p52, name: 'Tea and coffee' }));       // …but still nothing else about a department
    await cannot(pastor.doc('teams/rtea').update({ leaderIds: ['p50', 'p52'], leadSince: p52 }));    // …nor a leader without the list of leaders
    for (const db of [lead, kids, vol]) { await cannot(since(db, ['p50', 'p52'], p52)); await cannot(db.doc('teams/rtea').update({ leadSince: { p50: '2026-12-24 09:00' } })); }
    await cannot(lead.doc('teams/rtea').update({ onDecline: 'next', leadSince: p52 }));             // nor beside what a department's leader may change
    await can(since(rosters, ['p50'], {}));
    await cannot(lead.doc('teams/rsound').update({ name: 'Sound and light', aka: ['Sound'] }));    // Rename…: a department's leader can't change its name
    await can(rosters.doc('teams/rsound').update({ name: 'Sound and light', aka: ['Sound'] })); await can(rosters.doc('teams/rsound').update({ name: 'Sound', aka: [] }));   // the office can, with the old name in aka, as the window saves it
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
    // Prepared again with drafts on (0.148.2): an older turn gets its month and team, as the app writes it (patchTurns: the fields, and _at)
    await seed({ 'assignments/prep52': { serviceId: 'rfeb', positionId: 'rdesk', personId: 'p51', status: 'accepted', state: 'published' } });   // prepared before, no month or team
    await cannot(vol.doc('assignments/prep52').update({ periodId: '2027-02' })); await cannot(lead.doc('assignments/prep52').update({ teamId: 'rsound' }));
    await can(admin.doc('assignments/prep52').update({ periodId: '2027-02', teamId: 'rsound', _at: x.at() }));
    await can(admin.doc('assignments/prep52').delete());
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
    await can(lead.doc('assignments/L1').set(mine())); await can(lead.doc('assignments/L1').update({ personId: 'p54', updatedAt: 'x' }));
    await can(lead.doc('assignments/L1a').set(mine({ askedAt: 1765000000000 }))); await cannot(lead.doc('assignments/L1b').set(mine({ askedAt: 'last week' })));   // when they were asked (reminders)
    await can(lead.doc('assignments/L1a').delete());
    await can(lead.doc('assignments/L1t').set(mine({ lineupId: 'gteam1' }))); await can(lead.doc('assignments/L1t').delete());   // part of a team's turn (teams-design.md 7.1)
    await cannot(lead.doc('assignments/L1u').set(mine({ lineupId: 'x'.repeat(41) })));
    await cannot(lead.doc('assignments/L2').set(mine({ positionId: 'rdoor', teamId: 'rwel' })));     // Welcomers isn't theirs
    await cannot(lead.doc('assignments/L3').set(mine({ positionId: 'rdoor' })));                     // …nor by calling it Sound
    await cannot(lead.doc('assignments/L4').set(mine({ periodId: '2027-02' }))); await cannot(lead.doc('assignments/L5').set(mine({ serviceId: 'rfeb' })));   // the service's own month
    await cannot(lead.doc('assignments/L6').set(mine({ state: 'published' })));                      // a leader never publishes a turn
    await cannot(lead.doc('assignments/L1').update({ state: 'published' })); await cannot(lead.doc('assignments/L1').update({ positionId: 'rdoor' }));
    await cannot(lead.doc('assignments/L1').update({ status: 'accepted' }));                         // nobody has been asked yet
    await cannot(lead.doc('assignments/L7').set(mine({ note: 'x' }))); await cannot(lead.doc('assignments/d54').update({ personId: 'p50', updatedBy: 'p50' })); await cannot(lead.doc('assignments/d54').delete());
    await cannot(lead.doc('assignments/old52').update({ status: 'pending', updatedBy: 'p50' })); await cannot(lead.doc('assignments/old52').delete());   // no team noted: the office's
    await cannot(lead2.doc('assignments/L8').set(mine({ updatedBy: 'p52', positionId: 'rdoor', teamId: 'rwel' })));    // a leader of a team the office rosters
    await cannot(lead2.doc('assignments/d54').update({ personId: 'p52', updatedBy: 'p52' })); await cannot(lead2.doc('assignments/d54').delete());
    await cannot(vol.doc('assignments/L9').set(mine({ updatedBy: 'p51' }))); await cannot(pastor.doc('assignments/L9').set(mine({ updatedBy: 'p02' })));
    await can(lead.doc('assignments/L1').delete());
    // The same on a shared sign-in (four people): the checks must stay within Firestore's 1000 steps
    await can(home.doc('assignments/H1').set(mine())); await can(home.doc('assignments/H1').update({ personId: 'p57', updatedAt: 'x' })); await can(home.doc('assignments/H1').delete());
    await cannot(home.doc('assignments/H2').set(mine({ positionId: 'rdoor', teamId: 'rwel' })));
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
    await cannot(lead.doc('assignments/d51').update({ personId: 'p54', status: 'pending', updatedBy: 'p50' })); await cannot(lead.doc('assignments/P1').set(mine({ state: 'published' })));
    await cannot(lead.doc('assignments/P0').set(mine())); await cannot(lead.doc('messages/rn1').set(note()));
    await can(rosters.doc('rosterConfig/main').set({ allowLeaderPostPublishEdits: true }, { merge: true }));
    await can(lead.doc('messages/rn1').set(note())); await can(lead.doc('messages/rn2').set(note({ roster: 'off' })));
    await cannot(lead.doc('messages/rn3').set(note({ to: ['p54'] }))); await cannot(lead.doc('messages/rn3').set(note({ roster: 'remind' })));   // only the person on that turn
    await cannot(lead.doc('messages/rn3').set(note({ turns: ['old52'], to: ['p52'] }))); await cannot(lead2.doc('messages/rn3').set(note({ fromId: 'p52', fromName: 'A p52' })));
    await can(lead.doc('assignments/P1').set(mine({ state: 'published', personId: 'p54' }))); await cannot(lead.doc('assignments/P2').set(mine()));   // published, never a draft
    await can(lead.doc('assignments/d51').update({ personId: 'p54', status: 'pending', updatedBy: 'p50' })); await can(lead.doc('assignments/d51').update({ personId: 'p51' }));
    await cannot(lead2.doc('assignments/P3').set(mine({ updatedBy: 'p52', state: 'published', positionId: 'rdoor', teamId: 'rwel' }))); await cannot(lead.doc('assignments/d54').delete());
    await can(lead.doc('assignments/P1').delete());
    await can(rosters.doc('teams/rsound').update({ rosteredBy: 'office' }));                       // back to the office: still a leader, no more editing
    await cannot(lead.doc('assignments/d51').update({ personId: 'p54' })); await can(lead.doc('assignments/d51').get());
    await can(rosters.doc('teams/rsound').update({ rosteredBy: 'leaders' }));
  });

  await t('rosters: “no longer needed” – a leader may still send it once the turn is gone, only to the person who was on it', async () => {
    const off = (id, to, o) => Object.assign({ kind: 'roster', groupId: '', audience: '', title: '', body: 'Sound, 10 Jan', fromId: 'p50', fromName: 'A p50', to: [to], deliveredBy: [], readBy: [], roster: 'off', turns: [id], createdAt: 'x', updatedAt: 'x' }, o);
    const note = (id, o) => Object.assign({ c: 'assignments', id, _at: x.at(), personId: 'p54', teamId: 'rsound', by: 'p50' }, o);
    const takeOff = (db, id, o) => { const b = db.batch(); b.delete(db.doc('assignments/' + id)); b.set(db.doc('goneStaff/assignments~' + id), note(id, o)); return b.commit(); };
    const pub = (o) => turn(Object.assign({ state: 'published', personId: 'p54' }, o));
    await seed({ 'assignments/T1': pub(), 'assignments/T2': pub(), 'assignments/T3': pub({ status: 'declined' }), 'assignments/T4': pub({ positionId: 'rdoor', teamId: 'rwel' }), 'assignments/T5': pub({ status: 'accepted' }),
      'assignments/T6': pub(), 'assignments/T7': turn({ personId: 'p54', periodId: '2027-03', serviceId: 'rmar' }), 'services/rmar': { date: '2027-03-07', time: '10:00', name: 'Morning' }, 'rosterPeriods/2027-03': { state: 'draft', teams: {} } });
    // The note is true, and only comes with the delete itself
    await cannot(lead.doc('goneStaff/assignments~T1').set(note('T1'))); await cannot(lead.doc('goneStaff/assignments~T99').set(note('T99')));
    await cannot(takeOff(lead, 'T1', { personId: 'p51' })); await cannot(takeOff(lead, 'T1', { teamId: 'rwel' })); await cannot(takeOff(lead, 'T1', { personId: '' })); await cannot(takeOff(lead, 'T1', { reason: 'Not well' }));
    await cannot(takeOff(lead, 'T1', { by: 'p52' })); await cannot(takeOff(lead, 'T1', { by: '' }));   // it says which leader did it, and that is the one signed in
    await cannot(takeOff(lead, 'T3'));                                                             // they had already said no
    await cannot(takeOff(lead, 'T7')); await can(lead.doc('assignments/T7').delete());              // a draft goes without a word…
    await cannot(lead.doc('messages/of7').set(off('T7', 'p54')));                                   // …and nobody can be told about it
    await cannot(takeOff(lead, 'T4', { teamId: 'rwel' })); await cannot(takeOff(lead2, 'T1', { by: 'p52' })); await cannot(takeOff(vol, 'T1', { by: 'p51' })); await cannot(takeOff(mate, 'T1', { by: 'p54' }));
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
    const join = (db, o) => { const k = skill(o); return db.doc('skills/' + k.personId + '_' + k.positionId).set(k); };   // its id: the person and the role
    await cannot(vol.doc('skills/s1').set(skill())); await can(join(vol));
    await can(join(vol)); await cannot(vol.doc('skills/s1').set(skill())); await cannot(join(vol, { trainee: true }));   // one per person and role, so nobody drops their own trainee mark with a second (saving the same again changes nothing: allowed since 0.161.0)
    await cannot(join(vol, { positionId: 'rdoor' })); await cannot(join(vol, { positionId: 'rdesk' }));   // none chosen: needs approval
    await cannot(join(vol, { personId: 'p54' })); await cannot(join(mate, { personId: 'p54', extra: 1 })); await can(vol.doc('skills/p51_rcup').update({ frequency: 'weekly' }));   // an open role: their own record (more: "serving less" below)
    // A leader says yes only to someone who offered to join that very role (decided 8 Dec 2026)
    const asks = (o) => Object.assign({ personId: 'p54', positionId: 'rdesk', teamId: 'rsound', kind: 'join', frequency: 'monthly', note: '', status: 'waiting' }, o);
    await seed({ 'serveOffers/y1': asks(), 'serveOffers/y2': asks({ personId: 'p51' }), 'serveOffers/y3': asks({ positionId: 'rdoor', teamId: 'rwel' }), 'serveOffers/y4': asks({ status: 'declined' }), 'serveOffers/y5': asks({ kind: 'change' }),
      'serveOffers/y6': asks({ teamId: '' }), 'serveOffers/y7': asks({ personId: 'p52' }) });
    const p54 = { personId: 'p54', positionId: 'rdesk' }, from = (offerId) => lead.doc('skills/p54_rdesk').set(skill(Object.assign({ offerId }, p54)));
    await cannot(join(lead, p54)); await cannot(join(lead, { personId: 'p57', positionId: 'rdesk' }));   // nobody offered
    await cannot(from('y2')); await cannot(from('y3')); await cannot(from('y4')); await cannot(from('y5')); await cannot(from('y6')); await cannot(from('y99')); await cannot(from(''));   // another person's, another team's, answered, not to join, for the office, none
    await cannot(sayYes(lead, 'y3', { personId: 'p54', positionId: 'rdoor' })); await cannot(sayYes(lead2, 'y1', p54)); await cannot(sayYes(mate, 'y1', p54)); await cannot(sayYes(vol, 'y2', { personId: 'p51', positionId: 'rdesk' }));   // not their team; nor the person themselves
    await cannot(lead.doc('skills/any').set(skill(Object.assign({ offerId: 'y1' }, p54))));
    await can(sayYes(lead, 'y1', Object.assign({ trainee: true }, p54))); await cannot(sayYes(lead, 'y1', p54));
    await can(sayYes(home, 'y7', { personId: 'p52', positionId: 'rdesk' }));                         // the leader fourth on a shared sign-in (Firestore's 1000 steps)
    await can(sayYes(lead2, 'y3', { personId: 'p54', positionId: 'rdoor' }));                        // says yes for their team, even if the office rosters it
    await can(rosters.doc('skills/k57').set(skill({ personId: 'p57', positionId: 'rdoor' })));       // the roster team adds anyone, as before
    await cannot(lead.doc('positions/rdesk').update({ signup: 'open' })); await cannot(pastor.doc('positions/rdesk').update({ signup: 'open' })); await cannot(rosters.doc('positions/rdesk').update({ signup: 'maybe' }));
    await can(pastor.doc('positions/rdesk').update({ tooltip: 'At the back', updatedAt: 'x' }));     // as the app saves it
    await cannot(vol.doc('positions/rdesk').update({ name: 'Sound/Lights', aka: ['Sound desk'] })); await cannot(lead.doc('positions/rdesk').update({ name: 'Sound/Lights', aka: ['Sound desk'] }));   // Rename…: a volunteer or a leader can't change a position's name
    await can(rosters.doc('positions/rdesk').update({ name: 'Sound/Lights', aka: ['Sound desk'], communion: false })); await can(rosters.doc('positions/rdesk').update({ name: 'Sound desk', aka: [] }));   // the office can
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
    // The welcome: once for each person and role, whatever it says
    const hello = (db, k, o, id) => db.doc('messages/' + (id || 'welcome_' + k)).set(m(Object.assign({ roster: 'welcome', turns: [k] }, o)));
    await cannot(hello(lead2, 'p54_rdoor', {}, 'j4')); await can(hello(lead2, 'p54_rdoor')); await cannot(hello(lead2, 'p54_rdoor', { body: 'Something else' })); await cannot(hello(lead2, 'p54_rdoor', { body: 'Again' }, 'j5'));
    await cannot(hello(lead2, 'p54_rdesk')); await cannot(hello(lead2, 'p54_rdesk', {}, 'welcome_p54_rdoor'));
    await can(hello(home, 'p52_rdesk', { fromId: 'p50', fromName: 'A p50', to: ['p52'] })); await can(hello(rosters, 'k57', { fromId: 'p05', fromName: 'A p05', to: ['p57'] }));
    // …and the sender can't delete it to send another; managers can, and any other message is still its sender's to delete
    await cannot(lead2.doc('messages/welcome_p54_rdoor').delete()); await cannot(home.doc('messages/welcome_p52_rdesk').delete()); await cannot(rosters.doc('messages/welcome_k57').delete());
    await cannot(hello(lead2, 'p54_rdoor', { body: 'Something else' })); await can(pastor.doc('messages/welcome_k57').delete()); await can(admin.doc('messages/welcome_p52_rdesk').delete()); await can(lead2.doc('messages/j1').delete());
    const joined = (to) => m({ roster: 'joined', turns: ['p51_rcup'], fromId: 'p51', fromName: 'A p51', to });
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
    await can(home.doc('skills/p57_rcup').set({ personId: 'p57', positionId: 'rcup', frequency: 'monthly', times: [] })); await can(home.doc('messages/h3').set(cover({ roster: 'joined', turns: ['p57_rcup'], fromId: 'p57', fromName: 'A p57', to: ['p05', 'p50'] })));
    await can(home.doc('messages/h4').set(cover({ roster: 'lead', turns: ['rjan'], fromId: 'p50', fromName: 'A p50', to: ['p52'] })));
    await can(home.doc('messages/h5').set(cover({ roster: 'ask', turns: ['h50'], fromId: 'p50', fromName: 'A p50', to: ['p57'] })));
  });

  await t('rosters: the Serve page – everyone who signs in reads the roles and offers for themselves; an attendee too, and never for someone else', async () => {
    const offer = (o) => Object.assign({ personId: 'p53', positionId: 'rdesk', teamId: 'rsound', kind: 'join', frequency: 'monthly', note: '', status: 'waiting' }, o), stranger = user('stranger@example.com');
    for (const c of ['teams', 'positions', 'services']) { await can(visitor.collection(c).get()); await can(vol.collection(c).get()); await cannot(stranger.collection(c).get()); }
    await can(visitor.doc('serveOffers/sv1').set(offer())); await cannot(visitor.doc('serveOffers/sv2').set(offer({ personId: 'p54' }))); await cannot(visitor.doc('serveOffers/sv2').set(offer({ status: 'accepted' })));
    await can(visitor.doc('skills/p53_rcup').set({ personId: 'p53', positionId: 'rcup', frequency: 'monthly', times: [] }));   // an open role
    await cannot(visitor.doc('skills/p53_rdesk').set({ personId: 'p53', positionId: 'rdesk', frequency: 'monthly', times: [] })); await cannot(visitor.doc('skills/p54_rcup').set({ personId: 'p54', positionId: 'rcup', frequency: 'monthly', times: [] }));
    await cannot(visitor.collection('skills').get()); await cannot(visitor.collection('serveOffers').get()); await cannot(stranger.doc('serveOffers/sv2').set(offer()));
  });

  await t('rosters: service dates – Administrators, Roster coordinators, Pastors and the church secretary; nobody else', async () => {
    const secretary = user('secretary@example.com'), helper = user('helper@example.com'), carer = user('carer@example.com'), desk = user('desk@example.com'), stranger = user('stranger@example.com');
    const day = (o) => Object.assign({ date: '2027-04-02', time: '09:00', name: 'Good Friday', special: true }, o);
    let n = 0;
    for (const db of [admin, rosters, pastor, secretary, desk]) {
      const id = 'services/rd' + (++n);
      await can(db.doc(id).set(day())); await can(db.doc(id).update({ time: '10:00' })); await can(db.doc(id).update({ cancelled: true, cancelReason: 'Snow' })); await can(db.doc(id).get());
      if (db !== admin && db !== rosters) await cannot(db.doc(id).delete());                        // a Pastor and the secretary cancel; only the roster team deletes
      await can((db === admin ? admin : rosters).doc(id).delete());
    }
    await seed({ 'services/rgf': day(), 'services/rbusy': day(), 'crews/rbusy': { people: ['p51'], list: [] } });
    for (const db of [lead, lead2, carer, vol, helper, visitor, kids]) {
      await cannot(db.doc('services/rno').set(day())); await cannot(db.doc('services/rgf').update({ time: '10:00' })); await cannot(db.doc('services/rgf').update({ cancelled: true })); await cannot(db.doc('services/rgf').delete());
      await can(db.doc('services/rgf').get()); await can(db.collection('services').get());           // reading stays as it was
    }
    await cannot(stranger.doc('services/rgf').get()); await cannot(stranger.doc('services/rno').set(day()));
    // Nobody can tell from the outside whether a service is empty: only drafts on it, cancelled with someone on it, "who's serving" off
    await seed({ 'services/rdr': day(), 'assignments/rdr1': turn({ serviceId: 'rdr', periodId: '2027-04' }), 'services/rcx': day({ cancelled: true }), 'assignments/rcx1': turn({ serviceId: 'rcx', periodId: '2027-04', state: 'published', status: 'accepted' }), 'services/rnone': day() });
    for (const db of [pastor, secretary, desk]) {
      for (const id of ['rdr', 'rcx', 'rnone']) await cannot(db.doc('services/' + id).delete());
      await seed({ 'settings/church': Object.assign({}, church, { crewView: false }) }); for (const id of ['rdr', 'rnone', 'rbusy']) await cannot(db.doc('services/' + id).delete());
      await seed({ 'settings/church': church });
      await can(db.doc('services/rdr').update({ cancelled: true, cancelReason: 'Flood' })); await can(db.doc('services/rdr').update({ cancelled: false }));
    }
    await can(rosters.doc('assignments/rdr1').delete()); await can(rosters.doc('services/rdr').delete());
    // People are serving there: the others cancel it, only the roster team deletes it
    await cannot(pastor.doc('services/rbusy').delete()); await cannot(secretary.doc('services/rbusy').delete()); await can(secretary.doc('services/rbusy').update({ cancelled: true })); await can(rosters.doc('services/rbusy').delete());
    // …and dates are all it gives: no roster, team, role or month
    for (const db of [secretary, pastor]) {
      await cannot(db.doc('assignments/rx').set(turn({ state: 'published' }))); await cannot(db.doc('rosterPeriods/2027-04').set({ state: 'draft', teams: {} })); await cannot(db.doc('positions/rdesk').update({ name: 'x' })); await cannot(db.doc('teams/rsound').update({ name: 'x' }));
    }
    await cannot(secretary.doc('assignments/d54').get()); await cannot(secretary.collection('assignments').get());   // nor a draft
  });

  await t('service plan: a service planner the church chose changes a plan and its log of changes, and nothing else', async () => {
    const day = (o) => Object.assign({ date: '2027-04-04', time: '10:00', name: 'Morning', order: [{ id: 'o1', k: 'song', t: '', m: 5 }], orderOk: { at: 1, by: 'p02' }, orderLog: [], updatedAt: 'w' }, o);
    const chosen = (order) => seed({ 'settings/church': Object.assign({}, church, { keepers: { board: ['p51'], order } }) });
    const plan = { order: [{ id: 'o1', k: 'song', t: 'Amazing Grace', m: 5 }], updatedAt: 'x' }, log = [{ at: 2, by: 'p54', id: 'o1', c: 'title', a: '{song}', b: 'Amazing Grace' }];
    await seed({ 'services/rpl': day() });
    for (const db of [mate, vol]) await cannot(db.doc('services/rpl').update(plan));                 // nobody chosen yet (keepers of the board don't count)
    await chosen([]); for (const db of [mate, vol, lead]) await cannot(db.doc('services/rpl').update(plan));   // an empty list lets nobody in
    await chosen(['p54', 'p57']);
    await can(mate.doc('services/rpl').update(plan)); await can(mate.doc('services/rpl').update({ order: [], orderLog: log, updatedAt: 'y', _at: x.at() }));
    await can(mate.doc('services/rpl').set(day({ order: plan.order, orderLog: log, updatedAt: 'z' })));  // the whole record, as the app sends it
    await can(home.doc('services/rpl').update(plan));                                                // the third person on a shared sign-in
    for (const more of [{ orderOk: { at: 3, by: 'p54' } }, { date: '2027-04-11' }, { time: '09:00' }, { cancelled: true }, { cancelReason: 'Rain' }, { name: 'Evening' }, { pattern: true }, { slot: '17:00' }])
      await cannot(mate.doc('services/rpl').update(Object.assign({}, plan, more)));
    const unsent = day({ order: plan.order }); delete unsent.orderOk; await cannot(mate.doc('services/rpl').set(unsent));   // nor takes the green light away
    await cannot(mate.doc('services/rpl').update(Object.assign({}, plan, { _at: new Date(0) })));     // never a made-up time of the change
    await cannot(mate.doc('services/rplnew').set(day())); await cannot(mate.doc('services/rpl').delete());
    for (const db of [vol, lead, visitor, kids, user('stranger@example.com')]) await cannot(db.doc('services/rpl').update(plan));   // not on the list
    await can(pastor.doc('services/rpl').update({ orderOk: { at: 4, by: 'p02' } }));                  // sending stays with who may set service dates
    await seed({ 'settings/church': church }); await cannot(mate.doc('services/rpl').update(plan));   // taken off the list again
  });

  await t('songs: everyone signed in and the robot read them; Administrators, Pastors, Roster coordinators and service planners keep them, a page as it should be', async () => {
    const stranger = user('stranger@example.com');
    await seed({ 'settings/church': Object.assign({}, church, { keepers: { board: ['p51'], order: ['p54', 'p57'] } }), 'roles/songbot@example.com': { role: 'robot', uid: 'uid-songbot@example.com' } });
    const robot = user('songbot@example.com'), page = (o) => Object.assign({ v: 1, s: { sg1: { t: 'Amazing Grace', pd: true, keys: { p51: 'G' } } }, _at: x.at() }, o), many = (n) => Object.fromEntries(Array.from({ length: n }, (_, i) => ['sg' + i, { t: 'Song ' + i }]));
    await can(pastor.doc('songs/p0001').set(page())); await can(admin.doc('songs/p0002').set(page())); await can(rosters.doc('songs/p0003').set(page())); await can(mate.doc('songs/p0004').set(page()));   // mate: a planner
    await can(home.doc('songs/p0004').update({ s: many(2), _at: x.at() }));                            // the third person on a shared sign-in is a planner
    for (const db of [vol, kids, visitor, lead2, stranger, robot]) { await cannot(db.doc('songs/p0005').set(page())); await cannot(db.doc('songs/p0001').update({ s: {}, _at: x.at() })); }
    for (const db of [vol, kids, visitor, lead2, mate, pastor, robot]) { await can(db.collection('songs').get()); await can(db.doc('songs/p0001').get()); }
    await cannot(stranger.collection('songs').get()); await cannot(stranger.doc('songs/p0001').get());
    for (const id of ['x', 'p1', 'p00001', 'P0001', 'p000a', 'xp0001']) await cannot(mate.doc('songs/' + id).set(page()));   // a page's name
    await cannot(mate.doc('songs/p0001').set(page({ by: 'p54' }))); await cannot(mate.doc('songs/p0001').update({ note: 'x', _at: x.at() }));   // a fourth field
    await can(mate.doc('songs/p0001').set(page({ s: many(60) }))); await cannot(mate.doc('songs/p0001').set(page({ s: many(61) })));
    for (const s of ['text', ['a'], 7]) await cannot(mate.doc('songs/p0001').set(page({ s })));       // not songs by their id
    const untimed = page(); delete untimed._at; await cannot(mate.doc('songs/p0001').set(untimed)); await cannot(mate.doc('songs/p0001').set(page({ _at: new Date(0) }))); await cannot(mate.doc('songs/p0001').update({ s: {} }));   // always the server's own time
    for (const db of [admin, pastor, rosters, mate]) await cannot(db.doc('songs/p0001').delete());    // a page is never deleted, only emptied
    await seed({ 'settings/church': church }); await cannot(mate.doc('songs/p0001').set(page())); await can(mate.doc('songs/p0001').get());   // taken off the list again
  });

  await t('service plan: “I’ve practised it” – a reader ticks their own scheduled position, nobody else’s', async () => {
    const pr = (o) => turn(Object.assign({ state: 'published', status: 'accepted' }, o));
    await seed({ 'assignments/rpr1': pr(), 'assignments/rpr2': pr({ status: 'pending' }), 'assignments/rpr3': pr({ state: 'draft' }) });
    await can(vol.doc('assignments/rpr1').update({ practised: 'Luke 2:1-14 ~p51', updatedAt: 'x' })); await can(vol.doc('assignments/rpr1').update({ practised: 'x'.repeat(60) }));
    await cannot(vol.doc('assignments/rpr1').update({ practised: 'x'.repeat(61) })); await cannot(vol.doc('assignments/rpr1').update({ practised: 7 })); await cannot(vol.doc('assignments/rpr1').update({ practised: ['Luke 2'] }));
    for (const db of [mate, visitor, lead2, kids, pastor]) await cannot(db.doc('assignments/rpr1').update({ practised: 'Luke 2:1-14' }));
    await cannot(vol.doc('assignments/rpr2').update({ practised: 'Luke 2:1-14' }));                    // not before they have said yes
    await can(vol.doc('assignments/rpr2').update({ status: 'accepted', practised: 'Luke 2:1-14', updatedAt: 'x' }));
    await cannot(vol.doc('assignments/rpr3').update({ practised: 'Luke 2:1-14' }));                    // a draft roster
    await cannot(vol.doc('assignments/rpr1').update({ practised: 'Luke 2', status: 'pending' })); await cannot(vol.doc('assignments/rpr1').update({ practised: 'Luke 2', status: 'maybe' }));   // the old rule about answers still holds
    await cannot(vol.doc('assignments/rpr1').update({ practised: 'Luke 2', status: 'declined', reason: 'Ill' })); await cannot(vol.doc('assignments/rpr1').update({ practised: 'Luke 2', personId: 'p54' }));
    await cannot(vol.doc('assignments/rpr1').update({ practised: 'Luke 2', state: 'draft' }));
    await can(vol.doc('assignments/rpr1').update({ status: 'declined', declinedAt: '2027-01-08 10:00', updatedAt: 'y' }));   // a ticked one is answered as before
    const back = pr({ updatedAt: 'z' }); await can(vol.doc('assignments/rpr1').set(back));             // the tick taken back (the box gone), as the app sends it
    await can(rosters.doc('assignments/rpr1').update({ practised: 'Luke 2:1-14' })); for (const id of ['rpr1', 'rpr2', 'rpr3']) await can(rosters.doc('assignments/' + id).delete());
  });

  await t('service plan: “I’ve practised it” where a department’s leaders make the roster – they still change who serves on a ticked place, and tick their own', async () => {
    const at = { serviceId: 'rjun', periodId: '2027-06', state: 'published', status: 'accepted' }, tick = 'Luke 2:1-14 ~p51';
    await seed({ 'services/rjun': { date: '2027-06-06', time: '10:00', name: 'Morning' }, 'rosterPeriods/2027-06': { state: 'published', teams: {} },   // (leaders may change a published month: switched on above)
      'assignments/rpl1': turn(Object.assign({ practised: tick }, at)), 'assignments/rpl2': turn(Object.assign({}, at, { personId: 'p50', updatedBy: 'p05' })), 'assignments/rpl3': turn(Object.assign({ practised: tick }, at)) });
    const other = turn(Object.assign({}, at, { practised: tick, personId: 'p54', status: 'pending', updatedBy: 'p50', updatedAt: 'x' }));
    await cannot(lead2.doc('assignments/rpl1').set(Object.assign({}, other, { updatedBy: 'p52' }))); await cannot(vol.doc('assignments/rpl1').set(Object.assign({}, other, { updatedBy: 'p51' })));
    await cannot(lead.doc('assignments/rpl1').set(Object.assign({}, other, { note: 'x' })));          // no other new box
    await can(lead.doc('assignments/rpl1').set(other));                                              // the whole record, as the app sends it, the old tick still on it
    await can(vol.doc('assignments/rpl3').update({ practised: 'Psalm 96 ~p51', updatedAt: 'x' }));     // the reader's own tick there
    await can(lead.doc('assignments/rpl2').update({ practised: 'Luke 2:1-14 ~p50', updatedAt: 'x' }));   // the leader's own reading, put there by the office
    // Never for someone else, though the change says who made it: not set, not taken off, not anything else in its place
    for (const practised of ['Luke 2:1-14 ~p51', '', 5, 'x'.repeat(5000)]) await cannot(lead.doc('assignments/rpl3').update({ practised, updatedBy: 'p50', updatedAt: 'x' }));
    const no = turn(Object.assign({}, at, { updatedBy: 'p50', updatedAt: 'x' })); await cannot(lead.doc('assignments/rpl3').set(no));   // the whole record, without the tick
    await cannot(lead.doc('assignments/rpl1').update({ practised: 'Luke 2:1-14 ~p54', updatedBy: 'p50', updatedAt: 'x' }));   // nor for the one just put there
    await can(lead.doc('assignments/rpl3').set(Object.assign({}, no, { practised: 'Psalm 96 ~p51', personId: 'p54', status: 'pending' })));   // who serves on a ticked place: as before
    await can(rosters.doc('assignments/rpl1').delete()); await can(rosters.doc('assignments/rpl2').delete()); await can(rosters.doc('assignments/rpl3').delete());
  });

  await t('rosters: “Let the people serving know” – a Pastor or the secretary tells only people on a published turn, and only what is true', async () => {
    const secretary = user('secretary@example.com'), helper = user('helper@example.com'), carer = user('carer@example.com'), desk = user('desk@example.com');
    const on = (o) => turn(Object.assign({ serviceId: 'roff', state: 'published', personId: 'p54', periodId: '2027-05' }, o));
    const tell = (from, id, to, o) => Object.assign({ kind: 'roster', groupId: '', audience: '', title: '', body: 'The service is cancelled', fromId: from, fromName: 'A ' + from, to: [to], deliveredBy: [], readBy: [], roster: 'cancelled', turns: [id], createdAt: 'x', updatedAt: 'x' }, o);
    await seed({ 'services/roff': { date: '2027-05-02', time: '10:00', name: 'Morning', cancelled: true }, 'services/ron': { date: '2027-05-09', time: '10:00', name: 'Morning' },
      'assignments/C1': on(), 'assignments/C2': on({ state: 'draft' }), 'assignments/C3': on({ status: 'declined' }), 'assignments/C4': on({ serviceId: 'ron' }), 'assignments/C5': on({ status: 'accepted' }),
      'assignments/C6': on({ serviceId: 'ron', status: 'accepted' }), 'assignments/C7': on({ serviceId: 'ron', status: 'declined' }), 'assignments/C8': on({ serviceId: 'ron', state: 'draft' }) });
    let n = 0;
    for (const [db, me] of [[pastor, 'p02'], [secretary, 'p58']]) {   // not desk (the secretary fourth on a shared sign-in): this message runs out of Firestore's 1000 steps there - on the roadmap
      const put = (id, to, o) => db.doc('messages/day' + (++n)).set(tell(me, id, to, o));
      await can(put('C1', 'p54')); await can(put('C5', 'p54')); await can(put('C4', 'p54', { roster: 'back' }));
      await cannot(put('C2', 'p54'));                                                      // a draft: they were never told
      await cannot(put('C3', 'p54'));                                                      // they had said no
      await cannot(put('C1', 'p51')); await cannot(put('C1', 'p54', { to: ['p54', 'p51'] })); await cannot(put('C1', 'p54', { turns: ['C1', 'C2'] })); await cannot(put('C99', 'p54'));
      await cannot(put('C4', 'p54')); await cannot(put('C1', 'p54', { roster: 'back' }));   // it isn't cancelled; it isn't back
      // A new time or venue (js/messages.js changeNote): the note 'back' that carries it, so to the same people only, and never about a cancelled service or a draft
      const moved = { roster: 'back', aboutId: 'change:["10:30","School hall","10:00",""]', body: 'Time: 10:30 (it was 10:00)' };
      await can(put('C4', 'p54', moved)); await can(put('C6', 'p54', moved));
      for (const id of ['C1', 'C2', 'C7', 'C8', 'C99']) await cannot(put(id, 'p54', moved));
      await cannot(put('C4', 'p51', moved)); await cannot(put('C4', 'p54', Object.assign({ }, moved, { turns: ['ron', 'C4'] })));   // the service's id in front: only the roster office's
      for (const k of ['ask', 'off', 'remind', 'awayask']) await cannot(put('C1', 'p54', { roster: k }));   // nothing else the roster team sends
    }
    for (const [db, me] of [[lead, 'p50'], [vol, 'p51'], [visitor, 'p53'], [helper, 'p59'], [carer, 'p60'], [kids, 'p04']]) await cannot(db.doc('messages/dayno').set(tell(me, 'C1', 'p54')));
    await can(rosters.doc('messages/dayros').set(tell('p05', 'C1', 'p54', { turns: ['C1', 'C5'] })));   // the roster team, as before
    await can(rosters.doc('messages/daymoved').set(tell('p05', 'C4', 'p54', { roster: 'back', aboutId: 'change:["10:30","","10:00",""]', turns: ['ron', 'C4', 'C6'] })));   // a new time: the service first, then their places
    for (const [db, me] of [[lead, 'p50'], [vol, 'p51'], [kids, 'p04']]) await cannot(db.doc('messages/daynom').set(tell(me, 'C4', 'p54', { roster: 'back', aboutId: 'change:["10:30",""]' })));
  });

  await t('rosters: the list of leaders says only what the teams say – nobody can be given sight of the drafts quietly', async () => {
    const write = (db, d) => db.doc('rosterConfig/leaders').set(d, { merge: true });
    await cannot(mate.collection('assignments').get());
    for (const db of [pastor, rosters, admin]) {
      await cannot(write(db, { by: { anything: 'p54' } })); await cannot(write(db, { by: { anything: 'p54' }, lastTeam: 'anything' }));   // no such team
      await cannot(write(db, { by: { rtea: 'p50 p54' }, lastTeam: 'rtea' })); await cannot(write(db, { by: { rtea: '' }, lastTeam: 'rtea' }));   // not what the team says
      await cannot(write(db, { by: { rsound: 'p50 p54', rtea: 'p50' }, lastTeam: 'rtea' })); await cannot(write(db, { by: { rsound: 'p50 p54' }, lastTeam: 'rtea' }));   // another team's line
      await cannot(write(db, { by: {}, lastTeam: '' })); await cannot(write(db, { lastTeam: 'rtea', extra: 1 })); await cannot(db.doc('rosterConfig/leaders').set({ by: { rtea: 'p50' }, lastTeam: 'rtea' }));   // …nor dropping the others'
      await can(write(db, { by: { rtea: 'p50' }, lastTeam: 'rtea' }));                              // saying again what is true is harmless
    }
    // Two teams' leaders changed at once: one write for each team
    const both = pastor.batch(); for (const id of ['rsound', 'rtea']) both.update(pastor.doc('teams/' + id), { leaderIds: ['p50', 'p54'] });
    both.set(pastor.doc('rosterConfig/leaders'), { by: { rsound: 'p50 p54', rtea: 'p50 p54' }, lastTeam: 'rtea' }, { merge: true }); await cannot(both.commit());
    await cannot(mate.collection('assignments').get()); await cannot(mate.doc('assignments/d54').get());
    // A new team with a leader, and a led team that goes, each with its line
    const on = rosters.batch(); on.set(rosters.doc('teams/rnew'), { name: 'New', leaderIds: ['p54'] }); on.set(rosters.doc('rosterConfig/leaders'), { by: { rnew: 'p54' }, lastTeam: 'rnew' }, { merge: true }); await can(on.commit());
    await can(mate.collection('assignments').get());
    const keep = rosters.batch(); keep.delete(rosters.doc('teams/rnew')); keep.set(rosters.doc('rosterConfig/leaders'), { by: { rnew: 'p54' }, lastTeam: 'rnew' }, { merge: true }); await cannot(keep.commit());
    const off = rosters.batch(); off.delete(rosters.doc('teams/rnew')); off.set(rosters.doc('gone/teams~rnew'), { c: 'teams', id: 'rnew', _at: x.at() }); off.set(rosters.doc('rosterConfig/leaders'), { by: { rnew: '' }, lastTeam: 'rnew' }, { merge: true }); await can(off.commit());
    await cannot(mate.collection('assignments').get());
  });

  await t('rosters: a leader never answers for a volunteer, and every change says which leader made it', async () => {
    const pub = (o) => turn(Object.assign({ state: 'published' }, o)), up = (db, id, o) => db.doc('assignments/' + id).update(o);   // January is published, late changes are allowed
    await seed({ 'assignments/Q1': pub({ status: 'accepted' }), 'assignments/Q2': pub(), 'assignments/Q3': pub({ status: 'declined' }) });
    await cannot(up(lead, 'Q1', { personId: 'p54', status: 'accepted', updatedBy: 'p50' })); await cannot(up(lead, 'Q1', { personId: 'p54', updatedBy: 'p50' })); await cannot(up(lead, 'Q1', { personId: 'p54', status: 'declined', updatedBy: 'p50' }));
    await cannot(up(lead, 'Q2', { status: 'accepted', updatedBy: 'p50' })); await cannot(up(lead, 'Q2', { status: 'declined', updatedBy: 'p50' })); await cannot(up(lead, 'Q3', { status: 'accepted', updatedBy: 'p50' }));
    await cannot(lead.doc('assignments/Q4').set(mine({ state: 'published', status: 'accepted' }))); await cannot(lead.doc('assignments/Q4').set(mine({ state: 'published', status: 'declined' })));
    await cannot(up(lead, 'Q1', { personId: 'p54', status: 'pending' })); await cannot(up(lead, 'Q1', { personId: 'p54', status: 'pending', updatedBy: 'p51' })); await cannot(up(lead, 'Q1', { personId: 'p54', status: 'pending', updatedBy: '' }));
    await cannot(lead.doc('assignments/Q4').set(pub())); await cannot(lead.doc('assignments/Q4').set(pub({ updatedBy: 'p52' })));
    await can(up(lead, 'Q1', { trainee: true, updatedBy: 'p50' }));                                // the answer stays theirs
    await can(up(lead, 'Q1', { personId: 'p54', status: 'pending', updatedBy: 'p50' })); await can(up(home, 'Q3', { personId: 'p54', status: 'pending', updatedBy: 'p50' }));   // a swap: the new person is asked
    await cannot(up(mate, 'Q1', { status: 'accepted', updatedBy: 'p54' })); await can(up(mate, 'Q1', { status: 'accepted', updatedAt: 'x' }));   // their own answer leaves it
    await can(lead.doc('assignments/Q4').set(mine({ state: 'published' })));
  });

  await t('rosters: a month nobody has opened is closed to leaders, even with late changes allowed', async () => {
    const feb = (o) => mine(Object.assign({ serviceId: 'rfeb', periodId: '2027-02', state: 'published' }, o)), ask = (id) => ({ kind: 'roster', groupId: '', audience: '', title: '', body: 'Sound', fromId: 'p50', fromName: 'A p50', to: ['p51'], deliveredBy: [], readBy: [], roster: 'ask', turns: [id], createdAt: 'x', updatedAt: 'x' });
    await seed({ 'assignments/F0': feb(), 'assignments/J0': mine({ state: 'published' }) });
    await cannot(lead.doc('assignments/F1').set(feb())); await cannot(lead.doc('assignments/F1').set(feb({ state: 'draft' }))); await cannot(home.doc('assignments/F1').set(feb()));
    await cannot(lead.doc('assignments/F0').update({ personId: 'p54', status: 'pending' })); await cannot(lead.doc('assignments/F0').delete()); await cannot(lead.doc('messages/F0').set(ask('F0')));
    await can(vol.doc('assignments/F0').get()); await can(vol.doc('assignments/F0').update({ status: 'accepted', updatedAt: 'x' })); await can(rosters.doc('assignments/F2').set(feb()));   // to everyone else it is published, as before
    // Opened: drafts. Put back to draft after publishing: what was published is out of their hands again
    await can(rosters.doc('rosterPeriods/2027-02').set({ state: 'draft', teams: {} }));
    await can(lead.doc('assignments/F1').set(feb({ state: 'draft' }))); await can(lead.doc('assignments/F1').update({ personId: 'p54' })); await can(rosters.doc('rosterPeriods/2027-02').update({ state: 'ready' })); await can(lead.doc('assignments/F1').delete());
    await cannot(lead.doc('assignments/F3').set(feb())); await cannot(lead.doc('assignments/F0').delete()); await cannot(lead.doc('messages/F0').set(ask('F0')));
    await can(lead.doc('messages/J0').set(ask('J0'))); await can(home.doc('messages/J1').set(ask('J0')));   // a published month: as the church allows
  });

  await t('rosters: “can’t make it” is never about a draft, and four attendees on one sign-in still see the published roster', async () => {
    const no = (id) => ({ kind: 'roster', groupId: '', audience: '', title: '', body: 'Sound', fromId: 'p51', fromName: 'A p51', to: ['p05'], deliveredBy: [], readBy: [], roster: 'declined', turns: [id], createdAt: 'x', updatedAt: 'x' });
    await seed({ 'assignments/N1': turn(), 'assignments/N2': turn({ state: 'published' }) });
    await cannot(vol.doc('messages/N1').set(no('N1'))); await can(vol.doc('messages/N2').set(no('N2')));
    const four = user('four@example.com');
    await can(published(four).get()); await can(published(four).where('personId', '==', 'p53').get()); await can(four.doc('assignments/N2').get()); await cannot(four.collection('assignments').get()); await cannot(four.doc('assignments/N1').get());
    // Attendees may not see names: only their own turns – unless a Church Partner shares the sign-in. And nobody's once the church switches it off
    const pair = user('pair@example.com');
    await can(published(pair).get()); await seed({ 'settings/church': Object.assign({}, church, { attendeeCan: ['write'] }) });
    await cannot(published(four).get()); await cannot(four.doc('assignments/N2').get()); await can(published(visitor).where('personId', '==', 'p53').get()); await cannot(published(visitor).get()); await can(published(pair).get()); await can(published(vol).get());
    await seed({ 'settings/church': Object.assign({}, church, { attendeeCan: ['directory'] }) }); await can(published(four).get());
    await seed({ 'settings/church': Object.assign({}, church, { crewView: false }) }); for (const db of [four, pair, vol]) await cannot(published(db).get()); await can(published(vol).where('personId', '==', 'p51').get());
    await seed({ 'settings/church': church });
  });

  await t('rosters: a leader never reads people, contacts or pastoral records, and only their own team’s list', async () => {
    await seed({ 'teamPools/rsound': { people: [], skills: [], away: [], groups: [] }, 'teamPools/rwel': { people: [] }, 'blockouts/rb1': { personId: 'p51', from: '2027-01-10', to: '2027-01-10', reason: 'Away: operation' }, 'away/rl1': { personId: 'p02', from: '2027-01-10', to: '2027-01-10' },
      'notes/p51': { entries: [] }, 'contacts/p51': { shareAddress: 'x' }, 'details/p51': { familyRole: 'adult' } });
    for (const p of ['people/p51', 'details/p51', 'contacts/p51', 'notes/p51', 'blockouts/rb1', 'away/rl1', 'skills/p51_rcup', 'teamPools/rwel']) await cannot(lead.doc(p).get());
    await cannot(lead.collection('people').get()); await cannot(lead.collection('skills').get()); await cannot(lead.collection('teamPools').get());
    await can(lead.doc('teamPools/rsound').get()); await cannot(lead.doc('teamPools/rsound').set({ people: [] })); await cannot(lead2.doc('teamPools/rwel').get()); await cannot(vol.doc('teamPools/rsound').get());
    // No longer a leader: drafts are closed again at once
    const b = rosters.batch(); b.update(rosters.doc('teams/rwel'), { leaderIds: [] }); b.set(rosters.doc('rosterConfig/leaders'), { by: { rwel: '' }, lastTeam: 'rwel' }, { merge: true }); await can(b.commit());
    await cannot(lead2.doc('assignments/d54').get()); await cannot(lead2.collection('assignments').get()); await can(rosters.doc('teams/rwel').delete());
  });

  await t('rosters: what a team does when someone can’t make it – the office, Pastors, and the team’s own leaders while they roster it', async () => {
    await seed({ 'teams/rnext': { name: 'Chain', rosteredBy: 'leaders', leaderIds: ['p52'] }, 'teams/roff': { name: 'Office', rosteredBy: 'office', leaderIds: ['p52'] } });
    await can(lead2.doc('teams/rnext').update({ onDecline: 'team' })); await can(lead2.doc('teams/rnext').update({ onDecline: 'next', updatedAt: 'x' }));
    await cannot(lead2.doc('teams/rnext').update({ onDecline: 'ask anyone' })); await cannot(lead2.doc('teams/rnext').update({ onDecline: 'leader', name: 'Mine' }));
    await cannot(lead2.doc('teams/roff').update({ onDecline: 'next' }));                            // the office rosters that team
    await cannot(vol.doc('teams/rnext').update({ onDecline: 'leader' })); await cannot(lead.doc('teams/rnext').update({ onDecline: 'leader' }));
    await can(rosters.doc('teams/roff').update({ onDecline: 'next' })); await can(pastor.doc('teams/roff').update({ onDecline: 'leader' })); await cannot(rosters.doc('teams/roff').update({ onDecline: 'x' }));
  });

  await t('rosters: “Ask the next free person” – one at a time, only people free for the turn, never twice, and the reason never travels', async () => {
    const H = 3600000, soon = () => Date.now() + 20 * H, gone = Date.now() - 60000;
    const own = (o) => Object.assign({ serviceId: 'rjan', positionId: 'rchain', personId: 'p51', status: 'declined', declinedAt: 'x', state: 'published', periodId: '2027-01', teamId: 'rnext', cover: ['p54', 'p53', 'p52', 'p57'] }, o);
    const ask = (o) => Object.assign({ mode: 'next', fromId: 'p51', fromName: 'A p51', toId: 'p54', toName: 'A p54', toIds: [], nos: [], chain: ['p54', 'p53', 'p52'], asked: ['p54'], before: [], untilMs: soon(), teamId: 'rnext', serviceId: 'rjan', positionId: 'rchain', status: 'asked' }, o);
    const note = (o) => Object.assign({ kind: 'roster', groupId: '', audience: '', title: '', body: 'Can you take A p51’s place?', fromId: 'p51', fromName: 'A p51', to: ['p54'], deliveredBy: [], readBy: [], roster: 'cover', turns: ['c51'], createdAt: 'x', updatedAt: 'x' }, o);
    await seed({ 'positions/rchain': { teamId: 'rnext', name: 'Chain' }, 'positions/roffp': { teamId: 'roff', name: 'Office role' }, 'roles/rbot@example.com': { role: 'robot', uid: 'uid-rbot@example.com' },
      'assignments/c51': own(), 'assignments/c52': own({ positionId: 'roffp', teamId: 'roff' }) });
    const bot = user('rbot@example.com');
    // Started by the person who can't come, only on a team that chose it, only with people listed as free, the first of them asked
    await cannot(vol.doc('serveSwaps/c52').set(ask({ teamId: 'roff', positionId: 'roffp' })));       // that team tells its leader
    await cannot(mate.doc('serveSwaps/c51').set(ask({ fromId: 'p54', fromName: 'A p54' }))); await cannot(mate.doc('serveSwaps/c51').set(ask()));
    await cannot(vol.doc('serveSwaps/c51').set(ask({ chain: ['p54', 'p60'] }))); await cannot(vol.doc('serveSwaps/c51').set(ask({ chain: ['p51', 'p54'] })));
    await cannot(vol.doc('serveSwaps/c51').set(ask({ toId: 'p53', asked: ['p53'] }))); await cannot(vol.doc('serveSwaps/c51').set(ask({ asked: ['p54', 'p53'] })));
    await cannot(vol.doc('serveSwaps/c51').set(ask({ untilMs: Date.now() + 30 * H }))); await cannot(vol.doc('serveSwaps/c51').set(ask({ untilMs: gone })));
    await cannot(vol.doc('serveSwaps/c51').set(ask({ before: ['p54'] }))); await cannot(vol.doc('serveSwaps/c51').set(ask({ teamId: 'roff' })));
    await cannot(vol.doc('serveSwaps/c51').set(ask({ reason: 'Away' }))); await cannot(vol.doc('serveSwaps/c51').set(ask({ toName: 'x'.repeat(121) })));
    // The ask first, then its message (a message is never in one write with something else: Firestore's 1000 steps)
    await can(vol.doc('serveSwaps/c51').set(ask())); await can(vol.doc('messages/chain1').set(note()));
    await cannot(vol.doc('messages/chain2').set(note({ to: ['p53'] })));
    // Who sees it: the person who can't come, the one asked now, the team's leaders and the roster team – nobody else
    await can(mate.doc('serveSwaps/c51').get()); await can(lead2.doc('serveSwaps/c51').get()); await can(lead2.collection('serveSwaps').where('teamId', '==', 'rnext').get());
    await cannot(visitor.doc('serveSwaps/c51').get()); await cannot(lead.doc('serveSwaps/c51').get()); await cannot(lead.collection('serveSwaps').where('teamId', '==', 'rnext').get());
    // A no asks the next person at once, with a new time to answer; a plain no that would stop it is refused
    await cannot(mate.doc('serveSwaps/c51').update({ status: 'declined' }));
    await cannot(mate.doc('serveSwaps/c51').update({ toId: 'p52', asked: ['p54', 'p52'], untilMs: soon() }));   // nobody is skipped
    await cannot(visitor.doc('serveSwaps/c51').update({ toId: 'p53', asked: ['p54', 'p53'], untilMs: soon() }));
    await cannot(vol.doc('serveSwaps/c51').update({ toId: 'p53', asked: ['p54', 'p53'], untilMs: soon() })); await cannot(lead2.doc('serveSwaps/c51').update({ toId: 'p53', asked: ['p54', 'p53'], untilMs: soon() }));   // not before the time is up
    await cannot(mate.doc('serveSwaps/c51').update({ toId: 'p53', asked: ['p54', 'p53'], untilMs: Date.now() + 30 * H }));
    await can(mate.doc('serveSwaps/c51').update({ toId: 'p53', toName: 'A p53', asked: ['p54', 'p53'], untilMs: soon() }));
    await can(mate.doc('messages/chain3').set(note({ fromId: 'p54', fromName: 'A p54', to: ['p53'] })));
    await cannot(mate.doc('messages/chain4').set(note({ fromId: 'p54', fromName: 'A p54', to: ['p52'] }))); await cannot(mate.doc('serveSwaps/c51').update({ toId: 'p52', asked: ['p54', 'p53', 'p52'], untilMs: soon() }));
    await cannot(mate.doc('assignments/c51').update({ personId: 'p54', status: 'accepted', updatedAt: 'y' }));   // no longer the one asked
    await can(visitor.doc('serveSwaps/c51').update({ toId: 'p52', toName: 'A p52', asked: ['p54', 'p53', 'p52'], untilMs: soon() }));
    // After three people it stops: a place is needed, and the team's leaders and the roster team are told
    await cannot(lead2.doc('serveSwaps/c51').update({ toId: 'p57', asked: ['p54', 'p53', 'p52', 'p57'], untilMs: soon() }));
    const needed = (o) => note(Object.assign({ roster: 'needed', fromId: 'p52', fromName: 'A p52', to: ['p01', 'p05'], body: 'Nobody could take A p51’s place' }, o));
    await cannot(lead2.doc('messages/chain5').set(needed()));                                          // not before it has stopped
    await can(lead2.doc('serveSwaps/c51').update({ status: 'needed', toId: '', toName: '' })); await can(lead2.doc('messages/chain6').set(needed()));
    await cannot(lead2.doc('messages/chain7').set(needed({ to: ['p01', 'p51'] }))); await cannot(home.doc('messages/chain8').set(needed({ fromId: 'p57', fromName: 'A p57' })));
    await cannot(vol.doc('serveSwaps/c51').delete()); await cannot(vol.doc('serveSwaps/c51').set(ask({ chain: ['p57'], toId: 'p57', asked: ['p57'], before: ['p51', 'p54', 'p53', 'p52'] })));
    await cannot(home.doc('serveSwaps/c51').update({ status: 'asked', toId: 'p57', asked: ['p54', 'p53', 'p52', 'p57'], untilMs: soon() }));
    // Nobody answered in time: the person who can't come, the team's leaders or the robot move it on – never anyone else, never early
    await seed({ 'assignments/c53': own(), 'serveSwaps/c53': ask({ untilMs: gone }), 'assignments/c54': own(), 'serveSwaps/c54': ask({ untilMs: gone }),
      'assignments/c55': own(), 'serveSwaps/c55': ask({ untilMs: gone }), 'assignments/c56': own(), 'serveSwaps/c56': ask() });
    const on = { toId: 'p53', toName: 'A p53', asked: ['p54', 'p53'] };
    await cannot(visitor.doc('serveSwaps/c53').update(Object.assign({ untilMs: soon() }, on))); await cannot(lead.doc('serveSwaps/c53').update(Object.assign({ untilMs: soon() }, on)));
    await can(vol.doc('serveSwaps/c53').update(Object.assign({ untilMs: soon() }, on))); await can(lead2.doc('serveSwaps/c54').update(Object.assign({ untilMs: soon() }, on)));
    await can(bot.collection('serveSwaps').where('mode', '==', 'next').get()); await cannot(bot.collection('serveSwaps').get()); await cannot(bot.doc('serveSwaps/c51').set(ask()));
    await cannot(bot.doc('serveSwaps/c56').update(Object.assign({ untilMs: soon() }, on))); await cannot(bot.doc('serveSwaps/c55').update({ status: 'taken' }));
    await can(bot.doc('serveSwaps/c55').update(Object.assign({ untilMs: soon() }, on)));
    // Yes: the turn becomes theirs. When it changes hands, nobody asked before is asked again
    await seed({ 'assignments/c57': own({ cover: ['p54', 'p53', 'p51'] }), 'serveSwaps/c57': ask({ chain: ['p54', 'p53'] }) });
    await can(mate.doc('assignments/c57').update({ personId: 'p54', status: 'accepted', updatedAt: 'y' })); await can(mate.doc('serveSwaps/c57').update({ status: 'taken' }));
    await can(mate.doc('assignments/c57').update({ status: 'declined', declinedAt: 'z', updatedAt: 'z' }));
    const again = (o) => ask(Object.assign({ fromId: 'p54', fromName: 'A p54', toId: 'p53', toName: 'A p53', chain: ['p53'], asked: ['p53'], before: ['p54', 'p51'] }, o));
    await cannot(mate.doc('serveSwaps/c57').set(again({ chain: ['p51', 'p53'], toId: 'p51', asked: ['p51'] }))); await cannot(mate.doc('serveSwaps/c57').set(again({ before: ['p54'] })));
    await can(mate.doc('serveSwaps/c57').set(again()));
    // They can come after all: the chain stops (and is kept); starting again never asks the same people
    await seed({ 'assignments/c58': own({ cover: ['p54', 'p53'] }), 'serveSwaps/c58': ask({ chain: ['p54', 'p53'] }), 'assignments/c59': own(), 'serveSwaps/c59': ask() });
    await cannot(vol.doc('serveSwaps/c59').update({ status: 'stopped' }));                         // still can't come
    await can(vol.doc('assignments/c58').update({ status: 'accepted', updatedAt: 'y' })); await can(vol.doc('serveSwaps/c58').update({ status: 'stopped' }));
    await cannot(mate.doc('assignments/c58').update({ personId: 'p54', status: 'accepted', updatedAt: 'z' }));
    await cannot(vol.doc('serveSwaps/c58').set({ fromId: 'p51', fromName: 'A', toId: 'p54', toName: 'A', serviceId: 'rjan', positionId: 'rchain', status: 'asked' }));   // nor an ordinary ask over it
    await can(vol.doc('assignments/c58').update({ status: 'declined', declinedAt: 'z', updatedAt: 'z' }));
    await cannot(vol.doc('serveSwaps/c58').set(ask({ chain: ['p54', 'p53'], before: ['p51'] }))); await can(vol.doc('serveSwaps/c58').set(ask({ chain: ['p53'], toId: 'p53', toName: 'A p53', asked: ['p53'], before: ['p51', 'p54'] })));
  });

  /* ---------- two people swap their dates (step 19, swap-dates-data): the ask names the other turn (swap), and one write does all three or nothing.
   * From 19b (swap-dates-fixes) the ask is one to everyone with one person in it (toId empty, toIds): a phone on an app from before swapping takes it for an
   * ordinary ask, and nothing of its yes gets through. ---------- */
  const DAYS = 864e5;
  const place = (pid, o) => Object.assign({ serviceId: 'rjan', positionId: 'rswap', personId: pid, status: 'accepted', source: 'auto', state: 'published', periodId: '2027-01', teamId: 'rswt', createdAt: 'x', updatedAt: 'x' }, o);
  const wish = (o) => Object.assign({ fromId: 'p51', fromName: 'A p51', toId: '', toName: 'A p54', toIds: ['p54'], nos: [], serviceId: 'rjan', positionId: 'rswap', status: 'asked', turn: { personId: 'p51', state: 'published' }, swap: 'wy', untilMs: Date.now() + 3 * DAYS, createdAt: 'x', updatedAt: 'x' }, o);
  // The scene: p51 holds wx (10 January), p54 holds wy (7 February), and p51 has asked p54; o: { x, y, ask, … } changes it, null leaves a record out
  const scene = async (o) => { const c = o || {};
    await seed({ 'teams/rswt': { name: 'Swaps', rosteredBy: 'leaders', leaderIds: ['p52'] }, 'positions/rswap': { teamId: 'rswt', name: 'Welcome' }, 'positions/rother': { teamId: 'rswt', name: 'Tea' },
      'assignments/wx': place('p51', c.x), 'assignments/wy': place('p54', Object.assign({ serviceId: 'rfeb', periodId: '2027-02' }, c.y)), 'assignments/wz': place('p53', { serviceId: 'rfeb', positionId: 'rother', periodId: '2027-02' }) });
    if (c.ask === null) { const b = rosters.batch(); b.delete(rosters.doc('serveSwaps/wx')); await can(b.commit()); } else await seed({ 'serveSwaps/wx': wish(c.ask) }); };
  /** The one write of a yes, as Store.swapYes sends it; o.x, o.y, o.ask: other values, or null to leave that record out of it. */
  const yes = (db, o) => { const c = o || {}, b = db.batch();
    if (c.x !== null) b.update(db.doc('assignments/wx'), Object.assign({ personId: 'p54', status: 'accepted', updatedAt: 'y' }, c.x));
    if (c.y !== null) b.update(db.doc('assignments/wy'), Object.assign({ personId: 'p51', status: 'accepted', swapped: 'wx', updatedAt: 'y' }, c.y));
    if (c.ask !== null) b.update(db.doc('serveSwaps/wx'), Object.assign({ status: 'taken', toId: 'p54', toName: 'A p54', updatedAt: 'y' }, c.ask));
    return b.commit(); };
  const ordinary = (o) => { const d = wish(Object.assign({ toId: 'p54', toIds: [] }, o)); delete d.swap; delete d.untilMs; return d; };   // an ask to one person to take the turn
  /** A roster message about wx: the asker's to the person asked (none given), the reply, and what the church office and the leader are told. */
  const say = (db, o) => db.doc('messages/sw' + Math.random().toString(36).slice(2, 8)).set(Object.assign({ kind: 'roster', groupId: '', audience: '', title: '', body: 'Can we swap?', fromId: 'p51', fromName: 'A p51', to: ['p54'], deliveredBy: [], readBy: [], roster: 'cover', turns: ['wx'], createdAt: 'x', updatedAt: 'x' }, o));
  const reply = { fromId: 'p54', fromName: 'A p54', to: ['p51'], body: 'Yes' }, told = { roster: 'covered', fromId: 'p54', fromName: 'A p54', to: ['p01', 'p05', 'p52'], body: 'A p54 and A p51 have swapped' };
  await t('rosters: a swap – the ask names a date the person asked holds, in the same position; an ordinary ask is as it was', async () => {
    await scene({ ask: null });
    const ask = (db, o) => db.doc('serveSwaps/wx').set(wish(o)), none = (k) => { const d = wish(); delete d[k]; return d; };
    await cannot(ask(vol, { swap: 'wz', toIds: ['p53'] }));                                           // another position
    await cannot(ask(vol, { toIds: ['p53'] })); await cannot(ask(vol, { swap: 'wz' })); await cannot(ask(vol, { swap: 'gone' })); await cannot(ask(vol, { swap: '' }));   // not held by the person asked
    await cannot(ask(vol, { toIds: ['p54', 'p53'] })); await cannot(ask(vol, { toIds: [] })); await cannot(ask(vol, { toId: 'p54' })); await cannot(ask(vol, { toId: 'p54', toIds: [] }));   // one person, never several, and only in toIds
    await cannot(ask(vol, { nos: ['p54'] })); await cannot(ask(vol, { status: 'taken' })); await cannot(ask(vol, { note: 'I am away' })); await cannot(ask(vol, { fromId: 'p54' }));
    await cannot(ask(mate, {})); await cannot(ask(mate, { fromId: 'p54', toIds: ['p51'], swap: 'wx' })); await cannot(ask(visitor, {})); await cannot(vol.doc('serveSwaps/wy').set(wish()));   // only for one's own turn
    await cannot(vol.doc('serveSwaps/wx').set(none('swap'))); await cannot(vol.doc('serveSwaps/wx').set(ordinary()));   // an ordinary ask: only someone on the turn's list, as before
    await can(ask(vol)); await can(mate.doc('serveSwaps/wx').get()); await cannot(visitor.doc('serveSwaps/wx').get());
    await can(ask(vol, { updatedAt: 'z' }));                                                          // asked again, over one that waits or was answered no
    await scene({ ask: null, x: { state: 'draft' } }); await cannot(ask(vol));
    await scene({ ask: null, x: { cover: ['p53'] } }); await can(vol.doc('serveSwaps/wx').set(ordinary({ toId: 'p53' }))); await can(vol.doc('serveSwaps/wx').set(ordinary({ toId: '', toIds: ['p53'] }))); await cannot(vol.doc('serveSwaps/wx').set(none('swap'))); await cannot(vol.doc('serveSwaps/wx').set(ordinary()));
    // The message to the person asked, and nobody else
    await scene();
    await can(say(vol)); await cannot(say(vol, { to: ['p53'] })); await cannot(say(vol, { to: ['p54', 'p53'] })); await cannot(say(mate, reply)); await cannot(say(mate, told));   // before the yes the person asked can tell nobody anything about it
    // After it: the asker, and the church office and the department's leaders, with the message there already was
    await can(yes(mate)); await can(say(mate, reply)); await can(say(mate, told)); await cannot(say(mate, Object.assign({}, told, { to: ['p01', 'p53'] }))); await cannot(say(vol, Object.assign({}, told, { fromId: 'p51', fromName: 'A p51' })));
  });
  await t('rosters: a swap – the yes is one write: both dates change hands and the ask is taken, or nothing happens', async () => {
    await scene(); await can(yes(mate));
    await can(vol.doc('assignments/wy').update({ status: 'declined', declinedAt: 'z', updatedAt: 'z' })); await can(mate.doc('assignments/wx').update({ status: 'accepted', updatedAt: 'z' }));   // each answers for their new date
    await cannot(vol.doc('assignments/wx').update({ status: 'accepted', updatedAt: 'z' })); await cannot(mate.doc('assignments/wy').update({ status: 'accepted', updatedAt: 'z' }));
    await scene({ x: { status: 'pending' }, y: { status: 'pending' } }); await can(yes(mate));        // nobody had answered yet
    await scene({ y: { swapped: 'older' } }); await can(yes(mate));                                   // a turn that was swapped before
    // One half alone, or without marking the ask
    await scene(); await cannot(yes(mate, { y: null })); await cannot(yes(mate, { x: null })); await cannot(yes(mate, { ask: null })); await cannot(yes(mate, { y: null, ask: null })); await cannot(yes(mate, { x: null, ask: null }));
    await cannot(yes(mate, { ask: { status: 'declined' } })); await cannot(yes(mate, { ask: { status: 'asked' } }));
    await cannot(yes(mate, { ask: { toId: 'p53' } })); await cannot(yes(mate, { ask: { toId: '' } })); await cannot(yes(mate, { ask: { toId: 'p51' } })); await cannot(yes(mate, { ask: { toIds: ['p54', 'p53'] } })); await cannot(yes(mate, { ask: { nos: ['p54'] } }));
    // Nobody else, and to nobody else
    await cannot(yes(visitor)); await cannot(yes(vol)); await cannot(yes(user('nobody@example.com')));
    await cannot(yes(visitor, { x: { personId: 'p53' } })); await cannot(yes(vol, { y: null }));
    await cannot(yes(mate, { y: { personId: 'p53' } })); await cannot(yes(mate, { y: { personId: '' } })); await cannot(yes(mate, { y: { personId: 'p54' } })); await cannot(yes(mate, { x: { personId: 'p53' } }));
    // Only who serves, the answer, swapped and the time
    await cannot(yes(mate, { y: { status: 'pending' } })); await cannot(yes(mate, { y: { status: 'declined' } })); await cannot(yes(mate, { x: { status: 'pending' } }));
    for (const o of [{ serviceId: 'rjan' }, { positionId: 'rother' }, { state: 'draft' }, { reason: 'x' }, { teamId: 'rsound' }, { swapped: 'wy' }, { swapped: 'wz' }, { swapped: x.del() }]) await cannot(yes(mate, { y: o }));
    await cannot(yes(mate, { x: { swapped: 'wy' } })); await cannot(yes(mate, { ask: { swap: 'wz' } })); await cannot(yes(mate, { ask: { untilMs: Date.now() + 9 * DAYS } }));
    await can(yes(mate));                                                                             // none of that changed anything: it still goes through
    await cannot(yes(mate));                                                                          // answered already
  });
  await t('rosters: a swap – refused once anything has changed: a draft, a no, a date with someone else, or an ask that lapsed, went or was answered', async () => {
    const no = async (o) => { await scene(o); await cannot(yes(mate)); };
    await no({ x: { state: 'draft' } }); await no({ y: { state: 'draft' } }); await no({ y: { status: 'declined' } }); await no({ x: { status: 'declined' } });
    await no({ ask: { untilMs: Date.now() - 60000 } }); await no({ ask: { untilMs: 'later' } }); await no({ ask: { status: 'declined' } }); await no({ ask: { status: 'taken' } });
    await no({ x: { personId: 'p53' } }); await no({ y: { personId: 'p53' } }); await no({ y: { personId: 'p51' } }); await no({ x: { personId: 'p54' } });
    await no({ ask: { swap: 'wz' } }); await no({ ask: { toIds: ['p53'] } }); await no({ ask: { fromId: 'p53' } }); await no({ ask: { nos: ['p54'] } }); await no({ ask: { toId: 'p54', toIds: [] } });
    const none = wish(); delete none.untilMs; await seed({ 'serveSwaps/wx': none }); await cannot(yes(mate)); const plain = wish(); delete plain.swap; await seed({ 'serveSwaps/wx': plain }); await cannot(yes(mate));
    // Taken back while it waited: by the person who asked, never by the one asked
    await scene(); await cannot(mate.doc('serveSwaps/wx').delete()); await can(vol.doc('serveSwaps/wx').delete()); await cannot(yes(mate, { ask: null })); await cannot(yes(mate));
    // A no changes the ask only: the person asked adds themselves to nos. It is final; the asker may ask again
    const nope = (db, o) => db.doc('serveSwaps/wx').update(Object.assign({ nos: ['p54'], updatedAt: 'y' }, o));
    await scene(); await cannot(nope(vol)); await cannot(nope(visitor)); await cannot(nope(mate, { nos: ['p54', 'p53'] })); await cannot(nope(mate, { nos: ['p51'] })); await cannot(nope(mate, { status: 'declined' })); await cannot(nope(mate, { nos: [], status: 'declined' }));
    await can(nope(mate)); await cannot(yes(mate)); await cannot(yes(mate, { ask: { nos: [] } })); await cannot(nope(mate, { nos: [] })); await cannot(say(mate, reply)); await cannot(say(mate, told));
    await cannot(mate.doc('assignments/wx').update({ personId: 'p54', status: 'accepted', updatedAt: 'y' })); await cannot(mate.doc('assignments/wy').update({ personId: 'p51', status: 'accepted', swapped: 'wx', updatedAt: 'y' }));
    // Done, and the church office gave wx back to p51 (kept apart, say): the old ask opens nothing, though it still says taken
    await scene(); await can(yes(mate)); await can(rosters.doc('assignments/wx').update({ personId: 'p51', status: 'pending', updatedAt: 'z' }));
    await cannot(mate.doc('assignments/wx').update({ personId: 'p54', status: 'accepted', updatedAt: 'z' }));
    // …nor does one that waits, when the other date was already given to p51
    await scene({ y: { personId: 'p51' } }); await cannot(mate.doc('assignments/wx').update({ personId: 'p54', status: 'accepted', updatedAt: 'y' }));
  });
  await t('rosters: a swap – several people on one sign-in, a leader who swaps, a leader’s change to a turn that carries swapped, and the church’s switch', async () => {
    await scene({ y: { personId: 'p57' }, ask: { toIds: ['p57'] } }); await can(yes(home, { x: { personId: 'p57' }, ask: { toId: 'p57' } }));   // the third of four
    await scene({ y: { personId: 'p57' }, ask: { toIds: ['p57'] } }); await cannot(yes(home, { x: { personId: 'p56' }, ask: { toId: 'p56' } })); await cannot(yes(home, { x: { personId: 'p57' }, ask: { toId: 'p56' } }));   // not someone else at home
    // The department's own leader is asked: as a volunteer, no more
    await scene({ y: { personId: 'p52' }, ask: { toIds: ['p52'] } }); await can(yes(lead2, { x: { personId: 'p52' }, ask: { toId: 'p52' } }));
    await scene({ y: { personId: 'p52' }, x: { personId: 'p53' }, ask: { toIds: ['p52'] } }); await cannot(yes(lead2, { x: { personId: 'p52', status: 'pending', updatedBy: 'p52' }, y: { personId: 'p53' }, ask: { toId: 'p52' } }));
    // A leader changes who serves on a turn that was swapped (in a published month, when the church allows it): swapped goes with the person
    await scene({ y: { swapped: 'wx' } }); await seed({ 'rosterPeriods/2027-02': { state: 'published', teams: {} }, 'rosterConfig/main': { draftsOn: true, allowLeaderPostPublishEdits: true } });
    await can(lead2.doc('assignments/wy').set(place('p53', { serviceId: 'rfeb', periodId: '2027-02', swapped: 'wx', status: 'pending', updatedBy: 'p52' }))); await can(lead2.doc('assignments/wy').set(place('p51', { serviceId: 'rfeb', periodId: '2027-02', status: 'pending', updatedBy: 'p52' })));
    // The switch: the roster team's, never a volunteer's
    await can(rosters.doc('rosterConfig/main').set({ swapOn: false }, { merge: true })); await cannot(vol.doc('rosterConfig/main').set({ swapOn: true }, { merge: true })); await can(admin.doc('rosterConfig/main').set({ swapOn: true }, { merge: true }));
  });

  await t('rosters: a swap – a phone on an app from before swapping: nothing of its yes gets through, its no does, and the asker may ask again', async () => {
    // What that app sends for an ask to everyone, in its order (js/mod-rosters.js answerSwap before 19b): the turn, the ask, the reply, the office
    const place1 = (db) => db.doc('assignments/wx').update({ personId: 'p54', status: 'accepted', updatedAt: 'y' }), whole = (db) => db.doc('assignments/wx').set(place('p54', { updatedAt: 'y' }));
    const taken = (db) => db.doc('serveSwaps/wx').update({ status: 'taken', toId: 'p54', toName: 'A p54', updatedAt: 'y' });
    for (const o of [{}, { x: { cover: ['p54'] } }, { x: { status: 'pending' } }]) { await scene(o); await cannot(place1(mate)); await cannot(whole(mate)); await cannot(taken(mate)); await cannot(say(mate, reply)); await cannot(say(mate, told)); }
    for (const one of [taken, (db) => say(db, reply), (db) => say(db, told), place1]) { await scene(); await cannot(one(mate)); }   // each alone
    await scene(); await cannot(mate.doc('serveSwaps/wx').update({ status: 'taken', updatedAt: 'y' })); await cannot(mate.doc('serveSwaps/wx').update({ status: 'declined', updatedAt: 'y' }));   // nor as an ask to one person
    await can(yes(mate));                                                                             // and none of it stood in the way of the real yes
    // The asker's message to the one person asked; that person's no, with nobody but themselves
    await scene(); await can(say(vol)); await can(mate.doc('serveSwaps/wx').update({ nos: ['p54'], updatedAt: 'y' }));
    await cannot(yes(mate)); await cannot(taken(mate)); await can(vol.doc('serveSwaps/wx').set(wish({ updatedAt: 'z' }))); await can(yes(mate));   // asked again: a new ask, with nobody in nos
  });
  // These two show what tests/fake-firebase.js cannot: in the rules' "a || b", an a that stops with an error spoils a b that is true (29 Dec 2026: with
  // handsOver before takesOver in changesTurn, the first of the ordinary asks here was refused by the real rules and allowed by the copy)
  const HOMES = [['pair@example.com', 'p55', 'p54'], ['home@example.com', 'p56', 'p57']];
  await t('rosters: two people on one sign-in – one takes the other’s turn, whatever its answer was, as before swapping', async () => {
    for (const [mail, from, to] of HOMES) for (const status of ['accepted', 'pending', 'declined']) {
      await scene({ ask: null, x: { personId: from, status, cover: [to] } }); const us = user(mail);
      await can(us.doc('serveSwaps/wx').set(ordinary({ fromId: from, fromName: 'A ' + from, toId: to, toName: 'A ' + to, turn: { personId: from, state: 'published' } })));
      await can(us.doc('assignments/wx').update({ personId: to, status: 'accepted', updatedAt: 'y' })); await can(us.doc('serveSwaps/wx').update({ status: 'taken', updatedAt: 'y' }));
    }
  });
  await t('rosters: two people on one sign-in swap – asked and answered; each half alone is refused; an old ask about the other turn is in nobody’s way', async () => {
    for (const [mail, from, to] of HOMES) {
      const us = user(mail), ask = wish({ fromId: from, fromName: 'A ' + from, toIds: [to], toName: 'A ' + to, turn: { personId: from, state: 'published' } });
      const ours = (o) => yes(us, Object.assign({ x: { personId: to }, y: { personId: from }, ask: { toId: to, toName: 'A ' + to } }, o)), set = async () => { await scene({ x: { personId: from }, y: { personId: to }, ask: null }); await can(us.doc('serveSwaps/wx').set(ask)); };
      await set(); await cannot(ours({ y: null })); await cannot(ours({ x: null })); await cannot(ours({ ask: null })); await cannot(ours({ x: null, ask: null })); await cannot(ours({ y: null, ask: null })); await cannot(ours({ x: null, y: null })); await can(ours());
      // An ask the other one made about their own turn (wy) before: to the asker, to someone else or to everyone, answered or not
      const old = (o) => ordinary(Object.assign({ fromId: to, fromName: 'A ' + to, toId: from, toName: 'A ' + from, serviceId: 'rfeb', turn: { personId: to, state: 'published' } }, o));
      for (const o of [{}, { status: 'declined' }, { status: 'taken' }, { toId: 'p53' }, { toId: 'p53', status: 'declined' }, { toId: '', toIds: ['p53', from] }]) { await set(); await seed({ 'serveSwaps/wy': old(o) }); await can(ours()); }
      const wy = rosters.batch(); wy.delete(rosters.doc('serveSwaps/wy')); await can(wy.commit());
    }
    // The same for two people who don't share one
    const mates = (o) => ordinary(Object.assign({ fromId: 'p54', fromName: 'A p54', toId: 'p51', toName: 'A p51', serviceId: 'rfeb', turn: { personId: 'p54', state: 'published' } }, o));
    for (const o of [{}, { status: 'declined' }, { status: 'taken', fromId: 'p53', toId: 'p54' }]) { await scene(); await seed({ 'serveSwaps/wy': mates(o) }); await can(yes(mate)); }
    await rosters.doc('serveSwaps/wy').delete();
  });
  // Step 19c (ask-everyone-named): a request to everyone is marked taken only for one of those asked, never for somebody else on their sign-in
  await t('rosters: a request to everyone, asker and asked on one sign-in – only someone who was asked can be named as having taken it', async () => {
    for (const [mail, from, to] of HOMES) for (const swap of [false, true]) {
      const us = user(mail), ref = us.doc('serveSwaps/wx'), base = { fromId: from, fromName: 'A ' + from, toIds: swap ? [to] : [to, 'p53'], toName: '', turn: { personId: from, state: 'published' } };
      const ask = swap ? wish(base) : ordinary(Object.assign({ toId: '' }, base)), named = (id) => ({ status: 'taken', toId: id, toName: 'A ' + id, updatedAt: 'y' });
      const place1 = { personId: to, status: 'accepted', updatedAt: 'y' }, set = async (x) => { await scene({ ask: null, x: Object.assign({ personId: from, cover: [to, 'p53'] }, x), y: { personId: to } }); await can(ref.set(ask)); };
      const tells = (id, o) => say(us, Object.assign({}, reply, { fromId: id, fromName: 'A ' + id, to: [from] }, o)), office = (id) => tells(id, { roster: 'covered', to: ['p01', 'p05', 'p52'] });
      // The asker's own Yes, whatever they answered for the place: the place stays theirs, the request can't be closed, and nobody is told
      for (const status of ['accepted', 'pending', 'declined']) { await set({ status }); await cannot(ref.update(named(from))); }
      const both = us.batch(); both.update(us.doc('assignments/wx'), { status: 'accepted', updatedAt: 'y' }); both.update(ref, named(from)); await cannot(both.commit());   // …in one write with an answer
      await cannot(tells(from)); await cannot(office(from));
      await cannot(ref.update(named(''))); await cannot(ref.update(named(to))); await cannot(ref.update({ status: 'taken', updatedAt: 'y' }));   // nobody; someone asked who hasn't the place; no name
      // The asker may ask again, or take it back
      await can(ref.set(Object.assign({}, ask, { updatedAt: 'z' }))); await can(ref.delete()); await can(ref.set(ask));
      // Somebody else on the sign-in, who wasn't asked: refused as before, also once the church office has given them the place
      if (mail === 'home@example.com') { await cannot(us.doc('assignments/wx').update({ personId: 'p50', status: 'accepted', updatedAt: 'y' })); await cannot(ref.update(named('p50')));
        await can(rosters.doc('assignments/wx').update({ personId: 'p50', updatedAt: 'y' })); await cannot(ref.update(named('p50'))); }
      // A no by someone who was asked
      await set(); await can(ref.update({ nos: [to], updatedAt: 'y' }));
      // The yes of someone who was asked: a swap in one write; an ordinary one with the place first, or in one write too. Then the reply and the note to the office
      await set();
      if (swap) await can(yes(us, { x: { personId: to }, y: { personId: from }, ask: named(to) }));
      else {
        const one = us.batch(); one.update(us.doc('assignments/wx'), place1); one.update(ref, named(to)); await can(one.commit());
        await set({ status: 'declined' }); await can(us.doc('assignments/wx').update(place1)); await cannot(ref.update(named(from))); await can(ref.update(named(to)));
      }
      await can(tells(to)); await can(office(to));
    }
    // Asked, on a sign-in of their own: as before
    await scene({ ask: null, x: { cover: ['p54', 'p53'] } }); await can(vol.doc('serveSwaps/wx').set(ordinary({ toId: '', toIds: ['p54', 'p53'] }))); await cannot(vol.doc('serveSwaps/wx').update({ status: 'taken', toId: 'p51', toName: 'A p51' }));
    await can(mate.doc('assignments/wx').update({ personId: 'p54', status: 'accepted', updatedAt: 'y' })); await cannot(mate.doc('serveSwaps/wx').update({ status: 'taken', toId: 'p53', toName: 'A p53' })); await can(mate.doc('serveSwaps/wx').update({ status: 'taken', toId: 'p54', toName: 'A p54' }));
  });
  // The read of step 19c. The asker can be on their own list: a scheduled position keeps its list of who could step in (cover) when it changes hands, so
  // after a swap the new holder is often on it, and "Ask everyone" sends the whole list. They are asked like the others, but are never the one who took it
  await t('rosters: a request to everyone with the asker on their own list – the asker is never named as having taken it, nor is nobody', async () => {
    const named = (id) => ({ status: 'taken', toId: id, toName: 'A ' + id, updatedAt: 'y' }), place1 = (id) => ({ personId: id, status: 'accepted', updatedAt: 'y' });
    for (const [mail, from, to] of [['vol@example.com', 'p51', 'p54']].concat(HOMES)) {   // a sign-in of their own, of two and of four
      const us = user(mail), them = mail === 'vol@example.com' ? mate : us, ref = us.doc('serveSwaps/wx'), theirs = them.doc('serveSwaps/wx'), list = [from, to, 'p53'];
      const ask = ordinary({ fromId: from, fromName: 'A ' + from, toId: '', toIds: list, toName: '', turn: { personId: from, state: 'published' } });
      const set = async (x) => { await scene({ ask: null, x: Object.assign({ personId: from, cover: list }, x) }); await can(ref.set(ask)); };
      const office = () => say(us, Object.assign({}, told, { fromId: from, fromName: 'A ' + from }));
      // Their own Yes, whatever they answered for the place, alone and in one write with an answer; and the church office is told nothing
      for (const status of ['accepted', 'pending', 'declined']) { await set({ status }); await cannot(ref.update(named(from))); }
      const both = us.batch(); both.update(us.doc('assignments/wx'), { status: 'accepted', updatedAt: 'y' }); both.update(ref, named(from)); await cannot(both.commit());
      await cannot(office());
      // Their own "Sorry, I can't" only adds them to those who can't; they may ask again, or take it back
      await can(ref.update({ nos: [from], updatedAt: 'y' })); await cannot(ref.update(named(from)));
      await can(ref.set(Object.assign({}, ask, { updatedAt: 'z' }))); await can(ref.delete()); await can(ref.set(ask));
      // Someone else on the list takes the place as before: the place first and then the request, or both in one write
      await can(them.doc('assignments/wx').update(place1(to))); await cannot(ref.update(named(from))); await cannot(theirs.update(named(from))); await can(theirs.update(named(to)));
      await set({ status: 'declined' });
      const one = them.batch(); one.update(them.doc('assignments/wx'), place1(to)); one.update(theirs, named(to)); await can(one.commit());
    }
    // An empty id on the list (only the church office could put one there) is never somebody asked, also when the place has nobody on it
    await scene({ ask: null, x: { cover: ['', 'p54'] } }); await can(vol.doc('serveSwaps/wx').set(ordinary({ toId: '', toIds: ['', 'p54'] })));
    await cannot(mate.doc('serveSwaps/wx').update(named(''))); await cannot(vol.doc('serveSwaps/wx').update(named('')));
    await can(rosters.doc('assignments/wx').update({ personId: '', updatedAt: 'y' }));
    await cannot(mate.doc('serveSwaps/wx').update(named(''))); await cannot(vol.doc('serveSwaps/wx').update(named('')));
    await can(mate.doc('serveSwaps/wx').update({ nos: ['p54'], updatedAt: 'y' }));
  });

  await t('rosters: asking a team for days away – its own leaders, only their team, counts and names but never dates; nobody answers for another', async () => {
    await seed({ 'teams/raway': { name: 'Away', rosteredBy: 'leaders', leaderIds: ['p50'] }, 'teams/raoff': { name: 'Office team', rosteredBy: 'office', leaderIds: ['p52'] },
      'teamPools/raway': { ids: ['p51', 'p53', 'p54'], people: [], skills: [], away: [], groups: [] }, 'teamPools/raoff': { ids: ['p51'], people: [], skills: [], away: [], groups: [] },
      'awayAsks/woff': { from: '2027-01-01', to: '2027-01-31', people: ['p51'], free: [], away: [], fromId: 'p05', teamId: 'raoff' } });
    const q = (o) => Object.assign({ from: '2027-01-01', to: '2027-01-31', people: ['p51', 'p54'], free: [], away: [], fromId: 'p50', fromName: 'A p50', teamId: 'raway' }, o);
    await can(lead.doc('awayAsks/w1').set(q()));
    await can(home.doc('awayAsks/w0').set(q({ fromId: 'p50' }))); await can(home.doc('awayAsks/w0').delete());   // the leader fourth on a shared sign-in
    await cannot(lead.doc('awayAsks/w2').set(q({ people: ['p51', 'p52'] })));                                      // p52 isn't on the team's list
    await cannot(lead.doc('awayAsks/w2').set(q({ free: ['p51'] }))); await cannot(lead.doc('awayAsks/w2').set(q({ away: ['p54'] })));   // nobody has answered yet
    await cannot(lead.doc('awayAsks/w2').set(q({ fromId: 'p51' }))); await cannot(lead.doc('awayAsks/w2').set(q({ teamId: 'rwel' })));
    await cannot(lead.doc('awayAsks/w2').set(q({ people: [] }))); await cannot(lead.doc('awayAsks/w2').set(q({ to: '2026-12-31' }))); await cannot(lead.doc('awayAsks/w2').set(q({ from: 'soon' })));
    await cannot(lead.doc('awayAsks/w2').set(q({ reason: 'x' }))); await cannot(lead.doc('awayAsks/w2').set(q({ dates: { p51: '2027-01-10' } })));   // never dates or reasons
    await cannot(lead2.doc('awayAsks/w3').set(q({ teamId: 'raoff', people: ['p51'], fromId: 'p52' })));            // a team the office rosters: the Roster coordinator asks
    await cannot(vol.doc('awayAsks/w3').set(q({ fromId: 'p51', people: ['p54'] }))); await cannot(lead.doc('awayAsks/w3').set(q({ teamId: '' })));
    await can(rosters.doc('awayAsks/w4').set(q({ teamId: '', fromId: 'p05', people: ['p51', 'p52'] })));           // the office's ask, as before
    // Reading: the leader their own team's asks (to show "1 of 2 have answered"); a volunteer the asks they are in
    await can(lead.doc('awayAsks/w1').get()); await can(lead.collection('awayAsks').where('teamId', '==', 'raway').get());
    await cannot(lead.doc('awayAsks/w4').get()); await cannot(lead.collection('awayAsks').where('teamId', '==', 'raoff').get()); await cannot(lead.collection('awayAsks').get());
    await cannot(lead2.doc('awayAsks/w1').get()); await cannot(visitor.doc('awayAsks/w1').get());
    await can(vol.doc('awayAsks/w1').get()); await can(vol.collection('awayAsks').where('people', 'array-contains', 'p51').get());
    // Answering: only for themselves, only if asked, only adding
    await cannot(vol.doc('awayAsks/w1').update({ free: ['p54'], updatedAt: 'x' }));                                  // not for someone else
    await cannot(lead.doc('awayAsks/w1').update({ free: ['p51'], updatedAt: 'x' })); await cannot(lead.doc('awayAsks/w1').update({ away: ['p50'], updatedAt: 'x' }));   // nor the leader, for anyone
    await cannot(visitor.doc('awayAsks/w1').update({ away: ['p53'], updatedAt: 'x' }));                              // on the team, but not asked
    await can(vol.doc('awayAsks/w1').update({ away: ['p51'], updatedAt: 'x' }));                                     // dates added (the dates go in blockouts)
    await cannot(vol.doc('awayAsks/w1').update({ away: [], updatedAt: 'y' })); await cannot(vol.doc('awayAsks/w1').update({ people: ['p51'], updatedAt: 'y' }));
    await can(mate.doc('awayAsks/w1').update({ free: ['p54'], updatedAt: 'y' }));                                   // "no dates"
    await cannot(lead.doc('awayAsks/w1').update({ to: '2027-03-31' })); await cannot(lead.doc('awayAsks/w1').update({ people: ['p51', 'p54', 'p53'] }));
    // Reminding the rest: a message from the leader, about their own team's ask, only to people it asked
    const m = (o) => Object.assign({ kind: 'roster', groupId: '', audience: '', title: '', body: 'Are you away soon?', fromId: 'p50', fromName: 'A p50', to: ['p51'], deliveredBy: [], readBy: [], roster: 'awayask', turns: ['w1'], createdAt: 'x', updatedAt: 'x' }, o);
    await can(lead.doc('messages/wa1').set(m())); await can(lead.doc('messages/wa2').set(m({ to: ['p51', 'p54'] })));
    await cannot(lead.doc('messages/wa3').set(m({ to: ['p53'] }))); await cannot(lead.doc('messages/wa3').set(m({ turns: ['w4'], to: ['p51'] })));
    await cannot(lead.doc('messages/wa3').set(m({ turns: ['w1', 'w4'] }))); await cannot(lead2.doc('messages/wa3').set(m({ fromId: 'p52', fromName: 'A p52' })));
    await cannot(vol.doc('messages/wa3').set(m({ fromId: 'p51', fromName: 'A p51', to: ['p54'] })));
    // Switched back to the office: the leader no longer asks, reads or reminds; the roster team still can
    await can(rosters.doc('teams/raway').update({ rosteredBy: 'office' }));
    await cannot(lead.doc('awayAsks/w1').get()); await cannot(lead.doc('messages/wa4').set(m())); await cannot(lead.doc('awayAsks/w5').set(q()));
    await can(rosters.doc('awayAsks/w1').get());
    await can(rosters.doc('teams/raway').update({ rosteredBy: 'leaders' }));
    await cannot(vol.doc('awayAsks/w1').delete()); await can(lead.doc('awayAsks/w1').delete()); await can(rosters.doc('awayAsks/w4').delete());
  });
  await t('rosters: reminders – the church’s settings; SMS only by an Administrator', async () => {
    await can(rosters.doc('rosterConfig/main').set({ remindOn: true, firstDay: 3, firstAt: '10:00', lastDay: 5, lastAt: '10:00', nudgeDays: 7, quietFrom: '20:00', quietTo: '07:00' }, { merge: true }));
    await cannot(rosters.doc('rosterConfig/main').set({ firstAt: '9:30' }, { merge: true })); await cannot(rosters.doc('rosterConfig/main').set({ firstDay: 7 }, { merge: true }));
    await cannot(rosters.doc('rosterConfig/main').set({ nudgeDays: 0 }, { merge: true })); await cannot(rosters.doc('rosterConfig/main').set({ remindOn: 'yes' }, { merge: true }));
    await cannot(rosters.doc('rosterConfig/main').set({ smsOn: true }, { merge: true })); await cannot(rosters.doc('rosterConfig/main').set({ smsLimit: 500 }, { merge: true }));   // SMS cost money
    await cannot(pastor.doc('rosterConfig/main').set({ remindOn: false }, { merge: true })); await cannot(lead.doc('rosterConfig/main').set({ remindOn: false }, { merge: true }));
    await cannot(admin.doc('rosterConfig/main').set({ smsLimit: 5001 }, { merge: true })); await can(admin.doc('rosterConfig/main').set({ smsLimit: 2 }, { merge: true }));
    await can(rosters.doc('rosterConfig/main').set({ quietFrom: '21:00' }, { merge: true }));   // the roster team's own settings still change with SMS set
    // Counted from the service's own day (10 Dec 2026): a switch, days before and a time for each kind; the older weekday keys still accepted
    await can(rosters.doc('rosterConfig/main').set({ nudgeOn: true, nudgeBefore: 7, nudgeAt: '10:00', firstOn: true, firstBefore: 4, lastOn: false, lastBefore: 2, dayBeforeOn: true, dayBeforeAt: '16:00' }, { merge: true }));
    await cannot(rosters.doc('rosterConfig/main').set({ firstBefore: 8 }, { merge: true })); await cannot(rosters.doc('rosterConfig/main').set({ lastBefore: 0 }, { merge: true }));
    await cannot(rosters.doc('rosterConfig/main').set({ nudgeBefore: 29 }, { merge: true })); await cannot(rosters.doc('rosterConfig/main').set({ dayBeforeOn: 'yes' }, { merge: true }));
    await cannot(rosters.doc('rosterConfig/main').set({ dayBeforeAt: '4pm' }, { merge: true })); await cannot(rosters.doc('rosterConfig/main').set({ firstBefore: 4.5 }, { merge: true }));
    await cannot(lead.doc('rosterConfig/main').set({ nudgeOn: false }, { merge: true }));
  });

  // Dates from today, so these checks keep working whenever they run
  const day = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10), soon = day(3), far = day(20), gone = day(-3), ym = soon.slice(0, 7);
  const rt = (o) => Object.assign({ serviceId: 'rsoon', positionId: 'rremp', personId: 'p61', status: 'accepted', state: 'published', periodId: ym, teamId: 'rrem' }, o);
  await seed({
    'teams/rrem': { name: 'Reminders', rosteredBy: 'office', leaderIds: ['p52'] }, 'positions/rremp': { teamId: 'rrem', name: 'Door' },
    'skills/p53_rremp': { personId: 'p53', positionId: 'rremp' }, 'skills/p61_rremp': { personId: 'p61', positionId: 'rremp' },
    'services/rsoon': { date: soon, time: '10:00', name: 'Morning' }, 'services/rfar': { date: far, time: '10:00', name: 'Morning' }, 'services/rgone': { date: gone, time: '10:00', name: 'Morning' },
    'people/p61': person('p61', 'Church Partner', { firstName: 'Rem', email: 'rem@example.org', mobile: '0820000001' }),
    'people/p62': person('p62', 'Attender', { firstName: 'Sms', preferredName: 'Smiso', email: '', mobile: '0820000002' }),
    'roles/rem@example.com': { role: 'member', personId: 'p61' }, 'roles/sms@example.com': { role: 'member', personId: 'p62' },
    'roles/rbot@example.com': { role: 'robot', uid: 'uid-rbot@example.com' },
    'assignments/rr61': rt(), 'assignments/rr61far': rt({ serviceId: 'rfar' }), 'assignments/rr61no': rt({ status: 'declined', declinedAt: 'x' }),
    'assignments/rr61d': rt({ state: 'draft' }), 'assignments/rr61gone': rt({ serviceId: 'rgone' }), 'assignments/rrx': rt({ personId: 'p54' }),
    'services/rcan': { date: soon, time: '18:00', name: 'Evening', cancelled: true }, 'assignments/rr61can': rt({ serviceId: 'rcan' }),
    'assignments/rr62': rt({ serviceId: 'rfar', personId: 'p62', status: 'pending' }),
    'assignments/rr63': rt({ personId: 'p54', status: 'declined', declinedAt: 'x' }),
    'serveSwaps/rr63': { mode: 'next', status: 'asked', fromId: 'p54', toId: 'p61', toName: 'Rem p61', toIds: [], nos: [], chain: ['p61', 'p53'], asked: ['p61'], before: [], untilMs: Date.now() + 36e5, teamId: 'rrem', serviceId: 'rsoon', positionId: 'rremp' },
    'assignments/rr64': rt({ personId: 'p54', status: 'declined', declinedAt: 'x' }),
    'serveSwaps/rr64': { mode: 'next', status: 'needed', fromId: 'p54', toId: '', toName: '', toIds: [], nos: [], chain: ['p61'], asked: ['p61'], before: [], untilMs: 1, teamId: 'rrem', serviceId: 'rsoon', positionId: 'rremp' }
  });
  const rem = user('rem@example.com'), sms = user('sms@example.com'), bot = user('rbot@example.com');

  await t('rosters: reminders – each person’s choices: email, and SMS only with an agreement that is kept with its date', async () => {
    const agree = (by, how, more) => Object.assign({ sms: true, smsAt: x.at(), smsBy: by, smsHow: how }, more);
    await can(rem.doc('remindPrefs/p61').set({ email: true }));
    await cannot(rem.doc('remindPrefs/p61').set(agree('p61', 'office'), { merge: true }));          // they say how it was given
    await cannot(rem.doc('remindPrefs/p61').set({ sms: true, smsAt: 'yesterday', smsBy: 'p61', smsHow: 'me' }, { merge: true }));   // the server's time, never the phone's
    await cannot(rem.doc('remindPrefs/p61').set(agree('p54', 'me'), { merge: true }));               // never in someone else's name
    // On a shared sign-in, an agreement on someone's own Me page is recorded as that person, not whoever else shares the sign-in
    await cannot(home.doc('remindPrefs/p56').set(agree('p55', 'me'))); await can(home.doc('remindPrefs/p56').set(agree('p56', 'me')));
    await cannot(rem.doc('remindPrefs/p61').set({ email: true, phone: '0820000001' }, { merge: true }));   // no number is kept here
    await can(sms.doc('remindPrefs/p62').set(agree('p62', 'me')));
    await cannot(mate.doc('remindPrefs/p62').set({ email: false }, { merge: true })); await cannot(mate.doc('remindPrefs/p62').get());
    await cannot(kids.doc('remindPrefs/p62').get()); await can(rosters.doc('remindPrefs/p62').get()); await can(pastor.doc('remindPrefs/p62').get());
    await can(bot.doc('remindPrefs/p62').get()); await can(bot.collection('remindPrefs').get()); await cannot(bot.doc('remindPrefs/p62').set({ email: false }, { merge: true }));
    // A team leader records it for someone on their team – nothing else, and never for someone who isn't
    const viaTeam = (by, pos, team) => agree(by, 'leader', { smsTeam: team || 'rrem', smsPos: pos || 'rremp' });
    await can(lead2.doc('remindPrefs/p53').set(viaTeam('p52')));
    await cannot(lead2.doc('remindPrefs/p54').set(viaTeam('p52')));                                    // p54 doesn't serve on that team
    await cannot(lead.doc('remindPrefs/p61').set(viaTeam('p50')));                                     // p50 doesn't lead it
    await cannot(lead2.doc('remindPrefs/p61').set(viaTeam('p52', 'rdesk', 'rsound')));                // nor through someone else's team
    await cannot(lead2.doc('remindPrefs/p53').set({ email: false }, { merge: true }));                  // only the SMS agreement
    await can(lead2.doc('remindPrefs/p53').get()); await cannot(lead.doc('remindPrefs/p53').get()); await cannot(lead2.doc('remindPrefs/p62').get());
    await can(rosters.doc('remindPrefs/p54').set(agree('p05', 'office')));
    // Withdrawn: when and by whom; the agreement stays on the record
    await cannot(lead2.doc('remindPrefs/p53').set({ sms: false, smsOffAt: x.at(), smsOffBy: 'p52', smsAt: x.at() }, { merge: true }));
    await can(lead2.doc('remindPrefs/p53').set({ sms: false, smsOffAt: x.at(), smsOffBy: 'p52' }, { merge: true }));
    await can(visitor.doc('remindPrefs/p53').set(agree('p53', 'me', { smsTeam: '', smsPos: '' }), { merge: true }));   // and agreed again themselves
    await cannot(lead2.doc('remindPrefs/p53').set({ sms: false, smsOffAt: x.at(), smsOffBy: 'p52' }, { merge: true }));   // no longer through the team
    await cannot(rem.doc('remindPrefs/p62').delete()); await can(sms.doc('remindPrefs/p62').get());
    // The record of consent: the person can't delete it, only an Administrator's deletion request
    await cannot(sms.doc('remindPrefs/p62').delete()); await cannot(rosters.doc('remindPrefs/p53').delete()); await can(admin.doc('remindPrefs/p53').delete());
    // Dates away: dates only, as 'from~to'
    await can(rem.doc('remindPrefs/p61').set({ away: ['2031-06-01~2031-06-03', '2031-07-01~2031-07-01'] }, { merge: true }));
    await cannot(rem.doc('remindPrefs/p61').set({ away: ['2031-06-01~2031-06-03 family wedding'] }, { merge: true }));
    await cannot(rem.doc('remindPrefs/p61').set({ away: [{ from: '2031-06-01', to: '2031-06-03' }] }, { merge: true })); await cannot(rem.doc('remindPrefs/p61').set({ away: ['2031-06-01'] }, { merge: true }));
    await can(rem.doc('remindPrefs/p61').set({ away: [] }, { merge: true }));
  });

  await t('rosters: reminders – the robot’s copy of an address: only what People says, read by the person and by nobody else', async () => {
    const copy = (o) => Object.assign({ email: 'rem@example.org', mobile: '', name: 'Rem', lang: 'en' }, o);
    await cannot(rem.doc('remindTo/p61').set(copy({ email: 'other@example.org' })));                  // only the address on People
    await cannot(rem.doc('remindTo/p61').set(copy({ mobile: '0820000001' })));                        // never the number of someone with an email address
    await cannot(rem.doc('remindTo/p61').set(copy({ name: 'Somebody' }))); await cannot(rem.doc('remindTo/p61').set(copy({ forTurn: 'rr61' })));
    await can(rem.doc('remindTo/p61').set(copy()));
    await can(rosters.doc('remindTo/p61').set(copy({ lang: '' }))); await can(admin.doc('remindTo/p61').set(copy()));
    await cannot(rem.doc('remindTo/p61').set(copy({ lang: 'say hi!' }))); await can(rem.doc('remindTo/p61').set(copy({ lang: 'zu' })));   // a language code, never words
    await cannot(kids.doc('remindTo/p61').set(copy())); await cannot(lead2.doc('remindTo/p61').set(copy())); await cannot(mate.doc('remindTo/p61').set(copy()));
    await cannot(sms.doc('remindTo/p62').set({ email: '', mobile: '0820000001', name: 'Smiso' }));     // not their number
    await can(sms.doc('remindTo/p62').set({ email: '', mobile: '0820000002', name: 'Smiso' }));       // no email, agreed to SMS: their number
    // Nobody reads it but the person: not the office, not a leader, not the robot unprompted, and never as a list
    await can(rem.doc('remindTo/p61').get());
    for (const db of [admin, pastor, rosters, kids, lead2, mate]) await cannot(db.doc('remindTo/p61').get());
    await cannot(bot.doc('remindTo/p61').get()); await cannot(bot.collection('remindTo').get()); await cannot(admin.collection('remindTo').get());
    // Email switched off: the copy can't keep the address
    await can(rem.doc('remindPrefs/p61').set({ email: false }, { merge: true })); await cannot(rem.doc('remindTo/p61').set(copy({ lang: 'zu' })));
    await can(rem.doc('remindPrefs/p61').set({ email: true }, { merge: true }));
  });

  await t('rosters: reminders – the robot opens one address, only for a turn of theirs that is coming up, and only while it is still right', async () => {
    const point = (pid, tid) => bot.doc('remindTo/' + pid).set({ forTurn: tid, forAt: x.at() }, { merge: true });
    for (const tid of ['rr61far', 'rr61no', 'rr61d', 'rr61gone', 'rr61can', 'rrx', 'nothing']) await cannot(point('p61', tid));   // too far ahead and answered, declined, a draft, past, cancelled, someone else's
    await cannot(bot.doc('remindTo/p61').set({ forTurn: 'rr61', forAt: x.at(), email: 'x@example.org' }, { merge: true }));            // the pointer only
    await cannot(bot.doc('remindTo/p61').get());
    await can(point('p61', 'rr61')); await can(bot.doc('remindTo/p61').get());
    await cannot(bot.collection('remindTo').get());                                                                     // still never a list
    await cannot(rem.doc('remindTo/p61').set({ forTurn: 'rr61far' }, { merge: true }));                               // nobody else moves the pointer…
    await can(rem.doc('remindTo/p61').set({ email: 'rem@example.org', mobile: '', name: 'Rem', lang: 'en' }));        // …but their app may rewrite the copy, which clears it
    await cannot(bot.doc('remindTo/p61').get()); await can(point('p61', 'rr61'));
    await can(point('p62', 'rr62')); await can(bot.doc('remindTo/p62').get());                                          // weeks ahead, but not answered yet: a nudge
    await can(point('p61', 'rr63')); await can(bot.doc('remindTo/p61').get());                                          // a chain asks them to take a turn now
    await cannot(point('p53', 'rr63'));                                                                                 // …but nobody else
    // Withdrawn, or People changed: the copy no longer opens, even with a fresh pointer
    await can(sms.doc('remindPrefs/p62').set({ sms: false, smsOffAt: x.at(), smsOffBy: 'p62' }, { merge: true }));
    await can(point('p62', 'rr62')); await cannot(bot.doc('remindTo/p62').get());
    await seed({ 'people/p61': person('p61', 'Church Partner', { firstName: 'Rem', email: 'new@example.org', mobile: '0820000001' }) });
    await can(point('p61', 'rr61')); await cannot(bot.doc('remindTo/p61').get());
    await seed({ 'people/p61': person('p61', 'Church Partner', { firstName: 'Rem', email: 'rem@example.org', mobile: '0820000001' }) });
    await seed({ 'remindTo/p61': { email: 'rem@example.org', mobile: '', name: 'Rem', lang: 'en', forTurn: 'rr61', forAt: { seconds: Math.floor(Date.now() / 1000) - 3600 } } });
    await cannot(bot.doc('remindTo/p61').get());                                                                         // a pointer from an hour ago doesn't open it
    await can(rem.doc('remindTo/p61').delete());
  });

  await t('rosters: reminders – nobody who has left or died: the robot can’t open their copy, nobody can write one, an Administrator can still delete it', async () => {
    const point = (pid, tid) => bot.doc('remindTo/' + pid).set({ forTurn: tid, forAt: x.at() }, { merge: true });
    const copy = { email: 'rem@example.org', mobile: '', name: 'Rem', lang: 'en' }, rem0 = person('p61', 'Church Partner', { firstName: 'Rem', email: 'rem@example.org', mobile: '0820000001' });
    await can(rem.doc('remindTo/p61').set(copy)); await can(point('p61', 'rr61')); await can(bot.doc('remindTo/p61').get());   // as it was: it opens
    for (const [cat, more] of [['Former member', { archivedAt: '2027-01-01' }], ['Deceased', { deceasedAt: '2027-01-01', appRole: 'none' }]]) {
      // Marked as left, or a death recorded (active false); the copy was written before. The pointer and the scheduled position are
      // otherwise right (a turn of theirs, published, coming up, not declined) – but the copy no longer opens
      await seed({ 'people/p61': Object.assign({}, rem0, { category: cat, active: false }, more), 'remindTo/p61': copy });
      await can(point('p61', 'rr61')); await cannot(bot.doc('remindTo/p61').get());
      await can(point('p61', 'rr63')); await cannot(bot.doc('remindTo/p61').get());                                     // nor through a chain asking them
      for (const db of [rem, rosters, admin, pastor]) await cannot(db.doc('remindTo/p61').set(copy));                  // nobody can write one
      await can(admin.doc('remindTo/p61').delete());                                                                    // and it can still be deleted
      await cannot(rem.doc('remindTo/p61').set(copy));
    }
    await seed({ 'people/p61': rem0 }); await can(rem.doc('remindTo/p61').set(copy));                                 // back (Undo the death record): a copy again
    await can(rem.doc('remindTo/p61').delete());
    // Only the category changed (the Category box, Change selected…, the Elvanto import): active is still true (Architect's F1)
    for (const cat of ['Deceased', 'Former member']) {
      await seed({ 'people/p61': Object.assign({}, rem0, { category: cat, active: true }), 'remindTo/p61': copy });
      await can(point('p61', 'rr61')); await cannot(bot.doc('remindTo/p61').get());
      await can(point('p61', 'rr63')); await cannot(bot.doc('remindTo/p61').get());
      for (const db of [rem, rosters, admin, pastor]) await cannot(db.doc('remindTo/p61').set(copy));
      await can(admin.doc('remindTo/p61').delete());
      await seed({ 'people/p61': rem0 }); await can(rem.doc('remindTo/p61').set(copy));                               // put back: accepted again
      await can(point('p61', 'rr61')); await can(bot.doc('remindTo/p61').get());
      await can(rem.doc('remindTo/p61').delete());
    }
  });

  await t('rosters: reminders – the note on a turn: written by the robot before it sends, never twice, every SMS counted within the limit', async () => {
    const note = (o) => Object.assign({ personId: 'p61', teamId: 'rrem', date: soon, mail: ['first:p61'], sms: [], fail: [], v: 1 }, o);
    await cannot(rosters.doc('turnReminders/rr61').set(note())); await cannot(rem.doc('turnReminders/rr61').set(note()));
    await cannot(bot.doc('turnReminders/rr61').set(note({ personId: 'p54' }))); await cannot(bot.doc('turnReminders/rr61').set(note({ date: far })));
    await cannot(bot.doc('turnReminders/rr61d').set(note())); await cannot(bot.doc('turnReminders/rr61').set(note({ mail: ['first:p61', 'first:p61'] })));
    await can(bot.doc('turnReminders/rr61').set(note()));
    await cannot(bot.doc('turnReminders/rr61').set(note()));                                                  // the same claim again (a second run): refused
    await cannot(bot.doc('turnReminders/rr61').set(note({ mail: [], v: 2 })));                                // nothing is taken off
    await cannot(bot.doc('turnReminders/rr61').set(note({ mail: ['first:p61', 'last:p61 (they said they would be late)'], v: 2 })));   // no words
    await cannot(bot.doc('turnReminders/rr61').set(note({ mail: ['first:p61'], fail: ['x'.repeat(2001)], v: 2 })));
    await can(bot.doc('turnReminders/rr61').set(note({ mail: ['first:p61', 'last:p61'], v: 2 })));
    // Who reads it: the person, the team's leaders, the roster team, the robot
    await can(rem.doc('turnReminders/rr61').get()); await can(lead2.doc('turnReminders/rr61').get()); await can(rosters.doc('turnReminders/rr61').get()); await can(bot.collection('turnReminders').get());
    await cannot(mate.doc('turnReminders/rr61').get()); await cannot(lead.doc('turnReminders/rr61').get());
    // SMS: only while SMS is on, counted in this month's total in the same write, never past the limit (2, set above)
    const month = new Date().toISOString().slice(0, 7);
    const smsNote = (sent, list, v) => { const b = bot.batch(); b.set(bot.doc('turnReminders/rr62'), note({ personId: 'p62', date: far, mail: [], sms: list, v })); if (sent) b.set(bot.doc('smsUse/' + month), { sent }); return b.commit(); };
    await cannot(smsNote(0, ['nudge:p62'], 1));                                                               // not counted
    await cannot(smsNote(1, ['nudge:p62'], 1));                                                               // SMS is off
    await can(admin.doc('rosterConfig/main').set({ smsOn: true }, { merge: true }));
    await can(smsNote(1, ['nudge:p62'], 1)); await cannot(smsNote(3, ['nudge:p62', 'first:p62'], 2));          // counted wrongly
    await can(smsNote(2, ['nudge:p62', 'first:p62'], 2)); await cannot(smsNote(3, ['nudge:p62', 'first:p62', 'last:p62'], 3));   // the limit
    await cannot(bot.doc('turnReminders/rr62').set(note({ personId: 'p62', date: far, mail: ['first:p62'], sms: ['nudge:p62', 'first:p62'], v: 3 })));   // one reminder, one way
    await can(bot.doc('turnReminders/rr62').set(note({ personId: 'p62', date: far, mail: ['last:p62'], sms: ['nudge:p62', 'first:p62'], v: 3 })));
    // Two people's SMS: each note is checked on its own, so one write may claim SMS for one person only. Two people in one write,
    // counted as two, is refused; in two writes each is counted, two in all. (One write for two people counted once can't be seen
    // by the rules: robot/roster-reminders.js must never do it - docs/architecture/handover/reminders-robot-opus.md.)
    await can(admin.doc('rosterConfig/main').set({ smsLimit: 10 }, { merge: true }));
    const two = bot.batch();
    two.set(bot.doc('turnReminders/rr61'), note({ mail: ['first:p61', 'last:p61'], sms: ['cover:p61'], v: 3 }));
    two.set(bot.doc('turnReminders/rr62'), note({ personId: 'p62', date: far, mail: ['last:p62'], sms: ['nudge:p62', 'first:p62', 'cover:p62'], v: 4 }));
    two.set(bot.doc('smsUse/' + month), { sent: 4 }); await cannot(two.commit());
    const one = (tid, d, sent) => { const b = bot.batch(); b.set(bot.doc('turnReminders/' + tid), d); b.set(bot.doc('smsUse/' + month), { sent }); return b.commit(); };
    await can(one('rr61', note({ mail: ['first:p61', 'last:p61'], sms: ['cover:p61'], v: 3 }), 3));
    await can(one('rr62', note({ personId: 'p62', date: far, mail: ['last:p62'], sms: ['nudge:p62', 'first:p62', 'cover:p62'], v: 4 }), 4));
    await can(bot.doc('smsUse/' + month).get().then(d => { if (d.data().sent !== 4) throw new Error('counted ' + d.data().sent); }));
    await cannot(bot.doc('smsUse/2020-01').set({ sent: 1 })); await cannot(bot.doc('smsUse/' + month).set({ sent: 1 }));   // only this month, and only up
    await can(rosters.doc('smsUse/' + month).get()); await can(admin.doc('smsUse/' + month).get()); await cannot(mate.doc('smsUse/' + month).get()); await cannot(rosters.doc('smsUse/' + month).set({ sent: 0 }));
    await can(admin.doc('rosterConfig/main').set({ smsOn: false }, { merge: true }));
    await cannot(bot.doc('turnReminders/rr61').delete()); await can(admin.doc('turnReminders/rr61').delete());   // the robot only once 30 days have passed
  });

  await t('rosters: reminders – worked out on each person’s own phone and never written (one shape for notes, step 2b); the robot’s notes carry no words', async () => {
    const m = (o) => Object.assign({ kind: 'roster', roster: 'soon', turns: ['rr61'], fromId: 'p61', fromName: 'Rem p61', to: ['p61'], title: '', audience: '', body: '-', deliveredBy: [], readBy: [] }, o);
    // Each was accepted before step 2b; now every one is refused, under its own id or any other
    await cannot(rem.doc('messages/rr_first_rr61_p61').set(m()));
    for (const k of ['soon', 'answer', 'tomorrow']) await cannot(rem.doc('messages/rr_last_rr61_p61').set(m({ roster: k })));
    await cannot(rem.doc('messages/x_soon_rr61_p61').set(m()));
    await cannot(lead2.doc('messages/rl_' + soon + '_p52').set(m({ roster: 'unanswered', fromId: 'p52', fromName: 'A p52', to: ['p52'], turns: ['rr62'] })));
    await cannot(lead2.doc('messages/x_unanswered_p52').set(m({ roster: 'unanswered', fromId: 'p52', fromName: 'A p52', to: ['p52'], turns: ['rr62'] })));
    // The robot: "Can you take their place?" to the person a chain asks now; "a place is needed" to the team's leaders and the roster team
    // No fromName: the robot's notes carry no sender name (tests/rules.test.mjs fills in a person's name on any message that has one)
    // Nobody takes an id kept for the robot's notes or for someone's reminder first (the roster team may send this note under any other id)
    const nudge = (o) => Object.assign({ kind: 'roster', roster: 'remind', turns: ['rr62'], fromId: 'p05', fromName: 'A p05', to: ['p62'], title: '', audience: '', body: 'Please answer', deliveredBy: [], readBy: [] }, o);
    for (const id of ['needed_rr64', 'chain_rr63_2', 'rr_first_rr62_p62', 'rl_' + soon + '_p62']) await cannot(rosters.doc('messages/' + id).set(nudge()));
    await cannot(rem.doc('messages/needed_rr65').set(m({ roster: 'soon' })));   // a reminder only under its own kind of id
    // …nor a plain member, with a message they may otherwise send (to the Office), nor with their own reminder under someone else's id
    // (p54, named 'A p54' on People: tests/rules.test.mjs writes that name into a message sent to others, so it must match)
    const office = { kind: 'office', audience: 'Office', title: '', body: 'Please call me', fromId: 'p54', fromName: 'A p54', to: [], deliveredBy: ['p54'], readBy: ['p54'] };
    for (const id of ['needed_x', 'chain_x_1', 'rr_first_x_p62', 'rl_x_p61']) await cannot(mate.doc('messages/' + id).set(office));
    await cannot(rem.doc('messages/rr_first_rr62_p62').set(m({ turns: ['rr62'] }))); await cannot(rem.doc('messages/rr_first_rr61_p62').set(m()));
    await can(mate.doc('messages/x_office_p54').set(office));                                                  // the same message under any other id
    await can(rosters.doc('messages/x_remind_rr62').set(nudge()));
    const r = (o) => Object.assign({ kind: 'roster', roster: 'cover', turns: ['rr63'], fromId: 'robot', to: ['p61'], title: '', audience: '', body: '', deliveredBy: [], readBy: [] }, o);
    await cannot(bot.doc('messages/chain_rr63_1').set(r({ body: 'They can’t come because…' })));            // no words of its own
    await cannot(bot.doc('messages/chain_rr63_1').set(r({ to: ['p53'] }))); await cannot(bot.doc('messages/chain_rr63_2').set(r()));
    await cannot(bot.doc('messages/chain_rr63_1').set(r({ fromId: 'p05' }))); await cannot(bot.doc('messages/x1').set(r({ roster: 'remind' })));
    await cannot(bot.doc('messages/chain_rr63_1').set(r({ fromName: 'The office' })));                     // no sender name either
    // The shared "no words" check (firestore.rules bare, one-shape-notes-1): each of its eight parts refuses on its own
    const keep = x.keep || (n => n);
    for (const o of [{ title: 'Please' }, { body: 'Please' }, { fromName: keep('The office') }, { audience: 'Office' }, { deliveredBy: ['p61'] },
      { readBy: ['p61'] }, { createdAt: '2026-12-10a' }, { updatedAt: '2026-12-10T06:00 Sunday' }]) await cannot(bot.doc('messages/chain_rr63_1').set(r(o)));
    await can(bot.doc('messages/chain_rr63_1').set(r())); await cannot(bot.doc('messages/chain_rr63_1').set(r()));
    await can(bot.doc('messages/chain_rr63_1').get()); await can(rem.doc('messages/chain_rr63_1').get()); await can(bot.doc('messages/chain_rr63_9').get());   // one that isn't there yet
    await cannot(bot.doc('messages/rr_first_rr61_p61').get());                                               // it reads only its own
    await cannot(bot.doc('messages/needed_rr64').set(r({ roster: 'needed', turns: ['rr64'], to: ['p05', 'p51'] })));
    await cannot(bot.doc('messages/needed_rr64').set(r({ roster: 'needed', turns: ['rr64'], to: ['p05', 'p52'], createdAt: 'They can’t come because…' })));   // dates only
    await cannot(bot.doc('messages/needed_rr64').set(r({ roster: 'needed', turns: ['rr64'], to: ['p05', 'p52'], createdAt: '2026 12 10 06 00' })));   // digits and - : . T Z + only
    await cannot(bot.doc('messages/needed_rr64').set(r({ roster: 'needed', turns: ['rr64'], to: ['p05', 'p52'], updatedAt: '2026-12-10T06:00:00.000Z' + '0'.repeat(20) })));   // at most 40
    await can(bot.doc('messages/needed_rr64').set(r({ roster: 'needed', turns: ['rr64'], to: ['p05', 'p52'], createdAt: '2026-12-10T06:00:00+02:00', updatedAt: '2026-12-10T06:00:00.000Z' })));
    await cannot(bot.doc('messages/needed_rr63').set(r({ roster: 'needed', to: ['p05'] })));                 // that chain is still asking
    // The change time (_at; step robot-message-stamp): the robot sets it to the request's time, and no other time is taken. Each message
    // is taken away first (an Administrator may), so that the time is the only thing that decides
    const both = [['chain_rr63_1', r()], ['needed_rr64', r({ roster: 'needed', turns: ['rr64'], to: ['p05', 'p52'] })]];
    for (const [id, note] of both) {
      await can(admin.doc('messages/' + id).delete());
      for (const at of [new Date(0), new Date(Date.now() - 6e4), new Date(Date.now() + 36e5), '2026-12-10T06:00', 0]) await cannot(bot.doc('messages/' + id).set(Object.assign({ _at: at }, note)));
      await can(bot.doc('messages/' + id).set(Object.assign({ _at: x.at() }, note)));
      await cannot(bot.doc('messages/' + id).set({ _at: x.at() }, { merge: true }));                          // made once: never stamped again by the robot
    }
  });

  await t('rosters: reminders – the day before (one per person and day), and the roster team told when someone switches reminders off', async () => {
    const m = (o) => Object.assign({ kind: 'roster', roster: 'tomorrow', turns: ['rr61'], fromId: 'p61', fromName: 'Rem p61', to: ['p61'], title: '', audience: '', body: 'Tomorrow, you are serving at 10:00 as Door.', deliveredBy: [], readBy: [] }, o);
    await cannot(rem.doc('messages/rr_day_' + soon + '_p61').set(m()));                                      // worked out on the phone now (step 2b)
    await cannot(rem.doc('messages/x_day_' + soon + '_p61').set(m()));                                        // nor under any other id
    await cannot(rem.doc('messages/rr_day_' + far + '_p61').set(m({ to: ['p05'] })));                      // only to themselves
    await cannot(rem.doc('messages/rr_day_' + far + '_p54').set(m()));                                       // under their own id only
    const today = new Date().toISOString().slice(0, 10), yday = new Date(Date.now() - 864e5).toISOString().slice(0, 10);
    // A message to others carries the sender's own name: on the emulator tests/rules.test.mjs fills it in unless it is kept (x.keep)
    const keep = x.keep || (n => n);
    const off = (o) => Object.assign({ kind: 'roster', roster: 'remindoff', turns: ['rr61'], fromId: 'p61', fromName: keep('Rem p61'), to: ['p01', 'p05'], title: '', audience: '', body: 'Rem p61 has switched off reminders by email.', deliveredBy: [], readBy: [] }, o);
    const id = 'messages/ro_email_p61_' + today;
    await can(rem.doc('remindPrefs/p61').set({ email: true }, { merge: true }));
    await cannot(rem.doc(id).set(off()));                                                                    // email is still on: not before the change is on the database
    await can(rem.doc('remindPrefs/p61').set({ email: false }, { merge: true }));
    await cannot(rem.doc(id).set(off({ to: ['p01', 'p54'] }))); await cannot(rem.doc(id).set(off({ to: ['p01', 'p61'] })));   // the roster team only
    for (const tid of ['rrx', 'rr61no', 'rr61d', 'nothing']) await cannot(rem.doc(id).set(off({ turns: [tid] })));   // someone else's, declined, a draft, none
    await cannot(rem.doc('messages/ro_email_p61_' + yday).set(off())); await cannot(rem.doc('messages/ro_email_p54_' + today).set(off()));   // its id is today's and theirs
    await cannot(rem.doc('messages/ro_sms_p61_' + today).set(off()));                                      // no SMS agreement was withdrawn
    await cannot(rem.doc(id).set(off({ fromName: keep('The office') })));                                          // in their own name
    await cannot(mate.doc(id).set({ kind: 'office', audience: 'Office', title: '', body: 'x', fromId: 'p54', fromName: 'A p54', to: [], deliveredBy: ['p54'], readBy: ['p54'] }));   // nobody takes the id first
    await can(rem.doc(id).set(off()));
    await cannot(rem.doc(id).set(off({ body: 'again' })));                                                   // once a day for each way
    await can(rosters.doc(id).get());                                                                         // the roster team reads it
    await can(rem.doc('remindPrefs/p61').set({ email: true }, { merge: true }));
  });

  await t('rosters: reminders – what the robot reads, and what it never reads', async () => {
    await can(bot.collection('assignments').where('state', '==', 'published').get()); await can(bot.doc('assignments/rr61').get());
    await cannot(bot.collection('assignments').get()); await cannot(bot.doc('assignments/rr61d').get());
    for (const c of ['services', 'teams', 'positions', 'rosterPeriods', 'away']) await can(bot.collection(c).get());
    await can(bot.doc('rosterConfig/main').get()); await cannot(bot.doc('rosterConfig/leaders').get()); await can(bot.collection('serveSwaps').where('mode', '==', 'next').get());
    for (const p of ['people/p61', 'directory/p61', 'contacts/p61', 'details/p61', 'blockouts/b1', 'skills/p61_rremp', 'teamPools/raway']) await cannot(bot.doc(p).get());
    for (const c of ['people', 'blockouts', 'declineNotes', 'messages', 'awayAsks', 'remindTo']) await cannot(bot.collection(c).get());
  });

  await t('rosters: reminders – the robot reads less (step robot-fewer-reads): its own note of the last run, and each narrower question', async () => {
    await seed({ 'robotStatus/reminders': { lastRun: 'x', reads: 5 }, 'robotStatus/elvanto': { lastRun: 'x' }, 'robotStatus/eventMail': { sent: 1 }, 'robotStatus/care': { sentMail: 1 },
      'turnReminders/rold': { personId: 'p61', teamId: 'rrem', date: gone, mail: [], sms: [], fail: [], v: 1 }, 'rosterPeriods/2027-08': { state: 'published', publishedAt: '2027-07-10 08:00', teams: {} } });
    // Its own note, by name only: never the other robots' notes, never the list; nobody else gets more than before
    await can(bot.doc('robotStatus/reminders').get()); await can(bot.doc('robotStatus/reminders').set({ fullAt: 1, reads: 5 }, { merge: true }));
    for (const id of ['elvanto', 'eventMail', 'care']) await cannot(bot.doc('robotStatus/' + id).get());
    await cannot(bot.collection('robotStatus').get());
    for (const who of [rem, lead, pastor, rosters]) { await cannot(who.doc('robotStatus/reminders').get()); await cannot(who.collection('robotStatus').get()); }
    await can(admin.doc('robotStatus/reminders').get()); await can(admin.collection('robotStatus').get());
    // The questions robot/roster-reminders.js asks now
    const ids = ['rsoon'].concat(Array.from({ length: 29 }, (_, i) => 'rnone' + i));
    await can(bot.collection('assignments').where('state', '==', 'published').where('serviceId', 'in', ids).get());
    await cannot(bot.collection('assignments').where('serviceId', 'in', ids).get());                 // without "published" it could return a draft
    await can(bot.collection('services').where('date', '>=', gone).where('date', '<=', far).get());
    await can(bot.collection('rosterPeriods').where('publishedAt', '>', '2027-07-01 08:00').get());
    await can(bot.collection('turnReminders').where('date', '<', soon).get()); await can(bot.collection('away').where('to', '>=', gone).get());
    for (const c of ['turnReminders', 'remindPrefs', 'positions', 'teams', 'rosterPeriods']) await can(bot.collection(c).where('__name__', 'in', ['rr61', 'p61', 'rremp', 'rrem', '2027-08', 'rnone']).get());
    await cannot(bot.collection('remindTo').where('__name__', 'in', ['p61', 'p62']).get());           // an address is never asked for in a list
  });

  /* ---------- The Rector reads everyone's volunteering, and only reads it (15 Dec 2026) ----------
   * firestore.rules teamPools, serveSwaps, crews, awayAsks, turnReminders, smsUse, serveOffers: each read ends "|| rector()".
   * The Rector is a Pastor whose person id is settings.seniorPastorId - never inside rosterer(), which also gates the writes. */
  await t('rosters: the Rector reads everyone\'s volunteering, and changes none of it', async () => {
    await seed({
      'people/p70': person('p70', 'Staff', { firstName: 'Rex' }),
      'roles/rector@example.com': { role: 'pastor', personId: 'p70' },
      // This check's own records, so nothing an earlier check answered or removed can change what it proves
      'teamPools/rvol': { people: [], skills: [], away: [], groups: [] },
      'serveSwaps/rvol': { status: 'asked', fromId: 'p51', toId: 'p54', toName: 'A p54', toIds: [], teamId: 'rsound', serviceId: 'rjan', positionId: 'rdesk' },
      'crews/rvol': { people: ['p51'], list: [] },
      'awayAsks/rvol': { from: '2027-09-01', to: '2027-09-30', people: ['p51'], free: [], away: [], fromId: 'p05', teamId: '' },
      'turnReminders/rvol': { date: '2027-09-05', mail: [], sms: [], fail: [], v: 1, personId: 'p51' },
      'smsUse/2027-09': { sent: 3 },
      'serveOffers/rvol': { personId: 'p51', positionId: 'rdesk', teamId: 'rsound', kind: 'join', status: 'waiting' },
      'settings/church': Object.assign({}, church, { seniorPastorId: 'p70' })
    });
    const rector = user('rector@example.com');
    const VOL = { teamPools: 'teamPools/rvol', serveSwaps: 'serveSwaps/rvol', crews: 'crews/rvol', awayAsks: 'awayAsks/rvol',
      turnReminders: 'turnReminders/rvol', smsUse: 'smsUse/2027-09', serveOffers: 'serveOffers/rvol' };
    // Reads: one record, and the whole list, for each of the seven
    for (const c of Object.keys(VOL)) { await can(rector.doc(VOL[c]).get()); await can(rector.collection(c).get()); }
    // ...and never a change to any of them
    await cannot(rector.doc('teamPools/rvol').set({ people: [], skills: [], away: [], groups: [] }));
    await cannot(rector.doc('crews/rvol').set({ people: ['p51'], list: [] }));
    await cannot(rector.doc('smsUse/2027-09').set({ sent: 0 }));
    await cannot(rector.doc('turnReminders/rvol').set({ date: '2027-09-05', mail: ['first:p51'], sms: [], fail: [], v: 2, personId: 'p51' }));
    await cannot(rector.doc('serveOffers/rvol').delete()); await cannot(rector.doc('serveOffers/rvol').update({ status: 'declined', updatedAt: 'x' }));
    await cannot(rector.doc('awayAsks/rvol').update({ free: ['p51'], updatedAt: 'x' })); await cannot(rector.doc('awayAsks/rvol').delete());
    await cannot(rector.doc('serveSwaps/rvol').update({ status: 'taken', updatedAt: 'x' }));
    // ...and none of the roster team's other powers come with it
    await cannot(rector.doc('teams/rsound').update({ name: 'Sound and light' }));
    await cannot(rector.doc('rosterPeriods/2027-01').update({ state: 'published' }));
    await cannot(rector.doc('rosterConfig/main').set({ allowLeaderPostPublishEdits: true }));
    // It is the Rector, not every Pastor: the same person, with no Senior Pastor chosen, is refused again
    await seed({ 'settings/church': church });
    for (const c of Object.keys(VOL)) { await cannot(rector.doc(VOL[c]).get()); await cannot(rector.collection(c).get()); }
    await seed({ 'settings/church': Object.assign({}, church, { seniorPastorId: 'p70' }) });
    // Everyone else reads exactly what they read before, no more and no less.
    // Another Pastor and Children's ministry: none of the seven (these records are about p51, and they lead no team here)
    for (const db of [pastor, kids]) { for (const c of Object.keys(VOL)) await cannot(db.doc(VOL[c]).get()); }
    // The volunteer these records are about (p51) still reads their own, and still nothing church-wide
    for (const r of ['serveSwaps/rvol', 'crews/rvol', 'awayAsks/rvol', 'turnReminders/rvol', 'serveOffers/rvol']) await can(vol.doc(r).get());
    await cannot(vol.doc('teamPools/rvol').get()); await cannot(vol.doc('smsUse/2027-09').get());
    // An attendee who serves, and who none of these records is about: none of them
    for (const c of Object.keys(VOL)) await cannot(visitor.doc(VOL[c]).get());
    // A team leader keeps their own narrower view, and gains nothing church-wide
    await cannot(lead.collection('teamPools').get()); await cannot(lead.collection('awayAsks').get()); await cannot(lead.doc('awayAsks/rvol').get());
    await can(lead.doc('teamPools/raway').get()); await can(lead.collection('awayAsks').where('teamId', '==', 'raway').get());
    // The roster team is untouched
    for (const c of Object.keys(VOL)) await can(rosters.collection(c).get());
  });
  await t('rosters: teams – the roster team, or a department’s leader with people on its list; never a member, and a family group as today', async () => {
    await seed({ 'teams/rband': { name: 'Music', rosteredBy: 'leaders', leaderIds: ['p50'] }, 'teams/rboff': { name: 'Hospitality', rosteredBy: 'office', leaderIds: ['p52'] },
      'teamPools/rband': { ids: ['p50', 'p51', 'p54'], people: [], skills: [], away: [], groups: [] }, 'teamPools/rboff': { ids: ['p51', 'p52'], people: [], skills: [], away: [], groups: [] },
      'positions/rvoc': { teamId: 'rband', name: 'Vocals' }, 'positions/rtray': { teamId: 'rboff', name: 'Tea tray' },
      'groups/gfam': { name: 'Family', kind: 'together', strength: 'prefer', memberIds: ['p51', 'p54'] } });
    const L = (o) => Object.assign({ kind: 'lineup', name: 'Band A', teamId: 'rband', memberIds: ['p51', 'p54'], seats: [{ id: 'p51', p: 'rvoc', n: 'A p51' }, { id: 'p54', p: 'rvoc', n: 'A p54' }],
      times: ['10:00'], every: 'fortnightly', weeks: '', ifAway: 'standin', leaderId: 'p54', order: 1, note: '' }, o);
    const rector = user('rector@example.com');
    // a department's leader (set to Department leaders): makes, changes and deletes a team of their own department, with people on its list
    await can(lead.doc('groups/lnA').set(L())); await can(lead.doc('groups/lnA').update({ every: 'weekly', updatedAt: 'x' }));
    await can(lead.doc('groups/lnB').set(L({ name: 'Band B', leaderId: '' }))); await can(lead.doc('groups/lnB').delete());
    // …but not someone who isn't on the list, another department, a department the office rosters, or as a volunteer who leads nothing
    await cannot(lead.doc('groups/ln1').set(L({ memberIds: ['p51', 'p53'], leaderId: '' })));
    await cannot(lead.doc('groups/ln2').set(L({ teamId: 'rboff', memberIds: ['p51'], leaderId: '' })));
    await cannot(lead2.doc('groups/ln3').set(L({ teamId: 'rboff', memberIds: ['p51'], leaderId: '' })));
    await cannot(vol.doc('groups/ln4').set(L()));
    // a member reads the team they are in, and can't change or delete it
    await can(vol.doc('groups/lnA').get()); await can(mate.doc('groups/lnA').get()); await cannot(visitor.doc('groups/lnA').get());
    await cannot(vol.doc('groups/lnA').update({ name: 'Our band' })); await cannot(vol.doc('groups/lnA').delete());
    // a family group from before "who asked" was kept: its members read it, and change nothing but themselves (the S2 tests below)
    await can(vol.doc('groups/gfam').get()); await cannot(vol.doc('groups/gfam').update({ name: 'Family (8am)' }));
    // a serving group never becomes a team, a team never a serving group, and a leader never moves a team to another department
    await cannot(rosters.doc('groups/gfam').update({ kind: 'lineup', teamId: 'rband', seats: [], every: 'weekly' }));
    await cannot(lead.doc('groups/gfam').update(L()));
    await cannot(rosters.doc('groups/lnA').update({ kind: 'together' })); await cannot(lead.doc('groups/lnA').update({ teamId: 'raway' }));
    // malformed values: refused for the roster team too
    await can(rosters.doc('groups/lnC').set(L({ name: 'Band C' }))); await can(rosters.doc('groups/lnC').delete());
    for (const bad of [{ every: 'daily' }, { memberIds: Array.from({ length: 13 }, (_, i) => 'p' + i) }, { seats: Array(17).fill({ id: 'p51', p: 'rvoc' }) }, { name: 'x'.repeat(61) },
      { leaderId: 'p53' }, { colour: 'blue' }, { ifAway: 'cancel' }, { teamId: '' }, { weeks: '6' }, { weeks: 'ab' }, { weeks: '123451' }]) await cannot(admin.doc('groups/lnBad').set(L(bad)));
    await can(admin.doc('groups/lnW').set(L({ weeks: '13' }))); await can(admin.doc('groups/lnW').update({ weeks: '' }));   // certain Sundays (Q8)
    // a leader's list question: kind and department, both named
    await can(lead.collection('groups').where('kind', '==', 'lineup').where('teamId', '==', 'rband').get());
    await cannot(lead.collection('groups').where('kind', '==', 'lineup').where('teamId', '==', 'rboff').get());
    await cannot(lead.collection('groups').where('teamId', '==', 'rband').get());
    await cannot(lead2.collection('groups').where('kind', '==', 'lineup').where('teamId', '==', 'rboff').get());   // the office rosters it
    await can(lead.doc('groups/lnW').get()); await cannot(lead2.doc('groups/lnW').get());
    // the department's names for its teams: its leader changes lineupNames and onDecline, nothing else; not on a department the office rosters
    await can(lead.doc('teams/rband').update({ lineupNames: { lnA: 'Band A' }, onDecline: 'next', updatedAt: 'x' }));
    await cannot(lead.doc('teams/rband').update({ lineupNames: { lnA: 'Band A' }, name: 'Worship' }));
    await cannot(lead.doc('teams/rband').update({ lineupNames: Object.fromEntries(Array.from({ length: 21 }, (_, i) => ['g' + i, 'T' + i])) }));
    await cannot(lead2.doc('teams/rboff').update({ lineupNames: { x: 'Tea team' } }));
    // the team and its name in one batch, as Store.saveLineup sends them
    const b = lead.batch(); b.set(lead.doc('groups/lnD'), L({ name: 'Band D', leaderId: '' })); b.update(lead.doc('teams/rband'), { lineupNames: { lnA: 'Band A', lnD: 'Band D' } }); await can(b.commit());
    // only the roster team moves a team to the department that remains when two are joined
    await can(rosters.doc('groups/lnD').update({ teamId: 'rboff', memberIds: ['p51'], seats: [{ id: 'p51', p: 'rtray', n: 'A p51' }] }));
    // asking to join a team (kind team): only for oneself, in the position's department, naming that team's own leader
    const ask = (o) => Object.assign({ personId: 'p51', positionId: 'rvoc', teamId: 'rband', kind: 'team', lineupId: 'lnA', leadId: 'p54', note: 'I sing too', status: 'waiting', frequency: '', times: [] }, o);
    await can(vol.doc('serveOffers/ta1').set(ask()));
    await can(vol.doc('serveOffers/ta2').set(ask({ lineupId: '', leadId: '', withIds: Array.from({ length: 11 }, (_, i) => 'p' + i) })));   // a new team: the people tapped
    await cannot(vol.doc('serveOffers/ta3').set(ask({ lineupId: '', leadId: '', withIds: Array.from({ length: 12 }, (_, i) => 'p' + i) })));
    await cannot(vol.doc('serveOffers/ta3').set(ask({ lineupId: '', leadId: '', withIds: 'p52' })));
    await cannot(vol.doc('serveOffers/ta3').set(ask({ personId: 'p54' })));                 // for someone else
    await cannot(vol.doc('serveOffers/ta3').set(ask({ leadId: 'p52' })));                   // a leader who isn't that team's leader
    await cannot(vol.doc('serveOffers/ta3').set(ask({ leadId: '' })));
    await cannot(vol.doc('serveOffers/ta3').set(ask({ urgent: true })));                    // a field not on the list
    await cannot(vol.doc('serveOffers/ta3').set(ask({ teamId: 'rboff' })));                 // not the position's department
    await cannot(vol.doc('serveOffers/ta3').set(ask({ teamId: '' })));
    await cannot(vol.doc('serveOffers/ta3').set(ask({ kind: 'join', lineupId: '', leadId: 'p54' })));   // only a request to join a team names a leader
    await can(vol.doc('serveOffers/ta4').set(ask({ kind: 'join', lineupId: '', leadId: '' })));         // an offer to join, as today
    // the team's own leader reads it (one by one, and asking for the ones that name them), and can't change or delete it
    await can(mate.doc('serveOffers/ta1').get()); await can(mate.collection('serveOffers').where('leadId', '==', 'p54').get());
    await cannot(mate.doc('serveOffers/ta1').update({ status: 'declined', reply: 'Not now', updatedAt: 'x' })); await cannot(mate.doc('serveOffers/ta1').delete());
    await cannot(mate.doc('serveOffers/ta2').get()); await cannot(lead2.doc('serveOffers/ta1').get()); await cannot(visitor.doc('serveOffers/ta1').get());
    await cannot(visitor.collection('serveOffers').where('leadId', '==', 'p54').get());
    // the department's leader answers it; the Rector reads every offer, one from before leadId too
    await can(lead.doc('serveOffers/ta1').get()); await can(lead.doc('serveOffers/ta1').update({ status: 'declined', reply: 'Not this term', updatedAt: 'x' }));
    await seed({ 'serveOffers/told': { personId: 'p51', positionId: 'rvoc', teamId: 'rband', kind: 'join', status: 'waiting' } });
    await can(rector.doc('serveOffers/told').get()); await can(rector.doc('serveOffers/ta1').get());
    // "Add to the team": the team saved with the person, and the request gone, in one batch
    const add = lead.batch(); add.update(lead.doc('groups/lnA'), { memberIds: ['p51', 'p54'], updatedAt: 'y' }); add.delete(lead.doc('serveOffers/ta1')); await can(add.commit());
    // the same checks on a shared sign-in (four people, the leader of Music fourth): within Firestore's steps
    await can(home.doc('groups/lnH').set(L({ name: 'Band H', leaderId: '' }))); await can(home.collection('groups').where('kind', '==', 'lineup').where('teamId', '==', 'rband').get());
  });

  await t('rosters: teams – the fourth person on one sign-in asks to join a team, within Firestore\'s steps', async () => {
    await seed({ 'roles/quad@example.com': { role: 'member', personId: 'p55', also: ['p56', 'p57', 'p51'] } });
    const quad = user('quad@example.com');
    await can(quad.doc('serveOffers/tq1').set({ personId: 'p51', positionId: 'rvoc', teamId: 'rband', kind: 'team', lineupId: 'lnA', leadId: 'p54', note: '', status: 'waiting', frequency: '', times: [] }));
    await can(quad.doc('serveOffers/tq1').get());
  });

  {
  /* ---------- "how often" at each service, breaks, and serving less at once (docs/architecture/handover/per-service-frequency-design.md
   * section 9, tests 27 to 35; the rules okHow, ownChange, eases). rsdesk: someone looks first. rscup: anyone may join. ---------- */
  const own = (positionId, o) => Object.assign({ personId: 's81', positionId, frequency: 'fortnightly', times: ['08:00', '10:00'], createdAt: 'x', updatedAt: 'x' }, o);
  await seed({
    'people/s81': person('s81'), 'roles/serve@example.com': { role: 'member', personId: 's81' },
    'people/s82': person('s82'), 'roles/serve2@example.com': { role: 'member', personId: 's82' },
    'people/s83': person('s83'), 'roles/serve3@example.com': { role: 'member', personId: 's83' },   // leads the department these positions are in
    'roles/serve4@example.com': { role: 'member', personId: 'p55', also: ['p56', 'p57', 's81'] },   // the same person, the fourth on a shared sign-in
    'teams/rsdept': { name: 'Readings', leaderIds: ['s83'], rosteredBy: 'leaders' }, 'rosterConfig/leaders': { by: { rsdept: 's83' }, lastTeam: 'rsdept' },
    'positions/rsdesk': { teamId: 'rsdept', name: 'Reading' }, 'positions/rscup': { teamId: 'rsdept', name: 'Cups', signup: 'open' }
  });
  const me = user('serve@example.com'), other = user('serve2@example.com'), leader = user('serve3@example.com'), fourth = user('serve4@example.com'), gone = x.del;
  const start = (positionId, o) => seed({ ['skills/s81_' + positionId]: own(positionId, o) }), mineIs = (db, positionId) => db.doc('skills/s81_' + positionId);

  await t('serving less (27): less often, a service dropped, a break, back from it and stopping – at once, by the person, where someone looks first', async () => {
    await start('rsdesk');
    await can(mineIs(me, 'rsdesk').update({ frequency: 'monthly', updatedAt: 'y' }));
    await can(mineIs(me, 'rsdesk').update({ times: ['10:00'], updatedAt: 'y' }));
    await can(mineIs(me, 'rsdesk').update({ pause: { '*': '' }, updatedAt: 'y' })); await can(mineIs(me, 'rsdesk').update({ pause: { '10:00': '2027-03-31' }, updatedAt: 'y' }));
    await can(mineIs(me, 'rsdesk').update({ pause: gone(), updatedAt: 'y' }));                     // back: only what was agreed
    await can(mineIs(fourth, 'rsdesk').update({ frequency: 'quarterly', pause: { '*': '2027-03-31' }, updatedAt: 'y' }));   // the fourth on one sign-in (Firestore's 1000 steps)
    await can(mineIs(me, 'rsdesk').delete());
    await start('rsdesk', { frequency: 'weekly', times: [], at: {} }); await can(mineIs(fourth, 'rsdesk').delete());
    // An older record keeps its own id: what counts is whose it is
    await seed({ 'skills/oldid1': own('rsdesk') }); await can(me.doc('skills/oldid1').update({ frequency: 'monthly' })); await cannot(other.doc('skills/oldid1').update({ frequency: 'quarterly' })); await can(me.doc('skills/oldid1').delete());
  });

  await t('serving less (28): more often, one more service, every service, or a service with its own “how often” is refused where someone looks first – and allowed where anyone may join', async () => {
    const more = [{ frequency: 'weekly' }, { times: ['08:00', '10:00', '17:00'] }, { times: [] }, { times: gone() }, { at: { '10:00': 'quarterly' } }, { times: ['17:00'] }];
    for (const change of more) { await start('rsdesk'); await cannot(mineIs(me, 'rsdesk').update(change)); await start('rscup'); await can(mineIs(me, 'rscup').update(change)); }
    // All six lines are looked at, whatever their order
    const six = { a: 'monthly', b: 'monthly', c: 'monthly', d: 'monthly', e: 'monthly', f: 'monthly' };
    for (const k of Object.keys(six)) { await start('rsdesk', { times: Object.keys(six), at: six }); await cannot(mineIs(me, 'rsdesk').update({ at: Object.assign({}, six, { [k]: 'weekly' }) })); await can(mineIs(me, 'rsdesk').update({ at: Object.assign({}, six, { [k]: 'quarterly' }) })); }
  });

  await t('serving less (27, 28): the list both answer alike – the rule and Serving.eases (tests/fixtures/serving-less.js)', async () => {
    for (const [what, was, now, less] of LESS) {
      const rec = (d) => Object.assign({ personId: 's81', positionId: 'rsdesk' }, d);
      await seed({ 'skills/s81_rsdesk': rec(was) });
      let said = null; try { await mineIs(me, 'rsdesk').set(rec(now)); said = true; } catch (e) { said = e.code === 'permission-denied' ? false : e.code; }
      if (said !== less) console.log('      ' + what + ': ' + said + ', should be ' + less);
      await (said === less ? can(Promise.resolve()) : cannot(Promise.resolve()));
    }
  });

  await t('serving less (B1c): the empty word is no line of its own, a break is at most 7 dates in all, and no service becomes more often without a yes', async () => {
    for (const p of ['rsdesk', 'rscup']) {                                                           // also where anyone may join
      await start(p, { times: ['08:00', '10:00'], at: { '10:00': 'monthly' } });
      await cannot(mineIs(me, p).update({ at: { '10:00': '' } })); await cannot(mineIs(me, p).update({ at: { '08:00': 'weekly', '10:00': '' } }));
      for (const n of [14, 1000]) { await cannot(mineIs(me, p).update({ pause: { '*': '2027-03-31'.repeat(n) } })); await cannot(mineIs(me, p).update({ pause: { '10:00': Array(n).fill('2027-03-31').join(',') } })); }
      await can(mineIs(me, p).update({ pause: Object.fromEntries(['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((id) => [id, '2027-03-31'])) }));
      await can(mineIs(me, p).update({ frequency: '' }));                                             // the shared word may still be empty: every 2 weeks
    }
    const asks = (o) => Object.assign({ personId: 's81', positionId: 'rsdesk', kind: 'change', slot: '10:00', frequency: 'weekly', note: '', status: 'waiting' }, o);
    await cannot(me.doc('serveOffers/sb1').set(asks({ slot: 'any', at: { '10:00': '' } }))); await cannot(me.doc('serveOffers/sb1').set(asks({ pause: { '*': '2027-03-31'.repeat(14) } }))); await can(me.doc('serveOffers/sb1').set(asks({ frequency: '' })));
    // Every week at 10am and once a quarter at 5pm, changed to every week at 5pm only: refused where someone looks first – less, or the same there, is saved
    const both = { frequency: 'weekly', times: ['10:00', '17:00'], at: { '17:00': 'quarterly' } };
    await start('rsdesk', both); await cannot(mineIs(me, 'rsdesk').update({ times: ['17:00'], at: {} })); await cannot(mineIs(me, 'rsdesk').update({ at: gone() })); await cannot(mineIs(me, 'rsdesk').update({ times: gone(), at: gone() }));
    await cannot(mineIs(fourth, 'rsdesk').update({ times: ['17:00'], at: gone() }));
    await can(mineIs(me, 'rsdesk').update({ times: ['17:00'], frequency: 'quarterly', at: { '17:00': 'quarterly' } }));
    await start('rsdesk', both); await can(mineIs(fourth, 'rsdesk').update({ frequency: 'quarterly', at: gone() }));
    await start('rsdesk', both); await can(mineIs(me, 'rsdesk').update({ times: ['10:00'], at: gone() }));
    await start('rscup', both); await can(mineIs(me, 'rscup').update({ times: ['17:00'], at: gone() }));
  });

  await t('serving less (29): never another person’s record, and never who it is for, which position, or “still learning”', async () => {
    for (const p of ['rsdesk', 'rscup']) {
      await start(p, { trainee: true });
      await cannot(mineIs(other, p).update({ frequency: 'quarterly' })); await cannot(mineIs(other, p).delete()); await cannot(other.doc('skills/s81_' + p).set(own(p, { personId: 's82' })));
      await cannot(mineIs(me, p).update({ trainee: false })); await cannot(mineIs(me, p).update({ trainee: gone() })); await cannot(mineIs(me, p).update({ personId: 's82' }));
      await cannot(mineIs(me, p).update({ positionId: p === 'rsdesk' ? 'rscup' : 'rsdesk' })); await cannot(mineIs(me, p).update({ note: 'x' })); await cannot(mineIs(me, p).update({ createdAt: 'z' }));
      await cannot(mineIs(me, p).set(own(p, { frequency: 'quarterly' })));                          // the whole record without the mark
      await can(mineIs(me, p).update({ frequency: 'quarterly', _at: x.at() })); await cannot(mineIs(me, p).update({ frequency: 'quarterly', _at: new Date(0) }));
    }
    await cannot(other.doc('skills/s81_rsnew').set(own('rscup'))); await cannot(me.doc('skills/s82_rscup').set(own('rscup', { personId: 's82' })));   // …nor make one
  });

  await t('serving less (30): a department’s leader changes and removes nobody’s record, in their own department or another', async () => {
    await start('rsdesk'); await start('rscup'); await seed({ 'skills/s81_rdoor': own('rdoor') });
    for (const p of ['rsdesk', 'rscup', 'rdoor']) for (const db of [leader, lead]) { await cannot(mineIs(db, p).update({ frequency: 'quarterly' })); await cannot(mineIs(db, p).update({ pause: { '*': '' } })); await cannot(mineIs(db, p).delete()); }
    await seed({ 'teamPools/rsdept': { people: [], skills: [], away: [], groups: [] }, 'teamPools/rsother': { people: [] } });
    await can(leader.doc('teamPools/rsdept').get()); await cannot(leader.doc('teamPools/rsother').get());
    await can(rosters.doc('skills/s81_rsdesk').update({ frequency: 'weekly', times: [], at: { '10:00': 'weekly' }, pause: { '*': '' }, trainee: true }));   // the church office, as before
    await can(rosters.doc('skills/s81_rsdesk').delete());
  });

  await t('serving less (31): an older app still works – a join with only how often and services, a coordinator saving what they loaded, a stop asked for', async () => {
    await can(other.doc('skills/s82_rscup').set({ personId: 's82', positionId: 'rscup', frequency: 'monthly', times: [], createdAt: 'x', updatedAt: 'x' }));
    await start('rsdesk', { times: ['08:00', '17:00'], at: { '17:00': 'monthly' }, pause: { '*': '2027-03-31' } });
    await can(rosters.doc('skills/s81_rsdesk').set(own('rsdesk', { times: ['08:00', '17:00'], at: { '17:00': 'monthly' }, pause: { '*': '2027-03-31' }, frequency: 'monthly' })));
    const asks = (o) => Object.assign({ personId: 's81', positionId: 'rsdesk', kind: 'change', frequency: 'weekly', times: [], note: '', status: 'waiting', createdAt: 'x', updatedAt: 'x' }, o);
    await can(me.doc('serveOffers/sl1').set(asks({ kind: 'stop', frequency: '' }))); await can(me.doc('serveOffers/sl2').set(asks({ frequency: 'break' }))); await can(me.doc('serveOffers/sl3').set(asks()));
    // Step 11b: a stop leaves its record in the write that deletes the person's own record; in nobody else's name, and a leader doesn't read it
    const stop = (db, id, pid) => { const b = db.batch(); b.delete(db.doc('skills/s81_rsdesk')); b.set(db.doc('serveOffers/' + id), { personId: pid, positionId: 'rsdesk', kind: 'stop', status: 'waiting', createdAt: 'x', updatedAt: 'x' }); return b.commit(); };
    await cannot(stop(other, 'stoppedx', 's81')); await cannot(stop(me, 'stoppedx', 's82')); await can(stop(me, 'stopped1', 's81'));
    await can(rosters.doc('serveOffers/stopped1').get()); await can(me.doc('serveOffers/stopped1').get()); await cannot(leader.doc('serveOffers/stopped1').get()); await cannot(other.doc('serveOffers/stopped1').get());
    await can(rosters.doc('serveOffers/stopped1').delete()); await start('rsdesk');
    // …and as the app sends it (Live.serveStop): the record, its note for other phones and the record of the stop in one write – also from the fourth person on a
    // shared sign-in and from an attendee who serves. The person deletes it on serving there again, the church office after 30 days (the Architect's read, 24 Dec 2026)
    const whole = (db, kid, id, pid) => { const b = db.batch(); b.delete(db.doc('skills/' + kid)); b.set(db.doc('goneStaff/skills~' + kid), { c: 'skills', id: kid, _at: x.at() }); b.set(db.doc('serveOffers/' + id), { personId: pid, positionId: 'rsdesk', kind: 'stop', status: 'waiting', createdAt: 'x', updatedAt: 'x' }); return b.commit(); };
    await cannot(whole(other, 's81_rsdesk', 'stopped2', 's81')); await can(whole(fourth, 's81_rsdesk', 'stopped2', 's81')); await can(fourth.doc('serveOffers/stopped2').delete());
    await seed({ 'skills/p53_rsdesk': { personId: 'p53', positionId: 'rsdesk', frequency: 'monthly', times: [], createdAt: 'x', updatedAt: 'x' } });
    await cannot(whole(visitor, 'p53_rsdesk', 'stopped3', 's81')); await can(whole(visitor, 'p53_rsdesk', 'stopped3', 'p53'));
    await cannot(leader.doc('serveOffers/stopped3').get()); await cannot(leader.doc('serveOffers/stopped3').delete()); await cannot(me.doc('serveOffers/stopped3').delete());
    await can(rosters.doc('serveOffers/stopped3').delete()); await start('rsdesk');
    // Step 13f: the church office takes someone off and notes that it was the office, in one write; nobody can write that about themselves, or about anyone else
    const byOffice = (db, id, pid) => { const b = db.batch(); b.delete(db.doc('skills/s81_rsdesk')); b.set(db.doc('goneStaff/skills~s81_rsdesk'), { c: 'skills', id: 's81_rsdesk', _at: x.at() }); b.set(db.doc('serveOffers/' + id), { personId: pid, positionId: 'rsdesk', kind: 'stop', byOffice: true, status: 'waiting', createdAt: 'x', updatedAt: 'x' }); return b.commit(); };
    await cannot(byOffice(me, 'stopped4', 's81')); await cannot(byOffice(leader, 'stopped4', 's81')); await cannot(byOffice(other, 'stopped4', 's81')); await can(byOffice(rosters, 'stopped4', 's81'));
    await can(rosters.doc('serveOffers/stopped4').get()); await can(me.doc('serveOffers/stopped4').get()); await cannot(leader.doc('serveOffers/stopped4').get()); await cannot(other.doc('serveOffers/stopped4').get());
    await can(rosters.doc('serveOffers/stopped4').delete()); await start('rsdesk');
    // Joining with a whole choice, breaks too; and a leader's yes to one
    await can(me.doc('skills/s81_rscup').set(own('rscup', { times: ['08:00', '17:00'], at: { '17:00': 'weekly' }, pause: { '08:00': '' } })));
    await seed({ 'serveOffers/sl4': asks({ personId: 's82', kind: 'join', teamId: 'rsdept', times: ['08:00', '17:00'], at: { '17:00': 'weekly' } }) });
    await can(sayYes(leader, 'sl4', { personId: 's82', positionId: 'rsdesk', times: ['08:00', '17:00'], at: { '17:00': 'weekly' } }));
  });

  await t('serving less (32): made-up words, too many services, lines or breaks, a date with letters and a long note are refused', async () => {
    const thirteen = Array.from({ length: 13 }, (_, i) => 's' + i), lines = (n) => Object.fromEntries(thirteen.slice(0, n).map((id) => [id, 'monthly']));
    const bad = [{ frequency: 'sometimes' }, { frequency: 7 }, { frequency: 'x'.repeat(500) }, { times: thirteen }, { times: 'all' }, { at: lines(7) }, { at: { '10:00': 'often' } }, { at: ['weekly'] },
      { pause: { '*': 'March' } }, { pause: { '*': 5 } }, { pause: { '*': 20270331 } }, { pause: { '*': '2027' } }, { pause: { '08:00': '', '10:00': '31-03-2027' } }, { pause: Object.fromEntries(thirteen.slice(0, 8).map((id) => [id, ''])) }, { pause: '2027-03-31' }, { times: ['y'.repeat(801)] }, { pause: { ['z'.repeat(801)]: '' } }];
    for (const o of bad) {
      await start('rscup'); await cannot(mineIs(me, 'rscup').update(o));                             // even where anyone may join
      await cannot(me.doc('serveOffers/sm1').set(Object.assign({ personId: 's81', positionId: 'rsdesk', kind: 'change', slot: '10:00', frequency: 'weekly', note: '', status: 'waiting' }, o)));
    }
    await seed({ 'skills/s82_rscup': own('rscup', { personId: 's82' }) }); await can(other.doc('skills/s82_rscup').delete()); for (const o of bad) await cannot(other.doc('skills/s82_rscup').set(own('rscup', Object.assign({ personId: 's82' }, o))));
    await start('rscup'); await can(mineIs(me, 'rscup').update({ times: thirteen.slice(0, 12), at: lines(6), pause: Object.fromEntries(thirteen.slice(0, 7).map((id) => [id, '2027-03-31'])) }));   // the most there may be
    // An older record with a word nobody knows is refused cleanly where someone looks first (the person asks instead), and can be put right where anyone may join
    await start('rsdesk', { frequency: 'sometimes' }); await cannot(mineIs(me, 'rsdesk').update({ frequency: 'quarterly' })); await cannot(mineIs(me, 'rsdesk').update({ pause: { '*': '' } })); await can(mineIs(me, 'rsdesk').delete());
    await start('rscup', { frequency: 'sometimes' }); await can(mineIs(me, 'rscup').update({ frequency: 'quarterly' }));
    // …and so is one with the old word "break": Church & Trellis turns it into a break and every 2 weeks, which is more
    await start('rsdesk', { frequency: 'break' }); await cannot(mineIs(me, 'rsdesk').update({ frequency: 'fortnightly', pause: { '*': '' } }));
  });

  await t('serving less (33): a request about one service – by the person only, read by the office, never by a leader', async () => {
    const ask = (o) => Object.assign({ personId: 's81', positionId: 'rsdesk', kind: 'change', slot: '17:00', frequency: 'weekly', note: 'I moved house', status: 'waiting', createdAt: 'x', updatedAt: 'x' }, o);
    await can(me.doc('serveOffers/sn1').set(ask())); await can(fourth.doc('serveOffers/sn2').set(ask({ slot: 'any' }))); await can(me.doc('serveOffers/sn3').set(ask({ frequency: '' })));   // there too, at whichever suits
    await cannot(other.doc('serveOffers/sn4').set(ask())); await cannot(leader.doc('serveOffers/sn4').set(ask()));
    await cannot(me.doc('serveOffers/sn4').set(ask({ slot: 'x'.repeat(41) }))); await cannot(me.doc('serveOffers/sn4').set(ask({ slot: 5 }))); await cannot(me.doc('serveOffers/sn4').set(ask({ note: 'x'.repeat(301) }))); await can(me.doc('serveOffers/sn4').set(ask({ note: 'x'.repeat(300) })));
    await cannot(me.doc('serveOffers/sn5').set(ask({ teamId: 'rsdept' }))); await cannot(me.doc('serveOffers/sn5').set(ask({ pause: { '*': '' } })));
    await can(rosters.doc('serveOffers/sn1').get()); await can(me.doc('serveOffers/sn1').get()); await cannot(leader.doc('serveOffers/sn1').get()); await cannot(other.doc('serveOffers/sn1').get());
    await cannot(leader.doc('serveOffers/sn1').delete()); await cannot(leader.doc('serveOffers/sn1').update({ status: 'declined', reply: 'No' })); await cannot(me.doc('serveOffers/sn1').update({ frequency: 'monthly' }));
    // A new one takes the old one's place in one write; the office answers with the record and the request in one write
    const b = me.batch(); b.delete(me.doc('serveOffers/sn1')); b.set(me.doc('serveOffers/sn6'), ask({ frequency: 'fortnightly' })); await can(b.commit());
    await start('rsdesk'); const y = rosters.batch(); y.set(rosters.doc('skills/s81_rsdesk'), own('rsdesk', { times: ['08:00', '10:00', '17:00'], at: { '17:00': 'fortnightly' } })); y.delete(rosters.doc('serveOffers/sn6')); await can(y.commit());
    const own2 = me.batch(); own2.set(me.doc('skills/s81_rsdesk'), own('rsdesk', { times: [], at: {} })); own2.delete(me.doc('serveOffers/sn2')); await cannot(own2.commit());   // nobody answers their own
  });

  await t('serving less (34): after stopping where someone looks first, the person can’t put themselves back', async () => {
    await start('rsdesk'); await can(mineIs(me, 'rsdesk').delete());
    await cannot(mineIs(me, 'rsdesk').set(own('rsdesk'))); await cannot(mineIs(me, 'rsdesk').set(own('rsdesk', { frequency: 'emergency', times: ['10:00'] })));
    await start('rscup'); await can(mineIs(me, 'rscup').delete()); await can(mineIs(me, 'rscup').set(own('rscup')));   // where anyone may join they can
  });

  await t('serving less (35): the demo’s records and requests, and what the Elvanto import writes, pass the shape check as they are', async () => {
    const shapes = {}; for (const k of DEMO.skills.concat([{ frequency: 'fortnightly', times: [] }, { frequency: 'fortnightly', times: ['10:00', '17:00'] }, { frequency: '' }, {}])) { const d = {}; for (const f of ['frequency', 'times', 'at', 'pause']) if (k[f] !== undefined) d[f] = k[f]; shapes[JSON.stringify(d)] = d; }
    for (const d of Object.values(shapes)) { await start('rscup'); await can(mineIs(me, 'rscup').set(Object.assign({ personId: 's81', positionId: 'rscup', createdAt: 'x' }, d))); }
    for (const o of DEMO.serveOffers.filter((q) => q.kind !== 'team')) { const d = Object.assign({}, o, { personId: 's81', positionId: 'rsdesk' }); delete d.id; if (d.teamId) d.teamId = 'rsdept'; await can(me.doc('serveOffers/demo' + o.id).set(d)); }
  });

  /* ---------- a department's leader opens a month early; longer rosters (step B1c; the rule opensOwn). s83 leads rsdept, which its leaders roster ---------- */
  const ym = (n) => { const d = new Date(), k = d.getUTCFullYear() * 12 + d.getUTCMonth() + n; return Math.floor(k / 12) + '-' + String(k % 12 + 1).padStart(2, '0'); };   // months from now, on the database's own clock
  const early = (o) => Object.assign({ state: 'draft', teams: { rsdept: 'draft' }, lastTeam: 'rsdept', createdAt: 'x', updatedAt: 'x' }, o), month = (db, n) => db.doc('rosterPeriods/' + ym(n));
  await seed({ 'rosterConfig/main': { draftsOn: true }, 'roles/serve5@example.com': { role: 'member', personId: 's85' }, 'people/s85': person('s85'), 'teams/rsoffice': { name: 'Teas', leaderIds: ['s83', 's85'], rosteredBy: 'office' },
    'roles/serve6@example.com': { role: 'member', personId: 'p55', also: ['p56', 'p57', 's83'] } });
  const officeLed = user('serve5@example.com'), sharedLead = user('serve6@example.com');

  await t('opening early: a department’s leader makes a later month a draft that names only their own department', async () => {
    await can(month(leader, 39).set(early())); await can(month(sharedLead, 40).set(early())); await can(month(leader, 50).set(early()));
    for (const n of [1, 2]) if (!(await month(leader, n).get()).exists) await can(month(leader, n).set(early()));   // next month too (unless a check above has made it already)
    for (const n of [0, -1, -12]) await cannot(month(leader, n).set(early()));                      // this month, or an earlier one: it is out
    for (const o of [{ state: 'ready' }, { state: 'published' }, { state: 'maybe' }, { teams: {} }, { teams: { rsoffice: 'draft' } }, { teams: { rsdept: 'draft', rsoffice: 'draft' } }, { teams: { rsdept: 'ready' } }, { teams: { rsdept: 'x'.repeat(500) } },
      { lastTeam: 'rsoffice', teams: { rsoffice: 'draft' } }, { lastTeam: 'rwel', teams: { rwel: 'draft' } }, { lastTeam: 'nosuch', teams: { nosuch: 'draft' } }, { lastTeam: '' }, { lastTeam: 5 }, { note: 'x' }]) await cannot(month(leader, 41).set(early(o)));
    const bare = early(); delete bare.lastTeam; await cannot(month(leader, 41).set(bare)); const none = early(); delete none.teams; await cannot(month(leader, 41).set(none));
    await cannot(leader.doc('rosterPeriods/soon').set(early()));
  });

  await t('opening early: nobody else – a volunteer, a leader of a department the office rosters, a Pastor with no ticks, Children’s ministry', async () => {
    for (const db of [me, other, vol, officeLed, pastor, kids]) await cannot(month(db, 42).set(early()));
    await cannot(month(officeLed, 42).set(early({ lastTeam: 'rsoffice', teams: { rsoffice: 'draft' } })));
    await can(month(rosters, 42).set({ state: 'draft', teams: {} }));                                // the church office, as before – any month
    await seed({ 'rosterConfig/main': { draftsOn: false } }); await cannot(month(leader, 43).set(early())); await cannot(month(rosters, 43).set({ state: 'draft', teams: {} }));
    await seed({ 'rosterConfig/main': { draftsOn: true } }); await can(month(leader, 43).set(early()));
  });

  await t('opening early: a month that has a record is never overwritten, and only the church office takes it further', async () => {
    for (const state of ['published', 'ready', 'draft']) {
      await seed({ ['rosterPeriods/' + ym(44)]: { state, teams: { rwel: 'ready' }, createdAt: 'before', updatedAt: 'before' } });
      await cannot(month(leader, 44).set(early())); await cannot(month(leader, 44).set(early({ teams: { rwel: 'ready', rsdept: 'draft' } })));
    }
    await seed({ ['rosterPeriods/' + ym(45)]: early() });
    await cannot(month(leader, 45).update({ state: 'published' })); await cannot(month(leader, 45).update({ state: 'ready' })); await cannot(month(leader, 45).delete());
    await can(month(leader, 45).set({ teams: { rsdept: 'ready' }, lastTeam: 'rsdept', updatedAt: 'y' }, { merge: true })); await can(month(rosters, 45).update({ state: 'published', updatedAt: 'z' }));
    await cannot(month(leader, 45).set(early()));                                                     // published: never a draft again by a leader
  });

  await t('opening early: what the leader then rosters is a draft no volunteer sees', async () => {
    await seed({ 'services/rsearly': { date: ym(46) + '-08', time: '10:00', name: 'Morning' } }); const place = (o) => Object.assign({ serviceId: 'rsearly', positionId: 'rsdesk', personId: 's81', status: 'pending', source: 'manual', state: 'draft', periodId: ym(46), teamId: 'rsdept', updatedBy: 's83' }, o);
    await cannot(leader.doc('assignments/early1').set(place())); await cannot(leader.doc('assignments/early1').set(place({ state: 'published' })));   // not before the month is open – and never straight to published
    await can(month(leader, 46).set(early())); await cannot(leader.doc('assignments/early1').set(place({ state: 'published' }))); await can(leader.doc('assignments/early1').set(place()));
    await cannot(me.doc('assignments/early1').get()); await cannot(vol.doc('assignments/early1').get());
  });

  await t('roster lengths: a month, a quarter, six months or a year – anything else is refused', async () => {
    for (const w of ['month', 'quarter', 'half', 'year']) await can(rosters.doc('rosterConfig/main').set({ rosterEvery: w }, { merge: true }));
    for (const w of ['', 'two', 'week', 'Half', 6, null]) await cannot(rosters.doc('rosterConfig/main').set({ rosterEvery: w }, { merge: true }));
    await cannot(leader.doc('rosterConfig/main').set({ rosterEvery: 'year' }, { merge: true })); await cannot(pastor.doc('rosterConfig/main').set({ rosterEvery: 'year' }, { merge: true }));
  });
  }

  /* ---------- Serving together, Keep apart and a private request (step S2; docs/architecture/handover/serving-together-privacy-design.md 8) ---------- */
  {
  await seed({
    'settings/church': Object.assign({}, church, { seniorPastorId: 'g70' }),
    'people/g70': person('g70', 'Staff'), 'roles/grector@example.com': { role: 'pastor', personId: 'g70' },                       // the Rector, without the roster tick
    'people/g71': person('g71', 'Staff'), 'roles/gtick@example.com': { role: 'pastor', personId: 'g71', can: ['rosters'] },      // a Pastor with it
    'people/g1': person('g1'), 'roles/g1@example.com': { role: 'member', personId: 'g1' }, 'people/g2': person('g2'), 'roles/g2@example.com': { role: 'member', personId: 'g2' },
    'people/g3': person('g3', 'Attender'), 'roles/g3@example.com': { role: 'member', personId: 'g3' }, 'people/g4': person('g4'), 'roles/g4@example.com': { role: 'member', personId: 'g4' },
    'people/g5': person('g5'), 'people/g6': person('g6'), 'people/g7': person('g7'), 'roles/gcouple@example.com': { role: 'member', personId: 'g5', also: ['g6'] },
    'roles/gfour@example.com': { role: 'member', personId: 'g5', also: ['g6', 'g3', 'g7'] },                                     // g7 is the fourth on one sign-in
    'people/g8': person('g8'), 'roles/glead@example.com': { role: 'member', personId: 'g8' },
    'teams/gdept': { name: 'Welcome desk', leaderIds: ['g8'], rosteredBy: 'leaders' }, 'teamPools/gdept': { ids: ['g1', 'g2', 'g8'], people: [], skills: [], away: [], groups: [] }
  });
  const rector = user('grector@example.com'), tick = user('gtick@example.com'), one = user('g1@example.com'), two = user('g2@example.com'), three = user('g3@example.com'), out = user('g4@example.com');
  const couple = user('gcouple@example.com'), four = user('gfour@example.com'), leader = user('glead@example.com');
  const office = { admin, rosters, tick }, others = { one, two, out, couple, leader, pastor, kids, rector };
  const APART = { kind: 'apart', name: 'Made-up', memberIds: ['g1', 'g2'], note: 'A made-up note', createdAt: 'x', updatedAt: 'x' };
  const G = (o) => Object.assign({ kind: 'together', name: 'Friends', strength: 'prefer', memberIds: ['g1', 'g2', 'g3'], note: '', byId: 'g1', byName: 'A g1', askedAt: '2026-12-23' }, o);
  const R = (o) => Object.assign({ personId: 'g1', otherId: 'g2', note: 'A made-up reason', createdAt: '2026-12-23 10:00' }, o);
  const inIt = (db, pid) => db.collection('groups').where('memberIds', 'array-contains', pid).get();
  const fresh = (o) => seed({ 'groups/gt': G(o) });

  await t('Keep apart (S2): read by nobody but the church office – not the people in it, a leader, a Pastor without the roster tick, Children’s ministry or the Rector', async () => {
    await seed({ 'apart/ka1': APART });
    for (const k of Object.keys(others)) { await cannot(others[k].doc('apart/ka1').get()); await cannot(others[k].collection('apart').get()); await cannot(others[k].doc('apart/none').get()); }
    for (const db of [one, two]) await cannot(db.collection('apart').where('memberIds', 'array-contains', db === one ? 'g1' : 'g2').get());
    for (const k of Object.keys(office)) { await can(office[k].doc('apart/ka1').get()); await can(office[k].collection('apart').get()); }
  });
  await t('Keep apart (S2): made, changed and deleted by the church office only', async () => {
    for (const k of Object.keys(others)) {
      await cannot(others[k].doc('apart/kb_' + k).set(APART)); await cannot(others[k].doc('apart/ka1').update({ name: 'Ours' }));
      await cannot(others[k].doc('apart/ka1').update({ memberIds: ['g1', 'g4'] })); await cannot(others[k].doc('apart/ka1').delete());
    }
    for (const k of Object.keys(office)) { const d = office[k].doc('apart/kc_' + k); await can(d.set(APART)); await can(d.update({ memberIds: ['g1', 'g3'], updatedAt: 'y' })); await can(d.delete()); }
  });
  await t('Keep apart (S2): nobody can make one in groups any more, nor turn a together group into one – the church office too', async () => {
    await fresh();
    for (const k of Object.keys(office).concat(Object.keys(others))) {
      const db = office[k] || others[k];
      await cannot(db.doc('groups/old_' + k).set(G({ kind: 'apart', strength: 'must', byId: { one: 'g1', two: 'g2', out: 'g4', couple: 'g5', leader: 'g8' }[k] || 'g1', memberIds: ['g1', 'g2', 'g4', 'g5', 'g8'] })));
      await cannot(db.doc('groups/gt').update({ kind: 'apart' })); await cannot(db.doc('groups/gt').update({ kind: '' }));
    }
    await cannot(one.doc('groups/nokind').set({ name: 'No kind', memberIds: ['g1', 'g2'], byId: 'g1', byName: 'A g1' }));
  });
  await t('Keep apart (S2): one still in groups from before – its members can’t change or leave it; the church office moves it in one write, with the note for other devices', async () => {
    await seed({ 'groups/oldka': Object.assign({ strength: 'must' }, APART) });
    await cannot(one.doc('groups/oldka').update({ name: 'Ours' })); await cannot(one.doc('groups/oldka').update({ memberIds: ['g2'] })); await cannot(one.doc('groups/oldka').update({ kind: 'together' })); await cannot(one.doc('groups/oldka').delete());
    const move = (db) => { const b = db.batch(); b.set(db.doc('apart/oldka'), APART); b.delete(db.doc('groups/oldka')); b.set(db.doc('gone/groups~oldka'), { c: 'groups', id: 'oldka', _at: x.at() }); return b.commit(); };
    await cannot(move(one)); await cannot(move(pastor)); await can(move(rosters));
    await cannot(one.doc('apart/oldka').get()); await can(rosters.doc('apart/oldka').get()); await can(rosters.doc('apart/oldka').delete());
  });
  await t('Reading groups is unchanged (S2): “every group I am in”, a Pastor’s and Children’s ministry’s whole list, a leader’s teams – also with a Keep apart group still in the list', async () => {
    await seed({ 'groups/oldkb': Object.assign({ strength: 'must' }, APART), 'groups/gt': G() });
    await can(inIt(one, 'g1')); await can(inIt(two, 'g2')); await can(inIt(couple, 'g5')); await can(inIt(four, 'g7')); await cannot(inIt(one, 'g2')); await cannot(one.collection('groups').get());
    for (const db of [admin, rosters, pastor, kids, tick, rector]) await can(db.collection('groups').get());
    await can(leader.collection('groups').where('kind', '==', 'lineup').where('teamId', '==', 'gdept').get()); await cannot(leader.collection('groups').get());
    await can(one.doc('groups/gt').get()); await cannot(out.doc('groups/gt').get());
    await can(admin.doc('groups/oldkb').delete());
  });

  await t('a private request (S2): a member sends one for themselves, with or without a reason, and nothing more in it', async () => {
    await can(one.doc('apart/rq1').set(R())); await can(one.doc('apart/rq2').set(R({ note: '' }))); const bare = R(); delete bare.note; await can(one.doc('apart/rq3').set(bare));
    await can(four.doc('apart/rq4').set(R({ personId: 'g7' }))); await can(three.doc('apart/rq5').set(R({ personId: 'g3', note: 'x'.repeat(300) })));   // the fourth on one sign-in; an attendee, the longest reason
    const no = (o) => cannot(one.doc('apart/rqx').set(R(o)));
    await no({ personId: 'g2', otherId: 'g1' }); await no({ personId: 'g4' }); await no({ personId: '' }); await no({ status: 'waiting' }); await no({ memberIds: ['g1', 'g2'] }); await no({ kind: 'apart' });
    await no({ note: 'x'.repeat(301) }); await no({ note: 7 }); await no({ otherId: '' }); await no({ otherId: ['g2'] }); await no({ otherId: 'x'.repeat(41) }); await no({ createdAt: 'x'.repeat(41) });
    const none = R(); delete none.otherId; await cannot(one.doc('apart/rqx').set(none)); const nobody = R(); delete nobody.personId; await cannot(one.doc('apart/rqx').set(nobody));
    await cannot(user('stranger@example.com').doc('apart/rqx').set(R()));
  });
  await t('a private request (S2): the sender can’t read, list, change, delete or send it again; nor can the person named or anyone else', async () => {
    await cannot(one.doc('apart/rq1').get()); await cannot(one.collection('apart').where('personId', '==', 'g1').get()); await cannot(one.doc('apart/rq1').update({ note: 'More' })); await cannot(one.doc('apart/rq1').delete());
    await cannot(one.doc('apart/rq1').set(R())); await cannot(one.doc('apart/rq1').set(R({ note: 'Again' })));             // an id that exists: refused
    await cannot(two.doc('apart/rq1').get()); await cannot(two.collection('apart').where('otherId', '==', 'g2').get()); await cannot(two.doc('apart/rq1').delete());
    for (const db of [leader, pastor, kids, rector]) { await cannot(db.doc('apart/rq1').get()); await cannot(db.collection('apart').where('otherId', '==', 'g2').get()); }
  });
  await t('a private request (S2): the church office reads and answers it – the Keep apart group made and the request deleted in one write, or only deleted', async () => {
    await can(rosters.doc('apart/rq1').get()); await can(tick.doc('apart/rq2').get()); await can(admin.collection('apart').get());
    const b = rosters.batch(); b.set(rosters.doc('apart/kd'), Object.assign({}, APART, { name: '', note: '' })); b.delete(rosters.doc('apart/rq1')); await can(b.commit());
    await can(tick.doc('apart/rq2').delete()); await can(admin.doc('apart/rq3').delete()); await cannot(one.doc('apart/kd').get());
  });

  await t('serve with (S2): a member asks for a group they are in, as its asker, with at most 12 people', async () => {
    const many = (n) => ['g1'].concat(Array.from({ length: n - 1 }, (_, i) => 'x' + i));
    await can(one.doc('groups/ga1').set(G())); await can(one.doc('groups/ga2').set(G({ memberIds: many(12) }))); await can(four.doc('groups/ga3').set(G({ byId: 'g7', memberIds: ['g7', 'g1'] })));
    const no = (o) => cannot(one.doc('groups/gax').set(G(o)));
    await no({ byId: 'g2' }); await no({ byId: '' }); await no({ memberIds: ['g2', 'g3'] }); await no({ memberIds: many(13) }); await no({ byName: 'x'.repeat(81) }); await no({ memberIds: 'g1' });
    const none = G(); delete none.byId; await cannot(one.doc('groups/gax').set(none));
    await can(rosters.doc('groups/ga4').set(G({ byId: 'p05', memberIds: ['g2', 'g3'] }))); await can(admin.doc('groups/ga4').update({ name: 'Family' })); await can(tick.doc('groups/ga4').delete());   // the church office: any group
  });
  await t('serve with (S2): the asker changes and deletes their group, and stays its asker', async () => {
    await fresh();
    await can(one.doc('groups/gt').update({ memberIds: ['g1', 'g2', 'g4'], updatedAt: 'y' })); await can(one.doc('groups/gt').update({ strength: 'must', name: 'Us', note: 'Made-up', updatedAt: 'y' }));
    await cannot(one.doc('groups/gt').update({ byId: 'g2' })); await cannot(one.doc('groups/gt').update({ byId: x.del() })); await cannot(one.doc('groups/gt').update({ memberIds: ['g1'].concat(Array.from({ length: 12 }, (_, i) => 'x' + i)) }));
    await cannot(one.doc('groups/gt').update({ memberIds: ['g2', 'g4'], name: 'Theirs' }));                             // out of it, and still changing it
    await can(one.doc('groups/gt').delete());
  });
  await t('serve with (S2): someone else in the group changes nothing', async () => {
    await fresh(); const no = (o) => cannot(two.doc('groups/gt').update(o));
    await no({ name: 'Ours' }); await no({ strength: 'must' }); await no({ note: 'x' }); await no({ memberIds: ['g1', 'g2', 'g3', 'g4'] }); await no({ memberIds: ['g1', 'g2'] }); await no({ memberIds: ['g1'] });
    await no({ byId: 'g2' }); await no({ byId: 'g2', byName: 'A g2' }); await no({ memberIds: ['g1', 'g4'] }); await no({ memberIds: ['g1', 'g3'], name: 'Without me' });
    await no({ memberIds: ['g1', 'g1'] });                                                                               // the same length as leaving, but two people are out
    await cannot(two.doc('groups/gt').delete());                                                                         // a group of three, and they did not ask
  });
  await t('serve with (S2): anyone in a group takes themselves out, whoever made it – and only themselves', async () => {
    await fresh(); await can(two.doc('groups/gt').update({ memberIds: ['g1', 'g3'], updatedAt: 'y', _at: x.at() })); await can(three.doc('groups/gt').update({ memberIds: ['g1'], updatedAt: 'y', _at: x.at() }));
    await fresh({ memberIds: ['g5', 'g6', 'g1'] }); await can(couple.doc('groups/gt').update({ memberIds: ['g5', 'g1'], updatedAt: 'y' }));   // the second person on a shared sign-in; the first stays
    await fresh({ memberIds: ['g5', 'g6', 'g1'] }); await cannot(couple.doc('groups/gt').update({ memberIds: ['g1'], updatedAt: 'y' }));      // both at once
    await fresh({ memberIds: ['g1', 'g2', 'g7'] }); await can(four.doc('groups/gt').update({ memberIds: ['g1', 'g2'], updatedAt: 'y' }));
    await fresh({ byId: 'p05', memberIds: ['g1', 'g2', 'g3'] }); await can(two.doc('groups/gt').update({ memberIds: ['g1', 'g3'], updatedAt: 'y' }));   // one the church office made
    const old = G(); delete old.byId; delete old.byName; delete old.askedAt;                                             // from before who asked was kept
    await seed({ 'groups/gt': old }); await cannot(two.doc('groups/gt').update({ name: 'Ours' })); await can(two.doc('groups/gt').update({ memberIds: ['g1', 'g3'], updatedAt: 'y' }));
    await fresh(); await can(one.doc('groups/gt').update({ memberIds: ['g2', 'g3'], updatedAt: 'y' }));                  // the asker too
    await fresh(); await cannot(out.doc('groups/gt').update({ memberIds: ['g1', 'g2'], updatedAt: 'y' })); await cannot(out.doc('groups/gt').delete());
  });
  await t('serve with (S2): a member of a group of two leaves it by deleting it, with the note for other devices', async () => {
    const drop = (db) => { const b = db.batch(); b.delete(db.doc('groups/gt')); b.set(db.doc('gone/groups~gt'), { c: 'groups', id: 'gt', _at: x.at() }); return b.commit(); };
    await fresh({ memberIds: ['g1', 'g2'] }); await cannot(drop(out)); await can(drop(two));
    await fresh({ memberIds: ['g1', 'g2'] }); await can(two.doc('groups/gt').delete());
    const old = G({ memberIds: ['g1', 'g2'] }); delete old.byId; await seed({ 'groups/gt': old }); await can(one.doc('groups/gt').delete());
  });
  await seed({ 'settings/church': church });
  }

  // Who is told why someone can't serve (step pastor-reason-rules; Andy, 28 Dec 2026): settings/church.rosterExtra, the people chosen, and
  // rosterTeam, which the rules read. Only an Administrator adds a Pastor. One check for each request that must be refused, so each shows by itself.
  {
    const P = (last, appRole) => Object.assign(person(last), appRole === undefined ? {} : { appRole });
    const ticks = { role: 'pastor', can: ['settings'] };
    await seed({
      'people/hme': P('hme', 'pastor'), 'roles/hme@example.com': Object.assign({ personId: 'hme' }, ticks),                 // a Pastor with the "settings" tick
      'people/hpas': P('hpas', 'pastor'),                                                                                  // another Pastor
      'people/hsec': P('hsec', 'member'), 'people/hhelp': P('hhelp', 'none'), 'people/hold': P('hold'),                     // the church secretary; no sign-in; a record with no role at all
      'people/hadm': P('hadm', 'admin'), 'people/hcoA': P('hcoA', 'rosters'), 'people/hcoB': P('hcoB', 'rosters'), 'people/hcoC': P('hcoC', 'rosters'), 'people/hkid': P('hkid', 'kids'),
      'people/hwife': P('hwife', 'member'),                                                                                // shares the Pastor's email address
      'roles/hpair@example.com': Object.assign({ personId: 'hme', also: ['hwife'], roles: ['pastor', 'member'] }, ticks),
      'roles/hpair2@example.com': Object.assign({ personId: 'hwife', also: ['hme'], roles: ['member', 'pastor'] }, ticks)
    });
    const me = user('hme@example.com'), pair = user('hpair@example.com'), pair2 = user('hpair2@example.com'), TEAM = ['p01', 'p05'];
    // was: the two lists before (undefined: not there); set: what is sent
    const from = (extra, team) => { const c = Object.assign({}, church); delete c.rosterExtra; delete c.rosterTeam; if (extra) c.rosterExtra = extra; if (team) c.rosterTeam = team; return seed({ 'settings/church': c }); };
    const send = async (db, set, extra, team) => { await from(extra, team); return db.doc('settings/church').update(set); };
    const both = (ids, team) => ({ rosterExtra: ids, rosterTeam: (team || TEAM).concat(ids) });
    const refused = [
      ['themselves, to the list', me, { rosterExtra: ['hme'] }],
      ['themselves, to the team alone', me, { rosterTeam: TEAM.concat('hme') }],
      ['themselves, to both', me, both(['hme'])],
      ['another Pastor, to the list', me, { rosterExtra: ['hpas'] }],
      ['another Pastor, to the team alone', me, { rosterTeam: TEAM.concat('hpas') }],
      ['another Pastor, to both', me, both(['hpas'])],
      ['two at once, the second a Pastor', me, both(['hsec', 'hpas'])],
      ['two at once, the first a Pastor', me, both(['hpas', 'hsec'])],
      ['two at once, neither a Pastor (one at a time)', me, both(['hsec', 'hhelp'])],
      ['the church secretary to the list, and with it a Pastor to the team', me, { rosterExtra: ['hsec'], rosterTeam: TEAM.concat('hsec', 'hpas') }],
      ['the church secretary to the list, and with it themselves to the team', me, { rosterExtra: ['hsec'], rosterTeam: TEAM.concat('hsec', 'hme') }],
      ['a Coordinator to the team, and with them a Pastor', me, { rosterTeam: TEAM.concat('hcoA', 'hpas') }],
      ['someone who is not a Pastor, to the team alone (nobody would see them on the list)', me, { rosterTeam: TEAM.concat('hsec') }],
      ['Children’s ministry to the team alone', me, { rosterTeam: TEAM.concat('hkid') }],
      ['someone with no record, to both', me, both(['hnobody'])],
      ['someone with no record, to the team alone', me, { rosterTeam: TEAM.concat('hnobody') }],
      ['a Pastor in the place of someone taken off', me, { rosterExtra: ['hpas'], rosterTeam: TEAM.concat('hpas') }, ['hsec'], TEAM.concat('hsec')],
      ['a Pastor when neither list is there yet', me, { rosterExtra: ['hpas'], rosterTeam: ['hpas'] }, null, null],
      ['a Pastor who is in the team but not on the list', me, { rosterExtra: ['hpas'] }, [], TEAM.concat('hpas')],
      ['a Pastor, with another setting', me, Object.assign({ churchName: 'Test' }, both(['hpas']))],
      ['a list that is no list', me, { rosterTeam: { hme: true } }],
      ['themselves, on a shared sign-in', pair, both(['hme'])],
      ['the other person on their shared sign-in', pair, both(['hwife'])],
      ['themselves, second on a shared sign-in', pair2, both(['hme'])],
      ['the first person on that sign-in', pair2, { rosterTeam: TEAM.concat('hwife') }]
    ];
    for (const [what, db, set, extra, team] of refused) await t('told why (1): a Pastor with the settings tick can’t add ' + what, async () => { await cannot(send(db, set, extra === undefined ? [] : extra, team === undefined ? TEAM : team)); });
    for (const role of ['member', 'rosters', 'admin']) await t('told why (1): …nor themselves after changing their own record to “' + role + '”', async () => {
      await can(me.doc('people/hme').update({ appRole: role }));                                                            // a Pastor may write any box of a record
      await cannot(send(me, both(['hme']), [], TEAM)); await cannot(send(me, { rosterTeam: TEAM.concat('hme') }, [], TEAM)); await cannot(send(me, { rosterExtra: ['hme'] }, [], TEAM));
      await seed({ 'people/hme': P('hme', 'pastor') });
    });
    await t('told why (2): a Pastor with the settings tick adds one person who is not a Pastor', async () => {
      await can(send(me, both(['hsec']), [], TEAM)); await can(send(me, both(['hhelp']), [], TEAM)); await can(send(me, both(['hold']), [], TEAM));
      await can(send(me, { rosterExtra: ['hsec'], rosterTeam: ['hsec'] }, null, null));                                     // neither list there yet
      await can(send(me, both(['hpas', 'hsec']), ['hpas'], TEAM.concat('hpas')));                                           // a Pastor already there, whom an Administrator added
      await can(send(pair, both(['hsec']), [], TEAM)); await can(send(pair2, both(['hsec']), [], TEAM));
    });
    await t('told why (2): …also when their phone knows an Administrator or Roster coordinator the saved team lacks, two at most', async () => {
      await can(send(me, both(['hsec'], TEAM.concat('hcoA')), [], TEAM)); await can(send(me, both(['hsec'], TEAM.concat('hadm', 'hcoA')), [], TEAM));
      await can(send(me, { rosterExtra: [], rosterTeam: TEAM.concat('hcoA') }, ['hsec'], TEAM.concat('hsec')));             // while taking someone off
      await can(send(me, both(['hpas', 'hsec']), ['hpas'], TEAM));                                                          // a Pastor on the list, not in the saved team yet
      await cannot(send(me, both(['hsec'], TEAM.concat('hcoA', 'hcoB', 'hcoC')), [], TEAM));                                // three: until an Administrator's app has saved the team
    });
    await t('told why (3): a Pastor with the settings tick takes anyone off, a Pastor too', async () => {
      await can(send(me, both(['hsec']), ['hpas', 'hsec'], TEAM.concat('hpas', 'hsec'))); await can(send(me, both([]), ['hpas'], TEAM.concat('hpas')));
      await can(send(me, both([]), ['hme', 'hsec'], TEAM.concat('hme', 'hsec'))); await can(send(me, { rosterExtra: x.del(), rosterTeam: x.del() }, ['hpas'], TEAM.concat('hpas')));
    });
    await t('told why (4): every other setting saves as before, whoever is on the lists, and with no lists at all', async () => {
      await can(send(me, { churchName: 'Renamed' }, ['hpas', 'hme'], TEAM.concat('hpas', 'hme'))); await can(send(me, { churchName: 'Renamed' }, ['hnobody'], TEAM));
      await can(send(me, { churchName: 'Renamed' }, null, null)); await can(send(pair, { churchName: 'Renamed' }, ['hme'], TEAM.concat('hme')));
    });
    await t('told why (5): an Administrator adds a Pastor, two at once, and in either list; a Pastor without the tick changes nothing, as before', async () => {
      await can(send(admin, both(['hpas']), [], TEAM)); await can(send(admin, both(['hpas', 'hme', 'p02']), [], TEAM)); await can(send(admin, { rosterTeam: TEAM.concat('hpas') }, [], TEAM));
      await cannot(send(pastor, both(['hsec']), [], TEAM)); await cannot(send(pastor, both(['p02']), [], TEAM)); await cannot(send(pastor, both([]), ['hsec'], TEAM));
      await cannot(send(rosters, both(['hsec']), [], TEAM)); await cannot(send(kids, both(['hsec']), [], TEAM));
    });
    await seed({ 'settings/church': church });
  }

  // Who could step in (step cover-lists, Dec 2026): the list has a record of its own, standIns/{the scheduled position's id}, which the church office's
  // app writes and only the person who has that position opens. A position told before it may still carry its list (cover): then that one counts.
  {
    const H = 3600000, soon = () => Date.now() + 20 * H, names = (ids) => ids.map(i => 'A ' + i), listOf = (...ids) => ({ ids, names: names(ids), date: '2027-01-17', updatedAt: 'x' });
    const has = (o) => Object.assign({ serviceId: 'sisv', positionId: 'siall', personId: 'si1', status: 'declined', declinedAt: 'x', source: 'manual', state: 'published', periodId: '2027-01', teamId: 'siteam' }, o);
    const chained = (o) => has(Object.assign({ positionId: 'sinext', teamId: 'sichain' }, o));
    const one = (o) => Object.assign({ fromId: 'si1', fromName: 'A si1', toId: 'si2', toName: 'A si2', toIds: [], nos: [], serviceId: 'sisv', positionId: 'siall', status: 'asked', createdAt: 'x', updatedAt: 'x' }, o);
    const every = (o) => one(Object.assign({ toId: '', toName: '', toIds: ['si2', 'si9'] }, o));
    const chain = (o) => Object.assign({ mode: 'next', fromId: 'si1', fromName: 'A si1', toId: 'si2', toName: 'A si2', toIds: [], nos: [], chain: ['si2', 'si9', 'si8'], asked: ['si2'], before: [], untilMs: soon(), teamId: 'sichain',
      serviceId: 'sisv', positionId: 'sinext', status: 'asked', createdAt: 'x', updatedAt: 'x' }, o);
    const folk = {}; for (let i = 1; i <= 9; i++) folk['people/si' + i] = person('si' + i);
    const who = (id, more) => Object.assign({ role: 'member', personId: id }, more), clear = (id) => can(rosters.doc('serveSwaps/' + id).delete());
    await seed(Object.assign(folk, {
      'people/sipas': person('sipas', 'Staff'), 'roles/sivol@example.com': who('si1'), 'roles/simate@example.com': who('si2'), 'roles/silead@example.com': who('si3'), 'roles/sinew@example.com': who('si8'),
      'roles/sifour@example.com': who('si5', { also: ['si6', 'si7', 'si4'] }), 'roles/sipas@example.com': who('sipas', { role: 'pastor' }), 'roles/sibot@example.com': { role: 'robot', uid: 'uid-sibot@example.com' },
      'teams/siteam': { name: 'Whole team', leaderIds: ['si3'], onDecline: 'team' }, 'teams/sichain': { name: 'Chain team', leaderIds: ['si3'], onDecline: 'next' },
      'positions/siall': { teamId: 'siteam', name: 'Sound' }, 'positions/sinext': { teamId: 'sichain', name: 'Door' },
      'services/sisv': { date: '2027-01-17', time: '09:00', name: 'Morning' }, 'services/sisv2': { date: '2027-01-24', time: '09:00', name: 'Morning' },
      'assignments/si_a': has(), 'standIns/si_a': listOf('si2', 'si9'), 'assignments/si_4': has({ personId: 'si4' }), 'standIns/si_4': listOf('si2'), 'assignments/si_none': has()
    }));
    const vol1 = user('sivol@example.com'), mate1 = user('simate@example.com'), lead1 = user('silead@example.com'), four1 = user('sifour@example.com'), new1 = user('sinew@example.com'), pas1 = user('sipas@example.com'),
      bot1 = user('sibot@example.com'), nobody = user('sinobody@example.com');

    await t('who could step in: only the person who has the position opens its list, one at a time; only the church office asks for a list of them, or writes', async () => {
      await can(vol1.doc('standIns/si_a').get()); await can(four1.doc('standIns/si_4').get());              // …also the fourth person on one sign-in
      await can(vol1.doc('standIns/si_none').get());                                                          // …also when nothing has been noted for it
      for (const db of [mate1, lead1, four1, new1, pas1, bot1, nobody]) await cannot(db.doc('standIns/si_a').get());   // on the list, the leader, someone else's, a Pastor without the tick, the robot, no access
      await cannot(vol1.doc('standIns/si_4').get()); await cannot(vol1.doc('standIns/si_gone').get());      // someone else's; a position that isn't there
      for (const db of [vol1, mate1, lead1, pas1, bot1, nobody]) {
        await cannot(db.collection('standIns').get()); await cannot(db.collection('standIns').where('ids', 'array-contains', 'si2').get());
        await cannot(db.doc('standIns/si_a').set(listOf('si9'))); await cannot(db.doc('standIns/si_none').set(listOf('si9'))); await cannot(db.doc('standIns/si_a').delete());
      }
      for (const db of [rosters, admin]) {
        await can(db.doc('standIns/si_a').get()); await can(db.collection('standIns').where('ids', 'array-contains', 'si2').get()); await can(db.collection('standIns').where('date', '<', '2027-01-01').limit(200).get());
        await can(db.doc('standIns/si_new').set(listOf('si9'))); await can(db.doc('standIns/si_new').update({ ids: [], names: [] })); await can(db.doc('standIns/si_new').delete());
      }
    });

    await t('who could step in: once someone else has the position, they open its list, and ask from it; who had it before can’t', async () => {
      await seed({ 'assignments/si_h': has({ personId: 'si8', status: 'accepted' }), 'standIns/si_h': listOf('si2', 'si9') });
      await can(new1.doc('standIns/si_h').get()); await cannot(vol1.doc('standIns/si_h').get());
      await cannot(vol1.doc('serveSwaps/si_h').set(every())); await can(new1.doc('serveSwaps/si_h').set(every({ fromId: 'si8', fromName: 'A si8' })));
    });

    await t('who could step in: one person or everyone is asked from the record; nobody who isn’t on it, and nobody where there is none', async () => {
      await cannot(vol1.doc('serveSwaps/si_a').set(one({ toId: 'si8' }))); await cannot(vol1.doc('serveSwaps/si_a').set(every({ toIds: ['si2', 'si8'] })));
      await cannot(mate1.doc('serveSwaps/si_a').set(every({ fromId: 'si2', toIds: ['si9'] })));
      await can(vol1.doc('serveSwaps/si_a').set(one())); await clear('si_a'); await can(vol1.doc('serveSwaps/si_a').set(every()));
      await cannot(vol1.doc('serveSwaps/si_none').set(one())); await cannot(vol1.doc('serveSwaps/si_none').set(every()));
      // Again, over their own request that was declined
      await seed({ 'serveSwaps/si_a': one({ status: 'declined' }) }); await cannot(vol1.doc('serveSwaps/si_a').set(every({ toIds: ['si8'] }))); await can(vol1.doc('serveSwaps/si_a').set(every()));
    });

    await t('who could step in: a list the position still carries decides, whatever the record says; an empty one leaves it to the record', async () => {
      await seed({ 'assignments/si_b': has({ cover: ['si2'], coverNames: ['A si2'] }), 'standIns/si_b': listOf('si9'), 'assignments/si_e': has({ cover: [], coverNames: [] }), 'standIns/si_e': listOf('si2'),
        'assignments/si_o': has({ cover: ['si2', 'si9'] }) });
      await cannot(vol1.doc('serveSwaps/si_b').set(one({ toId: 'si9' }))); await can(vol1.doc('serveSwaps/si_b').set(one()));
      await cannot(vol1.doc('serveSwaps/si_e').set(one({ toId: 'si9' }))); await can(vol1.doc('serveSwaps/si_e').set(one()));
      await can(vol1.doc('serveSwaps/si_o').set(every()));                                                    // no record at all: as it always was
    });

    await t('who could step in: “Ask the next free person” starts from the record, with the names beside the chain', async () => {
      await seed({ 'assignments/si_n': chained(), 'standIns/si_n': listOf('si2', 'si9', 'si8', 'si6'), 'assignments/si_n0': chained(), 'assignments/si_nb': chained({ cover: ['si2', 'si9'] }), 'standIns/si_nb': listOf('si8'),
        'assignments/si_no': chained(), 'standIns/si_no': listOf('si2', 'si9', 'si8'), 'serveSwaps/si_no': one({ positionId: 'sinext' }) });
      await cannot(vol1.doc('serveSwaps/si_n').set(chain({ chain: ['si2', 'si3'] }))); await cannot(vol1.doc('serveSwaps/si_n0').set(chain()));
      await can(vol1.doc('serveSwaps/si_n').set(chain())); await clear('si_n'); await can(vol1.doc('serveSwaps/si_n').set(chain({ names: names(['si2', 'si9', 'si8']) })));
      await cannot(vol1.doc('serveSwaps/si_nb').set(chain({ chain: ['si8'], toId: 'si8', asked: ['si8'] }))); await can(vol1.doc('serveSwaps/si_nb').set(chain({ chain: ['si2', 'si9'] })));   // the position's own list decides
      await cannot(vol1.doc('serveSwaps/si_n').update({ names: names(['si2']) }));                            // nothing on a chain that is asking is changed
      // Over their own ordinary request that still waits: never the same people again
      await can(vol1.doc('serveSwaps/si_no').set(chain({ before: ['si1', 'si2'], chain: ['si9', 'si8'], names: names(['si9', 'si8']), toId: 'si9', toName: 'A si9', asked: ['si9'] })));
      // A no asks the next one, and the names stay as they were
      await can(mate1.doc('serveSwaps/si_n').update({ toId: 'si9', toName: 'A si9', asked: ['si2', 'si9'], untilMs: soon() }));
    });

    await t('who could step in: with no list anywhere, every request that is there already goes on as before', async () => {
      await seed({ 'assignments/si_c': chained(), 'serveSwaps/si_c': chain({ chain: ['si2', 'si9'] }), 'assignments/si_w': has(), 'serveSwaps/si_w': every(), 'assignments/si_s': chained(), 'serveSwaps/si_s': chain(),
        'assignments/si_x': has({ status: 'accepted' }), 'assignments/si_y': has({ personId: 'si2', status: 'accepted', serviceId: 'sisv2' }) });
      await can(mate1.doc('serveSwaps/si_c').update({ toId: 'si9', toName: 'A si9', asked: ['si2', 'si9'], untilMs: soon() }));   // a no that moves the chain on
      await can(mate1.doc('assignments/si_w').update({ personId: 'si2', status: 'accepted', updatedAt: 'y' }));                    // a yes to a request to everyone: the position…
      await can(mate1.doc('serveSwaps/si_w').update({ status: 'taken', toId: 'si2', toName: 'A si2' }));                           // …then the request
      await can(vol1.doc('assignments/si_s').update({ status: 'accepted', updatedAt: 'y' })); await can(vol1.doc('serveSwaps/si_s').update({ status: 'stopped' }));   // “I can come after all”
      await can(vol1.doc('serveSwaps/si_x').set(every({ toIds: ['si2'], swap: 'si_y', untilMs: soon() })));   // a request to swap dates
      await can(rosters.doc('serveSwaps/si_none').set(one()));                                                // the church office's own request
    });
  }

  /* ---------- the published roster on small pages (rosterPages; docs/ARCHITECTURE.md "The roster on small pages") ---------- */
  {
    const page = (db, id) => db.doc('rosterPages/' + (id || '2028-01')), line = (n) => 'rgsv|rgpos|' + n, T = x.time;
    const place = (o) => Object.assign({ serviceId: 'rgsv', positionId: 'rgpos', personId: 'rg1', status: 'accepted', state: 'published', source: 'manual', periodId: '2028-01', teamId: 'rgdept', createdAt: 'x', updatedAt: 'x' }, o);
    const three = () => ({ v: 1, t: { rga: line('rg1'), rgb: line('rg2'), rgc: line('rg3') }, _at: T(1000) });
    const set = (cfg) => seed({ 'settings/church': Object.assign({}, church, cfg) });
    await seed({
      'people/rg1': person('rg1'), 'people/rg2': person('rg2', 'Attender'), 'people/rg5': person('rg5'), 'people/rg6': person('rg6'), 'people/rg7': person('rg7', 'Attender'), 'people/rg8': person('rg8', 'Attender'), 'people/rg9': person('rg9', 'Attender'), 'people/rg10': person('rg10', 'Attender'),
      'roles/rg1@example.com': { role: 'member', personId: 'rg1' }, 'roles/rg2@example.com': { role: 'member', personId: 'rg2' }, 'roles/rglead@example.com': { role: 'member', personId: 'rg5' },
      'roles/rgfour@example.com': { role: 'member', personId: 'rg7', also: ['rg8', 'rg9', 'rg2'] }, 'roles/rgpastor@example.com': { role: 'pastor', personId: 'rg6', can: ['rosters'] },
      'roles/rgfourth@example.com': { role: 'member', personId: 'rg7', also: ['rg8', 'rg9', 'rg1'] }, 'roles/rgfourlead@example.com': { role: 'member', personId: 'rg7', also: ['rg8', 'rg9', 'rg10'] },
      'teams/rgdept': { name: 'Welcome', leaderIds: ['rg5'], rosteredBy: 'leaders' }, 'positions/rgpos': { teamId: 'rgdept', name: 'Door' }, 'services/rgsv': { date: '2028-01-09', time: '10:00', name: 'Morning' },
      'rosterConfig/main': { draftsOn: true, allowLeaderPostPublishEdits: true }, 'rosterConfig/leaders': { by: { rgdept: 'rg5', rgdept2: 'rg10' }, lastTeam: 'rgdept' }, 'rosterPeriods/2028-01': { state: 'published', teams: {} },
      'assignments/rga': place(), 'assignments/rgb': place({ personId: 'rg2' }), 'assignments/rgc': place({ personId: 'rg3' }),
      'rosterPages/2028-01': three(), 'rosterPages/now': { v: 1, mark: T(1000), months: ['2028-01'], full: T(1000), _at: T(1000) }
    });
    const member = user('rg1@example.com'), att = user('rg2@example.com'), leader = user('rglead@example.com'), four = user('rgfour@example.com'), tick = user('rgpastor@example.com'), nobody = user('rgnobody@example.com');
    const id = x.docId, asked = (db) => (id ? db.collection('rosterPages').where(id, '>=', '2028-01').get() : db.collection('rosterPages').get());
    const del = (...k) => k.reduce((l, y) => l.concat([new x.FieldPath('t', y), x.del()]), []);   // take these lines out, as the app writes it

    await t('roster pages: read by exactly whoever may read everyone’s published places', async () => {
      const who = [['a Church Partner', member], ['an attendee', att], ['four attendees on one sign-in', four], ['a department leader', leader], ['the staff', admin], ['', pastor], ['', rosters], ['', kids], ['someone with no access', nobody],
        ['four on one sign-in, only the last a Church Partner', user('rgfourth@example.com')], ['four attendees on one sign-in, the last a department leader', user('rgfourlead@example.com')]];   // the most look-ups, once attendees see no names: each of the four is looked up
      const same = async (yes) => { for (let i = 0; i < who.length; i++) { const db = who[i][1], w = yes(i) ? can : cannot; await w(asked(db)); await w(page(db, 'now').get()); await w(published(db).get()); } };
      await same((i) => i !== 8);
      await set({ attendeeCan: ['write'] }); await same((i) => i === 0 || (i >= 3 && i !== 8));      // attendees see no names
      await set({ attendeeCan: ['directory'] }); await same((i) => i !== 8);
      await set({ crewView: false }); await same((i) => (i >= 3 && i < 8) || i === 10);                          // "Volunteers see who else is serving" off: the leaders and the staff
      await set({});
      await can(member.collection('assignments').where('state', '==', 'published').where('_at', '>', T(1000)).get());   // what changed since: the same places as before
      await cannot(member.collection('assignments').where('_at', '>', T(1000)).get());                // never without asking for published ones
    });

    await t('roster pages: written by the church office only, and never deleted', async () => {
      const good = { v: 1, t: { rgz: line('rg1') }, _at: x.at() };
      for (const db of [member, att, four, leader, pastor, kids, nobody]) { await cannot(page(db, '2028-02').set(good)); await cannot(page(db, 'now').update({ off: true, _at: x.at() })); await cannot(page(db).update({ v: 2, _at: x.at() })); }
      await can(page(rosters, '2028-02').set(good)); await can(page(admin, '2028-03').set(good)); await can(page(tick, '2028-04').set(good));   // a Pastor with the roster tick
      await can(page(rosters).update(new x.FieldPath('t', 'rgz'), line('rg1'), new x.FieldPath('t', 'rgc'), x.del(), '_at', x.at())); await seed({ 'rosterPages/2028-01': three() });
      await can(page(rosters, 'now').update({ mark: T(2000), months: ['2028-01', '2028-02'], off: true, full: x.at(), _at: x.at() }));
      for (const db of [admin, rosters, member, leader]) { await cannot(page(db).delete()); await cannot(page(db, 'now').delete()); }
      for (const bad of ['2028-13', '2028-1', 'now2', 'x', '1999-01', '2028-01-01']) await cannot(page(admin, bad).set(good));
      await cannot(page(admin, '2028-05').set(Object.assign({ names: ['Ann'] }, good))); await cannot(page(admin, '2028-05').set({ v: 1, t: {} })); await cannot(page(admin, '2028-05').set({ v: 1, t: {}, _at: T(1000) }));   // another box; no time, or not the database's own
      await cannot(page(admin, '2028-05').set(Object.assign({}, good, { t: 'x' }))); await cannot(page(admin, 'now').update({ mark: T(Date.now() + 3600e3), _at: x.at() }));   // a mark that hasn't been yet
      const many = (n) => ({ v: 1, t: Object.fromEntries(Array.from({ length: n }, (_, i) => ['m' + i, 's|p|q'])), _at: x.at() });
      await can(page(admin, '2028-06').set(many(1500))); await cannot(page(admin, '2028-06').set(many(1501)));
    });

    await t('roster pages: anyone’s app takes out one line, and only when that place is gone after the same write', async () => {
      const off = (db, turn, lines, more) => { const b = db.batch(); if (turn) b.delete(db.doc('assignments/' + turn)); if (more) more(b); b.update(...[page(db)].concat(del(...lines), ['_at', x.at()])); return b.commit(); };
      await cannot(off(member, '', ['rga'])); await cannot(off(leader, '', ['rga']));               // the place is still there
      await cannot(off(member, 'rga', ['rga']));                                                    // a member may delete no place at all
      await cannot(off(leader, 'rga', ['rga', 'rgb'])); await cannot(off(leader, 'rga', ['rgb']));  // two lines; another line than the place deleted
      await cannot(off(leader, 'rga', ['rgnone']));                                                 // no line taken out
      const swap = leader.batch(); swap.delete(leader.doc('assignments/rga')); swap.update(page(leader), ...del('rga'), new x.FieldPath('t', 'rgb'), line('rg5'), '_at', x.at()); await cannot(swap.commit());   // …and another changed
      const add = leader.batch(); add.delete(leader.doc('assignments/rga')); add.update(page(leader), ...del('rga'), new x.FieldPath('t', 'rgnew'), line('rg5'), '_at', x.at()); await cannot(add.commit());
      const v = leader.batch(); v.delete(leader.doc('assignments/rga')); v.update(page(leader), ...del('rga'), 'v', 2, '_at', x.at()); await cannot(v.commit());   // …or another box
      const stale = leader.batch(); stale.delete(leader.doc('assignments/rga')); stale.update(page(leader), ...del('rga'), '_at', T(1000)); await cannot(stale.commit());
      // As the app does it: the place, its note with who was on it, and the line, in one write
      await can(off(leader, 'rga', ['rga'], (b) => b.set(leader.doc('goneStaff/assignments~rga'), { c: 'assignments', id: 'rga', personId: 'rg1', teamId: 'rgdept', by: 'rg5', _at: x.at() })));
      await can(off(rosters, 'rgb', ['rgb'], (b) => b.set(rosters.doc('goneStaff/assignments~rgb'), { c: 'assignments', id: 'rgb', _at: x.at() })));
      await seed({ 'rosterPages/2028-01': three() });                                               // an old page still has a line of a place that is gone: whoever takes it out makes the page truer
      await can(off(member, '', ['rga']));
    });
    await seed({ 'settings/church': church });
  }
}
