/*
 * Church & Trellis – the roster reminder robot (catch-up plan step 6; docs/ROSTERING-PLAN.md "Reminders"; set up: docs/ROSTER-REMINDERS.md).
 * Runs every hour in GitHub Actions (.github/workflows/roster-reminders.yml). Each run, in order:
 *   1. signs in with the robot's own account and reads the church's settings, rosterConfig/main and this month's SMS count;
 *   2. moves on every "Ask the next free person" chain whose time to answer ran out (RosterCore.chainNext), and puts the robot's note in
 *      Messages – "can you take their place?" to the person now asked, or "a place is needed" to the team's leaders and the roster team.
 *      This happens whether reminders are on or not;
 *   3. stops there while reminders are off, or in quiet hours;
 *   4. reads the published turns from this month on and everything js/remind.js needs, and works out what is due (Remind.robotWork) and
 *      who a chain is asking now (Remind.askWork) – one email or SMS per person per run, however many turns it covers (two scheduled
 *      positions the same day: one email listing both). Every reminder counts back from the service's own day (nudge 7, first 4, final 2
 *      days before; js/remind.js); the day-before message is in Messages only, never sent here;
 *   5. for each person: writes which turn it is about on their copy of an address (remindTo/{person}), opens the copy, and picks the way
 *      (Remind.pickWay: email; SMS only for someone with no email address who agreed, while the church has SMS on and is under its limit);
 *   6. claims before sending: notes the reminder on each turn (turnReminders/{turn}, v one more than before), and with SMS raises this
 *      month's count in the same write – one write per person, so the rules can count every SMS. A refusal means another run claimed it
 *      or the limit is reached: nothing is sent. Before the first claim by email it checks the Gmail sign-in (nodemailer verify), and
 *      before the first claim by SMS the BulkSMS token (GET /profile, which sends nothing); a check that fails claims nothing that way;
 *   7. sends each email straight after its own claim (Gmail with an app password), and the SMS together in one BulkSMS request at the
 *      end (with an API token), and notes a failure on the turn. Any other database trouble while opening a copy or claiming (the day's
 *      allowance used up, a server error, a dropped connection) stops the claiming: what was claimed is still sent, the counts are
 *      written, and the run ends as failed so GitHub tells the owner; the rest goes at the next run;
 *   8. deletes the notes of services more than 30 days ago, and writes counts only to robotStatus/reminders.
 * A run started by hand (workflow_dispatch: the trial run of docs/ROSTER-REMINDERS.md step 6) checks the Gmail sign-in and the BulkSMS
 * token whenever their secrets are there, even while reminders are off or in quiet hours, and says in the log whether each works.
 * The database rules ("Roster reminders" in firestore.rules) allow exactly this and no more: the robot never reads People, blockouts or
 * anyone's reasons, and opens one address at a time.
 *
 * The repository is public, so the log shows counts only: never names, numbers, addresses, dates or turn ids. Names sit inside turns and
 * chains (coverNames, fromName, toName): they are never logged.
 *
 * Env: ROBOT_EMAIL, ROBOT_PASSWORD (its Church & Trellis sign-in); GMAIL_USER, GMAIL_APP_PASSWORD (the church's Gmail and an app password);
 *      BULKSMS_TOKEN_ID, BULKSMS_TOKEN_SECRET (a BulkSMS API token – never the account password); optional SMS_SENDER (the church's sender
 *      name on BulkSMS), MAIL_FROM_NAME (default: the church's name), SITE_URL. Without the Gmail secrets nothing goes by email, without the
 *      BulkSMS ones nothing goes by SMS: the log counts what waited, and nothing breaks.
 *      For tests: AUTH_URL, FS_URL, SMS_URL (stand-in servers), FIREBASE_CONFIG_FILE, FAKE_MAIL=<file>, FAKE_SMS=<file> (write what would be
 *      sent to that file instead of sending; with FAKE_MAIL, FAKE_MAIL_SIGNIN=fail stands for a Gmail sign-in that fails), NOW
 *      (milliseconds). GITHUB_EVENT_NAME (set by GitHub): workflow_dispatch is a run started by hand.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { fromValue, toValue } = require('./robot.js');
const Remind = require('../js/remind.js');
const RosterCore = require('../js/roster.js');
const log = (...a) => console.log(...a);

const SITE = process.env.SITE_URL || 'https://app.churchandtrellis.com/';
const AUTH_URL = process.env.AUTH_URL || 'https://identitytoolkit.googleapis.com/v1';
const FS_URL = process.env.FS_URL || 'https://firestore.googleapis.com/v1';
const SMS_URL = process.env.SMS_URL || 'https://api.bulksms.com/v1';
const KEEP_NOTES_DAYS = 30, SMS_MAX = 160;
let TOKEN = '', CFG = null, READS = 0;

/* ---------- Firestore over REST (as robot/event-mail.js) ---------- */
function firebaseConfig() {
  const cfg = fs.readFileSync(process.env.FIREBASE_CONFIG_FILE || path.join(__dirname, '..', 'js', 'firebase-config.js'), 'utf8');
  const get = (k) => { const m = cfg.match(new RegExp(k + ":\\s*'([^']*)'")); return m ? m[1] : ''; };
  return { apiKey: get('apiKey'), projectId: get('projectId') };
}
/** A request. Errors carry the HTTP status and Google's short status word only – never the message, which can name a record. */
async function call(url, opts) {
  const res = await fetch(url, Object.assign({}, opts, { headers: Object.assign({ 'Content-Type': 'application/json', Referer: SITE }, TOKEN ? { Authorization: 'Bearer ' + TOKEN } : {}) }));
  const text = await res.text(); let j = {}; try { j = text ? JSON.parse(text) : {}; } catch (e) {}
  if (!res.ok) {
    const e0 = Array.isArray(j) ? (j[0] || {}).error || {} : j.error || {};
    const err = new Error('HTTP ' + res.status + (e0.status ? ' ' + String(e0.status).replace(/[^A-Z_]/g, '') : ''));
    err.status = res.status; err.code = String(e0.status || ''); err.index = /index/i.test(String(e0.message || ''));
    throw err;
  }
  return j;
}
async function signIn() {
  CFG = firebaseConfig();
  if (!CFG.apiKey || !CFG.projectId) throw new Error('js/firebase-config.js has no Firebase settings yet.');
  const j = await call(AUTH_URL + '/accounts:signInWithPassword?key=' + CFG.apiKey, { method: 'POST', body: JSON.stringify({ email: process.env.ROBOT_EMAIL, password: process.env.ROBOT_PASSWORD, returnSecureToken: true }) })
    .catch(e => { throw new Error('The robot couldn’t sign in to Church & Trellis (check ROBOT_EMAIL and ROBOT_PASSWORD). ' + e.message); });
  TOKEN = j.idToken;
}
const dbName = () => 'projects/' + CFG.projectId + '/databases/(default)/documents';
const docsBase = () => FS_URL + '/' + dbName();
const fromDoc = (d) => { const o = {}; Object.entries(d.fields || {}).forEach(([k, v]) => { o[k] = fromValue(v); }); o.id = d.name.split('/').pop(); o._updateTime = d.updateTime; return o; };
const fieldsOf = (o) => { const f = {}; Object.entries(o).forEach(([k, v]) => { if (k !== 'id' && k !== '_updateTime') f[k] = toValue(v); }); return f; };
/** One record, or null when there is none. A refusal throws (status 403). */
async function getDoc(p) { READS++; try { return fromDoc(await call(docsBase() + '/' + p)); } catch (e) { if (e.status === 404) return null; throw e; } }
/** Every document in a collection (a page at a time). */
async function all(coll) {
  const out = []; let token = '';
  do {
    const j = await call(docsBase() + '/' + coll + '?pageSize=300' + (token ? '&pageToken=' + encodeURIComponent(token) : ''));
    (j.documents || []).forEach(d => out.push(fromDoc(d)));
    READS += Math.max(1, (j.documents || []).length);
    token = j.nextPageToken || '';
  } while (token);
  return out;
}
const fieldFilter = (field, op, value) => ({ fieldFilter: { field: { fieldPath: field }, op, value } });
/** A query: the documents of coll matching every filter (Firestore charges one read per document, and one for none). */
async function query(coll, filters) {
  const where = filters.length === 1 ? filters[0] : { compositeFilter: { op: 'AND', filters } };
  const j = await call(docsBase() + ':runQuery', { method: 'POST', body: JSON.stringify({ structuredQuery: { from: [{ collectionId: coll }], where } }) });
  const out = (Array.isArray(j) ? j : []).filter(r => r.document).map(r => fromDoc(r.document));
  READS += Math.max(1, out.length);
  return out;
}
/** Several writes as one (all or nothing): returns the new update times. */
async function commit(writes) {
  const j = await call(docsBase() + ':commit', { method: 'POST', body: JSON.stringify({ writes }) });
  return (j.writeResults || []).map(r => r.updateTime || '');
}
const docName = (p) => dbName() + '/' + p;
/** Set these fields (and only these) on a record; when = its update time as read ('' = it must not exist yet; undefined = no check). */
function setFields(p, fields, when) {
  const w = { update: { name: docName(p), fields: fieldsOf(fields) }, updateMask: { fieldPaths: Object.keys(fieldsOf(fields)) } };
  if (when === '') w.currentDocument = { exists: false }; else if (when) w.currentDocument = { updateTime: when };
  return w;
}
const refused = (e) => e.status === 403 || e.status === 409 || e.code === 'FAILED_PRECONDITION' || e.code === 'ALREADY_EXISTS' || e.code === 'NOT_FOUND' || e.status === 404;

/* ---------- the words, in each person's language (the app's own translations, js/i18n/rosters.js) ---------- */
let I18n = null;
function language(lang) {
  if (!I18n) I18n = require('../js/i18n.js');
  const code = /^st/.test(lang || '') ? 'st' : String(lang || 'en').replace(/[^a-z-]/gi, '').toLowerCase() || 'en';
  if (code !== 'en' && !I18n.word(code, 'Events')) { try { require('../js/lang/' + code + '.js'); } catch (e) {} }   // Sesotho and the other languages
  return code;
}
function words(lang) {
  const code = language(lang);
  return (s, v) => String(I18n.word(code, s) || s).replace(/\{(\w+)\}/g, (m, k) => v && v[k] !== undefined ? v[k] : m);
}
/** "Sun 14 Dec" in the person's language (the app's own short day and month names). */
function shortDay(iso, lang) {
  const code = language(lang), was = I18n.get(); I18n.set(code);
  const d = new Date(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)));
  const s = I18n.dow()[d.getUTCDay()] + ' ' + d.getUTCDate() + ' ' + I18n.mon()[d.getUTCMonth()];
  I18n.set(was); return s;
}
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

/**
 * What one person is told, from the turns in this run (items: [{ kind, svc, role, team }], in date order): { subject, text, sms }.
 * Never a reason, never anyone else: the church's name, the role, the day and time, and "open Church & Trellis to answer or change".
 */
function texts(items, copy, church, lang) {
  const T = words(lang), first = items[0];
  const line = (it) => {
    const when = shortDay(it.svc.date, lang) + (it.svc.time ? ', ' + clock(it.svc.time, lang) : '');
    const v = { role: it.role || T('Serving'), when };
    return it.kind === 'ask' ? T('Can you take a place serving on {role}, {when}?', v)
      : it.kind === 'first' ? T('You are serving on {role}, {when}.', v) : T('You haven’t answered yet: you are on the roster for {role}, {when}.', v);
  };
  const open = T('Please open Church & Trellis to answer or change.');
  const more = items.length > 1 ? ' ' + T('And {n} more.', { n: items.length - 1 }) : '';
  // SMS: shorten the role, then the church's name, until it fits one message
  let role = plain(first.role || T('Serving')), name = plain(church), sms = '';
  for (let i = 0; i < 80; i++) {
    sms = plain((name ? name + ': ' : '') + line(Object.assign({}, first, { role })) + more + ' ' + open);
    if (sms.length <= SMS_MAX) break;
    if (role.length > 12) role = role.slice(0, role.length - 2).trim(); else if (name.length > 12) name = name.slice(0, name.length - 2).trim(); else { sms = sms.slice(0, SMS_MAX); break; }
  }
  const subject = T('Reminder: {title}', { title: T('Serving') }) + (church ? ' – ' + church : '');
  const text = (copy.name ? T('Dear {name},', { name: copy.name }) + '\n\n' : '') + items.map(line).join('\n') + '\n\n' + open + '\n' + SITE +
    '\n\n' + (church || '') + '\n\n' + T('You are getting this email because you serve at church. You can choose how you are reminded on your Me page in Church & Trellis.');
  return { subject, text, sms };
}

/* ---------- sending ---------- */
let transport = null;
async function sendMail(to, subject, text, fromName) {
  if (process.env.FAKE_MAIL) { fs.appendFileSync(process.env.FAKE_MAIL, JSON.stringify({ to, subject, text, fromName }) + '\n'); return; }
  if (!transport) {
    const nodemailer = require('nodemailer');
    transport = nodemailer.createTransport({ service: 'gmail', auth: { user: process.env.GMAIL_USER, pass: process.env.GMAIL_APP_PASSWORD } });
  }
  await transport.sendMail({ from: { name: fromName, address: process.env.GMAIL_USER }, to, subject, text });
}
/** What a failed verify() means. Nodemailer's error reference (nodemailer.com/errors) marks "the server rejected the provided
 *  credentials or authentication method" with err.code 'EAUTH'; every other code (ECONNECTION, ETIMEDOUT, EDNS, ESOCKET, ETLS…) is
 *  the connection: Gmail didn't answer. */
function mailCheck(e) { return e && e.code === 'EAUTH' ? 'refused' : 'down'; }
/** Does Gmail accept the robot's sign-in (GMAIL_USER, GMAIL_APP_PASSWORD)? Sends nothing. 'ok', 'refused' (Gmail said the sign-in is
 *  wrong) or 'down' (anything else: a time-out, a network fault) – never the error's words. */
async function mailSignIn() {
  if (process.env.FAKE_MAIL) return process.env.FAKE_MAIL_SIGNIN === 'fail' ? 'refused' : process.env.FAKE_MAIL_SIGNIN === 'down' ? 'down' : 'ok';
  try {
    if (!transport) {
      const nodemailer = require('nodemailer');
      transport = nodemailer.createTransport({ service: 'gmail', auth: { user: process.env.GMAIL_USER, pass: process.env.GMAIL_APP_PASSWORD } });
    }
    await transport.verify(); return 'ok';
  } catch (e) { return mailCheck(e); }
}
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

/* ---------- step 2: chains whose time ran out ---------- */
async function moveChains(ctx, c) {
  const { now, swaps, svcById, teams, rosterTeam } = ctx;
  const stamp = new Date(now).toISOString().slice(0, 16);   // the app's own form, with a T (the rules allow only digits and - : . T Z +)
  for (const sw of swaps) {
    if (!RosterCore.chainDue(sw, now)) continue;
    const svc = svcById[sw.serviceId];
    if (!svc) { c.chainSkipped++; continue; }   // its service has passed (only services from today on are read)
    const ch = RosterCore.chainNext(sw, now, RosterCore.serviceMs(svc));
    if (!ch) continue;
    const change = Object.assign({}, ch, { updatedAt: new Date(now).toISOString().replace('T', ' ').slice(0, 16) });
    try { await commit([setFields('serveSwaps/' + sw.id, change, sw._updateTime)]); }
    catch (e) { if (!refused(e)) throw e; c.chainRefused++; continue; }   // someone moved it first
    c.chainsMoved++;
    Object.assign(sw, change);
    const needed = ch.status === 'needed';
    const id = needed ? 'needed_' + sw.id : 'chain_' + sw.id + '_' + sw.asked.length;
    const to = needed ? RosterCore.hearsDecline({ teamId: sw.teamId || (sw.turn || {}).teamId || '' }, teams, rosterTeam) : [sw.toId];
    if (!to.length) { c.noteSkipped++; continue; }
    try { if (await getDoc('messages/' + id)) { c.noteSkipped++; continue; } }
    catch (e) { if (e.status !== 403) throw e; c.noteGetRefused++; }   // a message saved before 0.145.3 under this id: count it and carry on
    const m = { kind: 'roster', roster: needed ? 'needed' : 'cover', turns: [sw.id], fromId: 'robot', fromName: '', to, title: '', audience: '', body: '',
      deliveredBy: [], readBy: [], createdAt: stamp };
    try { await commit([setFields('messages/' + id, m, '')]); c.notes++; }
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

async function remind(ctx, c) {
  const { cfg, st, svcById, turnById, posById, teamById, prefs, notes, smsMonth } = ctx;
  const church = String(st.churchName || ''), fromName = process.env.MAIL_FROM_NAME || church || 'Church & Trellis';
  // Who gets what: one entry per person, one item per turn (the latest reminder due, or "can you take their place?")
  const people = {};
  ctx.work.forEach(w => {
    const p = people[w.personId] = people[w.personId] || { pid: w.personId, items: [] };
    if (p.items.some(x => x.turnId === w.turnId)) return;
    p.items.push(w);
  });
  const smses = [], failed = [];
  for (const p of Object.values(people)) {
    p.items = p.items.filter(it => turnById[it.turnId] && svcById[turnById[it.turnId].serviceId]);
    if (!p.items.length) continue;
    p.items.sort((a, b) => (svcById[turnById[a.turnId].serviceId].date + (svcById[turnById[a.turnId].serviceId].time || '')).localeCompare(svcById[turnById[b.turnId].serviceId].date + (svcById[turnById[b.turnId].serviceId].time || '')));
    let copy;
    try { copy = await openCopy(p.pid, p.items.filter(it => it.kind !== 'ask').concat(p.items.filter(it => it.kind === 'ask')).map(it => it.turnId), c); }
    catch (e) { stopOn(e, c); break; }   // not a plain refusal: claim no more, but send what was claimed
    if (!copy) continue;
    const left = Remind.smsLeft(cfg, ctx.smsUsed);
    const way = Remind.pickWay(copy, prefs[p.pid], cfg, left);
    if (!way) { if (!copy.email && copy.mobile && left <= 0) c.smsLimit++; else c.noWay++; continue; }
    if (!(await wayReady(ctx, way))) { if (way === 'mail') c.mailWaiting++; else c.smsWaiting++; continue; }   // not set up, or its sign-in failed: not claimed
    const to = way === 'mail' ? copy.email : intl(copy.mobile, ctx.smsCode);
    if (!to) { c.badNumber++; continue; }
    // Claim before sending: every turn's note in one write, and with SMS the month's count up by one (one SMS, one person, one write)
    const writes = [], claimed = [];
    p.items.forEach(it => {
      const turn = turnById[it.turnId], svc = svcById[turn.serviceId], was = notes[it.turnId];
      const n = noteWith(was, turn, svc, way, [Remind.noteItem(it.kind, p.pid)]);
      writes.push(setFields('turnReminders/' + it.turnId, n, was ? was._updateTime || undefined : ''));
      claimed.push({ it, n });
    });
    if (way === 'sms') writes.push(setFields('smsUse/' + smsMonth, { sent: ctx.smsUsed + 1 }));
    let times, lost = false;
    try { times = await commit(writes); }
    catch (e) {
      if (refused(e)) { c.claimRefused++; continue; }   // refused: another run claimed it, or the limit was reached
      stopOn(e, c);   // not a plain refusal: claim no more. But the write may have been made and only its answer lost – read it back once
      const first = claimed[0], item = Remind.noteItem(first.it.kind, p.pid);
      let back;
      try { back = await getDoc('turnReminders/' + first.it.turnId); }
      catch (e2) { c.maybeClaimed++; break; }   // nobody can know: counted, not sent
      // Runs never overlap (the workflow's concurrency group), so this run's v with this item is this run's claim
      if (!back || back.v !== first.n.v || (back[way] || []).indexOf(item) < 0) break;   // it didn't land: nothing claimed, the next run sends it
      times = [back._updateTime || ''];
      lost = true;
    }
    claimed.forEach((x, i) => { x.n._updateTime = times[i] || ''; notes[x.it.turnId] = x.n; });
    if (way === 'sms') ctx.smsUsed++;
    const items = p.items.map(it => {
      const turn = turnById[it.turnId], pos = posById[turn.positionId] || {}, team = teamById[turn.teamId || pos.teamId] || {};
      return { kind: it.kind, svc: svcById[turn.serviceId], role: pos.name || team.name || '', team: team.name || '' };
    });
    const msg = texts(items, copy, church, copy.lang), m = { p, to, msg, claimed, way };
    if (way === 'sms') { smses.push(m); if (lost) break; continue; }
    // Email: sent straight after its own claim, so a run that stops later never leaves it claimed and unsent
    try { await sendMail(m.to, m.msg.subject, m.msg.text, fromName); c.sentMail++; }
    catch (e) { failed.push(m); }
    if (lost) break;   // the claim landed though its answer was lost: sent, and the run still stops there
  }
  // SMS: those already claimed, together in one request
  if (smses.length) {
    let went = [];
    try { went = await sendSms(smses.map(m => ({ to: m.to, body: m.msg.sms }))); } catch (e) { went = smses.map(() => false); c.smsError = e.status || 1; }
    smses.forEach((m, i) => { if (went[i]) c.sentSms++; else failed.push(m); });
  }
  // A send that failed is noted on the turn (Church health counts these): <kind>:<person>:<mail|sms>
  for (const m of failed) {
    c.failed++;
    const writes = m.claimed.map(x => {
      const turn = turnById[x.it.turnId], svc = svcById[turn.serviceId], n = noteWith(notes[x.it.turnId], turn, svc, 'fail', [Remind.noteItem(x.it.kind, m.p.pid) + ':' + m.way]);
      return setFields('turnReminders/' + x.it.turnId, n, notes[x.it.turnId]._updateTime || undefined);
    });
    try { await commit(writes); } catch (e) { c.failNoteRefused++; if (!refused(e) && !c.stopped) stopOn(e, c); }   // never lose the other notes or the counts over it
  }
}

/** Notes of services more than 30 days ago (the rules let the robot delete only those). */
async function tidy(notes, now, c) {
  const cut = new Date(now - KEEP_NOTES_DAYS * 864e5).toISOString().slice(0, 10);
  for (const n of Object.values(notes)) {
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
    stopped: 0, stoppedQuota: false };
  await signIn();
  // 1. The church's settings and this month's SMS count
  const st = (await getDoc('settings/church')) || {};
  const rc = (await getDoc('rosterConfig/main')) || {};
  const cfg = Remind.settings(rc), smsMonth = Remind.smsMonth(now);
  const use = await getDoc('smsUse/' + smsMonth).catch(e => { if (e.status === 403) return null; throw e; });
  const today = Remind.local(now).date, thisMonth = today.slice(0, 7);
  const ctx = { now, cfg, st, smsMonth, smsUsed: use && typeof use.sent === 'number' ? use.sent : 0, mailOk, smsOk, check: {},
    smsCode: String(process.env.SMS_COUNTRY_CODE || '27').replace(/\D/g, '') || '27' };
  // A run started by hand (the trial run): check the Gmail sign-in and the BulkSMS token now, whatever else happens, when they are set up
  const byHand = process.env.GITHUB_EVENT_NAME === 'workflow_dispatch';
  if (byHand) { await wayReady(ctx, 'mail'); await wayReady(ctx, 'sms'); }
  // 2. Chains whose time ran out (whether reminders are on or not)
  const services = await query('services', [fieldFilter('date', 'GREATER_THAN_OR_EQUAL', { stringValue: today })]);
  ctx.svcById = {}; services.forEach(s => { ctx.svcById[s.id] = s; });
  const teams = await all('teams'); ctx.teams = teams; ctx.teamById = {}; teams.forEach(t => { ctx.teamById[t.id] = t; });
  ctx.rosterTeam = Array.isArray(st.rosterTeam) ? st.rosterTeam : [];
  ctx.swaps = await query('serveSwaps', [fieldFilter('mode', 'EQUAL', { stringValue: 'next' }), fieldFilter('status', 'EQUAL', { stringValue: 'asked' })]);
  if ((st.modules || {}).messages !== false) await moveChains(ctx, c);
  const finish = async (why) => {
    const status = { lastRun: new Date(now).toISOString(), sentMail: c.sentMail, sentSms: c.sentSms, failed: c.failed, noCopy: c.noCopy + c.staleCopy,
      smsLeft: Remind.smsLeft(cfg, ctx.smsUsed), smsOn: cfg.smsOn, chainsMoved: c.chainsMoved, mailWaiting: c.mailWaiting, smsWaiting: c.smsWaiting, reads: READS, state: why };
    await commit([setFields('robotStatus/reminders', status)]).catch(e => log('Couldn’t record the run: ' + e.message));
    log('Roster reminders (' + why + '): ' + c.sentMail + ' by email, ' + c.sentSms + ' by SMS, ' + c.failed + ' failed; ' +
      (c.noCopy + c.staleCopy) + ' copies of an address missing or out of date (' + c.staleCopy + ' out of date); ' + status.smsLeft + ' SMS left this month' + (cfg.smsOn ? '' : ' (SMS is off)') + '.');
    log('Chains: ' + c.chainsMoved + ' moved on, ' + c.notes + ' notes in Messages' + (c.chainRefused ? ', ' + c.chainRefused + ' already moved by someone else' : '') +
      (c.noteSkipped ? ', ' + c.noteSkipped + ' notes there already or with nobody to tell' : '') + (c.noteRefused ? ', ' + c.noteRefused + ' notes refused' : '') +
      (c.noteGetRefused ? ', ' + c.noteGetRefused + ' message ids taken by an older message' : '') + (c.chainSkipped ? ', ' + c.chainSkipped + ' for services already past' : '') + '.');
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
    if (ctx.indexMissing) extra.push('the index for published turns isn’t made yet, so every published turn was read (docs/ROSTER-REMINDERS.md, step 5)');
    if (extra.length) log('Also: ' + extra.join('; ') + '.');
    log('Database reads this run: about ' + READS + '.');
    // A failing run tells the owner (GitHub emails them): nothing went although some failed, the run stopped early, or a sign-in failed.
    // Gmail not answering fails only a run started by hand (the trial hasn't proved the password); on the timetable it waits for the next run
    if ((c.failed && !c.sentMail && !c.sentSms) || c.stopped || ctx.check.mail === 'refused' || ctx.check.sms === 'refused' || (byHand && ctx.check.mail === 'down')) process.exitCode = 1;
  };
  // 3. Nothing more while reminders are off, or in quiet hours
  if (!cfg.remindOn) return finish('reminders are off');
  if (Remind.quiet(now, cfg)) return finish('quiet hours');
  // 4. What is due: published turns from this month on, and what js/remind.js needs to decide
  let turns;
  try { turns = await query('assignments', [fieldFilter('state', 'EQUAL', { stringValue: 'published' }), fieldFilter('periodId', 'GREATER_THAN_OR_EQUAL', { stringValue: thisMonth })]); }
  catch (e) {
    if (!(e.status === 400 && (e.index || e.code === 'FAILED_PRECONDITION'))) throw e;
    ctx.indexMissing = true;   // until the owner makes the index: every published turn, the ones from this month on kept
    turns = (await query('assignments', [fieldFilter('state', 'EQUAL', { stringValue: 'published' })])).filter(t => !t.periodId || t.periodId >= thisMonth);
  }
  turns = turns.filter(t => ctx.svcById[t.serviceId]);
  ctx.turnById = {}; turns.forEach(t => { ctx.turnById[t.id] = t; });
  const positions = await all('positions'); ctx.posById = {}; positions.forEach(p => { ctx.posById[p.id] = p; });
  const periods = await query('rosterPeriods', [fieldFilter('__name__', 'GREATER_THAN_OR_EQUAL', { referenceValue: docName('rosterPeriods/' + thisMonth) })]);
  const away = await query('away', [fieldFilter('to', 'GREATER_THAN_OR_EQUAL', { stringValue: today })]);
  const prefsList = await all('remindPrefs'), noteList = await all('turnReminders');
  ctx.prefs = {}; prefsList.forEach(p => { ctx.prefs[p.id] = p; });
  ctx.notes = {}; noteList.forEach(n => { ctx.notes[n.id] = n; });
  const awayBy = {}; away.forEach(a => { if (a.personId) (awayBy[a.personId] = awayBy[a.personId] || []).push({ from: a.from, to: a.to || a.from }); });
  // A turn a chain is asking someone to take: read it if it isn't among the published turns already (a get is allowed for a published turn)
  for (const sw of ctx.swaps) {
    if (sw.status !== 'asked' || ctx.turnById[sw.id] || !ctx.svcById[sw.serviceId]) continue;
    const t = await getDoc('assignments/' + sw.id).catch(e => { if (e.status === 403) return null; throw e; });
    if (t && ctx.svcById[t.serviceId]) ctx.turnById[t.id] = t;
  }
  const data = { turns, services, periods, prefs: ctx.prefs, away: awayBy, notes: ctx.notes, cfg: rc, swaps: ctx.swaps };
  ctx.work = Remind.robotWork(data, now).concat(Remind.askWork(data, now));
  c.people = new Set(ctx.work.map(w => w.personId)).size;
  // 5–7. Open each person's copy, claim, send
  await remind(ctx, c);
  // 8. Old notes (not after database trouble: they wait for the next run), then the counts
  if (!c.stopped) await tidy(ctx.notes, now, c);
  return finish(c.stopped ? 'stopped early' : 'reminders are on');
}

/** Nothing from an error that could name a person, a number or an address. */
const safe = (e) => String((e && e.message) || e).replace(/[\w.+-]+@[\w.-]+/g, '<email>').replace(/\+?\d[\d\s-]{6,}\d/g, '<number>').slice(0, 200);
if (require.main === module) main().catch(e => { console.log('Robot error: ' + safe(e)); process.exit(1); });
module.exports = { texts, plain, intl, clock, shortDay, words, safe, mailCheck };
