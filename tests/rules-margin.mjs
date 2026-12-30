/*
 * Church & Trellis – who may change an event sign-up, and who may save the church's settings (step rule-steps-margin, 30 Dec 2026).
 * These two ways through firestore.rules took more than 900 of Firestore's 1,000 steps and were made lighter without changing any decision, so
 * every kind of person is asked about every way here. One list of checks, run twice so firestore.rules and its copy can't drift apart:
 *   tests/rules.test.mjs             against Google's Firestore emulator (the real rules; on GitHub)
 *   tests/rules-rostering.test.js    against tests/fake-firebase.js (the copy the browser test uses; a quick test)
 * Each request starts from the same records. x is described in tests/rules-rostering.mjs. Made-up people only (ids start with y).
 */
export default async function (x) {
  const { t, can, cannot, user, seed } = x;
  const P = (id, category) => ({ firstName: 'Y', lastName: id, familyRole: 'adult', category: category || 'Church Partner' });
  const tick = { can: ['settings'] }, people = {};
  for (const id of ['yadm', 'ypas', 'ytick', 'ysen', 'yros', 'ykid', 'ymem', 'yorg', 'ya', 'yb', 'yc']) people['people/' + id] = P(id);
  await seed(Object.assign(people, {
    'people/yatt': P('yatt', 'Attender'),
    'roles/yrobot@example.com': { role: 'robot', uid: 'uid-yrobot@example.com' },
    'roles/yadm@example.com': { role: 'admin', personId: 'yadm' }, 'roles/ypas@example.com': { role: 'pastor', personId: 'ypas' },
    'roles/ytick@example.com': Object.assign({ role: 'pastor', personId: 'ytick' }, tick), 'roles/ysen@example.com': { role: 'pastor', personId: 'ysen' },
    'roles/ysent@example.com': Object.assign({ role: 'pastor', personId: 'ysen' }, tick),
    'roles/ysen4@example.com': { role: 'pastor', roles: ['pastor', 'member'], personId: 'ya', also: ['yb', 'yc', 'ysen'] },
    'roles/ysent4@example.com': Object.assign({ role: 'pastor', roles: ['pastor', 'member'], personId: 'ya', also: ['yb', 'yc', 'ysen'] }, tick),
    'roles/yros@example.com': { role: 'rosters', personId: 'yros' }, 'roles/ykid@example.com': { role: 'kids', personId: 'ykid' },
    'roles/yros4@example.com': { role: 'rosters', roles: ['rosters', 'member'], personId: 'ya', also: ['yb', 'yc', 'yros'] },
    'roles/ymem@example.com': { role: 'member', personId: 'ymem' }, 'roles/yorg@example.com': { role: 'member', personId: 'yorg' },
    'roles/yorg4@example.com': { role: 'member', personId: 'ya', also: ['yb', 'yc', 'yorg'] }, 'roles/yatt@example.com': { role: 'member', personId: 'yatt' },
    'roles/ynobody@example.com': { role: 'member', personId: '' }
  }));
  const as = id => user(id + '@example.com');
  const church = more => Object.assign({ churchName: 'Test church', seniorPastorId: 'ysen', attendeeCan: ['names', 'write'], rosterTeam: ['yadm'], rosterExtra: [] }, more);

  // ---------- event sign-ups ----------
  const ev = more => Object.assign({ title: 'Breakfast', about: '', date: '2027-02-06', time: '07:30', end: '', place: 'Hall', address: '', who: 'all', signup: true, closes: '', guests: 2,
    email: true, status: 'live', byId: 'ypas', byName: 'Y', createdAt: 'x', updatedAt: 'x' }, more);
  const su = (event, by, more) => Object.assign({ eventId: event, by, people: [by], names: ['Y'], guests: 0, email: '', lang: 'en', mailed: [], createdAt: 'x', updatedAt: 'x' }, more);
  await seed({ 'events/yon': ev(), 'events/yoff': ev({ status: 'cancelled' }), 'events/yshut': ev({ signup: false }), 'events/ynomail': ev({ email: false }), 'events/ypart': ev({ who: 'partners' }) });   // and ygone: deleted since
  // Change the sign-up of `by` for `event`, saved as `was`, as `who` sends it
  const change = async (who, event, by, was, set) => { await seed({ ['eventSignups/' + event + '_' + by]: su(event, by, was) }); return as(who).doc('eventSignups/' + event + '_' + by).update(set); };
  const added = by => ({ addedBy: by });
  const more = { guests: 1, updatedAt: 'y' };

  for (const [how, organisers, orgs] of [['nobody chosen as organiser yet', undefined, ['yadm', 'ypas', 'ysent4']], ['the church chose its organisers', { events: ['yorg'] }, ['yorg', 'yorg4']]]) {
    const others = ['yadm', 'ypas', 'ykid', 'ymem', 'yatt', 'yorg', 'yros', 'ynobody'].filter(id => orgs.indexOf(id) < 0);
    await seed({ 'settings/church': church(organisers ? { organisers } : {}) });
    await t('event sign-ups, ' + how + ': the robot notes what it sent, and nothing else', async () => {
      await can(change('yrobot', 'yon', 'yb', {}, { mailed: ['3'], updatedAt: 'y' })); await can(change('yrobot', 'ygone', 'yb', {}, { mailed: ['3', '1'], updatedAt: 'y' }));
      await cannot(change('yrobot', 'yon', 'yb', {}, { mailed: ['3', '1', '0'] })); await cannot(change('yrobot', 'yon', 'yb', {}, more));
      await cannot(change('yrobot', 'yon', 'yb', added('yros'), { mailed: ['3'], guests: 1 }));
    });
    await t('event sign-ups, ' + how + ': the person changes their own while the event is on', async () => {
      await can(change('ymem', 'yon', 'ymem', {}, more)); await can(change('ymem', 'yon', 'ymem', added('yros'), { email: 'y@example.com' })); await can(change('ymem', 'ypart', 'ymem', {}, more));
      await can(change('yatt', 'yon', 'yatt', {}, more)); await cannot(change('yatt', 'ypart', 'yatt', {}, more));               // an event for Church Partners
      for (const event of ['yoff', 'yshut', 'ygone']) await cannot(change('ymem', event, 'ymem', {}, more));
      await cannot(change('ymem', 'yon', 'ymem', {}, { guests: 3 })); await cannot(change('ymem', 'ynomail', 'ymem', {}, { email: 'y@example.com' }));
      await cannot(change('ymem', 'yon', 'ymem', { mailed: ['3'] }, { mailed: [] })); await cannot(change('ymem', 'yon', 'ymem', {}, { by: 'yb' })); await cannot(change('ymem', 'yon', 'ymem', {}, { secret: 1 }));
      await can(change('yros4', 'yon', 'yc', {}, more)); await can(change('yros4', 'yon', 'yros', {}, more));                    // whoever it is of the four on one sign-in
    });
    await t('event sign-ups, ' + how + ': an organiser changes anyone’s, also after the event was cancelled or deleted, whoever added it', async () => {
      for (const id of orgs) {
        const self = id === 'ysent4' ? 'ysen' : id === 'yorg4' ? 'yorg' : id;
        for (const event of ['yon', 'yoff', 'yshut', 'ygone']) for (const was of [{}, added('yros'), added(self), { addedBy: self, mailed: ['3'] }]) await can(change(id, event, 'yb', was, { guests: 7, updatedAt: 'y' }));
        await cannot(change(id, 'yon', 'yb', added(self), { guests: 11 })); await cannot(change(id, 'ygone', 'yb', {}, { people: [] })); await cannot(change(id, 'yon', 'yb', {}, { secret: 1 }));
      }
      // …and their own, once the event is cancelled (the ordinary way for one's own is closed then)
      for (const id of orgs.filter(o => o.indexOf('4') < 0)) await can(change(id, 'yoff', id, {}, more));
    });
    await t('event sign-ups, ' + how + ': the staff member who added it, not an organiser, while the event is on', async () => {
      for (const id of ['yros', 'yros4']) {
        await can(change(id, 'yon', 'yb', added('yros'), more)); await can(change(id, 'ynomail', 'yb', added('yros'), { people: ['yb', 'yorg'] }));
        for (const event of ['yoff', 'yshut', 'ygone']) await cannot(change(id, event, 'yorg', added('yros'), more));
        for (const set of [{ guests: 3 }, { email: 'y@example.com' }, { mailed: ['3'] }, { addedBy: 'ykid' }, { addedBy: '' }, { by: 'ymem' }, { secret: 1 }]) await cannot(change(id, 'yon', 'yorg', added('yros'), set));
        await cannot(change(id, 'yon', 'yorg', { addedBy: 'yros', mailed: ['3'] }, more)); await cannot(change(id, 'yon', 'yorg', {}, { addedBy: 'yros' }));   // reminders went out; not theirs to take over
      }
      await can(change('yros4', 'yon', 'yorg', added('yros'), { addedBy: 'yb' })); await can(change('yros4', 'yon', 'yorg', added('yb'), more));   // of the four on one sign-in
      await can(change('yros', 'yon', 'yros', { addedBy: 'yros', mailed: ['3'] }, { mailed: [] }));                              // their own, which they added
    });
    await t('event sign-ups, ' + how + ': nobody else – staff who did not add it, a member, an attendee, a member named as the one who added it', async () => {
      for (const id of others) { await cannot(change(id, 'yon', 'yb', {}, more)); await cannot(change(id, 'yon', 'yb', added('yc'), more)); }
      await cannot(change('ymem', 'yon', 'yb', added('ymem'), more)); await cannot(change('yatt', 'yon', 'yb', added('yatt'), more)); await cannot(change('ystranger', 'yon', 'yb', added(''), more));
    });
    await t('event sign-ups, ' + how + ': adding someone is for the staff, in their own name, while the event is on', async () => {
      let n = 0; const add = (who, event, o) => { const by = 'yz' + (++n) + who; return as(who).doc('eventSignups/' + event + '_' + by).set(su(event, by, o)); };
      for (const id of ['yros', 'yros4', 'ykid', 'ypas', 'yadm']) await can(add(id, 'yon', added(id === 'yros4' ? 'yros' : id)));
      for (const id of ['yros', 'yros4', 'ypas']) { for (const event of ['yoff', 'yshut', 'ygone']) await cannot(add(id, event, added(id === 'yros4' ? 'yros' : id))); await cannot(add(id, 'yon', added('ykid'))); await cannot(add(id, 'yon', {})); }
      await cannot(add('yros', 'yon', { addedBy: 'yros', guests: 3 })); await cannot(add('yros', 'yon', { addedBy: 'yros', email: 'y@example.com' })); await cannot(add('yros', 'yon', { addedBy: 'yros', mailed: ['3'] }));
      for (const id of ['ymem', 'yorg', 'yatt', 'ynobody']) await cannot(add(id, 'yon', added(id === 'ynobody' ? '' : id)));
    });
  }

  // ---------- the church's settings ----------
  const WHO = ['yadm', 'ytick', 'ysen', 'ysen4', 'ysent', 'ysent4', 'ypas', 'yros', 'ymem'];
  const at = '2027-01-02T10:00:00.000Z';
  // [what, the change, who may, the settings before]
  const all = 'yadm ytick ysen ysen4 ysent ysent4', ticks = 'yadm ytick ysent ysent4', petty = 'yadm ysen ysen4 ysent ysent4';
  const CASES = [
    ['the librarians, with the date they were looked at', { librarianIds: ['ymem'], librarianReviewedAt: at }, all],
    ['that date alone', { librarianReviewedAt: at }, all],
    ['the librarians without the date', { librarianIds: ['ymem'] }, ticks],
    ['the librarians, with a date too short', { librarianIds: ['ymem'], librarianReviewedAt: '2027-01-02' }, ticks],
    ['the librarians, with another setting', { librarianIds: ['ymem'], librarianReviewedAt: at, churchName: 'Other' }, ticks],
    ['what attendees may do', { attendeeCan: ['names', 'board'] }, all],
    ['what attendees may do, a word that is not known', { attendeeCan: ['names', 'everything'] }, ticks],
    ['what attendees may do, with the librarians', { attendeeCan: ['names'], librarianIds: ['ymem'], librarianReviewedAt: at }, ticks],
    ['the petty cash level', { pettyLevel: 60000 }, petty], ['the petty cash level, below nothing', { pettyLevel: -1 }, 'yadm'],
    ['the own-spend switch', { pettySelfApprove: true }, petty], ['the own-spend switch, not yes or no', { pettySelfApprove: 'yes' }, 'yadm'],
    ['the petty cash Keepers', { keepers: { petty: ['ymem'] } }, petty], ['the petty cash Keepers, beside those of the board', { keepers: { board: ['yb'], petty: ['ymem'] } }, petty, { keepers: { board: ['yb'], petty: ['yc'] } }],
    ['the Keepers, the level and the switch together', { keepers: { petty: ['ymem'] }, pettyLevel: 0, pettySelfApprove: false }, petty],
    ['the Keepers of the board alone', { keepers: { board: ['ymem'] } }, ticks], ['both kinds of Keepers', { keepers: { board: ['ymem'], petty: ['ymem'] } }, 'yadm'],
    ['the petty cash level with another setting', { pettyLevel: 60000, churchName: 'Other' }, 'yadm'], ['the petty cash level with the librarians', { pettyLevel: 60000, librarianIds: ['ymem'], librarianReviewedAt: at }, 'yadm'],
    ['the petty cash level while old brochure wording is still there', { pettyLevel: 60000 }, 'ysen ysen4 ysent ysent4', { brochures: { a: 'b' } }],
    ['the church’s name', { churchName: 'Other' }, ticks], ['who the Senior Pastor is', { seniorPastorId: 'ypas' }, 'yadm'], ['what Pastors can do', { pastorCan: ['settings'] }, 'yadm'],
    ['the visitors', { carers: { visits: ['ymem'] } }, all + ' ypas'], ['the pastoral care coordinator', { careCoordIds: ['ymem'] }, petty]
  ];
  for (const [what, set, who, before] of CASES) await t('settings: ' + what + ' – saved by those who may (' + who + '), refused to the rest', async () => {
    for (const id of WHO) { await seed({ 'settings/church': church(before) }); await (who.split(' ').indexOf(id) >= 0 ? can : cannot)(as(id).doc('settings/church').update(set)); }
  });
  await t('settings: with no Senior Pastor chosen, nobody has the Senior Pastor’s ways – not even a sign-in with no person', async () => {
    for (const seniorPastorId of ['', 'yc']) for (const id of ['ysen', 'ypas', 'ynobody']) for (const set of [{ pettyLevel: 60000 }, { attendeeCan: ['names'] }, { librarianReviewedAt: at }]) {
      await seed({ 'settings/church': church({ seniorPastorId }) }); await cannot(as(id).doc('settings/church').update(set));
    }
  });
  await seed({ 'settings/church': { churchName: 'Test church', rosterTeam: ['p01', 'p05'], rosterExtra: ['p58', 'p59'], crewView: true, attendeeCan: ['names', 'write'] } });
}
