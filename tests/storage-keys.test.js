/* Tests for what a device keeps per church (js/church.js key, moveOldKeys; Gemini review 2026-12-19, item 1).
 * Run: node tests/storage-keys.test.js */
'use strict';
const fs = require('fs'), path = require('path');
const Church = require('../js/church.js');
let fails = 0;
function ok(c, what) { if (!c) { fails++; console.log('  ✗ ' + what); } else console.log('  ✓ ' + what); }

/** A stand-in for the browser's localStorage. full: names that refuse to be written (a full device). */
function mem(init, full) {
  const m = new Map(Object.entries(init || {}));
  return {
    getItem: k => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { if (full && full.indexOf(k) >= 0) throw new Error('QuotaExceededError'); m.set(k, String(v)); },
    removeItem: k => m.delete(k),
    key: i => Array.from(m.keys())[i] || null, get length() { return m.size; }, dump: () => Object.fromEntries(m)
  };
}
const A = 'church-hub-7ec02', B = 'stmarks-7k2p', EMAIL = 'tim.jacobs@example.com';
const BUILT_IN_PAGE = { mode: 'none', config: null, projectId: '', from: '' };              // church.js chose nothing: firebase-config.js takes over
const PAGE_B = { mode: 'live', config: { apiKey: 'k', projectId: B }, projectId: B, from: 'device' };
const PAGE_A = { mode: 'live', config: { apiKey: 'k', projectId: A }, projectId: A, from: 'link' };
const waiting = (...paths) => JSON.stringify(paths.map((p, i) => ({ path: p, before: null, mine: { n: i }, at: '2026-12-19 07:0' + i, tries: 0 })));

console.log('Two churches never share a name');
Church.PER_CHURCH.forEach(base => {
  const a = Church.key(base, A), b = Church.key(base, B);
  const ka = /:$/.test(base) ? a + EMAIL : a, kb = /:$/.test(base) ? b + EMAIL : b;
  ok(ka !== kb && ka.indexOf(A) > 0 && kb.indexOf(B) > 0 && ka.indexOf(B) < 0, base + ': ' + ka + ' ≠ ' + kb);
});
ok(Church.key('church_hub_waiting:', A) + EMAIL === 'church_hub_waiting:' + A + ':' + EMAIL, 'the waiting list: church_hub_waiting:<projectId>:<email>');
ok(Church.PER_CHURCH.indexOf('church_hub_contact:') >= 0 && Church.key('church_hub_contact:', A) + EMAIL + ':p2' === 'church_hub_contact:' + A + ':' + EMAIL + ':p2', 'corrections noted with no signal: church_hub_contact:<projectId>:<email>:<person>');
ok(Church.key('church_hub_stamps', A) === 'church_hub_stamps:' + A, 'a name with no colon: church_hub_stamps:<projectId>');
ok(Church.key('church_hub_waiting:', '') === 'church_hub_waiting:' && Church.key('church_hub_waiting:', 'Not a project!') === 'church_hub_waiting:', 'no valid project id → the name as it was (the demo)');
// One church's prefix is never the start of another's (a wipe of A can't reach B, even when one id begins with the other)
const ab = Church.key('church_hub_waiting:', 'abc-def'), ab2 = Church.key('church_hub_waiting:', 'abc-def-2');
ok((ab2 + EMAIL).indexOf(ab) !== 0, 'a wipe of "abc-def" doesn’t reach "abc-def-2"');
['church_hub_shared_computer', 'church_hub_pref_theme', 'church_hub_pref_mode', 'church_hub_pref_updateCheck', 'church_hub_demo_v1', 'church_hub_biolock']
  .forEach(k => ok(Church.PER_CHURCH.indexOf(k) < 0, k + (k === 'church_hub_biolock' ? ' is named per church by js/biolock.js itself, not moved here (tests/biolock.test.js)' : ' stays one name for the whole device')));

console.log('Whose the old names are (decided once)');
let s = mem();
ok(Church.oldKeysOwner(s, '') === '@built-in', 'a device that never chose a church: the built-in church’s');
ok(Church.oldKeysOwner(s, B) === '@built-in' && s.getItem('church_hub_keys_owner') === '@built-in', '…and it stays so when a church is chosen later');
s = mem();
ok(Church.oldKeysOwner(s, B) === B, 'a device that was on a saved church: that church’s');
ok(Church.ownsOldKeys(B, PAGE_B, B) && !Church.ownsOldKeys(B, PAGE_A, A), 'only that church’s page moves them');
ok(Church.ownsOldKeys('@built-in', BUILT_IN_PAGE, A) && Church.ownsOldKeys('@built-in', { mode: 'pending', projectId: B }, A), 'the built-in church: when the page uses the built-in connection (also while a ?c= is pending)');
ok(!Church.ownsOldKeys('@built-in', PAGE_A, A), '…not when church.js chose a saved church, even with the same id');
ok(Church.ownsOldKeys('@built-in', { mode: 'live', config: {}, from: 'built-in' }, A), '…and resolve()’s own "built-in" counts');

console.log('Moving the old names');
const legacy = () => ({
  ['church_hub_waiting:' + EMAIL]: waiting('blockouts/b1', 'people/p14'),
  ['church_hub_who:' + EMAIL]: 'p14',
  ['church_hub_sync:' + EMAIL + ':p14:member:']: '{"people":{"at":5}}',
  ['church_hub_late:' + EMAIL + ':p14']: '["a1"]',
  ['church_hub_notes:' + EMAIL + ':p14']: '{"read":["n1"],"hidden":[]}',
  church_hub_offline_owner: EMAIL, church_hub_stamps: '1', church_hub_pref_historyTidy: '2026-12-18',
  // the demo's names, and the names kept for the whole device: never moved
  'church_hub_late:demo:p14': '["d1"]', 'church_hub_notes:demo:p14': '{"read":[],"hidden":[]}', church_hub_demo_v1: '{}',
  church_hub_signin_email: EMAIL, church_hub_shared_computer: '1', church_hub_pref_theme: '{}', church_hub_pref_updateCheck: '2026-12-19',
  'church_hub_church:stmarks-7k2p': '{}', church_hub_current: B, church_hub_keys_owner: '@built-in'
});
s = mem(legacy());
const before = s.dump();
let n = Church.moveOldKeys(s, A, BUILT_IN_PAGE);
let d = s.dump();
ok(n === 9, 'every old name moved (' + n + ' of 9)');
ok(d['church_hub_waiting:' + A + ':' + EMAIL] === before['church_hub_waiting:' + EMAIL] && !('church_hub_waiting:' + EMAIL in d), 'waiting changes: moved whole, the old name removed');
ok(JSON.parse(d['church_hub_waiting:' + A + ':' + EMAIL]).length === 2, 'both waiting changes survived');
ok(d['church_hub_who:' + A + ':' + EMAIL] === 'p14' && d['church_hub_sync:' + A + ':' + EMAIL + ':p14:member:'] === '{"people":{"at":5}}', 'who is using a shared sign-in, and the sync cursors: moved');
ok(d['church_hub_offline_owner:' + A] === EMAIL && d['church_hub_stamps:' + A] === '1' && d['church_hub_pref_historyTidy:' + A] === '2026-12-18', 'names with no colon: moved');
ok(d['church_hub_signin_email:' + A] === EMAIL && !('church_hub_signin_email' in d), 'the email a sign-in link was sent to: moved to its church (step 19.3), so nobody types it again');
ok(['church_hub_late:demo:p14', 'church_hub_notes:demo:p14', 'church_hub_demo_v1', 'church_hub_shared_computer', 'church_hub_pref_theme', 'church_hub_pref_updateCheck', 'church_hub_church:stmarks-7k2p', 'church_hub_current']
  .every(k => d[k] === before[k]), 'the demo’s names and the whole-device names: untouched');
ok(Object.keys(d).length === Object.keys(before).length, 'nothing doubled: as many names as before');

console.log('It happens once');
const after = JSON.stringify(s.dump());
ok(Church.moveOldKeys(s, A, BUILT_IN_PAGE) === 0 && JSON.stringify(s.dump()) === after, 'a second opening finds nothing to move and changes nothing');
ok(Church.moveOldKeys(s, B, PAGE_B) === 0 && JSON.stringify(s.dump()) === after, 'another church opened later takes nothing');

console.log('Never to the wrong church');
s = mem(Object.assign(legacy(), { church_hub_keys_owner: A }));
ok(Church.moveOldKeys(s, B, PAGE_B) === 0 && s.getItem('church_hub_waiting:' + EMAIL) === waiting('blockouts/b1', 'people/p14'), 'opened on church B: church A’s old waiting changes stay where they are');
ok(!Object.keys(s.dump()).some(k => k.indexOf(B + ':') > 0 && k.indexOf('church_hub_church:') !== 0), '…and nothing was written under church B’s names');
ok(Church.moveOldKeys(s, A, PAGE_A) === 9 && JSON.parse(s.getItem('church_hub_waiting:' + A + ':' + EMAIL)).length === 2, 'church A opened later: they move to A, all of them');
s = mem(legacy());
ok(Church.moveOldKeys(s, '', BUILT_IN_PAGE) === 0 && Church.moveOldKeys(s, A, BUILT_IN_PAGE, '') === 0, 'no church, or no owner decided: nothing moves');

console.log('Waiting changes survive, whatever is already there');
s = mem({ church_hub_keys_owner: '@built-in',
  ['church_hub_waiting:' + EMAIL]: waiting('blockouts/b1', 'people/p14'),                       // an older tab's list
  ['church_hub_waiting:' + A + ':' + EMAIL]: waiting('people/p14', 'messages/m9') });           // already this version's
Church.moveOldKeys(s, A, BUILT_IN_PAGE);
let list = JSON.parse(s.getItem('church_hub_waiting:' + A + ':' + EMAIL));
ok(list.map(x => x.path).sort().join() === 'blockouts/b1,messages/m9,people/p14', 'joined: one entry per record, none lost');
ok(list.filter(x => x.path === 'people/p14').length === 1 && list.find(x => x.path === 'people/p14').mine.n === 0 && list[0].path === 'people/p14', 'the same record twice: kept once, this version’s entry');
ok(s.getItem('church_hub_waiting:' + EMAIL) === null, 'the old list is gone');
s = mem({ church_hub_keys_owner: '@built-in', ['church_hub_who:' + EMAIL]: 'p1', ['church_hub_who:' + A + ':' + EMAIL]: 'p2' });
Church.moveOldKeys(s, A, BUILT_IN_PAGE);
ok(s.getItem('church_hub_who:' + A + ':' + EMAIL) === 'p2' && s.getItem('church_hub_who:' + EMAIL) === null, 'anything else already there: the newer value stays');
s = mem({ church_hub_keys_owner: '@built-in', church_hub_signin_email: 'later@example.com', ['church_hub_signin_email:' + A]: 'first@example.com' });
Church.moveOldKeys(s, A, BUILT_IN_PAGE);
ok(s.getItem('church_hub_signin_email:' + A) === 'later@example.com' && s.getItem('church_hub_signin_email') === null, 'the email of a link asked for in a page of the older version, still open: that one is the later, so it is the one kept');
s = mem({ church_hub_keys_owner: '@built-in', ['church_hub_waiting:' + EMAIL]: waiting('blockouts/b1') }, ['church_hub_waiting:' + A + ':' + EMAIL]);
ok(Church.moveOldKeys(s, A, BUILT_IN_PAGE) === 0 && s.getItem('church_hub_waiting:' + EMAIL) === waiting('blockouts/b1'), 'a full device: the old list is kept until it can be moved');
s = mem({ church_hub_keys_owner: '@built-in', ['church_hub_waiting:' + EMAIL]: 'not json', ['church_hub_waiting:' + A + ':' + EMAIL]: waiting('a/1') });
Church.moveOldKeys(s, A, BUILT_IN_PAGE);
ok(JSON.parse(s.getItem('church_hub_waiting:' + A + ':' + EMAIL)).length === 1, 'a damaged old list doesn’t harm the new one');
// Two emails on one device (two people who signed in at different times): each list moves to its own new name
s = mem({ church_hub_keys_owner: '@built-in', ['church_hub_waiting:' + EMAIL]: waiting('a/1'), 'church_hub_waiting:faith.adams@example.com': waiting('b/2') });
Church.moveOldKeys(s, A, BUILT_IN_PAGE);
ok(s.getItem('church_hub_waiting:' + A + ':' + EMAIL) === waiting('a/1') && s.getItem('church_hub_waiting:' + A + ':faith.adams@example.com') === waiting('b/2'), 'each email’s list keeps its own name');

// The Architect's read (PR 621), check 3: every way a sign-in's address can look – an email, a number and PIN, a church number –
// has an "@" in it, so it can never be taken for a project id; another church's names are never taken for old ones.
console.log('Old and new names are never confused');
const PIN = '27821234567-1@pin.church-hub.invalid', NUM = 'c1042-2@pin.church-hub.invalid';
s = mem({ church_hub_keys_owner: '@built-in',
  ['church_hub_waiting:' + PIN]: waiting('blockouts/b2'), ['church_hub_waiting:' + NUM]: waiting('blockouts/b3'),
  ['church_hub_sync:' + PIN + ':p9:member:']: '{"people":{"at":7}}', ['church_hub_late:' + NUM + ':p3']: '["a2"]',
  ['church_hub_waiting:' + B + ':' + EMAIL]: waiting('people/p1'), ['church_hub_sync:' + B + ':' + PIN + ':p9:member:']: '{"people":{"at":9}}',
  ['church_hub_stamps:' + B]: '1' });
ok(Church.moveOldKeys(s, A, BUILT_IN_PAGE) === 4, 'a number and PIN, and a church number: their old names are moved (4 of 4)');
ok(s.getItem('church_hub_waiting:' + A + ':' + PIN) === waiting('blockouts/b2') && s.getItem('church_hub_waiting:' + A + ':' + NUM) === waiting('blockouts/b3')
  && s.getItem('church_hub_sync:' + A + ':' + PIN + ':p9:member:') === '{"people":{"at":7}}' && s.getItem('church_hub_late:' + A + ':' + NUM + ':p3') === '["a2"]', '…each to this church’s name, whole');
ok(s.getItem('church_hub_waiting:' + B + ':' + EMAIL) === waiting('people/p1') && s.getItem('church_hub_sync:' + B + ':' + PIN + ':p9:member:') === '{"people":{"at":9}}'
  && s.getItem('church_hub_stamps:' + B) === '1', 'another church’s names are not old names: left exactly as they were');
ok(!Object.keys(s.dump()).some(k => k.indexOf(A + ':' + B) > 0), '…and nothing of church B’s ended up under church A');

console.log('js/store.js names every per-church key through here()');
const src = fs.readFileSync(path.join(__dirname, '..', 'js', 'store.js'), 'utf8');
Church.PER_CHURCH.forEach(base => {
  const all = src.split("'" + base + "'").length - 1, wrapped = src.split("here('" + base + "')").length - 1;
  ok(all > 0 && all === wrapped, base + ': ' + wrapped + ' of ' + all + ' through here()');
});
ok(/Church\.moveOldKeys\(localStorage, HERE/.test(src) && src.indexOf('Church.moveOldKeys') < src.indexOf("here('church_hub_late:')"), 'the old names are moved before any key is read');
ok(/var HERE = LIVE &&/.test(src), 'only in live mode (the demo keeps today’s names)');
// A name added to js/store.js later must be put on one list or the other (the Architect's read, check 4): per church
// (Church.PER_CHURCH, through here()) or, on purpose, one name for the whole device.
const WHOLE_DEVICE = ['church_hub_demo_v1', 'church_hub_shared_computer', 'church_hub_pref_'];
const named = Array.from(new Set((src.match(/'church_hub_[A-Za-z0-9_:]*'/g) || []).map(x => x.slice(1, -1))));
const stray = named.filter(k => Church.PER_CHURCH.indexOf(k) < 0 && WHOLE_DEVICE.indexOf(k) < 0);
ok(named.length >= Church.PER_CHURCH.length && !stray.length, 'every church_hub_ name in js/store.js is per church or, on purpose, for the whole device' + (stray.length ? ' – not on either list: ' + stray.join(', ') : ''));
ok(WHOLE_DEVICE.every(k => Church.PER_CHURCH.indexOf(k) < 0 && src.indexOf("here('" + k + "')") < 0), 'the whole-device names never go through here()');

console.log(fails ? '\n' + fails + ' failed' : '\nAll passed');
process.exit(fails ? 1 : 0);
