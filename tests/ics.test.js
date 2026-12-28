/* Tests for js/ics.js (Add to my calendar). Made-up records only. Run: node tests/ics.test.js */
'use strict';
const assert = require('assert');
const Ics = require('../js/ics.js');
let n = 0;
function test(name, fn) { fn(); n++; console.log('  ok - ' + name); }

const NOW = Date.UTC(2027, 0, 5, 10, 30);
const services = [{ id: 's1', date: '2027-01-10', time: '08:00' }, { id: 's2', date: '2027-01-17', time: '17:00' }, { id: 's3', date: '2027-01-31', time: '23:30' }];
const positions = [{ id: 'reader', name: 'Reader' }, { id: 'sound', name: 'Sound desk' }];
const turn = (id, serviceId, more) => Object.assign({ id, serviceId, positionId: 'reader', personId: 'pThandi', personName: 'Thandi Mokoena', status: 'accepted', note: 'flu 082 000 0000' }, more || {});
const make = (turns, more) => Ics.file(Object.assign({ turns, services, positions, church: 'Christ Church Howick', cancelled: 'Cancelled', now: NOW }, more || {}));
const unfold = s => s.replace(/\r\n /g, '');
const lines = (s, key) => unfold(s).split('\r\n').filter(l => l.startsWith(key));

test('nothing to add gives no file', () => {
  assert.strictEqual(make([]), '');
  assert.strictEqual(make(null), '');
  assert.strictEqual(make([turn('a1', 's1', { state: 'draft' })]), '');
  assert.strictEqual(make([turn('a1', 'gone')]), '');
});

test('one position: title, day, time on the church’s clock, 90 minutes', () => {
  const s = make([turn('a1', 's1', { state: 'published' })]);
  assert.ok(s.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n') && s.endsWith('END:VCALENDAR\r\n'));
  assert.deepStrictEqual(lines(s, 'SUMMARY:'), ['SUMMARY:Reader\\, Christ Church Howick']);
  assert.deepStrictEqual(lines(s, 'DTSTART'), ['DTSTART:20270110T080000']);
  assert.deepStrictEqual(lines(s, 'DTEND'), ['DTEND:20270110T093000']);
  assert.deepStrictEqual(lines(s, 'UID:'), ['UID:a1@churchandtrellis.com']);
  assert.deepStrictEqual(lines(s, 'DTSTAMP:'), ['DTSTAMP:20270105T103000Z']);
  assert.deepStrictEqual(lines(s, 'STATUS:'), ['STATUS:CONFIRMED']);
});

test('several positions come in date order; one waiting for an answer is in; a draft is not', () => {
  const s = make([turn('a2', 's2', { positionId: 'sound', status: 'pending' }), turn('a1', 's1'), turn('a3', 's3', { state: 'draft' })]);
  assert.deepStrictEqual(lines(s, 'UID:'), ['UID:a1@churchandtrellis.com', 'UID:a2@churchandtrellis.com']);
  assert.deepStrictEqual(lines(s, 'SUMMARY:')[1], 'SUMMARY:Sound desk\\, Christ Church Howick');
});

test('one they said no to, and one on a cancelled service, are marked cancelled', () => {
  const s = make([turn('a1', 's1', { status: 'declined' }), turn('a2', 's2'), turn('a3', 's4')], { services: services.concat({ id: 's4', date: '2027-02-07', time: '08:00', cancelled: true, cancelReason: 'Flood' }) });
  assert.deepStrictEqual(lines(s, 'STATUS:'), ['STATUS:CANCELLED', 'STATUS:CONFIRMED', 'STATUS:CANCELLED']);
  assert.strictEqual(lines(s, 'SUMMARY:')[0], 'SUMMARY:Cancelled: Reader\\, Christ Church Howick');
  assert.ok(!s.includes('Flood'), 'no reason');
});

test('a service that ends after midnight ends on the next day, also over a month’s end', () => {
  const s = make([turn('a1', 's3')]);
  assert.deepStrictEqual([lines(s, 'DTSTART')[0], lines(s, 'DTEND')[0]], ['DTSTART:20270131T233000', 'DTEND:20270201T010000']);
});

test('a service with no time is the whole day', () => {
  const s = make([turn('a1', 's5')], { services: [{ id: 's5', date: '2027-12-31' }] });
  assert.deepStrictEqual([lines(s, 'DTSTART')[0], lines(s, 'DTEND')[0]], ['DTSTART;VALUE=DATE:20271231', 'DTEND;VALUE=DATE:20280101']);
});

test('a church name with a comma, semicolon or backslash is written safely; long lines are folded at 75 bytes', () => {
  const church = 'St Peter’s, Hilton; the Church\\Hall on the hill, KwaZulu-Natal Midlands – Ibandla lase Hilton';
  const s = make([turn('a1', 's1')], { church });
  assert.ok(unfold(s).includes('SUMMARY:Reader\\, St Peter’s\\, Hilton\\; the Church\\\\Hall on the hill\\, KwaZulu-Natal'));
  s.split('\r\n').forEach(l => assert.ok(Buffer.byteLength(l) <= 75, 'line too long: ' + l));
});

test('adding again: the same ids, and a higher sequence so the calendar takes the change', () => {
  const turns = [turn('a1', 's1'), turn('a2', 's2')];
  assert.strictEqual(make(turns), make(turns));
  const later = make([turn('a1', 's1', { status: 'declined' }), turns[1]], { now: NOW + 864e5 });
  assert.deepStrictEqual(lines(later, 'UID:'), lines(make(turns), 'UID:'));
  assert.ok(+lines(later, 'SEQUENCE:')[0].slice(9) > +lines(make(turns), 'SEQUENCE:')[0].slice(9));
  assert.strictEqual(lines(make([turns[0], turns[0]]), 'UID:').length, 1, 'never doubled');
});

test('no person’s name, reason or contact detail is in the file', () => {
  const s = make([turn('a1', 's1'), turn('a2', 's2', { status: 'declined' })]);
  ['Thandi', 'Mokoena', 'pThandi', 'flu', '082'].forEach(x => assert.ok(!s.includes(x), x + ' is in the file'));
  assert.ok(!/ORGANIZER|ATTENDEE|DESCRIPTION|LOCATION/.test(s));
});

console.log(n + ' tests passed');
