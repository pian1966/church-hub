/* Tests for js/access.js (who can see what, and what each kind of person can do – the one place).
 * Also checks that the lists firestore.rules and tests/fake-firebase.js keep (they can't load js/access.js) still match it.
 * Run: node tests/access.test.js */
'use strict';
const fs = require('fs'), path = require('path');
const A = require('../js/access.js');
const appIds = fs.readdirSync(path.join(__dirname, '../js')).filter(f => /^mod-.*\.js$/.test(f)).map(f => path.join(__dirname, '../js', f))
  .reduce((out, f) => out.concat((fs.readFileSync(f, 'utf8').match(/register\(\{\s*id: '[a-z]+'/g) || []).map(m => m.split("'")[1])), ['people']);
let fails = 0;
function ok(c, what) { if (!c) { fails++; console.log('  ✗ ' + what); } else console.log('  ✓ ' + what); }
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

console.log('Kinds of access');
ok(A.ROLE_IDS.every(r => A.ROLES[r]) && A.ROLES.none && A.ROLES.admin.perms[0] === '*', 'every role has its entry');
ok(Object.keys(A.ROLES).every(r => A.ROLES[r].label && A.ROLES[r].can), 'each with a label and a line saying what it can do');
const placed = A.MENU.reduce((out, b) => out.concat(b.apps), []);
ok(appIds.length > 20 && appIds.concat(A.apps().map(a => a[0])).every(id => placed.includes(id)), 'every app has its place in the menu order (Access.MENU)');
ok(A.MENU[0].apps.join() === 'me' && new Set(placed).size === placed.length, 'Me comes first, and no app is listed twice');
ok(A.RESTRICTED.join() === 'medical,notes', 'medical and pastoral notes stay restricted (not even Administrators)');
ok(A.kindOf('member', false) === 'partner' && A.kindOf('member', true) === 'attendee' && A.kindOf('pastor') === 'pastor' && A.kindOf('carer', false) === 'partner',
  'Basic access is a Church Partner or an attendee; "View as Carer" counts as Basic access');

console.log('What Pastors can do');
ok(A.pastorTicks({ pastorCan: ['words', 'settings'] }, 'p1').join() === 'settings,words', 'the Pastors’ ticks, sorted');
// Leave (decided 4 Dec 2026): everyone's leave is for Administrators and the Rector, so only the Senior Pastor may have the leave tick
ok(A.pastorTicks({ pastorCan: ['leave', 'settings'] }, 'p1').join() === 'settings', 'leave is never a tick of the Pastors (only of the Senior Pastor)');
ok(A.pastorTicks({ seniorCan: ['leave'], seniorPastorId: 'p1' }, 'p1').join() === 'leave', '…the Senior Pastor may have it');
ok(A.pastorTicks({ pastorCan: ['leave'], seniorCan: ['settings', 'words'], seniorPastorId: 'p1' }, 'p1').join() === 'settings,words', 'the Senior Pastor gets their own ticks');
ok(A.pastorTicks({ pastorCan: ['words'], seniorCan: ['settings'], seniorPastorId: 'p1' }, 'p2').join() === 'words', '…and the other Pastors theirs');
ok(A.pastorTicks({}, 'p1').length === 0 && A.pastorTicks(null, '').length === 0, 'nothing ticked: nothing extra');
// Making rosters is on for a new church's Pastors (D5, 21 Dec 2026): saved like any other tick, so the rules read the same as the screen
ok(A.startTicks({}, []).join() === 'rosters' && A.startTicks({ churchName: 'New' }, [{ appRole: 'admin' }, { appRole: 'member' }, null]).join() === 'rosters', 'a church with no ticks saved and no Pastor yet starts with Manage rosters ticked');
ok(A.pastorTicks({ pastorCan: A.startTicks({}, []) }, 'p1').join() === 'rosters' && A.pastorTicks({ pastorCan: A.startTicks({}, []) }, '').join() === 'rosters' && A.abilityPerms(A.startTicks({}, [])).join() === 'rosters.manage', '…exactly what the roster team has, no more');
ok([{ pastorCan: [] }, { pastorCan: ['settings'] }, { seniorCan: [] }, { seniorPastorId: 'p1' }].every(st => A.startTicks(st, []) === null), 'a church that saved its ticks (an empty list too), or chose its Senior Pastor, keeps exactly what it saved');
ok(A.startTicks({}, [{ appRole: 'pastor' }]) === null && A.startTicks({}, [{ appRole: 'pastor', active: false }]) === null && A.pastorTicks({}, 'p1').length === 0, 'a church that already has a Pastor and never saved its ticks gains nothing by itself: the tick stays off until an Administrator saves it');
ok(!/delet/i.test(A.ABILITIES.filter(x => x[0] === 'people')[0][1]) && /Bin and restore them$/.test(A.ABILITIES.filter(x => x[0] === 'people')[0][1]), 'the “people” tick promises what a Pastor can do: the Bin and Restore, never deleting for good');
ok(A.abilityPerms(['people', 'leave']).join() === 'people.delete,people.changes,leave.manage', 'each tick gives its screen permissions');

console.log('Attendees');
ok(A.attendeeCan({}).join() === 'names,write', 'names and writing unless the church chose otherwise');
ok(A.attendeeCan({ attendeeCan: ['reply', 'odd'] }).join() === 'reply' && A.attendeeCan({ attendeeCan: [] }).length === 0, 'unknown choices dropped; none at all is allowed');
ok(A.ATTENDEE_ROWS.length === A.ATTENDEE_OPTIONS.length && A.ATTENDEE_ROWS.every(r => r[1] && r[2]), 'every choice has its wording for Settings');

console.log('Access and roles, in plain words');
{
  const share = [['mobile', 'Mobile'], ['email', 'Email'], ['address', 'Home address']];
  const words = l => l.map(x => x.t + (x.list ? ':' + x.list.join('+') : '')).join(' | ');
  ok(A.overviewKinds({}).join() === 'admin,pastor,rosters,kids,partner,attendee' && A.overviewKinds({ seniorPastorId: 'p2' })[1] === 'senior', 'one card per kind of person; the Senior Pastor only once one is chosen');
  ok(/Not pastoral notes/.test(words(A.summary('admin', {}).see)), 'Administrators: everything except pastoral and medical notes');
  const pa = A.summary('pastor', { pastorCan: ['words', 'leave'], seniorCan: ['settings'], seniorPastorId: 'p2' });
  ok(/Approve better wording/.test(words(pa.can)) && !/Change the church/.test(words(pa.can)), 'Pastors: what they always may, and only their own ticks');
  ok(!/leave/i.test(words(pa.can)) && !/leave/i.test(words(pa.see)), '…never everyone’s leave, even with an old leave tick (decided 4 Dec 2026)');
  ok(/Everyone’s leave/.test(words(A.summary('senior', { seniorPastorId: 'p2' }).see)), '…the Senior Pastor sees everyone’s leave');
  ok(/not why/.test(words(A.summary('rosters', {}).see)) && /not why/.test(words(A.summary('kids', {}).see)), '…roster makers see who is away on the roster, not why');
  ok(/Change the church/.test(words(A.summary('senior', { pastorCan: ['leave'], seniorCan: ['settings'], seniorPastorId: 'p2' }).can)) && /View as/.test(words(A.summary('senior', { seniorPastorId: 'p2' }).can)), '…the Senior Pastor theirs, and View as');
  ok(/Nothing more/.test(words(A.summary('pastor', {}).can)), 'no ticks: says so');
  ok(words(A.summary('rosters', { seeOthers: { rosters: ['mobile', 'email'] } }, share).see) === 'In the church directory: their name, photo and {list}:Mobile+Email | Who is away, on the roster (not why)', 'contact details follow Settings (Roster coordinators)');
  ok(/names and photos only/.test(words(A.summary('partner', {}, share).see)) && /Everyone in their own Care Group/.test(words(A.summary('partner', {}).see)) && /carers of their own/.test(words(A.summary('partner', { seeCareOwn: false }).see)), 'Church Partners: the directory and their own Care Group, as set');
  ok(/Every Care Group/.test(words(A.summary('kids', { seeCare: ['kids'] }).see)) && !/Every Care Group/.test(words(A.summary('kids', {}).see)), 'all Care Groups only when ticked');
  ok(/Community board/.test(words(A.summary('partner', { modules: { board: true } }).can)) && !/Community board/.test(words(A.summary('partner', {}).can)), 'the Community board only when it is on');
  const at = A.summary('attendee', {});
  ok(/names of Church Partners/.test(words(at.see)) && /Write to the Office/.test(words(at.can)) && !/Reply/.test(words(at.can)), 'attendees: names and writing by default');
  ok(/Only read/.test(words(A.summary('attendee', { attendeeCan: [], modules: { rosters: false } }).can)) && /roster team/.test(words(A.summary('attendee', { attendeeCan: [] }).can)) && !/Write to the Office/.test(words(A.summary('attendee', { attendeeCan: [] }).can)) &&
    /Write to the librarians/.test(words(A.summary('attendee', { attendeeCan: [], modules: { library: true }, librarianIds: ['p1'] }).can)) && !/librarians/.test(words(A.summary('attendee', { attendeeCan: [], modules: { library: true } }).can)) && /church directory/.test(words(A.summary('attendee', { attendeeCan: ['directory'] }, share).see)), '…and what Settings → Attendees changes');
}

console.log('Care Groups');
ok(A.seesCare({}, 'member') && !A.seesCare({ seeCareOwn: false }, 'member') && A.seesCare({ seeCare: ['kids'] }, 'kids') && !A.seesCare({}, 'rosters'),
  'Church Partners see their own group unless switched off; other roles only when ticked');

console.log('Parts of the app plug in here');
const ids = A.PARTS.map(p => p.id);
ok(['board', 'market', 'support'].every(id => ids.includes(id)), 'the Community board, the Marketplace and the Subscription have their entries');
ok(A.PARTS.every(p => p.name && p.desc && Object.keys(p.perms).length && Object.keys(p.perms).every(k => k.indexOf(p.id + '.') === 0)),
  'each part names its permissions "<part>.<what>"');
ok(A.partPerms().length === new Set(A.partPerms()).size && A.isPartPerm('board.keep') && !A.isPartPerm('people.view') && !A.isPartPerm('board.nothing'), 'no permission twice; only the parts’ own count');
ok(A.allows('people.view', { kind: 'admin' }) === null, 'a permission no part adds is left to the old rules');
const people = [{ id: 'a', appRole: 'admin' }, { id: 'p', appRole: 'pastor' }, { id: 's', appRole: 'member' }, { id: 'm', appRole: 'member' }];
const st = { rosterExtra: ['s'] };
ok(A.jobHolders('keepers', 'board', st, people).join() === 'a,p,s', 'first keepers: the Administrators, the Pastors and the church secretary (decided 19 Nov 2026)');
ok(A.jobHolders('keepers', 'market', { keepers: { market: ['m', 'gone', 'm'] } }, people).join() === 'm', 'once the church chooses, its own keepers (people no longer here dropped)');
ok(A.jobHolders('keepers', 'support', st, people).length === 0 && A.jobHolders('nothing', 'board', st, people).length === 0, 'no keepers where a part has none');
const who = (kind, id, more) => Object.assign({ kind: kind, id: id, settings: st, people: people }, more || {});
ok(A.allows('board.keep', who('partner', 's')) && A.allows('board.keep', who('admin', 'a')) && !A.allows('board.keep', who('partner', 'm')), 'keepers keep; others don’t');
ok(!A.allows('board.keep', who('attendee', 's')), 'a keeper must be a Church Partner or on the staff');
ok(['admin', 'pastor', 'rosters', 'kids', 'partner'].every(k => A.allows('market.view', who(k)) && A.allows('market.post', who(k))) && !A.allows('market.view', who('attendee')) && !A.allows('market.post', who('attendee')),
  'Marketplace: Church Partners and staff, never attendees (decided 19 Nov 2026)');
ok(!A.allows('board.view', who('attendee')) && !A.allows('board.view', who('attendee', 'a', { settings: { attendeeCan: ['names', 'write'] } })), 'Community board: not attendees until the church ticks it (decided 16 Dec 2026)');
ok(A.allows('board.view', who('attendee', 'a', { settings: { attendeeCan: ['board'] } })) && !A.allows('board.view', who('attendee', 'a', { settings: { attendeeCan: ['directory', 'reply'] } })),
  'Community board: an attendee with the "board" tick reads it');
ok(['board.post', 'board.keep'].every(p => !A.allows(p, who('attendee', 'a', { settings: { attendeeCan: ['board'] } }))) && A.ATTENDEE_CAN.indexOf('board') < 0, 'the tick is reading only, and off by default');
ok(!A.allows('market.view', who('attendee', 'a', { settings: { attendeeCan: ['board'] } })), 'the Marketplace stays closed to attendees, tick or not');
const seeWords = l => l.map(x => x.t).join(' | ');
ok(/Community board/.test(seeWords(A.summary('attendee', { modules: { board: true }, attendeeCan: ['board'] }).see)) && !/Community board/.test(seeWords(A.summary('attendee', { modules: { board: true } }).see)) && !/Community board/.test(seeWords(A.summary('attendee', { attendeeCan: ['board'] }).see)), 'the attendee card says so only when the board is on and the tick is on');
ok(A.allows('support.manage', who('admin')) && A.allows('support.manage', who('pastor', 'p', { ticks: ['settings'] })) && !A.allows('support.manage', who('pastor', 'p', { ticks: ['leave'] })) && !A.allows('support.manage', who('partner')),
  'Subscription: Administrators, and Pastors with the “settings” tick (as before)');
ok(!A.PARTS.some(p => p.soon), 'no placeholders left: Pastoral care has its screens');
// Pastoral care and visits (docs/PASTORAL-VISITS-PLAN.md section 3): designated jobs, the visitors' job and who opens which screen
{
  const st = { careCoordIds: ['co', 'dep'], communionIds: ['ca'], careConcernIds: ['cw', 'pp'], secretaryIds: ['sec'], carers: { visits: ['vis'] }, seniorPastorId: 'rec' };
  const ppl = people.concat([{ id: 'vis' }]), w = (kind, id, more) => Object.assign(who(kind, id), { settings: st, people: ppl }, more);
  ok(A.holders('careCoord', st).join() === 'co,dep' && A.POSITIONS.careCoord.max === 2 && A.POSITIONS.careConcern.by.join() === 'admin' && A.POSITIONS.careConcern.not.join() === 'pastor' && A.POSITIONS.careCoord.by.join() === 'admin,rector',
    'the coordinator and deputy, communion assistants and concern contacts are designated jobs (the concern contacts: Administrators only)');
  ok(A.jobHolders('carers', 'visits', st, ppl).join() === 'vis' && A.jobHolders('carers', 'visits', {}, ppl).length === 0, 'pastoral visitors: chosen, nobody by default');
  ok(A.allows('visits.list', w('partner', 'co')) && A.allows('visits.list', w('pastor', 'x')) && !A.allows('visits.list', w('partner', 'vis')) && !A.allows('visits.list', w('admin', 'a')),
    'the care list: the coordinator, the deputy and the pastors – not an Administrator who holds no care job');
  ok(A.allows('visits.mine', w('partner', 'vis')) && !A.allows('visits.mine', w('attendee', 'vis')) && A.allows('visits.group', w('partner', 'l', { leads: true })) && !A.allows('visits.group', w('partner', 'l')),
    'a named visitor opens My people; a Care Group leader My group');
  ok(A.allows('visits.ill', w('partner', 'sec')) && A.allows('visits.ill', w('partner', 'l', { leads: true })) && !A.allows('visits.ill', w('partner', 'ca')), 'the Seriously ill list: the secretary and every Care Group leader');
  ok(A.allows('visits.concerns', w('partner', 'cw')) && !A.allows('visits.concerns', w('pastor', 'pp')) && !A.allows('visits.concerns', w('admin', 'x')), 'a concern about a minister: the concern contacts who are not pastors, never a pastor on the list');
  ok(A.allows('visits.round', w('partner', 'ca')) && A.allows('visits.settings', w('pastor', 'rec', { rector: true })) && A.allows('visits.settings', w('partner', 'co')) && !A.allows('visits.settings', w('pastor', 'x')),
    'communion assistants open the round; the Rector and the coordinator Settings → Pastoral care');
  ok(A.KINDS.every(k => A.allows('visits.refer', w(k, 'z'))), 'anyone signed in may say "Someone is unwell"');
}
ok(A.jobHolders('pettyKeepers', 'petty', { rosterExtra: ['s'] }, people).join() === 's' && A.jobHolders('pettyKeepers', 'petty', { rosterExtra: ['s'], keepers: { petty: ['m'] } }, people).join() === 'm'
  && A.jobHolders('pettyKeepers', 'board', { rosterExtra: ['s'] }, people).length === 0, 'petty cash Keepers: the church secretary until the church chooses (not the board’s keepers)');
ok(A.allows('petty.keep', who('partner', 's')) && !A.allows('petty.keep', who('admin', 'a')) && A.allows('petty.use', who('rosters', 'x')) && !A.allows('petty.use', who('partner', 'm')),
  'petty cash: the Keeper keeps; staff use it; other Church Partners don’t');
ok(A.apps().some(a => a[0] === 'petty') && A.PARTS.find(p => p.id === 'petty').optIn, 'Petty cash is offered in Settings → Apps (off until switched on)');
ok(A.apps().some(a => a[0] === 'board') && A.apps().some(a => a[0] === 'market') && A.apps().some(a => a[0] === 'events') && A.apps().length === A.APPS.length + 8, 'Settings → Apps offers the Community board, the Marketplace, Events, Pastoral care and the Service plan (off until switched on)');
ok(A.PARTS.find(p => p.id === 'order').optIn && ['admin', 'pastor', 'rosters', 'kids', 'partner', 'attendee'].every(k => A.allows('order.view', who(k))) && /rosters,order$/.test(String(A.MENU.find(m => m.id === 'family').apps)),
  'Service plan: off until switched on, everyone may open it, and it sits straight after Rosters');
{
  const w = (kind, id) => who(kind, id, { settings: { rosterExtra: ['s'], keepers: { order: ['m', 'gone'] } } });
  ok(A.jobHolders('planners', 'order', {}, people).length === 0 && A.jobHolders('planners', 'order', { rosterExtra: ['s'], keepers: { board: ['m'] } }, people).length === 0 && !A.allows('order.plan', who('partner', 'm')) && !A.allows('order.plan', who('admin', 'a')),
    'service planners: nobody until the church chooses');
  ok(A.allows('order.plan', w('partner', 'm')) && !A.allows('order.plan', w('partner', 's')) && !A.allows('order.plan', w('attendee', 'm')) && !A.allows('order.plan', w('partner', '')), '…then the people it chose, never an attendee');
  ok(A.teamAllows('rosters.dates', { kind: 'partner', ids: ['m'], extra: ['s'] }, []) === false && A.PARTS.find(p => p.id === 'order').settings.includes('keepers.order'), 'a service planner still can’t set service dates');
  // Songs (js/songs.js): Administrators, Pastors and Roster coordinators keep them, and the service planners
  ok(['admin', 'pastor', 'rosters'].every(k => A.allows('order.songs', who(k, 'z'))) && ['kids', 'partner', 'attendee'].every(k => !A.allows('order.songs', who(k, 'z'))) && A.allows('order.songs', w('partner', 'm')) && !A.allows('order.songs', w('attendee', 'm'))
    && !A.allows('order.songs', w('partner', 's')), 'songs: Administrators, Pastors, Roster coordinators and the service planners');
  // The database and its copy: a planner changes these two boxes only (never orderOk, which sends the plan)
  const rules = fs.readFileSync(path.join(__dirname, '../firestore.rules'), 'utf8'), fake = fs.readFileSync(path.join(__dirname, 'fake-firebase.js'), 'utf8');
  ok(/get\('keepers', \{\}\)\.get\('order', \[\]\)\) && onlyChanges\(\['order', 'orderLog', 'updatedAt'\]\)/.test(rules) && /keepers \|\| \{\}\)\.order\) && onlyChanges\(b, a, \['order', 'orderLog', 'updatedAt', '_at'\]\)/.test(fake), 'firestore.rules and its copy: what a service planner may change');
}
ok(['admin', 'pastor', 'rosters', 'kids', 'partner', 'attendee'].every(k => A.allows('events.view', who(k))) && !A.allows('events.organise', who('partner', 'x')) && !A.allows('events.organise', who('attendee', 's')),
  'Events: everyone sees them (attendees only those for everyone); organising is a job');
ok(A.jobHolders('organisers', 'events', { rosterExtra: ['s'] }, [{ id: 'a', appRole: 'admin' }, { id: 'p', appRole: 'pastor' }, { id: 's' }, { id: 'm', appRole: 'member' }]).join() === 'a,p,s'
  && A.jobHolders('organisers', 'events', { organisers: { events: ['m'] } }, [{ id: 'a', appRole: 'admin' }, { id: 'm' }]).join() === 'm', 'organisers: Administrators, Pastors and the church secretary until the church chooses');
const family = A.MENU.find(b => b.id === 'family').apps;
ok(family.indexOf('serve') >= 0 && family.indexOf('serve') === family.indexOf('rosters') - 1 && A.bandOf('serve')[0] === A.bandOf('rosters')[0], 'Serve sits under Church family and serving, just before Rosters');
ok(A.KINDS.every(k => A.allows('serve.view', who(k))) && A.allows('serve.view', who('attendee', 'x')), 'Serve: everyone who signs in may open it, attendees too');
ok(!A.allows('serve.view', {}) && !A.allows('serve.view', who('none')) && !A.allows('serve.view', who('robot')), '…and nobody else');
ok(!A.apps().some(a => a[0] === 'serve') && !A.part('serve').soon && Object.keys(A.part('serve').perms).join() === 'serve.view', '…it has no switch of its own, and gives nothing but the page');
ok(A.PARTS.filter(p => p.id === 'board' || p.id === 'market').every(p => p.optIn), 'both are off until an Administrator switches them on');

console.log('Every part registered in the app is a known part');
const modSrc = fs.readdirSync(path.join(__dirname, '..', 'js')).filter(f => /^mod-.*\.js$/.test(f)).map(f => read('js/' + f)).join('\n');
const registered = new Set([...modSrc.matchAll(/register\(\s*(?:\w+\s*=\s*)?\{\s*id:\s*'(\w+)'/g)].map(m => m[1]));
ok(A.PARTS.every(p => p.soon || registered.has(p.id)), 'each part in js/access.js has its module (js/mod-*.js), except a placeholder');
ok(A.APPS.every(a => registered.has(a[0])), 'each app in Settings → Apps has its module');
for (const id of ['board', 'market']) ok(/perm: '\w+\.view'/.test(read('js/mod-' + id + '.js')) && /roles: \[\]/.test(read('js/mod-' + id + '.js')), id + ': opened only by its permission');

console.log('The database rules and their copy keep the same lists');
const rules = read('firestore.rules'), fake = read('tests/fake-firebase.js');
const listIn = s => s.replace(/[\s']/g, '').split(',').filter(Boolean);
const okRoles = (rules.match(/function okRoles\(d\) \{\s*return d\.get\('roles', \[\]\)\.hasOnly\(\[([^\]]*)\]\)/) || [])[1];
ok(okRoles && listIn(okRoles).join() === A.ROLE_IDS.join(), 'firestore.rules: the roles (okRoles)');
const staff = (rules.match(/function staff\(\) \{ return isRole\(\[([^\]]*)\]\)/) || [])[1];
ok(staff && listIn(staff).join() === A.STAFF_ROLES.join(), 'firestore.rules: the staff roles');
const abil = (rules.match(/\/\/ Abilities: ([a-z, ]+)\./) || [])[1];
ok(abil && listIn(abil).join() === A.abilityIds().join(), 'firestore.rules: the Pastors’ abilities');
const usedMay = new Set([...rules.matchAll(/may\('(\w+)'\)/g)].map(m => m[1]));
ok([...usedMay].every(x => A.abilityIds().includes(x)), 'firestore.rules checks no ability Settings doesn’t offer' + ([...usedMay].filter(x => !A.abilityIds().includes(x)).join(' ')));
const attOnly = (rules.match(/attendeeCan\.hasOnly\(\[([^\]]*)\]\)/) || [])[1];
ok(attOnly && listIn(attOnly).join() === A.ATTENDEE_OPTIONS.join(), 'firestore.rules: what attendees may be allowed');
const attDefaults = [...rules.matchAll(/get\('attendeeCan', \[([^\]]*)\]\)/g)].map(m => listIn(m[1]).join());
ok(attDefaults.length >= 2 && attDefaults.every(x => x === A.ATTENDEE_CAN.join()), 'firestore.rules: what attendees may do until the church chooses');
const fakeAny = (fake.match(/var ANY = \[([^\]]*)\], STAFF = \[([^\]]*)\]/) || []);
ok(fakeAny[1] && listIn(fakeAny[1]).join() === A.ROLE_IDS.join() && listIn(fakeAny[2]).join() === A.STAFF_ROLES.join(), 'tests/fake-firebase.js: the roles');
ok((fake.match(/on = Array\.isArray\(on\) \? on : \[([^\]]*)\]/) || [])[1] !== undefined && listIn(fake.match(/on = Array\.isArray\(on\) \? on : \[([^\]]*)\]/)[1]).join() === A.ATTENDEE_CAN.join(), 'tests/fake-firebase.js: what attendees may do until the church chooses');
ok(/\['names', 'directory', 'write', 'reply', 'board'\]/.test(fake) && A.ATTENDEE_OPTIONS.join() === 'names,directory,write,reply,board', 'tests/fake-firebase.js: what attendees may be allowed');
ok(/match \/subscription\/\{\w+\} \{ allow read, write: if false; \}/.test(rules), 'firestore.rules: subscription has its section, closed until built');
for (const c of ['board', 'market']) ok(new RegExp('match /' + c + '/\\{id\\} \\{\\s*allow read: if seesItem\\(\'' + c + '\'').test(rules) && fake.includes(c + ': communityPolicy(\'' + c + '\')'), 'firestore.rules and its copy: ' + c + ' is open to whom js/access.js says (seesItem, keepsPart)');
// Keepers: the first ones (js/access.js JOBS.keepers defaults) are the Administrators, the Pastors and settings rosterExtra – as in the rules
ok(/isRole\(\['admin', 'pastor'\]\) \|\| \(meIn\(st\.get\('rosterExtra', \[\]\)\)/.test(rules) && /is\(c, \['admin', 'pastor'\]\) \|\| meIn\(c, st\.rosterExtra \|\| \[\]\)/.test(fake), 'firestore.rules and its copy: the first keepers match js/access.js');
ok(/communityPerson\(\) \{ return anyone\(\) && !attendee\(\); \}/.test(rules) && A.PARTS.filter(p => p.id === 'board' || p.id === 'market').every(p => p.perms[p.id + '.view'].kinds.join() === A.NOT_ATTENDEES.join()), 'never attendees, in the rules as in js/access.js');

{
  // Firebase refuses rules with too many functions in one scope ("Ruleset is too complex to compile. Reduce the number of functions
  // declared in the same scope"); the emulator doesn't notice, and firebase-tools showed it as "409 ... already exists". On the database level:
  //   0.147.0: 125 functions, 91 match blocks – published;  0.147.1 to 0.149.0: 131, 106 – release refused;
  //   0.149.1: 131, 106 – compile refused once, release refused once.  0.149.2 moved 44 one-block helpers into their blocks: 87.
  //   0.160.18 (rules-room-3): the guard went from 92 to 100 – 125 published on 11 Dec 2026 (0.147.0), 131 was refused, and every pull
  //   request that changes the rules is now published in the Rules lab before it can merge. 95 then; 97 with step B1b; 99 with
  //   rules-room-4 (nd, nowMs).
  const top = (rules.match(/^ {4}function \w+/gm) || []).length;
  ok(top > 50 && top <= 100, 'firestore.rules: at most 100 functions on the database level (' + top + ') – put a helper used by one section inside its match block');
  // ...and no one match block gets too full either (messages has 45: put nothing more in it without a plan)
  const perBlock = {};
  let block = null;
  rules.split('\n').forEach(line => {
    const m = line.match(/^ {4}match (\S+)/);
    if (m) { block = /\}\s*$/.test(line) && (line.match(/\{/g) || []).length === (line.match(/\}/g) || []).length ? null : m[1]; perBlock[m[1]] = 0; return; }
    if (/^ {4}\}/.test(line)) { block = null; return; }
    if (block && /^ {6,}function \w+\(/.test(line)) perBlock[block]++;
  });
  const fullest = Object.keys(perBlock).sort((a, b) => perBlock[b] - perBlock[a])[0];
  ok(Object.keys(perBlock).length > 90 && perBlock[fullest] <= 45, 'firestore.rules: at most 45 functions in any one match block (' + fullest + ': ' + perBlock[fullest] + ')');
  // Firebase also refuses rules whose compiled size is 256,000 bytes or more ("Total size of compiled executables", 11 Dec 2026:
  // 260,373). Comments don't count, code does. Counted from the last TRUE size (rules-room-4, 24 Dec 2026; before that, from the one figure of
  // 11 Dec 2026, which read about 2,000 high): TRUE_AT in tools/rules-size.mjs holds the tokens and the bytes that the last "Publish
  // database rules" run on main printed; each token more counts 6.0 bytes, each token fewer takes 4.7 off. Every pull request that changes
  // the rules sets TRUE_AT from that run (docs/RULES-AUTOPUBLISH.md); the Rules lab stays the judge. Kept at or under 247,000, our stop
  // sign: the room up to 250,000 is kept back for fixes a read finds. Raise it only on purpose, with the Architect (claude/rules-room-3-plan-fable.md).
  let code = '';
  for (let i = 0; i < rules.length;) {
    const ch = rules[i];
    if (ch === "'" || ch === '"') { const j = rules.indexOf(ch, i + 1); code += rules.slice(i, j + 1); i = j + 1; }
    else if (ch === '/' && rules[i + 1] === '/') { const j = rules.indexOf('\n', i); i = j < 0 ? rules.length : j; }
    else { code += ch; i++; }
  }
  const ruleTokens = (code.match(/[A-Za-z_]\w*|\d+|'[^']*'|"[^"]*"|\S/g) || []).length;
  const { TRUE_AT, figure } = require('../tools/rules-size.mjs'), compiled = figure(ruleTokens);
  ok(figure(1000, { tokens: 1000, bytes: 5000 }) === 5000 && figure(1010, { tokens: 1000, bytes: 5000 }) === 5060 && figure(990, { tokens: 1000, bytes: 5000 }) === 4953,
    'the size is counted from the last true one: 6.0 bytes for each token more, 4.7 off for each token fewer');
  const from = 'counted from the last true size, ' + TRUE_AT.bytes + ' bytes for ' + TRUE_AT.tokens + ' tokens: TRUE_AT in tools/rules-size.mjs, two numbers from the last “Publish database rules” run on main';
  console.log('  firestore.rules: ' + ruleTokens + ' tokens, about ' + compiled + ' bytes once compiled (' + from + ')');
  ok(compiled <= 247000, 'firestore.rules: about ' + compiled + ' bytes once compiled, at most 247,000 (our stop sign; Firebase refuses 256,000; ' + from + ') – write a check that is'
    + ' already written out elsewhere as one shared helper, or use an existing one (okStr, okNewStr, okLen, okReqStr, textLike, onlyKeys, keysOnly, listUpTo, between, changed, kept, rec, recAfter,'
    + ' mineOld, mineNew, listedIn, nd, nowMs, manager, churchSettings; unchanged inside match /pettyEntries);'
    + ' never inside match /messages (its steps); a module with rules of its own needs the Architect\'s plan for room first');
  // docs/PASTORAL-VISITS-PLAN.md section 7.1: Firebase refuses a file over 256 KB; the song library, Bible readers and service outline
  // still need room, and 13,289 bytes are kept back for fixes. (Each part's allowance is now in compiled bytes: rules-room-plan.md section 6.)
  const bytes = Buffer.byteLength(rules);
  // The size of each part, as compiled bytes (docs/architecture/handover/rules-room-plan.md sections 3 and 6; node tools/rules-size.mjs --parts)
  const ruleParts = require('../tools/rules-size.mjs').parts(rules), part = name => ruleParts.find(p => p.name.startsWith(name)) || { tokens: 0, bytes: 0 };
  console.log('  firestore.rules: ' + bytes + ' bytes of text; Pastoral care and visits: ' + part('Pastoral care and visits').tokens + ' tokens, about '
    + part('Pastoral care and visits').bytes + ' bytes compiled (allowance 37,200); Messages: ' + part('Messages').tokens + ' tokens, about ' + part('Messages').bytes
    + ' bytes compiled (allowance 34,800)');
  ok(bytes <= 243000, 'firestore.rules: at most 243,000 bytes (' + bytes + ')');
}
{
  // The Firebase console type-checks stricter than the emulator: a bare null passed to a function (or put in a let) whose parameter is
  // then used as a map is refused ("Invalid type. Received one of [null]. Expected one of [map]") - and the file does not publish
  // (0.147.1 to 0.149.0). Pass {} with a true/false argument instead (firestore.rules startsChain, moved, rateMove, pettyCash,
  // pettyTransferCash, okNew). Allowed: comparing the request's own values with null, a .get(key, null) default, and these known ones:
  const FINE = [
    "return x == null ? 'pastor' in w.r :",               // okVoid: x is only ever .get('void', null); the console accepts it (0.149.0)
    'function histClean(v) { return v == null ||',        // v is only ever .get('before' / 'after', null), and is checked "is map" before use
    '(resource == null ? null : resource.data.get(\'forAt\', null))'   // a value compared with ==, never passed on or read with .field
  ];
  const bad = [];
  rules.split('\n').forEach((line, i) => {
    let s = line.replace(/\/\/.*$/, '');
    FINE.forEach(f => { s = s.split(f).join(''); });
    s = s.replace(/\.get\('[^']*', null\) [!=]= null/g, '').replace(/\.get\('[^']*', null\)/g, '')
      .replace(/\b(request\.auth\.token\.email|request\.auth|request\.resource|resource) [!=]= null/g, '');
    if (/\bnull\b/.test(s)) bad.push(i + 1);
  });
  ok(bad.length === 0, 'firestore.rules: no bare null passed to a function, kept in a let or compared with a parameter (the console refuses it)' + (bad.length ? ' – line ' + bad.join(', ') : ''));
  ok(FINE.every(f => rules.includes(f)), '…and each known-fine null is still where the list says (remove it from the list when it goes)');
}
console.log('Team leaders');
{
  const sound = { id: 'sound', leaderIds: ['kavi'], rosteredBy: 'leaders' }, wel = { id: 'wel', leaderIds: ['anja'] }, all = [sound, wel], kavi = { kind: 'partner', ids: ['kavi'] }, anja = { kind: 'partner', ids: ['anja'] };
  ok(A.teamAllows('rosters.leaderEdit', kavi, [sound]) && !A.teamAllows('rosters.leaderEdit', kavi, [wel]) && !A.teamAllows('rosters.approve', kavi, [wel]) && !A.teamAllows('rosters.leaderReady', kavi, [wel]), 'a leader of Sound can’t act on Welcomers');
  ok(!A.teamAllows('rosters.leaderEdit', anja, [wel]) && !A.teamAllows('rosters.leaderReady', anja, all) && A.teamAllows('rosters.lead', anja, [wel]) && A.teamAllows('rosters.approve', anja, [wel]), 'a leader of a team the office rosters answers offers, and doesn’t roster it');
  ok(A.teamAllows('rosters.onDecline', kavi, [sound]) && !A.teamAllows('rosters.onDecline', kavi, [wel]) && !A.teamAllows('rosters.onDecline', anja, [wel]),
    'what happens when someone can’t make it: a leader chooses it for a team they roster, not for one the office rosters');
  ok(A.teamAllows('rosters.askAway', kavi, [sound]) && !A.teamAllows('rosters.askAway', kavi, [wel]) && !A.teamAllows('rosters.askAway', anja, [wel]) && A.teamAllows('rosters.askAway', { kind: 'rosters', ids: ['sipho'] }, [wel])
    && !A.teamAllows('rosters.askAway', { kind: 'pastor', ids: ['t'] }, all) && !A.teamAllows('rosters.askAway', { kind: 'partner', ids: ['tim'] }, all),
    'asking a team for days away: its leaders for a team they roster; the office (a Roster coordinator) for the rest; not a Pastor without the rosters tick, nor a volunteer');
  ok(A.teamAllows('rosters.lineups', kavi, [sound]) && !A.teamAllows('rosters.lineups', kavi, [wel]) && !A.teamAllows('rosters.lineups', anja, [wel]) && A.teamAllows('rosters.lineups', { kind: 'rosters', ids: ['sipho'] }, [wel])
    && A.teamAllows('rosters.lineups', { kind: 'pastor', ids: ['t'], ticks: ['rosters'] }, [wel]) && !A.teamAllows('rosters.lineups', { kind: 'pastor', ids: ['t'] }, all) && !A.teamAllows('rosters.lineups', { kind: 'partner', ids: ['tim'] }, all),
    'teams: the office in every department; a department’s leaders while they roster it; not a Pastor without the tick, nor a volunteer (teams-design.md 6.1)');
  ok(A.teamAllows('rosters.openEarly', kavi, [sound]) && !A.teamAllows('rosters.openEarly', kavi, [wel]) && !A.teamAllows('rosters.openEarly', anja, [wel]) && A.teamAllows('rosters.openEarly', { kind: 'rosters', ids: ['sipho'] }, [wel])
    && !A.teamAllows('rosters.openEarly', { kind: 'pastor', ids: ['t'] }, all) && !A.teamAllows('rosters.openEarly', { kind: 'partner', ids: ['tim'] }, all),
    'opening a month early: a department’s leaders while they roster it, and the office – not a leader of one the office rosters, a Pastor without the tick, or a volunteer');
  // Conflicts (roster-conflicts-design.md 5): positions by the church office; happy to cover by an Administrator; the Okay by the office and a
  // department's own leaders while they roster it
  ok(A.teamAllows('rosters.conflicts', { kind: 'rosters', ids: ['sipho'] }, all) && A.teamAllows('rosters.conflicts', { kind: 'admin', ids: ['l'] }, all) && A.teamAllows('rosters.conflicts', { kind: 'pastor', ids: ['t'], ticks: ['rosters'] }, all)
    && !A.teamAllows('rosters.conflicts', { kind: 'pastor', ids: ['t'] }, all) && !A.teamAllows('rosters.conflicts', kavi, [sound]) && !A.teamAllows('rosters.conflicts', { kind: 'partner', ids: ['tim'] }, all),
    'conflicts between positions: whoever may change positions (Administrators, Roster coordinators, Pastors with the Manage rosters tick) – not a department leader');
  ok(A.teamAllows('rosters.cover', { kind: 'admin', ids: ['l'] }, all) && !A.teamAllows('rosters.cover', { kind: 'rosters', ids: ['sipho'] }, all) && !A.teamAllows('rosters.cover', { kind: 'pastor', ids: ['t'], ticks: ['rosters'] }, all) && !A.teamAllows('rosters.cover', kavi, all),
    'happy to cover: Administrators only');
  ok(A.teamAllows('rosters.okay', kavi, [sound]) && !A.teamAllows('rosters.okay', kavi, [wel]) && !A.teamAllows('rosters.okay', anja, [wel]) && A.teamAllows('rosters.okay', { kind: 'rosters', ids: ['sipho'] }, [wel])
    && A.teamAllows('rosters.okay', { kind: 'admin', ids: ['l'] }, all) && !A.teamAllows('rosters.okay', { kind: 'pastor', ids: ['t'] }, all) && !A.teamAllows('rosters.okay', { kind: 'partner', ids: ['tim'] }, all),
    'the Okay: the office and a department’s leaders for a department they roster (not one the office rosters)');
  ok(A.teamAllows('rosters.message', kavi, [sound]) && A.teamAllows('rosters.message', anja, [wel]) && !A.teamAllows('rosters.message', kavi, [wel]) && !A.teamAllows('rosters.message', { kind: 'rosters', ids: ['sipho'] }, all) && !A.teamAllows('rosters.message', { kind: 'admin', ids: ['l'] }, all)
    && !A.teamAllows('rosters.message', { kind: 'pastor', ids: ['t'], ticks: ['rosters'] }, all) && !A.teamAllows('rosters.message', { kind: 'partner', ids: ['tim'] }, all) && !A.teamAllows('rosters.message', { kind: 'attendee', ids: [''] }, all) && A.teamAllows('rosters.message', { kind: 'admin', ids: ['kavi'] }, [sound]),
    'a leader’s message: every department they lead, whoever rosters it; not the church office, a Pastor or a volunteer as such (firestore.rules ledNote)');
  ok(A.teamAllows('rosters.reminders', { kind: 'rosters', ids: ['sipho'] }, all) && !A.teamAllows('rosters.reminders', kavi, all) && !A.teamAllows('rosters.reminders', { kind: 'pastor', ids: ['t'] }, all)
    && A.teamAllows('rosters.sms', { kind: 'admin', ids: ['l'] }, all) && !A.teamAllows('rosters.sms', { kind: 'rosters', ids: ['sipho'] }, all),
    'reminders: the roster team says when they go; only an Administrator switches SMS on or sets its limit');
  ok(A.teamAllows('rosters.recordSms', anja, [wel]) && !A.teamAllows('rosters.recordSms', anja, [sound]) && A.teamAllows('rosters.recordSms', { kind: 'pastor', ids: ['t'] }, all) && !A.teamAllows('rosters.recordSms', { kind: 'partner', ids: ['tim'] }, all),
    'an SMS agreement: the leader of any team the person serves on (the office’s teams too), a Pastor, the office – never another volunteer');
  ok(/allow read: if mine\(pid\) \|\| office\(\) \|\| robot\(\)/.test(rules) && /function office\(\) \{ return isRole\(\['admin', 'pastor', 'rosters'\]\); \}/.test(rules) && /remindOffice\(c\) \{ return is\(c, \['admin', 'pastor', 'rosters'\]\); \}/.test(fake),
    'firestore.rules and its copy: who sees and records reminder choices is who js/access.js says');
  ok(!A.teamAllows('rosters.leaderEdit', kavi, [sound], () => false) && A.teamAllows('rosters.leaderEdit', { kind: 'rosters', ids: ['sipho'] }, [sound], () => false), 'a month closed to leaders stays open to the roster team');
  ok(['rosters.publish', 'rosters.appoint'].every(p => !A.teamAllows(p, kavi, all)) && A.teamAllows('rosters.seeDrafts', kavi, all) && !A.teamAllows('rosters.seeDrafts', { kind: 'partner', ids: ['tim'] }, all), 'leaders see drafts, and never publish or appoint; a volunteer does none of it');
  ok(A.teamAllows('rosters.appoint', { kind: 'pastor', ids: ['t'] }, all) && !A.teamAllows('rosters.publish', { kind: 'pastor', ids: ['t'] }, all) && A.teamAllows('rosters.publish', { kind: 'pastor', ticks: ['rosters'], ids: ['t'] }, all), 'every Pastor appoints leaders; publishing needs the rosters tick');
  const dates = (kind, ids, more) => A.teamAllows('rosters.dates', Object.assign({ kind, ids, extra: ['sec'] }, more), all);
  ok(['admin', 'rosters', 'pastor'].every(k => dates(k, ['x'])) && dates('partner', ['sec']) && dates('kids', ['sec']), 'service dates: Administrators, Roster coordinators, Pastors and the church secretary');
  ok(!dates('attendee', ['sec']) && !dates('partner', ['kavi']) && !dates('partner', ['x']) && !dates('kids', ['x']) && !dates('partner', []) && !dates('partner', [''], { extra: [''] }) && !dates('partner', ['sec'], { extra: undefined }), '…never a secretary who is an attendee, a team leader or anyone else');
  ok(/function setsDates\(\) \{ return isRole\(\['admin', 'rosters', 'pastor'\]\) \|\| secretary\(\); \}/.test(rules) && /function setsDates\(c\) \{ return is\(c, \['admin', 'rosters', 'pastor'\]\)/.test(fake), '…and the rules and their copy say the same');
  ok(!A.leadsTeam({ leaderIds: [''] }, ['']) && !A.leadsTeam(null, ['kavi']) && A.isTeamPerm('rosters.lead') && !A.isTeamPerm('rosters.manage'), 'nobody leads by having no id');
}

// Find a Midweek Group: asking to join (decided 16 Dec 2026; firestore.rules lifeAsks)
{
  const lgA = { id: 'lgA', type: 'life', leaderIds: ['lee'] }, care = { id: 'cg', leaderIds: ['lee'] }, st = { secretaryIds: ['sue'] };
  ok(A.answersAsks({ kind: 'admin', ids: ['x'] }, lgA) && A.answersAsks({ kind: 'pastor', ids: ['x'] }, lgA) && A.answersAsks({ kind: 'partner', ids: ['amy', 'lee'] }, lgA),
    'requests to join: the group’s leaders (a shared sign-in too), Administrators and Pastors answer');
  ok(!A.answersAsks({ kind: 'partner', ids: ['sue'] }, lgA) && !A.answersAsks({ kind: 'rosters', ids: ['x'] }, lgA) && !A.answersAsks({ kind: 'partner', ids: ['lee'] }, care) && !A.answersAsks({ kind: 'partner', ids: [''] }, { type: 'life', leaderIds: [''] }) && !A.answersAsks({ kind: 'partner', ids: ['lee'] }, null),
    '…never the church secretary, a Roster coordinator, a Care Group’s leader, or someone with no id');
  ok(A.seesAsks({ kind: 'partner', ids: ['sue'] }, st, []) && A.seesAsks({ kind: 'partner', ids: ['lee'] }, {}, [lgA]) && A.seesAsks({ kind: 'pastor', ids: [] }, {}, []) && !A.seesAsks({ kind: 'partner', ids: ['amy'] }, st, [lgA, care]) && !A.seesAsks({ kind: 'kids', ids: ['lee'] }, {}, [care]),
    '…seen by the office (the secretary reads them), and a leader sees their own groups’ – nobody else');
  ok(A.mayAskToJoin({ familyRole: 'adult' }, '2026-12-16') && !A.mayAskToJoin({ familyRole: 'child' }, '2026-12-16') && !A.mayAskToJoin({ birthDate: '2010-01-01' }, '2026-12-16') && !A.mayAskToJoin(null),
    '…and under-18s are not offered Ask to join');
  ok(/allow update: if answers\(resource\.data\) && onlyChanges\(\['status', 'reply', 'by', 'updatedAt'\]\)/.test(rules) && /function lifeAnswers\(c, d\) \{ var g = docs\['careGroups\/' \+ d\.groupId\]; return is\(c, \['admin', 'pastor'\]\)/.test(fake),
    '…and the rules and their copy say the same');
}

console.log(fails ? `\n${fails} FAILED` : '\nAll passed');
process.exit(fails ? 1 : 0);
