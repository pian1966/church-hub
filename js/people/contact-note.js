/* Church & Trellis – People: a correction of someone's contact details, noted where there is no signal and saved later with one tap.
 *
 * With no signal, Edit details on someone else's page opens a small window of its own (six boxes) for an Administrator or a Pastor. What is typed
 * is a note on this phone, not a change: nothing is saved until the person taps Save here, back online; that tap runs the ordinary save.
 * The rules: js/offline.js "a correction noted"; keeping, reading and saving a note: js/store.js contactNote…; docs/OFFLINE-SAVING-PLAN.md.
 * Shown in two places only: Home, and that person's own page. Never in Messages, on the To do list or in the offline bar. */
(function (P) {
  'use strict';
  var H = Hub, esc = H.esc, S = Store, T = I18n.t, TN = I18n.tn;
  var TX = function (s) { return s; };   // a text kept in a list, translated where it is shown (the language test checks it)
  var LABEL = { preferredName: TX('Known as'), mobile: TX('Mobile'), street: TX('Street address'), street2: TX('Address line 2'), city: TX('Town or city'), postcode: TX('Postal code') };
  var HOME = ['street', 'street2', 'city', 'postcode'];
  var old = { who: '', n: 0 };   // notes removed for their age, until Got it
  var died = {};                 // people the database says have died, which this phone may not know yet
  var asking = null;             // the window with two values: { id, list: [{ box, now, typed }], choices }

  function noteOf(id) { return S.contactNotes().filter(function (n) { return n.id === id; })[0] || null; }
  function boxesOf(n) { return Offline.NOTE_BOXES.filter(function (b) { return n.boxes[b]; }); }
  function stateOf(id) { return died[id] ? 'died' : Offline.noteState(S.get('people', id)); }
  /** One main button and the rest behind ☰. */
  function button(act, id, label, cls) { return '<button type="button" class="btn' + (cls || '') + '" data-act="people:' + act + '" data-id="' + esc(id) + '">' + T(label) + '</button>'; }

  /* ---------- noting ---------- */
  function dialog(id) {
    var p = S.get('people', id), n = noteOf(id); if (!p) return;
    H.modal(H.dialogHead(T('Note a correction for {name}', { name: H.name(p) }), S.offline() ? T('There is no signal. Type what has changed. Nothing is saved yet: when you are back online, Church & Trellis will ask you to save it.') : T('Type what has changed. Nothing is saved until you tap Save.')) +
      '<div class="dlg-body" id="cn-f">' + Offline.NOTE_BOXES.map(function (b) {
        return '<label class="field">' + T(LABEL[b]) + '<input id="cn-' + b + '"' + (b === 'mobile' ? ' type="tel"' : '') + ' value="' + esc(n && n.boxes[b] || Offline.noteBox(p, b)) + '" autocomplete="off"></label>';
      }).join('') + '<p id="cn-err" class="note bad" role="alert" hidden></p></div>' +
      '<div class="dlg-foot"><button type="button" class="btn" data-act="hub:close">' + T('Cancel') + '</button>' + button('cnkeep', id, TX('Keep this note'), ' primary') + '</div>', T('Note a correction for {name}', { name: H.name(p) }));
  }
  function keep(id) {
    if (!S.contactNoteMay(id)) { H.closeModal(); return H.render(); }   // their record changed meanwhile: the row says how
    var typed = {}; Offline.NOTE_BOXES.forEach(function (b) { var e = document.getElementById('cn-' + b); typed[b] = e ? e.value : ''; });
    if (typed.mobile.trim() && !/\d{3}/.test(typed.mobile)) {
      var err = document.getElementById('cn-err'), m = document.getElementById('cn-mobile');
      err.textContent = T('That mobile number doesn’t look right.'); err.hidden = false; m.setAttribute('aria-invalid', 'true'); m.focus(); return;
    }
    var kept = S.contactNoteKeep(id, typed);
    if (kept === false) return H.toast(T('This phone has no room to keep it. Please write it down.'), true);   // the window stays open, with what was typed
    H.closeModal(); H.render();
    if (kept) H.toast(T('Noted on this phone. Not saved yet.'));
  }

  /* ---------- asking ---------- */
  function heading(n, name) {
    var b = boxesOf(n), v = { name: name };
    if (b.length && b.every(function (x) { return HOME.indexOf(x) >= 0; })) return T('Save {name}’s new address?', v);
    if (b.length > 1) return T('Save {name}’s new details?', v);
    return b[0] === 'mobile' ? T('Save {name}’s new mobile number?', v) : T('Save the name {name} is known by?', v);
  }
  function row(n) {
    var p = S.get('people', n.id), st = stateOf(n.id), off = S.offline(), throwAway = button('cndrop', n.id, TX('Throw away')), out = '<div class="cn-row" data-cn="' + esc(n.id) + '">';
    if (st === 'gone') return out + '<p>' + T('This person’s record is no longer there, so this note can’t be saved.') + '</p><div class="btns">' + throwAway + '</div></div>';
    var name = H.name(p), change = S.contactNoteMay(n.id) && !st ? button('cnedit', n.id, TX('Change')) : '';
    out += '<h2>' + esc(off || st === 'died' ? name : heading(n, name)) + '</h2>' + boxesOf(n).map(function (b) {
      return '<p class="cn-box">' + T(LABEL[b]) + ': <span class="muted">' + esc((n.was || {})[b] || '—') + '</span> → <b>' + esc(n.boxes[b]) + '</b></p>';
    }).join('');
    if (st === 'died') return out + '<p class="note info">' + esc(T('{name} has since died.', { name: name })) + '</p><div class="btns">' + throwAway + '</div></div>';
    if (st === 'left' || st === 'bin') out += '<p class="note warn">' + esc(T(st === 'left' ? '{name} has since been marked as left.' : '{name} is in the Bin.', { name: name })) + '</p>';
    if (Offline.noteSpot(p, n)) out += '<p class="small muted">' + T('The map spot of the old address will be taken off.') + '</p>';
    if (off) return out + '<p class="small muted">' + T('Noted on this phone. You can save it when you are back online.') + '</p><div class="btns">' + change + throwAway + '</div></div>';
    return out + '<div class="btns">' + button('cnsave', n.id, TX('Save'), ' primary') + H.menu(T('More'), [change, throwAway], 'keep') + '</div></div>';
  }
  /** The notes, for Home (all of them) or a person's own page (theirs); '' when there are none. */
  function card(id) {
    var u = H.user(); if (!u || S.preview()) return '';
    var notes = S.contactNotes(), said = '';
    if (!id) {   // Home: also, once, how many were removed for their age
      if (old.who !== u.id) old = { who: u.id, n: 0 };
      old.n += S.contactNoteTold();
      if (old.n) said = '<div class="cn-row"><p>' + esc(TN('{n} correction you noted more than 30 days ago was removed without being saved.', '{n} corrections you noted more than 30 days ago were removed without being saved.', old.n)) +
        '</p><div class="btns"><button type="button" class="btn small" data-act="people:cnold">' + T('Got it') + '</button></div></div>';
    } else notes = notes.filter(function (n) { return n.id === id; });
    return notes.length || said ? '<section class="panel prompt cn-card">' + said + notes.map(row).join('') + '</section>' : '';
  }

  /* ---------- saving ---------- */
  function askWindow() {
    var p = S.get('people', asking.id), name = p ? H.name(p) : '';
    H.modal(H.dialogHead(name, T('This was changed while you had no signal.')) + '<div class="dlg-body" id="cn-ask">' + asking.list.map(function (x) {
      var chip = function (how, label) { var on = asking.choices[x.box] === how; return '<button type="button" class="pchip' + (on ? ' on' : '') + '" aria-pressed="' + on + '" data-act="people:cnpick" data-b="' + x.box + '" data-v="' + how + '">' + esc(label) + '</button>'; };
      return '<div class="field"><span class="field-l">' + T(LABEL[x.box]) + '</span><div class="pchips cn-pick">' + chip('keep', x.now ? T('Keep {value}', { value: x.now }) : T('Leave it empty')) + chip('use', T('Use {value}', { value: x.typed })) + '</div></div>';
    }).join('') + '</div><div class="dlg-foot"><button type="button" class="btn" data-act="hub:close">' + T('Cancel') + '</button>' + button('cnsave', asking.id, TX('Save'), ' primary') + '</div>', name);
  }
  function say(title, body) { H.modal(H.dialogHead(title) + '<div class="dlg-body">' + body + '</div><div class="dlg-foot"><button type="button" class="btn primary" data-act="hub:close">' + T('Close') + '</button></div>', title); }
  function save(id, el) {
    var mine = !!document.getElementById('cn-ask') && asking && asking.id === id, choices = mine ? asking.choices : {}, seen = {}, was = S.get('people', id);
    var before = was && P.HS.hasAddress(was) ? P.HS.addressKey(was.address) : '', me = (H.user() || {}).id;
    if (mine) asking.list.forEach(function (x) { seen[x.box] = x.now; });   // what they chose against
    var kept = mine && asking.list.every(function (x) { return choices[x.box] === 'keep'; });
    if (el) el.disabled = true;   // one tap, one save
    return S.contactNoteSave(id, choices, mine ? seen : null).then(function (r) {
      if (!H.user() || H.user().id !== me) return;   // signed out meanwhile
      if (el) el.disabled = false;
      if (r.ask) {
        r.ask.forEach(function (x) { if (seen[x.box] !== x.now) delete choices[x.box]; });   // changed once more: a new choice
        asking = { id: id, list: r.ask, choices: choices }; return askWindow();
      }
      if (r.wait && !r.sent) return H.toast(T('Church & Trellis is still catching up. Try again in a moment.'), true);
      if (r.no) return H.render();   // why was said already
      if (document.getElementById('cn-ask')) H.closeModal();
      asking = null;
      if (r.died) died[id] = 1;
      var done = r.saved || r.sent;
      if (done) {   // what Done in Edit details does after a save
        if (window.CareUI) CareUI.sync(id);
        if (window.LifeUI) LifeUI.sync(id);
      }
      H.render();
      if (r.sent) return H.toast(T('Church & Trellis is still catching up. Try again in a moment.'), true);   // handed over, but no answer yet: the note stays until it is sure
      if (r.gone) return say(T('Your note'), '<p>' + T('That person’s record is no longer there. Your note was removed.') + '</p>');
      if (r.merged) return say(T('Your note'), '<p>' + T('This record was joined with another. Your note was removed. You had typed:') + '</p>' + boxesOf({ boxes: r.typed }).map(function (b) { return '<p class="cn-box">' + T(LABEL[b]) + ': <b>' + esc(r.typed[b]) + '</b></p>'; }).join(''));
      if (r.same) return H.toast(kept ? T('Nothing was changed.') : T('Already up to date.'));
      if (!r.saved) return;
      H.toast(T('Saved') + (r.spot ? ' – ' + T('The map spot of the old address was taken off.') : ''));
      if (r.saved.some(function (b) { return HOME.indexOf(b) >= 0; }) && P.canCouples()) P.spouseAddressOffer(S.get('people', id), before);
    });
  }

  Object.assign(P.actions, {
    cnkeep: function (el) { keep(el.dataset.id); },
    cnedit: function (el) { dialog(el.dataset.id); },
    cnsave: function (el) { save(el.dataset.id, el); },
    cnpick: function (el) { if (!asking) return; asking.choices[el.dataset.b] = el.dataset.v; askWindow(); },
    cndrop: function (el) {
      H.modal(H.dialogHead(T('Throw away this note? Nothing was saved.')) + '<div class="dlg-foot"><button type="button" class="btn" data-act="hub:close">' + T('Cancel') + '</button>' + button('cndropyes', el.dataset.id, TX('Throw away'), ' primary') + '</div>', T('Throw away'));
    },
    cndropyes: function (el) { S.contactNoteDrop(el.dataset.id); H.closeModal(); H.render(); },
    cnold: function () { old.n = 0; H.render(); }
  });
  Object.assign(P, { contactNoteDialog: dialog, contactNoteCard: card });
})(PeopleParts);
