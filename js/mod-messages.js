/* Church & Trellis – Messages: the church office, Pastors, carers and group leaders send messages to a care group, a message
 * group (e.g. Worship team leaders), the staff, every Church Partner or the Office; everyone reads theirs here, on a phone or a computer.
 * Rules (who goes in which audience, who may send, unread): js/messages.js. Data: messages, msgGroups (see that file). */
(function () {
  'use strict';
  var H = Hub, esc = H.esc, S = Store, T = I18n.t, TN = I18n.tn;
  var BUBBLE = 'M4 5h16v11H9l-5 4z';
  var STAR = 'M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z';

  function me() { return H.user(); }
  function manager() { var u = me(); return H.can('*') || H.can('people.edit') || !!(u && u.appRole === 'pastor'); }   // Administrators and Pastors
  /** Who is writing: Administrators and Pastors (manager), and attendees with what Settings → Attendees lets them do. */
  function who() { var u = me(); return { id: u ? u.id : '', ids: S.myIds ? S.myIds() : [], manager: manager(), attendee: H.attendee(), can: Msg.attendeeCan(S.settings()) }; }
  /** Care groups and life groups only while switched on (Settings → Apps). */
  function data() {
    var d = { ministers: S.ministers(), people: S.list('people'), careGroups: H.isOn('care') ? S.list('careGroups') : [], lifeGroups: H.isOn('life') ? S.list('lifeGroups') : [], msgGroups: S.list('msgGroups'), leaderBodies: H.isOn('leaders') ? S.list('leaderBodies') : [] };
    var lib = Msg.libraryData(S.settings(), S.myIds ? S.myIds() : []);   // the librarians (and who else gets a child's message): straight from the settings
    Object.keys(lib).forEach(function (k) { d[k] = lib[k]; });
    return d;
  }
  /** The person writing, as their own record has them (a child's message to the librarians also goes to one more group). */
  function writer() { var u = me(); return u ? S.get('people', u.id) || u : u; }
  /** Who a message to the librarians went to, in words: "the librarians", or with the group that also got a child's message. */
  function libWho(m) { var lib = (S.settings() || {}).librarianIds || []; return Msg.libraryWho(m.audience, (m.to || []).filter(function (x) { return lib.indexOf(x) < 0; }).length, T); }
  function audiences() { return Msg.audiences(who(), data()); }
  function key(a) { return a.kind === 'direct' ? 'direct/' + a.personId + (a.groupId ? '/' + a.groupId : '') : a.kind + (a.groupId ? '/' + a.groupId : ''); }
  /** The audience's name as shown: Staff and Church Partners in the chosen language, groups as they are called. */
  function audName(kind, name) { return kind === 'direct' ? name || T('Someone') : kind === 'office' ? T('Office') : kind === 'library' ? T('Librarians') : kind === 'staff' ? T('Staff') : kind === 'partners' ? T('Church Partners') : kind === 'people' ? name || T('Chosen people') : name || ''; }
  /** The sender's name, as shown. After a deletion a message comes from "Deleted person" (js/store.js messagesUnname): in the reader's language. */
  function sender(m) { return m.fromName === 'Deleted person' ? T('Deleted person') : m.fromName || T('Someone'); }
  /** Who it went to, as shown: "Care group · Hilton", "Staff · 3 people" (only some of them), "Thandi Mokoena", "4 people". */
  function audLong(m) {
    var n = (m.to || []).length;
    if (m.kind === 'people') return m.audience ? esc(m.audience) : esc(TN('{n} person', '{n} people', n));
    if (Msg.shared(m)) return esc(listed(together(m, m.to)));
    if (m.kind === 'direct') { var u = me(); return u && (m.to || []).indexOf(u.id) >= 0 ? T('you') : esc(m.audience || T('Someone')); }
    if (m.kind === 'library') return esc(libWho(m));   // never their names (the sender isn't shown who they are)
    if (m.kind === 'event') { var w = me(); return w && (m.to || []).indexOf(w.id) >= 0 ? T('you') : esc(TN('Everyone coming ({n})', 'Everyone coming ({n})', n)); }
    if (m.kind === 'roster') {
      var v = me(); if (v && (m.to || []).indexOf(v.id) >= 0) return T('you');
      if (m.roster === 'declined' || m.roster === 'covered' || m.roster === 'needed' || m.roster === 'remindoff') return T('the church office');
      var p = S.get('people', (m.to || [])[0]); return p ? esc(H.name(p)) : esc(TN('{n} person', '{n} people', n));
    }
    var base = m.kind === 'care' ? T('Care Group') + ' · ' + esc(m.audience) : m.kind === 'life' ? T('Midweek Group') + ' · ' + esc(m.audience) : m.kind === 'leaders' ? T('Leadership') + ' · ' + esc(m.audience) : m.kind === 'group' ? esc(m.audience) : esc(audName(m.kind));
    return base + (m.some ? ' · ' + esc(TN('{n} person', '{n} people', n)) : '');
  }
  function unreadCount() { var u = me(); return u ? Msg.unread(S.list('messages'), u.id, manager()).length : 0; }
  if (window.PushDevice) PushDevice.unread(unreadCount);   // the same number on the app's icon, while phone notifications are on here
  /** "Today 08:15", "Yesterday 19:02" or "Tue 3 Nov 08:15" */
  function when(at) {
    if (!at) return '';
    var made = new Date(String(at).replace(' ', 'T') + 'Z'), shown = Msg.shownAt(at, isNaN(made) ? 0 : -made.getTimezoneOffset());   // in this phone's own time
    var day = shown.slice(0, 10), time = shown.slice(11, 16), t = H.today();
    var y = new Date(); y.setDate(y.getDate() - 1); var yd = y.getFullYear() + '-' + String(y.getMonth() + 1).padStart(2, '0') + '-' + String(y.getDate()).padStart(2, '0');
    return (day === t ? T('Today') : day === yd ? T('Yesterday') : H.fmt(day, day.slice(0, 4) !== t.slice(0, 4))) + (time ? ' ' + time : '');
  }
  /** The message text, safe to show, with web addresses made into links. */
  function bodyHtml(s) { return esc(s).replace(/\bhttps?:\/\/[^\s<]+[^\s<.,;:!?)'"]/g, function (u) { return '<a href="' + u + '" target="_blank" rel="noopener">' + u + '</a>'; }); }

  // Three tabs at most (docs/DESIGN-SYSTEM.md "Messages"): Write is the main button in the heading, Message groups is behind ☰
  function tabs(active) {
    var t = [['', T('Inbox')]];
    if (audiences().length) t.push(['sent', T('Sent')]);
    if (manager()) t.push(['all', T('All messages')]);
    if (t.length < 2) return '';
    return '<nav class="seg me-tabs" aria-label="' + esc(T('Messages')) + '">' + t.map(function (x) {
      var on = x[0] === active, n = x[0] === '' ? unreadCount() : 0;
      return '<a href="#/messages' + (x[0] ? '/' + x[0] : '') + '" class="' + (on ? 'on' : '') + '"' + (on ? ' aria-current="page"' : '') + '>' + esc(x[1]) + (n ? ' (' + n + ')' : '') + '</a>';
    }).join('') + '</nav>';
  }
  function title(text, lead, btns) { return '<div class="page-head"><div><h1>' + esc(text) + '</h1><p class="lead">' + lead + '</p></div>' + (btns ? '<div class="btns">' + btns + '</div>' : '') + '</div>'; }
  function head(lead, active) {
    var btns = (audiences().length ? '<a class="btn main" href="#/messages/send">' + H.icon(BUBBLE, 16) + T('Write') + '</a>' : '') +
      (manager() ? H.menu(T('More'), ['<a class="btn" href="#/messages/groups">' + T('Message groups') + '</a>'], 'keep') : '');
    return title(T('Messages'), lead, btns) + tabs(active);
  }
  /** Write and Message groups are pages of their own: the way back to Messages above the title, and no tabs. */
  function inner(text, lead) { return '<a class="crumb msg-crumb" href="#/messages">' + H.icon(H.ICON.back, 16) + T('Messages') + '</a>' + title(text, lead); }

  /** A reply shows a line of what it answers ("Replying to: Sunday – Please bring…"), when that message is still here. */
  function listed(a) { return a.length < 2 ? a.join('') : a.length === 2 ? T('{a} and {b}', { a: a[0], b: a[1] }) : T('{list} and {last}', { list: a.slice(0, -1).join(', '), last: a[a.length - 1] }); }
  /** The first message of a shared conversation (a leader, someone under 18 and who is responsible for children), if this phone still has it: it says who is who. */
  function firstOf(m) { return Msg.firstOf(m, function (id) { return S.get('messages', id); }); }
  /** One person of a shared conversation: you; the leader and the person written to by name; anyone else by the job the church gave them. '' when the first message is gone. */
  function partOf(first, m, id) {
    var u = me(), p = S.get('people', id);
    if (u && id === u.id) return T('you');
    if (id === m.fromId) return sender(m);
    if (!first) return '';
    if (id === first.fromId) return sender(first);
    return id === first.to[0] ? (p ? H.name(p) : first.audience || T('Someone')) : Msg.copyWho(first.groupId, 1, T);
  }
  /** These people of a shared conversation, in words: ["Thabo M.", "the children’s minister"]. */
  function together(m, ids) {
    var first = firstOf(m), out = [], jobs = 0, unknown = 0, u = me();
    ids.forEach(function (id) {
      var job = first && id !== first.fromId && first.to.indexOf(id) > 0 && !(u && id === u.id), w = partOf(first, m, id);
      if (job) jobs++; else if (w) out.push(w); else unknown++;
    });
    if (jobs) out.push(Msg.copyWho(first.groupId, jobs, T));
    if (unknown) out.push(unknown === 1 ? T('one other person') : T('{n} other people in this conversation', { n: unknown }));
    return out;
  }
  /** What a department leader's message, or an answer to it, is about: "Keys · Sun 7 Feb, 10:00", from the scheduled position it carries.
   *  '' for any other message, and when this phone no longer holds that position. */
  function ledHead(m) {
    var f = m.about === 'turn' ? m : m.replyTo ? firstOf(m) : null, a = f && S.get('assignments', f.aboutId);
    var s = a && S.get('services', a.serviceId), po = a && S.get('positions', a.positionId);
    return s && po ? po.name + ' · ' + H.fmt(s.date) + ', ' + s.time : '';
  }
  /** For the person who gets a copy: why. Only the one the church made responsible for children is told that somebody is under 18. */
  var WHY = {
    children: function (x) { return T('You get a copy because {name} is under 18 and you are a children’s minister.', x); },
    secretary: function (x) { return T('You get a copy because {name} is under 18 and you are the church secretary.', x); },
    rector: function (x) { return T('You get a copy because {name} is under 18 and you are the Senior Pastor.', x); }
  };
  function whyCopy(m) {
    if (!Msg.shared(m)) return '';
    var first = firstOf(m), u = me(); if (!first || !u || first.to.indexOf(u.id) < 1 || !Object.prototype.hasOwnProperty.call(WHY, first.groupId)) return '';
    return '<p class="msg-re muted small msg-why">' + WHY[first.groupId]({ name: esc(partOf(first, first, first.to[0])) }) + '</p>';
  }
  function replyContext(m) {
    if (!m.replyTo) return '';
    var o = S.get('messages', m.replyTo); if (!o) return '<p class="msg-re muted small">' + T('A reply') + '</p>';
    var bit = String(o.body || '').replace(/\s+/g, ' ').slice(0, 80) + (String(o.body || '').length > 80 ? '…' : '');
    return '<p class="msg-re muted small">' + T('Replying to: {text}', { text: esc((o.title ? o.title + ' – ' : '') + bit) }) + '</p>';
  }
  /** Reply to a message's sender – privately, or in a shared conversation to everyone in it: a small window with the message and a box to write in. */
  function replyDialog(m) {
    var all = Msg.shared(m) ? Msg.reply(m, '.', me(), S.myIds()).to || [] : [];
    H.modal(H.dialogHead(T('Reply to {name}', { name: esc(sender(m)) }), all.length ? T('Your reply goes to {who}.', { who: esc(listed(together(m, all))) }) : T('Only {name} will see your reply.', { name: esc(sender(m)) })) +
      '<div class="dlg-body"><blockquote class="msg-quote">' + (m.title ? '<b>' + esc(m.title) + '</b><br>' : '') + bodyHtml(String(m.body || '').slice(0, 400)) + (String(m.body || '').length > 400 ? '…' : '') + '</blockquote>' +
      '<label class="field req">' + T('Your reply') + '<textarea id="ms-reply" rows="5" maxlength="' + Msg.MAX_BODY + '"></textarea></label>' +
      '<p id="ms-rerr" class="note bad" hidden></p>' +
      '<p class="hint">' + T('Please don’t put private or medical details in a message to a group.') + '</p></div>' +
      '<div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Cancel') + '</button><button class="btn main" data-act="messages:replysend" data-id="' + esc(m.id) + '">' + H.icon(BUBBLE, 16) + T('Send') + '</button></div>', T('Reply'));
    var box = document.getElementById('ms-reply'); if (box) box.focus();
  }

  /* ---------- Inbox: messages sent to me ---------- */
  var justRead = {};   // opened on this visit: still marked as new until the page is left, so people see what came in
  if (typeof window !== 'undefined') window.addEventListener('hashchange', function () { if (!/^#\/messages\/?$/.test(location.hash)) justRead = {}; });
  function renderInbox() {
    var u = me(), list = Msg.inbox(S.list('messages'), u.id, manager());
    var html = head(T('Messages from the church to you and the groups you are in.'), '');
    if (!list.length) return html + '<p class="empty">' + T('No messages yet. Messages from the church office, your Care Group and other groups you are in will appear here.') + '</p>';
    // As on WhatsApp: messages that came in are bubbles on the left; new ones are bold with a dot, under an "unread" marker
    var fresh = list.filter(function (m) { return Msg.isUnread(m, u.id, manager()) || justRead[m.id]; }).length;
    return html + '<section class="msg-chat">' + (fresh ? '<div class="msg-unread-bar">' + esc(TN('{n} unread message', '{n} unread messages', fresh)) + '</div>' : '') + list.map(function (m) {
      var isNew = Msg.isUnread(m, u.id, manager()) || justRead[m.id];
      var reply = Msg.mayReply(m, who(), data()) ? '<button class="btn small" data-act="messages:reply" data-id="' + esc(m.id) + '">' + T('Reply') + '</button>' : '';
      var pc = m.about === 'petty' && window.PettyUI ? PettyUI.note(m) : m.kind === 'visits' && window.VisitsUI ? VisitsUI.note(m) : null;   // Petty cash (js/mod-petty.js): in the reader's language, with the way to it
      var roster = m.kind === 'roster' ? rosterPart(m) : m.about === 'partnerApp' ? appPart(m) : m.about === 'lifeAsk' ? lifeAskPart(m) : m.about === 'teamAsk' && window.TeamsUI ? TeamsUI.askNote(m) : m.about === 'overcommitted' && window.ConflictsUI ? ConflictsUI.overNote(m) : (m.about === 'together' || m.about === 'togetherTell' || m.about === 'apartAsk') && window.TogetherUI ? TogetherUI.note(m) : m.about === 'unmatched' ? '<p class="msg-body">' + esc(m.body || '') + '</p><p style="margin:8px 0 0"><a class="btn small" href="#/rosters">' + T('Open the roster') + '</a></p>' : m.about === 'newLeader' ? '<p class="msg-body">' + esc(m.body || '') + '</p><p style="margin:8px 0 0"><a class="btn small soft" href="#/rosters/team/' + encodeURIComponent(m.aboutId) + '">' + T('Open your department') + '</a></p>' : m.about === 'leaveCheck' ? '<p class="msg-body">' + esc(m.body || '') + '</p><p style="margin:8px 0 0"><a class="btn small" href="#/leave/check">' + T('See which') + '</a></p>' : (m.about === 'boardEnded' || m.about === 'marketEnded') && window.CommunityUI ? CommunityUI.endedNote(m) : m.about === 'cardReview' ? '<p class="msg-body">' + esc(m.body || '') + '</p><p style="margin:8px 0 0"><a class="btn small" href="#/support/answers">' + T('Look back') + '</a></p>' : m.about === 'order' ? orderPart(m) : m.about === 'swapNo' ? SwapUI.noNote(m) : m.about === 'swapApart' ? SwapUI.apartNote(m) : m.about === 'study' ? studyPart(m) : m.kind === 'event' ? eventPart(m)
        : pc ? '<p class="msg-body">' + bodyHtml(pc.body) + '</p><p style="margin:8px 0 0">' + pc.open + '</p>' : '';
      return '<article class="msg in' + (isNew ? ' new' : '') + '" data-id="' + esc(m.id) + '"><div class="msg-top"><b>' + esc(m.about === 'partnerApp' ? T('Partnership application') : m.about === 'lifeAsk' ? T('Asking to join a group') : pc ? pc.title : roster && m.kind === 'roster' ? rosterTitle(m) : ledHead(m) || m.title || audName(m.kind, m.audience)) + '</b></div>' +
        '<div class="msg-who">' + (m.kind === 'visits' ? T('From {name}', { name: 'Church & Trellis' }) : T('From {name}', { name: esc(m.fromId === 'robot' ? 'Church & Trellis' : sender(m)) }) + ' · ' + T('To {who}', { who: audLong(m) })) + '</div>' +
        whyCopy(m) + replyContext(m) + (roster || '<p class="msg-body">' + bodyHtml(m.body) + '</p>') + '<div class="msg-foot">' + reply + '<span class="msg-time">' + esc(when(m.createdAt)) + '</span></div></article>';
    }).join('') + '</section>';
  }
  /** A Midweek Group's links for this week (js/mod-life.js): the topic and two big buttons, Join the meeting and Open the notes,
   *  from the study itself (so a changed link shows here too). '' when the study is gone (the message's own words show). */
  function studyPart(m) {
    var st = S.get('studies', m.aboutId); if (!st || !window.Studies) return '';
    var btn = function (url, label, primary) { var a = Studies.about(url); return a.ok ? '<a class="btn small' + (primary ? ' soft' : '') + '" href="' + esc(a.url) + '" target="_blank" rel="noopener noreferrer">' + esc(label) + '</a>' + (a.site ? '' : '<small class="muted" style="display:block;width:100%">' + esc(a.host) + ' · ' + T('Check this link before you open it.') + '</small>') : ''; };
    var k = Studies.state(st, Date.now()), soon = k === 'soon' || k === 'live';
    return '<p class="msg-body">' + esc(H.fmt(st.date) + ' · ' + st.time) + (st.topic ? '<br><b>' + esc(st.topic) + '</b>' : '') + (k === 'past' ? '<br><span class="muted small">' + T('This study is over – the notes are still here.') + '</span>' : '') + '</p>' +
      '<div class="btns" style="margin-top:8px">' + (st.meet && k !== 'past' ? btn(st.meet, T(soon ? 'Join now' : 'Join the meeting'), true) : '') + (st.notes ? btn(st.notes, T('Open the notes'), k === 'past' || !st.meet) : '') + '</div>';
  }
  /** About the plan of a service this person serves at (worked out by js/notes.js): its words, and the way to the plan. */
  function orderPart(m) {
    return '<p class="msg-body">' + bodyHtml(m.body) + '</p>' + (H.isOn('order') ? '<p style="margin:8px 0 0"><a class="btn small" href="#/order/' + encodeURIComponent(m.aboutId) + '">' + T('See the plan') + '</a></p>' : '');
  }
  // js/notes.js asks here for what those notes are made from: only while Service plan is on, for someone who may open it, and never in View as
  if (typeof Notes !== 'undefined' && Notes.provide) Notes.provide('order', function () {
    var u = H.user(); if (!u || S.preview() || !H.isOn('order') || !H.can('order.view')) return null;
    var turns = S.list('assignments'), person = function (id) { var p = S.get('people', id); return p ? H.name(p) : ''; };
    return { me: u.id, turns: turns, services: S.list('services'), positions: S.list('positions'), teams: S.list('teams'), remind: S.reminders().remindOn, T: T, fmtDate: H.fmt,
      publish: H.can('rosters.publish'), leads: function (id) { return H.can('rosters.lead', id); },
      names: function (s) {   // who holds a position, as far as this phone may see; else what it is called
        return function (kind, id) {
          if (kind === 'who') return person(id);
          if (kind === 'role') return (S.get('positions', id) || {}).name || '';
          if (kind !== 'pos') return '';
          var held = turns.filter(function (a) { return a.serviceId === s.id && a.positionId === id && a.status !== 'declined' && !RosterCore.isDraft(a); }).map(function (a) { return person(a.personId); });
          var crew = held.some(Boolean) ? [] : ((S.get('crews', s.id) || {}).list || []).filter(function (x) { return x.p === id; }).map(function (x) { return x.n; });
          return held.concat(crew).filter(function (n, i, l) { return n && l.indexOf(n) === i; }).join(', ') || (S.get('positions', id) || {}).name || '';
        };
      } };
  });
  /** About an event (js/mod-events.js): a reminder 3 days or 1 day before, or a message from its organisers – the words, and
   *  the way to the event (where people can add it to their calendar, or say they can't come after all). */
  function eventPart(m) {
    var ev = H.isOn('events') ? S.get('events', m.aboutId) : null;
    return '<p class="msg-body">' + bodyHtml(m.body) + '</p>' + (ev ? '<p style="margin:8px 0 0"><a class="btn small soft" href="#/events/e/' + encodeURIComponent(ev.id) + '">' + T('Open the event') + '</a></p>' : '');
  }
  /** Someone applied to become a Church Partner (sent to the Office from Me → Apply: Administrators and Pastors read it).
   *  Shown in the reader's language, with the way to the application. */
  function appPart(m) {
    return '<p class="msg-body">' + esc(T('{name} has applied to become a Church Partner.', { name: sender(m) })) + '</p>' +
      '<p style="margin:8px 0 0"><a class="btn small" href="#/people/applications">' + T('Open the applications') + '</a></p>';
  }
  /** Someone asked to join a Midweek Group (sent to the Office by their own app, Store.lifeAsk): in the reader's language, with the way to the
   *  "Asking to join" list. The note carries no group, so there is no link to one. */
  function lifeAskPart(m) {
    return '<p class="msg-body">' + esc(T('{name} asked to join a group.', { name: sender(m) })) + '</p>' +
      '<p style="margin:8px 0 0"><a class="btn small" href="#/life">' + T('Open the requests') + '</a></p>';
  }
  /* ---------- Roster messages (sent by Rosters: js/mod-rosters.js) ---------- */
  /** The heading, in the reader's language. */
  function rosterTitle(m) {
    if (m.roster === 'awayask') return T('Are you away soon?');
    if (m.roster === 'lead') return S.get('positions', (m.turns || [])[0]) ? T('Someone for a department') : T('Could you serve?');   // about a role: a leader asks the roster team to add someone
    if (m.roster === 'offer') return T('About your offer to serve');
    if (m.roster === 'welcome') return T('Welcome to the department');
    if (m.roster === 'joined') return T('Someone has joined your department');
    if (m.roster === 'tomorrow') return T('Serving tomorrow');   // the day-before reminder: its own words say what and when (js/remind.js dayText)
    if (m.roster === 'remindoff') return T('Reminders switched off');
    if (m.roster === 'soon') return T('Reminder: you’re serving soon');   // reminders from each person's own app (js/remind.js): the turns are in the message
    if (m.roster === 'answer') return T('Please answer about serving');
    if (m.roster === 'unanswered') return T('Still to answer');   // to a team's leader: who hasn't said yes after the final reminder
    if (m.roster === 'needed') return T('A place is needed');   // in the reader's language: nobody could take a turn (the message's own words say which)
    if (m.roster === 'cover') { var cs = window.RosterHelpers && RosterHelpers.swapOf((m.turns || [])[0]); if (cs && cs.mode === 'next') return T('Can you take {name}’s place?', { name: cs.fromName || T('Someone') }); }
    if (m.roster === 'cover' || m.roster === 'covered') return m.title || T('Serving');
    if (m.roster === 'cancelled' || m.roster === 'back') { var w = window.RosterHelpers && RosterHelpers.cancelNote(m, me()); return w ? w.title : m.title; }   // in the reader's own language
    return m.roster === 'off' ? T('No longer needed') : m.roster === 'remind' ? T('Reminder: please reply about serving') : m.roster === 'declined' ? T('{name} can’t make it', { name: sender(m) }) : T('Can you serve?');
  }
  /** Someone joined an open role (turns: the skill, the position): its leader or the roster team can send the welcome. */
  function joinedPart(m) {
    var po = S.get('positions', (m.turns || [])[1]), tm = po && S.get('teams', po.teamId), u = me();
    var may = tm && u && m.fromId !== u.id && (H.can('rosters.manage') || H.can('*') || (tm.leaderIds || []).indexOf(u.id) >= 0);
    if (!may) return '';
    var sent = S.find('messages', function (x) { return x.roster === 'welcome' && (x.turns || [])[0] === m.turns[0]; }).length;
    return '<p class="msg-body">' + bodyHtml(m.body) + '</p><p style="margin:8px 0 0">' + (sent ? '<span class="tag ok">' + T('Welcome sent') + '</span>' :
      '<button class="btn small soft" data-act="rosters:welcome" data-id="' + esc(m.turns[0]) + '" data-p="' + esc(po.id) + '" data-to="' + esc(m.fromId) + '">' + T('Send a welcome') + '</button>') + '</p>';
  }
  /** A reminder to a team's leader: who still hasn't said yes, each with the way to remind them (a message from the leader to that person). */
  function unansweredPart(m) {
    var t = H.today(), may = H.can('rosters.manage') || H.can('*'), rows = (m.turns || []).map(function (id) {   // only the roster team may send the reminder (firestore.rules: a leader's note is never a 'remind')
      var a = S.get('assignments', id), sv = a && S.get('services', a.serviceId), po = a && S.get('positions', a.positionId), p = a && S.get('people', a.personId);
      if (!a || !sv || !po || sv.date < t || a.status !== 'pending') return '';
      return '<div class="item"><span class="grow"><b>' + esc(p ? H.name(p) : T('Someone')) + '</b><small>' + esc(po.name + ' · ' + H.fmt(sv.date, true) + ', ' + sv.time + ' · ' + sv.name + (window.TeamsUI && TeamsUI.withTeam(a) ? ' · ' + TeamsUI.withTeam(a) : '')) + '</small></span>' +
        (may ? '<button class="btn small" data-act="rosters:remindone" data-id="' + esc(a.id) + '">' + T('Remind them') + '</button>' : '') + '</div>';
    }).filter(Boolean);
    if (!rows.length) return '<p class="msg-body">' + esc(T('Everyone has answered now. Thank you.')) + '</p>';
    return '<p class="msg-body">' + esc(T('These people have not said yes yet:')) + '</p><div class="list msg-turns">' + rows.join('') + '</div>' + (may ? '' : '<p class="hint">' + esc(T('Please ask them yourself, or ask the church office to remind them.')) + '</p>');
  }
  /** The robot's note to the roster team that nobody could take a scheduled position (the words come from the position and the service). */
  function neededPart(m) {
    var a = S.get('assignments', (m.turns || [])[0]), sv = a && S.get('services', a.serviceId), po = a && S.get('positions', a.positionId);
    if (!sv || !po) return '';
    return '<p class="msg-body">' + esc(T('Nobody was free to take this place. Please find someone:')) + '</p><div class="list msg-turns"><div class="item"><span class="grow"><b>' + esc(po.name) + '</b><small>' +
      esc(H.fmt(sv.date, true) + ', ' + sv.time + ' · ' + sv.name) + '</small>' + (window.TeamsUI ? TeamsUI.withLine(a) : '') + '</span></div></div><p style="margin:8px 0 0"><a class="btn small" href="#/rosters">' + T('Open the roster') + '</a></p>';
  }
  /** Phone notifications about serving switched off: and whether email still reaches them. Where this phone doesn't hold their choices, the
   *  message's own words say it. */
  function pushOffWords(m, who) {
    var p = S.get('people', m.fromId), pr = S.remindPrefs(m.fromId);
    if (!p || !S.get('remindPrefs', m.fromId)) return m.body;
    return T('{name} has switched off phone notifications about serving.', who) + ' ' + (p.email && pr.email !== false ? T('Email still reaches them.') : T('Email doesn’t reach them.'));
  }
  /** The turns it is about, in the reader's language: the volunteer accepts or says they can't make it right here; the
   *  roster team opens the roster. '' when none of the turns can be shown any more (the message's own words are shown). */
  function rosterPart(m) {
    if (m.roster === 'joined') return joinedPart(m);
    if (m.roster === 'needed' && m.fromId === 'robot') return neededPart(m);   // from Church & Trellis itself, with no words of its own
    if (m.roster === 'unanswered') return unansweredPart(m);
    if (m.roster === 'tomorrow' && window.TeamsUI) return TeamsUI.dayNote(m);   // the day-before words, with "with {team}" where a turn is a team's ('' otherwise: the message's own words say it)
    if (m.roster === 'off' || m.roster === 'lead' || m.roster === 'offer' || m.roster === 'welcome' || m.roster === 'needed' || m.roster === 'tomorrow') return '';   // the message's own words say it
    if (m.roster === 'remindoff') {   // in the reader's language: who, and which way (from the id: ro_<way>_…) – never a reason
      var way = String(m.id || '').split('_')[1], who = { name: sender(m) };
      var by = way === 'push' ? pushOffWords(m, who) : way === 'sms' ? T('{name} has switched off reminders by SMS.', who) : T('{name} has switched off reminders by email.', who);
      return '<p class="msg-body">' + esc(by) + ' ' + esc(T('You may want to phone them before they serve.')) + '</p>';
    }
    var RH = window.RosterHelpers;
    if (m.roster === 'awayask') { var q = RH && S.get('awayAsks', (m.turns || [])[0]); return q ? RH.askCard(q) : ''; }
    if (m.roster === 'cover') { var about = SwapUI.message(m); if (about) return about; }   // a request to swap dates, or one that is gone (js/swap-ui.js)
    // The card says which position and when, so the message's own last line (the same again) is left off above it; with no card the words stay whole
    if (m.roster === 'cover') { var sw = RH && RH.swapOf((m.turns || [])[0]), v = me(), card = sw && v && !sw.swap && RH.swapFor(sw) && (m.fromId === sw.fromId || sw.mode === 'next') ? RH.swapCard(sw) : ''; return card ? '<p class="msg-body">' + bodyHtml(String(m.body || '').replace(/\n\n[^\n]*$/, '')) + '</p><div class="list msg-turns">' + card + '</div>' : ''; }
    if (m.roster === 'covered') return SwapUI.covered(m);   // '' unless two people swapped dates
    var moved = Msg.isChange(m);   // a new time or venue: its words, then their places with the answer buttons
    if (m.roster === 'cancelled' || m.roster === 'back') { var cw = RH && RH.cancelNote(m, me()); if (!cw || !moved) return cw ? '<p class="msg-body">' + esc(cw.body) + '</p>' : ''; }
    var u = me(), t = H.today(), team = m.roster === 'declined';
    var rows = (m.turns || []).map(function (id) {
      var a = S.get('assignments', id), sv = a && S.get('services', a.serviceId), po = a && S.get('positions', a.positionId);
      if (!sv || !po) return '';
      var line = '<span class="grow"><b>' + esc(po.name) + '</b><small>' + esc(H.fmt(sv.date, true) + ', ' + sv.time + ' · ' + sv.name) + '</small>' + (window.TeamsUI ? TeamsUI.withLine(a) : '') + '</span>';
      if (team) return '<div class="item">' + line + '<span class="tag ' + (a.status === 'declined' ? 'grey' : 'ok') + '">' + esc(T(a.status === 'declined' ? 'Said no' : a.status === 'accepted' ? 'Accepted' : 'Waiting')) + '</span></div>';
      if (!u || a.personId !== u.id) return '';
      var ask = a.status === 'pending' && sv.date >= t, swap = SwapUI.button(a, 'btn small');
      var btns = ask ? '<button class="btn small ok" data-act="rosters:reply" data-id="' + esc(a.id) + '" data-s="accepted">' + T('Yes') + '</button><button class="btn small" data-act="rosters:reply" data-id="' + esc(a.id) + '" data-s="declined">' + T('I can’t make it') + '</button>' + swap : SwapUI.takeBack(a, 'btn small') + swap;   // after a Yes: I can't make it, until the service starts
      var act = (ask ? '' : '<span class="tag ' + (a.status === 'accepted' ? 'ok' : 'grey') + '">' + esc(T(a.status === 'accepted' ? 'Accepted' : a.status === 'declined' ? 'Said no' : 'Waiting')) + '</span>') + (btns ? '<span class="btns turn-ask">' + btns + '</span>' : '');
      return '<div class="item">' + line + act + '</div>';
    }).filter(Boolean);
    if (moved) return '<p class="msg-body">' + esc(cw.body) + '</p>' + (rows.length ? '<div class="list msg-turns">' + rows.join('') + '</div>' : '');
    if (!rows.length) return '';
    var lead = team ? T('{name} can’t serve:', { name: sender(m) }) : m.roster === 'remind' ? T('You haven’t answered yet. Please answer Yes or I can’t make it:') : m.roster === 'soon' ? T('You are serving soon. Please say if you can:') : T('Please answer Yes or I can’t make it for each one:');
    var why = team && S.get('declineNotes', m.id);   // the reason, if they gave one: only the people the message went to can read it
    return '<p class="msg-body">' + esc(lead) + '</p><div class="list msg-turns">' + rows.join('') + '</div>' +
      (why && why.text ? '<p class="msg-body decline-why"><b>' + T('They wrote:') + '</b> ' + esc(why.text) + '</p>' : '') +
      (team ? '<p style="margin:8px 0 0"><a class="btn small" href="#/rosters">' + T('Open the roster') + '</a></p>' : '');
  }

  /** Opening the inbox marks what is shown as read (on every device; the sender sees how many have read it). */
  function markShown() {
    if (typeof document !== 'undefined' && document.hidden) return;   // the app is in the background: not seen yet (see below)
    if (!/^#\/messages\/?$/.test(location.hash)) return;
    var u = me(); if (!u) return;
    var ids = Msg.unread(S.list('messages'), u.id, manager()).map(function (m) { return m.id; });
    if (!ids.length) return;
    ids.forEach(function (id) { justRead[id] = 1; });
    S.markRead(ids, u.id);
    Array.prototype.forEach.call(document.querySelectorAll('a[href="#/messages"] .badge'), function (b) { b.remove(); });   // the counts on the menu
  }

  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', function () { if (!document.hidden) markShown(); });

  var deliveryQueued = false;
  function markDeliveredAvailable() {
    var u = me(); if (!u) return;
    var ids = S.list('messages').filter(function (m) {
      var intended = (m.to || []).indexOf(u.id) >= 0 || (manager() && m.kind === 'office' && m.fromId !== u.id);
      return intended && (m.deliveredBy || []).indexOf(u.id) < 0;
    }).map(function (m) { return m.id; });
    if (ids.length) S.markDelivered(ids, u.id);
  }
  S.onChange(function () {
    if (deliveryQueued) return;
    deliveryQueued = true;
    setTimeout(function () { deliveryQueued = false; markDeliveredAvailable(); }, 0);
  });

  /* ---------- Write a message ---------- */
  // What is being written (kept while the page is redrawn): who to, and – for "Chosen people" or "Only some of them" – who is
  // ticked. pending: the message waiting for "Send" in the confirmation dialog.
  var draft = { to: '', title: '', body: '', some: false, chosen: {}, only: '', tpl: '' }, pending = null;
  function picking(a) { return a.kind === 'people' || draft.some; }
  function ticked() { return Object.keys(draft.chosen).filter(function (id) { return draft.chosen[id]; }); }
  /** A person's name for the checklist: from their record, or the name the group keeps (carers and leaders who aren't staff). */
  function personName(id, a) {
    var p = S.get('people', id); if (p) return H.name(p);
    var g = a.kind === 'care' ? S.get('careGroups', a.groupId) : a.kind === 'life' || (a.kind === 'direct' && a.groupId) ? S.get('lifeGroups', a.groupId) : a.kind === 'group' ? S.get('msgGroups', a.groupId) : a.kind === 'leaders' ? S.get('leaderBodies', a.groupId) : null;
    return (g && g.names && g.names[id]) || T('Someone');
  }
  /** A link such as #/messages/send/people/<id>[,<id>] (from a birthday, an anniversary – both of a couple – or a person's page): the message is to those people, shown by name, not a checklist. */
  function folks(a) {
    if (!draft.only || !a || a.kind !== 'people') return [];
    var ids = draft.only.split(','), ps = ids.map(function (id) { return S.get('people', id); }).filter(function (p) { return p && !p.binnedAt; });
    return ps.length === ids.length ? ps : [];
  }
  /** full: by name and surname (the To box, "Goes to"); otherwise the name a greeting uses. */
  function folksName(ps, full) { if (ps.length > 3) return TN('{n} person', '{n} people', ps.length); var n = ps.map(function (p) { return full ? H.name(p) : p.preferredName || p.firstName || H.name(p); }); return n.length === 2 ? T('{a} and {b}', { a: n[0], b: n[1] }) : n.join(', '); }
  /** The ready-made words for a birthday or a wedding anniversary, in the language of the person writing. */
  function template(kind, ps) {
    if (kind === 'update') return { title: T('A new version of Church & Trellis is ready'), body: T('A new version of Church & Trellis is ready. Please close the app and open it again.') };   // from Usage → Show everyone not on the latest version
    var name = folksName(ps), u = me(), sp = u && S.get('people', u.id), from = sp ? (sp.preferredName || sp.firstName || '') : '';
    var hello = kind === 'birthday' ? T('We are so thankful for you, and we are praying that God will bless you richly in the year ahead.') : T('We are thankful for your marriage, and we are praying that God will keep on blessing it.');
    return {
      title: kind === 'birthday' ? T('Happy birthday, {name}!', { name: name }) : T('Happy wedding anniversary!'),
      body: (kind === 'birthday' ? T('Happy birthday, {name}!', { name: name }) : T('Happy wedding anniversary, {name}!', { name: name })) + ' ' + hello + (from ? '\n\n' + T('With love from {name}', { name: from }) : '')
    };
  }
  function reach(a) {
    var one = folks(a); if (one.length) return T('Only {name} will see it.', { name: folksName(one, true) });
    if (a.kind === 'office') return T('Sent to the Office; office staff can read it and reply.');
    if (a.kind === 'library') {
      var lt = Msg.libraryTo(writer(), data());
      return lt.extra === 'none' ? T('Please speak to a parent or a leader at church about this.') : T('Sent to {who}; any of them can read it and reply to you.', { who: Msg.libraryWho(lt.extra, lt.n, T) });
    }
    if (a.kind === 'direct') return T('Only {name} will see it.', { name: a.name || personName(a.personId, a) });
    var all = Msg.recipients(a.kind, a.groupId, data()), ids = picking(a) ? ticked().filter(function (id) { return all.indexOf(id) >= 0; }) : all, n = ids.length;
    var txt = TN('Goes to {n} person', 'Goes to {n} people', n);
    if (manager() && n) {
      var app = Msg.inApp(ids, S.list('people')).length;
      if (app < n) txt += ' ' + T('{n} of them can’t sign in to Church & Trellis yet – reach them by email, WhatsApp or SMS as before.', { n: n - app });
    }
    return txt;
  }
  /* A new message starts as one to a single person, where the writer may write to a chosen person: Administrators and
   * Pastors (anyone who may be chosen), others the ministers and their Midweek Group leaders. draft.to '' or 'one'. */
  function canOne(as) { return as.some(function (a) { return a.kind === 'people' || a.kind === 'direct'; }); }
  function choosingOne(as) { return (!draft.to || draft.to === 'one') && canOne(as); }
  function onePicker(as) {
    var direct = as.filter(function (a) { return a.kind === 'direct'; });
    var box = '';
    if (as.some(function (a) { return a.kind === 'people'; }) && window.CareUI) {
      var u = me(), folk = Msg.recipients('people', '', data()).filter(function (id) { return !u || id !== u.id; })
        .map(function (id) { return S.get('people', id); }).filter(Boolean).sort(H.byName);
      box = CareUI.finder('ms-one', folk, 'messages:one', null, null, T('Type part of their name'));
    } else {   // a short list: all of them shown, narrowed as you type
      box = '<input id="ms-one-find" class="ms-find" autocomplete="off" placeholder="' + esc(T('Type part of their name')) + '" aria-label="' + esc(T('Type part of their name')) + '">' +
        '<div class="ms-rows ms-one-list">' + direct.map(function (a) {
          return '<button type="button" class="ms-aud ms-rowbtn" data-act="messages:pickto" data-key="' + esc(key(a)) + '" data-name="' + esc(audLabel(a).toLowerCase()) + '">' + badge(a, 36) +
            '<span class="grow"><b>' + esc(audLabel(a)) + '</b>' + (a.group ? '<small>' + esc(a.group) + '</small>' : '') + '</span></button>';
        }).join('') + '</div>';
    }
    return '<div class="ms-one">' + box + '<button type="button" class="btn small" id="ms-to-btn" data-act="messages:choose" aria-haspopup="dialog">' + T('A group, the Office or someone else') + '</button></div>';
  }
  function renderSend(pre) {
    var as = audiences();
    if (!as.length) return inner(T('Write'), T('Messages from the church to you and the groups you are in.')) + '<p class="empty">' + T('You can read the messages the church sends you here.') + '</p>';
    // #/messages/send/people/<personId>[/birthday|/anniversary]: a message straight to that one person, with ready-made words for a birthday or an anniversary
    var pp = /^people\/([^\/]+)(?:\/(birthday|anniversary|update))?$/.exec(pre || '');
    if (pp && as.some(function (a) { return a.kind === 'people'; })) {
      draft.to = 'people'; draft.chosen = {}; pp[1].split(',').forEach(function (id) { draft.chosen[id] = true; }); draft.some = false; draft.only = pp[1];
      var who1 = folks({ kind: 'people' });
      if (pp[2] && who1.length && draft.tpl !== pp[1] + '/' + pp[2]) { var t = template(pp[2], who1); draft.title = t.title; draft.body = t.body; draft.tpl = pp[1] + '/' + pp[2]; }
    }
    else if (pre && as.some(function (a) { return key(a) === pre; }) && pre !== draft.to) { draft.to = pre; draft.chosen = {}; draft.some = false; draft.only = ''; }
    var cur = as.filter(function (a) { return key(a) === draft.to; })[0], to;
    if (!cur && choosingOne(as)) {
      draft.to = 'one';
      to = '<div class="field req">' + T('To') + onePicker(as) + '<input type="hidden" id="ms-to" value="one"></div>';
    } else {
      cur = cur || as[0]; draft.to = key(cur);
      var one = folks(cur), shown = one.length ? { kind: 'direct', personId: one[0].id, name: folksName(one, true) } : cur;
      to = '<div class="field req">' + T('To') + toButton(shown) + '<input type="hidden" id="ms-to" value="' + esc(key(cur)) + '"></div><p class="hint" id="ms-reach" style="margin:-6px 0 16px">' + esc(reach(cur)) + '</p>' + (one.length ? '' : checklist(cur));
    }
    return inner(T('Write'), canOne(as) ? T('Send a message to one person, a group or the Office. Office staff can read messages to the Office and reply.') : T('Send a message to a group or the Office. Office staff can read messages to the Office and reply.')) +
      '<section class="panel msg-write">' + H.reqKey() + to +
      '<label class="field">' + T('Subject') + '<input id="ms-title" maxlength="' + Msg.MAX_TITLE + '" value="' + esc(draft.title) + '" placeholder="' + esc(T('e.g. No meeting this Tuesday')) + '"></label>' +
      '<label class="field req">' + T('Message') + '<textarea id="ms-body" maxlength="' + Msg.MAX_BODY + '">' + esc(draft.body) + '</textarea></label>' +
      '<p id="ms-err" class="note bad" hidden></p>' +
      '<div class="btns"><button class="btn main" data-act="messages:send">' + H.icon(BUBBLE, 16) + T('Send') + '</button></div></section>' +
      '<p class="hint">' + T('Please don’t put private or medical details in a message to a group.') + '</p>';
  }
  /* "Who is this for?": the choices as big cards (the Office, chosen people, the staff, the Church Partners) and short
   * lists with coloured initials (ministers, leaders, each kind of group), each saying how many people it reaches. */
  var AUD_ICON = { one: 'M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c.8-3.800 4-6 8-6s7.2 2.200 8 6', office: 'M3 21h18M5 21V7l7-4 7 4v14M9 21v-6h6v6M9 10h.01M15 10h.01', people: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21c.6-3.6 3.4-6 7-6s6.4 2.4 7 6M16 3.5a4 4 0 0 1 0 7.5M19 14c1.8.8 2.8 3 3 7',
    staff: 'M3 7h18v13H3zM9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2', library: 'M4 19V5a2 2 0 0 1 2-2h12v16H6a2 2 0 0 0-2 2zM4 19a2 2 0 0 1 2-2h12', partners: 'M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8z' };
  var TINTS = [['#E3ECF7', '#2D5A8C'], ['#F6E3E0', '#9A3B2E'], ['#EDE6F5', '#5B3F86'], ['#E2F1EA', '#1F6B4A'], ['#F5ECD9', '#7A5300'], ['#E0EEF0', '#1F5F66'], ['#F7E4EE', '#8C2D5E']];
  function tint(s) { var h = 0; String(s || '').split('').forEach(function (c) { h = (h * 31 + c.charCodeAt(0)) % 997; }); return TINTS[h % TINTS.length]; }
  function initials(s) { var w = String(s || '?').replace(/[^\p{L}\p{N} ]/gu, ' ').trim().split(/\s+/); return ((w[0] || '?').charAt(0) + (w.length > 1 ? w[w.length - 1].charAt(0) : '')).toUpperCase(); }
  function audLabel(a) { if (a.kind === 'one') return T('One person'); return audName(a.kind, a.kind === 'direct' ? a.name || personName(a.personId, a) : a.name); }
  function audSub(a) {
    if (a.kind === 'one') return T('Search for them by name');
    if (a.kind === 'office') return T('Office staff read it and can reply');
    if (a.kind === 'library') return T('The librarians read it and can reply');
    if (a.kind === 'people') return T('You tick who gets it');
    if (a.kind === 'direct') return a.group || '';
    var n = Msg.recipients(a.kind, a.groupId, data()).length;   // the same count as "Goes to …" under the To box
    return TN('{n} person', '{n} people', n);
  }
  function badge(a, size) {
    if (AUD_ICON[a.kind]) return '<span class="ms-ico k-' + a.kind + '" style="width:' + size + 'px;height:' + size + 'px">' + H.icon(AUD_ICON[a.kind], Math.round(size * 0.55)) + '</span>';
    var t = tint(audLabel(a));
    return '<span class="ms-ini" style="width:' + size + 'px;height:' + size + 'px;background:' + t[0] + ';color:' + t[1] + '" aria-hidden="true">' + esc(initials(audLabel(a))) + '</span>';
  }
  function toButton(a) {
    return '<button type="button" class="ms-to" id="ms-to-btn" data-act="messages:choose" aria-haspopup="dialog">' + badge(a, 36) +
      '<span class="grow"><b>' + esc(audLabel(a)) + '</b><small>' + esc(audSub(a)) + '</small></span><span class="ms-to-change">' + T('Change') + '</span></button>';
  }
  /** The choices in order: big cards first, then the lists under their headings. */
  function audSections() {
    var as = audiences(), of = function (k) { return as.filter(function (a) { return a.kind === k; }); };
    var direct = of('direct'), byGroup = function (g) { return direct.filter(function (a) { return !!a.groupId === g; }); };
    return [['', (canOne(as) ? [{ kind: 'one', groupId: '' }] : []).concat(of('office'), of('library'), of('people'), of('staff'), of('partners'))], [T('Ministers'), byGroup(false)], [T('Midweek Group leaders'), byGroup(true)], [T('Care Groups'), of('care')],
      [T('Midweek Groups'), of('life')], [T('Leadership'), of('leaders')], [T('Message groups'), of('group')]].filter(function (g) { return g[1].length; });
  }
  function chooser() {
    var secs = audSections(), all = secs.reduce(function (n, g) { return n + g[1].length; }, 0);
    var tick = '<span class="ms-tick" aria-hidden="true">' + H.icon(H.ICON.check, 14) + '</span>';
    var html = H.dialogHead(T('Who is this for?')) + '<div class="dlg-body ms-choose">' +
      (all > 4 ? '<label class="ms-find-to">' + H.icon(H.ICON.search, 18) + '<input id="ms-aud-find" type="search" autocomplete="off" placeholder="' + esc(T('Search a name or group')) + '" aria-label="' + esc(T('Search a name or group')) + '"></label>' : '') +
      secs.map(function (g) {
        var onePerson = draft.to === 'one' || !!draft.only;   // searched for, or one person chosen
        var on = function (a) { return a.kind === 'one' ? onePerson : !onePerson && key(a) === draft.to; };
        var attrs = function (a) { return ' data-act="messages:pickto" data-key="' + esc(key(a)) + '" data-name="' + esc((audLabel(a) + ' ' + (a.group || '')).toLowerCase()) + '" aria-pressed="' + on(a) + '"'; };
        if (!g[0]) return '<div class="ms-cards">' + g[1].map(function (a) {
          return '<button type="button" class="ms-aud ms-card' + (on(a) ? ' on' : '') + '"' + attrs(a) + '>' + badge(a, 38) + '<b>' + esc(audLabel(a)) + '</b><small>' + esc(audSub(a)) + '</small>' + tick + '</button>';
        }).join('') + '</div>';
        return '<section class="ms-sec"><h3>' + esc(g[0]) + ' <span>' + g[1].length + '</span></h3><div class="ms-rows">' + g[1].map(function (a) {
          var sub = audSub(a);
          return '<button type="button" class="ms-aud ms-rowbtn' + (on(a) ? ' on' : '') + '"' + attrs(a) + '>' + badge(a, 36) + '<span class="grow"><b>' + esc(audLabel(a)) + '</b>' + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</span>' + tick + '</button>';
        }).join('') + '</div></section>';
      }).join('') + '<p class="empty" id="ms-aud-none" hidden>' + T('Nothing matches that.') + '</p></div>';
    H.modal(html, T('Who is this for?'));
    var find = document.getElementById('ms-aud-find');
    if (find) find.addEventListener('input', H.pause(function () {
      var any = false;
      Array.prototype.forEach.call(document.querySelectorAll('.ms-choose .ms-aud'), function (b) { b.hidden = !H.matches(b.dataset.name, find.value); if (!b.hidden) any = true; });
      Array.prototype.forEach.call(document.querySelectorAll('.ms-choose .ms-sec, .ms-choose .ms-cards'), function (s) { s.hidden = !s.querySelector('.ms-aud:not([hidden])'); });
      document.getElementById('ms-aud-none').hidden = any;
    }, 150));
  }
  /** Ticking who gets it: everyone who may be chosen ("Chosen people"), or a group's people after "Only some of them". */
  function checklist(a) {
    if (a.kind === 'direct' || a.kind === 'library') return '';   // the librarians: all of them, never ticked or named
    var box = a.kind === 'people' ? '' : '<label class="check" style="margin:-6px 0 12px"><input type="checkbox" id="ms-some"' + (draft.some ? ' checked' : '') + '><span>' + T('Only some of them') + '</span></label>';
    if (!picking(a)) return box;
    var ids = Msg.recipients(a.kind, a.groupId, data()).map(function (id) { return { id: id, name: personName(id, a) }; })
      .sort(function (x, y) { return x.name.localeCompare(y.name); });
    return box + '<div class="panel inset ms-pick-box"><p class="hint" style="margin:0 0 8px">' + T('Tick who should get it.') + '</p>' +
      (ids.length > 8 ? '<input id="ms-find" class="ms-find" autocomplete="off" placeholder="' + esc(T('Type part of their name')) + '" aria-label="' + esc(T('Type part of their name')) + '">' : '') +
      '<div class="btns" style="margin:8px 0"><button type="button" class="btn small" data-act="messages:tick" data-on="1">' + T('Tick all') + '</button><button type="button" class="btn small" data-act="messages:tick" data-on="">' + T('Untick all') + '</button></div>' +
      '<div class="ms-list">' + ids.map(function (x) {
        var p = S.get('people', x.id);   // found by the first name or the name they're known by
        return '<label class="check ms-row" data-name="' + esc((p ? H.names(p) : []).concat(x.name).join(' | ').toLowerCase()) + '"><input type="checkbox" class="ms-pick" value="' + esc(x.id) + '"' + (draft.chosen[x.id] ? ' checked' : '') + '><span>' + esc(x.name) + '</span></label>';
      }).join('') + '</div></div>';
  }
  function current() { return audiences().filter(function (x) { return key(x) === draft.to; })[0]; }
  function showReach() { var a = current(), el = document.getElementById('ms-reach'); if (a && el) el.textContent = reach(a); }
  function wireSend() {
    var to = document.getElementById('ms-to'), title = document.getElementById('ms-title'), body = document.getElementById('ms-body');
    if (!to) return;
    var oneFind = document.getElementById('ms-one-find');
    if (oneFind) oneFind.addEventListener('input', H.pause(function () {
      Array.prototype.forEach.call(document.querySelectorAll('.ms-one-list .ms-rowbtn'), function (b) { b.hidden = !H.matches(b.dataset.name, oneFind.value); });
    }, 150));
    var some = document.getElementById('ms-some');
    if (some) some.addEventListener('change', function () {   // start with everyone ticked, then untick who shouldn't get it
      var a = current(); draft.some = some.checked; draft.chosen = {};
      if (a && some.checked) Msg.recipients(a.kind, a.groupId, data()).forEach(function (id) { draft.chosen[id] = true; });
      H.render();
    });
    Array.prototype.forEach.call(document.querySelectorAll('.ms-pick'), function (c) {
      c.addEventListener('change', function () { draft.chosen[c.value] = c.checked; showReach(); });
    });
    var find = document.getElementById('ms-find');
    if (find) find.addEventListener('input', H.pause(function () {
      Array.prototype.forEach.call(document.querySelectorAll('.ms-row'), function (r) { r.hidden = !H.matches(r.dataset.name, find.value); });
    }, 200));
    title.addEventListener('input', function () { draft.title = title.value; });
    body.addEventListener('input', function () { draft.body = body.value; });
  }

  /* ---------- Sent ---------- */
  /** "Read by 3 of 5", opening to who has read it and who hasn't yet. */
  /** "Message info", as on WhatsApp: read by, delivered to, and not delivered yet (they haven't opened Church & Trellis since). */
  function readBy(m, s) {
    if (m.kind === 'office' || m.kind === 'library') return '';   // no names, no counts: read once one of them has read it
    var r = Msg.readers(m), c = Msg.counts(m), a = { kind: m.kind, groupId: m.groupId }, shared = Msg.shared(m) && firstOf(m), names = function (ids) { return ids.map(function (id) { return shared ? partOf(shared, m, id) : personName(id, a); }).sort(function (x, y) { return x.localeCompare(y); }); };
    if (!s.of) return T('Read by {n} of {total}', { n: s.n, total: s.of });
    var got = r.unread.filter(function (id) { return c.waiting.indexOf(id) < 0; });
    var list = function (title, ids, cls) { return ids.length ? '<p class="small" style="margin:6px 0 0"><b>' + esc(title) + '</b> ' + names(ids).map(function (n) { return '<span class="tag ' + cls + '">' + esc(n) + '</span>'; }).join(' ') + '</p>' : ''; };
    return '<details class="msg-read"><summary>' + T('Read by {n} of {total}', { n: s.n, total: s.of }) + '</summary>' +
      list(T('Read'), r.read, 'ok') + list(T('Delivered'), got, 'grey') + list(T('Not delivered yet'), c.waiting, 'grey') + '</details>';
  }
  var TICK = 'M2.5 8.5l3.2 3.2L13 4.4', TICK1 = 'M1 8.5l3.2 3.2L11.5 4.4', TICK2 = 'M7.2 11.2l.5.5L15 4.4';
  var STATE_WORDS = { sent: 'Sent', delivered: 'Delivered', some: 'Read by some', read: 'Read' };
  /** The style chosen on this device (Sent → What the signs mean), otherwise what the church's country is used to. */
  function markStyle() { return Msg.markStyle((S.settings() || {}).country, S.pref('msgMarks')); }
  function svg(w, h, vb, inner, extra) { return '<svg width="' + w + '" height="' + h + '" viewBox="' + vb + '" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"' + (extra || '') + '>' + inner + '</svg>'; }
  /** The drawing for a state in a style. frac: the share of people who have read it (the circle fills up with it). */
  function drawing(state, style, frac) {
    var GREY = 'var(--tick-grey)', BLUE = 'var(--tick-blue)';
    if (style === 'words') return '<span class="msg-word">' + esc(T(STATE_WORDS[state])) + '</span>';
    if (style === 'post') {   // on its way (speed lines) · arrived (closed envelope) · opened by some (grey, blue dot) · opened by everyone (blue)
      var shut = '<rect x="4.5" y="2.5" width="12.5" height="9.5" rx="1.2"/><path d="M4.8 3.2l6 4.6 6-4.6"/>';
      var open = '<path d="M4.5 6.2v6.3h12.5V6.2"/><path d="M4.5 6.2l6.25 4.5 6.25-4.5"/>';
      var flap = '<path d="M4.5 6.2l6.25-4.6 6.25 4.6"/>';
      if (state === 'sent') return svg(19, 14, '0 0 18 14', '<g stroke="' + GREY + '">' + shut + '<path d="M.8 5h2M.8 8.5h2"/></g>');
      if (state === 'delivered') return svg(19, 14, '0 0 18 14', '<g stroke="' + GREY + '">' + shut + '</g>');
      return svg(19, 14, '0 0 18 14', '<g stroke="' + (state === 'read' ? BLUE : GREY) + '">' + open + flap + '</g>' + (state === 'some' ? '<circle cx="15.8" cy="2.6" r="2.2" fill="' + BLUE + '" stroke="none"/>' : ''));
    }
    if (style === 'circle') {   // a dotted ring · a ring · a ring filling up as people read · a full circle with a tick
      if (state === 'sent') return svg(14, 14, '0 0 14 14', '<circle cx="7" cy="7" r="5.5" stroke="' + GREY + '" stroke-dasharray="2 2.3"/>');
      if (state === 'read') return svg(14, 14, '0 0 14 14', '<circle cx="7" cy="7" r="6.2" fill="' + BLUE + '" stroke="none"/><path d="M4.2 7.2l1.9 1.9 3.7-3.9" stroke="#fff"/>');
      var ring = '<circle cx="7" cy="7" r="5.5" stroke="' + GREY + '"/>';
      if (state === 'delivered') return svg(14, 14, '0 0 14 14', ring);
      var f = Math.min(Math.max(frac || 0.5, 0.08), 0.92), a = f * 2 * Math.PI, x = (7 + 5.5 * Math.sin(a)).toFixed(2), y = (7 - 5.5 * Math.cos(a)).toFixed(2);
      return svg(14, 14, '0 0 14 14', ring + '<path d="M7 7V1.5A5.5 5.5 0 0 1 ' + (f > 0.5 ? '7 12.5A5.5 5.5 0 0 1 ' : '') + x + ' ' + y + 'Z" fill="' + BLUE + '" stroke="none"/>');
    }
    // Ticks, as on WhatsApp – with the first tick blue once some (not yet everyone) have read it
    if (state === 'sent') return svg(17, 13, '0 0 16 13', '<path d="' + TICK + '" stroke="' + GREY + '"/>');
    return svg(17, 13, '0 0 16 13', '<path d="' + TICK1 + '" stroke="' + (state === 'delivered' ? GREY : BLUE) + '"/><path d="' + TICK2 + '" stroke="' + (state === 'read' ? BLUE : GREY) + '"/>');
  }
  /** One grey tick: sent · two grey ticks: delivered to everyone · first tick blue: read by some · two blue ticks: read by everyone. */
  function statusMark(m) {
    var state = Msg.status(m, S.list('people')), text = T(STATE_WORDS[state]), c = Msg.counts(m, S.list('people'));
    // A button: tapping it shows what the sign means for a few seconds (a phone has no hover for the title)
    return '<button type="button" class="msg-status ' + state + '" data-act="messages:mark" data-state="' + state + '" aria-label="' + esc(text) + '" title="' + esc(text) + '">' + drawing(state, markStyle(), c.of ? c.read / c.of : 0) + '</button>';
  }
  /** Tapping a sign: a small bubble above it says what it means, then goes away by itself. */
  var markTimer = null;
  function showMark(el) {
    var old = document.querySelector('.msg-mark-tip'); if (old) old.remove();
    clearTimeout(markTimer);
    if (old && old._for === el) return;   // tapping the same sign again just closes it
    var mean = MEANINGS.filter(function (x) { return x[0] === el.dataset.state; })[0]; if (!mean) return;
    var tip = document.createElement('span');
    tip.className = 'msg-mark-tip'; tip.setAttribute('role', 'status'); tip.textContent = T(mean[1]); tip._for = el;
    el.parentNode.appendChild(tip);
    markTimer = setTimeout(function () { tip.remove(); }, 4000);
  }
  /** What the signs mean, folded under the tabs of Sent, with a choice of how they are drawn (kept on this device):
   *  four picture cards showing each style's steps, what it does, and which apps and countries use it. */
  var STYLES = [
    ['ticks', 'Ticks', 'Grey ticks turn blue as people read it', 'Like WhatsApp · used worldwide'],
    ['post', 'Envelopes', 'The envelope opens when it’s read', 'Like the post'],
    ['circle', 'Circles', 'The circle fills up as people read it', 'Like DingTalk · China'],
    ['words', 'Words', 'Says it in words: Sent, Delivered, Read', 'Like iMessage on iPhone, LINE (Japan, Thailand, Taiwan) and QQ (China)']];
  var MEANINGS = [['sent', 'Sent: on its way. Not everyone has opened Church & Trellis since.'], ['delivered', 'Delivered: it has reached everyone, but no one has read it yet.'],
    ['some', 'Read by some: it has reached everyone, and some have read it.'], ['read', 'Read: everyone has read it.']];
  function styleCard(x, chosen) {
    var steps = x[0] === 'words' ? ['sent', 'read'] : ['sent', 'delivered', 'some', 'read'];
    return '<label class="msg-style' + (chosen ? ' on' : '') + '" data-style="' + x[0] + '"><input type="radio" class="sr-only" name="ms-marks" value="' + x[0] + '"' + (chosen ? ' checked' : '') + '>' +
      (chosen ? '<span class="msg-style-tick" aria-hidden="true">' + svg(12, 12, '0 0 16 13', '<path d="' + TICK + '" stroke="#fff" stroke-width="2.4"/>') + '</span>' : '') +
      '<b>' + esc(T(x[1])) + '</b><span class="msg-style-steps" aria-hidden="true">' + steps.map(function (st) {
        return '<span class="msg-status ' + st + '">' + drawing(st, x[0], 0.5) + '</span>';
      }).join('<span class="msg-style-arrow">›</span>') + '</span><span class="msg-style-what">' + esc(T(x[2])) + '</span><span class="msg-style-like">' + esc(T(x[3])) + '</span></label>';
  }
  function legend() {
    var style = markStyle();
    return '<details class="panel msg-legend"><summary>' + T('What the signs mean') + '</summary><ul class="msg-legend-list">' + MEANINGS.map(function (x) {
      return '<li><span class="msg-status ' + x[0] + '">' + drawing(x[0], style, 0.5) + '</span><span>' + esc(T(x[1])) + '</span></li>';
    }).join('') + '</ul><p class="hint">' + T('A message to the Office counts as read as soon as someone in the office reads it.') + '</p>' +
      '<fieldset class="msg-styles"><legend>' + T('How should the delivery signs look?') + '</legend><div class="msg-style-grid">' +
      STYLES.map(function (x) { return styleCard(x, x[0] === style); }).join('') + '</div></fieldset></details>';
  }
  var legendOpen = false;
  function wireSent() {
    var d = document.querySelector('.msg-legend'); if (!d) return;
    if (legendOpen) d.open = true;
    d.addEventListener('toggle', function () { legendOpen = d.open; });
    Array.prototype.forEach.call(d.querySelectorAll('input[name="ms-marks"]'), function (r) {
      r.addEventListener('change', function () { if (r.checked) { S.pref('msgMarks', r.value); legendOpen = true; H.render(); } });
    });
  }
  /** Sent: your own messages. All messages (Administrators and Pastors): everyone's. */
  function renderSent(everyone) {
    var u = me(), all = !!everyone && manager(), list = Msg.sent(S.list('messages'), u.id, all);
    var html = head(all ? T('Every message sent in Church & Trellis, newest first. You can delete any of them.') : T('Messages you have sent, newest first.'), all ? 'all' : 'sent');
    if (!list.length) return html + '<p class="empty">' + T('Nothing sent yet.') + '</p>';
    if (list.some(function (m) { return m.fromId === u.id; })) html += legend();   // the signs are only on your own messages
    return html + '<section class="msg-chat">' + list.map(function (m) {
      var s = Msg.seen(m), mine = m.fromId === u.id;
      // Your own messages are bubbles on the right with ticks by the time; others' (Administrators and Pastors see all) on the left
      return '<article class="msg ' + (mine ? 'out' : 'in') + '" data-id="' + esc(m.id) + '"><div class="msg-top"><b>' + esc(ledHead(m) || m.title || audName(m.kind, m.audience)) + '</b>' +
        (Msg.mayDelete(m, who()) ? H.menu('⋯', ['<button class="menu-danger" data-act="messages:del" data-id="' + esc(m.id) + '">' + H.icon(H.ICON.trash, 16) + T('Delete the message') + '</button>'], 'row-menu', T('Delete the message')) : '') + '</div>' +
        '<div class="msg-who">' + (mine ? '' : T('From {name}', { name: esc(sender(m)) }) + ' · ') + T('To {who}', { who: audLong(m) }) + '</div>' +
        '<p class="msg-body">' + bodyHtml(m.body) + '</p>' +
        '<div class="msg-foot"><span class="grow">' + (m.showFrom && m.showFrom > Date.now() ? '<span class="tag grey">' + esc(T('Goes out {when}', { when: H.fmt(LeaveCore.iso(new Date(m.showFrom))) + ' ' + new Date(m.showFrom).toTimeString().slice(0, 5) })) + '</span>' : m.kind === 'office' ? '' : readBy(m, s)) + '</span><span class="msg-time">' + esc(when(m.createdAt)) + (mine ? statusMark(m) : '') + '</span></div></article>';
    }).join('') + '</section>';
  }

  /* ---------- Message groups (Administrators and Pastors) ---------- */
  function groups() { return S.list('msgGroups').slice().sort(function (a, b) { return String(a.name).localeCompare(String(b.name)); }); }
  function adults(exclude) {
    return S.find('people', function (p) { return p.active !== false && p.familyRole !== 'child' && p.category !== 'Deceased' && p.firstName !== 'Deleted' && !p.mergedInto && !p.binnedAt && exclude.indexOf(p.id) < 0; })
      .sort(function (a, b) { return H.name(a).localeCompare(H.name(b)); });
  }
  function renderGroups() {
    if (!manager()) return inner(T('Message groups'), '') + '<p class="empty">' + T('Only Administrators and Pastors can set up message groups.') + '</p>';
    var gs = groups(), finder = window.CareUI && CareUI.finder;
    return inner(T('Message groups'), T('Groups you can send messages to, besides Care Groups, the staff and Church Partners – for example Worship team leaders or the Alpha team. Leaders can send messages to their own group.')) +
      '<section class="panel"><h2>' + T('Add a message group') + '</h2><div class="row" style="gap:10px;flex-wrap:wrap"><label class="field req grow" style="margin:0">' + T('Name') + '<input id="mg-new" placeholder="' + esc(T('e.g. Worship team leaders')) + '"></label><button class="btn soft" data-act="messages:addgroup" style="align-self:end">' + H.icon(H.ICON.plus, 16) + T('Add') + '</button></div></section>' +
      (gs.length ? '<div class="grid2 msg-groups">' + gs.map(function (g) {
        var ms = (g.memberIds || []).map(function (id) { return S.get('people', id) || { id: id, firstName: T('Someone'), lastName: '' }; }).sort(function (a, b) {
          var la = Msg.leads(g, a.id) ? 0 : 1, lb = Msg.leads(g, b.id) ? 0 : 1; return la - lb || H.name(a).localeCompare(H.name(b)); });
        return '<section class="panel"><div class="row cg-head"><div class="grow"><h2 style="margin:0">' + esc(g.name) + '</h2><span class="muted small">' + TN('{n} person', '{n} people', ms.length) + '</span></div><span class="cg-tools">' +
          '<a class="icon-btn ghost" href="#/messages/send/group/' + esc(g.id) + '" aria-label="' + esc(T('Send a message to {name}', { name: g.name })) + '" title="' + esc(T('Send a message')) + '">' + H.icon(BUBBLE, 16) + '</a>' +
          '<button class="icon-btn ghost" data-act="messages:rename" data-id="' + esc(g.id) + '" aria-label="' + esc(T('Rename {name}', { name: g.name })) + '" title="' + esc(T('Rename')) + '">' + H.icon('M4 20h4L20 8l-4-4L4 16zM14 6l4 4', 16) + '</button>' +
          '<button class="icon-btn ghost" data-act="messages:delgroup" data-id="' + esc(g.id) + '" aria-label="' + esc(T('Delete {name}', { name: g.name })) + '" title="' + esc(T('Delete the group')) + '">' + H.icon(H.ICON.trash, 16) + '</button></span></div>' +
          (ms.length ? '<div class="list" style="margin-top:8px">' + ms.map(function (p) {
            var isL = Msg.leads(g, p.id);
            return '<div class="item">' + H.avatar(p, 32) + '<span class="grow"><a class="name-chip" href="#/people/p/' + esc(p.id) + '">' + esc(H.name(p)) + '</a>' + (isL ? ' <span class="tag ok">' + T('Leader') + '</span>' : '') + '</span>' +
              '<button class="icon-btn ghost cg-lead' + (isL ? ' on' : '') + '" data-act="messages:lead" data-g="' + esc(g.id) + '" data-id="' + esc(p.id) + '" aria-pressed="' + isL + '" aria-label="' + esc(T(isL ? 'Not a leader' : 'Make leader') + ': ' + H.name(p)) + '" title="' + esc(T(isL ? 'Not a leader' : 'Make leader')) + '">' + H.icon(STAR, 16) + '</button>' +
              '<button class="icon-btn ghost" data-act="messages:out" data-g="' + esc(g.id) + '" data-id="' + esc(p.id) + '" aria-label="' + esc(T('Take {name} out', { name: H.name(p) })) + '" title="' + esc(T('Take out of the group')) + '">' + H.icon(H.ICON.x, 16) + '</button></div>';
          }).join('') + '</div>' : '<p class="muted">' + T('No one yet.') + '</p>') +
          (finder ? '<div style="margin-top:10px">' + finder('m-' + g.id, adults(g.memberIds || []), 'messages:add', { g: g.id }, null, T('Add someone: type part of their name')) + '</div>' : '') + '</section>';
      }).join('') + '</div>' : '<p class="empty">' + T('No message groups yet.') + '</p>');
  }
  function saveGroup(g, why) { S.put('msgGroups', g, why); H.render(); }

  // A new message starts with one person again, unless something has been written and not sent
  if (typeof window !== 'undefined') window.addEventListener('hashchange', function () {
    if (!draft.title && !draft.body) { draft.to = ''; draft.some = false; draft.chosen = {}; draft.only = ''; draft.tpl = ''; }
  });

  H.register({
    id: 'messages', name: 'Messages', desc: 'Messages from the church to you and your groups', icon: BUBBLE, tint: '#2F6FB0',
    render: function (p) {
      if (p[0] === 'send') return renderSend(p.slice(1).join('/'));
      if (p[0] === 'sent') return renderSent(false);
      if (p[0] === 'all') return renderSent(true);
      if (p[0] === 'groups') return renderGroups();
      return renderInbox();
    },
    after: function (p) {
      if (p[0] === 'send') wireSend();
      else if (p[0] === 'sent' || p[0] === 'all') wireSent();
      else if (!p[0]) setTimeout(markShown, 300);
    },
    badge: function () { return unreadCount(); },
    stat: function () { var n = unreadCount(); return n ? TN('{n} new message', '{n} new messages', n) : T('Messages from the church to you and your groups'); },
    todos: function () { var n = unreadCount(); return n ? [{ text: TN('{n} new message', '{n} new messages', n), href: '#/messages', tag: 'Messages', mine: true }] : []; },
    actions: {
      send: function () {
        var a = audiences().filter(function (x) { return key(x) === (document.getElementById('ms-to') || {}).value; })[0], e = document.getElementById('ms-err');
        var title = document.getElementById('ms-title').value, body = document.getElementById('ms-body').value;
        var m = a ? Msg.make(a, title, body, a.kind === 'library' ? writer() : me(), data(), picking(a) ? ticked() : null) : { error: 'nobody' };
        if (m.error) {
          e.textContent = m.error === 'empty' ? T('Write the message first.') : m.error === 'long' ? T('The message is too long – please shorten it.') : m.error === 'none' ? T('Tick who should get it.') : m.error === 'grownup' ? T('Please speak to a parent or a leader at church about this.') : T('There is no one in that group yet.');
          if (!a && choosingOne(audiences())) e.textContent = T('Choose who it’s for.');
          e.hidden = false; return;
        }
        var n = m.to.filter(function (x) { return x !== m.fromId; }).length;
        if (m.kind === 'direct' && !m.audience) m.audience = personName(a.personId, a);
        H.modal(H.dialogHead(T('Send this message?'), m.kind === 'people' || m.kind === 'direct' ? audLong(m) : audName(a.kind, a.name)) + '<div class="dlg-body"><p>' + (m.kind === 'office' || m.kind === 'library' ? esc(reach(a)) : m.kind === 'direct' ? esc(T('Only {name} will see it.', { name: m.audience })) : esc(TN('It goes to {n} person.', 'It goes to {n} people.', n))) + '</p>' +
          (m.title ? '<p><b>' + esc(m.title) + '</b></p>' : '') + '<p class="msg-body">' + bodyHtml(m.body) + '</p></div>' +
          '<div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Cancel') + '</button><button class="btn main" data-act="messages:sendnow">' + T('Send') + '</button></div>', T('Send this message?'));
        pending = m;
      },
      sendnow: function () {
        var m = pending; if (!m) return; pending = null;
        var target = m.kind === 'office' ? 'the Office' : m.kind === 'library' ? Msg.libraryWho(m.audience, 2) : m.kind === 'people' ? 'chosen people' : m.kind === 'direct' ? 'one person' : (m.some ? 'some of ' : '') + (m.kind === 'staff' ? 'the staff' : m.kind === 'partners' ? 'the Church Partners' : m.audience);
        S.put('messages', m, 'Sent a message to ' + target + (m.kind === 'office' ? '' : ' (' + m.to.length + (m.to.length === 1 ? ' person)' : ' people)')));
        draft = { to: '', title: '', body: '', some: false, chosen: {}, only: '', tpl: '' };
        H.closeModal(); H.toast(T('Message sent')); H.go('messages/sent');
      },
      reply: function (el) { var m = S.get('messages', el.dataset.id); if (m && Msg.mayReply(m, who(), data())) replyDialog(m); },
      replysend: function (el) {
        var o = S.get('messages', el.dataset.id), box = document.getElementById('ms-reply'), e = document.getElementById('ms-rerr');
        if (!o || !box || !Msg.mayReply(o, who(), data())) { H.closeModal(); return; }
        var m = Msg.reply(o, box.value, me(), S.myIds());
        if (m.error) { e.textContent = m.error === 'empty' ? T('Write the message first.') : m.error === 'long' ? T('The message is too long – please shorten it.') : T('Couldn’t send the reply.'); e.hidden = false; return; }
        S.put('messages', m, 'Replied to a message (' + (m.to.length > 1 ? 'to everyone in the conversation)' : 'to one person)'));
        H.closeModal(); H.toast(T('Reply sent')); H.render();
      },
      choose: function () { chooser(); },
      one: function (el) {   // the person picked in the search: to them alone, shown by name
        draft.to = 'people'; draft.some = false; draft.chosen = {}; draft.chosen[el.dataset.id] = true; draft.only = el.dataset.id;
        H.render();
      },
      pickto: function (el) {   // a choice in "Who is this for?": it becomes the To, and the page is drawn again
        if (el.dataset.key !== draft.to || draft.only) { draft.to = el.dataset.key; draft.some = false; draft.chosen = {}; }
        draft.only = '';   // choosing from the list means choosing again: back to the usual checklist
        H.closeModal(); H.render();
      },
      mark: function (el) { showMark(el); },   // tapping the ticks (or envelope, circle, words) by a message's time
      tick: function (el) {   // Tick all / Untick all – the people shown (after typing part of a name, only those)
        Array.prototype.forEach.call(document.querySelectorAll('.ms-row'), function (r) {
          if (r.hidden) return; var c = r.querySelector('.ms-pick'); c.checked = !!el.dataset.on; draft.chosen[c.value] = c.checked;
        });
        showReach();
      },
      del: function (el) {
        var m = S.get('messages', el.dataset.id); if (!m || !Msg.mayDelete(m, who()) || !H.confirmBtn(el, '✕?')) return;
        S.remove('messages', m.id, 'Deleted a message sent to ' + (m.audience || m.kind)); H.render(); H.toast(T('Message deleted'));
      },
      addgroup: function () {
        var n = document.getElementById('mg-new').value.trim(); if (!n) { H.toast(T('Give the group a name'), true); return; }
        if (S.list('msgGroups').some(function (g) { return String(g.name).toLowerCase() === n.toLowerCase(); })) { H.toast(T('There is already a group with that name'), true); return; }
        saveGroup({ name: n, memberIds: [], leaderIds: [] }, 'Added the message group ' + n); H.toast(T('Message group added'));
      },
      rename: function (el) {
        var g = S.get('msgGroups', el.dataset.id); if (!g) return;
        H.modal(H.dialogHead(T('Rename {name}', { name: g.name })) + '<div class="dlg-body"><label class="field req">' + T('Name') + '<input id="mg-name" value="' + esc(g.name) + '"></label></div>' +
          '<div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Cancel') + '</button><button class="btn main" data-act="messages:saverename" data-id="' + esc(g.id) + '">' + T('Save') + '</button></div>', T('Rename'));
      },
      saverename: function (el) {
        var g = JSON.parse(JSON.stringify(S.get('msgGroups', el.dataset.id) || null)), n = document.getElementById('mg-name').value.trim(); if (!g || !n) return;
        var was = g.name; g.name = n; H.closeModal(); saveGroup(g, 'Renamed the message group ' + was + ' to ' + n);
      },
      delgroup: function (el) {
        var g = S.get('msgGroups', el.dataset.id); if (!g || !H.confirmBtn(el, '✕?')) return;
        S.remove('msgGroups', g.id, 'Deleted the message group ' + g.name + ' (' + (g.memberIds || []).length + ' people)'); H.render(); H.toast(T('Message group deleted'));
      },
      add: function (el) {
        var g = S.get('msgGroups', el.dataset.g), p = S.get('people', el.dataset.id); if (!g || !p) return;
        var x = Msg.placeIn(g, p.id, false, Msg.nameOf(p)); if (x) saveGroup(x, 'Added ' + H.name(p) + ' to the message group ' + g.name);
        H.toast(T('{name} added to the group', { name: H.name(p) }));
        var again = document.querySelector('.cg-q[data-for="m-' + g.id + '"]'); if (again) again.focus();
      },
      lead: function (el) {
        var g = S.get('msgGroups', el.dataset.g), p = S.get('people', el.dataset.id); if (!g || !p) return;
        var x = Msg.placeIn(g, p.id, !Msg.leads(g, p.id), Msg.nameOf(p)); if (x) saveGroup(x, (Msg.leads(x, p.id) ? 'Made ' : 'No longer ') + H.name(p) + ' a leader of the message group ' + g.name);
      },
      out: function (el) {
        var g = S.get('msgGroups', el.dataset.g); if (!g) return;
        var p = S.get('people', el.dataset.id), x = Msg.takeOut(g, el.dataset.id); if (x) saveGroup(x, 'Took ' + (p ? H.name(p) : 'someone') + ' out of the message group ' + g.name);
        H.toast(T('Taken out of the group'));
      }
    }
  });
})();
