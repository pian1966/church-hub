/*
 * Church & Trellis – Find a Midweek Group, and asking to join (decided 16 Dec 2026; step find-midweek-group).
 * The list of groups (settings/lifeList) and the requests (lifeAsks/{groupId_personId}).
 * One list of checks, run twice so firestore.rules and its copy can't drift apart:
 *   tests/rules.test.mjs        against Google's Firestore emulator (the real rules; on GitHub)
 *   tests/rules-life.test.js    against tests/fake-firebase.js (the copy the browser test uses; a quick test)
 *
 * x: { t(name, fn), can(promise), cannot(promise), user(email) → a database as that person, seed({ path: data }) without rules,
 *      as: { admin, pastor, rosters, kids } }. Made-up people only.
 */
export default async function (x) {
  const { t, can, cannot, user, seed } = x, { admin, pastor, rosters, kids } = x.as;
  const person = (last, cat) => ({ firstName: 'A', lastName: last, familyRole: 'adult', category: cat || 'Church Partner' });
  // The list as Administrators' and Pastors' apps write it (js/care.js listOf). A group at the host's home carries the town only.
  const entry = (name, where) => ({ name, day: 2, time: '19:00', freq: 'weekly', where: where || { home: true, town: 'Howick' }, leaders: 'A pl1' });
  const theList = { groups: { lgA: entry('Tuesday study'), lgB: entry('Hilton group', { place: 'The church hall', address: '1 Main Road, Howick' }) }, updatedAt: 'x' };
  const church = { churchName: 'Test church', attendeeCan: ['names'], secretaryIds: ['pl5'] };   // "write" is NOT ticked: attendees may not write to the Office
  const ask = (gid, pid, o) => Object.assign({ groupId: gid, personId: pid, name: 'A ' + pid, note: 'I live nearby', status: 'asked', createdAt: 'x' }, o);
  const note = (pid) => ({ kind: 'office', groupId: '', audience: '', about: 'lifeAsk', title: 'Asked to join a Midweek Group',
    body: 'A ' + pid + ' asked to join Tuesday study', fromId: pid, fromName: 'A ' + pid, to: [], deliveredBy: [pid], readBy: [pid] });

  await seed({
    'settings/church': church,
    'settings/lifeList': theList,
    'people/pl1': person('pl1'), 'people/pl2': person('pl2'), 'people/pl3': person('pl3', 'Attender'), 'people/pl4': person('pl4'),
    'people/pl5': person('pl5', 'Staff'), 'people/pl6': person('pl6', 'Attender'), 'people/pl7': person('pl7', 'Attender'),
    'people/pl8': person('pl8', 'Attender'), 'people/pl9': person('pl9', 'Attender'), 'people/pl10': person('pl10'),
    'roles/llead@example.com': { role: 'member', personId: 'pl1' },      // leads the Tuesday study (lgA)
    'roles/lpartner@example.com': { role: 'member', personId: 'pl2' },   // a Church Partner, in no group
    'roles/latt@example.com': { role: 'member', personId: 'pl3' },       // an attendee
    'roles/lother@example.com': { role: 'member', personId: 'pl4' },     // leads another Midweek Group (lgB)
    'roles/lsec@example.com': { role: 'member', personId: 'pl5' },       // the church secretary
    'roles/lfour@example.com': { role: 'member', personId: 'pl6', also: ['pl7', 'pl8', 'pl9'] },   // four on one sign-in: the most look-ups
    'roles/lelse@example.com': { role: 'member', personId: 'pl10' },     // another Church Partner, in no group
    'careGroups/lgA': { type: 'life', name: 'Tuesday study', leaderIds: ['pl1'], memberIds: ['pl1'], names: { pl1: 'A pl1' }, listed: true },
    'careGroups/lgB': { type: 'life', name: 'Hilton group', leaderIds: ['pl4'], memberIds: ['pl4'], names: { pl4: 'A pl4' }, listed: true },
    'careGroups/lgC': { type: 'life', name: 'Quiet group', leaderIds: ['pl1'], memberIds: ['pl1'], names: { pl1: 'A pl1' } },   // never switched on
    'careGroups/cgA': { name: 'Howick care', leaderIds: ['pl1'], memberIds: ['pl1'], names: { pl1: 'A pl1' } }                  // a Care Group, not a Midweek Group
  });
  const lead = user('llead@example.com'), partner = user('lpartner@example.com'), att = user('latt@example.com');
  const other = user('lother@example.com'), sec = user('lsec@example.com'), four = user('lfour@example.com'), someone = user('lelse@example.com');
  const fresh = () => seed({ 'lifeAsks/lgA_pl2': ask('lgA', 'pl2'), 'lifeAsks/lgA_pl3': ask('lgA', 'pl3'), 'lifeAsks/lgB_pl2': ask('lgB', 'pl2') });

  /* ---------- the list ---------- */
  await t('find a group: everyone who signs in reads the list – an attendee, a Church Partner and a group leader', async () => {
    for (const d of [att, partner, lead, other, sec, four, someone]) await can(d.doc('settings/lifeList').get());
    for (const r of ['admin', 'pastor', 'rosters', 'kids']) await can(x.as[r].doc('settings/lifeList').get());
  });

  await t('find a group: Administrators and Pastors write the list – nobody else, and no extra field', async () => {
    await can(admin.doc('settings/lifeList').set(theList));
    await can(pastor.doc('settings/lifeList').set(theList));
    for (const d of [lead, partner, att, other, sec, four, rosters, kids]) await cannot(d.doc('settings/lifeList').set(theList));
    // The new line is what lets a Pastor's app write it, so the shape is checked as a Pastor: an Administrator may already
    // write any of the church's settings records with any fields (firestore.rules settings).
    await cannot(pastor.doc('settings/lifeList').set({ groups: theList.groups, updatedAt: 'x', extra: 1 }));
    await cannot(pastor.doc('settings/lifeList').set({ groups: 'not a map', updatedAt: 'x' }));
    await seed({ 'settings/lifeList': theList });
  });

  await t('find a group: a Midweek Group’s leader switches their own group on – not another group, and not a Care Group', async () => {
    await can(lead.doc('careGroups/lgC').update({ listed: true, updatedAt: 'z' }));
    await can(lead.doc('careGroups/lgC').update({ listed: false, updatedAt: 'z' }));
    await cannot(lead.doc('careGroups/lgB').update({ listed: true, updatedAt: 'z' }));     // another leader's group
    await cannot(lead.doc('careGroups/cgA').update({ listed: true, updatedAt: 'z' }));     // a Care Group is never in Find a group
    await cannot(other.doc('careGroups/lgA').update({ listed: false, updatedAt: 'z' }));
  });

  /* ---------- asking to join ----------
   * The refused checks come first, while none of these requests exists yet: a "set" over one that is already there is an
   * update, which only whoever may answer it may do - so it would be refused by a different rule and prove nothing.
   */
  await t('ask to join: refused – a group not in the list, someone else’s name, another status, an id that doesn’t match', async () => {
    await cannot(partner.doc('lifeAsks/lgC_pl2').set(ask('lgC', 'pl2')));                  // switched off, so not in the list
    await cannot(partner.doc('lifeAsks/cgA_pl2').set(ask('cgA', 'pl2')));                  // a Care Group
    await cannot(partner.doc('lifeAsks/lgA_pl3').set(ask('lgA', 'pl3')));                  // in someone else's name
    await cannot(partner.doc('lifeAsks/lgA_pl2').set(ask('lgA', 'pl2', { status: 'added' })));
    await cannot(partner.doc('lifeAsks/lgA_pl2').set(ask('lgA', 'pl2', { status: 'notnow' })));
    await cannot(partner.doc('lifeAsks/lgB_pl2').set(ask('lgA', 'pl2')));                  // the id doesn't match the group and the person
    await cannot(partner.doc('lifeAsks/lgA_pl2').set(ask('lgA', 'pl2', { name: '' })));
    await cannot(partner.doc('lifeAsks/lgA_pl2').set(ask('lgA', 'pl2', { note: 'x'.repeat(301) })));
    await cannot(partner.doc('lifeAsks/lgA_pl2').set(ask('lgA', 'pl2', { extra: 1 })));
  });

  await t('ask to join: a Church Partner, an attendee and the fourth person on one sign-in each ask', async () => {
    await can(partner.doc('lifeAsks/lgA_pl2').set(ask('lgA', 'pl2')));
    await can(att.doc('lifeAsks/lgA_pl3').set(ask('lgA', 'pl3', { note: '' })));
    await can(four.doc('lifeAsks/lgA_pl9').set(ask('lgA', 'pl9')));                        // the fourth person: the most look-ups
    await can(partner.doc('lifeAsks/lgB_pl2').set(ask('lgB', 'pl2')));
  });

  await t('ask to join: read by the asker, that group’s leaders, the office and the church secretary – nobody else', async () => {
    await fresh();
    for (const d of [partner, lead, admin, pastor, sec]) await can(d.doc('lifeAsks/lgA_pl2').get());
    await cannot(other.doc('lifeAsks/lgA_pl2').get());                                     // another group's leader
    await cannot(someone.doc('lifeAsks/lgA_pl2').get());                                   // another Church Partner
    await cannot(att.doc('lifeAsks/lgA_pl2').get());
    await can(att.doc('lifeAsks/lgA_pl3').get());                                          // their own
    await can(other.doc('lifeAsks/lgB_pl2').get());                                        // their own group's
  });

  await t('ask to join: answered by that group’s leader, an Administrator and a Pastor – never the asker or the secretary', async () => {
    await fresh();
    await can(lead.doc('lifeAsks/lgA_pl2').update({ status: 'added', reply: '', by: 'pl1', updatedAt: 'z' }));
    await fresh();
    await can(admin.doc('lifeAsks/lgA_pl2').update({ status: 'notnow', reply: 'We are full just now – may we come back to you?', by: 'p01', updatedAt: 'z' }));
    await fresh();
    await can(pastor.doc('lifeAsks/lgA_pl2').update({ status: 'added', reply: '', by: 'p02', updatedAt: 'z' }));
    await fresh();
    await cannot(partner.doc('lifeAsks/lgA_pl2').update({ status: 'added', reply: '', by: 'pl2', updatedAt: 'z' }));   // the asker
    await cannot(sec.doc('lifeAsks/lgA_pl2').update({ status: 'added', reply: '', by: 'pl5', updatedAt: 'z' }));       // the church secretary only reads
    await cannot(other.doc('lifeAsks/lgA_pl2').update({ status: 'added', reply: '', by: 'pl4', updatedAt: 'z' }));     // another group's leader
  });

  await t('ask to join: the answer says who gave it, only added or not now, and changes nothing else', async () => {
    await fresh();
    await cannot(lead.doc('lifeAsks/lgA_pl2').update({ status: 'added', reply: '', by: 'pl2', updatedAt: 'z' }));      // by must be themselves
    await cannot(lead.doc('lifeAsks/lgA_pl2').update({ status: 'asked', reply: '', by: 'pl1', updatedAt: 'z' }));
    await cannot(lead.doc('lifeAsks/lgA_pl2').update({ status: 'maybe', reply: '', by: 'pl1', updatedAt: 'z' }));
    await cannot(lead.doc('lifeAsks/lgA_pl2').update({ status: 'added', reply: 'x'.repeat(301), by: 'pl1', updatedAt: 'z' }));
    await cannot(lead.doc('lifeAsks/lgA_pl2').update({ status: 'added', by: 'pl1', note: 'changed', updatedAt: 'z' }));
    await cannot(lead.doc('lifeAsks/lgA_pl2').update({ status: 'added', by: 'pl1', personId: 'pl3', updatedAt: 'z' }));
    await cannot(lead.doc('lifeAsks/lgA_pl2').update({ status: 'added', by: 'pl1', groupId: 'lgB', updatedAt: 'z' }));
  });

  await t('ask to join: withdrawn by the asker, or deleted by the group’s leaders, Administrators and Pastors', async () => {
    await fresh(); await can(partner.doc('lifeAsks/lgA_pl2').delete());
    await fresh(); await can(lead.doc('lifeAsks/lgA_pl2').delete());
    await fresh(); await can(admin.doc('lifeAsks/lgA_pl2').delete());
    await fresh(); await can(pastor.doc('lifeAsks/lgA_pl2').delete());
    await fresh();
    await cannot(other.doc('lifeAsks/lgA_pl2').delete());
    await cannot(sec.doc('lifeAsks/lgA_pl2').delete());
    await cannot(someone.doc('lifeAsks/lgA_pl2').delete());
  });

  /* ---------- the note to the Office ---------- */
  await t('ask to join: an attendee who may not write to the Office still sends this one note – and no other', async () => {
    await can(att.doc('messages/lfn1').set(note('pl3')));
    await can(four.doc('messages/lfn2').set(note('pl6')));
    const plain = Object.assign({}, note('pl3')); delete plain.about;
    await cannot(att.doc('messages/lfn3').set(Object.assign({}, plain, { title: '', body: 'Please call me' })));   // any other message to the Office
    await cannot(four.doc('messages/lfn4').set(Object.assign({}, plain, { fromId: 'pl6', fromName: 'A pl6', deliveredBy: ['pl6'], readBy: ['pl6'], title: '', body: 'Hello' })));
    await cannot(att.doc('messages/lfn5').set(Object.assign({}, note('pl3'), { kind: 'life', groupId: 'lgA', to: ['pl1'] })));   // never to a group they are not in
  });
}
