/* Church & Trellis – Service plan: what happens in each service and who leads it. The church's planners put it together and save it: whoever
 * may set service dates (rosters.dates), who also send it to the people serving, and the service planners the church chose (order.plan), who
 * never send it. The people serving see their own part, the congregation sees This Sunday on Home.
 * Off until an Administrator switches it on (Settings → Apps; js/access.js PARTS 'order').
 * Routes: #/order (the coming services), #/order/<service> (one service), #/order/setup (the Bible translation, the service planners, the slides).
 * The rules: js/order.js (pure); the look and the two printed sheets: css/order.css.
 * The order is kept on the service's own record. Save writes only the plan's own boxes (Store.planSave), one write for a whole editing session;
 * sending it and "our usual plan" go through Store.put('services', …).
 * Notes, items for the team only and drafts are hidden by these screens, not by the database (everyone signed in reads services).
 *
 * Two doors for later parts, used only when they are there:
 *   window.SongsUI = { render(parts) → html: the Songs tab (#/order/songs); allowed() → may this person have it (else planners);
 *                      pick(item, done): choose a song for a song item, then done({ song, key, t }); linked(id): which song an item is;
 *                      report(): the CCLI report (#/order/ccli, planners); setup(): the song settings under Set up;
 *                      setList(service, 'print' | 'csv'); actions: its buttons, registered here as order:song-… }   (js/songs-ui.js)
 *   window.Stand   = { render(serviceId) → html }: #/order/stand/<service>, "Music stand" on a sent order (a draft: planners). */
(function () {
  'use strict';
  var H = Hub, S = Store, R = RosterCore, V = Serving, O = Order, T = I18n.t, TN = I18n.tn, esc = H.esc;
  var TX = function (s) { return s; };   // translated where shown
  var ICON = 'M9 6h11M9 12h11M9 18h7M4.5 6h.01M4.5 12h.01M4.5 18h.01';
  var UP = 'M6 14l6-6 6 6', DOWN = 'M6 10l6 6 6-6', PEN = 'M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4';
  var ADD = 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2.5 21a6.5 6.5 0 0 1 13 0M19 8v6M16 11h6';
  var GRIP = 'M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01';
  var DAYS = [TX('Sunday'), TX('Monday'), TX('Tuesday'), TX('Wednesday'), TX('Thursday'), TX('Friday'), TX('Saturday')];
  // Only translations Bible Gateway was seen to have (its list of versions, December 2026: none in Afrikaans, isiZulu, isiXhosa or Sesotho)
  var BIBLES = [['NIV', 'New International Version'], ['ESV', 'English Standard Version'], ['NLT', 'New Living Translation'], ['NKJV', 'New King James Version'],
    ['GNT', 'Good News Translation'], ['CEV', 'Contemporary English Version'], ['KJV', 'King James Version']];

  var draft = null;     // what a planner is working on: { id, userId, base, items, fresh, from, dirty, saving (on its way), failed (it was not saved) }
  var editing = null;   // the item open in the dialog: { id, song, list: those chosen to lead it when there are several }
  var showAll = false;

  /* ---------- reading what is there ---------- */
  /** May send a plan, empty one that was sent and make it the usual one: who may set service dates. */
  function sender() { return H.can('rosters.dates'); }
  /** May put a plan together: they, and the service planners (firestore.rules lets those change order and orderLog, nothing else). */
  function planner() { return sender() || H.can('order.plan'); }
  function settings() { return S.settings() || {}; }
  function services() { return S.list('services'); }
  function service(id) { return id ? S.get('services', id) : null; }
  function myIds() { return S.preview() ? [] : S.myIds(); }
  function dow(iso) { var p = String(iso).split('-'); return new Date(+p[0], +p[1] - 1, +p[2]).getDay(); }
  function day(iso) { return T(DAYS[dow(iso)]); }
  /** "Sunday 27 Dec 2026" */
  function longDate(iso) { var p = String(iso).split('-'); return day(iso) + ' ' + +p[2] + ' ' + I18n.mon()[+p[1] - 1] + ' ' + p[0]; }
  function uniq(list) { return list.filter(function (x, i) { return x && list.indexOf(x) === i; }); }
  function copy(a, b) { return Object.assign({}, a, b); }
  function posName(id) { return (S.get('positions', id) || {}).name || ''; }
  function personName(id) { var p = S.get('people', id); return p ? H.name(p) : ''; }
  /** My scheduled positions at this service (position ids): never a draft or a declined one. */
  function myPositions(s) {
    var ids = myIds();
    return uniq(S.list('assignments').filter(function (a) { return a.serviceId === s.id && ids.indexOf(a.personId) >= 0 && a.status !== 'declined' && !R.isDraft(a); }).map(function (a) { return a.positionId; }));
  }
  /** Who holds a position at this service, as far as this phone may see. */
  function holders(posId, s) {
    var out = S.list('assignments').filter(function (a) { return a.serviceId === s.id && a.positionId === posId && a.status !== 'declined' && !R.isDraft(a); }).map(function (a) { return personName(a.personId); }).filter(Boolean);
    if (!out.length) { var c = S.get('crews', s.id); if (c) out = (c.list || []).filter(function (l) { return l.p === posId; }).map(function (l) { return l.n; }); }
    return uniq(out);
  }
  function myItems(s, items) { return O.mine(items, S.list('assignments'), myIds(), s.id); }
  function serving(s) { var ids = myIds(); return myPositions(s).length > 0 || O.clean(s.order).some(function (x) { return O.leaders(x).some(function (l) { return l.who && ids.indexOf(l.who) >= 0; }); }); }
  /** Planners, and the people serving once it is sent, see everything; everyone else what the congregation may see. */
  function full(s) { return planner() || (O.state(s) === 'ready' && serving(s)); }
  /** Who leads, in words. named = only the name of a person, never the position's. */
  function leaderText(x, s, named) {
    return uniq(O.leaders(x).reduce(function (out, l) {
      if (l.pos) { var n = holders(l.pos, s); return out.concat(n.length ? n : named ? [] : [posName(l.pos)]); }
      return out.concat(l.who ? personName(l.who) : l.name);
    }, [])).join(', ');
  }
  /** The roster positions an item names. */
  function roles(x) { return O.leaders(x).map(function (l) { return l.pos; }).filter(Boolean); }
  function names(s) { return function (kind, id) { return kind === 'pos' ? holders(id, s).join(', ') || posName(id) : kind === 'role' ? posName(id) : kind === 'who' ? personName(id) : ''; }; }
  /** "Your part": my positions, and the items that are mine with their times. */
  function myPart(s, items) {
    var at = {}; O.times(items, s.time).items.forEach(function (t) { at[t.id] = t.at; });
    return uniq(myPositions(s).map(posName)).concat(myItems(s, items).map(function (x) { return O.label(x, items) + (at[x.id] ? ' ' + at[x.id] : ''); })).join(' · ');
  }
  function passage(ref, s) {
    var b = O.bibleFor(s, settings());
    return '<a class="od-ref" href="' + esc(O.bibleLink(ref, b)) + '" target="_blank" rel="noopener">' + esc(ref) + '</a>' + (b.name ? ' <span class="muted small">' + esc(b.name) + '</span>' : '');
  }
  function chip(s) {
    if (R.isCancelled(s)) return '<span class="tag od-off">' + T('Cancelled') + '</span>';
    var st = O.state(s);
    return st === 'ready' ? '<span class="tag od-sent">' + T('Sent') + '</span>' : st === 'draft' ? '<span class="tag">' + T('Draft') + '</span>' : '<span class="tag grey">' + T('Not planned yet') + '</span>';
  }

  /* ---------- "I've practised it" (js/order.js ticked) ---------- */
  function shown(a) { return a.status !== 'declined' && !R.isDraft(a); }
  /** My own scheduled position for this reading, once I said yes to it: only then may I tick it (js/order.js mayTick says where the button is). */
  function myReading(x, s) {
    if (s.date < H.today()) return null;
    var ids = myIds();
    return S.find('assignments', function (a) { return ids.indexOf(a.personId) >= 0 && O.mayTick(a, x, s); })[0] || null;
  }
  /** The reader's button; for the planners, who has practised it. */
  function tickHtml(x, s, can) {
    var a = myReading(x, s), on = a && O.practised(a, x);
    var btn = a ? '<div><button type="button" class="btn small od-chip od-tick" data-act="order:tick" data-id="' + esc(x.id) + '" data-service="' + esc(s.id) + '" aria-pressed="' + !!on + '">' + (on ? '✓ ' : '') + T('I’ve practised it') + '</button></div>' : '';
    var posts = roles(x);
    if (!can || x.k !== 'reading' || !posts.length || !x.ref) return btn;
    var turns = S.find('assignments', function (y) { return y.serviceId === s.id && posts.indexOf(y.positionId) >= 0 && shown(y); });
    var done = turns.filter(function (y) { return O.practised(y, x) && !(a && y.id === a.id); });
    if (!done.length) return btn;
    var who = uniq(done.map(function (y) { return personName(y.personId); })).join(', ');
    return btn + '<span class="tag od-sent od-done">✓ ' + (turns.length > 1 && who ? esc(T('Practised: {names}', { names: who })) : T('Practised')) + '</span> ';
  }

  /* ---------- the service's Google Slides file (settings.slides: { regular service: link }), made by robot/service-slides.js ---------- */
  /** The file's id in a Google Slides link; '' for anything else (robot/service-slides.js fileId is the same). */
  function slidesFile(link) { var m = /^https:\/\/docs\.google\.com\/presentation\/(?:u\/\d+\/)?d\/([A-Za-z0-9_-]{20,100})(?:[/?#]|$)/.exec(String(link || '').trim()); return m ? m[1] : ''; }
  function slidesUrl(id) { return 'https://docs.google.com/presentation/d/' + id + '/edit'; }
  /** The link on a plan that was sent, for the planners and the people serving – only on the service whose slides are in that file now: the
   *  next one sent of its regular service, within a week (robot/service-slides.js nextFor). */
  function slidesLink(s) {
    var slot = V.slotOf(s), id = slidesFile((settings().slides || {})[slot]), today = H.today(), last = R.addDays(today, 7);
    if (!id || !full(s) || !V.slots(settings()).some(function (x) { return x.id === slot; })) return '';
    var next = services().filter(function (x) { return x.date >= today && x.date <= last && !x.special && V.slotOf(x) === slot && !R.isCancelled(x) && O.state(x) === 'ready'; }).sort(V.byWhen)[0];
    if (!next || next.id !== s.id) return '';
    return '<p class="od-slides"><a class="od-ref" href="' + esc(slidesUrl(id)) + '" target="_blank" rel="noopener">' + T('Open the slides') + '</a> <span class="muted small">' +
      T('A Google Slides file. After a change to the plan it can take some hours before the slides are made again. From an hour before the service they stay as they are: make a late change in the file by hand.') + '</span></p>';
  }

  /* ---------- the pages' heads ---------- */
  function songsAllowed() { var x = window.SongsUI; return !!x && (x.allowed ? !!x.allowed() : planner()); }
  function tabs(on) {
    var list = [['', TX('Services')]];
    if (songsAllowed()) list.push(['songs', TX('Songs')]);
    if (H.can('settings.manage')) list.push(['setup', TX('Set up')]);
    return list.length < 2 ? '' : '<nav class="seg od-tabs">' + list.map(function (x) { return '<a href="#/order' + (x[0] ? '/' + x[0] : '') + '"' + (on === x[0] ? ' class="on"' : '') + '>' + T(x[1]) + '</a>'; }).join('') + '</nav>';
  }
  function head(on, btns) {
    return '<div class="page-head"><div><h1>' + T('Service plan') + '</h1><p class="lead">' + T('What happens in each service, and who leads it.') + '</p></div>' + (btns ? '<div class="btns sg-top">' + btns + '</div>' : '') + '</div>' + tabs(on);
  }
  /** A page opened from ☰ (Import songs, CCLI report): a way back above its own title, and no tabs. */
  function subHead(title) {
    return H.back('#/order/songs', T('Songs')) + '<div class="page-head"><div><h1>' + title + '</h1></div></div>';
  }

  /* ---------- the coming services ---------- */
  function listPage() {
    var today = H.today(), can = planner();
    var list = services().filter(function (s) { return s.date >= today && (can || O.state(s) === 'ready'); }).sort(V.byWhen);
    var shown = showAll ? list : list.slice(0, 8);
    var empty = can ? '<section class="panel"><p class="empty">' + T('There are no coming services yet. They come from Rosters.') + '</p>' +
      (H.isOn('rosters') ? '<a class="btn soft" href="#/rosters">' + T('Open Rosters') + '</a>' : '') + '</section>' :
      '<section class="panel"><p class="empty">' + T('Nothing has been sent yet. A service’s plan appears here once it is sent to the people serving.') + '</p></section>';
    return head('') + (list.length ? '<div class="od-cards">' + shown.map(function (s) {
      var part = O.state(s) === 'ready' || can ? myPart(s, O.clean(s.order)) : '';
      return '<a class="panel od-card" href="#/order/' + esc(s.id) + '"><span class="od-when"><b>' + esc(H.fmt(s.date)) + '</b><span>' + esc(s.time) + ' · ' + esc(s.name) + '</span></span>' + chip(s) +
        (part ? '<span class="od-part">' + T('Your part') + ': ' + esc(part) + '</span>' : '') + '</a>';
    }).join('') + '</div>' + (list.length > shown.length ? '<button class="btn quiet" data-act="order:all">' + T('Show all {n}', { n: list.length }) + '</button>' : '') : empty);
  }

  /* ---------- one service ---------- */
  /* ---------- the roster ---------- */
  /** The roster positions this service really has: those of its regular service, and for communion only when there is communion. */
  function servicePositions(s) {
    var st = settings(), slot = V.allSlots(st).filter(function (y) { return y.id === V.slotOf(s); })[0] || { id: V.slotOf(s), special: !!s.special }, communion = V.hasCommunion(s, st);
    return V.structure(slot, S.list('teams'), S.list('positions')).reduce(function (all, g) { return all.concat(g.positions); }, [])
      .filter(function (p) { return communion || !V.isCommunion(p); });
  }
  function fill(s, items) { return O.fill(items, servicePositions(s)); }
  /** Is this service's published roster out, and all of it on this phone? Never counted from a draft. */
  function rosterOut(s) {
    var ym = R.monthOf(s.date), periods = S.list('rosterPeriods');
    if (!S.rosterHere() || s.date < H.today() || R.isCancelled(s) || R.periodState(periods, ym) !== 'published') return false;
    var on = S.find('assignments', function (a) { return a.serviceId === s.id; });
    // No record for the month (or none on this phone): only once somebody is on this service
    return !on.some(function (a) { return R.isDraft(a); }) && (periods.some(function (p) { return p.id === ym; }) || on.length > 0);
  }
  /** For planners: how many people the roster still needs for this position, when it is out. A learner fills no place. */
  function needed(posId, s) {
    var p = S.get('positions', posId); if (!p || !planner() || !rosterOut(s) || !servicePositions(s).some(function (y) { return y.id === posId; })) return 0;
    var n = S.find('assignments', function (a) { return a.serviceId === s.id && a.positionId === posId && a.status !== 'declined' && !a.trainee; }).length;
    return Math.max(0, R.neededFor(p, s) - n);
  }
  function needTag(n) { return n ? ' <span class="tag warn od-need">' + esc(TN('{n} more needed', '{n} more needed', n)) + '</span>' : ''; }
  /** May this person put someone on this position, in Rosters' own window (js/mod-rosters.js RosterDoor)? */
  function mayAdd(s, posId) { return !!window.RosterDoor && window.RosterDoor.may(s.id, posId); }
  /** The service's other roster positions, with their people: those no item names. For those who see the whole plan. */
  function also(s, items) {
    var used = {}; items.forEach(function (x) { roles(x).forEach(function (id) { used[id] = 1; }); });
    return servicePositions(s).filter(function (p) { return !used[p.id]; }).map(function (p) {
      return { id: p.id, name: p.name, people: holders(p.id, s), need: needed(p.id, s), add: mayAdd(s, p.id) };
    }).filter(function (x) { return x.people.length || x.need || x.add; });
  }
  var alsoOpen = {};   // which plans have "Also serving" open, so that it stays open when the page is drawn again
  function alsoHtml(s, items) {
    var list = also(s, items); if (!list.length) return '';
    return '<details class="panel od-also" data-id="' + esc(s.id) + '"' + (alsoOpen[s.id] ? ' open' : '') + '><summary>' + T('Also serving') + '</summary><ul>' + list.map(function (x) {
      return '<li><span class="grow"><b>' + esc(x.name) + '</b><span class="od-who">' + esc(x.people.join(', ')) + needTag(x.need) + '</span></span>' +
        (x.add ? '<button type="button" class="icon-btn ghost" data-act="order:rosteradd" data-id="' + esc(s.id) + '" data-p="' + esc(x.id) + '" aria-label="' + esc(T('Add someone to the roster: {position}', { position: x.name })) +
          '" title="' + esc(T('Add someone to the roster')) + '">' + H.icon(ADD, 18) + '</button>' : '') + '</li>';
    }).join('') + '</ul></details>';
  }
  /** A plan whose month is still a draft shows no names from it, also not one added from here a moment ago: say so to those who may add. */
  function draftHint(s, items) {
    if (R.periodState(S.list('rosterPeriods'), R.monthOf(s.date)) === 'published') return '';
    var ids = items.reduce(function (all, x) { return all.concat(roles(x)); }, []).concat(also(s, items).map(function (x) { return x.id; }));
    return ids.some(function (id) { return mayAdd(s, id); }) ? '<p class="hint od-isdraft">' + T('This month’s roster is still a draft. Names from it show here once it is published.') + '</p>' : '';
  }
  if (typeof document !== 'undefined') document.addEventListener('toggle', function (ev) {
    var d = ev.target; if (d && d.classList && d.classList.contains('od-also')) alsoOpen[d.dataset.id] = d.open;
  }, true);

  /** The planner's working copy. It is taken afresh from the service unless there is unsaved work. */
  function editFor(s) {
    var stored = JSON.stringify(O.clean(s.order)), u = H.user().id;
    if (draft && draft.id === s.id && draft.userId === u && (draft.dirty || draft.base === stored)) return draft;
    var fresh = O.state(s) === 'none';
    var start = fresh ? O.startFrom(s, services(), settings()) : { items: O.clean(s.order), from: null };
    if (fresh) start.items = fill(s, start.items);   // a new plan takes its positions from the roster by itself; a saved one never
    draft = { id: s.id, userId: u, base: stored, items: start.items, fresh: fresh, from: start.from, dirty: false };
    return draft;
  }
  function changed(items) {
    draft.items = O.clean(items);
    draft.dirty = draft.fresh || JSON.stringify(draft.items) !== draft.base;
    H.render();
  }
  function row(x, s, items, at, mine, can, i) {
    var label = O.label(x, items), kind = x.t && x.t.toLowerCase() !== T(O.KINDS[x.k]).toLowerCase() ? T(O.KINDS[x.k]) : '';
    var who = leaderText(x, s, !can && !full(s)), need = can ? roles(x).reduce(function (n, id) { return n + needed(id, s); }, 0) : 0;
    var posts = roles(x).filter(function (id) { return mayAdd(s, id); });
    var toRoster = posts.map(function (id) {
      return '<button type="button" data-act="order:rosteradd" data-id="' + esc(s.id) + '" data-p="' + esc(id) + '">' + H.icon(ADD, 16) +
        esc(posts.length > 1 ? T('Add someone to the roster: {position}', { position: posName(id) }) : T('Add someone to the roster')) + '</button>';
    });
    var more = [x.ref ? passage(x.ref, s) : '', x.key && full(s) ? esc(T('Key: {key}', { key: x.key })) : ''].filter(Boolean).join(' · ');
    var acts = function () {
      var it = function (act, icon, name, off) { return '<button type="button" data-act="order:' + act + '" data-id="' + esc(x.id) + '"' + (off ? ' disabled' : '') + '>' + H.icon(icon, 16) + esc(name) + '</button>'; };
      return '<button type="button" class="icon-btn ghost" data-act="order:edit" data-id="' + esc(x.id) + '" aria-label="' + esc(T('Change') + ': ' + label) + '" title="' + esc(T('Change')) + '">' + H.icon(PEN, 18) + '</button>' +
        H.menu('⋯', [it('up', UP, T('Move up'), i === 0), it('down', DOWN, T('Move down'), i === items.length - 1), it('drop', H.ICON.x, T('Remove'))].concat(toRoster), 'row-menu keep', T('More') + ': ' + label);
    };
    return '<li class="od-item' + (mine ? ' mine' : '') + (x.team ? ' team' : '') + '" data-sort="' + esc(x.id) + '">' +
      (can ? '<button type="button" class="od-grip" aria-label="' + esc(T('Drag to move {item}', { item: label })) + '" title="' + esc(T('Drag to move')) + '">' + H.icon(GRIP, 18) + '</button>' : '') +
      '<span class="od-at">' + esc(at) + '</span><div class="od-main"><b>' + esc(label) + '</b>' + (kind ? ' <span class="muted small">' + esc(kind) + '</span>' : '') +
      (who || need ? '<div class="od-who">' + esc(who) + needTag(need) + '</div>' : '') + (more ? '<div>' + more + '</div>' : '') +
      tickHtml(x, s, can) +
      (x.note && full(s) ? '<p class="od-note">' + esc(x.note) + '</p>' : '') +
      (mine ? '<span class="tag od-mine">' + T('Your part') + '</span>' : '') + (x.team ? ' <span class="tag grey">' + T('Not for the congregation') + '</span>' : '') + '</div>' +
      (can ? '<div class="od-acts">' + acts() + '</div>' : toRoster.length ? '<div class="od-acts">' + H.menu('⋯', toRoster, 'row-menu keep', T('More') + ': ' + label) + '</div>' : '') + '</li>';
  }
  /** "Changed since it was sent": the newest word on each thing that changed. */
  function logHtml(s) {
    var seen = {}, list = O.clean(s.order);
    var lines = (s.orderLog || []).filter(function (c) {
      var k = c.c === 'joined' || c.c === 'left' ? c.id + '|who|' + (c.b || c.a) : c.id + '|' + c.c;   // each person or position who came or went has a line of its own
      if (seen[k]) return false; seen[k] = 1; return true;
    })
      .map(function (c) { return O.words(c, list, names(s)); }).filter(Boolean);
    return lines.length ? '<section class="panel od-log"><h2>' + T('Changed since it was sent') + '</h2><ul>' + lines.map(function (l) { return '<li>' + esc(l) + '</li>'; }).join('') + '</ul></section>' : '';
  }
  /** Who practised a reading is on the scheduled position itself, which a phone on the roster pages doesn't hold for others: a planner who is not on the
   *  staff, and somebody whose household shares their sign-in, ask for that service's places when its plan opens (Store.rosterAt). */
  var askedPlaces = {};
  function wantPlaces(s, items, can) {
    var ids = myIds(); if (!S.rosterOnPages() || Date.now() - (askedPlaces[s.id] || 0) < 6e5) return;
    var pos = items.filter(function (x) { return x.k === 'reading' && x.ref; }).reduce(function (all, x) { return all.concat(roles(x)); }, []);
    if (!S.find('assignments', function (a) { return a.brief && a.serviceId === s.id && pos.indexOf(a.positionId) >= 0 && (can || ids.indexOf(a.personId) >= 0); }).length) return;
    askedPlaces[s.id] = Date.now();
    S.rosterAt(s.id).then(function (ok) { if (!ok) { delete askedPlaces[s.id]; return; } if (location.hash.indexOf(s.id) > 0) H.render(); });
  }
  function servicePage(s) {
    var can = planner(), all = full(s), st = O.state(s), d = can ? editFor(s) : null;
    var items = can ? d.items : all ? O.clean(s.order) : O.clean(O.forAll(s)); wantPlaces(s, items, can);
    var times = O.times(can || all ? items : s.order, s.time), at = {};
    times.items.forEach(function (t) { at[t.id] = t.at; });
    var mine = {}; myItems(s, items).forEach(function (x) { mine[x.id] = 1; });
    var off = R.isCancelled(s), upcoming = s.date >= H.today();

    var main = !can ? '' : d.dirty || d.fresh ? '<button class="btn main" data-act="order:save"' + (d.saving ? ' disabled>' + T('Saving…') : '>' + T('Save')) + '</button>' :
      st === 'draft' && !off && upcoming && sender() ? '<button class="btn main" data-act="order:send">' + T('Send to the people serving') + '</button>' : '';
    var more = [];
    if (items.length) more.push('<button class="btn ghost" data-act="order:print" data-id="' + esc(s.id) + '">' + T('Print for the congregation') + '</button>');
    if (items.length && all) more.push('<button class="btn ghost" data-act="order:runsheet" data-id="' + esc(s.id) + '">' + T('Print the run sheet') + '</button>');
    if (window.SongsUI && (all || songsAllowed()) && items.some(function (x) { return x.k === 'song'; })) {
      more.push('<button class="btn ghost" data-act="order:setprint" data-id="' + esc(s.id) + '">' + T('Print the set list') + '</button>');
      more.push('<button class="btn ghost" data-act="order:setcsv" data-id="' + esc(s.id) + '">' + T('Download the set list') + '</button>');
    }
    if (sender() && V.slotOf(s) && !s.special && st !== 'none' && !d.dirty) more.push('<button class="btn ghost" data-act="order:usual" data-id="' + esc(s.id) + '">' + (s.pattern ? T('Stop using as our usual plan') : T('Use as our usual plan')) + '</button>');
    if (can) more.push('<button class="btn ghost" data-act="order:startfrom">' + T('Start from…') + '</button>');
    if (can && items.some(function (x) { return !O.leaders(x).length; }) && servicePositions(s).length) more.push('<button class="btn ghost" data-act="order:fill">' + T('Fill in positions from the roster') + '</button>');
    // The words are for the planners, the people serving and the music team (js/stand.js asks the same)
    var stand = window.Stand && items.some(function (x) { return x.k === 'song'; }) && !(can && d.dirty) && st !== 'none' && (all || (st === 'ready' && songsAllowed())) ? '<a class="btn" href="#/order/stand/' + esc(s.id) + '">' + T('Music stand') + '</a>' : '';
    var btns = main + (can && d.dirty && !d.saving ? '<button class="btn" data-act="order:discard">' + T('Discard changes') + '</button>' : '') + stand + (more.length ? H.menu(T('More'), more, 'keep') : '');

    var status = '';
    if (can) {
      status = d.fresh ? (d.from ? T('Starts from the plan for {date}.', { date: H.fmt(d.from.date, true) }) : T('Starts from the built-in plan.')) + ' ' + T('Nothing is saved yet.') :
        d.dirty ? T('You have changes that are not saved.') :
        st === 'ready' ? T('Sent to the people serving on {date}.', { date: H.fmt(LeaveCore.iso(new Date(s.orderOk.at)), true) }) :
        st === 'draft' ? T('A draft: only the planners see it.') + (sender() ? '' : ' ' + T('The pastors and the church office send it to the people serving.')) : T('Nothing is saved yet.');
    }
    return H.back('#/order', T('Service plan')) +
      '<div class="page-head"><div><h1>' + esc(longDate(s.date)) + '</h1><p class="lead">' + esc(s.time + ' · ' + s.name) + '</p></div>' +
      (btns ? '<div class="btns">' + btns + '</div>' : '') + '</div>' +
      (off ? '<p class="note bad">' + T('Cancelled') + (s.cancelReason ? ': ' + esc(s.cancelReason) : '') + '</p>' : '') +
      (d && d.failed ? '<p class="note bad od-failed" role="alert">' + T('This plan was not saved.') + ' ' + T('Your changes are still here: try again.') + '</p>' : '') +
      (status ? '<p class="od-status">' + chip(s) + ' <span>' + esc(status) + '</span></p>' : '') +
      slidesLink(s) +
      (all && st === 'ready' ? logHtml(s) : '') +
      '<section class="panel od-list">' + (items.length ? '<ol class="od-items">' + items.map(function (x, i) { return row(x, s, items, at[x.id] || '', !!mine[x.id], can, i); }).join('') + '</ol>' :
        '<p class="empty">' + T('Nothing in this plan yet.') + '</p>') +
      (can ? '<button class="btn soft" data-act="order:add"' + (items.length >= O.MAX_ITEMS ? ' disabled' : '') + '>' + T('Add an item') + '</button>' : '') +
      (items.length && times.end ? '<p class="od-end">' + esc(T('Expected end: {time}', { time: times.end })) + '</p>' : '') + '</section>' +
      draftHint(s, items) + (all && items.length ? alsoHtml(s, items) : '');
  }

  /* ---------- saving, sending, leaving ---------- */
  function dialog(title, body, foot, sub) { H.modal(H.dialogHead(title, sub) + '<div class="dlg-body od-dlg">' + body + '</div><div class="dlg-foot">' + foot + '</div>', title); }
  var cancelBtn = function () { return '<button class="btn" data-act="hub:close">' + T('Cancel') + '</button>'; };
  function when(s) { return longDate(s.date) + ' · ' + s.time + ' · ' + s.name; }

  /** Only the plan's own boxes are written, so a date, a time or a cancellation changed meanwhile stays, whether this phone has heard of it or not.
   *  The work stays on the page until the database has it: refused, or no answer yet, nothing of it is lost. */
  function write(tell) {
    var mine = draft, cur = mine && service(mine.id); if (!cur || !planner() || mine.saving) return;
    var items = O.clean(mine.items), sent = O.state(cur) === 'ready', boxes = { order: items };
    if (!items.length && sent && !sender()) return;   // save() said why
    if (sent && tell) boxes.orderLog = O.logAfter(cur.orderLog, O.diff(cur.order, items), H.user().id, Date.now());
    if (!items.length && sender()) boxes.orderOk = boxes.orderLog = null;   // emptied: not sent any more, so what is added later is a draft
    mine.saving = true; mine.failed = false;
    H.closeModal(); H.render();
    S.planSave(cur.id, boxes, 'Saved the service plan for ' + cur.name + ' on ' + cur.date).then(function (ok) {
      mine.saving = false; mine.failed = !ok;
      if (ok && draft === mine) {
        mine.base = JSON.stringify(items); mine.fresh = false; mine.dirty = JSON.stringify(mine.items) !== mine.base;   // changed again while it was on its way: that is still to save
        if (!mine.dirty) draft = null;
      }
      if (/^#\/order(\/|$)/.test(location.hash)) H.render();
      if (ok) H.toast(T('Saved')); else if (draft !== mine) H.toast(T('This plan was not saved.'), true);   // they left the page without it
    });
  }
  function save() {
    var cur = draft && service(draft.id); if (!cur || draft.saving) return;
    if (JSON.stringify(O.clean(cur.order)) !== draft.base) {
      dialog(T('Someone else changed this plan'), '<p>' + T('It changed while you were working on it. Which should be kept?') + '</p>',
        '<button class="btn" data-act="order:theirs">' + T('Show theirs') + '</button><button class="btn main" data-act="order:minewins">' + T('Save mine') + '</button>');
      return;
    }
    var emptied = !draft.items.length;
    if (O.state(cur) === 'ready' && emptied && !sender()) {
      dialog(T('This plan was sent'), '<p>' + T('Only the pastors and the church office can empty a plan that was sent. Leave at least one item in it.') + '</p>', '<button class="btn main" data-act="hub:close">' + T('Keep working') + '</button>', when(cur));
      return;
    }
    if (O.state(cur) === 'ready') {
      var lines = O.diff(cur.order, draft.items).map(function (c) { return O.words(c, draft.items, names(cur)); }).filter(Boolean);
      if (lines.length) {
        // Emptied: nobody can be told in the plan itself, as it goes from their screens; so one plain question
        dialog(T('What changed'), (emptied ? '<p>' + T('The plan is empty now. The people serving will no longer see it.') + '</p>' : '') + '<ul class="od-changes">' + lines.map(function (l) { return '<li>' + esc(l) + '</li>'; }).join('') + '</ul>',
          emptied ? '<button class="btn" data-act="hub:close">' + T('Keep working') + '</button><button class="btn main" data-act="order:quiet">' + T('Save the empty plan') + '</button>' :
          '<button class="btn" data-act="order:quiet">' + T('Keep quiet') + '</button><button class="btn main" data-act="order:tell">' + T('Tell the people serving') + '</button>', when(cur));
        return;
      }
    }
    write(false);
  }
  var leaveTo = '';
  // Added before the app's own listener (that one comes with Hub.start), so the page being worked on is back before it draws
  if (typeof window !== 'undefined') window.addEventListener('hashchange', function () {
    if (!draft || !draft.dirty || !H.user() || H.user().id !== draft.userId) return;
    var here = '#/order/' + draft.id;
    if (location.hash === here) return;
    leaveTo = location.hash;
    history.replaceState(null, '', here);
    setTimeout(function () {
      dialog(T('Leave without saving?'), '<p>' + T('You have changes that are not saved.') + '</p>',
        '<button class="btn" data-act="order:leave">' + T('Leave without saving') + '</button><button class="btn main" data-act="hub:close">' + T('Keep working') + '</button>');
    }, 0);
  });

  /* ---------- one item ---------- */
  function choices(name, list, on) {
    return '<div class="od-chips" role="group" aria-label="' + esc(name) + '">' + list.map(function (c) {
      return '<button type="button" class="btn small od-chip" data-act="order:pick" data-v="' + c[0] + '" aria-pressed="' + (c[0] === on) + '">' + esc(c[1]) + '</button>';
    }).join('') + '</div>';
  }
  function option(v, label, on) { return '<option value="' + esc(v) + '"' + (v === on ? ' selected' : '') + '>' + esc(label) + '</option>'; }
  function positionOptions(s, on) {
    var out = option('', T('Choose a position…'), on), found = !on;
    V.structure(V.allSlots(settings()).filter(function (y) { return y.id === V.slotOf(s); })[0] || { id: V.slotOf(s), special: !!s.special }, S.list('teams'), S.list('positions')).forEach(function (g) {
      out += '<optgroup label="' + esc(g.team.name) + '">' + g.positions.map(function (p) { if (p.id === on) found = true; return option(p.id, p.name, on); }).join('') + '</optgroup>';
    });
    return out + (found ? '' : option(on, posName(on), on));
  }
  function personOptions(on) {
    var list = S.find('people', function (p) { return p.id === on || (p.familyRole !== 'child' && p.active !== false && !p.mergedInto && !p.binnedAt && !p.deceasedAt && p.category !== 'Deceased'); }).sort(H.byName);
    return option('', T('Choose a person…'), on) + list.map(function (p) { return option(p.id, H.name(p), on); }).join('');
  }
  /** A reader named by hand has no scheduled position to keep a tick on: say so. */
  function byHand(k, leads) { return k === 'reading' && leads.some(function (l) { return !!l && (!!l.who || !!l.name || l === 'who' || l === 'name'); }); }
  function leadKind(l) { return !l ? '' : l.pos ? 'pos' : l.who ? 'who' : l.name ? 'name' : ''; }
  function leadName(l) { return l.pos ? posName(l.pos) : l.who ? personName(l.who) : l.name; }
  /** "Who leads" in the item window. One is picked as it always was; with several, those chosen are listed above the next one's choices.
   *  list: those chosen; one: what the choices below start on; kind: which of them is open. */
  function leadBox(s, list, one, kind) {
    var many = list.length > 0;
    var rows = many ? '<ul class="od-leads">' + list.map(function (l, i) {
      var name = leadName(l), held = l.pos ? holders(l.pos, s).join(', ') : '';
      return '<li><span class="grow"><b>' + esc(name) + '</b>' + (held ? '<small class="muted">' + esc(held) + '</small>' : '') + '</span>' +
        '<button type="button" class="icon-btn ghost" data-act="order:unlead" data-i="' + i + '" aria-label="' + esc(T('Take {name} off', { name: name })) + '" title="' + esc(T('Take {name} off', { name: name })) + '">' + H.icon(H.ICON.x, 18) + '</button></li>';
    }).join('') + '</ul><p class="od-another">' + T('Add another') + '</p>' : '';
    var opts = (many ? [] : [['none', T('Nobody')]]).concat([['pos', T('A position')], ['who', T('A person')], ['name', T('A visitor')]]);
    return rows + '<div id="od-lead">' + choices(T('Who leads'), opts, kind) + '</div>' +
      '<div class="od-lead-pos"' + (kind === 'pos' ? '' : ' hidden') + '><label class="field">' + T('Position') + '<select id="od-pos">' + positionOptions(s, one.pos || '') + '</select></label></div>' +
      '<div class="od-lead-who"' + (kind === 'who' ? '' : ' hidden') + '><label class="field">' + T('Person') + '<select id="od-who" class="findable">' + personOptions(one.who || '') + '</select></label></div>' +
      '<div class="od-lead-name"' + (kind === 'name' ? '' : ' hidden') + '><label class="field">' + T('Name') + '<input id="od-name" maxlength="60" value="' + esc(one.name || '') + '"></label>' +
      (many ? '<button type="button" class="btn small" data-act="order:another">' + T('Add this name') + '</button>' : '') + '</div>' +
      (many ? '' : '<button type="button" class="btn small od-more" data-act="order:another"' + (kind === 'none' ? ' hidden' : '') + '>' + T('Add another') + '</button>');
  }
  /** What the choices hold now → { pos }, { who }, { name } or null. */
  function picked() {
    var lead = pressed('od-lead'), id = lead === 'pos' ? 'od-pos' : lead === 'who' ? 'od-who' : lead === 'name' ? 'od-name' : '', v = id ? val(id).trim() : '', out = {};
    if (!v) return null;
    out[lead] = v; return out;
  }
  /** Put what is picked on the list (take: or take the i-th off it) and draw "Who leads" again, the same kind of choice still open. */
  function relead(take) {
    var box = document.getElementById('od-whobox'); if (!box || !editing || !draft) return;
    var s = service(draft.id), open = pressed('od-lead'), one = {};
    if (take === undefined) {
      var add = picked(); if (!add) { var f = box.querySelector('.od-lead-' + open + ' input'); if (f) f.focus(); return; }
      editing.list = editing.list.concat([add]);
    } else {
      one = picked() || {}; editing.list = editing.list.filter(function (l, i) { return i !== take; });
      open = leadKind(one) || open;
    }
    editing.list = O.leaders({ also: editing.list });   // no doubles
    var kind = open && open !== 'none' ? open : editing.list.length ? '' : 'none';
    box.innerHTML = leadBox(s, editing.list, one, kind);
    var next = box.querySelector('#od-lead [aria-pressed="true"]') || box.querySelector('#od-lead button'); if (next) next.focus();
    hint();
  }
  /** Is a position chosen that this person may not add anyone to (so the window says who can)? */
  function fromRoster(s, leads) { return leads.some(function (l) { return !!l && !!l.pos && !mayAdd(s, l.pos); }); }
  /** Is a person or visitor chosen, who is only in the plan? */
  function planOnly(leads) { return leads.some(function (l) { return !!l && (!!l.who || !!l.name); }); }
  /** The lines about what is chosen, as the window stands. */
  function hint() {
    if (!editing || !draft) return;
    var s = service(draft.id), open = picked(), kind = pressed('od-lead'), all = editing.list.concat(open ? [open] : []);
    var set = function (sel, on) { var p = document.querySelector(sel); if (p) p.hidden = !on; };
    set('.od-byhand', byHand(pressed('od-kind'), editing.list.concat([kind || null])));
    set('.od-ros', !!s && fromRoster(s, all)); set('.od-only', planOnly(all) || kind === 'who' || kind === 'name');
  }
  function placeholder(k) { return k === 'song' ? T('Type the song’s name') : T(O.KINDS[k]); }
  /** A song found by its title, put in the window's boxes. song '' = typed, no song of the library; a key left out = the box stays. */
  function takeSong(p) {
    if (!editing) return;
    var t = document.getElementById('od-t'), key = document.getElementById('od-key'), linked = document.getElementById('od-linked');
    if (p.t && t) t.value = p.t;
    if (p.key !== undefined && key) key.value = p.key;
    editing.song = p.song; if (linked) linked.innerHTML = window.SongsUI.linked(p.song);
  }
  function itemDialog(x, isNew) {
    var s = service(draft.id), all = O.leaders(x), list = all.length > 1 ? all : [], one = all.length === 1 ? all[0] : {}, lead = list.length ? '' : leadKind(one) || 'none';
    editing = { id: isNew ? null : x.id, song: x.song || '', list: list };
    var kinds = Object.keys(O.KINDS).map(function (k) { return [k, T(O.KINDS[k])]; });
    dialog(isNew ? T('Add an item') : T('Change the item'),
      '<div id="od-kind">' + choices(T('Kind'), kinds, x.k) + '</div>' +
      '<label class="field">' + T('Title') + '<input id="od-t" maxlength="80" value="' + esc(x.t || '') + '" placeholder="' + esc(placeholder(x.k)) + '"></label>' +
      (window.SongsUI && window.SongsUI.pick ? '<div id="od-found" class="od-song" aria-live="polite"' + (x.k === 'song' ? '' : ' hidden') + '></div>' +
        '<button type="button" class="btn od-song" data-act="order:picksong"' + (x.k === 'song' ? '' : ' hidden') + '>' + T('Choose a song') + '</button>' +
        '<div id="od-linked" class="od-song"' + (x.k === 'song' ? '' : ' hidden') + '>' + window.SongsUI.linked(x.song) + '</div>' : '') +
      '<div class="two"><label class="field">' + T('Minutes') + '<input id="od-m" type="number" inputmode="numeric" min="0" max="180" value="' + (x.m || '') + '"></label>' +
      '<label class="field od-song"' + (x.k === 'song' ? '' : ' hidden') + '>' + T('Key') + '<input id="od-key" maxlength="10" value="' + esc(x.key || '') + '"></label></div>' +
      '<label class="field od-reading"' + (x.k === 'reading' || x.k === 'sermon' || x.ref ? '' : ' hidden') + '>' + T('Bible passage') + '<input id="od-ref" maxlength="60" value="' + esc(x.ref || '') + '"></label>' +
      '<h3 class="od-h">' + T('Who leads') + '</h3><div id="od-whobox">' + leadBox(s, list, one, lead) + '</div>' +
      '<p class="hint od-ros"' + (fromRoster(s, all) ? '' : ' hidden') + '>' + T('People in a position come from the roster. Ask the church office to add someone.') + '</p>' +
      '<p class="hint od-only"' + (planOnly(all) ? '' : ' hidden') + '>' + T('A person or visitor added by name is only in the plan, not on the roster.') + '</p>' +
      '<p class="hint od-byhand"' + (byHand(x.k, all) ? '' : ' hidden') + '>' + T('Only a reader who comes from the roster (A position) can tick “I’ve practised it”.') + '</p>' +
      '<label class="field">' + T('Note') + '<textarea id="od-note" rows="3" maxlength="300">' + esc(x.note || '') + '</textarea></label>' +
      '<p class="hint">' + T('Everyone serving can read this. Nothing private here.') + '</p>' +
      '<label class="check"><input type="checkbox" id="od-team"' + (x.team ? ' checked' : '') + '><span>' + T('Not for the congregation') + '</span></label>',
      cancelBtn() + '<button class="btn main" data-act="order:done">' + (isNew ? T('Add') : T('Done')) + '</button>');
    if (window.SongsUI && window.SongsUI.finder) window.SongsUI.finder({ serviceId: draft.id, item: fromDialog, take: takeSong });
  }
  function pressed(id) { var b = document.querySelector('#' + id + ' [aria-pressed="true"]'); return b ? b.dataset.v : ''; }
  function val(id) { var el = document.getElementById(id); return el ? el.value : ''; }
  function fromDialog() {
    var k = pressed('od-kind') || 'other', add = picked(), team = document.getElementById('od-team');
    var x = { id: editing.id || 'o' + Math.random().toString(36).slice(2, 10), k: k, t: val('od-t'), m: val('od-m'), note: val('od-note'), team: !!(team && team.checked) };
    var all = O.leaders({ also: editing.list.concat(add ? [add] : []) });
    if (all.length) Object.keys(all[0]).forEach(function (f) { x[f] = all[0][f]; });
    if (all.length > 1) x.also = all.slice(1);
    if (k === 'song') { x.song = editing.song; x.key = val('od-key'); }
    var ref = document.getElementById('od-ref'); if (ref && !ref.closest('[hidden]')) x.ref = ref.value;
    return x;
  }

  /* ---------- printing ---------- */
  function printSheet(html) {
    var box = document.getElementById('print-only') || document.body.appendChild(Object.assign(document.createElement('div'), { id: 'print-only' }));
    H.closeModal(); box.className = 'order'; box.innerHTML = html;
    document.documentElement.classList.add('printing');
    var done = function () { window.removeEventListener('afterprint', done); document.documentElement.classList.remove('printing'); box.className = ''; box.innerHTML = ''; };
    window.addEventListener('afterprint', done);
    setTimeout(function () { try { window.print(); } catch (e) { done(); H.toast(T('Printing works best from a computer.'), true); } }, 50);
  }
  function sheetHead(s) {
    return '<header><h1>' + esc(settings().churchName || '') + '</h1><h2>' + esc(s.name) + '</h2><p>' + esc(longDate(s.date) + ' · ' + s.time) + '</p></header>';
  }
  /** The sheet for the congregation: never a note or an item for the team, and no times. */
  function congregationSheet(s, items) {
    var vis = O.clean(O.forAll({ order: items, orderOk: { at: 1 } })), bible = O.bibleFor(s, settings());
    return sheetHead(s) + '<ol>' + vis.map(function (x) {
      var who = leaderText(x, s, true);
      return '<li><b>' + esc(O.label(x, vis)) + '</b>' + (x.ref ? ' <span>' + esc(x.ref) + (bible.code ? ' (' + esc(bible.code) + ')' : '') + '</span>' : '') + (who ? ' <i>' + esc(who) + '</i>' : '') + '</li>';
    }).join('') + '</ol>';
  }
  /** The run sheet, for the people serving: times, names, keys and notes. */
  function runSheet(s, items) {
    var times = O.times(items, s.time), bible = O.bibleFor(s, settings());
    return sheetHead(s) + '<table><thead><tr><th>' + T('Time') + '</th><th>' + T('Item') + '</th><th>' + T('Who leads') + '</th><th>' + T('Note') + '</th></tr></thead><tbody>' + items.map(function (x, i) {
      var extra = [x.ref ? x.ref + (bible.code ? ' (' + bible.code + ')' : '') : '', x.key ? T('Key: {key}', { key: x.key }) : '', x.note || ''].filter(Boolean);
      return '<tr><td>' + esc(times.items[i].at) + '</td><td><b>' + esc(O.label(x, items)) + '</b>' + (x.team ? '<br><i>' + T('Not for the congregation') + '</i>' : '') + '</td><td>' + esc(leaderText(x, s)) + '</td><td>' + extra.map(esc).join('<br>') + '</td></tr>';
    }).join('') + '</tbody></table>' + (times.end ? '<p>' + esc(T('Expected end: {time}', { time: times.end })) + '</p>' : '') + (function () {
      var others = also(s, items).filter(function (x) { return x.people.length; });
      return others.length ? '<h3>' + T('Also serving') + '</h3><ul>' + others.map(function (x) { return '<li><b>' + esc(x.name) + '</b> ' + esc(x.people.join(', ')) + '</li>'; }).join('') + '</ul>' : '';
    })();
  }
  function shownItems(s) { return planner() && draft && draft.id === s.id ? draft.items : full(s) ? O.clean(s.order) : O.clean(O.forAll(s)); }

  /* ---------- Home ---------- */
  function card() {
    if (!H.isOn('order') || !H.can('order.view')) return '';
    var today = H.today(), end = R.addDays(today, 7);
    var sent = services().filter(function (s) { return s.date >= today && s.date <= end && !R.isCancelled(s) && O.state(s) === 'ready'; }).sort(V.byWhen);
    if (!sent.length) return '';
    var mineList = sent.filter(serving), box = function (title, body) { return '<section class="panel od-home"><h2>' + H.icon(ICON, 18) + ' ' + esc(title) + '</h2>' + body + '</section>'; };
    var see = function (s) { return '<a class="btn small" href="#/order/' + esc(s.id) + '">' + T('See the plan') + '</a>'; };
    if (mineList.length) {
      var first = mineList[0];
      return box(first.date === today ? T('You are serving today at {time}', { time: first.time }) : T('You are serving on {day} at {time}', { day: day(first.date), time: first.time }),
        mineList.map(function (s) {
          return '<div class="od-home-svc"><p class="muted small">' + esc(when(s)) + '</p><p><b>' + T('Your part') + ':</b> ' + esc(myPart(s, O.clean(s.order))) + '</p>' + see(s) + '</div>';
        }).join(''));
    }
    var date = sent[0].date;
    return box(dow(date) === 0 ? T('This Sunday') : T('On {day}', { day: day(date) }), sent.filter(function (s) { return s.date === date; }).map(function (s) {
      var items = O.clean(O.forAll(s));   // the congregation's own list: no notes, nothing for the team
      var refs = uniq(items.map(function (x) { return x.ref || ''; })), preacher = uniq(items.filter(function (x) { return x.k === 'sermon'; }).map(function (x) { return leaderText(x, s, true); }));
      var songs = items.filter(function (x) { return x.k === 'song' && x.t; }).map(function (x) { return x.t; });
      return '<div class="od-home-svc"><p><b>' + esc(s.time + ' · ' + s.name) + '</b></p>' +
        (refs.length ? '<p>' + refs.map(function (r) { return passage(r, s); }).join('<br>') + '</p>' : '') +
        (preacher.length ? '<p>' + esc(T('Preacher: {name}', { name: preacher.join(', ') })) + '</p>' : '') +
        (songs.length ? '<p>' + esc(T('Songs: {songs}', { songs: songs.join(' · ') })) + '</p>' : '') + see(s) + '</div>';
    }).join(''));
  }

  /* ---------- Set up: the Bible translation ---------- */
  function bibleChoice(key, saved, same) {
    var preset = saved && !saved.link && BIBLES.filter(function (b) { return b[0] === saved.code; })[0];
    var on = !saved ? (same ? '' : 'NIV') : preset ? preset[0] : 'other', x = on === 'other' ? saved : {};
    var radio = function (v, label, title) { return '<label class="od-radio"' + (title ? ' title="' + esc(title) + '"' : '') + '><input type="radio" name="od-bible-' + esc(key) + '" value="' + esc(v) + '"' + (v === on ? ' checked' : '') + '><span>' + esc(label) + '</span></label>'; };
    var box = function (f, label, v, max) { return '<label class="field">' + label + '<input data-f="' + f + '" maxlength="' + max + '" value="' + esc(v || '') + '"></label>'; };
    return '<fieldset class="od-tr" data-key="' + esc(key) + '"><div class="od-chips">' + (same ? radio('', T('Same as the church')) : '') +
      BIBLES.map(function (b) { return radio(b[0], b[0], b[1]); }).join('') + radio('other', T('Other')) + '</div>' +
      '<div class="od-other"' + (on === 'other' ? '' : ' hidden') + '>' + box('code', T('Short name (code)'), x.code, 20) + box('name', T('Full name'), x.name, 80) + box('link', T('Web link, with {passage} where the reference goes'), x.link, 500) + '</div></fieldset>';
  }
  function setupPage() {
    var st = settings(), at = st.bibleAt || {};
    return head('setup') + '<section class="panel od-set"><h2>' + T('Bible translation') + '</h2>' +
      '<p class="hint">' + T('Passages open on a Bible website in this translation. Church & Trellis only links to them.') + '</p>' + bibleChoice('church', st.bible || null, false) +
      '<p class="hint">' + T('For Afrikaans, isiZulu, isiXhosa or Sesotho, choose Other and paste a link from a Bible website: Bible Gateway doesn’t have them.') + '</p>' +
      '<h2>' + T('A different one for a service') + '</h2>' + V.slots(st).map(function (slot) {
        var own = at[slot.id] || null;
        return '<details class="od-slot"><summary>' + esc(V.slotLabel(slot.id, st) + ' · ' + (own ? own.name || own.code : T('Same as the church'))) + '</summary>' + bibleChoice(slot.id, own, true) + '</details>';
      }).join('') + '<p class="note bad" id="od-err" hidden></p><button class="btn soft od-setsave" data-act="order:setsave">' + T('Save') + '</button></section>' + plannersPanel() + (window.SongsUI ? window.SongsUI.setup() : '') + slidesPanel();
  }

  /* ---------- Set up: the slides ---------- */
  function slidesPanel() {
    var st = settings(), links = st.slides || {};
    return '<section class="panel od-slidesset"><h2>' + T('Slides') + '</h2><p class="hint">' + T('For each regular service, the church’s own Google Slides file. A robot puts the words of the next plan that was sent into it. Everything in the file is replaced each time, so give each service a new, empty presentation.') + '</p>' +
      '<p><a href="https://github.com/' + esc(ChurchHubVersion.repo) + '/blob/main/docs/SERVICE-SLIDES.md" target="_blank" rel="noopener">' + T('How to set up the slides') + '</a></p>' +
      V.slots(st).map(function (slot) {
        return '<label class="field">' + esc(V.slotLabel(slot.id, st)) + '<input data-slot="' + esc(slot.id) + '" type="url" inputmode="url" maxlength="500" placeholder="https://docs.google.com/presentation/d/…" value="' + esc(links[slot.id] || '') + '"></label>';
      }).join('') + '<p class="note bad" id="od-slides-err" role="alert" hidden></p><button class="btn soft" data-act="order:slidessave">' + T('Save the links') + '</button></section>';
  }

  /* ---------- Set up: the service planners (as the keepers of the Community board: js/community-ui.js) ---------- */
  function alive(p) { return p && p.active !== false && !p.binnedAt && !p.mergedInto && !p.deceasedAt && p.familyRole !== 'child' && p.category !== 'Deceased'; }
  function plannerIds() { return Access.jobHolders('planners', 'order', settings(), S.find('people', alive)); }
  function plannersPanel() {
    var list = plannerIds().map(personName).filter(Boolean).sort();
    return '<section class="panel od-planners"><h2>' + T('Service planners') + '</h2><p class="hint">' + T('They put a plan together just as the church office does: songs, readings, times and notes. They never send it, and can’t change a date, a time or a cancellation.') + '</p>' +
      '<p>' + (list.length ? list.map(function (n) { return '<span class="tag">' + esc(n) + '</span>'; }).join(' ') : '<span class="muted">' + T('Nobody yet: only the pastors and the church office plan.') + '</span>') + '</p>' +
      '<button class="btn soft" data-act="order:planners">' + T('Choose service planners') + '</button></section>';
  }
  function plannersDialog() {
    if (S.preview() || !H.can('settings.manage')) return;
    var ids = plannerIds();
    var rows = ids.map(function (id) { return S.get('people', id); }).filter(Boolean).sort(H.byName).map(function (p) {
      return '<div class="item">' + H.avatar(p, 32) + '<span class="grow"><b>' + esc(H.name(p)) + '</b><small>' + esc(H.personRole(p)) + '</small></span>' +
        '<button class="icon-btn ghost" data-act="order:plannerout" data-id="' + esc(p.id) + '" aria-label="' + esc(T('Take {name} out', { name: H.name(p) })) + '">' + H.icon(H.ICON.x, 16) + '</button></div>';
    }).join('');
    var pick = S.find('people', function (p) { return alive(p) && ids.indexOf(p.id) < 0 && (p.category === 'Church Partner' || p.category === 'Staff' || (p.appRole && p.appRole !== 'member' && p.appRole !== 'none')); });
    dialog(T('Service planners'), '<div class="list" id="od-planner-list">' + (rows || '<p class="empty">' + T('Nobody yet: only the pastors and the church office plan.') + '</p>') + '</div><div class="od-find">' +
      (window.CareUI && CareUI.finder ? CareUI.finder('od-planners', pick, 'order:plannerin', {}, null, T('Add a planner: type part of their name')) : '') + '</div>',
      '<button class="btn main" data-act="hub:close">' + T('Done') + '</button>', T('Service plan'));
  }
  function setPlanners(ids, what) {
    if (S.preview() || !H.can('settings.manage')) return;
    S.setSettings({ keepers: copy(settings().keepers, { order: ids }) }, 'Service planners: ' + what);
    H.render(); plannersDialog();
  }
  /** What one choice says: null = the same as the church, false = not filled in properly. */
  function chosen(el) {
    var on = (el.querySelector('input[type="radio"]:checked') || {}).value || '';
    if (!on) return null;
    var preset = BIBLES.filter(function (b) { return b[0] === on; })[0];
    if (preset) return { code: preset[0], name: preset[1], link: '' };
    var f = function (k) { return el.querySelector('[data-f="' + k + '"]').value.trim(); };
    var x = { code: f('code'), name: f('name'), link: f('link') };
    return x.code && x.name && /^https:\/\/[^\s/]+\.[^\s]+$/i.test(x.link) && x.link.indexOf('{passage}') >= 0 ? x : false;
  }
  if (typeof document !== 'undefined') document.addEventListener('input', function (ev) {
    var box = ev.target.closest && ev.target.closest('.od-slidesset'); if (box) box.setAttribute('data-keep', '1');
  });
  // With several to lead, a position or person chosen from its list is added straight away, ready for the next one
  if (typeof document !== 'undefined') document.addEventListener('change', function (ev) {
    if (!editing || (ev.target.id !== 'od-pos' && ev.target.id !== 'od-who')) return;
    if (editing.list.length && ev.target.value) setTimeout(relead, 0); else hint();
  });
  if (typeof document !== 'undefined') document.addEventListener('change', function (ev) {
    var el = ev.target.closest && ev.target.closest('.od-tr'); if (!el) return;
    el.closest('.od-set').setAttribute('data-keep', '1');   // half-filled: a change from elsewhere doesn't redraw over it
    var other = el.querySelector('.od-other'); if (ev.target.type === 'radio') other.hidden = ev.target.value !== 'other';
  });

  /* ---------- the page ---------- */
  function render(parts) {
    var p = (parts && parts[0]) || '';
    if (draft && !draft.dirty && draft.id !== p) draft = null;
    if (p === 'setup' && H.can('settings.manage')) return setupPage();
    if (p === 'songs' && songsAllowed()) {
      var body = window.SongsUI.render(parts.slice(1));
      if (parts[1] === 'import' && H.can('order.songs')) return subHead(T('Import songs')) + body;
      return parts[1] ? body : head('songs', window.SongsUI.buttons()) + body;   // one song, and its form, are pages of their own
    }
    if (p === 'ccli' && songsAllowed() && planner()) return subHead(T('CCLI report')) + window.SongsUI.report();
    var s = service(p === 'stand' ? parts[1] : p);
    if (s && (planner() || O.state(s) === 'ready')) return p === 'stand' && window.Stand ? window.Stand.render(s.id) : servicePage(s);
    return listPage();
  }

  /* ---------- moving ---------- */
  function move(id, by) {
    var list = draft.items.slice(), i = list.map(function (x) { return x.id; }).indexOf(id), j = i + by;
    if (i < 0 || j < 0 || j >= list.length) return;
    list.splice(j, 0, list.splice(i, 1)[0]);
    changed(list);
    var again = document.querySelector('.od-item[data-sort="' + CSS.escape(id) + '"] .row-menu > summary'); if (again) again.focus();
  }
  if (window.Polish) Polish.sortable({ handle: '.od-grip', item: 'li.od-item', done: function (ids) {
    if (!draft) return;
    var by = {}; draft.items.forEach(function (x) { by[x.id] = x; });
    changed(ids.map(function (id) { return by[id]; }).filter(Boolean));
  } });

  /** The band's list of a service's songs, printed or as a file (js/songs-ui.js). */
  function setList(el, how) {
    var s = service(el.dataset.id);
    if (s && (full(s) || songsAllowed())) window.SongsUI.setList(copy(s, { order: shownItems(s) }), how);
  }

  H.register({
    id: 'order', name: 'Service plan', desc: 'Plan each service, send it to the people serving, and print it', tint: '#6A4C93', optIn: true, roles: [], perm: 'order.view',   // roles: [] – only who js/access.js allows
    icon: ICON,
    stat: function () { return T('Plan each service, send it to the people serving, and print it'); },
    homeCard: card, homeOrder: 15,   // you are serving this week
    render: render,
    // The last ones are the Songs screens' own buttons (js/songs-ui.js): order:song-…
    actions: Object.assign({
      all: function () { showAll = true; H.render(); },
      add: function () { if (draft) itemDialog({ k: 'song', m: 5 }, true); },
      edit: function (el) { var x = draft && draft.items.filter(function (y) { return y.id === el.dataset.id; })[0]; if (x) itemDialog(x, false); },
      drop: function (el) { if (draft) changed(draft.items.filter(function (y) { return y.id !== el.dataset.id; })); },
      up: function (el) { if (draft) move(el.dataset.id, -1); },
      down: function (el) { if (draft) move(el.dataset.id, 1); },
      pick: function (el) {
        var group = el.parentNode, box = group.parentNode, v = el.dataset.v;
        [].forEach.call(group.children, function (b) { b.setAttribute('aria-pressed', String(b === el)); });
        var dlg = el.closest('.dlg-body');
        if (box.id === 'od-kind') {
          [].forEach.call(dlg.querySelectorAll('.od-song'), function (x) { x.hidden = v !== 'song'; });
          dlg.querySelector('.od-reading').hidden = !(v === 'reading' || v === 'sermon' || val('od-ref'));
          document.getElementById('od-t').placeholder = placeholder(v);
          if (window.SongsUI) { window.SongsUI.closeFound(); window.SongsUI.load(); }
        } else {
          ['pos', 'who', 'name'].forEach(function (k) { dlg.querySelector('.od-lead-' + k).hidden = v !== k; });
          var more = dlg.querySelector('.od-more'); if (more) more.hidden = v === 'none';
        }
        hint();
      },
      another: function () { relead(); },
      unlead: function (el) { relead(+el.dataset.i); },
      picksong: function () {
        var x = fromDialog(), isNew = !editing.id;
        window.SongsUI.pick(x, function (p) { itemDialog(O.clean([copy(x, p)])[0], isNew); });
      },
      done: function () {
        if (!draft || !editing) return;
        var x = fromDialog(), was = editing.id, list = was ? draft.items.map(function (y) { return y.id === was ? x : y; }) : draft.items.concat([x]);
        editing = null; H.closeModal(); changed(list);
      },
      save: save,
      tell: function () { write(true); },
      quiet: function () { write(false); },
      theirs: function () { draft = null; H.closeModal(); H.render(); },
      minewins: function () { var cur = draft && service(draft.id); if (!cur) return; draft.base = JSON.stringify(O.clean(cur.order)); H.closeModal(); save(); },
      discard: function (el) { if (H.confirmBtn(el)) { draft = null; H.render(); } },
      leave: function () { draft = null; H.closeModal(); location.hash = leaveTo; },
      send: function () {
        var s = draft && service(draft.id); if (!s || !sender()) return;
        dialog(T('Send to the people serving'), '<p>' + esc(T('Send the plan for {service} to the people serving?', { service: when(s) })) + '</p>' +
          '<p class="hint">' + T('They can then see it, and it shows on Home and in Messages. No email is sent.') + '</p>', cancelBtn() + '<button class="btn main" data-act="order:sendyes">' + T('Send') + '</button>');
      },
      sendyes: function () {
        var cur = draft && service(draft.id); H.closeModal();
        if (!cur || !sender() || O.state(cur) !== 'draft' || R.isCancelled(cur)) { H.render(); return; }
        S.put('services', copy(cur, { orderOk: { at: Date.now(), by: H.user().id }, orderLog: [] }), 'Sent the service plan for ' + cur.name + ' on ' + cur.date + ' to the people serving');
        var sent = O.state(service(cur.id)) === 'ready';
        H.render(); if (sent) H.toast(T('Sent'));
      },
      usual: function (el) {
        var s = service(el.dataset.id); if (!s || !sender()) return;
        var on = !s.pattern, slot = V.slotOf(s), communion = V.hasCommunion(s, settings());
        S.put('services', copy(s, { pattern: on }), (on ? 'Made' : 'Stopped using') + ' the plan of ' + s.date + (on ? ' the usual one for ' : ' as the usual one for ') + s.name);
        if (on) services().filter(function (x) { return x.id !== s.id && x.pattern && V.slotOf(x) === slot && V.hasCommunion(x, settings()) === communion; }).forEach(function (x) {
          S.put('services', copy(x, { pattern: false }), 'The plan of ' + x.date + ' is no longer the usual one for ' + x.name);
        });
        H.render(); if (!!service(s.id).pattern === on) H.toast(T('Saved'));
      },
      tick: function (el) {
        var s = service(el.dataset.service), x = s && O.clean(s.order).filter(function (y) { return y.id === el.dataset.id; })[0], a = x && myReading(x, s); if (!a) return;
        var on = !O.practised(a, x), y = copy(a, { practised: O.ticked(a, x, s.order, on) });
        if (!y.practised) delete y.practised;
        S.put('assignments', y, on ? 'Practised a reading' : 'Took back that they practised a reading');
        H.render(); if (O.practised(S.get('assignments', a.id), x) === on) H.toast(T('Saved'));
        var again = document.querySelector('.od-tick[data-id="' + CSS.escape(x.id) + '"]'); if (again) again.focus();
      },
      planners: function () { plannersDialog(); },
      plannerin: function (el) { var ids = plannerIds(); if (ids.indexOf(el.dataset.id) < 0) setPlanners(ids.concat([el.dataset.id]), 'added ' + personName(el.dataset.id)); },
      plannerout: function (el) { setPlanners(plannerIds().filter(function (id) { return id !== el.dataset.id; }), 'took out ' + personName(el.dataset.id)); },
      startfrom: function () {
        var s = draft && service(draft.id); if (!s) return;
        var list = services().filter(function (x) { return x.id !== s.id && O.state(x) !== 'none'; }).sort(function (a, b) { return V.byWhen(b, a); }).slice(0, 12);
        dialog(T('Start from…'), '<p class="hint">' + T('This replaces what is on the page. Nothing is saved until you tap Save.') + '</p><div class="od-froms">' +
          '<button class="btn" data-act="order:from" data-id="">' + T('The built-in plan') + '</button>' +
          list.map(function (x) { return '<button class="btn" data-act="order:from" data-id="' + esc(x.id) + '">' + esc(when(x)) + '</button>'; }).join('') + '</div>', cancelBtn());
      },
      from: function (el) {
        var s = draft && service(draft.id), x = service(el.dataset.id); if (!s) return;
        H.closeModal(); draft.from = x || null;
        changed(fill(s, x ? O.reuse(x.order) : O.starter(V.hasCommunion(s, settings()))));
      },
      fill: function () {
        var s = draft && service(draft.id); if (!s) return;
        var before = JSON.stringify(draft.items), next = fill(s, draft.items);
        if (JSON.stringify(O.clean(next)) === before) { H.toast(T('Nothing more to fill in: no position fits clearly.')); return; }
        changed(next); H.toast(T('Filled in. Check them, then save.'));
      },
      rosteradd: function (el) { if (window.RosterDoor) window.RosterDoor.add(el.dataset.id, el.dataset.p); },
      print: function (el) { var s = service(el.dataset.id); if (s) printSheet(congregationSheet(s, shownItems(s))); },
      runsheet: function (el) { var s = service(el.dataset.id); if (s && full(s)) printSheet(runSheet(s, shownItems(s))); },
      setsave: function () {
        var st = settings(), bibleAt = copy(st.bibleAt, {}), bible = null, bad = false;
        [].forEach.call(document.querySelectorAll('.od-tr'), function (el) {
          var x = chosen(el), key = el.dataset.key;
          if (x === false) { bad = true; var d = el.closest('details'); if (d) d.open = true; return; }
          if (key === 'church') bible = x; else if (x) bibleAt[key] = x; else delete bibleAt[key];
        });
        var err = document.getElementById('od-err');
        if (bad || !bible) { if (err) { err.textContent = T('For Other, fill in all three boxes. The link must start with https and hold {passage}.'); err.hidden = false; } return; }
        S.setSettings({ bible: bible, bibleAt: bibleAt }, 'Changed the Bible translation');
        var box = document.querySelector('.od-set'); if (box) box.removeAttribute('data-keep');
        if (document.activeElement) document.activeElement.blur();
        H.render(); if (JSON.stringify(settings().bible) === JSON.stringify(bible)) H.toast(T('Saved'));
      },
      slidessave: function () {
        if (S.preview() || !H.can('settings.manage')) return;
        var box = document.querySelector('.od-slidesset'), err = document.getElementById('od-slides-err'), out = copy(settings().slides), used = {}, bad = '';
        [].forEach.call(box.querySelectorAll('[data-slot]'), function (el) {
          var v = el.value.trim(), id = slidesFile(v);
          if (!v) { delete out[el.dataset.slot]; return; }
          if (!id) bad = bad || T('This is not a link to a Google Slides file. Open the file in Google Slides and copy the whole address.');
          else if (used[id]) bad = bad || T('Two services have the same file. Each needs a file of its own.');
          used[id] = 1; out[el.dataset.slot] = slidesUrl(id);
        });
        err.textContent = bad; err.hidden = !bad; if (bad) return;
        S.setSettings({ slides: out }, 'Changed the links to the slides').then(function () {
          box.removeAttribute('data-keep'); if (document.activeElement) document.activeElement.blur();
          H.toast(T('Saved')); if (location.hash === '#/order/setup') H.render();
        }, function () {});   // refused: the person has been told, and what they typed stays
      },
      unlink: function (el) { if (editing) editing.song = ''; var p = el.closest('.sg-linked'); if (p) p.remove(); },
      setprint: function (el) { setList(el, 'print'); },
      setcsv: function (el) { setList(el, 'csv'); }
    }, window.SongsUI ? window.SongsUI.actions : null)
  });
})();
