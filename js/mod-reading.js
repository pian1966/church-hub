/* Church & Trellis – Bible reading: a reading plan (M'Cheyne's to begin with) that says where to read each day, with a tick for each
 * reading and a picture of how the year is going. People read in their own Bible: Church & Trellis never shows Bible text.
 * For everyone, once an Administrator switches it on (Settings → Apps; js/access.js PARTS 'reading') and each person starts a plan
 * themselves. Routes: #/reading (today), #/reading/progress (how it is going; tap a day to tick it).
 * The rules: js/reading.js; the plan: js/reading-mcheyne.js; the look: css/reading.css; Home's card for today: homeCard.
 * A person's progress is kept on their own device for now (Store.pref, one key per person); keeping it with their other devices is
 * docs/architecture/handover/reading-sync-opus.md. Only the person sees it. POPIA: docs/POPIA.md "Bible reading". */
(function () {
  'use strict';
  var H = Hub, S = Store, R = Reading, T = I18n.t, TN = I18n.tn, esc = H.esc;
  var BOOK = 'M4 5a2 2 0 0 1 2-2h12v16H6a2 2 0 0 0-2 2zM4 21V5M8 7h6M8 11h6';
  var TICK = 'M5 12.5l4.5 4.5L19 7.5';
  var sel = 0;   // the day opened on the Progress page (0: none)

  /* ---------- the person's record: this device, one key per person ---------- */
  function key() { var u = H.user(); return u ? 'reading_' + u.id : ''; }
  function load() { var k = key(); return k ? R.parse(S.pref(k)) : null; }
  function save(state) { var k = key(); if (k) S.pref(k, state ? R.serialize(state) : ''); }
  function today() { return H.today(); }
  function refText(r) { return esc(r.ref.replace(/ff$/, ' ' + T('and following'))); }

  /* ---------- one day's readings, with a tick for each ---------- */
  function dayBlock(st, n, opts) {
    opts = opts || {};
    var groups = R.readings(st.plan, n), full = R.isDone(st, n);
    return '<div class="rd-day' + (full ? ' full' : '') + '">' + groups.map(function (g) {
      return '<div class="rd-group"><h3>' + esc(T(g.name)) + '</h3>' + g.refs.map(function (r) {
        var on = R.ticked(st, n, r.i);
        return '<button class="rd-row' + (on ? ' on' : '') + '" data-act="reading:tick" data-d="' + n + '" data-i="' + r.i + '" role="checkbox" aria-checked="' + on + '">' +
          '<span class="rd-tick" aria-hidden="true">' + H.icon(TICK, 16) + '</span><span class="rd-ref">' + refText(r) + '</span></button>';
      }).join('') + '</div>';
    }).join('') + (opts.all === false ? '' : '<div class="rd-foot">' +
      '<button class="btn small quiet" data-act="reading:day" data-d="' + n + '">' + (full ? T('Untick all') : T('Tick all four')) + '</button></div>') + '</div>';
  }

  /* ---------- the page ---------- */
  function head(st, sub) {
    var more = st ? H.menu(T('More'), [
      '<button class="btn ghost" data-act="reading:change">' + T('Change the start date…') + '</button>',
      '<button class="btn ghost" data-act="reading:stop">' + T('Stop this plan') + '</button>'].filter(Boolean), 'keep') : '';   // used once in a while: behind ☰
    return '<div class="page-head"><div><h1>' + T('Bible reading') + '</h1><p class="lead">' + sub + '</p></div>' + (more ? '<div class="btns">' + more + '</div>' : '') + '</div>';
  }
  function tabs(on) {
    return '<nav class="seg rd-tabs"><a href="#/reading"' + (on === 'today' ? ' class="on"' : '') + '>' + T('Today') + '</a>' +
      '<a href="#/reading/progress"' + (on === 'progress' ? ' class="on"' : '') + '>' + T('How it’s going') + '</a></nav>';
  }
  function empty() {
    var p = R.PLANS[0];
    return '<div class="page-head"><div><h1>' + T('Bible reading') + '</h1><p class="lead">' + T('A little of the Bible each day, in your own Bible.') + '</p></div></div>' +
      '<section class="panel rd-start"><div class="rd-book" aria-hidden="true">' + H.icon(BOOK, 40) + '</div>' +
      '<h2>' + esc(T(p.name)) + '</h2><p>' + esc(T(p.lead)) + '</p>' +
      '<p class="hint">' + T('Church & Trellis tells you where to read and lets you tick it off. Only you can see how you are going.') + '</p>' +
      '<button class="btn main" data-act="reading:startplan">' + T('Start this plan') + '</button></section>';
  }
  function behindNote(pr) {
    if (!pr.behind) return '';
    return '<p class="rd-catch">' + esc(TN('You have {n} earlier day not ticked yet.', 'You have {n} earlier days not ticked yet.', pr.behind)) +
      ' <a href="#/reading/progress">' + T('Catch up') + ' →</a></p>';
  }
  function todayPage(st) {
    var pr = R.progress(st, today()), p = R.plan(st.plan);
    if (pr.notStarted) {
      return head(st, esc(T(p.name))) + tabs('today') + '<section class="panel rd-wait"><h2>' + esc(T('Your plan starts on {date}.', { date: H.fmt(st.start, true) })) + '</h2>' +
        '<p>' + T('Come back then and today’s readings will be here.') + '</p></section>';
    }
    if (pr.ended) {
      return head(st, esc(T(p.name))) + tabs('today') + '<section class="panel rd-wait"><h2>' + (pr.finished ? T('You have read through the whole plan!') : T('The year of this plan is over.')) + '</h2>' +
        '<p>' + (pr.finished ? T('Thank you, Lord. Start again whenever you like.') : T('You can still tick off the days you missed, or start again.')) + '</p>' +
        '<div class="btns"><button class="btn main" data-act="reading:change">' + T('Start again') + '</button> <a class="btn" href="#/reading/progress">' + T('How it’s going') + '</a></div></section>';
    }
    var done = R.isDone(st, pr.today);
    return head(st, esc(T('Day {n} of {total}', { n: pr.today, total: pr.total })) + ' · ' + esc(H.fmt(today(), true))) + tabs('today') +
      '<section class="panel rd-today' + (done ? ' done' : '') + '">' + dayBlock(st, pr.today, { all: true }) +
      (done ? '<p class="rd-well">' + H.icon(TICK, 18) + ' ' + T('Today’s reading is done. Well done!') + '</p>' : '') + '</section>' + behindNote(pr);
  }

  /* ---------- how it is going ---------- */
  function ring(pct) {
    var r = 46, c = 2 * Math.PI * r, off = c * (1 - pct / 100);
    return '<svg class="rd-ring" viewBox="0 0 110 110" role="img" aria-label="' + esc(T('{n}% of the days finished', { n: pct })) + '"><circle cx="55" cy="55" r="' + r + '" class="bg"/>' +
      '<circle cx="55" cy="55" r="' + r + '" class="fg" stroke-dasharray="' + c.toFixed(1) + '" stroke-dashoffset="' + off.toFixed(1) + '" transform="rotate(-90 55 55)"/>' +
      '<text x="55" y="61" text-anchor="middle">' + pct + '%</text></svg>';
  }
  function progressPage(st) {
    var pr = R.progress(st, today()), p = R.plan(st.plan), t = today(), cells = '';
    for (var n = 1; n <= p.days; n++) {
      var s = R.dayState(st, n, t);
      cells += '<button class="rd-cell ' + s + (sel === n ? ' sel' : '') + '" data-act="reading:pick" data-d="' + n + '" aria-label="' + esc(T('Day {n}', { n: n }) + ', ' + H.fmt(R.dateOf(st, n), true)) + '"></button>';
    }
    var verdict = pr.notStarted ? T('Your plan hasn’t started yet.') : pr.finished ? T('You have read through the whole plan!') :
      pr.behind ? TN('You are {n} day behind – that is fine. Tick the days as you catch up.', 'You are {n} days behind – that is fine. Tick the days as you catch up.', pr.behind) :
      T('You are up to date. Keep going!');
    var open = sel && sel >= 1 && sel <= p.days ? '<section class="panel rd-open"><h2>' + esc(T('Day {n}', { n: sel })) + ' · ' + esc(H.fmt(R.dateOf(st, sel), true)) + '</h2>' + dayBlock(st, sel) + '</section>' : '';
    return head(st, esc(T(p.name))) + tabs('progress') +
      '<section class="panel rd-prog"><div class="rd-sum">' + ring(pr.pct) + '<div><b>' + esc(TN('{n} day finished', '{n} days finished', pr.done)) + '</b>' +
      '<span>' + esc(T('of {total}', { total: pr.total })) + '</span>' + (pr.part ? '<span>' + esc(TN('{n} more day started', '{n} more days started', pr.part)) + '</span>' : '') + '</div></div>' +
      '<p class="rd-verdict">' + esc(verdict) + '</p>' +
      '<div class="rd-grid" role="group" aria-label="' + esc(T('Every day of the plan')) + '">' + cells + '</div>' +
      '<p class="rd-key"><i class="rd-cell done"></i>' + T('Finished') + ' <i class="rd-cell part"></i>' + T('Started') + ' <i class="rd-cell missed"></i>' + T('Not yet') + ' <i class="rd-cell today"></i>' + T('Today') + '</p>' +
      '<p class="hint">' + T('Tap a day to see its readings and tick them.') + '</p></section>' + open;
  }
  function render(parts) {
    var st = load();
    if (!st) return empty();
    return parts && parts[0] === 'progress' ? progressPage(st) : todayPage(st);
  }

  /* ---------- Home: today's readings, small ---------- */
  function card() {
    if (!H.isOn('reading') || !H.can('reading.view')) return '';
    var st = load(); if (!st) return '';
    var pr = R.progress(st, today()); if (pr.notStarted || pr.ended) return '';
    var done = R.isDone(st, pr.today);
    return '<section class="panel rd-home' + (done ? ' done' : '') + '"><div class="rd-home-h"><h2>' + H.icon(BOOK, 18) + ' ' + T('Today’s Bible reading') + '</h2>' +
      '<a href="#/reading">' + T('Open') + ' →</a></div>' +
      (done ? '<p class="rd-well">' + H.icon(TICK, 18) + ' ' + T('Today’s reading is done. Well done!') + '</p>' : dayBlock(st, pr.today, { all: false })) + '</section>';
  }

  /* ---------- starting, changing, stopping ---------- */
  function startDialog(again) {
    var p = R.PLANS[0], t = today(), old = load();
    H.modal(H.dialogHead(again ? T('Change the start date') : T('Start this plan'), T(p.name)) + '<div class="dlg-body">' +
      '<p>' + T('Day 1 is the day you start. You can start today, or on any day you choose.') + '</p>' +
      '<div class="rd-chips"><button class="btn small" data-act="reading:chip" data-v="' + t + '">' + T('Today') + '</button>' +
      '<button class="btn small" data-act="reading:chip" data-v="' + t.slice(0, 4) + '-01-01">' + T('1 January') + '</button></div>' +
      '<label class="field">' + T('Day 1 is') + '<input type="date" id="rd-start" value="' + esc(old ? old.start : t) + '"></label>' +
      (again && old ? '<p class="hint">' + T('Your ticks stay as they are; only the dates move.') + '</p>' : '') +
      '<p class="note bad" id="rd-err" hidden></p></div>' +
      '<div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Cancel') + '</button><button class="btn main" data-act="reading:begin">' + (again ? T('Save') : T('Start')) + '</button></div>', again ? T('Change the start date') : T('Start this plan'));
  }

  H.register({
    id: 'reading', name: 'Bible reading', desc: 'A daily Bible reading plan: where to read, a tick for each reading, and how the year is going', tint: '#2E7D4F', optIn: true, roles: [], perm: 'reading.view',   // roles: [] – only who js/access.js allows
    icon: BOOK,
    stat: function () {
      var st = load(); if (!st) return T('A daily Bible reading plan: where to read, a tick for each reading, and how the year is going');
      var pr = R.progress(st, today()); return pr.notStarted || pr.ended ? T(R.plan(st.plan).name) : T('Day {n} of {total}', { n: pr.today, total: pr.total });
    },
    homeCard: card, homeOrder: 62,
    render: render,
    actions: {
      startplan: function () { startDialog(false); },
      change: function () { startDialog(true); },
      chip: function (el) { var i = document.getElementById('rd-start'); if (i) i.value = el.dataset.v; },
      begin: function () {
        var v = (document.getElementById('rd-start') || {}).value, old = load(), err = document.getElementById('rd-err');
        if (!R.validDate(v)) { if (err) { err.textContent = T('Choose the day to start on.'); err.hidden = false; } return; }
        var st = old ? Object.assign({}, old, { start: v }) : R.begin(R.PLANS[0].id, v);
        save(st); sel = 0; H.closeModal(); H.render(); H.toast(old ? T('Saved') : T('Your reading plan has started.'));
      },
      stop: function () {
        H.modal(H.dialogHead(T('Stop this plan?'), T(R.PLANS[0].name)) + '<div class="dlg-body"><p>' + T('Your ticks on this device will be forgotten. You can start again any time.') + '</p></div>' +
          '<div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Cancel') + '</button><button class="btn danger" data-act="reading:stopnow">' + T('Stop the plan') + '</button></div>', T('Stop this plan?'));
      },
      stopnow: function () { save(null); sel = 0; H.closeModal(); H.render(); H.toast(T('The plan has stopped.')); },
      tick: function (el) { var st = load(); if (!st) return; save(R.toggle(st, +el.dataset.d, +el.dataset.i)); H.render(); },
      day: function (el) { var st = load(); if (!st) return; save(R.toggleDay(st, +el.dataset.d)); H.render(); },
      pick: function (el) { var n = +el.dataset.d; sel = sel === n ? 0 : n; H.render(); }
    }
  });
  window.addEventListener('hashchange', function () { if (!/^#\/reading/.test(location.hash)) sel = 0; });
})();
