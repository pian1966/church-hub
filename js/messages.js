/*
 * Church & Trellis – messages inside the app (Messages page; js/mod-messages.js). A message goes to everyone in one audience:
 *   care     a care group (its carers and members)               – sent by Administrators, Pastors or the group's carers
 *   group    a message group, e.g. Worship team leaders (msgGroups) – sent by Administrators, Pastors or the group's leaders
 *   leaders  a leadership group, e.g. the Church Council (leaderBodies) – sent by Administrators, Pastors or anyone on it
 *   staff    everyone on the staff (people with staff details)   – Administrators and Pastors only
 *   partners every Church Partner (adults)                       – Administrators and Pastors only
 *   people   people chosen one by one from a checklist           – Administrators and Pastors only
 *   office   the church office channel                            – any signed-in person; Administrators and Pastors receive it
 *   library  the librarians (settings.librarianIds, read when it is sent – never a list kept by hand) – any signed-in person,
 *            attendees too, from the Library page or here; it goes to every librarian but the sender, and the sender is shown
 *            no names (Office-style ticks). Replies go back privately to the sender (a direct reply), from any librarian it
 *            reached. firestore.rules libNote checks the list is exactly the librarians.
 *            Someone under 18 (Access.under18): the librarians and one more group, the first that is not empty once the sender's
 *            sign-in is left out – the children's ministers, else the church secretary, else the Rector (Access.childExtra;
 *            decided 10 Dec 2026). With none of the three, nothing is sent: the child is asked to speak to a parent or a leader.
 *            audience names that group ('children', 'secretary', 'rector'; '' for an adult), so everyone it reached sees who has it.
 *   roster   about serving turns (js/mod-rosters.js; never chosen on the Write page): roster: 'ask' (you're on the roster) or
 *            'remind' (please reply), from a roster coordinator or Administrator to one volunteer; 'declined' (someone can't
 *            make it), from the volunteer to the roster team (settings.rosterTeam: Administrators, Roster coordinators and
 *            the people chosen under Settings -> Church Services). turns: the assignment ids it is about, so the inbox shows
 *            them in the reader's language with Accept / Can't make it.
 *   event    about an event (js/events.js; never chosen on the Write page): about 'remind' – a reminder 3 days or 1 day before,
 *            worked out on the person's own phone (js/notes.js; stored, from and to themselves, by copies before 0.158.5; it counts
 *            as a new message all the same, and isn't listed as sent); about 'event' – the organisers to everyone coming.
 *   direct   one person: a reply to a message (replyTo: its id) goes back to its sender only; or a new message to a
 *            minister (a Pastor) or to a leader of one of your own Midweek Groups (groupId: that group). Petty cash's notes
 *            (about 'petty') are worked out on the reader's phone (js/notes.js) and never written (one shape for notes, step 2b).
 *            about 'turn': a department's leader to someone with a published scheduled position there (aboutId: its id; Serving today,
 *            ledMessage below; Store.leaderWrite). To that person alone; for someone under 18 the database wants the first of the children's
 *            ministers, the church secretary and the Rector on it too, and groupId then says which ('children', 'secretary', 'rector').
 *            A personal message to more than one person is a shared conversation: every reply goes to everyone in it, and only Administrators
 *            and Pastors may delete there (firestore.rules ledNote, sentWith, mayDirect; the owner, 28 and 30 Dec 2026)
 * Attendees (Basic access, not Church Partners or staff – Hub.attendee()) only do what Settings → Attendees allows
 * (settings.attendeeCan, default ATTENDEE_CAN): 'write' – the Office, the ministers and their Midweek Group leaders;
 * 'reply' – reply to any message sent to them. Without 'reply' they may still reply to a minister when they may write.
 * Anyone sending to a group may also tick only some of its people (some: true); carers and leaders still only reach
 * people in their own group.
 * messages/{id} = { kind, groupId, audience (its name when sent; one chosen person's name), some, replyTo, roster, turns, about, aboutId, petty, showFrom, title, body, fromId, fromName, to: [personIds], deliveredBy: [personIds], readBy: [personIds] }
 * msgGroups/{id} = { name, memberIds, leaderIds, names: { personId: name } } – leaders are members too; names so leaders who
 *   aren't staff can tick people when writing.
 * The list of people (to) is worked out when the message is sent, so someone who joins a group later doesn't see older
 * messages, and the database rules can check who may read each one. Tested with node: tests/messages.test.js.
 * POPIA: purpose = keeping in touch with the people the church cares for; basis = the church's legitimate interest
 * (the person is in that group or on the staff); access = the people it was sent to, its sender, Administrators and Pastors.
 */
var Msg = (function () {
  'use strict';
  var KINDS = ['office', 'care', 'life', 'group', 'leaders', 'staff', 'partners', 'people', 'direct', 'roster', 'event', 'library'];
  var ROSTER_NOTES = ['ask', 'remind', 'declined', 'off', 'awayask', 'cover', 'covered', 'cancelled', 'back', 'lead', 'offer', 'welcome', 'joined', 'needed'], MAX_TURNS = 100;   // reminders (js/remind.js) are made there
  var MAX_BODY = 4000, MAX_TITLE = 120;
  /** What attendees may do (Settings → Attendees): the choices and the default are kept with the rest of "who can see what"
   *  in js/access.js. */
  var A = typeof Access !== 'undefined' ? Access : require('./access.js');
  var ATTENDEE_CAN = A.ATTENDEE_CAN, ATTENDEE_OPTIONS = A.ATTENDEE_OPTIONS, attendeeCan = A.attendeeCan;
  /** Church Partner access: Basic access plus being a Church Partner (or on the staff) – given by the category, automatically. */
  function partnerLevel(p) { return !!p && (p.category === 'Church Partner' || p.category === 'Staff'); }
  /** May this person write new messages / reply? who = { manager, attendee, can: [what attendees may do] } */
  function mayWrite(who) { return !who.attendee || (who.can || []).indexOf('write') >= 0; }
  function mayReplyAll(who) { return !who.attendee || (who.can || []).indexOf('reply') >= 0; }
  function isMinister(pid, d) { return ((d || {}).ministers || []).some(function (x) { return x.id === pid; }); }

  var TX = function (x) { return x; };   // translated where shown (the language test checks each has its words)
  function alive(p) {
    return !!p && p.active !== false && p.familyRole !== 'child' && p.category !== 'Deceased' && !p.binnedAt && !p.mergedInto && !p.deletedAt && p.firstName !== 'Deleted';
  }
  function uniq(ids) { var seen = {}; return (ids || []).filter(function (x) { if (!x || seen[x]) return false; seen[x] = 1; return true; }); }
  function nameOf(p) { return ((p.preferredName || p.firstName || '') + ' ' + (p.lastName || '')).trim(); }
  function byId(list, id) { return (list || []).filter(function (x) { return x.id === id; })[0] || null; }
  function leads(g, pid) { return !!g && (g.leaderIds || []).indexOf(pid) >= 0; }
  function onBody(b, pid) { return !!b && (b.memberIds || []).indexOf(pid) >= 0; }

  /** Who a message to this audience goes to (person ids). d = { people, careGroups, lifeGroups, msgGroups, leaderBodies, librarianIds }. "Chosen people": everyone
   *  who may be chosen (adults still in the church). */
  function recipients(kind, groupId, d) {
    d = d || {};
    if (kind === 'office' || kind === 'direct') return [];
    if (kind === 'library') return uniq(d.librarianIds || []);   // exactly the list in the settings (the rules check the same list)
    if (kind === 'staff') return (d.people || []).filter(function (p) { return alive(p) && !!p.staff; }).map(function (p) { return p.id; });
    if (kind === 'people') return (d.people || []).filter(alive).map(function (p) { return p.id; });
    if (kind === 'partners') return (d.people || []).filter(function (p) { return alive(p) && p.category === 'Church Partner'; }).map(function (p) { return p.id; });
    if (kind === 'leaders') { var b = byId(d.leaderBodies, groupId); return b ? uniq(b.memberIds || []) : []; }
    var g = byId(kind === 'care' ? d.careGroups : kind === 'life' ? d.lifeGroups : kind === 'group' ? d.msgGroups : [], groupId);
    return g ? uniq((g.memberIds || []).concat(g.leaderIds || [])) : [];
  }

  /**
   * The audiences someone may send to, in the order they are offered: [{ kind, groupId, name, personId }].
   * who = { id, manager (Administrator or Pastor), attendee, can }; names of care groups and message groups as stored.
   * d.ministers = [{ id, name }] (Settings keeps the Pastors' names for everyone: settings.ministers).
   */
  function audiences(who, d) {
    d = d || {}; var out = [], name = function (a, b) { return String(a.name || '').localeCompare(String(b.name || '')); };
    if (who.manager || mayWrite(who)) out.push({ kind: 'office', groupId: '', name: 'Office' });
    // The librarians: anyone signed in, attendees too (whatever Settings → Attendees says), once the Library is on and someone else is a librarian
    if (d.library && others(recipients('library', '', d), who).length) out.push({ kind: 'library', groupId: '', name: 'Librarians' });
    if (who.manager) { out.push({ kind: 'people', groupId: '', name: 'Chosen people' }); out.push({ kind: 'staff', groupId: '', name: 'Staff' }); out.push({ kind: 'partners', groupId: '', name: 'Church Partners' }); }
    else if (mayWrite(who)) {
      (d.ministers || []).slice().sort(name).forEach(function (x) { if (x.id && x.id !== who.id) out.push({ kind: 'direct', groupId: '', personId: x.id, name: x.name || '' }); });
      // the leaders of their own Midweek Groups (those they don't lead themselves)
      (d.lifeGroups || []).slice().sort(name).forEach(function (g) {
        if ((g.memberIds || []).indexOf(who.id) < 0 || leads(g, who.id)) return;
        (g.leaderIds || []).forEach(function (l) { if (l !== who.id && !isMinister(l, d)) out.push({ kind: 'direct', groupId: g.id, personId: l, name: (g.names || {})[l] || '', group: g.name || '' }); });
      });
    }
    (d.careGroups || []).slice().sort(name).forEach(function (g) { if (who.manager || leads(g, who.id)) out.push({ kind: 'care', groupId: g.id, name: g.name }); });
    (d.lifeGroups || []).slice().sort(name).forEach(function (g) { if (who.manager || leads(g, who.id)) out.push({ kind: 'life', groupId: g.id, name: g.name }); });
    (d.msgGroups || []).slice().sort(name).forEach(function (g) { if (who.manager || leads(g, who.id)) out.push({ kind: 'group', groupId: g.id, name: g.name }); });
    (d.leaderBodies || []).slice().sort(name).forEach(function (b) { if (who.manager || onBody(b, who.id)) out.push({ kind: 'leaders', groupId: b.id, name: b.name }); });
    return out;
  }
  /** The people on a list other than the sender and anyone sharing their sign-in (who.ids, as the rules' myIds). */
  function others(ids, who) { var mine = (who.ids || []).concat([who.id]); return (ids || []).filter(function (x) { return mine.indexOf(x) < 0; }); }
  /** What a message to the librarians needs from the settings (screens pass it as d): the librarians, the groups that also get a
   *  child's message, and the people on this sign-in. */
  function libraryData(st, myIds) {
    st = st || {};
    return { library: (st.modules || {}).library === true, librarianIds: st.librarianIds || [], myIds: myIds || [],
      childMinisterIds: A.holders('childMinisters', st), secretaryIds: A.holders('secretary', st), seniorPastorId: st.seniorPastorId || '' };
  }
  /** Who a message to the librarians from this person goes to: { to, extra } – extra '' (an adult: exactly the librarians), or the
   *  group that also gets an under-18's message ('children', 'secretary', 'rector'), or 'none' when all three are empty (not sent).
   *  d.today: 'YYYY-MM-DD' (UTC; for tests). firestore.rules libNote checks the same. */
  function libraryTo(from, d) {
    d = d || {}; var me = { id: (from || {}).id, ids: d.myIds }, lib = others(uniq(d.librarianIds), me);
    if (!A.under18(from, d.today)) return { to: lib, extra: '' };
    var g = guardians(d, me);
    return g.extra === 'none' ? { to: lib, extra: 'none' } : { to: uniq(lib.concat(g.ids)), extra: g.extra, n: g.ids.length };
  }
  /** Who else gets a message with someone under 18 in it: the first of the children's ministers, the church secretary and the Rector with
   *  anyone in it once the people of me ({ id, ids }) are left out: { extra, ids }, extra 'none' when there is nobody. d: libraryData.
   *  firestore.rules sentWith works out the same. */
  function guardians(d, me) {
    var lists = { children: d.childMinisterIds, secretary: d.secretaryIds, rector: d.seniorPastorId ? [d.seniorPastorId] : [] };
    for (var i = 0; i < A.CHILD_EXTRA.length; i++) {
      var k = A.CHILD_EXTRA[i], g = others(uniq(lists[k]), me);
      if (g.length) return { extra: k, ids: g };
    }
    return { extra: 'none', ids: [] };
  }

  /* ---------- a department leader's message, and shared conversations ---------- */
  /** A personal message that went to more than one person: everyone in it sees every answer. */
  function shared(m) { return !!m && m.kind === 'direct' && uniq(m.to).length > 1; }
  /** Who gets the copy when the database asks for one (guardians, without the leader's sign-in and the person written to). */
  function ledCopy(personId, from, d) { return guardians(d || {}, { id: from.id, ids: ((d || {}).myIds || []).concat([personId]) }); }
  /** A leader's message, ready to save, or { error }. a = { turnId, personId, name (as this phone shows it) }; copied: with the people
   *  ledCopy names ({ error: 'grownup' } when there are none). The phone never knows whether a copy is needed: the database says so. */
  function ledMessage(a, body, from, d, copied) {
    if (!a || !a.turnId) return { error: 'nobody' };
    var m = make({ kind: 'direct', groupId: '', personId: a.personId, name: String(a.name || '').slice(0, 120) }, '', body, from, {});
    if (m.error) return m;
    m.about = 'turn'; m.aboutId = a.turnId;
    if (copied) {
      var g = ledCopy(a.personId, from, d); if (g.extra === 'none') return { error: 'grownup' };
      m.groupId = g.extra; m.to = uniq(m.to.concat(g.ids));
    }
    return m;
  }
  /** A stamp ('YYYY-MM-DD HH:MM', UTC as the Store writes it) as it reads zoneMinutes east of UTC (+120 in South Africa). Only for
   *  showing it: stamps are kept and compared as they are. Anything without a time is given back unchanged. */
  function shownAt(stamp, zoneMinutes) {
    var s = String(stamp || ''), ms = /^\d{4}-\d\d-\d\d \d\d:\d\d/.test(s) ? Date.parse(s.slice(0, 10) + 'T' + s.slice(11, 16) + ':00Z') : NaN;
    return isNaN(ms) ? s : new Date(ms + (zoneMinutes || 0) * 60000).toISOString().slice(0, 16).replace('T', ' ');
  }
  /** The first message of the conversation an answer belongs to, as far as this phone holds it (get(id)); null when it is gone. */
  function firstOf(m, get) {
    for (var i = 0, x = m; x && i < 200; i++) { if (x.about === 'turn' || !x.replyTo) return x.about === 'turn' ? x : null; x = get(x.replyTo); }
    return null;
  }
  /** Who else has it, by the job the church gave them (extra: groupId of the first message; n: how many). */
  var COPY_WHO = { children: TX('the children’s minister'), childrenMany: TX('the children’s ministers'), secretary: TX('the church secretary'), rector: TX('the Senior Pastor') };
  function copyWho(extra, n, t) { var k = n > 1 && COPY_WHO[extra + 'Many'] ? extra + 'Many' : extra; return Object.prototype.hasOwnProperty.call(COPY_WHO, k) ? (t || String)(COPY_WHO[k]) : ''; }
  /** Who a message to the librarians went to, as words (t: the translator, T on screens; English otherwise): "the librarians", or
   *  "the librarians and the children's minister(s) / church secretary / Senior Pastor" (the church's own word for the Rector). */
  var LIB_WHO = { '': TX('the librarians'), children: TX('the librarians and the children’s minister'), childrenMany: TX('the librarians and the children’s ministers'),
    secretary: TX('the librarians and the church secretary'), rector: TX('the librarians and the Senior Pastor') };
  function libraryWho(extra, n, t) {
    var k = extra === 'children' && n > 1 ? 'childrenMany' : Object.prototype.hasOwnProperty.call(LIB_WHO, extra || '') ? extra || '' : '';
    return (t || String)(LIB_WHO[k]);
  }
  /** May this person send to this audience? (The database rules check the same.) personId: for a direct message. */
  function maySend(who, kind, groupId, d, personId) {
    if (KINDS.indexOf(kind) < 0 || kind === 'roster') return false;   // roster messages are sent by Rosters, not written
    if (kind === 'office') return !!who.manager || mayWrite(who);
    if (kind === 'library') return audiences(who, d).some(function (a) { return a.kind === 'library'; });
    if (who.manager) return true;
    if (kind === 'direct') return audiences(who, d).some(function (a) { return a.kind === 'direct' && a.personId === personId && (a.groupId || '') === (groupId || ''); });
    if (kind === 'care') return leads(byId((d || {}).careGroups, groupId), who.id);
    if (kind === 'life') return leads(byId((d || {}).lifeGroups, groupId), who.id);
    if (kind === 'group') return leads(byId((d || {}).msgGroups, groupId), who.id);
    if (kind === 'leaders') return onBody(byId((d || {}).leaderBodies, groupId), who.id);
    return false;
  }
  /** May this person reply to this message (privately, to its sender)? Not to their own, not to one that has no sender or whose sender's
   *  information was deleted (fromName then says so: Store.messagesUnname);
   *  it must have come to them (or, for Administrators and Pastors, to the Office); not to a note the reader's phone worked out
   *  (local: js/notes.js – the database rules read the message a reply answers). Attendees: only with Settings' 'reply',
   *  or to a minister when they may write. */
  function mayReply(m, who, d) {
    if (!m || !m.fromId || m.fromId === who.id || m.fromName === 'Deleted person' || m.local) return false;   // a note the phone worked out (js/notes.js) isn't stored: nothing to answer
    var got = (m.to || []).indexOf(who.id) >= 0 || (!!who.manager && m.kind === 'office');
    if (!got) return false;
    if (shared(m)) return others([m.fromId], who).length > 0;   // everyone it reached, whatever attendees may do – but not when somebody on their own sign-in sent it
    if (who.manager || mayReplyAll(who) || m.kind === 'library') return true;   // a librarian answers a message to the librarians
    return mayWrite(who) && isMinister(m.fromId, d);
  }
  /** A reply, ready to save (or { error }): privately to the original's sender, "Re: …" as its subject. In a shared conversation to its
   *  sender and then everyone it went to, in that order, without the replier's own sign-in (myIds) – exactly what firestore.rules mayDirect asks. */
  function reply(orig, body, from, myIds) {
    var t = String(orig.title || '').trim(), title = !t ? '' : /^re:/i.test(t) ? t : 'Re: ' + t;
    var m = make({ kind: 'direct', groupId: '', personId: orig.fromId, name: orig.fromName || '' }, title, body, from, {});
    if (m.error) return m;
    m.replyTo = orig.id || '';
    if (shared(orig)) { var to = others([orig.fromId].concat(orig.to), { id: from.id, ids: myIds }); if (!to.length) return { error: 'nobody' }; m.to = to; }
    return m;
  }

  /** A new message, ready to save; or { error } saying what is missing. a = { kind, groupId, name }, from = person.
   *  chosen = the ids ticked on the checklist (needed for "Chosen people"; for a group, only those of its people get it).
   *  To the librarians: every librarian but the sender (and anyone on their sign-in: d.myIds) – never ticked, never named; from
   *  someone under 18, with the first group of libraryTo too, or { error: 'grownup' } when there is none (nothing is sent). */
  function make(a, title, body, from, d, chosen) {
    title = String(title || '').trim(); body = String(body || '').trim();
    if (!body) return { error: 'empty' };
    if (body.length > MAX_BODY) return { error: 'long' };
    var all = recipients(a.kind, a.groupId, d), to = all, some = false, lt = null;
    if (a.kind === 'office') to = [];
    if (a.kind === 'library') { lt = libraryTo(from, d); if (lt.extra === 'none') return { error: 'grownup' }; to = lt.to; chosen = null; }
    if (a.kind === 'direct') { if (!a.personId || a.personId === from.id) return { error: 'nobody' }; to = [a.personId]; }
    else if (a.kind !== 'office' && a.kind !== 'library' && (a.kind === 'people' || chosen)) {
      var want = {}; (chosen || []).forEach(function (id) { want[id] = 1; });
      to = all.filter(function (id) { return want[id]; });
      some = a.kind !== 'people' && to.length < all.length;
      if (!to.length) return { error: all.length ? 'none' : 'nobody' };
    }
    if (a.kind !== 'office' && !to.length) return { error: 'nobody' };
    var m = { kind: a.kind, groupId: a.groupId || '', audience: a.name || '', title: title.slice(0, MAX_TITLE), body: body,
      fromId: from.id, fromName: nameOf(from), to: to, deliveredBy: [from.id], readBy: [from.id] };
    if (a.kind === 'people') m.audience = to.length === 1 ? nameOf(byId(d.people, to[0]) || {}) : '';
    if (some) m.some = true;
    if (a.kind === 'direct') { m.audience = a.name || ''; if (a.replyTo) m.replyTo = a.replyTo; }
    if (a.kind === 'library') m.audience = lt.extra;   // shown as "the librarians" (and who else has it) in the reader's language
    return m;
  }

  /**
   * A message about serving turns (kind 'roster'), ready to save; or { error }. note: 'ask' | 'remind' | 'declined' | 'off' (taken off a turn)
   * | 'awayask' (are you away? turns = [the awayAsks id]) | 'cover' (can you take my place? and the answer; turns = [the turn]) | 'covered' (to the roster team)
   * | 'cancelled' (the service you were on is cancelled) | 'back' (it is back on) – turns = the person's turns at that service, the words are made in the reader's language;
   * 'back' also tells of a new time or venue (changeNote, below);
   * | to and from team leaders (firestore.rules leaderNote): 'lead' (to another team's leader or the roster team, about someone both want; turns = [the service or turn])
   * | 'offer' (the answer to an offer to serve; turns = [the offer]) | 'welcome' (to someone new on a team) and 'joined' (someone joined an open role; to its leaders) – turns = [the skill];
   * | 'needed' ("Ask the next free person" asked 3 people and nobody could: to the roster team and the team's leaders; turns = [the turn]);
   * to: who gets it (the sender is left out); turns: assignment ids; title and body in the sender's language (the inbox
   * shows the turns in the reader's own).
   */
  function rosterNote(note, to, turns, from, title, body) {
    if (ROSTER_NOTES.indexOf(note) < 0) return { error: 'kind' };
    to = uniq(to).filter(function (x) { return x !== from.id; }); turns = uniq(turns).slice(0, MAX_TURNS);
    if (!to.length) return { error: 'nobody' };
    if (!turns.length) return { error: 'empty' };
    body = String(body || '').trim().slice(0, MAX_BODY); if (!body) return { error: 'empty' };
    return { kind: 'roster', groupId: '', audience: '', roster: note, turns: turns, title: String(title || '').trim().slice(0, MAX_TITLE), body: body,
      fromId: from.id, fromName: nameOf(from), to: to, deliveredBy: [from.id], readBy: [from.id] };
  }

  /* A service whose time or venue changed (step service-change-tell): the note 'back' – this service is on, and you are on it – that carries the change
   * in aboutId, as 'change:' and the new time and venue, then the old ones when they are known. The same people may send it, to the same people, as
   * firestore.rules dayNote already says; no kind of its own. The reader's phone makes the words from it, in the reader's language. turns[0]: the
   * service itself, from the church office (an app from before this then shows the message's own words, and not that the service is back on). */
  var CHANGE = 'change:';
  /** c = { time, venue, was: { time, venue } or null (what they last knew can't be known) }. Ready to save, or { error }. */
  function changeNote(to, turns, from, title, body, c) {
    var m = rosterNote('back', to, turns, from, title, body);
    if (!m.error) m.aboutId = CHANGE + JSON.stringify([c.time, c.venue || ''].concat(c.was ? [c.was.time, c.was.venue || ''] : []));
    return m;
  }
  function isChange(m) { return !!m && m.roster === 'back' && String(m.aboutId || '').indexOf(CHANGE) === 0; }
  /** The change a note carries; null when it carries none, or none that can be read (the message's own words are then shown). */
  function changeOf(m) {
    if (!isChange(m)) return null;
    var l; try { l = JSON.parse(m.aboutId.slice(CHANGE.length)); } catch (e) { return null; }
    var time = function (x) { return typeof x === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(x); }, venue = function (x) { return typeof x === 'string' && x.length <= 200; };
    if (!Array.isArray(l) || (l.length !== 2 && l.length !== 4) || !time(l[0]) || !venue(l[1]) || (l.length === 4 && (!time(l[2]) || !venue(l[3])))) return null;
    return { time: l[0], venue: l[1], was: l.length === 4 ? { time: l[2], venue: l[3] } : null };
  }

  /**
   * The shape of a note to the church office (Administrators and Pastors) about someone, e.g. about: 'partnerApp' – they applied to
   * become a Church Partner – or 'lifeAsk' – they asked to join a Midweek Group. Worked out on Administrators' and Pastors' phones
   * from the request (js/notes.js, id Notes.officeId) and never written: from step 2b of one shape for notes the database refuses it.
   */
  function officeNotice(about, from, title, body) {
    if (NOTICES.indexOf(about) < 0 || !from || !from.id) return { error: 'kind' };
    return { kind: 'office', groupId: '', audience: '', about: about, title: String(title || '').slice(0, MAX_TITLE), body: String(body || '').trim().slice(0, MAX_BODY),
      fromId: from.id, fromName: nameOf(from), to: [], deliveredBy: [from.id], readBy: [from.id] };
  }
  var NOTICES = ['partnerApp', 'lifeAsk'];   // lifeAsk: someone asked to join a Midweek Group (worked out on the Office's phones, js/notes.js)

  function newestFirst(a, b) { return String(a.createdAt || '') < String(b.createdAt || '') ? 1 : String(a.createdAt || '') > String(b.createdAt || '') ? -1 : 0; }
  /** Messages sent to this person, newest first; managers also receive the Office channel. */
  /** A message that waits for its day (showFrom: Midweek Group links sent "on the day") hasn't arrived yet – except for its sender. */
  function arrived(m, pid, now) { return !m.showFrom || m.fromId === pid || m.showFrom <= (now === undefined ? Date.now() : now); }
  function inbox(messages, pid, office, now) { return (messages || []).filter(function (m) { return ((m.to || []).indexOf(pid) >= 0 || (office && m.kind === 'office' && m.fromId !== pid)) && arrived(m, pid, now); }).sort(newestFirst); }
  /** Messages this person sent (or, for Administrators and Pastors, everyone's: all = true), newest first. A note the reader's own
   *  phone worked out (local: js/notes.js) was never sent, so it is only in the inbox. */
  function sent(messages, pid, all) { return (messages || []).filter(function (m) { return (all || m.fromId === pid) && !selfNote(m) && !m.local; }).sort(newestFirst); }
  /** A reminder written by a person's own Church & Trellis into their own inbox: an event reminder (js/events.js reminder), or a roster
   *  reminder (js/remind.js: soon, answer, the day before, and the leader's "still to answer") – shown as new, never as sent. */
  function selfNote(m) { return !!m && ((m.kind === 'event' && m.about === 'remind') || (m.kind === 'roster' && ['soon', 'answer', 'tomorrow', 'unanswered'].indexOf(m.roster) >= 0 && (m.to || []).length === 1 && m.to[0] === m.fromId)); }
  function isUnread(m, pid, office, now) { return ((m.to || []).indexOf(pid) >= 0 || (office && m.kind === 'office')) && (m.fromId !== pid || selfNote(m)) && (m.readBy || []).indexOf(pid) < 0 && arrived(m, pid, now); }
  function unread(messages, pid, office, now) { return (messages || []).filter(function (m) { return isUnread(m, pid, office, now); }); }
  /** Ticks, as on WhatsApp: 'sent' (✓ grey) – 'delivered' (✓✓ grey) once it has reached EVERYONE it went to – 'some'
   *  (✓✓, the first blue) once it has reached everyone and some have read it – 'read' (✓✓ blue) once everyone has opened it. people (optional): only those who can sign in count, as the others can never open it.
   *  A message to the Office (no list of people), or to the librarians (whose names the sender isn't shown): delivered / read
   *  as soon as anyone there has it / opens it. */
  function status(m, people) {
    var to = m.kind === 'library' ? [] : uniq(m.to || []).filter(function (x) { return x !== m.fromId; });
    if (people) to = inApp(to, people);
    var has = function (list, x) { return (list || []).indexOf(x) >= 0; };
    var got = function (x) { return has(m.deliveredBy, x) || has(m.readBy, x); };
    if (!to.length) {
      var others = function (list) { return (list || []).some(function (id) { return id !== m.fromId; }); };
      return others(m.readBy) ? 'read' : others(m.deliveredBy) ? 'delivered' : 'sent';
    }
    var read = function (x) { return has(m.readBy, x); };
    if (to.every(read)) return 'read';
    if (!to.every(got)) return 'sent';
    return to.some(read) ? 'some' : 'delivered';
  }
  /** How the ticks are drawn: 'ticks' (as on WhatsApp), 'post' (envelopes), 'circle' (fills up as people read, as on
   *  DingTalk in China) or 'words' (as on LINE in Japan and QQ in China). Each person may choose (chosen); otherwise what
   *  people in the church's country are used to. */
  var MARK_STYLES = ['ticks', 'post', 'circle', 'words'];
  var MARKS_BY_COUNTRY = { CN: 'circle', HK: 'circle', MO: 'circle', TW: 'words', JP: 'words', KR: 'words', TH: 'words' };
  function markStyle(country, chosen) {
    if (MARK_STYLES.indexOf(chosen) >= 0) return chosen;
    return MARKS_BY_COUNTRY[String(country || '').toUpperCase()] || 'ticks';
  }
  /** For a sent message's details: how many it went to, have it on their device, and have read it (the sender doesn't count). */
  function counts(m, people) {
    var to = m.kind === 'library' ? [] : uniq(m.to || []).filter(function (x) { return x !== m.fromId; });   // the librarians: no numbers (status)
    if (people) to = inApp(to, people);
    var read = to.filter(function (x) { return (m.readBy || []).indexOf(x) >= 0; });
    var got = to.filter(function (x) { return (m.deliveredBy || []).indexOf(x) >= 0 || read.indexOf(x) >= 0; });
    return { of: to.length, delivered: got.length, read: read.length, waiting: to.filter(function (x) { return got.indexOf(x) < 0; }) };
  }
  /** How many of the people it went to have opened it (the sender doesn't count). */
  function seen(m) {
    var to = (m.to || []).filter(function (x) { return x !== m.fromId; });
    return { of: to.length, n: to.filter(function (x) { return (m.readBy || []).indexOf(x) >= 0; }).length };
  }
  /** Who has read it and who hasn't (the sender doesn't count): { read: [ids], unread: [ids] }. */
  function readers(m) {
    var to = uniq(m.to || []).filter(function (x) { return x !== m.fromId; }), r = m.readBy || [];
    return { read: to.filter(function (x) { return r.indexOf(x) >= 0; }), unread: to.filter(function (x) { return r.indexOf(x) < 0; }) };
  }
  /** Of the people a message goes to, those who can open it: they can sign in to Church & Trellis (Administrators and Pastors know). */
  function inApp(ids, people) {
    return (ids || []).filter(function (id) { var p = byId(people, id); return !!p && !!p.email && !!p.appRole && p.appRole !== 'none'; });
  }
  /** The sender (never in a shared conversation: the person responsible must be able to read it), Administrators and Pastors; a welcome to a team only Administrators and Pastors, as it is sent once (firestore.rules messages). */
  function mayDelete(m, who) { return !!who.manager || (m.fromId === who.id && m.roster !== 'welcome' && !shared(m)); }

  /* ---------- deleted two years after they were sent ---------- */
  var KEEP_DAYS = 730, QUIET_DAYS = 90, DAY = 864e5;
  /** When a message was sent, as its own words say (createdAt: 'yyyy-mm-dd HH:MM' or an ISO time; UTC unless it says otherwise). NaN: it can't be read. */
  function sentAt(m) {
    var t = m && m.createdAt, x = typeof t === 'string' ? /^(\d{4})-(\d\d)-(\d\d)(?:[ T](\d\d:\d\d(?::\d\d(?:\.\d{1,9})?)?)(Z|[+-]\d\d:\d\d)?)?$/.exec(t) : null;
    if (!x || new Date(Date.UTC(+x[1], +x[2] - 1, +x[3])).toISOString().slice(0, 10) !== x[1] + '-' + x[2] + '-' + x[3]) return NaN;   // 31 February
    return Date.parse(x[1] + '-' + x[2] + '-' + x[3] + 'T' + (x[4] || '00:00') + (x[5] || 'Z'));
  }
  /**
   * The messages that go because they were sent more than two years ago: their ids, oldest first, at most max (js/store.js messagesTidy; docs/POPIA.md
   * "Messages inside the app"). No clock alone may make one go early: "now" is the device's clock, but never more than a day after dbNow, the newest
   * time this app has had from the database (none: nothing goes); and the database's own stamp of the last change (stampOf(id), milliseconds;
   * undefined or null: there is none) must be more than 90 days old, so that a message from a phone that thought it was 2020 isn't gone the next day.
   * Never one whose date can't be read, never a note the phone worked out itself (local), and never a welcome to a department: it is sent once, and
   * the message being there is what says so (js/mod-messages.js joinedPart, Store.noteOnce, firestore.rules skillNote).
   */
  function old(messages, stampOf, deviceNow, dbNow, max) {
    if (!(dbNow > 0) || !(deviceNow > 0) || !(max > 0)) return [];
    var t = Math.min(deviceNow, dbNow + DAY), sentBefore = t - KEEP_DAYS * DAY, quietBefore = t - QUIET_DAYS * DAY;
    return (messages || []).filter(function (m) { return !!m && !!m.id && !m.local && m.roster !== 'welcome'; })
      .map(function (m) { return { id: m.id, at: sentAt(m) }; })
      .filter(function (x) { var s = x.at < sentBefore ? stampOf(x.id) : 0; return x.at < sentBefore && (s === undefined || s === null || s < quietBefore); })
      .sort(function (a, b) { return a.at - b.at || (a.id < b.id ? -1 : 1); }).slice(0, max).map(function (x) { return x.id; });
  }

  /* ---------- message groups ---------- */
  /** Add someone to a group, as a leader or not (a copy), or null when nothing changes. name: their name, kept for leaders. */
  function placeIn(g, pid, leader, name) {
    var x = JSON.parse(JSON.stringify(g)); x.memberIds = x.memberIds || []; x.leaderIds = x.leaderIds || [];
    if (x.memberIds.indexOf(pid) < 0) x.memberIds.push(pid);
    if (name) { x.names = x.names || {}; x.names[pid] = name; }
    var isL = x.leaderIds.indexOf(pid) >= 0;
    if (leader && !isL) x.leaderIds.push(pid);
    if (!leader && isL) x.leaderIds = x.leaderIds.filter(function (y) { return y !== pid; });
    return JSON.stringify(x) === JSON.stringify(g) ? null : x;
  }
  function takeOut(g, pid) {
    var x = JSON.parse(JSON.stringify(g));
    x.memberIds = (x.memberIds || []).filter(function (y) { return y !== pid; }); x.leaderIds = (x.leaderIds || []).filter(function (y) { return y !== pid; });
    if (x.names) delete x.names[pid];
    return JSON.stringify(x) === JSON.stringify(g) ? null : x;
  }

  return { old: old, KEEP_DAYS: KEEP_DAYS, QUIET_DAYS: QUIET_DAYS, arrived: arrived, selfNote: selfNote, officeNotice: officeNotice, ATTENDEE_CAN: ATTENDEE_CAN, ATTENDEE_OPTIONS: ATTENDEE_OPTIONS, attendeeCan: attendeeCan, partnerLevel: partnerLevel, mayWrite: mayWrite, mayReply: mayReply, reply: reply, isMinister: isMinister,
    counts: counts, KINDS: KINDS, rosterNote: rosterNote, changeNote: changeNote, isChange: isChange, changeOf: changeOf, MAX_TURNS: MAX_TURNS, MAX_BODY: MAX_BODY, MAX_TITLE: MAX_TITLE, recipients: recipients, libraryData: libraryData, libraryTo: libraryTo, libraryWho: libraryWho, guardians: guardians, shared: shared, ledCopy: ledCopy, ledMessage: ledMessage, shownAt: shownAt, firstOf: firstOf, copyWho: copyWho, audiences: audiences, maySend: maySend, make: make,
    inbox: inbox, sent: sent, isUnread: isUnread, unread: unread, status: status, MARK_STYLES: MARK_STYLES, markStyle: markStyle, seen: seen, readers: readers, inApp: inApp, mayDelete: mayDelete, nameOf: nameOf, placeIn: placeIn, takeOut: takeOut, leads: leads };
})();
if (typeof module !== 'undefined') module.exports = Msg;
