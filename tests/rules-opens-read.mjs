/*
 * Church & Trellis – the roster opens itself, a department's leader opens a month early, and "no service more often without a yes"
 * (step B1c): the Architect's own requests, from the read of pull request 639 (step B3, 23 Dec 2026;
 * docs/architecture/handover/per-service-frequency-design.md 6.2 and 10.4 to 10.6).
 * Written separately from the builder's checks in tests/rules-rostering.mjs, with its own made-up people (ids starting "w"), so the two
 * can't share a blind spot. They look hardest at the care point – a month that is already out must never become a draft again through
 * a leader – and at what the rule alone cannot see: a later month with no record that already holds published places.
 * Run twice, like tests/rules-rostering.mjs:
 *   tests/rules.test.mjs             against Google's Firestore emulator (the real rules; on GitHub)
 *   tests/rules-rostering.test.js    against tests/fake-firebase.js (the copy the browser test uses; a quick test)
 * wdept and wband: departments their leaders roster (wl1 leads both, wl2 only wband). woffice: one the office rosters, which wl1 also leads.
 */
export default async function (x) {
  const { t, can, cannot, user, seed, del } = x;
  const person = (id, category) => ({ firstName: id, lastName: 'Made-up', familyRole: 'adult', category: category || 'Church Partner' });
  const docs = {
    'rosterConfig/main': { draftsOn: true },
    'teams/wdept': { name: 'Welcome (the read)', leaderIds: ['wl1'], rosteredBy: 'leaders' }, 'teams/wband': { name: 'Music (the read)', leaderIds: ['wl1', 'wl2'], rosteredBy: 'leaders' },
    'teams/woffice': { name: 'Teas (the read)', leaderIds: ['wl1'], rosteredBy: 'office' },
    'positions/wdoor': { teamId: 'wdept', name: 'Door' }, 'positions/wopen': { teamId: 'wdept', name: 'Cups', signup: 'open' }
  };
  const role = (email, personId, more, category) => { docs['people/' + personId] = person(personId, category); docs['roles/' + email] = Object.assign({ role: 'member', personId }, more); };
  role('w-lead@example.com', 'wl1'); role('w-lead2@example.com', 'wl2'); role('w-vol@example.com', 'wv1'); role('w-att@example.com', 'wa1', null, 'Attender');
  role('w-coord@example.com', 'wc1', { role: 'rosters' }); role('w-pastor@example.com', 'wp1', { role: 'pastor' }); role('w-pastor-tick@example.com', 'wp2', { role: 'pastor', can: ['rosters'] });
  await seed(docs);
  const lead = user('w-lead@example.com'), lead2 = user('w-lead2@example.com'), vol = user('w-vol@example.com'), att = user('w-att@example.com'),
    coord = user('w-coord@example.com'), pastor = user('w-pastor@example.com'), ticked = user('w-pastor-tick@example.com');
  // Months counted from now on the database's own clock (UTC). 60 and up: far from the months the builder's checks use
  const ym = (n) => { const d = new Date(), k = d.getUTCFullYear() * 12 + d.getUTCMonth() + n; return Math.floor(k / 12) + '-' + String(k % 12 + 1).padStart(2, '0'); };
  const month = (db, n) => db.doc('rosterPeriods/' + ym(n));
  const draft = (team, more) => Object.assign({ state: 'draft', teams: { [team]: 'draft' }, lastTeam: team, createdAt: 'x', updatedAt: 'x' }, more);
  const place = (n, o) => Object.assign({ serviceId: 'wsvc' + n, positionId: 'wdoor', personId: 'wv1', status: 'pending', source: 'manual', state: 'draft', periodId: ym(n), teamId: 'wdept', updatedBy: 'wl1' }, o);

  await t('opening early (the read): a month that is out, or that has a record, never becomes a draft through a leader', async () => {
    for (const n of [0, -1, -13]) { await cannot(month(lead, n).set(draft('wdept'))); await cannot(month(lead, n).set(draft('wdept'), { merge: true })); }   // this month and earlier ones
    for (const state of ['published', 'ready', 'draft']) {
      await seed({ ['rosterPeriods/' + ym(60)]: { state, teams: {}, createdAt: 'before', updatedAt: 'before' } });
      await cannot(month(lead, 60).set(draft('wdept')));                                               // a record is there: a whole new one is refused, whatever it says
      await cannot(month(lead, 60).update({ state: state === 'draft' ? 'ready' : 'draft', teams: { wdept: 'draft' }, lastTeam: 'wdept' }));   // its state is never a leader's to change
      if (state === 'published') await cannot(month(lead, 60).update({ teams: { wdept: 'draft' }, lastTeam: 'wdept' }));   // (in an open month this is their own mark, as before)
      await cannot(month(lead, 60).delete());
    }
    await seed({ ['rosterPeriods/' + ym(60)]: { state: 'published', teams: { wdept: 'ready' }, createdAt: 'before', updatedAt: 'before' } });
    await cannot(month(lead, 60).set({ teams: { wdept: 'draft' }, lastTeam: 'wdept', updatedAt: 'y' }, { merge: true }));   // nor their own mark, once it is published
  });

  await t('opening early (the read): only a draft, only one department, only one they roster themselves', async () => {
    await can(month(lead, 61).set(draft('wdept'))); await can(month(lead2, 62).set(draft('wband')));
    await cannot(month(lead, 63).set(draft('wdept', { teams: { wdept: 'draft', wband: 'draft' } })));   // leads both, and still names only one
    await cannot(month(lead, 63).set(draft('wdept', { teams: { wband: 'draft' } })));                  // says one, marks the other
    await cannot(month(lead, 63).set(draft('woffice')));                                               // leads it, but the office rosters it
    await cannot(month(lead2, 63).set(draft('wdept')));                                                // rosters another department
    for (const o of [{ state: 'ready' }, { state: 'published' }, { state: 'published', publishedAt: 'now', publishedBy: 'wl1' }, { teams: { wdept: 'ready' } }, { teams: ['wdept'] }, { lastTeam: ['wdept'] }, { extra: true }]) await cannot(month(lead, 63).set(draft('wdept', o)));
    for (const db of [vol, att, pastor]) await cannot(month(db, 63).set(draft('wdept')));              // a volunteer, an attendee, a Pastor without the tick
    await seed({ 'teams/wdept': { name: 'Welcome (the read)', leaderIds: ['wl1'], rosteredBy: 'office' } }); await cannot(month(lead, 63).set(draft('wdept')));   // the office took it back
    await seed({ 'teams/wdept': docs['teams/wdept'], 'rosterConfig/main': { draftsOn: false } }); await cannot(month(lead, 63).set(draft('wdept'))); await cannot(month(coord, 63).set({ state: 'draft', teams: {} }));
    await seed({ 'rosterConfig/main': { draftsOn: true } });
    await can(month(lead2, 61).set({ teams: { wband: 'draft' }, lastTeam: 'wband', updatedAt: 'y' }, { merge: true }));   // a second department joins a month opened early: its own mark only
    await cannot(month(lead2, 61).set({ teams: { wdept: 'ready' }, lastTeam: 'wdept', updatedAt: 'y' }, { merge: true }));
  });

  await t('opening early (the read): what a leader rosters there stays a draft nobody else sees, and only the church office publishes', async () => {
    await seed({ 'services/wsvc61': { date: ym(61) + '-10', time: '10:00', name: 'Morning' } });
    await can(lead.doc('assignments/wd61').set(place(61))); await cannot(lead.doc('assignments/wd61b').set(place(61, { state: 'published' })));
    await cannot(lead.doc('assignments/wd61b').set(place(61, { status: 'accepted' })));               // never answers for the person
    await cannot(lead.doc('assignments/wd61').update({ state: 'published' }));
    for (const db of [vol, att]) await cannot(db.doc('assignments/wd61').get());                       // the volunteer it is for, and an attendee
    for (const state of ['ready', 'published']) await cannot(month(lead, 61).update({ state, updatedAt: 'y' }));
    await can(month(lead, 61).set({ teams: { wdept: 'ready' }, lastTeam: 'wdept', updatedAt: 'y' }, { merge: true }));
    for (const db of [coord, ticked]) await can(month(db, 61).update({ state: 'ready', updatedAt: 'z' }));   // a Pastor with the tick: as the roster team
    await can(coord.doc('assignments/wd61').update({ state: 'published' })); await can(month(ticked, 61).update({ state: 'published', publishedAt: 'now', publishedBy: 'wp2', updatedAt: 'z' }));
    await can(vol.doc('assignments/wd61').get());
    await cannot(month(lead, 61).set({ teams: { wdept: 'draft' }, lastTeam: 'wdept', updatedAt: 'y' }, { merge: true }));   // out: not a draft again
  });

  // The rule cannot look for scheduled positions, so a later month with no record that already holds published places can be given a draft
  // record by a hand-made request (js/store.js openEarly asks the database first and refuses). This is what that request can and cannot do.
  await t('opening early (the read): a hand-made draft record over published places changes none of them, and hides none', async () => {
    await seed({ 'services/wsvc64': { date: ym(64) + '-10', time: '10:00', name: 'Morning' }, 'assignments/wp64': place(64, { state: 'published', status: 'accepted', updatedBy: 'wc1' }) });
    await cannot(lead.doc('assignments/wd64').set(place(64)));                                         // no record: closed to a leader
    await can(month(lead, 64).set(draft('wdept')));                                                    // the limit the read reports
    await can(vol.doc('assignments/wp64').get());                                                      // still published, still seen by the person it is for
    await cannot(lead.doc('assignments/wp64').update({ personId: 'wa1', status: 'pending' })); await cannot(lead.doc('assignments/wp64').update({ state: 'draft' })); await cannot(lead.doc('assignments/wp64').delete());
    await can(lead.doc('assignments/wd64').set(place(64, { personId: 'wa1' }))); await cannot(att.doc('assignments/wd64').get());   // what the leader gains: drafts of their own department
    await can(coord.doc('assignments/wp64').update({ status: 'pending' }));                            // the church office is untouched
  });

  await t('the roster opens itself (the read): the church office’s create, any later month, never while drafts are off; a Pastor only with the tick', async () => {
    for (const db of [coord, ticked]) { const n = db === coord ? 65 : 66; await can(month(db, n).set({ state: 'draft', teams: {}, createdAt: 'x', updatedAt: 'x' })); }
    await cannot(month(pastor, 67).set({ state: 'draft', teams: {}, createdAt: 'x', updatedAt: 'x' })); await cannot(month(vol, 67).set({ state: 'draft', teams: {}, createdAt: 'x', updatedAt: 'x' }));
    await cannot(month(lead, 67).set({ state: 'draft', teams: {}, createdAt: 'x', updatedAt: 'x' }));  // a leader names a department, always
    for (const w of ['halfyear', 'annual', 'term', ['year']]) await cannot(coord.doc('rosterConfig/main').set({ rosterEvery: w }, { merge: true }));
    for (const w of ['half', 'year', 'month']) await can(ticked.doc('rosterConfig/main').set({ rosterEvery: w }, { merge: true }));
    await cannot(ticked.doc('rosterConfig/main').set({ draftsOn: false }, { merge: true }));          // nobody switches drafts off again
  });

  /* ---------- serving less (Part 1): wv1 at the door, where someone looks first, and at the cups, where anyone may join ---------- */
  const A = '08:00', B = '10:00', C = '17:00', rec = (pos, o) => Object.assign({ personId: 'wv1', positionId: pos, frequency: 'weekly', times: [B, C], at: { [C]: 'quarterly' }, createdAt: 'x', updatedAt: 'x' }, o);
  const put = (pos, o) => seed({ ['skills/wv1_' + pos]: rec(pos, o) }), mine = (pos) => vol.doc('skills/wv1_' + pos);

  await t('serving less (the read): every week at 10am and once a quarter at 5pm does not become every week at 5pm without a yes', async () => {
    await put('wdoor'); await cannot(mine('wdoor').update({ times: [C], at: {} })); await cannot(mine('wdoor').update({ times: [C], at: del() }));
    await cannot(mine('wdoor').set(rec('wdoor', { times: [C], at: {} }))); const bare = rec('wdoor', { times: [C] }); delete bare.at; await cannot(mine('wdoor').set(bare));   // the whole record written again: the same answer
    await cannot(mine('wdoor').update({ at: {} })); await cannot(mine('wdoor').update({ frequency: 'monthly', at: {} }));   // both kept: monthly is still more often than once a quarter
    await can(mine('wdoor').update({ times: [C] }));                                                    // 5pm only, still once a quarter: what Serving.split saves
    await cannot(mine('wdoor').update({ at: {} }));                                                    // and then the line: still a request
    await put('wdoor'); await can(mine('wdoor').update({ frequency: 'quarterly', at: {} })); await put('wdoor'); await can(mine('wdoor').update({ frequency: 'emergency', times: [C], at: {} }));
    await put('wdoor'); await can(mine('wdoor').update({ times: [B], at: {} }));                       // the line went with its service
    await put('wdoor', { times: [] }); await cannot(mine('wdoor').update({ at: {} })); await can(mine('wdoor').update({ frequency: 'quarterly', at: {} }));   // every service
    await put('wdoor', { frequency: '' }); await cannot(mine('wdoor').update({ at: {} }));            // no word is every 2 weeks: more often than once a quarter
    await put('wdoor', { at: { [C]: 'break' } }); await cannot(mine('wdoor').update({ at: {} }));     // the old word for a break: nobody comes back from it alone
    await put('wdoor', { at: { [C]: 'sometimes' } }); await cannot(mine('wdoor').update({ at: {} })); // a word nobody knows: refused, not an error
    await put('wdoor', { times: [A, B, C], at: { [A]: 'monthly', [C]: 'quarterly' } }); await cannot(mine('wdoor').update({ frequency: 'monthly', at: {} })); await can(mine('wdoor').update({ frequency: 'monthly', at: { [C]: 'quarterly' } }));
    await put('wopen'); await can(mine('wopen').update({ times: [C], at: {} }));                       // where anyone may join, nothing waits for a yes
  });

  await t('serving less (the read): no empty “how often” for one service, and a break is never long text', async () => {
    for (const pos of ['wdoor', 'wopen']) {
      await put(pos); await cannot(mine(pos).update({ at: { [C]: '' } })); await cannot(mine(pos).set(rec(pos, { at: { [B]: '', [C]: 'quarterly' } })));
      await cannot(mine(pos).update({ pause: { [B]: Array(14).fill('2027-03-31').join('') } })); await cannot(mine(pos).update({ pause: { [B]: '2027-03-31', [C]: Array(13).fill('2027-03-31').join(',') } }));
      await cannot(mine(pos).update({ pause: { [B]: '2027-03-31 and a long story' } })); await can(mine(pos).update({ pause: { [B]: '2027-03-31', [C]: '', '*': '2027-06-30' } }));
      await can(mine(pos).update({ frequency: '', pause: del() }));                                    // the shared word may still be empty – only where that is not more often
    }
    const ask = (o) => Object.assign({ personId: 'wv1', positionId: 'wdoor', kind: 'change', slot: C, frequency: 'weekly', note: '', status: 'waiting' }, o);
    await can(vol.doc('serveOffers/wask1').set(ask())); await cannot(vol.doc('serveOffers/wask2').set(ask({ slot: '', at: { [C]: '' } })));
    await cannot(vol.doc('serveOffers/wask2').set(ask({ slot: '', pause: { '*': Array(14).fill('2027-03-31').join('') } })));
  });
}
