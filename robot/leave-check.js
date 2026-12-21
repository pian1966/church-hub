/*
 * Church & Trellis – the Leave Manager check robot (docs/LEAVE-CHECK.md; the rules: js/leave-check.js). Runs once a day
 * (.github/workflows/leave-check.yml) while the church runs Leave Manager (the old Google Sheet) and Church & Trellis's own Leave side by
 * side. Retire it at switch-over, with Leave Manager (docs/ELVANTO-ROBOT.md step 6).
 *
 * Each run:
 *   1. signs in to Church & Trellis with the robot's own account and reads the church's settings (stops while Leave is switched off)
 *      and leaveCheck/card – the staff (id and email, to match Leave Manager's Staff tab) and who to tell (every Administrator and the
 *      Rector), kept by Administrators' apps. Without a card it stops: an Administrator needs to open Church & Trellis once;
 *   2. signs in to Google as a service account with read-only access to spreadsheets (scope spreadsheets.readonly – it could not change
 *      the Sheet even if it were shared as an Editor) and reads the Leave Manager Sheet's Requests and Staff tabs. Of the Staff tab it
 *      keeps only each staff number and email; of the Requests tab only id, staff number, kind of leave, dates, status and the day it was
 *      asked – never a name, reason, note or PIN (dropped as soon as they are read);
 *   3. lists Church & Trellis's leave requests that are Approved or Pending, asking only for the same six fields (never the reason);
 *   4. compares (LeaveCheck.compare) and writes the result to leaveCheck/result (codes, ids and dates only), which only Administrators and
 *      the Rector read: Leave → the Leave Manager check shows it, and their own phones work out a note in Messages from it;
 *   5. when anything doesn't match, emails each person on the card's tell list (Gmail with an app password, the same secrets as the other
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
const { SITE, signIn, getDoc, call, docsBase, fromDoc, fieldFilter, commit, setFields, words, sendMail, mailSignIn, safe } = Kit;
const LeaveCheck = require('../js/leave-check.js');
const LeaveImport = require('../js/leave-import.js');
const log = (...a) => console.log(...a);

// Read-only, and only spreadsheets: never Drive, never a scope that can write
const SCOPE = 'https://www.googleapis.com/auth/spreadsheets.readonly';
const TOKEN_URL = process.env.GOOGLE_TOKEN_URL || 'https://oauth2.googleapis.com/token';
const SHEETS_URL = process.env.SHEETS_URL || 'https://sheets.googleapis.com/v4';
const FIELDS = ['staffId', 'type', 'start', 'end', 'status', 'submitted'];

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
/** The Requests and Staff tabs, as rows (first row = headings), with dates as Google's day numbers (LeaveImport turns them into dates). */
async function readSheet(id, token) {
  const url = SHEETS_URL + '/spreadsheets/' + encodeURIComponent(id) + '/values:batchGet?ranges=Requests&ranges=Staff&valueRenderOption=UNFORMATTED_VALUE&dateTimeRenderOption=SERIAL_NUMBER';
  const res = await fetch(url, { headers: { Authorization: 'Bearer ' + token } });
  const out = await res.json().catch(() => ({}));
  if (!res.ok) { const e = new Error('sheet'); e.status = res.status; throw e; }
  return (out.valueRanges || []).map(v => v.values || []);
}
/** Only what the check needs, from the two tabs: { lm: bookings, lmStaff: [{ id, email }] }. Names, reasons, notes and PINs are dropped here. */
function fromSheet(tabs) {
  const t = LeaveImport.collect(tabs), d = LeaveImport.sheetData({ requests: t.requests || [], staff: t.staff || [] });
  return {
    found: { requests: !!t.requests, staff: !!t.staff },
    lm: (d.requests || []).map(r => ({ id: r.id, staffId: r.staffId, type: r.type, start: r.start, end: r.end, status: r.status, submitted: r.submitted })),
    lmStaff: (d.staff || []).map(s => ({ id: s.id, email: s.email }))
  };
}

/* ---------- Church & Trellis ---------- */
/** Leave requests that are Approved or Pending – only the six fields the check needs (never the reason or a note). */
async function openRequests() {
  const where = fieldFilter('status', 'IN', { arrayValue: { values: LeaveCheck.OPEN.map(s => ({ stringValue: s })) } });
  const j = await call(docsBase() + ':runQuery', { method: 'POST', body: JSON.stringify({ structuredQuery: {
    from: [{ collectionId: 'leaveRequests' }], where, select: { fields: FIELDS.map(f => ({ fieldPath: f })) } } }) });
  return (Array.isArray(j) ? j : []).filter(r => r.document).map(r => fromDoc(r.document));
}

/** The email: a count and where to look. Never a name, a date or the kind of leave. */
function mailText(n, church) {
  const T = words('en');
  const line = n === 1 ? T('{n} leave booking doesn’t match between Leave Manager and Church & Trellis', { n })
    : T('{n} leave bookings don’t match between Leave Manager and Church & Trellis', { n });
  const subject = T('Leave Manager check') + (church ? ' – ' + church : '');
  const text = line + '.\n\n' + T('Please open Church & Trellis to see which: Leave → Leave Manager check.') + '\n' + SITE + '#/leave/check' +
    '\n\n' + (church || '') + '\n\n' + T('You are getting this email because you look after staff leave at church. These emails stop when Leave Manager is switched off.');
  return { subject, text };
}

async function main() {
  const raw = process.env.LEAVE_SHEET_ROBOT_KEY || '', sheetId = (process.env.LEAVE_SHEET_ID || '').trim();
  if (!raw || !sheetId) { log('::warning::Leave Manager check skipped: the LEAVE_SHEET_ROBOT_KEY or LEAVE_SHEET_ID secret is missing (see docs/LEAVE-CHECK.md).'); return; }
  if (!process.env.ROBOT_EMAIL || !process.env.ROBOT_PASSWORD) { log('::warning::Leave Manager check skipped: the robot has no Church & Trellis sign-in yet (ROBOT_EMAIL, ROBOT_PASSWORD).'); return; }
  let key; try { key = JSON.parse(raw); } catch (e) { throw new Error('LEAVE_SHEET_ROBOT_KEY is not the whole .json key file – paste all of it.'); }
  if (!key.client_email || !key.private_key) throw new Error('LEAVE_SHEET_ROBOT_KEY is missing its client_email or private_key – paste the whole .json key file.');
  const now = process.env.NOW ? +process.env.NOW : Date.now();
  const today = new Date(now + 2 * 36e5).toISOString().slice(0, 10);   // the church's day (South Africa, UTC+2)

  // 1. Church & Trellis: settings and the card
  await signIn();
  const st = (await getDoc('settings/church')) || {};
  if ((st.modules || {}).leave === false) { log('Leave Manager check: Leave is switched off in Church & Trellis – nothing to do.'); return; }
  const card = await getDoc('leaveCheck/card');
  if (!card || !Array.isArray(card.staff)) { log('::warning::Leave Manager check: the staff list for the robot isn’t there yet – an Administrator needs to open Church & Trellis once, then run this again.'); return; }
  const church = String(st.churchName || '');

  // 2. The Leave Manager Sheet, read only
  let sheet;
  try { sheet = fromSheet(await readSheet(sheetId, await googleToken(key))); }
  catch (e) {
    if (e.message === 'google-signin') throw new Error('The robot could not sign in to Google (HTTP ' + e.status + '). Check the LEAVE_SHEET_ROBOT_KEY secret.');
    if (e.message === 'sheet') {
      if (e.status === 403 || e.status === 404) throw new Error('The robot can’t read the Leave Manager Sheet (HTTP ' + e.status + '). Share the Sheet as a Viewer with the robot’s address (client_email in its .json key), and check LEAVE_SHEET_ID.');
      if (e.status === 400) throw new Error('Google couldn’t find the Requests and Staff tabs in the Leave Manager Sheet (HTTP 400). Check LEAVE_SHEET_ID.');
      throw new Error('Google Sheets said HTTP ' + e.status + '. It is tried again tomorrow.');
    }
    throw e;
  }
  if (!sheet.found.requests || !sheet.found.staff) throw new Error('The Leave Manager Sheet’s Requests or Staff tab doesn’t have Leave Manager’s column headings. Check LEAVE_SHEET_ID.');

  // 3. Church & Trellis's leave: Approved and Pending, six fields
  const ct = await openRequests();

  // 4. Compare, and keep the result for the Administrators and the Rector
  const cmp = LeaveCheck.compare({ lm: sheet.lm, lmStaff: sheet.lmStaff, ct, card: card.staff, today });
  await commit([setFields('leaveCheck/result', LeaveCheck.record(cmp, today, new Date(now).toISOString()))]);

  // 5. Tell them
  let sent = 0, failed = 0, noMail = false, check = '';
  const tell = (Array.isArray(card.tell) ? card.tell : []).map(x => String((x && x.email) || '').trim().toLowerCase()).filter((e, i, a) => e && a.indexOf(e) === i);
  if (cmp.n) {
    if (!(process.env.FAKE_MAIL || (process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD))) noMail = true;
    else {
      check = await mailSignIn();
      if (check === 'ok') {
        const msg = mailText(cmp.n, church);
        for (const to of tell) { try { await sendMail(to, msg.subject, msg.text, process.env.MAIL_FROM_NAME || church || 'Church & Trellis'); sent++; } catch (e) { failed++; } }
      }
    }
  }

  log('Leave Manager check: ' + cmp.n + (cmp.n === 1 ? ' booking doesn’t' : ' bookings don’t') + ' match (' + cmp.lmOnly.length + ' in Leave Manager only, ' + cmp.ctOnly.length +
    ' in Church & Trellis only, ' + cmp.unmatched + ' from staff who couldn’t be matched by email); compared ' + sheet.lm.length + ' Leave Manager and ' + ct.length + ' Church & Trellis bookings.');
  if (cmp.n) log('Emails: ' + sent + ' sent, ' + failed + ' failed' + (tell.length ? '' : ' – nobody to tell: no Administrator or Rector has an email address in People') + '.');
  if (noMail) log('Email isn’t set up (GMAIL_USER, GMAIL_APP_PASSWORD), so nobody was emailed; the note in Messages still shows.');
  if (check === 'refused') log('Gmail refused the robot’s sign-in, so no email was sent. Check the secrets GMAIL_USER and GMAIL_APP_PASSWORD (an app password, not the Gmail password itself).');
  if (check === 'down') log('Gmail didn’t answer the sign-in check, so no email was sent. It is tried again tomorrow.');
  if (failed || check === 'refused') process.exitCode = 1;
}

if (require.main === module) main().catch(e => { console.log('::error::Leave Manager check: ' + safe(e)); process.exit(1); });
module.exports = { SCOPE, fromSheet, mailText, FIELDS };
