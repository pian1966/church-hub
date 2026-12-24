/* Tests for js/mailout.js (email to a group: who gets it, the lists, the daily plan, the robot's next step, the email itself).
 * Made-up people only. Run: node tests/mailout.test.js */
'use strict';
const I18n = require('../js/i18n.js');
if (I18n.AREAS.indexOf('mail') < 0) require('../js/i18n/mail.js');   // not in js/i18n.js's list yet
require('../js/lang/st.js');
const X = require('../js/mailout.js');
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
const d = {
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
ok(X.maySend({ manager: true }) && !X.maySend({ manager: false }) && !X.maySend(null) && !X.maySend({ coordinator: true }), 'an Administrator or a Pastor, nobody else');

console.log('The groups');
const gs = X.groups(d), kinds = gs.map(g => g.kind);
same(kinds, ['partners', 'everyone', 'staff', 'serving', 'department', 'department', 'position', 'position', 'position', 'team', 'care', 'life', 'leaders', 'group', 'custom', 'saved'], 'every kind is offered, in order');
ok(gs.some(g => g.kind === 'team' && g.name === 'Band A' && g.under === 'Music') && !gs.some(g => g.id === 'pair'), 'a team stands under its department; "serving together" is not a group to email');
ok(gs.filter(g => g.own).length === 12 && gs.filter(g => !g.own).every(g => I18n.word('af', g.name)), 'the church’s own names are marked; the others have their words');
ok(X.groups().length === 4 && X.members({ kind: 'nonsense' }, d).length === 0 && X.members(null, null).length === 0, 'nothing passed: only the four fixed groups, and nobody');
same(mem('partners'), ['jack', 'ann', 'busy'], 'Church Partners');
same(mem('staff'), ['boss'], 'staff');
same(mem('everyone'), ['jack', 'ann', 'no', 'rest', 'busy', 'stopped', 'boss', 'bad', 'none', 'back', 'fixed'], 'everyone who comes: adults still here – not the 17-year-old, the child, or anyone who died, left, is in the Bin or merged');
same(mem('serving'), ['rest', 'busy', 'jack'], 'everyone who serves, each once: someone on a break is in, someone who stopped is out');
same(mem('department', 'music'), ['busy', 'jack'], 'a department'); same(mem('position', 'usher'), ['rest', 'busy'], 'a position');
same(mem('team', 'band'), ['jack', 'busy'], 'a team: the seat of someone who stopped is empty'); same(mem('team', 'pair'), [], '"serving together" can’t be asked for as a team');
same(mem('care', 'c1'), ['busy', 'ann', 'died'], 'a Care Group'); same(mem('life', 'l1'), ['teen', 'busy'], 'a Midweek Group'); same(mem('leaders', 'b1'), ['boss'], 'a leadership group');
same(mem('group', 'm1'), ['ann', 'jack'], 'a message group, with its leaders'); same(mem('custom', 'g1'), ['ann', 'no'], 'an Administrator’s own group'); same(mem('saved', 'v1'), ['fixed', 'back'], 'a saved search');

console.log('Who gets it');
const all = X.audience(people.map(p => p.id), d);
same(all.to.map(x => x.i), ['jack', 'rest', 'busy', 'stopped', 'boss', 'fixed'], 'the people who agreed and have a working address');
same(all.out, { consent: ['no'], address: ['bad', 'none'], gone: ['died', 'left', 'bin', 'merged'], minor: ['teen', 'kid'], bounced: ['back'] }, 'everyone else is under one reason');
same(all.to[0], { i: 'jack', e: 'Home@example.org', n: 'Jack & Ann' }, 'a couple sharing an address: one email, both first names');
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
ok(['a@b.co', 'first.last+x@mail.example.co.za', 'o’neil@example.org'].every(X.address) && !['', null, 'a@b', '@b.co', 'a@@b.co', 'a b@c.co', 'a@b.co, c@d.co', 'a@b.co\nBcc: c@d.co', 'a@-b.co', '.a@b.co', 'a..b@c.co', '<a@b.co>'].some(X.address), 'what is shaped like one address, and what isn’t');

console.log('The lists and the plan');
const many = n => Array.from({ length: n }, (_, i) => ({ i: 'p' + i, e: 'p' + i + '@example.org', n: 'P' }));
same(X.lists(many(26)).map(l => l.length), [25, 1], '26 people are two lists'); ok(X.lists([]).length === 0 && X.lists(many(25)).length === 1, 'none, and exactly one');
same([undefined, {}, { mailDaily: 100 }, { mailDaily: '120' }, { mailDaily: 5 }, { mailDaily: 9000 }, { mailDaily: 'lots' }, { mailDaily: null }, { mailDaily: 0 }].map(X.cap), [300, 300, 100, 120, 50, 450, 300, 300, 50], 'the daily limit: 300, or what Settings says between 50 and 450');
same(X.plan(650, 300, 0), { today: 300, tomorrow: 300, after: 50, days: 3 }, '650 people at 300 a day');
same(X.plan(347, 300, 0), { today: 300, tomorrow: 47, after: 0, days: 2 }, '347: 300 today, 47 tomorrow'); same(X.plan(47, 300, 300), { today: 0, tomorrow: 47, after: 0, days: 2 }, 'nothing left today');
same(X.plan(100, 300, 240), { today: 50, tomorrow: 50, after: 0, days: 2 }, 'a list is never cut in two'); same(X.plan(100, 300, 0, 290), { today: 0, tomorrow: 100, after: 0, days: 2 }, 'earlier sends go first');
same(X.plan(0, 300, 0), { today: 0, tomorrow: 0, after: 0, days: 0 }, 'nobody'); ok(X.plan(30, 50, 300).tomorrow === 30, 'a limit lowered during the day only stops today');

console.log('The robot');
ok(X.waiting({ status: 'waiting' }) && !X.waiting({ status: '' }) && !X.waiting(null), 'is anything waiting');
ok(X.leftToday({ days: { [TODAY]: 260 } }, {}, TODAY) === 40 && X.leftToday(null, {}, TODAY) === 300 && X.leftToday({ days: { [TODAY]: 400, '2026-12-23': 9 } }, {}, TODAY) === 0, 'how many may still go today');
same(X.open([{ id: 'b', status: 'waiting', createdAt: '2' }, { id: 'c', status: 'done', createdAt: '0' }, { id: 'a', status: 'sending', createdAt: '1' }, { id: 'e', status: 'stopped', createdAt: '0' }]).map(s => s.id), ['a', 'b'], 'the sends with work, oldest first');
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
const church = { name: 'Hill & Dale Church', email: 'office@example.org' };
const S = { subject: 'News for {firstName}', text: '# Camp\n\nDear {firstName},\n\n**Bring** a hat: https://example.org/a__b__c\n- tea' };
const en = X.message(S, all.to[0], T('en'), church), af = X.message(S, all.to[0], T('af'), church);
ok(en.to === 'Home@example.org' && en.subject === 'News for Jack & Ann', 'to one person, the name in the subject');
ok(en.text.startsWith('Camp\n\nDear Jack & Ann,\n\nBring a hat: https://example.org/a__b__c\n- tea') && !/\{|\*\*/.test(en.text), 'the plain text: names filled in, marks taken away, links left alone');
ok(en.html.includes('<b>Bring</b>') && en.html.includes('Dear Jack &amp; Ann,') && en.html.includes('<li>tea</li>') && en.html.includes('Hill &amp; Dale Church'), 'the formatted text');
ok([en.text, en.html.replace(/&amp;/g, '&')].every(x => x.includes('because you agreed to get emails from Hill & Dale Church') && x.includes('reply with the word STOP') && x.includes('open Me and tap Change my choices') && x.includes('two days')), 'why they got it and how to stop, in both');
ok(en.text.split('STOP').length === 2 && af.text.split('STOP').length === 3 && af.text.includes('antwoord met die woord STOP') && af.text.includes('reply with the word STOP'), 'an Afrikaans sender: the last lines in Afrikaans and in English; an English one: once');
ok(X.message(Object.assign({ kind: 'weekly' }, S), all.to[0], null, church).text.includes('you chose to get the weekly notices'), 'the weekly notices say so');
same(en.headers, { 'Reply-To': 'office@example.org', 'List-Unsubscribe': '<mailto:office@example.org?subject=STOP>' }, 'replies and Gmail’s own Unsubscribe go to the office');
same(X.message(S, all.to[0], null, { name: 'X', email: 'office@example.org\nBcc: a@b.co' }).headers, {}, 'an address that isn’t one makes no headers');
const evil = X.message({ subject: 'Hi\r\nBcc: a@b.co {firstName}', text: '{firstName} $& <script>x</script>' }, { i: 'e', e: 'e@example.org', n: '<img src=x>\n$1 https://bad.example' }, null, church);
ok(!/[\r\n]/.test(evil.subject) && !evil.html.includes('<img') && !evil.html.includes('<script') && !evil.html.includes('href') && evil.text.startsWith('<img src=x> $1 https://bad.example $& <script>'), 'nothing in a name or a subject can add a header, a tag or a link');
ok(X.message({ text: 'Dear {firstName}' }, { e: 'a@b.co', n: '' }, T('af'), church).text.startsWith('Dear vriend'), 'no first name: "friend"');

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
