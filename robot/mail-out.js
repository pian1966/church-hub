/*
 * Church & Trellis – the robot that sends email to a group (sending step 4; the design "Sending to groups", sections 4.4 to 4.8, 4.12 and 4.13;
 * for the owner: docs/GROUP-EMAIL.md). It runs in GitHub Actions (.github/workflows/group-email.yml), asked for every 2 hours; GitHub starts it
 * only a few times a day, so every run does all it may and nothing depends on the hour.
 *
 * Every decision is js/mailout.js's (MailOut): who may be sent to, which list is next, the day's limit, the email itself. The robot obeys. It
 * never reads People, the consent register or the list of who may be emailed (mailRoll). A run, in order:
 *   1. signs in and asks for the sends that are 'waiting' or 'sending': one read when there are none. An 'asked' send is still being put
 *      together by its sender's app and is not looked at;
 *   2. reads settings/church and mailOut/day (how many went today), and checks the Gmail sign-in once. No site address for the stop links, no
 *      Gmail, or a day's count that can't be kept: nothing is claimed and nothing goes;
 *   3. takes the sends oldest first, list by list (25 people), while the day's limit and 20 minutes allow. Before each list it reads the send
 *      again (it may have been stopped) and the list again (someone may have been taken out of it);
 *   4. before the first list: reads the attachment, exactly the parts the send names. They don't add up: the send is stopped ('!file' in fail);
 *   5. a Roster coordinator's send (MailOut.hers): the church office's copy goes first, and only then is the send marked 'sending'. So
 *      'waiting' always means "no copy yet". A run that breaks off between the two sends the copy again: twice is better than never. No usable
 *      office address in Settings: her send WAITS, untouched (the owner's answer of 24 Dec 2026), and the log counts it;
 *   6. claims each list before its first email (cur), sends, and in one commit deletes the list, adds up the send and the day. A list found
 *      already claimed was broken off: it is never sent again, and its people "may not have received it" ('?id' in fail);
 *   7. when no list is left: status 'done', the attachment deleted.
 * Gmail refuses one email: that person is in fail, never tried again. Five in a row, each for a reason of its own (an attachment that Gmail
 * blocks, for example): the run stops, red. Only those five are in fail; the rest of that list rests (MailOut.restList: the list stays, and the
 * send says who in it was tried) and goes with the next run. When that next run has the send's first five turned away again, with none accepted, the
 * send is set aside (MailOut.setAside: 'stopped', '!away' in fail, its lists stay, those five are not marked), the run is red and goes on with
 * the next send. Only refusals that are final count for that: when one of the five was "try again later" (passing, below), the send rests again,
 * however many runs it lasts, and that run doesn't count as the first of the two. Gmail refuses everything: the rest of that list goes to fail and the run
 * ends; when it was the account's limit (not the sign-in, or a connection that broke twice in a row), the day counts as full, so later runs today leave the rest alone.
 *
 * The repository is public, and so is this log: counts only. Never a subject, a name, a record number, an address, a key or a link.
 *
 * Env: ROBOT_EMAIL, ROBOT_PASSWORD (the robot's Church & Trellis sign-in); GMAIL_USER, GMAIL_APP_PASSWORD (the church's Gmail and an app password);
 *      optional MAIL_FROM_NAME (default: the church's name), SITE_URL (a church with a website of its own: its address).
 *      For tests: AUTH_URL, FS_URL (stand-in servers), FIREBASE_CONFIG_FILE, NOW (milliseconds), FAKE_MAIL=<file> (write each email there instead of
 *      sending it), FAKE_MAIL_SIGNIN (robot/remind-kit.js), FAKE_MAIL_REFUSE='{"address": {"code": …, "responseCode": …, "response": …}}' (how
 *      Gmail refuses it), MAIL_PACE (milliseconds between emails), RUN_MINUTES.
 */
'use strict';
const fs = require('fs');
const Kit = require('./remind-kit.js');
const { SITE, reads, signIn, firebaseConfig, getDoc, all, queryIn, commit, docName, setFields, refused, words, mailSignIn, safe } = Kit;
const MailOut = require('../js/mailout.js');
const log = (...a) => console.log(...a);

const num = (v, d) => (v !== undefined && v !== '' && isFinite(+v) ? +v : d);
const PACE = num(process.env.MAIL_PACE, 1000), MINUTES = num(process.env.RUN_MINUTES, 20);
const PARTS_MAX = 40;        // more parts than a 3 MB file can have, however an app cuts it: never read or delete without end
const AWAY = 5;              // so many emails turned away one after the other, none accepted between them: it isn't about one person any more
const TRIES = 3;             // for a write that the database turned down because the record changed meanwhile, or that got no answer
const wait = (ms) => new Promise(r => setTimeout(r, ms));
const many = (n, one, more) => n + ' ' + (n === 1 ? one : more);

/* ---------- small, pure and tested ---------- */
/** The one address that serves more than one church, and the church it opens for a link that names none (js/church.js, js/firebase-config.js). */
const SHARED = { site: 'https://app.churchandtrellis.com', church: 'church-hub-7ec02' };
/** The project id to put in the stop links: '' when the site opens this church by itself, as in today's links. A church whose site is still the
 *  shared one must be named, or its people's taps would go to another church. */
function churchId(site, projectId) { return String(site || '').replace(/\/+$/, '') === SHARED.site && projectId !== SHARED.church ? projectId : ''; }
/** Can a stop link be made at all with this site (https only) and church? Asked of MailOut itself, with a made-up key. */
function linksWork(church) { return /^https:\/\//.test(String(church.site || '')) && !!MailOut.stopLink({ i: 'x', k: 'x.' + 'x'.repeat(22) }, {}, church); }
/**
 * Is Gmail refusing everything, and not just this one email? e: nodemailer's error (nodemailer.com/errors: code; responseCode and response are the
 * server's own). '' = this email only. 'now' = the sign-in: stop, and the next run checks it first. 'line' = the connection broke: one can break by
 * itself, two in a row mean Gmail isn't answering. 'day' = Gmail answered that this account may not send for now (Google's list "Gmail SMTP errors and codes": 550 5.4.5 the daily limit, 4.7.x too fast
 * or try later, 550 5.7.0 sending denied): stop for today.
 */
function gmailStop(e) {
  const x = e || {}, m = /^(\d{3})[ -](\d\.\d+\.\d+)/.exec(String(x.response || '')), code = x.responseCode || (m ? +m[1] : 0), more = m ? m[2] : '';
  if (x.code === 'EAUTH' || code === 454 || code === 530 || code === 534 || code === 535) return 'now';
  if (more === '5.4.5' || /^4\.7\./.test(more) || (code === 550 && more === '5.7.0')) return 'day';
  if (code === 421) return 'line';   // busy, or a fault at Gmail: it closes the connection
  if (!code && /^(ECONNECTION|ETIMEDOUT|ESOCKET|EDNS|ETLS|EPROTOCOL|ECONNRESET|ECONNREFUSED)$/.test(String(x.code || ''))) return 'line';
  return '';
}
/** Did Gmail itself say "try again later" about this one email (its answer begins with 4)? Asked only when gmailStop says ''. */
function passing(e) { const x = e || {}; return /^4/.test(String(x.responseCode || x.response || '')); }
/** What a send that rests keeps in cur, among the ids of those tried: LATER when it rests because of such an answer. Nobody's id begins with '!'. */
const LATER = '!later';
function restsForLater(send) { return JSON.parse(send.cur)[1].indexOf(LATER) >= 0; }
/** MailOut.restList's fields, with that mark or, when this time all five were final, without the one of an earlier run. */
function markLater(fields, later) {
  const cur = JSON.parse(fields.cur); cur[1] = cur[1].filter(i => i !== LATER).concat(later ? [LATER] : []);
  return Object.assign(fields, { cur: JSON.stringify(cur) });
}
/** The attachment as nodemailer wants it. Its name and kind were typed or chosen by a person: one line, no folders, a plain kind. */
function attachment(file, content) {
  const name = String(file.name || '').replace(/[\s\u0000-\u001f\u007f]+/g, ' ').replace(/[/\\]/g, '-').trim().slice(0, 150);
  return { filename: name || 'file', contentType: /^[\w.+-]+\/[\w.+-]+$/.test(String(file.type || '')) ? file.type : 'application/octet-stream', content };
}

/* ---------- Gmail: this robot's own transport (attachments, HTML, headers) ---------- */
let transport = null;
/** One email. mail: { to, subject, text, html, headers } as MailOut makes it. */
async function deliver(mail, fromName, files) {
  const h = Object.assign({}, mail.headers), replyTo = h['Reply-To'] || undefined; delete h['Reply-To'];
  if (process.env.FAKE_MAIL) {
    const no = JSON.parse(process.env.FAKE_MAIL_REFUSE || '{}')[mail.to]; if (no) throw Object.assign(new Error('refused'), no);
    fs.appendFileSync(process.env.FAKE_MAIL, JSON.stringify({ to: mail.to, subject: mail.subject, text: mail.text, html: mail.html, headers: h, replyTo, fromName,
      files: files.map(f => ({ name: f.filename, type: f.contentType, data: f.content.toString('base64') })) }) + '\n');
    return;
  }
  // One connection for the whole run, so that Gmail sees one sign-in, not 300. maxRequeues 0: an email whose connection broke is never sent again.
  // socketTimeout: no answer for two minutes (the program's own default is ten) counts as a broken connection, so that a run ends in time
  if (!transport) {
    transport = require('nodemailer').createTransport({ service: 'gmail', pool: true, maxConnections: 1, maxRequeues: 0, socketTimeout: 120000, disableFileAccess: true, disableUrlAccess: true,
      auth: { user: process.env.GMAIL_USER, pass: process.env.GMAIL_APP_PASSWORD } });
  }
  await transport.sendMail({ from: { name: fromName, address: process.env.GMAIL_USER }, to: { name: '', address: mail.to }, replyTo, subject: mail.subject, text: mail.text,
    html: mail.html, headers: h, attachments: files });
}

/* ---------- the database ---------- */
const at = (id) => 'mailOut/' + encodeURIComponent(id);   // in an address; docName takes the id as it is
const gone = (p) => ({ delete: docName(p) });
/** MailOut's answer about one send. A send so out of order that it can't be worked out (no app makes one) must not stop the others. */
function ask(what, ...a) { try { return MailOut[what](...a); } catch (e) { throw Object.assign(new Error('a send that is not in order'), { bad: true }); } }
const lines = (doc) => (doc && Array.isArray(doc.list) ? doc.list : []);
const fresh = async (id) => { const s = await getDoc(at(id)); return s && MailOut.open([s]).length ? s : null; };

/** Count n more emails today. Written by itself only for the office's copy; a list's emails are counted in settle(). */
async function countToday(ctx, n) {
  const days = MailOut.dayAfter(ctx.day, ctx.today, n, false).days;
  await commit([setFields('mailOut/day', { days })]); ctx.day = { days };
}
/** After a list: delete it (unless the rest of it must wait: keep), add up the send (fields: from the send as it is now) and the day, all in one commit. The send may have been
 *  stopped meanwhile, or the answer lost: then it is read again. Throws when it can't be written: the next run finds the list still claimed. */
async function settle(ctx, send, list, fields, n, keep) {
  for (let i = 1; ; i++) {
    const days = MailOut.dayAfter(ctx.day, ctx.today, n, false).days;
    try {
      await commit([setFields('mailOut/' + send.id, fields(send), send._updateTime)].concat(keep ? [] : [gone('mailOut/' + send.id + '/to/' + list)], [setFields('mailOut/day', { days })]));
      ctx.day = { days }; return;
    } catch (e) {
      if (i >= TRIES) throw e;
      if (!refused(e)) await wait(PACE * 2);
      const now = await getDoc(at(send.id));
      if (!now) return countToday(ctx, n);                                                          // deleted meanwhile: only the day is left to count
      if (now._updateTime !== send._updateTime && String(now.cur || '') !== String(send.cur || '')) { ctx.day = { days }; return; }   // it was written; the answer was lost
      send = now;
    }
  }
}

/** The attachment, the first time a list of this send may go in this run: [] or [attachment]; null when it isn't what the send says. */
async function readFile(send) {
  const f = send.file; if (!f) return [];
  if (!ask('fileOk', send, f.size)) return null;   // over 3 MB, or it doesn't say how big it is: nothing to read
  const parts = []; let letters = 0;
  for (let i = 0; i < f.parts && i < PARTS_MAX && letters < MailOut.FILE_MAX * 1.4; i++) {
    const p = await getDoc(at(send.id) + '/file/' + i);
    if (!p || typeof p.data !== 'string') return null;
    parts.push(p.data); letters += p.data.length;
  }
  const content = Buffer.from(parts.join(''), 'base64');   // cut as the Archive cuts files (Archive.split): base64, in parts
  return ask('fileOk', send, content.length) ? [attachment(f, content)] : null;
}

/* ---------- one send ---------- */
/** A Roster coordinator's send whose copy hasn't gone ('waiting'), at a church with no usable office address: it waits. */
function waitsForOffice(ctx, send) { return MailOut.hers(send) && send.status === 'waiting' && !ask('copy', send, ctx.church, words(send.lang)); }

/** No email turned away in a row (away), and so none of them with "try again later" (later). */
function afresh(ctx) { ctx.away = 0; ctx.later = false; }

/** Everything this run may do with one send. ctx.end is set when the whole run must stop. */
async function work(ctx, first, c) {
  const id = first.id;
  let files = null, copied = false, turnedDown = 0;
  const rested = ask('rests', first);
  let again = rested && !restsForLater(first);   // it rested because of final refusals, and nothing of it has gone in this run yet
  if (rested) afresh(ctx);                       // its five are its own, not an earlier send's
  const lists = await all(at(id) + '/to'), have = lists.map(l => ({ id: l.id, n: ask('undone', first, l.id, lines(l)).length }));
  ctx.left[id] = have;
  while (!ctx.end) {
    if (Date.now() > ctx.until) { ctx.end = 'time'; return; }
    const send = await fresh(id); if (!send) { ctx.left[id] = []; return; }   // stopped, or gone
    if (waitsForOffice(ctx, send)) { c.noOffice++; ctx.left[id] = []; return; }
    const T = words(send.lang), copy = MailOut.hers(send) && send.status === 'waiting' && !copied ? ask('copy', send, ctx.church, T) : null;
    const room = MailOut.leftToday(ctx.day, ctx.settings, ctx.today) - (copy ? 1 : 0);
    const next = ask('nextList', send, have, room), entry = have.find(h => h.id === next.list);
    const drop = () => have.splice(have.indexOf(entry), 1);
    if (next.act === 'nothing' || next.act === 'tomorrow') return;
    if (next.act === 'done') {
      const n = send.file ? Math.min(PARTS_MAX, Math.max(0, Math.floor(+send.file.parts) || 0)) : 0;
      const writes = [setFields('mailOut/' + id, MailOut.finished(), send._updateTime)];
      for (let i = 0; i < n; i++) writes.push(gone('mailOut/' + id + '/file/' + i));
      try { await commit(writes); c.done++; return; } catch (e) { if (!refused(e) || ++turnedDown >= TRIES) throw e; continue; }
    }
    const listAt = at(id) + '/to/' + encodeURIComponent(next.list);
    if (next.act === 'broken') {
      const people = ask('undone', send, next.list, lines(lists.find(l => l.id === next.list))), begun = ask('begun', send, next.list);
      ask('broken', send, people);
      await settle(ctx, send, next.list, s => MailOut.broken(s, people), begun ? people.length : 0);   // begun: Gmail may have counted them
      c.failed += people.length; drop(); continue;
    }
    // The list as it is now: someone may have been taken out of it, or the office may have deleted it
    const doc = await getDoc(listAt); if (!doc) { drop(); continue; }
    lists[lists.findIndex(l => l.id === next.list)] = doc;
    const todo = ask('undone', send, next.list, lines(doc));   // without those who were tried before the list had to rest
    if (todo.length !== entry.n) { entry.n = todo.length; if (ask('nextList', send, have, room).act !== 'send') continue; }
    if (files === null) {
      files = await readFile(send);
      if (files === null) {
        const fail = ask('sentList', send, [], ['!file'], ctx.today).fail;
        try { await commit([setFields('mailOut/' + id, { status: 'stopped', fail }, send._updateTime)]); }
        catch (e) { if (!refused(e) || ++turnedDown >= TRIES) throw e; continue; }
        c.badFile++; ctx.left[id] = []; return;
      }
    }
    const people = ask('listPeople', { list: todo, e: doc.e });
    ask('sentList', send, todo, people.bad, ctx.today);   // can it be added up afterwards? If not, better to know before anything goes
    // The church office's copy, before the send is marked as begun (see 5 at the top). Counted first, so that nothing goes that can't be counted
    if (copy) {
      await countToday(ctx, 1);
      try { await deliver(copy, ctx.fromName, files); copied = true; c.copies++; afresh(ctx); }
      catch (e) { const g = gmailStop(e); ctx.end = g === 'line' ? 'now' : g; if (!g) c.noCopy++; else await full(ctx); return; }   // not without the copy: the send stays as it is
      await wait(PACE);
    }
    const claim = MailOut.started(next.list, send);
    try { send._updateTime = (await commit([setFields('mailOut/' + id, claim, send._updateTime)]))[0] || undefined; }
    catch (e) {
      if (refused(e)) { if (++turnedDown >= TRIES) throw e; continue; }   // it changed since it was read (stopped?): look again
      const now = await getDoc(at(id)); if (!now || now.status !== 'sending' || now.cur !== claim.cur) throw e;   // the answer was lost, not the write
      send._updateTime = now._updateTime;
    }
    Object.assign(send, claim); turnedDown = 0;
    const tried = [], no = [], lost = [];   // lost: the connection broke, so it may have gone
    let n = 0, broke = 0;
    for (const p of people.ok) {
      if (ctx.end === 'away' || ctx.end === 'aside') break;   // not tried, so not failed: they wait
      tried.push(p);
      let mail = null;
      if (!ctx.end) { try { mail = MailOut.address(p.e) ? MailOut.message(send, p, T, ctx.church) : null; } catch (e) { mail = null; } }
      if (!mail) { no.push(p.i); continue; }   // no stop key, no link, or Gmail has stopped answering
      try { await deliver(mail, ctx.fromName, files); n++; broke = 0; afresh(ctx); again = false; }
      catch (e) {
        const g = gmailStop(e); no.push(p.i); broke = g === 'line' ? broke + 1 : 0; ctx.end = g !== 'line' ? g : broke > 1 ? 'now' : '';
        if (g === 'line') lost.push(p);
        if (!g && passing(e)) ctx.later = true;
        if (!g && ++ctx.away >= AWAY) ctx.end = again && !ctx.later ? 'aside' : 'away';
      }
      if (!ctx.end) await wait(PACE);
    }
    if (ctx.end === 'aside') {   // turned away again, and nothing got out in between: out of the way of the sends behind it
      let ours = false;
      await settle(ctx, send, next.list, s => { const w = MailOut.setAside(s, next.list, lost, ctx.today); ours = w.status === 'stopped'; return w; }, 0, true);
      if (ours) c.aside++;
      c.failed += lost.length; ctx.left[id] = []; ctx.end = ''; afresh(ctx); await wait(PACE); return;
    }
    if (tried.length < people.ok.length) {   // five turned away, and there are others in this list: it stays, for them
      c.sent += n; c.failed += tried.length - n;
      await settle(ctx, send, next.list, s => markLater(MailOut.restList(s, next.list, tried, no, ctx.today), ctx.later), n, true);
      entry.n = todo.length - tried.length; return;
    }
    const add = ctx.end === 'day' ? Math.max(n, MailOut.leftToday(ctx.day, ctx.settings, ctx.today)) : n;
    c.sent += n; c.failed += todo.length - n;
    await settle(ctx, send, next.list, s => MailOut.sentList(s, todo, people.bad.concat(no), ctx.today), add);
    drop();
  }
}
/** Gmail takes nothing more from this account today: count the day as full, so that later runs don't try 25 more people each time. */
async function full(ctx) { if (ctx.end === 'day') await countToday(ctx, MailOut.leftToday(ctx.day, ctx.settings, ctx.today)); }

/* ---------- a run ---------- */
async function main() {
  if (!process.env.FAKE_MAIL && (!process.env.GMAIL_USER || !process.env.GMAIL_APP_PASSWORD)) {
    log('Group email isn’t set up yet (GMAIL_USER and GMAIL_APP_PASSWORD) – nothing to do. See docs/GROUP-EMAIL.md.'); return;
  }
  if (!process.env.ROBOT_EMAIL || !process.env.ROBOT_PASSWORD) { log('The robot has no Church & Trellis sign-in yet (ROBOT_EMAIL, ROBOT_PASSWORD) – see docs/GROUP-EMAIL.md.'); return; }
  const now = new Date(process.env.NOW ? +process.env.NOW : Date.now()), two = (x) => String(x).padStart(2, '0');
  const ctx = { until: Date.now() + MINUTES * 6e4, today: now.getFullYear() + '-' + two(now.getMonth() + 1) + '-' + two(now.getDate()), end: '', away: 0, later: false, left: {} };   // TZ: the church's day
  await signIn();
  let sends;
  try { sends = await queryIn('mailOut', 'status', ['waiting', 'sending']); }
  catch (e) { if (e.status !== 403) throw e; log('Group email: the database doesn’t let the robot look yet (its rules for group email aren’t published) – nothing to do.'); return; }
  sends = MailOut.open(sends.filter(s => s.id !== 'day'));   // mailOut/day is the count, never a send
  if (!sends.length) { log('Group email: nothing waiting, ' + many(reads(), 'read', 'reads') + '.'); return; }

  const c = { sent: 0, failed: 0, copies: 0, noOffice: 0, noCopy: 0, badFile: 0, aside: 0, bad: 0, done: 0, trouble: '' };
  ctx.settings = (await getDoc('settings/church')) || {};
  const site = String(SITE).trim(), name = String(ctx.settings.churchName || '');
  ctx.church = { name, email: ctx.settings.emailOffice, site, id: churchId(site, firebaseConfig().projectId) };
  ctx.fromName = process.env.MAIL_FROM_NAME || name || 'Church & Trellis';
  if (!linksWork(ctx.church)) { log('Group email: the app’s own address (SITE_URL) is missing or isn’t https, so no email can carry its stop link. Nothing was sent.'); process.exitCode = 1; return; }

  /** One send; one that no app could have made is counted and left, the others go on. Database trouble is not caught here: it ends the run. */
  const each = async (s, f) => { try { return await f(s); } catch (e) { if (!e.bad) throw e; c.bad++; return null; } };
  const todo = [];
  for (const s of sends) if (await each(s, x => { if (waitsForOffice(ctx, x)) { c.noOffice++; return false; } return true; })) todo.push(s);

  let mail = '';
  if (todo.length) {
    ctx.day = await getDoc('mailOut/day');
    mail = await mailSignIn();
    if (mail === 'ok') {
      try {
        if (!ctx.day) {   // the very first time: without this record nothing could be counted, so nothing goes
          try { await commit([setFields('mailOut/day', { days: {} }, '')]); ctx.day = {}; }
          catch (e) { if (!refused(e)) throw e; c.trouble = 'the database doesn’t let the robot keep the day’s count, so nothing was sent'; }
        }
        if (ctx.day) for (const s of todo) { if (ctx.end) break; await each(s, () => work(ctx, s, c)); }
      } catch (e) { c.trouble = 'it stopped early, the database didn’t answer as it should (' + safe(e) + '). A list it was sending is not sent again'; }
    }
    if (transport) transport.close();
  }

  const waiting = Object.values(ctx.left).reduce((n, l) => n + l.reduce((a, x) => a + x.n, 0), 0), unseen = todo.filter(s => !ctx.left[s.id]).length;
  log('Group email: ' + many(todo.length, 'send', 'sends') + ', ' + c.sent + ' sent, ' + c.failed + ' failed, ' + waiting + ' waiting, ' + reads() + ' reads.');
  if (c.copies) log('Copies to the church office: ' + c.copies + '.');
  if (c.noOffice) log('Waiting for the church office’s own email address: ' + many(c.noOffice, 'send', 'sends') + ' by a Roster coordinator. Put it in Church & Trellis under Settings → Templates, Church email address.');
  if (c.noCopy) log('Gmail refused the church office’s copy, so nothing went to the group: ' + many(c.noCopy, 'send', 'sends') + '. It waits. Check the Church email address in Settings → Templates; if that is right, Gmail may not take the attachment.');
  if (c.badFile) log('Stopped, because the attachment isn’t what the send says: ' + many(c.badFile, 'send', 'sends') + '.');
  if (c.aside) log('Set aside, because Gmail turned away its first ' + AWAY + ' emails again: ' + many(c.aside, 'send', 'sends') + '. Nothing more of it goes. The robot went on with the sends behind it.');
  if (c.bad) log('Left alone, because something in it isn’t in order: ' + many(c.bad, 'send', 'sends') + '.');
  if (unseen) log('Not looked at in this run: ' + many(unseen, 'send', 'sends') + '.');
  if (mail === 'refused') log('Gmail refused the robot’s sign-in, so nothing was sent. Check the secrets GMAIL_USER (the church’s Gmail address) and GMAIL_APP_PASSWORD (an app password, not the Gmail password itself).');
  if (mail === 'down') log('Gmail didn’t answer the sign-in check, so nothing was sent. It is tried again at the next run.');
  if (ctx.end === 'away') log('Gmail turned away ' + AWAY + ' emails in a row, each for a reason of its own, so the run stopped. Only the people whose emails were turned away are marked as not sent; the rest still waits.');
  if (ctx.end === 'day') log('Gmail takes no more email from this account for now. The rest goes from tomorrow.');
  if (ctx.end === 'now') log('Gmail stopped answering, or refused the sign-in, so the run ended. The rest goes at the next run.');
  if (ctx.end === 'time') log('The run ended after ' + MINUTES + ' minutes. The rest goes at the next run.');
  if (c.trouble) log('Trouble: ' + c.trouble + '.');
  // A failing run tells the owner (GitHub emails them). Gmail not answering waits for the next run, unless a person started this one
  if (c.trouble || c.bad || c.aside || c.noCopy || mail === 'refused' || ctx.end === 'away' || ctx.end === 'now' || ctx.end === 'day' || (mail === 'down' && process.env.GITHUB_EVENT_NAME === 'workflow_dispatch')) process.exitCode = 1;
}

if (require.main === module) main().catch(e => { log('Robot error: ' + safe(e)); process.exit(1); });
module.exports = { churchId, linksWork, gmailStop, passing, attachment };
