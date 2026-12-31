/*
 * TRIAL ONLY (step signin-four-lookups). NEVER FOR MAIN.
 * Every way through firestore.rules that asks attendee() or partnerPerson(), for every sign-in of one to four people in which each person is a
 * Church Partner (P), an attender (A) or has no record at all (X): 3 + 9 + 27 + 81 = 120 sign-ins, acting as the last and as the first of them.
 * Returns { key: '1' (allowed) | code of the refusal }. Made-up people only (w1 to w4 are the sign-in).
 */
export default async function (x, only) {
  const { user, seed, why } = x;
  const out = {};
  const ask = async (k, f) => { try { await f(); out[k] = '1'; } catch (e) { out[k] = e && e.code === 'permission-denied' ? why(e) : 'X:' + (e && (e.code || e.message)); } };
  const person = (id, category, more) => Object.assign({ firstName: 'Made', lastName: id, familyRole: 'adult', category, active: true }, more);
  const w = user('w@example.com'), now = Date.now(), day = new Date(now + 3 * 86400000).toISOString().slice(0, 10), ym = day.slice(0, 7);
  await seed({ 'people/zo': person('zo', 'Church Partner'), 'people/zmin': person('zmin', 'Staff', { appRole: 'pastor' }), 'people/zkid': person('zkid', 'Child', { familyRole: 'child' }),
    'names/zo': { firstName: 'Made', lastName: 'zo' }, 'directory/zo': { firstName: 'Made', lastName: 'zo' }, 'photos/zo': { data: 'x', updatedAt: 'x' }, 'photos/zmin': { data: 'x', updatedAt: 'x' }, 'photos/zkid': { data: 'x', updatedAt: 'x' },
    'rosterConfig/main': { draftsOn: true }, 'positions/zpos': { teamId: 'zt', name: 'Door' }, 'services/zs': { date: day, time: '10:00', name: 'Morning', cancelled: true },
    'assignments/zturn': { serviceId: 'zs', positionId: 'zpos', personId: 'zo', status: 'accepted', state: 'published', periodId: ym, teamId: 'zt' },
    'messages/zfrom': { kind: 'direct', fromId: 'zo', fromName: 'Made zo', to: ['w1', 'w2', 'w3', 'w4'], body: 'Hello', title: '', audience: '', deliveredBy: [], readBy: [] },
    'messages/zfrommin': { kind: 'direct', fromId: 'zmin', fromName: 'Made zmin', to: ['w1', 'w2', 'w3', 'w4'], body: 'Hello', title: '', audience: '', deliveredBy: [], readBy: [] },
    'careGroups/zlife': { type: 'life', name: 'Tuesday', leaderIds: ['zo'], memberIds: ['w1', 'w2', 'w3', 'w4', 'zo'] },
    'books/zb': { title: 'Made up', copies: 1, out: 0 }, 'bookReviews/zo~zb': { bookId: 'zb', personId: 'zo', name: 'Made zo', stars: 4, text: 'Good', agreed: true, notice: 1, hidden: false },
    'visitPlaces/zp': { name: 'Hospital', kind: 'hospital' } });
  const item = (p, by, status, more) => Object.assign({ kind: p === 'board' ? 'need' : 'sale', title: 'Made up', body: 'Made up', personId: by, name: 'Made', status, endsAt: now + 20 * 86400000, renews: 0, note: '', by: '', decidedAt: 0, doneAt: 0, reports: [], createdAt: 'x', updatedAt: 'x' }, more);
  const ev = more => Object.assign({ title: 'Breakfast', about: '', date: day, time: '07:30', end: '', place: 'Hall', address: '', who: 'all', signup: true, closes: '', guests: 2, email: true, status: 'live', byId: 'zo', byName: 'Made', createdAt: 'x', updatedAt: 'x' }, more);
  const su = (event, by, more) => Object.assign({ eventId: event, by, people: [by], names: ['Made'], guests: 0, email: '', lang: 'en', mailed: [], createdAt: 'x', updatedAt: 'x' }, more);
  await seed({ 'events/eall': ev(), 'events/epart': ev({ who: 'partners' }), 'events/eoff': ev({ status: 'cancelled' }), 'events/epoff': ev({ who: 'partners', status: 'cancelled' }), 'events/epnomail': ev({ who: 'partners', email: false }), 'events/epshut': ev({ who: 'partners', signup: false }),
    'board/blive': item('board', 'zo', 'live'), 'board/bwait': item('board', 'zo', 'waiting'), 'market/mlive': item('market', 'zo', 'live', { photos: 1 }), 'market/mwait': item('market', 'zo', 'waiting', { photos: 1 }), 'marketPhotos/mlive': { data: ['x'] }, 'marketPhotos/mwait': { data: ['x'] } });
  const msg = (me, more) => Object.assign({ kind: 'direct', fromId: me, fromName: 'Made ' + me, to: ['zo'], body: 'Hello', title: '', groupId: '', audience: '', deliveredBy: [me], readBy: [me] }, more);
  let n = 0;
  const sent = m => () => w.doc('messages/t' + (++n)).set(m);
  // what each person asks: name -> [records put there first, the request]; a: the person who acts
  const READS = {   // what Settings > Attendees allows decides
    name: () => w.doc('names/zo').get(), names: () => w.collection('names').limit(3).get(), dir: () => w.doc('directory/zo').get(), dirs: () => w.collection('directory').limit(3).get(),
    photo: () => w.doc('photos/zo').get(), photonodir: () => w.doc('photos/zmin').get(), photokid: () => w.doc('photos/zkid').get(),
    turn: () => w.doc('assignments/zturn').get(), turns: () => w.collection('assignments').where('state', '==', 'published').get(),
    review: () => w.doc('bookReviews/zo~zb').get(), reviews: () => w.collection('bookReviews').where('hidden', '==', false).get(), place: () => w.doc('visitPlaces/zp').get(),
    blive: () => w.doc('board/blive').get(), blives: () => w.collection('board').where('status', '==', 'live').get(), mlive: () => w.doc('market/mlive').get(), mphoto: () => w.doc('marketPhotos/mlive').get(), eall: () => w.doc('events/eall').get(), epart: () => w.doc('events/epart').get(), ealls: () => w.collection('events').where('who', '==', 'all').get(), events: () => w.collection('events').get()
  };
  const WRITES = a => ({
    office: [{}, sent(msg(a, { kind: 'office', to: [] }))], first: [{}, sent(msg(a, { to: ['zmin'] }))], firstother: [{}, sent(msg(a))], lead: [{}, sent(msg(a, { groupId: 'zlife' }))],
    reply: [{}, sent(msg(a, { replyTo: 'zfrom' }))], replymin: [{}, sent(msg(a, { replyTo: 'zfrommin', to: ['zmin'] }))],
    help: [{}, sent(msg(a, { about: 'board', aboutId: 'blive' }))], buy: [{}, sent(msg(a, { about: 'market', aboutId: 'mlive' }))]
  });
  const OWN = a => ({   // Community board, Marketplace, events: attendeeCan doesn't matter
    pin: [{}, () => w.doc('board/n' + (++n)).set(item('board', a, 'waiting'))], sell: [{}, () => w.doc('market/n' + (++n)).set(item('market', a, 'waiting', { photos: 1 }))],
    bown: [{ 'board/own': item('board', a, 'waiting') }, () => w.doc('board/own').get()], bchange: [{ 'board/own': item('board', a, 'live') }, () => w.doc('board/own').update({ status: 'waiting', title: 'Other' })],
    bdone: [{ 'board/own': item('board', a, 'live') }, () => w.doc('board/own').update({ status: 'done', doneAt: now })], bdel: [{ 'board/own': item('board', a, 'live') }, () => w.doc('board/own').delete()],
    report: [{ 'board/blive': item('board', 'zo', 'live') }, () => w.doc('board/blive').update({ reports: [a] })], mreport: [{ 'market/mlive': item('market', 'zo', 'live', { photos: 1 }) }, () => w.doc('market/mlive').update({ reports: [a] })],
    mown: [{ 'market/own': item('market', a, 'waiting', { photos: 1 }) }, () => w.doc('market/own').get()], mphotoown: [{ 'market/own': item('market', a, 'waiting', { photos: 1 }) }, () => w.doc('marketPhotos/own').set({ data: ['x'], updatedAt: 'x' })],
    join: [{ ['eventSignups/eall_' + a]: null }, () => w.doc('eventSignups/eall_' + a).set(su('eall', a))], joinpart: [{ ['eventSignups/epart_' + a]: null }, () => w.doc('eventSignups/epart_' + a).set(su('epart', a))],
    mine: [{ ['eventSignups/eall_' + a]: su('eall', a) }, () => w.doc('eventSignups/eall_' + a).update({ guests: 1 })], minepart: [{ ['eventSignups/epart_' + a]: su('epart', a) }, () => w.doc('eventSignups/epart_' + a).update({ guests: 1 })],
    minedel: [{ ['eventSignups/epart_' + a]: su('epart', a) }, () => w.doc('eventSignups/epart_' + a).delete()]
  });
  const KEEP = a => ({   // as a keeper, an organiser, the church secretary
    bwait: [{ 'board/bwait': item('board', 'zo', 'waiting') }, () => w.doc('board/bwait').get()], bok: [{ 'board/bwait': item('board', 'zo', 'waiting') }, () => w.doc('board/bwait').update({ status: 'live', by: 'Made', decidedAt: now })],
    bgone: [{ 'board/bgone': item('board', 'zo', 'live') }, () => w.doc('board/bgone').delete()], mwait: [{ 'market/mwait': item('market', 'zo', 'waiting', { photos: 1 }) }, () => w.doc('market/mwait').get()], mok: [{ 'market/mwait': item('market', 'zo', 'waiting', { photos: 1 }) }, () => w.doc('market/mwait').update({ status: 'live', by: 'Made', decidedAt: now })],
    mwphoto: [{}, () => w.doc('marketPhotos/mwait').get()], mphotodel: [{ 'marketPhotos/mdel': { data: ['x'] }, 'market/mdel': item('market', 'zo', 'live') }, () => w.doc('marketPhotos/mdel').delete()], mgone: [{ 'market/mgone': item('market', 'zo', 'live') }, () => w.doc('market/mgone').delete()],
    tell: [{}, sent(msg(a, { about: 'board', aboutId: 'bwait' }))], telllive: [{}, sent(msg(a, { about: 'market', aboutId: 'mlive' }))],
    epart: [{}, () => w.doc('events/epart').get()], put: [{}, () => w.doc('events/n' + (++n)).set(ev())], change: [{}, () => w.doc('events/eall').update({ place: 'Garden' })], gone: [{ 'events/edel': ev() }, () => w.doc('events/edel').delete()],
    note: [{}, sent(msg(a, { kind: 'event', about: 'event', aboutId: 'eall', to: ['zo', 'zmin'] }))],
    suread: [{ 'eventSignups/eall_zo': su('eall', 'zo') }, () => w.doc('eventSignups/eall_zo').get()], sulist: [{ 'eventSignups/eall_zo': su('eall', 'zo') }, () => w.collection('eventSignups').where('eventId', '==', 'eall').get()],
    suset: [{ 'eventSignups/epart_zo': su('epart', 'zo') }, () => w.doc('eventSignups/epart_zo').update({ guests: 9 })], sudel: [{ 'eventSignups/eall_zo': su('eall', 'zo') }, () => w.doc('eventSignups/eall_zo').delete()],
    ownoff: [{ ['eventSignups/eoff_' + a]: su('eoff', a) }, () => w.doc('eventSignups/eoff_' + a).update({ guests: 1 })], ownpoff: [{ ['eventSignups/epoff_' + a]: su('epoff', a) }, () => w.doc('eventSignups/epoff_' + a).update({ guests: 1 })],
    ownmore: [{ ['eventSignups/epart_' + a]: su('epart', a) }, () => w.doc('eventSignups/epart_' + a).update({ guests: 9 })], ownshut: [{ ['eventSignups/epshut_' + a]: su('epshut', a) }, () => w.doc('eventSignups/epshut_' + a).update({ guests: 1 })],
    ownmail: [{ ['eventSignups/epnomail_' + a]: su('epnomail', a) }, () => w.doc('eventSignups/epnomail_' + a).update({ email: 'made@example.com' })], owngone: [{ ['eventSignups/ezz_' + a]: su('ezz', a) }, () => w.doc('eventSignups/ezz_' + a).update({ guests: 1 })],
    ownmails: [{ ['eventSignups/eall_' + a]: su('eall', a, { mailed: ['3'], addedBy: a }) }, () => w.doc('eventSignups/eall_' + a).update({ mailed: [] })],
    addother: [{ 'eventSignups/eall_zmin': null }, () => w.doc('eventSignups/eall_zmin').set(su('eall', 'zmin', { addedBy: a }))], addedother: [{ 'eventSignups/eall_zmin': su('eall', 'zmin', { addedBy: a }) }, () => w.doc('eventSignups/eall_zmin').update({ guests: 1 })],
    service: [{}, () => w.doc('services/n' + (++n)).set({ date: day, time: '18:00', name: 'Evening', _at: x.at() })], cancelnote: [{}, sent(msg(a, { kind: 'roster', roster: 'cancelled', turns: ['zturn'] }))]
  });
  const church = more => Object.assign({ churchName: 'Made up', seniorPastorId: 'zmin', rosterExtra: [], rosterTeam: ['zo'], attendeeCan: ['names', 'write'] }, more);
  const CAN = { usual: ['names', 'write'], none: [], names: ['names'], dir: ['directory'], write: ['write'], reply: ['reply'], board: ['board'] };
  const combos = []; for (let len = 1; len <= 4; len++) for (let i = 0; i < 3 ** len; i++) combos.push(i.toString(3).padStart(len, '0').replace(/0/g, 'A').replace(/1/g, 'P').replace(/2/g, 'X'));
  const run = async (key, [first, f]) => { if (Object.keys(first).length) await seed(first); await ask(key, f); };
  const put = async (combo, entry) => { const docs = { 'roles/w@example.com': Object.assign({ role: 'member', personId: 'w1' }, combo.length > 1 ? { also: ['w2', 'w3', 'w4'].slice(0, combo.length - 1) } : {}, entry) };
    for (let i = 0; i < 4; i++) docs['people/w' + (i + 1)] = i < combo.length && combo[i] !== 'X' ? person('w' + (i + 1), combo[i] === 'P' ? 'Church Partner' : 'Attender') : null; await seed(docs); };
  for (const combo of combos.filter(c => !only || only(c))) {
    await put(combo);
    const last = 'w' + combo.length, actors = combo.length > 1 ? [last, 'w1'] : [last];
    for (const c of Object.keys(CAN)) { await seed({ 'settings/church': church({ attendeeCan: CAN[c] }) });
      for (const r of Object.keys(READS)) await ask(['R', combo, c, r].join(' '), READS[r]);
      const W = WRITES(last); for (const r of Object.keys(W)) await run(['W', combo, c, r].join(' '), W[r]); }
    for (const a of actors) {
      await seed({ 'settings/church': church() }); const O = OWN(a); for (const r of Object.keys(O)) await run(['O', combo, a, r].join(' '), O[r]);
      for (const [s, more] of [['secretary', { rosterExtra: [a] }], ['chosen', { keepers: { board: [a], market: [a] }, organisers: { events: [a] } }], ['notchosen', { rosterExtra: [a], keepers: { board: ['zo'], market: ['zo'] }, organisers: { events: ['zo'] } }]]) {
        await seed({ 'settings/church': church(more) }); const K = KEEP(a); for (const r of Object.keys(K)) await run(['K', combo, a, s, r].join(' '), K[r]);
      }
    }
    // the same sign-in with a staff role, for the answers that start with the role
    if (/^(A|P|X|AAAA|PAAA|AAAP|XXXX|AXAP)$/.test(combo)) for (const role of ['admin', 'pastor', 'rosters', 'kids']) { await put(combo, { role });
      for (const [s, more] of [['nobody', {}], ['secretary', { rosterExtra: [last] }], ['chosen', { keepers: { board: [last], market: [last] }, organisers: { events: [last] } }], ['others', { keepers: { board: ['zo'], market: ['zo'] }, organisers: { events: ['zo'] } }]]) {
        await seed({ 'settings/church': church(Object.assign({ attendeeCan: [] }, more)) });
        for (const r of Object.keys(READS)) await ask(['SR', role, combo, s, r].join(' '), READS[r]);
        for (const [g, G] of [['W', WRITES(last)], ['O', OWN(last)], ['K', KEEP(last)]]) for (const r of Object.keys(G)) await run(['S' + g, role, combo, s, r].join(' '), G[r]);
      } }
  }
  return out;
}
