/*
 * Church & Trellis – phone notifications: who may see and change a person's devices, who may queue a nudge, and the one note to the church
 * office (steps push-data-opus and push-leavers; firestore.rules pushTo, pushQueue, and offNote's way "push"; docs/POPIA.md "Phone notifications (push)").
 * One list of checks, run twice: tests/rules.test.mjs (the real rules, on GitHub) and tests/rules-rostering.test.js (their copy).
 * x: as in tests/rules-rostering.mjs, and time(ms): a time that is not the server's. Made-up people and addresses only.
 */
export default async function (x) {
  const { t, can, cannot, user, seed } = x, { admin, pastor, rosters, kids } = x.as, keep = x.keep || (n => n);
  const day = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10), today = day(0), soon = day(5);
  const person = (last, more) => Object.assign({ firstName: 'A', lastName: last, familyRole: 'adult', category: 'Church Partner' }, more);
  const e = (n, month) => 'https://fcm.googleapis.com/fcm/send/made-up_' + n + ':APA91b%2F~x?t=1&u=+|B' + 'k'.repeat(86) + '|' + 'a'.repeat(22) + '|android|' + (month || '2026-12');
  const rec = o => Object.assign({ subs: [e(1)], updatedAt: today + ' 10:00', _at: x.at() }, o);
  await seed({
    'settings/church': { churchName: 'Test church', rosterTeam: ['p01', 'p05'], attendeeCan: ['names', 'write'] },
    'people/n1': person('n1'), 'people/n2': person('n2'), 'people/n3': person('n3'), 'people/n4': person('n4'),
    'roles/n1@example.com': { role: 'member', personId: 'n1' }, 'roles/n2@example.com': { role: 'member', personId: 'n2' },
    'roles/n34@example.com': { role: 'member', personId: 'n3', also: ['n4'] },                    // a couple on one email address
    'roles/pushbot@example.com': { role: 'robot', uid: 'uid-pushbot@example.com' },
    'teams/nteam': { name: 'Welcome', rosteredBy: 'leaders', leaderIds: ['n2'] }, 'rosterConfig/leaders': { by: { nteam: 'n2' }, lastTeam: 'nteam' }, 'rosterConfig/main': { draftsOn: true },
    'positions/npos': { teamId: 'nteam', name: 'Door' }, 'services/nsv': { date: soon, time: '10:00', name: 'Morning' },
    'assignments/na1': { serviceId: 'nsv', positionId: 'npos', personId: 'n1', status: 'accepted', state: 'published', periodId: soon.slice(0, 7), teamId: 'nteam' },
    'assignments/na2': { serviceId: 'nsv', positionId: 'npos', personId: 'n1', status: 'accepted', state: 'draft', periodId: soon.slice(0, 7), teamId: 'nteam' }
  });
  const one = user('n1@example.com'), leader = user('n2@example.com'), pair = user('n34@example.com'), bot = user('pushbot@example.com');

  await t('notifications: a person’s devices and switches are theirs alone – nobody else reads them, not even an Administrator', async () => {
    await can(one.doc('pushTo/n1').get());                                                                       // none yet: asked for, and there is nothing
    await can(one.doc('pushTo/n1').set(rec())); await can(one.doc('pushTo/n1').get());
    await can(one.doc('pushTo/n1').set(rec({ subs: [e(1), e(2)], r: false, m: true, c: false }), { merge: true }));
    for (const db of [leader, pair, kids, rosters, pastor, admin]) {
      await cannot(db.doc('pushTo/n1').get()); await cannot(db.doc('pushTo/n1').set(rec())); await cannot(db.doc('pushTo/n1').set({ c: true }, { merge: true }));
      await cannot(db.collection('pushTo').get()); await cannot(db.collection('pushTo').where('c', '==', false).limit(30).get()); await cannot(db.collection('pushTo').where('__name__', 'in', ['n1']).limit(30).get());
    }
    for (const db of [leader, kids, rosters]) await cannot(db.doc('pushTo/n1').delete());
    await cannot(one.collection('pushTo').get()); await cannot(one.doc('pushTo/n2').set(rec()));
    await can(pair.doc('pushTo/n3').set(rec())); await can(pair.doc('pushTo/n4').set(rec())); await can(pair.doc('pushTo/n4').get());   // a couple: each in their own
    await can(pair.doc('pushTo/n4').delete());                                                                    // a person deletes their own
    await can(admin.doc('pushTo/n3').delete()); await cannot(admin.doc('pushTo/n1').get());                       // a deletion request: without reading it
  });

  await t('notifications: only devices, at most 5, only address letters, only the server’s time', async () => {
    const no = o => cannot(one.doc('pushTo/n1').set(rec(o))), yes = o => can(one.doc('pushTo/n1').set(rec(o)));
    await yes({ subs: [1, 2, 3, 4, 5].map(n => e(n)) }); await no({ subs: [1, 2, 3, 4, 5, 6].map(n => e(n)) });
    await yes({ subs: [] }); await no({ subs: e(1) }); await no({ subs: [7] }); await no({ subs: [{ a: e(1) }] }); await no({ subs: ['Tim'] });
    await cannot(one.doc('pushTo/n1').set({ r: false }));                                                         // always with the list
    for (const bad of [' ', '"', "'", '<', '#', ',x', '|x', '\n', 'é']) await no({ subs: [e(1).replace('made-up', 'made' + bad + 'up')] });
    await no({ subs: [e(1).replace('https', 'http')] }); await no({ subs: [e(1).replace('android', 'Tim is ill')] }); await no({ subs: [e(1, 'December')] });
    await no({ subs: [e('x'.repeat(4000))] }); await yes({ subs: [e('x'.repeat(3000))] });
    for (const k of ['r', 'm', 'c']) { await no({ [k]: 'off' }); await no({ [k]: 0 }); await yes({ [k]: false }); }
    await no({ note: 'words' }); await no({ createdAt: 'x' }); await no({ updatedAt: 'x'.repeat(41) }); await no({ updatedAt: 7 });
    await no({ _at: x.time(Date.now() - 6e4) }); await no({ seen: x.time(Date.now() + 864e5) }); await no({ seen: x.time(Date.now() - 6e4) }); await no({ seen: Date.now() }); await no({ seen: 'now' });
    await yes({ seen: x.at() }); await can(one.doc('pushTo/n1').update({ r: false, _at: x.at() }));              // a later change keeps it
    await can(one.doc('pushTo/n1').update({ seen: x.at(), _at: x.at() })); await cannot(one.doc('pushTo/n1').update({ seen: x.time(Date.now() + 36e5), _at: x.at() }));
  });

  await t('notifications: the robot reads up to 30 by name, takes a dead device off, and changes nothing else', async () => {
    await seed({ 'pushTo/n1': { subs: [e(1), e(2), e(3)], r: false, c: false, updatedAt: 'x' }, 'pushTo/n2': { subs: [e(4)] } });
    await can(bot.doc('pushTo/n1').get());
    await can(bot.collection('pushTo').where('__name__', 'in', ['n1', 'n2']).limit(30).get());
    await cannot(bot.collection('pushTo').get()); await cannot(bot.collection('pushTo').limit(31).get()); await cannot(bot.collection('pushTo').where('__name__', 'in', ['n1', 'n2']).get());
    const no = o => cannot(bot.doc('pushTo/n1').update(o));
    await no({ subs: [e(1), e(2), e(3), e(5)] }); await no({ subs: [e(5)] }); await no({ subs: [e(1), e(1)] }); await no({ subs: [e(2), e(1)] }); await no({ subs: [e(1, '2027-01'), e(2)] }); await no({ subs: 'x' });
    await no({ c: true }); await no({ r: true }); await no({ subs: [e(1)], r: true }); await no({ subs: [e(1)], seen: x.at() }); await no({ updatedAt: 'y' });
    await can(bot.doc('pushTo/n1').update({ subs: [e(1), e(3)] })); await can(bot.doc('pushTo/n1').update({ subs: [] }));
    await cannot(bot.doc('pushTo/n9').set({ subs: [] })); await cannot(bot.doc('pushTo/n1').delete());
  });

  await t('notifications: a nudge is queued only by the message’s own sender, only for the people it went to, only with the message itself, and only the robot reads it', async () => {
    const msg = (o) => Object.assign({ kind: 'people', fromId: 'p01', fromName: keep('A p01'), to: ['n1', 'n2'], title: '', body: 'Hello', audience: '', deliveredBy: [], readBy: [] }, o);
    const q = o => Object.assign({ to: ['n1', 'n2'], due: 0, at: x.at() }, o);
    const both = (db, id, m, note) => { const b = db.batch(); b.set(db.doc('messages/' + id), m); b.set(db.doc('pushQueue/' + id), note); return b.commit(); };
    await cannot(admin.doc('pushQueue/nm0').set(q()));                                                            // no such message
    await can(both(admin, 'nm1', msg(), q()));                                                                    // in the same write
    await cannot(admin.doc('pushQueue/nm1').set(q())); await cannot(admin.doc('pushQueue/nm1').update({ due: 5 }));   // never written again, never changed
    // Only in the write that makes the message (step push-leavers): not after it, and not for an old message
    await can(admin.doc('messages/nm2').set(msg())); await cannot(admin.doc('pushQueue/nm2').set(q()));
    await cannot(both(admin, 'nm2', msg(), q()));                                                                 // nor by sending an old one again
    const later = { showFrom: 1900000000000 }, due = o => q(Object.assign({ due: 1900000000000 }, o));
    for (const bad of [{ to: ['n1'] }, { to: ['n1', 'n2', 'n3'] }, { to: ['n2', 'n1'] }, { to: [] }, { to: 'n1' }, { due: 7 }, { due: 0 }, { at: x.time(Date.now() - 6e4) }, { body: 'Hello' }, { fromId: 'p01' }]) await cannot(both(admin, 'nm3', msg(later), due(bad)));
    for (const db of [one, leader, pair, pastor, rosters]) await cannot(db.doc('pushQueue/nm2').set(q()));         // someone it went to, or anyone else
    await cannot(bot.doc('pushQueue/nm2').set(q()));
    await can(both(admin, 'nm3', msg(later), due()));
    for (const db of [admin, pastor, rosters, one, leader]) { await cannot(db.doc('pushQueue/nm1').get()); await cannot(db.collection('pushQueue').get()); await cannot(db.doc('pushQueue/nm1').delete()); }
    await can(bot.collection('pushQueue').get()); await can(bot.doc('pushQueue/nm1').get()); await can(bot.doc('pushQueue/nm1').delete());
    await cannot(admin.doc('pushQueue/nm1').set(q())); await cannot(both(admin, 'nm1', msg(), q()));             // the robot has deleted it: gone for good
    // A volunteer's answer to a message that reached them
    await can(both(one, 'nr1', msg({ kind: 'direct', fromId: 'n1', fromName: keep('A n1'), to: ['p01'], replyTo: 'nm2' }), q({ to: ['p01'] })));
    await cannot(both(one, 'nr2', msg({ kind: 'people', fromId: 'n1', fromName: keep('A n1'), to: ['n2'] }), q({ to: ['n2'] })));   // a message they may not send takes no note with it
  });

  await t('notifications: a message to the church office leaves a note that names nobody, and no other message can', async () => {
    const msg = (o) => Object.assign({ kind: 'office', fromId: 'n1', fromName: keep('A n1'), to: [], title: '', body: 'Hello', audience: '', deliveredBy: [], readBy: [] }, o);
    const both = (db, id, m, to) => { const b = db.batch(); b.set(db.doc('messages/' + id), m); b.set(db.doc('pushQueue/' + id), { to, due: 0, at: x.at() }); return b.commit(); };
    await can(both(one, 'nof1', msg(), []));
    await cannot(both(one, 'nof2', msg(), ['p01'])); await cannot(both(one, 'nof2', msg(), ['n1']));               // it names nobody: no one can be added to it
    await cannot(both(one, 'nof2', msg({ to: ['p01'] }), ['p01']));                                                // nor to such a message
    await cannot(both(admin, 'nof3', msg({ kind: 'people', fromId: 'p01', fromName: keep('A p01') }), []));        // any other message to nobody is refused, note and all
    await cannot(both(one, 'nof4', msg({ kind: 'direct', replyTo: 'nm3', to: ['p01'] }), []));                     // and one to somebody can't be passed off as the office's
    // Whom the robot may nudge for it (settings.officeReaders, js/store.js officeReadersNow): exactly those who may read it, Administrators and Pastors
    for (const db of [admin, pastor, one]) await can(db.doc('messages/nof1').get());                              // (and its sender)
    for (const db of [rosters, kids, leader, pair]) await cannot(db.doc('messages/nof1').get());
    await cannot(leader.doc('pushQueue/nof1').get()); await can(bot.doc('pushQueue/nof1').get());
  });

  await t('notifications: whoever records that someone has left or died takes their devices off with it, and nobody else’s (step push-leavers)', async () => {
    const dev = id => ({ ['pushTo/' + id]: { subs: [e(1)], c: false } });
    // This Pastor has no "people" tick. Someone still in the church: never
    await seed(Object.assign(dev('n1'), dev('n2'), dev('n3'), dev('n4')));
    for (const id of ['n1', 'n2', 'n3']) await cannot(pastor.doc('pushTo/' + id).delete());
    // The death first and the devices after it, as the app sends them
    await can(pastor.doc('people/n1').set(person('n1', { active: false, category: 'Deceased', appRole: 'none' })));
    for (const db of [pastor, admin, rosters, kids, leader]) { await cannot(db.doc('pushTo/n1').get()); await cannot(db.collection('pushTo').get()); await cannot(db.collection('pushTo').where('__name__', 'in', ['n1']).limit(30).get()); }
    for (const db of [rosters, kids, leader, pair]) await cannot(db.doc('pushTo/n1').delete());                   // a Roster coordinator, Children's ministry, a department's leader, a member
    await cannot(pastor.doc('pushTo/n1').set({ subs: [] })); await cannot(pastor.doc('pushTo/n1').update({ subs: [] })); await cannot(pastor.doc('pushTo/n1').update({ r: false }));
    await cannot(pastor.doc('pushTo/n2').delete());                                                              // one death opens nobody else's record
    await can(pastor.doc('pushTo/n1').delete()); await can(pastor.doc('pushTo/n1').delete());                    // and once more, when there is nothing
    // In one write with the person's record: as it is after the write
    const together = (id, rec1) => { const b = pastor.batch(); b.set(pastor.doc('people/' + id), rec1); b.delete(pastor.doc('pushTo/' + id)); return b.commit(); };
    await cannot(together('n3', person('n3', { mobile: '1' }))); await can(together('n3', person('n3', { active: false, category: 'Former member' })));
    await cannot(together('n3', person('n3')));                                                                   // coming back is not leaving
    // Left, by either sign of it (js/remind.js gone)
    await can(pastor.doc('people/n4').set(person('n4', { category: 'Former member' }))); await can(pastor.doc('pushTo/n4').delete());
    await can(pastor.doc('people/n4').set(person('n4', { active: false }))); await can(pastor.doc('pushTo/n4').delete());
    await can(pastor.doc('people/n4').set(person('n4'))); await cannot(pastor.doc('pushTo/n4').delete());         // back in the church
    await cannot(pastor.doc('pushTo/n99').delete());                                                             // nobody by that name
    // A record that says in so many words that they are here (active: true, as the app writes it): never; and the category alone is enough
    await can(pastor.doc('people/n2').set(person('n2', { active: true }))); await cannot(pastor.doc('pushTo/n2').delete());
    await can(pastor.doc('people/n2').set(person('n2', { active: true, category: 'Deceased' }))); await can(pastor.doc('pushTo/n2').delete());
    await can(pastor.doc('people/n2').set(person('n2', { active: true }))); await cannot(pastor.doc('pushTo/n2').delete());
    // As before: a person their own, an Administrator anybody's
    await seed(dev('n3')); await can(leader.doc('pushTo/n2').delete()); await can(admin.doc('pushTo/n3').delete());
    await seed({ 'people/n1': person('n1'), 'people/n2': person('n2'), 'people/n3': person('n3'), 'people/n4': person('n4') });
  });

  await t('notifications: the church office is told once a day when the serving ones stop – never anything about the other switches', async () => {
    const off = o => Object.assign({ kind: 'roster', roster: 'remindoff', turns: ['na1'], fromId: 'n1', fromName: keep('A n1'), to: ['p01', 'p05'], title: '', audience: '', body: 'made up', deliveredBy: [], readBy: [] }, o);
    const id = 'messages/ro_push_n1_' + today, note = one.doc(id);
    await can(admin.doc('pushTo/n1').delete()); await cannot(note.set(off()));                                     // no record at all: nothing was switched off
    await seed({ 'pushTo/n1': { subs: [e(1)] } }); await cannot(note.set(off()));                                 // still on
    await seed({ 'pushTo/n1': { subs: [e(1)], m: false, c: false } }); await cannot(note.set(off()));             // the other two switches say nothing here
    await seed({ 'pushTo/n1': { subs: [e(1)], r: false } });
    await cannot(note.set(off({ to: ['p01', 'n2'] }))); await cannot(note.set(off({ turns: ['na2'] }))); await cannot(one.doc('messages/ro_push_n1_' + day(-1)).set(off())); await cannot(one.doc('messages/ro_push_n2_' + today).set(off()));
    for (const w of ['care', 'c', 'm', 'pushx']) await cannot(one.doc('messages/ro_' + w + '_n1_' + today).set(off()));
    await cannot(leader.doc(id).set(off())); await cannot(leader.doc(id).set(off({ fromId: 'n2', fromName: keep('A n2') })));
    await can(note.set(off())); await cannot(note.set(off({ body: 'again' })));                                   // once a day
    await can(admin.doc(id).delete());
    await seed({ 'pushTo/n1': { subs: [] } }); await can(note.set(off()));                                        // the last device has gone
    // Email and SMS as before: their own choice decides, whatever the devices say
    await seed({ 'remindPrefs/n1': { email: true, sms: true } }); await cannot(one.doc('messages/ro_email_n1_' + today).set(off())); await cannot(one.doc('messages/ro_sms_n1_' + today).set(off()));
    await seed({ 'remindPrefs/n1': { email: false, sms: false } }); await can(one.doc('messages/ro_email_n1_' + today).set(off())); await can(one.doc('messages/ro_sms_n1_' + today).set(off()));
  });

  await t('notifications: a nudge’s claim and an email’s claim for the same reminder both stand', async () => {
    const n = o => Object.assign({ personId: 'n1', teamId: 'nteam', date: soon, mail: ['pfirst:n1'], sms: [], fail: [], v: 1 }, o), at = bot.doc('turnReminders/na1');
    await can(at.set(n())); await cannot(at.set(n()));                                                            // the same nudge again: refused
    await can(at.set(n({ mail: ['pfirst:n1', 'first:n1'], v: 2 }))); await cannot(at.set(n({ mail: ['first:n1'], v: 3 })));   // the email too; and nothing comes off
    await can(at.set(n({ mail: ['pfirst:n1', 'first:n1', 'plast:n1', 'pday:n1', 'pask:n2'], fail: ['plast:n1:push'], v: 3 })));
  });
}
