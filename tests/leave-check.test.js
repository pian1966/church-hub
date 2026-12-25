// Run: node tests/leave-check.test.js – the Leave Manager check: the rules (js/leave-check.js) and the robot (robot/leave-check.js) against
// stand-in Google servers. The stand-in database keeps the parts of firestore.rules the robot leans on: it may read settings/church,
// leaveCheck/card and leaveCheck/open, and write leaveCheck/result – nothing else; every read of leaveRequests is refused. The stand-in
// Sheets server checks the token is read-only and records every range asked for: only the two heading rows and the nine needed columns.
// Nothing is really sent (FAKE_MAIL). Made-up people only.
const http = require('http'), { execFile } = require('child_process'), path = require('path'), fs = require('fs'), os = require('os'), crypto = require('crypto');
let fails = 0;
const ok = (cond, msg) => { console.log((cond ? '  ✓ ' : '  ✗ ') + msg); if (!cond) fails++; };
const R = require('../robot/robot.js');
const C = require('../js/leave-check.js');
const M = require('../robot/leave-check.js');

const TODAY = '2027-03-08';
console.log('What counts (js/leave-check.js)');
ok(C.flaggable({ status: 'Approved', start: '2027-03-10', end: '2027-03-12' }, TODAY), 'an approved booking still to come counts');
ok(C.flaggable({ status: 'Approved', start: '2027-03-01', end: '2027-03-08' }, TODAY), '… and one that ends today');
ok(!C.flaggable({ status: 'Approved', start: '2027-02-01', end: '2027-03-07' }, TODAY), 'a finished one never counts (it would nag about history)');
ok(!C.flaggable({ status: 'Cancelled', start: '2027-03-10', end: '2027-03-10' }, TODAY) && !C.flaggable({ status: 'Declined', start: '2027-03-10', end: '2027-03-10' }, TODAY), 'cancelled and declined never count');
ok(!C.flaggable({ status: 'Pending', start: '2027-03-20', end: '2027-03-20', submitted: '2027-03-06' }, TODAY), 'a waiting request asked 2 days ago doesn’t count yet');
ok(!C.flaggable({ status: 'Pending', start: '2027-03-20', end: '2027-03-20', submitted: '2027-03-05 16:00' }, TODAY), '… nor one asked 3 days ago (“more than 3 days”)');
ok(C.flaggable({ status: 'Pending', start: '2027-03-20', end: '2027-03-20', submitted: '2027-03-04 09:30' }, TODAY), '… one asked 4 days ago does');
ok(C.flaggable({ status: 'Pending', start: '2027-03-20', end: '2027-03-20' }, TODAY), '… and one with no date asked counts');

const lmStaff = [{ id: 'S1', email: 'Thandi@Example.org' }, { id: 'S2', email: 'bongani@example.org' }, { id: 'S3', email: 'nomvula@example.org' }, { id: 'S4', email: '' }, { id: 'S5', email: 'shared@example.org' }];
const card = [{ id: 'p01', email: 'thandi@example.org' }, { id: 'p02', email: 'bongani@example.org' }, { id: 'p03', email: 'other@example.org' },
  { id: 'p06', email: 'shared@example.org' }, { id: 'p07', email: 'shared@example.org' }, { id: 'p08', email: 'sipho@example.org' }];
const lm = [
  { id: 'LR1', staffId: 'S1', type: 'AL', start: '2027-03-10', end: '2027-03-12', status: 'Approved' },          // same id in C&T (imported)
  { id: 'LR2', staffId: 'S1', type: 'SL', start: '2027-03-15', end: '2027-03-15', status: 'Approved' },          // C&T has it as L9, one day overlapping
  { id: 'LR3', staffId: 'S2', type: 'AL', start: '2027-04-01', end: '2027-04-03', status: 'Approved' },          // nowhere in C&T
  { id: 'LR4', staffId: 'S2', type: 'FRL', start: '2027-04-01', end: '2027-04-01', status: 'Approved' },         // C&T has AL on that day: another kind
  { id: 'LR5', staffId: 'S2', type: 'AL', start: '2027-02-01', end: '2027-02-05', status: 'Approved' },          // finished
  { id: 'LR6', staffId: 'S1', type: 'AL', start: '2027-05-01', end: '2027-05-02', status: 'Cancelled' },         // cancelled
  { id: 'LR7', staffId: 'S3', type: 'AL', start: '2027-03-20', end: '2027-03-20', status: 'Approved' },          // email matches nobody
  { id: 'LR8', staffId: 'S5', type: 'AL', start: '2027-03-20', end: '2027-03-20', status: 'Approved' },          // email shared by two people
  { id: 'LR9', staffId: 'S2', type: 'AL', start: '2027-06-01', end: '2027-06-01', status: 'Pending', submitted: '2027-03-07' },   // too new
  { id: 'LR10', staffId: 'S1', type: 'AL', start: '2027-07-01', end: '2027-07-01', status: 'Approved' }          // C&T has it, but cancelled
];
const ct = [
  { id: 'LR1', staffId: 'p01', type: 'AL', start: '2027-03-10', end: '2027-03-12', status: 'Approved' },
  { id: 'L9', staffId: 'p01', type: 'SL', start: '2027-03-14', end: '2027-03-15', status: 'Pending', submitted: '2027-03-08' },
  { id: 'L10', staffId: 'p02', type: 'AL', start: '2027-04-01', end: '2027-04-01', status: 'Approved' },          // matches LR3 (overlap) – so LR4 still alone
  { id: 'L11', staffId: 'p02', type: 'AL', start: '2027-08-01', end: '2027-08-03', status: 'Approved' },          // nowhere in Leave Manager
  { id: 'L12', staffId: 'p08', type: 'AL', start: '2027-03-25', end: '2027-03-25', status: 'Approved' },          // staff not in Leave Manager's list
  { id: 'L13', staffId: 'p01', type: 'AL', start: '2027-07-01', end: '2027-07-01', status: 'Cancelled' },
  { id: 'L14', staffId: 'p02', type: 'AL', start: '2027-09-01', end: '2027-09-01', status: 'Pending', submitted: '2027-03-07' }   // too new
];
const cmp = C.compare({ lm, lmStaff, ct, card, today: TODAY });
ok(cmp.lmOnly.map(r => r.id).join() === 'LR4,LR10', 'in Leave Manager only: another kind of leave on a matched day, and one Church & Trellis has only as cancelled');
ok(cmp.lmOnly[0].staffId === 'p02' && cmp.lmOnly[0].type === 'FRL', '… shown with the Church & Trellis person, never the Leave Manager staff number');
ok(cmp.ctOnly.map(r => r.id).join() === 'L11', 'in Church & Trellis only: the booking Leave Manager doesn’t have');
ok(cmp.lmStaffOut.join() === 'S3,S5' && cmp.ctStaffOut.join() === 'p08' && cmp.unmatched === 3,
  'staff who couldn’t be matched by email (no match, the same email twice, not in Leave Manager) are counted apart – never shown as in one system only');
ok(cmp.n === 6, 'what to tell about: 2 + 1 + 3 couldn’t be matched');
ok(C.compare({ lm: [], lmStaff, ct: [], card, today: TODAY }).n === 0, 'nothing booked: nothing to tell');

const rec = C.record(cmp, TODAY, '2027-03-08T04:41:00.000Z', '2027-03-07');
ok(Object.keys(rec).sort().join() === 'at,ctDay,ctOnly,ctStaffOut,day,lmOnly,lmStaffOut,n' && rec.ctDay === '2027-03-07', 'the stored result: only these fields, with the day of Church & Trellis’s list');
ok(C.record(Object.assign({}, cmp, { n: -2 }), TODAY, '', '').n === 0 && C.record(cmp, TODAY, '', '').ctDay === TODAY, '… n is never below 0');
ok(rec.lmOnly[0] === 'LR4|p02|FRL|2027-04-01|2027-04-01|Approved', 'a Leave Manager booking is stored as id|person|kind|start|end|status');
ok(!/Thandi|example\.org|S3|S5/.test(JSON.stringify(rec.lmOnly.concat(rec.ctOnly))), '… never an email');
ok(C.record({ lmOnly: [{ id: 'R 1/2', staffId: 'p02', type: 'A L', start: '2027-04-01', end: '2027-04-01', status: 'Approved' }], ctOnly: [], lmStaffOut: [], ctStaffOut: [], n: 1 }, TODAY, '').lmOnly[0] === 'R-1-2|p02|A-L|2027-04-01|2027-04-01|Approved',
  'anything but letters, digits, _ and - in an id or a kind becomes - (what the rules let through)');
const back = C.read(rec);
ok(back.lmOnly[1].id === 'LR10' && back.lmOnly[1].staffId === 'p01' && back.ctOnly.join() === 'L11' && back.ctDay === '2027-03-07', 'read back for the screen');
ok(C.count(rec, TODAY) === 6 && C.count(rec, '2027-03-11') === 6 && C.count(rec, '2027-03-12') === 0 && C.count(null, TODAY) === 0,
  'told about only while the result is from the last 3 days (a robot that stopped doesn’t nag with an old count)');
ok(!C.stale(rec, '2027-03-10') && C.stale(rec, '2027-03-11') && !C.stale(null, TODAY), 'a result 3 or more days old means the robot has stopped (Administrators get a To do line)');
ok(!C.openStale('2027-03-05', TODAY) && C.openStale('2027-03-04', TODAY) && C.openStale('', TODAY), 'Church & Trellis’s list is too old to compare when it is more than 3 days old, or has no day');
{
  const ago = n => C.addDays(TODAY, -n);
  ok(C.waitMail(ago(4), TODAY) && C.waitMail(ago(11), TODAY) && C.waitMail(ago(18), TODAY), 'the email that the check is waiting is due on the first day it waits (the list 4 days old), then every 7th (11, 18)');
  ok(!C.waitMail(ago(3), TODAY) && !C.waitMail(ago(5), TODAY) && !C.waitMail(ago(10), TODAY) && !C.waitMail(ago(0), TODAY), '… not while the list is fresh enough (3 days), nor on the days between (5, 10)');
  ok(!C.waitMail('', TODAY) && !C.waitMail(undefined, TODAY) && !C.waitMail('soon', TODAY) && !C.waitMail(C.addDays(TODAY, 2), TODAY), '… and never for a list with no day');
  ok(C.openAge(ago(4), TODAY) === 4 && C.openAge(TODAY, TODAY) === 0 && C.openAge('', TODAY) === -1 && C.openAge('2027-02-26', '2027-03-08') === 10, 'how many days old the list is (-1 when it has no day)');
}
ok(C.churchDay(Date.UTC(2027, 2, 7, 22, 30)) === '2027-03-08' && C.churchDay(Date.UTC(2027, 2, 7, 21, 30)) === '2027-03-07', 'the church’s day is South Africa’s (UTC+2)');

console.log('Church & Trellis’s open bookings for the robot (leaveCheck/open)');
{
  const reqs = [
    { id: 'L20', staffId: 'p02', type: 'AL', start: '2027-04-01', end: '2027-04-03', status: 'Approved', reason: 'Family wedding', note: 'Enjoy', staffName: 'Bongani Dlamini', submitted: '2027-02-01 10:00' },
    { id: 'L21', staffId: 'p01', type: 'SL', start: '2027-03-08', end: '2027-03-08', status: 'Pending', reason: 'Flu', submitted: '2027-03-08T07:00:00Z' },
    { id: 'L22', staffId: 'p01', type: 'AL', start: '2027-02-01', end: '2027-03-07', status: 'Approved' },              // finished yesterday
    { id: 'L23', staffId: 'p01', type: 'AL', start: '2027-05-01', end: '2027-05-01', status: 'Cancelled' },
    { id: 'L24', staffId: 'p01', type: 'AL', start: '2027-05-01', end: '2027-05-01', status: 'Declined' },
    { id: 'L25', staffId: 'p03', type: '', start: '2027-05-01', end: '2027-05-01', status: 'Approved', synthetic: true },   // someone's dates away, not a request
    { id: 'L 26', staffId: 'p 04', type: 'F RL', start: '2027-03-20', status: 'Approved' }                         // spaces, no end
  ];
  const list = C.openList(reqs, TODAY);
  ok(list.join() === ['L21|p01|SL|2027-03-08|2027-03-08|Pending|2027-03-08', 'L-26|p-04|F-RL|2027-03-20|2027-03-20|Approved|', 'L20|p02|AL|2027-04-01|2027-04-03|Approved|2027-02-01'].join(),
    'only Approved and Pending that end today or later, soonest-ending first, as id|person|kind|start|end|status|asked (codes only)');
  ok(!/wedding|Enjoy|Bongani|Flu/i.test(list.join()), '… never a reason, a note or a name');
  ok(JSON.stringify(C.openList(reqs.slice().reverse(), TODAY)) === JSON.stringify(list), '… always in the same order, so it changes only when bookings do');
  const many = []; for (let i = 0; i < 320; i++) many.push({ id: 'X' + i, staffId: 'p01', type: 'AL', start: '2027-04-01', end: C.addDays('2027-04-01', 320 - i), status: 'Approved' });
  const capped = C.openList(many, TODAY);
  ok(capped.length === 300 && capped[0].split('|')[0] === 'X319' && capped.every(x => x.split('|')[0] !== 'X0'), '… at most 300, keeping the soonest-ending');
  const back2 = C.readOpen(list.concat(['nonsense', 'A|B|C|2027-01-01|2027-01-01|Cancelled|']));
  ok(back2.length === 3 && back2[1].id === 'L-26' && back2[1].staffId === 'p-04' && back2[1].type === 'F-RL' && back2[1].submitted === '' && back2[2].submitted === '2027-02-01',
    'read back by the robot (anything that isn’t an open booking is left out)');
  // compared in their coded form on both sides: a code with a space still matches
  const c2 = C.compare({ lm: [{ id: 'LR 99', staffId: 'S 4', type: 'F RL', start: '2027-03-20', end: '2027-03-20', status: 'Approved' }],
    lmStaff: [{ id: 'S 4', email: 'thabo@example.org' }], ct: back2, card: [{ id: 'p 04', email: 'thabo@example.org' }, { id: 'p01', email: 'a@example.org' }, { id: 'p02', email: 'b@example.org' }],
    today: TODAY });
  ok(!c2.lmOnly.length && !c2.ctOnly.length && c2.unmatched === 1 && c2.ctStaffOut.join() === 'p02', 'a person and a kind of leave with spaces still match (compared in their coded form)');
  const c2b = C.compare({ lm: [{ id: 'L 26', staffId: 'S 4', type: 'AL', start: '2027-09-20', end: '2027-09-20', status: 'Approved' }], lmStaff: [{ id: 'S 4', email: 'thabo@example.org' }],
    ct: back2.slice(1, 2), card: [{ id: 'p 04', email: 'thabo@example.org' }], today: TODAY });
  ok(c2b.n === 0, '… and so does an id with a space');
  const c3 = C.compare({ lm: [{ id: 'S 4', staffId: 'S 4', type: 'F RL', start: '2027-06-20', end: '2027-06-20', status: 'Approved' }], lmStaff: [{ id: 'S 4', email: 'thabo@example.org' }],
    ct: [], card: [{ id: 'p 04', email: 'thabo@example.org' }], today: TODAY });
  ok(c3.lmOnly.length === 1 && c3.lmOnly[0].staffId === 'p-04' && C.record(c3, TODAY, '', TODAY).lmOnly[0] === 'S-4|p-04|F-RL|2027-06-20|2027-06-20|Approved', '… and are stored coded');
  // a Leave Manager booking asked on the list's day or later isn't judged yet
  const lmNew = [{ id: 'LR30', staffId: 'S1', type: 'AL', start: '2027-06-01', end: '2027-06-01', status: 'Approved', submitted: '2027-03-07 15:00' },
    { id: 'LR31', staffId: 'S1', type: 'AL', start: '2027-06-02', end: '2027-06-02', status: 'Approved', submitted: '2027-03-06 15:00' },
    { id: 'LR32', staffId: 'S3', type: 'AL', start: '2027-06-03', end: '2027-06-03', status: 'Approved', submitted: '2027-03-08 08:00' }];
  const c4 = C.compare({ lm: lmNew, lmStaff, ct: [], card, today: TODAY, since: '2027-03-07' });
  ok(c4.lmOnly.map(r => r.id).join() === 'LR31' && c4.tooNew === 2 && c4.n === 1 && !c4.lmStaffOut.length, 'a Leave Manager booking asked on the list’s day or later isn’t judged this time – counted apart, never in n');
}
const people = [
  { id: 'p01', email: 'Thandi@example.org', staff: { category: 'Full time' }, appRole: 'admin' },
  { id: 'p02', email: 'bongani@example.org', staff: { category: 'Part time' }, appRole: 'member' },
  { id: 'p03', email: 'rector@example.org', appRole: 'pastor' },
  { id: 'p04', email: 'pastor2@example.org', appRole: 'pastor' },
  { id: 'p05', email: 'gone@example.org', appRole: 'admin', active: false },
  { id: 'p06', email: '', appRole: 'admin', staff: {} },
  { id: 'p07', email: 'left@example.org', staff: {}, active: false }
];
const cd = C.card(people, 'p03');
ok(JSON.stringify(cd.staff) === JSON.stringify([{ id: 'p01', email: 'thandi@example.org' }, { id: 'p02', email: 'bongani@example.org' }, { id: 'p07', email: 'left@example.org' }]),
  'the card’s staff: everyone with staff details and an email (someone who has left may still have bookings in Leave Manager)');
ok(cd.tell.map(x => x.id).join() === 'p01,p03', 'who to tell: Administrators and the Rector with an email who haven’t left – never another pastor');

console.log('The robot (robot/leave-check.js)');
ok(M.SCOPE === 'https://www.googleapis.com/auth/spreadsheets.readonly', 'it asks Google for read-only access to spreadsheets only');
const src = fs.readFileSync(path.join(__dirname, '..', 'robot', 'leave-check.js'), 'utf8');
ok(!/auth\/drive|auth\/spreadsheets['"]/.test(src), '… and never for Drive or a scope that can write');
const mt = M.mailText(3, 'St Example’s');
ok(/^3 leave bookings don’t match between Leave Manager and Church & Trellis\./.test(mt.text) && /#\/leave\/check/.test(mt.text) && /St Example’s/.test(mt.subject), 'the email: a count and where to look');
ok(/^1 leave booking doesn’t/.test(M.mailText(1, '').text), '… one booking reads as one');
const wt = M.waitText(11, 'St Example’s');
ok(wt.subject === mt.subject && /^The Leave Manager check is waiting\. /.test(wt.text) && /None of them has opened it for 11 days/.test(wt.text) && /starts again by itself the next morning/.test(wt.text) &&
  (wt.text.match(/\d+/g) || []).join() === '11' && wt.text.split('\n').pop() === mt.text.split('\n').pop(), 'the email while it waits: the same subject and closing line; its only number is how many days');
const fs1 = M.fromSheet({
  Requests: [['ID', 'Submitted', 'Staff ID', 'Type', 'Start', 'End', 'Status'], ['LR1', 46450.4, 'S1', 'SL', 46454, 46455, 'Approved']],
  Staff: [['ID', 'Email'], ['S1', 'Thandi@Example.org'], ['', 'nobody@example.org']]
});
ok(fs1.found.requests && fs1.found.staff && fs1.lm[0].start === '2027-03-08' && fs1.lm[0].end === '2027-03-09' && fs1.lm[0].submitted.slice(0, 10) === '2027-03-04', 'the Sheet’s day numbers become dates');
ok(fs1.lmStaff.length === 1 && fs1.lmStaff[0].id === 'S1' && fs1.lmStaff[0].email === 'thandi@example.org', '… the staff number and email are kept, to match people (no Name or Category needed)');
ok(M.colName(0) === 'A' && M.colName(25) === 'Z' && M.colName(26) === 'AA' && M.colName(29) === 'AD' && M.colName(701) === 'ZZ' && M.colName(702) === 'AAA', 'columns past Z are named AA, AB …');
ok(Object.keys(M.COLUMNS.Requests).length === 7 && M.COLUMNS.Requests.concat(M.COLUMNS.Staff).length === 9 &&
  !/Name|Half Day|Reason|Manager Note|Decided By|Category|PIN/.test(M.COLUMNS.Requests.concat(M.COLUMNS.Staff).join()), 'it asks for nine columns only – never a name, reason, note, category or PIN');
ok(M.placeColumns({ Requests: ['ID', 'Submitted', 'Staff ID', 'Type', 'Start', 'End'], Staff: ['ID', 'Email'] }) === null, 'a missing heading is noticed');
const LI = require('../js/leave-import.js');
ok(LI.table([['ID', 'Email'], ['S1', 'x@example.org']]) === null && LI.table([['ID', 'Name', 'Email', 'Category'], ['S1', 'A', 'x@example.org', 'Full time']]).kind === 'staff',
  'the import still needs Name and Category to recognise a staff tab (unchanged)');

// ---- stand-in Google servers ----
const DB = {}, forbidden = [], asked = { scope: '', sheetAuth: '', ranges: [] };
let SHEET_STATUS = 200, SHEET = null;
const put = (p, data) => { DB[p] = { data, updateTime: 't' + Date.now() }; };
const docJSON = p => {
  const d = Object.assign({}, DB[p].data), at = d._at; delete d._at;
  const fields = R.toValue(d).mapValue.fields || {};
  if (at) fields._at = { timestampValue: at };   // the database's own time, as Firestore sends it
  return { name: 'projects/demo/databases/(default)/documents/' + p, fields, updateTime: DB[p].updateTime };
};
// The Sheet: Leave Manager's columns with twenty more between them, so Status and Manager Note are past Z (AD, AE)
const EXTRA = Array.from({ length: 20 }, (x, i) => 'Extra ' + (i + 1));
function sheet() {
  const rq = (id, sub, st, name, type, start, end, reason, status, note) => [id, sub, st, name, type, start, end, 'None', reason].concat(EXTRA.map(() => 'private'), [status, note]);
  return {
    Requests: [['ID', 'Submitted', 'Staff ID', 'Staff Name', 'Type', 'Start', 'End', 'Half Day', 'Reason'].concat(EXTRA, ['Status', 'Manager Note', 'Decided By']),
      rq('LR3', '2027-02-01 10:00', 'S2', 'Bongani Dlamini', 'AL', '2027-04-01', '2027-04-03', 'Family wedding', 'Approved', ''),
      rq('LR4', '2027-02-01 10:00', 'S2', 'Bongani Dlamini', 'FRL', '2027-04-01', '2027-04-01', 'Grandmother in hospital', 'Approved', 'So sorry'),
      rq('LR7', '2027-02-01 10:00', 'S3', 'Nomvula Zulu', 'AL', '2027-03-20', '2027-03-20', '', 'Approved', '')],
    Staff: [['ID', 'Name', 'Email', 'Category', 'PIN', 'Active'], ['S2', 'Bongani Dlamini', 'bongani@example.org', 'Part time', '4321', 'TRUE'], ['S3', 'Nomvula Zulu', 'nomvula@example.org', 'Full time', '9999', 'TRUE']]
  };
}
const colIndex = letters => letters.split('').reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1;
const srv = http.createServer((req, res) => {
  let body = ''; req.on('data', c => body += c); req.on('end', () => {
    const u = new URL(req.url, 'http://x'), send = (code, j) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(j)); };
    if (u.pathname === '/token') {   // Google's sign-in for the service account: what scope did it ask for?
      const jwt = new URLSearchParams(body).get('assertion') || '', claim = JSON.parse(Buffer.from(jwt.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString());
      asked.scope = claim.scope;
      return claim.scope === M.SCOPE ? send(200, { access_token: 'GTOKEN' }) : send(400, { error: 'invalid_scope' });
    }
    if (u.pathname.startsWith('/v4/spreadsheets/')) {
      asked.sheetAuth = req.headers.authorization;
      if (req.headers.authorization !== 'Bearer GTOKEN') return send(401, { error: { status: 'UNAUTHENTICATED' } });
      if (SHEET_STATUS !== 200) return send(SHEET_STATUS, { error: { status: 'PERMISSION_DENIED', message: 'The caller does not have permission' } });
      if (!/^\/v4\/spreadsheets\/SHEET123\/values:batchGet$/.test(u.pathname)) return send(400, {});
      const cols = u.searchParams.get('majorDimension') === 'COLUMNS', out = [];
      for (const r of u.searchParams.getAll('ranges')) {
        asked.ranges.push(r);
        let m = /^(Requests|Staff)!1:1$/.exec(r);
        if (m) { out.push({ range: r, values: [SHEET[m[1]][0]] }); continue; }
        m = /^(Requests|Staff)!([A-Z]+):\2$/.exec(r);
        if (!m) return send(400, { error: { status: 'INVALID_ARGUMENT' } });
        const i = colIndex(m[2]), col = SHEET[m[1]].map(row => row[i] === undefined ? '' : row[i]);
        while (col.length && col[col.length - 1] === '') col.pop();
        out.push(col.length ? { range: r, majorDimension: cols ? 'COLUMNS' : 'ROWS', values: cols ? [col] : col.map(v => [v]) } : { range: r });
      }
      return send(200, { valueRanges: out });
    }
    if (u.pathname.endsWith('/accounts:signInWithPassword')) {
      const b = JSON.parse(body);
      return b.email === 'robot@example.com' && b.password === 'secret' ? send(200, { idToken: 'TOKEN' }) : send(400, { error: { message: 'INVALID_PASSWORD' } });
    }
    if (req.headers.authorization !== 'Bearer TOKEN') return send(403, { error: { status: 'PERMISSION_DENIED' } });
    if (u.pathname.endsWith(':runQuery')) {   // firestore.rules: the robot can't list leaveRequests (or anything else) at all
      const q = JSON.parse(body).structuredQuery; forbidden.push('query ' + q.from[0].collectionId);
      return send(403, [{ error: { status: 'PERMISSION_DENIED' } }]);
    }
    if (u.pathname.endsWith(':commit')) {
      const writes = JSON.parse(body).writes;
      for (const w of writes) {
        const p = decodeURIComponent((w.update ? w.update.name : w.delete).split('/documents/')[1]);
        if (p !== 'leaveCheck/result' || !w.update) { forbidden.push('write ' + p); return send(403, { error: { status: 'PERMISSION_DENIED' } }); }
        const next = {}; Object.keys(w.update.fields).forEach(k => { next[k] = R.fromValue(w.update.fields[k]); });
        put(p, next);
      }
      return send(200, { writeResults: writes.map(() => ({ updateTime: 'x' })) });
    }
    const m = u.pathname.match(/\/documents\/?(.*)$/), p = m ? decodeURIComponent(m[1]) : '';
    if (req.method === 'GET') {
      if (!/^(settings\/church|leaveCheck\/card|leaveCheck\/open)$/.test(p)) { forbidden.push('get ' + p); return send(403, { error: { status: 'PERMISSION_DENIED' } }); }
      return DB[p] ? send(200, docJSON(p)) : send(404, { error: { status: 'NOT_FOUND' } });
    }
    send(404, {});
  });
});

// Church & Trellis's leave as the app holds it; the robot only ever sees the list made from it (leaveCheck/open)
const CT_LEAVE = [
  { id: 'L10', staffId: 'p02', type: 'AL', start: '2027-04-01', end: '2027-04-01', status: 'Approved', reason: 'Family wedding', submitted: '2027-02-01' },
  { id: 'L11', staffId: 'p02', type: 'AL', start: '2027-08-01', end: '2027-08-03', status: 'Approved', reason: 'Holiday at the sea' },
  { id: 'L12', staffId: 'p01', type: 'SL', start: '2027-03-09', end: '2027-03-09', status: 'Cancelled', reason: 'Flu' }
];
function reset(o) {
  o = o || {};
  Object.keys(DB).forEach(k => delete DB[k]); forbidden.length = 0; SHEET_STATUS = 200; SHEET = sheet(); asked.scope = ''; asked.ranges = [];
  put('settings/church', Object.assign({ churchName: 'St Example’s', modules: {} }, o.st));
  if (!o.noCard) put('leaveCheck/card', { staff: [{ id: 'p02', email: 'bongani@example.org' }, { id: 'p01', email: 'thandi@example.org' }],
    tell: [{ id: 'p01', email: 'thandi@example.org' }, { id: 'p03', email: 'rector@example.org' }, { id: 'p09', email: 'Rector@example.org' }], updatedAt: 'x' });
  if (!o.noOpen) put('leaveCheck/open', Object.assign({ list: C.openList(o.ct || CT_LEAVE, TODAY), updatedAt: 'x' }, o.noAt ? {} : { _at: o.openAt || '2027-03-08T04:30:00.000Z' }));
  // The records themselves are there too – the robot just can't read them
  CT_LEAVE.forEach(r => put('leaveRequests/' + r.id, r));
  put('people/p02', { firstName: 'Bongani', lastName: 'Dlamini', email: 'bongani@example.org' });
}
const keyPair = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const KEY = JSON.stringify({ type: 'service_account', client_email: 'leave-robot@demo-project.iam.gserviceaccount.com', private_key: keyPair.privateKey.export({ type: 'pkcs8', format: 'pem' }) });
const mailFile = path.join(os.tmpdir(), 'leave-check-mail-' + process.pid + '.jsonl'), cfgPath = path.join(os.tmpdir(), 'leave-check-config-' + process.pid + '.js');
const lines = f => { try { return fs.readFileSync(f, 'utf8').trim().split('\n').filter(Boolean).map(JSON.parse); } catch (e) { return []; } };
const NOW = Date.UTC(2027, 2, 8, 4, 41);   // 06:41 on Monday 8 March 2027 in South Africa
function run(extraEnv) {
  try { fs.unlinkSync(mailFile); } catch (e) {}
  const port = srv.address().port, base = 'http://127.0.0.1:' + port;
  return new Promise(resolve => execFile(process.execPath, [path.join(__dirname, '..', 'robot', 'leave-check.js')], {
    env: Object.assign({}, process.env, { ROBOT_EMAIL: 'robot@example.com', ROBOT_PASSWORD: 'secret', FAKE_MAIL: mailFile, NOW: String(NOW), GMAIL_USER: '', GMAIL_APP_PASSWORD: '', FAKE_MAIL_SIGNIN: '',
      LEAVE_SHEET_ROBOT_KEY: KEY, LEAVE_SHEET_ID: 'SHEET123', GOOGLE_TOKEN_URL: base + '/token', SHEETS_URL: base + '/v4',
      AUTH_URL: base + '/v1', FS_URL: base + '/v1', FIREBASE_CONFIG_FILE: cfgPath }, extraEnv || {})
  }, (e, stdout) => resolve({ err: e, stdout, mails: lines(mailFile) })));
}
// Every range asked of Google: a heading row, or one whole column whose heading is one of the nine – never another column or a whole tab
function rangesOk() {
  const bad = asked.ranges.filter(r => {
    if (/^(Requests|Staff)!1:1$/.test(r)) return false;
    const m = /^(Requests|Staff)!([A-Z]+):\2$/.exec(r); if (!m) return true;
    return M.COLUMNS[m[1]].indexOf(SHEET[m[1]][0][colIndex(m[2])]) < 0;
  });
  return { ok: asked.ranges.length > 0 && !bad.length, bad };
}
// Never in the public log: a name, an email, a date, a kind of leave, an id, a reason
const LOG_PRIVATE = /Bongani|Dlamini|Thandi|Nomvula|example\.org|2027-|\b(AL|FRL|SL)\b|\bL1[0-2]\b|\bLR\d\b|\bS[23]\b|\bp0\d\b|wedding|hospital|Flu|sea|St Example|leave-robot/i;
// Never in an email: a name, a date, a kind of leave, a reason
const MAIL_PRIVATE = /Bongani|Dlamini|Thandi|Nomvula|2027-|\b(AL|FRL|SL)\b|wedding|hospital|Flu|sea/i;

srv.listen(0, '127.0.0.1', async () => {
  fs.writeFileSync(cfgPath, "window.CHURCH_HUB_FIREBASE = { apiKey: 'test-key', authDomain: 'x', projectId: 'demo', appId: 'x' };\n");
  try {
    reset();
    let r = await run();
    const res = (DB['leaveCheck/result'] || {}).data || {};
    ok(!r.err, 'a run succeeds');
    ok(asked.scope === M.SCOPE && asked.sheetAuth === 'Bearer GTOKEN', 'it signs in to Google with the read-only scope and reads the Sheet with that token');
    ok(asked.ranges.slice(0, 2).join() === 'Requests!1:1,Staff!1:1' && asked.ranges.length === 11, 'it reads the two heading rows first, then nine columns');
    const rk = rangesOk();
    ok(rk.ok, '… every range is a heading row or one of the nine columns – never another column or a whole tab' + (rk.bad.length ? ': ' + rk.bad.join(', ') : ''));
    ok(asked.ranges.indexOf('Requests!AD:AD') >= 0, '… including a column past Z (Status, at AD)');
    ok(res.lmOnly.join() === 'LR4|p02|FRL|2027-04-01|2027-04-01|Approved' && res.ctOnly.join() === 'L11' && res.lmStaffOut.join() === 'S3' && res.n === 3 && res.day === '2027-03-08' && res.ctDay === '2027-03-08',
      'the result: one in Leave Manager only, one in Church & Trellis only, one Leave Manager staff member who couldn’t be matched; the list’s day');
    ok(!/wedding|hospital|sorry|Bongani|example\.org|Holiday/i.test(JSON.stringify(res)), '… with no name, email, reason or note in it');
    ok(r.mails.length === 2 && r.mails.map(m => m.to).sort().join() === 'rector@example.org,thandi@example.org', 'one email to each Administrator and the Rector on the card (the same address once)');
    ok(r.mails.every(m => /^3 leave bookings don’t match/.test(m.text) && !MAIL_PRIVATE.test(m.text + m.subject)), '… a count and where to look – never a name, a date, a kind of leave or a reason');
    ok(!LOG_PRIVATE.test(r.stdout), 'the public log shows counts only');
    ok(/3 bookings don’t match \(1 in Leave Manager only, 1 in Church & Trellis only, 1 from staff/.test(r.stdout), '… and says what it found, in counts');
    ok(!forbidden.length, 'it never reads leave requests, and reads and writes nothing else – ' + (forbidden.join(', ') || 'none'));

    reset({ ct: CT_LEAVE.filter(x => x.id !== 'L11').concat([{ id: 'L13', staffId: 'p02', type: 'FRL', start: '2027-04-01', end: '2027-04-01', status: 'Approved' }, { id: 'L15', staffId: 'p05', type: 'AL', start: '2027-03-19', end: '2027-03-20', status: 'Approved' }]) });
    DB['leaveCheck/card'].data.staff.push({ id: 'p05', email: 'nomvula@example.org' });
    r = await run();
    ok(!r.err && DB['leaveCheck/result'].data.n === 0 && r.mails.length === 0, 'everything matches: the result says 0 and nobody is emailed');

    // A booking made in Leave Manager since the list was last brought up to date isn't judged yet
    reset({ openAt: '2027-03-07T09:00:00.000Z' });
    SHEET.Requests.push(['LR8', '2027-03-07 15:00', 'S2', 'Bongani Dlamini', 'AL', '2027-05-04', '2027-05-04', 'None', 'Birthday'].concat(EXTRA.map(() => 'private'), ['Approved', '']));
    r = await run();
    const res2 = DB['leaveCheck/result'].data;
    ok(!r.err && res2.n === 3 && res2.lmOnly.join().indexOf('LR8') < 0 && res2.ctDay === '2027-03-07', 'a Leave Manager booking asked on the list’s day or later isn’t judged this time, and isn’t counted in n');
    ok(/1 Leave Manager booking was asked for since Church & Trellis’s list was last brought up to date/.test(r.stdout) && !LOG_PRIVATE.test(r.stdout), '… the log counts it, nothing more');

    reset({ openAt: '2027-03-04T05:00:00.000Z' }); r = await run();
    // Too old to compare: nothing compared, written or asked of Google. An email that it is waiting, the first day (4) and every 7th after (11 …)
    const waits = () => !DB['leaveCheck/result'] && asked.scope === '' && !asked.ranges.length && !LOG_PRIVATE.test(r.stdout);
    ok(!r.err && /not compared today/.test(r.stdout) && /4 days old/.test(r.stdout) && waits(), 'a list 4 days old: not compared, no result, Google not contacted, counts only in the log, and it passes');
    ok(r.mails.length === 2 && r.mails.map(m => m.to).sort().join() === 'rector@example.org,thandi@example.org' && /Emails: 2 sent, 0 failed/.test(r.stdout), '… one email to each address on the tell list (the same address once)');
    ok(r.mails.every(m => /The Leave Manager check is waiting/.test(m.text) && /for 4 days/.test(m.text) && (m.text.match(/\d+/g) || []).join() === '4' && !MAIL_PRIVATE.test(m.text + m.subject) && !/booking/i.test(m.text)),
      '… that says only that it is waiting and for how many days – never a name, a date, a kind of leave or a number of bookings');
    reset({ openAt: '2027-03-03T05:00:00.000Z' }); r = await run();
    ok(!r.err && /5 days old/.test(r.stdout) && r.mails.length === 0 && /No email that the check is waiting is due today/.test(r.stdout) && waits(), 'a list 5 days old: no email, and the log says none is due');
    reset({ openAt: '2027-02-25T05:00:00.000Z' }); r = await run();
    ok(!r.err && /11 days old/.test(r.stdout) && r.mails.length === 2 && r.mails.every(m => /for 11 days/.test(m.text)) && waits(), 'a list 11 days old: the email goes again');
    reset({ noAt: true }); r = await run();
    ok(!r.err && /of unknown age/.test(r.stdout) && r.mails.length === 0 && waits(), 'a list with no date: no email, the log says its age isn’t known');
    reset({ openAt: '2027-03-04T05:00:00.000Z' }); r = await run({ FAKE_MAIL_SIGNIN: 'fail' });
    ok(r.err && /Gmail refused/.test(r.stdout) && r.mails.length === 0 && waits(), 'waiting, and Gmail refuses the sign-in: nothing sent, the run fails so the owner hears');
    reset({ openAt: '2027-03-04T05:00:00.000Z' }); r = await run({ FAKE_MAIL_SIGNIN: 'down' });
    ok(!r.err && /Gmail didn’t answer/.test(r.stdout) && /due in 7 days/.test(r.stdout) && !/tried again tomorrow/.test(r.stdout) && r.mails.length === 0, '… Gmail doesn’t answer: the log says when the next one is due');
    reset({ openAt: '2027-03-04T05:00:00.000Z' }); r = await run({ FAKE_MAIL: '', GMAIL_USER: '', GMAIL_APP_PASSWORD: '' });
    ok(!r.err && /Email isn’t set up/.test(r.stdout) && !/note in Messages/.test(r.stdout) && waits(), '… and with email not set up, one line says so and the run passes');
    reset({ openAt: '2027-03-05T05:00:00.000Z' }); r = await run();
    ok(!r.err && !!DB['leaveCheck/result'], '… a list 3 days old is still compared');

    reset({ noOpen: true }); r = await run();
    ok(!r.err && /list of open bookings for the robot isn’t there yet/.test(r.stdout) && !DB['leaveCheck/result'] && asked.scope === '', 'no list yet: it says so, passes, and doesn’t read the Sheet');

    reset({ noCard: true }); r = await run();
    ok(!r.err && /an Administrator needs to open Church & Trellis once/.test(r.stdout) && !DB['leaveCheck/result'] && asked.scope === '', 'no card yet: it says so, passes, and doesn’t even read the Sheet');

    reset({ st: { modules: { leave: false } } }); r = await run();
    ok(!r.err && /Leave is switched off/.test(r.stdout) && !DB['leaveCheck/result'], 'Leave switched off: nothing to do');

    reset(); SHEET.Staff[0][2] = 'E-mail'; r = await run();
    ok(r.err && /doesn’t have Leave Manager’s column headings/.test(r.stdout) && asked.ranges.join() === 'Requests!1:1,Staff!1:1' && !DB['leaveCheck/result'],
      'a missing heading: the run fails, says so, and asks for no column at all');

    reset(); SHEET_STATUS = 403; r = await run();
    ok(r.err && /Share the Sheet as a Viewer/.test(r.stdout) && !LOG_PRIVATE.test(r.stdout) && !DB['leaveCheck/result'], 'the Sheet not shared with the robot: the run fails, says what to do, and writes nothing');

    reset(); r = await run({ LEAVE_SHEET_ID: '' });
    ok(!r.err && /LEAVE_SHEET_ROBOT_KEY or LEAVE_SHEET_ID secret is missing/.test(r.stdout) && !DB['leaveCheck/result'], 'the Sheet secrets missing: it says so and passes');

    reset(); r = await run({ FAKE_MAIL: '', GMAIL_USER: '', GMAIL_APP_PASSWORD: '' });
    ok(!r.err && /Email isn’t set up/.test(r.stdout) && DB['leaveCheck/result'].data.n === 3, 'no Gmail secrets: the result is still kept (for the note in Messages) and the log says email isn’t set up');

    reset(); r = await run({ FAKE_MAIL_SIGNIN: 'fail' });
    ok(r.err && /Gmail refused/.test(r.stdout) && r.mails.length === 0, 'Gmail refuses the sign-in: nothing sent, the run fails so the owner hears');
    ok(!forbidden.length, 'in every run, not one read of leave requests – ' + (forbidden.join(', ') || 'none'));
  } catch (e) { console.log(e); fails++; }
  srv.close();
  console.log(fails ? '\n' + fails + ' FAILED' : '\nAll passed');
  process.exit(fails ? 1 : 0);
});
