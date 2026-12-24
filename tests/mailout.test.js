/* Tests for js/mailout.js (email to a group: who gets it, the lists, the daily plan, the robot's next step, the email itself).
 * Made-up people only. Run: node tests/mailout.test.js */
'use strict';
const I18n = require('../js/i18n.js');
require('../js/lang/st.js');
const X = require('../js/mailout.js'), StopLink = require('../js/stoplink.js');
let fails = 0;
function ok(value, what) { if (!value) { fails++; console.log('  ✗ ' + what); } else console.log('  ✓ ' + what); }
const same = (a, b, what) => ok(JSON.stringify(a) === JSON.stringify(b), what + (JSON.stringify(a) === JSON.stringify(b) ? '' : ': ' + JSON.stringify(a)));
const TODAY = '2026-12-24';
const P = (id, first, more) => Object.assign({ id: id, firstName: first, lastName: 'Made-up', category: 'Attender', familyRole: 'adult', active: true, email: id + '@example.org' }, more || {});

const people = [
  P('jack', 'Jack', { category: 'Church Partner', email: 'Home@example.org' }), P('ann', 'Annabel', { category: 'Church Partner', preferredName: 'Ann', email: 'home@example.org ' }),
  P('teen', 'Thabo', { birthDate: '2009-06-01' }),                          // 17, and nobody marked them as a child
  P('kid', 'Lily', { familyRole: 'child', email: '' }),
  P('no', 'Nomsa'),                                                          // took their agreement back
  P('rest', 'Ruth'), P('busy', 'Ben', { category: 'Church Partner' }), P('stopped', 'Sam'),
  P('boss', 'Bongani', { category: 'Staff', staff: { category: 'Pastor' } }),
  P('bad', 'Bella', { email: 'bella at example.org' }), P('none', 'Nic', { email: '' }),
  P('back', 'Bheki', { emailBounced: 'BACK@example.org' }), P('fixed', 'Fay', { emailBounced: 'old@example.org' }),
  P('died', 'Dora', { category: 'Deceased', active: false, deceasedAt: '2026-01-02' }), P('left', 'Leo', { category: 'Former member' }),
  P('bin', 'Bin', { binnedAt: '2026-12-01' }), P('merged', 'Mo', { mergedInto: 'busy' })
];
const agreedNot = { no: 1, kid: 1, teen: 1 }, weekly = { ann: 1 };
// one line of the consent register for each person and purpose, with its own key; busy's has none yet
const rec = {}; people.forEach((p, i) => { rec[p.id] = 'cmc' + (100 + i) + '.' + ('K' + i + 'x').padEnd(22, 'aB3_-'); });
const key = (id, purpose) => id === 'busy' || !rec[id] ? '' : purpose === 'Email' ? rec[id] : rec[id].replace('cmc', 'cwn');
const d = {
  key: key, rosterIds: ['rose'],
  people: people, today: TODAY,
  agreed: (id, purpose) => purpose === 'Email' ? !agreedNot[id] : purpose === 'Weekly Church Notices (via Email)' ? !!weekly[id] : false,
  teams: [{ id: 'music', name: 'Music' }, { id: 'door', name: 'Welcome' }],
  positions: [{ id: 'drums', teamId: 'music', name: 'Drums' }, { id: 'keys', teamId: 'music', name: 'Keys' }, { id: 'usher', teamId: 'door', name: 'Usher' }],
  skills: [
    { id: 's1', personId: 'rest', positionId: 'usher', frequency: 'break' }, { id: 's2', personId: 'busy', positionId: 'usher', frequency: 'weekly' },
    { id: 's3', personId: 'busy', positionId: 'drums', times: ['08:00'], at: { '08:00': 'monthly' }, pause: { '*': '' } }, { id: 's4', personId: 'jack', positionId: 'keys' },
    { id: 's5', personId: 'jack', positionId: 'keys', trainee: true }, { id: 's6', personId: 'ann', positionId: 'gone-position' }
  ],
  groups: [{ id: 'band', kind: 'lineup', teamId: 'music', name: 'Band A', memberIds: ['jack', 'busy', 'stopped'], seats: [{ id: 'jack', p: 'keys' }, { id: 'busy', p: 'drums' }, { id: 'stopped', p: 'drums' }] },
    { id: 'pair', name: 'Serving together', memberIds: ['jack', 'ann'] }],
  careGroups: [{ id: 'c1', name: 'Hilltop', memberIds: ['busy', 'ann', 'died'], leaderIds: ['busy'] }], lifeGroups: [{ id: 'l1', name: 'Tuesday', memberIds: ['teen', 'busy'] }],
  leaderBodies: [{ id: 'b1', name: 'Church Council', memberIds: ['boss'] }], msgGroups: [{ id: 'm1', name: 'Camp', memberIds: ['ann'], leaderIds: ['jack'] }],
  customGroups: [{ id: 'g1', name: 'Bakers', memberIds: ['ann', 'ann', 'no'] }], saved: [{ id: 'v1', name: 'New this year', ids: ['fixed', 'back', 'fixed'] }],
  guardians: [
    { id: 'k1', childId: 'teen', adultId: 'boss', relationship: 'Father', canConsent: true }, { id: 'k2', childId: 'teen', adultId: 'no', relationship: 'Mother', canConsent: true },
    { id: 'k3', childId: 'teen', adultId: 'rest', relationship: 'Trusted collector', canConsent: false }, { id: 'k4', childId: 'kid', adultId: 'jack', relationship: 'Father', canConsent: true },
    { id: 'k5', childId: 'kid', adultId: 'ann', relationship: 'Mother', canConsent: true }, { id: 'k6', childId: 'kid', name: 'Someone', phone: '000', canConsent: true }
  ]
};
const mem = (kind, id) => X.members({ kind: kind, id: id || '' }, d);

console.log('Who may send');
const boss = { manager: true, rosters: false }, rose = { manager: false, rosters: true }, both = { manager: true, rosters: true }, nobody = { manager: false, rosters: false };
ok(X.maySend(boss) && X.maySend(rose) && X.maySend(both) && !X.maySend(nobody) && !X.maySend(null) && !X.maySend({}) && !X.maySend({ manager: 'yes', rosters: 1 }), 'an Administrator, a Pastor or a Roster coordinator, nobody else');
ok(['serving', 'department', 'position', 'team'].every(k => X.mayChoose(rose, { kind: k })), 'a Roster coordinator may choose everyone who serves, a department, a position and a team');
ok(['partners', 'everyone', 'staff', 'care', 'life', 'leaders', 'group', 'custom', 'saved', 'people', '', undefined].every(k => !X.mayChoose(rose, { kind: k })) && !X.mayChoose(rose, null), 'and nothing else: not Church Partners, a Care Group or a saved search');
ok(X.mayChoose(boss, { kind: 'partners' }) && X.mayChoose(both, { kind: 'saved' }) && !X.mayChoose(boss, null) && !X.mayChoose(nobody, { kind: 'serving' }) && !X.mayChoose(null, { kind: 'serving' }), 'an Administrator or Pastor any group; anyone else none');

console.log('The groups');
const gs = X.groups(d), kinds = gs.map(g => g.kind);
same(kinds, ['partners', 'everyone', 'staff', 'serving', 'department', 'department', 'position', 'position', 'position', 'team', 'care', 'life', 'leaders', 'group', 'custom', 'saved'], 'every kind is offered, in order');
ok(gs.some(g => g.kind === 'team' && g.name === 'Band A' && g.under === 'Music') && !gs.some(g => g.id === 'pair'), 'a team stands under its department; "serving together" is not a group to email');
ok(gs.filter(g => g.own).length === 12 && gs.filter(g => !g.own).every(g => I18n.word('af', g.name)), 'the church’s own names are marked; the others have their words');
same(X.groups(d, rose).map(g => g.kind), ['serving', 'department', 'department', 'position', 'position', 'position', 'team'], 'a Roster coordinator is offered only the groups of people who serve');
ok(X.groups(d, boss).length === gs.length && X.groups(d, both).length === gs.length && !X.groups(d, nobody).length && !X.groups(d, null).length, 'an Administrator or Pastor every group; someone who may not send none');
ok(X.groups().length === 4 && X.members({ kind: 'nonsense' }, d).length === 0 && X.members(null, null).length === 0, 'nothing passed: only the four fixed groups, and nobody');
same(mem('partners'), ['jack', 'ann', 'busy'], 'Church Partners');
same(mem('staff'), ['boss'], 'staff');
same(mem('everyone'), ['jack', 'ann', 'no', 'rest', 'busy', 'stopped', 'boss', 'bad', 'none', 'back', 'fixed'], 'everyone who comes: adults still here – not the 17-year-old, the child, or anyone who died, left, is in the Bin or merged');
same(mem('serving'), ['rest', 'busy', 'jack'], 'everyone who serves, each once: someone on a break is in, someone who stopped is out');
same(mem('department', 'music'), ['busy', 'jack'], 'a department'); same(mem('position', 'usher'), ['rest', 'busy'], 'a position');
same(mem('team', 'band'), ['jack', 'busy'], 'a team: the seat of someone who stopped is empty'); same(mem('team', 'pair'), [], '"serving together" can’t be asked for as a team');
same(mem('care', 'c1'), ['busy', 'ann', 'died'], 'a Care Group'); same(mem('life', 'l1'), ['teen', 'busy'], 'a Midweek Group'); same(mem('leaders', 'b1'), ['boss'], 'a leadership group');
same(mem('group', 'm1'), ['ann', 'jack'], 'a message group, with its leaders'); same(mem('custom', 'g1'), ['ann', 'no'], 'an Administrator’s own group'); same(mem('saved', 'v1'), ['fixed', 'back'], 'a saved search');

console.log('What a Roster coordinator asked for');
const asked = (more, group) => Object.assign({ status: 'asked', by: 'rose', subject: 'The side door is closed', text: 'Please use the front.', group: Object.assign({ kind: 'position', id: 'usher', name: 'Usher' }, group || {}) }, more || {});
const askWhy = (more, group, dd) => { const a = X.askOk(asked(more, group), dd || d); return a.ok === !a.why ? a.why : 'mixed up'; };
same([askWhy(), askWhy({}, { kind: 'serving', id: '' }), askWhy({}, { kind: 'department', id: 'music' }), askWhy({}, { kind: 'team', id: 'band' })], ['', '', '', ''], 'people who serve: it may go');
same([askWhy({}, { kind: 'partners', id: '' }), askWhy({}, { kind: 'care', id: 'c1' }), askWhy({}, { kind: 'saved', id: 'v1' }), askWhy({ group: null }), askWhy({ kind: 'weekly' }), X.askOk(null, null).why], ['group', 'group', 'group', 'group', 'group', 'group'], 'any other group, whatever name it is given, and the weekly notices');
same([askWhy({}, { id: 'nothere' }), askWhy({}, { kind: 'team', id: 'pair' }), askWhy({}, { kind: 'department', id: 'usher' })], ['gone', 'gone', 'gone'], 'a group that is no longer there, or is of another kind');
same([askWhy({ by: 'jack' }), askWhy({ by: '' }), askWhy({}, {}, Object.assign({}, d, { rosterIds: undefined }))], ['who', 'who', 'who'], 'a sender who is not a Roster coordinator now');
same([askWhy({ subject: ' ' }), askWhy({ subject: undefined }), askWhy({ subject: 'x'.repeat(201) }), askWhy({ text: 'x'.repeat(20001) }), askWhy({ text: {} }), askWhy({ subject: 'x'.repeat(200), text: 'x'.repeat(20000) })], ['text', 'text', 'text', 'text', 'text', ''], 'no subject, or too long');
same([askWhy({ file: { size: 3 * 1024 * 1024 } }), askWhy({ file: { size: 3 * 1024 * 1024 + 1 } }), askWhy({ file: { name: 'roster.pdf' } }), askWhy({ file: null })], ['', 'file', 'file', ''], 'a file over 3 MB, or one that does not say how big it is');

console.log('Who gets it');
const all = X.audience(people.map(p => p.id), d);
same(all.to.map(x => x.i), ['jack', 'rest', 'busy', 'stopped', 'boss', 'fixed'], 'the people who agreed and have a working address');
same(all.out, { consent: ['no'], address: ['bad', 'none'], gone: ['died', 'left', 'bin', 'merged'], minor: ['teen', 'kid'], bounced: ['back'] }, 'everyone else is under one reason');
same(all.to[0], { i: 'jack', e: 'Home@example.org', n: 'Jack & Ann', k: rec.jack + '~' + rec.ann, also: ['ann'] }, 'a couple sharing an address: one email, both first names and both stop keys');
same(all.to[1], { i: 'rest', e: 'rest@example.org', n: 'Ruth', k: rec.rest }, 'anyone else: their own key, and nobody beside them');
same(all.shared, { jack: ['ann'] }, 'and who the other one is');
ok(all.to.length + 1 + Object.values(all.out).reduce((n, l) => n + l.length, 0) === people.length, 'nobody is lost or counted twice');
const three = X.audience(mem('serving').concat(mem('care', 'c1'), mem('partners')), d);
ok(three.to.filter(x => x.i === 'busy').length === 1, 'someone in three groups gets one email');
const wk = X.audience(['jack', 'ann', 'busy'], d, { purpose: 'Weekly Church Notices (via Email)' });
ok(wk.to.length === 1 && wk.to[0].i === 'ann' && wk.to[0].n === 'Ann' && wk.out.consent.join() === 'jack,busy', 'weekly notices: only those who chose them, whatever they said about Email');
same(X.audience(['jack', 'ghost'], Object.assign({}, d, { agreed: undefined })).out, { consent: ['jack'], address: [], gone: ['ghost'], minor: [], bounced: [] }, 'no answer about consent means no; an id nobody knows is gone');
ok(X.audience(['jack'], Object.assign({}, d, { agreed: () => 'maybe' })).to.length === 0, 'only a plain yes is a yes');
ok(!X.audience(['x'], { people: [P('x', 'Xola', { birthDate: '2008-12-25' })], agreed: () => true, today: TODAY }).to.length &&
  X.audience(['x'], { people: [P('x', 'Xola', { birthDate: '2008-12-24' })], agreed: () => true, today: TODAY }).to.length === 1, 'under 18 until the birthday itself, even when an agreement is recorded');
const par = X.audience(['teen', 'kid', 'busy'], d, { parents: true });
same(par.to.map(x => x.i + ':' + x.n), ['boss:Bongani', 'jack:Jack & Ann', 'busy:Ben'], 'to their parents instead: only those who may give consent and agreed – no trusted collector, not the parent who said no');
same(par.out.minor, [], 'and the children are not left out then');
ok(X.audience(['teen'], Object.assign({}, d, { guardians: [d.guardians[1]] }), { parents: true }).out.minor.join() === 'teen', 'a child none of whose parents can get it is still shown as left out');
ok(X.audience(['kid'], Object.assign({}, d, { people: people.map(p => p.id === 'kid' ? Object.assign({}, p, { active: false, category: 'Deceased' }) : p) }), { parents: true }).to.length === 0, 'the parents of a child who died are never written to');
ok(X.audience(['kid', 'jack'], d, { parents: true }).to.length === 1, 'a parent who is in the group too gets one email');
ok(X.audience(['teen'], d, { parents: true, who: rose }).out.minor.join() === 'teen' && !X.audience(['teen'], d, { parents: true, who: rose }).to.length && !X.audience(['teen'], d, { parents: true, who: null }).to.length && X.audience(['teen'], d, { parents: true, who: boss }).to.length === 1, 'never to the parents for a Roster coordinator');
console.log('The stop keys');
ok(wk.to[0].k === key('ann', 'Weekly Church Notices (via Email)') && wk.to[0].k !== rec.ann, 'the weekly notices carry the key of that choice, not of Email');
same(X.needKeys(people.map(p => p.id), d), ['busy'], 'who would get it and has no key yet; nobody who gets no email');
same(X.needKeys(['teen', 'jack', 'ann'], Object.assign({}, d, { key: undefined }), { parents: true }), ['boss', 'jack', 'ann'], 'the parents instead, and both of a couple');
ok(X.audience(['jack', 'ann'], Object.assign({}, d, { key: () => 'jack@example.org' })).to[0].k === '~', 'something that is not a key counts as none');
ok(X.sendable(all.to[0]) && X.sendable(all.to[1]) && !X.sendable(all.to[2]) && !X.sendable(null) && !X.sendable({ i: 'a', e: 'a@b.co' }), 'an entry without its key can’t be sent');
{
  const half = X.audience(['jack', 'ann'], Object.assign({}, d, { key: (id, p) => id === 'ann' ? '' : key(id, p) }));
  ok(half.to[0].k === rec.jack + '~' && !X.sendable(half.to[0]) && !X.sendable({ i: 'jack', k: rec.jack, also: ['ann'] }) && X.needKeys(['jack', 'ann'], Object.assign({}, d, { key: (id, p) => id === 'ann' ? '' : key(id, p) })).join() === 'ann', 'a couple of whom one has no key: not until both do');
}

console.log('Taking someone out of a waiting list');
{
  const list = all.to.slice(0, 2), before = JSON.stringify(list);
  same(X.without(list, 'ann', d), [{ i: 'jack', e: 'Home@example.org', n: 'Jack', k: rec.jack }, list[1]], 'one of a couple: the entry stays for the other');
  const left = X.without(list, 'jack', d); same(left, [{ i: 'ann', e: 'Home@example.org', n: 'Ann', k: rec.ann }, list[1]], 'also when it was in their name');
  ok(X.sendable(left[0]) && StopLink.parse(X.stopLink(left[0], {}, { site: 'https://app.example.org/' }).split('#')[1]).keys.length === 1, 'and its link then stops them for that one only');
  same(X.without(list, 'rest', d), [list[0]], 'an entry with nobody left goes'); ok(JSON.stringify(X.without(list, 'ghost', d)) === before && JSON.stringify(list) === before, 'someone who is not in it changes nothing, and the list passed is left as it was');
  const three = { i: 'jack', e: 'h@example.org', n: 'Jack & Ann & Ben', k: rec.jack + '~' + rec.ann + '~' + rec.rest, also: ['ann', 'rest'] };
  same(X.without([three], 'ann', d), [{ i: 'jack', e: 'h@example.org', n: 'Jack & Ruth', k: rec.jack + '~' + rec.rest, also: ['rest'] }], 'one of three'); same(X.without(null, 'x'), [], 'no list');
}
ok(['a@b.co', 'first.last+x@mail.example.co.za', 'o’neil@example.org'].every(X.address) && !['', null, 'a@b', '@b.co', 'a@@b.co', 'a b@c.co', 'a@b.co, c@d.co', 'a@b.co\nBcc: c@d.co', 'a@-b.co', '.a@b.co', 'a..b@c.co', '<a@b.co>'].some(X.address), 'what is shaped like one address, and what isn’t');

console.log('A Roster coordinator: the list of who may be emailed');
// here the 17-year-old agreed and has a key, so that only his age keeps him out; nobody marked him as a child
const dr = Object.assign({}, d, { agreed: (id, p) => p === 'Email' && (id === 'teen' || !agreedNot[id]) }), rl = X.roll(dr);
same(rl.k, { jack: rec.jack, ann: rec.ann, rest: rec.rest, stopped: rec.stopped, boss: rec.boss, fixed: rec.fixed }, 'only adults who agreed, have a working address and a stop key: not the 17-year-old, a withdrawn line, no or a bad address, one that came back, someone who died or left, or a line with no key');
same(rl.e, ['boss@example.org', 'fixed@example.org', 'home@example.org', 'rest@example.org', 'stopped@example.org'], 'their addresses in small letters, sorted; a couple’s once');
same(Object.keys(X.roll(Object.assign({}, dr, { key: (id, p) => id === 'jack' ? '' : key(id, p) })).k).includes('ann'), true, 'one of a couple has a key: that one is on it');
ok(!X.roll(Object.assign({}, dr, { key: (id, p) => id === 'jack' ? '' : key(id, p) })).k.jack, 'and the other is not');
same(X.roll({}), { k: {}, e: [] }, 'nothing passed: an empty list');
ok(X.sameRoll(rl, { e: rl.e.slice().reverse(), k: Object.fromEntries(Object.entries(rl.k).reverse()) }) && X.sameRoll(null, { k: {}, e: [] }) && X.sameRoll(undefined, null) && X.sameRoll({}, X.roll({})), 'the same whatever the order; a missing one is an empty one');
ok(!X.sameRoll(rl, null) && !X.sameRoll(rl, { k: rl.k, e: rl.e.slice(1) }) && !X.sameRoll(rl, { k: Object.assign({}, rl.k, { jack: rec.rest }), e: rl.e }) && !X.sameRoll({ k: {}, e: 'x' }, null), 'another key, a missing address or another shape is a difference');
console.log('A Roster coordinator: who gets hers');
{
  // her phone: cards without birth dates, no consent register; what is passed for them is never used
  const cards = people.map(p => { const c = Object.assign({}, p); delete c.birthDate; return c; });
  const hd = Object.assign({}, d, { people: cards, agreed: () => { throw new Error('used'); }, key: () => { throw new Error('used'); } });
  const got = X.byRoll(people.map(p => p.id), hd, rl), on = r => r.to.reduce((l, x) => l.concat(x.i, x.also || []), []).sort();
  same(on(got), Object.keys(rl.k).sort(), 'without birth dates: exactly the people on the list');
  same(got.to[0], all.to[0], 'an entry is the same as the office’s own'); ok(got.to.every(X.sendable) && Object.keys(got).join() === 'to,out,shared' && got.shared.jack.join() === 'ann', 'every one has its key, and the shape is that of audience');
  ok(got.out.consent.includes('teen') && got.out.consent.includes('busy') && !got.out.minor.includes('teen'), 'someone who isn’t on the list is only "not on it": her phone can’t tell why');
  same(on(X.byRoll(X.members({ kind: 'position', id: 'usher' }, hd), hd, rl)), ['rest'], 'of a position, those on the list');
  const moved = Object.assign({}, hd, { people: cards.map(p => p.id === 'rest' ? Object.assign({}, p, { email: 'new@example.org' }) : p) }), m = X.byRoll(['rest', 'boss'], moved, rl);
  ok(on(m).join() === 'boss' && m.out.address.join() === 'rest' && moved.people.find(p => p.id === 'rest').email === 'new@example.org', 'someone whose address changed since is left out, and their card is not touched');
  ok([undefined, null, {}, [], 'x', { k: rl.k }, { e: rl.e }, { k: [], e: rl.e }, { k: rl.k, e: 'home@example.org' }].every(r => !X.byRoll(people.map(p => p.id), hd, r).to.length), 'no list, or one of another shape: nobody');
  ok(!X.byRoll(['jack', 'constructor'], Object.assign({}, hd, { people: cards.concat(P('constructor', 'Con')) }), { k: { jack: 'jack' }, e: ['home@example.org', 'constructor@example.org'] }).to.length, 'something that is not a key counts as not on it');
  same([X.byRoll(['teen', 'kid'], hd, rl).to.length, X.byRoll(['teen', 'kid'], hd, rl, { parents: true }).to.length], [0, 0], 'never the parents');

  console.log('A Roster coordinator: the look just before sending');
  const line = (id, more) => { const k = StopLink.key(rec[id]); return { [k.id]: Object.assign({ purpose: 'Email', given: true, withdrawnAt: '', k: k.k }, more || {}) }; };
  const lines = Object.assign({}, ...Object.keys(rl.k).map(id => line(id))), before = JSON.stringify(got.to), look = (id, more) => X.stillOn(got.to, Object.assign({}, lines, line(id, more)), hd);
  same(X.stillOn(got.to, lines, hd), { to: got.to, off: [] }, 'nobody stopped: everyone stays');
  same(look('rest', { withdrawnAt: '2026-12-24' }), { to: got.to.filter(x => x.i !== 'rest'), off: ['rest'] }, 'a line that was withdrawn');
  const gap = Object.assign({}, lines); delete gap[StopLink.key(rec.boss).id];
  same(X.stillOn(got.to, gap, hd).off, ['boss'], 'a line that could not be read');
  same([look('rest', { k: 'z'.repeat(22) }).off, look('rest', { purpose: 'Photos' }).off, look('rest', { given: false }).off, look('rest', { given: 'yes' }).off], [['rest'], ['rest'], ['rest'], ['rest']], 'another key, another purpose, or not given');
  same(look('jack', { withdrawnAt: '2026-12-24' }).to[0], { i: 'ann', e: 'Home@example.org', n: 'Ann', k: rec.ann }, 'one of a couple stopped: the entry stays for the other');
  same(X.stillOn(got.to, null, hd).to, [], 'nothing could be read: nobody'); same(X.stillOn(null, lines, hd), { to: [], off: [] }, 'and no list'); ok(JSON.stringify(got.to) === before, 'the list passed is left as it was');
}

console.log('The lists and the plan');
const many = n => Array.from({ length: n }, (_, i) => ({ i: 'p' + i, e: 'p' + i + '@example.org', n: 'P' }));
same(X.lists(many(26)).map(l => l.length), [25, 1], '26 people are two lists'); ok(X.lists([]).length === 0 && X.lists(many(25)).length === 1, 'none, and exactly one');
same([undefined, {}, { mailDaily: 100 }, { mailDaily: '120' }, { mailDaily: 5 }, { mailDaily: 9000 }, { mailDaily: 'lots' }, { mailDaily: null }, { mailDaily: 0 }].map(X.cap), [300, 300, 100, 120, 50, 450, 300, 300, 50], 'the daily limit: 300, or what Settings says between 50 and 450');
same(X.plan(650, 300, 0), { today: 300, tomorrow: 300, after: 50, days: 3 }, '650 people at 300 a day');
same(X.plan(347, 300, 0), { today: 300, tomorrow: 47, after: 0, days: 2 }, '347: 300 today, 47 tomorrow'); same(X.plan(47, 300, 300), { today: 0, tomorrow: 47, after: 0, days: 2 }, 'nothing left today');
same(X.plan(100, 300, 240), { today: 50, tomorrow: 50, after: 0, days: 2 }, 'a list is never cut in two'); same(X.plan(100, 300, 0, 290), { today: 0, tomorrow: 100, after: 0, days: 2 }, 'earlier sends go first');
same(X.plan(0, 300, 0), { today: 0, tomorrow: 0, after: 0, days: 0 }, 'nobody'); ok(X.plan(30, 50, 300).tomorrow === 30, 'a limit lowered during the day only stops today');

console.log('A list as it is saved, and the robot’s checks');
{
  const doc = X.listDoc(all.to);
  same(doc, { list: all.to, e: ['home@example.org', 'rest@example.org', 'busy@example.org', 'stopped@example.org', 'boss@example.org', 'fixed@example.org'] }, 'the entries and, beside them, their addresses in small letters');
  same(X.listPeople(JSON.parse(JSON.stringify(doc))), { ok: all.to, bad: [] }, 'read back: every entry may be sent'); same(X.listDoc([{ e: 'A@b.co' }, { e: 'a@b.co ' }]).e, ['a@b.co'], 'each address once');
  same(X.listPeople({ list: doc.list.concat({ i: 'x', e: 'stranger@example.com', n: 'X' }, { i: 'y' }), e: doc.e }), { ok: all.to, bad: ['x', 'y'] }, 'an entry whose address the list doesn’t name is not');
  same([X.listPeople({ list: doc.list }), X.listPeople({ list: doc.list, e: doc.e.join() })].map(r => [r.ok.length, r.bad.length]), [[0, 6], [0, 6]], 'a list with no addresses beside it: none');
  same([X.listPeople(null), X.listDoc(null)], [{ ok: [], bad: [] }, { list: [], e: [] }], 'nothing');
  const w = { status: 'waiting' };
  same(X.nextList(w, [{ id: '0', n: 25 }, { id: '1', n: 26 }], 300), { act: 'broken', list: '1' }, 'a list of 26 is never sent, and is dealt with first'); same(X.nextList(w, [{ id: '1', n: 26 }], 0).act, 'broken', 'also when the day is full');
  same(X.nextList(Object.assign({}, w, X.started('0')), [{ id: '0', n: 25 }, { id: '1', n: 26 }], 300).list, '0', 'after the one that was broken off'); same(X.nextList({ status: 'stopped' }, [{ id: '1', n: 26 }], 300).act, 'nothing', 'and not of a send that was stopped');
  const f = size => ({ file: { name: 'roster.pdf', size: size } });
  ok(X.fileOk({}, 0) && !X.fileOk({}, 10) && !X.fileOk({}) && X.fileOk(null, 0), 'no attachment: only when nothing was read');
  ok(X.fileOk(f(1000), 1000) && !X.fileOk(f(1000), 999) && !X.fileOk(f(1000), 0) && !X.fileOk({ file: {} }, undefined) && !X.fileOk(f('1000'), 1000), 'an attachment: only the size the send says');
  ok(X.fileOk(f(X.FILE_MAX), X.FILE_MAX) && !X.fileOk(f(X.FILE_MAX + 1), X.FILE_MAX + 1), 'and never over 3 MB');
}

console.log('The robot');
ok(X.waiting({ status: 'waiting' }) && !X.waiting({ status: '' }) && !X.waiting(null), 'is anything waiting');
ok(X.leftToday({ days: { [TODAY]: 260 } }, {}, TODAY) === 40 && X.leftToday(null, {}, TODAY) === 300 && X.leftToday({ days: { [TODAY]: 400, '2026-12-23': 9 } }, {}, TODAY) === 0, 'how many may still go today');
same(X.open([{ id: 'b', status: 'waiting', createdAt: '2' }, { id: 'c', status: 'done', createdAt: '0' }, { id: 'a', status: 'sending', createdAt: '1' }, { id: 'e', status: 'stopped', createdAt: '0' }]).map(s => s.id), ['a', 'b'], 'the sends with work, oldest first');
ok(['asked', 'working', 'refused'].every(s => !X.open([{ id: 'x', status: s }]).length && X.nextList({ status: s, cur: '0' }, [{ id: '0', n: 1 }], 300).act === 'nothing' && !X.isDone({ status: s }, [])), 'one that is asked, being worked out or refused is not the robot’s business');
const send = { status: 'waiting', cur: '', sent: 0, fail: [] };
same(X.nextList(send, [{ id: '10', n: 5 }, { id: '2', n: 25 }], 300), { act: 'send', list: '2' }, 'the next list is the lowest number, not the first in the alphabet');
same(X.nextList(send, [{ id: '0', n: 25 }], 24).act, 'tomorrow', 'a list that doesn’t fit waits until tomorrow'); same(X.nextList(send, [{ id: '1', n: 1 }], 1).act, 'send', 'one that just fits goes');
ok(X.nextList(send, [{ id: '0' }], 24).act === 'tomorrow', 'a list whose size isn’t known counts as full');
ok(X.nextList({ status: 'stopped' }, [{ id: '0', n: 1 }], 300).act === 'nothing' && X.nextList({ status: 'done' }, [], 300).act === 'nothing' && X.nextList(null, [], 300).act === 'nothing', 'a stopped or finished send is left alone');
const cur = Object.assign({}, send, X.started('0'));
same(X.nextList(cur, [{ id: '0', n: 25 }, { id: '1', n: 1 }], 300), { act: 'broken', list: '0' }, 'a list written down that still exists was broken off, also list 0');
same(X.nextList(cur, [{ id: '0', n: 25 }], 0).act, 'broken', 'and is dealt with even when the day is full');
const br = X.broken({ fail: ['?p0'] }, [{ i: 'p0' }, { i: 'p1' }]); same(br, { fail: ['?p0', '?p1'], cur: '' }, 'its people "may not have received it", each once');
same(X.nextList(Object.assign({}, cur, br), [{ id: '1', n: 1 }], 300), { act: 'send', list: '1' }, 'and the next list goes');
same(X.sentList({ sent: 25, fail: ['a'], days: { '2026-12-23': 25 } }, many(3), ['p1'], TODAY), { sent: 27, fail: ['a', 'p1'], days: { '2026-12-23': 25, [TODAY]: 2 }, cur: '' }, 'after a list: added up, with who Gmail refused');
ok(X.isDone(cur, []) && !X.isDone(cur, [{ id: '1', n: 1 }]) && !X.isDone({ status: 'stopped' }, []) && X.finished().status === 'done', 'a send is done when no list is left');
same(X.dayAfter({ status: 'waiting', days: { [TODAY]: 100 } }, TODAY, 50, false), { status: '', days: { [TODAY]: 150 } }, 'the day’s count');
ok(Object.keys(X.dayAfter({ days: Object.fromEntries(Array.from({ length: 20 }, (_, i) => ['2026-11-' + String(i + 1).padStart(2, '0'), 1])) }, TODAY, 1, true).days).length === 14, 'only the last 14 days are kept');
{
  const D = (v) => ({ days: { [TODAY]: v } });
  ok(['many', '12', null, {}, [], true, NaN, Infinity, -5].every(v => X.leftToday(D(v), {}, TODAY) === 0 && X.leftToday(D(v), { mailDaily: 450 }, TODAY) === 0) && ['x', 7, [], null].every(v => X.leftToday({ days: v }, {}, TODAY) === 0), 'a day’s count that isn’t a number is a full day');
  ok(X.leftToday({}, {}, TODAY) === 300 && X.leftToday({ days: {} }, {}, TODAY) === 300 && X.leftToday(D(0), {}, TODAY) === 300, 'no count yet: nothing has gone');
  ok(['many', null, -5].every(v => { const d = X.dayAfter(D(v), TODAY, 25, false); return typeof d.days[TODAY] === 'number' && X.leftToday(d, { mailDaily: 450 }, TODAY) === 0; }) && X.leftToday(X.dayAfter({ days: 'x' }, TODAY, 0, false), {}, TODAY) === 0, '…and stays full once more is counted');
  const later = Object.fromEntries(Array.from({ length: 14 }, (_, i) => ['2099-01-' + String(i + 1).padStart(2, '0'), 1]));
  same(X.dayAfter({ days: Object.assign({ '2026-12-23': 9 }, later) }, TODAY, 25, false).days, { '2026-12-23': 9, [TODAY]: 25 }, 'days later than today are dropped first, so today’s count is always kept');
}
{
  const l = [{ i: 'a' }, { i: 'b', also: ['c'] }, { i: 'd' }, { i: 'e' }], s0 = { status: 'sending', cur: '2', sent: 1, fail: ['z'] };
  const r = Object.assign({}, s0, X.restList(s0, '2', l.slice(0, 2), ['b'], TODAY));
  same([r.sent, r.fail, r.days, r.status], [2, ['z', 'b'], { [TODAY]: 1 }, 'sending'], 'a list that rests: those who were tried are counted');
  same([X.undone(r, '2', l), X.undone(r, '2', [{ i: 'c' }, { i: 'e' }, {}]), X.undone(r, '3', l).length], [l.slice(2), [{ i: 'e' }], 4], '…and are left out next time, also when a shared entry changed; other lists are whole');
  same([X.nextList(r, [{ id: '1', n: 9 }, { id: '2', n: 2 }], 99), X.nextList(r, [{ id: '3', n: 9 }], 99)], [{ act: 'send', list: '2' }, { act: 'send', list: '3' }], 'it goes on with that list first, if it is still there');
  const on = Object.assign({}, r, X.started('2', r));
  ok(X.nextList(on, [{ id: '2', n: 2 }], 99).act === 'broken' && X.begun(on, '2') && !X.begun(r, '2') && X.undone(on, '2', l).length === 2, 'claimed again and broken off: never sent again, and who was tried before is still known');
  const twice = X.restList(on, '2', [l[2]], [], TODAY); same(X.undone(twice, '2', l), [l[3]], 'it may rest more than once');
  ok(X.broken(r, [{ i: 'q' }]).cur === r.cur && X.broken(on, [l[2]]).cur === '' && X.started('3', r).cur === '3' && X.started('2').cur === '2', 'a list that is too long doesn’t wipe out what is known of the one that rests');
}
{
  const l = [{ i: 'a' }, { i: 'b', also: ['c'] }, { i: 'd' }], rest = { status: 'sending', cur: '["2",["a"],"rest"]', sent: 1, days: { [TODAY]: 1 }, fail: ['a'] }, on = Object.assign({}, rest, X.started('2', rest));
  ok(X.rests(rest) && [on, { status: 'sending', cur: '2' }, { status: 'sending', cur: '' }, Object.assign({}, rest, { status: 'stopped' }), {}, null].every(s => !X.rests(s)), 'does a send rest? Only while it is being sent, and between two runs');
  const w = X.setAside(on, '2', [], TODAY), s = Object.assign({}, on, w);
  same(w, { fail: ['a', '!away'], cur: rest.cur, status: 'stopped' }, 'set aside: stopped, with its reason, and only fields the robot may write');
  same([X.undone(s, '2', l), X.open([s]), X.nextList(s, [{ id: '2', n: 2 }], 99).act], [l.slice(1), [], 'nothing'], 'who was tried before stays known; the robot leaves it alone');
  same(X.undone(Object.assign({}, on, X.setAside(on, '2', [l[1]], TODAY)), '2', l), [l[2]], 'someone whose connection broke is not among the rest');
  same(X.setAside(Object.assign({}, on, { status: 'stopped' }), '2', [], TODAY), { fail: ['a'], cur: rest.cur }, 'stopped by the office meanwhile: no reason of the robot’s is added');
}
// a whole run: 650 people over three days, the first run breaking off in the middle of a list
{
  const lists = {}; X.lists(many(650)).forEach((l, i) => { lists[i] = l; });
  let s = { status: 'waiting' }, day = { status: 'waiting' }; const got = {}, perDay = [];
  for (const date of ['2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27']) for (let run = 0; run < 2; run++) {
    if (!X.waiting(day)) continue;
    let left = X.leftToday(day, {}, date), n = 0, guard = 0;
    for (;;) {
      if (++guard > 99) { ok(false, 'the robot never goes round for ever'); break; }
      const next = X.nextList(s, Object.keys(lists).map(id => ({ id: id, n: lists[id].length })), left), l = lists[next.list];
      if (next.act === 'send') {
        s = Object.assign({}, s, X.started(next.list));
        if (date === '2026-12-24' && run === 0 && next.list === '3') { l.slice(0, 9).forEach(x => { got[x.i] = (got[x.i] || 0) + 1; }); break; }   // the machine stops
        l.forEach(x => { got[x.i] = (got[x.i] || 0) + 1; }); s = Object.assign({}, s, X.sentList(s, l, [], date));
      } else if (next.act === 'broken') s = Object.assign({}, s, X.broken(s, l));
      else { if (next.act === 'done') s = Object.assign({}, s, X.finished()); break; }
      delete lists[next.list]; left -= l.length; n += l.length;
    }
    day = X.dayAfter(day, date, n, X.open([s]).length > 0); perDay.push(n);
  }
  ok(Object.values(got).every(n => n === 1), 'a run that breaks off: nobody ever gets it twice');
  ok(s.status === 'done' && s.sent === 625 && s.fail.length === 25 && s.fail.every(x => x[0] === '?') && s.sent + s.fail.length === 650, 'and everyone is accounted for: 625 sent, 25 "may not have received it"');
  ok(day.status === '' && Object.values(day.days).every(n => n <= 300) && Object.keys(day.days).length === 3, 'never more than 300 on a day, finished on the third');
}

console.log('The email');
const T = lang => (s, v) => String(I18n.word(lang, s) || s).replace(/\{(\w+)\}/g, (m, k) => v && k in v ? v[k] : m);
const church = { name: 'Hill & Dale Church', email: 'office@example.org', site: 'https://app.example.org/' };
const S = { subject: 'News for {firstName}', text: '# Camp\n\nDear {firstName},\n\n**Bring** a hat: https://example.org/a__b__c\n- tea' };
const en = X.message(S, all.to[0], T('en'), church), afS = Object.assign({ lang: 'af' }, S), af = X.message(afS, all.to[0], T('af'), church);
const link = X.stopLink(all.to[0], S, church), alone = X.message(S, all.to[1], T('en'), church);
ok(en.to === 'Home@example.org' && en.subject === 'News for Jack & Ann', 'to one person, the name in the subject');
ok(en.text.startsWith('Camp\n\nDear Jack & Ann,\n\nBring a hat: https://example.org/a__b__c\n- tea') && !/\{|\*\*/.test(en.text), 'the plain text: names filled in, marks taken away, links left alone');
ok(en.html.includes('<b>Bring</b>') && en.html.includes('Dear Jack &amp; Ann,') && en.html.includes('<li>tea</li>') && en.html.includes('Hill &amp; Dale Church'), 'the formatted text');
ok([en.text, en.html.replace(/&amp;/g, '&')].every(x => ['Sent by Hill & Dale Church. Write to the church office: office@example.org', 'because you agreed to get emails from Hill & Dale Church', 'To stop these emails, open this link and tap the button:', 'for everyone who uses this email address', 'open Me and tap Change my choices', 'one more may still reach you in the next two days'].every(l => x.includes(l))), 'who sent it, why they got it and how to stop, in both');
ok(!alone.text.includes('everyone who uses this email address') && alone.text.includes('open this link'), 'the line about a shared address only where it is shared');
same(StopLink.parse(link.split('#')[1]), { kind: 'e', lang: 'en', keys: [rec.jack, rec.ann].map(StopLink.key) }, 'the link of a couple stops the emails for both');
ok(en.text.split('\n').filter(l => l === link).length === 1 && en.html.includes('<a href="' + link + '">Stop these emails</a>') && !en.html.replace('href="' + link, '').includes(link), 'the link as it is in the plain text, on a line of its own; behind "Stop these emails" in the formatted text');
ok(!en.text.includes('usher') && !JSON.stringify(X.message(Object.assign({ group: { kind: 'position', id: 'usher', name: 'Secret group' } }, S), all.to[0], T('en'), church)).includes('Secret group'), 'the email never names the group');
ok(af.text.split(I18n.word('af', X.WORDS.stop)).length === 2 && af.text.split(X.WORDS.stop).length === 2 && en.text.split(X.WORDS.stop).length === 2, 'an Afrikaans sender: the last lines in Afrikaans and in English; an English one: once');
ok(af.html.includes('>Stop hierdie e-posse</a>') && af.html.includes('>Stop these emails</a>') && StopLink.parse(X.stopLink(all.to[0], afS, church).split('#')[1]).lang === 'af', 'and the page opens in the sender’s language');
['en', 'af', 'zu', 'xh', 'st'].forEach(l => {
  const t = l === 'en' ? (s, v) => String(s).replace(/\{(\w+)\}/g, (m, k) => v && k in v ? v[k] : m) : T(l), v = { church: church.name, email: church.email }, w = X.WORDS, s = Object.assign({ lang: l }, S), lk = X.stopLink(all.to[0], s, church);
  same(X.lastLines(s, l === 'en' ? null : t, church, all.to[0]), [[t(w.from, v), t(w.why, v)], [t(w.stop), lk, t(w.shared)], [t(w.app), t(w.days)]], I18n.name(l) + ': the last lines');
  ok(X.message(s, all.to[0], t, church).text.includes([t(w.from, v), t(w.why, v), '', t(w.stop), lk, t(w.shared), '', t(w.app), t(w.days)].join('\n')), I18n.name(l) + ': and so in the email');
});
ok(X.message(Object.assign({ kind: 'weekly' }, S), all.to[0], null, church).text.includes('you chose to get the weekly notices'), 'the weekly notices say so');
ok(StopLink.parse(X.stopLink(wk.to[0], { kind: 'weekly' }, church).split('#')[1]).kind === 'w', 'and their link stops the weekly notices only');
ok(en.headers['Reply-To'] === 'office@example.org' && en.headers['List-Unsubscribe'] === '<' + link + '>' && Object.keys(en.headers).length === 2, 'replies go to the office; List-Unsubscribe is the link and nothing else, and there is no List-Unsubscribe-Post');
ok([en, af, alone, X.message(Object.assign({ kind: 'weekly' }, S), wk.to[0], T('st'), church)].every(m => !/STOP|mailto/.test(JSON.stringify(m))), 'nobody is asked to reply STOP, and there is no mailto anywhere');
const bad = X.message(S, all.to[0], null, { name: 'X', email: 'office@example.org\nBcc: a@b.co', site: church.site });
same(Object.keys(bad.headers), ['List-Unsubscribe'], 'an address that isn’t one makes no header'); ok(bad.text.includes('\nSent by X.\n') && !bad.text.includes('Bcc'), 'nor a line: then only who sent it');
ok(X.message(S, all.to[2], null, church) === null && X.message(S, null, null, church) === null, 'an entry with no key gives no message');
ok([undefined, '', 'http://app.example.org/', 'https://app.example.org/>\nBcc: a@b.co'].every(x => X.message(S, all.to[0], null, Object.assign({}, church, { site: x })) === null) && X.message(S, all.to[0], null, null) === null, 'nor does a church without a usable site address: every email carries its link');
ok(X.stopLink(all.to[0], S, Object.assign({ id: 'hill-church-1' }, church)).startsWith('https://app.example.org/stop.html?c=hill-church-1#e/'), 'the link names the church when its links do');
const evil = X.message({ subject: 'Hi\r\nBcc: a@b.co {firstName}', text: '{firstName} $& <script>x</script>' }, { i: 'e', e: 'e@example.org', n: '<img src=x>\n$1 https://bad.example', k: rec.rest }, null, church);
ok(!/[\r\n]/.test(evil.subject) && !evil.html.includes('<img') && !evil.html.includes('<script') && evil.html.split('href').length === 2 && evil.html.includes('href="' + X.stopLink(all.to[1], {}, church) + '"') && evil.text.startsWith('<img src=x> $1 https://bad.example $& <script>'), 'nothing in a name or a subject can add a header, a tag or a link');
ok(X.message({ text: 'Dear {firstName}' }, { i: 'a', e: 'a@b.co', n: '', k: rec.rest }, T('af'), church).text.startsWith('Dear vriend'), 'no first name: "friend"');
{
  const m = X.message({ subject: '{firstName}', text: 'Dear {firstName}!' }, { i: 'a', e: 'a@b.co', n: 'é'.repeat(200), k: rec.rest }, null, church);
  ok(m.subject === 'é'.repeat(80) && m.text.startsWith('Dear ' + 'é'.repeat(80) + '!') && m.html.includes('é'.repeat(80) + '!') && !m.html.includes('é'.repeat(81)), 'a very long first name is cut at 80 letters');
}

console.log('The church office’s copy');
{
  const hs = { rc: true, byName: 'Rose\nMade-up', n: 21, group: { kind: 'position', name: 'Usher' }, subject: 'Hi {firstName}\r\nBcc: a@b.co', text: 'Dear {firstName},\n\n**Bring** a hat' }, c = X.copy(hs, church, null);
  same(c, { to: 'office@example.org', subject: 'Copy for the church office: Hi {firstName} Bcc: a@b.co', text: 'Rose Made-up is sending this email. People: 21. Group: Usher.\n\nDear {firstName},\n\nBring a hat\n\n' + X.WORDS.copyWhy + '\n' }, 'who sends it, to how many, which group, the text as it is, and why the office gets it');
  ok(!/https?:|stop\.html/.test(JSON.stringify(c)), 'no link in it');
  ok(X.hers(hs) && ![null, {}, { rc: 'true' }, { rc: 1 }].some(X.hers), 'hers only with the database’s own mark');
  ok(X.copy(Object.assign({}, hs, { rc: undefined }), church, null) === null && X.copy(null, church, null) === null, 'none of an Administrator’s or Pastor’s');
  ok([null, {}, { email: '' }, { email: 'office@example.org\nBcc: a@b.co' }].every(x => X.copy(hs, x, null) === null), 'none without a usable office address');
  ok(X.copy(Object.assign({}, hs, { byName: ' ' }), church, null).text.startsWith('A Roster coordinator is sending') && X.copy(Object.assign({}, hs, { byName: 'x'.repeat(200) }), church, null).text.startsWith('x'.repeat(80) + ' is'), 'no name: "A Roster coordinator"; a long one is cut at 80 letters');
  ok(X.copy({ rc: true }, church, null).text.includes('People: ?. Group: ?.'), 'what the send doesn’t say is shown as "?"');
  ['en', 'af', 'zu', 'xh', 'st'].forEach(l => {
    const t = l === 'en' ? null : T(l), say = (s, v) => (t || T('en'))(s, v), x = X.copy(Object.assign({}, hs, { byName: '', group: { kind: 'serving', name: 'Everyone who serves' } }), church, t);
    ok(x.subject.startsWith(say(X.WORDS.copySubject, { subject: 'Hi' })) && x.text.startsWith(say(X.WORDS.copyFrom, { name: say(X.WORDS.copyWho), n: 21, group: say(X.WORDS.serving) }) + '\n\n') && x.text.endsWith('\n\n' + say(X.WORDS.copyWhy) + '\n'), I18n.name(l) + ': the copy');
  });
}

console.log('Not opened');
same(X.notOpened({ fromId: 'boss', to: ['boss', 'jack', 'ann', 'ann'], readBy: ['boss', 'jack'] }), ['ann'], 'those it went to who haven’t opened it, never the sender'); same(X.notOpened(null), [], 'no message');

console.log('The words, in five languages');
const parts = s => (s.match(/\{\w+\}/g) || []).sort().join(), english = I18n.english();
Object.values(X.WORDS).forEach(w => {
  const all5 = ['af', 'zu', 'xh', 'st'].map(l => I18n.word(l, w));
  ok(all5.every(x => x && x !== w && parts(x) === parts(w)) && english.filter(x => x === w).length === 1, w);
});
['af', 'zu', 'xh', 'st'].forEach(l => ok(I18n.word(l, X.WORDS.app).includes(I18n.word(l, 'Change my choices')) && I18n.word(l, X.WORDS.app).includes(I18n.word(l, 'Me')), I18n.name(l) + ': the buttons are named as they are on the screen'));

if (fails) { console.log('\n' + fails + ' email to a group test(s) FAILED'); process.exit(1); }
console.log('\nAll email to a group tests passed');
