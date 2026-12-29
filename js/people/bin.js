/* Church & Trellis – People: the Bin. An Administrator moves a person to the Bin (a test person, someone added by mistake);
 * they disappear from every list and lose app access, but can be restored for 30 days. After that – or when an Administrator taps
 * "Delete forever" – they are removed: completely if they never served on a roster or took leave, otherwise their personal
 * information is deleted and an anonymous record is kept so past rosters and leave still add up (as Privacy → Retention does).
 * Only an Administrator's app deletes, and it is given everyone's leave; a phone that isn't would always keep the anonymous record (hasHistory). */
(function (P) {
  'use strict';
  var H = Hub, esc = H.esc, S = Store, T = I18n.t, TN = I18n.tn;
  var DAYS = 30;

  function binned() { return S.find('people', function (p) { return !!p.binnedAt && p.firstName !== 'Deleted'; }).sort(function (a, b) { return a.binnedAt < b.binnedAt ? 1 : -1; }); }
  function addDays(iso, n) { var d = LeaveCore.parse(iso); d.setDate(d.getDate() + n); return LeaveCore.iso(d); }
  function goneOn(p) { return addDays(p.binnedAt, DAYS); }
  /** Served on a roster or took leave, by what this phone holds. Leave is not one of the Store's lists (S.find finds none): it is in Store.leave(). */
  function served(p) {
    var lv = S.leave() || {}, theirs = function (r) { return r.staffId === p.id; };
    return !!p.staff || S.find('assignments', function (a) { return a.personId === p.id; }).length > 0 || (lv.requests || []).some(theirs) || (lv.adjustments || []).some(theirs);
  }
  /** Only an Administrator's and the Rector's phone is given everyone's leave (decided 4 Dec 2026; js/store.js plan(), firestore.rules leaveAll). Another
   *  Pastor's holds their own, and with the "rosters" tick the dates of approved leave: it can't know that somebody took none. Neither can "View as". */
  function holdsLeave() { return S.isAdmin() || S.isRector(); }
  /** Their record is, or may be, part of the church's history, so only their personal details go and an anonymous record stays. The one test for this:
   *  the Bin page, "Delete forever" and the Bin emptying itself all ask it. A phone that can't know always keeps the record (the owner, 25 Dec 2026). */
  function hasHistory(p) { return served(p) || !holdsLeave(); }

  function moveToBin(p) {
    var x = JSON.parse(JSON.stringify(p));
    x.binPrev = { active: p.active !== false, category: p.category || '' };
    x.active = false; x.binnedAt = H.today(); x.binnedBy = H.name(H.user());
    S.put('people', x, 'Moved to the Bin: ' + H.name(p));
  }
  function restore(p) {
    var x = JSON.parse(JSON.stringify(p)), prev = x.binPrev || {};
    x.active = prev.active !== false; if (prev.category) x.category = prev.category;
    delete x.binnedAt; delete x.binnedBy; delete x.binPrev;
    S.put('people', x, 'Restored from the Bin: ' + H.name(p));
  }
  /** Only an Administrator deletes for good (the owner, 25 Dec 2026): "Delete forever" and the Bin emptying itself. Whoever may use the Bin (a Pastor
   *  with the "people" tick) moves people to it and restores them. Not in "View as". */
  function mayDelete() { return S.isAdmin() && H.can('people.delete'); }
  /** Removed for good, by the same deletion as Privacy → "Delete their information" (js/mod-privacy.js erase; what goes and what stays: docs/POPIA.md):
   *  with roster or leave history an anonymous record stays, otherwise the record itself goes too, once everything else is done. The
   *  deletion says what is left (its done), or null when nothing can be saved now. */
  function deleteForever(p, why, quiet) {
    var name = H.name(p), known = served(p), hist = hasHistory(p), done = window.PrivacyErase(p, { goes: !hist, quiet: quiet });
    if (done) S.audit(hist ? 'Emptied from the Bin (' + why + '): ' + name + (known ? ' – served or took leave, so an anonymous record is kept' : ' – an anonymous record is kept, in case they took leave') : 'Deleted forever from the Bin (' + why + '): ' + name, 'people');
    return done;
  }
  /** Deleted from the Bin, and something stopped or the app was closed before it was finished: once more, quietly, at the next sign-in. After TRIES
   *  such times (counted in its mark) it is left alone: To do and Privacy → Retention still say so, and an Administrator runs it there. */
  var TRIES = 5;
  function halfDone() { return S.find('people', function (p) { var e = p.category === 'Deleted' && p.erasure; return !!e && e.bin === true && e.again === true && !(e.tries >= TRIES); }); }
  /** On an Administrator's sign-in only (upgrades run there, js/app.js runUpgrades, and only there does the Store follow the rosters and everyone's leave for this: tracked; the Rector's
   *  phone holds everyone's leave as well, another Pastor's as a rule only their own): people in the Bin for more than 30 days are deleted – for good, so never from what this device
   *  happens to remember (step bin-cards-wait, 25 Dec 2026: somebody restored on another device was deleted by a phone that last looked before that).
   *  It waits until the database itself has answered every list this is decided by (NEEDS) and then runs once. Just before each person their
   *  own record is asked of the database (one read each): unless that still says they have been in the Bin for more than 30 days, they are left
   *  alone. No answer within a minute, the connection gone, anything unsure: nobody (else) is deleted, and the next opening tries again. */
  // What hasHistory reads and where the Bin's own boxes are (details: also whether they are staff); their household and Care Groups, which are saved again without them
  var NEEDS = ['people', 'details', 'assignments', 'leaveRequests', 'leaveAdjustments', 'families', 'careGroups'];
  var emptying = null;
  /** active is on the other half of the record: true again means somebody restored them, whatever the boxes say. */
  function isDue(p) { return !!p && p.active === false && p.firstName !== 'Deleted' && overdue(p); }
  function overdue(p) { return !!p && !!p.binnedAt && goneOn(p) <= H.today(); }
  function emptyOld() {
    if (emptying || !mayDelete()) return emptying || Promise.resolve();
    var step = function (ids) {
      if (!ids.length) return;
      return S.whenSure(NEEDS).then(function (sure) {   // again for each: what the last deletion saved must have reached the database first
        if (!sure || !mayDelete()) return;
        if (!isDue(S.get('people', ids[0]))) return step(ids.slice(1));
        return S.detailsNow(ids[0]).then(function (now) {
          if (!overdue(now)) return;
          return S.whenSure(NEEDS, 5000).then(function (still) {   // the lists may just be moving (an opening is busy): never decided in between
            var p = S.get('people', ids[0]);
            if (!still || !mayDelete() || !isDue(p)) return;
            var done = S.byApp(function () { return deleteForever(p, 'after ' + DAYS + ' days', true); });
            return done && done.ended;   // one after another
          });
        }).catch(function (e) { console.warn('Left in the Bin for now', e && (e.code || e.message)); })   // one record that can't be asked for or deleted never holds up the others
        .then(function () { return step(ids.slice(1)); });
      });
    };
    /** The unfinished ones: nothing to ask first, as a deleted person can't be restored. */
    var again = function (ids) {
      if (!ids.length) return;
      return S.whenSure(NEEDS).then(function (sure) {
        var p = sure && mayDelete() && halfDone().filter(function (x) { return x.id === ids[0]; })[0];
        var done = p && S.byApp(function () { return window.PrivacyErase(p, { quiet: true, byItself: true }); });
        return done && done.ended;
      }).catch(function (e) { console.warn('A deletion is not finished yet', e && (e.code || e.message)); }).then(function () { return again(ids.slice(1)); });
    };
    emptying = S.whenSure(NEEDS).then(function (sure) {
      if (!sure || !mayDelete()) return;
      var half = halfDone().map(function (p) { return p.id; });
      return Promise.resolve(step(binned().filter(isDue).map(function (p) { return p.id; }))).then(function () { return again(half); });
    })
      .catch(function (e) { console.warn('The Bin was not emptied in this opening', e && (e.code || e.message)); })
      .then(function () { emptying = null; });
    return emptying;
  }

  function renderBin() {
    if (!H.can('people.delete')) return '<p class="empty">' + T('Only Administrators can use the Bin.') + '</p>';
    var list = binned(), may = mayDelete();
    return '<a class="crumb" href="#/people">' + H.icon(H.ICON.back, 16) + T('People') + '</a><div class="page-head"><div><h1>' + T('Bin') + '</h1>' +
      '<p class="lead">' + T('People moved to the Bin are hidden everywhere and can’t sign in. Restore them within {n} days; after that they are deleted for good.', { n: DAYS }) + '</p></div></div>' +
      (may ? '' : '<p class="note" id="bin-who">' + T('You can restore people here. Only an Administrator can delete them for good.') + '</p>') +
      (list.length ? '<div class="list">' + list.map(function (p) {
        // What this phone knows. Not where it can't know (a Pastor's): an Administrator's app, which deletes, does
        var kept = served(p) ? T('Served on a roster or took leave: an anonymous record will be kept') : '';
        return '<div class="item" style="flex-wrap:wrap">' + H.avatar(p) + '<span class="grow" style="min-width:220px"><b>' + esc(H.name(p)) + '</b><small>' +
          esc(T('Moved to the Bin {date} by {name} · deleted on {gone}', { date: H.fmt(p.binnedAt, true), name: p.binnedBy || '—', gone: H.fmt(goneOn(p), true) })) +
          (kept ? ' · ' + esc(kept) : '') + '</small></span>' +
          '<button class="btn small" data-act="people:binrestore" data-id="' + p.id + '">' + T('Restore') + '</button>' +
          (may ? '<button class="btn small" data-act="people:binforever" data-id="' + p.id + '">' + T('Delete forever') + '</button>' + window.PrivacyManyMessages(p) : '') + '</div>';
      }).join('') + '</div>' : '<p class="empty">' + T('The Bin is empty.') + '</p>');
  }
  function binLink() {
    if (!H.can('people.delete')) return '';
    var n = binned().length;
    return n ? '<a class="btn ghost" href="#/people/bin">' + H.icon(H.ICON.trash, 16) + T('Bin') + ' <span class="count">' + n + '</span></a>' : '';
  }

  Object.assign(P.actions, {
    bin: function (el) {
      var p = S.get('people', el.dataset.id); if (!p || !H.can('people.delete')) return;
      if (H.user() && p.id === H.user().id) { H.toast(T('You can’t move yourself to the Bin'), true); return; }
      if (!H.confirmBtn(el, T('Click again: move to the Bin'))) return;
      moveToBin(p); H.closeModal(); H.go('people');
      H.toast(T('{name} moved to the Bin. Restore them from People → Bin within {n} days.', { name: H.name(p), n: DAYS }));
    },
    binrestore: function (el) {
      var p = S.get('people', el.dataset.id); if (!p || !p.binnedAt || !H.can('people.delete')) return;
      restore(p); H.render(); H.toast(T('{name} restored', { name: H.name(p) }));
    },
    binforever: function (el) {
      if (!mayDelete()) { H.toast(T('You can restore people here. Only an Administrator can delete them for good.'), true); return; }   // whatever brought them here
      var p = S.get('people', el.dataset.id); if (!p || !p.binnedAt || !H.confirmBtn(el, T('Click again: delete forever'))) return;
      p = JSON.parse(JSON.stringify(p)); var done = deleteForever(p, 'by hand'); if (!done) return;
      H.render(); window.PrivacyLeft(p, done);
    }
  });

  Object.assign(P, { renderBin: renderBin, binLink: binLink, emptyBin: emptyOld, binned: binned, hasHistory: hasHistory });
})(PeopleParts);
