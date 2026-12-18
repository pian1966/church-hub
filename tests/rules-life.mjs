/*
 * Church & Trellis – Find a Midweek Group (decided 16 Dec 2026; docs/GROUPS-PLAN.md step 3): the list of groups (settings/lifeList),
 * a leader's "listed" switch, asking to join (lifeAsks/{groupId_personId}) and the note to the Office about it (about lifeAsk).
 * One list of checks, run twice so firestore.rules and its copy can't drift apart:
 *   tests/rules.test.mjs        against Google's Firestore emulator (the real rules; on GitHub)
 *   tests/rules-life.test.js    against tests/fake-firebase.js (the copy the browser test uses; a quick test)
 *
 * x: { t(name, fn), can(promise), cannot(promise), user(email) → a database as that person, seed({ path: data | null }) without rules,
 *      as: { admin, pastor, rosters, kids } }. Made-up people only. It seeds its own church settings and puts back the ones it found
 *      (members-see-more's), so it may run before the rostering checks.
 */
export default async function (x) {
  const { t, can, cannot, user, seed } = x, { admin, pastor, rosters, kids } = x.as;
  const person = (last, cat) => ({ firstName: 'A', lastName: last, familyRole: 'adult', category: cat || 'Church Partner' });
  const line = (name) => ({ name, day: 2, time: '19:00', freq: 'weekly', where: { home: true, town: 'Hilton' }, leaders: 'A lf3' });
  const list = { groups: { lgA: line('Tuesday group'), lgB: line('Thursday group') }, updatedAt: '2026-12-16 10:00' };
  const ask = (gid, pid, more) => Object.assign({ groupId: gid, personId: pid, name: 'A ' + pid, note: 'May I come?', status: 'asked', createdAt: '2026-12-16 10:00' }, more);
  const answer = (status, by, more) => Object.assign({ status, reply: status === 'notnow' ? 'The group is full just now – try the Thursday group?' : '', by, updatedAt: '2026-12-16 11:00' }, more);
  await seed({
    'settings/church': { churchName: 'Test church', attendeeCan: ['names'], secretaryIds: ['lf9'] },   // attendees may not write to the Office
    'settings/lifeList': list,
    'people/lf1': person('lf1', 'Attender'), 'people/lf2': person('lf2'), 'people/lf3': person('lf3'), 'people/lf4': person('lf4'),
    'people/lf5': person('lf5', 'Attender'), 'people/lf6': person('lf6', 'Attender'), 'people/lf7': person('lf7', 'Attender'), 'people/lf8': person('lf8', 'Attender'),
    'people/lf9': person('lf9'), 'people/lf10': person('lf10'),
    'roles/lfatt@example.com': { role: 'member', personId: 'lf1' },                                   // an attendee
    'roles/lfpartner@example.com': { role: 'member', personId: 'lf2' },                               // a Church Partner
    'roles/lfleader@example.com': { role: 'member', personId: 'lf3' },                                // leads the Tuesday group (and a Care Group)
    'roles/lfother@example.com': { role: 'member', personId: 'lf4' },                                 // leads the Thursday group
    'roles/lffour@example.com': { role: 'member', personId: 'lf5', also: ['lf6', 'lf7', 'lf8'] },     // four attendees on one sign-in
    'roles/lfsec@example.com': { role: 'member', personId: 'lf9' },                                   // the church secretary
    'roles/lfpartner2@example.com': { role: 'member', personId: 'lf10' },                             // another Church Partner
    'careGroups/lgA': { type: 'life', name: 'Tuesday group', leaderIds: ['lf3'], memberIds: ['lf3'], names: { lf3: 'A lf3' } },
    'careGroups/lgB': { type: 'life', name: 'Thursday group', leaderIds: ['lf4'], memberIds: ['lf4'], names: { lf4: 'A lf4' } },
    'careGroups/lgC': { type: 'life', name: 'Not listed', leaderIds: ['lf3'], memberIds: ['lf3'], names: {} },
    'careGroups/cgL': { name: 'Hilltop care', leaderIds: ['lf3'], memberIds: ['lf3'], names: {} }
  });
  const att = user('lfatt@example.com'), partner = user('lfpartner@example.com'), leader = user('lfleader@example.com'), other = user('lfother@example.com');
  const four = user('lffour@example.com'), sec = user('lfsec@example.com'), partner2 = user('lfpartner2@example.com');

  /* ---------- the list ---------- */
  await t('life: an attendee, a Church Partner, a group leader and the four on one sign-in read the list (no read rule added)', async () => {
    for (const db of [att, partner, leader, four]) await can(db.doc('settings/lifeList').get());
  });

  await t('life: an Administrator and a Pastor write the list; a leader, a Church Partner, a Roster coordinator, Children’s ministry and an attendee cannot', async () => {
    await can(admin.doc('settings/lifeList').set(list));
    await can(pastor.doc('settings/lifeList').set(list));                         // the Pastor here has no "settings" tick: only the new line allows this
    await can(pastor.doc('settings/lifeList').update({ updatedAt: '2026-12-16 10:05' }));
    for (const db of [leader, partner, rosters, kids, att, four]) {
      await cannot(db.doc('settings/lifeList').set(list)); await cannot(db.doc('settings/lifeList').update({ updatedAt: 'x' }));
    }
  });

  await t('life: …an extra field or a list that is not a map is refused (checked as a Pastor: an Administrator may write any settings record)', async () => {
    await cannot(pastor.doc('settings/lifeList').set(Object.assign({}, list, { members: ['lf3'] })));
    await cannot(pastor.doc('settings/lifeList').update({ addresses: { lgA: '12 Secret Lane' } }));
    await cannot(pastor.doc('settings/lifeList').set({ groups: ['lgA'], updatedAt: 'x' }));
    await cannot(pastor.doc('settings/lifeOther').set(list));                     // only this one record
    await cannot(pastor.doc('settings/lifeList').delete());
    await can(pastor.doc('settings/lifeList').set(list));
  });

  await t('life: a Midweek Group’s leader switches “listed” on their own group – not on another group, and not on a Care Group', async () => {
    await can(leader.doc('careGroups/lgA').update({ listed: true, updatedAt: 'x' }));
    await can(leader.doc('careGroups/lgA').update({ listed: false, updatedAt: 'y' }));
    await cannot(leader.doc('careGroups/lgB').update({ listed: true, updatedAt: 'x' }));
    await cannot(leader.doc('careGroups/cgL').update({ listed: true, updatedAt: 'x' }));
    await cannot(partner.doc('careGroups/lgA').update({ listed: true, updatedAt: 'x' }));
    await can(other.doc('careGroups/lgB').update({ listed: true, updatedAt: 'x' }));
  });

  /* ---------- asking to join: refusals first, while none of these requests exists (a set over one that exists is an update) ---------- */
  await t('life: refused – a group not in the list, a request in someone else’s name, a status other than “asked”, an id that does not match', async () => {
    await cannot(partner.doc('lifeAsks/lgC_lf2').set(ask('lgC', 'lf2')));                    // lgC is not in the list
    await cannot(partner.doc('lifeAsks/lgZ_lf2').set(ask('lgZ', 'lf2')));                    // no such group
    await cannot(partner.doc('lifeAsks/lgA_lf10').set(ask('lgA', 'lf10')));                  // someone else's name
    await cannot(att.doc('lifeAsks/lgB_lf2').set(ask('lgB', 'lf2')));
    await cannot(partner.doc('lifeAsks/lgA_lf2').set(ask('lgA', 'lf2', { status: 'added' })));
    await cannot(partner.doc('lifeAsks/lgA_lf2').set(ask('lgA', 'lf2', { status: 'notnow' })));
    await cannot(partner.doc('lifeAsks/lgB_lf2x').set(ask('lgB', 'lf2')));                   // the id must be group_person
    await cannot(partner.doc('lifeAsks/lgA_lf2').set(ask('lgB', 'lf2')));
    await cannot(partner.doc('lifeAsks/lgA_lf2').set(ask('lgA', 'lf2', { by: 'lf2' })));      // an extra field
    await cannot(partner.doc('lifeAsks/lgA_lf2').set(ask('lgA', 'lf2', { name: '' })));
    await cannot(partner.doc('lifeAsks/lgA_lf2').set(ask('lgA', 'lf2', { note: 'x'.repeat(301) })));
    await cannot(rosters.doc('lifeAsks/lgA_p05').set(ask('lgA', 'p05', { personId: 'lf2' })));
  });

  await t('life: a Church Partner and an attendee each ask to join a listed group – and so does the fourth person on one sign-in', async () => {
    await can(partner.doc('lifeAsks/lgA_lf2').set(ask('lgA', 'lf2')));
    await can(att.doc('lifeAsks/lgA_lf1').set(ask('lgA', 'lf1', { note: '' })));
    await can(four.doc('lifeAsks/lgA_lf8').set(ask('lgA', 'lf8')));
    await can(partner2.doc('lifeAsks/lgB_lf10').set(ask('lgB', 'lf10')));
    await cannot(partner.doc('lifeAsks/lgA_lf2').set(ask('lgA', 'lf2')));                    // already there: that is an update, and not theirs to make
  });

  await t('life: read – the asker, that group’s leaders, Administrators, Pastors and the church secretary; not another group’s leader or another Church Partner', async () => {
    for (const db of [partner, leader, admin, pastor, sec]) await can(db.doc('lifeAsks/lgA_lf2').get());
    await can(four.doc('lifeAsks/lgA_lf8').get());
    for (const db of [other, partner2, att, rosters, kids]) await cannot(db.doc('lifeAsks/lgA_lf2').get());
    // the lists the app asks for (js/store.js extras)
    await can(partner.collection('lifeAsks').where('personId', '==', 'lf2').get());
    await can(four.collection('lifeAsks').where('personId', '==', 'lf8').get());
    await can(leader.collection('lifeAsks').where('groupId', '==', 'lgA').get());
    await can(admin.collection('lifeAsks').get()); await can(pastor.collection('lifeAsks').get()); await can(sec.collection('lifeAsks').get());
    await cannot(leader.collection('lifeAsks').where('groupId', '==', 'lgB').get());
    await cannot(other.collection('lifeAsks').where('groupId', '==', 'lgA').get());
    await cannot(partner2.collection('lifeAsks').get()); await cannot(leader.collection('lifeAsks').get());
    await cannot(partner.collection('lifeAsks').where('personId', '==', 'lf1').get());
  });

  await t('life: answer – the asker, the church secretary, another group’s leader and anyone else cannot; no other field may change', async () => {
    await cannot(partner.doc('lifeAsks/lgA_lf2').update(answer('added', 'lf2')));
    await cannot(sec.doc('lifeAsks/lgA_lf2').update(answer('notnow', 'lf9')));
    await cannot(other.doc('lifeAsks/lgA_lf2').update(answer('notnow', 'lf4')));
    await cannot(rosters.doc('lifeAsks/lgA_lf2').update(answer('notnow', 'p05')));
    await cannot(leader.doc('lifeAsks/lgA_lf2').update(answer('maybe', 'lf3')));             // only added or not now
    await cannot(leader.doc('lifeAsks/lgA_lf2').update(answer('asked', 'lf3')));
    await cannot(leader.doc('lifeAsks/lgA_lf2').update(answer('notnow', 'p01')));            // "by" is the one answering
    await cannot(leader.doc('lifeAsks/lgA_lf2').update(answer('notnow', 'lf3', { name: 'Someone else' })));
    await cannot(leader.doc('lifeAsks/lgA_lf2').update(answer('notnow', 'lf3', { groupId: 'lgB' })));
    await cannot(leader.doc('lifeAsks/lgA_lf2').update(answer('notnow', 'lf3', { reply: 'x'.repeat(301) })));
  });

  await t('life: answer – that group’s leader, an Administrator and a Pastor set added or not now, with themselves as “by”', async () => {
    await can(leader.doc('lifeAsks/lgA_lf1').update(answer('notnow', 'lf3')));
    await can(admin.doc('lifeAsks/lgA_lf8').update(answer('notnow', 'p01')));
    await can(pastor.doc('lifeAsks/lgA_lf8').update(answer('added', 'p02')));
    await can(other.doc('lifeAsks/lgB_lf10').update(answer('notnow', 'lf4')));
    // "Add to the group": the leader adds the person with the power a leader already has, and marks the request, in one write
    const b = leader.batch();
    b.update(leader.doc('careGroups/lgA'), { memberIds: ['lf3', 'lf2'], names: { lf3: 'A lf3', lf2: 'A lf2' }, updatedAt: 'z' });
    b.update(leader.doc('lifeAsks/lgA_lf2'), answer('added', 'lf3'));
    await can(b.commit());
  });

  await t('life: delete – the asker withdraws; that group’s leaders, Administrators and Pastors remove; nobody else', async () => {
    await seed({ 'lifeAsks/lgB_lf2': ask('lgB', 'lf2'), 'lifeAsks/lgB_lf9': ask('lgB', 'lf9'), 'lifeAsks/lgB_lf1': ask('lgB', 'lf1') });
    for (const db of [sec, leader, partner2, att, rosters, kids]) await cannot(db.doc('lifeAsks/lgB_lf2').delete());
    await can(partner.doc('lifeAsks/lgB_lf2').delete());                                    // withdrawn
    await can(other.doc('lifeAsks/lgB_lf9').delete());                                      // the Thursday group's leader
    await can(admin.doc('lifeAsks/lgB_lf1').delete()); await can(pastor.doc('lifeAsks/lgB_lf10').delete());
    await can(four.doc('lifeAsks/lgA_lf8').delete()); await can(leader.doc('lifeAsks/lgA_lf1').delete());
  });

  /* ---------- the note to the Office ---------- */
  const note = (pid, about, more) => Object.assign({ kind: 'office', groupId: '', audience: '', about, title: 'Asking to join a group', body: 'A ' + pid + ' asked to join Tuesday group',
    fromId: pid, fromName: 'A ' + pid, to: [], deliveredBy: [pid], readBy: [pid], createdAt: '2026-12-16 10:00', updatedAt: '2026-12-16 10:00' }, more);
  // From step 2b of one shape for notes the note is worked out on Administrators' and Pastors' phones from the request (js/notes.js)
  // and never written: the label no longer opens the Office to an attendee who may not write to it, and nobody may send it
  await t('life: the lifeAsk note to the Office is refused (worked out on the Office’s phones); an attendee without “write” still cannot reach the Office', async () => {
    await cannot(att.doc('messages/lfm1').set(note('lf1', 'lifeAsk')));                                     // accepted before step 2b
    await cannot(four.doc('messages/lfm2').set(note('lf8', 'lifeAsk')));                                    // accepted before step 2b
    await cannot(att.doc('messages/lfm3').set(note('lf1', '')));
    await cannot(att.doc('messages/lfm4').set(note('lf1', 'study')));
    await cannot(att.doc('messages/lfm5').set(note('lf1', 'lifeAsk', { kind: 'direct', to: ['p02'] })));
    await cannot(partner.doc('messages/lfm7').set(note('lf2', 'lifeAsk')));                                 // accepted before step 2b
    await can(partner.doc('messages/lfm8').set(note('lf2', '')));                                           // someone who may write to the Office still may
  });

  await seed({ 'settings/church': { churchName: 'Test church', attendeeCan: ['names', 'write', 'board'] } });   // as the members-see-more checks left them
}
