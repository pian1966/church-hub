/*
 * Church & Trellis – phone notifications: the screens (step push-screens). Me → Serving → How should we remind you? ("Notifications on this phone"),
 * the one gentle ask on Home, and Settings → Reminders → "Notifications on phones" (Administrators). No rules of its own: what this device can do
 * is PushDevice's, who may have what is the Store's (docs/architecture/handover/push-sonnet.md, push-device-opus.md). Church health's lines are in
 * js/health.js. A person's own record is read only when More options on Me is open. The private half of the church's key is only ever on the
 * page that shows it once. Tested: tests/app/push.js.
 */
var PushUI = (function () {
  'use strict';
  var H = Hub, S = Store, T = I18n.t, esc = H.esc;
  var mine = null, mineFor = '', asking = false, broken = false;
  var SECRETS_GUIDE = 'https://github.com/pian1966/church-hub/blob/main/docs/PUSH-SETUP.md';

  /* ---------- who ---------- */
  function uid() { var u = H.user(); return u ? u.id : ''; }
  /** Marked as having left or died: never invited (the Store refuses them with "left"). */
  function gone() { var p = S.get('people', uid()); return !!p && Health.isGone(p); }
  function android() { return /Android/i.test(navigator.userAgent || ''); }
  function serves() {
    var id = uid(), today = H.today(), sv = {};
    if (S.find('skills', function (k) { return k.personId === id; }).length) return true;
    S.list('services').forEach(function (s) { sv[s.id] = s; });
    return S.find('assignments', function (a) { return a.personId === id && sv[a.serviceId] && sv[a.serviceId].date >= today; }).length > 0;
  }
  /** Someone whose work brings pastoral care notifications. */
  function careWork() { return H.isOn('visits') && ['mine', 'list', 'group', 'ill', 'round', 'concerns'].some(function (k) { return H.can('visits.' + k); }); }
  /** Is there anything to say on Me? Not while the church has notifications off, in the demo, or when looking as someone else. */
  function offered() {
    var w = S.pushWhy();
    return !!uid() && !gone() && (w === '' || (w === 'shared' && S.pushSettings().on));
  }

  /* ---------- the person's own record: fetched when the card is open ---------- */
  function reset() { if (mineFor !== uid()) { mine = null; asking = false; broken = false; mineFor = uid(); } }
  function load() {
    reset();
    if (mine || asking || broken || !offered() || S.pushWhy() !== '') return;
    var id = uid(); asking = true;
    S.pushMine().then(function (m) { if (id !== mineFor) return; mine = m; asking = false; H.render(); },
      function () { if (id !== mineFor) return; asking = false; broken = true; H.render(); });
  }
  function again() { return S.pushMine().then(function (m) { mine = m; mineFor = uid(); broken = false; }, function () { mine = null; }); }
  S.onPushForget(function () { mine = null; broken = false; });

  /* ---------- Me ---------- */
  function row(title, line, tail) { return '<div class="item"><span class="grow"><b>' + esc(title) + '</b>' + (line ? '<small>' + esc(line) + '</small>' : '') + '</span>' + (tail || '') + '</div>'; }
  function button(act, label, data) { return '<button class="btn small" data-act="me:' + act + '"' + (data || '') + '>' + label + '</button>'; }
  function explain() { return T('Church & Trellis can tell you on this phone when a message or reminder is waiting. The notification never says what it is about, but it shows the church’s name. You can switch it off here at any time.'); }
  /** Why this device can't, in plain words ('' when it can). */
  function cant(w) {
    if (w === 'iphone') return '<p>' + esc(T('On an iPhone or iPad, first add Church & Trellis to the Home Screen:')) + '</p><ol><li>' + esc(T('Open Church & Trellis in Safari.')) + '</li><li>' + esc(T('Tap the Share button (the square with an arrow).')) + '</li><li>' + esc(T('Tap Add to Home Screen.')) + '</li><li>' + esc(T('Open Church & Trellis from its new icon, and switch notifications on here.')) + '</li></ol>';
    var words = w === 'oldApp' ? T('This older Android app can’t show notifications. Get the new app, or open Church & Trellis in Chrome and tap Install app.')
      : w === 'browser' ? T('This browser can’t show notifications.')
      : w === 'blocked' ? T('Notifications are blocked for Church & Trellis. Allow them in your phone’s or browser’s settings, then come back here.')
      : w === 'shared' ? T('This is a shared or public computer, so notifications aren’t offered here.') : '';
    return words ? '<p class="hint">' + esc(words) + '</p>' : '';
  }
  function deviceName(k) { return k === 'ios' ? T('iPhone or iPad') : k === 'android' ? T('Android phone or tablet') : T('Computer'); }
  function monthWords(m) { return H.mon()[+m.slice(5, 7) - 1] + ' ' + m.slice(0, 4); }
  function choices() {
    var serving = serves(), rows = [['r', T('Serving'), T('Reminders about serving')], ['m', T('Messages'), T('A message has come for you')]];
    if (careWork()) rows.push(['c', T('Pastoral care'), T('Reminders about your pastoral care')]);
    return '<h4>' + T('What to tell me about') + '</h4><div class="list" id="me-push-kinds">' + rows.map(function (x) {
      var on = mine[x[0]];
      return row(x[1], x[2], '<span class="tag ' + (on ? 'ok' : 'grey') + '">' + (on ? T('On') : T('Off')) + '</span> ' + button('pushkind', on ? T('Switch off') : T('Switch on'), ' data-k="' + x[0] + '" data-v="' + (on ? 'off' : 'on') + '" aria-label="' + esc((on ? T('Switch off') : T('Switch on')) + ': ' + x[1]) + '"'));
    }).join('') + '</div>' + (serving ? '<p class="hint">' + T('If you switch Serving off while you are on the roster, the church office will know, so they can phone you.') + '</p>' : '');
  }
  function devices() {
    if (!mine.devices.length) return '';
    var other = mine.devices.some(function (d) { return !d.here; });
    return '<h4>' + T('My devices') + '</h4><div class="list" id="me-push-devices">' + mine.devices.map(function (d) {
      return row(deviceName(d.kind), T('Last confirmed {month}', { month: monthWords(d.month) }), d.here ? '<span class="tag ok">' + T('This phone') + '</span> ' + button('pushoff', T('Remove')) : '');
    }).join('') + '</div>' + (other ? '<p class="hint">' + T('To remove another device, open Church & Trellis on it and switch notifications off there.') + '</p>' : '');
  }
  /** The part under "How should we remind you?". open: More options is open, so the person's record may be fetched. */
  function meBlock(open) {
    if (!offered()) return '';
    reset();
    if (open) setTimeout(load, 0);
    var w = window.PushDevice ? PushDevice.why() : 'browser', here = w === '' && PushDevice.isOn();
    var lost = here && mine && !mine.devices.some(function (d) { return d.here; });
    var html = '<div id="me-push"><h3>' + T('Notifications on this phone') + '</h3>';
    if (w === '') {
      html += '<p class="hint">' + esc(explain()) + '</p><div class="list">' +
        (lost ? row(T('Notifications have stopped reaching this phone.'), T('Switch them on again to get them here.'), button('pushon', T('Switch on again')))
          : row(T('On this phone'), here ? T('Notifications are on.') : T('Notifications are off.'), button(here ? 'pushoff' : 'pushon', here ? T('Switch off') : T('Switch on')))) +
        '</div>' + (android() ? '<p class="hint">' + T('On Android you’ll see a dot on the icon when something is waiting.') + '</p>' : '');
    } else html += cant(w);
    if (broken) html += '<p class="hint">' + T('We couldn’t look up your devices just now.') + '</p>';
    else if (mine && (mine.devices.length || here)) html += choices() + devices();
    return html + '</div>';
  }
  /** For someone who doesn't serve, who has no "How should we remind you?" card of their own. */
  function aloneCard(open) {
    var inner = meBlock(open);
    return inner ? '<section class="panel" id="me-remind"><h2>' + T('How should we remind you?') + '</h2>' + inner + '</section>' : '';
  }

  /** Switch on, straight from the tap (nothing may be awaited before PushDevice.on). */
  function switchOn() {
    var asked = PushDevice.on();
    S.pref('pushAsked_' + uid(), '1');   // they know where it is now: Home doesn't ask
    return asked.then(function (r) {
      var words = r === 'on' ? T('Notifications are on, on this phone.')
        : r === 'dismissed' ? T('No answer was given, so nothing was switched on.')
        : r === 'offline' ? T('You’re offline. Switch notifications on when you’re back online.')
        : r === 'blocked' ? T('Notifications are blocked for Church & Trellis. Allow them in your phone’s or browser’s settings, then come back here.')
        : r === 'browser' ? T('This browser can’t show notifications.')
        : gone() ? '' : T('Notifications couldn’t be switched on here. If this goes on, ask the church office.');
      return (r === 'on' ? again() : Promise.resolve()).then(function () { H.render(); if (words) H.toast(words, r !== 'on'); });
    });
  }
  function fail(e) { if (e && e.message === 'view only') return; H.toast(T('Couldn’t save it. Please try again.'), true); }
  var meActions = {
    pushon: function () { switchOn(); },
    pushoff: function () {
      var was = mine;
      PushDevice.off().then(function () {
        if (was) mine = { r: was.r, m: was.m, c: was.c, devices: was.devices.filter(function (d) { return !d.here; }) };
        H.render(); H.toast(T('Notifications are off, on this phone.'));
      }, fail);
    },
    pushkind: function (el) {
      el.disabled = true;
      S.pushSwitch(el.dataset.k, el.dataset.v === 'on').then(again).then(function () { H.render(); H.toast(T('Saved')); }, function (e) { el.disabled = false; fail(e); });
    }
  };

  /* ---------- the one gentle ask, on Home ---------- */
  function ask(unread) {
    var id = uid();
    if (!id || !window.PushDevice || S.pushWhy() !== '' || gone() || S.pref('pushAsked_' + id) || PushDevice.why() !== '' || PushDevice.isOn()) return '';
    if (!unread && !serves()) return '';
    return '<section class="panel" id="push-ask" style="margin-bottom:16px"><p style="margin-top:0">' + esc(T('Church & Trellis can tell you on this phone when a message or reminder is waiting. The notification never says what it is about, but it shows the church’s name. You can switch it off at any time on your Me page.')) + '</p>' +
      '<div class="btns"><button class="btn primary" data-act="hub:pushyes">' + T('Yes, on this phone') + '</button><button class="btn" data-act="hub:pushno">' + T('Not now') + '</button></div></section>';
  }
  var homeActions = {
    pushyes: function () { switchOn(); },
    pushno: function () { S.pref('pushAsked_' + uid(), '1'); H.render(); }
  };

  /* ---------- Settings (Administrators) ---------- */
  function admin() { return S.isLive() && !S.preview() && S.isAdmin(); }
  /** hours after 10:00, as a clock time. */
  function later(hours) { return (10 + hours) % 24 + ':00'; }
  function settingsPanel() {
    if (!admin()) return '';
    var p = S.pushSettings(), opts = '';
    for (var i = 1; i <= Push.WAIT_MAX; i++) opts += '<option value="' + i + '"' + (i === p.wait ? ' selected' : '') + '>' + i + '</option>';
    return '<section class="panel" id="rm-push"><h2>' + T('Notifications on phones') + '</h2>' +
      '<p class="hint" style="margin-top:0">' + T('Church & Trellis can tell people’s phones that a message or a reminder is waiting. Each person switches it on for their own phone, under Me → Serving.') + '</p>' +
      '<p style="margin:0 0 8px"><span class="tag ' + (p.on ? 'ok' : 'grey') + '">' + (p.on ? T('On') : T('Off')) + '</span> ' +
      (p.key ? '<button class="btn small" data-act="settings:pushtoggle" data-v="' + (p.on ? 'off' : 'on') + '">' + (p.on ? T('Switch notifications off') : T('Switch notifications on')) + '</button>' : '') + '</p>' +
      '<p class="hint">' + (p.key ? T('The church’s key has been made.') : T('First make the church’s key. Then you can switch notifications on.')) + '</p>' +
      '<p><button class="btn small" data-act="settings:pushkey">' + (p.key ? T('Make a new key') : T('Make the church’s key')) + '</button></p>' +
      '<label class="field">' + T('Hours before the email') + '<select id="rm-push-wait" data-plain>' + opts + '</select></label>' +
      '<p><button class="btn small" data-act="settings:pushwait">' + T('Save') + '</button></p>' +
      '<p class="hint">' + esc(T('Example: Wednesday 10:00, a notification. At {time}, an email, only if they have not answered.', { time: later(p.wait) })) + '</p></section>';
  }
  function save(change) {
    return Promise.resolve(S.setPush(change)).then(function () { H.render(); });
  }
  function secretWindow(secret) {
    var title = T('Your church’s key');
    H.modal(H.dialogHead(title) + '<div class="dlg-body"><p><b>' + T('Copy this now. It is shown only this once.') + '</b></p>' +
      '<input id="push-secret" readonly aria-label="' + esc(title) + '" style="width:100%;font-family:monospace">' +
      '<p><button class="btn small" data-act="settings:pushcopy">' + T('Copy') + '</button></p>' +
      '<ol><li>' + T('Open your church’s copy of Church & Trellis on GitHub.') + '</li><li>' + T('Go to Settings, then Secrets and variables, then Actions, and tap New repository secret.') + '</li>' +
      '<li>' + T('Name it PUSH_KEY, paste the key, and tap Add secret.') + '</li></ol>' +
      '<p>' + T('Don’t send it to anyone or paste it anywhere else.') + ' <a href="' + SECRETS_GUIDE + '" target="_blank" rel="noopener">' + T('The full steps') + '</a></p></div>' +
      '<div class="dlg-foot"><button class="btn primary" data-act="hub:close">' + T('I have pasted it') + '</button></div>', title);
    var box = document.getElementById('push-secret'); if (box) box.value = secret;   // set, not written into the page: gone with the window
  }
  function makeKey() {
    if (S.offline()) { H.toast(T('You’re offline. Make the key when you’re back online.'), true); return; }
    var made;
    PushDevice.makeKeys().then(function (k) { made = k; return save({ key: k.key }); }).then(function () { H.closeModal(); secretWindow(made.secret); made = null; }, fail);
  }
  var settingsActions = {
    pushkey: function () {
      if (!S.pushSettings().key) return makeKey();
      var title = T('Make a new key?');
      H.modal(H.dialogHead(title) + '<div class="dlg-body"><p>' + T('A new key stops every phone until its owner opens Church & Trellis again. Only do this if someone else may have seen the private half, or it was lost.') + '</p></div>' +
        '<div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Cancel') + '</button><button class="btn primary" data-act="settings:pushkeyyes">' + T('Make a new key') + '</button></div>', title);
    },
    pushkeyyes: function (el) { el.disabled = true; makeKey(); },
    pushcopy: function () {
      var box = document.getElementById('push-secret'); if (!box) return;
      var by = function () { box.select(); H.toast(T('Select the key and copy it.')); };
      if (!navigator.clipboard) return by();
      navigator.clipboard.writeText(box.value).then(function () { H.toast(T('Copied')); }, by);
    },
    pushtoggle: function (el) { save({ on: el.dataset.v === 'on' }).then(function () { H.toast(T('Saved')); }, fail); },
    pushwait: function () { save({ wait: +document.getElementById('rm-push-wait').value }).then(function () { H.toast(T('Saved')); }, fail); }
  };

  return { meBlock: meBlock, aloneCard: aloneCard, load: load, ask: ask, admin: admin, settingsPanel: settingsPanel, meActions: meActions, homeActions: homeActions, settingsActions: settingsActions };
})();
