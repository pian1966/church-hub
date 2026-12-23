/*
 * Church & Trellis – the Leave Manager check robot (docs/LEAVE-CHECK.md; the rules: js/leave-check.js). Runs once a day
 * (.github/workflows/leave-check.yml) while the church runs Leave Manager (the old Google Sheet) and Church & Trellis's own Leave side by
 * side. Retire it at switch-over, with Leave Manager (docs/ELVANTO-ROBOT.md step 6).
 *
 * Each run:
 *   1. signs in to Church & Trellis with the robot's own account and reads the church's settings (stops while Leave is switched off),
 *      leaveCheck/card – the staff (id and email, to match Leave Manager's Staff tab) and who to tell (every Administrator and the
 *      Rector), kept by Administrators' apps – and leaveCheck/open – Church & Trellis's open bookings (ids, kind of leave, dates, status,
 *      the day asked; never a reason, a note or a name), kept by Administrators' and the Rector's apps. The robot can't read leave
 *      requests themselves (firestore.rules). Without the card or the list it stops: an Administrator needs to open Church & Trellis
 *      once. A list more than LeaveCheck.FRESH_DAYS days old (nobody who keeps it has opened the app since) isn't compared: Google isn't
 *      contacted and nothing is written, and the log says so. On the first such day and every 7th day after (LeaveCheck.waitMail) the
 *      people on the card's tell list get an email that the check is waiting, and for how many days – nothing about any booking;
 *   2. signs in to Google as a service account with read-only access to spreadsheets (scope spreadsheets.readonly – it could not change
 *      the Sheet even if it were shared as an Editor), reads the heading rows of the Leave Manager Sheet's Requests and Staff tabs, and
 *      then asks only for the nine columns the check needs: Requests – ID, Submitted, Staff ID, Type, Start, End, Status; Staff – ID,
 *      Email. Never a name, reason, note, PIN or any other column (COLUMNS);
 *   3. compares (LeaveCheck.compare; a Leave Manager booking asked on the list's day or later isn't judged this time) and writes the
 *      result to leaveCheck/result (codes, ids and dates only), which only Administrators and
 *      the Rector read: Leave → the Leave Manager check shows it, and their own phones work out a note in Messages from it;
 *   4. when anything doesn't match, emails each person on the card's tell list (Gmail with an app password, the same secrets as the other
 *      robots): a count and where to look – never a name, a date or the kind of leave.
 * Nothing is ever written to Leave Manager or to anyone's leave.
 *
 * The repository is public, so the log shows counts only: never names, emails, dates, kinds of leave or ids.
 *
 * Env: LEAVE_SHEET_ROBOT_KEY (the service account's whole JSON key), LEAVE_SHEET_ID (the Sheet's id); ROBOT_EMAIL, ROBOT_PASSWORD;
 *      GMAIL_USER, GMAIL_APP_PASSWORD; optional MAIL_FROM_NAME (default: the church's name), SITE_URL.
 *      For tests: AUTH_URL, FS_URL, FIREBASE_CONFIG_FILE, FAKE_MAIL=<file> (FAKE_MAIL_SIGNIN=fail or down), NOW (milliseconds),
 *      GOOGLE_TOKEN_URL, SHEETS_URL (stand-in servers).
 */
'use strict';
const { createSign } = require('crypto');
const Kit = require('./remind-kit.js');
const { SITE, signIn, getDoc, commit, setFields, words, sendMail, mailSignIn, safe } = Kit;
const LeaveCheck = require('../js/leave-check.js');
const LeaveImport = require('../js/leave-import.js');
const log = (...a) => console.log(...a);

// Read-only, and only spreadsheets: never Drive, never a scope that can write
const SCOPE = 'https://www.googleapis.com/auth/spreadsheets.readonly';
const TOKEN_URL = process.env.GOOGLE_TOKEN_URL || 'https://oauth2.googleapis.com/token';
const SHEETS_URL = process.env.SHEETS_URL || 'https://sheets.googleapis.com/v4';
// The only columns the robot asks Google for, by their Leave Manager heading (the Sheet's tabs hold names, reasons, notes and PINs too)
const COLUMNS = { Requests: ['ID', 'Submitted', 'Staff ID', 'Type', 'Start', 'End', 'Status'], Staff: ['ID', 'Email'] };

/* ---------- Google: the service account's sign-in (as tools/publish-slides.mjs), then the Sheet ---------- */
function b64url(x) { return Buffer.from(x).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_'); }
/** Signs in as the service account and returns a short-lived, read-only Google access token. The key is never printed. */
async function googleToken(key) {
  const now = Math.floor(Date.now() / 1000);
  const head = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = b64url(JSON.stringify({ iss: key.client_email, scope: SCOPE, aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 }));
  const sig = createSign('RSA-SHA256').update(head + '.' + claim).sign(key.private_key);
  const res = await fetch(TOKEN_URL, {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: head + '.' + claim + '.' + b64url(sig) })
  });
  const out = await res.json().catch(() => ({}));
  if (!res.ok || !out.access_token) { const e = new Error('google-signin'); e.status = res.status; throw e; }
  return out.access_token;
}
/** A column's letters from its place (0 → A, 25 → Z, 26 → AA …). */
function colName(i) { let s = ''; i += 1; while (i > 0) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; }
/** One batchGet of the given ranges; Google's own error text is never kept. */
async function batchGet(id, token, ranges, more) {
  const q = ranges.map(r => 'ranges=' + encodeURIComponent(r)).join('&');
  const url = SHEETS_URL + '/spreadsheets/' + encodeURIComponent(id) + '/values:batchGet?' + q + '&valueRenderOption=UNFORMATTED_VALUE&dateTimeRenderOption=SERIAL_NUMBER' + (more || '');
  const res = await fetch(url, { headers: { Authorization: 'Bearer ' + token } });
  const out = await res.json().catch(() => ({}));
  if (!res.ok) { const e = new Error('sheet'); e.status = res.status; throw e; }
  return out.valueRanges || [];
}
/** Where the needed columns are, from the two heading rows: { Requests: { ID: 'A', … }, Staff: { … } }, or null if a heading is missing. */
function placeColumns(heads) {
  const out = {};
  for (const tab of Object.keys(COLUMNS)) {
    const row = (heads[tab] || []).map(h => String(h == null ? '' : h).trim()); out[tab] = {};
    for (const h of COLUMNS[tab]) { const i = row.indexOf(h); if (i < 0) return null; out[tab][h] = colName(i); }
  }
  return out;
}
/**
 * The two tabs, but only the nine columns the check needs: first the heading rows (Requests!1:1, Staff!1:1), then one range per
 * needed column (e.g. Requests!C:C). Returns { Requests: rows, Staff: rows } (first row = headings, only those columns), dates as
 * Google's day numbers, or { missing: true } when a tab lacks one of Leave Manager's headings.
 */
async function readSheet(id, token) {
  const first = await batchGet(id, token, ['Requests!1:1', 'Staff!1:1']);
  const at = placeColumns({ Requests: ((first[0] || {}).values || [])[0], Staff: ((first[1] || {}).values || [])[0] });
  if (!at) return { missing: true };
  const ranges = [], want = [];
  Object.keys(COLUMNS).forEach(tab => COLUMNS[tab].forEach(h => { ranges.push(tab + '!' + at[tab][h] + ':' + at[tab][h]); want.push([tab, h]); }));
  const cols = await batchGet(id, token, ranges, '&majorDimension=COLUMNS');
  const out = {};
  Object.keys(COLUMNS).forEach(tab => {
    const mine = want.map((w, i) => w[0] === tab ? ((cols[i] || {}).values || [])[0] || [] : null).filter(Boolean);
    const len = Math.max(1, ...mine.map(c => c.length)), rows = [COLUMNS[tab].slice()];
    for (let r = 1; r < len; r++) rows.push(mine.map(c => (c[r] === undefined ? '' : c[r])));
    out[tab] = rows;
  });
  return out;
}
/** What the check needs, from those columns: { lm: bookings, lmStaff: [{ id, email }] }. The Staff tab is read here rather than by
 *  LeaveImport, whose staff tab needs Name and Category to be recognised – which the robot never asks for. */
function fromSheet(tabs) {
  const req = LeaveImport.table(tabs.Requests || []), d = LeaveImport.sheetData({ requests: req && req.kind === 'requests' ? req.rows : [] });
  const staffRows = tabs.Staff || [], sh = (staffRows[0] || []).map(String), iId = sh.indexOf('ID'), iEmail = sh.indexOf('Email');
  const lmStaff = iId < 0 || iEmail < 0 ? [] : staffRows.slice(1).map(r => ({ id: String(r[iId] == null ? '' : r[iId]).trim(), email: String(r[iEmail] == null ? '' : r[iEmail]).trim().toLowerCase() })).filter(s => s.id);
  return {
    found: { requests: !!req && req.kind === 'requests', staff: iId >= 0 && iEmail >= 0 },
    lm: (d.requests || []).map(r => ({ id: r.id, staffId: r.staffId, type: r.type, start: r.start, end: r.end, status: r.status, submitted: r.submitted })),
    lmStaff
  };
}

const CLOSING = 'You are getting this email because you look after staff leave at church. These emails stop when Leave Manager is switched off.';
/** The email: a count and where to look. Never a name, a date or the kind of leave. */
function mailText(n, church) {
  const T = words('en');
  const line = n === 1 ? T('{n} leave booking doesn’t match between Leave Manager and Church & Trellis', { n })
    : T('{n} leave bookings don’t match between Leave Manager and Church & Trellis', { n });
  const subject = T('Leave Manager check') + (church ? ' – ' + church : '');
  const text = line + '.\n\n' + T('Please open Church & Trellis to see which: Leave → Leave Manager check.') + '\n' + SITE + '#/leave/check' +
    '\n\n' + (church || '') + '\n\n' + T(CLOSING);
  return { subject, text };
}
/** The email on the days it says the check is waiting (LeaveCheck.waitMail): only for how many days – never a name, a date, a kind of leave or a count. */
function waitText(days, church) {
  const T = words('en');
  const subject = T('Leave Manager check') + (church ? ' – ' + church : '');
  const text = T('The Leave Manager check is waiting.') + ' ' +
    T('It compares Leave Manager with a list that Church & Trellis brings up to date whenever an Administrator or the Senior Pastor has the app open. None of them has opened it for {n} days, so nothing has been compared since.', { n: days }) +
    '\n\n' + T('Please open Church & Trellis – the check starts again by itself the next morning.') + '\n' + SITE +
    '\n\n' + (church || '') + '\n\n' + T(CLOSING);
  return { subject, text };
}

/** Emails everyone on the card's tell list (each address once). Returns { sent, failed, tell, noMail: email isn't set up, check: mailSignIn's answer }. */
async function emailAll(card, msg, church) {
  const tell = (Array.isArray(card.tell) ? card.tell : []).map(x => String((x && x.email) || '').trim().toLowerCase()).filter((e, i, a) => e && a.indexOf(e) === i);
  const out = { sent: 0, failed: 0, tell, noMail: false, check: '' };
  if (!(process.env.FAKE_MAIL || (process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD))) { out.noMail = true; return out; }
  out.check = await mailSignIn();
  if (out.check === 'ok') for (const to of tell) { try { await sendMail(to, msg.subject, msg.text, process.env.MAIL_FROM_NAME || church || 'Church & Trellis'); out.sent++; } catch (e) { out.failed++; } }
  return out;
}
/** What emailAll did, in counts, for the public log; the run fails when Gmail refused the sign-in or a send failed, so the owner hears. */
function mailLog(m, also, again) {
  log('Emails: ' + m.sent + ' sent, ' + m.failed + ' failed' + (m.tell.length ? '' : ' – nobody to tell: no Administrator or Rector has an email address in People') + '.');
  if (m.noMail) log('Email isn’t set up (GMAIL_USER, GMAIL_APP_PASSWORD), so nobody was emailed' + (also || '') + '.');
  if (m.check === 'refused') log('Gmail refused the robot’s sign-in, so no email was sent. Check the secrets GMAIL_USER and GMAIL_APP_PASSWORD (an app password, not the Gmail password itself).');
  if (m.check === 'down') log('Gmail didn’t answer the sign-in check, so no email was sent. ' + (again || 'It is tried again tomorrow.'));
  if (m.failed || m.check === 'refused') process.exitCode = 1;
}

async function main() {
  const raw = process.env.LEAVE_SHEET_ROBOT_KEY || '', sheetId = (process.env.LEAVE_SHEET_ID || '').trim();
  if (!raw || !sheetId) { log('::warning::Leave Manager check skipped: the LEAVE_SHEET_ROBOT_KEY or LEAVE_SHEET_ID secret is missing (see docs/LEAVE-CHECK.md).'); return; }
  if (!process.env.ROBOT_EMAIL || !process.env.ROBOT_PASSWORD) { log('::warning::Leave Manager check skipped: the robot has no Church & Trellis sign-in yet (ROBOT_EMAIL, ROBOT_PASSWORD).'); return; }
  let key; try { key = JSON.parse(raw); } catch (e) { throw new Error('LEAVE_SHEET_ROBOT_KEY is not the whole .json key file – paste all of it.'); }
  if (!key.client_email || !key.private_key) throw new Error('LEAVE_SHEET_ROBOT_KEY is missing its client_email or private_key – paste the whole .json key file.');
  const now = process.env.NOW ? +process.env.NOW : Date.now();
  const today = LeaveCheck.churchDay(now);   // the church's day (South Africa, UTC+2)

  // 1. Church & Trellis: settings and the card
  await signIn();
  const st = (await getDoc('settings/church')) || {};
  if ((st.modules || {}).leave === false) { log('Leave Manager check: Leave is switched off in Church & Trellis – nothing to do.'); return; }
  const card = await getDoc('leaveCheck/card');
  if (!card || !Array.isArray(card.staff)) { log('::warning::Leave Manager check: the staff list for the robot isn’t there yet – an Administrator needs to open Church & Trellis once, then run this again.'); return; }
  const open = await getDoc('leaveCheck/open');
  if (!open || !Array.isArray(open.list)) { log('::warning::Leave Manager check: Church & Trellis’s list of open bookings for the robot isn’t there yet – an Administrator or the Rector needs to open Church & Trellis once, then run this again.'); return; }
  const church = String(st.churchName || '');
  // Church & Trellis's side is as fresh as the last time an Administrator or the Rector had the app open (its _at is the database's time)
  const atMs = Date.parse(open._at || ''), ctDay = isNaN(atMs) ? '' : LeaveCheck.churchDay(atMs);
  if (LeaveCheck.openStale(ctDay, today)) {
    const age = LeaveCheck.openAge(ctDay, today), due = LeaveCheck.waitMail(ctDay, today);   // due: the first day it waits, then every 7th
    log('::warning::Leave Manager check: not compared today – Church & Trellis’s list of open bookings is ' + (age >= 0 ? age + ' days old' : 'of unknown age') +
      ' (more than ' + LeaveCheck.FRESH_DAYS + '), so nothing was written' + (due ? '' : ' or emailed') + '. It is brought up to date whenever an Administrator or the Rector opens Church & Trellis.');
    if (due) mailLog(await emailAll(card, waitText(age, church), church), '', 'If the check is still waiting, the next email is due in 7 days.');
    else if (age >= 0) log('No email that the check is waiting is due today (it goes on the first day, then every 7th).');
    return;
  }

  // 2. The Leave Manager Sheet, read only
  let sheet, tabs;
  try { tabs = await readSheet(sheetId, await googleToken(key)); }
  catch (e) {
    if (e.message === 'google-signin') throw new Error('The robot could not sign in to Google (HTTP ' + e.status + '). Check the LEAVE_SHEET_ROBOT_KEY secret.');
    if (e.message === 'sheet') {
      if (e.status === 403 || e.status === 404) throw new Error('The robot can’t read the Leave Manager Sheet (HTTP ' + e.status + '). Share the Sheet as a Viewer with the robot’s address (client_email in its .json key), and check LEAVE_SHEET_ID.');
      if (e.status === 400) throw new Error('Google couldn’t find the Requests and Staff tabs in the Leave Manager Sheet (HTTP 400). Check LEAVE_SHEET_ID.');
      throw new Error('Google Sheets said HTTP ' + e.status + '. It is tried again tomorrow.');
    }
    throw e;
  }
  if (!tabs.missing) sheet = fromSheet(tabs);
  if (tabs.missing || !sheet.found.requests || !sheet.found.staff) throw new Error('The Leave Manager Sheet’s Requests or Staff tab doesn’t have Leave Manager’s column headings. Check LEAVE_SHEET_ID.');

  // 3. Compare with Church & Trellis's list, and keep the result for the Administrators and the Rector
  const ct = LeaveCheck.readOpen(open.list);
  const cmp = LeaveCheck.compare({ lm: sheet.lm, lmStaff: sheet.lmStaff, ct, card: card.staff, today, since: ctDay });
  await commit([setFields('leaveCheck/result', LeaveCheck.record(cmp, today, new Date(now).toISOString(), ctDay))]);

  // 4. Tell them
  const mail = cmp.n ? await emailAll(card, mailText(cmp.n, church), church) : null;

  log('Leave Manager check: ' + cmp.n + (cmp.n === 1 ? ' booking doesn’t' : ' bookings don’t') + ' match (' + cmp.lmOnly.length + ' in Leave Manager only, ' + cmp.ctOnly.length +
    ' in Church & Trellis only, ' + cmp.unmatched + ' from staff who couldn’t be matched by email); compared ' + sheet.lm.length + ' Leave Manager and ' + ct.length + ' Church & Trellis bookings.');
  if (cmp.tooNew) log(cmp.tooNew + (cmp.tooNew === 1 ? ' Leave Manager booking was' : ' Leave Manager bookings were') + ' asked for since Church & Trellis’s list was last brought up to date, so ' + (cmp.tooNew === 1 ? 'it isn’t' : 'they aren’t') + ' judged until then.');
  if (mail) mailLog(mail, '; the note in Messages still shows');
}

if (require.main === module) main().catch(e => { console.log('::error::Leave Manager check: ' + safe(e)); process.exit(1); });
module.exports = { SCOPE, COLUMNS, colName, placeColumns, fromSheet, mailText, waitText };
