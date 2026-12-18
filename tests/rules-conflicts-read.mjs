/*
 * Church & Trellis – roster conflicts (step T8a): the Architect's own requests, from the read of pull request 608
 * (step T8b, 18 Dec 2026; docs/architecture/handover/roster-conflicts-design.md sections 3 and 5). Written separately from the
 * builder's checks in tests/rules.test.mjs (tests 20 to 23), with its own made-up people, so the two can't share a blind spot.
 * Run twice, like tests/rules-rostering.mjs:
 *   tests/rules.test.mjs             against Google's Firestore emulator (the real rules; on GitHub)
 *   tests/rules-rostering.test.js    against tests/fake-firebase.js (the copy the browser test uses; a quick test)
 * x: as tests/rules-rostering.mjs, with del (FieldValue.delete). It seeds only its own records (ids starting "k").
 */
export default async function (x) {
  const { t, can, cannot, user, seed, del } = x, { admin, pastor, rosters, kids } = x.as;
  const person = (id, first, more) => Object.assign({ firstName: first, lastName: 'Made-up', familyRole: 'adult', category: 'Church Partner', mobile: '080 000 0000' }, more);
  const docs = {
    'people/kga': person('kga', 'Gary'),                                 // a volunteer who has Administrator access and leads a department
    'people/kbe': person('kbe', 'Ben', { staff: { type: 'Staff' }, category: 'Staff' }),   // employed, with ordinary access
    'people/kma': person('kma', 'Mary'),                                 // a volunteer
    'people/kat': person('kat', 'Thabo', { category: 'Attender' }),      // an attendee
    'people/kle': person('kle', 'Lindiwe'),                              // leads Music, which its leaders roster; Mary is on its list
    'people/kol': person('kol', 'Olga', { noCelebrate: true, quiet: true }),   // a record from before 28 Nov 2026
    'people/kch': person('kch', 'Child', { familyRole: 'child' }),
    'people/kx1': person('kx1', 'One'), 'people/kx2': person('kx2', 'Two'), 'people/kx3': person('kx3', 'Three'),
    'people/kx4': person('kx4', 'Four', { serveDouble: true }),
    'people/kno': person('kno', 'Nomsa'),                                // has a record, and a sign-in with no access-list entry
    'people/kp1': person('kp1', 'Pieter'),                               // a Pastor with no ticks
    'teams/kmus': { name: 'Music', rosteredBy: 'leaders', leaderIds: ['kle'] },
    'teamPools/kmus': { ids: ['kle', 'kma'], people: [{ id: 'kma', n: 'Mary M.' }, { id: 'kle', n: 'Lindiwe M.' }], skills: [], away: [], groups: [] },
    'positions/ktea': { teamId: 'kmus', name: 'Tea duty' }, 'positions/kdru': { teamId: 'kmus', name: 'Drums' }
  };
  const role = (email, personId, more) => { docs['roles/' + email] = Object.assign({ role: 'member', personId }, more); };
  role('k-gary@example.com', 'kga', { role: 'admin' });
  role('k-ben@example.com', 'kbe');
  role('k-mary@example.com', 'kma');
  role('k-thabo@example.com', 'kat');
  role('k-lindiwe@example.com', 'kle');
  role('k-olga@example.com', 'kol');
  role('k-four@example.com', 'kx1', { also: ['kx2', 'kx3', 'kx4'] });           // four on one sign-in (the most the app allows)
  role('k-pieter@example.com', 'kp1', { role: 'pastor' });
  await seed(docs);
  const gary = user('k-gary@example.com'), ben = user('k-ben@example.com'), mary = user('k-mary@example.com'), thabo = user('k-thabo@example.com'),
    lindiwe = user('k-lindiwe@example.com'), olga = user('k-olga@example.com'), four = user('k-four@example.com'), pieter = user('k-pieter@example.com'),
    nomsa = user('k-nomsa@example.com');
  const P = (db, id) => db.doc('people/' + id);

  await t('conflicts (the read): a person sets and clears "more than one service a day" on their own record', async () => {
    await can(P(mary, 'kma').update({ serveMany: true }));
    await can(P(mary, 'kma').update({ serveMany: true, updatedAt: 'a' }));       // saying yes again
    await can(P(mary, 'kma').update({ serveMany: false, updatedAt: 'b' }));
    await can(P(mary, 'kma').update({ serveMany: true }));
    await can(P(mary, 'kma').update({ serveMany: del() }));                      // taking the box away is a no
    await can(P(ben, 'kbe').update({ serveMany: true }));                        // staff may tick it too (it changes nothing for them)
    await can(P(thabo, 'kat').update({ serveMany: true }));                      // an attendee, on their own record
    for (const bad of ['yes', 'true', 1, 0, null, [], {}, ['a'], { on: true }]) await cannot(P(mary, 'kma').update({ serveMany: bad }));
    await cannot(P(mary, 'kma').update({ serveMany: true, category: 'Staff' }));   // not as cover for something else
    await cannot(P(mary, 'kma').update({ serveMany: true, staff: { type: 'Staff' } }));   // nobody makes themselves employed staff
    await cannot(P(mary, 'kma').update({ staff: { type: 'Staff' } }));
    await cannot(P(ben, 'kbe').update({ staff: del() }));
  });

  await t('conflicts (the read): nobody puts themselves on happy to cover', async () => {
    await cannot(P(mary, 'kma').update({ serveDouble: true }));                  // missing to true
    await cannot(P(mary, 'kma').update({ serveDouble: true, mobile: '081 000 0001' }));
    await cannot(P(mary, 'kma').update({ serveDouble: true, serveMany: true }));
    for (const bad of ['yes', 'true', 1, null, [], {}, [true], { on: true }]) await cannot(P(mary, 'kma').update({ serveDouble: bad }));
    await cannot(P(mary, 'kma').set(person('kma', 'Mary', { serveDouble: true })));   // nor by sending the whole record again
    await cannot(P(mary, 'kma').set({ serveDouble: true }, { merge: true }));
    await can(P(mary, 'kma').update({ serveDouble: false }));                    // missing to false: a no is always allowed
    await cannot(P(mary, 'kma').update({ serveDouble: true }));                  // false to true
    await can(P(mary, 'kma').update({ serveDouble: del() }));
    await cannot(P(ben, 'kbe').update({ serveDouble: true }));                   // nor staff
    await cannot(P(thabo, 'kat').update({ serveDouble: true }));                 // nor an attendee
    await cannot(P(lindiwe, 'kle').update({ serveDouble: true }));               // nor a department's leader, for themselves
    const b = mary.batch(); b.update(P(mary, 'kma'), { mobile: '081 000 0002' }); b.update(P(mary, 'kma'), { serveDouble: true });
    await cannot(b.commit());                                                    // nor hidden in one write with an allowed correction
  });

  await t('conflicts (the read): an Administrator lists someone; that person keeps it or takes themselves off, and can never get back on', async () => {
    await can(P(admin, 'kma').update({ serveDouble: true }));
    await can(P(mary, 'kma').update({ mobile: '081 000 0003' }));                // another correction leaves it as it was
    await can(P(mary, 'kma').update({ serveDouble: true, serveMany: true, preferredName: 'May' }));   // sending the same value is no change
    await cannot(P(mary, 'kma').update({ serveDouble: 'yes' }));
    await cannot(P(mary, 'kma').update({ serveDouble: null }));
    await can(P(mary, 'kma').update({ serveDouble: false, updatedAt: 'c' }));    // Take me off
    await cannot(P(mary, 'kma').update({ serveDouble: true, updatedAt: 'd' }));  // "Undo" by the person is refused
    await can(P(admin, 'kma').update({ serveDouble: true }));                    // an Administrator puts them back
    await can(P(mary, 'kma').update({ serveDouble: del() }));                    // taking the box away is also taking themselves off
    await cannot(P(mary, 'kma').update({ serveDouble: true }));
    await can(P(admin, 'kma').update({ serveDouble: 'yes' }));                   // an odd value an Administrator's hand-made request left
    await can(P(mary, 'kma').update({ serveDouble: 'yes', mobile: '081 000 0004' }));   // …can be kept
    await cannot(P(mary, 'kma').update({ serveDouble: true }));                  // …not turned into a yes
    await can(P(mary, 'kma').update({ serveDouble: false }));                    // …and can be cleared
    await can(P(gary, 'kga').update({ serveDouble: true }));                     // an Administrator lists anyone, themselves included
    await can(P(gary, 'kma').update({ serveDouble: true, serveMany: false }));
    await can(P(pieter, 'kma').update({ serveDouble: false }));                  // Pastors change a person's record, as before
    await can(P(pieter, 'kma').update({ serveDouble: true, serveMany: true }));
  });

  await t('conflicts (the read): nobody touches either box on another person’s record', async () => {
    for (const db of [mary, ben, thabo, lindiwe, four, rosters, kids, nomsa]) {
      await cannot(P(db, 'kol').update({ serveMany: true }));
      await cannot(P(db, 'kga').update({ serveDouble: false }));
      await cannot(P(db, 'kga').update({ serveDouble: true }));
    }
    await cannot(P(olga, 'kga').update({ serveDouble: false }));
    await cannot(P(lindiwe, 'kma').update({ serveMany: false }));                // a department's leader, for someone on their list
    await cannot(P(lindiwe, 'kma').update({ serveDouble: false }));
    await cannot(P(kids, 'kch').update({ serveMany: true }));                    // Children's ministry: a child's photo only, as before
    await can(P(kids, 'kch').update({ photo: 'x', updatedAt: 'e' }));
    await cannot(P(kids, 'kch').update({ photo: 'x', serveDouble: true }));
    await cannot(P(nomsa, 'kno').update({ serveMany: true }));                   // a sign-in with no access-list entry
    await cannot(P(mary, 'knew').set(person('knew', 'New', { serveMany: true })));   // no new record, no delete
    await cannot(P(mary, 'kma').delete());
  });

  await t('conflicts (the read): four on one sign-in – each of the four', async () => {
    await can(P(four, 'kx1').update({ serveMany: true }));
    await can(P(four, 'kx2').update({ serveMany: true }));
    await can(P(four, 'kx3').update({ serveMany: true }));
    await can(P(four, 'kx4').update({ serveMany: true, serveDouble: false }));   // the fourth says yes and takes themselves off
    await cannot(P(four, 'kx4').update({ serveDouble: true }));
    await cannot(P(four, 'kx1').update({ serveDouble: true }));
  });

  await t('conflicts (the read): every correction a person could make before still works', async () => {
    for (const change of [{ firstName: 'Maria' }, { lastName: 'Made-up-too' }, { preferredName: 'Mary' }, { email: 'k-mary@example.com' }, { mobile: '081 000 0005' },
      { photo: 'data:image/jpeg;base64,AAAA' }, { appFirstSeen: '2026-12-18' }, { updatedAt: '2026-12-18 09:00' }, { photo: del() }, { preferredName: del() }]) await can(P(mary, 'kma').update(change));
    await can(P(mary, 'kma').update({ firstName: 'Mary', lastName: 'Made-up', preferredName: 'Mary', email: 'k-mary@example.com', mobile: '081 000 0006', photo: 'p', appFirstSeen: '2026-12-18',
      serveMany: true, serveDouble: false, updatedAt: 'f' }));                   // all of them, with the two boxes
    for (const change of [{ category: 'Staff' }, { familyRole: 'child' }, { familyId: 'f9' }, { appRole: 'admin' }, { left: true }, { notes: 'x' }, { quiet: true }, { noCelebrate: true }])
      await cannot(P(mary, 'kma').update(change));
    await can(P(mary, 'kma').get());                                             // they read their own record, and not another's
    await cannot(P(mary, 'kbe').get());
    await can(P(thabo, 'kat').update({ mobile: '081 000 0007' }));
  });

  await t('conflicts (the read): a record from before 28 Nov 2026 (noCelebrate, quiet) is corrected as before; the old box itself no longer changes', async () => {
    await can(P(olga, 'kol').update({ mobile: '081 000 0008' }));
    await can(P(olga, 'kol').update({ serveMany: true, updatedAt: 'g' }));
    await can(P(olga, 'kol').update({ noCelebrate: true, mobile: '081 000 0009' }));   // sent again unchanged, as an older app would
    await cannot(P(olga, 'kol').update({ noCelebrate: false }));
    await cannot(P(olga, 'kol').update({ noCelebrate: del() }));
    await can(P(admin, 'kol').update({ noCelebrate: del() }));                   // an Administrator may tidy it away
  });

  await t('conflicts (the read): Version history – a person’s own version may name the two boxes, on their own record only', async () => {
    const v = (id, by, rid, fields, more) => Object.assign({ id, c: 'people', rid, at: '2026-12-18 09:00', by, byName: 'Mary', kind: 'edit',
      before: { id: rid, serveMany: false }, after: { id: rid, serveMany: true }, fields }, more);
    await can(mary.doc('history/kh1').set(v('kh1', 'kma', 'kma', ['serveMany'])));
    await can(mary.doc('history/kh2').set(v('kh2', 'kma', 'kma', ['serveDouble', 'serveMany', 'mobile'])));
    await cannot(mary.doc('history/kh3').set(v('kh3', 'kma', 'kma', ['noCelebrate'])));
    await cannot(mary.doc('history/kh4').set(v('kh4', 'kma', 'kma', ['serveMany', 'category'])));
    await cannot(mary.doc('history/kh5').set(v('kh5', 'kma', 'kbe', ['serveMany'])));          // not about someone else
    await cannot(mary.doc('history/kh6').set(v('kh6', 'kbe', 'kma', ['serveMany'])));          // not in someone else's name
    await cannot(mary.doc('history/kh7').set(v('kh7', 'kma', 'kma', ['serveMany'], { kind: 'restore' })));
    await cannot(lindiwe.doc('history/kh8').set(v('kh8', 'kle', 'kma', ['serveDouble'])));     // a department's leader, about someone on their list
    await cannot(mary.doc('history/kh1').get());                                              // and they still cannot read it
    await can(admin.doc('history/kh1').get());
  });

  await t('conflicts (the read): which positions conflict, the marks on a department’s list and the switch are the church office’s', async () => {
    await cannot(mary.doc('positions/ktea').update({ clash: ['kdru'] }));
    await cannot(lindiwe.doc('positions/ktea').update({ clash: ['kdru'] }));                   // a department's leader, on their own department's position
    await cannot(pieter.doc('positions/ktea').update({ clash: ['kdru'], updatedAt: 'h' }));    // a Pastor without the Manage rosters tick: the tooltip only
    await can(rosters.doc('positions/ktea').update({ clash: ['kdru'] }));
    const b = rosters.batch(); b.update(rosters.doc('positions/ktea'), { clash: ['kdru'] }); b.update(rosters.doc('positions/kdru'), { clash: ['ktea'] });
    await can(b.commit());                                                                    // both positions in one write, as Store.setConflict does
    await can(mary.doc('positions/ktea').get());                                              // everyone signed in reads positions; they name no person
    await cannot(lindiwe.doc('teamPools/kmus').update({ people: [{ id: 'kle', n: 'Lindiwe M.', d: 1, s: 1 }] }));   // a leader cannot mark their own list
    await cannot(mary.doc('teamPools/kmus').update({ people: [] }));
    await can(lindiwe.doc('teamPools/kmus').get());                                           // a leader reads their own department's list…
    await cannot(mary.doc('teamPools/kmus').get());                                           // …and no other volunteer reads the marks
    await cannot(thabo.doc('teamPools/kmus').get());
    await can(rosters.doc('teamPools/kmus').update({ people: [{ id: 'kma', n: 'Mary M.', m: 1 }, { id: 'kle', n: 'Lindiwe M.' }] }));
    for (const db of [mary, lindiwe, rosters, pieter, thabo]) await cannot(db.doc('settings/church').update({ rosterDouble: true }));
    await can(admin.doc('settings/church').update({ rosterDouble: true }));
    await can(admin.doc('settings/church').update({ rosterDouble: false }));
  });
}
