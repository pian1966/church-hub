/*
 * Church & Trellis – a sign-in shared by four people (step signin-four-lookups, 30 Dec 2026).
 * Firestore allows one request 10 look-ups of other records. "Is anyone on this sign-in a Church Partner?" took two for each person, so with no Church
 * Partner among the first three the next record was one too many and the request was refused, whatever the rules meant. It takes one now. Here: what
 * Settings lets attendees see, a sign-up and an organiser when the fourth is the only Church Partner, the same with someone's record missing, and an
 * organiser's change to their own sign-up once the ordinary way is closed. One list of checks, run twice so firestore.rules and its copy can't drift apart:
 *   tests/rules.test.mjs             against Google's Firestore emulator (the real rules; on GitHub – only these can show the look-ups)
 *   tests/rules-rostering.test.js    against tests/fake-firebase.js (the copy the browser test uses; a quick test)
 * x is described in tests/rules-rostering.mjs. Made-up people only (ids start with x).
 */
export default async function (x) {
  const { t, can, cannot, user, seed } = x;
  const P = (id, category, more) => Object.assign({ firstName: 'X', lastName: id, familyRole: 'adult', category }, more);
  const PARTNER = 'Church Partner', ATT = 'Attender';
  const IDS = ['xa', 'xb', 'xc', 'xd'];
  // The sign-in: a letter for each person – P a Church Partner, S on the staff, A an attender, - no record at all
  const sign = async (who, role) => {
    const docs = { 'roles/xfour@example.com': Object.assign({ role: role || 'member', personId: 'xa' }, who.length > 1 ? { also: IDS.slice(1, who.length) } : {}) };
    IDS.forEach((id, i) => { docs['people/' + id] = i < who.length && who[i] !== '-' ? P(id, { P: PARTNER, S: 'Staff', A: ATT }[who[i]]) : null; });
    await seed(docs);
  };
  const d = user('xfour@example.com');
  const church = more => seed({ 'settings/church': Object.assign({ churchName: 'Test church', attendeeCan: ['names', 'write'], rosterTeam: [], rosterExtra: [] }, more) });
  const day = '2027-02-06', soon = Date.now() + 20 * 86400000;
  const ev = more => Object.assign({ title: 'Breakfast', about: '', date: day, time: '07:30', end: '', place: 'Hall', address: '', who: 'all', signup: true, closes: '', guests: 2, email: true, status: 'live',
    byId: 'xo', byName: 'X', createdAt: 'x', updatedAt: 'x' }, more);
  const su = (event, by, more) => Object.assign({ eventId: event, by, people: [by], names: ['X'], guests: 0, email: '', lang: 'en', mailed: [], createdAt: 'x', updatedAt: 'x' }, more);
  const item = (kind, by, status) => ({ kind, title: 'Made up', body: 'Made up', personId: by, name: 'X', status, endsAt: soon, renews: 0, note: '', by: '', decidedAt: 0, doneAt: 0, reports: [], createdAt: 'x', updatedAt: 'x' });
  await seed({ 'people/xo': P('xo', PARTNER), 'names/xo': { firstName: 'X', lastName: 'xo' }, 'directory/xo': { firstName: 'X', lastName: 'xo' }, 'photos/xo': { data: 'x', updatedAt: 'x' },
    'bookReviews/xo~xk': { bookId: 'xk', personId: 'xo', name: 'X xo', stars: 4, text: 'Good', agreed: true, notice: 1, hidden: false }, 'visitPlaces/xp': { name: 'Hospital', kind: 'hospital' },
    'events/xon': ev(), 'events/xpart': ev({ who: 'partners' }), 'events/xoff': ev({ status: 'cancelled' }), 'events/xpartoff': ev({ who: 'partners', status: 'cancelled' }), 'events/xshut': ev({ signup: false }), 'events/xnomail': ev({ who: 'partners', email: false }),
    'board/xlive': item('need', 'xo', 'live'), 'market/xlive': item('sale', 'xo', 'live'), 'marketPhotos/xlive': { data: ['x'] } });
  const change = async (event, by, was, set) => { await seed({ ['eventSignups/' + event + '_' + by]: su(event, by, was) }); return d.doc('eventSignups/' + event + '_' + by).update(set); };
  const make = async (event, by, more) => { await seed({ ['eventSignups/' + event + '_' + by]: null }); return d.doc('eventSignups/' + event + '_' + by).set(su(event, by, more)); };
  const more = { guests: 1, updatedAt: 'y' };

  await t('four attendees on one sign-in see what Settings lets attendees see, and nothing else', async () => {
    for (const who of ['A', 'AA', 'AAA', 'AAAA', 'AAA-', '-AAA', '----']) {
      await sign(who);
      await church(); await can(d.doc('names/xo').get()); await can(d.collection('names').limit(5).get()); await can(d.doc('bookReviews/xo~xk').get());
      await cannot(d.doc('directory/xo').get()); await cannot(d.collection('directory').limit(5).get()); await cannot(d.doc('photos/xo').get());
      await church({ attendeeCan: ['directory'] }); await can(d.doc('names/xo').get()); await can(d.doc('directory/xo').get()); await can(d.collection('directory').limit(5).get()); await can(d.doc('photos/xo').get());
      await church({ attendeeCan: [] }); await cannot(d.doc('names/xo').get()); await cannot(d.doc('directory/xo').get()); await cannot(d.doc('photos/xo').get()); await cannot(d.doc('bookReviews/xo~xk').get());
      for (const path of ['visitPlaces/xp', 'events/xpart', 'board/xlive', 'market/xlive', 'marketPhotos/xlive']) await cannot(d.doc(path).get());   // never an attendee
      await can(d.doc('events/xon').get());
    }
  });
  await t('one Church Partner or staff member anywhere on a sign-in is enough, also when somebody else on it has no record', async () => {
    await church({ attendeeCan: [] });
    for (const who of ['P', 'S', 'AP', '-P', 'P-', 'AAP', '--P', 'PAAA', 'AAPA', 'AAAP', 'AAAS', '-AAP', 'A-AP', 'AA-P', '---P', 'P---', 'AP-A']) {
      await sign(who);
      for (const path of ['names/xo', 'directory/xo', 'photos/xo', 'bookReviews/xo~xk', 'visitPlaces/xp', 'events/xpart', 'board/xlive', 'market/xlive', 'marketPhotos/xlive']) await can(d.doc(path).get());
    }
  });
  await t('an event for Church Partners: whoever is on a sign-in with one makes and changes a sign-up, wherever the Church Partner stands', async () => {
    await church();
    for (const who of ['P', 'AP', 'AAP', 'PAAA', 'APAA', 'AAPA', 'AAAP', '-AAP', 'AA-P', '---P']) {
      const last = IDS[who.length - 1]; await sign(who);
      await can(make('xpart', last)); await can(change('xpart', last, {}, more)); await can(change('xpart', 'xa', {}, more));
      await cannot(change('xpart', last, {}, { guests: 3 })); await cannot(change('xpartoff', last, {}, more)); await cannot(make('xpartoff', last)); await cannot(change('xpart', 'xo', {}, more));
    }
    for (const who of ['A', 'AAAA', 'AAA-', '----']) { const last = IDS[who.length - 1]; await sign(who); await cannot(make('xpart', last)); await cannot(change('xpart', last, {}, more)); await can(make('xon', last)); await can(change('xon', last, {}, more)); }
  });
  for (const [how, set] of [['the church secretary', id => ({ rosterExtra: [id] })], ['an organiser chosen by name', id => ({ organisers: { events: [id] } })]]) {
    await t(how + ', wherever the only Church Partner stands on the sign-in, may do everything an organiser may', async () => {
      for (const who of ['P', 'AP', 'AAAP', 'PAAA', 'AA-P', '-AAP']) {
        const last = IDS[who.length - 1]; await sign(who); await church(set(last));
        await seed({ 'eventSignups/xon_xo': su('xon', 'xo'), 'events/xgone': ev() });
        await can(d.doc('eventSignups/xon_xo').get()); await can(d.collection('eventSignups').where('eventId', '==', 'xon').get()); await can(change('xon', 'xo', {}, { guests: 7 })); await can(d.doc('eventSignups/xon_xo').delete());
        await can(d.doc('events/xon').update({ place: 'Garden' })); await can(d.doc('events/xgone').delete()); await can(d.doc('events/xpart').get());
        // their own, once the ordinary way is closed: cancelled, closed, deleted since, more guests than it allows, no email
        for (const event of ['xoff', 'xpartoff', 'xshut', 'xgonesince']) await can(change(event, last, {}, more));
        await can(change('xpart', last, {}, { guests: 7 })); await can(change('xnomail', last, {}, { email: 'x@example.com' })); await can(change('xon', last, { mailed: ['3'] }, { mailed: [] }));
        await cannot(change('xoff', last, {}, { guests: 11 })); await cannot(change('xoff', last, {}, { secret: 1 })); await cannot(change('xoff', last, {}, { people: [] }));
      }
    });
    await t(how + ' is nobody special while everyone on the sign-in is an attendee', async () => {
      for (const who of ['A', 'AAAA', 'AAA-', '----']) {
        const last = IDS[who.length - 1]; await sign(who); await church(set(last)); await seed({ 'eventSignups/xon_xo': su('xon', 'xo') });
        await cannot(d.doc('eventSignups/xon_xo').get()); await cannot(change('xon', 'xo', {}, more)); await cannot(d.doc('eventSignups/xon_xo').delete());
        await cannot(d.doc('events/xon').update({ place: 'Hall' })); await cannot(d.doc('events/xon').delete()); await cannot(change('xoff', last, {}, more)); await cannot(change('xgonesince', last, {}, more));
      }
    });
  }
  await t('an Administrator or Pastor, fourth on a sign-in or alone, changes their own sign-up once the ordinary way is closed; not once the church chose other organisers', async () => {
    for (const role of ['admin', 'pastor']) for (const who of ['A', 'AAAA', 'AAAS', '---S']) {
      const last = IDS[who.length - 1]; await sign(who, role);
      await church(); for (const event of ['xoff', 'xpartoff', 'xgonesince']) await can(change(event, last, {}, more));
      await church({ organisers: { events: ['xo'] } }); for (const event of ['xoff', 'xpartoff', 'xgonesince']) await cannot(change(event, last, {}, more)); await can(change('xpart', last, {}, more));
    }
  });
  await seed({ 'settings/church': { churchName: 'Test church', rosterTeam: ['p01', 'p05'], rosterExtra: ['p58', 'p59'], crewView: true, attendeeCan: ['names', 'write'] } });
}
