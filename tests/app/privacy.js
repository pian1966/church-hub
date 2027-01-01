/* Church & Trellis – browser test, part: what "Delete their information" removes and what it keeps (js/mod-privacy.js; docs/POPIA.md "A
 * request to be deleted: what goes and what stays"). One made-up person is put into every list that can hold a person's id or name – the
 * lists are read from COLLECTIONS in js/store.js, so a new list must be added here – their information is deleted from Privacy → Requests, and
 * every record that still holds their id, name, email or number is listed. In the demo, and again in live mode on the stand-in database.
 * One part of tests/app.test.js, which starts the browser and runs every part in turn: node tests/app.test.js */
'use strict';
const WHO = { id: 'pz9', first: 'Zanele', last: 'Testperson', known: 'Zazi', email: 'zanele@example.com', mobile: '083 555 0199', street: '9 Made-up Lane' };
const day = n => { const d = new Date(Date.now() + 2 * 36e5 + n * 864e5); return d.toISOString().slice(0, 10); };

/** Every list of js/store.js, with one record (or more) that holds the person. A function gets the church as it is, to name real services.
 *  A text: why no record of that list can hold a person (or why it isn't tried here). */
function places(data) {
  const id = WHO.id, name = WHO.first + ' ' + WHO.last, known = WHO.known + ' ' + WHO.last, at = day(-5) + ' 09:00';
  const byDay = data.services.slice().sort((a, b) => a.date + a.id < b.date + b.id ? -1 : 1), next = byDay.filter(s => s.date > day(0))[0], past = byDay.filter(s => s.date < day(0)).pop();   // always the same two
  const ym = day(0).slice(0, 7);
  return {
    people: [{ id, firstName: WHO.first, lastName: WHO.last, preferredName: WHO.known, email: WHO.email, mobile: WHO.mobile, familyId: 'fz9', familyRole: 'adult', category: 'Church Partner', active: true, appRole: 'member', source: 'sample', createdAt: at,
      birthDate: '1980-05-05', maritalStatus: 'Married', address: { street: WHO.street, city: 'Howick', postcode: '3290' }, keyDates: [{ label: 'Baptism', date: '2001-01-01' }], staff: { category: 'Office Staff', start: '2020-01-01', workDays: '' } },
      // Someone else, whose own record names the person: theirs, not the person's
      { id: 'pz8', firstName: 'Bheki', lastName: 'Example', email: 'bheki@example.com', mobile: '083 555 0100', familyId: 'fz8', familyRole: 'adult', category: 'Church Partner', active: true, appRole: 'member', source: 'sample', createdAt: at, spouseId: id, maritalStatus: 'Married' },
      // The child of someone else whom the person must not collect
      { id: 'pz7', firstName: 'Sipho', lastName: 'Example', familyId: 'fz8', familyRole: 'child', category: 'Child', active: true, appRole: 'member', source: 'sample', createdAt: at }],
    families: [{ id: 'fz9', name: WHO.last + ' family', custom: false }, { id: 'fz8', name: 'Example family', custom: false, couples: ['pz8|' + id] }],
    consents: [{ id: 'cz1', personId: id, purpose: 'Church records', given: true, date: day(-90), method: 'Online form', recordedBy: 'Linda Pillay' },
      { id: 'cz2', personId: 'p12', purpose: 'Photos', given: true, date: day(-90), method: 'Paper form', recordedBy: 'Linda Pillay', guardianId: id },
      { id: 'cz5', personId: id, purpose: 'Email', given: true, date: day(-90), method: 'Online form', recordedBy: 'Linda Pillay', k: 'madeupkeymadeupkeymade' },
      { id: 'cz4', personId: 'pz8', purpose: 'Church directory', given: true, date: day(-90), method: 'Online form', recordedBy: 'Linda Pillay' }],
    notes: [{ id: 'nz1', personId: id, text: 'A made-up pastoral note.', by: 'Thandi Mokoena', at: day(-9) }],
    officeNotes: [{ id: 'oz1', personId: id, text: 'A made-up office note.', by: 'Linda Pillay', at: day(-9) }],
    teams: [{ id: 'tz1', name: 'Made-up department', leaderIds: [id, 'p17'], leadSince: { [id]: at }, rosteredBy: 'leaders' },
      // A department they led for a while: a Pastor without the roster tick took them off it before such a Pastor could take the time out too (js/store.js dropTeamLeader)
      { id: 'tz2', name: 'Made-up second department', leaderIds: ['p17'], leadSince: { [id]: at, p17: at }, rosteredBy: 'office' }],
    positions: 'positions and their department: nobody is on them',
    skills: [{ id: id + '_door', personId: id, positionId: 'door', frequency: 'monthly', times: [] }, { id: id + '_poz1', personId: id, positionId: 'poz1', frequency: 'monthly', times: [] }],   // poz1: POSITION below
    // A service plan (js/order.js) names who leads an item by their id, and so does its list of changes
    services: [past, next].map(s => Object.assign({}, s, { order: [{ id: 'oz1', k: 'reading', t: 'Made-up reading', m: 5, who: id }, { id: 'oz2', k: 'sermon', t: '', m: 25, who: 'p14' }, { id: 'oz3', k: 'other', t: 'Made-up prayers', m: 5, pos: 'prayer', also: [{ who: id }, { name: 'Made-up visitor' }] }, { id: 'oz4', k: 'other', t: 'Made-up notices', m: 5, who: id, also: [{ who: 'p14' }] }], orderOk: { at: Date.now(), by: 'p01' }, orderLog: [] })),
    assignments: [{ id: 'az1', serviceId: past.id, positionId: 'door', personId: id, status: 'accepted', state: 'published', source: 'manual', teamId: 'welcome', periodId: past.date.slice(0, 7) },
      { id: 'az2', serviceId: next.id, positionId: 'door', personId: id, status: 'accepted', state: 'published', source: 'manual', teamId: 'welcome', periodId: next.date.slice(0, 7), updatedBy: 'p01' },
      // Other people's places, with the person on the list of who could take them
      { id: 'az3', serviceId: past.id, positionId: 'door', personId: 'p15', status: 'accepted', state: 'published', source: 'manual', teamId: 'welcome', periodId: past.date.slice(0, 7), cover: ['p14', id], coverNames: ['Tim Jacobs', known] },
      { id: 'az4', serviceId: next.id, positionId: 'tea', personId: 'p15', status: 'declined', state: 'published', source: 'manual', teamId: 'hosp', periodId: next.date.slice(0, 7), cover: ['p14', id], coverNames: ['Tim Jacobs', known] },
      // A reading they practised (js/order.js: the passage, then the end of the reader's record number): on a past place of theirs, and on one someone else took over
      { id: 'az5', serviceId: past.id, positionId: 'read', personId: id, status: 'accepted', state: 'published', source: 'manual', teamId: 'welcome', periodId: past.date.slice(0, 7), practised: 'Luke 2:1-7 ~' + id },
      { id: 'az6', serviceId: next.id, positionId: 'read', personId: 'p15', status: 'accepted', state: 'published', source: 'manual', teamId: 'welcome', periodId: next.date.slice(0, 7), practised: 'Luke 2:1-7 ~' + id },
      // A place told since the lists of who could step in have a record of their own (standIns): the person is on that one
      { id: 'az7', serviceId: next.id, positionId: 'sound', personId: 'p15', status: 'declined', state: 'published', source: 'manual', teamId: 'tech', periodId: next.date.slice(0, 7) }],
    standIns: [{ id: 'az7', ids: ['p14', id, 'p16'], names: ['Tim Jacobs', known, 'Pat Example'], date: next.date, updatedAt: at }],
    groups: [{ id: 'gz1', name: 'Made-up serving group', kind: 'together', strength: 'must', memberIds: [id, 'p14', 'p15'], byId: id, byName: known, askedAt: at },
      { id: 'gz2', name: 'Made-up team', kind: 'lineup', teamId: 'welcome', memberIds: [id, 'p14'], seats: [{ p: 'door', id: id, n: 'Zazi T.' }, { p: 'door', id: 'p14', n: 'Tim J.' }], leaderId: id, times: [], every: 'monthly', order: 9 }],
    apart: [{ id: 'xz1', kind: 'apart', name: 'Made-up pair', memberIds: [id, 'p14'], note: '' }, { id: 'xz2', personId: id, otherId: 'p15', note: 'made up', createdAt: at }],
    customGroups: [{ id: 'cgz', name: 'Made-up church group', description: '', memberIds: [id, 'p14'], visibility: 'members' }],
    applicationDocuments: 'documents shown on the membership form: no people',
    blockouts: [{ id: 'bz1', personId: id, from: day(20), to: day(22), reason: 'made up' }],
    dsr: [{ id: 'dz1', personId: id, kind: 'Deletion', received: day(-2), due: day(28), status: 'Open', notes: '' }],
    breaches: 'what an Administrator typed about an incident: no person is chosen',
    audit: [{ id: 'auz1', at, who: 'Linda Pillay', action: 'Edited ' + known, target: 'people/' + id }],
    elvantoSync: [{ id: 'lz1', personId: id, name: known, start: day(-40), end: day(-38), want: 'Unavailable', have: '', haveNote: '', status: 'Done', note: '' }],
    robotStatus: 'when each robot last ran: no people',
    guardians: [{ id: 'guz1', childId: 'p12', adultId: id, relationship: 'Aunt', canConsent: false, primary: false, mayCollect: true, confirmed: true }],
    noCollect: [{ id: 'ncz1', childId: 'pz7', personId: id, name: '', note: 'made up' }, { id: 'ncz2', childId: id, personId: 'p15', name: '', note: 'made up' }],
    serveOffers: [{ id: 'soz1', personId: id, positionId: 'tea', teamId: 'hosp', kind: 'join', frequency: 'monthly', note: '', status: 'waiting', createdAt: at }],
    serveStops: [{ id: 'stoppedz1', personId: id, positionId: 'tea', kind: 'stop', status: 'waiting', createdAt: at, updatedAt: at },
      { id: 'stoppedz2', personId: id, positionId: 'door', kind: 'stop', byOffice: true, status: 'waiting', createdAt: at, updatedAt: at }],
    serveSwaps: [{ id: 'az2', fromId: id, fromName: known, toId: 'p14', toName: 'Tim Jacobs', serviceId: next.id, positionId: 'door', status: 'asked', turn: { id: 'az2', personId: id } },
      { id: 'az4', mode: 'next', fromId: 'p15', fromName: 'Clare Jacobs', toId: 'p14', toName: 'Tim Jacobs', toIds: [], nos: [], chain: ['p14', id, 'p16'], asked: ['p14'], before: [], untilMs: Date.now() + 36e5, teamId: 'hosp', serviceId: next.id, positionId: 'tea', status: 'asked', turn: { id: 'az4', personId: 'p15', cover: ['p14', id], coverNames: ['Tim Jacobs', known] } },
      { id: 'az7', mode: 'next', fromId: 'p15', fromName: 'Clare Jacobs', toId: 'p14', toName: 'Tim Jacobs', toIds: [], nos: [], chain: ['p14', id, 'p16'], names: ['Tim Jacobs', known, 'Pat Example'], asked: ['p14'], before: [], untilMs: Date.now() + 36e5, teamId: 'tech', serviceId: next.id, positionId: 'sound', status: 'asked', turn: { id: 'az7', personId: 'p15' } }],
    awayAsks: [{ id: 'aaz1', from: day(1), to: day(60), people: [id, 'p14'], free: [id], away: [], fromId: 'p02', fromName: 'Thandi Mokoena' },
      { id: 'aaz2', from: day(1), to: day(60), people: ['p14'], free: [], away: [], fromId: id, fromName: known }],
    crews: [{ id: past.id, people: [id, 'p14'], list: [{ id: id, n: 'Zazi T.', p: 'door' }, { id: 'p14', n: 'Tim J.', p: 'door' }] }, { id: next.id, people: [id, 'p14'], list: [{ id: id, n: 'Zazi T.', p: 'door' }, { id: 'p14', n: 'Tim J.', p: 'door' }] }],
    rosterPeriods: 'a month: draft, ready or published',
    teamPools: [{ id: 'tz1', ids: [id, 'p17'], people: [{ id: id, n: 'Zazi T.' }, { id: 'p17', n: 'Megan S.' }], groups: [] }],
    declineNotes: [{ id: 'mz2', fromId: id, to: ['p01'], text: 'made up' }],
    elvantoFound: [{ id: 'unavailable', readAt: at, rows: 1, unread: 0, pages: 1, entries: [{ name: known, from: day(5), to: day(6), fromLeave: false }] }],
    careGroups: [{ id: 'kz1', name: 'Made-up Care Group', leaderIds: [id], memberIds: [id, 'p14'], names: { [id]: known, p14: 'Tim Jacobs' } },
      { id: 'kz2', type: 'life', name: 'Made-up Midweek Group', leaderIds: ['p14', id], memberIds: ['p14', id], names: { [id]: known, p14: 'Tim Jacobs' }, roles: { [id]: 'coleader' } }],
    careShare: [{ id: 'kz1:' + id, groupId: 'kz1', personId: id, firstName: WHO.first, lastName: WHO.last, ok: true, mobile: WHO.mobile }, { id: 'kz2:' + id, groupId: 'kz2', personId: id, firstName: WHO.first, lastName: WHO.last, ok: false }],
    words: 'the church’s own wording: no people',
    wordIdeas: [{ id: 'wz1', lang: 'zu', en: 'Done', text: 'Kwenziwe', note: '', personId: id, name: known, status: 'waiting', createdAt: at }],
    detailChanges: [{ id: 'dcz1', personId: id, maritalStatus: 'Married', note: 'made up', status: 'waiting', createdAt: at },
      { id: 'del_' + id, personId: id, note: 'made up', status: 'checked', createdAt: at }],   // asked on Me to be deleted (js/my-privacy.js)
    emailPrompts: 'which of the day’s emails were sent: ids of dates, cleared each day',
    messages: [{ id: 'mz1', kind: 'people', groupId: '', audience: '', title: 'Made up', body: 'A made-up message.', fromId: id, fromName: known, to: ['p01', 'p14'], deliveredBy: [], readBy: [id], createdAt: at, updatedAt: at },
      { id: 'mz2', kind: 'roster', roster: 'declined', turns: ['az1'], title: known + ' can’t make it', body: 'Made up', fromId: id, fromName: known, to: ['p01'], deliveredBy: [], readBy: [], createdAt: at, updatedAt: at },
      { id: 'mz3', kind: 'people', groupId: '', audience: '', title: 'To them', body: 'A made-up message.', fromId: 'p02', fromName: 'Thandi Mokoena', to: [id, 'p14'], deliveredBy: [id], readBy: [id], createdAt: at, updatedAt: at },
      { id: 'mz4', kind: 'direct', groupId: '', audience: known, title: 'Only to them', body: 'A made-up message.', fromId: 'p02', fromName: 'Thandi Mokoena', to: [id], deliveredBy: [], readBy: [], createdAt: at, updatedAt: at }],
    msgGroups: [{ id: 'mgz', name: 'Made-up message group', leaderIds: [id], memberIds: [id, 'p14'], names: { [id]: known, p14: 'Tim Jacobs' } }],
    partnerApps: [{ id: 'paz1', personId: id, spouse: '', faith: 'made up', status: 'waiting', createdAt: at }],
    leaderBodies: [{ id: 'lbz', name: 'Made-up leaders', open: true, memberIds: [id, 'p03'], names: { [id]: known, p03: 'Pieter van Wyk' }, seats: { [id]: { role: 'Chair', roles: ['Chair'], from: '2024-01-01' }, p03: {} }, past: [] },
      { id: 'lbz2', name: 'Made-up elders', open: true, memberIds: ['p03'], names: { p03: 'Pieter van Wyk' }, seats: { p03: {} }, past: [{ personId: id, name: known, role: 'Secretary', from: '2018-01-01', to: '2020-01-01' }] },
      // The Council's list of certificates of membership still to give (js/people/apply.js): they are not a member of it
      { id: 'lbz3', name: 'Made-up Council', open: true, memberIds: ['p03'], names: { p03: 'Pieter van Wyk' }, seats: { p03: {} }, past: [], certs: [{ personId: id, name: known, on: day(-4) }, { personId: 'p14', name: 'Tim Jacobs', on: day(-3) }] }],
    archive: [{ id: 'arz1', title: 'Contract of ' + known, cat: 'contracts', date: day(-400), note: '', access: 'private', bodyId: '', aboutId: id, aboutName: known, shownTo: id, link: '', by: 'Linda Pillay' }],
    books: 'the items: a donor’s name is typed text, no person is chosen',
    loans: [{ id: 'lnz1', bookId: 'bk1', title: 'Made-up book', personId: id, name: known, mobile: WHO.mobile, visitor: false, out: day(-10), due: day(11), back: '', reminded: '' },
      { id: 'lnz2', bookId: 'bk1', title: 'Made-up book', personId: id, name: known, mobile: '', visitor: false, out: day(-100), due: day(-79), back: day(-80), reminded: '' }],
    libraryDuplicateIgnores: 'pairs of items', libraryChecks: 'titles and authors',
    bookReviews: [{ id: id + '~bk1', bookId: 'bk1', personId: id, name: known, stars: 4, text: 'Made-up review', agreed: true, notice: 1, at, hidden: false }],
    libraryStats: 'numbers for each item (the last review counted is named by its id until the next one)',
    board: [{ id: 'bnz1', kind: 'offer', title: 'Made-up offer', body: 'Made up', phone: WHO.mobile, personId: id, name: WHO.known, status: 'live', endsAt: Date.now() + 9 * 864e5, renews: 0, note: '', by: 'Linda', decidedAt: Date.now() - 864e5, doneAt: 0, reports: [], createdAt: at, updatedAt: at },
      { id: 'bnz2', kind: 'need', title: 'Someone else’s notice', body: 'Made up', phone: '', personId: 'p14', name: 'Tim', status: 'live', endsAt: Date.now() + 9 * 864e5, renews: 0, note: '', by: WHO.known, decidedAt: Date.now() - 864e5, doneAt: 0, reports: [id], createdAt: at, updatedAt: at }],
    market: [{ id: 'mkz1', kind: 'sale', title: 'Made-up chair', body: 'Made up', personId: id, name: WHO.known, price: 100, offer: false, condition: 'good', category: 'furniture', area: 'Howick', photos: 1, thumb: '', status: 'live', endsAt: Date.now() + 9 * 864e5, renews: 0, note: '', by: 'Linda', decidedAt: Date.now() - 864e5, doneAt: 0, reports: [], createdAt: at, updatedAt: at }],
    marketPhotos: [{ id: 'mkz1', data: ['data:image/jpeg;base64,AAAA'] }],
    studies: [{ id: 'syz1', groupId: 'kz2', groupName: 'Made-up Midweek Group', date: day(1), time: '19:00', meet: 'https://example.com/x', notes: '', topic: '', open: false, showFrom: 0, to: ['p14', id], fromId: id, fromName: known, createdAt: at }],
    events: [{ id: 'evz1', title: 'Made-up event', about: '', date: day(9), time: '10:00', end: '', place: '', address: '', who: 'all', signup: true, closes: '', guests: 2, email: true, status: 'live', byId: id, byName: known, createdAt: at },
      { id: 'evz2', title: 'Made-up past event', about: '', date: day(-9), time: '10:00', end: '', place: '', address: '', who: 'all', signup: true, closes: '', guests: 2, email: true, status: 'live', byId: 'p03', byName: 'Pieter van Wyk', createdAt: at }],
    eventSignups: [{ id: 'evz1_' + id, eventId: 'evz1', by: id, people: [id, 'pz8'], names: [known, 'Bheki Example'], guests: 1, email: WHO.email, lang: 'en', mailed: [], createdAt: at, updatedAt: at },
      { id: 'evz1_p14', eventId: 'evz1', by: 'p14', people: ['p14', id], names: ['Tim Jacobs', known], guests: 0, email: '', lang: 'en', mailed: [], createdAt: at, updatedAt: at },
      { id: 'evz2_' + id, eventId: 'evz2', by: id, people: [id], names: [known], guests: 0, email: '', lang: 'en', mailed: [], createdAt: at, updatedAt: at }],
    appUse: [{ id, days: {} }],
    history: [{ id: 'hvz1', c: 'people', rid: id, at, by: 'p01', byName: 'Linda Pillay', kind: 'edit', before: { id, firstName: WHO.first, lastName: WHO.last, mobile: '1' }, after: { id, firstName: WHO.first, lastName: WHO.last, mobile: '2' }, fields: ['mobile'] },
      { id: 'hvz2', c: 'leaderBodies', rid: 'lbz', at, by: 'p01', byName: 'Linda Pillay', kind: 'edit', before: { id: 'lbz', name: 'Leaders', names: { [id]: known } }, after: { id: 'lbz', name: 'Made-up leaders', names: { [id]: known } }, fields: ['name'] },
      // Other records' versions that carry the person's name, each in its own way; the record itself may name them no more
      ...[['hvz3', 'careGroups', 'kz1', { memberIds: [id, 'p14'], leaderIds: [], names: { [id]: known, p14: 'Tim Jacobs' } }, { memberIds: ['p14'], leaderIds: [], names: { p14: 'Tim Jacobs' } }],
        ['hvz4', 'groups', 'gz2', { kind: 'lineup', memberIds: ['p14'], seats: [] }, { kind: 'lineup', memberIds: [id, 'p14'], seats: [{ p: 'door', id, n: 'Zazi T.' }] }],
        ['hvz5', 'groups', 'gz1', { kind: 'together', memberIds: ['p14', 'p15'], byId: id, byName: known }, { kind: 'together', memberIds: ['p14', 'p15', 'p16'], byId: id, byName: known }],
        ['hvz6', 'events', 'evz1', { title: 'Old title', byId: id, byName: known }, { title: 'Made-up event', byId: id, byName: known }],
        ['hvz7', 'studies', 'syz1', { topic: 'x', fromId: id, fromName: known }, null], ['hvz8', 'families', 'fz9', { name: 'Old ' + WHO.last }, { name: WHO.last + ' family' }],
        ['hvz9', 'leaderBodies', 'lbz2', { memberIds: ['p03'], names: { p03: 'Pieter van Wyk' }, past: [{ personId: id, name: known }] }, { memberIds: ['p03'], names: { p03: 'Pieter van Wyk' }, past: [] }],
        // These stay: only their record number; nobody but others; and a change they made themselves, which says who made it
        ['hvzA', 'customGroups', 'cgz', { name: 'Old', memberIds: [id, 'p14'] }, { name: 'Made-up church group', memberIds: [id, 'p14'] }],
        ['hvzB', 'careGroups', 'kz1', { name: 'Old', memberIds: ['p14'], names: { p14: 'Tim Jacobs' } }, { name: 'Made-up Care Group', memberIds: ['p14'], names: { p14: 'Tim Jacobs' } }],
        ['hvzC', 'families', 'fz8', { name: 'Old' }, { name: 'Example family' }], ['hvzD', 'families', 'fz8', { name: 'Older' }, { name: 'Old' }, id, known]
      ].map(v => ({ id: v[0], c: v[1], rid: v[2], at, by: v[5] || 'p01', byName: v[6] || 'Linda Pillay', kind: v[4] ? 'edit' : 'remove', before: Object.assign({ id: v[2] }, v[3]), after: v[4] && Object.assign({ id: v[2] }, v[4]), fields: v[4] ? ['name'] : [] }))],
    pettyTins: [{ id: 'ptz1', name: 'Made-up wallet', kind: 'personal', users: [id], float: 10000, low: 1000, colour: '#2F7D6B', active: true, cash: 5000, steps: 1, lastEntry: 'pez1', by: 'p05' }],
    pettyEntries: [{ id: 'pez1', tin: 'ptz1', type: 'spend', kind: 'cash', amount: 5000, taken: 5000, what: 'Made up', category: 'Other', date: day(-20), by: id, status: 'approved', keeperOk: 'p05', secondOk: '', note: '', step: 1, createdAt: at }],
    pettyMonths: [{ id: 'ptz1_2020-01', tin: 'ptz1', month: '2020-01', expected: 0, counted: 0, difference: 0, closedBy: id, closedAt: at, note: '' }],
    pettyNames: [{ id, name: known }],
    remindPrefs: [{ id, email: true, away: [] }],
    lifeAsks: [{ id: 'kz2_' + id, groupId: 'kz2', personId: id, name: known, note: '', status: 'asked', createdAt: at }],
    care: [{ id, open: true, level: 2, why: 'ill', where: 'home', visitors: ['p17'], consent: 'person', forList: true, forGroup: '', gid: '', card: { name: known, ini: 'ZT' }, log: [] },
      { id: 'pz8', open: true, level: 3, why: 'ill', where: 'home', visitors: [id], consent: 'person', forList: false, forGroup: '', gid: '', card: { name: 'Bheki Example', ini: 'BE' }, log: [] }],
    careIll: [{ id, name: known, level: 2, where: 'home', place: '', since: '', last: '' }],
    careDue: [{ id, due: day(3), who: ['p17'] }],
    visits: [{ id: 'vz1', pid: id, day: day(-3), kind: 'visit', where: 'home', createdBy: 'p17', by: ['p17'], ill: true, gid: '', writerRole: 'other' }, { id: 'vz2', pid: 'pz8', day: day(-3), kind: 'visit', where: 'home', createdBy: id, by: [id], ill: false, gid: '', writerRole: 'other' }],
    visitNotes: [{ id: 'vz1', v: 'vz1', pid: id, text: 'A made-up visit note.', privacy: 1, createdBy: 'p17', writerRole: 'other', gid: '', about: '' }],
    careNeeds: [{ id: 'nez1', pid: id, kind: 'meal', text: 'Made up', who: 'p17', by: day(3), done: false, createdBy: 'p02', gid: '' }],
    careRefs: [{ id: 'p14_20260101_0', name: known, pid: id, from: 'p14', at, state: 'new' }],
    careFlags: 'that something waits (its kind and who sent it), never whom it is about',
    careReturns: [{ id: ym + '_' + id, visits: 1, calls: 0, me: 'well' }],
    careTeam: [{ id, since: '2026-01-01', state: 'active' }],
    careRounds: [{ id: ym, week: day(0), rows: { [id]: { name: known, addr: WHO.street, area: 'Howick', place: '' } }, done: {} }],
    careMonth: [{ id: ym, by: { [id]: 1 } }],
    careStats: 'numbers only', visitPlaces: 'hospitals and homes',
    careTally: [{ id: 'last', v: 'vz1', h: { [id]: day(-3) } }],
    // The song library (js/songs.js): the key each singer sings a song in, on a page of songs
    songs: [{ id: 'p0001', v: 1, s: { sgz1: { t: 'Made-up song', key: 'D', keys: { [id]: 'A', p14: 'G' } }, sgz2: { t: 'Another made-up song', keys: { [id]: 'C' } } } }],
    // Email to a group: one they sent themselves, and one that still waits, with them on its list and on the list of who may be emailed
    mailOut: [{ id: 'moz1', kind: 'group', subject: 'Made up', text: 'Made up', lang: 'en', group: { kind: 'serving', id: '', name: 'Everyone who serves' }, by: id, byName: known, n: 1, of: 1, file: null, status: 'done', why: '', sent: 0, fail: [id], days: {}, cur: '', createdAt: new Date(Date.now() - 864e5).toISOString() },
      { id: 'moz2', kind: 'group', subject: 'Made up', text: 'Made up', lang: 'en', group: { kind: 'everyone', id: '', name: 'Everyone' }, by: 'p01', byName: 'Linda Pillay', n: 2, of: 2, file: null, status: 'waiting', why: '', sent: 0, fail: [], days: {}, cur: '', createdAt: new Date(Date.now() - 864e5).toISOString() }],
    mailTo: [{ id: 'moz2~0', send: 'moz2', no: '0', list: [{ i: 'p14', e: 'tim.made.up@example.com', n: 'Tim', k: 'cq1.madeupkeymadeupkeymade' }, { i: id, e: WHO.email, n: WHO.known, k: 'cz5.madeupkeymadeupkeymade' }], e: ['tim.made.up@example.com', WHO.email] }],
    mailRoll: [{ id: 'all', k: { [id]: 'cz5.madeupkeymadeupkeymade' }, e: [WHO.email], at: new Date(Date.now() - 864e5).toISOString(), by: 'p01' }],
    leaveCheck: [{ id: 'card', staff: [{ id, email: WHO.email }], tell: [] }, { id: 'open', list: ['LZ1|' + id + '|annual|' + day(-40) + '|' + day(-38) + '|Approved|'] }]
  };
}
/** The made-up department's own position. With the person on it, the list its leaders roster from (teamPools/tz1) is one the church office's app
 *  keeps with them in it, as in a real church; without it the app empties that list a moment after opening (js/mod-rosters.js syncPools). */
const POSITION = { id: 'poz1', teamId: 'tz1', name: 'Made-up position' };
/** Leave, the church's settings and what is kept beside the lists. */
function beside(data) {
  if (data.positions) data.positions.push(POSITION);
  data.leave.requests.push({ id: 'LZ1', staffId: WHO.id, type: 'ANN', start: day(-40), end: day(-38), half: 'None', status: 'Approved', reason: 'Made-up reason', requestedOn: day(-60), decidedBy: 'Linda Pillay', decidedOn: day(-59) },
    { id: 'LZ2', staffId: WHO.id, type: 'ANN', start: day(40), end: day(42), half: 'None', status: 'Approved', reason: 'Made-up reason', requestedOn: day(-6), decidedBy: 'Linda Pillay', decidedOn: day(-5) });
  data.leave.adjustments.push({ id: 'LA1', staffId: WHO.id, type: 'ANN', year: +day(0).slice(0, 4), days: 1, reason: 'Made up' });
  Object.assign(data.settings, { librarianIds: ['p05', WHO.id], seeOthers: { member: ['spouse'], rosters: ['address', 'spouse'], kids: [] } });
  data.settings.keepers = Object.assign({}, data.settings.keepers, { order: [WHO.id] });   // a service planner
  Object.assign(data.settings.modules, { library: true, care: true, life: true, leaders: true, petty: true, visits: true, archive: true });
}
/** The same records as the live database keeps them (js/store.js: a person is several documents; notes one document each person). */
function liveDocs(ctx, data) {
  const out = ctx.seedDocs(), put = places(data), at = day(-5) + ' 09:00';
  const strip = o => { const c = JSON.parse(JSON.stringify(o)); delete c.id; return c; };
  Object.keys(put).forEach(c => {
    if (!Array.isArray(put[c])) return;
    put[c].forEach(x => {
      if (c === 'people') {
        const card = {}, det = { familyRole: x.familyRole };
        Object.keys(x).forEach(k => { if (k !== 'id') (ctx.CARD.includes(k) ? card : det)[k] = x[k]; });
        out['people/' + x.id] = card; out['details/' + x.id] = det;
        const nm = { firstName: x.firstName, lastName: x.lastName, preferredName: x.preferredName || '' };
        out['pickNames/' + x.id] = nm; out['roles/' + x.email] = { role: 'member', personId: x.id, name: x.firstName + ' ' + x.lastName };
      } else if (c === 'notes' || c === 'officeNotes') { const e = JSON.parse(JSON.stringify(x)); delete e.personId; out[c + '/' + x.personId] = { entries: [e] }; }
      else if (c === 'careShare') { const e = strip(x); delete e.groupId; delete e.personId; out['careGroups/' + x.groupId + '/share/' + x.personId] = e; }
      else if (c === 'mailTo') out['mailOut/' + x.send + '/to/' + x.no] = { list: x.list, e: x.e };   // under the send, a list of 25
      else out[(c === 'serveStops' ? 'serveOffers' : c) + '/' + x.id] = strip(x);
    });
  });
  out['positions/' + POSITION.id] = strip(POSITION);
  const lv = { requests: [], adjustments: [] }; beside({ leave: lv, settings: out['settings/church'] });
  lv.requests.forEach(r => { out['leaveRequests/' + r.id] = strip(r); out['away/' + r.id] = { personId: r.staffId, from: r.start, to: r.end }; });
  lv.adjustments.forEach(r => { out['leaveAdjustments/' + r.id] = strip(r); });
  // Kept only in the live database
  const nm = { firstName: WHO.first, lastName: WHO.last, preferredName: WHO.known };
  // The husband's own entries carry the person's name as text (where the church lets people see each other's spouse)
  Object.assign(out, { 'directory/pz8': { firstName: 'Bheki', lastName: 'Example', preferredName: '', shareSpouse: WHO.known + ' ' + WHO.last }, 'contacts/pz8': { shareSpouse: WHO.known + ' ' + WHO.last } });
  Object.assign(out, { ['directory/' + WHO.id]: Object.assign({ birthDay: '05-05' }, nm), ['names/' + WHO.id]: nm, ['contacts/' + WHO.id]: { shareAddress: WHO.street }, ['photos/' + WHO.id]: { data: 'data:image/jpeg;base64,AAAA' },
    ['idNumbers/' + WHO.id]: { value: 'made up' }, ['medical/' + WHO.id]: { notes: 'made up' }, ['remindTo/' + WHO.id]: { email: WHO.email }, ['pushTo/' + WHO.id]: { subs: ['made up'] }, 'turnReminders/trz1': { personId: WHO.id, kind: 'first', at },
    'consents/cz3': { personId: WHO.id, purpose: 'Church directory', given: true, date: day(-90), method: 'Online form', recordedBy: 'Linda Pillay' }, 'books/bk1': { title: 'Made-up book', copies: 3, out: 1 },
    'libraryStats/ratings': { b: { bk1: { s: 4, c: 1 } }, last: 'p14~bk1' } });
  return out;
}
/* ---------- what may still hold them afterwards ----------
 * NAME: their name, email, number or address is still there. id: only their record number, which reads "Deleted person" everywhere.
 * The same list is the table in docs/POPIA.md ("A request to be deleted: what goes and what stays"): change them together. */
const STAYS = {
  'people/pz9': 'id', 'details/pz9': 'id',                                        // "Deleted person"; for staff the category and start date
  'assignments/az1': 'id', 'assignments/az5': 'id', 'crews/PAST': 'id', 'services/PAST': 'id',                            // past rosters
  'leaveRequests/LZ1': 'id', 'leaveRequests/LZ2': 'id', 'leaveAdjustments/LA1': 'id', 'away/LZ1': 'id', 'away/LZ2': 'id', 'elvantoSync/lz1': 'id', 'leaveCheck/open': 'id',   // leave
  'loans/lnz1': 'id', 'loans/lnz2': 'id', 'libraryStats/ratings': 'id',
  'eventSignups/evz1_pz9': 'id', 'eventSignups/evz2_pz9': 'id', 'events/evz1': 'id', 'studies/syz1': 'id', 'awayAsks/aaz2': 'id',
  'noCollect/ncz1': 'NAME',                                                       // someone else's child whom they must not collect: Children's ministry removes it
  'dsr/dz1': 'id', 'audit': 'NAME', 'archive/arz1': 'NAME', 'pettyNames/pz9': 'NAME', 'pettyEntries/pez1': 'id', 'pettyMonths/ptz1_2020-01': 'id', 'pettyTins/ptz1': 'id',
  'consents/cz2': 'id', 'people/pz8': 'id', 'details/pz8': 'id', 'families/fz8': 'id',   // someone else's own record
  'settings': 'id',                                                               // a job they held (Settings), until someone else is chosen
  'board/bnz2': 'NAME',                                                           // someone else's notice, which they approved as a keeper: goes with the notice
  'visits/vz1': 'id', 'visitNotes/vz1': 'id', 'careNeeds/nez1': 'id',             // a pastor's app removes these
  'care/pz8': 'id', 'visits/vz2': 'id',                                           // care for someone else
  'careReturns/YM_pz9': 'id', 'careMonth/YM': 'id', 'careTally/last': 'id',
  'messages/mz1': 'id', 'messages/mz2': 'id', 'messages/mz3': 'id', 'messages/mz4': 'NAME',   // what they sent, without the name; one only to them says whom it went to
  'careRounds/YM': 'NAME', 'careRefs/p14_20260101_0': 'NAME',                     // not yet: needs js/store.js
  'elvantoFound/unavailable': 'NAME',                                             // the robot writes it again each night, from Elvanto
  'leaveCheck/card': 'NAME',                                                      // written again when an Administrator's app next starts
  'mailOut/moz1': 'NAME',                                                         // an email to a group they sent themselves, as who sent it: gone after 90 days
  'history/hvzA': 'id', 'history/hvzD': 'NAME',                                   // earlier versions of other records: only the number, or a change they made themselves; gone after 90 days
  'gone': 'id'                                                                    // "deleted" marks: a record number and a time, 90 days
};
// Only in the demo, whose copy never leaves the browser: what Store.purge removes in the live database only
const DEMO = { 'care/pz9': 'NAME', 'careIll/pz9': 'NAME', 'careDue/pz9': 'id', 'careTeam/pz9': 'id', 'appUse/pz9': 'id' };
const NAMED = /Zanele|Testperson|Zazi|zanele@|083 555 0199|Made-up Lane/;

module.exports = async function (ctx) {
  const { check, BASE, browser, ROOT, fs, path, session } = ctx;
  console.log('A request to be deleted (what goes and what stays):');
  const KEY = 'church_hub_demo_v1', ym = day(0).slice(0, 7), errs = [];
  /** Every record as { 'list/id': record }, from the demo's one copy. */
  const flat = d => {
    const out = {};
    Object.keys(d).forEach(c => { if (Array.isArray(d[c])) d[c].forEach(x => { out[(c === 'careShare' ? 'share' : c) + '/' + x.id] = x; }); });
    d.leave.requests.forEach(x => { out['leaveRequests/' + x.id] = x; }); d.leave.adjustments.forEach(x => { out['leaveAdjustments/' + x.id] = x; });
    out['settings/church'] = d.settings; return out;
  };
  /** Which records hold them: { short key: 'NAME' | 'id' }. */
  const holds = (recs, past) => {
    const out = {};
    Object.keys(recs).forEach(k => {
      const text = k + JSON.stringify(recs[k]); if (!text.includes(WHO.id) && !NAMED.test(text)) return;
      const c = k.split('/')[0], short = ['audit', 'settings'].includes(c) ? c : /^gone/.test(c) ? 'gone' : k === c + '/' + past ? c + '/PAST' : k.replace(ym, 'YM');
      if (out[short] !== 'NAME') out[short] = NAMED.test(text) ? 'NAME' : 'id';
    });
    return out;
  };
  const list = o => Object.keys(o).sort().map(k => k + ' (' + o[k] + ')').join(', ');
  /** Everything that must be true afterwards, the same in the demo and live. was, now: { 'list/id': record }. */
  function judge(where, was, now, past, next, extra) {
    const left = holds(now, past), may = Object.assign({}, STAYS, extra);
    const more = {}; Object.keys(left).forEach(k => { if (!may[k] || (left[k] === 'NAME' && may[k] !== 'NAME')) more[k] = left[k]; });
    check(!Object.keys(more).length, where + ': only the records on the keep list still hold the person' + (Object.keys(more).length ? ' – also: ' + list(more) : ''));
    const kept = ['people/pz9', 'assignments/az1', 'crews/PAST', 'services/PAST', 'leaveRequests/LZ1', 'leaveAdjustments/LA1', 'loans/lnz1', 'loans/lnz2', 'messages/mz1', 'pettyEntries/pez1', 'pettyNames/pz9', 'archive/arz1', 'audit', 'dsr/dz1', 'consents/cz2', 'visits/vz2'];
    check(kept.every(k => left[k]), where + ': … and what must stay is still there' + (kept.every(k => left[k]) ? '' : ' – missing: ' + kept.filter(k => !left[k]).join(', ')));
    const g = k => now[k] || {}, gone = Object.keys(was).filter(k => !now[k] && !(k + JSON.stringify(was[k])).includes(WHO.id) && !NAMED.test(k + JSON.stringify(was[k])));
    check(!gone.filter(k => k !== 'marketPhotos/mkz1').length, where + ': no record that didn’t name them is deleted' + (gone.filter(k => k !== 'marketPhotos/mkz1').length ? ': ' + gone.join(', ') : ''));
    const same = ['people/pz8', 'care/pz8', 'visits/vz2', 'consents/cz2', 'families/fz8', 'pettyEntries/pez1', 'pettyNames/pz9', 'archive/arz1', 'messages/mz3', 'messages/mz4', 'history/hvzA', 'history/hvzB', 'history/hvzC', 'history/hvzD', 'leaveRequests/LZ1', 'assignments/az1', 'dsr/dz1', 'board/bnz2'];
    const still = x => JSON.stringify(Object.assign({}, x, { deliveredBy: 0, readBy: 0, _at: 0 }));   // a message is marked as delivered or read meanwhile
    const moved = same.filter(k => still(was[k]) !== still(now[k]));
    check(!moved.length, where + ': other people’s records, petty cash, the Archive, other people’s messages and versions, past leave and rosters are as they were' + (moved.length ? ' – changed: ' + moved.join(', ') : ''));
    const p = g('people/pz9'); check(p.firstName === 'Deleted' && p.lastName === 'person' && !p.email && !p.mobile && !p.familyId, where + ': their own record is “Deleted person”');
    check(!now['serveOffers/stoppedz1'] && !now['serveStops/stoppedz1'] && !now['serveOffers/soz1'], where + ': the record that they stopped serving goes, with their other requests');
    check(!now['serveOffers/stoppedz2'] && !now['serveStops/stoppedz2'], where + ': … and the one that the church office took them off a position');
    check(JSON.stringify(Object.keys(g('teams/tz2').leadSince || {})) === '["p17"]' && !g('teams/tz1').leadSince, where + ': … and since when they led a department, also one they lead no more; the other leader’s stays');
    // Messages they sent: from "Deleted person", also in a title; what they say, who sent them and who they went to stay
    const said = k => { const m = Object.assign({}, now[k]); ['fromName', 'title', 'deliveredBy', 'readBy', '_at', 'updatedAt'].forEach(x => delete m[x]); return JSON.stringify(m); }, was1 = k => { const m = Object.assign({}, was[k]); ['fromName', 'title', 'deliveredBy', 'readBy', '_at', 'updatedAt'].forEach(x => delete m[x]); return JSON.stringify(m); };
    check(['mz1', 'mz2'].every(k => g('messages/' + k).fromName === 'Deleted person' && said('messages/' + k) === was1('messages/' + k)) && g('messages/mz1').title === 'Made up' && g('messages/mz2').title === 'Deleted person can’t make it',
      where + ': messages they sent come from “Deleted person”, the name is off a title, and nothing else in them changes');
    const vers = Object.keys(now).filter(k => /^history\//.test(k) && now[k].rid !== 'fz7'),   // fz7: made by this test itself
       goneV = ['hvz1', 'hvz2', 'hvz3', 'hvz4', 'hvz5', 'hvz6', 'hvz7', 'hvz8', 'hvz9'].filter(x => now['history/' + x]);
    check(!goneV.length && !vers.some(k => !was[k]), where + ': earlier versions of other records that carry their name go, and the deletion makes no new one' + (goneV.length ? ' – still: ' + goneV.join(', ') : '') + vers.filter(k => !was[k]).map(k => ' – new: ' + now[k].c + '/' + now[k].rid).join(''));
    // Groups: they are out, everyone else is still in, and the names go too
    const groups = ['careGroups/kz1', 'careGroups/kz2', 'leaderBodies/lbz', 'msgGroups/mgz', 'customGroups/cgz'];
    check(groups.every(k => now[k] && now[k].memberIds.length === was[k].memberIds.length - 1 && !JSON.stringify(now[k]).includes(WHO.id)), where + ': out of the Care Group, Midweek Group, leadership, message and church group – the others stay in');
    check(!Object.keys(now).some(k => /share/.test(k) && k.includes(WHO.id)), where + ': their card in each group (what they shared) goes');
    check(g('leaderBodies/lbz2').past.length === 0 && g('leaderBodies/lbz2').memberIds.length === 1, where + ': … and the line “served before” on a leadership group');
    check(JSON.stringify((g('leaderBodies/lbz3').certs || []).map(x => x.personId)) === '["p14"]' && g('leaderBodies/lbz3').memberIds.length === 1, where + ': … and off the Council’s list of certificates still to give');
    check(now['assignments/az5'] && now['assignments/az6'] && !g('assignments/az5').practised && !g('assignments/az6').practised && g('assignments/az6').personId === 'p15', where + ': the reading they practised goes, from their past place and from one someone else took over');
    check(!now['assignments/az2'] && !(g('crews/' + next).people || []).includes(WHO.id) && now['assignments/az3'], where + ': their coming places on the roster go, past ones stay');
    check(JSON.stringify([g('assignments/az3').cover, g('assignments/az3').coverNames, g('assignments/az3').personId]) === '[["p14"],["Tim Jacobs"],"p15"]', where + ': no longer on the list of who could take someone’s place');
    check(JSON.stringify([g('serveSwaps/az4').chain, g('serveSwaps/az4').asked, g('serveSwaps/az4').status]) === '[["p14","p16"],["p14"],"asked"]', where + ': … nor in line to be asked next; the ask itself goes on');
    check(JSON.stringify([g('standIns/az7').ids, g('standIns/az7').names]) === '[["p14","p16"],["Tim Jacobs","Pat Example"]]' && JSON.stringify([g('serveSwaps/az7').chain, g('serveSwaps/az7').names, g('serveSwaps/az7').status]) === '[["p14","p16"],["Tim Jacobs","Pat Example"],"asked"]',
      where + ': … off the list that is kept beside a place, and off the names in a request, the others’ names still in step');
    check(JSON.stringify(g('services/' + next).order.map(x => x.who || '')) === '["","p14","","p14"]' && JSON.stringify(g('services/' + next).order[2].also) === '[{"name":"Made-up visitor"}]' && !g('services/' + next).order[3].also && g('services/' + next).orderOk && g('services/' + past).order[0].who === WHO.id, where + ': a coming service plan names nobody for what they were to lead; a past one is as it was');
    check((g('crews/' + past).list || []).filter(x => x.id === WHO.id)[0].n === 'Deleted person' && g('crews/' + past).people.length === 2, where + ': a past service keeps its list, without the name');
    check(JSON.stringify([g('eventSignups/evz1_p14').people, g('eventSignups/evz1_p14').names]) === '[["p14"],["Tim Jacobs"]]' && JSON.stringify([g('eventSignups/evz1_pz9').people, g('eventSignups/evz1_pz9').names, g('eventSignups/evz1_pz9').email]) === '[["pz8"],["Bheki Example"],""]',
      where + ': off the lists of coming events; the others on the same sign-up are still on it');
    check(JSON.stringify(g('eventSignups/evz2_pz9').names) === '["Deleted person"]' && g('events/evz1').byName === 'Deleted person' && g('events/evz1').status === 'live', where + ': a past sign-up and an event they put up stay, without the name');
    check(!now['board/bnz1'] && !now['market/mkz1'] && !now['marketPhotos/mkz1'] && now['board/bnz2'], where + ': their own notice and listing go, with its photos; someone else’s stays');
    check([g('loans/lnz1'), g('loans/lnz2')].every(l => l.name === 'Deleted person' && !l.mobile && l.bookId) && g('loans/lnz1').back === '', where + ': library loans stay, without the name or number');
    const nc = Object.assign({}, g('noCollect/ncz1')); ['id', 'createdAt', 'updatedAt', '_at'].forEach(k => delete nc[k]);
    check(JSON.stringify(Object.keys(nc).sort().map(k => [k, nc[k]])) === '[["childId","pz7"],["name","Zazi Testperson"],["note","made up"],["personId",""]]' && !now['noCollect/ncz2'], where + ': the instruction that they must not collect someone else’s child stays, with the name and nothing else of theirs; one about themselves goes');
    check(!now['families/fz9'] && now['families/fz8'], where + ': a household nobody else was in goes');
    return left;
  }

  /* ---------- the demo ---------- */
  const COLLECTIONS = (0, eval)(fs.readFileSync(path.join(ROOT, 'js/store.js'), 'utf8').match(/var COLLECTIONS = (\[[\s\S]*?\]);/)[1]);
  const context = await browser.newContext({ serviceWorkers: 'block' }), page = await context.newPage();
  page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !m.text().includes('ERR_FAILED')) errs.push(m.text()); });
  await page.route(u => !u.href.startsWith('http://127.0.0.1'), r => r.abort());
  const read = () => page.evaluate(k => JSON.parse(localStorage.getItem(k)), KEY);
  // The church office's app puts things in order by itself 1.2 seconds after the last change it heard of (js/mod-rosters.js, onChange: who serves
  // at each service, the leaders' lists, the next roster, with a line in the audit log), which on a busy computer can be long after the page
  // opened. rest waits in the page until nothing has changed for longer than that: the app's own timer, set first and shorter, has then run.
  const rest = (ms = 1700) => page.evaluate(n => new Promise(done => { let t; const again = () => { clearTimeout(t); t = setTimeout(done, n); }; Store.onChange(again); again(); }), ms);
  const enter = async (hash, seed) => {
    await page.goto('about:blank');
    if (seed) { await page.goto(new URL('css/hub.css', BASE).href); await page.evaluate(([k, d]) => localStorage.setItem(k, d), [KEY, JSON.stringify(seed)]); }   // from a page without the app, which could save its own copy over it
    await page.goto(BASE + '?demo');
    if (await page.waitForSelector('#si-any', { timeout: 4000 }).catch(() => null)) { await page.selectOption('#si-any', 'p01'); await page.click('[data-act="hub:signinany"]'); }
    await page.waitForSelector('.app'); await page.goto(BASE + '?demo#/' + hash); await rest();
  };
  await enter('home');
  const data = await read(), put = places(data);
  const noPlace = COLLECTIONS.filter(c => !(c in put));
  check(!noPlace.length, 'every list of js/store.js has a place in this test' + (noPlace.length ? ' – add ' + noPlace.join(', ') + ' to places() (and to the table in docs/POPIA.md): a record that names a person, or why it can’t' : ''));
  Object.keys(put).forEach(c => { if (Array.isArray(put[c])) { const ids = put[c].map(x => x.id); data[c] = (data[c] || []).filter(x => !ids.includes(x.id)).concat(put[c]); } });
  beside(data);
  const past = put.crews[0].id, next = put.crews[1].id;
  await enter('privacy/requests', data);
  await page.waitForFunction(() => performance.now() > 10000, null, { timeout: 30000 }); await rest();   // the last one-off job of the app starts at 8 seconds (as in atRest, tests/app.test.js)
  const was = flat(await read()), start = holds(was, past);
  const missing = Object.keys(put).filter(c => Array.isArray(put[c]) && !Object.keys(was).some(k => k.startsWith((c === 'careShare' ? 'share' : c) + '/') && (k + JSON.stringify(was[k])).includes(WHO.id) || (c === 'marketPhotos' || c === 'elvantoFound')));
  check(Object.keys(start).length > 80 && !missing.length, 'the made-up person is in every list before (' + Object.keys(start).length + ' records)' + (missing.length ? ' – not in ' + missing.join(', ') : ''));

  // View as another role: nothing is saved, whoever calls it
  await page.evaluate(id => { Store.preview('pastor'); PrivacyErase(Store.get('people', id)); Store.preview('admin'); }, WHO.id); await rest();   // also nothing a moment later
  const looked = flat(await read());
  const touched = Object.keys(was).filter(k => !/^messages\//.test(k) && JSON.stringify(looked[k]) !== JSON.stringify(was[k]));
  check(!touched.length, 'View as: a deletion saves nothing' + (touched.length ? ' – changed: ' + touched.join(', ') : ''));

  // Only an Administrator: a Pastor with the Privacy tick sees one plain line where the button was, and nothing starts the deletion for them
  const only = /Only an Administrator can delete their information/;
  await page.evaluate(() => { Store.preview('pastor'); Hub.render(); });
  await page.goto(BASE + '?demo#/privacy/requests'); await page.waitForTimeout(200);
  check(!(await page.$('[data-act="privacy:erase"]')), 'View as a Pastor: no button to delete'); await page.evaluate(() => { Store.preview('admin'); Hub.render(); });

  // What to think of first, and at 390px in three languages: the warnings, then the window afterwards
  await page.setViewportSize({ width: 390, height: 844 });
  const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= 390 && Array.from(document.querySelectorAll('#modal *')).every(e => e.getBoundingClientRect().right <= 391));
  await page.goto(BASE + '?demo#/privacy/requests'); await page.waitForTimeout(200);
  const row = await page.textContent('main');
  check(/Employment records must be kept/.test(row) && /1 library item is still out in their name/.test(row) && await page.isEnabled('[data-act="privacy:erase"][data-id="pz9"]'), 'before: a staff member’s employment records and the book still out are mentioned, and the button is not blocked');
  for (const lang of ['xh', 'st', 'en']) {
    await page.evaluate(l => new Promise(r => { const done = () => { Hub.render(); setTimeout(r, 300); }; const x = I18n.set(l); if (x && x.then) x.then(done, done); else done(); }), lang);
    const w = await page.textContent('main .item:has([data-id="pz9"])');
    check(await fits() && (lang === 'en') === /Employment records/.test(w), 'the warnings fit a phone, in the reader’s language (' + lang + ')');
  }
  if (process.env.SHOTS) { await page.locator('main .item:has([data-id="pz9"])').scrollIntoViewIfNeeded(); await page.waitForTimeout(6000); await page.screenshot({ path: process.env.SHOTS + '/privacy-before.png' }); }
  await page.click('[data-act="privacy:erase"][data-id="pz9"]'); await page.click('[data-act="privacy:erase"][data-id="pz9"]');
  await page.waitForSelector('#pv-hand');
  const hand = await page.textContent('#modal');
  check(/Authentication → Users/.test(hand) && hand.includes(WHO.email) && /Destroy paper copies/.test(hand) && /Their information has been deleted from/.test(hand) && !(await page.$('#modal [data-act="privacy:erase"]')) && !/Ask a keeper|event organiser/.test(hand), 'after: the window lists what is still to do by hand, with the address of the sign-in account');
  check(/Messages they sent stay, as from “Deleted person”/.test(hand) && /for the job they had: ([^.]*, )?Librarian\./.test(hand) && (/Service planner/.test(hand) || !(await page.evaluate(() => !!Access.JOBS.planners))) && /must not collect a child stays, with their name/.test(hand), '… that messages stay as from “Deleted person”, that the Library needs a new librarian, and that the instruction about a child stays');
  check(/switched off, so they were not looked at: (?!.*Midweek Groups)/.test(hand) === (await page.evaluate(() => ['board', 'market', 'events'].some(x => Store.settings().modules[x] !== true))), '… and a part of the app that is switched off, only when one is');
  check(await fits(), '… and fits a phone (en)'); if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + '/privacy-after.png' });
  check((await page.textContent('main [data-act="privacy:erase"][data-id="pz9"]')) === 'Run the deletion again' && !/Employment records/.test(await page.textContent('main')) && !!(await page.$('main [data-act="privacy:done"][data-id="dz1"]')), '… and the request, while it is open, offers to run the deletion again or to be marked as done');
  await rest(3000);
  check(await page.evaluate(() => { const b = document.getElementById('undo-bar'); return !History_peek() && (!b || b.hidden); function History_peek() { return (0, eval)('History').undoPeek(); } }), 'the deletion can’t be undone, and no Undo is offered');
  const now = flat(await read()); judge('demo', was, now, past, next, DEMO);
  check(!Object.keys(now).some(k => /^history\//.test(k) && now[k].c === 'people' && now[k].rid === WHO.id), 'no earlier version of their own record is kept – not even the one the deletion itself makes');
  check(!now['bookReviews/pz9~bk1'], 'someone who asked to be deleted: their library review goes');
  check(Object.keys(now).some(k => /^audit\//.test(k) && /^Deleted the personal information of/.test(now[k].action)), 'the deletion is in the audit log');

  // Run again on a finished deletion: nothing of anyone else goes, nothing changes but the line in the audit log
  const again = async () => { await page.click('main [data-act="privacy:erase"][data-id="pz9"]'); await page.click('main [data-act="privacy:erase"][data-id="pz9"]'); await page.waitForSelector('#pv-hand'); };
  const bare = d => { const o = {}; Object.keys(d).forEach(k => { if (!/^(audit|messages|settings)\//.test(k)) o[k] = JSON.stringify(Object.assign({}, d[k], { updatedAt: 0, _at: 0 })); }); return o; };
  const differ = (a, b) => Object.keys(Object.assign({}, a, b)).filter(k => a[k] !== b[k]);
  await enter('privacy/requests'); const done1 = bare(flat(await read()));
  await again(); const twice = flat(await read()), moved2 = differ(done1, bare(twice));
  check(!moved2.length, 'run again on a finished deletion: nothing else goes or changes' + (moved2.length ? ' – ' + moved2.join(', ') : ''));
  check(Object.keys(twice).filter(k => /^audit\//.test(k) && /^Deleted the personal information of/.test(twice[k].action)).length === 1, '… and the audit log says it was run again, not that someone else was deleted');
  await page.evaluate(() => { Store.settings().modules.market = false; Store.settings().modules.life = false; const d = Store.get('dsr', 'dz1'); d.status = 'Done'; });
  await page.evaluate(() => Hub.closeModal()); await again();
  check(/not looked at: ([^.]*, )?Marketplace, ([^.]*, )?Midweek Groups\./.test(await page.textContent('#modal')), 'parts that are switched off are named');
  await page.evaluate(() => { Hub.closeModal(); Store.put('dsr', Object.assign({}, Store.get('dsr', 'dz1'), { status: 'Done' })); Hub.render(); });
  check(!(await page.$('main [data-act="privacy:erase"][data-id="pz9"]')), 'once the request is done, the deletion is not offered again');

  // Stopped half-way: the window names what was left, and the same request finishes it – the household too
  await enter('privacy/requests', data); errs.length = 0;
  const was3 = flat(await read());   // this church as it is now: opened afresh, the app has written lines of its own in its audit log, with new ids
  await page.evaluate(() => { window.__put = Store.put; window.__remove = Store.remove;
    Store.put = function (c) { if (c === 'careGroups' || c === 'loans' || c === 'leaderBodies' || c === 'msgGroups') throw new Error('made-up stop'); return window.__put.apply(Store, arguments); };
    Store.remove = function (c) { if (c === 'families') throw new Error('made-up stop'); return window.__remove.apply(Store, arguments); }; });
  await again(); let stop = await page.textContent('#modal');
  check(/Not everything could be deleted/.test(stop) && !/Their information has been deleted/.test(stop) && /still be named in: Households, Groups, Library\. Run the deletion again/.test(stop) && !/personal information has been deleted/.test(await page.textContent('#toast')), 'stopped half-way: the window says so and names what was left');
  check(await page.$eval('#pv-hand li', x => /Something stopped/.test(x.textContent)) && !!(await page.$('#modal [data-act="privacy:erase"]')) && await fits(), '… first in the list, with the button to run it again, and fits a phone');
  for (const lang of ['xh', 'st', 'en']) {
    await page.evaluate(l => new Promise(r => { const f = () => { Hub.closeModal(); Hub.render(); setTimeout(r, 300); }; const x = I18n.set(l); if (x && x.then) x.then(f, f); else f(); }), lang);
    await again(); check(await fits() && (lang === 'en') === /Not everything could be deleted/.test(await page.textContent('#modal')), '… in the reader’s language (' + lang + ')');
    if (process.env.SHOTS) { await page.waitForTimeout(400); await page.screenshot({ path: process.env.SHOTS + '/privacy-stopped-' + lang + '.png' }); }
  }
  const half = flat(await read());
  check(half['people/pz9'].firstName === 'Deleted' && !!half['families/fz9'] && !half['board/bnz1'] && !half['consents/cz1'], '… and the other parts were finished all the same');
  // The way back when that window is closed: under Retention (a deletion may have been started there, without any request)
  await page.evaluate(() => Hub.closeModal()); await page.goto(BASE + '?demo#/privacy/retention'); await page.waitForTimeout(300);
  for (const lang of ['xh', 'st', 'en']) {
    await page.evaluate(l => new Promise(r => { const f = () => { Hub.render(); setTimeout(r, 300); }; const x = I18n.set(l); if (x && x.then) x.then(f, f); else f(); }), lang);
    const t = await page.textContent('#pv-unfinished').catch(() => ''); check(!!t && !NAMED.test(t) && await fits() && (lang === 'en') === /Deletions that are not finished.*a part that stopped/.test(t), 'stopped, and the window closed: Retention lists it, without a name, and fits a phone (' + lang + ')');
    if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + '/retention-' + lang + '.png' });
  }
  await page.click('#pv-unfinished [data-act="privacy:erase"]'); await page.click('#pv-unfinished [data-act="privacy:erase"]'); await page.waitForTimeout(300);
  check(/still be named in: Households, Groups, Library\. Run the deletion again/.test(await page.textContent('#modal')), '… its button runs it again, and the window says what is left');
  await page.evaluate(() => { Store.put = window.__put; Store.remove = window.__remove; window.__put('families', { id: 'fz7', name: 'Empty family', custom: false }); });
  await page.click('#modal [data-act="privacy:erase"]'); await page.click('#modal [data-act="privacy:erase"]'); await page.waitForTimeout(300);
  check(/Their information has been deleted from/.test(await page.textContent('#modal')), 'run again from the window: now everything is done, and it says so');
  await rest(2800); const now3 = flat(await read()); judge('run again', was3, now3, past, next, DEMO);
  check(!now3['people/pz9'].erasure && !(await page.$('#pv-unfinished')), '… and Retention lists it no more');
  check(!!now3['families/fz7'], 'run again: an empty household that was never theirs stays');
  // Retention is a card on Overview, not a tab, with a way back
  await page.goto(BASE + '?demo#/privacy'); await page.waitForTimeout(300);
  check(await page.$$eval('main .pv-tabs a', a => a.map(x => x.getAttribute('href')).join()) === '#/privacy,#/privacy/requests,#/privacy/breaches,#/privacy/audit', 'Privacy has four tabs, Retention is not one of them');
  await page.click('main a[href="#/privacy/retention"]'); await page.waitForSelector('main .pv-crumb');
  check(!(await page.$('main nav.seg')) && await page.locator('main .empty').count() <= 1, 'Retention opens from its card on Overview: a way back, no tab, at most one “nothing here”');
  await page.click('main .pv-crumb'); await page.waitForSelector('main .pv-tabs');
  check(!errs.filter(e => !/deletion|made-up stop/.test(e)).length, 'no other errors after a stop'); errs.length = 0;

  // From the Bin (PrivacyErase): the same, only their review stays, without the name
  await enter('people/bin', Object.assign(JSON.parse(JSON.stringify(data)), { people: data.people.map(p => p.id === WHO.id ? Object.assign({}, p, { active: false, binnedAt: day(-1) }) : p) }));
  const was2 = flat(await read());
  await page.click('[data-act="people:binforever"][data-id="pz9"]'); await page.click('[data-act="people:binforever"][data-id="pz9"]'); await rest(3000);
  const now2 = flat(await read());
  judge('from the Bin', was2, now2, past, next, Object.assign({ 'bookReviews/pz9~bk1': 'id' }, DEMO));
  check((now2['bookReviews/pz9~bk1'] || {}).name === '' && !(await page.$('#pv-hand')), 'from the Bin: their library review stays without the name, and no window opens');
  // A name with the signs of a pattern in it is a name, never a pattern
  const odd = await page.evaluate(() => { const add = (id, fromName, title) => Store.put('messages', { id, kind: 'people', title, body: 'x', fromId: 'pz9', fromName, to: ['p01'], deliveredBy: [], readBy: [] });
    add('od1', '(Zee)', 'Zee sings'); add('od2', '(a+)+$', 'aaaa'); add('od3', 'Z[ee', 'Z[ee sings'); add('od4', 'J.P. Test', 'J.P. Test sings');
    return Store.messagesUnname('pz9').then(() => ['od1', 'od2', 'od3', 'od4'].map(id => { const m = Store.get('messages', id); return m.fromName + ': ' + m.title; }).join(' | ')); });
  check(odd === 'Deleted person: Zee sings | Deleted person: aaaa | Deleted person: Z[ee sings | Deleted person: Deleted person sings', 'a name with the signs of a pattern in it is never used as one: ' + odd);
  check(!errs.length, 'no errors in the demo' + (errs.length ? ': ' + errs.slice(0, 2).join(' | ') : ''));
  await context.close();

  /* ---------- live (the stand-in database refuses what the rules refuse) ---------- */
  const seed = liveDocs(ctx, data);
  let s = await session('linda.pillay@example.com', seed); await s.atRest();
  const askDelete = async () => { await s.go('privacy/requests'); await s.page.click('[data-act="privacy:erase"][data-id="pz9"]'); await s.page.click('[data-act="privacy:erase"][data-id="pz9"]'); await s.page.waitForSelector('#pv-hand'); await s.atRest(); };
  // The Administrator changed the Care Group a moment ago: saving again within 10 minutes widens that version, but never back to before a deletion
  await s.page.evaluate(() => Store.put('careGroups', Object.assign(JSON.parse(JSON.stringify(Store.get('careGroups', 'kz1'))), { note: 'before' }))); await s.atRest();
  const before = JSON.parse(JSON.stringify(await s.docsNow())), own1 = Object.keys(before).filter(k => /^history\//.test(k) && before[k].rid === 'kz1' && before[k].fields.join() === 'note');
  const reads0 = await s.page.evaluate(() => JSON.parse(JSON.stringify(Store.stats().reads.by || {}))); await askDelete();
  const reads1 = await s.page.evaluate(() => JSON.parse(JSON.stringify(Store.stats().reads.by || {})));
  let docs = await s.docsNow(); judge('live', before, docs, past, next, {});
  check(own1.length === 1 && !docs[own1[0]] && (reads1.history || 0) - (reads0.history || 0) <= 40, 'live: a version made just before the deletion goes too; reads of Version history: ' + ((reads1.history || 0) - (reads0.history || 0)));
  await s.page.evaluate(() => Store.put('careGroups', Object.assign(JSON.parse(JSON.stringify(Store.get('careGroups', 'kz1'))), { note: 'after' }))); await s.atRest();
  const later = await s.docsNow(), newer = Object.keys(later).filter(k => /^history\//.test(k) && !docs[k]).map(k => later[k]);
  check(newer.length === 1 && newer[0].rid === 'kz1' && newer[0].before.note === 'before' && !NAMED.test(JSON.stringify(newer[0])), 'live: a change to the group afterwards keeps its version, without the name');
  // How the message reads for someone it went to, in the reader's language
  await s.go('messages'); for (const [l, w] of [['af', 'Geskrapte persoon'], ['en', 'Deleted person']]) {
    await s.page.evaluate(x => new Promise(r => { const f = () => { Hub.closeModal(); Hub.render(); setTimeout(r, 300); }; const y = I18n.set(x); if (y && y.then) y.then(f, f); else f(); }), l);
    const t1 = await s.page.textContent('.msg[data-id="mz1"]'), t2 = await s.page.textContent('.msg[data-id="mz2"] .msg-top');
    check(t1.includes(w) && /A made-up message\./.test(t1) && t2.includes(w) && !NAMED.test(t1 + t2), 'live: the message reads as from “' + w + '” (' + l + ')');
  }
  await s.go('messages'); check(!(await s.page.$('.msg[data-id="mz1"] [data-act="messages:reply"]')), 'live: no Reply on a deleted person’s message');
  check(before['directory/pz8'].shareSpouse && docs['directory/pz8'] && docs['directory/pz8'].firstName === 'Bheki' && !docs['directory/pz8'].shareSpouse && !docs['contacts/pz8'], 'live: the husband’s directory entry and contacts lose the name at once; the rest of his entry stays');
  const private_ = ['directory', 'names', 'pickNames', 'contacts', 'photos', 'idNumbers', 'medical', 'notes', 'officeNotes', 'remindPrefs', 'remindTo', 'pushTo', 'appUse', 'care', 'careIll', 'careDue', 'careTeam'].map(c => c + '/pz9').concat(['turnReminders/trz1', 'roles/' + WHO.email, 'bookReviews/pz9~bk1']);
  check(private_.every(k => before[k] && !docs[k]), 'live: the directory, photo, ID number, notes, care entry, reminders, review and sign-in go' + private_.filter(k => !before[k] || docs[k]).map(k => ' – ' + k).join(''));
  check(!Object.keys(docs).some(k => /^history\//.test(k) && docs[k].c === 'people' && docs[k].rid === WHO.id), 'live: no earlier version of their own record is kept');
  await finishQuiet(s, 'live', /^delete careIll\/pz9 \(deletion request\)$/);   // as in finish(): taken out without reading, and there was nothing left

  // A Pastor who is not an Administrator, with every tick: the line instead of the button, on both pages, and the action itself refuses
  const seedP = JSON.parse(JSON.stringify(seed)), ticks = ['settings', 'access', 'people', 'idnumbers', 'leave', 'rosters', 'privacy', 'import', 'words'];
  seedP['settings/church'].pastorCan = ticks; Object.keys(seedP).filter(k => /^roles\//.test(k) && seedP[k].role === 'pastor').forEach(k => { seedP[k].can = ticks.slice().sort(); });
  seedP['people/p10'].active = false;
  s = await session('thandi.mokoena@example.com', seedP); await s.atRest(); await s.go('privacy/requests');
  check(await s.page.evaluate(() => Hub.can('privacy.manage')) && only.test(await s.text()) && !(await s.page.$('[data-act="privacy:erase"]')) && !!(await s.page.$('main [data-act="privacy:done"]')) && !!(await s.page.$('main [data-act="privacy:newreq"]')), 'a Pastor with the Privacy tick: logs and marks as done; an Administrator deletes, says one plain line');
  await s.page.setViewportSize({ width: 390, height: 844 }); check(await s.page.evaluate(() => document.documentElement.scrollWidth <= 390), '… and it fits a phone');
  await s.go('privacy/retention'); check(only.test(await s.text()) && !(await s.page.$('[data-act="privacy:erase"]')), '… the same under Retention');
  const quiet = await s.docsNow();
  await s.page.evaluate(() => { const b = document.createElement('button'); b.dataset.act = 'privacy:erase'; b.dataset.id = 'pz9'; b.id = 'made-up'; document.querySelector('main').appendChild(b); b.click(); b.click(); }); await s.atRest();
  const left = await s.docsNow(); check(left['people/pz9'].firstName === WHO.first && JSON.stringify(left['consents/cz1']) === JSON.stringify(quiet['consents/cz1']) && !(await s.page.$('#pv-hand')), '… and the deletion can’t be started by any other road');
  await finishQuiet(s, 'a Pastor');

  // Others keep the board, the Marketplace and events here, and a pastor holds the care entry: those stay, nothing is refused in silence, and the window says who must do it
  const seed2 = JSON.parse(JSON.stringify(seed)); Object.assign(seed2['settings/church'], { keepers: Object.assign({}, seed2['settings/church'].keepers, { board: ['p14'], market: ['p14'] }), organisers: { events: ['p14'] } });
  seed2['care/pz9'].hold = true;
  s = await session('linda.pillay@example.com', seed2); await s.atRest();
  // … and the database refuses one change (a made-up refusal of the message group): the window, already open, names that too
  await s.page.evaluate(() => { const f = firebase.firestore(), d = f.doc; f.doc = p => { const x = d(p); if (window.__no && (p === 'messages/mz1' || p === 'history/hvz3')) x.update = x.delete = () => Promise.reject(Object.assign(new Error('made-up refusal'), { code: 'permission-denied' })); if (p === 'msgGroups/mgz') x.set = () => Promise.reject(Object.assign(new Error('made-up refusal'), { code: 'permission-denied' })); return x; }; window.__no = true; });
  await askDelete(); await s.page.waitForFunction(() => /still be named in: Groups/.test(document.getElementById('modal').textContent), null, { timeout: 20000 }).catch(() => {});
  check(/still be named in: Groups, (Version history, Messages|Messages, Version history)\. Run the deletion again/.test(await s.page.textContent('#modal')) && s.errs.every(e => /save this/.test(e)), 'a change the database refuses is named in the open window, a message and an earlier version too'); s.errs.length = 0;
  docs = await s.docsNow(); const say = await s.page.textContent('#modal');
  check(/Ask a keeper to delete/.test(say) && /Ask an event organiser/.test(say) && /safeguarding/.test(say), 'where others are the keepers and organisers, the window says to ask them');
  check(/Not everything could be deleted/.test(say) && !/Their information has been deleted from/.test(say), '… and never that everything is deleted');
  check(!!docs['care/pz9'] && !!docs['visits/vz1'] && !!docs['visitNotes/vz1'], 'what a pastor holds for safeguarding stays');
  check(!!docs['board/bnz1'] && docs['eventSignups/evz1_pz9'].people.includes(WHO.id) && docs['people/pz9'].firstName === 'Deleted', '… and their notice and sign-ups wait for those people, the rest is deleted');
  check(docs['messages/mz1'].fromName !== 'Deleted person' && docs['messages/mz2'].fromName === 'Deleted person' && !!docs['history/hvz3'] && !docs['history/hvz4'] && !/Messages they sent stay/.test(say), '… one message or version that is refused stops no other, and the window doesn’t say that the name is off');
  await s.page.evaluate(() => { window.__no = false; }); await s.page.click('#modal [data-act="privacy:erase"]'); await s.page.click('#modal [data-act="privacy:erase"]'); await s.atRest(); await s.page.waitForTimeout(500);
  docs = await s.docsNow(); check(docs['messages/mz1'].fromName === 'Deleted person' && !docs['history/hvz3'] && !/named in: [^.]*(Messages|Version history)/.test(await s.page.textContent('#modal')), '… run again: that message and that version are done too'); s.errs.length = 0;
  await finishQuiet(s, 'live, with other keepers', /^delete care(Ill)?\/pz9/);

  /* ---------- the Bin (js/people/bin.js) follows the same rules ---------- */
  console.log('The Bin: Delete forever:');
  // Never on a roster, no leave: in the end nothing of theirs is left but the messages, without the name. In the Bin since today
  const seedB = (days, more) => { const d = JSON.parse(JSON.stringify(seed));
    d['people/pnv'] = { firstName: 'Nevlin', lastName: 'Binned', familyRole: 'adult', category: 'Attender', active: false, appRole: 'none', familyId: 'fnv', email: 'nevlin@example.com' };
    d['details/pnv'] = { familyRole: 'adult', binnedAt: day(-days), binnedBy: 'Linda Pillay', binPrev: { active: true, category: 'Attender' }, address: { street: '9 Nevlin Lane' } };
    d['families/fnv'] = { name: 'Binned family' };
    d['noCollect/ncv'] = { childId: 'pz7', personId: 'pnv', name: '', note: 'made up' };
    d['messages/nv1'] = { kind: 'people', groupId: '', audience: '', title: 'Nevlin Binned can’t make it', body: 'A made-up message.', fromId: 'pnv', fromName: 'Nevlin Binned', to: ['p01', 'p14'], deliveredBy: [], readBy: [], createdAt: day(-3) + ' 09:00', updatedAt: day(-3) + ' 09:00' };
    d['history/nvh'] = { id: 'nvh', c: 'people', rid: 'pnv', at: day(-3) + ' 09:00', by: 'p01', byName: 'Linda Pillay', kind: 'edit', before: { id: 'pnv', firstName: 'Nevlin', mobile: '1' }, after: { id: 'pnv', firstName: 'Nevlin', mobile: '2' }, fields: ['mobile'] };
    return Object.assign(d, more); };
  const NEV = /Nevlin|Binned family|nevlin@/, names = d => Object.keys(d).filter(k => !/^audit\//.test(k) && NEV.test(k + JSON.stringify(d[k]))).sort().join();
  const forever = async (x, id) => { await x.page.click('[data-act="people:binforever"][data-id="' + id + '"]'); await x.page.click('[data-act="people:binforever"][data-id="' + id + '"]'); };
  const refuse = x => x.page.evaluate(() => { const f = firebase.firestore(), d = f.doc; f.doc = p => { const y = d(p); if (window.__no && p === 'messages/nv1') y.update = () => Promise.reject(Object.assign(new Error('made-up refusal'), { code: 'permission-denied' })); return y; }; window.__no = true; });
  s = await session('linda.pillay@example.com', seedB(0)); await s.atRest(); await s.go('people/bin');
  check(!(await s.page.$('#bin-who')) && !(await s.page.$('.pv-many')), 'an Administrator: the buttons as they were, no extra line');
  await forever(s, 'pnv'); await s.atRest(); docs = await s.docsNow();
  check(!docs['people/pnv'] && !docs['details/pnv'] && names(docs) === 'noCollect/ncv', 'never served or took leave: everything goes, their own household and every earlier version too (left: ' + names(docs) + ')');
  check(docs['messages/nv1'].fromName === 'Deleted person' && docs['messages/nv1'].title === 'Deleted person can’t make it' && docs['messages/nv1'].body === 'A made-up message.', '… messages they sent come from “Deleted person”: their record goes only after that');
  check(JSON.stringify([docs['noCollect/ncv'].name, docs['noCollect/ncv'].personId, docs['noCollect/ncv'].note]) === '["Nevlin Binned","","made up"]', '… and the instruction that they must not collect someone else’s child stays, with the name');
  check(!(await s.page.$('#pv-hand')) && await s.page.evaluate(() => { const b = document.getElementById('undo-bar'); return !(0, eval)('History').undoPeek() && (!b || b.hidden); }), '… no window when nothing is left, and no Undo');
  await finishQuiet(s, 'the Bin, by hand', /^delete care(Ill)?\/pnv/);

  // The database refuses one message: the window names it, their record stays until it is done, and the next sign-in finishes it without a word
  s = await session('linda.pillay@example.com', seedB(0)); await s.atRest(); await refuse(s); await s.go('people/bin');
  await forever(s, 'pnv'); await s.page.waitForFunction(() => /still be named in: Messages/.test(document.getElementById('modal').textContent), null, { timeout: 20000 }).catch(() => {});
  check(/still be named in: Messages\. Run the deletion again/.test(await s.page.textContent('#modal')) && !!(await s.page.$('#modal [data-act="privacy:erase"]')), 'something is left after Delete forever: the same window as in Privacy names it');
  await s.atRest(); docs = JSON.parse(JSON.stringify(await s.docsNow()));
  check((docs['people/pnv'] || {}).firstName === 'Deleted' && docs['messages/nv1'].fromName === 'Nevlin Binned' && names(docs) === 'messages/nv1,noCollect/ncv', '… their record stays, as “Deleted person”, until that is done (left: ' + names(docs) + ')');
  await s.page.evaluate(() => Hub.closeModal()); await s.go('privacy/retention'); check(!!(await s.page.$('#pv-unfinished [data-act="privacy:erase"][data-id="pnv"]')), '… and Retention has the way back'); await s.close();
  s = await session('linda.pillay@example.com', docs); await s.atRest(); docs = await s.docsNow();
  check(!docs['people/pnv'] && !docs['details/pnv'] && docs['messages/nv1'].fromName === 'Deleted person' && names(docs) === 'noCollect/ncv' && !(await s.page.$('#pv-hand')), 'the next sign-in finishes it, and shows nothing');
  await finishQuiet(s, 'finished at the next sign-in', /^delete care(Ill)?\/pnv/);

  // 30 days: the Bin empties itself. What stops shows nothing, and the next time it is tried again
  s = await session('linda.pillay@example.com', seedB(0)); await s.atRest(); await refuse(s);
  const empty = () => s.page.evaluate(() => PeopleParts.emptyBin().then(() => !!document.getElementById('modal').firstChild || /Something stopped|Not everything/.test(document.getElementById('toast').textContent)));
  await s.page.evaluate(d => { const p = JSON.parse(JSON.stringify(Store.get('people', 'pnv'))); p.binnedAt = d; Store.put('people', p); }, day(-40)); await s.settle();
  let shown = await empty(); await s.atRest(); docs = await s.docsNow();
  check(!shown && (docs['people/pnv'] || {}).firstName === 'Deleted' && docs['messages/nv1'].fromName === 'Nevlin Binned', 'emptied after 30 days, and one message is refused: nothing is shown');
  await s.page.evaluate(() => { window.__no = false; }); shown = await empty(); await s.atRest(); docs = await s.docsNow();
  check(!shown && !docs['people/pnv'] && docs['messages/nv1'].fromName === 'Deleted person', '… tried again: done, and still nothing is shown'); await finishQuiet(s, 'the Bin emptying itself', /^delete care(Ill)?\/pnv/);

  // What stops every time: the Bin runs it again by itself 5 times and no more. Home's To do says so all the while, to an Administrator, and leads to Retention (step deletion-last-mends)
  s = await session('linda.pillay@example.com', seedB(0)); await s.atRest(); await refuse(s); await s.go('home');
  const todo = () => s.page.evaluate(() => { Hub.go('home'); Hub.render(); const a = Array.from(document.querySelectorAll('main a[href="#/privacy/retention"]')).map(x => x.textContent.replace(/\s+/g, ' ').trim()); return a.join('|'); });
  const mark = async () => ((await s.docsNow())['details/pnv'] || {}).erasure || {}, tries = async () => (await mark()).tries || 0;
  check(await todo() === '', 'nothing unfinished: no line under To do');
  await s.page.evaluate(d => { const p = JSON.parse(JSON.stringify(Store.get('people', 'pnv'))); p.binnedAt = d; Store.put('people', p); }, day(-40)); await s.settle();
  await s.page.evaluate(() => { const w = window.PrivacyErase; window.__runs = 0; window.PrivacyErase = function () { window.__runs++; return w.apply(this, arguments); }; });
  await empty(); await s.settle(); const seenTries = [await tries()];
  check(/1 deletion is not finished/.test(await todo()), 'a deletion that is not finished: one line under To do, to Privacy → Retention (' + await todo() + ')');
  for (let i = 0; i < 7; i++) { await empty(); await s.settle(); seenTries.push(await tries()); }
  check(seenTries.join() === '0,1,2,3,4,5,5,5' && await s.page.evaluate(() => window.__runs) === 6, 'run again by itself 5 times, counted in its mark, and then left alone (' + seenTries.join() + ')');
  { const kept = JSON.parse(JSON.stringify(await s.docsNow())); s.errs.length = 0; await s.close();
    s = await session('linda.pillay@example.com', kept); await s.atRest(); check(await tries() === 5 && (await s.docsNow())['messages/nv1'].fromName === 'Nevlin Binned' && /1 deletion is not finished/.test(await todo()), 'the next sign-in leaves it alone too, and To do still says it');
    await s.page.setViewportSize({ width: 390, height: 844 }); await s.page.waitForTimeout(500);
    for (const lang of ['af', 'zu', 'xh', 'st', 'en']) { await s.page.evaluate(l => new Promise(r => { const f = () => { Hub.render(); setTimeout(r, 300); }; const y = I18n.set(l); if (y && y.then) y.then(f, f); else f(); }), lang);
      const t = await todo(), wide = await s.page.evaluate(() => Array.from(document.querySelectorAll('main .todo, main .todo *')).some(e => e.getBoundingClientRect().right > 391)); if (process.env.WIDE) console.log(await s.page.evaluate(() => Array.from(document.querySelectorAll('body *')).filter(e => e.getBoundingClientRect().right > 391).map(e => e.className + ':' + e.textContent + ' in ' + e.parentElement.parentElement.textContent.slice(0, 90))));
      check(!!t && /^1 deletion/.test(t) === (lang === 'en') && !wide, '… in the reader’s language, and it fits a phone (' + lang + ': ' + t + ')'); }
    await s.go('privacy/retention'); await s.page.click('#pv-unfinished [data-act="privacy:erase"][data-id="pnv"]'); await s.page.click('#pv-unfinished [data-act="privacy:erase"][data-id="pnv"]'); await s.atRest(); docs = await s.docsNow();
    check(!docs['people/pnv'] && docs['messages/nv1'].fromName === 'Deleted person', '… and from Retention an Administrator finishes it'); await s.page.evaluate(() => Hub.closeModal()); check(await todo() === '', '… and the line goes'); await finishQuiet(s, 'five tries', /^delete care(Ill)?\/pnv/); }

  // Many messages to many people: one line before, on the Bin and on Privacy; not for fewer
  const many = n => ({ 'messages/nv2': { kind: 'people', groupId: '', audience: '', title: 'Many', body: 'x', fromId: 'pnv', fromName: 'Nevlin Binned', to: Array.from({ length: n }, (x, i) => 'q' + i), deliveredBy: [], readBy: [], createdAt: day(-3) + ' 09:00', updatedAt: day(-3) + ' 09:00' } });
  for (const [n, yes] of [[9999, true], [9998, false]]) {   // and the two the other message went to
    s = await session('linda.pillay@example.com', seedB(0, many(n))); await s.page.setViewportSize({ width: 390, height: 844 }); await s.go('people/bin');
    check(/Many phones will download these messages again\. Best done in the evening/.test(await s.text()) === yes, (yes ? 'above' : 'up to') + ' 10,000 messages times people: ' + (yes ? 'a line before the deletion' : 'no line'));
    if (yes) for (const lang of ['xh', 'st', 'en']) { await s.page.evaluate(l => new Promise(r => { const f = () => { Hub.render(); setTimeout(r, 300); }; const y = I18n.set(l); if (y && y.then) y.then(f, f); else f(); }), lang);
      check(await s.page.evaluate(() => document.documentElement.scrollWidth <= 390 && Array.from(document.querySelectorAll('main *')).every(e => e.getBoundingClientRect().right <= 391)), '… and the page fits a phone (' + lang + ')'); if (process.env.SHOTS) await s.page.screenshot({ path: process.env.SHOTS + '/bin-many-' + lang + '.png' }); }
    if (yes) { await s.page.click('[data-act="people:binrestore"][data-id="pnv"]'); await s.settle(); await s.page.evaluate(() => { const p = JSON.parse(JSON.stringify(Store.get('people', 'pnv'))); p.active = false; Store.put('people', p); }); await s.settle(); await s.go('privacy/retention');
      check(/Many phones will download/.test(await s.page.textContent('main .item:has([data-act="privacy:erase"][data-id="pnv"])')), '… the same line on Privacy'); }
    await s.close();
  }

  // A Pastor with every tick: sees the Bin and restores; nothing deletes for good, also not the Bin emptying itself
  const seedBP = seedB(40); seedBP['settings/church'].pastorCan = ticks; Object.keys(seedBP).filter(k => /^roles\//.test(k) && seedBP[k].role === 'pastor').forEach(k => { seedBP[k].can = ticks.slice().sort(); });
  s = await session('thandi.mokoena@example.com', seedBP); await s.atRest(); await s.go('people/bin'); await s.page.setViewportSize({ width: 390, height: 844 });
  check(/Nevlin Binned/.test(await s.text()) && /Only an Administrator can delete them for good/.test(await s.page.textContent('#bin-who').catch(() => '')) && !(await s.page.$('[data-act="people:binforever"]')) && !!(await s.page.$('[data-act="people:binrestore"][data-id="pnv"]')), 'a Pastor who may use the Bin: Restore, and one line that an Administrator deletes for good');
  for (const lang of ['xh', 'st', 'en']) { await s.page.evaluate(l => new Promise(r => { const f = () => { Hub.render(); setTimeout(r, 300); }; const y = I18n.set(l); if (y && y.then) y.then(f, f); else f(); }), lang);
    check(await s.page.evaluate(() => document.documentElement.scrollWidth <= 390 && Array.from(document.querySelectorAll('main *')).every(e => e.getBoundingClientRect().right <= 391)), '… and it fits a phone (' + lang + ')'); if (process.env.SHOTS) await s.page.screenshot({ path: process.env.SHOTS + '/bin-pastor-' + lang + '.png' }); }
  await s.page.evaluate(() => { const b = document.createElement('button'); b.dataset.act = 'people:binforever'; b.dataset.id = 'pnv'; document.querySelector('main').appendChild(b); b.click(); b.click(); PrivacyErase(Store.get('people', 'pnv')); return PeopleParts.emptyBin(); }); await s.atRest(); docs = await s.docsNow();
  check(docs['people/pnv'].firstName === 'Nevlin' && docs['details/pnv'].binnedAt === day(-40) && docs['messages/nv1'].fromName === 'Nevlin Binned', '… no other road deletes them, and the Bin doesn’t empty itself there');
  await s.go('people/bin'); await s.page.click('[data-act="people:binrestore"][data-id="pnv"]'); await s.atRest(); docs = await s.docsNow();
  check(docs['people/pnv'].active === true && docs['people/pnv'].category === 'Attender' && !docs['details/pnv'].binnedAt, '… and Restore works');
  // The database says the same (firestore.rules people). What an older copy of the app would still send is refused and said, and the person is back on the screen
  check(!(await s.denied()).length, 'a Pastor and the Bin: nothing refused by the security rules');
  await s.page.evaluate(() => { const old = { seconds: Date.now() / 1000 - 7200, nanoseconds: 0 }; ['pnv', 'pz8'].forEach(id => { window.__fake.docs['people/' + id]._at = old; }); });
  const older = async (what, f) => { await s.page.evaluate(() => { document.getElementById('toast').textContent = ''; }); await s.page.evaluate(f); await s.settle(); await s.page.waitForTimeout(500);
    const t = await s.page.evaluate(() => [document.getElementById('toast').textContent, (Store.get('people', 'pnv') || {}).firstName]); docs = await s.docsNow();
    check((docs['people/pnv'] || {}).firstName === 'Nevlin' && /permission/.test(t[0]) && t[1] === 'Nevlin', what + ' is refused, with a plain message, and the person stays (' + t.join(' | ') + ')'); };
  await older('marking a record as deleted from a Pastor’s app', () => { const p = Store.get('people', 'pnv'); Store.put('people', { id: 'pnv', firstName: 'Deleted', lastName: 'person', active: false, appRole: 'member', familyRole: 'adult', category: 'Deleted', deletedAt: '2026-12-28', familyId: p.familyId }); });
  check(Object.keys(docs).some(k => /^history\//.test(k) && docs[k].rid === 'pnv' && ((docs[k].before || {}).address || {}).street === '9 Nevlin Lane'), '… and Version history has the record as it was, their address too');
  // Undo of somebody just added stays, for a Pastor with the "people" tick
  await s.page.evaluate(() => { Store.put('people', { id: 'pjust', firstName: 'Just', lastName: 'Added', familyRole: 'adult', category: 'Attender', active: true, appRole: 'none', familyId: 'fnv' }); }); await s.settle(); check(!!(await s.docsNow())['people/pjust'], 'a Pastor adds somebody');
  const refused = (await s.denied()).length; await s.page.evaluate(() => HistoryUI.undo()); await s.settle(); docs = await s.docsNow();
  check(!docs['people/pjust'] && !docs['details/pjust'] && (await s.denied()).length === refused, '… and Undo takes them out again, as before'); s.errs.length = 0; await s.close();

  /* ---------- asking for it on Me (js/my-privacy.js) ---------- */
  console.log('Me → My information: asking to be deleted:');
  const KEYS = '["createdAt","note","personId","status","updatedAt"]', own = d => Object.keys(d).filter(k => /^detailChanges\//.test(k));
  const fits3 = async (x, what, open) => {
    await x.page.setViewportSize({ width: 390, height: 844 });
    for (const lang of ['xh', 'st', 'en']) {
      await x.page.evaluate(l => new Promise(r => { const f = () => { Hub.closeModal(); Hub.render(); setTimeout(r, 300); }; const y = I18n.set(l); if (y && y.then) y.then(f, f); else f(); }), lang);
      if (open) await x.page.click(open);
      const wide = await x.page.evaluate(() => document.documentElement.scrollWidth > 390 || Array.from(document.querySelectorAll('#modal *, #me-info *, #pv-asked *')).some(e => e.getBoundingClientRect().right > 391));
      const en = await x.page.evaluate(() => { const e = document.querySelector('#modal .dlg-body') || document.getElementById('me-info') || document.getElementById('pv-asked') || document.querySelector('main'); return /Questions about|church office|Nothing has been deleted|They have withdrawn/.test(e.textContent); });
      check(!wide && en === (lang === 'en'), what + ' fits a phone, in the reader’s language (' + lang + ')');
      if (process.env.SHOTS) { await x.page.waitForTimeout(400); const el = await x.page.$('#me-info, #pv-asked'); if (el && !open) await el.scrollIntoViewIfNeeded(); await x.page.screenshot({ path: process.env.SHOTS + '/' + what.replace(/\W+/g, '-') + '-' + lang + '.png' }); }
    }
  };
  const seedMe = () => { const d = ctx.seedDocs(); d['settings/church'].informationOfficer = { name: 'Linda Pillay', email: 'privacy@example.com', phone: '033 555 0101', deputy: '', registered: true }; return d; };
  s = await session('tim.jacobs@example.com', seedMe()); await s.atRest(); await s.go('me');
  const card = () => s.page.textContent('#me-info'), first = JSON.parse(JSON.stringify(await s.docsNow()));
  check(/Linda Pillay/.test(await card()) && !!(await s.page.$('#me-info a[href="mailto:privacy@example.com"]')) && !!(await s.page.$('#me-info a[href="tel:0335550101"]')), 'the card says who the Information Officer is, with email and phone');
  check(await s.page.$eval('[data-act="people:privask"]', b => b.textContent === 'Ask for my information to be deleted' && !b.classList.contains('primary')), 'one quiet button, never the main one');
  await fits3(s, 'the card on Me'); await fits3(s, 'the window', '[data-act="people:privask"]');
  const win = await s.page.textContent('#modal');
  check(/Nothing is deleted now/.test(win) && /will contact you first\. By law they must answer within 30 days/.test(win) && /What the church must keep/.test(win) && /Messages you sent, without your name as the sender/.test(win), 'the window: nothing is deleted now, who contacts them, the days the law gives, what stays');
  await s.page.fill('#dl-note', 'We are <b>moving</b> away'); await s.page.click('[data-act="people:privsend"]'); await s.atRest();
  docs = await s.docsNow(); const req = docs['detailChanges/del_p14'] || {};
  check(own(docs).join() === 'detailChanges/del_p14' && JSON.stringify(Object.keys(req).sort()) === KEYS && req.personId === 'p14' && req.status === 'waiting' && req.note === 'We are <b>moving</b> away', 'Send: one request, with only the five boxes the rules know');
  const lost = Object.keys(first).filter(k => !docs[k]), mineNow = k => JSON.stringify(Object.assign({}, docs[k], { updatedAt: 0, _at: 0 })) === JSON.stringify(Object.assign({}, first[k], { updatedAt: 0, _at: 0 }));
  check(!lost.length && ['people/p14', 'details/p14', 'roles/tim.jacobs@example.com', 'directory/p14'].filter(k => first[k]).every(mineNow), 'a request by itself deletes nothing and changes nothing on their record' + (lost.length ? ' – gone: ' + lost.join(', ') : ''));
  const today = await s.page.evaluate(() => [Hub.fmt(Hub.today(), true), Hub.fmt(LeaveCore.iso(LeaveCore.addDays(LeaveCore.parse(Hub.today()), 30)), true)]);
  let me = await card(); check(/Sent/.test(me) && !/Received/.test(me) && me.includes('Asked on ' + today[0]) && me.includes('must answer by ' + today[1]), 'the card: Sent, the day asked and the day to answer by');
  check(!!(await s.page.$('[data-act="people:askchange"]')) && !/Waiting for the church office to check/.test(await s.text()), 'it is not taken for a request about family details');
  await fits3(s, 'the card after sending');
  await s.page.evaluate(() => { Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false }); Hub.render(); });
  check(await s.page.isDisabled('[data-act="people:privwithdraw"]') && /need a connection/.test(await card()), 'offline: the button is off and the card says why');
  await s.page.evaluate(() => { Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => true }); Hub.render(); });
  await s.page.click('[data-act="people:privwithdraw"]'); await s.atRest(); check(!own(await s.docsNow()).length && !!(await s.page.$('[data-act="people:privask"]')), 'Withdraw takes it away, and they can ask again');
  await s.page.evaluate(() => { Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false }); Hub.render(); });
  check(await s.page.isDisabled('[data-act="people:privask"]') && /need a connection/.test(await card()), 'offline: they can’t ask either');
  await s.page.evaluate(() => { Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => true }); Hub.render(); });
  await s.page.click('[data-act="people:privask"]'); await s.page.fill('#dl-note', 'Second time'); await s.page.click('[data-act="people:privsend"]'); await s.atRest();
  docs = await s.docsNow(); check(own(docs).join() === 'detailChanges/del_p14' && docs['detailChanges/del_p14'].note === 'Second time', 'asked again: one request'); const sent = docs['detailChanges/del_p14'];
  await finishQuiet(s, 'a member');

  // A child: no button. Someone else: nothing of it
  const kid = seedMe(); kid['people/p14'].familyRole = kid['details/p14'].familyRole = 'child'; s = await session('tim.jacobs@example.com', kid); await s.go('me');
  check(!(await s.page.$('[data-act="people:privask"]')) && /together with your parent or guardian/.test(await card()), 'a child’s record: no button, a line to speak to the church office'); await s.close();
  const asks = seedMe(); asks['detailChanges/del_p14'] = Object.assign({}, sent, { createdAt: day(-3) + ' 09:00' });
  for (const who of ['sipho.dlamini@example.com', 'thandi.mokoena@example.com']) if (asks['roles/' + who]) {
    s = await session(who, JSON.parse(JSON.stringify(asks))); await s.atRest(); await s.go('me');
    check(!(await s.page.evaluate(() => Store.list('detailChanges').length)) && !!(await s.page.$('[data-act="people:privask"]')), 'someone else (' + who.split('.')[0] + ') is not told who asked'); await s.close();
  }

  // An Administrator: View as sends nothing; the To do line; logged; deleted
  s = await session('linda.pillay@example.com', JSON.parse(JSON.stringify(asks))); await s.atRest();
  await s.page.evaluate(() => { Store.preview('member'); }); await s.page.waitForSelector('.viewas'); await s.settle(); await s.go('me'); await s.page.click('[data-act="people:privask"]'); await s.page.click('[data-act="people:privsend"]'); await s.settle();
  check(own(await s.docsNow()).join() === 'detailChanges/del_p14' && !/Sent/.test(await s.page.textContent('#toast')), 'View as: nothing is sent, and it doesn’t say it was');
  await s.page.evaluate(() => { Hub.closeModal(); Store.preview('admin'); }); await s.page.waitForSelector('.viewas', { state: 'detached' }); await s.atRest(); await s.go('home'); let page1 = await s.text();
  check(/1 person asked for their information to be deleted/.test(page1) && !/to family details to check/.test(page1), 'To do: one person asked, and it isn’t counted as a change to family details');
  await s.go('people/changes'); check(/Nothing to check/.test(await s.text()), '… nor shown under Changes people asked for');
  await s.go('privacy/requests'); await fits3(s, 'Asked in the app'); page1 = await s.page.textContent('#pv-asked');
  check(/Tim Jacobs/.test(page1) && /Second time/.test(page1) && /Nothing has been deleted/.test(page1) && !(await s.page.$('#pv-asked [data-act="privacy:erase"]')), 'Requests: who asked, their words, and only Log this request');
  await s.page.click('[data-act="privacy:logasked"]'); await s.atRest(); docs = await s.docsNow(); let logged = Object.keys(docs).filter(k => /^dsr\//.test(k) && docs[k].asked);
  const dsr = docs[logged[0]] || {};
  check(logged.length === 1 && dsr.personId === 'p14' && dsr.kind === 'Deletion' && dsr.received === day(-3) && dsr.due === day(27) && dsr.status === 'Open' && dsr.notes === 'Second time' && docs['detailChanges/del_p14'].status === 'checked', 'Log this request: the usual record, received the day they asked, due by the law’s days; the request reads Received');
  check(!(await s.page.$('#pv-asked')) && docs['people/p14'].firstName === 'Tim', '… it leaves the list, and still nothing is deleted'); const received = JSON.parse(JSON.stringify(docs));
  await s.page.click('[data-act="privacy:erase"][data-id="p14"]'); await s.page.click('[data-act="privacy:erase"][data-id="p14"]'); await s.page.waitForSelector('#pv-hand'); await s.atRest(); docs = await s.docsNow();
  check(docs['people/p14'].firstName === 'Deleted' && !own(docs).length && docs[logged[0]] && docs[logged[0]].notes === '' && docs[logged[0]].received === day(-3), 'Delete their information: the request on Me goes too; the log keeps the date and the kind, not their words');
  check(!/withdrawn this request/.test(await s.text()) && !!(await s.page.$('main [data-act="privacy:erase"][data-id="p14"]')), '… and it can still be run again: a finished deletion is not taken for a withdrawn request');
  await finishQuiet(s, 'an Administrator', /^delete careIll\/p14 \(deletion request\)$/);

  // The person reads Received and withdraws; the Administrator is stopped from deleting
  const mineSeed = JSON.parse(JSON.stringify(received)); s = await session('tim.jacobs@example.com', mineSeed); await s.go('me');
  check(/Received/.test(await card()), 'the person reads Received'); await s.page.click('[data-act="people:privwithdraw"]'); await s.atRest(); check(!own(await s.docsNow()).length, '… and can still withdraw'); await finishQuiet(s, 'withdrawn');
  const back = JSON.parse(JSON.stringify(received)); delete back['detailChanges/del_p14']; s = await session('linda.pillay@example.com', back); await s.go('privacy/requests');
  check(/They have withdrawn this request in the app/.test(await s.text()) && !(await s.page.$('[data-act="privacy:erase"][data-id="p14"]')), 'withdrawn after it was logged: the Administrator reads so, and there is no button to delete'); await fits3(s, 'a withdrawn request'); await s.close();
  s = await session('linda.pillay@example.com', JSON.parse(JSON.stringify(received))); await s.go('privacy/requests'); await s.page.click('[data-act="privacy:done"]'); await s.atRest(); docs = await s.docsNow();
  check(!own(docs).length && docs[logged[0]].status === 'Done' && docs['people/p14'].firstName === 'Tim', 'Mark done without deleting: the card on Me is free again'); await finishQuiet(s, 'marked as done');

  async function finishQuiet(x, what, allow) {
    const d = (await x.denied()).filter(y => !(allow && allow.test(y))); check(!d.length, what + ': nothing refused by the security rules' + (d.length ? ': ' + d.slice(0, 4).join(' | ') : ''));
    check(!x.errs.length, what + ': no errors' + (x.errs.length ? ': ' + x.errs.slice(0, 2).join(' | ') : '')); await x.close();
  }
};
