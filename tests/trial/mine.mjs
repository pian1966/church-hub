/* TRIAL ONLY (the Architect's read of step messages-shared-steps). NEVER FOR MAIN.
 * The reader's own requests about messages: replies and first messages in every odd shape (R), the "cancelled" and "back" notes from every kind of
 * sender about every kind of scheduled position (D), and reading, marking as read, deleting, pastoral care's and the kept ids (O). Sign-ins of one to
 * four people: Church Partner (P), staff by category (S), attender (A), a record with no category (N), no record (X). Only writes down the answers.
 * Made-up people only (u1 to u4 are the sign-in). */
export default async function (x, part, parts) {
  const { user, seed, why } = x, out = {}, now = Date.now(), DAY = 86400000, day = new Date(now + 3 * DAY).toISOString().slice(0, 10), ym = day.slice(0, 7), US = ['u1', 'u2', 'u3', 'u4'];
  const CATS = { P: 'Church Partner', S: 'Staff', A: 'Attender' };
  const person = (id, c, more) => Object.assign({ firstName: 'Made', lastName: id, familyRole: 'adult', active: true }, CATS[c] ? { category: CATS[c] } : {}, more);
  const there = {}, put = async docs => { const d = {}; for (const p of Object.keys(docs)) { const s = JSON.stringify(docs[p]); if (there[p] !== s) { d[p] = docs[p]; there[p] = s; } } if (Object.keys(d).length) await seed(d); };
  const item = (p, status, more) => Object.assign({ kind: p === 'board' ? 'need' : 'sale', title: 'Made up', body: 'Made up', personId: 'ya', name: 'Made', status, endsAt: now + 20 * DAY, renews: 0, note: '', by: '', decidedAt: 0, doneAt: 0, reports: [], createdAt: 'x', updatedAt: 'x' }, more);
  const was = (fromId, to, more) => Object.assign({ kind: 'direct', fromId, fromName: 'Made ' + fromId, to, body: 'Hello', title: '', audience: '', deliveredBy: [], readBy: [] }, more);
  const turn = (personId, more, drop) => { const t = Object.assign({ serviceId: 'yoff', positionId: 'ypos', personId, status: 'accepted', source: 'manual', state: 'published', periodId: ym, teamId: 'yt' }, more); (drop || []).forEach(k => delete t[k]); return t; };
  const BASE = { 'people/ya': person('ya', 'P'), 'people/ystf': person('ystf', 'S'), 'people/ymin': person('ymin', 'S', { appRole: 'pastor' }), 'people/ybare': { firstName: 'Made', lastName: 'ybare' },
    'rosterConfig/main': { draftsOn: true }, ['rosterPeriods/' + ym]: { state: 'published', teams: {} }, 'positions/ypos': { teamId: 'yt', name: 'Door' }, 'teams/yt': { name: 'Door', leaderIds: ['u2'] },
    'services/yoff': { date: day, time: '10:00', name: 'Morning', cancelled: true }, 'services/yon': { date: day, time: '18:00', name: 'Evening' }, 'services/yfalse': { date: day, time: '08:00', name: 'Early', cancelled: false }, 'services/ystr': { date: day, time: '12:00', name: 'Noon', cancelled: 'yes' },
    'assignments/ycan': turn('ya'), 'assignments/yback': turn('ya', { serviceId: 'yon' }), 'assignments/ydraft': turn('ya', { state: 'draft' }), 'assignments/yno': turn('ya', { status: 'declined' }), 'assignments/ynoserv': turn('ya', { serviceId: 'ynowhere' }),
    'assignments/ynosid': turn('ya', {}, ['serviceId']), 'assignments/ynostat': turn('ya', {}, ['status']), 'assignments/ynostate': turn('ya', {}, ['state']), 'assignments/yother': turn('ystf'), 'assignments/ynopid': turn('ya', {}, ['personId']),
    'assignments/yfalse': turn('ya', { serviceId: 'yfalse' }), 'assignments/ystr': turn('ya', { serviceId: 'ystr' }),
    'messages/of_ya': was('ya', US), 'messages/of_min': was('ymin', US), 'messages/of_gone': was('ygone', US), 'messages/of_one': was('ya', ['u1']), 'messages/of_two': was('ya', ['u2']), 'messages/of_else': was('ya', ['ystf']),
    'messages/of_lib': was('ya', US, { kind: 'library' }), 'messages/of_robot': { kind: 'roster', roster: 'cover', turns: ['ycan'], fromId: 'robot', fromName: '', to: US, title: '', body: '', audience: '', deliveredBy: [], readBy: [] },
    'messages/of_noto': { kind: 'direct', fromId: 'ya', body: 'x' }, 'messages/of_txt': { kind: 'direct', fromId: 'ya', to: 'u1', body: 'x' },
    'careGroups/ylife': { type: 'life', name: 'Tuesday', leaderIds: ['ya'], memberIds: US.concat('ya') }, 'careGroups/yled': { type: 'life', name: 'Monday', leaderIds: US, memberIds: US.concat('ya') }, 'careGroups/ycare': { name: 'Hilltop', leaderIds: US, memberIds: US.concat('ya') },
    'msgGroups/ymg': { name: 'Choir', leaderIds: US, memberIds: ['ya'] }, 'leaderBodies/ylb': { name: 'Council', memberIds: US.concat('ya') }, 'events/yev': { title: 'Breakfast', date: day, who: 'all', signup: true, status: 'live' },
    'board/live': item('board', 'live'), 'board/wait': item('board', 'waiting'), 'market/live': item('market', 'live', { photos: 1 }), 'market/wait': item('market', 'waiting', { photos: 1 }) };
  await put(BASE);
  let n = 0, made = [];
  const sweep = async () => { const d = {}; made.forEach(p => { d[p] = null; }); made = []; if (Object.keys(d).length) await seed(d); };
  const note = (k, f) => new Promise(go => go(f())).then(() => { out[k] = '1'; return true; }, e => { out[k] = e && e.code === 'permission-denied' ? why(e) : 'X:' + (e && (e.code || e.message)); return false; });
  const send = async (w, key, a, more, id) => { const p = 'messages/' + (id || 'n' + part + '_' + (++n));
    const m = Object.assign({ kind: 'direct', fromId: a, fromName: 'Made ' + a, to: ['ya'], body: 'Hello', title: '', groupId: '', audience: '', deliveredBy: [a], readBy: [a] }, more);
    if (await note(key, () => w.doc(p).set(m))) { made.push(p); if (id || made.length >= 100) await sweep(); } };
  const Q = (a, k) => ({ r_ok: { replyTo: 'of_ya' }, r_min: { replyTo: 'of_min', to: ['ymin'] }, r_gone: { replyTo: 'of_gone', to: ['ygone'] }, r_robot: { replyTo: 'of_robot', to: ['robot'] }, r_one: { replyTo: 'of_one' }, r_two: { replyTo: 'of_two' }, r_else: { replyTo: 'of_else' },
    r_none: { replyTo: 'of_nil' }, r_nonemin: { replyTo: 'of_nil', to: ['ymin'] }, r_self: { replyTo: 'SELF' }, r_selfmin: { replyTo: 'SELF', to: ['ymin'] }, r_lib: { replyTo: 'of_lib' }, r_noto: { replyTo: 'of_noto' }, r_txt: { replyTo: 'of_txt' }, r_us: { replyTo: 'of_ya', to: [k] }, r_wrong: { replyTo: 'of_ya', to: ['ymin'] },
    r_2: { replyTo: 'of_ya', to: ['ya', 'ymin'] }, r_2min: { replyTo: 'of_min', to: ['ymin', 'ya'] }, r_0: { replyTo: 'of_ya', to: [] }, r_text: { replyTo: 'of_ya', to: 'ya' }, r_num: { replyTo: 'of_ya', to: 5 }, r_numin: { replyTo: 'of_ya', to: [5] }, r_mapin: { replyTo: 'of_ya', to: [{ a: 'ya' }] },
    r_empty: { replyTo: '' }, r_emptymin: { replyTo: '', to: ['ymin'] }, r_slash: { replyTo: 'a/b' }, r_long: { replyTo: 'x'.repeat(101) }, r_notext: { replyTo: 5 },
    f_min: { to: ['ymin'] }, f_gone: { to: ['ygone'] }, f_bare: { to: ['ybare'] }, f_ya: {}, f_lead: { groupId: 'ylife' }, f_leadgone: { groupId: 'ynone' }, f_2: { to: ['ymin', 'ya'] }, f_numin: { to: [5] },
    office: { kind: 'office', to: [] }, office_r: { kind: 'office', to: [], replyTo: 'of_ya' }, office_rn: { kind: 'office', to: [], replyTo: 'of_nil' },
    care: { kind: 'care', groupId: 'ycare' }, care_rn: { kind: 'care', groupId: 'ycare', replyTo: 'of_nil' }, care_r: { kind: 'care', groupId: 'ycare', replyTo: 'of_ya' }, group_rn: { kind: 'group', groupId: 'ymg', replyTo: 'of_nil' }, leaders_rn: { kind: 'leaders', groupId: 'ylb', replyTo: 'of_nil' }, life: { kind: 'life', groupId: 'yled' },
    people: { kind: 'people', to: ['ya', 'ystf'] }, people_rn: { kind: 'people', to: ['ya', 'ystf'], replyTo: 'of_nil' }, help: { about: 'board', aboutId: 'live' }, helpwait: { about: 'board', aboutId: 'wait' }, buy: { about: 'market', aboutId: 'live' },
    event: { kind: 'event', about: 'event', aboutId: 'yev', to: ['ya', 'ystf'] }, study: { kind: 'life', groupId: 'yled', about: 'study', aboutId: 's1' }, library: { kind: 'library', to: ['ystf'] } });
  const R = (roster, turns, more) => Object.assign({ kind: 'roster', roster, turns }, more);
  const TURNS = ['ycan', 'yback', 'ydraft', 'yno', 'ynoserv', 'ynosid', 'ynostat', 'ynostate', 'yother', 'ynopid', 'yfalse', 'ystr', 'ynoturn'];
  const D = () => { const o = {}; TURNS.forEach(t => { o['c_' + t] = R('cancelled', [t]); o['b_' + t] = R('back', [t]); });
    return Object.assign(o, { c_mis: R('cancelled', ['ycan'], { to: ['ystf'] }), c_othok: R('cancelled', ['yother'], { to: ['ystf'] }), b_othok: R('back', ['yother'], { to: ['ystf'] }), c_to2: R('cancelled', ['ycan'], { to: ['ya', 'ystf'] }), c_tn2: R('cancelled', ['ycan', 'yback']), c_tn0: R('cancelled', []),
      c_tnnum: R('cancelled', [5]), c_tntxt: R('cancelled', 'ycan'), c_to0: R('cancelled', ['ycan'], { to: [] }), c_full: R('cancelled', ['ycan'], { title: 'x', audience: 'x', showFrom: 0, some: false, about: '', replyTo: '', createdAt: 'x', updatedAt: 'x' }), c_reply: R('cancelled', ['ycan'], { replyTo: 'of_nil' }),
      ask: R('ask', ['ycan']), off: R('off', ['ycan']), remind: R('remind', ['ycan']), unknown: R('told', ['ycan']), blank: R('', ['ycan']) }); };
  const church = more => ({ 'settings/church': Object.assign({ churchName: 'Made up', seniorPastorId: 'ymin', rosterExtra: [], rosterTeam: ['ystf'], librarianIds: ['ystf'], attendeeCan: ['names', 'write'], allowLeaderPostPublishEdits: true }, more) });
  const CAN = { usual: ['names', 'write'], none: [], write: ['write'], reply: ['reply'], both: ['write', 'reply'] };
  const MEM = ['P', 'A', 'S', 'N', 'PA', 'AP', 'AS', 'SA', 'XP', 'XS', 'NA', 'AX', 'NS', 'AAP', 'AXP', 'XAP', 'NXS', 'AAA', 'PXX', 'ANS', 'AAAP', 'AAPA', 'APAA', 'PAAA', 'AAAA', 'XXXP', 'XAXP', 'AXXP', 'AAXP', 'NNNS', 'AXAS', 'XXAP', 'ANXP', 'PPPP', 'SAAA', 'AAAS', 'XXXA', 'AXXX', 'NNNN', 'XXPA'];
  const jobs = MEM.map(c => [c, 'member', { role: 'member' }]);
  for (const c of ['P', 'AAAP', 'XAXP', 'AAAA']) for (const [name, e] of [['admin', { role: 'admin' }], ['pastor', { role: 'pastor' }], ['pastorcan', { role: 'pastor', can: ['rosters'] }], ['rosters', { role: 'rosters' }], ['kids', { role: 'kids' }],
    ['two', { role: 'member', roles: ['member', 'rosters'] }], ['listed', { role: 'member', roles: ['member'] }], ['pin', { role: 'member' }], ['noid', { role: 'member' }]]) jobs.push([c, name, e]);
  for (const [combo, name, e] of jobs.filter((j, i) => i % parts === part)) {
    const email = name === 'pin' ? '0820000000-1@pin.church-hub.invalid' : 'u@example.com', w = user(email), ids = US.slice(0, combo.length);
    const docs = { ['roles/' + email]: name === 'noid' ? Object.assign({ personId: '', also: ids.slice(0, 3) }, e) : Object.assign({ personId: 'u1' }, combo.length > 1 ? { also: ids.slice(1) } : {}, e) };
    US.forEach((id, i) => { docs['people/' + id] = i < combo.length && combo[i] !== 'X' ? person(id, combo[i], i === 2 ? { preferredName: 'Mo' } : {}) : null; }); await put(docs);
    for (const a of (name === 'noid' ? ids.slice(0, 3) : ids).filter((id, i) => combo[i] !== 'X')) {
      const k = a === 'u1' ? 'u2' : 'u1', key = (g, s, o) => [g, name, combo, a, s, o].join(' ');
      for (const c of Object.keys(CAN)) { await put(church({ attendeeCan: CAN[c] })); const o = Q(a, k);
        for (const r of Object.keys(o)) { const self = o[r].replyTo === 'SELF', id = self ? 'sf' + part + '_' + (++n) : ''; await send(w, key('R', c, r), a, self ? Object.assign({}, o[r], { replyTo: id }) : o[r], id); } }
      const S = { none: [], me: [a], all: US, kin: [k], last: [ids[ids.length - 1]] };
      for (const s of Object.keys(S)) { await put(church({ rosterExtra: S[s] })); const o = D(); for (const r of Object.keys(o)) await send(w, key('D', s, r), a, o[r]); }
      // reading, marking as read, deleting, pastoral care's note and the ids kept for the robot and the phones' own notes
      await put(church({}));
      const own = 'messages/own_' + a, wel = 'messages/wel_' + a, pc = 'messages/pc_abc_20261231_' + a, fresh = async () => { await put({ 'messages/of_ya': BASE['messages/of_ya'], 'messages/of_else': BASE['messages/of_else'], [own]: was(a, ['ya']), [wel]: was(a, ['ya'], { kind: 'roster', roster: 'welcome', turns: ['s'] }) }); };
      await fresh();
      await note(key('O', '-', 'get_to'), () => w.doc('messages/of_ya').get()); await note(key('O', '-', 'get_else'), () => w.doc('messages/of_else').get()); await note(key('O', '-', 'get_own'), () => w.doc(own).get());
      await note(key('O', '-', 'list'), () => w.collection('messages').where('to', 'array-contains', a).get());
      for (const [r, p, d] of [['read_to', 'messages/of_ya', { readBy: [a], deliveredBy: [a] }], ['read_else', 'messages/of_else', { readBy: [a] }], ['read_body', 'messages/of_ya', { readBy: [a], body: 'Changed' }], ['read_other', 'messages/of_ya', { readBy: ['ystf'] }]])
        if (await note(key('O', '-', r), () => w.doc(p).update(d))) { delete there[p]; await fresh(); }
      for (const [r, p] of [['del_own', own], ['del_else', 'messages/of_else'], ['del_to', 'messages/of_ya'], ['del_welcome', wel]]) if (await note(key('O', '-', r), () => w.doc(p).delete())) { delete there[p]; await fresh(); }
      if (await note(key('O', '-', 'pc'), () => w.doc(pc).set({ kind: 'visits', care: 'abc', on: '', fromId: a, to: [a], title: '', body: '', fromName: '', audience: '', deliveredBy: [], readBy: [] }))) await seed({ [pc]: null });
      for (const pre of ['petty', 'chain', 'needed', 'rr', 'rl', 'ro', 'pc']) await send(w, key('O', '-', 'id_' + pre), a, { replyTo: 'of_ya' }, pre + '_x' + part);
    }
    await sweep();
  }
  return out;
}
