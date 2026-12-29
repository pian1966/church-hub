/*
 * Church & Trellis – the roster reminder robot (catch-up plan step 6; docs/ROSTERING-PLAN.md "Reminders"; set up: docs/ROSTER-REMINDERS.md).
 * Runs every hour in GitHub Actions (.github/workflows/roster-reminders.yml), started by the church's Google timer (docs/PUSH-SETUP.md) or, a few times a
 * day, by GitHub's own. Each run, in order:
 *   1. signs in with the robot's own account and reads the church's settings, rosterConfig/main and its own robotStatus/reminders (what the
 *      last full reading knew; when that can't be read, every run reads fully);
 *   2. moves on every "Ask the next free person" chain whose time to answer ran out (RosterCore.chainNext), and puts the robot's note in
 *      Messages – "can you take their place?" to the person now asked, or "a place is needed" to the team's leaders and the roster team.
 *      This happens whether reminders are on or not;
 *   3. stops there while reminders are off, or in quiet hours;
 *   4. asks which months were published since the last full reading, and reads the roster only when a reminder can have become due since then
 *      (Remind.fullDue), or a service starts before the next such reading (Remind.nearDay: only the services up to it). Then: the services
 *      of the coming days, the published turns of those a reminder can be due for, and the notes and choices of those turns and people only.
 *      It works out what is due (Remind.robotWork), and at every run who a chain is asking now (Remind.askWork) – one email or SMS per person
 *      per run, however many turns it covers (two scheduled positions the same day: one email listing both). Every reminder counts back
 *      from the service's own day (nudge 7, first 4, final 2 days before; js/remind.js); the day-before message is in Messages only, never
 *      an email or SMS. A full reading counts as done only when nothing it found was left waiting: otherwise the next run reads fully again;
 *   5. phone notifications (settings.push.on, and the secret PUSH_KEY that belongs to the church's key; without either, none of this happens and
 *      everything is as it was): of the people a reminder is due for, opens the devices (pushTo, 30 a question) and nudges whoever has one and
 *      wants reminders about serving – one nudge per person per run, claimed first as pfirst:p51 (robot/push-send.js sends it). Their email or SMS
 *      comes only when they still haven't answered after the wait (settings.push.wait); whoever could not be reached gets it in this same run,
 *      and a device that no longer accepts is taken off. Two small looks between the full readings find what these need: the services of
 *      tomorrow when the day-before time has come (a nudge only), and the services whose wait is over (robotStatus/reminders.waits: times only),
 *      then only the turns nobody has answered. The full readings are the same few as without phone notifications;
 *   6. for each person who gets an email or SMS: writes which turn it is about on their copy of an address (remindTo/{person}), opens the copy, and picks the way
 *      (Remind.pickWay: email; SMS only for someone with no email address who agreed, while the church has SMS on and is under its limit – the month's count is read then);
 *   7. claims before sending: notes the reminder on each turn (turnReminders/{turn}, v one more than before), and with SMS raises this
 *      month's count in the same write – one write per person, so the rules can count every SMS. A refusal means another run claimed it
 *      or the limit is reached: nothing is sent. Before the first claim by email it checks the Gmail sign-in (nodemailer verify), and
 *      before the first claim by SMS the BulkSMS token (GET /profile, which sends nothing); a check that fails claims nothing that way;
 *   8. sends each email straight after its own claim (Gmail with an app password), and the SMS together in one BulkSMS request at the
 *      end (with an API token), and notes a failure on the turn. Any other database trouble while opening a copy or claiming (the day's
 *      allowance used up, a server error, a dropped connection) stops the claiming: what was claimed is still sent, the counts are
 *      written, and the run ends as failed so GitHub tells the owner; the rest goes at the next run;
 *   9. after a full reading, deletes the notes of services more than 30 days ago; and writes counts only to robotStatus/reminders, with the times and
 *      settings the next run needs.
 * A run started by hand (Kit.byHand: Run workflow, not the timer; the trial run of docs/ROSTER-REMINDERS.md step 6) reads fully, checks the Gmail sign-in and the
 * BulkSMS token whenever their secrets are there, even while reminders are off or in quiet hours, and says in the log whether each works.
 * The database rules ("Roster reminders" in firestore.rules) allow exactly this and no more: the robot never reads People, blockouts or
 * anyone's reasons, and opens one address at a time.
 *
 * The repository is public, so the log shows counts only: never names, numbers, addresses, dates or turn ids. Names sit inside turns and
 * chains (coverNames, fromName, toName): they are never logged.
 *
 * Env: ROBOT_EMAIL, ROBOT_PASSWORD (its Church & Trellis sign-in); GMAIL_USER, GMAIL_APP_PASSWORD (the church's Gmail and an app password);
 *      PUSH_KEY (the private half of the church's key for phone notifications); BULKSMS_TOKEN_ID, BULKSMS_TOKEN_SECRET (a BulkSMS API token – never the account password); optional SMS_SENDER (the church's sender
 *      name on BulkSMS), MAIL_FROM_NAME (default: the church's name), SITE_URL. Without the Gmail secrets nothing goes by email, without the
 *      BulkSMS ones nothing goes by SMS: the log counts what waited, and nothing breaks.
 *      For tests: AUTH_URL, FS_URL, SMS_URL (stand-in servers), FIREBASE_CONFIG_FILE, FAKE_MAIL=<file>, FAKE_SMS=<file> (write what would be
 *      sent to that file instead of sending; with FAKE_MAIL, FAKE_MAIL_SIGNIN=fail stands for a Gmail sign-in that fails), NOW
 *      (milliseconds), PUSH_URL (a stand-in for the notification services). GITHUB_EVENT_NAME, STARTED_BY: Kit.byHand.
 */
'use strict';
const fs = require('fs'), crypto = require('crypto');
const { toValue } = require('./robot.js');
const Kit = require('./remind-kit.js');
const { SITE, signIn, getDoc, fieldFilter, query, queryIn, byIds, count, commit, docName, setFields, refused, language, words, shortDay, sendMail, mailCheck, mailSignIn, safe } = Kit;
const Remind = require('../js/remind.js');
const Push = require('../js/push.js');
const PushSend = require('./push-send.js');
const RosterCore = require('../js/roster.js');
const { churchId } = require('./mail-out.js');
const log = (...a) => console.log(...a);

const SMS_URL = process.env.SMS_URL || 'https://api.bulksms.com/v1';
const KEEP_NOTES_DAYS = 30, SMS_MAX = 160;
// A month's publishedAt is the publisher's own clock, in whole minutes: ask a little further back than the last full reading
const PUBLISHED_OVERLAP = 3 * 36e5;
// A nudge that went later than this after its reminder's time starts the wait when it went (js/remind.js emailAfter, LATE: change them together)
const NUDGE_LATE = 90 * 6e4, WAITS_MAX = 60;

/* ---------- Firestore over REST, the words in each person's language, Gmail: robot/remind-kit.js (shared with the care robot) ---------- */
/** "10am", "9:30am" in English; "10:00" in the other languages. */
function clock(hhmm, lang) {
  const m = /^(\d{1,2}):(\d{2})/.exec(hhmm || ''); if (!m) return '';
  if (language(lang) !== 'en') return (m[1].length === 1 ? '0' : '') + m[1] + ':' + m[2];
  const h = +m[1], h12 = h % 12 || 12;
  return h12 + (m[2] === '00' ? '' : ':' + m[2]) + (h < 12 ? 'am' : 'pm');
}
/** Plain letters only, so an SMS is one message of 160 (accents dropped, curly quotes and dashes made plain, anything else left out). */
function plain(s) {
  return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[‘’ʼ]/g, "'").replace(/[“”]/g, '"')
    .replace(/[–—]/g, '-').replace(/…/g, '...').replace(/[^A-Za-z0-9 .,:;!?'"()&+\-\/@#%*=]/g, '').replace(/\s+/g, ' ').trim();
}

/** A team's name from its department's lineupNames, as it goes into an email or SMS. A department's leader writes that list and the rules
 *  check only that it is a map, so: only text, on one line (line breaks and tabs become spaces), at most 60 characters. */
function lineupName(team, id) {
  const v = ((team && team.lineupNames) || {})[id];
  return typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, 60).trim() : '';
}
/** Me → Serving in the app, the page every reminder email opens: the app's address, the church where the address alone doesn't say which, and the page.
 *  Nothing about the person or the turn, ever: an email passed on gives nothing away, and an answer is only taken in the app, from who is signed in. */
function servingLink(site, projectId) {
  const id = churchId(site, projectId);
  return String(site).trim().replace(/\/*$/, '/') + (id ? '?c=' + encodeURIComponent(id) : '') + '#/me/serve';
}
/**
 * What one person is told, from the turns in this run (items: [{ kind, svc, role, team, lineup, answered }], in date order): { subject, text, sms }.
 * answered: they said yes to this turn already. link: servingLink – under "Answer now" while anything here is unanswered, else under "See my schedule".
 * The emails are plain text, so the button is that word with the link on its own line. An SMS has no link (160 characters).
 * lineup: the name of the team (people who serve together) the turn is part of, from its department's lineupNames – "with Band A".
 * Never a reason, never anyone else: the church's name, the role, the day and time, and "open Church & Trellis to answer or change".
 */
function texts(items, copy, church, lang, link) {
  const T = words(lang), first = items[0];
  const roleOf = (it) => (it.role || T('Serving')) + (it.lineup ? ' ' + T('with {team}', { team: it.lineup }) : '');
  const line = (it) => {
    const when = shortDay(it.svc.date, lang) + (it.svc.time ? ', ' + clock(it.svc.time, lang) : '');
    const v = { role: roleOf(it), when };
    return it.kind === 'ask' ? T('Can you take a place serving on {role}, {when}?', v)
      : it.kind === 'first' ? T('You are serving on {role}, {when}.', v) : T('You haven’t answered yet: you are on the roster for {role}, {when}.', v);
  };
  const open = T('Please open Church & Trellis to answer or change.');
  const more = items.length > 1 ? ' ' + T('And {n} more.', { n: items.length - 1 }) : '';
  // SMS: shorten the role, then the church's name, until it fits one message
  let role = plain(roleOf(first)), name = plain(church), sms = '';
  for (let i = 0; i < 80; i++) {
    sms = plain((name ? name + ': ' : '') + line(Object.assign({}, first, { role, lineup: '' })) + more + ' ' + open);
    if (sms.length <= SMS_MAX) break;
    if (role.length > 12) role = role.slice(0, role.length - 2).trim(); else if (name.length > 12) name = name.slice(0, name.length - 2).trim(); else { sms = sms.slice(0, SMS_MAX); break; }
  }
  const subject = T('Reminder: {title}', { title: T('Serving') }) + (church ? ' – ' + church : '');
  const to = link || servingLink(SITE, '');
  const button = items.every(it => it.answered) ? open + '\n\n' + T('See my schedule') + ':\n' + to
    : T('Answer now') + ':\n' + to + '\n' + T('Tap to say Yes or I can’t make it. If you are asked to sign in, it is only this once on this phone.');
  const text = (copy.name ? T('Dear {name},', { name: copy.name }) + '\n\n' : '') + items.map(line).join('\n') + '\n\n' + button +
    '\n\n' + (church || '') + '\n\n' + T('You are getting this email because you serve at church. You can choose how you are reminded on your Me page in Church & Trellis.');
  return { subject, text, sms };
}


/* ---------- sending ---------- */
/** Does BulkSMS accept the API token? GET /profile (BulkSMS JSON REST API v1, "Get profile": the account's details, sends nothing).
 *  'ok', 'refused' (401 or 403: the token is wrong or deleted) or 'down' (BulkSMS didn't answer). Nothing from the answer is kept. */
async function smsSignIn() {
  if (process.env.FAKE_SMS) return 'ok';
  try {
    const auth = Buffer.from(process.env.BULKSMS_TOKEN_ID + ':' + process.env.BULKSMS_TOKEN_SECRET).toString('base64');
    const res = await fetch(SMS_URL + '/profile', { method: 'GET', headers: { Authorization: 'Basic ' + auth } });
    await res.text().catch(() => '');
    return res.ok ? 'ok' : res.status === 401 || res.status === 403 ? 'refused' : 'down';
  } catch (e) { return 'down'; }
}
/** A mobile number in international form (+27…), or '' when it can't be one. code: the country's calling code (South Africa 27). */
function intl(mobile, code) {
  let n = String(mobile || '').replace(/[\s().-]/g, '');
  if (/^00\d+$/.test(n)) n = '+' + n.slice(2);
  else if (/^0\d{8,10}$/.test(n)) n = '+' + code + n.slice(1);
  else if (new RegExp('^' + code + '\\d{9}$').test(n)) n = '+' + n;
  return /^\+\d{8,15}$/.test(n) ? n : '';
}
/** Several SMS in one request (BulkSMS: POST /messages, HTTP Basic with the API token). Returns, for each, whether it went. */
async function sendSms(list) {
  if (!list.length) return [];
  const from = plain(process.env.SMS_SENDER || '').slice(0, 11);
  const body = list.map(m => Object.assign({ to: m.to, body: m.body }, from ? { from } : {}));
  if (process.env.FAKE_SMS) { body.forEach(m => fs.appendFileSync(process.env.FAKE_SMS, JSON.stringify(m) + '\n')); return list.map(() => true); }
  const auth = Buffer.from(process.env.BULKSMS_TOKEN_ID + ':' + process.env.BULKSMS_TOKEN_SECRET).toString('base64');
  const res = await fetch(SMS_URL + '/messages', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Basic ' + auth }, body: JSON.stringify(body) });
  const text = await res.text(); let j = []; try { j = text ? JSON.parse(text) : []; } catch (e) {}
  if (!res.ok) { const err = new Error('BulkSMS said HTTP ' + res.status); err.status = res.status; throw err; }
  const bad = (x) => !x || /FAILED|REJECTED|UNKNOWN/.test(String(((x.status || {}).type) || ''));
  return list.map((m, i) => Array.isArray(j) && j.length === list.length ? !bad(j[i]) : true);
}

/* ---------- reading only what is needed ---------- */
/** A service from today on, read once a run; null when it has passed or isn't there. */
async function service(ctx, id) {
  if (!id) return null;
  if (ctx.svcById[id] === undefined) { const s = await getDoc('services/' + id); ctx.svcById[id] = s && s.date >= ctx.today ? s : null; }
  return ctx.svcById[id];
}
/** Read these records into map (by id), those not there yet. */
async function load(map, coll, ids) { (await byIds(coll, ids.filter(id => id && !map[id]))).forEach(d => { map[d.id] = d; }); }
/** How many SMS went this month: read once, only when an SMS may go. */
async function smsUsed(ctx) {
  if (ctx.smsUsed === null) {
    const use = await getDoc('smsUse/' + ctx.smsMonth).catch(e => { if (e.status === 403) return null; throw e; });
    ctx.smsUsed = use && typeof use.sent === 'number' ? use.sent : 0;
  }
  return ctx.smsUsed;
}
/** The published turns of these services. Asked by service (30 at a time); if the database ever refuses that question, by month as before
 *  (which needs an index), and without that index every published turn – so the robot never stops without a word (ctx.plainTurns, the log).
 *  unanswered: only those nobody has answered yet. */
async function publishedTurns(ctx, svcIds, thisMonth, unanswered) {
  const published = fieldFilter('state', 'EQUAL', { stringValue: 'published' }), on = {}; svcIds.forEach(id => { on[id] = 1; });
  const more = unanswered ? [published, fieldFilter('status', 'EQUAL', { stringValue: 'pending' })] : [published];
  const noIndex = (e) => { if (!(e.status === 400 && (e.index || e.code === 'FAILED_PRECONDITION'))) throw e; };
  // A turn from before drafts that was never prepared has no month: it was never reminded about, and still isn't
  try { return (await queryIn('assignments', 'serviceId', svcIds, more)).filter(t => t.periodId >= thisMonth); } catch (e) { noIndex(e); }
  if (unanswered) return publishedTurns(ctx, svcIds, thisMonth);   // that question refused: all of these services' turns, before any dearer way
  ctx.byMonth = true;
  let turns;
  try { turns = await query('assignments', [published, fieldFilter('periodId', 'GREATER_THAN_OR_EQUAL', { stringValue: thisMonth })]); }
  catch (e) { noIndex(e); ctx.indexMissing = true; turns = (await query('assignments', [published])).filter(t => !t.periodId || t.periodId >= thisMonth); }
  return turns.filter(t => on[t.serviceId]);
}
/** Which kinds can be due for this turn now. With phone notifications the day before counts too (a nudge only) – until the robot has looked at the day
 *  before since its time came (ctx.dayAt); after that only for someone asked since. */
function kindsNow(ctx, turn, svc) {
  if (!ctx.push) return Remind.mayBeDue(turn, svc, ctx.rc, ctx.now);
  const looked = ctx.dayAt >= Remind.moments(svc, ctx.rc).day && !(Remind.askedMs(turn) > ctx.dayAt);
  return Remind.mayBeDue(turn, svc, ctx.rc, ctx.now, undefined, Remind.KINDS).filter(k => k !== 'day' || !looked);
}
/** Is nothing left to send for this turn at this hour, as its note and the person's answer say? kinds: kindsNow. Then nothing more is read about it. */
function doneWith(ctx, turn, kinds) {
  const note = ctx.notes[turn.id], sent = Remind.sentBy(note, turn.personId);
  if (!ctx.push) return Remind.settled(kinds, sent);
  const n = Remind.nudged(note, turn.personId), mail = kinds.filter(k => Remind.MAIL_KINDS.indexOf(k) >= 0);
  if (!Remind.settled(kinds, sent.concat(n.tried))) return false;   // a nudge may be due
  if (!mail.length || Remind.settled(mail, sent)) return true;
  // Their phone has it: the email only without an answer, and only when the wait is over (never before this; days away only make it later)
  return Remind.settled(mail, n.got) && (turn.status === 'accepted' || ctx.now < Remind.moments(ctx.svcById[turn.serviceId], ctx.rc)[mail[mail.length - 1]] + ctx.push.wait * 36e5);
}
/** What is due on the services from today to upTo (Remind.robotWork), reading less at each step: services, the turns of those a reminder
 *  can be due for, the notes of the turns that could be due, and then days away and choices only for turns not already done with.
 *  only: just these services (a function), and unanswered: just the turns nobody has answered. */
async function dueWork(ctx, upTo, only, unanswered) {
  const { now, rc, today } = ctx, thisMonth = today.slice(0, 7);
  const services = await query('services', [fieldFilter('date', 'GREATER_THAN_OR_EQUAL', { stringValue: today }), fieldFilter('date', 'LESS_THAN_OR_EQUAL', { stringValue: upTo })]);
  services.forEach(s => { ctx.svcById[s.id] = s; });
  ctx.starts = services.map(s => Remind.startOf(s)).filter(t => t > now && t < now + 3 * 864e5).sort((a, b) => a - b).slice(0, 60);
  const any = { personId: 'x', status: 'pending', askedAt: now }, open = services.filter(s => (!only || only(s)) && kindsNow(ctx, any, s).length);
  if (!open.length) return [];
  const kinds = {}; let turns = await publishedTurns(ctx, open.map(s => s.id), thisMonth, unanswered);
  turns = turns.filter(t => (kinds[t.id] = kindsNow(ctx, t, ctx.svcById[t.serviceId])).length);
  if (!turns.length) return [];
  turns.forEach(t => { ctx.turnById[t.id] = t; });
  await load(ctx.notes, 'turnReminders', turns.map(t => t.id));
  turns = turns.filter(t => !doneWith(ctx, t, kinds[t.id]));
  if (!turns.length) return [];
  await load(ctx.prefs, 'remindPrefs', turns.map(t => t.personId));
  const periods = await byIds('rosterPeriods', turns.filter(t => !Remind.msOf(t.askedAt)).map(t => t.periodId));   // only when the turn itself doesn't say when they were asked
  const away = await query('away', [fieldFilter('to', 'GREATER_THAN_OR_EQUAL', { stringValue: today })]), awayBy = {};
  away.forEach(a => { if (a.personId) (awayBy[a.personId] = awayBy[a.personId] || []).push({ from: a.from, to: a.to || a.from }); });
  const data = { turns, services, periods, prefs: ctx.prefs, away: awayBy, notes: ctx.notes, cfg: rc };
  ctx.due = data;
  return withPhones(ctx, turns.map(t => t.personId), push => Remind.robotWork(Object.assign({}, data, { push }), now));
}
/** Who a chain is asking now and hasn't been told by email or SMS (Remind.askWork), with the turn and service each is about. */
async function askedWork(ctx) {
  const all = ctx.push ? { on: everyone(ctx.swaps.map(s => s.toId)), wait: ctx.push.wait } : undefined;
  const data = { swaps: ctx.swaps, prefs: {}, notes: ctx.notes, cfg: ctx.rc, push: all };
  let work = Remind.askWork(data, ctx.now); if (!work.length) return [];
  await load(ctx.notes, 'turnReminders', work.map(w => w.turnId));
  work = Remind.askWork(data, ctx.now); if (!work.length) return [];
  await load(ctx.prefs, 'remindPrefs', work.map(w => w.personId));
  data.prefs = ctx.prefs;
  work = await withPhones(ctx, work.map(w => w.personId), push => Remind.askWork(Object.assign({}, data, { push }), ctx.now));
  for (const w of work) {
    if (!(await service(ctx, (ctx.swaps.find(s => s.id === w.turnId) || {}).serviceId)) || ctx.turnById[w.turnId]) continue;
    const t = await getDoc('assignments/' + w.turnId).catch(e => { if (e.status === 403) return null; throw e; });   // a get is allowed for a published turn
    if (t && await service(ctx, t.serviceId)) ctx.turnById[t.id] = t;
  }
  return work;
}

/* ---------- phone notifications: who has a device ---------- */
function everyone(ids) { const on = {}; ids.forEach(id => { if (id) on[id] = true; }); return on; }
/**
 * The work make(push) gives (robotWork's or askWork's data.push), once it is known who has a device. First it is asked as if everyone had one: the
 * people who would be nudged. Only their devices are opened (pushTo, 30 a question), and then it is asked again. Without phone notifications: as ever.
 */
async function withPhones(ctx, ids, make) {
  if (!ctx.push) return make(undefined);
  const want = make({ on: everyone(ids), wait: ctx.push.wait }).filter(w => w.push).map(w => w.personId).filter(id => ctx.phones[id] === undefined);
  try { (await byIds('pushTo', want, true)).forEach(d => { ctx.phones[d.id] = d; }); }
  catch (e) { if (e.status !== 403) throw e; ctx.pushWhy = 'refused'; ctx.push = null; return make(undefined); }   // the rules aren't published yet: emails as ever
  want.forEach(id => {
    const rec = ctx.phones[id] = ctx.phones[id] || null;
    if (rec && Push.wants(rec, 'r') && PushSend.devices(rec, ctx.now).use.length) ctx.phoneOn[id] = true;
  });
  ctx.makers.push(make);
  return make({ on: ctx.phoneOn, wait: ctx.push.wait });
}

/* ---------- step 2: chains whose time ran out ---------- */
async function moveChains(ctx, c) {
  const { now, swaps, rosterTeam } = ctx;
  const stamp = new Date(now).toISOString().slice(0, 16);   // the app's own form, with a T (the rules allow only digits and - : . T Z +)
  for (const sw of swaps) {
    if (!RosterCore.chainDue(sw, now)) continue;
    const svc = await service(ctx, sw.serviceId);
    if (!svc) { c.chainSkipped++; continue; }   // its service has passed
    const ch = RosterCore.chainNext(sw, now, RosterCore.serviceMs(svc));
    if (!ch) continue;
    const change = Object.assign({}, ch, { updatedAt: new Date(now).toISOString().replace('T', ' ').slice(0, 16) });
    try { await commit([setFields('serveSwaps/' + sw.id, change, sw._updateTime)]); }
    catch (e) { if (!refused(e)) throw e; c.chainRefused++; continue; }   // someone moved it first
    c.chainsMoved++;
    Object.assign(sw, change);
    const needed = ch.status === 'needed';
    const id = needed ? 'needed_' + sw.id : 'chain_' + sw.id + '_' + sw.asked.length;
    const teamId = sw.teamId || (sw.turn || {}).teamId || '';
    if (needed) await load(ctx.teamById, 'teams', [teamId]);
    const to = needed ? RosterCore.hearsDecline({ teamId }, Object.values(ctx.teamById), rosterTeam) : [sw.toId];
    if (!to.length) { c.noteSkipped++; continue; }
    try { if (await getDoc('messages/' + id)) { c.noteSkipped++; continue; } }
    catch (e) { if (e.status !== 403) throw e; c.noteGetRefused++; }   // a message saved before 0.145.3 under this id: count it and carry on
    const m = { kind: 'roster', roster: needed ? 'needed' : 'cover', turns: [sw.id], fromId: 'robot', fromName: '', to, title: '', audience: '', body: '',
      deliveredBy: [], readBy: [], createdAt: stamp };
    // _at, the database's own time: Administrators' and Pastors' devices ask only for messages changed since they last looked (js/store.js startDelta)
    const note = Object.assign(setFields('messages/' + id, m, ''), { updateTransforms: [{ fieldPath: '_at', setToServerValue: 'REQUEST_TIME' }] });
    try { await commit([note]); c.notes++; }
    catch (e) { if (!refused(e)) throw e; c.noteRefused++; }
  }
}

/* ---------- steps 4 to 7: reminders and asks by email or SMS ---------- */
/** Write which turn it is about on the person's copy, then open it (within 10 minutes). null when it is missing or out of date. */
async function openCopy(pid, turnIds, c) {
  for (const tid of turnIds) {
    try {
      await commit([{ update: { name: docName('remindTo/' + pid), fields: { forTurn: toValue(tid) } }, updateMask: { fieldPaths: ['forTurn'] },
        updateTransforms: [{ fieldPath: 'forAt', setToServerValue: 'REQUEST_TIME' }], currentDocument: { exists: true } }]);
    } catch (e) { if (!refused(e)) throw e; continue; }
    try { const copy = await getDoc('remindTo/' + pid); if (!copy) { c.noCopy++; return null; } return copy; }
    catch (e) { if (e.status !== 403) throw e; c.staleCopy++; return null; }   // no longer matches People or their choices
  }
  c.noCopy++; return null;
}
/** The note for a turn with these items added (way: 'mail', 'sms' or 'fail'), its turn and service as they are now, and v one up. */
function noteWith(note, turn, svc, way, items) {
  const n = note || {}, list = (k) => (n[k] || []).slice();
  const out = { personId: turn.personId, teamId: turn.teamId || '', date: svc.date, mail: list('mail'), sms: list('sms'), fail: list('fail'), v: (n.v || 0) + 1 };
  items.forEach(x => { if (out[way].indexOf(x) < 0) out[way].push(x); });
  return out;
}

/** Database trouble that is not a plain refusal (the day's allowance used up, a server error, a dropped connection): stop claiming. */
function stopOn(e, c) {
  c.stopped = e && e.status ? e.status : 1;
  c.stoppedQuota = !!(e && (e.status === 429 || e.code === 'RESOURCE_EXHAUSTED'));
}
/** Can this way be used? Its secrets are there, and the first time it is needed in a run its sign-in is checked (ctx.check). */
async function wayReady(ctx, way) {
  const k = way === 'mail' ? 'mail' : 'sms';
  if (!(way === 'mail' ? ctx.mailOk : ctx.smsOk)) return false;
  if (ctx.check[k] === undefined) ctx.check[k] = way === 'mail' ? await mailSignIn() : await smsSignIn();
  return ctx.check[k] === 'ok';
}

/** One entry per person, with one item per turn (the latest reminder due, or "can you take their place?"), in date order. */
function byPerson(ctx, work) {
  const { turnById, svcById } = ctx, people = {}, when = (it) => { const s = svcById[turnById[it.turnId].serviceId]; return s.date + (s.time || ''); };
  work.forEach(w => {
    const p = people[w.personId] = people[w.personId] || { pid: w.personId, items: [] };
    if (!p.items.some(x => x.turnId === w.turnId) && turnById[w.turnId] && svcById[turnById[w.turnId].serviceId]) p.items.push(w);
  });
  return Object.values(people).filter(p => p.items.length).map(p => { p.items.sort((a, b) => when(a).localeCompare(when(b))); return p; });
}
/**
 * Claim before sending: every turn's note in one write, and with SMS the month's count up by one (one SMS, one person, one write). name(kind): the
 * claim's own name for a kind (a nudge's is pfirst). Resolves the claimed [{ it, n }] – with lost: true when the write was made but its answer
 * lost, so the run stops after this one – or null: nothing to send (another run has it, the limit is reached, or c.stopped).
 */
async function claim(ctx, c, p, way, name) {
  const { turnById, svcById, notes } = ctx, writes = [], claimed = [], item = (it) => Remind.noteItem(name(it.kind), p.pid);
  p.items.forEach(it => {
    const turn = turnById[it.turnId], svc = svcById[turn.serviceId], was = notes[it.turnId];
    const n = noteWith(was, turn, svc, way, [item(it)]);
    writes.push(setFields('turnReminders/' + it.turnId, n, was ? was._updateTime || undefined : ''));
    claimed.push({ it, n });
  });
  if (way === 'sms') writes.push(setFields('smsUse/' + ctx.smsMonth, { sent: ctx.smsUsed + 1 }));
  let times;
  try { times = await commit(writes); }
  catch (e) {
    if (refused(e)) { c.claimRefused++; return null; }   // refused: another run claimed it, or the limit was reached
    stopOn(e, c);   // not a plain refusal: claim no more. But the write may have been made and only its answer lost – read it back once
    const first = claimed[0];
    let back;
    try { back = await getDoc('turnReminders/' + first.it.turnId); }
    catch (e2) { c.maybeClaimed++; return null; }   // nobody can know: counted, not sent
    // Runs never overlap (the workflow's concurrency group), so this run's v with this item is this run's claim
    if (!back || back.v !== first.n.v || (back[way] || []).indexOf(item(first.it)) < 0) return null;   // it didn't land: nothing claimed, the next run sends it
    times = [back._updateTime || ''];
    claimed.lost = true;
  }
  claimed.forEach((x, i) => { x.n._updateTime = times[i] || ''; notes[x.it.turnId] = x.n; });
  if (way === 'sms') ctx.smsUsed++;
  return claimed;
}
/** A send that failed is noted on the turn: <kind>:<person>:<mail|sms|push>. */
async function noteFail(ctx, c, pid, claimed, name, way) {
  const writes = claimed.map(x => {
    const turn = ctx.turnById[x.it.turnId], n = noteWith(ctx.notes[x.it.turnId], turn, ctx.svcById[turn.serviceId], 'fail', [Remind.noteItem(name(x.it.kind), pid) + ':' + way]);
    x.n = n; return setFields('turnReminders/' + x.it.turnId, n, ctx.notes[x.it.turnId]._updateTime || undefined);
  });
  try { const times = await commit(writes); claimed.forEach((x, i) => { x.n._updateTime = times[i] || ''; ctx.notes[x.it.turnId] = x.n; }); return true; }
  catch (e) { c.failNoteRefused++; if (!refused(e) && !c.stopped) stopOn(e, c); return false; }   // never lose the other notes or the counts over it
}

/**
 * The nudges among ctx.work: one signal for each person, however many turns, claimed first (pfirst:p51). A device that no longer accepts is taken off. Whoever
 * no device could be reached for is noted (pfirst:p51:push) and worked out again as someone without a device, so their email or SMS goes in this
 * same run. Leaves only emails and SMS in ctx.work.
 */
async function nudge(ctx, c) {
  const nudges = ctx.work.filter(w => w.push), name = (k) => Remind.PUSH_KINDS[k], missed = {};
  ctx.work = ctx.work.filter(w => !w.push);
  if (!ctx.push) return;
  for (const p of byPerson(ctx, nudges)) {
    const claimed = await claim(ctx, c, p, 'mail', name);
    if (!claimed) { if (c.stopped) return; continue; }
    const got = await ctx.push.deliver(ctx.phones[p.pid], 'r');
    if (got.how === 'sent') c.nudged++;
    else {
      c.nudgeFailed++; ctx.phoneOn[p.pid] = false;
      if (await noteFail(ctx, c, p.pid, claimed, name, 'push')) missed[p.pid] = true;
    }
    if (got.dead.length && !c.stopped) { try { c.devicesOff += await PushSend.takeOff(ctx.phones[p.pid], got.dead); } catch (e) { stopOn(e, c); } }
    if (c.stopped) return;
  }
  if (!Object.keys(missed).length) return;
  const again = [].concat(...ctx.makers.map(make => make({ on: ctx.phoneOn, wait: ctx.push.wait }))).filter(w => missed[w.personId] && !w.push);
  ctx.work = ctx.work.filter(w => !missed[w.personId]).concat(again);
}
/** When the emails that wait after a nudge can go: 'when~start of the service' (milliseconds), for turns still unanswered. The next runs look at just
 *  those services then. was: what the last run noted; looked: this run has looked at everything that was due by now. */
function waitsNext(ctx, was, looked) {
  const { now, rc, notes, prefs } = ctx, out = {};
  was.forEach(w => { if (w.start > now && (w.at > now || !looked)) out[w.at + '~' + w.start] = 1; });
  const d = ctx.due || { turns: [] }, months = {}; (d.periods || []).forEach(m => { months[m.id] = m; });
  d.turns.forEach(t => {
    const pid = t.personId, svc = ctx.svcById[t.serviceId], note = notes[t.id], got = Remind.nudged(note, pid).got; if (!got.length || t.status === 'accepted' || !Remind.anyWay(prefs[pid], rc)) return;
    const away = (d.away[pid] || []).concat(Remind.awayRanges((prefs[pid] || {}).away));
    const last = Remind.plan(t, { svc, period: months[t.periodId], away, cfg: rc }, now).filter(x => x.at <= now && Remind.MAIL_KINDS.indexOf(x.kind) >= 0).pop();
    if (!last || !Remind.settled([last.kind], got) || Remind.settled([last.kind], Remind.sentBy(note, pid))) return;
    const went = Remind.msOf(note._updateTime), at = Remind.outOfQuiet((went - last.at > NUDGE_LATE ? went : last.at) + ctx.push.wait * 36e5, Remind.settings(rc));
    if (at > now && at < Remind.startOf(svc)) out[at + '~' + Remind.startOf(svc)] = 1;
  });
  return Object.keys(out).sort((a, b) => parseInt(a, 10) - parseInt(b, 10)).slice(0, WAITS_MAX);
}

async function remind(ctx, c) {
  const { cfg, st, svcById, turnById, posById, teamById, prefs } = ctx;
  const church = String(st.churchName || ''), fromName = process.env.MAIL_FROM_NAME || church || 'Church & Trellis', link = servingLink(SITE, Kit.firebaseConfig().projectId);
  const smses = [], failed = [];
  for (const p of byPerson(ctx, ctx.work)) {
    let copy;
    try { copy = await openCopy(p.pid, p.items.filter(it => it.kind !== 'ask').concat(p.items.filter(it => it.kind === 'ask')).map(it => it.turnId), c); }
    catch (e) { stopOn(e, c); break; }   // not a plain refusal: claim no more, but send what was claimed
    if (!copy) continue;
    let left = Infinity;   // the month's count is read only when an SMS may go
    if (!copy.email && copy.mobile && cfg.smsOn && (prefs[p.pid] || {}).sms === true) {
      try { left = Remind.smsLeft(cfg, await smsUsed(ctx)); } catch (e) { stopOn(e, c); break; }
    }
    const way = Remind.pickWay(copy, prefs[p.pid], cfg, left);
    if (!way) { if (!copy.email && copy.mobile && left <= 0) c.smsLimit++; else c.noWay++; continue; }
    if (!(await wayReady(ctx, way))) { if (way === 'mail') c.mailWaiting++; else c.smsWaiting++; continue; }   // not set up, or its sign-in failed: not claimed
    const to = way === 'mail' ? copy.email : intl(copy.mobile, ctx.smsCode);
    if (!to) { c.badNumber++; continue; }
    const claimed = await claim(ctx, c, p, way, k => k);
    if (!claimed) { if (c.stopped) break; continue; }
    const items = p.items.map(it => {
      const turn = turnById[it.turnId], pos = posById[turn.positionId] || {}, team = teamById[turn.teamId || pos.teamId] || {};
      return { kind: it.kind, svc: svcById[turn.serviceId], role: pos.name || team.name || '', team: team.name || '', lineup: turn.lineupId ? lineupName(team, turn.lineupId) : '',
        answered: it.kind !== 'ask' && turn.status === 'accepted' };   // an ask is about someone else's turn: this person hasn't answered
    });
    const msg = texts(items, copy, church, copy.lang, link), m = { p, to, msg, claimed, way };
    if (way === 'sms') { smses.push(m); if (claimed.lost) break; continue; }
    // Email: sent straight after its own claim, so a run that stops later never leaves it claimed and unsent
    try { await sendMail(m.to, m.msg.subject, m.msg.text, fromName); c.sentMail++; }
    catch (e) { failed.push(m); }
    if (claimed.lost) break;   // the claim landed though its answer was lost: sent, and the run still stops there
  }
  // SMS: those already claimed, together in one request
  if (smses.length) {
    let went = [];
    try { went = await sendSms(smses.map(m => ({ to: m.to, body: m.msg.sms }))); } catch (e) { went = smses.map(() => false); c.smsError = e.status || 1; }
    smses.forEach((m, i) => { if (went[i]) c.sentSms++; else failed.push(m); });
  }
  // A send that failed is noted on the turn (Church health counts these)
  for (const m of failed) { c.failed++; await noteFail(ctx, c, m.p.pid, m.claimed, k => k, m.way); }
}

/** For Church health: queue notes (pushQueue) more than a day old that nobody collected – the robot of robot/push-queue.js isn't running. Two counts, two reads: those
 *  that wait for a later time of their own (due) are taken off, so this never says too many. */
async function uncollected(now) {
  const old = await count('pushQueue', [fieldFilter('at', 'LESS_THAN', { timestampValue: new Date(now - 864e5).toISOString() })]);
  return old ? Math.max(0, old - await count('pushQueue', [fieldFilter('due', 'GREATER_THAN', toValue(now))])) : 0;
}
/** Notes of services more than 30 days ago (the rules let the robot delete only those). */
async function tidy(now, c) {
  const cut = new Date(now - KEEP_NOTES_DAYS * 864e5).toISOString().slice(0, 10);
  let notes; try { notes = await query('turnReminders', [fieldFilter('date', 'LESS_THAN', { stringValue: cut })]); } catch (e) { stopOn(e, c); return; }
  for (const n of notes) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(n.date || '') || n.date >= cut) continue;
    try { await commit([{ delete: docName('turnReminders/' + n.id) }]); c.tidied++; }
    catch (e) { if (!refused(e)) { stopOn(e, c); return; } }   // database trouble: the counts are still written, the rest waits
  }
}

async function main() {
  if (!process.env.ROBOT_EMAIL || !process.env.ROBOT_PASSWORD) { log('The robot has no Church & Trellis sign-in yet (ROBOT_EMAIL, ROBOT_PASSWORD) – nothing to do. See docs/ROSTER-REMINDERS.md.'); return; }
  const now = process.env.NOW ? +process.env.NOW : Date.now();
  const mailOk = !!(process.env.FAKE_MAIL || (process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD));
  const smsOk = !!(process.env.FAKE_SMS || (process.env.BULKSMS_TOKEN_ID && process.env.BULKSMS_TOKEN_SECRET));
  const c = { chainsMoved: 0, chainRefused: 0, chainSkipped: 0, notes: 0, noteSkipped: 0, noteRefused: 0, noteGetRefused: 0, people: 0, sentMail: 0, sentSms: 0, failed: 0,
    failNoteRefused: 0, maybeClaimed: 0, noCopy: 0, staleCopy: 0, noWay: 0, smsLimit: 0, badNumber: 0, mailWaiting: 0, smsWaiting: 0, claimRefused: 0, tidied: 0, smsError: 0,
    stopped: 0, stoppedQuota: false,
    nudged: 0, nudgeFailed: 0, devicesOff: 0 };
  await signIn();
  // 1. The church's settings, and what the robot noted itself. Without that note (the rule isn't published yet, it isn't there, any trouble) every run reads fully
  const st = (await getDoc('settings/church')) || {};
  const rc = (await getDoc('rosterConfig/main')) || {};
  const cfg = Remind.settings(rc), smsMonth = Remind.smsMonth(now), monthNo = +smsMonth.replace('-', '');
  const today = Remind.local(now).date;
  const ctx = { now, today, rc, cfg, st, smsMonth, smsUsed: null, mailOk, smsOk, check: {}, svcById: {}, turnById: {}, posById: {}, teamById: {}, prefs: {}, notes: {}, starts: null, work: [],
    smsCode: String(process.env.SMS_COUNTRY_CODE || '27').replace(/\D/g, '') || '27', push: null, pushWhy: '', phones: {}, phoneOn: {}, makers: [], due: null, dayAt: 0 };
  // Phone notifications: only while the church has them on, and with the secret that belongs to the church's key. Otherwise everything goes as if there were none
  const pushSet = Push.settings(st), pushWanted = pushSet.on && (st.modules || {}).messages !== false;
  if (pushWanted) {
    const k = PushSend.churchKey(process.env.PUSH_KEY, pushSet.key);
    if (k.ok) ctx.push = { wait: pushSet.wait, deliver: PushSend.sender(k, now) }; else ctx.pushWhy = k.why;
  }
  const was = await getDoc('robotStatus/reminders').catch(() => { ctx.noStatus = true; return null; }) || {};
  // A run started by hand (the trial run): check the Gmail sign-in and the BulkSMS token now, whatever else happens, when they are set up
  const byHand = Kit.byHand(), num = (x) => typeof x === 'number' ? x : 0;
  ctx.dayAt = num(was.dayAt);
  if (byHand) { await wayReady(ctx, 'mail'); await wayReady(ctx, 'sms'); }
  // 2. Chains whose time ran out (whether reminders are on or not)
  ctx.rosterTeam = Array.isArray(st.rosterTeam) ? st.rosterTeam : [];
  ctx.swaps = await query('serveSwaps', [fieldFilter('mode', 'EQUAL', { stringValue: 'next' }), fieldFilter('status', 'EQUAL', { stringValue: 'asked' })]);
  if ((st.modules || {}).messages !== false) await moveChains(ctx, c);
  // What the next run compares with: the settings, which ways are set up, and the month SMS are counted in (as a short code)
  const key = crypto.createHash('sha256').update(JSON.stringify([cfg, mailOk, smsOk, monthNo].concat(ctx.push ? [ctx.push.wait] : []))).digest('hex').slice(0, 16);
  let full = '', dayLook = false, waits = (Array.isArray(was.waits) ? was.waits : []).map(x => { const b = String(x).split('~').map(Number); return { at: b[0], start: b[1] }; }).filter(w => w.at > 0 && w.start > 0);
  const finish = async (why) => {
    // This month's count as this run read it, or as the robot last noted it (nobody else raises it); not known: left as it was
    const used = ctx.smsUsed !== null ? ctx.smsUsed : was.smsMonth === monthNo && typeof was.smsUsed === 'number' ? was.smsUsed : was.smsMonth ? 0 : null;
    const status = { lastRun: new Date(now).toISOString(), sentMail: c.sentMail, sentSms: c.sentSms, failed: c.failed, smsOn: cfg.smsOn, chainsMoved: c.chainsMoved, state: why };
    if (used !== null) Object.assign(status, { smsLeft: Remind.smsLeft(cfg, used), smsUsed: used, smsMonth: monthNo });
    // Church health shows these: a run that didn't look at everyone leaves them as the last full reading found them
    if (full || !cfg.remindOn) Object.assign(status, { noCopy: c.noCopy + c.staleCopy, mailWaiting: c.mailWaiting, smsWaiting: c.smsWaiting });
    if (!cfg.remindOn) status.fullAt = 0;   // switched on again: read fully at once
    // Done only when nothing was left for the next run to try again (a way that isn't set up yet is in the key instead)
    const waiting = c.stopped || c.claimRefused || (c.mailWaiting && mailOk) || (c.smsWaiting && smsOk);
    if (full) {
      const missing = c.noCopy + c.staleCopy, tries = /^(first|settings|month)$/.test(full) ? 2 : Math.max(0, (was.again || 0) - 1);
      Object.assign(status, { fullAt: waiting ? 0 : now, fullKey: key, seen: ctx.months.map(Remind.publishedId), again: missing ? tries : 0, starts: ctx.starts || [] });
    }
    if (pushWanted || was.push) {
      Object.assign(status, { push: !pushWanted ? 'off' : ctx.push ? 'on' : ctx.pushWhy, nudged: c.nudged, nudgeFailed: c.nudgeFailed, devicesOff: c.devicesOff });
      if (ctx.push && cfg.remindOn && !Remind.quiet(now, cfg)) Object.assign(status, { waits: waitsNext(ctx, waits, !waiting), dayAt: (full || dayLook) && !waiting ? now : ctx.dayAt });
      if (ctx.pushLeft !== undefined) status.pushLeft = ctx.pushLeft;
    }
    status.reads = Kit.reads();
    await commit([setFields('robotStatus/reminders', status)]).catch(e => log('Couldn’t record the run: ' + e.message));
    log('Roster reminders (' + why + '): ' + c.sentMail + ' by email, ' + c.sentSms + ' by SMS, ' + c.failed + ' failed; ' +
      (c.noCopy + c.staleCopy) + ' copies of an address missing or out of date (' + c.staleCopy + ' out of date)' + (used === null ? '' : '; ' + status.smsLeft + ' SMS left this month') + (cfg.smsOn ? '' : ' (SMS is off)') + '.');
    log('Chains: ' + c.chainsMoved + ' moved on, ' + c.notes + ' notes in Messages' + (c.chainRefused ? ', ' + c.chainRefused + ' already moved by someone else' : '') +
      (c.noteSkipped ? ', ' + c.noteSkipped + ' notes there already or with nobody to tell' : '') + (c.noteRefused ? ', ' + c.noteRefused + ' notes refused' : '') +
      (c.noteGetRefused ? ', ' + c.noteGetRefused + ' message ids taken by an older message' : '') + (c.chainSkipped ? ', ' + c.chainSkipped + ' for services already past' : '') + '.');
    if (ctx.push || c.nudged || c.nudgeFailed) log('Phone notifications: ' + c.nudged + (c.nudged === 1 ? ' person' : ' people') + ' nudged, ' + c.nudgeFailed + ' not reached (an email or SMS instead, where they have one), ' +
      c.devicesOff + (c.devicesOff === 1 ? ' device' : ' devices') + ' that no longer accept them taken off.' + (byHand && ctx.push ? ' The key PUSH_KEY: it works.' : ''));
    else if (pushWanted) log('Phone notifications are on in Church & Trellis, but nobody is nudged: ' + ({ missing: 'the secret PUSH_KEY isn’t there', unreadable: 'the secret PUSH_KEY isn’t a key (43 letters, copied whole)',
      other: 'the secret PUSH_KEY belongs to another key than the one in Settings', refused: 'the robot may not look at people’s devices yet (are the latest rules published?)' })[ctx.pushWhy] + '. Emails and SMS go as if there were none. See docs/PUSH-SETUP.md.');
    if (ctx.pushLeft) log('More than a day old and never collected: ' + ctx.pushLeft + ' notes that a message has gone. Is the workflow Phone notifications running?');
    // The sign-in checks, in plain words that name the secrets to look at (never what Gmail or BulkSMS said)
    if (ctx.check.mail === 'refused') log('Gmail refused the robot’s sign-in, so no email was sent. Check the secrets GMAIL_USER (the church’s Gmail address) and GMAIL_APP_PASSWORD (an app password, not the Gmail password itself).');
    else if (ctx.check.mail === 'down') log('Gmail didn’t answer the sign-in check, so no email was sent this run. It is tried again at the next run.');
    else if (ctx.check.mail === 'ok' && byHand) log('Gmail sign-in: it works.');
    if (ctx.check.sms === 'refused') log('BulkSMS refused the API token, so no SMS was sent. Check the secrets BULKSMS_TOKEN_ID and BULKSMS_TOKEN_SECRET (an API token, not the BulkSMS password).');
    else if (ctx.check.sms === 'down') log('BulkSMS didn’t answer the check of the API token, so no SMS was sent. It is tried again at the next run.');
    else if (ctx.check.sms === 'ok' && byHand) log('BulkSMS token: it works.');
    if (c.stopped) log('The run stopped early: ' + (c.stoppedQuota ? 'the database’s daily allowance is used up' : 'the database didn’t answer') + ' (HTTP ' + c.stopped + '). ' +
      'What it had already claimed was sent (or noted as failed); the rest goes at the next run.');
    const extra = [], mailWhy = ctx.check.mail === 'refused' ? 'waiting for the Gmail sign-in to work (GMAIL_USER, GMAIL_APP_PASSWORD)'
      : ctx.check.mail === 'down' ? 'waiting for Gmail to answer' : 'waiting for email to be set up (GMAIL_USER, GMAIL_APP_PASSWORD)';
    const smsWhy = ctx.check.sms === 'refused' || ctx.check.sms === 'down' ? 'waiting for the BulkSMS token to work (BULKSMS_TOKEN_ID, BULKSMS_TOKEN_SECRET)' : 'waiting for SMS to be set up (BULKSMS_TOKEN_ID, BULKSMS_TOKEN_SECRET)';
    if (c.mailWaiting) extra.push(c.mailWaiting + ' ' + mailWhy);
    if (c.smsWaiting) extra.push(c.smsWaiting + ' ' + smsWhy);
    if (!mailOk && !c.mailWaiting) extra.push('email isn’t set up (GMAIL_USER, GMAIL_APP_PASSWORD): skipped');
    if (!smsOk && !c.smsWaiting) extra.push('SMS isn’t set up (BULKSMS_TOKEN_ID, BULKSMS_TOKEN_SECRET): skipped');
    if (c.smsLimit) extra.push(c.smsLimit + ' not sent: this month’s SMS limit is reached');
    if (c.claimRefused) extra.push(c.claimRefused + ' already claimed (not sent twice)');
    if (c.noWay) extra.push(c.noWay + ' with no way to reach them');
    if (c.badNumber) extra.push(c.badNumber + ' with a mobile number that can’t be used');
    if (c.smsError) extra.push('BulkSMS refused the request (HTTP ' + c.smsError + ')');
    if (c.failNoteRefused) extra.push(c.failNoteRefused + ' failures that couldn’t be noted');
    if (c.maybeClaimed) extra.push(c.maybeClaimed + (c.maybeClaimed === 1 ? ' reminder' : ' reminders') + ' may have been claimed but not sent');
    if (c.tidied) extra.push(c.tidied + ' old notes deleted');
    if (ctx.noStatus) extra.push('the robot can’t read its own note of the last run yet (are the latest rules published?), so until it can, every daytime run reads fully');
    if (ctx.byMonth && !ctx.indexMissing) extra.push('the database refused the question for published turns by service, so they were read by month');
    if (ctx.indexMissing) extra.push('the index for published turns isn’t made yet, so every published turn was read (docs/ROSTER-REMINDERS.md, step 5)');
    if (extra.length) log('Also: ' + extra.join('; ') + '.');
    log('Database reads this run: about ' + Kit.reads() + '.');
    // A failing run tells the owner (GitHub emails them): nothing went although some failed, the run stopped early, or a sign-in failed.
    // Gmail not answering fails only a run started by hand (the trial hasn't proved the password); on the timetable it waits for the next run
    if ((c.failed && !c.sentMail && !c.sentSms) || c.stopped || ctx.check.mail === 'refused' || ctx.check.sms === 'refused' || (byHand && ctx.check.mail === 'down')
      || ((ctx.pushWhy === 'other' || ctx.pushWhy === 'unreadable') && (full || byHand))) process.exitCode = 1;   // a wrong key: at a full reading, a few times a day
  };
  // 3. Nothing more while reminders are off, or in quiet hours
  if (!cfg.remindOn) return finish('reminders are off');
  if (Remind.quiet(now, cfg)) return finish('quiet hours');
  // 4. What is due – read only when something can have become due since the last full reading, or for a service about to start
  const last = typeof was.fullAt === 'number' ? was.fullAt : 0, since = new Date((last > 0 && last < now ? last : now) - PUBLISHED_OVERLAP).toISOString().slice(0, 16).replace('T', ' ');
  ctx.months = await query('rosterPeriods', [fieldFilter('publishedAt', 'GREATER_THAN', { stringValue: since })]);
  full = Remind.fullDue({ cfg: rc, last, key, lastKey: was.fullKey, months: ctx.months, seen: was.seen, again: was.again, byHand }, now);
  const near = full ? '' : Remind.nearDay({ cfg: rc, starts: was.starts }, now);
  // With phone notifications, two small looks between the full readings, each at only the services it is about: the day before's time has come (a nudge
  // only), and a wait after a nudge is over (the email, for who still hasn't answered)
  const over = ctx.push && !full ? waits.filter(w => w.at <= now && w.start > now) : [], tomorrow = Remind.addDays(today, 1);
  dayLook = !!ctx.push && !full && cfg.dayBeforeOn && [Remind.addDays(today, -1), today].some(d => { const x = Remind.outOfQuiet(Remind.at(d, cfg.dayBeforeAt), cfg); return x > ctx.dayAt && x <= now; });
  if (full) ctx.work = await dueWork(ctx, Remind.lastDay(rc, now));
  else if (near || dayLook || over.length) {
    const upTo = [near, dayLook ? tomorrow : ''].concat(over.map(w => Remind.local(w.start).date)).sort().pop();
    ctx.work = await dueWork(ctx, upTo, s => (near && s.date <= near) || (dayLook && s.date <= tomorrow) || over.some(w => w.start === Remind.startOf(s)), !near && !dayLook);
  }
  ctx.work = ctx.work.concat(await askedWork(ctx));
  c.people = new Set(ctx.work.map(w => w.personId)).size;
  // 5. Nudges; who can't be reached joins the emails and SMS
  await nudge(ctx, c);
  // 6–8. Open each person's copy, claim, send
  if (!c.stopped) {
    const turnsNow = ctx.work.map(w => ctx.turnById[w.turnId]).filter(Boolean);   // the names of positions and teams, only for what goes in words
    await load(ctx.posById, 'positions', turnsNow.map(t => t.positionId));
    await load(ctx.teamById, 'teams', turnsNow.map(t => t.teamId || (ctx.posById[t.positionId] || {}).teamId));
    await remind(ctx, c);
  }
  // 9. Old notes (not after database trouble: they wait for the next run), then the counts
  if (full && !c.stopped) await tidy(now, c);
  if (full && !c.stopped && pushWanted) ctx.pushLeft = await uncollected(now).catch(() => undefined);
  return finish(c.stopped ? 'stopped early' : full ? 'reminders are on' : near ? 'reminders are on, a service is near' : 'reminders are on, nothing new due');
}

if (require.main === module) main().catch(e => { console.log('Robot error: ' + safe(e)); process.exit(1); });
module.exports = { texts, plain, intl, clock, shortDay, words, safe, mailCheck, lineupName, servingLink };
