/*
 * Church & Trellis – the robot that tells people's phones that a message has come (step push-robot; for the owner: docs/PUSH-SETUP.md; what the rules
 * allow: docs/architecture/handover/push-robot-opus.md). GitHub Actions, .github/workflows/push.yml, every 10 minutes from 07:00 to 20:00 church time.
 *
 * Whoever sends a message in the app leaves a note beside it, pushQueue/{the message's id} = { to: [record numbers], due: from when it may be seen
 * (0: at once), at: the server's time }. No words, and not who sent it. This robot never reads a message. Each run, in order:
 *   1. without the secret PUSH_KEY, or outside 07:00 to 20:00: stops, having read nothing;
 *   2. asks for one note that may be seen now. None (nearly always): one read, and it is done;
 *   3. reads the church's settings and quiet hours. Notifications off, quiet hours, or a key that isn't the church's: the notes stay where they are;
 *   4. reads the notes (at most 200; the rest is the next run's). One more than a day old is deleted, and nobody is nudged for it;
 *   5. opens the devices (pushTo) of the people those notes name, 30 a question. A note that names nobody is a message to the church office: its people are
 *      settings.officeReaders, the Administrators and Pastors, who alone may read it (toWhom); already read in step 3, so no read more;
 *   6. oldest note first: nudges each person who has a device, wants this kind (messages, or pastoral care: Push.kindOf) and whose app was not already
 *      open when the message came (Push.skipped). One nudge for each person in a run, however many messages. Then deletes the note, at once: after
 *      sending, never before. A run that breaks off between the two nudges that one note's people again: a second fixed sentence, never a lost one.
 *      (Before the first nudge it writes a line in robotStatus/push: a database that takes no writes stops the run there.)
 *      A note stays for the next run only when nobody at all got its nudge and a notification service was busy;
 *   7. takes devices that no longer accept off their owner's record, and writes counts to robotStatus/push.
 * Runs never overlap (the workflow's concurrency group), so two that follow closely find the notes already gone.
 *
 * Someone who has left or died: nothing this robot may read says so. Their devices go when it is recorded (js/store.js pushGone).
 *
 * The repository is public, so the log shows counts only: never a name, a record number, an address, a time or which kind of message.
 *
 * Env: ROBOT_EMAIL, ROBOT_PASSWORD (its Church & Trellis sign-in), PUSH_KEY. GITHUB_EVENT_NAME, STARTED_BY: Kit.byHand – a run by hand says whether the
 *      key works. For tests: AUTH_URL, FS_URL, PUSH_URL (stand-in servers), PUSH_PAUSE, FIREBASE_CONFIG_FILE, NOW (milliseconds).
 */
'use strict';
const Kit = require('./remind-kit.js');
const { signIn, getDoc, fieldFilter, query, byIds, commit, docName, setFields, refused, safe, toValue } = Kit;
const PushSend = require('./push-send.js');
const Push = require('../js/push.js');
const Remind = require('../js/remind.js');
const log = (...a) => console.log(...a);

const FROM = 7 * 60, TO = 20 * 60;         // church time, minutes after midnight
const DAY = 864e5, MOST = 200, TOGETHER = 10, MINUTES = 7;
const many = (n, one, more) => n + ' ' + (n === 1 ? one : more || one + 's');

/** When a note's message could first be seen. */
const seenFrom = (n) => Math.max(Remind.msOf(n.at), typeof n.due === 'number' ? n.due : 0);

/** The record numbers a note is for. A note with nobody in it is a message to the church office (the rules allow no other message an empty list): then those who
 *  may read such a message, the Administrators and Pastors as their apps keep them in Settings (readers: settings.officeReaders); no such list, nobody. A list with
 *  people in it is never added to. Anything that is no record number is left out: one would make the database refuse the whole question. */
function toWhom(note, readers) {
  const to = Array.isArray(note.to) ? note.to : null, list = to && !to.length ? readers : to;
  return Array.from(new Set(Array.isArray(list) ? list : [])).filter(x => typeof x === 'string' && /^[A-Za-z0-9_-]{1,100}$/.test(x));
}

/** Delete a note, trying up to three times: one that stays is nudged for again. */
async function drop(id) {
  for (let i = 0; ; i++) {
    try { await commit([{ delete: docName('pushQueue/' + id) }]); return; }
    catch (e) { if (i === 2 || refused(e)) throw e; await new Promise(r => setTimeout(r, process.env.PUSH_PAUSE ? +process.env.PUSH_PAUSE : 1000)); }
  }
}

async function main() {
  const now = process.env.NOW ? +process.env.NOW : Date.now(), byHand = Kit.byHand(), clock = Remind.local(now), started = Date.now();
  if (!process.env.ROBOT_EMAIL || !process.env.ROBOT_PASSWORD) return log('The robot has no Church & Trellis sign-in yet (ROBOT_EMAIL, ROBOT_PASSWORD) – nothing to do. See docs/PUSH-SETUP.md.');
  if (!String(process.env.PUSH_KEY || '').trim()) return log('Phone notifications aren’t set up: the secret PUSH_KEY isn’t there. Nothing read, nothing sent. See docs/PUSH-SETUP.md.');
  if (!byHand && (clock.min < FROM || clock.min > TO)) return log('Phone notifications: between 20:00 and 07:00 nothing is looked at.');
  // Something wrong turns a run red only once a day (the first of the 10 o'clock hour) or by hand: 78 runs a day, and GitHub emails the owner for each red one
  const loud = () => { if (byHand || (clock.min >= 600 && clock.min < 610)) process.exitCode = 1; };
  const c = { people: 0, failed: 0, seen: 0, off: 0, done: 0, old: 0, kept: 0 };
  let stopped = '';
  // The record is written when there was work, and otherwise once an hour: enough to see that the robot runs
  const finish = async (why, work) => {
    if (work || byHand || clock.min % 60 < 10) {
      const status = { lastRun: new Date(now).toISOString(), state: why, waiting: c.kept };
      if (work) Object.assign(status, { lastWork: status.lastRun, nudged: c.people, nudgeFailed: c.failed, devicesOff: c.off, tooOld: c.old, reads: Kit.reads() });
      await commit([setFields('robotStatus/push', status)]).catch(e => log('Couldn’t record the run: ' + safe(e)));
    }
    log('Phone notifications (' + why + '): ' + many(c.people, 'person', 'people') + ' nudged, ' + c.failed + ' not reached, ' + c.seen + ' had the message open already; ' + many(c.off, 'device') + ' taken off; ' +
      many(c.done, 'note') + ' done, ' + c.old + ' too old, ' + c.kept + ' kept for the next run.');
    if (stopped) { log('The run stopped early: ' + stopped + '. The rest goes at the next run.'); loud(); }
    log('Database reads this run: about ' + Kit.reads() + '.');
  };
  const trouble = (e) => { if (!e.status) throw e; stopped = e.status === 429 ? 'the database’s daily allowance is used up' : e.status === 403 ? 'the database refused the robot (are the latest rules published?)' : 'the database didn’t answer (HTTP ' + e.status + ')'; };

  try { await signIn(); } catch (e) { log(safe(e)); return loud(); }
  const ready = [fieldFilter('due', 'LESS_THAN_OR_EQUAL', toValue(now))];
  let list = [];
  try {
    list = await query('pushQueue', ready, 1);
    if (!list.length && !byHand) return finish('nothing waiting');
    const st = (await getDoc('settings/church')) || {}, set = Push.settings(st), cfg = Remind.settings(await getDoc('rosterConfig/main'));
    const on = set.on && (st.modules || {}).messages !== false, key = PushSend.churchKey(process.env.PUSH_KEY, set.key);
    if (set.key && !key.ok) {
      log(key.why === 'other' ? 'The secret PUSH_KEY belongs to another key than the one in Settings, so nobody is nudged. See docs/PUSH-SETUP.md.' : 'The secret PUSH_KEY isn’t a key (43 letters, copied whole). See docs/PUSH-SETUP.md.');
      loud();
    } else if (byHand) log(set.key ? 'The key PUSH_KEY: it works.' : 'There is no key in Settings yet. See docs/PUSH-SETUP.md.');
    if (!list.length) return finish('nothing waiting');
    if (!on) {
      // Nothing while they are off. Notes left from before go once they are a day old (looked at once an hour)
      if (clock.min % 60 < 10) for (const n of await query('pushQueue', ready, MOST)) if (now - seenFrom(n) > DAY) { await drop(n.id); c.old++; }
      return finish('notifications are off', c.old > 0);
    }
    if (Remind.quiet(now, cfg)) return finish('quiet hours');
    if (!key.ok) return finish('the key is wrong');

    if (list.length) list = await query('pushQueue', ready, MOST);
    list.sort((a, b) => seenFrom(a) - seenFrom(b));
    const fresh = [];
    for (const n of list) { if (now - seenFrom(n) > DAY) { await drop(n.id); c.old++; } else fresh.push(n); }
    const phones = {}, told = {}, deliver = PushSend.sender(key, now), people = (n) => toWhom(n, st.officeReaders);
    (await byIds('pushTo', [].concat(...fresh.map(people)), true)).forEach(d => { phones[d.id] = d; d.dead = PushSend.devices(d, now).drop; });   // not confirmed for 12 months: off, without a word
    c.kept = fresh.length;
    // Before the first nudge: does the database take a write at all? If not, no note could be deleted either, and its people would be nudged again and again
    if (Object.keys(phones).length) await commit([setFields('robotStatus/push', { state: 'sending' })]);
    for (const n of fresh) {
      if (Date.now() - started > MINUTES * 6e4) break;   // the rest waits for the next run
      const kind = Push.kindOf(n.id), from = seenFrom(n), hows = [], go = [];
      people(n).forEach(pid => {
        const rec = phones[pid]; if (!rec || !Push.wants(rec, kind)) return;
        if (told[pid]) return hows.push(told[pid]);
        if (!PushSend.devices(rec, now).use.length) return;
        if (Push.skipped(from, Remind.msOf(rec.seen))) { c.seen++; return; }
        go.push(pid);
      });
      for (let i = 0; i < go.length; i += TOGETHER) {
        await Promise.all(go.slice(i, i + TOGETHER).map(async pid => {
          const got = await deliver(phones[pid], kind);
          told[pid] = got.how; hows.push(got.how); if (got.how === 'sent') c.people++; else c.failed++;
          phones[pid].dead = got.dead;
        }));
      }
      if (hows.indexOf('later') >= 0 && hows.indexOf('sent') < 0) continue;   // nobody got it, and a service was busy: the next run
      await drop(n.id); c.done++; c.kept--;
    }
    // Last, so that no trouble with a device keeps a note that was sent
    for (const rec of Object.values(phones)) if (rec.dead.length) c.off += await PushSend.takeOff(rec, rec.dead);
  } catch (e) { trouble(e); }
  return finish(stopped ? 'stopped early' : 'done', true);
}

if (require.main === module) main().catch(e => { console.log('Robot error: ' + safe(e)); process.exit(1); });
module.exports = { seenFrom, toWhom };
