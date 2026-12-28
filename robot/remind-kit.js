/*
 * Church & Trellis – what the reminder robots share (robot/roster-reminders.js, robot/care-reminders.js, robot/push-queue.js, robot/mail-out.js): signing in with the robot's own
 * account, the database over REST (one record, a list, a query, a write of several records as one), Gmail with an app password, and the
 * app's own words in each person's language. Moved here unchanged from robot/roster-reminders.js (pastoral care reminders, 0.159.0), so
 * both robots behave the same way and the roster robot's tests still hold.
 *
 * The repository is public: nothing here logs. An error carries the HTTP status and Google's short status word only – never Google's
 * message, which can name a record.
 *
 * Env: ROBOT_EMAIL, ROBOT_PASSWORD; GMAIL_USER, GMAIL_APP_PASSWORD; SITE_URL. For tests: AUTH_URL, FS_URL (stand-in servers),
 *      FIREBASE_CONFIG_FILE, FAKE_MAIL=<file> (write what would be sent there instead; FAKE_MAIL_SIGNIN=fail or down stands for a Gmail
 *      sign-in that is refused or doesn't answer).
 *      GITHUB_EVENT_NAME (set by GitHub) and STARTED_BY (the workflow's box "by"): byHand.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { fromValue, toValue } = require('./robot.js');

const SITE = process.env.SITE_URL || 'https://app.churchandtrellis.com/';
const AUTH_URL = process.env.AUTH_URL || 'https://identitytoolkit.googleapis.com/v1';
const FS_URL = process.env.FS_URL || 'https://firestore.googleapis.com/v1';
let TOKEN = '', CFG = null, READS = 0;
/** How many database reads this run has cost so far (about: Firestore charges one for a query that finds nothing). */
const reads = () => READS;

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
/** A query: the documents of coll matching every filter, at most limit of them (Firestore charges one read per document, and one for none). */
async function query(coll, filters, limit) {
  const where = filters.length === 1 ? filters[0] : { compositeFilter: { op: 'AND', filters } };
  const j = await call(docsBase() + ':runQuery', { method: 'POST', body: JSON.stringify({ structuredQuery: Object.assign({ from: [{ collectionId: coll }], where }, limit ? { limit } : {}) }) });
  const out = (Array.isArray(j) ? j : []).filter(r => r.document).map(r => fromDoc(r.document));
  READS += Math.max(1, out.length);
  return out;
}
/** The records of coll whose field is one of these values, 30 at a time (Firestore's most for one question); more: filters every question has. */
async function queryIn(coll, field, values, more) {
  const list = Array.from(new Set(values)), out = [];
  for (let i = 0; i < list.length; i += 30) {
    out.push(...await query(coll, (more || []).concat([fieldFilter(field, 'IN', { arrayValue: { values: list.slice(i, i + 30).map(toValue) } })])));
  }
  return out;
}
/** How many documents match, without reading them (Firestore charges one read for every thousand). */
async function count(coll, filters) {
  const where = filters.length === 1 ? filters[0] : { compositeFilter: { op: 'AND', filters } };
  const j = await call(docsBase() + ':runAggregationQuery', { method: 'POST', body: JSON.stringify({ structuredAggregationQuery: { structuredQuery: { from: [{ collectionId: coll }], where }, aggregations: [{ alias: 'n', count: {} }] } }) });
  const r = (Array.isArray(j) ? j : []).filter(x => x.result)[0], n = r ? fromValue((r.result.aggregateFields || {}).n) || 0 : 0;
  READS += Math.max(1, Math.ceil(n / 1000));
  return n;
}
/** Those of these records that are there, by id (as one question for 30: a record that isn't there costs nothing). limited: the question says "at most
 *  30" too (the rules want that for people's devices, pushTo). */
async function byIds(coll, ids, limited) {
  const list = Array.from(new Set(ids.filter(Boolean))), out = [];
  for (let i = 0; i < list.length; i += 30) {
    out.push(...await query(coll, [fieldFilter('__name__', 'IN', { arrayValue: { values: list.slice(i, i + 30).map(id => ({ referenceValue: docName(coll + '/' + id) })) } })], limited ? 30 : 0));
  }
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

/* ---------- the words, in each person's language (the app's own translations) ---------- */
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

/* ---------- Gmail ---------- */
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

/** Was this run started by hand (Run workflow)? The Google timer (docs/PUSH-SETUP.md) starts a workflow the same way, but says so: it counts as the timetable. */
const byHand = () => process.env.GITHUB_EVENT_NAME === 'workflow_dispatch' && process.env.STARTED_BY !== 'timer';

/** Nothing from an error that could name a person, a number or an address. */
const safe = (e) => String((e && e.message) || e).replace(/[\w.+-]+@[\w.-]+/g, '<email>').replace(/\+?\d[\d\s-]{6,}\d/g, '<number>').slice(0, 200);

module.exports = { SITE, reads, firebaseConfig, call, signIn, dbName, docsBase, fromDoc, fieldsOf, getDoc, all, fieldFilter, query, queryIn, byIds, count, byHand, commit, docName, setFields, refused,
  language, words, shortDay, sendMail, mailCheck, mailSignIn, safe, toValue, fromValue, i18n: () => { language('en'); return I18n; } };
