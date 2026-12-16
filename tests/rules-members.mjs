/*
 * Church & Trellis – what attendees and Church Partners may now read: the Community board (an attendee with the "board" tick in
 * Settings > Attendees reads live and sorted notices, and nothing more) and the Archives' "The whole church" documents (everyone who signs
 * in reads them; only an Administrator writes them). Decided 16 Dec 2026 (step members-see-more).
 * One list of checks, run twice so firestore.rules and its copy can't drift apart:
 *   tests/rules.test.mjs             against Google's Firestore emulator (the real rules; on GitHub)
 *   tests/rules-members.test.js      against tests/fake-firebase.js (the copy the browser test uses; a quick test)
 *
 * x: { t(name, fn), can(promise), cannot(promise), user(email) → a database as that person, seed({ path: data }) without rules,
 *      as: { admin, pastor, rosters, kids } }. Made-up people only.
 */
export default async function (x) {
  const { t, can, cannot, user, seed } = x, { admin, pastor, rosters } = x.as;
  const NOW = Date.now(), DAY = 86400000;
  const person = (last, cat) => ({ firstName: 'A', lastName: last, familyRole: 'adult', category: cat || 'Church Partner' });
  const base = { churchName: 'Test church', attendeeCan: ['names', 'write'] };
  const church = (list) => { const c = Object.assign({}, base); if (list === undefined) delete c.attendeeCan; else c.attendeeCan = list; return c; };
  const notice = (o) => Object.assign({ kind: 'need', title: 'I need a plumber', body: 'Leaking geyser', phone: '', personId: 'pm1', name: 'Pat', status: 'live', endsAt: NOW + 30 * DAY, renews: 0, note: '', by: '', decidedAt: 0, doneAt: 0, reports: [], createdAt: 'x', updatedAt: 'x' }, o);
  const listing = (o) => Object.assign({ kind: 'sale', title: 'Pine bookshelf', body: '', personId: 'pm1', name: 'Pat', status: 'live', endsAt: NOW + 30 * DAY, renews: 0, note: '', by: '', decidedAt: 0, doneAt: 0, reports: [],
    price: 450, offer: false, condition: 'good', category: 'furniture', area: 'Hilton', photos: 1, thumb: 'data:image/jpeg;base64,AAAA', createdAt: 'x', updatedAt: 'x' }, o);
  const rec = (o) => Object.assign({ title: 'A document', cat: 'other', date: '2026-12-01', access: 'church', bodyId: '', aboutId: '', shownTo: '' }, o);
  await seed({
    'settings/church': church(['names', 'write', 'board']),
    'people/pm1': person('pm1'), 'people/pm2': person('pm2', 'Attender'), 'people/pm3': person('pm3', 'Attender'), 'people/pm4': person('pm4', 'Attender'), 'people/pm5': person('pm5', 'Attender'),
    'people/pm6': person('pm6'),
    'roles/mpat@example.com': { role: 'member', personId: 'pm1' },                                                    // a Church Partner, on the Council
    'roles/mpartner@example.com': { role: 'member', personId: 'pm6' },                                                // a Church Partner, not on the Council
    'roles/matt@example.com': { role: 'member', personId: 'pm2' },                                                    // an attendee
    'roles/mfour@example.com': { role: 'member', personId: 'pm2', also: ['pm3', 'pm4', 'pm5'] },                      // four attendees on one sign-in
    'leaderBodies/lbm': { name: 'Church Council', open: false, memberIds: ['pm1'], names: { pm1: 'Pat' }, seats: {} },
    'archivePreviewMembers/pm1': { personId: 'pm1', bodyId: 'lbm' },
    'board/mb1': notice(), 'board/mb2': notice({ status: 'done', doneAt: NOW }), 'board/mb3': notice({ status: 'waiting', endsAt: NOW + 30 * DAY }),
    'board/mb4': notice({ status: 'change', note: 'Add the suburb', by: 'Thandi', decidedAt: NOW }), 'board/mb5': notice({ status: 'declined', note: 'No', by: 'Thandi', decidedAt: NOW }),
    'market/mm1': listing(), 'marketPhotos/mm1': { data: ['data:image/jpeg;base64,AAAA'], updatedAt: 'x' },
    'archive/mc1': rec(), 'archive/mc1/parts/0': { data: 'AAAA' }, 'archivePreviews/mc1/parts/0': { data: 'AAAA' },
    'archive/mc2': rec({ title: 'Council only', access: 'all' }), 'archive/mc3': rec({ title: 'Office', access: 'office' }),
    'archive/mc4': rec({ title: 'Minutes', access: 'body', bodyId: 'lbm' }), 'archive/mc5': rec({ title: 'Contract', access: 'private' }),
    'archive/mc2/parts/0': { data: 'BBBB' }, 'archive/mc3/parts/0': { data: 'CCCC' }
  });
  const council = user('mpat@example.com'), partner = user('mpartner@example.com'), att = user('matt@example.com'), four = user('mfour@example.com');
  const live = (db) => db.collection('board').where('status', '==', 'live'), done = (db) => db.collection('board').where('status', '==', 'done');
  const put = (c) => seed({ 'settings/church': church(c) });

  await t('members: the board tick is off until ticked – an attendee reads nothing, and neither does one at a church that never chose', async () => {
    await put(['names', 'write']);
    await cannot(att.doc('board/mb1').get()); await cannot(live(att).get()); await cannot(four.doc('board/mb1').get());
    await put(undefined);                                                                 // a church that has never saved what attendees may do
    await cannot(att.doc('board/mb1').get()); await cannot(live(att).get()); await cannot(four.doc('board/mb2').get());
    await put(['names', 'write', 'board']);
  });

  await t('members: with the tick an attendee reads live and sorted notices – and no others', async () => {
    await can(att.doc('board/mb1').get()); await can(att.doc('board/mb2').get());
    for (const id of ['mb3', 'mb4', 'mb5']) await cannot(att.doc('board/' + id).get());          // waiting, a change asked for, declined
    await can(live(att).get()); await can(done(att).get());
    await cannot(att.collection('board').get()); await cannot(att.collection('board').where('personId', '==', 'pm1').get());
    await cannot(att.collection('board').where('status', '==', 'waiting').get());
  });

  await t('members: …only reads: no pinning, changing, reporting or taking down', async () => {
    await cannot(att.doc('board/ma1').set(notice({ personId: 'pm2', name: 'A', status: 'waiting' })));
    await cannot(att.doc('board/mb1').update({ reports: ['pm2'], updatedAt: 'z' }));
    await cannot(att.doc('board/mb1').update({ status: 'done', doneAt: NOW, updatedAt: 'z' }));
    await cannot(att.doc('board/mb1').update({ title: 'Mine now', updatedAt: 'z' }));
    await cannot(att.doc('board/mb1').delete()); await cannot(four.doc('board/mb1').delete());
    await cannot(four.doc('board/ma1').set(notice({ personId: 'pm5', name: 'A', status: 'waiting' })));
  });

  await t('members: …and no Marketplace listing or photo', async () => {
    await cannot(att.doc('market/mm1').get()); await cannot(att.doc('marketPhotos/mm1').get());
    await cannot(att.collection('market').where('status', '==', 'live').get()); await cannot(four.doc('market/mm1').get());
    await can(partner.doc('market/mm1').get());                                           // Church Partners still do
  });

  await t('members: four attendees on one sign-in – the fourth person’s read still works', async () => {
    await can(four.doc('board/mb1').get()); await can(four.doc('board/mb2').get()); await can(live(four).get()); await can(done(four).get());
    await cannot(four.doc('board/mb3').get()); await cannot(four.collection('board').get());
  });

  await t('members: Church Partners and keepers read and write exactly as before, tick on and off', async () => {
    for (const can_ of [['names', 'write', 'board'], ['names', 'write']]) {
      await put(can_);
      await can(partner.doc('board/mb1').get()); await can(partner.doc('board/mb2').get()); await cannot(partner.doc('board/mb3').get());   // someone else's waiting notice
      await can(council.doc('board/mb3').get());                                          // their own waiting notice
      await can(live(partner).get()); await cannot(partner.collection('board').get());
      await can(rosters.doc('board/mb1').get()); await cannot(rosters.doc('board/mb3').get());
      await can(pastor.doc('board/mb3').get()); await can(admin.doc('board/mb4').get()); await can(pastor.collection('board').get());
      await can(partner.doc('board/mp1').set(notice({ personId: 'pm6', name: 'A', status: 'waiting' })));
      await can(partner.doc('board/mp1').delete());
      await can(partner.doc('board/mb1').update({ reports: ['pm6'], updatedAt: 'z' })); await can(admin.doc('board/mb1').update({ reports: [], updatedAt: 'y' }));
    }
    await put(['names', 'write', 'board']);
  });

  await t('members: the Archives – “The whole church” is read by an attendee, a Church Partner and the four on one sign-in, parts and previews too', async () => {
    for (const db of [att, partner, four]) {
      await can(db.doc('archive/mc1').get()); await can(db.doc('archive/mc1/parts/0').get()); await can(db.doc('archivePreviews/mc1/parts/0').get());
      await can(db.collection('archive').where('access', '==', 'church').get());
    }
  });

  await t('members: …and still no “Every Council member”, group, office or private record', async () => {
    for (const db of [att, partner, four]) {
      for (const id of ['mc2', 'mc3', 'mc4', 'mc5']) await cannot(db.doc('archive/' + id).get());
      await cannot(db.doc('archive/mc2/parts/0').get()); await cannot(db.doc('archive/mc3/parts/0').get());
      await cannot(db.collection('archive').get()); await cannot(db.collection('archive').where('access', '==', 'all').get());
      await cannot(db.collection('archive').where('access', '==', 'office').get());
    }
  });

  await t('members: …they write nothing in the Archives', async () => {
    for (const db of [att, partner, four]) {
      await cannot(db.doc('archive/mx').set(rec())); await cannot(db.doc('archive/mc1').update({ title: 'Mine' })); await cannot(db.doc('archive/mc1').delete());
      await cannot(db.doc('archive/mc1/parts/1').set({ data: 'ZZZZ' })); await cannot(db.doc('archive/mc1/parts/0').delete());
      await cannot(db.doc('archivePreviews/mc1/parts/0').set({ data: 'AAAA' })); await cannot(db.doc('archivePreviews/mc1/parts/0').delete());
    }
  });

  await t('members: a Council member reads a whole-church record, and still reads only what the Council may – but cannot make, change or delete one', async () => {
    await can(council.doc('archive/mc1').get()); await can(council.doc('archive/mc1/parts/0').get()); await can(council.doc('archivePreviews/mc1/parts/0').get());
    await can(council.collection('archive').where('access', '==', 'church').get());
    await can(council.doc('archive/mc2').get()); await can(council.doc('archive/mc4').get());      // the Council's own, as before
    await cannot(council.doc('archive/mc3').get()); await cannot(council.doc('archive/mc5').get());
    await cannot(council.doc('archive/mn1').set(rec()));                                                  // a new one
    await cannot(council.doc('archive/mn1').set(rec({ aboutId: 'pm1', shownTo: 'pm1' })));               // …even shown to themselves
    await cannot(council.doc('archive/mc2').update({ access: 'church' }));                               // changing one to church
    await cannot(council.doc('archive/mc4').update({ access: 'church', bodyId: '' }));
    await cannot(council.doc('archive/mc1').update({ title: 'Mine' })); await cannot(council.doc('archive/mc1').update({ access: 'all' }));
    await cannot(council.doc('archive/mc1').delete());
    await cannot(council.doc('archive/mc1/parts/1').set({ data: 'ZZZZ' })); await cannot(council.doc('archive/mc1/parts/0').set({ data: 'AAAA' })); await cannot(council.doc('archive/mc1/parts/0').delete());
    await cannot(council.doc('archivePreviews/mc1/parts/0').set({ data: 'AAAA' })); await cannot(council.doc('archivePreviews/mc1/parts/0').delete());
    await can(council.doc('archive/mc2').update({ title: 'Still theirs' }));                              // their own kind of record, as before
  });

  await t('members: an Administrator does all of it – and a whole-church record never names a group or one person', async () => {
    await can(admin.doc('archive/mn2').set(rec({ title: 'For everyone' }))); await can(admin.doc('archive/mn2/parts/0').set({ data: 'AAAA' }));
    await can(admin.doc('archivePreviews/mn2/parts/0').set({ data: 'AAAA' }));
    await can(admin.doc('archive/mn2').update({ title: 'For everyone, changed' })); await can(admin.doc('archive/mc3').update({ access: 'church' }));
    await can(admin.doc('archive/mc3').update({ access: 'office' }));
    await can(att.doc('archive/mn2').get()); await can(partner.doc('archive/mn2/parts/0').get());
    await cannot(admin.doc('archive/mn3').set(rec({ access: 'church', bodyId: 'lbm' })));                // a leadership group on it
    await cannot(admin.doc('archive/mn3').set(rec({ aboutId: 'pm1', shownTo: 'pm1' })));              // shown to one person as well
    await can(admin.doc('archive/mn3').set(rec({ aboutId: 'pm1', shownTo: '' })));                      // about someone, not shown to them
    await can(admin.doc('archive/mn3').delete()); await can(admin.doc('archivePreviews/mn2/parts/0').delete());
    await can(admin.doc('archive/mn2/parts/0').delete()); await can(admin.doc('archive/mn2').delete());
  });

  await t('members: the Rector saves the attendees’ ticks with “board” in them and is allowed; a word that is not on the list is refused', async () => {
    await seed({ 'settings/church': Object.assign(church(['names', 'write']), { seniorPastorId: 'p02' }) });                   // the pastor in this test (p02) is the Rector
    await can(pastor.doc('settings/church').update({ attendeeCan: ['names', 'write', 'board'] }));
    await can(pastor.doc('settings/church').update({ attendeeCan: ['names', 'directory', 'write', 'reply', 'board'] }));
    await cannot(pastor.doc('settings/church').update({ attendeeCan: ['names', 'write', 'boards'] }));                            // not on the list
    await cannot(pastor.doc('settings/church').update({ attendeeCan: ['names', 'write', 'board', 'everything'] }));
    await put(['names', 'write', 'board']);                                                                                       // as the other checks expect it
  });
}
