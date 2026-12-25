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
  ok(s.remindOn === false && s.firstBefore === 4 && s.firstAt === '10:00' && s.lastBefore === 2 && s.lastAt === '10:00', 'off until switched on; the first reminder 4 days before, the final one 2 days before, at 10:00');
  ok(s.nudgeBefore === 7 && s.nudgeAt === '10:00' && s.dayBeforeAt === '16:00' && s.nudgeOn && s.firstOn && s.lastOn && s.dayBeforeOn, 'a nudge 7 days before, the day-before message at 16:00; all four on');
  ok(s.quietFrom === '20:00' && s.quietTo === '07:00' && s.smsOn === false && s.smsLimit === 100, 'quiet 20:00 to 07:00, no SMS, 100 a month');
  ok(R.settings({ firstBefore: 9, firstAt: '25:00', smsLimit: -1, nudgeBefore: 0 }).firstBefore === 4 && R.settings({ firstAt: '25:00' }).firstAt === '10:00' && R.settings({ smsLimit: -1 }).smsLimit === 100 && R.settings({ nudgeBefore: 0 }).nudgeBefore === 7, 'nonsense falls back to the defaults');
  ok(R.settings({ firstDay: 5, lastDay: 6, nudgeDays: 3 }).firstBefore === 4 && !('firstDay' in R.settings({ firstDay: 5 })), 'the older keys (weekdays, days after being asked) are ignored');
  ok(R.settings({ nudgeOn: false, dayBeforeOn: false }).nudgeOn === false && R.settings({ nudgeOn: 'no' }).nudgeOn === true, 'each kind can be switched off on its own');
  ok(R.checkSettings({ firstBefore: 3, firstAt: '09:30', smsLimit: 250, dayBeforeOn: false }).ok && !R.checkSettings({ firstAt: '9:30' }).ok && !R.checkSettings({ smsLimit: 6000 }).ok
    && !R.checkSettings({ lastBefore: 8 }).ok && !R.checkSettings({ nudgeBefore: 29 }).ok && !R.checkSettings({ firstOn: 'yes' }).ok, 'the settings screen can check a change first');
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

console.log('When the reminders for a Sunday go: counted back from the service’s own day');
{
  const m = R.moments(sun, on);
  ok(m.nudge === sa('2027-01-03', '10:00') && m.first === sa('2027-01-06', '10:00') && m.last === sa('2027-01-08', '10:00') && m.day === sa('2027-01-09', '16:00'),
    'Sunday 10 January: a nudge on the Sunday before, Wednesday and Friday at 10:00, Saturday at 16:00');
  const gf = R.moments({ date: '2027-03-26', time: '09:00' }, on);   // Good Friday 2027
  ok(gf.nudge === sa('2027-03-19', '10:00') && gf.first === sa('2027-03-22', '10:00') && gf.last === sa('2027-03-24', '10:00') && gf.day === sa('2027-03-25', '16:00'),
    'Good Friday: the Friday before, Monday, Wednesday, and Maundy Thursday at 16:00 – not the weekdays of a Sunday');
  const xmas = R.moments({ date: '2027-12-25', time: '08:00' }, on);   // Christmas Day 2027 is a Saturday
  ok(xmas.first === sa('2027-12-21', '10:00') && xmas.last === sa('2027-12-23', '10:00') && xmas.day === sa('2027-12-24', '16:00'), 'Christmas Day (a Saturday): Tuesday, Thursday, and Christmas Eve at 16:00');
  const wed = R.moments({ date: '2027-01-13', time: '19:00' }, on);
  ok(wed.first === sa('2027-01-09', '10:00') && wed.last === sa('2027-01-11', '10:00'), 'a midweek service: 4 and 2 days before, whatever the weekday');
  const own = R.moments(sun, { nudgeBefore: 10, firstBefore: 5, firstAt: '18:00', lastBefore: 1, lastAt: '08:00', dayBeforeAt: '12:00' });
  ok(own.nudge === sa('2026-12-31', '10:00') && own.first === sa('2027-01-05', '18:00') && own.last === sa('2027-01-09', '08:00') && own.day === sa('2027-01-09', '12:00'), 'the church can choose other day counts and times');
}

console.log('What a scheduled position gets');
{
  const asked = sa('2026-12-20', '11:00');
  const p = R.plan(turn({ askedAt: asked }), ctx(), sa('2027-01-01', '09:00'));
  ok(p.map(x => x.kind).join() === 'nudge,first,last,day', 'not answered: the nudge, the first, the final one and the day before');
  ok(R.plan(turn({ status: 'accepted', askedAt: asked }), ctx(), 0).map(x => x.kind).join() === 'first,day', 'said yes: the first reminder and the day before');
  ok(R.plan(turn({ status: 'declined' }), ctx(), 0).length === 0, 'said no: nothing, ever');
  ok(R.plan(turn({ state: 'draft' }), ctx(), 0).length === 0, 'a draft: nothing');
  ok(R.plan(turn(), ctx({ svc: Object.assign({}, sun, { cancelled: true }) }), 0).length === 0, 'a cancelled service: nothing');
  ok(R.plan(turn(), ctx(), sa('2027-01-10', '10:00')).length === 0, 'once the service has started: nothing');
  ok(R.plan(turn({ state: undefined }), ctx(), 0).length === 3, 'a scheduled position from before drafts counts as published');
  const gf = { id: 's1', date: '2027-03-26', time: '09:00' };
  ok(R.plan(turn({ askedAt: sa('2027-02-28', '09:00') }), ctx({ svc: gf }), 0).map(x => x.at).join() === [sa('2027-03-19', '10:00'), sa('2027-03-22', '10:00'), sa('2027-03-24', '10:00'), sa('2027-03-25', '16:00')].join(),
    'Good Friday gets all four, counted from Friday');
}

console.log('Switched off, kind by kind');
{
  const asked = sa('2026-12-20', '11:00'), kinds = cfg => R.plan(turn({ askedAt: asked }), ctx({ cfg: Object.assign({ remindOn: true }, cfg) }), 0).map(x => x.kind).join();
  ok(kinds({ nudgeOn: false }) === 'first,last,day' && kinds({ firstOn: false }) === 'nudge,last,day' && kinds({ lastOn: false }) === 'nudge,first,day' && kinds({ dayBeforeOn: false }) === 'nudge,first,last',
    'each of the four can be switched off on its own');
  ok(kinds({ nudgeOn: false, firstOn: false, lastOn: false, dayBeforeOn: false }) === '', 'all four off: nothing');
  ok(kinds({ firstBefore: 1, lastBefore: 3 }) === 'nudge,first,day', 'a final reminder set before the first one is left out');
}

console.log('The nudge 7 days before the service');
{
  const asked = sa('2026-12-20', '11:00');
  const p = R.plan(turn({ askedAt: asked }), ctx(), 0);
  ok(p[0].kind === 'nudge' && p[0].at === sa('2027-01-03', '10:00'), '7 days before the service, while they haven’t answered – not 7 days after they were asked');
  ok(R.plan(turn({ askedAt: sa('2027-01-07', '11:00') }), ctx(), 0).every(x => x.kind !== 'nudge'), 'asked 3 days before the service: no nudge');
  ok(R.plan(turn({ askedAt: sa('2027-01-03', '11:00') }), ctx(), 0).every(x => x.kind !== 'nudge') && R.plan(turn({ askedAt: sa('2027-01-03', '09:59') }), ctx(), 0)[0].kind === 'nudge',
    'asked after the nudge’s time: none; asked 7 days before, just before it: the nudge');
  ok(R.plan(turn({ askedAt: asked, status: 'accepted' }), ctx(), 0).every(x => x.kind !== 'nudge'), 'not once they said yes');
  ok(R.plan(turn(), ctx(), 0).every(x => x.kind !== 'nudge'), 'nobody knows when they were asked: no nudge');
  ok(R.plan(turn(), ctx({ period: { publishedAt: '2026-12-20 09:00' } }), 0)[0].kind === 'nudge', 'an older scheduled position counts from when its month was published');
  ok(R.plan(turn({ createdAt: '2026-12-21 09:00' }), ctx(), 0)[0].kind === 'nudge', '…or from when it was made');
  ok(R.plan(turn({ askedAt: asked }), ctx({ cfg: { remindOn: true, nudgeAt: '21:30' } }), 0)[0].at === sa('2027-01-04', '07:00'), 'a nudge set in quiet hours waits until 07:00');
  // A quarterly roster, published on one day: each service's nudge a week before it, never all at once
  const pub = sa('2026-12-28', '12:00'), svcs = ['2027-01-10', '2027-01-17', '2027-01-24'].map((d, i) => ({ id: 'q' + i, date: d, time: '10:00' }));
  const nudges = svcs.map((v, i) => R.plan(turn({ id: 'tq' + i, serviceId: v.id, askedAt: pub }), ctx({ svc: v }), 0)[0]);
  ok(nudges.every(n => n.kind === 'nudge') && nudges.map(n => n.at).join() === [sa('2027-01-03', '10:00'), sa('2027-01-10', '10:00'), sa('2027-01-17', '10:00')].join(),
    'a quarter published on one day: the nudges spread out, one week before each Sunday');
}

console.log('Away');
{
  ok(R.plan(turn(), ctx({ away: [{ from: '2027-01-10', to: '2027-01-10' }] }), 0).length === 0, 'away on the day: no reminder at all');
  const p = R.plan(turn({ status: 'accepted' }), ctx({ away: [{ from: '2027-01-04', to: '2027-01-07' }] }), 0);
  ok(p.length === 2 && p[0].at === sa('2027-01-08', '10:00') && p[1].kind === 'day', 'away when the first reminder is due: it waits for the first morning they are back');
  const q = R.plan(turn(), ctx({ away: [{ from: '2027-01-05', to: '2027-01-08' }] }), 0);
  ok(q.map(x => x.kind).join() === 'first,day' && q[0].at === sa('2027-01-09', '10:00'), 'back only on Saturday: one reminder then, not two – and the day-before message that afternoon');
  ok(R.plan(turn(), ctx({ away: [{ from: '2027-01-05', to: '2027-01-07' }, { from: '2027-01-08', to: '2027-01-09' }] }), 0).length === 0, 'back only on the day itself, after the service: nothing (the leader sees it on the roster)');
  ok(R.awayOn([{ from: '2027-01-01' }], '2027-01-01') && !R.awayOn([{ from: '2027-01-01' }], '2027-01-02'), 'a single day away');
}

console.log('Only the latest goes, once – a missed time never goes back');
{
  const c = ctx(), t = turn({ askedAt: sa('2026-12-20', '11:00') });
  ok(R.due(t, c, sa('2027-01-03', '09:00'), []) === '', 'nothing before the nudge');
  ok(R.due(t, c, sa('2027-01-03', '10:00'), []) === 'nudge', 'a week before: the nudge');
  ok(R.due(t, c, sa('2027-01-06', '10:00'), ['nudge']) === 'first', 'Wednesday 10:00: the first reminder');
  ok(R.due(t, c, sa('2027-01-07', '12:00'), ['nudge', 'first']) === '', 'not twice');
  ok(R.due(t, c, sa('2027-01-08', '10:30'), ['nudge', 'first']) === 'last', 'Friday: the final one');
  ok(R.due(t, c, sa('2027-01-08', '10:30'), []) === 'last', 'a missed time (the app wasn’t opened, the robot was down): only the latest goes');
  ok(R.due(t, c, sa('2027-01-09', '17:00'), ['nudge']) === 'day', '…and on Saturday afternoon that is the day-before message');
  ok(R.due(t, c, sa('2027-01-09', '17:00'), ['nudge'], R.MAIL_KINDS) === 'last', 'by email the day-before message doesn’t count: the final reminder still goes');
  ok(R.due(t, c, sa('2027-01-09', '10:30'), ['last']) === '' && R.due(t, c, sa('2027-01-08', '10:30'), ['day']) === '', 'one sent later means the earlier ones are past');
  ok(R.due(turn({ status: 'accepted' }), c, sa('2027-01-08', '10:30'), ['first']) === '', 'said yes after Wednesday: no Friday message');
  ok(R.due(t, c, sa('2027-01-10', '10:00'), []) === '', 'never once the service has started');
}

console.log('Messages: each person’s own app, into their own inbox');
{
  const data = { turns: [turn(), turn({ id: 't2', personId: 'p2' }), turn({ id: 't3', status: 'declined' })], services: [sun], cfg: on };
  const now = sa('2027-01-06', '11:00');
  const w = R.toWrite('p1', data, now, []);
  ok(w.length === 1 && w[0].turns.map(t => t.id).join() === 't1' && w[0].kind === 'first' && w[0].date === '2027-01-10', 'only their own scheduled positions, never a declined one');
  ok(R.toWrite('p1', Object.assign({}, data, { cfg: {} }), now, []).length === 0, 'nothing while reminders are off');
  ok(R.toWrite('p1', data, now, [R.messageId('first', '2027-01-10', 'p1')]).length === 0, 'a reminder already in their Messages is not written again');
  ok(R.toWrite('p1', data, now, ['rr_first_t1_p1']).length === 0, '…nor one written before 0.147.0 under the scheduled position’s own id');
  const m = R.message(w[0], 'p1', 'A p1');
  ok(m.id === 'rr_first_2027-01-10_p1' && m.kind === 'roster' && m.roster === 'soon' && JSON.stringify(m.to) === '["p1"]' && m.fromId === 'p1' && JSON.stringify(m.turns) === '["t1"]',
    'the reminder is from them, to them, with a fixed id: the kind, the service day and the person');
  ok(R.message({ kind: 'last', date: 'x', turns: [] }, 'p1').roster === 'answer' && R.message({ kind: 'nudge', date: 'x', turns: [] }, 'p1').roster === 'answer' && R.message({ kind: 'day', date: 'x', turns: [] }, 'p1').roster === 'tomorrow',
    'the nudge and the final one ask for an answer; the day before says what and when');
  ok(!/reason|why|note/i.test(JSON.stringify(Object.keys(m))), 'a reminder carries no reason');
}

console.log('Two jobs on one day: one message listing both');
{
  const early = { id: 's8', date: '2027-01-10', time: '08:00' };
  const turns = [turn({ id: 'tB', serviceId: 's1', positionId: 'read' }), turn({ id: 'tA', serviceId: 's8', positionId: 'sound', status: 'accepted' }), turn({ id: 'tC', serviceId: 's9' })];
  const data = { turns, services: [sun, early, { id: 's9', date: '2027-01-17', time: '10:00' }], cfg: on };
  const w = R.toWrite('p1', data, sa('2027-01-06', '11:00'), []);
  ok(w.length === 1 && w[0].kind === 'first' && w[0].turns.map(t => t.id).join() === 'tA,tB', 'Wednesday: one first reminder for the 8:00 and the 10:00, earliest first (next week’s Sunday not yet)');
  const f = R.toWrite('p1', data, sa('2027-01-08', '11:00'), [R.messageId('first', '2027-01-10', 'p1')]);
  ok(f.length === 1 && f[0].kind === 'last' && f[0].turns.map(t => t.id).join() === 'tB', 'Friday: the final reminder only for the one they haven’t said yes to');
  const d = R.toWrite('p1', data, sa('2027-01-09', '16:00'), ['rr_first_2027-01-10_p1', 'rr_last_2027-01-10_p1']);
  ok(d.length === 1 && d[0].kind === 'day' && d[0].turns.length === 2 && R.message(d[0], 'p1').id === 'rr_day_2027-01-10_p1', 'Saturday 16:00: one day-before message with both');
  const items = [{ time: '08:00', role: 'Sound desk' }, { time: '10:00', role: 'Reader' }];
  ok(R.dayText('Sun 10 Jan', items.slice(1)) === 'Tomorrow, Sun 10 Jan, you are serving at 10:00 as Reader.', 'the words: what and when, with the position’s name as the roster has it');
  ok(R.dayText('Sun 10 Jan', items) === 'Tomorrow, Sun 10 Jan, you are serving:\n08:00 – Sound desk\n10:00 – Reader', 'serving twice: both listed in one message');
  ok(R.dayText('So 10 Jan', items.slice(1), (s, v) => s === 'Tomorrow, {day}, you are serving at {time} as {role}.' ? 'Môre, ' + v.day + ', dien jy om ' + v.time + ' as ' + v.role + '.' : s) === 'Môre, So 10 Jan, dien jy om 10:00 as Reader.', 'in the person’s own language');
}

console.log('The leader is told after the final reminder');
{
  const teams = [{ id: 'tech', name: 'Sound', rosteredBy: 'leaders', leaderIds: ['L1'] }, { id: 'door', name: 'Welcome', leaderIds: ['L2'] }];
  const turns = [turn(), turn({ id: 't2', personId: 'p2', status: 'accepted' }), turn({ id: 't3', personId: 'p3', teamId: 'door', positionId: 'd' }), turn({ id: 't4', personId: 'p4', status: 'declined' })];
  const data = { turns, services: [sun], teams, positions: [], cfg: on, rosterTeam: ['R1'] };
  ok(R.leaderNotices(['L1'], data, sa('2027-01-08', '09:00'), []).length === 0, 'not before the final reminder (2 days before)');
  const n = R.leaderNotices(['L1'], data, sa('2027-01-08', '10:00'), []);
  ok(n.length === 1 && n[0].turns.join() === 't1' && n[0].id === 'rl_2027-01-06_L1', 'a team its leaders roster: its leader, about who hasn’t answered (not a yes, not a no)');
  const r = R.leaderNotices(['R1'], data, sa('2027-01-08', '10:00'), []);
  ok(r.length === 1 && r[0].turns.join() === 't3', 'a team the office rosters: the roster team');
  ok(R.leaderNotices(['L2'], data, sa('2027-01-08', '10:00'), []).length === 0, 'that team’s own leader isn’t told twice over the office');
  ok(R.leaderNotices(['L1'], data, sa('2027-01-08', '10:00'), ['rl_2027-01-06_L1']).length === 0, 'once a week');
  ok(R.leaderNotices(['L1'], Object.assign({}, data, { cfg: { remindOn: true, lastOn: false } }), sa('2027-01-08', '10:00'), []).length === 1, 'the final reminder switched off: the leader is still told at its time');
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
  ok(R.robotWork(data, sa('2027-01-09', '16:30')).every(x => x.kind === 'last') && R.robotWork(Object.assign({}, data, { notes: { t1: { mail: ['last:p1'] } } }), sa('2027-01-09', '16:30')).every(x => x.personId !== 'p1'),
    'never the day-before message by email or SMS (it is in Messages only)');
  const gf = Object.assign({}, data, { services: [{ id: 's1', date: '2027-03-26', time: '09:00' }] });
  ok(R.robotWork(gf, sa('2027-03-22', '10:05')).length === 2 && R.robotWork(gf, sa('2027-03-21', '10:05')).length === 0, 'Good Friday: the first reminder on the Monday');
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

console.log('Switching reminders off: the roster team is told');
{
  ok(R.switchedOff({}, { email: false }).join() === 'email' && R.switchedOff({ email: false }, { email: false }).length === 0, 'email switched off: told once (not again while it stays off)');
  ok(R.switchedOff({ sms: true }, { sms: false }).join() === 'sms' && R.switchedOff({}, { sms: false }).length === 0, 'an SMS agreement withdrawn: told; never agreed: nothing to tell');
  ok(R.switchedOff({}, { email: true, sms: true }).length === 0, 'switching on: nothing');
  const turns = [turn({ id: 'tLate', serviceId: 's2' }), turn(), turn({ id: 'tNo', status: 'declined' }), turn({ id: 'tDraft', state: 'draft' }), turn({ id: 'tGone', serviceId: 's0' }), turn({ id: 'tX', serviceId: 's3' }), turn({ id: 'tOther', personId: 'p2' })];
  const services = [sun, { id: 's2', date: '2027-01-17', time: '10:00' }, { id: 's0', date: '2027-01-03', time: '10:00' }, { id: 's3', date: '2027-01-24', cancelled: true }];
  const now = sa('2027-01-05', '12:00');
  const coming = R.comingTurns('p1', turns, services, now);
  ok(coming.join() === 't1,tLate', 'only their scheduled positions still to come: published, not declined, not cancelled – soonest first');
  const n = R.offNote('email', 'p1', 'Anna Example', coming, ['R1', 'R2', 'p1'], now, 'Anna Example has switched off reminders by email.');
  ok(n.id === 'ro_email_p1_2027-01-05' && n.roster === 'remindoff' && n.kind === 'roster' && n.fromId === 'p1' && n.to.join() === 'R1,R2' && n.turns.join() === 't1,tLate',
    'one note from them to the roster team (not to themselves), its id made from the way, the person and the day – so never twice');
  ok(!/reason|why|note/i.test(JSON.stringify(Object.keys(n))) && !/because/i.test(n.body), 'which way, never a reason');
  ok(R.offNote('sms', 'p1', 'A', [], ['R1'], now) === null && R.offNote('sms', 'p1', 'A', ['t1'], [], now) === null && R.offNote('sms', 'p1', 'A', ['t1'], ['p1'], now) === null,
    'nobody serving soon, or nobody on the roster team: no note');
  ok(R.offNote('post', 'p1', 'A', ['t1'], ['R1'], now) === null, 'only email or SMS');
  ok(R.offNoteId('sms', 'p1', Date.parse('2027-01-05T23:30:00Z')) === 'ro_sms_p1_2027-01-05', 'the day is the server’s (UTC), as the database rules check it');
}

console.log('Who has left or died, for reminders (Remind.gone)');
{
  // The rules (okCopy) refuse on exactly the same active and category; this checks every value the boxes can hold
  const rule = p => p.active !== false && ['Deceased', 'Former member'].indexOf(p.category === undefined ? '' : p.category) < 0;   // as firestore.rules: p.get('active', true) != false && !(p.get('category', '') in [...])
  const actives = [undefined, true, false, null, '', 'false', 0], cats = [undefined, '', null, 'Deceased', 'Former member', 'Church Partner', 'Attender', 'Staff', 'deceased', 'Former Member'];
  let agree = true;
  actives.forEach(a => cats.forEach(c => { const p = {}; if (a !== undefined) p.active = a; if (c !== undefined) p.category = c; if (R.gone(p) === rule(p)) agree = false; }));
  ok(agree, 'Remind.gone and the rule agree on every value of active and category (a missing or empty box included): gone exactly when the rule refuses');
  ok(R.gone({ active: false }) && R.gone({ category: 'Deceased' }) && R.gone({ category: 'Former member' }) && R.gone({ deceasedAt: '2031-01-01' }),
    'marked as left or dead, the category Deceased or Former member, or a date of death: gone');
  ok(!R.gone({}) && !R.gone(null) && !R.gone({ active: true, category: 'Church Partner' }) && !R.gone({ deceasedAt: '' }), 'anyone else (or nothing said): not gone');
}

console.log('The robot’s copy of an address');
{
  const person = { firstName: 'Thandi', lastName: 'M', email: 'thandi@example.org', mobile: '0821234567' };
  ok(JSON.stringify(R.copyFor(person, {})) === JSON.stringify({ email: 'thandi@example.org', mobile: '', name: 'Thandi', lang: '' }), 'an email address: the address, never the number');
  ok(R.copyFor(person, { email: false }) === null, 'email switched off (and no SMS): no copy at all');
  ok(R.copyFor(person, { email: false, sms: true }) === null, 'agreed to SMS but has an email address: still no number');
  ok(R.copyFor(Object.assign({}, person, { email: '' }), { sms: true }).mobile === '0821234567', 'no email address and agreed to SMS: the number');
  ok(R.copyFor(Object.assign({}, person, { email: '' }), {}) === null, 'no email address, no SMS agreement: nothing');
  ok(R.copyFor(Object.assign({}, person, { active: false, category: 'Former member' }), {}) === null && R.copyFor(Object.assign({}, person, { email: '', active: false, category: 'Deceased' }), { sms: true }) === null,
    'someone who has left or died: no copy at all (by email or SMS), so the next app to sync deletes it');
  ok(R.copyFor(Object.assign({}, person, { active: true }), {}).email === 'thandi@example.org', 'active (or not said): as before');
  // Left or died by another route: the Category box, Change selected… or the Elvanto import set only the category (Architect's F1)
  ok(R.copyFor(Object.assign({}, person, { category: 'Deceased' }), {}) === null && R.copyFor(Object.assign({}, person, { category: 'Former member', active: true }), {}) === null,
    'the category alone says Deceased or Former member (active still true): no copy');
  ok(R.copyFor(Object.assign({}, person, { deceasedAt: '2031-01-01' }), {}) === null, 'a date of death on its own: no copy');
  ok(R.copyFor(Object.assign({}, person, { category: 'Church Partner', active: true }), {}).email === 'thandi@example.org' && R.copyFor(Object.assign({}, person, { category: '' }), {}).email === 'thandi@example.org',
    'any other category, or an empty one: a copy as before');
  ok(R.copyFor(Object.assign({}, person, { preferredName: 'Tee' }), {}, 'zu').name === 'Tee' && R.copyFor(person, {}, 'zu').lang === 'zu', 'the name they go by and their language');
  ok(R.sameCopy({ email: 'a', mobile: '', name: 'A', lang: '', forTurn: 'x' }, { email: 'a', mobile: '', name: 'A', lang: '' }) && !R.sameCopy(null, { email: 'a' }), 'a copy is only rewritten when it changed');
  const a = R.awayDates([{ personId: 'p1', from: '2027-01-05', to: '2027-01-07', reason: 'Away: wedding' }, { from: '2027-01-08' }, { from: '2026-12-01', to: '2026-12-02' }, { from: '2027-02-01', to: '2027-02-03' }], '2027-01-01');
  ok(JSON.stringify(a) === JSON.stringify(['2027-01-05~2027-01-08', '2027-02-01~2027-02-03']), 'dates away: dates only (never a reason), past ones dropped, touching ones joined, kept as text the rules can check');
  ok(JSON.stringify(R.awayRanges(a)) === JSON.stringify([{ from: '2027-01-05', to: '2027-01-08' }, { from: '2027-02-01', to: '2027-02-03' }]) && R.awayRanges(['nonsense', '2027-01-01']).length === 0, '…and read back as ranges');
  ok(R.awayDates(Array.from({ length: 50 }, (_, i) => ({ from: R.addDays('2027-01-01', i * 3) })), '2027-01-01').length === 40, 'at most 40');
}

console.log('When the robot reads everything again (fullDue)');
{
  const full = (last, now, o) => R.fullDue(Object.assign({ cfg: on, last, key: 'k', lastKey: 'k' }, o), now);
  const at = (t) => sa('2027-01-06', t);
  ok(full(at('10:17'), at('11:17')) === '' && full(at('10:17'), at('19:17')) === '', 'nothing passed since the last full reading: no');
  ok(full(at('09:17'), at('10:17')) === 'time' && full(at('09:17'), at('10:00')) === 'time' && full(at('10:00'), at('11:17')) === '', 'a reminder time (10:00) passed since: yes – to the minute, and once');
  ok(full(at('09:17'), at('15:17')) === 'time', 'the runs in between were missed: still yes');
  const own = { cfg: { remindOn: true, nudgeAt: '08:30', firstAt: '12:00', lastAt: '15:00' } };
  ok(full(at('08:17'), at('09:17'), own) === 'time' && full(at('11:17'), at('12:17'), own) === 'time' && full(at('14:17'), at('15:17'), own) === 'time' && full(at('12:17'), at('14:17'), own) === '', 'each of the three times counts');
  const off = { cfg: { remindOn: true, nudgeAt: '08:30', nudgeOn: false, firstAt: '12:00', firstOn: false, lastAt: '15:00', lastOn: false } };
  ok(full(at('08:17'), at('09:17'), off) === '' && full(at('14:17'), at('15:17'), off) === '' && full(at('11:17'), at('12:17'), off) === 'time', 'a kind that is off doesn’t – but the morning after a day away is at the first reminder’s time');
  ok(full(sa('2027-01-05', '19:17'), at('07:17')) === 'time' && full(at('07:17'), at('08:17')) === '', 'the end of quiet hours (07:00): yes, once');
  ok(full(sa('2027-01-05', '19:17'), at('06:59')) === '' && full(at('19:17'), at('20:17')) === '' && full(0, at('21:00')) === '' && full(at('09:17'), at('21:00'), { byHand: true }) === '', 'never in quiet hours');
  ok(full(at('19:17'), sa('2027-01-07', '07:17'), { cfg: { remindOn: true, lastAt: '21:00' } }) === 'time' && R.readings({ remindOn: true, lastAt: '21:00' }, at('19:17'), sa('2027-01-07', '07:17')).join() === String(sa('2027-01-07', '07:00')), 'a time inside quiet hours counts at their end');
  ok(full(0, at('11:17')) === 'first' && full(undefined, at('11:17')) === 'first' && full(at('12:00'), at('11:17')) === 'first', 'never read fully, or later than now: yes');
  const no = { cfg: { remindOn: true, quietFrom: '07:00', quietTo: '07:00' } };
  ok(full(sa('2027-01-05', '11:17'), at('11:17')) === 'day' && full(sa('2027-01-05', '11:17'), at('09:17'), no) === '', '24 hours ago or more: yes');
  ok(full(at('10:17'), at('11:17'), { byHand: true }) === 'hand', 'started by hand: yes');
  ok(full(at('10:17'), at('11:17'), { lastKey: 'x' }) === 'settings', 'the settings changed: yes');
  ok(full(at('09:17'), at('11:17'), { cfg: {}, byHand: true }) === '', 'reminders off: no');
  const m = (id, publishedAt, state) => ({ id, publishedAt, state: state || 'published' }), months = (list, seen) => full(at('10:17'), at('11:17'), { months: list, seen });
  ok(months([m('2027-02', '2027-01-06 09:00')]) === 'month' && months([m('2027-01', '2027-01-06 09:00')]) === 'month', 'a month from this one on published since: yes');
  ok(months([m('2027-02', '2027-01-06 08:10')], [R.publishedId(m('2027-02', '2027-01-06 08:10'))]) === '' && months([m('2027-02', '2027-01-06 09:01')], ['2027-02 2027-01-06 08:10']) === 'month', '…not one the last reading knew, but published again is new');
  ok(months([m('2026-12', '2027-01-06 09:00')]) === '' && months([m('2027-02', '2027-01-06 09:00', 'draft')]) === '', '…not a month gone by, nor a draft');
  ok(full(at('10:17'), at('11:17'), { again: 1 }) === 'again' && full(at('10:17'), at('11:17'), { again: 0 }) === '', 'copies of addresses still being made: a try or two more');
}

console.log('A service about to start (nearDay), and what is asked for');
{
  const near = (now, start, o) => R.nearDay(Object.assign({ cfg: on, starts: [].concat(start) }, o), now);
  ok(near(sa('2027-01-09', '14:17'), sa('2027-01-10', '08:00')) === '2027-01-10' && near(sa('2027-01-09', '14:17'), sa('2027-01-10', '10:00')) === '', 'Saturday afternoon: Sunday 08:00 is too close to the next reading (07:00), 10:00 is not');
  ok(near(sa('2027-01-06', '14:17'), sa('2027-01-06', '18:00')) === '2027-01-06' && near(sa('2027-01-06', '18:17'), sa('2027-01-06', '18:00')) === '', 'tonight at 18:00: until it starts');
  ok(near(sa('2027-01-06', '21:17'), sa('2027-01-07', '07:30')) === '' && near(sa('2027-01-06', '14:17'), sa('2027-01-06', '18:00'), { cfg: {} }) === '' && near(sa('2027-01-06', '14:17'), []) === '', 'not in quiet hours, not while reminders are off, nothing without a service');
  ok(R.lastDay(on, sa('2027-01-06', '11:17')) === '2027-01-14' && R.lastDay({ nudgeBefore: 28 }, sa('2027-01-06', '11:17')) === '2027-02-04' && R.lastDay({ nudgeOn: false }, sa('2027-01-06', '11:17')) === '2027-01-11', 'services are asked for up to the most days before, plus one');
  const may = (o, t, c) => R.mayBeDue(turn(o), sun, c || on, t).join();
  ok(may({}, sa('2027-01-08', '10:00')) === 'nudge,first,last' && may({ status: 'accepted' }, sa('2027-01-08', '10:00')) === 'first' && may({ status: 'accepted' }, sa('2027-01-05', '10:00')) === '' && may({}, sa('2027-01-03', '09:59')) === '', 'a turn is looked at only once a reminder it can get is due');
  ok(may({ status: 'declined' }, sa('2027-01-08', '10:00')) === '' && may({ state: 'draft' }, sa('2027-01-08', '10:00')) === '' && may({}, sa('2027-01-10', '10:00')) === '' && may({}, sa('2027-01-08', '10:00'), { firstOn: false, nudgeOn: false }) === 'last', '…never declined, a draft or started; only the kinds that are on');
  ok(R.settled(['first'], ['first']) && R.settled(['nudge', 'first'], ['last']) && !R.settled(['nudge', 'first', 'last'], ['first']) && !R.settled(['first'], []), 'done with once the last kind it can get, or a later one, was sent');
  // Whatever the settings, days away and answers: nothing robotWork finds is ever left out
  let seed = 7, wrong = 0, found = 0; const r = (n) => { seed = (seed * 16807) % 2147483647; return seed % n; }, hh = () => String(r(24)).padStart(2, '0') + ':' + (r(2) ? '30' : '00');
  for (let i = 0; i < 20000; i++) {
    const cfg = { remindOn: true, nudgeOn: r(4) > 0, firstOn: r(4) > 0, lastOn: r(4) > 0, nudgeBefore: 1 + r(12), firstBefore: 1 + r(7), lastBefore: 1 + r(7), nudgeAt: hh(), firstAt: hh(), lastAt: hh(), quietFrom: hh(), quietTo: hh() };
    const now = sa('2027-01-01', '00:17') + r(24 * 11) * H, svc = Object.assign({}, sun, { time: hh() }), tn = turn({ status: ['pending', 'accepted'][r(2)], askedAt: sa('2026-12-20', '10:00') + r(20) * D });
    const from = R.addDays('2027-01-01', r(10)), away = r(2) ? [{ from, to: R.addDays(from, r(4)) }] : [], mail = R.MAIL_KINDS.filter(() => !r(4)).map(k => k + ':p1');
    const work = R.robotWork({ turns: [tn], services: [svc], away: { p1: away }, notes: { t1: { mail } }, cfg }, now); if (!work.length) continue;
    found++; const kinds = R.mayBeDue(tn, svc, cfg, now);
    if (!kinds.length || R.settled(kinds, R.sentBy({ mail }, 'p1')) || svc.date > R.lastDay(cfg, now)) wrong++;
    // …and it was due the moment one of the day's readings passed, not in between
    const was = R.readings(cfg, now - 2 * D, now).pop();
    if (!R.robotWork({ turns: [tn], services: [svc], away: { p1: away }, notes: { t1: { mail } }, cfg }, was).length) wrong++;
  }
  ok(found > 1000 && wrong === 0, 'checked on 20,000 made-up cases (' + found + ' with something due): the readings never come too late, and nothing due is left out');
}

console.log('Phone notifications: the nudge, then the email only if there is no answer (step push-data-opus)');
{
  const asked = sa('2026-12-20', '10:00'), base = (o, more) => Object.assign({ turns: [turn(Object.assign({ askedAt: asked }, o))], services: [sun], cfg: on, push: { on: { p1: true }, wait: 3 } }, more);
  const say = l => l.map(x => (x.push ? 'push ' : 'mail ') + x.kind).join(), at = (h, d, o, note, more) => say(R.robotWork(base(o, Object.assign({ notes: note ? { t1: note } : {} }, more)), sa(d || '2027-01-06', h)));
  const claimed = (mail, when, more) => Object.assign({ mail, _updateTime: new Date(sa('2027-01-06', when || '10:17')).toISOString() }, more);
  ok(at('10:17') === 'push first' && at('09:17', '2027-01-06', {}, { mail: ['pnudge:p1', 'nudge:p1'] }) === '', 'the nudge goes at the reminder’s own time');
  ok(at('11:17', '', {}, claimed(['pfirst:p1'])) === '' && at('12:59', '', {}, claimed(['pfirst:p1'])) === '' && at('13:17', '', {}, claimed(['pfirst:p1'])) === 'mail first', 'then nothing, and the email once 3 hours have passed without an answer');
  ok(at('13:17', '', { status: 'accepted' }, claimed(['pfirst:p1'])) === '' && at('13:17', '2027-01-07', { status: 'accepted' }, claimed(['pfirst:p1'])) === '', 'someone who has said yes gets nothing more');
  ok(at('13:17', '', { status: 'declined' }, claimed(['pfirst:p1'])) === '' && at('14:17', '', {}, claimed(['pfirst:p1', 'first:p1'])) === '' && at('14:17', '', {}, claimed(['pfirst:p1'], '10:17', { sms: ['first:p1'] })) === '', 'nor someone who has said no, nor twice, by email or SMS');
  ok(at('14:17', '', {}, claimed(['pfirst:p1'], '13:30')) === '' && at('16:35', '', {}, claimed(['pfirst:p1'], '13:30')) === 'mail first', 'a nudge that went late (the robot missed its runs): 3 hours from the nudge');
  ok(at('10:17', '', {}, null, { push: { on: { p1: true }, wait: 1 } }) === 'push first' && at('11:17', '', {}, claimed(['pfirst:p1']), { push: { on: { p1: true }, wait: 1 } }) === 'mail first', 'the church’s own wait');
  ok(at('10:17', '2027-01-08', {}, claimed(['pfirst:p1'])) === 'push last' && at('13:17', '2027-01-08', {}, claimed(['pfirst:p1', 'plast:p1'])) !== 'mail first', 'the next reminder has come: its own nudge, and never back to the earlier one');
  ok(at('10:17', '', {}, claimed(['last:p1'])) === '' && at('10:17', '2027-01-08', {}, claimed(['last:p1'])) === '', 'reminded by email already: no nudge for the same or an earlier one');
  ok(at('16:17', '2027-01-09', { status: 'accepted' }, claimed(['pfirst:p1'])) === 'push day' && at('17:17', '2027-01-09', { status: 'accepted' }, claimed(['pfirst:p1', 'pday:p1'])) === '' && at('19:59', '2027-01-09', {}, claimed(['plast:p1', 'last:p1', 'pday:p1'])) === '', 'the day before: a nudge only, never an email');
  ok(at('20:30') === '' && at('10:17', '', {}, claimed(['pnudge:p1'], '09:00', { mail: ['pnudge:p1', 'nudge:p1'] }), { away: { p1: [{ from: '2027-01-06', to: '2027-01-06' }] } }) === '' && at('10:17', '2027-01-07', {}, null, { away: { p1: [{ from: '2027-01-06', to: '2027-01-06' }] } }) === 'push first', 'quiet hours and days away as now');
  ok(at('10:17', '', {}, null, { prefs: { p1: { email: false } } }) === 'push first' && at('13:17', '', {}, claimed(['pfirst:p1']), { prefs: { p1: { email: false } } }) === '', 'email switched off: the nudge still goes, the email doesn’t');
  // The device is gone, or the nudge could not be delivered
  const gone = { push: { on: {}, wait: 3 } };
  ok(at('10:18', '', {}, claimed(['pfirst:p1'], '10:17', { fail: ['pfirst:p1:push'] }), gone) === 'mail first' && at('10:18', '', { status: 'accepted' }, claimed(['pfirst:p1'], '10:17', { fail: ['pfirst:p1:push'] }), gone) === 'mail first', 'the phone no longer accepts it: the email in the same run, as without a device');
  ok(at('10:18', '', {}, claimed(['pfirst:p1'], '10:17', { fail: ['pfirst:p1:push'] })) === 'mail first', '…also when they still have another device: never nudged again and again');
  ok(at('11:17', '', { status: 'accepted' }, claimed(['pfirst:p1']), gone) === '' && at('11:17', '', {}, claimed(['pfirst:p1']), gone) === '' && at('13:17', '', {}, claimed(['pfirst:p1']), gone) === 'mail first', 'nudged, then switched off: no second reminder at once, and none after a yes');
  // Exactly as today without a device: every made-up case gives the same with and without the new part
  let seed = 11, bad = 0, some = 0; const r = n => { seed = (seed * 16807) % 2147483647; return seed % n; };
  for (let i = 0; i < 5000; i++) {
    const now = sa('2027-01-01', '00:17') + r(24 * 10) * H, mail = R.MAIL_KINDS.filter(() => !r(4)).map(k => k + ':p1');
    const d = { turns: [turn({ status: ['pending', 'accepted'][r(2)], askedAt: asked })], services: [sun], notes: { t1: { mail } }, cfg: { remindOn: true, nudgeOn: r(3) > 0, smsOn: true }, prefs: { p1: { email: r(4) > 0, sms: r(3) === 0 } } };
    const a = JSON.stringify(R.robotWork(d, now)), b = JSON.stringify(R.robotWork(Object.assign({ push: { on: { p2: true }, wait: 3 } }, d), now)); if (a !== '[]') some++;
    const k = R.due(d.turns[0], { svc: sun, cfg: d.cfg }, now, mail.map(x => x.split(':')[0]), R.MAIL_KINDS), want = k && !R.quiet(now, R.settings(d.cfg)) && R.anyWay(d.prefs.p1, d.cfg) ? [{ turnId: 't1', personId: 'p1', kind: k }] : [];
    if (a !== b || a !== JSON.stringify(want)) bad++;
  }
  ok(some > 500 && bad === 0, 'with no device exactly as before, in 5,000 made-up cases');
  ok(R.sentBy({ mail: ['first:p1', 'pfirst:p1', 'plast:p2', 'ask:p1', 'pask:p1'] }, 'p1').join() === 'first,pfirst' && !R.settled(['first'], R.sentBy({ mail: ['pfirst:p1'] }, 'p1')), 'both claims for one reminder stand, and a nudge never counts as the email');
  // Asked to take someone's place
  const now = sa('2027-01-06', '11:00'), sw = { id: 't1', mode: 'next', status: 'asked', toId: 'p5', untilMs: now + 6 * H }, ask = (note, t, w, p) => say(R.askWork({ swaps: [Object.assign({}, sw, w)], notes: note ? { t1: note } : {}, cfg: on, push: { on: p === false ? {} : { p5: true }, wait: (w || {}).wait || 3 } }, t || now));
  const went = { mail: ['pask:p5'], _updateTime: new Date(now).toISOString() };
  ok(ask() === 'push ask' && ask(went, now + H) === '' && ask(went, now + 3 * H) === 'mail ask' && ask(went, now + 3 * H, { status: 'taken' }) === '' && ask(null, now, {}, false) === 'mail ask', '“can you take their place?”: the nudge, then the email while they are still the one asked');
  ok(ask(went, now + 3 * H, { wait: 12 }) === 'mail ask' && ask(Object.assign({}, went, { fail: ['pask:p5:push'] }), now) === 'mail ask', '…never later than half-way to when their time runs out; at once when the nudge failed');
  // What the robot reads by
  const rd = R.readings(on, sa('2027-01-06', '09:00'), sa('2027-01-06', '20:00'), undefined, 3).map(x => R.local(x).min / 60).join();
  ok(rd === '10,13,16,19' && R.readings(on, sa('2027-01-06', '09:00'), sa('2027-01-06', '20:00')).length === 1, 'the readings know the day before’s time and the end of each wait, only when asked to');
  ok(R.mayBeDue(turn({ status: 'accepted' }), sun, on, sa('2027-01-09', '16:17'), undefined, R.KINDS).join() === 'first,day', '…and the day before counts as something that may be due');
  ok(R.offNote('push', 'p1', 'Tim', ['t1'], ['p2'], sa('2027-01-06', '10:00')).id === 'ro_push_p1_2027-01-06' && R.offNote('care', 'p1', 'Tim', ['t1'], ['p2'], 0) === null, 'the church office’s note has a way of its own, and there is none for the other switches');
}

console.log(fails ? `\n${fails} FAILED` : '\nAll reminder checks passed');
process.exit(fails ? 1 : 0);
