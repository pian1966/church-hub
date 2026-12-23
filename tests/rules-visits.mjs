/*
 * Church & Trellis – Pastoral care and visits: who may read and write what (docs/PASTORAL-VISITS-PLAN.md section 4,
 * docs/architecture/handover/visits-opus.md section 5). One list of checks, run twice so firestore.rules and its copy can't drift apart:
 *   tests/rules.test.mjs           against Google's Firestore emulator (the real rules; on GitHub)
 *   tests/rules-visits.test.js     against tests/fake-firebase.js (the copy the browser test uses; a quick test)
 * Every list is asked for exactly as js/store.js plan() asks for it (rules are not filters). Made-up people only.
 *
 * x: { t(name, fn), can(promise), cannot(promise), user(email) → a database as that person, seed({ path: data }) without rules (null: no
 *      such record), peek(path), at() the server's time, ago(days) a time that many days ago, inc(n), del(), keep(name) a sender's name as given,
 *      nobody (optional: a database for someone not signed in) }
 * The Seriously ill list's small record (careIll, decision D3): every entry seeded here gets the record Store would keep beside it (seed),
 * and every write of an entry goes as Store.careOps sends it – stamped now (_at), with its record (entryOps).
 * Every single read of an entry, a visit or a note below is also asked of js/visits.js (canSeeEntry, canSeeVisit, canReadNote): the app's
 * answer must be the rules' answer.
 */
import { createRequire } from 'node:module';
const Visits = createRequire(import.meta.url)('../js/visits.js');
export default async function (x) {
  const { t, user, peek, at, ago, inc, del, keep } = x;
  // Each entry seeded with its small record: Visits.illRecord of the entry, or none (null deletes one left by an earlier check)
  const withIll = d => { const o = Object.assign({}, d); for (const k of Object.keys(d)) if (/^care\//.test(k)) o['careIll/' + k.slice(5)] = (d[k] && Visits.illRecord(d[k])) || null; return o; };
  const seed = d => x.seed(withIll(d));
  const today = new Date().toISOString().slice(0, 10), ym = today.slice(0, 7), ymd = today.replace(/-/g, '');
  const P = (first, last, more) => Object.assign({ firstName: first, lastName: last, familyRole: 'adult', category: 'Church Partner', active: true }, more);
  const church = { churchName: 'Test church', seniorPastorId: 'p90', careCoordIds: ['p91'], communionIds: ['p99'], careConcernIds: ['p100', 'p101'],
    secretaryIds: ['p95'], carers: { visits: ['p92'] }, careRemindOn: true, attendeeCan: ['names', 'write'] };
  // An entry as Store.careSave writes it: forGroup and forList worked out (Visits.share), its timetable written with it
  const entry = (more) => {
    const e = Object.assign({ open: true, level: 2, why: 'ill', since: '2026-12-01', where: 'home', gid: 'g9', visitors: ['p92'], consent: 'person', due: '2027-01-05',
      card: { name: 'Made-up Person', ini: 'MP' }, log: ['2026-12-11 p91 added'] }, more);
    const sh = e.open && (e.consent === 'person' || e.consent === 'kin');
    return Object.assign(e, { forGroup: sh ? e.gid : '', forList: sh && (e.level === 1 || e.level === 2) });
  };
  const due = (to, d) => ({ items: ['late:' + (d || '2027-01-06') + ':p92'], to, ini: 'II', due: d || '2027-01-05' });
  const visit = (pid, by, more) => Object.assign({ pid, hh: 'h' + pid, gid: 'g9', day: today, ym, kind: 'visit', where: 'home', by: [by], createdBy: by, writerRole: 'other',
    createdAt: at(), ill: true, hasNote: true, notePrivacy: 1 }, more);
  const note = (v, pid, by, privacy, more) => Object.assign({ v, pid, gid: 'g9', privacy, writerRole: 'other', createdBy: by, createdAt: at(), text: 'A made-up note', about: '' }, more);
  await seed({
    'settings/church': church, 'settings/careLeads': { ids: ['p93', 'p94'] },
    'people/p90': P('Pam', 'Pastor', { category: 'Staff', appRole: 'pastor' }), 'people/p101': P('Rex', 'Pastor', { category: 'Staff', appRole: 'pastor' }),
    'people/p92': P('Val', 'Visitor', { email: 'val@example.com' }), 'people/p102': P('Ida', 'Ill'), 'people/p103': P('Bo', 'Bereaved'), 'people/p104': P('Hal', 'Housebound'),
    'roles/pastor9@example.com': { role: 'pastor', personId: 'p90' }, 'roles/coord9@example.com': { role: 'member', personId: 'p91' },
    'roles/vis9@example.com': { role: 'member', personId: 'p92' }, 'roles/lead9@example.com': { role: 'member', personId: 'p93' },
    'roles/lead8@example.com': { role: 'member', personId: 'p94' }, 'roles/sec9@example.com': { role: 'member', personId: 'p95' },
    'roles/admin9@example.com': { role: 'admin', personId: 'p96' }, 'roles/council9@example.com': { role: 'member', personId: 'p97' },
    'roles/mem9@example.com': { role: 'member', personId: 'p98' }, 'roles/comm9@example.com': { role: 'member', personId: 'p99' },
    'roles/warden9@example.com': { role: 'member', personId: 'p100' }, 'roles/pastorcc9@example.com': { role: 'pastor', personId: 'p101' },
    'roles/robot9@example.com': { role: 'robot', uid: 'uid-robot9@example.com' }, 'archivePreviewMembers/p97': { name: 'Cara Council' },
    'roles/adminpastor9@example.com': { role: 'admin', personId: 'p114', roles: ['admin', 'pastor'] },
    'careGroups/g9': { name: 'Hilltop', leaderIds: ['p93'], memberIds: ['p93', 'p102', 'p103'] },
    'careGroups/g8': { name: 'Riverside', leaderIds: ['p94'], memberIds: ['p94', 'p104', 'p102'] },
    'careGroups/l9': { name: 'Tuesday study', type: 'life', leaderIds: ['p98'], memberIds: ['p98', 'p102'] },
    'care/p102': entry(), 'careDue/p102': due(['p92', 'p91', 'p90']),
    'care/p103': entry({ level: 3, consent: 'none', visitors: [] }), 'careDue/p103': due(['p91', 'p90']),
    'care/p104': entry({ level: 4, gid: 'g8', consent: 'kin', visitors: [] }), 'careDue/p104': due(['p91']),
    'visits/v1': visit('p102', 'p92'), 'visitNotes/v1': note('v1', 'p102', 'p92', 1),
    'visits/v2': visit('p102', 'p90', { writerRole: 'pastor' }), 'visitNotes/v2': note('v2', 'p102', 'p90', 1, { writerRole: 'pastor' }),
    'visits/v3': visit('p102', 'p92'), 'visitNotes/v3': note('v3', 'p102', 'p92', 2),
    'visits/v4': visit('p102', 'p92'), 'visitNotes/v4': note('v4', 'p102', 'p92', 3),
    'visitNotes/v1_c': note('v1', 'p102', 'p92', 3), 'careFlags/v1': { kind: 'concern', at: at(), by: 'p92', open: true },
    'visitNotes/v1_m': note('v1', 'p102', 'p92', 3, { about: 'minister' }), 'careFlags/v1m': { kind: 'minister', at: at(), by: 'p92', open: true },
    'visits/v5': visit('p104', 'p91', { gid: 'g8', ill: false }),
    'careNeeds/n1': { pid: 'p102', gid: 'g9', kind: 'meal', who: 'p98', by: '2026-12-20', text: 'Supper', done: false, createdBy: 'p92', createdAt: at() },
    'careStats/2026-11': { ym: '2026-11', visits: 12 }, ['careTally/' + ym]: { v: 'v0', n: { visit: 3 }, by: { p92: 3 } }, 'careTally/last': { v: 'v0', h: { hp102: '2026-01-01' } },
    ['careRounds/' + ym]: { week: today, rows: { p104: { name: 'Hal Housebound', addr: '1 Made-up Road', area: 'North' } }, done: {} },
    ['careSent/' + ym]: { sent: [] }, 'careMonth/2026-11': { ym: '2026-11' }, 'careTeam/p92': { since: '2026-01-01', check: '2026-06-01', renew: '2027-06-01', state: 'active' },
    'remindPrefs/p92': { email: true }, 'remindTo/p92': { email: 'val@example.com', mobile: '', name: 'Val', lang: 'en' }
  });
  const pastor = user('pastor9@example.com'), coord = user('coord9@example.com'), vis = user('vis9@example.com'), lead = user('lead9@example.com'),
    lead8 = user('lead8@example.com'), sec = user('sec9@example.com'), admin = user('admin9@example.com'), council = user('council9@example.com'),
    mem = user('mem9@example.com'), comm = user('comm9@example.com'), warden = user('warden9@example.com'), pastorCc = user('pastorcc9@example.com'),
    robot = user('robot9@example.com'), adminPastor = user('adminpastor9@example.com');
  // Who each person is, as js/visits.js is told (Store.careWho); the church's settings and the groups are read when asked
  const groups = { g9: { leaderIds: ['p93'], memberIds: ['p93', 'p102', 'p103'] }, g8: { leaderIds: ['p94'], memberIds: ['p94', 'p104', 'p102'] },
    l9: { type: 'life', leaderIds: ['p98'], memberIds: ['p98', 'p102'] }, g7: { leaderIds: ['p93'], memberIds: ['p93', 'p109', 'p110'] } };
  const who = new Map([[pastor, ['p90', { pastor: true, staff: true }]], [coord, ['p91']], [vis, ['p92']], [lead, ['p93']], [lead8, ['p94']], [sec, ['p95']],
    [admin, ['p96', { staff: true }]], [council, ['p97', { council: true }]], [mem, ['p98']], [comm, ['p99']], [warden, ['p100']], [pastorCc, ['p101', { pastor: true, staff: true }]]]);
  const get = (db, p) => { const pr = db.doc(p).get(); if (who.has(db) && /^(care|visits|visitNotes)\//.test(p)) pr.pc = [db, p]; return pr; };
  const agree = async (pr, allowed) => {
    if (!pr || !pr.pc) return;
    const [db, p] = pr.pc, d = await peek(p); if (!d) return;
    const [id, more] = who.get(db), st = (await peek('settings/church')) || {};
    const w = Object.assign({ ids: [id], settings: st, groups, careLeads: ((await peek('settings/careLeads')) || {}).ids || [] }, more);
    const e = /^care\//.test(p) ? d : await peek('care/' + d.pid);
    const ans = /^care\//.test(p) ? Visits.canSeeEntry(w, d) : /^visits\//.test(p) ? Visits.canSeeVisit(w, d, e) : Visits.canReadNote(w, d, e);
    if (ans !== allowed) throw new Error('js/visits.js says ' + (ans ? 'yes' : 'no') + ' where the rules say ' + (allowed ? 'yes' : 'no') + ': ' + id + ' reads ' + p);
  };
  const can = async pr => { await x.can(pr); await agree(pr, true); }, cannot = async pr => { await x.cannot(pr); await agree(pr, false); };
  const list = (db, c, ...w) => { let q = db.collection(c); for (const [f, o, v] of w) q = q.where(f, o, v); return q.get(); };
  const write = (db, ops) => { const b = db.batch(); ops.forEach(([k, p, d]) => { const r = db.doc(p); if (k === 'set') b.set(r, d); else if (k === 'update') b.update(r, d); else b.delete(r); }); return b.commit(); };
  // A write of an entry as Store.careOps sends it: the entry stamped now (_at), and beside it its small record – Visits.illRecord of the entry
  // as it will be after the write (set), or none (delete). ill: undefined (worked out), false (left out), or a record to send instead.
  const DEL = del(), isDel = v => v === DEL || (v && typeof v.isEqual === 'function' && v.isEqual(DEL)) || (v && v.__delete === true);
  const entryOps = async (db, ops, ill) => {
    const out = [];
    for (const [k, p, d] of ops) {
      if (!/^care\//.test(p) || k === 'delete') { out.push([k, p, d]); continue; }
      out.push([k, p, Object.assign({}, d, { _at: at() })]);
      if (ill === false) continue;
      const after = Object.assign({}, k === 'update' ? (await peek(p)) || {} : {}, d);
      Object.keys(d).forEach(f => { if (isDel(d[f])) delete after[f]; });
      const r = ill !== undefined ? ill : Visits.illRecord(after);
      out.push(r ? ['set', 'careIll/' + p.slice(5), r] : ['delete', 'careIll/' + p.slice(5)]);
    }
    return write(db, out);
  };
  const touch = (db, pid, d, ill) => entryOps(db, [['update', 'care/' + pid, d]], ill);   // one entry alone

  await t('pastoral care: the care list – the team, named visitors, the caring group once the person agreed; the Seriously ill list is its own record', async () => {
    for (const db of [pastor, coord]) for (const p of ['care/p102', 'care/p103', 'care/p104']) await can(get(db, p));
    await can(get(vis, 'care/p102')); await cannot(get(vis, 'care/p103'));                       // named: only their people
    await can(get(lead, 'care/p102')); await cannot(get(lead, 'care/p103'));                     // before consent the group's leaders see nothing
    await cannot(get(lead8, 'care/p102')); await can(get(lead8, 'care/p104')); await cannot(get(lead, 'care/p104'));   // another group's leader: not the entry (D3); their own group's
    await cannot(get(sec, 'care/p102')); await cannot(get(sec, 'care/p103')); await cannot(get(sec, 'care/p104'));   // the secretary: no entry at all (D3: the small record instead)
    for (const db of [admin, council, mem, comm, warden, robot]) await cannot(get(db, 'care/p102'));
    await can(list(pastor, 'care', ['open', '==', true])); await can(list(coord, 'care', ['open', '==', true]));
    await can(list(vis, 'care', ['visitors', 'array-contains', 'p92'])); await can(list(lead, 'care', ['forGroup', '==', 'g9']));
    await cannot(list(lead8, 'care', ['forList', '==', true])); await cannot(list(sec, 'care', ['forList', '==', true]));   // D3: careIll instead
    for (const db of [lead8, sec, lead, pastor, coord]) await can(list(db, 'careIll'));
    await cannot(list(lead8, 'care', ['open', '==', true])); await cannot(list(sec, 'care', ['gid', '==', 'g9']));
  });

  await t('pastoral care: notes by privacy – a leader never reads a pastor\'s note; Pastors only is pastors and the writer', async () => {
    await can(get(lead, 'visitNotes/v1')); await can(get(lead, 'visitNotes/v3')); await cannot(get(lead, 'visitNotes/v2')); await cannot(get(lead, 'visitNotes/v4'));
    await cannot(get(lead8, 'visitNotes/v1'));                                                   // another group's leader: never the notes
    await can(get(coord, 'visitNotes/v1')); await cannot(get(coord, 'visitNotes/v3')); await cannot(get(coord, 'visitNotes/v4')); await cannot(get(coord, 'visitNotes/v1_c'));
    await can(get(vis, 'visitNotes/v2'));                                                        // a Team note about their person (by a pastor)
    for (const p of ['visitNotes/v1', 'visitNotes/v4', 'visitNotes/v1_c']) { await can(get(pastor, p)); await can(get(vis, p)); }   // pastors; the writer
    for (const db of [sec, admin, council, comm, mem]) for (const p of ['visitNotes/v1', 'visitNotes/v2', 'visitNotes/v4']) await cannot(get(db, p));
    await can(list(lead, 'visitNotes', ['gid', '==', 'g9'], ['about', '==', ''], ['writerRole', '==', 'other'], ['privacy', 'in', [1, 2]]));
    await cannot(list(lead, 'visitNotes', ['gid', '==', 'g9'], ['about', '==', '']));            // would include a pastor's note
    await can(list(vis, 'visitNotes', ['pid', '==', 'p102'], ['about', '==', ''], ['privacy', '==', 1]));
    await can(list(pastor, 'visitNotes', ['pid', '==', 'p102'], ['about', '==', '']));
  });

  await t('pastoral care: a concern about a minister – only the concern contacts who are not pastors, never any pastor', async () => {
    await can(get(warden, 'visitNotes/v1_m')); await can(get(vis, 'visitNotes/v1_m'));          // a contact; the visitor who wrote it
    for (const db of [pastor, pastorCc, coord, admin, lead, sec]) await cannot(get(db, 'visitNotes/v1_m'));
    await can(get(warden, 'careFlags/v1m')); for (const db of [pastor, pastorCc, coord]) await cannot(get(db, 'careFlags/v1m'));
    await can(list(pastor, 'careFlags', ['kind', 'in', ['ref', 'concern']])); await cannot(list(pastor, 'careFlags', ['kind', '==', 'minister']));
    await can(list(warden, 'careFlags', ['kind', '==', 'minister'])); await cannot(list(warden, 'careFlags', ['kind', '==', 'concern']));
    await cannot(pastorCc.doc('visitNotes/v1_m').delete()); await cannot(pastorCc.doc('careFlags/v1m').update({ doneAt: at(), doneBy: 'p101', open: false }));
    await can(list(warden, 'careFlags', ['kind', '==', 'minister'], ['open', '==', true]));
    await cannot(warden.doc('careFlags/v1m').update({ doneAt: at(), doneBy: 'p100' }));                  // dealt with: no longer open
    await can(warden.doc('careFlags/v1m').update({ doneAt: at(), doneBy: 'p100', open: false }));
    await cannot(pastor.doc('careFlags/v1m').update({ doneAt: at(), doneBy: 'p90', open: false }));
  });

  await t('pastoral care: visits – who may record, never forged, 24 hours to change, voided with a reason, never deleted from a phone', async () => {
    const v = (by, more) => visit('p102', by, more);
    await can(write(vis, [['set', 'visits/w1', v('p92')], ['set', 'visitNotes/w1', note('w1', 'p102', 'p92', 1)]]));
    await cannot(vis.doc('visits/w2').set(v('p92', { createdBy: 'p93', by: ['p92', 'p93'] })));                // someone else's name
    await cannot(vis.doc('visits/w3').set(v('p92', { writerRole: 'pastor' })));                                 // not a pastor
    await cannot(pastor.doc('visits/w4').set(v('p90')));                                                        // a pastor's is 'pastor'
    await can(pastor.doc('visits/w4').set(v('p90', { writerRole: 'pastor' })));
    await cannot(vis.doc('visits/w5').set(v('p92', { gid: '', ill: false })));                                  // gid and ill come from the entry
    await cannot(mem.doc('visits/w6').set(v('p98')));                                                           // a member with no care job
    await can(lead.doc('visits/w7').set(visit('p102', 'p93')));                                                 // a leader of the caring group
    await cannot(lead8.doc('visits/w8').set(visit('p102', 'p94', { gid: 'g8' })));                              // not the caring group
    await can(council.doc('visits/w9').set(visit('p102', 'p97')));                                              // Council: their own visits
    await cannot(get(council, 'visits/v1')); await can(get(council, 'visits/w9'));
    await can(comm.doc('visits/w10').set(visit('p104', 'p99', { gid: 'g8', ill: false, kind: 'communion', hasNote: false })));   // on this month's round
    await cannot(comm.doc('visits/w11').set(visit('p102', 'p99', { kind: 'communion', hasNote: false })));                       // not on the round
    await can(vis.doc('visits/w1').update({ time: '10:30' }));
    await cannot(vis.doc('visits/w1').update({ pid: 'p103' }));
    await seed({ 'visits/old': Object.assign(visit('p102', 'p92'), { createdAt: ago(2) }) });
    await cannot(vis.doc('visits/old').update({ time: '11:00' }));                                              // after 24 hours
    await cannot(vis.doc('visits/w1').delete()); await cannot(coord.doc('visits/w1').delete());                 // never deleted from a phone
    await cannot(vis.doc('visits/old').update({ void: { by: 'p92', why: '', at: at() } }));                     // a void needs a reason
    await cannot(mem.doc('visits/old').update({ void: { by: 'p98', why: 'Wrong person', at: at() } }));
    await can(vis.doc('visits/old').update({ void: { by: 'p92', why: 'Wrong person', at: at() } }));
    await cannot(coord.doc('visits/old').update({ void: del() }));                                            // only a pastor clears it
    await can(pastor.doc('visits/old').update({ void: del() }));
    await can(list(vis, 'visits', ['pid', '==', 'p102'])); await can(list(lead, 'visits', ['gid', '==', 'g9'])); await can(list(sec, 'visits', ['ill', '==', true]));
    await can(list(lead8, 'visits', ['ill', '==', true])); await can(list(mem, 'visits', ['by', 'array-contains', 'p98']));
    await can(get(sec, 'visits/v1')); await cannot(get(sec, 'visits/v5'));
  });

  await t('pastoral care: a note and its Concern are written with their visit, copying who and whose', async () => {
    await can(write(vis, [['set', 'visits/c1', visit('p102', 'p92')], ['set', 'visitNotes/c1', note('c1', 'p102', 'p92', 1)],
      ['set', 'visitNotes/c1_c', note('c1', 'p102', 'p92', 3)], ['set', 'careFlags/c1', { kind: 'concern', at: at(), by: 'p92', open: true }]]));
    await cannot(write(vis, [['set', 'visits/c2', visit('p102', 'p92')], ['set', 'visitNotes/c2_c', note('c2', 'p102', 'p92', 1)]]));   // a Concern is Pastors only
    await cannot(write(vis, [['set', 'visits/c3', visit('p102', 'p92')], ['set', 'visitNotes/c3', note('c3', 'p102', 'p92', 1, { writerRole: 'pastor' })]]));   // forged
    await cannot(write(vis, [['set', 'visits/c4', visit('p102', 'p92')], ['set', 'visitNotes/c4', note('c4', 'p102', 'p92', 1, { gid: '' })]]));
    await can(write(vis, [['set', 'visits/c5', visit('p102', 'p92')], ['set', 'visitNotes/c5_m', note('c5', 'p102', 'p92', 3, { about: 'minister' })],
      ['set', 'careFlags/c5', { kind: 'minister', at: at(), by: 'p92', open: true }]]));
    await cannot(write(vis, [['set', 'visits/c6', visit('p102', 'p92')], ['set', 'visitNotes/c6', note('c6', 'p102', 'p92', 3, { about: 'minister' })]]));   // only as _m
    await cannot(mem.doc('careFlags/c1x').set({ kind: 'concern', at: at(), by: 'p98', open: true }));      // a flag needs its note
    await cannot(write(vis, [['set', 'visits/c7', visit('p102', 'p92')], ['set', 'visitNotes/c7_c', note('c7', 'p102', 'p92', 3)],
      ['set', 'careFlags/c7', { kind: 'concern', at: at(), by: 'p92' }]]));                                // a flag is made open
  });

  await t('pastoral care: "Someone is unwell" – anyone sends, reads nothing back, at most 5 a day', async () => {
    const r = n => ({ name: 'Someone made-up', where: 'Hospital', from: 'p98', at: at(), state: 'new', knows: true });
    await can(mem.doc('careRefs/p98_' + ymd + '_0').set(r()));
    await cannot(get(mem, 'careRefs/p98_' + ymd + '_0'));
    await cannot(mem.doc('careRefs/p98_' + ymd + '_0').set(r()));                                 // the same one again
    await cannot(mem.doc('careRefs/p98_' + ymd + '_5').set(r()));                                 // a sixth
    await cannot(mem.doc('careRefs/p98_20200101_1').set(r()));                                    // another day
    await cannot(mem.doc('careRefs/p93_' + ymd + '_1').set(Object.assign(r(), { from: 'p93' })));   // in someone else's name
    await can(write(mem, [['set', 'careRefs/p98_' + ymd + '_1', r()], ['set', 'careFlags/p98_' + ymd + '_1', { kind: 'ref', at: at(), by: 'p98', open: true }]]));
    for (const db of [pastor, coord, sec]) await can(get(db, 'careRefs/p98_' + ymd + '_0'));
    for (const db of [lead, vis, admin, council]) await cannot(get(db, 'careRefs/p98_' + ymd + '_0'));
    await can(sec.doc('careRefs/p98_' + ymd + '_0').update({ state: 'contacted', handledBy: 'p95', handledAt: today }));
  });

  await t('pastoral care: needs, returns, the round, the counts, Council\'s totals', async () => {
    await can(get(user('mem9@example.com'), 'careNeeds/n1'));                                     // the helper
    await cannot(mem.doc('careNeeds/n1').update({ text: 'Something else' }));
    await can(mem.doc('careNeeds/n1').update({ done: true, doneBy: 'p98' }));
    await cannot(get(sec, 'careNeeds/n1')); await can(get(lead, 'careNeeds/n1')); await cannot(get(lead8, 'careNeeds/n1'));
    await can(vis.doc('careReturns/' + ym + '_p92').set({ visits: 3, calls: 1, me: 'well', at: today }));
    await cannot(mem.doc('careReturns/' + ym + '_p92').set({ visits: 3 })); await cannot(get(lead, 'careReturns/' + ym + '_p92'));
    await cannot(vis.doc('careReturns/2020-01_p92').set({ visits: 3 }));                           // after the 10th of the next month
    await can(get(comm, 'careRounds/' + ym)); await can(comm.doc('careRounds/' + ym).update({ done: { p104: { on: today, by: 'p99' } } }));
    await cannot(comm.doc('careRounds/' + ym).update({ rows: {} })); await cannot(get(mem, 'careRounds/' + ym));
    await can(get(council, 'careStats/2026-11')); await cannot(get(council, 'careMonth/2026-11')); await cannot(get(council, 'careTally/' + ym));
    await cannot(get(sec, 'careStats/2026-11')); await cannot(council.doc('careStats/2026-11').update({ visits: 99 }));
    await can(vis.doc('visits/t1').set(visit('p102', 'p92', { hh: 'hp102' })));                                            // write 1, then the counts (write 3)
    await can(vis.doc('careTally/' + ym).update({ v: 't1', 'n.visit': inc(1), 'by.p92': inc(1) }));
    await cannot(vis.doc('careTally/' + ym).update({ v: 't1', 'n.visit': inc(1), 'by.p92': inc(1) }));                    // the same visit twice
    await cannot(vis.doc('careTally/' + ym).update({ v: 'v2', 'n.visit': inc(1), 'by.p90': inc(1) }));                    // someone else's visit
    await cannot(vis.doc('careTally/' + ym).update({ v: 'v3', 'n.visit': inc(2), 'by.p92': inc(2) }));                    // one at a time
    await can(vis.doc('careTally/last').update({ v: 't1', 'h.hp102': today }));
    // Count again (Store.careRecount): the team reads a month's visits, or a household's, and may write any count; nobody else
    await can(list(coord, 'visits', ['ym', '==', ym])); await can(list(pastor, 'visits', ['hh', 'in', ['hp102', 'p102']]));
    for (const db of [vis, lead, sec, council]) await cannot(list(db, 'visits', ['hh', 'in', ['hp102', 'p102']]));
    await can(coord.doc('careTally/' + ym).set({ v: 't1', n: { visit: 2 }, by: { p92: 2 } })); await can(coord.doc('careTally/last').update({ v: 't1', 'h.hp102': '2026-01-02' }));
    await can(pastor.doc('careTally/last').update({ v: 't1', 'h.hp102': del() }));
    for (const db of [vis, lead, council]) await cannot(db.doc('careTally/' + ym).set({ v: 'v3', n: {}, by: {} }));
    // The Council report's three boxes and the fuel fund figure (Store.careCouncilSave), kept as a record of their own
    await can(coord.doc('careStats/council-2026-2').set({ from: '2026-07', to: '2026-12', well: 'Made-up' }, { merge: true }));
    await can(pastor.doc('careStats/council-2026-2').set({ fuel: 1500 }, { merge: true })); await can(pastor.doc('careStats/council-2026-2').set({ fuel: del() }, { merge: true }));
    await cannot(coord.doc('careStats/council-2026-2').set({ fuel: 'Ida Ill' }, { merge: true })); await cannot(coord.doc('careStats/council-2026-2').set({ ask: 'x'.repeat(601) }, { merge: true }));
    for (const db of [vis, lead, sec, council]) await cannot(db.doc('careStats/council-2026-2').set({ well: 'Changed' }, { merge: true }));
    await can(get(council, 'careStats/council-2026-2')); await cannot(get(vis, 'careStats/council-2026-2'));
    // Every Care Group leader's list: read by anyone signed in, as before (a pastor's phone compares it for Church health)
    await can(get(pastor, 'settings/careLeads'));
  });

  await t('pastoral care: the robot reads the timetables, the flags and its own notes – nothing else; one address at a time', async () => {
    await can(list(robot, 'careDue')); await can(list(robot, 'careFlags')); await can(get(robot, 'careSent/' + ym)); await can(robot.doc('careSent/' + ym).set({ sent: ['x'] }));
    for (const c of ['care/p102', 'visits/v1', 'visitNotes/v1', 'careNeeds/n1', 'careReturns/' + ym + '_p92', 'careRounds/' + ym, 'careTeam/p92', 'careStats/2026-11'])
      await cannot(get(robot, c));
    await cannot(robot.doc('remindTo/p92').update({ forTurn: 'care_p103', forAt: at() }));        // not named in that timetable
    await can(robot.doc('remindTo/p92').update({ forTurn: 'care_p102', forAt: at() }));
    await can(get(robot, 'remindTo/p92'));
    await seed({ 'settings/church': Object.assign({}, church, { careRemindOn: false }) });
    await cannot(get(robot, 'remindTo/p92'));                                                      // switched off
    await seed({ 'settings/church': church });
  });

  await t('pastoral care: Messages – a reminder carries no words, goes to one person, and nobody takes a pc_ id', async () => {
    const m = (to, more) => Object.assign({ kind: 'visits', care: 'late', fromId: 'p92', to: [to], title: '', body: '', fromName: keep(''), audience: '', deliveredBy: [], readBy: [] }, more);
    await can(vis.doc('messages/pc_late_' + ymd + '_p92').set(m('p92')));
    await cannot(vis.doc('messages/pc_late_' + ymd + '_p92x').set(m('p92')));
    await cannot(vis.doc('messages/pc_visit_' + ymd + '_p92').set(m('p92', { care: 'visit', body: 'Ida is very ill' })));   // words
    await cannot(vis.doc('messages/pc_late_' + ymd + '_p93').set(m('p93')));                      // to someone else
    // The shared "no words" check (firestore.rules bare, one-shape-notes-1): each of its eight parts refuses on its own, then the note goes
    for (const o of [{ title: 'Ida' }, { body: 'Ida is very ill' }, { fromName: keep('Val') }, { audience: 'Carers' }, { deliveredBy: ['p92'] },
      { readBy: ['p92'] }, { createdAt: '2026-12-10a' }, { updatedAt: '2026-12-10T06:00 Sunday' }]) await cannot(vis.doc('messages/pc_soon_' + ymd + '_p92').set(m('p92', Object.assign({ care: 'soon' }, o))));
    await can(vis.doc('messages/pc_soon_' + ymd + '_p92').set(m('p92', { care: 'soon', createdAt: '2026-12-10T06:00:00+02:00', updatedAt: '2026-12-10T06:00:00.000Z' })));
    await can(vis.doc('messages/pc_help_n1').set(m('p98', { care: 'help', on: 'n1' })));          // asked to help: the need's helper
    await cannot(vis.doc('messages/pc_help_n1x').set(m('p93', { care: 'help', on: 'n1' })));
    await can(pastor.doc('messages/pc_done_v1').set(m('p92', { care: 'done', on: 'v1', fromId: 'p90' })));
    await cannot(vis.doc('messages/pc_done_v4').set(m('p92', { care: 'done', on: 'v4' })));
    await can(admin.doc('messages/pc_clist_out_1765400000000_p101').set(m('p101', { care: 'clist', fromId: 'p96' })));
    await cannot(pastor.doc('messages/pc_clist_in_1765400000000_p100').set(m('p100', { care: 'clist', fromId: 'p90' })));
    for (const r of ['remindoff', 'tomorrow']) await cannot(mem.doc('messages/pc_' + r + '_1').set({ kind: 'roster', roster: r, fromId: 'p98', fromName: '', to: ['p98'], body: '', deliveredBy: [], readBy: [] }));   // the roster kinds main added open no pc_ id
    await cannot(mem.doc('messages/pc_x_1').set({ kind: 'direct', fromId: 'p98', fromName: 'Matt', to: ['p90'], body: 'Hello', deliveredBy: [], readBy: [] }));   // an ordinary message under a kept id
  });

  await t('pastoral care: Settings – the concern contacts only by Administrators with the check date; the coordinator chooses visitors', async () => {
    await cannot(pastor.doc('settings/church').update({ careConcernIds: ['p100'] }));
    await cannot(admin.doc('settings/church').update({ careConcernIds: ['p100'] }));                               // without careConcernOk
    await cannot(admin.doc('settings/church').update({ careConcernIds: ['p100'], careConcernOk: { on: Number(ymd), by: 'p90' } }));   // someone else
    await can(admin.doc('settings/church').update({ careConcernIds: ['p100', 'p101'], careConcernOk: { on: Number(ymd), by: 'p96' } }));
    await can(admin.doc('settings/church').update({ careConcernOk: { on: Number(ymd), by: 'p96' } }));                    // "This list is right"
    await cannot(admin.doc('settings/church').update({ careConcernOk: { on: 20200101, by: 'p96' } }));                    // not another day
    await cannot(admin.doc('settings/church').update({ visitsKeep: 61 })); await can(admin.doc('settings/church').update({ visitsKeep: 60 }));
    await can(coord.doc('settings/church').update({ carers: { visits: ['p92', 'p98'] } }));
    await cannot(coord.doc('settings/church').update({ careCoordIds: ['p91', 'p98'] }));
    await can(pastor.doc('settings/church').update({ careCoordIds: ['p91', 'p98'] }));                             // the Rector
    await cannot(lead.doc('settings/careLeads').set({ ids: ['p93'] })); await can(pastor.doc('settings/careLeads').set({ ids: ['p93', 'p94'] }));
    await seed({ 'settings/church': church });
  });

  await t('pastoral care: a visitor touches their person\'s entry; only the team manages it; closing deletes the timetable', async () => {
    const was = await peek('care/p102');
    await can(entryOps(vis, [['update', 'care/p102', { last: today, lastKind: 'visit', lastBy: 'p92', due: '2027-01-12' }], ['set', 'careDue/p102', due(['p92', 'p91', 'p90'], '2027-01-12')]]));
    if ((await peek('careIll/p102') || {}).last !== today) throw new Error('write 2 did not move the small record\'s last visit');
    await cannot(touch(vis, 'p102', { last: today, due: '2027-01-19' }));                                          // the timetable must say the same
    await cannot(entryOps(vis, [['update', 'care/p102', { level: 1, forList: true }], ['set', 'careDue/p102', due(['p92'], '2027-01-12')]]));   // not the care level
    await cannot(touch(vis, 'p102', { forList: false }));                                                           // worked out, not chosen
    await cannot(touch(lead8, 'p102', { last: today }));
    await cannot(touch(coord, 'p102', { hold: true })); await can(touch(pastor, 'p102', { hold: true, holdBy: 'p90' }));
    await can(touch(pastor, 'p102', { hold: false, holdBy: '' }));
    const closed = { open: false, level: 0, levelEnd: was.level, visitors: [], forGroup: '', forList: false, closedWhy: 'recovered', closedAt: at(), closedBy: 'p91' };
    await cannot(touch(coord, 'p102', closed));                                                                     // its reminders must go too
    await cannot(entryOps(coord, [['update', 'care/p102', closed], ['delete', 'careDue/p102']], false));            // … and its small record (D3)
    await can(entryOps(coord, [['update', 'care/p102', closed], ['delete', 'careDue/p102']]));
    if (await peek('careIll/p102')) throw new Error('closing left the small record behind');
    await cannot(get(vis, 'care/p102')); await cannot(get(lead, 'care/p102')); await cannot(get(sec, 'care/p102'));   // a closed entry: the team only
    await cannot(get(vis, 'visitNotes/v2')); await can(get(vis, 'visitNotes/v1'));                                  // their own notes stay theirs
    await cannot(coord.doc('care/p102').delete());                                                                  // not before its date
  });

  await t('pastoral care: deleted only after its date and never while held', async () => {
    await seed({ 'care/p105': entry({ open: false, level: 0, visitors: [], forGroup: '', forList: false, consent: 'person', closedWhy: 'moved', closedAt: ago(61 * 30) }),
      'care/p106': entry({ open: false, level: 0, visitors: [], forGroup: '', forList: false, consent: 'person', closedWhy: 'moved', closedAt: ago(61 * 30), hold: true }),
      'care/p107': entry({ open: false, level: 0, visitors: [], forGroup: '', forList: false, consent: 'no', closedWhy: 'declined', closedAt: ago(31) }),
      'visits/old2': Object.assign(visit('p108', 'p92', { gid: '', ill: false }), { createdAt: ago(61 * 30) }), 'visitNotes/old2': note('old2', 'p108', 'p92', 1, { gid: '', createdAt: ago(61 * 30) }) });
    await can(coord.doc('care/p105').delete()); await cannot(coord.doc('care/p106').delete()); await can(coord.doc('care/p107').delete());
    await cannot(vis.doc('care/p106').delete()); await cannot(coord.doc('visitNotes/old2').delete());               // a note goes with its visit
    await can(write(coord, [['delete', 'visits/old2'], ['delete', 'visitNotes/old2']]));
  });

  // ---------- The fixes after the Architect's read of 11 Dec 2026 (claude/visits-data-final-read-fable.md) ----------
  const closedE = more => entry(Object.assign({ open: false, level: 0, visitors: [], consent: 'person', closedWhy: 'recovered', closedAt: ago(40) }, more));
  await seed({ 'careGroups/g7': { name: 'Valley', leaderIds: ['p93'], memberIds: ['p93', 'p109', 'p110'] },
    'people/p109': P('Cas', 'Closed'), 'people/p110': P('Pat', 'Pending'), 'people/p91': P('Tim', 'Coord'), 'people/p93': P('Lee', 'Leader'), 'people/p99': P('Cal', 'Communion'),
    'care/p109': closedE({ gid: 'g7' }), 'care/p110': entry({ gid: 'g7', consent: 'none', visitors: [] }), 'careDue/p110': due(['p91']) });

  await t('pastoral care: a visit to someone whose entry is closed, or still waiting for consent, is not refused', async () => {
    const v = (by, gid, more) => visit('p109', by, Object.assign({ gid, ill: false }, more));
    await can(lead.doc('visits/f3a').set(v('p93', 'g7')));                                          // their own group's member, entry closed
    await can(lead.doc('visits/f3b').set(v('p93', '')));                                            // … or with no group
    await cannot(lead8.doc('visits/f3c').set(v('p94', '')));                                        // not the caring group's leader
    await can(council.doc('visits/f3d').set(v('p97', 'g7'))); await can(admin.doc('visits/f3e').set(v('p96', 'g7')));   // the group the app sends
    await cannot(council.doc('visits/f3f').set(v('p97', 'g7', { ill: true })));                     // a closed entry is not on the Seriously ill list
    const p = (by, gid, more) => visit('p110', by, Object.assign({ gid, ill: false }, more));
    await can(lead.doc('visits/f3g').set(p('p93', '')));                                            // before consent: the caring group's leader, no group
    await cannot(lead.doc('visits/f3h').set(p('p93', 'g7')));                                       // an open entry stays strict: its forGroup is still empty
    await cannot(lead8.doc('visits/f3i').set(p('p94', '')));
    await cannot(lead.doc('visits/f3j').set(p('p93', '', { ill: true })));
    await can(get(lead, 'visits/f3g')); await cannot(get(lead8, 'visits/f3g'));
  });

  await t('pastoral care: a deletion request leaves what a pastor keeps for safeguarding', async () => {
    await seed({ 'care/p111': entry({ visitors: [] }), 'care/p115': closedE({ hold: true }), 'visits/h1': visit('p115', 'p92', { gid: '', ill: false }),
      'visitNotes/h1': note('h1', 'p115', 'p92', 1, { gid: '', hold: true }), 'visitNotes/h2': note('h2', 'p115', 'p92', 1, { gid: '' }) });
    await cannot(get(admin, 'care/p111')); await cannot(admin.doc('care/p111').delete());            // never leaving the small record behind (D3) …
    await can(write(admin, [['delete', 'care/p111'], ['delete', 'careIll/p111']]));                    // … both in one write, without being able to read it
    await cannot(admin.doc('care/p115').delete()); await cannot(admin.doc('visits/h1').delete()); await cannot(coord.doc('visits/h1').delete());
    await cannot(admin.doc('visitNotes/h1').delete()); await can(admin.doc('visitNotes/h2').delete());
  });

  await t('pastoral care: nobody brings a deletion date forward', async () => {
    await seed({ 'care/p112': closedE({ closedWhy: 'moved' }), 'care/p113': entry({ visitors: [] }), 'careDue/p113': due(['p91']), 'care/p116': closedE({ gid: 'g9' }) });
    await cannot(touch(coord, 'p112', { closedWhy: 'declined' }));                                // 30 days instead of 60 months
    await can(touch(coord, 'p112', { closedWhy: 'died' }));
    await cannot(touch(coord, 'p112', { closedAt: at() }));                                        // a closed entry keeps its date
    const closing = { open: false, level: 0, visitors: [], forGroup: '', forList: false, closedWhy: 'recovered', closedBy: 'p91' };
    await cannot(entryOps(coord, [['update', 'care/p113', Object.assign({ closedAt: ago(100) }, closing)], ['delete', 'careDue/p113']]));   // an old date
    await cannot(entryOps(coord, [['update', 'care/p113', closing], ['delete', 'careDue/p113']]));                                       // no date at all
    await can(entryOps(coord, [['update', 'care/p116', { open: true, level: 3, forGroup: 'g9', forList: false, due: '2027-01-05' }], ['set', 'careDue/p116', due(['p91'])]]));   // reopened
    await cannot(entryOps(coord, [['update', 'care/p116', closing], ['delete', 'careDue/p116']]));                                       // closed again: from now, not the first time
    await can(entryOps(coord, [['update', 'care/p116', Object.assign({ closedAt: at() }, closing)], ['delete', 'careDue/p116']]));
  });

  await t('pastoral care: "declined" only when the consent recorded is "no" (deleted 30 days on)', async () => {
    const open = (consent, more) => entry(Object.assign({ visitors: [], consent }, more));
    await seed({ 'care/p117': open('none'), 'careDue/p117': due(['p91']), 'care/p118': open('person'), 'careDue/p118': due(['p91']), 'care/p119': open('kin'), 'careDue/p119': due(['p91']),
      'care/p120': open('person'), 'careDue/p120': due(['p91']), 'care/p121': open('person'), 'careDue/p121': due(['p91']),
      'care/p122': closedE({ consent: 'no', closedWhy: 'moved' }), 'care/p123': closedE({ consent: 'no', closedWhy: 'declined' }) });
    const closing = (why, more) => Object.assign({ open: false, level: 0, visitors: [], forGroup: '', forList: false, closedWhy: why, closedAt: at(), closedBy: 'p91' }, more);
    const shut = (db, pid, why, more) => entryOps(db, [['update', 'care/' + pid, closing(why, more)], ['delete', 'careDue/' + pid]]);
    for (const pid of ['p117', 'p118', 'p119']) { await cannot(shut(coord, pid, 'declined')); await cannot(shut(pastor, pid, 'declined')); }   // consent none, person, kin
    await can(shut(coord, 'p117', 'declined', { consent: 'no', consentOn: today, consentBy: 'p91' }));          // recorded as "no" in the same write
    await can(shut(pastor, 'p118', 'declined', { consent: 'no', consentOn: today, consentBy: 'p90' }));
    await can(shut(coord, 'p120', 'other')); await can(shut(pastor, 'p121', 'moved'));                          // any other reason: as before
    await cannot(touch(coord, 'p122', { closedWhy: 'declined' }));                                              // a closed entry is never relabelled "declined"
    await cannot(touch(coord, 'p123', { closedWhy: 'other' }));                                                 // nor out of it
    await cannot(touch(coord, 'p123', { consent: 'person' }));                                                  // a declined entry keeps its "no"
  });

  await t('pastoral care: a declined entry reopened and closed again, or created already closed, still needs "no" (and the time now)', async () => {
    await seed({ 'care/p124': closedE({ consent: 'no', closedWhy: 'declined', closedAt: ago(10) }), 'care/p125': closedE({ consent: 'no', closedWhy: 'declined', closedAt: ago(10) }),
      'care/p126': null, 'care/p127': null });
    const back = (pid, more) => entryOps(coord, [['update', 'care/' + pid, Object.assign({ open: true, level: 3, forGroup: '', forList: false, due: '2027-01-05' }, more)], ['set', 'careDue/' + pid, due(['p91'])]]);
    const closing = (more) => Object.assign({ open: false, level: 0, visitors: [], forGroup: '', forList: false, closedWhy: 'declined', closedBy: 'p91' }, more);
    const shut = (pid, more) => entryOps(coord, [['update', 'care/' + pid, closing(more)], ['delete', 'careDue/' + pid]]);
    await can(back('p124'));                                                                                     // someone comes back into care
    await cannot(shut('p124', { closedAt: ago(10) }));                                                           // closed again: not the old date
    await cannot(shut('p124', { closedAt: at(), consent: 'person' }));                                           // nor without "no"
    await can(shut('p124', { closedAt: at() }));                                                                 // "no", and the 30 days start again
    await can(back('p125', { consent: 'person', forGroup: 'g9' }));                                              // reopened, and the consent is now "person"
    await cannot(shut('p125', { closedAt: at() }));                                                              // so "declined" is refused
    const made = (more) => Object.assign({ open: false, level: 0, why: 'ill', where: 'home', gid: '', visitors: [], forGroup: '', forList: false, closedWhy: 'declined',
      closedAt: at(), closedBy: 'p91', log: ['2026-12-11 p91 added'] }, more);
    await cannot(entryOps(coord, [['set', 'care/p126', made({ consent: 'person' })]]));                         // created already closed as declined, without "no"
    await cannot(entryOps(coord, [['set', 'care/p127', made({ consent: 'no', closedAt: ago(10) })]]));          // … or with an old date
    await can(entryOps(coord, [['set', 'care/p127', made({ consent: 'no', consentOn: today, consentBy: 'p91' })]]));
  });

  await t('pastoral care: no pastor changes the concern contacts, an Administrator who is also a pastor included', async () => {
    await cannot(adminPastor.doc('settings/church').update({ careConcernIds: ['p100'], careConcernOk: { on: Number(ymd), by: 'p114' } }));
    await cannot(adminPastor.doc('settings/church').update({ careConcernOk: { on: Number(ymd), by: 'p114' } }));
    await can(admin.doc('settings/church').update({ careConcernIds: ['p100'], careConcernOk: { on: Number(ymd), by: 'p96' } }));
    await seed({ 'settings/church': church });
  });

  await t('pastoral care: any pastor names visitors; Council\'s totals are numbers only', async () => {
    await can(pastorCc.doc('settings/church').update({ carers: { visits: ['p92', 'p101'] } }));    // a pastor who is not the Rector
    await cannot(pastorCc.doc('settings/church').update({ communionIds: ['p101'] }));
    await cannot(lead.doc('settings/church').update({ carers: { visits: ['p92', 'p93'] } }));
    await cannot(coord.doc('settings/careLeads').update({ carers: { visits: ['p92'] } }));          // the pastoral line is for the church's settings only
    await seed({ 'settings/church': church });
    await cannot(pastor.doc('careStats/2026-12').set({ ym: '2026-12', visits: 'Ida Ill' }));           // a name in a count
    await cannot(pastor.doc('careStats/2026-12').set({ ym: '2026-12', people: { 1: 1, 2: 1, 3: 1, 4: 1, 5: 1 } }));
    await can(pastor.doc('careStats/2026-12').set({ ym: '2026-12', visits: 3, kinds: { visit: 3 }, people: { 1: 1 }, onTime: 100, well: 'Made-up' }));
  });

  await t('pastoral care: notes – 24 hours to change, never deleted by their writer, a held one kept; a named visitor reads Team notes only', async () => {
    await seed({ 'care/p117': entry({ visitors: ['p92'] }), 'careDue/p117': due(['p92']), 'visits/n24': Object.assign(visit('p117', 'p92'), { createdAt: ago(2) }),
      'visitNotes/n24': note('n24', 'p117', 'p92', 1, { createdAt: ago(2) }), 'visits/n0': visit('p117', 'p92'), 'visitNotes/n0': note('n0', 'p117', 'p92', 1),
      'visitNotes/o1': note('ox', 'p117', 'p90', 1, { writerRole: 'pastor' }), 'visitNotes/o2': note('ox', 'p117', 'p93', 2), 'visitNotes/o3': note('ox', 'p117', 'p90', 3, { writerRole: 'pastor' }),
      'visitNotes/k1': note('gone1', 'p117', 'p92', 1, { hold: true }), 'visitNotes/k2': note('gone2', 'p117', 'p92', 1) });
    await can(vis.doc('visitNotes/n0').update({ text: 'Changed the same day' })); await cannot(vis.doc('visitNotes/n24').update({ text: 'Changed too late' }));
    await cannot(vis.doc('visitNotes/n0').delete());                                                  // never by its writer
    await cannot(coord.doc('visitNotes/k1').delete()); await can(coord.doc('visitNotes/k2').delete());   // held: refused to the team (its visit is gone)
    await can(get(vis, 'visitNotes/o1')); await cannot(get(vis, 'visitNotes/o2')); await cannot(get(vis, 'visitNotes/o3'));   // named, not the writer
    await cannot(list(pastor, 'visitNotes', ['pid', '==', 'p117']));                                  // a pastor's list must say about == ''
  });

  await t('pastoral care: a named visitor can list the open needs of their own person, not another\'s (Store.careNeedsFor, before the timetable)', async () => {
    await seed({ 'care/p130': entry(), 'careDue/p130': due(['p92', 'p91']), 'care/p131': entry({ visitors: [] }), 'careDue/p131': due(['p91']),
      'careNeeds/n30': { pid: 'p130', gid: 'g9', kind: 'meal', who: 'p98', by: '2027-01-10', text: 'Soup', done: false, createdBy: 'p91', createdAt: at() },
      'careNeeds/n31': { pid: 'p131', gid: 'g9', kind: 'lift', who: 'p98', by: '2027-01-10', text: '', done: false, createdBy: 'p91', createdAt: at() } });
    await can(list(vis, 'careNeeds', ['pid', '==', 'p130'], ['done', '==', false]));      // named on p130's entry: as the app asks
    await cannot(list(vis, 'careNeeds', ['pid', '==', 'p131'], ['done', '==', false]));   // not named on p131's
    await cannot(list(vis, 'careNeeds', ['done', '==', false]));                          // never everyone's
    await cannot(list(lead8, 'careNeeds', ['pid', '==', 'p130'], ['done', '==', false])); // another group's leader, not named
  });

  await t('pastoral care: every list the app asks for, as it asks for it', async () => {
    await seed({ 'careNeeds/n7': { pid: 'p117', gid: 'g9', kind: 'meal', who: 'p98', by: '2027-01-01', text: 'Soup', done: false, createdBy: 'p90', createdAt: at() },
      'careNeeds/n8': { pid: 'p117', gid: 'g9', kind: 'lift', who: 'p98', by: '2027-01-01', text: '', done: false, createdBy: 'p90', createdAt: at() },
      'visitPlaces/pl1': { name: 'Made-up Hospital', kind: 'hospital', area: 'North' } });
    for (const db of [pastor, coord]) { await can(list(db, 'careNeeds', ['done', '==', false])); await can(list(db, 'careTeam')); await can(list(db, 'careRefs', ['state', 'in', ['new', 'contacted']])); }
    await can(list(sec, 'careRefs', ['state', 'in', ['new', 'contacted']])); await cannot(list(lead, 'careTeam'));
    await can(list(lead, 'careNeeds', ['gid', '==', 'g9']));
    await can(list(pastor, 'careFlags', ['kind', 'in', ['ref', 'concern']], ['open', '==', true])); await can(list(coord, 'careFlags', ['kind', '==', 'ref'], ['open', '==', true]));
    await cannot(list(coord, 'careFlags', ['kind', 'in', ['ref', 'concern']], ['open', '==', true]));
    for (const db of [pastor, coord, vis, lead, comm]) await can(list(db, 'visitPlaces'));
    // a person's own notes: two lists, each saying which kind of note (found on the real rules, 11 Dec 2026: one list without about is refused)
    for (const [db, me] of [[vis, 'p92'], [lead, 'p93']]) for (const about of ['', 'minister']) await can(list(db, 'visitNotes', ['createdBy', '==', me], ['pid', '==', 'p117'], ['about', '==', about]));
    await cannot(list(vis, 'visitNotes', ['createdBy', '==', 'p92'], ['pid', '==', 'p117']));
    await can(list(pastor, 'visits', ['pid', '==', 'p117'], ['ym', 'in', [ym]])); await can(list(vis, 'visits', ['pid', '==', 'p117'], ['ym', 'in', [ym]]));
    await can(list(lead, 'visits', ['gid', '==', 'g9'], ['pid', '==', 'p117'], ['ym', 'in', [ym]]));
    for (const db of [sec, lead8]) await can(list(db, 'visits', ['ill', '==', true], ['pid', '==', 'p117'], ['ym', 'in', [ym]]));
    await cannot(list(lead8, 'visits', ['pid', '==', 'p117'], ['ym', 'in', [ym]]));
    // the daily clean-up's lists (Store.careSweep): the team, and a concern contact for concerns about a minister
    for (const db of [pastor, coord]) {
      await can(list(db, 'care', ['closedAt', '<', ago(1800)])); await can(list(db, 'care', ['closedWhy', '==', 'declined']));
      await can(list(db, 'visits', ['ym', '<=', '2021-12'])); await can(list(db, 'careRefs', ['at', '<', ago(1800)]));
      for (const c of ['visits', 'careNeeds', 'careRefs']) await can(list(db, c, ['pid', '==', 'p117']));
      for (const c of ['careReturns', 'careMonth', 'careRounds']) await can(list(db, c, ['__name__', '<', '2025-12']));
    }
    await cannot(list(lead, 'care', ['closedWhy', '==', 'declined'])); await cannot(list(vis, 'careReturns', ['__name__', '<', '2025-12']));
    await can(list(warden, 'careFlags', ['kind', '==', 'minister'], ['open', '==', false]));
    await cannot(get(vis, 'careDue/p117')); await can(get(vis, 'careTeam/p92')); await cannot(get(lead, 'careTeam/p92'));
  });

  await t('pastoral care: the small limits – settings, a visit\'s day and boxes, a notice\'s record, asking for help, deleting a need', async () => {
    await seed({ 'care/p117': entry({ visitors: ['p92'] }), 'careDue/p117': due(['p92']),
      'careNeeds/n7': { pid: 'p117', gid: 'g9', kind: 'meal', who: 'p98', by: '2027-01-01', text: 'Soup', done: false, createdBy: 'p90', createdAt: at() },
      'careNeeds/n8': { pid: 'p117', gid: 'g9', kind: 'lift', who: 'p98', by: '2027-01-01', text: '', done: false, createdBy: 'p90', createdAt: at() } });
    await can(vis.doc('visits/w1').update({ day: Visits.add(today, -10), ym: Visits.add(today, -10).slice(0, 7) }));
    await cannot(vis.doc('visits/w1').update({ day: Visits.add(today, -70), ym: Visits.add(today, -70).slice(0, 7) }));   // not moved more than 60 days back
    await cannot(vis.doc('visits/f16a').set(visit('p117', 'p92', { time: 'x'.repeat(41) })));
    await cannot(vis.doc('visits/f16b').set(visit('p117', 'p92', { place: 'x'.repeat(41) })));
    await can(vis.doc('visits/f16c').set(visit('p117', 'p92', { time: '10:30', place: 'Ward 3', two: 'Made-up Helper' })));
    const m = (to, more) => Object.assign({ kind: 'visits', care: 'visit', fromId: 'p92', to: [to], title: '', body: '', fromName: keep(''), audience: '', deliveredBy: [], readBy: [] }, more);
    await cannot(vis.doc('messages/pc_visit_' + ymd + '_p92').set(m('p92', { on: 'x'.repeat(61) })));
    await can(vis.doc('messages/pc_help_n7').set(m('p98', { care: 'help', on: 'n7' })));                      // a named visitor asks for help
    await cannot(lead8.doc('messages/pc_help_n8').set(m('p98', { care: 'help', on: 'n8', fromId: 'p94' })));  // not the caring group's leader
    await can(lead.doc('messages/pc_help_n8').set(m('p98', { care: 'help', on: 'n8', fromId: 'p93' })));      // the caring group's leader
    await cannot(coord.doc('careNeeds/n7').delete());                                                       // the entry is open
    await seed({ 'careNeeds/n9': { pid: 'p112', gid: '', kind: 'meal', who: '', by: '', text: '', done: true, createdBy: 'p91', createdAt: at() },
      'careNeeds/n10': { pid: 'p199', gid: '', kind: 'meal', who: '', by: '', text: '', done: true, createdBy: 'p91', createdAt: at() } });
    await can(coord.doc('careNeeds/n9').delete()); await can(coord.doc('careNeeds/n10').delete());           // closed, or no entry at all
    await cannot(vis.doc('careDue/u_p91').set({ items: [], to: ['p91'], ini: '', due: '' })); await cannot(coord.doc('careDue/u_p92').set({ items: [], to: ['p92'], ini: '', due: '' }));
    await cannot(pastor.doc('careTally/' + ym).delete());                                                    // counts are never deleted
  });

  await t('pastoral care (0.150.1): reopening as Store.careSave does it; a visitor counts their own month; saved places removed', async () => {
    await seed({ 'care/p128': closedE({ levelEnd: 2, first: '2026-10-01', onTime: true, closedBy: 'p91' }), 'care/p129': closedE({ levelEnd: 3, closedBy: 'p91' }),
      'visitPlaces/pl2': { name: 'Made-up Clinic', kind: 'hospital' }, 'visitPlaces/pl3': { name: 'Made-up Home', kind: 'carehome' } });
    // Visits.reopen: a new time on the list – the care level it ended at, the first contact measured again, the closing taken off
    const back = (db, pid, level) => entryOps(db, [['update', 'care/' + pid, { open: true, level, since: today, levelOn: today, dueSet: false, forGroup: 'g9', forList: level <= 2, due: '2027-01-05',
      first: del(), onTime: del(), closedAt: del(), closedWhy: del(), closedBy: del() }], ['set', 'careDue/' + pid, due(['p91'])]]);
    await cannot(back(vis, 'p128', 2)); await cannot(back(lead, 'p128', 2)); await cannot(back(admin, 'p128', 2));   // only the team
    await can(back(coord, 'p128', 2)); await can(back(pastor, 'p129', 3));
    const re = await peek('care/p128');
    if (!re || re.open !== true || re.closedWhy !== undefined || re.closedAt !== undefined || re.first !== undefined) throw new Error('the reopened entry still carries its closing');
    // The monthly return's counts (Store.careMyCounts): one's own visits for one month, nothing wider
    await can(list(vis, 'visits', ['createdBy', '==', 'p92'], ['ym', '==', ym]));
    await cannot(list(vis, 'visits', ['createdBy', '==', 'p90'], ['ym', '==', ym])); await cannot(list(vis, 'visits', ['ym', '==', ym]));
    // Settings → Pastoral care: an Administrator (who opens it) adds and removes a saved place, as the team may; nobody else
    for (const db of [vis, lead, sec, mem, council]) await cannot(db.doc('visitPlaces/pl2').delete());
    await cannot(admin.doc('visitPlaces/pl4').set({ name: 'Made-up Hospice', kind: 'carehome', note: 'no other boxes' }));
    await can(admin.doc('visitPlaces/pl4').set({ name: 'Made-up Hospice', kind: 'carehome' })); await can(admin.doc('visitPlaces/pl2').delete());
    await can(coord.doc('visitPlaces/pl3').delete()); await can(admin.doc('visitPlaces/pl3').set({ name: 'Made-up Home', kind: 'carehome' }));   // and Undo puts it back
  });

  // ---------- D3: the Seriously ill list's own small record (docs/architecture/handover/d3-ill-list-design.md section 8) ----------
  const rostr = user('rost9@example.com'), att = user('att9@example.com');
  await seed({ 'roles/rost9@example.com': { role: 'rosters', personId: 'p133' }, 'roles/att9@example.com': { role: 'member', personId: 'p134' },
    'people/p133': P('Ros', 'Roster', { category: 'Staff', appRole: 'rosters' }), 'people/p134': P('Ann', 'Attendee', { category: 'Attendee' }),
    'care/p132': entry({ where: 'hospital', place: 'pl1', last: '2026-12-10', card: { name: 'Ida Ill', ini: 'II' }, ward: 'Ward 3', kin: 'A made-up son' }), 'careDue/p132': due(['p92', 'p91']),
    'care/p135': null, 'care/p136': entry({ consent: 'none', visitors: ['p92'] }), 'careDue/p136': due(['p92']),
    'visits/d1': visit('p132', 'p92'), 'visitNotes/d1': note('d1', 'p132', 'p92', 1) });
  const rec = Visits.illRecord(await peek('care/p132'));

  await t('pastoral care (D3): the secretary and every Care Group leader read the small record and the visits, never the entry', async () => {
    if (JSON.stringify(await peek('careIll/p132')) !== JSON.stringify(rec) || Object.keys(rec).length !== 6) throw new Error('the seeded small record is not Visits.illRecord of its entry');
    for (const db of [sec, lead8]) {
      await can(list(db, 'careIll')); await can(db.doc('careIll/p132').get());
      await cannot(get(db, 'care/p132')); await cannot(list(db, 'care', ['forList', '==', true]));
      await can(get(db, 'visits/d1')); await can(list(db, 'visits', ['ill', '==', true], ['pid', '==', 'p132'], ['ym', 'in', [ym]])); await cannot(get(db, 'visitNotes/d1'));
    }
    await can(get(lead, 'care/p132')); await can(list(lead, 'visits', ['gid', '==', 'g9'], ['pid', '==', 'p132'], ['ym', 'in', [ym]])); await can(list(lead, 'careIll'));   // the caring group's leader keeps it all
    await can(get(vis, 'care/p132')); await cannot(vis.doc('careIll/p132').get()); await cannot(list(vis, 'careIll'));   // a named visitor who leads no group: their person, not the list
    for (const db of [mem, att, comm, council, admin, rostr, warden, robot]) { await cannot(db.doc('careIll/p132').get()); await cannot(list(db, 'careIll')); }
    if (x.nobody) { await cannot(x.nobody.doc('careIll/p132').get()); await cannot(x.nobody.collection('careIll').get()); }
  });

  await t('pastoral care (D3): the small record says only what the entry says – six values, written only with it, never left behind', async () => {
    const wrong = more => Object.assign({}, rec, more);
    for (const bad of [wrong({ name: 'Someone else' }), wrong({ level: 1 }), wrong({ level: '2' }), wrong({ where: 'home' }), wrong({ place: 'pl2' }), wrong({ since: '2026-11-01' }),
      wrong({ last: today }), wrong({ ward: 'Ward 3' }), wrong({ why: 'ill' })]) await cannot(touch(pastor, 'p132', { updatedAt: today }, bad));
    const short = Object.assign({}, rec); delete short.last; await cannot(touch(pastor, 'p132', { updatedAt: today }, short));   // a field missing
    await can(touch(pastor, 'p132', { updatedAt: today }));                                                            // the right six
    for (const db of [pastor, coord, sec, lead, mem]) {                                                                // never alone, a pastor included
      await cannot(db.doc('careIll/p132').set(rec)); await cannot(db.doc('careIll/p132').update({ last: today })); await cannot(db.doc('careIll/p132').delete());
      await cannot(db.doc('careIll/p135').set(rec)); await cannot(db.doc('careIll/p136').set(rec));
    }
    await cannot(touch(coord, 'p132', { place: 'pl2' }, false)); await can(touch(coord, 'p132', { place: 'pl2' }));    // the place changed: the record with it
    await cannot(touch(pastor, 'p132', { hold: true, holdBy: 'p90' }, wrong({ place: 'pl1' })));                       // kept for safeguarding beside a wrong record
    const consent = { consent: 'person', consentOn: today, consentBy: 'p92', forGroup: 'g9', forList: true };
    await cannot(touch(vis, 'p136', consent, false)); await can(touch(vis, 'p136', consent));                          // the named visitor records consent: the record is made with it
    const down = [['update', 'care/p132', { level: 3, forList: false, levelOn: today }], ['set', 'careDue/p132', due(['p92', 'p91'])]];
    await cannot(entryOps(coord, down, rec)); await can(entryOps(coord, down));                                        // care level 2 to 3: the record goes with it
    if (await peek('careIll/p132')) throw new Error('care level 3 left the small record behind');
    // A refusal tells nothing: the same for someone with an open entry, a closed one and none
    for (const pid of ['p136', 'p109', 'p135']) { await cannot(mem.doc('careIll/' + pid).delete()); await cannot(mem.doc('careIll/' + pid).get()); }
  });

  // ---------- From the Architect's read of pull request 569 (claude/care-save-look-first-read-fable.md): what Store.careSave relies on ----------
  await t('pastoral care (0.154.5): looking before writing – no entry is "no such record" for the team; a referral linked alone; one date removed', async () => {
    await seed({ 'care/p130': null, 'care/p131': entry({ visitors: [] }), 'careDue/p131': due(['p91']) });
    for (const db of [pastor, coord]) { await x.can(db.doc('care/p130').get()); if ((await db.doc('care/p130').get()).exists) throw new Error('care/p130 should not exist'); }
    for (const db of [vis, sec, mem]) await x.cannot(db.doc('care/p130').get());                 // a refusal, never "no such record", to anyone else
    const ref = { id: 'p98_20261215_0', from: 'p98', at: today };
    // Store.careAlready: only ref, the log line and updatedAt change on the entry; it goes with its timetable and its small record (D3)
    await can(entryOps(coord, [['update', 'care/p131', { ref, log: ['2026-12-11 p91 added', '2026-12-15 p91 referral linked'], updatedAt: today }], ['set', 'careDue/p131', due(['p91'])]]));
    await can(pastor.doc('careTeam/p92').set({ check: del() }, { merge: true }));               // Store.careTeamSave: one date taken off
    const tm = await peek('careTeam/p92');
    if (!tm || tm.check !== undefined || tm.since !== '2026-01-01' || tm.renew !== '2027-06-01' || tm.state !== 'active') throw new Error('removing one date changed the others: ' + JSON.stringify(tm));
  });

  // ---------- From the Architect's read of D3 (claude/rules-room-2-d3-read-fable.md, sections 2 and 7) ----------
  const pastorPriv = user('pastorpriv9@example.com');
  await seed({ 'roles/pastorpriv9@example.com': { role: 'pastor', personId: 'p116', can: ['privacy'] }, 'people/p116': P('Pip', 'Privacy', { category: 'Staff', appRole: 'pastor' }),
    'care/p140': entry({ visitors: [] }), 'careDue/p140': due(['p91']), 'care/p141': entry({ visitors: [] }), 'care/p142': closedE({}) });

  await t('pastoral care (D3 fix): the Seriously ill list needs settings/careLeads – even for the secretary – until a pastor\'s app writes it, empty or not', async () => {
    await seed({ 'settings/careLeads': null });                                                     // a church with no Care Group leaders: no record yet
    await cannot(list(sec, 'careIll')); await cannot(sec.doc('careIll/p140').get());                 // the fault: the secretary is refused too
    await can(list(pastor, 'careIll')); await can(list(coord, 'careIll'));                           // the team never needs it
    await can(pastor.doc('settings/careLeads').set({ ids: [], updatedAt: today, _at: at() }));       // Store.careLeadsSync: the record written, even with an empty list
    if (JSON.stringify((await peek('settings/careLeads') || {}).ids) !== '[]') throw new Error('the empty list was not kept');
    await can(list(sec, 'careIll')); await can(sec.doc('careIll/p140').get());                       // now the secretary reads
    for (const db of [mem, vis, lead]) { await cannot(list(db, 'careIll')); await cannot(db.doc('careIll/p140').get()); }   // a member, a named visitor; a leader not on the (empty) list
    await seed({ 'settings/careLeads': { ids: ['p93', 'p94'] } });                                  // as the checks above had it
  });

  await t('pastoral care (D3 fix): an entry saved without _at beside its small record is refused', async () => {
    const after = Object.assign({}, await peek('care/p140'), { place: 'pl2' });
    await cannot(write(coord, [['update', 'care/p140', { place: 'pl2' }], ['set', 'careIll/p140', Visits.illRecord(after)]]));
    await can(touch(coord, 'p140', { place: 'pl2' }));                                              // the same, stamped now
  });

  await t('pastoral care (D3 fix): the deletion request in one write – only an Administrator, or a pastor with the "privacy" tick', async () => {
    const both = pid => [['delete', 'care/' + pid], ['delete', 'careIll/' + pid]];
    for (const db of [sec, lead, mem, pastor]) await cannot(write(db, both('p141')));              // the secretary, the caring group's leader, a member, a pastor without the tick
    await cannot(write(coord, both('p141'))); await cannot(write(coord, both('p142')));            // the coordinator: open, or closed and before its keep-date
    await can(write(pastorPriv, both('p141')));
    if (await peek('care/p141') || await peek('careIll/p141')) throw new Error('the deletion request left something behind');
  });
}
