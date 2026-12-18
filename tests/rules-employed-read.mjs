/*
 * Church & Trellis – the employed mark on a person's card (people/{id}.employed): the Architect's own requests, from the second read
 * of pull request 608 (step T8b-2, 18 Dec 2026; docs/architecture/handover/roster-conflicts-design.md section 3). Written separately
 * from the builder's checks in tests/rules-employed.mjs, with its own made-up people, so the two can't share a blind spot.
 * No rule was changed for the mark: the line that lets a person correct their own record doesn't name it.
 * Run twice, like tests/rules-rostering.mjs:
 *   tests/rules.test.mjs             against Google's Firestore emulator (the real rules; on GitHub)
 *   tests/rules-rostering.test.js    against tests/fake-firebase.js (the copy the browser test uses; a quick test)
 * x: as tests/rules-rostering.mjs, with del (FieldValue.delete) and at (the database's own time). It seeds only its own records (ids starting "kq").
 */
export default async function (x) {
  const { t, can, cannot, user, seed, del, at } = x, { admin, pastor, rosters, kids } = x.as;
  const person = (first, more) => Object.assign({ firstName: first, lastName: 'Made-up', familyRole: 'adult', category: 'Church Partner', mobile: '080 000 0000', active: true }, more);
  const docs = {
    'people/kqe': person('Esther', { category: 'Staff', employed: true, serveDouble: true }),   // employed, with ordinary access
    'people/kqv': person('Vuyo'),                                                // a volunteer
    'people/kqt': person('Tumi', { category: 'Attender' }),                      // an attendee
    'people/kql': person('Lwazi'),                                               // leads Sound, which its leaders roster; Esther and Vuyo are on its list
    'people/kqc': person('Child', { familyRole: 'child' }),
    'people/kq1': person('One'), 'people/kq2': person('Two'), 'people/kq3': person('Three'),
    'people/kq4': person('Four', { category: 'Staff', employed: true }),         // the fourth on a shared sign-in is employed
    'people/kqn': person('Nandi'),                                               // has a record, and a sign-in with no access-list entry
    'people/kqp': person('Petrus'),                                              // a Pastor with no ticks
    'people/kqs': person('Stamped', { category: 'Staff', employed: true }),      // employed, no sign-in
    'teams/kqsnd': { name: 'Sound', rosteredBy: 'leaders', leaderIds: ['kql'] },
    'teamPools/kqsnd': { ids: ['kql', 'kqe', 'kqv'], people: [{ id: 'kqe', n: 'Esther M.', s: true }, { id: 'kqv', n: 'Vuyo M.' }, { id: 'kql', n: 'Lwazi M.' }], skills: [], away: [], groups: [] }
  };
  const role = (email, personId, more) => { docs['roles/' + email] = Object.assign({ role: 'member', personId }, more); };
  role('kq-esther@example.com', 'kqe');
  role('kq-vuyo@example.com', 'kqv');
  role('kq-tumi@example.com', 'kqt');
  role('kq-lwazi@example.com', 'kql');
  role('kq-four@example.com', 'kq1', { also: ['kq2', 'kq3', 'kq4'] });
  role('kq-petrus@example.com', 'kqp', { role: 'pastor' });
  await seed(docs);
  const esther = user('kq-esther@example.com'), vuyo = user('kq-vuyo@example.com'), tumi = user('kq-tumi@example.com'), lwazi = user('kq-lwazi@example.com'),
    four = user('kq-four@example.com'), petrus = user('kq-petrus@example.com'), nandi = user('kq-nandi@example.com');
  const P = (db, id) => db.doc('people/' + id);

  await t('employed (the second read): nobody puts the mark on their own record', async () => {
    for (const v of [true, false, 'yes', 'true', 1, 0, null, [], {}, [true], { on: true }]) await cannot(P(vuyo, 'kqv').update({ employed: v }));
    await cannot(P(vuyo, 'kqv').update({ employed: true, mobile: '081 000 0001' }));          // not beside an allowed correction
    await cannot(P(vuyo, 'kqv').update({ employed: true, serveMany: true, updatedAt: 'a' }));  // nor beside their own tick
    await cannot(P(vuyo, 'kqv').update({ employed: true, serveDouble: false }));
    await cannot(P(vuyo, 'kqv').update({ employed: true, _at: at() }));                        // nor with the database's time on it
    await cannot(P(vuyo, 'kqv').set(person('Vuyo', { employed: true })));                      // nor by sending the whole card again
    await cannot(P(vuyo, 'kqv').set({ employed: true }, { merge: true }));
    const b = vuyo.batch(); b.update(P(vuyo, 'kqv'), { mobile: '081 000 0002' }); b.update(P(vuyo, 'kqv'), { employed: true });
    await cannot(b.commit());                                                                  // nor hidden in one write with an allowed correction
    await cannot(P(tumi, 'kqt').update({ employed: true }));                                   // an attendee
    await cannot(P(lwazi, 'kql').update({ employed: true }));                                  // a department's leader
    for (const id of ['kq1', 'kq2', 'kq3']) await cannot(P(four, id).update({ employed: true }));   // each of those who share a sign-in
    await cannot(P(nandi, 'kqn').update({ employed: true }));                                  // a sign-in with no access-list entry
    await cannot(P(vuyo, 'kqnew').set(person('New', { employed: true })));                     // and no new record
  });

  await t('employed (the second read): nobody takes the mark off their own record', async () => {
    for (const v of [false, 'no', 0, null, [], {}]) await cannot(P(esther, 'kqe').update({ employed: v }));
    await cannot(P(esther, 'kqe').update({ employed: del() }));
    await cannot(P(esther, 'kqe').update({ employed: del(), mobile: '081 000 0003' }));
    await cannot(P(esther, 'kqe').update({ employed: del(), serveDouble: false }));            // not beside taking themselves off happy to cover
    await cannot(P(esther, 'kqe').update({ employed: del(), _at: at() }));
    await cannot(P(esther, 'kqe').set(person('Esther', { category: 'Staff', serveDouble: true })));   // the whole card again, without the mark
    await cannot(P(esther, 'kqe').set({ employed: false }, { merge: true }));
    const b = esther.batch(); b.update(P(esther, 'kqe'), { serveMany: true }); b.update(P(esther, 'kqe'), { employed: del() });
    await cannot(b.commit());
    await cannot(P(four, 'kq4').update({ employed: del() }));                                  // the employed one of four on a sign-in
    await cannot(P(four, 'kq4').update({ employed: false, serveMany: true }));
  });

  await t('employed (the second read): a person who carries the mark still corrects everything they could before', async () => {
    await can(P(esther, 'kqe').update({ firstName: 'Essie' }));
    await can(P(esther, 'kqe').update({ lastName: 'Made-up', preferredName: 'Es', email: 'kq-esther@example.com', mobile: '081 000 0004', photo: 'x', appFirstSeen: '2026-12-18', updatedAt: 'b' }));
    await can(P(esther, 'kqe').update({ serveMany: true }));
    await can(P(esther, 'kqe').update({ serveMany: false, serveDouble: false }));              // and takes themselves off happy to cover
    await cannot(P(esther, 'kqe').update({ serveDouble: true }));                              // never back on
    await can(P(esther, 'kqe').update({ employed: true, mobile: '081 000 0005' }));            // the mark sent as it already is: nothing changed
    await can(P(four, 'kq4').update({ mobile: '081 000 0006', serveMany: true }));             // the fourth on a shared sign-in the same
    await can(P(four, 'kq1').update({ serveMany: true }));
  });

  await t('employed (the second read): nobody sets or clears it on another person’s record', async () => {
    for (const db of [vuyo, esther, tumi, lwazi, four, nandi, rosters, kids]) {
      await cannot(P(db, 'kqs').update({ employed: false }));
      await cannot(P(db, 'kqs').update({ employed: del() }));
      await cannot(P(db, 'kqp').update({ employed: true }));
    }
    await cannot(P(lwazi, 'kqe').update({ employed: del() }));                                 // a department's leader, about someone on their list
    await cannot(P(lwazi, 'kqv').update({ employed: true }));
    await cannot(P(kids, 'kqc').update({ photo: 'x', employed: true }));                       // Children's ministry: a child's photo only, as before
    await can(P(kids, 'kqc').update({ photo: 'x', updatedAt: 'c' }));
    await cannot(P(rosters, 'kqv').update({ employed: true, _at: at() }));
    await cannot(P(rosters, 'kqs').set(person('Stamped', { category: 'Staff' })));             // a Roster coordinator sends the whole card without it
  });

  await t('employed (the second read): an Administrator and a Pastor keep it – with only the mark and the time in the request, as a quiet sweep would send it', async () => {
    await can(P(admin, 'kqv').update({ employed: true, _at: at() }));
    await can(P(admin, 'kqv').update({ employed: del(), _at: at() }));
    await can(P(petrus, 'kqs').update({ employed: del(), _at: at() }));                        // a Pastor with no ticks
    await can(P(petrus, 'kqs').update({ employed: true, _at: at() }));
    await can(P(pastor, 'kqn').update({ employed: true, _at: at() }));
    await can(P(pastor, 'kqn').update({ employed: del(), _at: at() }));
    await cannot(P(admin, 'kqgone').update({ employed: true, _at: at() }).then(() => true, e => { if (e.code === 'not-found') { const d = new Error('no such card'); d.code = 'permission-denied'; throw d; } throw e; }));   // a card that is gone is not made again
  });

  await t('employed (the second read): who reads the mark – the church office on the card, a department’s leader only as “s” on its list', async () => {
    await can(P(rosters, 'kqs').get());
    await can(P(kids, 'kqs').get());
    await can(P(four, 'kq4').get());                                                           // their own
    await cannot(P(vuyo, 'kqs').get());
    await cannot(P(tumi, 'kqs').get());
    await cannot(P(lwazi, 'kqe').get());                                                       // the leader does not read the card of someone on their list…
    await can(lwazi.doc('teamPools/kqsnd').get());                                             // …only the list, with its "s"
    await cannot(lwazi.doc('teamPools/kqsnd').update({ people: [{ id: 'kqv', n: 'Vuyo M.', s: true }] }));
    await cannot(vuyo.doc('teamPools/kqsnd').get());                                           // and nobody else on the list reads it
    await cannot(P(nandi, 'kqs').get());
  });
}
