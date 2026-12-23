/*
 * Church & Trellis – "how often" at each service, breaks, and serving less at once (step B1b): the Architect's own requests, from the
 * read of pull request 638 (step B2, 23 Dec 2026; docs/architecture/handover/per-service-frequency-design.md sections 6 and 8).
 * Written separately from the builder's checks in tests/rules-rostering.mjs (tests 27 to 35), with its own made-up people, so the two
 * can't share a blind spot. They look hardest at what the builder did differently from the design: an empty "how often" counting as
 * "every 2 weeks", the order of the update rule (and `in myIds()` for `mine()`), and ending a break.
 * Run twice, like tests/rules-rostering.mjs:
 *   tests/rules.test.mjs             against Google's Firestore emulator (the real rules; on GitHub)
 *   tests/rules-rostering.test.js    against tests/fake-firebase.js (the copy the browser test uses; a quick test)
 * x: as tests/rules-rostering.mjs, with del (FieldValue.delete). It seeds only its own records (ids starting "v").
 * vask: a position where someone looks first. vopen: one anyone may join.
 */
export default async function (x) {
  const { t, can, cannot, user, seed, del } = x, { rosters } = x.as;
  const person = (first, more) => Object.assign({ firstName: first, lastName: 'Made-up', familyRole: 'adult', category: 'Church Partner' }, more);
  const docs = {
    'teams/vdept': { name: 'Readings (the read)', leaderIds: ['vl1'], rosteredBy: 'leaders' },
    'positions/vask': { teamId: 'vdept', name: 'Reading' }, 'positions/vopen': { teamId: 'vdept', name: 'Cups', signup: 'open' }
  };
  const role = (email, personId, more) => { docs['people/' + personId] = person(personId); docs['roles/' + email] = Object.assign({ role: 'member', personId }, more); };
  role('v-ann@example.com', 'va1'); role('v-ben@example.com', 'vb1'); role('v-lead@example.com', 'vl1');
  role('v-share@example.com', 'vs1', { also: ['vs2', 'vs3', 'vs4'] });       // four people on one sign-in
  ['vs2', 'vs3', 'vs4', 'vs5'].forEach((id) => { docs['people/' + id] = person(id); });   // vs5 is on nobody's sign-in
  role('v-pastor@example.com', 'vp1', { role: 'pastor' });                    // a Pastor with no ticks
  role('v-kids@example.com', 'vk1', { role: 'kids' });                        // Children's ministry: reads everyone's serving, changes nobody's
  role('v-coord@example.com', 'vc1', { role: 'rosters' });                    // a Roster coordinator who also serves
  await seed(docs);
  const ann = user('v-ann@example.com'), ben = user('v-ben@example.com'), lead = user('v-lead@example.com'), share = user('v-share@example.com'),
    pastor = user('v-pastor@example.com'), kids = user('v-kids@example.com'), coord = user('v-coord@example.com');
  const rec = (personId, positionId, o) => Object.assign({ personId, positionId, frequency: 'fortnightly', times: ['10:00', '17:00'], createdAt: 'x', updatedAt: 'x' }, o);
  const put = (personId, positionId, o) => seed({ ['skills/' + personId + '_' + positionId]: rec(personId, positionId, o) });
  const at = (db, personId, positionId) => db.doc('skills/' + personId + '_' + (positionId || 'vask'));

  await t('serving (the read): an empty “how often” is every 2 weeks, both ways – it never lets anyone serve more without a yes', async () => {
    await put('va1', 'vask'); await can(at(ann, 'va1').update({ frequency: '' }));                    // every 2 weeks, written the old way
    await can(at(ann, 'va1').update({ frequency: 'fortnightly' })); await can(at(ann, 'va1').update({ frequency: '' }));
    await cannot(at(ann, 'va1').update({ frequency: 'weekly' }));                                     // '' is not "anything goes"
    await put('va1', 'vask', { frequency: 'monthly' }); await cannot(at(ann, 'va1').update({ frequency: '' })); await cannot(at(ann, 'va1').update({ frequency: del() }));   // monthly to every 2 weeks is more
    await seed({ 'skills/va1_vask': { personId: 'va1', positionId: 'vask', times: ['10:00', '17:00'] } });   // no word at all
    await cannot(at(ann, 'va1').update({ frequency: 'weekly' })); await can(at(ann, 'va1').update({ frequency: 'monthly' }));
    // …and the same for a service's own line
    await put('va1', 'vask', { frequency: 'monthly', at: { '17:00': 'fortnightly' } });
    await cannot(at(ann, 'va1').update({ at: { '17:00': '' } })); await cannot(at(ann, 'va1').update({ at: { '17:00': 'weekly' } })); await can(at(ann, 'va1').update({ at: { '17:00': 'fortnightly' } }));
    await put('va1', 'vask', { frequency: 'quarterly', at: { '17:00': 'monthly' } }); await cannot(at(ann, 'va1').update({ at: { '17:00': '' } }));
    // The old word "break" is the rarest: anyone may write it, nobody comes back from it alone – as a word for the record or for one service
    await put('va1', 'vask', { frequency: 'monthly', at: { '17:00': 'weekly' } });
    await can(at(ann, 'va1').update({ at: { '17:00': 'break' } })); await cannot(at(ann, 'va1').update({ at: { '17:00': 'emergency' } }));
    await can(at(ann, 'va1').update({ frequency: 'break' })); await cannot(at(ann, 'va1').update({ frequency: 'emergency' }));
  });

  await t('serving (the read): the new order of the rule gives nobody a right and takes none away – the office, a Pastor, Children’s ministry, a shared sign-in', async () => {
    await put('va1', 'vask'); await put('vc1', 'vask'); await put('vp1', 'vask', { frequency: 'weekly' });
    // The church office: anyone's record, anything about it – also their own, where a member could not
    await can(at(rosters, 'va1').update({ frequency: 'weekly', trainee: true })); await can(at(coord, 'va1').update({ times: [], at: { '10:00': 'weekly' } }));
    await can(at(coord, 'vc1').update({ frequency: 'weekly' })); await can(at(coord, 'vc1').update({ trainee: true }));
    // A Pastor with no ticks and Children's ministry read everyone's serving and change only their own, as any member does
    await can(at(pastor, 'va1').get()); await can(at(kids, 'va1').get()); await cannot(at(ben, 'va1').get());
    for (const db of [pastor, kids]) { await cannot(at(db, 'va1').update({ frequency: 'quarterly' })); await cannot(at(db, 'va1').update({ pause: { '*': '' } })); await cannot(at(db, 'va1').delete()); }
    await can(at(pastor, 'vp1').update({ frequency: 'monthly' })); await cannot(at(pastor, 'vp1').update({ frequency: 'weekly' })); await cannot(at(pastor, 'vp1').update({ trainee: true }));
    // Four people on one sign-in: each of the four, and nobody else
    for (const id of ['vs1', 'vs2', 'vs3', 'vs4', 'vs5']) await put(id, 'vask');
    for (const id of ['vs1', 'vs2', 'vs3', 'vs4']) { await can(at(share, id).update({ frequency: 'monthly', pause: { '17:00': '2027-03-31' } })); await cannot(at(share, id).update({ frequency: 'weekly' })); await cannot(at(share, id).update({ positionId: 'vopen' })); }
    await cannot(at(share, 'vs5').update({ frequency: 'monthly' })); await cannot(at(share, 'vs5').delete()); await cannot(at(share, 'va1').update({ frequency: 'quarterly' }));
    await can(at(share, 'vs4').delete()); await can(at(share, 'vs2').delete());
    // Nothing else about the record is the person's to change
    await put('va1', 'vask', { offerId: 'o1' });
    for (const o of [{ offerId: 'o2' }, { offerId: del() }, { createdAt: del() }, { extra: 1 }, { trainee: true }, { personId: del() }]) await cannot(at(ann, 'va1').update(o));
    await can(at(ann, 'va1').set(rec('va1', 'vask', { offerId: 'o1', times: ['10:00'], frequency: 'quarterly' })));   // the whole record again, serving less
    await cannot(at(ann, 'va1').set(rec('va1', 'vask', { times: ['10:00'], frequency: 'quarterly' })));               // …but not without a box that was there
  });

  await t('serving (the read): a break is free in both directions, whoever set it – it only ever restores what was agreed', async () => {
    await put('va1', 'vask', { frequency: 'monthly' });
    await can(at(rosters, 'va1').update({ pause: { '*': '' } }));                                    // the church office sets a break
    await cannot(at(lead, 'va1').update({ pause: del() })); await cannot(at(ben, 'va1').update({ pause: del() }));   // nobody else ends it
    await cannot(at(ann, 'va1').update({ pause: del(), frequency: 'fortnightly' }));                  // back, and more often: refused
    await cannot(at(ann, 'va1').update({ pause: del(), times: ['08:00', '10:00', '17:00'] }));        // back, and one more service: refused
    await can(at(ann, 'va1').update({ pause: del() }));                                               // back to exactly what was agreed
    await can(at(ann, 'va1').update({ pause: { '10:00': '2027-01-31', '17:00': '' } })); await can(at(ann, 'va1').update({ pause: { '17:00': '' } }));
    for (const bad of ['2027-03-31x', ' 2027-03-31', '2027-3-31', '20270331', 'soon', null, true, ['2027-03-31'], { d: '2027-03-31' }]) await cannot(at(ann, 'va1').update({ pause: { '*': bad } }));
    await cannot(at(ann, 'va1').update({ pause: ['*'] })); await cannot(at(ann, 'va1').update({ pause: 'until I say' }));
    await put('va1', 'vopen'); for (const bad of ['2027-03-31x', 'soon', 7, null]) await cannot(at(ann, 'va1', 'vopen').update({ pause: { '*': bad } }));   // also where anyone may join
  });

  await t('serving (the read): stopping – the person’s own record with its note for other phones, and no way back alone where someone looks first', async () => {
    await put('va1', 'vask'); await put('va1', 'vopen'); await put('vb1', 'vask');
    const stop = (db, id) => { const b = db.batch(); b.delete(db.doc('skills/' + id)); b.set(db.doc('goneStaff/skills~' + id), { c: 'skills', id, _at: x.at() }); return b.commit(); };
    await cannot(stop(ben, 'va1_vask')); await cannot(stop(lead, 'va1_vask')); await cannot(stop(pastor, 'va1_vask'));
    await cannot(ann.doc('goneStaff/skills~vb1_vask').set({ c: 'skills', id: 'vb1_vask', _at: x.at() }));   // a note without the delete: never
    await can(stop(ann, 'va1_vask')); await can(stop(ben, 'vb1_vask'));
    // Their own request to join, still waiting, is not a yes: only a leader of the department or the church office can add them
    await seed({ 'serveOffers/vj1': { personId: 'va1', positionId: 'vask', teamId: 'vdept', kind: 'join', frequency: 'monthly', times: [], note: '', status: 'waiting', createdAt: 'x' } });
    await cannot(at(ann, 'va1').set(rec('va1', 'vask'))); await cannot(at(ann, 'va1').set(rec('va1', 'vask', { offerId: 'vj1' })));
    const own = ann.batch(); own.set(ann.doc('skills/va1_vask'), rec('va1', 'vask', { offerId: 'vj1', frequency: 'monthly', times: [] })); own.delete(ann.doc('serveOffers/vj1')); await cannot(own.commit());
    const yes = lead.batch(); yes.set(lead.doc('skills/va1_vask'), rec('va1', 'vask', { offerId: 'vj1', frequency: 'monthly', times: [] })); yes.delete(lead.doc('serveOffers/vj1')); await can(yes.commit());
    // Where anyone may join: off, and on again
    await can(stop(ann, 'va1_vopen')); await can(at(ann, 'va1', 'vopen').set(rec('va1', 'vopen', { frequency: 'weekly' }))); await cannot(at(ben, 'va1', 'vopen').delete());
  });
}
