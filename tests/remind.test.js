// Run: node tests/remind.test.js – automatic roster reminders: what is due when, and by which way (js/remind.js)
const R = require('../js/remind.js');
let fails = 0;
const ok = (cond, msg) => { console.log((cond ? '  ✓ ' : '  ✗ ') + msg); if (!cond) fails++; };
const sa = (date, hhmm) => Date.parse(date + 'T' + hhmm + ':00+02:00');   // South African time
const H = 3600000, D = 24 * H;
const on = { remindOn: true };
const sun = { id: 's1', date: '2027-01-10', time: '10:00', name: 'Morning' };      // a Sunday
const turn = (o) => Object.assign({ id: 't1', serviceId: 's1', positionId: 'sound', personId: 'p1', status: 'pending', state: 'published', periodId: '2027-01', teamId: 'tech' }, o);
const ctx = (o) => Object.assign({ svc: sun, cfg: on }, o);

console.log('Settings');
{
  const s = R.settings({});
  ok(s.remindOn === false && s.firstDay === 3 && s.firstAt === '10:00' && s.lastDay === 5 && s.lastAt === '10:00', 'off until switched on; Wednesday and Friday at 10:00');
  ok(s.nudgeDays === 7 && s.quietFrom === '20:00' && s.quietTo === '07:00' && s.smsOn === false && s.smsLimit === 100, 'a nudge after 7 days, quiet 20:00 to 07:00, no SMS, 100 a month');
  ok(R.settings({ firstDay: 9, firstAt: '25:00', smsLimit: -1, nudgeDays: 0 }).firstDay === 3 && R.settings({ firstAt: '25:00' }).firstAt === '10:00' && R.settings({ smsLimit: -1 }).smsLimit === 100, 'nonsense falls back to the defaults');
  ok(R.checkSettings({ firstDay: 2, firstAt: '09:30', smsLimit: 250 }).ok && !R.checkSettings({ firstAt: '9:30' }).ok && !R.checkSettings({ smsLimit: 6000 }).ok && !R.checkSettings({ lastDay: 7 }).ok, 'the settings screen can check a change first');
}

console.log('The church’s clock and quiet hours');
{
  ok(R.at('2027-01-06', '10:00') === Date.parse('2027-01-06T08:00:00Z'), '10:00 in South Africa is 08:00 UTC');
  ok(R.local(Date.parse('2027-01-06T22:30:00Z')).date === '2027-01-07', 'half past midnight in South Africa is the next day');
  const s = R.settings({});
  ok(R.quiet(sa('2027-01-06', '20:00'), s) && R.quiet(sa('2027-01-07', '06:59'), s) && !R.quiet(sa('2027-01-07', '07:00'), s) && !R.quiet(sa('2027-01-06', '19:59'), s), 'quiet from 20:00 until 07:00, across midnight');
  ok(R.outOfQuiet(sa('2027-01-06', '21:15'), s) === sa('2027-01-07', '07:00') && R.outOfQuiet(sa('2027-01-07', '03:00'), s) === sa('2027-01-07', '07:00'), 'a reminder in quiet hours waits until 07:00');
  ok(R.msOf('2027-01-02 08:00') === Date.parse('2027-01-02T08:00Z') && R.msOf(5) === 5 && R.msOf({ seconds: 2 }) === 2000 && R.msOf('') === 0, 'stored times of every kind are understood');
  ok(R.smsMonth(Date.parse('2027-01-31T21:00:00Z')) === '2027-01', 'SMS are counted by the server’s month');
}

console.log('When the reminders for a Sunday go');
{
  const m = R.moments(sun, on);
  ok(m.first === sa('2027-01-06', '10:00') && m.last === sa('2027-01-08', '10:00'), 'Wednesday 10:00 to everyone, Friday 10:00 to people who haven’t said yes');
  const thu = R.moments({ date: '2027-01-14', time: '19:00' }, on);
  ok(thu.first === sa('2027-01-13', '10:00') && thu.last === 0, 'a Thursday service: the Wednesday before, and no Friday message');
  ok(R.moments({ date: '2027-01-13' }, on).first === sa('2027-01-06', '10:00'), 'a Wednesday service: the Wednesday a week before');
  ok(R.moments({ date: '2027-01-16' }, on).last === sa('2027-01-15', '10:00'), 'a Saturday service: the Friday before');
  const own = R.moments(sun, { firstDay: 4, firstAt: '18:00', lastDay: 6, lastAt: '08:00' });
  ok(own.first === sa('2027-01-07', '18:00') && own.last === sa('2027-01-09', '08:00'), 'the church can choose other days and times');
}

console.log('What a turn gets');
{
  const p = R.plan(turn(), ctx(), sa('2027-01-01', '09:00'));
  ok(p.map(x => x.kind).join() === 'first,last', 'not answered: the first reminder and the Friday message');
  ok(R.plan(turn({ status: 'accepted' }), ctx(), 0).map(x => x.kind).join() === 'first', 'said yes: only the first reminder');
  ok(R.plan(turn({ status: 'declined' }), ctx(), 0).length === 0, 'said no: nothing, ever');
  ok(R.plan(turn({ state: 'draft' }), ctx(), 0).length === 0, 'a draft: nothing');
  ok(R.plan(turn(), ctx({ svc: Object.assign({}, sun, { cancelled: true }) }), 0).length === 0, 'a cancelled service: nothing');
  ok(R.plan(turn(), ctx(), sa('2027-01-10', '10:00')).length === 0, 'once the service has started: nothing');
  ok(R.plan(turn({ state: undefined }), ctx(), 0).length === 2, 'a turn from before drafts counts as published');
}

console.log('The nudge 7 days after being asked');
{
  const asked = sa('2026-12-20', '11:00');
  const p = R.plan(turn({ askedAt: asked }), ctx(), 0);
  ok(p[0].kind === 'nudge' && p[0].at === asked + 7 * D, '7 days after they were asked, while they haven’t answered');
  ok(R.plan(turn({ askedAt: sa('2027-01-01', '11:00') }), ctx(), 0)[0].kind === 'first', 'not when that would come after the first reminder');
  ok(R.plan(turn({ askedAt: asked, status: 'accepted' }), ctx(), 0).every(x => x.kind !== 'nudge'), 'not once they said yes');
  ok(R.plan(turn({ askedAt: sa('2026-12-19', '21:30') }), ctx(), 0)[0].at === sa('2026-12-27', '07:00'), 'a nudge that falls at night waits until 07:00');
  ok(R.plan(turn(), ctx({ period: { publishedAt: '2026-12-20 09:00' } }), 0)[0].at === Date.parse('2026-12-27T09:00Z'), 'an older turn counts from when its month was published');
  ok(R.plan(turn({ createdAt: '2026-12-21 09:00' }), ctx(), 0)[0].kind === 'nudge', '…or from when it was made');
  ok(R.plan(turn({ askedAt: R.msOf('2026-12-20 09:00') }), ctx({ cfg: { remindOn: true, nudgeDays: 3 } }), 0)[0].at === Date.parse('2026-12-23T09:00Z'), 'the church chooses how many days');
}

console.log('Away');
{
  ok(R.plan(turn(), ctx({ away: [{ from: '2027-01-10', to: '2027-01-10' }] }), 0).length === 0, 'away on the day: no reminder at all');
  const p = R.plan(turn({ status: 'accepted' }), ctx({ away: [{ from: '2027-01-04', to: '2027-01-07' }] }), 0);
  ok(p.length === 1 && p[0].at === sa('2027-01-08', '10:00'), 'away when the reminder is due: it waits for the first morning they are back');
  const q = R.plan(turn(), ctx({ away: [{ from: '2027-01-05', to: '2027-01-08' }] }), 0);
  ok(q.map(x => x.kind).join() === 'first' && q[0].at === sa('2027-01-09', '10:00'), 'back only on Saturday: one reminder then, not two');
  ok(R.plan(turn(), ctx({ away: [{ from: '2027-01-05', to: '2027-01-07' }, { from: '2027-01-08', to: '2027-01-09' }] }), 0).length === 0, 'back only on the day itself, after the service: nothing (the leader sees it on the roster)');
  ok(R.awayOn([{ from: '2027-01-01' }], '2027-01-01') && !R.awayOn([{ from: '2027-01-01' }], '2027-01-02'), 'a single day away');
}

console.log('Only the latest goes, once');
{
  const c = ctx();
  ok(R.due(turn(), c, sa('2027-01-05', '09:00'), []) === '', 'nothing before Wednesday');
  ok(R.due(turn(), c, sa('2027-01-06', '10:00'), []) === 'first', 'Wednesday 10:00: the first reminder');
  ok(R.due(turn(), c, sa('2027-01-07', '12:00'), ['first']) === '', 'not twice');
  ok(R.due(turn(), c, sa('2027-01-08', '10:30'), ['first']) === 'last', 'Friday: the last one');
  ok(R.due(turn(), c, sa('2027-01-08', '10:30'), []) === 'last', 'both missed: only the latest goes');
  ok(R.due(turn(), c, sa('2027-01-09', '10:30'), ['last']) === '', 'one sent later means the earlier ones are past');
  ok(R.due(turn({ status: 'accepted' }), c, sa('2027-01-08', '10:30'), ['first']) === '', 'said yes after Wednesday: no Friday message');
  ok(R.due(turn(), c, sa('2027-01-10', '10:00'), []) === '', 'never once the service has started');
}

console.log('Messages: each person’s own app, into their own inbox');
{
  const data = { turns: [turn(), turn({ id: 't2', personId: 'p2' }), turn({ id: 't3', status: 'declined' })], services: [sun], cfg: on };
  const now = sa('2027-01-06', '11:00');
  const w = R.toWrite('p1', data, now, []);
  ok(w.length === 1 && w[0].turn.id === 't1' && w[0].kind === 'first', 'only their own turns, never a declined one');
  ok(R.toWrite('p1', Object.assign({}, data, { cfg: {} }), now, []).length === 0, 'nothing while reminders are off');
  ok(R.toWrite('p1', data, now, [R.messageId('first', 't1', 'p1')]).length === 0, 'a reminder already in their Messages is not written again');
  const m = R.message(turn(), 'first', 'p1', 'A p1');
  ok(m.id === 'rr_first_t1_p1' && m.kind === 'roster' && m.roster === 'soon' && JSON.stringify(m.to) === '["p1"]' && m.fromId === 'p1' && JSON.stringify(m.turns) === '["t1"]', 'the reminder is from them, to them, with a fixed id');
  ok(R.message(turn(), 'last', 'p1').roster === 'answer' && R.message(turn(), 'nudge', 'p1').roster === 'answer', 'the nudge and the Friday message ask for an answer');
  ok(!/reason|why|note/i.test(JSON.stringify(Object.keys(m))), 'a reminder carries no reason');
}

console.log('The leader is told after the Friday message');
{
  const teams = [{ id: 'tech', name: 'Sound', rosteredBy: 'leaders', leaderIds: ['L1'] }, { id: 'door', name: 'Welcome', leaderIds: ['L2'] }];
  const turns = [turn(), turn({ id: 't2', personId: 'p2', status: 'accepted' }), turn({ id: 't3', personId: 'p3', teamId: 'door', positionId: 'd' }), turn({ id: 't4', personId: 'p4', status: 'declined' })];
  const data = { turns, services: [sun], teams, positions: [], cfg: on, rosterTeam: ['R1'] };
  ok(R.leaderNotices(['L1'], data, sa('2027-01-08', '09:00'), []).length === 0, 'not before the Friday message');
  const n = R.leaderNotices(['L1'], data, sa('2027-01-08', '10:00'), []);
  ok(n.length === 1 && n[0].turns.join() === 't1' && n[0].id === 'rl_2027-01-06_L1', 'a team its leaders roster: its leader, about who hasn’t answered (not a yes, not a no)');
  const r = R.leaderNotices(['R1'], data, sa('2027-01-08', '10:00'), []);
  ok(r.length === 1 && r[0].turns.join() === 't3', 'a team the office rosters: the roster team');
  ok(R.leaderNotices(['L2'], data, sa('2027-01-08', '10:00'), []).length === 0, 'that team’s own leader isn’t told twice over the office');
  ok(R.leaderNotices(['L1'], data, sa('2027-01-08', '10:00'), ['rl_2027-01-06_L1']).length === 0, 'once a week');
  ok(R.leaderNotices(['L1'], data, sa('2027-01-10', '10:00'), []).length === 0, 'not once the service has started');
  ok(R.notice(n[0], 'L1', 'A L1').to.join() === 'L1' && R.notice(n[0], 'L1').roster === 'unanswered', 'written by the leader’s own app, to themselves');
}

console.log('Email and SMS: the robot');
{
  const data = { turns: [turn(), turn({ id: 't2', personId: 'p2' }), turn({ id: 't3', personId: 'p3' })], services: [sun], cfg: Object.assign({ smsOn: true }, on),
    prefs: { p1: {}, p2: { email: false }, p3: { email: false, sms: true } }, notes: {} };
  const now = sa('2027-01-06', '10:05');
  const w = R.robotWork(data, now);
  ok(w.map(x => x.personId).join() === 'p1,p3' && w.every(x => x.kind === 'first'), 'email unless they switched it off; SMS only if they agreed');
  ok(R.robotWork(Object.assign({}, data, { cfg: Object.assign({}, on) }), now).map(x => x.personId).join() === 'p1', 'SMS switched off: nobody by SMS');
  ok(R.robotWork(Object.assign({}, data, { notes: { t1: { mail: ['first:p1'] } } }), now).every(x => x.personId !== 'p1'), 'noted on the turn: never twice');
  ok(R.robotWork(Object.assign({}, data, { notes: { t1: { mail: ['first:p9'] } } }), now).some(x => x.personId === 'p1'), 'a note about someone else (the turn changed hands) doesn’t count');
  ok(R.robotWork(data, sa('2027-01-06', '21:00')).length === 0, 'nothing in quiet hours');
  ok(R.robotWork(Object.assign({}, data, { cfg: { smsOn: true } }), now).length === 0, 'nothing while reminders are off');
  ok(R.robotWork(Object.assign({}, data, { away: { p1: [{ from: '2027-01-05', to: '2027-01-06' }] } }), now).every(x => x.personId !== 'p1'), 'away: it waits');
  ok(R.robotWork(Object.assign({}, data, { prefs: { p1: { away: ['2027-01-10~2027-01-10'] } } }), now).every(x => x.personId !== 'p1'), 'the dates away kept with their choices count too');
  ok(R.sentBy({ mail: ['first:p1', 'ask:p1'], sms: ['nudge:p1', 'first:p2'] }, 'p1').sort().join() === 'first,nudge', 'what was sent to whom, either way');
  // Which way, once the copy is open
  ok(R.pickWay({ email: 'a@x.org', mobile: '' }, {}, on, 0) === 'mail', 'an email address: email');
  ok(R.pickWay({ email: '', mobile: '0821234567' }, { sms: true }, { smsOn: true }, 5) === 'sms', 'no email, agreed to SMS: SMS');
  ok(R.pickWay({ email: '', mobile: '0821234567' }, { sms: true }, { smsOn: true }, 0) === '', 'the month’s SMS are used up: nothing');
  ok(R.pickWay({ email: '', mobile: '0821234567' }, {}, { smsOn: true }, 5) === '', 'never SMS without their agreement');
  ok(R.smsLeft({ smsLimit: 100 }, 98) === 2 && R.smsLeft({}, 120) === 0, 'how many SMS are left this month');
  // Asking someone to cover, by email or SMS too
  const sw = { id: 't1', mode: 'next', status: 'asked', toId: 'p5', untilMs: now + 6 * H };
  ok(R.askWork({ swaps: [sw], prefs: {}, cfg: on }, now).map(x => x.personId + x.kind).join() === 'p5ask', 'the person asked to cover is told by email too');
  ok(R.askWork({ swaps: [sw], prefs: {}, notes: { t1: { mail: ['ask:p5'] } }, cfg: on }, now).length === 0 && R.askWork({ swaps: [Object.assign({}, sw, { untilMs: now - 1 })], cfg: on }, now).length === 0, 'once, and not after their time is up');
}

console.log('The robot’s copy of an address');
{
  const person = { firstName: 'Thandi', lastName: 'M', email: 'thandi@example.org', mobile: '0821234567' };
  ok(JSON.stringify(R.copyFor(person, {})) === JSON.stringify({ email: 'thandi@example.org', mobile: '', name: 'Thandi', lang: '' }), 'an email address: the address, never the number');
  ok(R.copyFor(person, { email: false }) === null, 'email switched off (and no SMS): no copy at all');
  ok(R.copyFor(person, { email: false, sms: true }) === null, 'agreed to SMS but has an email address: still no number');
  ok(R.copyFor(Object.assign({}, person, { email: '' }), { sms: true }).mobile === '0821234567', 'no email address and agreed to SMS: the number');
  ok(R.copyFor(Object.assign({}, person, { email: '' }), {}) === null, 'no email address, no SMS agreement: nothing');
  ok(R.copyFor(Object.assign({}, person, { preferredName: 'Tee' }), {}, 'zu').name === 'Tee' && R.copyFor(person, {}, 'zu').lang === 'zu', 'the name they go by and their language');
  ok(R.sameCopy({ email: 'a', mobile: '', name: 'A', lang: '', forTurn: 'x' }, { email: 'a', mobile: '', name: 'A', lang: '' }) && !R.sameCopy(null, { email: 'a' }), 'a copy is only rewritten when it changed');
  const a = R.awayDates([{ personId: 'p1', from: '2027-01-05', to: '2027-01-07', reason: 'Away: wedding' }, { from: '2027-01-08' }, { from: '2026-12-01', to: '2026-12-02' }, { from: '2027-02-01', to: '2027-02-03' }], '2027-01-01');
  ok(JSON.stringify(a) === JSON.stringify(['2027-01-05~2027-01-08', '2027-02-01~2027-02-03']), 'dates away: dates only (never a reason), past ones dropped, touching ones joined, kept as text the rules can check');
  ok(JSON.stringify(R.awayRanges(a)) === JSON.stringify([{ from: '2027-01-05', to: '2027-01-08' }, { from: '2027-02-01', to: '2027-02-03' }]) && R.awayRanges(['nonsense', '2027-01-01']).length === 0, '…and read back as ranges');
  ok(R.awayDates(Array.from({ length: 50 }, (_, i) => ({ from: R.addDays('2027-01-01', i * 3) })), '2027-01-01').length === 40, 'at most 40');
}

console.log(fails ? `\n${fails} FAILED` : '\nAll reminder checks passed');
process.exit(fails ? 1 : 0);
