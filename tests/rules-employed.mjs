/*
 * Church & Trellis – the employed mark on a person's card (people/{id}.employed; step T8a-2, F1 of the Architect's read of pull request
 * 608; docs/architecture/handover/roster-conflicts-design.md section 3). No rule changed for it: the line that lets a person correct
 * their own record doesn't name employed, so a person can neither set nor clear it; Administrators and Pastors change a person's card
 * as for anything else. Run twice, like tests/rules-rostering.mjs:
 *   tests/rules.test.mjs             against Google's Firestore emulator (the real rules; on GitHub)
 *   tests/rules-rostering.test.js    against tests/fake-firebase.js (the copy the browser test uses; a quick test)
 * x: as tests/rules-rostering.mjs, with del (FieldValue.delete). It seeds only its own records (ids starting "em").
 */
export default async function (x) {
  const { t, can, cannot, user, seed, del } = x, { admin, pastor, rosters, kids } = x.as;
  const card = more => Object.assign({ firstName: 'A', lastName: 'Made-up', familyRole: 'adult', category: 'Church Partner', mobile: '080 000 0000', active: true }, more);
  await seed({
    'people/emr': card({ firstName: 'Ruby', category: 'Staff', employed: true }),   // employed staff, with ordinary access
    'people/emv': card({ firstName: 'Vusi' }),                                     // a volunteer
    'people/emw': card({ firstName: 'Wendy', category: 'Staff', employed: true }),  // employed, no sign-in
    'roles/em-ruby@example.com': { role: 'member', personId: 'emr' },
    'roles/em-vusi@example.com': { role: 'member', personId: 'emv' }
  });
  const ruby = user('em-ruby@example.com'), vusi = user('em-vusi@example.com'), P = (db, id) => db.doc('people/' + id);

  await t('employed (F1): a person can’t set the mark on their own record, alone or beside an allowed correction', async () => {
    await cannot(P(vusi, 'emv').update({ employed: true }));
    await cannot(P(vusi, 'emv').update({ employed: true, mobile: '080 111 1111' }));
    await cannot(P(vusi, 'emv').update({ employed: true, serveMany: true }));
    await cannot(P(vusi, 'emv').update({ employed: false }));                     // not even false: the line doesn't name it at all
    await cannot(P(vusi, 'emv').set(card({ firstName: 'Vusi', employed: true })));   // nor by sending the whole card again
  });
  await t('employed (F1): a person can’t clear the mark on their own record, alone or beside an allowed correction', async () => {
    await cannot(P(ruby, 'emr').update({ employed: false }));
    await cannot(P(ruby, 'emr').update({ employed: del() }));
    await cannot(P(ruby, 'emr').update({ employed: del(), mobile: '080 222 2222' }));
    await cannot(P(ruby, 'emr').update({ employed: 'no', firstName: 'Rubes' }));
    await cannot(P(ruby, 'emr').set(card({ firstName: 'Ruby', category: 'Staff' })));   // the whole card again, without the mark
  });
  await t('employed (F1): a person whose card holds it still corrects their name and ticks “more than one service a day”', async () => {
    await can(P(ruby, 'emr').update({ firstName: 'Rubes' }));
    await can(P(ruby, 'emr').update({ mobile: '080 333 3333', serveMany: true }));
    await can(P(ruby, 'emr').set(card({ firstName: 'Ruby', category: 'Staff', employed: true, mobile: '080 444 4444', serveMany: false })));   // the whole card, as the app saves it: the mark unchanged
    await can(P(vusi, 'emv').set(card({ firstName: 'Vusi', mobile: '080 555 5555' })));   // a volunteer the same
  });
  await t('employed (F1): a Roster coordinator and Children’s ministry can’t set or clear it; an Administrator and a Pastor can', async () => {
    await cannot(P(rosters, 'emv').update({ employed: true }));
    await cannot(P(rosters, 'emw').update({ employed: del() }));
    await cannot(P(kids, 'emv').update({ employed: true }));
    await cannot(P(kids, 'emw').update({ employed: false }));
    await cannot(P(ruby, 'emw').update({ employed: del() }));                     // nor one employed person about another
    await can(P(admin, 'emv').update({ employed: true }));
    await can(P(admin, 'emv').update({ employed: del() }));
    await can(P(pastor, 'emw').update({ employed: del() }));
    await can(P(pastor, 'emw').update({ employed: true }));
  });
  await t('employed (F1): Roster coordinators and Children’s ministry read the card with the mark; a volunteer reads only their own', async () => {
    await can(P(rosters, 'emw').get());
    await can(P(kids, 'emw').get());
    await can(P(ruby, 'emr').get());
    await cannot(P(vusi, 'emw').get());
  });
}
