/*
 * Church & Trellis – the OFFICE robot (task 063, first part: the owner's dashboard counts).
 *
 * The office is a small Firebase project of Church & Trellis's own (docs/OFFICE-SETUP.md, office/firestore.rules). Each church's
 * app sends its own counts to reports/{projectId} – whole-church numbers only. Each run this robot turns them into what the
 * owner's dashboard (office.html, docs/CREATOR-DASHBOARD.md) reads. ONLY CONFIRMED CHURCHES are read or counted, here and in the
 * prayer circle: the owner confirms each church on his own page (churches/{projectId}.verified, true and nothing else):
 *   counts/{projectId}   one row per church, ONLY the fields in docs/CREATOR-DASHBOARD.md
 *   monthly/{yyyy-mm}    this month's totals (each run overwrites this month; earlier months stay as they were)
 *   modules/{moduleId}   how many live churches switched each part of the app on, and used it in the last 7 days
 * It never writes names, email addresses or dates about a person, and never touches a church's own project.
 * The prayer circle (circlePlan; docs/architecture/handover/prayer-cards-office-design.md): from the cards the owner approved it
 * writes each church's turns/{key} (this week's and next week's card) and rounds/{projectId} (what each church has been shown).
 * It does nothing while approved/ is empty. A card leaves only through office/circle-rules.js clean (never a project id).
 * Answers to prayer (thanks/; prayer-cards-thanks-design.md): on the first run of a week it gives each answer the owner checked to the churches
 * that prayed for that request, inside their turns record; every day it takes down what must go, and it deletes old answers. Who is given
 * what is decided in office/circle-rules.js thanks. rounds/ keeps, for each week, which card each church was shown (ids and dates only).
 * The small id an answer carries at a church is made with a secret only this robot has, worked out from the private key in OFFICE_KEY. So a new
 * service-account key changes those ids: the answers leave the churches' records at the next run, and the next Monday's full run puts them back
 * from rounds.got (each still for what is left of its four Mondays).
 * One record that cannot be read or written never stops the rest: it is counted, the run carries on and ends red (exit code 1).
 * Still to come (needs tasks 011 and 061): checking registrations against the church's public card, and trial and grant licences.
 *
 * Runs in GitHub Actions (.github/workflows/office-robot.yml). It signs in with the office's service-account key (GitHub
 * secret OFFICE_KEY), which does not go through the rules. The repository is public, so the log says only HOW MUCH WORK WAS DONE
 * (churches, records read and written, failures): never a church's own figure, name, project id, address or date. An error is
 * its HTTP number and Google's status word, never Google's message.
 *
 * Env: OFFICE_KEY (the service-account key, JSON). For tests: TOKEN_URL, FS_URL (stand-in servers), TODAY (yyyy-mm-dd).
 */
const crypto = require('crypto');
const { fromValue, toValue } = require('./robot.js');
const Office = require('../office/office-rules.js');
const Circle = require('../office/circle-rules.js');

const log = (...a) => console.log(...a);
// For the public log: no email address, no project, and never the path of a record (a church's project id, or the key of its
// turns record – the key is the permission to read it)
const hide = (s) => String(s || '').replace(/[\w.+-]+@[\w.-]+/g, '<email>').replace(/projects\/[^/\s]+/g, 'projects/<id>').replace(/documents\/[^\s"']+/g, 'documents/<record>').slice(0, 200);
/** An error for the public log: our own words, or the HTTP number and Google's status word (INVALID_ARGUMENT). Nothing else is printed. */
function why(e) {
  if (e && e.plain) return hide(e.message);
  if (e && e.status) return 'HTTP ' + e.status + (/^[A-Z_]{3,40}$/.test(e.word || '') ? ' ' + e.word : '');
  const code = (e && (e.code || (e.cause && e.cause.code) || e.name)) || '';
  return 'no answer from Google, or a fault in the robot' + (/^\w{3,40}$/.test(code) ? ' (' + code + ')' : '');
}
const plainError = (message) => Object.assign(new Error(message), { plain: true });
/** Runs one piece of work on its own: a failure is counted in n.failed (and its reason kept, once each) and the rest carries on. */
const reasons = new Set();
async function each(n, work) { try { await work(); return true; } catch (e) { n.failed++; reasons.add(why(e)); return false; } }

/* ------------------------------ the rules: one dashboard row per church (pure) ------------------------------ */
const STATUS = ['live', 'setting_up', 'stalled'];
const PLANS = ['paying', 'payment_holiday', 'praying', 'trial', 'none'];
const BILLING = ['monthly', 'annual'];
const SETUP_DAYS = 30;   // a church registered this long ago that has never reported counts as "stalled"
const MODULE_ID = /^[a-z][a-z0-9-]{0,30}$/;
// Only the app's own parts are counted (rules review O2): a report can't carry anything else into the owner's dashboard. Without the
// list (js/access.js can't be loaded, or it is empty) this is an empty set: no parts are counted, and main says so and ends red.
let KNOWN_PARTS = null;
function knownParts() {
  if (KNOWN_PARTS) return KNOWN_PARTS;
  try { const A = require('../js/access.js'); KNOWN_PARTS = new Set([].concat((A.APPS || []).map(a => a[0]), (A.PARTS || []).map(p => p.id)).filter(Boolean)); }
  catch (e) { KNOWN_PARTS = new Set(); }
  return KNOWN_PARTS;
}
/** The fields of one dashboard row (docs/CREATOR-DASHBOARD.md). Nothing else is ever written to counts/. */
const ROW_FIELDS = ['church', 'city', 'country', 'setup_status', 'plan', 'billing', 'monthly_zar', 'members_total', 'members_on_app',
  'days_since_active', 'version', 'prayer_card_current', 'holiday_months', 'age_months'];

const pick = (v, list, dflt) => list.includes(v) ? v : dflt;
const whole = (v, max) => { const n = Math.round(Number(v)); return isFinite(n) && n >= 0 ? Math.min(n, max) : 0; };
// Cut by whole characters: never through the middle of one that takes two places (an emoji), which Google may refuse
const cut = (t, max) => t.slice(0, max).replace(/[\uD800-\uDBFF]$/, '');
const words = (v, max) => typeof v === 'string' ? cut(v.replace(/\s+/g, ' ').trim(), max) : '';
function dayNum(v) { const t = Date.parse(typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v + 'T00:00:00Z' : v); return isFinite(t) ? Math.floor(t / 86400000) : null; }
function daysBetween(a, b) { const x = dayNum(a), y = dayNum(b); return x == null || y == null ? null : Math.max(0, y - x); }
function monthsBetween(a, b) {
  const x = new Date(a), y = new Date(dayNum(b) * 86400000);
  if (!isFinite(x) || !isFinite(y)) return 0;
  let m = (y.getUTCFullYear() - x.getUTCFullYear()) * 12 + y.getUTCMonth() - x.getUTCMonth();
  if (y.getUTCDate() < x.getUTCDate()) m--;
  return Math.max(0, m);
}

/**
 * One church's dashboard row, from its office entry and the counts it last sent (or none yet).
 * days_since_active grows by the age of the report, so a church whose app stopped reporting shows as quiet.
 */
function row(church, report, today) {
  const c = church || {}, r = report || null;
  const ageDays = daysBetween(c.createdAt, today);
  const status = r ? pick(r.setup_status, STATUS, 'setting_up') : (ageDays != null && ageDays > SETUP_DAYS ? 'stalled' : 'setting_up');
  let quiet = null;
  if (r && r.days_since_active != null && isFinite(Number(r.days_since_active))) quiet = whole(r.days_since_active, 100000) + (daysBetween(r.sentAt, today) || 0);
  const total = r ? whole(r.members_total, 1000000) : 0;
  return {
    church: words(c.name, 120) || 'Unnamed church',
    city: r ? words(r.city, 80) : '',
    country: words(c.country, 60),
    setup_status: status,
    plan: r ? pick(r.plan, PLANS, 'none') : 'none',
    billing: r ? pick(r.billing, BILLING, null) : null,
    monthly_zar: r ? Math.round(Math.min(Math.max(Number(r.monthly_zar) || 0, 0), 100000) * 100) / 100 : 0,
    members_total: total,
    members_on_app: r ? Math.min(whole(r.members_on_app, 1000000), total) : 0,
    days_since_active: quiet,
    version: r && typeof r.version === 'string' && /^\d{1,3}\.\d{1,4}\.\d{1,4}$/.test(r.version) ? r.version : null,
    prayer_card_current: r && r.prayer_card_current === 'no' ? 'no' : 'yes',
    holiday_months: r ? whole(r.holiday_months, 1200) : 0,
    age_months: monthsBetween(c.createdAt, today)
  };
}

/** This month's totals, by the same sums the dashboard uses (live churches only). */
function monthRow(rows, today) {
  const s = Office.summary(rows);
  return { month: String(today).slice(0, 7), churches_live: s.live, paying: s.paying, members_on_app: s.members_on_app, income_zar: s.income_zar };
}

/** Each part of the app: how many LIVE churches switched it on, and used it in the last 7 days. */
function moduleRows(pairs, known) {
  const m = {};
  known = known || knownParts();
  const ids = (list) => [...new Set((Array.isArray(list) ? list : []).filter(x => typeof x === 'string' && MODULE_ID.test(x) && known.has(x)))];
  pairs.filter(p => p.row.setup_status === 'live' && p.report).forEach(p => {
    ids(p.report.modules_enabled).forEach(id => { (m[id] = m[id] || { module: id, churches_enabled: 0, churches_used_7d: 0 }).churches_enabled++; });
    ids(p.report.modules_used_7d).forEach(id => { (m[id] = m[id] || { module: id, churches_enabled: 0, churches_used_7d: 0 }).churches_used_7d++; });
  });
  return Object.keys(m).sort().map(k => m[k]);
}

/** The churches the owner has confirmed. Only these are counted anywhere; "verified" must be true itself, not a word. */
const confirmedOnly = (churches) => (churches || []).filter(c => c && c.verified === true);

/** Everything the robot should write, from what is in the office now (pure; the tests call it directly). */
function plan(churches, reports, today) {
  const byId = {}; (reports || []).forEach(r => { byId[r.id] = r; });
  const pairs = confirmedOnly(churches).map(c => ({ id: c.id, row: row(c, byId[c.id], today), report: byId[c.id] || null }));
  const counts = {}; pairs.forEach(p => { counts[p.id] = p.row; });
  const modules = {}; moduleRows(pairs).forEach(m => { modules[m.module] = m; });
  const month = monthRow(pairs.map(p => p.row), today);
  return { counts, monthly: { [month.month]: month }, modules };
}

/* ------------------------------ the prayer circle (pure; docs/architecture/handover/prayer-cards-office-design.md 5–6) ------------------------------
 * From approved/{projectId} (the last card the owner checked), cards/{projectId} (each church's newest card: what it has taken away
 * since, and its fetch key), turns/{key} (what each church was given) and rounds/{projectId} (what each church has been shown):
 * each church's turns record – this Monday's and next Monday's card, the churches asking for help, how many are in the circle.
 * Every card goes through Circle.current / Circle.clean first: a hidden card loses its name, town, photo and map spot, and a card
 * carries its circle id – never a project id. A church gets other churches' cards once it has sent its own (decision D10).
 * rounds are read only for the churches that need them (a new week, or a card to pick): 'missing' lists them; call again with them.
 * confirmed: the ids of the churches the owner has confirmed. Cards and approvals of any other id are dropped first, so they are
 * given nothing, go out to nobody and never clash with a confirmed church's fetch key. Left out: nobody is confirmed. */
const KEY_RE = /^[A-Za-z0-9_-]{32}$/;
function canon(x) {
  if (Array.isArray(x)) return '[' + x.map(canon).join(',') + ']';
  if (x && typeof x === 'object') return '{' + Object.keys(x).sort().filter(k => x[k] !== undefined).map(k => JSON.stringify(k) + ':' + canon(x[k])).join(',') + '}';
  return JSON.stringify(x === undefined ? null : x);
}
/** A short fingerprint of what is in a church's record. madeAt is only a date: a record changed twice on one day (a church gone hidden
 *  in the afternoon) keeps the same date, and this is how the churches' apps see that it changed (js/coffee.js circleStamp). */
const sigOf = (doc) => crypto.createHash('sha256').update(canon({ weeks: doc.weeks, need: doc.need, count: doc.count })).digest('hex').slice(0, 12);
const tsigOf = (items) => crypto.createHash('sha256').update(canon(items)).digest('hex').slice(0, 12);
/** An answer's id at one church, from that church's fetch key and the answer – another at every church and for every answer, the same at every run.
 *  secret: only the robot has it (signIn). A church knows its own fetch key and may guess a project id and a day, so without the secret a guess
 *  about who sent an answer could be tested; that is why no id is ever made without it. */
function itemId(secret, key, id) {
  if (!secret) throw plainError('The ids of answers to prayer can’t be made without the robot’s own secret.');
  return crypto.createHmac('sha256', secret).update(key + '\n' + id).digest('hex').slice(0, 12);
}
/** A church's turns record with these answers in it. Without any it is exactly the record as it was before there were answers. */
function withThanks(doc, items) {
  const d = Object.assign({}, doc); delete d.thanks; delete d.tsig;
  if (items && items.length) { d.thanks = items; d.tsig = tsigOf(items); }
  return d;
}
/** answers: every thanks/ record (with its id); names: { project id: the church's name, as it registered }; secret: for the answers' ids (itemId). */
function circlePlan(approved, cards, turns, rounds, today, confirmed, answers, names, secret) {
  answers = answers || []; names = names || {};
  if (!(approved || []).length && !answers.length) return null;
  const known = new Set(confirmed || []), has = {};
  approved = approved || []; (cards || []).forEach(c => { has[c.id] = true; });   // also a church not confirmed (yet): its answers wait
  approved = approved.filter(a => known.has(a.id)); cards = (cards || []).filter(c => known.has(c.id));
  const sent = {}; cards.forEach(c => { sent[c.id] = c; });
  const live = [], cidOf = {}, dates = {}, going = {}, called = {};
  approved.forEach(a => {
    if (Circle.CID.test(String(a.cid || ''))) cidOf[a.id] = a.cid;
    const c = Circle.current(a, sent[a.id]);
    if (!c) return;
    live.push({ card: c, v: a.v }); dates[c.id] = a.v; going[a.id] = { card: c, v: a.v };
    called[a.id] = [names[a.id], (a.card || {}).title, String((a.card || {}).place || '').split(',')[0]];   // its name and its town
  });
  const list = live.map(x => x.card);
  const prevBy = {}; (turns || []).forEach(t => { prevBy[t.id] = t; });
  const uses = {}; cards.forEach(c => { if (typeof c.key === 'string') uses[c.key] = (uses[c.key] || 0) + 1; });
  const out = { turns: {}, rounds: {}, keyOf: {}, missing: [], keep: [], count: list.length, given: 0, fixes: {}, less: {}, marks: [], removeThanks: [], answers: null };
  const rows = [];
  cards.forEach(c => {
    if (typeof c.key !== 'string' || !KEY_RE.test(c.key) || uses[c.key] > 1) return;   // a key two churches claim goes to neither
    const self = { seed: c.id, cid: cidOf[c.id] || '' }, prev = prevBy[c.key] || null;
    const round = rounds && Object.prototype.hasOwnProperty.call(rounds, c.id) ? (rounds[c.id] || {}) : null;
    const t = Circle.turn({ self, round, cards: list, week: today, prev, dates });
    const row = { id: c.id, key: c.key, prev, round: t.round, items: (prev && prev.thanks) || [], doc: null };
    rows.push(row);
    if (!t.weeks) { out.missing.push(c.id); out.keep.push(c.key); return; }
    const doc = { weeks: t.weeks, need: Circle.need(live, self.cid), count: list.length };
    doc.madeAt = prev && canon({ weeks: prev.weeks, need: prev.need, count: prev.count }) === canon(doc) && typeof prev.madeAt === 'string' ? prev.madeAt : today;
    doc.sig = sigOf(doc);
    row.doc = doc; out.turns[c.key] = doc; out.keyOf[c.id] = c.key;
    if (t.roundChanged) out.rounds[c.id] = t.round;
    if (t.fix) out.fixes[c.id] = t.fix;
    if (Object.keys(t.weeks).length) out.given++;
  });
  // The first run of a week reads every round. A church with no other card to be given (a very small circle) needs none for its cards, but
  // what it was shown counts for the answers: read it too when everybody else's is read.
  if (answers.length && out.missing.length) {
    const rest = rows.filter(r => r.doc && !r.round);
    if (rest.every(r => !Object.keys(r.doc.weeks).length)) rest.forEach(r => out.missing.push(r.id));
  }
  const T = Circle.thanks({ answers, going, has, names: called, week: today, churches: rows, itemId: (key, id) => itemId(secret, key, id) });
  rows.forEach(r => {
    const items = T.items[r.id], had = new Set(r.items.map(x => x.id));
    // What this church may still have when its record can't be written afresh (its round could not be read or written): only less, never more
    if (r.items.length) out.less[r.key] = withThanks(strip(r.prev), items.filter(x => had.has(x.id)));
    if (r.doc) out.turns[r.key] = withThanks(r.doc, items);
    if (T.gave[r.id]) out.rounds[r.id] = r.round;
  });
  out.marks = T.marks; out.removeThanks = T.remove; out.answers = T.count;
  return out;
}

/* ------------------------------ the office (Firestore over HTTPS, as a service account) ------------------------------ */
const FS_URL = process.env.FS_URL || 'https://firestore.googleapis.com/v1';
let TOKEN = '', PROJECT = '', SECRET = '';   // SECRET: for the ids of answers to prayer (itemId). Never logged, never written anywhere
const b64url = (b) => Buffer.from(b).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');

/** Service-account sign-in: a short signed note (JWT) swapped for a one-hour access token. The key never leaves this machine. */
async function signIn() {
  let key;
  try { key = JSON.parse(process.env.OFFICE_KEY || ''); } catch (e) { key = null; }
  if (!key || !key.client_email || !key.private_key || !key.project_id) throw plainError('OFFICE_KEY is missing or is not a service-account key (docs/OFFICE-SETUP.md, step 8).');
  PROJECT = key.project_id;
  SECRET = crypto.createHash('sha256').update(key.private_key).digest('hex');
  const tokenUrl = process.env.TOKEN_URL || key.token_uri || 'https://oauth2.googleapis.com/token';
  const now = Math.floor(Date.now() / 1000);
  const head = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const body = b64url(JSON.stringify({ iss: key.client_email, scope: 'https://www.googleapis.com/auth/datastore', aud: tokenUrl, iat: now, exp: now + 3600 }));
  const sig = b64url(crypto.createSign('RSA-SHA256').update(head + '.' + body).sign(key.private_key));
  const res = await fetch(tokenUrl, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'grant_type=' + encodeURIComponent('urn:ietf:params:oauth:grant-type:jwt-bearer') + '&assertion=' + head + '.' + body + '.' + sig });
  const j = await res.json().catch(() => ({}));
  if (!res.ok || !j.access_token) throw plainError('The office robot couldn’t sign in to the office (check the OFFICE_KEY secret). HTTP ' + res.status);
  TOKEN = j.access_token;
}
const base = () => FS_URL + '/projects/' + PROJECT + '/databases/(default)/documents';
async function call(url, opts) {
  const res = await fetch(url, Object.assign({}, opts, { headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + TOKEN } }));
  const text = await res.text(); let j = null; try { j = text ? JSON.parse(text) : {}; } catch (e) {}
  if (!res.ok) { const g = (Array.isArray(j) ? j[0] : j) || {}; throw Object.assign(new Error('HTTP ' + res.status), { status: res.status, word: (g.error || {}).status }); }
  if (!j) throw plainError('Google’s answer could not be read');   // never taken for "there is nothing"
  return j;
}
const fromDoc = (d) => { const o = {}; Object.entries(d.fields || {}).forEach(([k, v]) => { o[k] = fromValue(v); }); o.id = decodeURIComponent(d.name.split('/').pop()); return o; };
/** Google's records as plain ones. One whose name cannot be read is skipped and counted (n.failed). */
function readDocs(docs, n) {
  const out = [];
  docs.forEach(d => { try { out.push(fromDoc(d)); } catch (e) { n.failed++; reasons.add('a record whose name cannot be read'); } });
  return out;
}
async function list(coll, n, times) {   // times: { record id: when it was last changed }, filled in when given
  const out = []; let page = '';
  do {
    const j = await call(base() + '/' + coll + '?pageSize=300' + (page ? '&pageToken=' + encodeURIComponent(page) : ''));
    out.push(...readDocs(j.documents || [], n));
    if (times) (j.documents || []).forEach(d => { try { times[decodeURIComponent(d.name.split('/').pop())] = d.updateTime || ''; } catch (e) { /* counted by readDocs */ } });
    page = j.nextPageToken || '';
  } while (page);
  return out;
}
/** The churches the owner has confirmed – a question for just those, never the whole of churches/. */
async function confirmedChurches(n) {
  const rows = await call(base() + ':runQuery', { method: 'POST', body: JSON.stringify({ structuredQuery: {
    from: [{ collectionId: 'churches' }], where: { fieldFilter: { field: { fieldPath: 'verified' }, op: 'EQUAL', value: { booleanValue: true } } } } }) });
  if (!Array.isArray(rows) || rows.some(r => r && r.error)) throw plainError('Google’s answer could not be read');
  return readDocs(rows.filter(r => r && r.document).map(r => r.document), n);
}
async function put(p, data) {
  const fields = {}; Object.entries(data).forEach(([k, v]) => { fields[k] = toValue(v); });
  await call(base() + '/' + p, { method: 'PATCH', body: JSON.stringify({ fields }) });
}
/** Changes only these fields of a record that is there ({ field path: value }; a name with other characters stands in `backquotes`), and leaves
 *  the rest. since: only if nobody has changed the record since it was read. → false when it is gone or was changed: then nothing is written. */
async function patch(p, fields, since) {
  const box = { fields: {} };
  Object.keys(fields).forEach(path => {
    const parts = path.match(/`[^`]+`|[^.`]+/g).map(x => x.replace(/`/g, '')); let at = box;
    parts.slice(0, -1).forEach(k => { at = (at.fields[k] = at.fields[k] || { mapValue: { fields: {} } }).mapValue; });
    at.fields[parts[parts.length - 1]] = toValue(fields[path]);
  });
  const q = Object.keys(fields).map(f => 'updateMask.fieldPaths=' + encodeURIComponent(f)).join('&') + '&' + onlyIf(since);
  try { await call(base() + '/' + p + '?' + q, { method: 'PATCH', body: JSON.stringify(box) }); return true; } catch (e) { if (gone(e)) return false; throw e; }
}
const onlyIf = (since) => since ? 'currentDocument.updateTime=' + encodeURIComponent(since) : 'currentDocument.exists=true';
const gone = (e) => e.status === 404 || e.word === 'NOT_FOUND' || e.word === 'FAILED_PRECONDITION';
/** Deletes a record, but not one that was changed since it was read. → false when it was. */
async function removeSame(p, since) { try { await call(base() + '/' + p + '?' + onlyIf(since), { method: 'DELETE' }); return true; } catch (e) { if (gone(e)) return false; throw e; } }
async function remove(p) { await call(base() + '/' + p, { method: 'DELETE' }); }
async function getOne(p) { try { return fromDoc(await call(base() + '/' + p)); } catch (e) { if (e.status === 404) return null; throw e; } }
const sorted = (o) => JSON.stringify(Object.keys(o).sort().map(k => [k, o[k]]));
const same = (a, b) => sorted(a) === sorted(b);   // the office may give the fields back in another order
const strip = (o) => { const c = Object.assign({}, o); delete c.id; return c; };

/** Writes only what changed (a second run on the same day changes nothing) and removes rows whose church has gone. Each on its own. */
async function sync(coll, want, have, keep) {
  const n = { written: 0, removed: 0, failed: 0 };
  const old = {}; have.forEach(d => { old[d.id] = strip(d); });
  for (const id of Object.keys(want)) {
    if (old[id] && same(old[id], want[id])) continue;
    if (await each(n, () => put(coll + '/' + encodeURIComponent(id), want[id]))) n.written++;
  }
  if (!keep) for (const id of Object.keys(old)) if (!(id in want) && await each(n, () => remove(coll + '/' + encodeURIComponent(id)))) n.removed++;
  return n;
}

async function main() {
  const today = process.env.TODAY || new Date().toISOString().slice(0, 10);
  await signIn();
  const n = { failed: 0 };
  const churches = await confirmedChurches(n);   // without this nothing can be worked out: the run stops, and nothing is removed
  log('Confirmed churches:', churches.length);
  // The two parts of a run, neither of which stops the other
  for (const [name, part] of [['Dashboard', dashboard], ['Prayer circle', circle]]) {
    try { n.failed += await part(today, churches); } catch (e) { n.failed++; log(name + ' stopped:', why(e)); }
  }
  if (n.failed) { log('Failures:', n.failed, reasons.size ? '(' + [...reasons].join('; ') + ')' : ''); process.exitCode = 1; }
}

/** The dashboard's part of a run: counts/, monthly/ and modules/. → how many records failed */
async function dashboard(today, churches) {
  const n = { failed: 0 };
  const [reports, counts, monthly, modules] = await Promise.all(['reports', 'counts', 'monthly', 'modules'].map(c => list(c, n)));
  const want = plan(churches, reports, today);
  // Only the row's own fields go in counts/ – never a report's extras.
  Object.keys(want.counts).forEach(id => { const r = {}; ROW_FIELDS.forEach(f => { r[f] = want.counts[id][f]; }); want.counts[id] = r; });
  const c = await sync('counts', want.counts, counts);
  const m = await sync('monthly', want.monthly, monthly, true);   // earlier months stay as they were
  // Without the list of the app's own parts nothing can be counted: the rows of the last good run stay as they are
  const known = knownParts().size > 0;
  const p = known ? await sync('modules', want.modules, modules) : { written: 0, removed: 0, failed: 1 };
  if (!known) log('The list of the app’s parts (js/access.js) could not be loaded: no parts were counted.');
  log('Reports read:', reports.length, '· dashboard rows written:', c.written, '· removed:', c.removed, '· this month written:', m.written, '· parts of the app written:', p.written, '· removed:', p.removed);
  return n.failed + c.failed + m.failed + p.failed;
}

/** The prayer circle's part of a run. Does nothing at all while no card has been approved (and no answer to prayer is there). → how many records failed */
async function circle(today, churches) {
  const n = { written: 0, removed: 0, failed: 0 }, ids = churches.map(c => c.id), names = {}, times = {};
  churches.forEach(c => { names[c.id] = c.name; });
  const [approved, answers] = await Promise.all([list('approved', n), list('thanks', n, times)]);
  if (!approved.length && !answers.length) { log('Prayer circle: no cards approved yet – nothing to do.'); return n.failed; }
  const [cards, turns] = await Promise.all([list('cards', n), list('turns', n)]);
  const rounds = {};
  let p = circlePlan(approved, cards, turns, rounds, today, ids, answers, names, SECRET);
  const read = p.missing.length;
  if (read) {
    // A round that cannot be read stays "missing": that church keeps the record it has
    for (const id of p.missing) await each(n, async () => { const r = await getOne('rounds/' + encodeURIComponent(id)); rounds[id] = r ? strip(r) : {}; });
    p = circlePlan(approved, cards, turns, rounds, today, ids, answers, names, SECRET);
  }
  // The true record first, then what the churches fetch: a run stopped half-way gives the same cards again next time (Circle.turn
  // takes the card the round already records for this week). A church whose true record could not be written gets no new record.
  const skip = new Set(), lost = new Set(); let roundsWritten = 0;
  for (const id of Object.keys(p.rounds)) {
    if (await each(n, () => put('rounds/' + encodeURIComponent(id), p.rounds[id]))) roundsWritten++; else { skip.add(p.keyOf[id]); lost.add(id); }
  }
  // This week's card changed since yesterday: its entry in the weekly record is put right without reading the record
  let corrected = 0;
  for (const id of Object.keys(p.fixes)) {
    const f = p.fixes[id], set = {}; Object.keys(f.set).forEach(k => { set['log.`' + f.week + '`.' + k] = f.set[k]; });
    if (await each(n, () => patch('rounds/' + encodeURIComponent(id), set))) corrected++; else skip.add(p.keyOf[id]);
  }
  const old = {};
  turns.forEach(d => { old[d.id] = d; });
  // A church that gets no new record this run still loses at once the answers that must go
  const docs = Object.assign({}, p.turns); skip.forEach(key => { delete docs[key]; });
  Object.keys(p.less).forEach(key => { if (!docs[key]) docs[key] = p.less[key]; });
  for (const key of Object.keys(docs)) {
    if (old[key] && canon(strip(old[key])) === canon(docs[key])) continue;
    if (await each(n, () => put('turns/' + encodeURIComponent(key), docs[key]))) n.written++;
  }
  for (const key of Object.keys(old)) if (!(key in p.turns) && p.keep.indexOf(key) < 0 && await each(n, () => remove('turns/' + encodeURIComponent(key)))) n.removed++;
  // Last of all, what the sending church is told – unless a church it was given to has no true record of it: then the next full run does it again.
  // Never on an answer that was taken back, or sent again changed, since it was read.
  let marked = 0, deleted = 0;
  for (const m of p.marks) if (!m.to.some(id => lost.has(id))) await each(n, async () => { if (await patch('thanks/' + encodeURIComponent(m.id), { went: m.went, n: m.n, nm: m.nm }, times[m.id])) marked++; });
  for (const id of p.removeThanks) await each(n, async () => { if (await removeSame('thanks/' + encodeURIComponent(id), times[id])) deleted++; });
  log('Prayer circle: cards approved:', approved.length, '· going out:', p.count, '· churches given cards:', p.given);
  log('Prayer circle: records written:', n.written, '· removed:', n.removed, '· rounds read:', read, '· rounds written:', roundsWritten, '· corrected:', corrected);
  const a = p.answers;
  log('Answers to prayer: waiting:', a.waiting, '· sent back:', a.back, '· held back:', a.held, '· going out:', a.out, '· given this run:', a.given, '· taken down:', a.down, '· marked:', marked, '· deleted:', deleted);
  return n.failed;
}

if (require.main === module) main().catch(e => { console.log('Office robot stopped:', why(e)); process.exit(1); });
module.exports = { row, monthRow, moduleRows, plan, circlePlan, itemId, hide, why, ROW_FIELDS, SETUP_DAYS };
