/*
 * TRIAL ONLY (the Architect's read of pull request 805, rule-steps-margin). NEVER FOR MAIN.
 * The Architect's own requests about event sign-ups and the church's settings. It only writes down what the rules answer.
 * x: { user(email) -> firestore as that sign-in, seed({ path: data | null }), del() -> FieldValue.delete(), why(error) -> short code of a refusal }
 * Returns { key: '1' (allowed) | code }. Made-up people only (ids start with z).
 */
export default async function (x, only) {
  const { user, seed, del, why } = x;
  const out = {};
  const ask = async (k, f) => { try { await f(); out[k] = '1'; } catch (e) { out[k] = e && e.code === 'permission-denied' ? why(e) : 'X:' + (e && (e.code || e.message)); } };
  const P = cat => ({ firstName: 'Z', lastName: 'Z', familyRole: 'adult', category: cat || 'Church Partner', active: true });
  const PARTNER = 'Church Partner', ATT = 'Attender';

  // ---------- who asks ----------
  // name: [roles entry (null: none), the person they act as (self), a mate on the same sign-in ('' if alone), { person: category }]
  const quad = (n, role, cats, more) => [Object.assign({ role, personId: n + 'a', also: [n + 'b', n + 'c', n + 'd'] }, more), n + 'd', n + 'a',
    { [n + 'a']: cats[0], [n + 'b']: cats[1], [n + 'c']: cats[2], [n + 'd']: cats[3] }];
  const one = (n, role, cat, more) => [Object.assign({ role, personId: n }, more), n, '', { [n]: cat }];
  const ALLP = [PARTNER, PARTNER, PARTNER, PARTNER];
  const WHO = {
    zrobot: [{ role: 'robot', uid: 'uid-zrobot@example.com' }, '', '', {}],
    zadm: one('zadm', 'admin', 'Staff'), zpas: one('zpas', 'pastor', 'Staff'),
    zsec: one('zsec', 'member', PARTNER),                                   // the church secretary (settings rosterExtra): an organiser while none are chosen
    zsec4: quad('zsec4', 'member', [ATT, ATT, ATT, PARTNER]),               // ...the fourth on one sign-in, the only Church Partner of the four
    zorg: one('zorg', 'member', PARTNER),                                   // an organiser by name, once the church chose
    zorg4: quad('zorg4', 'member', ALLP),
    zrorg: one('zrorg', 'rosters', 'Staff'),                                // staff, and an organiser by name once the church chose
    zros: one('zros', 'rosters', 'Staff'), zkid: one('zkid', 'kids', 'Staff'),
    zros4: quad('zros4', 'rosters', ALLP, { roles: ['rosters', 'member'] }),
    zmem: one('zmem', 'member', PARTNER),
    zmem2: [{ role: 'member', personId: 'zmem2a', also: ['zmem2b'] }, 'zmem2b', 'zmem2a', { zmem2a: PARTNER, zmem2b: PARTNER }],
    zmem4: quad('zmem4', 'member', ALLP),
    zatt: one('zatt', 'member', ATT), zatt4: quad('zatt4', 'member', [ATT, ATT, ATT, ATT]),
    zmix4: quad('zmix4', 'member', [ATT, ATT, ATT, PARTNER]),               // the fourth on one sign-in, the only Church Partner of the four
    zoat: one('zoat', 'member', ATT),                                       // named as secretary and as organiser, but an attendee: never an organiser
    znone: [{ role: 'member', personId: '' }, '', '', {}],
    zstr: [null, 'zstr', '', { zstr: PARTNER }]
  };
  const first = {};
  for (const w of Object.keys(WHO)) { const [role, , , cats] = WHO[w]; if (role) first['roles/' + w + '@example.com'] = role; for (const p of Object.keys(cats)) first['people/' + p] = P(cats[p]); }
  for (const p of ['zx', 'zq', 'zsen', 'zco', 'zk', 'zlib']) first['people/' + p] = P();
  await seed(first);
  const as = w => user(w + '@example.com');
  const names = Object.keys(WHO).filter(w => !only || only.indexOf(w) >= 0);

  // ---------- event sign-ups ----------
  const ev = more => Object.assign({ title: 'Breakfast', about: '', date: '2027-02-06', time: '07:30', end: '', place: 'Hall', address: '', who: 'all', signup: true, closes: '', guests: 2,
    email: true, status: 'live', byId: 'zpas', byName: 'Z', createdAt: 'x', updatedAt: 'x' }, more);
  await seed({ 'events/zon': ev(), 'events/zoff': ev({ status: 'cancelled' }), 'events/zshut': ev({ signup: false }), 'events/znomail': ev({ email: false }), 'events/zpart': ev({ who: 'partners' }),
    'events/zpnm': ev({ who: 'partners', email: false }), 'events/zgone': null });
  const EVENTS = ['zon', 'zoff', 'zshut', 'znomail', 'zpart', 'zpnm', 'zgone'];
  const su = (event, by, more) => Object.assign({ eventId: event, by, people: [by], names: ['Z'], guests: 0, email: '', lang: 'en', mailed: [], createdAt: 'x', updatedAt: 'x' }, more);
  const TWELVE = by => ['z1', 'z2', 'z3', 'z4', 'z5', 'z6', 'z7', 'z8', 'z9', 'z10', 'z11', by];
  const SETS = self => ({ more: { guests: 1 }, much: { guests: 7 }, g11: { guests: 11 }, mail: { mailed: ['3'] }, unmail: { mailed: [] }, email: { email: 'z@example.com' },
    over: { addedBy: self || 'zq' }, overx: { addedBy: 'zx' }, undo: { addedBy: del() }, by: { by: 'zq' }, none: { updatedAt: 'y' }, bad: { secret: 1 }, ppl0: { people: [] }, ppl: { people: TWELVE('zq'), names: TWELVE('zq') } });
  const MODES = [['open', { rosterExtra: ['zsec', 'zsec4d', 'zoat'] }], ['chosen', { rosterExtra: ['zsec', 'zsec4d'], organisers: { events: ['zorg', 'zorg4d', 'zrorg', 'zoat'] } }]];
  for (const [mode, st] of MODES) {
    await seed({ 'settings/church': Object.assign({ churchName: 'Trial church', seniorPastorId: 'zsen', attendeeCan: ['names'] }, st) });
    await Promise.all(names.map(async w => {
      const [, self, mate] = WHO[w], db = as(w), sets = SETS(self);
      const bys = [['o', 'zo' + w]].concat(self ? [['s', self]] : [], mate ? [['m', mate]] : []);
      const adders = [['-', undefined], ['e', ''], ['x', 'zx']].concat(self ? [['s', self]] : [], mate ? [['m', mate]] : []);
      // changing one
      for (const e of EVENTS) for (const [bk, by] of bys) for (const [ak, addedBy] of adders) for (const ml of [0, 1]) {
        const id = 'eventSignups/' + e + '_' + by, was = su(e, by, Object.assign({ mailed: ml ? ['1'] : [] }, addedBy === undefined ? {} : { addedBy }));
        for (const s of Object.keys(sets)) { await seed({ [id]: was }); await ask(['E', mode, w, 'upd', e, bk, ak, ml, s].join(' '), () => db.doc(id).update(sets[s])); }
      }
      // the whole record written again, as the app saves it (twelve people), and taken away
      for (const e of ['zon', 'zoff', 'zpart', 'zgone']) for (const [bk, by] of bys) for (const [ak, addedBy] of adders) {
        const id = 'eventSignups/' + e + '_' + by, was = su(e, by, Object.assign({ people: TWELVE(by), names: TWELVE(by) }, addedBy === undefined ? {} : { addedBy }));
        await seed({ [id]: was }); await ask(['E', mode, w, 'set', e, bk, ak, 0, 'more'].join(' '), () => db.doc(id).set(Object.assign({}, was, { guests: 1, updatedAt: 'y' })));
        await seed({ [id]: was }); await ask(['E', mode, w, 'del', e, bk, ak, 0, '-'].join(' '), () => db.doc(id).delete());
        await seed({ [id]: was }); await ask(['E', mode, w, 'get', e, bk, ak, 0, '-'].join(' '), () => db.doc(id).get());
      }
      // making one
      const NEW = { plain: {}, g1: { guests: 1 }, g3: { guests: 3 }, email: { email: 'z@example.com' }, mailed: { mailed: ['3'] }, bad: { secret: 1 } };
      for (const e of EVENTS) for (const [bk, by] of bys) for (const [ak, addedBy] of adders) for (const n of Object.keys(NEW)) {
        const id = 'eventSignups/' + e + '_' + by;
        await seed({ [id]: null }); await ask(['E', mode, w, 'new', e, bk, ak, 0, n].join(' '), () => db.doc(id).set(su(e, by, Object.assign({}, NEW[n], addedBy === undefined ? {} : { addedBy }))));
      }
    }));
  }

  // ---------- the church's settings ----------
  const tick = { can: ['settings'] }, quadS = (n, pos, more) => { const ids = [n + 'a', n + 'b', n + 'c']; ids.splice(pos, 0, 'zsen'); return Object.assign({ role: 'pastor', roles: ['pastor', 'member'], personId: ids[0], also: ids.slice(1) }, more); };
  const SW = {
    zadm: null, zros: null, zkid: null, zmem: null, znone: null, zstr: null, zpas: null,                              // as above
    ypt: Object.assign({ role: 'pastor', personId: 'ypt' }, tick),                                                    // a Pastor with the "settings" tick
    ysn: { role: 'pastor', personId: 'zsen' }, yst: Object.assign({ role: 'pastor', personId: 'zsen' }, tick),        // the Senior Pastor, without and with the tick
    ysn4: quadS('ysn4', 3), yst4: quadS('yst4', 3, tick), yst1: quadS('yst1', 0, tick), ysn2: quadS('ysn2', 1),        // ...on a sign-in of four: fourth, fourth with the tick, first, second
    ysm: { role: 'member', personId: 'zsen' },                                                                       // a sign-in for the Senior Pastor's person that is not a Pastor's
    yco: { role: 'member', personId: 'zco' },                                                                        // the pastoral care coordinator
    ynp: Object.assign({ role: 'pastor', personId: '' }, tick)                                                        // a Pastor's sign-in with no person
  };
  const sFirst = {}; for (const w of Object.keys(SW)) if (SW[w]) sFirst['roles/' + w + '@example.com'] = SW[w];
  for (const n of ['ysn4', 'yst4', 'yst1', 'ysn2']) for (const l of ['a', 'b', 'c']) sFirst['people/' + n + l] = P();
  sFirst['people/ypt'] = P(); await seed(sFirst);
  const at20 = '2027-01-02T10:00:00Z', at24 = '2027-01-02T10:00:00.000Z';
  const BASE = { churchName: 'Trial church', seniorPastorId: 'zsen', careCoordIds: ['zco'], attendeeCan: ['names', 'write'], pastorCan: ['settings'], seniorCan: [], librarianIds: ['zlib'], librarianReviewedAt: at24,
    keepers: { board: ['zsec'], petty: ['zk'] }, pettyLevel: 50000, pettySelfApprove: false, rosterExtra: [], rosterTeam: ['zadm', 'zros'], carers: { visits: ['zmem'] }, careRemindOn: true };
  const BEFORE = { full: BASE, bare: { churchName: 'Trial church', seniorPastorId: 'zsen' }, broch: Object.assign({}, BASE, { brochures: { a: 'b' } }), nosen: Object.assign({}, BASE, { seniorPastorId: '' }),
    unsen: (() => { const c = Object.assign({}, BASE); delete c.seniorPastorId; return c; })() };
  const CH = {
    name: { churchName: 'Other' }, noop: { churchName: 'Trial church' },
    lib: { librarianIds: ['zmem'], librarianReviewedAt: at24 }, libdate: { librarianReviewedAt: at20 }, libonly: { librarianIds: ['zmem'] }, lib19: { librarianIds: ['zmem'], librarianReviewedAt: at20.slice(0, 19) },
    lib40: { librarianReviewedAt: at24 + '0123456789abcdef' }, lib41: { librarianReviewedAt: at24 + '0123456789abcdefg' }, libtext: { librarianIds: 'zmem', librarianReviewedAt: at24 }, libnum: { librarianIds: ['zmem'], librarianReviewedAt: 20270102100000000000 },
    libgone: { librarianIds: del(), librarianReviewedAt: at24 }, dategone: { librarianReviewedAt: del() }, libname: { librarianIds: ['zmem'], librarianReviewedAt: at24, churchName: 'Other' },
    att: { attendeeCan: ['names', 'board'] }, att0: { attendeeCan: [] }, attbad: { attendeeCan: ['names', 'everything'] }, atttext: { attendeeCan: 'names' }, attgone: { attendeeCan: del() }, attlib: { attendeeCan: ['names'], librarianIds: ['zmem'], librarianReviewedAt: at24 },
    attlevel: { attendeeCan: ['names'], pettyLevel: 1 },
    level: { pettyLevel: 60000 }, level0: { pettyLevel: 0 }, levelneg: { pettyLevel: -1 }, leveltext: { pettyLevel: '5' }, levelgone: { pettyLevel: del() }, own: { pettySelfApprove: true }, owntext: { pettySelfApprove: 'yes' },
    keep: { keepers: { board: ['zsec'], petty: ['zmem'] } }, keepall: { keepers: { board: ['zsec'], petty: ['zmem'] }, pettyLevel: 0, pettySelfApprove: true }, keepboard: { keepers: { board: ['zmem'], petty: ['zk'] } },
    keepboth: { keepers: { board: ['zmem'], petty: ['zmem'] } }, keeponly: { keepers: { petty: ['zmem'] } }, keepgone: { keepers: del() }, keeptext: { keepers: 'zmem' },
    levelname: { pettyLevel: 60000, churchName: 'Other' }, levellib: { pettyLevel: 60000, librarianIds: ['zmem'], librarianReviewedAt: at24 },
    senior: { seniorPastorId: 'zpas' }, seniorself: { seniorPastorId: 'ypt' }, pastorcan: { pastorCan: ['settings', 'access'] }, seniorcan: { seniorCan: ['leave'] },
    visitors: { carers: { visits: ['zmem', 'zk'] } }, coord: { careCoordIds: ['zmem'] }, concern: { careConcernIds: ['zmem'] }, communion: { communionIds: ['zmem'] }, remind: { careRemindOn: false }, keepyears: { visitsKeep: 12 },
    broch: { brochures: { c: 'd' } }, brochgone: { brochures: del() }, organisers: { organisers: { events: ['zmem'] } },
    extra: { rosterExtra: ['zmem'], rosterTeam: ['zadm', 'zros', 'zmem'] }, extrapastor: { rosterExtra: ['zpas'], rosterTeam: ['zadm', 'zros', 'zpas'] }, extraself: { rosterExtra: ['zsen'], rosterTeam: ['zadm', 'zros', 'zsen'] }
  };
  const swho = Object.keys(SW).filter(w => !only || only.indexOf(w) >= 0);
  if (!only || only.indexOf('SETTINGS') >= 0 || swho.length) {
    await seed({ 'people/zpas': Object.assign(P('Staff'), { appRole: 'pastor' }), 'people/zsen': Object.assign(P('Staff'), { appRole: 'pastor' }), 'people/zmem': Object.assign(P(), { appRole: 'member' }),
      'people/zadm': Object.assign(P('Staff'), { appRole: 'admin' }), 'people/zros': Object.assign(P('Staff'), { appRole: 'rosters' }) });
    for (const b of Object.keys(BEFORE)) for (const c of Object.keys(CH)) for (const w of swho) {
      await seed({ 'settings/church': BEFORE[b] }); await ask(['S', b, w, c].join(' '), () => as(w).doc('settings/church').update(CH[c]));
    }
    // another settings record, with and without a Senior Pastor of its own written into it; making and deleting one
    for (const [bk, was] of [['plain', { a: 1 }], ['named', { a: 1, seniorPastorId: 'zsen' }], ['namedpt', { a: 1, seniorPastorId: 'ypt' }]]) for (const c of ['att', 'lib', 'level', 'keeponly', 'name']) for (const w of swho) {
      await seed({ 'settings/church': BASE, 'settings/zother': was }); await ask(['S2', bk, w, c].join(' '), () => as(w).doc('settings/zother').update(CH[c]));
    }
    for (const w of swho) {
      await seed({ 'settings/church': BASE, 'settings/znew': null }); await ask(['S3 new', w].join(' '), () => as(w).doc('settings/znew').set({ a: 1 }));
      await seed({ 'settings/znew': { a: 1 } }); await ask(['S3 del', w].join(' '), () => as(w).doc('settings/znew').delete());
      await seed({ 'settings/church': BASE }); await ask(['S3 get', w].join(' '), () => as(w).doc('settings/church').get());
    }
  }
  return out;
}
