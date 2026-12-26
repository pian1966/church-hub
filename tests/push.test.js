// Run: node tests/push.test.js – phone notifications (js/push.js): a device's entry, the list of 5, the switches, and what is said to whom. Made-up only.
const P = require('../js/push.js');
let fails = 0;
const ok = (c, msg) => { console.log((c ? '  ✓ ' : '  ✗ ') + msg); if (!c) fails++; };
const NOW = Date.parse('2026-12-25T10:00:00Z');
const dev = (n, o) => Object.assign({ address: 'https://fcm.googleapis.com/fcm/send/made-up_' + n + ':APA91b', p256dh: 'B' + 'k'.repeat(86), auth: 'a'.repeat(22), kind: 'android' }, o);
const e = (n, month, o) => P.make(dev(n, o), Date.parse((month || '2026-12') + '-15T00:00:00Z'));

console.log('One device');
ok(e(1) === dev(1).address + '|' + dev(1).p256dh + '|' + dev(1).auth + '|android|2026-12' && P.read(e(1)).kind === 'android' && P.read(e(1)).month === '2026-12' && P.read(e(1)).address === dev(1).address, 'address|key|key|kind|month, made and read back');
ok(['https://web.push.apple.com/QKx-y_z', 'https://updates.push.services.mozilla.com/wpush/v2/gAAAA=', 'https://wns2-par02p.notify.windows.com/w/?token=BQY%2b%2f'].every(a => P.ok(P.make(dev(1, { address: a, kind: 'desk' }), NOW))), 'Apple, Mozilla and Microsoft too');
ok([{ address: 'http://fcm.googleapis.com/x' }, { address: 'https://example.org/x' }, { address: 'https://fcm.googleapis.com.example.org/x' }, { address: 'https://evilpush.apple.com.example.org/' }, { address: 'https://x@fcm.googleapis.com/x' }, { address: 'https://fcm.googleapis.com' },
  { address: dev(1).address + ' Tim' }, { address: dev(1).address + '|x' }, { address: dev(1).address + ',x' }, { auth: '' }, { p256dh: 'a b' }, { kind: 'Tim' }, { address: undefined }].every(o => P.make(dev(1, o), NOW) === '') && P.make(null, NOW) === '', 'only the browsers’ own notification services, only address letters, all five parts');
ok(['', null, 7, 'x', e(1) + '|x', e(1).replace('2026-12', '2026-13')].every(x => P.read(x) === null), 'anything else is no entry');
ok(P.stale(e(1, '2025-12'), NOW) && !P.stale(e(1, '2026-01'), NOW) && !P.stale(e(1), NOW) && !P.stale('x', NOW), 'stale after 12 months without being confirmed');

console.log('A person’s devices');
ok(P.add([e(1, '2026-01'), e(2)], e(1)).join() === [e(2), e(1)].join(), 'the same address replaces');
const five = ['2026-05', '2026-03', '2026-09', '2026-03', '2026-10'].map((m, i) => e(i, m)), six = P.add(five, e(9));
ok(six.length === 5 && !six.includes(five[1]) && six.includes(five[3]) && six[4] === e(9), 'at most 5: the one confirmed longest ago goes');
ok(P.add([e(1)], 'rubbish').join() === e(1) && P.add(null, e(1)).length === 1 && P.drop([e(1), e(2)], dev(1).address).join() === e(2), 'rubbish is not added; one is dropped by its address');
const long = i => e(i, '2026-0' + i, { address: dev(1).address + 'x'.repeat(1200) + i });
ok(P.add([long(1), long(2)], long(3)).join() === [long(2), long(3)].join(), 'never more than the 4,000 letters the rules accept: again the oldest goes');
ok(P.wants({}, 'r') && P.wants(null, 'c') && !P.wants({ m: false }, 'm') && P.wants({ m: false }, 'r') && !P.wants({}, 'x'), 'every kind is on unless switched off');

console.log('A change, at once or after waiting');
const rec = { subs: [e(1)], c: false };
ok(P.change(rec, { add: e(2) }).subs.length === 2 && P.change(rec, { drop: dev(1).address, add: e(2) }).subs.join() === e(2), 'add; or a new address in the old one’s place');
ok(P.change(rec, { add: e(1) }) === null && P.change(rec, { drop: 'https://nowhere' }) === null && P.change(rec, { r: true, c: false }) === null && P.change(null, { drop: 'x' }) === null, 'nothing different: nothing to write');
ok(JSON.stringify(P.change(rec, { r: false })) === JSON.stringify({ subs: [e(1)], r: false }) && P.change(rec, { c: true }).c === true && P.change(null, { r: false }).subs.length === 0, 'a switch, and only that switch');
ok(P.join({ r: false }, { r: true, m: false }).r === true && !P.join({ add: e(1) }, { drop: dev(1).address }).add && !P.join({ drop: dev(1).address }, { add: e(1) }).drop && P.join(undefined, { r: false }).r === false, 'two that wait offline become one: the later wins');

console.log('What the church office is told');
const has = { subs: [e(1)] }, none = { subs: [] }, turns = ['t1'];
ok(P.told(has, { subs: [e(1)], r: false }, turns) && P.told(has, none, turns), 'the serving switch goes off, or the last device goes');
ok(!P.told(has, none, []) && !P.told({ subs: [e(1), e(2)] }, has, turns) && !P.told(none, { subs: [], r: false }, turns) && !P.told({ subs: [e(1)], r: false }, { subs: [], r: false }, turns) && !P.told({ subs: [e(1)], r: false }, has, turns), 'not without a scheduled position to come, not while a device is left, not when nothing was coming anyway');
ok(['m', 'c'].every(k => !P.told(has, { subs: [e(1)], [k]: false }, turns) && P.told({ subs: [e(1)], [k]: false }, none, turns) === P.told(has, none, turns)), 'the messages and pastoral care switches never make a note, nor change one');

console.log('Settings, and a message that has gone');
const KEY = 'B' + 'x'.repeat(86), st = { push: { on: true, key: KEY, wait: 3 } };
ok(P.settings({}).on === false && P.settings({}).wait === 3 && P.settings(st).on && !P.settings({ push: { on: true } }).on && !P.settings({ push: { on: 'yes', key: KEY } }).on && P.settings({ push: { wait: 0 } }).wait === 3 && P.settings({ push: { wait: 5 } }).wait === 5 && P.settings({ push: { wait: 13 } }).wait === 3, 'off until on with a key; 3 hours unless it says 1 to 12');
ok(JSON.stringify(P.queueNote({ fromId: 'p1', to: ['p2', 'p3'], body: 'secret', title: 'x' }, st)) === '{"to":["p2","p3"],"due":0}' && P.queueNote({ fromId: 'p1', to: ['p2'], showFrom: 99 }, st).due === 99, 'who it went to and when it is to be seen: no words');
ok(P.queueNote({ fromId: 'p1', to: ['p1'] }, st) === null && P.queueNote({ fromId: 'p1', to: [] }, st) === null && P.queueNote({ kind: 'people', fromId: 'p1', to: [] }, st) === null && P.queueNote({ fromId: 'p1', to: ['p2'] }, {}) === null && P.queueNote({ fromId: 'p1', to: ['p2'] }, null) === null, 'none for a note to oneself, a message to nobody, or while the church has notifications off');
ok(JSON.stringify(P.queueNote({ kind: 'office', fromId: 'p1', to: [], body: 'secret', title: 'x' }, st)) === '{"to":[],"due":0}' && P.queueNote({ kind: 'office', fromId: 'p1', to: [], showFrom: 99 }, st).due === 99
  && P.queueNote({ kind: 'office', fromId: 'p1', to: ['p2'] }, st) === null && P.queueNote({ kind: 'office', fromId: 'p1', to: [] }, {}) === null, 'a message to the church office: a note that names nobody, not even who sent it; none while notifications are off');
ok(P.kindOf('pc_help_n5') === 'c' && P.kindOf('mq1') === 'm' && P.kindOf('welcome_x') === 'm', 'pastoral care’s own messages go by that switch, everything else is a message');
ok(P.skipped(1000, 1000) && P.skipped(1000, 2000) && !P.skipped(1000, 999) && !P.skipped(1000, 0) && !P.skipped(1000, undefined), 'no nudge when their app has seen it since');

console.log(fails ? `\n${fails} FAILED` : '\nAll notification checks passed');
process.exit(fails ? 1 : 0);
