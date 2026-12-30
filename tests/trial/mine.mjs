/*
 * TRIAL ONLY (the Architect's read of pull request 806, signin-four-lookups). NEVER FOR MAIN.
 * The Architect's own requests about events and event sign-ups: every kind of sign-in of one to four people (a Church Partner P, staff by
 * category S, an attender A, another category V, a record without a category N, no record at all X), each event state (on, for Church
 * Partners, cancelled, closed, without email, no guests, deleted), making, changing, reading, listing and deleting sign-ups, one's own, another's
 * on the same sign-in, someone else's, one that was added - as a member, the church secretary, an organiser by name, with another named.
 * It only writes down what the rules answer. Returns { key: '1' (allowed) | code }. Made-up people only (m1 to m4 are the sign-in).
 */
export default async function (x, part) {
  const { user, seed, why } = x;
  const out = {};
  const ask = async (k, f) => { try { await f(); out[k] = '1'; } catch (e) { out[k] = e && e.code === 'permission-denied' ? why(e) : 'X:' + (e && (e.code || e.message)); } };
  const CAT = { P: 'Church Partner', S: 'Staff', A: 'Attender', V: 'Visitor' };
  const person = (id, letter) => letter === 'X' ? null : Object.assign({ firstName: 'Made', lastName: id, familyRole: 'adult', active: true }, letter === 'N' ? {} : { category: CAT[letter] });
  const w = user('m@example.com'), now = Date.now(), day = new Date(now + 3 * 86400000).toISOString().slice(0, 10);
  const ev = more => Object.assign({ title: 'Breakfast', about: '', date: day, time: '07:30', end: '', place: 'Hall', address: '', who: 'all', signup: true, closes: '', guests: 2, email: true, status: 'live', byId: 'yo', byName: 'Made', createdAt: 'x', updatedAt: 'x' }, more);
  const su = (event, by, more) => Object.assign({ eventId: event, by, people: [by], names: ['Made'], guests: 0, email: '', lang: 'en', mailed: [], createdAt: 'x', updatedAt: 'x' }, more);
  const EV = { eall: ev(), epart: ev({ who: 'partners' }), ecan: ev({ status: 'cancelled' }), epcan: ev({ who: 'partners', status: 'cancelled' }), epshut: ev({ who: 'partners', signup: false }),
    enomail: ev({ email: false }), epnomail: ev({ who: 'partners', email: false }), epg0: ev({ who: 'partners', guests: 0 }), egone: null };
  const first = { 'people/yo': person('yo', 'P'), 'people/ymin': Object.assign(person('ymin', 'S'), { appRole: 'pastor' }), 'people/ykid': Object.assign(person('ykid', 'V'), { familyRole: 'child' }) };
  for (const e of Object.keys(EV)) first['events/' + e] = EV[e];
  await seed(first);
  let n = 0;
  const S = p => w.doc('eventSignups/' + p);
  // what is asked about event e by the person a of this sign-in; o: another person on the same sign-in ('' when alone)
  const OPS = (e, a, o) => {
    const own = e + '_' + a, oth = e + '_yo', kin = e + '_' + o;
    const q = {
      make: [{ [own]: null }, () => S(own).set(su(e, a))],
      makeguest: [{ [own]: null }, () => S(own).set(su(e, a, { guests: 1 }))],
      makemail: [{ [own]: null }, () => S(own).set(su(e, a, { email: 'made@example.com' }))],
      makemarked: [{ [own]: null }, () => S(own).set(su(e, a, { mailed: ['3'] }))],
      makefor: [{ [oth]: null }, () => S(oth).set(su(e, 'yo'))],
      makeadd: [{ [oth]: null }, () => S(oth).set(su(e, 'yo', { addedBy: a }))],
      up: [{ [own]: su(e, a) }, () => S(own).update({ guests: 1 })],
      upover: [{ [own]: su(e, a) }, () => S(own).update({ guests: 9 })],
      upmail: [{ [own]: su(e, a) }, () => S(own).update({ email: 'made@example.com' })],
      uppeople: [{ [own]: su(e, a) }, () => S(own).update({ people: [a, 'ykid'], names: ['Made', 'Made'] })],
      upmarks: [{ [own]: su(e, a, { mailed: ['3'] }) }, () => S(own).update({ mailed: [] })],
      upown: [{ [own]: su(e, a, { addedBy: a, mailed: ['3'] }) }, () => S(own).update({ mailed: [] })],
      upby: [{ [own]: su(e, a) }, () => S(own).update({ by: 'yo' })],
      other: [{ [oth]: su(e, 'yo') }, () => S(oth).update({ guests: 1 })],
      otherover: [{ [oth]: su(e, 'yo') }, () => S(oth).update({ guests: 9, people: ['yo', 'ykid'] })],
      added: [{ [oth]: su(e, 'yo', { addedBy: a }) }, () => S(oth).update({ guests: 1 })],
      get: [{ [own]: su(e, a) }, () => S(own).get()],
      getin: [{ [oth]: su(e, 'yo', { people: ['yo', a] }) }, () => S(oth).get()],
      getother: [{ [oth]: su(e, 'yo') }, () => S(oth).get()],
      list: [{ [oth]: su(e, 'yo') }, () => w.collection('eventSignups').where('eventId', '==', e).get()],
      listmine: [{ [own]: su(e, a) }, () => w.collection('eventSignups').where('by', '==', a).get()],
      del: [{ [own]: su(e, a) }, () => S(own).delete()],
      delother: [{ [oth]: su(e, 'yo') }, () => S(oth).delete()],
      deladded: [{ [oth]: su(e, 'yo', { addedBy: a }) }, () => S(oth).delete()],
      evget: [{}, () => w.doc('events/' + e).get()],
      evchange: [{ ['events/' + e]: EV[e] }, () => w.doc('events/' + e).update({ place: 'Garden' })],
      evdel: [{ ['events/n' + (++n)]: ev() }, () => w.doc('events/n' + n).delete()],
      evput: [{}, () => w.doc('events/n' + (++n)).set(ev({ who: EV[e] ? EV[e].who : 'all' }))]
    };
    if (o) Object.assign(q, {
      kin: [{ [kin]: su(e, o) }, () => S(kin).update({ guests: 1 })],
      kinover: [{ [kin]: su(e, o) }, () => S(kin).update({ guests: 9 })],
      kinmake: [{ [kin]: null }, () => S(kin).set(su(e, o))],
      kindel: [{ [kin]: su(e, o) }, () => S(kin).delete()]
    });
    return q;
  };
  const church = more => Object.assign({ churchName: 'Made up', seniorPastorId: 'ymin', rosterExtra: [], rosterTeam: ['yo'], attendeeCan: ['names', 'write'] }, more);
  const SET = a => ({ plain: {}, sec: { rosterExtra: [a] }, org: { organisers: { events: [a] } }, orgother: { rosterExtra: [a], organisers: { events: ['yo'] } }, orgnone: { rosterExtra: [a], organisers: { events: [] } } });
  const COMBOS = ['P', 'S', 'A', 'V', 'N', 'X', 'AP', 'PA', 'XP', 'PX', 'AS', 'XS', 'XA', 'AX', 'XX', 'NP', 'AAP', 'XAP', 'AXP', 'XXP', 'AAS', 'XXA', 'AXA', 'NNP', 'XXX',
    'AAAP', 'AAAS', 'XAAP', 'AXAP', 'AAXP', 'XXXP', 'XXXS', 'PXXX', 'AAAA', 'AAAX', 'XAAA', 'AXAA', 'XXXX', 'NNNP', 'VVVV', 'AAPX', 'AAPA', 'APAA', 'PAAA', 'PPPP'];
  const STAFFED = ['A', 'X', 'AAAA', 'XXXX', 'AAAP', 'XAAP'];
  const put = async (combo, entry) => { const docs = { 'roles/m@example.com': Object.assign({ role: 'member', personId: 'm1' }, combo.length > 1 ? { also: ['m2', 'm3', 'm4'].slice(0, combo.length - 1) } : {}, entry) };
    for (let i = 0; i < 4; i++) docs['people/m' + (i + 1)] = i < combo.length ? person('m' + (i + 1), combo[i]) : null; await seed(docs); };
  const round = async (tag, combo, a, o, sets) => {
    for (const s of Object.keys(sets)) { await seed({ 'settings/church': church(sets[s]) });
      for (const e of Object.keys(EV)) { const O = OPS(e, a, o);
        for (const r of Object.keys(O)) { const [docs, f] = O[r]; const d = {}; for (const p of Object.keys(docs)) d[p.indexOf('/') < 0 ? 'eventSignups/' + p : p] = docs[p]; if (Object.keys(d).length) await seed(d); await ask([tag, combo, a, s, e, r].join(' '), f); } } }
  };
  // part: 0, 1 or 2 of 3 (the combos in turn), so that three jobs can share the work; undefined: all
  const mine = COMBOS.filter((c, i) => part === undefined || i % 3 === part);
  for (const combo of mine) {
    await put(combo);
    const last = 'm' + combo.length, firstP = combo.search(/[PS]/) + 1;
    const actors = [...new Set([last, 'm1'].concat(firstP ? ['m' + firstP] : []))];
    for (const a of actors) await round('E', combo, a, combo.length > 1 ? (a === 'm1' ? 'm2' : 'm1') : '', SET(a));
    if (STAFFED.indexOf(combo) >= 0) for (const role of ['admin', 'pastor', 'rosters', 'kids']) {
      await put(combo, combo.length > 1 ? { role, roles: [role, 'member'] } : { role });
      const sets = SET(last); await round('R' + role, combo, last, combo.length > 1 ? 'm1' : '', { plain: sets.plain, org: sets.org, orgother: sets.orgother });
    }
  }
  return out;
}
