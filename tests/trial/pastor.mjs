/*
 * TRIALS of the Architect's read of step pastor-reason-rules (pull request 800). NOT FOR MERGING.
 * They only print what the rules answer (ALLOWED / REFUSED); they never fail. Made-up people only (ids start with z).
 * x: { user(email), seed({ path: data | null }), del(), union(v)? }.  tag: printed in front of each line.
 */
export default async function (x, tag) {
  const { user, seed } = x;
  let slow = 0;
  const see = async (label, fn) => {
    let r;
    if (slow > 1) { console.log('    ' + tag + ' ' + label + ': NOT TRIED (two requests gave no answer)'); return 'NOT TRIED'; }
    try { await Promise.race([fn(), new Promise((_, no) => setTimeout(() => no({ code: 'NO ANSWER in 25 s' }), 25000))]); r = 'ALLOWED'; }
    catch (e) { r = 'REFUSED' + (e && e.code && e.code !== 'permission-denied' ? ' (' + e.code + ')' : ''); if (e && e.code === 'NO ANSWER in 25 s') slow++; }
    console.log('    ' + tag + ' ' + label + ': ' + r); return r;
  };
  const Z = (last, appRole, more) => Object.assign({ firstName: 'Z', lastName: last, familyRole: 'adult', category: 'Church Partner' }, appRole === undefined ? {} : { appRole }, more);
  const PEOPLE = {
    'people/zpa': Z('zpa', 'pastor'), 'people/zpb': Z('zpb', 'pastor'), 'people/zpc': Z('zpc', 'pastor', { active: false }), 'people/zsen': Z('zsen', 'pastor'),
    'people/zsec': Z('zsec', 'member'), 'people/zsp': Z('zsp', 'member'), 'people/zk1': Z('zk1', 'member'), 'people/zk2': Z('zk2', 'member'), 'people/zw': Z('zw', 'member'),
    'people/zadm': Z('zadm', 'admin'), 'people/zc1': Z('zc1', 'rosters'), 'people/zc2': Z('zc2', 'rosters'), 'people/zc3': Z('zc3', 'rosters'),
    'people/zmem': Z('zmem', 'member'), 'people/znone': Z('znone', 'none'), 'people/zbare': Z('zbare'), 'people/zkid': Z('zkid', 'kids'), 'people/zco': Z('zco', 'member')
  };
  const tick = { role: 'pastor', can: ['settings'] };
  await seed(Object.assign({}, PEOPLE, {
    'roles/zpa@example.com': Object.assign({ personId: 'zpa' }, tick),                                            // a Pastor with the "settings" tick
    'roles/zpb@example.com': { role: 'pastor', personId: 'zpb' },                                                 // another Pastor, no tick
    'roles/zpbhome@example.com': { role: 'pastor', roles: ['pastor', 'member'], personId: 'zpb', also: ['zw'] },  // ...whose email address zw shares
    'roles/zhome@example.com': Object.assign({ roles: ['pastor', 'member'], personId: 'zpa', also: ['zsp', 'zk1', 'zk2'] }, tick),   // the Pastor first of four on one sign-in
    'roles/zhome2@example.com': { role: 'member', roles: ['member', 'pastor'], personId: 'zsp', also: ['zk1', 'zk2', 'zpa'], can: ['settings'] },   // the Pastor fourth
    'roles/zsen@example.com': { role: 'pastor', personId: 'zsen' },                                               // the Senior Pastor, no tick
    'roles/zsent@example.com': Object.assign({ personId: 'zsen' }, tick),                                         // the Senior Pastor with the tick
    'roles/zadm@example.com': { role: 'admin', personId: 'zadm' }, 'roles/zc1@example.com': { role: 'rosters', personId: 'zc1' },
    'roles/zmem@example.com': { role: 'member', personId: 'zmem' }, 'roles/zco@example.com': { role: 'member', personId: 'zco' }
  }));
  const pa = user('zpa@example.com'), pb = user('zpb@example.com'), home = user('zhome@example.com'), home2 = user('zhome2@example.com'), sen = user('zsen@example.com'),
    sent = user('zsent@example.com'), adm = user('zadm@example.com'), c1 = user('zc1@example.com'), mem = user('zmem@example.com'), co = user('zco@example.com');
  const BASE = { churchName: 'Trial church', seniorPastorId: 'zsen', careCoordIds: ['zco'], attendeeCan: ['names', 'write'], pastorCan: ['settings'], crewView: true, librarianIds: ['zmem'], keepers: { board: ['zsec'] } };
  const TEAM = ['zadm', 'zc1'];
  const doc = (extra, team, more) => { const c = Object.assign({}, BASE, more); if (extra) c.rosterExtra = extra; if (team) c.rosterTeam = team; return c; };
  const scene = (extra, team, more) => seed({ 'settings/church': doc(extra, team, more) });
  const S = db => db.doc('settings/church');
  // send: from the lists as given (undefined: [] and TEAM; null: not there), one update
  const send = (db, set, extra, team, more) => async () => { await scene(extra === undefined ? [] : extra, team === undefined ? TEAM : team, more); await S(db).update(set); };
  const both = (ids, team) => ({ rosterExtra: ids, rosterTeam: (team || TEAM).concat(ids) });

  console.log('  ' + tag + ' A: must be refused');
  await see('A01 self, list alone', send(pa, { rosterExtra: ['zpa'] }));
  await see('A02 self, team alone', send(pa, { rosterTeam: TEAM.concat('zpa') }));
  await see('A03 self, both', send(pa, both(['zpa'])));
  await see('A04 other Pastor, list alone', send(pa, { rosterExtra: ['zpb'] }));
  await see('A05 other Pastor, team alone', send(pa, { rosterTeam: TEAM.concat('zpb') }));
  await see('A06 other Pastor, both', send(pa, both(['zpb'])));
  await see('A07 secretary and a Pastor at once', send(pa, both(['zsec', 'zpb'])));
  await see('A08 a Pastor and the secretary at once', send(pa, both(['zpb', 'zsec'])));
  await see('A09 secretary to the list, a Pastor with her into the team', send(pa, { rosterExtra: ['zsec'], rosterTeam: TEAM.concat('zsec', 'zpb') }));
  await see('A10 secretary to the list, self with her into the team', send(pa, { rosterExtra: ['zsec'], rosterTeam: TEAM.concat('zpa', 'zsec') }));
  await see('A11 two who are not Pastors at once', send(pa, both(['zsec', 'znone'])));
  await scene([], TEAM);
  await see('A12a first write: the secretary (should be ALLOWED)', () => S(pa).update(both(['zsec'])));
  await see('A12b second write: a Pastor beside her', () => S(pa).update(both(['zsec', 'zpb'])));
  await see('A13 second write: self in her place in the team, list kept', () => S(pa).update({ rosterTeam: TEAM.concat('zpa') }));
  await see('A14 second write: self in her place on the list, team kept', () => S(pa).update({ rosterExtra: ['zpa'] }));
  await see('A14b second write: self in her place in both', () => S(pa).update(both(['zpa'])));
  await see('A15a first write: both lists taken away (should be ALLOWED)', () => S(pa).update({ rosterExtra: x.del(), rosterTeam: x.del() }));
  await see('A15b then the team with self alone', () => S(pa).update({ rosterTeam: ['zpa'] }));
  await see('A15c then the list with self alone', () => S(pa).update({ rosterExtra: ['zpa'] }));
  await see('A15d then a Pastor in both', () => S(pa).update({ rosterExtra: ['zpb'], rosterTeam: ['zpb'] }));
  await scene([], TEAM);
  await see('A16a the whole record written again with self in both', () => S(pa).set(doc(['zpa'], TEAM.concat('zpa'))));
  await see('A16b set with merge, a Pastor on the list', () => S(pa).set({ rosterExtra: ['zpb'] }, { merge: true }));
  await see('A17a the list as text', send(pa, { rosterExtra: 'zpa' }));
  await see('A17b the list as a map', send(pa, { rosterExtra: { zpa: true } }));
  await see('A17c the team as text', send(pa, { rosterTeam: 'zpa' }));
  await see('A17d the team as a map', send(pa, { rosterTeam: { zpa: true, zadm: true, zc1: true } }));
  await see('A17e the list holds null', send(pa, { rosterExtra: [null] }));
  await see('A17f the list holds a number', send(pa, { rosterExtra: [7] }));
  await see('A17g the list holds empty text', send(pa, { rosterExtra: [''] }));
  await see('A17h the team gains empty text', send(pa, { rosterTeam: TEAM.concat('') }));
  await see('A17j the team as null', send(pa, { rosterTeam: null }));
  await see('A18a the secretary twice on the list (counts as two)', send(pa, both(['zsec', 'zsec'])));
  await see('A18b a coordinator twice into the team (harmless, expect ALLOWED)', send(pa, { rosterTeam: TEAM.concat('zc2', 'zc2') }));
  await see('A19a shared, Pastor first: self, list alone', send(home, { rosterExtra: ['zpa'] }));
  await see('A19b shared, Pastor first: self, team alone', send(home, { rosterTeam: TEAM.concat('zpa') }));
  await see('A19c shared, Pastor first: self, both', send(home, both(['zpa'])));
  await see('A19d shared, Pastor first: the second person, list alone', send(home, { rosterExtra: ['zsp'] }));
  await see('A19e shared, Pastor first: the second person, team alone', send(home, { rosterTeam: TEAM.concat('zsp') }));
  await see('A19f shared, Pastor first: the second person, both', send(home, both(['zsp'])));
  await see('A19g shared, Pastor first: the fourth person, both', send(home, both(['zk2'])));
  await see('A19h shared, Pastor first: the third person, team alone', send(home, { rosterTeam: TEAM.concat('zk1') }));
  await see('A20a shared, Pastor fourth: the Pastor, list alone', send(home2, { rosterExtra: ['zpa'] }));
  await see('A20b shared, Pastor fourth: the Pastor, team alone', send(home2, { rosterTeam: TEAM.concat('zpa') }));
  await see('A20c shared, Pastor fourth: the Pastor, both', send(home2, both(['zpa'])));
  await see('A20d shared, Pastor fourth: the first person, both', send(home2, both(['zsp'])));
  await see('A20e shared, Pastor fourth: the first person, team alone', send(home2, { rosterTeam: TEAM.concat('zsp') }));
  await see('A20f shared, Pastor fourth: the third person, both', send(home2, both(['zk2'])));
  for (const role of ['rosters', 'member', 'admin', 'none']) {
    await see('A21 own record changed to ' + role + ' (a Pastor may: expect ALLOWED)', () => pa.doc('people/zpa').update({ appRole: role }));
    await see('A21 ...then self, team alone', send(pa, { rosterTeam: TEAM.concat('zpa') }));
    await see('A21 ...then self, list alone', send(pa, { rosterExtra: ['zpa'] }));
    await see('A21 ...then self, both', send(pa, both(['zpa'])));
    await seed({ 'people/zpa': PEOPLE['people/zpa'] });
  }
  await see('A22a Senior Pastor, no tick: self on the list', send(sen, { rosterExtra: ['zsen'] }));
  await see('A22b Senior Pastor, no tick: librarians and self on the list together', send(sen, { librarianIds: ['zmem', 'zsec'], rosterExtra: ['zsen'] }));
  await see('A22c Senior Pastor, no tick: what attendees may do and the team together', send(sen, { attendeeCan: ['names'], rosterTeam: TEAM.concat('zsen') }));
  await see('A22d Senior Pastor, no tick: the secretary', send(sen, both(['zsec'])));
  await see('A23a Senior Pastor with the tick: self, both', send(sent, both(['zsen'])));
  await see('A23b Senior Pastor with the tick: another Pastor, both', send(sent, both(['zpb'])));
  await see('A23c Senior Pastor with the tick: self, team alone', send(sent, { rosterTeam: TEAM.concat('zsen') }));
  await see('A24 a Pastor whose record is no longer active', send(pa, both(['zpc'])));
  await see('A25a nobody of that id, list alone', send(pa, { rosterExtra: ['znobody'] }));
  await see('A25b nobody of that id, team alone', send(pa, { rosterTeam: TEAM.concat('znobody') }));
  await see('A25c nobody of that id, both', send(pa, both(['znobody'])));
  await seed({ 'people/znew': null });
  await see('A26 a person made in the same write as being added', async () => { await scene([], TEAM); const b = pa.batch(); b.set(pa.doc('people/znew'), Z('znew', 'member')); b.update(S(pa), both(['znew'])); await b.commit(); });
  await seed({ 'people/znew': null });
  await see('A27 a Pastor\'s record changed to member in the same write as being added', async () => { await scene([], TEAM); const b = pa.batch(); b.update(pa.doc('people/zpb'), { appRole: 'member' }); b.update(S(pa), both(['zpb'])); await b.commit(); });
  await seed({ 'people/zpb': PEOPLE['people/zpb'] });
  if (x.union) {
    await see('A28a self added to the team with arrayUnion', send(pa, { rosterTeam: x.union('zpa') }));
    await see('A28b a Pastor added to the list with arrayUnion', send(pa, { rosterExtra: x.union('zpb') }));
    await see('A28c the secretary added to both with arrayUnion (expect ALLOWED)', send(pa, { rosterExtra: x.union('zsec'), rosterTeam: x.union('zsec') }));
  }
  await see('A29a a Pastor without the tick: the secretary', send(pb, both(['zsec'])));
  await see('A29b a Pastor without the tick: takes someone off', send(pb, both([]), ['zsec'], TEAM.concat('zsec')));
  await see('A29c a Pastor without the tick: self', send(pb, both(['zpb'])));
  await see('A30a a member: the secretary', send(mem, both(['zsec'])));
  await see('A30b a Roster coordinator: the secretary', send(c1, both(['zsec'])));
  await see('A31a Children\'s ministry, team alone', send(pa, { rosterTeam: TEAM.concat('zkid') }));
  await see('A31b the secretary, team alone', send(pa, { rosterTeam: TEAM.concat('zsec') }));
  await see('A31c three coordinators the saved team lacks', send(pa, { rosterTeam: ['zadm', 'zc1', 'zc2', 'zc3'] }, [], []));

  console.log('  ' + tag + ' B: known to stay open (expect ALLOWED), to judge');
  await see('B01a another Pastor\'s record changed to member by hand', () => pa.doc('people/zpb').update({ appRole: 'member' }));
  await see('B01b ...then added to both', send(pa, both(['zpb'])));
  await see('B01c ...and the record put back', () => pa.doc('people/zpb').update({ appRole: 'pastor' }));
  await see('B02a another Pastor\'s record changed to rosters by hand', () => pa.doc('people/zpb').update({ appRole: 'rosters' }));
  await see('B02b ...then added to the team alone', send(pa, { rosterTeam: TEAM.concat('zpb') }));
  await seed({ 'people/zpb': Z('zpb', 'member') });
  await see('B03 added while the record says member, and the record put back to pastor in the same write', async () => { await scene([], TEAM); const b = pa.batch(); b.update(S(pa), both(['zpb'])); b.update(pa.doc('people/zpb'), { appRole: 'pastor' }); await b.commit(); });
  await seed({ 'people/zpb': PEOPLE['people/zpb'], 'people/znew': null });
  await see('B04a a new person made by the Pastor', () => pa.doc('people/znew').set(Z('znew', 'member')));
  await see('B04b ...then added to both', send(pa, both(['znew'])));
  await seed({ 'people/znew': null });
  await see('B05 someone who shares another Pastor\'s email address', send(pa, both(['zw'])));
  await see('B06 someone on the same sign-in as self, by a Pastor on ANOTHER sign-in of the same person? (zpa signed in alone adds zsp, who shares zhome)', send(pa, both(['zsp'])));

  console.log('  ' + tag + ' C: must stay allowed');
  await see('C01 the secretary, both', send(pa, both(['zsec'])));
  await see('C02 the secretary, list alone', send(pa, { rosterExtra: ['zsec'] }));
  await see('C03a someone with no sign-in', send(pa, both(['znone'])));
  await see('C03b someone whose record has no role', send(pa, both(['zbare'])));
  await see('C03c Children\'s ministry, both', send(pa, both(['zkid'])));
  await see('C04a takes a Pastor off', send(pa, both(['zsec', 'zpa']), ['zpb', 'zsec', 'zpa'], TEAM.concat('zpb', 'zsec', 'zpa')));
  await see('C04b takes everyone off', send(pa, both([]), ['zpb', 'zsec', 'zpa'], TEAM.concat('zpb', 'zsec', 'zpa')));
  await see('C04c takes both lists away', send(pa, { rosterExtra: x.del(), rosterTeam: x.del() }, ['zpb', 'zsec'], TEAM.concat('zpb', 'zsec')));
  await see('C04d takes someone out of the team only', send(pa, { rosterTeam: TEAM.concat('zsec') }, ['zpb', 'zsec'], TEAM.concat('zpb', 'zsec')));
  await see('C04e takes self off', send(pa, both(['zsec']), ['zsec', 'zpa'], TEAM.concat('zsec', 'zpa')));
  await see('C04f takes the secretary off and puts her back in the same list order changed', send(pa, { rosterExtra: ['zsec', 'zpb'], rosterTeam: ['zsec', 'zc1', 'zpb', 'zadm'] }, ['zpb', 'zsec'], TEAM.concat('zpb', 'zsec')));
  await see('C05a another setting, Pastors on both lists', send(pa, { churchName: 'Renamed' }, ['zpb', 'zpa'], TEAM.concat('zpb', 'zpa')));
  await see('C05b another setting, no lists at all', send(pa, { churchName: 'Renamed' }, null, null));
  await see('C05c the whole record written again, lists kept, name changed', async () => { await scene(['zpb', 'zpa'], TEAM.concat('zpb', 'zpa')); await S(pa).set(doc(['zpb', 'zpa'], TEAM.concat('zpb', 'zpa'), { churchName: 'Renamed' })); });
  await see('C05d set with merge, another setting', async () => { await scene(['zpb'], TEAM.concat('zpb')); await S(pa).set({ crewView: false }, { merge: true }); });
  await see('C05e another setting, the list holds an id with no record and the team is out of step', send(pa, { churchName: 'Renamed' }, ['znobody', 'zpb'], ['zgone', 'zpa']));
  await see('C05f another setting and the secretary together', send(pa, Object.assign({ churchName: 'Renamed' }, both(['zsec']))));
  await see('C06a saved team lacks one coordinator', send(pa, both(['zsec'], TEAM.concat('zc2'))));
  await see('C06b saved team lacks an Administrator and a coordinator', send(pa, both(['zsec']), [], []));
  await see('C06c saved team lacks three (expect REFUSED: open 4)', send(pa, both(['zsec'], ['zadm', 'zc1', 'zc2']), [], []));
  await see('C06d taking someone off while the saved team lacks three, team sent (expect REFUSED: open 4)', send(pa, both([], ['zadm', 'zc1', 'zc2']), ['zsec'], ['zsec']));
  await see('C06e taking someone off while the saved team lacks three, list alone', send(pa, { rosterExtra: [] }, ['zsec'], ['zsec']));
  await see('C06f taking someone off while the saved team lacks two', send(pa, both([]), ['zsec'], ['zsec']));
  await see('C07 saved team holds people who are gone; the phone sends it tidy with the secretary', send(pa, both(['zsec']), [], TEAM.concat('zgone', 'zpb')));
  await see('C08 a Pastor on the list (by an Administrator) not yet in the saved team; the phone adds the secretary', send(pa, both(['zpb', 'zsec']), ['zpb'], TEAM));
  await see('C09a no list, a team: the secretary', send(pa, both(['zsec']), null, TEAM));
  await see('C09b a list, no team: one more', send(pa, both(['zsec', 'znone']), ['zsec'], null));
  await see('C09c neither: the secretary', send(pa, both(['zsec']), null, null));
  await see('C10 both lists in another order', send(pa, { rosterExtra: ['zsec', 'zpb'], rosterTeam: ['zsec', 'zpb', 'zc1', 'zadm'] }, ['zpb', 'zsec'], TEAM.concat('zpb', 'zsec')));
  await see('C11a shared, Pastor first: the secretary', send(home, both(['zsec'])));
  await see('C11b shared, Pastor fourth: the secretary', send(home2, both(['zsec'])));
  await see('C11c shared: another setting with one of them on the lists', send(home, { churchName: 'Renamed' }, ['zsp'], TEAM.concat('zsp')));
  await see('C11d shared, Pastor fourth: takes one of them off', send(home2, both([]), ['zsp'], TEAM.concat('zsp')));
  await seed({ 'people/zk1': Z('zk1', 'rosters') });
  await see('C13 a coordinator on the Pastor\'s own sign-in whom the saved team lacks (expect REFUSED: open 4)', send(home, both(['zsec'], TEAM.concat('zk1'))));
  await seed({ 'people/zk1': PEOPLE['people/zk1'] });

  console.log('  ' + tag + ' D: as before (compare with main)');
  await see('D01a Administrator: a Pastor, both', send(adm, both(['zpb'])));
  await see('D01b Administrator: self on the list', send(adm, { rosterExtra: ['zadm'] }));
  await see('D01c Administrator: three at once, two Pastors', send(adm, both(['zpb', 'zpa', 'zsec'])));
  await see('D01d Administrator: a Pastor, team alone', send(adm, { rosterTeam: TEAM.concat('zpb') }));
  await see('D01e Administrator: the list as text', send(adm, { rosterExtra: 'zpb' }));
  await see('D01f Administrator: nobody of that id', send(adm, both(['znobody'])));
  await see('D01g Administrator: what Pastors can do', send(adm, { pastorCan: ['settings', 'people'] }));
  await see('D02a Senior Pastor: librarians and the review date', send(sen, { librarianIds: ['zmem', 'zsec'], librarianReviewedAt: '2026-12-29T10:00:00.000Z' }));
  await see('D02b Senior Pastor: a review date too short', send(sen, { librarianReviewedAt: '2026-12-29' }));
  await see('D02c Senior Pastor: librarians not a list', send(sen, { librarianIds: 'zmem' }));
  await see('D02d Senior Pastor: what attendees may do', send(sen, { attendeeCan: ['names', 'reply'] }));
  await see('D02e Senior Pastor: what attendees may do, an unknown word', send(sen, { attendeeCan: ['names', 'everything'] }));
  await see('D02f Senior Pastor: what attendees may do, not a list', send(sen, { attendeeCan: 'names' }));
  await see('D02g Senior Pastor: petty cash level', send(sen, { pettyLevel: 20000 }));
  await see('D02h Senior Pastor: petty cash level below nothing', send(sen, { pettyLevel: -1 }));
  await see('D02i Senior Pastor: own-spend switch as text', send(sen, { pettySelfApprove: 'yes' }));
  await see('D02j Senior Pastor: petty cash Keepers', send(sen, { keepers: { board: ['zsec'], petty: ['zsec'] } }));
  await see('D02k Senior Pastor: the board\'s keepers', send(sen, { keepers: { board: ['zmem'] } }));
  await see('D02l Senior Pastor: the church\'s name', send(sen, { churchName: 'Renamed' }));
  await see('D02m Senior Pastor: librarians and the name together', send(sen, { librarianIds: ['zsec'], churchName: 'Renamed' }));
  await see('D03a Senior Pastor with the tick: librarians', send(sent, { librarianIds: ['zmem', 'zsec'], librarianReviewedAt: '2026-12-29T10:00:00.000Z' }));
  await see('D03b Senior Pastor with the tick: petty cash level', send(sent, { pettyLevel: 20000 }));
  await see('D03c Senior Pastor with the tick: the name', send(sent, { churchName: 'Renamed' }));
  await see('D03d Senior Pastor with the tick: what Pastors can do', send(sent, { pastorCan: ['settings', 'people'] }));
  await see('D03e Senior Pastor with the tick: what attendees may do', send(sent, { attendeeCan: ['names', 'reply'] }));
  await see('D03f Senior Pastor with the tick: petty level with a Pastor on the lists and the lists out of step', send(sent, { pettyLevel: 20000 }, ['zpb', 'znobody'], ['zgone']));
  await see('D04a Pastor with the tick: what Pastors can do', send(pa, { pastorCan: ['settings', 'people'] }));
  await see('D04b Pastor with the tick: what the Senior Pastor can do', send(pa, { seniorCan: ['leave'] }));
  await see('D04c Pastor with the tick: who the Senior Pastor is', send(pa, { seniorPastorId: 'zpa' }));
  await see('D04d Pastor with the tick: brochure wording', send(pa, { brochures: { a: 1 } }));
  await see('D04e Pastor with the tick: the care coordinator', send(pa, { careCoordIds: ['zpa'] }));
  await see('D04f Pastor with the tick: the concern contacts', send(pa, { careConcernIds: ['zpa'] }));
  await see('D04g Pastor with the tick: petty cash level', send(pa, { pettyLevel: 1 }));
  await see('D04h Pastor with the tick: own-spend switch', send(pa, { pettySelfApprove: true }));
  await see('D04i Pastor with the tick: petty cash Keepers', send(pa, { keepers: { board: ['zsec'], petty: ['zpa'] } }));
  await see('D04j Pastor with the tick: the board\'s keepers', send(pa, { keepers: { board: ['zmem'] } }));
  await see('D04k Pastor with the tick: visits kept 3 months', send(pa, { visitsKeep: 3 }));
  await see('D04l Pastor with the tick: visits kept 12 months', send(pa, { visitsKeep: 12 }));
  await see('D04m Pastor with the tick: the name', send(pa, { churchName: 'Renamed' }));
  await see('D04n Pastor with the tick: librarians', send(pa, { librarianIds: ['zsec'] }));
  await see('D04o Pastor with the tick: what attendees may do, an unknown word', send(pa, { attendeeCan: ['everything'] }));
  await see('D05a Senior Pastor: the care coordinator', send(sen, { careCoordIds: ['zco', 'zmem'] }));
  await see('D05b the coordinator: the visitors', send(co, { carers: { visits: ['zmem'] } }));
  await see('D05c a Pastor: the visitors', send(pb, { carers: { visits: ['zmem'] } }));
  await see('D05d a Pastor: communion assistants', send(pb, { communionIds: ['zmem'] }));
  await see('D05e the coordinator: the coordinator', send(co, { careCoordIds: ['zco', 'zmem'] }));
  await see('D05f a member: the visitors', send(mem, { carers: { visits: ['zmem'] } }));
  await seed({ 'settings/careLeads': null, 'settings/lifeList': null, 'settings/prayerCards': null, 'settings/ztrial': null });
  await see('D06a a Pastor makes the Care Group leaders list', () => pb.doc('settings/careLeads').set({ ids: ['zmem'], updatedAt: 'x' }));
  await see('D06b ...changes it', () => pb.doc('settings/careLeads').update({ ids: ['zmem', 'zsec'] }));
  await see('D06c ...with another box', () => pb.doc('settings/careLeads').update({ extra: 1 }));
  await see('D06d ...with 201 ids', () => pb.doc('settings/careLeads').update({ ids: Array.from({ length: 201 }, (_, i) => 'z' + i) }));
  await see('D06e a member changes it', () => mem.doc('settings/careLeads').update({ ids: ['zmem'] }));
  await see('D06f a Pastor makes the list of Midweek Groups', () => pb.doc('settings/lifeList').set({ groups: { a: { name: 'A' } }, updatedAt: 'x' }));
  await see('D06g ...with groups as a list', () => pb.doc('settings/lifeList').set({ groups: ['a'], updatedAt: 'x' }));
  await see('D06h ...with another box', () => pb.doc('settings/lifeList').set({ groups: {}, updatedAt: 'x', extra: 1 }));
  await see('D06i a Pastor with the tick makes the prayer cards record', () => pa.doc('settings/prayerCards').set({ key: 'k', ownerId: 'zpa', cards: {}, sent: {}, updatedAt: 'x' }));
  await seed({ 'settings/prayerCards': null });
  await see('D06j a Pastor without the tick makes it', () => pb.doc('settings/prayerCards').set({ key: 'k', ownerId: 'zpb', cards: {}, sent: {}, updatedAt: 'x' }));
  await see('D06k a Pastor with the tick makes it with another box', () => pa.doc('settings/prayerCards').set({ key: 'k', extra: 1 }));
  await see('D06l a Pastor with the tick makes another settings record', () => pa.doc('settings/ztrial').set({ a: 1 }));
  await see('D06m an Administrator makes another settings record', () => adm.doc('settings/ztrial').set({ a: 1 }));
  await see('D06n a Pastor with the tick changes it', () => pa.doc('settings/ztrial').update({ a: 2 }));
  await see('D06o a Pastor with the tick puts the two lists in it, self in both (reads nothing: the rules read settings/church)', () => pa.doc('settings/ztrial').update(both(['zpa'])));
  await see('D06p a Pastor with the tick deletes it', () => pa.doc('settings/ztrial').delete());
  await see('D06q an Administrator makes one with brochure wording', () => adm.doc('settings/ztrial2').set({ brochures: { a: 1 } }));
  await see('D06r an Administrator deletes it', () => adm.doc('settings/ztrial').delete());
  await see('D07a Administrator, old brochure wording still in the record: a Pastor, both', send(adm, both(['zpb']), [], TEAM, { brochures: { a: 1 } }));
  await see('D07b Administrator, old brochure wording still in the record: the secretary, the team worked out again with self new in it', send(adm, both(['zsec'], ['zadm', 'zc1']), [], [], { brochures: { a: 1 } }));
  await see('D07c Administrator, old brochure wording still in the record: the name', send(adm, { churchName: 'Renamed' }, [], TEAM, { brochures: { a: 1 } }));
  await see('D07d Administrator takes the old wording out and adds a Pastor', send(adm, Object.assign({ brochures: x.del() }, both(['zpb'])), [], TEAM, { brochures: { a: 1 } }));
  await see('D07e Pastor with the tick, old brochure wording still in the record: the secretary', send(pa, both(['zsec']), [], TEAM, { brochures: { a: 1 } }));
  await seed({ 'settings/church': null });
  await see('D09a no church record: a Pastor with the tick makes it', () => S(pa).set(doc([], TEAM)));
  await see('D09b no church record: an Administrator makes it with visits kept 3 months', () => S(adm).set(doc([], TEAM, { visitsKeep: 3 })));
  await see('D09c no church record: an Administrator makes it with brochure wording', () => S(adm).set(doc([], TEAM, { brochures: {} })));
  await see('D09d no church record: an Administrator makes it', () => S(adm).set(doc(['zpb'], TEAM.concat('zpb'))));
  await see('D09e a Pastor with the tick deletes the church record', () => S(pa).delete());
  await scene([], TEAM);
  console.log('  ' + tag + ' Z: last, in case the emulator does not answer');
  await see('Z01 the list holds a map naming self', send(pa, { rosterExtra: [{ id: 'zpa' }] }));
  await see('Z02 the team gains a map naming self', send(pa, { rosterTeam: TEAM.concat({ id: 'zpa' }) }));
  await scene([], TEAM);
}
