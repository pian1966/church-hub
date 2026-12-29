/* Tests for js/notes.js (notes a phone works out for itself; one shape for notes, step 2a). Run: node tests/notes.test.js */
'use strict';
const N = require('../js/notes.js'), Remind = require('../js/remind.js'), Events = require('../js/events.js'), Petty = require('../js/petty.js'), Msg = require('../js/messages.js');
let fails = 0;
function ok(c, what) { if (!c) { fails++; console.log('  ✗ ' + what); } else console.log('  ✓ ' + what); }
const ids = list => list.map(m => m.id).sort().join();

/* ---------- own roster reminders ---------- */
console.log('Own roster reminders');
const svc = { id: 's1', date: '2026-12-20', time: '09:30', name: 'Morning' }, cfg = { remindOn: true };
const turn = { id: 'a1', serviceId: 's1', positionId: 'door', teamId: 'welcome', personId: 'p1', status: 'pending', state: 'published', periodId: '2026-12', askedAt: '2026-12-01 08:00' };
const rd = (o) => Object.assign({ me: 'p1', ids: ['p1'], name: 'Pat One', turns: [turn], services: [svc], periods: [], teams: [{ id: 'welcome', leaderIds: ['p9'], rosteredBy: 'leaders' }], positions: [{ id: 'door', teamId: 'welcome', name: 'Door' }], away: [], cfg, rosterTeam: ['p8'], dayWords: () => 'Tomorrow, Sat 19 Dec, you are serving at 09:30 as Door.' }, o || {});
const wed = Date.UTC(2026, 11, 17, 12, 0);   // Thursday 17 Dec, 14:00 in South Africa: the first reminder (Wednesday 10:00) is due
let got = N.roster(rd(), wed);
const want = Remind.toWrite('p1', { turns: [turn], services: [svc], periods: [], away: [], cfg }, wed, []).map(x => Remind.message(x, 'p1', 'Pat One', ''));
ok(got.length === 1 && got[0].id === 'rr_first_2026-12-20_p1' && got[0].id === want[0].id, 'the first reminder: the same id Remind.message makes today (rr_first_<service day>_<person>)');
const same = Object.assign({}, got[0]); delete same.local; delete same.createdAt; delete same.updatedAt;
ok(JSON.stringify(same) === JSON.stringify(want[0]) && got[0].local === true, '…and exactly the same shape, marked local');
ok(got[0].createdAt === '2026-12-16 08:00', '…dated when it became due (Wednesday 10:00 South African time), not when the phone looked');
ok(N.roster(rd({ cfg: { remindOn: false } }), wed).length === 0, 'reminders switched off: nothing');
ok(N.roster(rd({ me: 'p2', ids: ['p2'] }), wed).length === 0, 'someone else’s scheduled position: nothing for them');
ok(N.roster(rd({ turns: [Object.assign({}, turn, { status: 'declined' })] }), wed).length === 0, 'a declined turn: nothing');
const sat = Date.UTC(2026, 11, 19, 15, 0);   // Saturday 17:00: the day before has come
got = N.roster(rd(), sat);
ok(got.some(m => m.id === 'rr_day_2026-12-20_p1' && m.roster === 'tomorrow' && /Tomorrow, Sat 19 Dec/.test(m.body)), 'the day before: roster tomorrow, its words from the phone (dayWords)');
ok(!got.some(m => /^rr_first/.test(m.id)), '…and only the latest one due (as Remind.toWrite with nothing stored)');
ok(N.roster(rd(), Date.UTC(2026, 11, 20, 8, 0)).filter(m => /^rr_/.test(m.id)).length === 0, 'once the service has started: gone');
console.log('A leader’s “still to answer”');
const fri = Date.UTC(2026, 11, 18, 12, 0);   // after the final reminder (Friday 10:00)
got = N.roster(rd({ me: 'p9', ids: ['p9'], name: 'Leader Nine' }), fri);
const wantL = Remind.leaderNotices(['p9'], { turns: [turn], services: [svc], teams: rd().teams, positions: rd().positions, cfg, rosterTeam: ['p8'] }, fri, []).map(n => Remind.notice(n, 'p9', 'Leader Nine'));
ok(got.length === 1 && got[0].id === wantL[0].id && got[0].roster === 'unanswered' && got[0].turns.join() === 'a1' && got[0].to.join() === 'p9', 'the team’s leader: the same id as Remind.notice (rl_<week>_<person>), listing who');
ok(N.roster(rd({ me: 'p8', ids: ['p8'] }), fri).length === 0, 'the roster team is not told when the team’s own leaders roster it');
ok(N.roster(rd({ me: 'p9', ids: ['p9'], turns: [Object.assign({}, turn, { status: 'accepted' })] }), fri).length === 0, 'once they say yes: nothing to tell');

/* ---------- own event reminders ---------- */
console.log('Own event reminders');
const ev = { id: 'ev1', title: 'Youth braai', date: '2026-12-19', time: '17:00', signup: true, status: 'live', place: 'Hall' };
const su = { id: 'ev1_p1', eventId: 'ev1', by: 'p1', people: ['p1'], guests: 0, createdAt: '2026-12-10 09:00' };
const ed = (o) => Object.assign({ me: 'p1', events: [ev], signups: [su] }, o || {});
got = N.events(ed(), wed);
ok(got.length === 1 && got[0].id === Events.reminderId('ev1', 'p1', 3) && got[0].kind === 'event' && got[0].about === 'remind' && got[0].to.join() === 'p1' && got[0].fromId === 'p1', 'the 3-day reminder: the same id Events makes today (er_<event>_<person>_3), from and to themselves');
ok(/Reminder: Youth braai/.test(got[0].title) && /in 3 days/.test(got[0].body), '…its words as at the moment it became due (“in 3 days”)');
ok(N.events(ed({ signups: [Object.assign({}, su, { createdAt: '2026-12-17 08:00' })] }), wed)[0].body.includes('in 2 days'), '…or as when they signed up, if that was later (“in 2 days”)');
ok(N.events(ed({ me: 'p2' }), wed).length === 0, 'not signed up: nothing');
ok(N.events(ed({ events: [Object.assign({}, ev, { status: 'cancelled' })] }), wed).length === 0, 'a cancelled event: nothing');
ok(N.events(ed(), Date.UTC(2026, 11, 18, 12, 0))[0].id === Events.reminderId('ev1', 'p1', 1), 'the day before: the 1-day reminder, only the latest');

/* ---------- the two Office notices ---------- */
console.log('The two Office notices');
const apps = [{ id: 'pa1', personId: 'p5', status: 'waiting', createdAt: '2026-12-15 10:00', story: 'Something private' }, { id: 'pa2', personId: 'p7', status: 'accepted', createdAt: '2026-12-01 10:00' }];
const asks = [{ id: 'lg1_p6', groupId: 'lg1', personId: 'p6', name: 'Six Sent', note: 'Free words', status: 'asked', createdAt: '2026-12-16 08:00' }, { id: 'lg1_p4', groupId: 'lg1', personId: 'p4', status: 'added', createdAt: '2026-12-02 08:00' }];
const names = { p5: 'Fiona Five', p6: 'Sipho Six' };
const od = (o) => Object.assign({ me: 'a1', manager: true, partnerApps: apps, lifeAsks: asks, groups: [{ id: 'lg1', name: 'Friday group' }], nameOf: id => names[id] || '' }, o || {});
got = N.office(od(), wed);
const pa = got.find(m => m.about === 'partnerApp'), la = got.find(m => m.about === 'lifeAsk');
ok(got.length === 2 && pa.id === 'on_partnerApp_pa1' && la.id === 'on_lifeAsk_lg1_p6_202612160800', 'one for each application and request still waiting; ids made from what each is about');
const shape = Msg.officeNotice('partnerApp', { id: 'p5', firstName: 'Fiona Five' }, 'x', 'y');
ok(Object.keys(shape).every(k => k in pa) && pa.kind === 'office' && pa.to.length === 0 && pa.fromId === 'p5' && pa.fromName === 'Fiona Five' && pa.local === true, '…in the shape Msg.officeNotice makes, from the person who asked, to the Office');
ok(pa.body === 'Fiona Five has applied to become a Church Partner.' && la.body === 'Sipho Six asked to join Friday group' && la.title === 'Asking to join a group', '…the app’s own words, with the name as this phone knows it');
ok(!JSON.stringify(got).includes('Something private') && !JSON.stringify(got).includes('Free words'), '…never words anyone wrote');
ok(N.office(od({ manager: false }), wed).length === 0, 'not an Administrator or a Pastor: nothing');
ok(N.office(od({ me: 'p5' }), wed).every(m => m.fromId !== 'p5'), 'a Pastor’s own application: not told about it');
ok(N.officeId('lifeAsk', asks[0]) === la.id && N.officeId('partnerApp', apps[0]) === pa.id, 'officeId gives the id the asker’s app writes the stored notice under');

/* ---------- Petty cash ---------- */
console.log('Petty cash');
const settings = { keepers: { petty: ['k1'] } }, keepers = ['k1'], admins = ['ad'], council = ['c1'];
const tin = { id: 't1', name: 'Office tin', users: ['p1'], low: 5000, cash: 3000, steps: 9, updatedAt: '2026-12-16 09:00' };
const recent = '2026-12-15 08:00', old = '2026-11-20 08:00';
const entries = [
  { id: 'e1', tin: 't1', type: 'spend', kind: 'cash', amount: 1000, by: 'p1', status: 'waiting', updatedAt: recent },
  { id: 'e2', tin: 't1', type: 'spend', kind: 'paid', amount: 60000, by: 'p1', status: 'waiting', keeperOk: 'k1', updatedAt: recent },
  { id: 'e3', tin: 't1', type: 'spend', kind: 'cash', amount: 2000, by: 'p1', status: 'approved', keeperOk: 'k1', decidedAt: recent },
  { id: 'e4', tin: 't1', type: 'spend', kind: 'cash', amount: 500, by: 'p1', status: 'sent-back', backNote: 'Retake the photo', decidedAt: '2026-12-16 07:30' },
  { id: 'e5', tin: 't1', type: 'spend', kind: 'paid', amount: 700, by: 'p1', status: 'reimbursed', paidBy: 'k1', decidedAt: old },
  { id: 'e6', tin: 't1', toTin: 't2', type: 'transfer', amount: 4000, by: 'k1', status: 'waiting', note: 'Float', updatedAt: recent },
  { id: 'e7', tin: 't1', type: 'topup', amount: 10000, by: 'k1', status: 'approved', step: 5, decidedAt: old }
];
const pd = (me, o) => Object.assign({ me, name: 'Reader', entries, tins: [tin], settings, keepers, admins, council, nameOf: id => ({ p1: 'Pat One', k1: 'Kim Keeper' })[id] || '' }, o || {});
const P = (me, o) => N.petty(pd(me, o), wed).notes;
// What Petty.notices sends to one person for a change from prev to next made by who
const told = (prev, next, who, pid, tins) => Petty.notices(prev, next, { id: who, ids: [who] }, { settings, tin, keepers, admins, council, tins: tins || {} }).filter(n => n.to === pid).map(n => n.id);
const k1 = P('k1'), p1 = P('p1'), ad = P('ad'), c1 = P('c1');
ok(k1.some(m => m.id === told({ status: 'cash-out' }, entries[0], 'p1', 'k1')[0] && m.petty === 'waiting' && m.fromId === 'p1'), 'waiting → the Keeper: the id Petty.notices gives (petty_e1_waiting_k1), from the spender');
ok(!ad.some(m => m.petty === 'waiting'), '…not the Administrators while there is a Keeper');
ok(P('ad', { keepers: [] }).some(m => m.id === 'petty_e1_waiting_ad'), '…an Administrator when there is no Keeper');
const sec = told(Object.assign({}, entries[1], { keeperOk: '' }), entries[1], 'k1', 'ad')[0];
ok(ad.some(m => m.id === sec && m.petty === 'second' && m.fromId === 'k1') && c1.some(m => m.id === 'petty_e2_second_c1') && !k1.some(m => m.petty === 'second'), 'a second approval → Administrators and Council members (not the first approver): the same id');
ok(p1.some(m => m.id === told(Object.assign({}, entries[2], { status: 'waiting' }), entries[2], 'k1', 'p1')[0] && m.petty === 'approved' && m.fromId === 'k1' && m.fromName === 'Kim Keeper'), 'approved → the spender, from the approver, for 14 days: the same id');
const back = told(Object.assign({}, entries[3], { status: 'waiting', backNote: '' }), entries[3], 'k1', 'p1')[0];
ok(p1.some(m => m.id === back && m.petty === 'back') && /^petty_e4_back_\d{12}_p1$/.test(back), 'sent back → the spender, with its round in the id (as Petty.notices): ' + back);
ok(!p1.some(m => m.aboutId === 'e5'), 'paid back more than 14 days ago: gone');
ok(N.petty(pd('p1'), Date.UTC(2026, 11, 20, 12)).notes.some(m => m.id === 'petty_e3_approved_p1') && !N.petty(pd('p1'), Date.UTC(2027, 0, 5, 12)).notes.some(m => m.aboutId === 'e3'), '…approved: shown within 14 days of the decision, not after');
ok(ad.some(m => m.id === told(null, entries[5], 'k1', 'ad')[0] && m.petty === 'transfer') && !k1.some(m => m.petty === 'transfer'), 'a transfer → the Keepers and Administrators, not whoever recorded it: the same id');
ok(k1.some(m => m.id === 'petty_t1_low_k1' && m.petty === 'low' && m.aboutId === 't1') && ad.some(m => m.id === 'petty_t1_low_ad') && !p1.some(m => m.petty === 'low'), 'a low wallet → its Keepers and Administrators, once, with no step number in the id');
ok(N.petty(pd('k1'), wed).lowSince.t1 === 5, '…and the step of the last top-up on the phone, after which it went low');
ok(!P('k1', { tins: [Object.assign({}, tin, { cash: 9000 })] }).some(m => m.petty === 'low'), 'not low any more: gone');
ok(!k1.some(m => m.aboutId === 'e1' && m.petty !== 'waiting') && !p1.some(m => m.petty === 'waiting'), 'nobody is told about their own change');
ok(P('p1', { entries: [], tins: [] }).length === 0 && P('x9').length === 0, 'nothing for a person whose phone does not hold the record, or who may not be told');
const e1note = k1.find(m => m.aboutId === 'e1');
ok(['kind', 'groupId', 'audience', 'about', 'aboutId', 'petty', 'title', 'body', 'fromId', 'fromName', 'to', 'deliveredBy', 'readBy'].every(k => k in e1note) && e1note.kind === 'direct' && e1note.body === 'Open Petty cash to see it.' && e1note.to.join() === 'k1', 'the shape js/mod-petty.js stores: kind direct, about petty, one person');

/* ---------- the one list ---------- */
console.log('The one list');
const worked = N.work({ office: od(), petty: pd('k1') }, wed);
ok(worked.notes.length >= 4 && worked.notes.every(m => m.local === true), 'work(): every part, each note marked local');
const storedSame = Object.assign({}, worked.notes.find(m => m.id === 'petty_e1_waiting_k1'), { local: undefined, readBy: ['p1', 'k1'] });
let list = N.merge([storedSame], worked);
ok(list.filter(m => m.id === 'petty_e1_waiting_k1').length === 1 && list.find(m => m.id === 'petty_e1_waiting_k1').readBy.includes('k1'), 'a stored note and a worked-out one with the same id: shown once – the stored one');
const legacy = { id: 'msRandom1', kind: 'office', about: 'partnerApp', fromId: 'p5', to: [], createdAt: '2026-12-15 10:00' };
list = N.merge([legacy], worked);
ok(!list.some(m => m.id === 'on_partnerApp_pa1') && list.some(m => m.id === 'msRandom1'), 'an Office notice an older phone stored under any id stands for the worked-out one (same person and kind, within the hour)');
ok(N.merge([Object.assign({}, legacy, { createdAt: '2026-12-01 10:00' })], worked).some(m => m.id === 'on_partnerApp_pa1'), '…but not one from another time');
const lowNow = { id: 'petty_t1_low9_k1', about: 'petty', petty: 'low', aboutId: 't1', to: ['k1'] }, lowOld = { id: 'petty_t1_low3_k1', about: 'petty', petty: 'low', aboutId: 't1', to: ['k1'] };
ok(!N.merge([lowNow], worked).some(m => m.id === 'petty_t1_low_k1'), 'a “wallet low” note stored in this low spell stands for the worked-out one');
ok(N.merge([lowOld], worked).some(m => m.id === 'petty_t1_low_k1'), '…one from an earlier spell (before the last top-up) does not');
ok(N.merge([], { notes: [] }).length === 0 && N.merge([legacy], { notes: [] })[0] === legacy, 'nothing worked out: the stored list as it is');

/* ---------- asking to join a team (teams-design.md 13.1) ---------- */
console.log('Asking to join a team');
{
  const teams = [{ id: 'music', name: 'Music', leaderIds: ['d1'], lineupNames: { ga: 'Band A' }, lineupLeads: { ga: 'p54' } }];
  const ask = { id: 'o1', kind: 'team', personId: 'p51', positionId: 'voc', teamId: 'music', lineupId: 'ga', leadId: 'p54', status: 'waiting', createdAt: '2026-12-17 08:00' };
  const fresh = { id: 'o2', kind: 'team', personId: 'p51', positionId: 'voc', teamId: 'music', lineupId: '', leadId: '', withIds: ['p52'], status: 'waiting', createdAt: '2026-12-17 09:00' };
  const td = (o) => Object.assign({ me: 'x', ids: ['x'], office: false, teams, offers: [ask, fresh, { id: 'o3', kind: 'join', personId: 'p51', status: 'waiting' }, Object.assign({}, ask, { id: 'o4', status: 'declined' })], nameOf: id => id === 'p51' ? 'Naledi D.' : '' }, o);
  let n = N.teamAsks(td({ me: 'p01', office: true }), Date.now());
  ok(n.length === 2 && n[0].body === 'Naledi D. asks to join Band A' && n[0].id === 'ta_o1_p01' && n[0].to[0] === 'p01' && n[0].local === true && n[0].about === 'teamAsk', 'the church office: "Naledi D. asks to join Band A", one note for each waiting request');
  ok(n[1].body === 'Naledi D. asks to form a new team in Music', '…and a request to form a new team');
  ok(N.teamAsks(td({ me: 'd1', ids: ['d1'] }), Date.now()).length === 2, 'the department’s leader is told');
  n = N.teamAsks(td({ me: 'p54', ids: ['p54'] }), Date.now());
  ok(n.length === 1 && n[0].aboutId === 'o1', 'the team’s own leader is told about their team only');
  ok(N.teamAsks(td({ me: 'p52', ids: ['p52'] }), Date.now()).length === 0 && N.teamAsks(td({ me: 'p51', ids: ['p51'], office: true }), Date.now()).length === 0, 'nobody else, and never the asker');
  const w = N.work({ teams: td({ me: 'p01', office: true }) }, Date.now());
  ok(w.notes.length === 2, 'Notes.work takes them in');
}

/* ---------- people who may be overcommitted (step T8c) ---------- */
console.log('May be overcommitted');
{
  const d = { me: 'p01', ym: '2031-01', month: 'January 2031', n: 3 };
  let n = N.over(d, Date.now());
  ok(n.length === 1 && n[0].id === 'oc_203101_p01' && n[0].local === true && n[0].about === 'overcommitted' && n[0].to[0] === 'p01' && n[0].fromId === 'robot', 'one note, with the shape of a stored one, for the reader only');
  ok(n[0].body === '3 people may be overcommitted on the January 2031 roster' && N.over({ me: 'p01', ym: '2031-01', month: 'January 2031', n: 1 }, 0)[0].body === '1 person may be overcommitted on the January 2031 roster', '…in words, a count and never names');
  ok(N.over({ me: 'p01', ym: '2031-01', n: 0 }, 0).length === 0 && N.over({ ym: '2031-01', n: 2 }, 0).length === 0, 'nobody flagged, or nobody reading: no note');
  ok(N.work({ over: d }, Date.now()).notes.length === 1, 'Notes.work takes it in');
  N.provide('over', () => d);
  ok(N.work({}, Date.now()).notes.length === 1 && N.work({ over: null }, Date.now()).notes.length === 0, 'the screens can supply it (Notes.provide); an explicit answer of none wins');
}

console.log('Places that no longer match (the church office; step B1b)');
{
  const at = Date.parse('2027-03-08T07:00:00Z'), base = { personId: 'p02', positionId: 'read', why: 'stopped', slots: ['10:00'], cleared: 2, stay: 1, look: 0, at, last: '2027-04-04' };
  const d = { me: 'p05', nameOf: id => ({ p02: 'Thandi Mokoena' })[id], posName: () => 'Reader', slotNames: ids => ids.map(x => ({ '10:00': '10am', '17:00': '5pm' })[x]) }, one = o => N.unmatched(Object.assign({}, d, { items: [Object.assign({}, base, o)] }), Date.now())[0];
  const n = one();
  ok(n.body === 'Thandi Mokoena no longer serves as Reader · 2 draft places cleared · 1 published place stays until they say they can’t make it', 'the line: who, what was cleared, what stays – without guessing he or she, or who decided it when no record says so');
  ok(n.id === N.unmatchedId(base, 'p05') && n.id === 'um_p02_read_stopped_20270404_p05' && n.local === true && n.about === 'unmatched' && n.to.join() === 'p05' && n.fromId === 'robot' && n.createdAt === '2027-03-08 07:00', '…one note for the reader, from Church & Trellis, dated when it happened');
  ok(one({ why: 'service', slots: ['10:00', '17:00'], cleared: 1, stay: 0, look: 2 }).body === 'Thandi Mokoena no longer serves as Reader at 10am, 5pm · 1 draft place cleared · 2 draft places to look at' && one({ why: 'break', cleared: 0, stay: 3 }).body === 'Thandi Mokoena is taking a break from Reader · 3 published places stay until they say they can’t make it', '…a service dropped, and a break; only the parts that have something to say');
  ok(one({ last: '', stay: 0 }).id !== n.id && one({ why: 'break' }).id !== n.id && one({ cleared: 5 }).id === n.id, 'deleted once, it stays away – until something else happens');
  ok(!N.unmatched(Object.assign({}, d, { items: [] }), 0).length && !N.unmatched(Object.assign({}, d, { me: '', items: [base] }), 0).length && N.unmatched(Object.assign({}, d, { items: Array.from({ length: 50 }, (_, i) => Object.assign({}, base, { personId: 'p' + i })) }), 0).length === 30, 'nothing to say, or nobody reading: no note; never more than 30');
  // Step 11b: someone stopped by their own choice (stop: the record of it)
  const s1 = one({ stop: 'stoppedA', cleared: 0, stay: 0, last: '' }), s2 = one({ stop: 'stoppedA' });
  ok(s1.body === 'Thandi Mokoena stopped serving as Reader.' && s1.title === 'Someone stopped serving' && s1.about === 'stopped', 'stopped with no places: one short line');
  ok(s2.body === 'Thandi Mokoena stopped serving as Reader · 2 draft places cleared · 1 published place stays until they say they can’t make it' && s2.about === 'unmatched' && s2.title === n.title && s2.id === s1.id && one({ stop: 'stoppedB' }).id !== s1.id, '…with places it has the counts; one stop has one id, whatever becomes of the places, and a second stop is a new line');
  // Step 13f: the church office took them off (byOffice)
  const o1 = one({ stop: 'stoppedC', byOffice: true });
  ok(o1.body === 'Thandi Mokoena was taken off Reader · 2 draft places cleared · 1 published place stays until they say they can’t make it' && o1.title === n.title && o1.about === 'unmatched', 'taken off by the office: “was taken off”, with the same counts');
  ok(one({ stop: 'stoppedC', byOffice: true, cleared: 0 }).id === o1.id && o1.id !== s2.id, '…one line, whatever becomes of the places, and not the line about a stop');
  N.provide('over', () => null); ok(N.work({ unmatched: Object.assign({}, d, { items: [base] }) }, Date.now()).notes.some(m => m.about === 'unmatched') && !N.work({}, Date.now()).notes.length, 'Store hands it over only on the church office’s phones (noteData)');
}

console.log('Someone who was made a department leader (step 13f)');
{
  const DAY = 864e5, at = Date.parse('2027-03-08T07:00:00Z'), when = '2027-03-08 07:00';
  const tech = o => Object.assign({ id: 'tech', name: 'Technical', rosteredBy: 'leaders', leaderIds: ['p14', 'p20'], leadSince: { p14: when } }, o), nl = (me, t, ms) => N.newLeader({ me, teams: [].concat(t) }, ms === undefined ? at + 60000 : ms);
  const m = nl('p14', tech())[0];
  ok(nl('p14', tech()).length === 1 && m.title === 'You are now a leader of Technical.' && m.body === 'You make the Technical roster and mark it ready; the church office publishes it.', 'one note, saying what a leader does where leaders make the roster');
  ok(m.local && m.about === 'newLeader' && m.aboutId === 'tech' && m.to.join() === 'p14' && m.fromId === 'robot' && m.createdAt === when && m.id === 'nl_tech_202703080700_p14', '…to them only, from Church & Trellis, dated when they were chosen');
  ok(nl('p14', tech({ rosteredBy: 'office' }))[0].body === 'The church office makes the Technical roster; you see who is serving, and answer people who ask to join.' && nl('p14', tech({ rosteredBy: 'office' }))[0].id === m.id, 'where the office makes it: what a leader does there; changing who makes it is no new note');
  ok(!nl('p20', tech()).length && !nl('p15', tech()).length && !nl('', tech()).length, 'nothing for a leader from before (nobody can tell since when), a member, or nobody');
  ok(!nl('p14', tech({ leaderIds: ['p20'] })).length && !nl('p14', tech({ leadSince: undefined })).length, 'no longer a leader: it goes');
  ok(nl('p14', tech(), at + 29 * DAY).length === 1 && !nl('p14', tech(), at + 30 * DAY).length, 'for 30 days, also on a phone that opens later');
  ok(nl('p14', tech({ leadSince: { p14: '2027-03-09 08:00' } }), at + 2 * DAY)[0].id !== m.id && nl('p14', [tech(), tech({ id: 'hosp', name: 'Hospitality' })]).length === 2, 'chosen again, or for another department: a note of its own');
  ok(N.work({ newLeader: { me: 'p14', teams: [tech()] } }, at).notes.length === 1, 'Notes.work takes it in');
}

console.log('The Leave Manager check (Administrators and the Rector)');
{
  const d = { me: 'p01', n: 3, day: '2027-03-08', at: '2027-03-08T04:41:00.000Z' };
  const n = N.leaveCheck(d, Date.now());
  ok(n.length === 1 && n[0].id === 'lc_20270308_p01' && n[0].id === N.leaveCheckId('2027-03-08', 'p01') && n[0].local === true && n[0].about === 'leaveCheck' && n[0].fromId === 'robot',
    'one note for the reader, its id the day the robot ran and the reader, from Church & Trellis');
  ok(n[0].body === '3 leave bookings don’t match between Leave Manager and Church & Trellis' && N.leaveCheck(Object.assign({}, d, { n: 1 }), 0)[0].body === '1 leave booking doesn’t match between Leave Manager and Church & Trellis',
    '…a count in words – never a name, a date or the kind of leave');
  ok(n[0].createdAt === '2027-03-08 04:41', '…dated when the robot ran, not now');
  ok(N.leaveCheck(Object.assign({}, d, { n: 0 }), 0).length === 0 && N.leaveCheck(Object.assign({}, d, { me: '' }), 0).length === 0, 'everything matches, or nobody reading: no note');
  N.provide('over', () => null); N.provide('leaveCheck', () => d);
  ok(N.work({}, Date.now()).notes.map(m => m.about).join() === 'leaveCheck' && N.work({ leaveCheck: null }, Date.now()).notes.length === 0, 'the Leave screen supplies it (Notes.provide)');
}

console.log('A notice or a listing that has ended (its poster only)');
{
  const DAY = 864e5, NOW = Date.parse('2027-03-10T10:00:00Z'), end = NOW - DAY;
  const x = o => Object.assign({ id: 'b1', title: 'I need a plumber', personId: 'p14', status: 'live', renews: 0, endsAt: end }, o), d = o => Object.assign({ me: 'p14', board: [x()], market: [] }, o);
  const n = N.ended(d(), NOW);
  ok(n.length === 1 && n[0].id === 'ce_board_b1_' + end + '_p14' && n[0].id === N.endedId('board', x(), 'p14') && n[0].local === true && n[0].about === 'boardEnded' && n[0].aboutId === 'b1' && n[0].to.join() === 'p14' && n[0].fromId === 'robot' && n[0].createdAt === '2027-03-09 10:00', 'one note for the poster, from Church & Trellis, dated when it ended');
  ok(n[0].title === 'Your notice has ended' && n[0].body === '“I need a plumber” is no longer on the Community board. You can put it up again under My notices. It will be deleted on 2027-04-08.', '…what it was, where to put it up again, and when it is deleted');
  const l = N.ended(d({ board: [], market: [x({ id: 'm1', title: 'Pram' })] }), NOW);
  ok(l.length === 1 && l[0].title === 'Your listing has ended' && l[0].about === 'marketEnded' && /“Pram” is no longer in the Marketplace.*under My listings/.test(l[0].body), 'a listing: the same, in its own words');
  ok(!N.ended(d({ me: 'p15' }), NOW).length && !N.ended(d({ me: '' }), NOW).length, 'nobody else gets it');
  ok(N.ended(d(), end + 13.9 * DAY).length === 1 && !N.ended(d(), end + 14 * DAY).length, 'for 14 days');
  ok(!N.ended(d({ board: [x({ endsAt: NOW + 30 * DAY, renews: 1 })] }), NOW).length && !N.ended(d({ board: [x({ status: 'waiting' })] }), NOW).length && !N.ended(d({ board: [] }), NOW).length, 'put up again, sent to the keepers or taken down: no note');
  const later = NOW + 32 * DAY, two = N.ended(d({ board: [x({ endsAt: NOW + 30 * DAY, renews: 1 })] }), later);
  ok(two.length === 1 && two[0].id !== n[0].id, 'ending a second time makes a new note');
  N.provide('ended', () => d());
  ok(N.work({ over: null, leaveCheck: null }, NOW).notes.map(m => m.about).join() === 'boardEnded' && !N.work({ over: null, leaveCheck: null, ended: null }, NOW).notes.length, 'the board’s screens supply it (Notes.provide)');
  N.provide('ended', () => null);
}

console.log('The plan of a service (Service plan)');
{
  const H = 36e5, DAY = 24 * H, START = Date.parse('2027-03-14T08:00:00Z');   // Sunday 14 March, 10:00 in South Africa
  const SENT = Date.parse('2027-03-11T14:00:00Z'), FRI = Date.parse('2027-03-12T10:00:00Z');
  const items = [{ id: 'i1', k: 'song', t: 'Amazing Grace', m: 5, key: 'G' }, { id: 'i2', k: 'reading', t: '', m: 5, pos: 'read', ref: 'Luke 2:1-14' }, { id: 'i3', k: 'sermon', t: '', m: 20, who: 'p2', note: 'Private words' }];
  const svc = o => Object.assign({ id: 's1', date: '2027-03-14', time: '10:00', name: 'Morning', order: items, orderOk: { at: SENT, by: 'p2' }, orderLog: [] }, o);
  const turn = o => Object.assign({ id: 'a1', serviceId: 's1', positionId: 'door', personId: 'p1', status: 'pending', state: 'published' }, o), reader = o => turn(Object.assign({ positionId: 'read', status: 'accepted' }, o));
  const d = o => Object.assign({ me: 'p1', turns: [turn()], services: [svc()], positions: [{ id: 'door', teamId: 'welcome' }, { id: 'read', teamId: 'word' }], teams: [{ id: 'word', rosteredBy: 'office' }, { id: 'welcome', rosteredBy: 'leaders' }],
    publish: false, leads: () => false, remind: true, names: () => (k, id) => k === 'who' && id === 'p3' ? 'Sam Peters' : '' }, o);
  const none = (o, now, what) => ok(!N.order(d(o), now === undefined ? FRI : now).length, what);
  let n = N.order(d(), FRI);
  ok(n.length === 1 && n[0].id === 'os_s1' && n[0].local === true && n[0].body === 'The plan for 2027-03-14 10:00 is ready' && n[0].about === 'order' && n[0].aboutId === 's1' && n[0].createdAt === '2027-03-11 14:00', 'ready: one note, dated when it was sent');
  const shape = Object.keys(N.cardReview({ me: 'p1', round: '2027-03' }, FRI)[0]).sort().join();
  ok(Object.keys(n[0]).sort().join() === shape && n[0].to.join() === 'p1' && n[0].fromId === 'robot' && n[0].readBy.join() === 'robot', '…in the shape every note has, unread, from Church & Trellis');
  ok(N.order(d({ turns: [turn(), turn({ id: 'a2', positionId: 'tea' })] }), FRI).length === 1, 'two positions at one service: still one note');
  n = N.order(d({ services: [svc({ orderOk: { at: SENT - 20 * DAY, by: 'p2' } })] }), FRI);
  ok(n.length === 1 && n[0].createdAt === '2027-03-06 22:00', 'sent long before: dated the day it appears, a week before the service');
  none({ services: [svc({ orderOk: { at: 1, by: 'p2' } })] }, Date.parse('2027-03-06T21:59:00Z'), 'more than 7 days before: nothing');
  ok(N.order(d({ services: [svc({ orderOk: { at: 1, by: 'p2' } })] }), Date.parse('2027-03-06T22:00:00Z')).length === 1 && N.order(d(), START - 1).length === 1, '…from 7 days before until it starts');
  none({}, START, 'once it has started: gone');
  none({ services: [svc({ orderOk: undefined })] }, undefined, 'a draft plan: nothing');
  none({ services: [svc({ order: [] })] }, undefined, 'an empty plan: nothing');
  none({ services: [svc({ cancelled: true })] }, undefined, 'a cancelled service: nothing');
  none({ turns: [turn({ status: 'declined' })] }, undefined, 'someone who said no: nothing');
  none({ turns: [turn({ state: 'draft' })] }, undefined, 'a draft roster: nothing');
  none({ turns: [turn({ personId: 'p9' })] }, undefined, 'someone else’s scheduled position: nothing');
  none({ me: '' }, undefined, 'nobody reading: nothing');
  const T1 = SENT + H, T2 = SENT + 5 * H, log = [{ at: T2, by: 'p2', id: 'i3', c: 'who', a: 'who:p2', b: 'who:p3' }, { at: T1, by: 'p2', id: 'i1', c: 'key', a: 'E', b: 'G' }, { at: T1, by: 'p2', id: 'i3', c: 'note', a: '', b: '' }];
  n = N.order(d({ services: [svc({ orderLog: log })] }), FRI);
  ok(ids(n) === ['os_s1', 'os_s1_' + T1, 'os_s1_' + T2].sort().join() && new Set(ids(n).split(',')).size === 3, 'changes: a note for each time they were told');
  const at = t => n.find(m => m.id === N.planId('s1', t));
  ok(at(T1).body === 'Amazing Grace is now in G\nThe note for Sermon has changed' && at(T1).title === 'The plan for 2027-03-14 10:00 has changed' && at(T1).createdAt === '2027-03-11 15:00', '…two changes told together are both in it, dated when they were told');
  ok(at(T2).body === 'Sam Peters now leads Sermon' && !/Private words/.test(JSON.stringify(n)), '…with names; never what a note says');
  ok(ids(N.order(d({ services: [svc({ orderLog: log.map(x => Object.assign({}, x, { by: 'p1' })) })] }), FRI)) === 'os_s1', 'nobody is told of their own change');
  ok(ids(N.order(d({ services: [svc({ orderLog: [null, {}, { at: T1, c: 'odd' }, { c: 'key' }] })] }), FRI)) === 'os_s1' && ids(N.order(d({ services: [svc({ orderLog: 'x' })] }), FRI)) === 'os_s1', 'an odd list of changes does no harm');
  none({ services: [svc({ orderLog: log, orderOk: null })] }, undefined, 'no change notes for a plan that is not sent');

  const ask = (o, now) => N.order(d(Object.assign({ turns: [reader()] }, o)), now || FRI).filter(m => m.id === 'osr_a1');
  n = ask();
  ok(n.length === 1 && n[0].id === N.readingId('a1') && n[0].body === 'Have you practised Luke 2:1-14?' && n[0].title === 'Your reading on 2027-03-14' && n[0].aboutId === 's1' && n[0].createdAt === '2027-03-11 22:00' && n[0].local === true, 'a reader who hasn’t ticked, 2 days before: one question');
  ok(!ask({}, Date.parse('2027-03-11T21:59:00Z')).length && ask({}, START - 1).length === 1 && !ask({}, START).length, '…not earlier, and until the service starts');
  ok(!ask({ turns: [reader({ practised: 'Luke 2:1-14 ~p1' })] }).length && ask({ turns: [reader({ practised: 'Luke 2:1-20 ~p1' })] }).length === 1 && ask({ turns: [reader({ practised: 'Luke 2:1-14 ~p9' })] }).length === 1, 'ticked: gone; the passage changed, or someone else’s tick: asked');
  const two = items.concat([{ id: 'i4', k: 'reading', t: '', m: 5, pos: 'read', ref: 'Psalm 96' }]);
  ok(ask({ services: [svc({ order: two })] })[0].body === 'Have you practised Luke 2:1-14, Psalm 96?' && ask({ services: [svc({ order: two })], turns: [reader({ practised: 'Luke 2:1-14 ~p1' })] })[0].body === 'Have you practised Psalm 96?', 'two readings: one question, about what is not ticked');
  ok(!ask({ turns: [reader({ status: 'pending' })] }).length && !ask({ turns: [reader({ positionId: 'door' })] }).length, 'not before they said yes (no button yet), nor for someone who doesn’t read');
  ok(ask({ teams: [{ id: 'word', rosteredBy: 'leaders' }] }).length === 1 && ask({ leads: () => true }).length === 1, 'also asked in a department whose leaders make its roster, and its own leader');
  ok(!ask({ services: [svc({ cancelled: true })] }).length && !ask({ services: [svc({ orderOk: null })] }).length && !ask({ turns: [reader({ status: 'declined' })] }).length, 'a cancelled service, a draft, someone who said no: not asked');
  ok(!ask({ remind: false }).length && N.order(d({ remind: false }), FRI).length === 1, 'reminders switched off: not asked, but still told that the plan is ready');
  const off = { over: null, leaveCheck: null, ended: null };
  N.provide('order', () => d());
  ok(N.work(off, FRI).notes.map(m => m.id).join() === 'os_s1' && !N.work(Object.assign({ order: null }, off), FRI).notes.length, 'Messages supplies it (Notes.provide)');
  N.provide('order', () => null);
}

console.log('Answers to prayer: June and December');
{
  const NOW = Date.parse('2027-06-10T10:00:00Z'), d = { me: 'p01', round: '2027-06' }, n = N.cardReview(d, NOW);
  ok(n.length === 1 && n[0].id === 'pc_review_202706_p01' && n[0].id === N.cardReviewId('2027-06', 'p01') && n[0].local === true && n[0].about === 'cardReview' && n[0].fromId === 'robot' && n[0].to.join() === 'p01', 'one note for the reader, its id the round and the reader');
  ok(n[0].title === 'Answers to prayer' && n[0].body === 'Look back at your church’s prayer points from the last six months. Were any of them answered?', '…the same words for every church: never a prayer point or a name');
  ok(n[0].createdAt === '2027-06-01 00:00' && N.cardReview(d, Date.parse('2027-05-31T23:00:00Z'))[0].createdAt === '2027-05-31 23:00', '…dated the 1st of the month, never later than now');
  ok(!N.cardReview({ me: '', round: '2027-06' }, NOW).length && !N.cardReview({ me: 'p01' }, NOW).length, 'nobody reading, or no round: no note');
  ok(N.work({ cardReview: d, over: null, leaveCheck: null }, NOW).notes.map(m => m.about).join() === 'cardReview' && !N.work({ over: null, leaveCheck: null }, NOW).notes.length, 'made with the others when the Store says this person is asked');
}

console.log('Serving together: told who asked, and that they can leave (step S2)');
N.provide('over', () => null); N.provide('leaveCheck', () => null);
{
  const NOW = Date.parse('2027-03-10T10:00:00Z'), names = { p1: 'Sam Peters', p2: 'Kavi Govender', p3: 'Priya Naidoo', p4: 'Liam Jacobs', p9: 'Linda Pillay' };
  const g = (o) => Object.assign({ id: 'g1', kind: 'together', name: 'Friends', strength: 'must', memberIds: ['p1', 'p2', 'p3'], byId: 'p1', byName: 'Sam Peters', askedAt: '2027-03-08', createdAt: '2027-03-08 09:30' }, o);
  const people = { p1: { id: 'p1', appRole: 'member', familyRole: 'adult' }, p2: { id: 'p2', appRole: 'member', familyRole: 'adult' }, p3: { id: 'p3', appRole: 'none', familyRole: 'adult' }, p4: { id: 'p4', appRole: 'member', familyRole: 'child' }, p9: { id: 'p9', appRole: 'admin', familyRole: 'adult' } };
  const d = (o) => Object.assign({ me: 'p2', office: false, officeIds: ['p9'], groups: [g()], waiting: [], personOf: id => people[id] || null, nameOf: id => names[id] || '' }, o);
  ok(N.TOGETHER_LIVE === true, 'switched on with the screens (step S4)');
  N.TOGETHER_LIVE = false;
  ok(!N.together(d(), NOW).length && !N.cantTell(d({ office: true, me: 'p9' }), NOW).length && !N.apartAsks(d({ office: true, me: 'p9', waiting: [{ createdAt: '2027-03-09 08:00' }] }), NOW).length && !N.work({ together: d() }, NOW).notes.length,
    'switched off: none of the three is made');
  N.TOGETHER_LIVE = true;
  let n = N.together(d(), NOW);
  ok(n.length === 1 && n[0].id === 'sw_g1_p2' && n[0].local === true && n[0].about === 'together' && n[0].aboutId === 'g1' && n[0].to.join() === 'p2' && n[0].fromId === 'p1' && n[0].createdAt === '2027-03-08 09:30', 'a person named: one note for the reader, dated when it was asked');
  ok(n[0].title === 'Sam Peters would like to serve with you' && n[0].body === 'Sam Peters asked to serve at the same service as you and Priya Naidoo: Always together. The roster will keep you together from now on. If you would rather not, open Me → Serving and tap Leave this group.', '…its words: ' + n[0].body);
  ok(/as you: Together when possible\. The roster/.test(N.together(d({ groups: [g({ memberIds: ['p1', 'p2'], strength: 'prefer' })] }), NOW)[0].body), '…only the two of them, together when possible');
  ok(!N.together(d({ me: 'p1' }), NOW).length && !N.together(d({ me: 'p4' }), NOW).length, 'not for the person who asked, nor someone who isn’t in the group');
  n = N.together(d({ groups: [g({ byId: 'p9', byName: 'Linda Pillay', memberIds: ['p2', 'p3'] })] }), NOW);
  ok(n.length === 1 && n[0].body === 'The church office has put you in a serving group with Priya Naidoo. If you would rather not, open Me → Serving and tap Leave this group.' && n[0].fromId === 'robot' && !/Linda/.test(JSON.stringify(n[0])), 'set up by the church office: the office, never who in it');
  ok(!N.together(d({ groups: [g({ memberIds: ['p2', 'p3'] })] }), NOW).length && N.together(d({ officeIds: [], groups: [g({ memberIds: ['p2', 'p3'] })] }), NOW).length === 1, 'the person who asked has left the group: no note says the church office did it (when this phone knows who the office is)');
  const old = g(); delete old.byId; delete old.byName; delete old.askedAt;
  ok(!N.together(d({ groups: [old, g({ askedAt: '' }), g({ kind: 'lineup' }), g({ kind: 'apart' })] }), NOW).length, 'nobody is flooded: no note for a group from before who asked was kept, nor for a team or a Keep apart group');
  ok(N.together(d({ groups: [g({ askedAt: '2027-02-09' })] }), NOW).length === 1 && !N.together(d({ groups: [g({ askedAt: '2027-02-06' })] }), NOW).length, 'for 30 days');
  n = N.cantTell(d({ me: 'p9', office: true, groups: [g({ memberIds: ['p1', 'p2', 'p3', 'p4', 'p7'] })] }), NOW);
  ok(n.map(x => x.id).join() === 'swo_g1_p3_p9,swo_g1_p4_p9,swo_g1_p7_p9' && n[0].aboutId === 'g1' && n[0].about === 'togetherTell', 'the church office: someone with no sign-in, a child, and someone not on this phone can’t be told – not someone who signs in');
  ok(n[0].body === 'Sam Peters asked to serve with Priya Naidoo. Priya Naidoo can’t be told in the app. Please check with them or their family.', '…its words');
  ok(!N.cantTell(d({ me: 'p2' }), NOW).length && !N.cantTell(d({ me: 'p9', office: true, groups: [g({ byId: 'p9', memberIds: ['p9', 'p3'] }), g({ askedAt: '2027-01-01' })] }), NOW).length, '…only the office, only for a group a volunteer asked for, only for 30 days');
  n = N.apartAsks(d({ me: 'p9', office: true, waiting: [{ createdAt: '2027-03-09 08:00' }, { createdAt: '2027-03-10 08:00' }], nameOf: () => { throw new Error('nobody is named'); } }), NOW);
  ok(n.length === 1 && n[0].id === 'ap_p9' && n[0].id === N.apartAskId('p9') && n[0].body === 'A private request about serving is waiting.' && n[0].aboutId === '' && n[0].fromName === '' && n[0].createdAt === '2027-03-10 08:00', 'private requests: one note however many wait, and it names nobody');
  ok(!N.apartAsks(d({ me: 'p9', office: true }), NOW).length && !N.apartAsks(d({ me: 'p2', waiting: [{ createdAt: 'x' }] }), NOW).length, '…none when nothing waits, nor for anyone but the office');
  ok(N.work({ together: d({ me: 'p9', office: true, waiting: [{ createdAt: '2027-03-09 08:00' }] }) }, NOW).notes.map(m => m.about).join() === 'togetherTell,apartAsk', 'Notes.work takes them in');
}

/* ---------- two people swapped dates (step 19) ---------- */
console.log('Two people swapped dates');
{
  const NOW = Date.parse('2027-02-01T08:00:00Z'), A = (id, serviceId, personId, more) => Object.assign({ id, serviceId, personId, positionId: 'door', status: 'accepted', state: 'published' }, more);
  // Thandi (t) had x on 7 February, Sipho (s) y on 21 February; they swapped. Mandla (m) is on Tea on both days
  const people = [['t', 'Thandi'], ['s', 'Sipho'], ['m', 'Mandla'], ['o', 'Office']].map(([id, firstName]) => ({ id, firstName, lastName: 'Tester', active: true }));
  const services = [{ id: 'feb', date: '2027-02-07', time: '10:00', name: 'Morning' }, { id: 'late', date: '2027-02-21', time: '10:00', name: 'Morning' }, { id: 'mar', date: '2027-02-28', time: '10:00', name: 'Morning' }];
  const q = { id: 'x', fromId: 't', fromName: 'Thandi Tester', toId: 's', toIds: ['s'], nos: [], toName: 'Sipho Tester', swap: 'y', status: 'taken', createdAt: '2027-01-30 09:00', updatedAt: '2027-01-31 18:00' };
  const X = A('x', 'feb', 's'), Y = A('y', 'late', 't', { swapped: 'x' }), tea = [A('m1', 'feb', 'm', { positionId: 'tea' }), A('m2', 'late', 'm', { positionId: 'tea' })];
  const G = (...ids) => ({ id: 'g' + ids.join(''), kind: 'apart', name: ids.join(' & '), memberIds: ids });
  const d = (o) => Object.assign({ me: 'o', today: '2027-02-01', asks: [q], assignments: [X, Y].concat(tea), services, positions: [{ id: 'door', name: 'Welcome' }, { id: 'tea', name: 'Tea' }], people, groups: [G('s', 'm')] }, o);
  let n = N.swapApart(d(), NOW);
  ok(n.length === 1 && n[0].id === 'dsx_x_s_o' && n[0].id === N.swapApartId('x', 's', 'o') && n[0].createdAt === N.stamp(Remind.msOf(q.updatedAt)) && n[0].about === 'swapApart' && n[0].aboutId === 'x' && n[0].level === 'bad' && n[0].local === true && n[0].to.join() === 'o' && n[0].fromId === 'robot', 'Sipho is now beside someone he is kept apart from: one red note, about the place he took');
  ok(n[0].body === 'Sipho Tester and Thandi Tester have swapped dates. Please look at 2027-02-07:\n\ns & m: Sipho Tester & Mandla Tester are both serving, but should be kept apart.', '…who swapped, which date, and RosterCore.check’s own words');
  ok(N.swapApart(d({ groups: [G('t', 'm')] }), NOW).map(x => x.aboutId).join() === 'y' && N.swapApart(d({ groups: [G('s', 'm'), G('t', 'm')] }), NOW).length === 2, 'the same for the person who asked, on the other date');
  ok(!N.swapApart(d({ groups: [] }), NOW).length && !N.swapApart(d({ groups: [G('s', 't')] }), NOW).length && !N.swapApart(d({ groups: [G('m', 'o')] }), NOW).length, 'none when nobody is kept apart from them there');
  ok(!N.swapApart(d({ asks: [Object.assign({}, q, { status: 'asked' })], assignments: [X, Object.assign({}, Y, { swapped: undefined })].concat(tea) }), NOW).length && !N.swapApart(d({ asks: [], assignments: [X, Object.assign({}, Y, { swapped: undefined })].concat(tea) }), NOW).length && !N.swapApart(d({ me: '' }), NOW).length, 'only for a swap that was made');
  // The request is not what it is worked out from: the places say it (swapped)
  const both = [G('s', 'm'), G('t', 'm')], ids = (o) => N.swapApart(d(Object.assign({ groups: both }, o)), NOW).map(x => x.id).sort().join(), all = 'dsx_x_s_o,dsx_y_t_o', chain = { id: 'x', mode: 'next', status: 'asked', fromId: 's', fromName: 'Sipho Tester', toId: 'v', chain: ['v'], asked: ['v'], before: ['t', 's'] };
  ok(ids() === all && ids({ asks: [] }) === all && ids({ asks: undefined }) === all, 'the same two notes, with the same ids, when the person who asked has deleted the request');
  ok(ids({ asks: [chain] }) === all && ids({ asks: [Object.assign({}, chain, { status: 'needed', toId: '' })] }) === all, '…and when the person who took the place has started “Ask the next free person” over it');
  n = N.swapApart(d({ asks: [] }), NOW); ok(n[0].body.indexOf('Sipho Tester and Thandi Tester have swapped dates. Please look at 2027-02-07:') === 0 && /^Sipho! and Thandi! have/.test(N.swapApart(d({ asks: [], nameOf: id => ({ s: 'Sipho!', t: 'Thandi!' })[id] }), NOW)[0].body), '…in the same words: the names are the phone’s own then');
  ok(ids({ asks: [Object.assign({}, chain, { status: 'taken', toId: 't' })], assignments: [A('x', 'feb', 't'), Y].concat(tea) }) === 'dsx_y_t_o' && ids({ asks: [], assignments: [X, A('y', 'late', 'o')].concat(tea) }) === '' && ids({ asks: [], assignments: [Y].concat(tea) }) === '', '…each goes when its own person is moved: the place went to someone else, or the church office put someone there (swapped goes with the person)');
  ok(!N.swapApart(d({ assignments: [A('x', 'feb', 't'), Y].concat(tea) }), NOW).length && !N.swapApart(d({ assignments: [Object.assign({}, X, { status: 'declined' }), Y].concat(tea) }), NOW).length && !N.swapApart(d({ assignments: [X, Y] }), NOW).length && !N.swapApart(d({ today: '2027-02-08' }), NOW).length
    && !N.swapApart(d({ services: services.map(s => Object.assign({}, s, { cancelled: true })) }), NOW).length, 'it goes once either of them is moved or said no, the service is over, or was cancelled');
  ok(!N.swapApart(d({ people: people.concat([]), groups: [G('s', 'm')], assignments: [X, Y, Object.assign({}, tea[0], { status: 'declined' })] }), NOW).length, '…or the other one said no');
  ok(N.work({ swaps: d() }, NOW).notes.map(m => m.about).join() === 'swapApart', 'Notes.work takes it in');

  // Sipho can't swap: Thandi's own phone says so
  const no = Object.assign({}, q, { status: 'asked', toId: '', nos: ['s'] }), own = [A('x', 'feb', 't'), A('y', 'late', 's')], e2 = (o) => Object.assign({ me: 't', today: '2027-02-01', asks: [no], assignments: own, services, line: a => a.positionId + ' on ' + a.serviceId }, o);
  n = N.swapNo(e2(), NOW);
  ok(n.length === 1 && n[0].id === 'dsn_x_s_202701300900_t' && n[0].id === N.swapNoId('x', 's', q.createdAt, 't') && n[0].about === 'swapNo' && n[0].aboutId === 'x' && n[0].local === true && n[0].to.join() === 't' && n[0].fromId === 'robot' && !n[0].level && n[0].createdAt === N.stamp(Remind.msOf(no.updatedAt)), 'the one who asked is told that the other can’t swap, on their own phone');
  ok(n[0].title === 'Sipho Tester can’t swap' && n[0].body === 'Sipho Tester can’t swap dates with you. You still have:\n\ndoor on feb', '…with the date they still have, and no reason');
  ok(!N.swapNo(e2({ me: 's' }), NOW).length && !N.swapNo(e2({ me: 'o' }), NOW).length && !N.swapNo(e2({ me: '' }), NOW).length, '…nobody else, the one who said no included');
  ok(!N.swapNo(e2({ asks: [Object.assign({}, no, { nos: [] })] }), NOW).length && !N.swapNo(e2({ asks: [q] }), NOW).length && !N.swapNo(e2({ asks: [Object.assign({}, no, { swap: undefined })] }), NOW).length && !N.swapNo(e2({ asks: [] }), NOW).length, '…not while it waits, after a yes, once they ask again, or for an ordinary request to everyone');
  ok(!N.swapNo(e2({ today: '2027-02-08' }), NOW).length && !N.swapNo(e2({ assignments: [X, Y] }), NOW).length && !N.swapNo(e2({ services: [] }), NOW).length, '…nor once their date is over or someone else’s');
  ok(N.swapNo(e2({ asks: [Object.assign({}, no, { nos: ['h'] })] }), NOW).length === 1, '…also when an older app wrote the no of someone else on the same sign-in');
  ok(N.work({ swapNo: e2() }, NOW).notes.map(m => m.about).join() === 'swapNo', '…and Notes.work takes it in');

  // Under "… have swapped dates": who may be overcommitted because of it. Monthly each; Thandi also has 28 February
  const skills = ['t', 's'].map(personId => ({ personId, positionId: 'door', frequency: 'monthly', times: [] })), e = (o) => Object.assign({ people, skills, services, positions: [{ id: 'door', name: 'Welcome' }], assignments: [X, Y, A('z', 'mar', 't')], groups: [] }, o);
  let w = N.swapOver(e(), X, Y);
  ok(w.length === 1 && w[0].personId === 't' && w[0].why === 'Only 7 days after they last served at Welcome – they asked for one every 28 days', 'Thandi, whose new date is a week before another: RosterCore.overcommitted’s own words');
  ok(!N.swapOver(e({ assignments: [X, Y] }), X, Y).length, 'nothing when the swap makes nobody busier');
  ok(!N.swapOver(e({ services: services.concat([{ id: 'mar2', date: '2027-02-28', time: '17:00' }]), assignments: [X, Y, A('z', 'mar', 's', { positionId: 'tea' }), A('z2', 'mar2', 's', { positionId: 'tea' })] }), X, Y).length, '…nor for what was so before it');
  ok(!N.swapOver(e({ people: people.filter(p => p.id !== 't') }), X, Y).length && !N.swapOver(e(), null, Y).length, '…nor about someone this phone knows nothing of');
  ok(!N.swapOver(e({ staffIds: ['t'] }), X, Y).length, '…nor employed staff, as everywhere');
}

console.log(fails ? '\n' + fails + ' FAILED' : '\nAll notes tests passed');
process.exit(fails ? 1 : 0);
