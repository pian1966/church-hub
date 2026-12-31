/* TRIAL ONLY (step messages-shared-steps). NEVER FOR MAIN.
 * Every kind of message somebody can try to send, from every sign-in of one to four people in which each is a Church Partner (P), an attender (A) or has no
 * record (X) - 120 sign-ins, each person on it as the sender - and from some with a staff role or signed in with a number and PIN. Q: what an attendee may do
 * decides, with every setting of it that matters; K: as the church secretary (the sender, all of them, another of them, nobody here), a keeper, an organiser;
 * M: the other roster messages. Only writes down the answers. Made-up people only (w1 to w4 are the sign-in). */
export default async function (x, part, parts) {
  const { user, seed, why } = x, out = {}, now = Date.now(), DAY = 86400000, day = new Date(now + 3 * DAY).toISOString().slice(0, 10), ym = day.slice(0, 7), WS = ['w1', 'w2', 'w3', 'w4'];
  const person = (id, category, more) => Object.assign({ firstName: 'Made', lastName: id, familyRole: 'adult', category, active: true }, more);
  const there = {}, put = async docs => { const d = {}; for (const p of Object.keys(docs)) { const s = JSON.stringify(docs[p]); if (there[p] !== s) { d[p] = docs[p]; there[p] = s; } } if (Object.keys(d).length) await seed(d); };
  const item = (p, status, more) => Object.assign({ kind: p === 'board' ? 'need' : 'sale', title: 'Made up', body: 'Made up', personId: 'zo', name: 'Made', status, endsAt: now + 20 * DAY, renews: 0, note: '', by: '', decidedAt: 0, doneAt: 0, reports: [], createdAt: 'x', updatedAt: 'x' }, more);
  const was = (fromId, to, more) => Object.assign({ kind: 'direct', fromId, fromName: 'Made ' + fromId, to, body: 'Hello', title: '', audience: '', deliveredBy: [], readBy: [] }, more);
  const turn = (personId, more) => Object.assign({ serviceId: 'zoff', positionId: 'zpos', personId, status: 'accepted', source: 'manual', state: 'published', periodId: ym, teamId: 'zt' }, more);
  await put({ 'people/zo': person('zo', 'Church Partner'), 'people/zq': person('zq', 'Staff'), 'people/zmin': person('zmin', 'Staff', { appRole: 'pastor' }), 'people/zbare': { firstName: 'Made', lastName: 'zbare' },
    'rosterConfig/main': { draftsOn: true }, ['rosterPeriods/' + ym]: { state: 'published', teams: {} }, 'positions/zpos': { teamId: 'zt', name: 'Door' }, 'services/zoff': { date: day, time: '10:00', name: 'Morning', cancelled: true }, 'services/zon': { date: day, time: '18:00', name: 'Evening' },
    'assignments/zcan': turn('zo'), 'assignments/zback': turn('zo', { serviceId: 'zon' }), 'assignments/zdraft': turn('zo', { state: 'draft' }), 'assignments/zno': turn('zo', { status: 'declined' }), 'assignments/znoserv': turn('zo', { serviceId: 'znowhere' }),
    'messages/ofzo': was('zo', WS), 'messages/ofmin': was('zmin', WS), 'messages/ofgone': was('zgone', WS), 'messages/ofbare': was('zbare', WS), 'messages/ofone': was('zo', ['w1']), 'messages/ofothers': was('zo', ['zq']), 'messages/oflib': was('zo', WS, { kind: 'library' }), 'messages/oflibgone': was('zgone', WS, { kind: 'library' }), 'messages/ofnobody': { kind: 'direct', body: 'x' },
    'careGroups/zlife': { type: 'life', name: 'Tuesday', leaderIds: ['zo'], memberIds: WS.concat('zo') }, 'careGroups/zled': { type: 'life', name: 'Monday', leaderIds: WS, memberIds: WS.concat('zo') }, 'careGroups/zcare': { name: 'Hilltop', leaderIds: WS, memberIds: WS.concat('zo') },
    'msgGroups/zmg': { name: 'Choir', leaderIds: WS, memberIds: ['zo'] }, 'leaderBodies/zlb': { name: 'Council', memberIds: WS.concat('zo') }, 'events/zev': { title: 'Breakfast', date: day, who: 'all', signup: true, status: 'live' },
    'board/live': item('board', 'live'), 'board/wait': item('board', 'waiting'), 'market/live': item('market', 'live', { photos: 1 }), 'market/wait': item('market', 'waiting', { photos: 1 }) });
  let n = 0, made = [];
  const sweep = async () => { const d = {}; made.forEach(p => { d[p] = null; }); made = []; if (Object.keys(d).length) await seed(d); };
  const send = async (w, key, a, more, id) => { const p = 'messages/' + (id || 't' + part + '_' + (++n));
    const m = Object.assign({ kind: 'direct', fromId: a, fromName: 'Made ' + a, to: ['zo'], body: 'Hello', title: '', groupId: '', audience: '', deliveredBy: [a], readBy: [a] }, more);
    try { await w.doc(p).set(m); out[key] = '1'; made.push(p); if (id || made.length >= 100) await sweep(); } catch (e) { out[key] = e && e.code === 'permission-denied' ? why(e) : 'X:' + (e && (e.code || e.message)); } };
  const Q = (a, k) => ({ office: { kind: 'office', to: [] }, officeto: { kind: 'office' }, first: { to: ['zmin'] }, firstzo: {}, firstgone: { to: ['zgone'] }, firstbare: { to: ['zbare'] }, firstus: { to: [k] }, first2: { to: ['zmin', 'zo'] }, lead: { groupId: 'zlife' }, leadnot: { groupId: 'zlife', to: ['zq'] }, leadnone: { groupId: 'znone' },
    reply: { replyTo: 'ofzo' }, replymin: { replyTo: 'ofmin', to: ['zmin'] }, replygone: { replyTo: 'ofgone', to: ['zgone'] }, replybare: { replyTo: 'ofbare', to: ['zbare'] }, replyone: { replyTo: 'ofone' }, replyothers: { replyTo: 'ofothers' }, replynone: { replyTo: 'ofnone' }, replynonemin: { replyTo: 'ofnone', to: ['zmin'] }, replynonegone: { replyTo: 'ofnone', to: ['zgone'] },
    replynobody: { replyTo: 'ofnobody' }, replywrong: { replyTo: 'ofzo', to: ['zmin'] }, reply2: { replyTo: 'ofzo', to: ['zo', 'zmin'] }, replyus: { replyTo: 'ofzo', to: [k] }, replylib: { replyTo: 'oflib' }, replylibgone: { replyTo: 'oflibgone', to: ['zgone'] }, replybad: { replyTo: 'a/b' }, replynum: { replyTo: 5 }, replyname: { replyTo: 'ofzo', fromName: 'Someone else' },
    help: { about: 'board', aboutId: 'live' }, buy: { about: 'market', aboutId: 'live' } });
  const R = (roster, turns, more) => Object.assign({ kind: 'roster', roster, turns }, more);
  const K = (a, k) => ({ told: R('cancelled', ['zcan']), back: R('back', ['zback']), toldon: R('cancelled', ['zback']), backoff: R('back', ['zcan']), tolddraft: R('cancelled', ['zdraft']), toldno: R('cancelled', ['zno']), toldnoserv: R('cancelled', ['znoserv']), toldnoturn: R('back', ['znoturn']),
    toldother: R('cancelled', ['zcan'], { to: ['zq'] }), told2: R('cancelled', ['zcan'], { to: ['zo', 'zq'] }), toldturns: R('cancelled', ['zcan', 'zback']), toldnone: R('cancelled', []), toldfull: R('cancelled', ['zcan'], { title: 'x', audience: 'x', showFrom: 0, some: false, about: '', replyTo: '', createdAt: 'x', updatedAt: 'x' }),
    helpwait: { about: 'board', aboutId: 'wait' }, buywait: { about: 'market', aboutId: 'wait' }, helplive: { about: 'board', aboutId: 'live' }, helpnot: { about: 'board', aboutId: 'wait', to: ['zq'] }, coming: { kind: 'event', about: 'event', aboutId: 'zev', to: ['zo', 'zq'] },
    reply: { replyTo: 'ofzo' }, replynone: { replyTo: 'ofnone' }, library: { kind: 'library', to: ['zq'] }, study: { kind: 'life', groupId: 'zled', about: 'study', aboutId: 's1' } });
  const M = (a, k) => ({ care: { kind: 'care', groupId: 'zcare' }, life: { kind: 'life', groupId: 'zled' }, lifenot: { kind: 'life', groupId: 'zlife' }, carereply: { kind: 'care', groupId: 'zcare', replyTo: 'ofnone' }, group: { kind: 'group', groupId: 'zmg' }, groupreply: { kind: 'group', groupId: 'zmg', replyTo: 'ofzo' }, leaders: { kind: 'leaders', groupId: 'zlb' }, staff: { kind: 'staff', to: ['zq'] }, partners: { kind: 'partners' }, people: { kind: 'people', to: ['zo', 'zq'] },
    declined: R('declined', ['zown' + a], { to: ['zq'] }), declinedno: R('declined', ['zcan'], { to: ['zq'] }), covered: R('covered', ['zswap' + a], { to: ['zq'] }), cover: R('cover', ['zask' + a]), ask: R('ask', ['zcan']), off: R('off', ['zcan']), lead: R('lead', ['zcan'], { to: ['zq'] }), offer: R('offer', ['zoffer']), joined: R('joined', ['zskill' + a], { to: ['zq'] }), welcome: R('welcome', ['zskillzo']),
    remind: R('remind', ['zcan']), awayask: R('awayask', ['zaway']), needed: R('needed', ['zask' + a], { to: ['zq'] }), unknown: R('unknown', ['zcan']) });
  const EXTRA = { 'serveOffers/zoffer': { personId: 'zo', positionId: 'zpos', teamId: 'zt', status: 'waiting' }, 'skills/zskillzo': { personId: 'zo', positionId: 'zpos' }, 'awayAsks/zaway': { teamId: 'zt', people: ['zo'] } };
  WS.forEach(a => Object.assign(EXTRA, { ['assignments/zown' + a]: turn(a), ['assignments/zswap' + a]: turn('zo'), ['serveSwaps/zswap' + a]: { fromId: 'zo', toId: a, status: 'accepted', toIds: [] }, ['serveSwaps/zask' + a]: { fromId: a, toId: 'zo', toIds: [], status: 'asked', mode: '', teamId: 'zt' }, ['skills/zskill' + a]: { personId: a, positionId: 'zpos' } }));
  await put(EXTRA);
  const church = more => ({ 'settings/church': Object.assign({ churchName: 'Made up', seniorPastorId: 'zmin', rosterExtra: [], rosterTeam: ['zq'], librarianIds: ['zq'], attendeeCan: ['names', 'write'], allowLeaderPostPublishEdits: true }, more) });
  const CAN = { usual: ['names', 'write'], none: [], write: ['write'], reply: ['reply'], both: ['write', 'reply'], all: ['names', 'directory', 'write', 'reply', 'board'], names: ['names'], dir: ['directory'], board: ['board'] };
  const STATES = (a, k) => ({ nobody: {}, secretary: { rosterExtra: ['zq', a] }, secall: { rosterExtra: WS.concat('zq') }, seckin: { rosterExtra: [k] }, chosen: { keepers: { board: ['zo', a], market: ['zo', a] }, organisers: { events: ['zo', a] } }, others: { rosterExtra: [a], keepers: { board: ['zo'], market: ['zo'] }, organisers: { events: ['zo'] } } });
  const combos = []; for (let len = 1; len <= 4; len++) for (let i = 0; i < 3 ** len; i++) combos.push(i.toString(3).padStart(len, '0').replace(/0/g, 'A').replace(/1/g, 'P').replace(/2/g, 'X'));
  const jobs = combos.map(c => [c, 'member', { role: 'member' }]);
  for (const c of ['A', 'P', 'AP', 'AAAA', 'AAAP', 'AAPA', 'XXXP', 'PAAA']) { for (const [name, e] of [['admin', { role: 'admin' }], ['pastor', { role: 'pastor' }], ['pastorcan', { role: 'pastor', can: ['rosters', 'settings'] }], ['rosters', { role: 'rosters' }], ['kids', { role: 'kids' }], ['two', { role: 'member', roles: ['member', 'rosters'] }], ['listed', { role: 'member', roles: ['member'] }]]) jobs.push([c, name, e]); jobs.push([c, 'pin', { role: 'member', roles: ['member'] }]); }
  jobs.sort((p, q) => q[0].length - p[0].length);
  for (const [combo, name, e] of jobs.filter((j, i) => i % parts === part)) {
    const email = name === 'pin' ? '0820000000-1@pin.church-hub.invalid' : 'w@example.com', w = user(email), ids = WS.slice(0, combo.length);
    const docs = { ['roles/' + email]: Object.assign({ personId: 'w1' }, combo.length > 1 ? { also: ids.slice(1) } : {}, e) };
    WS.forEach((id, i) => { docs['people/' + id] = i < combo.length && combo[i] !== 'X' ? person(id, combo[i] === 'P' ? 'Church Partner' : 'Attender', i === 2 ? { preferredName: 'Mo' } : {}) : null; }); await put(docs);
    for (const a of ids) {
      const k = a === 'w1' ? 'w2' : 'w1', key = (g, s, o) => [g, name, combo, a, s, o].join(' ');
      for (const c of Object.keys(CAN)) { await put(church({ attendeeCan: CAN[c] })); const o = Q(a, k); for (const r of Object.keys(o)) await send(w, key('Q', c, r), a, o[r]); }
      const S = STATES(a, k);
      for (const s of Object.keys(S)) { await put(church(S[s])); const o = K(a, k); for (const r of Object.keys(o)) await send(w, key('K', s, r), a, o[r]);
        if (s === 'nobody' || s === 'secall') { const m = M(a, k); for (const r of Object.keys(m)) await send(w, key('M', s, r), a, m[r], r === 'welcome' ? 'welcome_zskillzo' : ''); } }
    }
    await sweep();
  }
  return out;
}
