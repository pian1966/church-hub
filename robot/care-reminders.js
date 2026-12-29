/*
 * Church & Trellis – the pastoral care reminder robot (docs/PASTORAL-VISITS-PLAN.md section 9; the brief:
 * docs/architecture/handover/visits-robot-opus.md; set up: docs/ROSTER-REMINDERS.md "Pastoral care reminders").
 * Runs every hour as the second step of the roster reminders workflow (.github/workflows/roster-reminders.yml), with the same sign-in
 * and the same Gmail secrets. It sends email, and a phone notification before it: each person's own app writes their care reminders in
 * Messages (Store.careTick), so the two can never send the same thing. No SMS in this build.
 *
 * Each run, in order:
 *   1. signs in and reads the church's settings; stops while the Pastoral care app is off or Settings → Reminders → Pastoral care
 *      (careRemindOn) is off;
 *   2. every hour, at any hour (quiet hours never hold these back): lists the flags still open (careFlags, open == true) and tells the
 *      people who must act that something is waiting – a concern: every pastor; a concern about a minister: the concern contacts who are
 *      not pastors, never a pastor; a referral: the coordinator, the deputy and the Rector (Visits.flagTo). No name, no initials, no detail;
 *   3. once a day, at 07:00 or later and outside the church's quiet hours (Settings → Reminders, rosterConfig/main), when it hasn't
 *      already today (careSent/{month}.day): lists the timetables (careDue) and works out what is due today or in the last 2 days and
 *      hasn't gone (Visits.robotDue) – except the two that say "tomorrow" (help, pray), which are never sent late – one email for each
 *      person, initials only;
 *   4. for each person: writes which timetable it is about on their copy of an address (remindTo/{person}: forTurn 'care_<timetable>',
 *      forAt the server's time) and opens it – one address at a time, never a list; the rules open it only while that timetable names
 *      them, for 10 minutes, and only while the copy still matches People and their choices (never for someone who has left or died);
 *   5. claims before sending: adds the keys to careSent/{month}.sent in a write that holds only if the note hasn't changed since it was
 *      read, so a second run that read the same note is refused and sends nothing;
 *   6. sends one email for that person (Gmail with an app password), in their language, from the church's name; a failure is noted
 *      (careSent fail) and counted;
 *      Just before that email, a phone notification (step push-care; settings.push.on, and the secret PUSH_KEY that belongs to the church's
 *      key; without either, none of this happens and not one read is added): opens that one person's devices (pushTo, after the claim, so
 *      never those of someone whose address the rules refuse) and, when they have one and want pastoral care on it, sends the letter c, which every phone shows as
 *      "Something is waiting for you" (sw.js). One for each person in a run. The email goes whatever became of it. In the church's quiet
 *      hours a flag is emailed at once as ever, but its notification waits: held_<key> on careSent, in the write of the claim, and taken off again
 *      before it is sent, at the first run after quiet hours, only while the flag is still open and still theirs (their address isn't opened
 *      again then: someone recorded as left or died in the night has no devices any more, the app takes them off – step push-leavers). If the
 *      quiet hours can't be read, the email goes all the same and the notification waits;
 *   7. notes that today's reminders went, deletes its own notes more than 2 months old, and writes counts only to robotStatus/care.
 * It reads nothing else: never the care list, visits, notes, needs, referrals, returns, the team, rounds, counts, reports, People or
 * anyone's messages (the rules refuse each of them; tests/care-reminders.test.js checks it never asks).
 *
 * The repository is public, so the log shows counts only: never names, initials, addresses, dates or ids.
 *
 * Env: ROBOT_EMAIL, ROBOT_PASSWORD; GMAIL_USER, GMAIL_APP_PASSWORD; optional PUSH_KEY (docs/PUSH-SETUP.md), MAIL_FROM_NAME (default: the church's name), SITE_URL.
 *      Without the Gmail secrets nothing is claimed or sent: the log counts what waited, and nothing breaks.
 *      For tests: AUTH_URL, FS_URL (stand-in servers), FIREBASE_CONFIG_FILE, FAKE_MAIL=<file> (FAKE_MAIL_SIGNIN=fail or down), NOW
 *      (milliseconds), PUSH_URL, PUSH_PAUSE (robot/push-send.js). GITHUB_EVENT_NAME, STARTED_BY: a run started by hand (Kit.byHand) checks the Gmail sign-in even while off.
 */
'use strict';
const Kit = require('./remind-kit.js');
const { SITE, signIn, getDoc, query, all, fieldFilter, commit, docName, setFields, refused, language, words, sendMail, mailSignIn, safe, toValue } = Kit;
const Remind = require('../js/remind.js');
const Visits = require('../js/visits.js');
const Push = require('../js/push.js');
const PushSend = require('./push-send.js');
const log = (...a) => console.log(...a);

const BACK_DAYS = 2, FLAG_DAYS = 31, KEEP_MONTHS = 2, FROM_HOUR = 7;
const NUDGE_MINUTES = 5;   // a run spends no longer than this on notifications: a service that doesn't answer never holds up the emails
const HELD = 'held_';      // careSent: a flag's notification that waits for the end of quiet hours
// The order lines appear in an email; flags first. A flag about a minister reads exactly like any other concern.
const ORDER = ['f_concern', 'f_ref', 'visit', 'late', 'record', 'late3', 'contact', 'pray', 'help', 'list', 'round', 'return', 'check'];

const addMonths = (ym, n) => { const y = +ym.slice(0, 4), m = +ym.slice(5, 7) - 1 + n, yy = y + Math.floor(m / 12), mm = ((m % 12) + 12) % 12; return yy + '-' + String(mm + 1).padStart(2, '0'); };

/* ---------- the words (the app's own, js/i18n/visits.js and common.js, in each person's language) ---------- */
/** The day of the week, short ("Tue"), in the person's language. */
function weekday(iso, lang) {
  const I = Kit.i18n(), code = language(lang), was = I.get(); I.set(code);
  const s = I.dow()[new Date(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10))).getUTCDay()];
  I.set(was); return s;
}
/**
 * What one person is told: { subject, text }. lines: [{ code, ini, day }] (flags: code 'f_concern' or 'f_ref'); week: [{ ini, day }] for
 * "Your visits this week". Initials and days of the week only – never a name, a place, a care level or a reason (the sentences are
 * Visits.sentence's, which are tested for that). Returns null when there is nothing to say (a Monday with no visits this week).
 */
function texts(lines, week, copy, church, lang) {
  const T = words(lang), out = [];
  ORDER.forEach(code => {
    const mine = lines.filter(l => l.code === code); if (!mine.length) return;
    if (code === 'f_concern') return out.push(T('A concern is waiting for you in Church & Trellis.'));
    if (code === 'f_ref') return out.push(T('Someone has asked the church to make contact with a person. Please open Church & Trellis.'));
    let inis;
    if (code === 'visit') { if (!(week || []).length) return; inis = week.map(w => w.ini + ' (' + weekday(w.day, lang) + ')'); }
    else inis = mine.map(l => l.ini || '–').filter((x, i, a) => a.indexOf(x) === i);
    if (code === 'list') return out.push(T('This week’s list is ready.'));   // the app's own words name the care levels: never in an email
    const s = Visits.sentence(code, inis);
    if (s.text) out.push(T(s.text, { list: s.list }));
  });
  if (!out.length) return null;
  const subject = T('Reminder: {title}', { title: T('Pastoral care') }) + (church ? ' – ' + church : '');
  const text = (copy.name ? T('Dear {name},', { name: copy.name }) + '\n\n' : '') + out.join('\n') + '\n\n' + T('Please open Church & Trellis for the details.') + '\n' + SITE +
    '\n\n' + (church || '') + '\n\n' + T('You are getting this email because you help with pastoral care at church. If you no longer want these emails, please tell the church office.');
  return { subject, text };
}

/* ---------- the copy of an address, the claim, the email ---------- */
/** Write which timetable it is about on the person's copy, then open it (within 10 minutes). Tries each timetable that names them
 *  (their own first). null when it is missing, out of date, or they have left or died (the rules refuse it). */
async function openCopy(pid, tids, c) {
  for (const tid of tids) {
    try {
      await commit([{ update: { name: docName('remindTo/' + pid), fields: { forTurn: toValue('care_' + tid) } }, updateMask: { fieldPaths: ['forTurn'] },
        updateTransforms: [{ fieldPath: 'forAt', setToServerValue: 'REQUEST_TIME' }], currentDocument: { exists: true } }]);
    } catch (e) { if (!refused(e)) throw e; continue; }
    try { const copy = await getDoc('remindTo/' + pid); if (!copy) { c.noCopy++; return null; } return copy; }
    catch (e) { if (e.status !== 403) throw e; c.staleCopy++; return null; }   // no longer matches People or their choices, or they have gone
  }
  c.noCopy++; return null;
}
/** This month's note (careSent/{month}), as last read: { data, at } – at '' when there is none yet. */
async function readNote(ym) { const d = await getDoc('careSent/' + ym); return d ? { data: d, at: d._updateTime || '' } : { data: {}, at: '' }; }
function stopOn(e, c) { c.stopped = e && e.status ? e.status : 'no answer'; c.stoppedQuota = !!(e && (e.status === 429 || e.code === 'RESOURCE_EXHAUSTED')); }
/**
 * Claim these keys on this month's note before sending. Returns the keys this run claimed now ([] when another run had them all), or
 * null when it could not (refused twice, or the database's answer was lost and reading it back did not show the claim). A write that
 * fails with anything but a refusal stops the claiming (ctx.c.stopped); if reading the note back shows the claim landed, it counts.
 * Each key is stored with this run's own mark (ctx.mark, the run's start time in milliseconds), so the read-back accepts a key only when
 * it holds this run's mark – never another run's claim of the same key. Everywhere else any value counts as "already sent" (older notes
 * hold 1). hold: note too, in the same write, that their notification waits for the end of quiet hours.
 */
async function claim(ctx, keys, hold) {
  const c = ctx.c;
  for (let attempt = 0; attempt < 2; attempt++) {
    const cur = ctx.note, sent = Object.assign({}, cur.data.sent || {}), fresh = keys.filter(k => !sent[k] && !ctx.lastKeys[k]);
    if (!fresh.length) return [];
    fresh.forEach(k => { sent[k] = ctx.mark; if (hold) sent[HELD + k] = ctx.mark; });
    try {
      const times = await commit([setFields('careSent/' + ctx.ym, { sent }, cur.at)]);
      ctx.note = { data: Object.assign({}, cur.data, { sent }), at: times[0] || '' };
      return fresh;
    } catch (e) {
      if (!refused(e)) {
        stopOn(e, c);   // the write may have been made and only its answer lost: read the note back once
        try {
          const back = await readNote(ctx.ym), got = back.data.sent || {};
          if (fresh.every(k => got[k] === ctx.mark)) { ctx.note = back; c.lostAnswer++; return fresh; }   // this run's own claim landed
          if (fresh.some(k => got[k])) c.claimRefused++;   // another run's mark: it is theirs to send, never twice
        }
        catch (e2) { c.maybeClaimed++; }
        return null;
      }
      ctx.note = await readNote(ctx.ym);   // refused: another run wrote the note since it was read; look again, once
    }
  }
  return null;
}

/* ---------- the phone notification before the email (step push-care) ---------- */
/** The church's quiet hours now? Read once a run, and only when it is asked. */
async function quietNow(ctx) {
  if (ctx.rc === undefined) ctx.rc = (await getDoc('rosterConfig/main')) || {};
  return Remind.quiet(ctx.now, Remind.settings(ctx.rc));
}
/**
 * One signal to this person's devices, once a run: the letter c and nothing else. Only after a claim. Never throws: whatever happens here,
 * the email that was claimed still goes (database trouble stops the claiming after it, as anywhere else).
 */
async function nudge(ctx, pid) {
  const c = ctx.c;
  if (!ctx.push || ctx.told[pid] || Date.now() - ctx.mark > NUDGE_MINUTES * 6e4) return;
  ctx.told[pid] = true;
  let rec; try { rec = await getDoc('pushTo/' + pid); }
  catch (e) { if (e.status === 403) { ctx.push = null; ctx.pushWhy = 'refused'; } else stopOn(e, c); return; }   // refused: the rules aren't published yet
  if (!rec || !Push.wants(rec, 'c')) return;
  const got = await ctx.push(rec, 'c').catch(() => ({ how: 'failed', dead: [] }));
  if (got.how === 'sent') c.nudged++; else if (got.how !== 'none') c.nudgeFailed++;
  if (got.dead.length) { try { c.devicesOff += await PushSend.takeOff(rec, got.dead); } catch (e) { stopOn(e, c); } }
}
/** Take the held notifications of these keys off this month's note, before they are sent: true only for the run that did it. */
async function release(ctx, keys) {
  for (let attempt = 0; attempt < 2; attempt++) {
    const cur = ctx.note, sent = Object.assign({}, cur.data.sent || {}), mine = keys.filter(k => sent[HELD + k]);
    if (!mine.length) return false;
    mine.forEach(k => { delete sent[HELD + k]; });
    try { const t = await commit([setFields('careSent/' + ctx.ym, { sent }, cur.at)]); ctx.note = { data: Object.assign({}, cur.data, { sent }), at: t[0] || '' }; return true; }
    catch (e) { if (!refused(e)) throw e; }
    ctx.note = await readNote(ctx.ym);
  }
  return false;
}

/** Can email go? The secrets are there and Gmail accepts the sign-in (checked once a run, before anything is claimed). */
async function mailReady(ctx) {
  if (!ctx.mailOk) return false;
  if (ctx.check === undefined) ctx.check = await mailSignIn();
  return ctx.check === 'ok';
}
/**
 * One email for each person in `who` ({ person: { tids: [timetables that name them], lines: [{ code, ini, day, key }], week } }): open
 * their copy, claim, nudge their phone, send. Stops claiming at database trouble; what was claimed is still sent.
 */
async function deliver(ctx, who) {
  const c = ctx.c, failed = [];
  for (const pid of Object.keys(who)) {
    if (c.stopped) break;
    const p = who[pid], keys = p.lines.map(l => l.key);
    if (!(await mailReady(ctx))) { c.mailWaiting++; continue; }   // not set up, or Gmail's sign-in failed: nothing claimed
    if (!texts(p.lines, p.week, {}, '', 'en')) {   // nothing to say (a Monday with no visits this week): noted, so it isn't tried again, and no address opened
      try { if (await claim(ctx, keys)) c.nothingToSay++; } catch (e) { stopOn(e, c); break; }
      continue;
    }
    let copy;
    try { copy = await openCopy(pid, p.tids, c); } catch (e) { stopOn(e, c); break; }
    if (!copy) continue;
    if (!copy.email) { c.noWay++; continue; }   // a copy with a mobile number only: no SMS in this build
    let got, hold = false;
    if (ctx.push) { try { hold = await quietNow(ctx); } catch (e) { hold = true; } }   // the quiet hours can't be read: the email goes as ever, the notification waits
    try { got = await claim(ctx, keys, hold); } catch (e) { stopOn(e, c); break; }
    if (got === null) { if (!c.stopped) c.claimRefused++; continue; }
    if (!got.length) { c.claimRefused++; continue; }   // another run claimed them: never twice
    const lines = p.lines.filter(l => got.indexOf(l.key) >= 0), msg = texts(lines, p.week, copy, ctx.church, copy.lang);
    if (!msg) { c.nothingToSay++; continue; }   // what was left after another run's claim has nothing to say
    if (!hold) await nudge(ctx, pid);
    try { await sendMail(copy.email, msg.subject, msg.text, ctx.fromName); c.sentMail++; if (lines.some(l => /^f_/.test(l.code))) c.flagMail++; }
    catch (e) { c.failed++; failed.push(...got); }
  }
  if (failed.length) {   // noted on this month's note (Church health can count them); never lose the counts over it
    try { const fail = (ctx.note.data.fail || []).concat(failed).slice(-500); const t = await commit([setFields('careSent/' + ctx.ym, { fail }, ctx.note.at)]); ctx.note = { data: Object.assign({}, ctx.note.data, { fail }), at: t[0] || '' }; }
    catch (e) { c.failNoteRefused++; }
  }
}

/* ---------- each run ---------- */
async function main() {
  if (!process.env.ROBOT_EMAIL || !process.env.ROBOT_PASSWORD) { log('The robot has no Church & Trellis sign-in yet (ROBOT_EMAIL, ROBOT_PASSWORD) – nothing to do. See docs/ROSTER-REMINDERS.md.'); return; }
  const now = process.env.NOW ? +process.env.NOW : Date.now();
  const c = { flags: 0, flagMail: 0, sentMail: 0, failed: 0, noCopy: 0, staleCopy: 0, noWay: 0, mailWaiting: 0, claimRefused: 0, nothingToSay: 0,
    maybeClaimed: 0, lostAnswer: 0, failNoteRefused: 0, tidied: 0, due: 0, stopped: 0, stoppedQuota: false,
    nudged: 0, nudgeFailed: 0, devicesOff: 0 };
  await signIn();
  // 1. The church's settings
  const st = (await getDoc('settings/church')) || {};
  const loc = Remind.local(now), today = loc.date, ym = today.slice(0, 7);
  const church = String(st.churchName || '');
  const ctx = { c, st, today, ym, church, fromName: process.env.MAIL_FROM_NAME || church || 'Church & Trellis', lastKeys: {}, mark: Date.now(),
    mailOk: !!(process.env.FAKE_MAIL || (process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD)), check: undefined, note: null, now, rc: undefined, push: null, pushWhy: '', told: {} };
  const byHand = Kit.byHand();
  if (byHand && ctx.mailOk) await mailReady(ctx);
  let dayDone = false;
  // Phone notifications: switched on, and the secret belongs to the church's key. Otherwise ctx.push stays null and the run is what it was
  const pushSet = Push.settings(st);
  if (pushSet.on && (st.modules || {}).messages !== false) {
    const k = PushSend.churchKey(process.env.PUSH_KEY, pushSet.key);
    if (k.ok) ctx.push = PushSend.sender(k, now); else ctx.pushWhy = k.why;
  }
  const finish = async (why) => {
    const status = { lastRun: new Date(now).toISOString(), sentMail: c.sentMail, failed: c.failed, noCopy: c.noCopy + c.staleCopy, flags: c.flags, mailWaiting: c.mailWaiting,
      reads: Kit.reads(), state: why };
    if (ctx.push || ctx.pushWhy === 'refused') Object.assign(status, { nudged: c.nudged, nudgeFailed: c.nudgeFailed, devicesOff: c.devicesOff });
    await commit([setFields('robotStatus/care', status)]).catch(e => log('Couldn’t record the run: ' + safe(e)));
    log('Pastoral care reminders (' + why + '): ' + c.sentMail + ' emails sent (' + c.flagMail + ' about something waiting), ' + c.failed + ' failed; ' +
      (c.noCopy + c.staleCopy) + ' copies of an address missing or out of date (' + c.staleCopy + ' out of date); ' + c.flags + ' flags open' + (dayDone ? '; today’s reminders done' : '') + '.');
    if (ctx.push) log('Phone notifications: ' + c.nudged + (c.nudged === 1 ? ' person' : ' people') + ' nudged, ' + c.nudgeFailed + ' not reached; ' + c.devicesOff + (c.devicesOff === 1 ? ' device' : ' devices') + ' taken off.');
    else if (ctx.pushWhy && ctx.pushWhy !== 'missing') log('Phone notifications: nobody is nudged (' + (ctx.pushWhy === 'refused' ? 'the robot may not look at people’s devices yet: are the latest rules published?' : 'the secret PUSH_KEY isn’t the church’s key') + '). The emails go as ever. See docs/PUSH-SETUP.md.');
    if (ctx.check === 'refused') log('Gmail refused the robot’s sign-in, so no email was sent. Check the secrets GMAIL_USER (the church’s Gmail address) and GMAIL_APP_PASSWORD (an app password, not the Gmail password itself).');
    else if (ctx.check === 'down') log('Gmail didn’t answer the sign-in check, so no email was sent this run. It is tried again at the next run.');
    else if (ctx.check === 'ok' && byHand) log('Gmail sign-in: it works.');
    if (c.stopped) log('The run stopped early: ' + (c.stoppedQuota ? 'the database’s daily allowance is used up' : 'the database didn’t answer') + ' (' + (typeof c.stopped === 'number' ? 'HTTP ' + c.stopped : 'no answer') + '). ' +
      'What it had already claimed was sent (or noted as failed); the rest goes at the next run.');
    const extra = [];
    if (c.mailWaiting) extra.push(c.mailWaiting + ' ' + (ctx.check === 'refused' ? 'waiting for the Gmail sign-in to work (GMAIL_USER, GMAIL_APP_PASSWORD)' : ctx.check === 'down' ? 'waiting for Gmail to answer' : 'waiting for email to be set up (GMAIL_USER, GMAIL_APP_PASSWORD)'));
    if (c.claimRefused) extra.push(c.claimRefused + ' already claimed (not sent twice)');
    if (c.noWay) extra.push(c.noWay + ' with no email address');
    if (c.nothingToSay) extra.push(c.nothingToSay + ' with nothing to say today');
    if (c.lostAnswer) extra.push(c.lostAnswer + ' claimed although the database’s answer was lost (sent)');
    if (c.maybeClaimed) extra.push(c.maybeClaimed + (c.maybeClaimed === 1 ? ' reminder' : ' reminders') + ' may have been claimed but not sent');
    if (c.failNoteRefused) extra.push('the failures couldn’t be noted');
    if (c.tidied) extra.push(c.tidied + (c.tidied === 1 ? ' old note deleted' : ' old notes deleted'));
    if (extra.length) log('Also: ' + extra.join('; ') + '.');
    // About the settings, never about what is waiting: printed on every run with reminders on while the list is missing, whatever flags
    // are open (the log is public, and so is this code – a line that came only with one kind of flag would tell what is waiting)
    if (ctx.noPastors) log('The list of pastors isn’t in Settings yet: an Administrator needs to open Church & Trellis once.');
    log('Database reads this run: about ' + Kit.reads() + '.');
    if ((c.failed && !c.sentMail) || c.stopped || ctx.check === 'refused' || (byHand && ctx.check === 'down')) process.exitCode = 1;
  };
  if ((st.modules || {}).visits !== true) return finish('Pastoral care is switched off');
  if (st.careRemindOn !== true) return finish('pastoral care reminders are off');
  ctx.noPastors = !(Array.isArray(st.ministers) && st.ministers.length);   // Administrators' apps keep it (settings.ministers)

  // 2. Flags, every hour, at any hour
  const since = new Date(now - FLAG_DAYS * 864e5).toISOString();
  const flags = (await query('careFlags', [fieldFilter('open', 'EQUAL', { booleanValue: true })]))
    .filter(f => f.open === true && !f.doneAt && ['concern', 'minister', 'ref'].indexOf(f.kind) >= 0 && String(f.at || '') >= since);   // older ones were told when they came (notes kept 2 months)
  c.flags = flags.length;
  ctx.note = await readNote(ym);
  const lastOf = async () => { if (ctx.lastRead) return; ctx.lastRead = true; const l = await readNote(addMonths(ym, -1)); Object.keys(l.data.sent || {}).forEach(k => { ctx.lastKeys[k] = 1; }); };
  if (flags.length) {
    await lastOf();
    const who = {}, held = {}, have = Object.assign({}, ctx.lastKeys, ctx.note.data.sent || {});
    flags.forEach(f => {
      const to = Visits.flagTo(f.kind, st);
      to.forEach(pid => {
        const key = 'flag_' + f.id + '_' + pid;
        if (ctx.push && (ctx.note.data.sent || {})[HELD + key]) (held[pid] = held[pid] || []).push(key);
        if (have[key]) return;
        const p = who[pid] = who[pid] || { tids: ['_church'], lines: [], week: [] };
        p.lines.push({ code: f.kind === 'ref' ? 'f_ref' : 'f_concern', key });
      });
    });
    // Notifications that waited for the end of quiet hours (their emails went at once)
    if (Object.keys(held).length) {
      let wait = true; try { wait = await quietNow(ctx); } catch (e) { /* the quiet hours can't be read: they wait on, and no email waits for them */ }
      try { if (!wait) for (const pid of Object.keys(held)) { if (c.stopped) break; if (await release(ctx, held[pid])) await nudge(ctx, pid); } }
      catch (e) { stopOn(e, c); }
    }
    await deliver(ctx, who);
  }

  // 3. The day's reminders, once a day: from 07:00, outside quiet hours, not yet today
  if (c.stopped) return finish('stopped early');
  if (loc.min < FROM_HOUR * 60) return finish('flags only (before 07:00)');
  if (ctx.note.data.day === today) { dayDone = true; return finish('flags only (today’s reminders went already)'); }
  if (await quietNow(ctx)) return finish('flags only (quiet hours)');
  await lastOf();
  const tables = await all('careDue');
  const sentKeys = Object.keys(ctx.note.data.sent || {}).concat(Object.keys(ctx.lastKeys));
  const due = Visits.robotDue(tables, sentKeys, today, BACK_DAYS), monday = Visits.mondayOf(today), who = {};
  Object.keys(due).forEach(pid => {
    const items = due[pid]; c.due += items.length;
    const tids = items.map(x => x.t).filter((t, i, a) => a.indexOf(t) === i).sort((a, b) => (b === 'u_' + pid) - (a === 'u_' + pid));
    who[pid] = { tids, lines: items.map(x => ({ code: x.code, ini: x.ini, day: x.day, key: x.key })), week: items.some(x => x.code === 'visit') ? Visits.visitWeek(pid, tables, monday) : [] };
  });
  await deliver(ctx, who);
  // 4. Today is done (not after database trouble, nor while Gmail's sign-in fails: the next run tries again); old notes go
  if (!c.stopped && ctx.check !== 'refused' && ctx.check !== 'down') {
    try { const t = await commit([setFields('careSent/' + ym, { day: today }, ctx.note.at)]); ctx.note = { data: Object.assign({}, ctx.note.data, { day: today }), at: t[0] || '' }; dayDone = true; }
    catch (e) { if (!refused(e)) stopOn(e, c); }
    for (let n = KEEP_MONTHS + 1; n <= KEEP_MONTHS + 2 && !c.stopped; n++) {   // more than 2 months old: by its id, without reading; only one that is there is deleted (and counted)
      try { await commit([{ delete: docName('careSent/' + addMonths(ym, -n)), currentDocument: { exists: true } }]); c.tidied++; } catch (e) { if (!refused(e)) stopOn(e, c); }
    }
  }
  return finish(c.stopped ? 'stopped early' : 'reminders are on');
}

if (require.main === module) main().catch(e => { console.log('Robot error: ' + safe(e)); process.exit(1); });
module.exports = { texts, weekday, addMonths, ORDER };
