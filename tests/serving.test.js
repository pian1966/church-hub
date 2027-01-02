/* Tests for js/serving.js (services, special services). Run: node tests/serving.test.js */
'use strict';
const S = require('../js/serving.js');
let fails = 0;
function ok(c, what) { if (!c) { fails++; console.log('  ✗ ' + what); } else console.log('  ✓ ' + what); }

ok(['2024-03-31', '2025-04-20', '2026-04-05', '2027-03-28', '2028-04-16', '2038-04-25'].join() === [2024, 2025, 2026, 2027, 2028, 2038].map(S.easter).join(), 'Easter Sunday is worked out for any year');
const x = Object.fromEntries(S.specials(2027).map(s => [s.name, s.date]));
ok(x['Ash Wednesday'] === '2027-02-10' && x['Palm Sunday'] === '2027-03-21' && x['Maundy Thursday'] === '2027-03-25' && x['Tenebrae'] === '2027-03-25' && x['Good Friday'] === '2027-03-26', 'Lent and Holy Week follow Easter (2027)');
ok(x['Ascension Day'] === '2027-05-06' && x['Pentecost (Whitsunday)'] === '2027-05-16' && x['Trinity Sunday'] === '2027-05-23', 'Ascension and Pentecost follow Easter');
ok(x['Advent Sunday'] === '2027-11-28' && S.specials(2026).find(s => s.name === 'Advent Sunday').date === '2026-11-29' && x['Christmas Day'] === '2027-12-25', 'Advent Sunday and Christmas');
ok(x['Remembrance Sunday'] === '2027-11-14' && x['Mother’s Day'] === '2027-05-09' && x['Christ the King'] === '2027-11-21', 'Sundays fixed by the calendar (Remembrance, Mother’s Day, Christ the King)');
ok(x['Wedding'] === '' && S.specials(2027).every(s => s.name && s.when), 'occasions have no fixed date');
ok(S.specialDate('good friday', '2026-10-29') === '2027-03-26' && S.specialDate('Christmas Day', '2026-10-29') === '2026-12-25' && S.specialDate('Funeral', '2026-10-29') === '', 'the next date for a suggestion (this year, or next year once it has passed)');

console.log('Services: look, mood, and what runs where');
const SP = 'memorial,christmas,maundy-thursday,tenebrae,good-friday,easter-sunday,ascension';
ok(S.slots({}).map(x => x.id).join() === '08:00,10:00,17:00' && S.specialSlots({}).map(x => x.id).join() === SP && S.allSlots({}).length === 10, 'Sunday services (8am, 10am, 5pm) and special services (Memorial, Christmas, Maundy Thursday, Tenebrae, Good Friday, Easter Sunday, Ascension)');
const saved = { serviceSlots: [{ id: '08:00', label: '8am', day: 0, time: '08:00' }, { id: '09:30@hall', label: '9:30am', day: 0, time: '09:30', venue: 'Hall' }] };
ok(S.slots(saved).map(x => x.id).join() === '08:00,09:30@hall' && S.specialSlots(saved).map(x => x.id).join() === SP, 'a church’s own Sunday services keep the special ones too');
const gone = { serviceSlots: S.removeSlot({}, 'tenebrae') };
ok(S.specialSlots(gone).length === 6 && S.savedSlots(gone).length === 10 && S.findSpecial('Tenebrae', gone) === null, 'a church that doesn’t hold Tenebrae can remove it (and it isn’t added back)');
const palm = { serviceSlots: S.addSpecialSlot({}, 'Palm Sunday') };
ok(S.findSpecial('palm sunday', palm).feast === 'Palm Sunday' && S.specialSlots(palm).length === 8 && S.removeSlot(palm, 'palm-sunday').length === 10, 'it can add its own (Palm Sunday, with its date in the church year) and remove it completely');
ok(S.findSpecial('Tenebrae', { serviceSlots: S.addSpecialSlot(gone, 'tenebrae') }).id === 'tenebrae', 'adding a removed one again brings it back');
ok(S.findSpecial('Easter Day', {}).id === 'easter-sunday' && S.findSpecial('Christmas Day', {}).id === 'christmas' && S.findSpecial('Wedding', {}) === null, 'a special service is found by its name or its day (Easter Day → Easter Sunday)');
ok(S.allSlots({}).map(x => S.themeOf(x).id).join() === 'sunrise,morning,sunset,candlelight,christmas,holyweek,candlelight,cross,easter,sky', 'each service’s look: sunrise, morning, sunset; candlelight, Christmas star, bread and wine, candlelight, the cross, Easter morning, sky');
ok(S.themeOf({ id: 'x', time: '12:30' }).id === 'midday' && S.themeOf({ id: 'y', time: '19:00' }).id === 'evening' && S.themeOf({ id: 'z', time: '18:00', theme: 'sunrise' }).id === 'sunrise', 'a new service gets a look from its time, unless one is chosen');
ok(S.moodsOf(S.allSlots({})[0]).includes('Sunday school') && S.moodsOf(S.allSlots({})[1]).includes('Hymns') && S.moodsOf(S.allSlots({})[2]).includes('Band'), 'the usual moods: children at 8am, hymns at 10am, a band at 5pm');
ok(S.moodsOf({ id: '08:00', moods: [] }).length === 0 && S.updateSlot({}, '10:00', { moods: ['Quiet'] }).find(x => x.id === '10:00').moods.join() === 'Quiet', 'a church can change the moods (even to none)');
const [eight, ten, five, mem, xmas] = S.allSlots({});
const host = { id: 'h', teamId: 't', times: [] }, creche = { id: 'c', teamId: 't', times: ['08:00'] }, teas = { id: 'm', teamId: 'u', times: ['memorial'] };
ok(S.runsAtSlot(host, eight) && S.runsAtSlot(host, five) && !S.runsAtSlot(host, mem) && S.runsAtSlot(teas, mem) && !S.runsAtSlot(teas, ten) && !S.runsAtSlot(creche, ten), 'every Sunday service unless narrowed down; Memorial only when named');
ok(!S.runsAtSlot(host, xmas) && S.runsAtSlot({ times: ['christmas'] }, xmas), 'special services have only the positions the Administrator chooses');
ok(S.toggleTimes(host, '17:00', {}).join() === '08:00,10:00', 'switching a position off at 5pm keeps it at 8am and 10am');
ok(S.toggleTimes({ times: ['08:00', '10:00'] }, '17:00', {}).join() === '', 'switching it back on at 5pm means every service again');
ok(S.toggleTimes(host, 'memorial', {}).join() === '08:00,10:00,17:00,memorial', 'adding Memorial names every service it runs at');
ok(S.toggleTimes({ times: ['08:00'] }, 'good-friday', {}).join() === '08:00,good-friday', 'and adding Good Friday keeps 8am');
ok(S.toggleTimes(teas, 'memorial', {}).join() === 'none' && S.allSlots({}).every(x => !S.runsAtSlot({ times: ['none'] }, x)), 'switched off everywhere is not the same as every service');
const st = S.structure(ten, [{ id: 't', name: 'A' }, { id: 'u', name: 'B' }], [host, creche, teas]);
ok(st.length === 1 && st[0].positions.map(p => p.id).join() === 'h', 'what a volunteer sees at 10am: only departments with positions there');
ok(S.structure(mem, [{ id: 't' }, { id: 'u' }], [host, creche, teas]).map(x => x.team.id).join() === 'u', 'and at a memorial only memorial teas');
const m = S.missing([{ id: 'old', name: 'Operational' }], []);
ok(!m.teams.some(t => t.name === 'Service Leading') && m.positions.filter(p => p.teamId === 'old').length === 5, 'the department once called Operational (Elvanto: Service) is now Service Leading – not added twice');

console.log('Holy Communion: which Sundays, one-off changes, and which positions');
const cs = {};   // the usual services: 10am on the 1st Sunday, 8am and 5pm on the 2nd
const svc = (date, slot, more) => Object.assign({ id: date + slot, date, time: slot, slot }, more || {});
ok(S.hasCommunion(svc('2026-12-06', '10:00'), cs) && !S.hasCommunion(svc('2026-12-06', '08:00'), cs) && !S.hasCommunion(svc('2026-12-06', '17:00'), cs), '1st Sunday (6 Dec 2026): communion at 10am only');
ok(!S.hasCommunion(svc('2026-12-13', '10:00'), cs) && S.hasCommunion(svc('2026-12-13', '08:00'), cs) && S.hasCommunion(svc('2026-12-13', '17:00'), cs), '2nd Sunday (13 Dec): communion at 8am and 5pm');
ok(!S.hasCommunion(svc('2026-11-29', '10:00'), cs) && !S.hasCommunion(svc('2026-11-29', '08:00'), cs), 'a 5th Sunday: no communion as usual');
ok(S.hasCommunion(svc('2026-11-29', '10:00', { communion: true }), cs) && !S.hasCommunion(svc('2026-12-06', '10:00', { communion: false }), cs), 'a one-off change for a day wins over the pattern');
ok(S.usualCommunion(svc('2026-12-06', '10:00', { communion: false }), cs) === true, 'what the pattern would have given is still known');
ok(S.hasCommunion(svc('2026-12-25', 'christmas', { special: true }), cs), 'special services: their communion positions decide');
const every = { serviceSlots: [{ id: '09:00', label: '9am', day: 0, time: '09:00', communion: 'every' }, { id: '18:00', label: '6pm', day: 0, time: '18:00', communion: [] }, { id: '07:00', label: '7am', day: 0, time: '07:00', communion: ['last', 3] }] };
ok(S.hasCommunion(svc('2026-12-13', '09:00'), every) && !S.hasCommunion(svc('2026-12-06', '18:00'), every), 'every week, or never');
ok(S.hasCommunion(svc('2026-12-27', '07:00'), every) && S.hasCommunion(svc('2026-12-20', '07:00'), every) && !S.hasCommunion(svc('2026-12-13', '07:00'), every), 'the last Sunday and the 3rd');
ok(S.hasCommunion(svc('2026-12-13', '11:00'), { serviceSlots: [{ id: '11:00', label: '11am', day: 0, time: '11:00' }] }), 'a church’s own new service has communion every week until chosen');
const tenAm = S.slots(cs)[1];
ok(JSON.stringify(S.toggleCommunionWeek(tenAm, 3)) === '[1,3]' && JSON.stringify(S.toggleCommunionWeek(tenAm, 1)) === '[]' && S.toggleCommunionWeek(tenAm, 'every') === 'every' && JSON.stringify(S.toggleCommunionWeek(tenAm, 'never')) === '[]', 'tapping weeks on and off');
ok(S.toggleCommunionWeek({ communion: [1, 2, 3, 4] }, 5) === 'every' && JSON.stringify(S.toggleCommunionWeek({ communion: 'every' }, 2)) === '[2]', 'all five weeks is every week; from every week, one tap picks that week');
ok(S.nextCommunions(tenAm, '2026-11-16', 3).join() === '2026-12-06,2027-01-03,2027-02-07' && S.nextCommunions({ day: 0, communion: [] }, '2026-11-16').length === 0, 'the next communion Sundays');
ok(S.isCommunion({ name: 'Communion – Providing' }) && S.isCommunion({ name: 'Communion Servers' }) && !S.isCommunion({ name: 'Collection Servers' }) && !S.isCommunion({ name: 'Tea Duty' }) && !S.isCommunion({ name: 'Servers (Collection & Communion)', communion: false }) && S.isCommunion({ name: 'Chalice bearers' }) && S.isCommunion({ name: 'Ushers', communion: true }), 'communion positions: by name until ticked or unticked');
const hosp = S.missing([{ id: 'h', name: 'Hospitality' }, { id: 'm', name: 'Music' }], [{ id: 'old-srv', teamId: 'h', name: 'Servers (Collection & Communion)', communion: true }]);
ok(hosp.renames.length === 1 && hosp.renames[0].id === 'old-srv' && hosp.renames[0].to === 'Communion Servers' && !hosp.positions.some(p => p.name === 'Communion Servers')
  && ['Collection Servers', 'Ushers', 'Recorded Music'].every(n => hosp.positions.some(p => p.name === n)), 'the old Servers (Collection & Communion) becomes Communion Servers (people kept); Collection Servers, Ushers and Recorded Music are added');
ok(!hosp.positions.find(p => p.name === 'Collection Servers').communion, 'collection servers are needed with or without communion');
ok(S.missing([{ id: 'h', name: 'Hospitality' }], [{ id: 'x', teamId: 'h', name: 'Communion Servers' }, { id: 'y', teamId: 'h', name: 'Servers (Collection & Communion)' }]).renames.length === 0, 'nothing renamed when Communion Servers is already there');
ok(S.findPosition('Servers (Collection & Communion)', [{ id: 'a', name: 'Communion Servers' }]).id === 'a' && S.findPosition('Servers (Collection & Communion)', [{ id: 'b', name: 'Servers (Collection & Communion)' }]).id === 'b', 'Elvanto’s combined servers: Communion Servers, or the old position if not renamed yet');
ok(S.missing([], []).positions.filter(p => p.communion).map(p => p.id).join() === 'pos-comm-lead,pos-comm-provide,pos-servers', 'the usual communion positions are marked');

console.log('The order of departments, and folding one into another');
const TM = ['Technical', 'Teens', 'Music', 'Creche', 'Hospitality', 'Children', 'Extra Slot', 'Operational', 'Welcome', 'Prayer', 'Memorial Service'].map((n, i) => ({ id: 't' + i, name: n }));
ok(S.orderTeams(TM).map(t => t.name).join() === 'Welcome,Operational,Extra Slot,Hospitality,Music,Creche,Children,Teens,Technical,Memorial Service,Prayer', 'the usual order: welcome, operational, extra slot, hospitality, music, creche, children, teens, technical (then the rest)');
const mv = S.moveTeam(TM, 't0', -1), byId = Object.fromEntries(mv.map(x => [x.id, x.order]));
const moved = S.orderTeams(TM.map(t => Object.assign({}, t, { order: byId[t.id] })));
ok(moved.map(t => t.name).slice(7, 9).join() === 'Technical,Teens' && S.moveTeam(TM, 't8', -1).length === 0, 'a team moves up one place (and the first can’t go higher)');
const DR = ['a', 'b', 'c', 'd'].map((id, i) => ({ id, order: i })), dragged = shown => S.arrangeTeams(DR, shown).map(x => x.id).join();
ok(dragged(['d', 'a', 'b', 'c']) === 'd,a,b,c', 'a team dragged to the front');
ok(dragged(['c', 'a']) === 'c,b,a,d', 'with a service chosen, the teams not shown stay where they are');
ok(dragged(['zz', 'b', 'b']) === 'a,b,c,d', 'unknown or repeated ids change nothing');
// The order of positions inside a department (dragged on Departments and positions)
const CP = [{ id: 'asst', teamId: 'kids' }, { id: 'door', teamId: 'wel' }, { id: 'teach', teamId: 'kids' }, { id: 'helper', teamId: 'kids' }];
const pids = l => l.map(p => p.id).join();
ok(pids(S.orderPositions(CP)) === 'asst,door,teach,helper', 'positions nobody has moved stay as they were');
const put = (list, moves) => list.map(p => { const m = moves.filter(x => x.id === p.id)[0]; return m ? Object.assign({}, p, { order: m.order }) : p; });
const up = S.arrangePositions(CP.filter(p => p.teamId === 'kids'), ['teach', 'asst', 'helper']);
ok(pids(S.orderPositions(put(CP, up))) === 'teach,door,asst,helper', 'the teacher moves above the assistant; another department’s position keeps its place');
ok(pids(S.orderPositions(put(CP, up).concat({ id: 'new', teamId: 'kids' }))) === 'teach,door,asst,helper,new', 'a position added later goes to the end of its department');
ok(S.arrangePositions(CP.filter(p => p.teamId === 'kids'), ['helper', 'asst']).map(x => x.id).join() === 'helper,teach,asst', 'with a service chosen, the positions not shown stay where they are');
const KP = [{ id: 'a', teamId: 'm1', name: 'Singers', order: 1 }, { id: 'b', teamId: 'm1', name: 'Piano', order: 0 }, { id: 'c', teamId: 'm2', name: 'Drums', order: 0 }];
ok(S.orderPositions(put(KP, []).map(p => { const q = S.mergeTeam('m2', 'm1', KP, [], []).positions.filter(x => x.id === p.id)[0]; return q || p; })).filter(p => p.teamId === 'm1').map(p => p.id).join() === 'b,a,c', 'merging departments: the positions that move across go after the ones already there');
const MP = [{ id: 'a', teamId: 'm1', name: 'Singers', needed: 2 }, { id: 'b', teamId: 'm2', name: 'singers', needed: 3 }, { id: 'c', teamId: 'm2', name: 'Keyboard', needed: 1 }];
const MK = [{ id: 'k1', positionId: 'a', personId: 'p1' }, { id: 'k2', positionId: 'b', personId: 'p1' }, { id: 'k3', positionId: 'b', personId: 'p2' }];
const mg = S.mergeTeam('m2', 'm1', MP, MK, [{ id: 'x', positionId: 'b', personId: 'p2' }]);
ok(mg.removePositions.join() === 'b' && mg.positions.map(p => p.id + p.teamId + p.needed).join() === 'am13,cm11', 'merging: the same position joins the one already there (keeping the larger number needed), a new one moves across');
ok(mg.removeSkills.join() === 'k2' && mg.skills.map(k => k.id + k.positionId).join() === 'k3a' && mg.assignments.map(a => a.positionId).join() === 'a', 'its people and their turns go with it, nobody twice');

const NP = [{ id: 'd1', teamId: 'w1', name: 'Door', needed: 1, neededBy: { '10:00': 2 } }, { id: 'd2', teamId: 'w2', name: 'Door', needed: 1, neededBy: { '17:00': 3 } }];
const lg = S.mergeTeam('m2', 'm1', MP, MK, [], [{ id: 'L', kind: 'lineup', teamId: 'm2', name: 'Band B', memberIds: ['p2'], seats: [{ id: 'p2', p: 'b', n: 'P2' }] }, { id: 'F', kind: 'together', memberIds: ['p2'] }],
  [{ id: 'm1', lineupNames: { K: 'Band A' } }, { id: 'm2', lineupNames: { L: 'Band B' } }]);
ok(lg.groups.length === 1 && lg.groups[0].teamId === 'm1' && lg.groups[0].seats[0].p === 'a', 'joining two departments moves their teams, seats following a joined position');
ok(lg.lineupNames.K === 'Band A' && lg.lineupNames.L === 'Band B' && S.mergeTeam('m2', 'm1', MP, MK, []).lineupNames === null, 'and their names join the remaining department; nothing when no team moved');
const nm = S.mergeTeam('w2', 'w1', NP, [], []), kept = nm.positions[0] || {};
ok(nm.removePositions.join() === 'd2' && kept.id === 'd1' && kept.needed === 1 && kept.neededBy && kept.neededBy['10:00'] === 2 && kept.neededBy['17:00'] === 3, 'merging keeps each service’s own number (2 at the 10am, 3 at the 5pm)');
const nm2 = S.mergeTeam('w2', 'w1', [{ id: 'e1', teamId: 'w1', name: 'Keys', needed: 2, neededBy: { '08:00': 1 } }, { id: 'e2', teamId: 'w2', name: 'Keys', needed: 1 }], [], []);
ok(!nm2.positions.length, '… and changes nothing when the position already there needs as many everywhere');

console.log('Volunteering in plain words');
ok(S.fillCount([{ positionId: 'door', frequency: 'break' }], { id: 'door' }).resting === 1, 'taking a break is counted apart');
const OLD = { weekly: 'Weekly', fortnightly: 'Every 2 weeks', monthly: 'Monthly', quarterly: 'Quarterly', emergency: 'Emergency only', occasional: 'Now and then', break: 'Taking a break' };
ok(Object.keys(OLD).every(f => S.freqShort(f) === OLD[f]) && S.freqShort('') === 'Every 2 weeks' && S.freqShort(undefined) === 'Every 2 weeks', 'every value ever saved still shows in words (never a code such as “emergency”)');
ok(S.FREQUENCIES.map(f => f[1]).join() === 'Weekly,Every 2 weeks,Monthly,Quarterly,Emergency only' && S.USUAL_FREQ === 'fortnightly', 'one list of how often, “Every 2 weeks” filled in');
ok(S.freqChoices('occasional')[0][0] === 'occasional' && S.freqChoices('break').length === 6 && S.freqChoices('monthly').length === 5 && S.freqChoices().length === 5, 'a saved value that isn’t on the list is kept as a choice');
const door = { id: 'door', name: 'Door', times: [] }, kids = { id: 'kids', name: 'Creche', times: ['08:00'] }, off = { id: 'off', name: 'Old', times: ['none'] };
ok(S.positionSlots(door, {}).map(x => x.id).join() === '08:00,10:00,17:00' && S.positionSlots(kids, {}).map(x => x.id).join() === '08:00' && !S.positionSlots(off, {}).length, 'a position’s services are always spelt out (no services ticked = every Sunday service)');
ok(S.skillSlots({ times: ['10:00'] }, door, {}).map(x => x.id).join() === '10:00' && S.skillSlots({ times: [] }, door, {}).length === 3 && S.skillSlots({ times: ['10:00'] }, kids, {}).length === 0, 'a volunteer’s services: the ones they chose, where the position runs');
const sk = [{ positionId: 'door', frequency: 'weekly', times: ['10:00'] }, { positionId: 'door', frequency: 'emergency' }, { positionId: 'door', frequency: 'monthly', times: ['08:00'] }, { positionId: 'door', frequency: 'fortnightly' }, { positionId: 'kids', frequency: 'weekly' }];
const c = S.fillCount(sk, door), c10 = S.fillCount(sk, door, S.allSlots({})[1]);
ok(c.all === 4 && c.weekly === 2 && c.monthly === 1 && c.backup === 1, 'who can fill a position, counted by how often (any week, monthly, backup)');
ok(c10.all === 3 && c10.weekly === 2 && c10.backup === 1 && c10.monthly === 0, '… and at one service only');

console.log('Renaming a department or a position (departments-design.md section 5.2, tests 1–11)');
const starter = S.missing([], []);
ok(S.missing(starter.teams, starter.positions).teams.length === 0 && S.missing(starter.teams, starter.positions).positions.length === 0, 'with every starter record present, nothing is missing');
/* the short starter set a new church gets in one tap (13g): four departments, ten positions; the full set stays for the Elvanto import */
const short = S.starter([], []);
ok(short.teams.map(t => t.name).join() === 'Welcome,Music,Children,Tea' && short.positions.length === 10 && !short.renames.length, 'starter: an empty church gets four departments and ten positions');
ok(short.positions.map(p => p.name + ' ' + p.needed).join(', ') === 'Welcoming & Service Assistant 2, Ushers 2, Singers 2, Piano 1, Sound Desk 1, Children’s Church Teacher 1, Children’s Church Assistant 1, Creche Duty 1, Tea Duty 2, Providing Eats 1', 'starter: their names and numbers as in the full set');
ok(short.positions.every(p => p.times.length === 0 && !p.communion), 'starter: every Sunday service (not Christ Church’s 8am or 10am)');
ok(S.starter(short.teams, short.positions).teams.length === 0 && S.starter(short.teams, short.positions).positions.length === 0, 'starter: a second time adds nothing');
ok(S.starter(starter.teams, starter.positions).teams.length === 0 && S.starter(starter.teams, starter.positions).positions.length === 0, 'starter: a church with the full set is offered nothing');
const own = S.starter([{ id: 'mine', name: 'music' }], [{ id: 'keys', teamId: 'mine', name: 'Keys' }]);
ok(!own.teams.some(t => /music/i.test(t.name)) && own.positions.filter(p => p.teamId === 'mine').length === 3, 'starter: a church’s own Music department is used, never a second one');
const later = S.missing(short.teams, short.positions);
ok(later.teams.every(t => later.positions.some(p => p.teamId === t.id)) && later.positions.length === 20, 'the full set on top of the starter: the other 20 positions, and no empty department');
const noPiano = r => starter.positions.map(p => p.id === 'pos-piano' ? Object.assign({}, p, { name: 'Piano/Keyboard', aka: ['Piano'] }) : p);
const mP = S.missing(starter.teams, noPiano());
ok(mP.positions.length === 0 && mP.renames.length === 0 && mP.teams.length === 0, 'after Piano becomes Piano/Keyboard, Piano is not offered again');
const ids = new Set(starter.positions.map(p => p.id));
ok(S.missing(starter.teams, starter.positions.map(p => Object.assign({}, p, { name: 'Renamed ' + p.id }))).positions.every(p => !ids.has(p.id)), 'a record whose id already exists is never offered, whatever its name');
const musicTeams = starter.teams.map(t => t.id === 'dept-music' ? Object.assign({}, t, { name: 'Worship', aka: ['Music'] }) : t);
const mM = S.missing(musicTeams, starter.positions);
ok(mM.teams.length === 0 && mM.positions.length === 0, 'after Music becomes Worship, neither Music nor its positions come back');
const mine = [{ id: 'te123', name: 'Worship', aka: ['Music'] }];
const mH = S.missing(mine.concat(starter.teams.filter(t => t.id !== 'dept-music')), []);
ok(!mH.teams.some(t => t.id === 'dept-music'), 'a hand-made department that was called Music is not offered as Music again');
ok(S.findPosition('Piano', noPiano()).id === 'pos-piano' && S.findPosition('Guitarists', [{ id: 'g', name: 'Lead Guitar', aka: ['Guitar'] }]).id === 'g' && S.findPosition('Piano/Keyboard', noPiano()).id === 'pos-piano', 'Elvanto’s old names (and Church & Trellis’s own aliases) still find a renamed position');
ok(S.findPosition('Piano', [{ id: 'a', name: 'Piano' }, { id: 'b', name: 'Organ', aka: ['Piano'] }]).id === 'a', 'a name beats an old name when both match');
const rk = (name, extra) => S.teamRank(Object.assign({ name }, extra || {}));
ok(rk('Band', { aka: ['Music'] }) === rk('Music') && rk('Worship', { aka: ['Music'] }) === rk('Music') && rk('Band') > rk('Music') && S.teamRank({ name: 'Band', aka: ['Music'], order: 2 }) === 2, 'a department with no order of its own keeps its place after a rename');
const dept = (id, name) => ({ id, name }), pos = (id, teamId, name, extra) => Object.assign({ id, teamId, name }, extra || {});
const rn = (kind, rec, name, others) => S.rename(kind, rec, name, others || []);
ok(rn('position', pos('p1', 't1', 'Piano'), '').error && rn('position', pos('p1', 't1', 'Piano'), '   ').error, 'empty name is refused, with a reason');
ok(rn('department', dept('t1', 'Music'), 'x'.repeat(60)).record && rn('department', dept('t1', 'Music'), 'x'.repeat(61)).error && rn('position', pos('p1', 't1', 'Piano'), 'x'.repeat(61)).error, 'over 60 characters is refused');
ok(rn('position', pos('p1', 't1', 'Piano'), 'Piano, Keys').error === 'Use / or & instead of a comma.' && rn('position', pos('p1', 't1', 'Piano'), 'Piano/Keys').record && rn('department', dept('t1', 'Music'), 'Praise, Worship').record, 'a comma is refused in a position, not in a department');
ok(rn('department', dept('t2', 'Choir'), 'music', [dept('t1', 'Music'), dept('t2', 'Choir')]).error, 'a department can’t take another department’s name (any capitals)');
ok(rn('position', pos('p1', 't1', 'Coffee'), 'Tea-Duty', [pos('p2', 't1', 'Tea Duty')]).error, 'a position can’t take another position’s name in the same department (Tea-Duty = Tea Duty)');
ok(rn('position', pos('p1', 't1', 'Coffee'), 'Tea Duty', [pos('p2', 't2', 'Tea Duty')]).record, 'a position may take a name another department already uses');
ok(rn('position', pos('p1', 't1', 'Piano'), 'Piano').error && rn('position', pos('p1', 't1', 'Piano'), '  Piano ').error, 'the same name again is refused (no change)');
ok(rn('position', pos('p1', 't1', 'Piano'), 'piano').record.name === 'piano', 'only the capitals changing is allowed');
const piano = pos('pos-piano', 'dept-music', 'Piano', { needed: 2, tooltip: 'Keys', signup: 'ask', times: ['10:00'] });
const r1 = rn('position', piano, '  Piano/Keyboard ').record;
ok(r1.name === 'Piano/Keyboard' && r1.aka.join() === 'Piano' && r1.id === 'pos-piano' && r1.needed === 2 && r1.tooltip === 'Keys' && r1.signup === 'ask' && r1.times.join() === '10:00' && piano.name === 'Piano' && !piano.aka, 'a rename changes the name, remembers the old one and leaves every other box (and the original record) alone');
ok(rn('position', pos('c', 't', 'Communion Helpers'), 'Table Helpers').record.communion === true && S.isCommunion(rn('position', pos('c', 't', 'Communion Helpers'), 'Table Helpers').record), 'a position that is communion-only because of its name stays communion-only');
ok(rn('position', pos('c', 't', 'Helpers'), 'Communion Helpers').record.communion === false && !S.isCommunion(rn('position', pos('c', 't', 'Helpers'), 'Communion Helpers').record), 'a position that is not communion-only does not become one by its new name');
ok(rn('position', pos('c', 't', 'Helpers', { communion: true }), 'Servers').record.communion === true && rn('department', dept('t', 'Music'), 'Band').record.communion === undefined, 'a ticked position keeps its tick; a department gets none');
const back = rn('position', r1, 'Piano').record;
ok(back.name === 'Piano' && back.aka.join() === 'Piano/Keyboard', 'renaming back leaves the name out of aka');
let cur = pos('p', 't', 'N0'); for (let i = 1; i <= 8; i++) cur = rn('position', cur, 'N' + i).record;
ok(cur.aka.length === 5 && cur.aka.join() === 'N3,N4,N5,N6,N7' && cur.name === 'N8', 'aka never holds more than 5 names (the oldest go first)');
const d1 = rn('department', dept('dept-music', 'Music'), 'Worship', [dept('dept-music', 'Music'), dept('dept-hospitality', 'Hospitality')]).record;
ok(d1.name === 'Worship' && d1.aka.join() === 'Music', 'a department rename works the same way (its own record in the list doesn’t count as a clash)');

const three = [{ id: '08:00' }, { id: '10:00' }, { id: '17:00' }];
ok(S.timesFor(['08:00', '10:00'], three).join() === '08:00,10:00' && S.timesFor(['08:00', '10:00', '17:00'], three).length === 0 && S.timesFor([], three).length === 0 && S.timesFor('10:00', three).join() === '10:00' && S.timesFor('', three).length === 0 && S.timesFor(['08:00'], [{ id: '08:00' }]).length === 0,
  'Serve: two of three services can be chosen; all, none or a single-service position is kept as “every service” (an empty list)');

// Who hasn't replied, grouped: service → department → position → names (placePeople; display only)
{
  const teams = [{ id: 'hosp', name: 'Hospitality', order: 2 }, { id: 'music', name: 'Music', order: 1 }];
  const positions = [{ id: 'piano', name: 'Piano', teamId: 'music', times: ['08:00', '10:00'] }, { id: 'welc', name: 'Welcoming', teamId: 'hosp', times: ['10:00'] },
    { id: 'band', name: 'Band', teamId: 'music', times: [] }, { id: 'orphan', name: 'Orphan', teamId: 'gone', times: [] }];
  const k = (personId, positionId, extra) => Object.assign({ id: 'k' + personId + positionId, personId, positionId, frequency: 'weekly' }, extra);
  const skills = [k('anna', 'piano'), k('peter', 'piano', { times: ['08:00'] }), k('thandi', 'welc'), k('anna', 'welc'), k('lone', 'orphan')];
  const names = { anna: 'Anna S.', peter: 'Peter M.', thandi: 'Thandi N.', lone: 'Lindiwe L.', nobody: 'Zed Z.' };
  const gp = S.placePeople(['thandi', 'peter', 'anna', 'lone', 'nobody', 'anna'], { skills, positions, teams, settings: {}, nameOf: id => names[id] });
  const line = (g) => g.departments.map(d => d.team.name + ' > ' + d.positions.map(q => q.position.name + ': ' + q.ids.map(id => names[id]).join(', ')).join('; ')).join(' | ');
  ok(gp.groups.map(g => g.slot ? g.slot.label : 'none').join() === '8am,10am,none', 'grouped list: services in time order (no empty 5pm), the “not yet placed” group last');
  ok(line(gp.groups[0]) === 'Music > Piano: Anna S., Peter M.', 'grouped list: 8am has Music › Piano with names in first-name order');
  ok(gp.groups[1].departments.map(d => d.team.name).join() === 'Music,Hospitality', 'grouped list: departments in the church’s own order (Music before Hospitality)');
  ok(gp.groups[1].departments[1].positions[0].ids.map(id => names[id]).join() === 'Anna S.,Thandi N.', 'grouped list: Welcoming at 10am lists Anna and Thandi');
  const last = gp.groups[gp.groups.length - 1];
  ok(last.slot === null && last.ids.map(id => names[id]).join() === 'Lindiwe L.,Zed Z.', 'grouped list: someone with no position, or whose department is gone, is in “not yet placed”, never dropped');
  ok(gp.people === 5 && gp.many === true, 'grouped list: five different people (Anna given twice counts once), and “more than once” is true because Anna is in two places');
  const two = S.placePeople(['anna', 'peter'], { skills: [k('anna', 'piano'), k('peter', 'band', { times: ['08:00'] })], positions: [Object.assign({}, positions[0], { order: 0 }), Object.assign({}, positions[2], { order: 1 })], teams, settings: {}, nameOf: id => names[id] });
  ok(two.groups[0].departments[0].positions.map(q => q.position.name).join() === 'Piano,Band', 'grouped list: positions in the church’s own order once it has one');
  const one = S.placePeople(['peter'], { skills, positions, teams, settings: {}, nameOf: id => names[id] });
  ok(one.many === false && one.groups.length === 1, 'grouped list: nobody appears twice → “more than once” is false');
  ok(S.placePeople([], { skills, positions, teams, settings: {} }).groups.length === 0, 'grouped list: nobody waiting → nothing');
  ok(S.placePeople(['anna'], { skills: [], positions, teams, settings: {} }).groups[0].slot === null, 'grouped list: a phone that holds no skills puts everyone in “not yet placed”');
}

console.log('How often at each service (per-service-frequency-design.md section 9)');
{
  const R = require('../js/roster.js');
  const T8 = '08:00', T10 = '10:00', T17 = '17:00', reader = { id: 'reader', name: 'Reader', times: [] }, day = '2027-02-01';
  const k = (more, freq = 'monthly') => Object.assign({ id: 'p1_reader', personId: 'p1', positionId: 'reader', frequency: freq, times: [T8, T10] }, more);
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const guitar = { id: 'p1_guitar', personId: 'p1', positionId: 'guitar', frequency: 'weekly', times: [T17] };
  ok(S.JOIN_FREQ === 'monthly' && S.USUAL_FREQ === 'fortnightly', 'joining starts at Monthly; “Every 2 weeks” stays what an old record with no answer means');

  const before = JSON.stringify([k(), guitar]), rec = k(), list = [rec, guitar], less = S.tidy(S.applyChange(rec, reader, { kind: 'change', slot: 'any', frequency: 'quarterly' }), reader, {}, day);
  ok(less.frequency === 'quarterly' && JSON.stringify(list) === before, '2: changing how often they read leaves the guitar record, and the one it was made from, exactly as they were');
  const only10 = S.tidy(S.applyChange(k({ times: [T8, T10, T17], at: { [T17]: 'weekly' } }), reader, { slot: T10, frequency: 'fortnightly' }), reader, {}, day);
  ok(same(only10.at, { [T17]: 'weekly', [T10]: 'fortnightly' }) && only10.frequency === 'monthly' && R.freqAt(only10, T8) === 'monthly', '2: …and changing one service leaves every other service as it was');
  const all = S.tidy(S.applyChange(k({ times: [T8, T10, T17], at: { [T17]: 'weekly' } }), reader, { slot: 'any', frequency: 'quarterly' }), reader, {}, day);
  ok(R.freqAt(all, T8) === 'quarterly' && R.freqAt(all, T10) === 'quarterly' && R.freqAt(all, T17) === 'weekly', '3: one answer for the services that share it changes those services only');

  const freq = f => S.tidy(k({ times: [], frequency: f }), reader, {}, day);
  ok(['weekly', 'fortnightly', 'monthly', 'quarterly', 'emergency', 'occasional'].every(f => freq(f).frequency === f && !('pause' in freq(f)) && !('at' in freq(f)) && !freq(f).times.length), '8: every value still in use is kept as it is');
  ok(freq('').frequency === 'fortnightly' && freq(undefined).frequency === 'fortnightly' && freq('break').frequency === 'fortnightly' && same(freq('break').pause, { '*': '' }), '8: a missing one is written as every 2 weeks, and the old break as a break of the position with no end');

  ok(same(S.tidy(k({ pause: { [T8]: '2027-01-31', [T10]: '2027-02-01' } }), reader, {}, day).pause, { [T10]: '2027-02-01' }), '14: a break whose last day has passed is dropped; on its last day it is still kept');
  ok(!('pause' in S.tidy(k({ pause: { '*': '2027-01-31' }, at: {} }), reader, {}, day)) && !('at' in S.tidy(k({ at: {} }), reader, {}, day)), '14: …and no empty box is left behind');
  ok(same(S.tidy(k({ pause: { '*': '' } }), reader, {}, day).pause, { '*': '' }), '14: an open-ended break is kept');
  const t = S.tidy(k({ times: [], at: { [T17]: 'weekly' } }), reader, {}, day);
  ok(same(t.times, [T8, T10, T17]) && t.frequency === 'monthly', 'tidy: with a service of its own, the services are written out in full');
  ok(S.tidy(k({ at: { [T8]: 'weekly', [T10]: 'quarterly' } }, 'weekly'), reader, {}, day).frequency === 'quarterly', 'tidy: when every service has its own, frequency is the least often (what an older app reads)');
  const dropped = S.tidy(k({ at: { [T17]: 'weekly', [T8]: 'break' }, pause: { [T17]: '' } }), reader, {}, day);
  ok(!('at' in dropped) && same(dropped.pause, { [T8]: '' }) && dropped.frequency === 'monthly', 'tidy: lines for a service they don’t serve at go, and “break” is never a how often');
  const src = k({ at: { [T17]: 'weekly' }, pause: { '*': '2020-01-01' } }), kept = JSON.stringify(src); S.tidy(src, reader, {}, day);
  ok(JSON.stringify(src) === kept && S.tidy(k({ trainee: true, offerId: 'o1' }), reader, {}, day).trainee === true && S.tidy(k({ at: { [T8]: 'weekly' }, times: [] }), null, {}, day).frequency === 'monthly', 'tidy: works on a copy, keeps every other box, and copes without the position');
  ok(same(S.tidy(dropped, reader, {}, day), dropped) && same(S.tidy(t, reader, {}, day), t), 'tidy: a second time changes nothing');

  const lowered = k({ times: [T10], at: {} }, 'quarterly'), yes = S.tidy(S.applyChange(lowered, reader, { kind: 'change', slot: T17, frequency: 'weekly' }), reader, {}, day);
  ok(R.freqAt(yes, T10) === 'quarterly' && R.freqAt(yes, T17) === 'weekly' && same(yes.times, [T10, T17]), '24: a yes to “5pm: weekly” after they lowered 10am keeps the lower 10am');
  const joins = S.tidy(S.applyChange(k({ times: [T10, T17], at: { [T17]: 'weekly' } }), reader, { slot: T8, frequency: '' }), reader, {}, day);
  ok(same(joins.times, [T10, T17, T8]) && R.commitOf(joins, T8) === R.commitOf(joins, T10), '24: “serve at 8am too” joins the services that share one answer');
  ok(same(S.applyChange(k({ at: { [T8]: 'weekly' } }), reader, { frequency: 'weekly', times: [T17] }), k({ times: [T17] }, 'weekly')) && S.applyChange(k(), reader, { kind: 'stop' }) === null && S.applyChange(null, reader, { slot: T8 }) === null, '24: an older app’s request is answered whole, as it always was; a stop leaves no record');
  const rest = S.tidy(S.applyChange(k({ at: { [T8]: 'weekly' } }), reader, { kind: 'change', frequency: 'break', times: [T17] }), reader, {}, day);
  ok(same(rest.pause, { '*': '' }) && rest.frequency === 'monthly' && same(rest.at, { [T8]: 'weekly' }) && same(rest.times, [T8, T10]), '24: …its break no longer loses how often they serve');

  const lines = (skill, d, fmt, p = reader) => S.choice(skill, p, {}, d, fmt).lines.join(' · ');
  ok(lines(k()) === 'Monthly, at 8am or 10am' && lines(k({ times: [] })) === 'Monthly, at 8am, 10am or 5pm' && lines(k({ times: [T17] }, '')) === 'Every 2 weeks, at 5pm', '25: an old record in plain words');
  ok(lines(k({ times: [T8, T10, T17], at: { [T17]: 'weekly' }, pause: { [T10]: '2027-03-31' } }), day, d => d.slice(8) + ' March') === 'Monthly, at 8am · Weekly, at 5pm · Taking a break from 10am until 31 March', '25: …and one with its own “how often” and a break');
  ok(lines(k({ pause: { [T10]: '2027-01-31' } }), day) === 'Monthly, at 8am or 10am' && lines(k({ pause: { '*': '' } }), day) === 'Taking a break' && lines(k({ pause: { '*': '2027-03-31' } }), day) === 'Taking a break until 2027-03-31' && lines(k({}, 'break'), day) === 'Taking a break', '25: a break that is over is not mentioned; one of the whole position is the only line');
  const ch = S.choice(k({ times: [T8, T10, T17], at: { [T17]: 'weekly' }, pause: { [T10]: '' } }), reader, {}, day);
  ok(same(ch.served, [T8, T10, T17]) && same(ch.commits, [{ slot: '', slots: [T8], frequency: 'monthly' }, { slot: T17, slots: [T17], frequency: 'weekly' }]) && same(ch.breaks, [{ slot: T10, until: '' }]), '25: the same for a screen to use: services, commitments and breaks');
  ok(lines(k(), day, null, { id: 'reader', times: ['none'] }) === 'Monthly' && !S.choice(null, reader, {}, day).lines.length, '25: a position switched off everywhere, or no record');

  const slots = S.allSlots({}), s8 = slots[0], s17 = slots[2];
  const fc = [k({ times: [], at: { [T17]: 'weekly' } }), k({ times: [], at: { [T17]: 'emergency' } }), k({ times: [], pause: { [T8]: '2027-01-31' } }, 'weekly'), k({ times: [T8] }, 'break')];
  const c8 = S.fillCount(fc, reader, s8, day), c17 = S.fillCount(fc, reader, s17, day), cAll = S.fillCount(fc, reader, null, day);
  ok(same(c8, { all: 4, weekly: 1, monthly: 2, backup: 0, resting: 1 }) && same(c17, { all: 3, weekly: 2, monthly: 0, backup: 1, resting: 0 }), '26: who can fill a position is counted by their answer at the service asked about');
  ok(same(cAll, { all: 4, weekly: 2, monthly: 1, backup: 0, resting: 1 }) && S.fillCount(fc, reader, s8).resting === 2, '26: …for any service, by the most often they serve; without a day a dated break counts');
}

console.log('Serving less, at once (step B1b)');
{
  const LESS = require('./fixtures/serving-less.js'), bad = LESS.filter(c => S.eases(c[2], c[1]) !== c[3]);
  ok(!bad.length && LESS.length > 30, 'eases: ' + LESS.length + ' changes, the same list the security rules answer (tests/rules-rostering.mjs)' + (bad.length ? ' – wrong: ' + bad.map(c => c[0]).join('; ') : ''));
  ok(!S.eases(null, {}) && !S.eases({ frequency: 'monthly' }, null), 'eases: never without a record');
  const T8 = '08:00', T10 = '10:00', T17 = '17:00', day = '2027-02-01', pos = { id: 'read', teamId: 'word', name: 'Reading' }, two = { id: 'keys', times: [T8, T10] };
  const k = (frequency, times, at, pause) => Object.assign({ id: 'p1_read', personId: 'p1', positionId: 'read', frequency, times: times || [] }, at ? { at } : {}, pause ? { pause } : {});
  const j = x => JSON.stringify(x), cut = (rec, want, open) => S.split(rec, pos, {}, want, day, open);
  // the fix: dropping a service never raises the word on the record
  const was = k('monthly', [T8, T17], { [T17]: 'weekly' }), dropped = S.tidy(Object.assign({}, was, { times: [T17] }), pos, {}, day);
  ok(dropped.frequency === 'monthly' && S.eases(dropped, was), 'tidy: monthly at 8am with weekly at 5pm on its own line, 8am dropped: the word on the record stays monthly, so it serves less');
  ok(S.tidy(k('weekly', [T8, T17], { [T8]: 'monthly', [T17]: 'weekly' }), pos, {}, day).frequency === 'monthly', 'tidy: …and it still goes down to the least often of the lines');
  // split
  let x = cut(k('weekly', [T8, T10]), { frequency: 'monthly', times: [T10] });
  ok(x.save && x.save.frequency === 'monthly' && j(x.save.times) === j([T10]) && !x.ask.length, 'split: less often at fewer services is all saved at once');
  x = cut(k('monthly', [T10]), { frequency: 'weekly', times: [T10] });
  ok(!x.save && j(x.ask) === j([{ slot: 'any', frequency: 'weekly' }]), 'split: more often is one request, for the shared group');
  x = cut(k('monthly', [T8, T10]), { frequency: 'monthly', times: [T10, T17] });
  ok(j(x.save.times) === j([T10]) && j(x.ask) === j([{ slot: T17, frequency: '' }]), 'split: one service dropped (now) and one added (a request)');
  x = cut(k('weekly', []), { frequency: 'monthly', times: [], at: { [T17]: 'weekly' } });
  ok(x.save.frequency === 'monthly' && j(x.save.times) === '[]' && j(x.ask) === j([{ slot: T17, frequency: 'weekly' }]), 'split: the others less often (now), 5pm with its own how often (a request)');
  x = cut(k('monthly', [T8, T17], { [T17]: 'monthly' }), { frequency: 'quarterly', times: [T8, T17], at: { [T17]: 'weekly' } });
  ok(x.save.frequency === 'quarterly' && x.save.at[T17] === 'monthly' && j(x.ask) === j([{ slot: T17, frequency: 'weekly' }]), 'split: each service on its own – one less (now), one more (a request)');
  x = cut(k('monthly', [T8], { [T8]: 'monthly' }), { frequency: 'weekly', times: [T8, T10], at: { [T8]: 'monthly' } });
  ok(!x.save && j(x.ask) === j([{ slot: T10, frequency: 'weekly' }]), 'split: never a request for the shared group when every service has its own line');
  x = cut(k('monthly', [T8]), { frequency: 'weekly', times: [T17] });
  ok(!x.save && j(x.ask) === j([{ slot: '', frequency: 'weekly', times: [T17] }]), 'split: every service swapped for another is one request for the whole choice; nothing changes before the yes');
  x = cut(k('break', [T10]), { frequency: 'monthly', times: [T10] });
  ok(!x.save && j(x.ask) === j([{ slot: '', frequency: 'monthly', times: [T10] }]) && S.tidy(S.applyChange(k('break', [T10]), pos, x.ask[0]), pos, {}, day).pause === undefined, 'split: a record with the old word “break” can only ask, and a yes ends that break');
  x = cut(k('sometimes'), { frequency: 'quarterly', times: [] });
  ok(x.ask.length === 1 && !x.save, 'split: …and so can one with a word nobody knows');
  x = cut(k('', [T10]), { frequency: 'monthly', times: [T10] });
  ok(x.save && x.save.frequency === 'monthly' && !x.ask.length, 'split: a record with an empty word is every 2 weeks, so monthly is saved at once');
  x = cut(k('monthly', [T10]), { frequency: 'weekly', times: [], at: { [T17]: 'weekly' } }, true);
  ok(x.save && x.save.at[T17] === 'weekly' && !x.ask.length, 'split: where anyone may join, everything is saved');
  x = S.split(k('monthly', [T8, T10]), two, {}, { frequency: 'monthly', times: [] }, day);
  ok(!x.save && !x.ask.length && !x.touched.length, 'split: every service of the position, by name or as [], is the same choice');
  x = S.split(k('weekly', [T8, T10]), two, {}, { frequency: 'monthly', times: [] }, day);
  ok(j(x.save.times) === j([T8, T10]) && S.eases(x.save, k('weekly', [T8, T10])), 'split: a list of services never becomes “every service” by itself');
  x = cut(k('monthly', [T10]), { frequency: 'monthly', times: [T10], pause: { [T10]: '2027-03-31' } });
  ok(x.save && x.save.pause[T10] === '2027-03-31' && !x.ask.length, 'split: a break is saved at once');
  x = cut(k('monthly', [T10], null, { '*': '' }), { frequency: 'weekly', times: [T10], pause: {} });
  ok(x.save && !x.save.pause && x.save.frequency === 'monthly' && x.ask[0].slot === 'any', 'split: back from a break and more often – back now, the rest is a request');
  // A service that loses its own "how often" joins the others now only when that is no more often there (step B1c)
  const yes = (rec, y) => y.ask.reduce((r, q) => S.tidy(S.applyChange(r, pos, q), pos, {}, day), y.save || rec);
  const ruth = k('weekly', [T10, T17], { [T17]: 'quarterly' });
  x = cut(ruth, { frequency: 'weekly', times: [T17] });
  ok(j(x.save.times) === j([T17]) && x.save.at[T17] === 'quarterly' && j(x.ask) === j([{ slot: T17, frequency: 'weekly' }]) && yes(ruth, x).at[T17] === 'weekly', 'split: every week at 10am and once a quarter at 5pm, changed to every week at 5pm only – saved now: 5pm only, still once a quarter; asked for: 5pm every week');
  x = cut(ruth, { frequency: 'weekly', times: [T10, T17] });
  ok(!x.save && j(x.ask) === j([{ slot: T17, frequency: '' }]) && !yes(ruth, x).at && yes(ruth, x).frequency === 'weekly', 'split: …to every week at either: 5pm keeps its line and is asked for “there too, at whichever suits”; the yes takes the line away');
  x = cut(ruth, { frequency: 'quarterly', times: [T10, T17] });
  ok(x.save && x.save.frequency === 'quarterly' && !x.save.at && !x.ask.length, 'split: …to once a quarter at either: saved at once, nothing to ask');
  x = cut(ruth, { frequency: 'monthly', times: [T10, T17] });
  ok(x.save.frequency === 'monthly' && x.save.at[T17] === 'quarterly' && j(x.ask) === j([{ slot: T17, frequency: '' }]), 'split: …to monthly at either: 10am monthly now, 5pm waits for a yes');
  x = cut(k('monthly', [T8, T17], { [T8]: 'weekly' }), { frequency: 'weekly', times: [T8, T17] });
  ok(x.save.frequency === 'monthly' && !x.save.at && j(x.ask) === j([{ slot: 'any', frequency: 'weekly' }]), 'split: a line more often than the others is taken away at once; the others’ word is never changed to make it fit');
  const both = k('weekly', [T8, T10, T17], { [T8]: 'quarterly', [T17]: 'quarterly' });
  x = cut(both, { frequency: 'weekly', times: [T8, T17] });
  ok(j(x.save.times) === j([T8, T17]) && x.save.at[T8] === 'quarterly' && j(x.ask) === j([{ slot: '', frequency: 'weekly', times: [T8, T17] }]) && !yes(both, x).at && yes(both, x).frequency === 'weekly', 'split: two services that are to share one “how often” nobody shares yet are one request for the whole choice – every week at either, not every week at each');
  // Whatever is wanted: what is saved at once is always less, and after a yes to everything nobody serves anywhere they didn't ask for, or more often
  const words = ['weekly', 'fortnightly', 'monthly', 'quarterly', 'emergency'], sets = [[], [T8], [T10], [T17], [T8, T10], [T10, T17], [T8, T17], [T8, T10, T17]];
  const all = r => r.times.length ? r.times : [T8, T10, T17], often = (r, id) => words.indexOf((r.at || {})[id] || r.frequency);
  const shares = r => all(r).filter(id => (r.at || {})[id]).length + (all(r).some(id => !(r.at || {})[id]) ? 1 : 0);   // how many commitments: more of them is more in all
  let seed = 7, wrong = ''; const pick = a => a[(seed = (seed * 48271) % 2147483647) % a.length];
  const one = () => { const t = pick(sets), at = {}; (t.length ? t : [T8, T10, T17]).forEach(id => { if (pick([0, 0, 1])) at[id] = pick(words); }); return S.tidy(k(pick(words), t, at), pos, {}, day); };
  for (let i = 0; i < 4000 && !wrong; i++) {
    const rec = one(), want = one(), y = S.split(rec, pos, {}, want, day), now = y.save || rec;
    if (y.save && !S.eases(y.save, rec)) wrong = 'saved more ' + j([rec, want, y.save]);
    if (y.ask.some(q => q.slot === 'any') && all(now).every(id => (now.at || {})[id])) wrong = 'asked for a shared group that isn’t there ' + j([rec, want, y]);
    all(now).forEach(id => { if (often(now, id) < often(rec, id)) wrong = 'more often at ' + id + ' without a yes ' + j([rec, want, y]); });
    const end = yes(rec, y), back = y.ask.slice().reverse().reduce((r, q) => S.tidy(S.applyChange(r, pos, q), pos, {}, day), now);
    if (shares(end) > shares(want)) wrong = 'more in all than asked for ' + j([rec, want, y, end]);
    all(want).forEach(id => { if (often(back, id) !== often(want, id)) wrong = 'answered the other way round, not as asked at ' + id + ' ' + j([rec, want, y, back]); });
    if (all(end).slice().sort().join() !== all(want).slice().sort().join()) wrong = 'other services than asked for ' + j([rec, want, y, end]);
    all(end).forEach(id => { if (often(end, id) !== often(want, id)) wrong = 'not as often as asked at ' + id + ' ' + j([rec, want, y, end]); });
  }
  ok(!wrong, 'split: 4,000 made-up changes – what is saved serves less in all and nowhere more often; a yes to every request, in either order, gives the services asked for, each exactly as often as asked' + (wrong ? ' – ' + wrong : ''));
  ok(S.shortly(k('monthly', [T8, T10]), pos, {}, day) === 'Monthly' && S.shortly(k('monthly', [T10], null, { '*': '' }), pos, {}, day) === 'Taking a break' && S.shortly(was, pos, {}, day) === 'Monthly, at 8am · Weekly, at 5pm', 'shortly: one word for a simple record, every line for the rest');
  ok(S.wholeBreak(k('break'), day).until === '' && S.wholeBreak(k('monthly', [], null, { '*': day }), day).until === day && S.wholeBreak(k('monthly', [], null, { '*': '2027-01-31' }), day) === null && S.wholeBreak(k('monthly', [], null, { [T8]: '' }), day) === null, 'wholeBreak: the position’s break, until its last day');
}

console.log('The Serve page’s cards');
{
  const teams = [{ id: 'hosp', name: 'Hospitality' }], at = { times: ['10:00'] };
  const positions = [Object.assign({ id: 'door', teamId: 'hosp', name: 'Door', order: 0 }, at), Object.assign({ id: 'tea', teamId: 'hosp', name: 'Tea Duty', order: 1 }, at), Object.assign({ id: 'urn', teamId: 'hosp', name: 'Urn', order: 2 }, at)];
  const mine = { id: 'p1_tea', personId: 'p1', positionId: 'tea', frequency: 'monthly' };
  const cards = (offers, skills) => S.serveCards({ teams, positions, skills: skills || [mine], offers, settings: {} });
  const c = cards([]);
  ok(c.map(x => x.pos.id).join() === 'door,tea,urn' && c[1].mine === mine && !c[0].mine && !c[2].mine, 'a position I’m in keeps its card, in the same place, marked as mine');
  const o = (positionId, status) => ({ id: 'o' + status, positionId, status });
  ok(cards([o('tea', 'declined')])[1].asked === null && cards([o('tea', 'waiting')])[1].asked.status === 'waiting' && cards([o('door', 'declined')])[0].asked.status === 'declined', 'mine shows only a request that is still waiting; the others are as before');
  ok(cards([], positions.map(p => ({ positionId: p.id }))).length === 3, 'in every position of a department: the department is still there');
}

if (fails) { console.log('\n' + fails + ' serving test(s) FAILED'); process.exit(1); }
console.log('\nAll serving tests passed');
