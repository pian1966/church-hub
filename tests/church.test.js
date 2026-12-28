/* Tests for js/church.js (which church a page talks to; TARGET.md section 2). Run: node tests/church.test.js */
'use strict';
const Church = require('../js/church.js');
let fails = 0;
function ok(c, what) { if (!c) { fails++; console.log('  ✗ ' + what); } else console.log('  ✓ ' + what); }

/** A stand-in for the browser's localStorage. */
function mem(init) {
  const m = new Map(Object.entries(init || {}));
  return {
    getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k),
    key: i => Array.from(m.keys())[i] || null, get length() { return m.size; }, dump: () => Object.fromEntries(m)
  };
}
const HOWICK = { apiKey: 'key-h', authDomain: 'church-hub-7ec02.firebaseapp.com', projectId: 'church-hub-7ec02', appId: 'a' };
const OTHER = { apiKey: 'key-o', authDomain: 'demo-other.firebaseapp.com', projectId: 'demo-other', appId: 'b' };
const THIRD = { apiKey: 'key-t', projectId: 'stmarks-7k2p' };

console.log('Order of precedence');
let s = mem();
Church.save(s, 'demo-other', OTHER);
let r = Church.resolve('?demo', s, HOWICK);
ok(r.mode === 'demo' && !r.config, '1. ?demo wins over everything');
ok(Church.resolve('?c=demo-other&demo', s, HOWICK).mode === 'demo', '   …even with a church in the address');
r = Church.resolve('?c=demo-other', s, HOWICK);
ok(r.mode === 'live' && r.config.projectId === 'demo-other' && r.from === 'link', '2. ?c= with a saved connection uses it');
s = mem({ 'church_hub_church:demo-other': JSON.stringify(OTHER), 'church_hub_church:stmarks-7k2p': JSON.stringify(THIRD), church_hub_current: 'demo-other' });
r = Church.resolve('?c=stmarks-7k2p', s, HOWICK);
ok(r.config.projectId === 'stmarks-7k2p' && s.getItem('church_hub_current') === 'stmarks-7k2p', '   …and it becomes this device’s church');
r = Church.resolve('?c=unknown-church', s, HOWICK);
ok(r.mode === 'pending' && r.projectId === 'unknown-church' && !r.config, '   ?c= not saved yet → pending (to be looked up)');
ok(s.getItem('church_hub_current') === 'stmarks-7k2p', '   …and a pending church doesn’t change this device’s church');
r = Church.resolve('?c=church-hub-7ec02', mem(), HOWICK);
ok(r.mode === 'live' && r.config === HOWICK && r.from === 'built-in', '   ?c= naming the built-in church uses the built-in connection');
r = Church.resolve('', s, HOWICK);
ok(r.mode === 'live' && r.projectId === 'stmarks-7k2p' && r.from === 'device', '3. no ?c= → this device’s church');
r = Church.resolve('', mem(), HOWICK);
ok(r.mode === 'live' && r.config === HOWICK && r.from === 'built-in', '4. nothing saved → the built-in connection (Christ Church Howick today)');
ok(Church.resolve('', mem(), null).mode === 'none' && Church.resolve('', mem(), {}).mode === 'none', '5. nothing at all → none (the landing screen, later)');
ok(Church.resolve('?x=1', mem(), { apiKey: '' , projectId: '' }).mode === 'none', '   an empty built-in connection counts as none');

console.log('Bad ids and bad saved values are ignored');
['A-capital', 'short', '1starts-with-digit', 'ends-with-dash-', 'has_underscore', 'x'.repeat(31), '../etc', '', 'demo other'].forEach(id => {
  ok(!Church.validId(id), '   rejects “' + id + '”');
});
ok(Church.validId('church-hub-7ec02') && Church.validId('demo-other'), 'accepts real project ids');
r = Church.resolve('?c=..%2Fetc', mem(), HOWICK);
ok(r.mode === 'live' && r.from === 'built-in', 'a bad ?c= is ignored (falls to the next rule)');
s = mem({ 'church_hub_church:demo-other': '{not json', church_hub_current: 'demo-other' });
ok(Church.resolve('', s, HOWICK).from === 'built-in' && Church.current(s) === '', 'a broken saved connection is ignored');
s = mem({ 'church_hub_church:demo-other': JSON.stringify(THIRD), church_hub_current: 'demo-other' });
ok(Church.resolve('?c=demo-other', s, HOWICK).mode === 'pending', 'a saved connection for a different project id is ignored');
ok(!Church.save(mem(), 'demo-other', THIRD) && !Church.save(mem(), 'BAD', OTHER) && !Church.save(mem(), 'demo-other', { projectId: 'demo-other' }), 'save refuses mismatched ids, bad ids and connections without a key');

console.log('Saving, forgetting, listing, links');
s = mem();
ok(Church.save(s, 'demo-other', OTHER) && Church.current(s) === 'demo-other', 'save remembers the church and makes it current');
Church.save(s, 'stmarks-7k2p', THIRD);
ok(Church.remembered(s).join() === 'stmarks-7k2p,demo-other', 'remembered lists this device’s church first');
Church.forget(s, 'stmarks-7k2p');
ok(Church.current(s) === '' && Church.remembered(s).join() === 'demo-other' && s.getItem('church_hub_church:stmarks-7k2p') === null, 'forget removes it and stops it opening by itself');
ok(Church.link('https://app.example.org', '/', 'demo-other') === 'https://app.example.org/?c=demo-other', 'a church’s own link');
ok(Church.link('https://pian1966.github.io', '/church-hub/', 'church-hub-7ec02') === 'https://pian1966.github.io/church-hub/?c=church-hub-7ec02', '…on today’s address too');
ok(Church.link('https://x.org', '/', 'Bad id') === '', 'no link for a bad id');
const broken = { getItem() { throw new Error('closed'); }, setItem() { throw new Error('closed'); }, removeItem() { throw new Error('closed'); } };
ok(Church.resolve('?c=demo-other', broken, HOWICK).mode === 'pending' && Church.resolve('', broken, HOWICK).from === 'built-in', 'a private window (storage closed) still works');
ok(Church.param('?a=1&c=demo-other&b', 'c') === 'demo-other' && Church.param('?c', 'c') === '' && Church.param('', 'c') === null, 'reads ?c= from anywhere in the address');

/* ---------- before a second church can be saved on a device (docs/ROADMAP.md; step 19.1) ---------- */
const H = 'church-hub-7ec02', O = 'demo-other', T = 'stmarks-7k2p', MAIL = 'tim.jacobs@example.com', DAY = 864e5, T0 = Date.UTC(2027, 0, 4, 8);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const list = (...paths) => JSON.stringify(paths.map(p => ({ path: p, mine: {}, at: '2027-01-04 08:00' })));
const NONE = { mode: 'none', config: null, projectId: '', from: '' }, PENDING = { mode: 'pending', config: null, projectId: O, from: '' };
const page = (cfg, from) => ({ mode: 'live', config: cfg, projectId: cfg.projectId, from: from || 'device' });
/** The same stand-in, full: nothing (or only what `may` allows) can be written; reading and removing still work. */
const full = (st, may) => ({ getItem: st.getItem, removeItem: st.removeItem, key: st.key, get length() { return st.length; }, dump: st.dump,
  setItem: (k, v) => { if (!may || !may(k)) throw new Error('QuotaExceededError'); st.setItem(k, v); } });
const OLD = { ['church_hub_waiting:' + MAIL]: list('blockouts/b1'), ['church_hub_who:' + MAIL]: 'p14', church_hub_stamps: '1' };
const DEMO = { church_hub_demo_v1: '{}', 'church_hub_late:demo:p14': '["d1"]', 'church_hub_notes:demo:p14': '{}' };
const DEVICE = { church_hub_shared_computer: '1', church_hub_pref_theme: '{}', church_hub_pref_updateCheck: '2027-01-04', church_hub_biolock: '{}' };
const kept = (st, names) => Object.keys(names).every(k => st.getItem(k) === names[k]);

console.log('Old names on the device, and saving a church (point 5)');
ok(Church.hasOldNames(mem(OLD)) && Church.hasOldNames(mem({ church_hub_stamps: '1' })), 'names from before 0.160.15 are seen');
ok(!Church.hasOldNames(mem(Object.assign({ ['church_hub_waiting:' + H + ':' + MAIL]: '[]', ['church_hub_stamps:' + H]: '1' }, DEMO, DEVICE))), 'this version’s names, the demo’s and the whole device’s are not old names');
ok(!Church.hasOldNames(mem()) && !Church.hasOldNames(broken) && !Church.hasOldNames(null), 'an empty device, a private window: none');
s = mem(OLD); let was = s.dump();
ok(Church.save(s, O, OTHER) === false && same(s.dump(), was), 'old names and nobody knows whose: nothing saved, false');
let f = full(s); Church.oldKeysOwner(f, '');
ok(s.getItem('church_hub_keys_owner') === null && Church.save(f, O, OTHER) === false && same(s.dump(), was), 'a full device, where whose they are couldn’t be written down: the same');
Church.oldKeysOwner(s, '');
ok(Church.save(s, O, OTHER) && Church.current(s) === O && kept(s, OLD), 'written down at a later opening: the church is saved, the old names stay');
ok(s.getItem('church_hub_keys_owner') === '@built-in', '…and without the built-in id the owner stays as it was');
ok(Church.save(mem(), O, OTHER) && Church.save(mem(Object.assign({}, DEMO, DEVICE)), O, OTHER), 'no old names: saved as before');
s = mem(Object.assign({ church_hub_keys_owner: '@built-in' }, OLD)); Church.save(s, O, OTHER, H);
ok(s.getItem('church_hub_keys_owner') === H, 'the built-in church’s id is written down in place of "@built-in"');
ok(Church.moveOldKeys(s, O, page(OTHER)) === 0 && Church.moveOldKeys(s, H, NONE) === 3 && s.getItem('church_hub_waiting:' + H + ':' + MAIL) === OLD['church_hub_waiting:' + MAIL], '…so the old names still move to the built-in church, and only there');
s = mem(Object.assign({ church_hub_keys_owner: T }, OLD)); Church.save(s, O, OTHER, H);
ok(s.getItem('church_hub_keys_owner') === T, 'an owner that is already a church never changes');

console.log('Old names whose church is never opened again (point 4)');
const waitingFor = owner => mem(Object.assign({ church_hub_keys_owner: owner }, OLD, DEMO, DEVICE, { ['church_hub_waiting:' + O + ':' + MAIL]: list('people/p1'), ['church_hub_waiting:' + T + ':' + MAIL]: list('people/p2') }));
/** Open the page on these days (counted from T0); returns the day the names went, or null. */
const open = (st, pg, days) => { for (const d of days) if (Church.clearWaited(st, pg, T0 + d * DAY)) return d; return null; };
const every = (step, to) => { const a = []; for (let d = 0; d <= to; d += step) a.push(d); return a; };
s = waitingFor(H);
ok(open(s, page(OTHER), every(1, 56)) === null && kept(s, OLD), 'another church opened daily: after 56 days still there');
ok(Church.clearWaited(s, page(OTHER), T0 + 57 * DAY) === 3 && !Church.hasOldNames(s), 'on day 57 they are removed');
ok(kept(s, DEMO) && kept(s, DEVICE) && s.getItem('church_hub_waiting:' + O + ':' + MAIL) && s.getItem('church_hub_waiting:' + T + ':' + MAIL) && s.getItem('church_hub_keys_owner') === H, '…and nothing else: not this church’s names, another church’s, the demo’s or the device’s');
ok(s.getItem('church_hub_old_seen') === null, '…the note of the count goes too');
s = waitingFor(H);
ok(open(s, page(OTHER), every(1, 58 * 24).map(h => h / 24)) >= 57, 'opened every hour: still counted in whole days');
ok(open(waitingFor(H), page(OTHER), every(7, 100)) === 63, 'opened weekly: at the first opening after 56 days');
ok(open(waitingFor(H), page(OTHER), every(30, 400)) === 270, 'opened monthly: each gap counts for a week at most, so later');

console.log('A wrong clock never shortens it');
s = waitingFor(H);
ok(open(s, page(OTHER), [-3000, 0, 0.1]) === null && kept(s, OLD), 'first seen with the clock years behind, then put right: nothing removed');
ok(open(s, page(OTHER), every(1, 40)) === null, '…nor in the 40 days after');
s = waitingFor(H);
ok(open(s, page(OTHER), [0, 5000, 5000.2, 0.3]) === null && JSON.parse(s.getItem('church_hub_old_seen')).days === 0, 'the clock years ahead for a while: nothing removed, and the count starts again when it is put right');
s = waitingFor(H);
ok(open(s, page(OTHER), [].concat(...Array.from({ length: 60 }, (_, i) => [i % 2 ? 900 : 0]))) === null && kept(s, OLD), 'a clock that jumps back and forth sixty times: never');
[NaN, 0, -5, undefined].forEach(n => ok(Church.clearWaited(waitingFor(H), page(OTHER), n) === 0, '   no time (' + n + '): nothing'));
s = waitingFor(H); open(s, page(OTHER), every(1, 56));
s.setItem('church_hub_waiting:' + MAIL, list('blockouts/b1', 'messages/m2'));
ok(open(s, page(OTHER), [57, 58, 80, 100]) === null && JSON.parse(s.getItem('church_hub_waiting:' + MAIL)).length === 2, 'a change added to the old list on the last day: the count starts again');
['not json', '{}', '[]', '{"first":1,"last":0,"days":99}', '{"first":1,"last":2,"days":99}', 'null'].forEach(v => {
  s = waitingFor(H); s.setItem('church_hub_old_seen', v);
  ok(Church.clearWaited(s, page(OTHER), T0) === 0 && kept(s, OLD), '   a damaged note (' + v + ') starts the count again');
});

console.log('Never for the church this page talks to');
const LONG = every(1, 200);
ok(open(waitingFor(O), page(OTHER), LONG) === null, 'their own church’s page: never');
[['none', NONE], ['pending', PENDING], ['"built-in"', page(HOWICK, 'built-in')], ['demo', { mode: 'demo', config: null, projectId: '', from: '' }], ['no page', null]]
  .forEach(([what, pg]) => ok(open(waitingFor(O), pg, LONG) === null && open(waitingFor('@built-in'), pg, LONG) === null, '   page “' + what + '”: never'));
ok(open(waitingFor('@built-in'), page(HOWICK), LONG) === null && open(waitingFor('@built-in'), page(OTHER), LONG) === null, '"@built-in" with no id known: it could be this very church, so never');
s = waitingFor(H); open(s, page(OTHER), every(1, 56)); Church.clearWaited(s, NONE, T0 + 56.5 * DAY);
ok(s.getItem('church_hub_old_seen') === null && open(s, page(OTHER), every(1, 56).map(d => d + 57)) === null, 'their church (or perhaps it) opened in between: the count starts again');
s = waitingFor(H); open(s, page(OTHER), every(1, 56)); was = s.dump(); Church.clearWaited(s, { mode: 'demo' }, T0 + 57 * DAY);
ok(same(s.dump(), was), 'the demo opened in between: nothing changes, the count neither');
s = waitingFor(H); s.removeItem('church_hub_keys_owner');
ok(open(s, page(OTHER), LONG) === null, 'nobody knows whose they are: never');
s = waitingFor(H);
ok(open(full(s), page(OTHER), LONG) === null && kept(s, OLD), 'a full device: the count can’t be kept, so nothing is removed');
ok(Church.clearWaited(broken, page(OTHER), T0) === 0 && Church.clearWaited(null, page(OTHER), T0) === 0, 'a private window: nothing, no error');

console.log('Clearing old names at a sign-out');
s = waitingFor(H); s.setItem('church_hub_old_seen', '{}');
ok(Church.clearOld(s) === 3 && !Church.hasOldNames(s) && s.getItem('church_hub_old_seen') === null, 'every old name goes, and the note of the count');
ok(kept(s, DEMO) && kept(s, DEVICE) && s.getItem('church_hub_waiting:' + O + ':' + MAIL) && s.getItem('church_hub_waiting:' + T + ':' + MAIL), '…the demo’s, the device’s and names that carry a church stay');
ok(Church.clearOld(s) === 0 && Church.clearOld(mem()) === 0 && Church.clearOld(broken) === 0 && Church.clearOld(null) === 0, 'nothing to clear, a private window: 0');
s = mem(OLD);
ok(Church.clearOld(full(s)) === 3 && s.length === 0, 'a full device: removing still works');
s = waitingFor(H);
ok(Church.clearOld(s, true) === 2 && s.getItem('church_hub_waiting:' + MAIL) === OLD['church_hub_waiting:' + MAIL] && s.getItem('church_hub_who:' + MAIL) === null, 'keepWaiting (someone’s own phone): changes never sent stay, the rest goes');

console.log('The other churches’ names (point 3, for the shared-computer tick)');
const both = {}; Church.PER_CHURCH.forEach(b => [H, O, T].forEach(id => { both[Church.key(b, id) + (/:$/.test(b) ? MAIL : '')] = id; }));
s = mem(Object.assign({ ['church_hub_church:' + O]: JSON.stringify(OTHER), church_hub_current: O, church_hub_keys_owner: H }, both, OLD, DEMO, DEVICE));
const rest = Church.others(s, H);
ok(rest.length === 2 * Church.PER_CHURCH.length && rest.every(k => both[k] === O || both[k] === T), 'every kind of name, for both other churches (' + rest.length + ')');
was = s.dump();
ok(['', 'Bad id', undefined].every(id => Church.others(s, id).length === 0 && Church.wipeOthers(s, id) === 0) && same(s.dump(), was), 'this church not known: none, and nothing removed');
ok(Church.wipeOthers(s, H) === rest.length && Church.others(s, H).length === 0, 'removed, and it says how many');
ok(Object.keys(both).filter(k => both[k] === H).every(k => s.getItem(k) === H) && kept(s, OLD) && kept(s, DEMO) && kept(s, DEVICE) && Church.current(s) === O, '…this church’s own, old names, the demo’s, the device’s and the saved connections stay');
s = mem({ 'church_hub_waiting:abc-def:x@y.org': '[]', 'church_hub_waiting:abc-def-2:x@y.org': '[]', 'church_hub_stamps:abc-def-2': '1', 'church_hub_pref_historyTidy:abc-def': '1' });
ok(Church.others(s, 'abc-def').sort().join() === 'church_hub_stamps:abc-def-2,church_hub_waiting:abc-def-2:x@y.org', 'one id that begins with another is another church');
ok(Church.others(mem({ 'church_hub_waiting:27821234567-1@pin.church-hub.invalid': '[]' }), H).length === 0, 'a number-and-PIN sign-in is not taken for a church');
ok(Church.wipeOthers(broken, H) === 0 && Church.wipeOthers(null, H) === 0 && Church.others(broken, H).length === 0, 'a private window: 0');

console.log('Saving a church on a full device (read of step 19.1, finding 2)');
/** Room for everything but these names. */
const noRoom = (st, names) => ({ getItem: st.getItem, removeItem: st.removeItem, key: st.key, get length() { return st.length; },
  setItem: (k, v) => { if (names.indexOf(k) >= 0) throw new Error('full'); st.setItem(k, v); } });
s = mem();
ok(Church.save(noRoom(s, ['church_hub_church:' + O]), O, OTHER) === false && s.length === 0, 'no room for the connection: false, and nothing is left');
ok(Church.save(noRoom(s, ['church_hub_current']), O, OTHER) === false && s.length === 0, 'no room for “this device’s church”: false, and the connection is taken away again');
s = mem({ ['church_hub_church:' + O]: JSON.stringify(Object.assign({}, OTHER, { appId: 'older' })), church_hub_current: T }); was = s.dump();
ok(Church.save(noRoom(s, ['church_hub_current']), O, OTHER) === false && same(s.dump(), was), '…a church saved before keeps the connection it had');
ok(Church.save(broken, O, OTHER) === false && Church.save(null, O, OTHER) === false, 'a private window: false');

console.log('A damaged count (read of step 19.1, finding 1)');
['"days":"50"', '"days":null', '"days":[50]'].forEach(bad => {
  s = waitingFor(H); open(s, page(OTHER), every(1, 50));
  s.setItem('church_hub_old_seen', s.getItem('church_hub_old_seen').replace(/"days":[\d.]+/, bad));
  ok(open(s, page(OTHER), every(1, 52).map(d => d + 50)) === null && Church.hasOldNames(s), bad + ': the count starts again, nothing is removed early');
});

console.log('Signing the other churches out (the shared-computer tick)');
s = mem(Object.assign({}, DEMO, DEVICE, { church_hub_keys_owner: '@built-in', ['church_hub_offline_owner:' + H]: MAIL })); was = s.dump();
Church.askLeave(s, H, NONE);
ok(same(s.dump(), was) && Church.known(s, H).length === 0 && !Church.mustLeave(s, H), 'a device that only ever used the built-in church: no note, no other church, nobody signed out');
s.setItem('church_hub_offline_owner:' + O, MAIL); s.setItem('church_hub_church:' + T, JSON.stringify(THIRD));
ok(Church.known(s, H).sort().join() === [O, T].sort().join() && Church.known(s, O).sort().join() === [H, T].sort().join(), 'the churches known here: those with names kept, and those remembered');
Church.askLeave(s, H, NONE);
ok(!Church.mustLeave(s, H) && Church.mustLeave(s, O) && Church.mustLeave(s, T), 'ticked on the built-in church’s page: every other church must sign out, this one not');
Church.left(s, O);
ok(!Church.mustLeave(s, O) && Church.mustLeave(s, T) && !Church.mustLeave(s, H), 'one has: the other must still');
Church.askLeave(s, O, page(OTHER));
ok(Church.mustLeave(s, H) && Church.mustLeave(s, T) && !Church.mustLeave(s, O), 'ticked again on another church’s page: asked afresh, the built-in church too');
Church.left(noRoom(s, ['church_hub_leave']), H);
ok(s.getItem('church_hub_leave') === null, 'no room to note it: the note goes, so nobody is signed out at every opening');
s = mem(); Church.askLeave(s, O, page(OTHER));
ok(Church.mustLeave(s, H), 'on a saved church’s page the built-in church can’t be seen: it is always asked');
s = mem({ church_hub_leave: 'not json' });
ok(!Church.mustLeave(s, H) && !Church.mustLeave(mem(), H) && !Church.mustLeave(broken, H) && !Church.mustLeave(null, H) && !Church.mustLeave(s, ''), 'no note, a damaged one, a private window: nobody is signed out');

console.log('In the browser');
const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'js', 'church.js'), 'utf8');
/** Load js/church.js as a page does; at: the device's clock. Returns the page's window. */
const load = (st, search, at) => { const w = { localStorage: st, location: { search: search || '' } };
  new Function('window', 'Date', src)(w, { now: () => at || T0 }); return w; };
// A phone that only ever used the built-in church: what this version leaves on it is what 0.160.15 left
s = mem(Object.assign({}, OLD, DEVICE)); was = s.dump();
LONG.forEach(d => load(s, '', T0 + d * DAY));
ok(same(s.dump(), Object.assign({}, was, { church_hub_keys_owner: '@built-in' })), 'only ever the built-in church, 200 days: nothing removed, nothing new but whose the old names are');
s = mem(DEVICE); LONG.forEach(d => load(s, d % 2 ? '?demo' : '', T0 + d * DAY));
ok(same(s.dump(), Object.assign({}, DEVICE, { church_hub_keys_owner: '@built-in' })), '…the same without old names, and with the demo in between');
s = mem(OLD); let w = load(s, '?demo'); w.CHURCH_HUB_FIREBASE = HOWICK;                       // firebase-config.js loads next
ok(w.Church.save(s, O, OTHER) && s.getItem('church_hub_keys_owner') === H, 'a church saved from a page on the built-in connection: the built-in id is written down');
ok(LONG.slice(0, 57).every(d => { load(s, '', T0 + d * DAY); return Church.hasOldNames(s); }), '…then only the other church is opened: 56 days still there');
load(s, '', T0 + 57 * DAY);
ok(!Church.hasOldNames(s) && Church.current(s) === O, '…and after that gone');
s = mem(Object.assign({ church_hub_keys_owner: '@built-in', ['church_hub_church:' + T]: JSON.stringify(THIRD), church_hub_current: T }, OLD));
w = load(s, ''); w.Church.save(s, O, OTHER);
ok(s.getItem('church_hub_keys_owner') === '@built-in', 'saved from a saved church’s page: its connection is never taken for the built-in one');
w = load(full(mem(OLD)), ''); w.CHURCH_HUB_FIREBASE = HOWICK;
ok(w.Church.save(w.localStorage, O, OTHER) === false, 'a full device: the page opens, the church is not saved');
ok(load(broken, '').CHURCH_HUB_CHURCH.mode === 'none' && load(undefined, '').CHURCH_HUB_CHURCH.mode === 'none', 'a private window: the page opens');

if (fails) { console.log('\n' + fails + ' failed'); process.exit(1); }
console.log('\nAll passed');
