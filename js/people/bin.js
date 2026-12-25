/* Church & Trellis – People: the Bin. An Administrator moves a person to the Bin (a test person, someone added by mistake);
 * they disappear from every list and lose app access, but can be restored for 30 days. After that – or with
 * "Delete forever" – they are removed: completely if they never served on a roster or took leave, otherwise their personal
 * information is deleted and an anonymous record is kept so past rosters and leave still add up (as Privacy → Retention does).
 * On a phone that isn't given everyone's leave (a Pastor who isn't the Rector) the anonymous record is always kept. */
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
  /** Removed for good: everything about them, or – with roster or leave history, or where this phone can't know (hasHistory) – an anonymous record stays. */
  function deleteForever(p, why) {
    var name = H.name(p), known = served(p);
    if (hasHistory(p) && window.PrivacyErase) { window.PrivacyErase(p); S.audit('Emptied from the Bin (' + why + '): ' + name + (known ? ' – served or took leave, so an anonymous record is kept' : ' – an anonymous record is kept, in case they took leave'), 'people'); return; }
    S.purge(p.id);                                   // pastoral and medical notes, which even Administrators can't read
    ['guardians', 'noCollect'].forEach(function (c) { S.find(c, function (l) { return l.childId === p.id || l.adultId === p.id || l.personId === p.id; }).forEach(function (l) { S.remove(c, l.id); }); });
    S.dropTeamLeader(p.id);   // serving teams they led, and the reasons they gave for turns they couldn't make
    S.find('declineNotes', function (n) { return n.fromId === p.id; }).forEach(function (n) { S.remove('declineNotes', n.id); });
    ['consents', 'notes', 'skills', 'blockouts', 'serveOffers', 'detailChanges', 'wordIdeas', 'partnerApps'].forEach(function (c) { S.find(c, function (x) { return x.personId === p.id; }).forEach(function (x) { S.remove(c, x.id); }); });
    // Taking someone's place and "Are you away?": the asks they made or were sent, and their answers (0.108.0)
    S.find('serveSwaps', function (x) { return x.fromId === p.id || x.toId === p.id || (x.toIds || []).indexOf(p.id) >= 0; }).forEach(function (x) { S.remove('serveSwaps', x.id); });
    S.find('awayAsks', function (q) { return ['people', 'free', 'away'].some(function (k) { return (q[k] || []).indexOf(p.id) >= 0; }); }).forEach(function (q) {
      q = JSON.parse(JSON.stringify(q)); ['people', 'free', 'away'].forEach(function (k) { q[k] = (q[k] || []).filter(function (m) { return m !== p.id; }); }); S.put('awayAsks', q);
    });
    S.groupsWithout(p.id);   // serving groups, and teams
    [['careGroups', 'careShare'], ['lifeGroups', 'lifeShare']].forEach(function (k) {   // care groups and life groups
      S.list(k[0]).slice().forEach(function (g) {
        if ((g.memberIds || []).indexOf(p.id) < 0) return;
        S.find(k[1], function (c) { return c.groupId === g.id && c.personId === p.id; }).forEach(function (c) { S.remove(k[1], c.id); });
        g = JSON.parse(JSON.stringify(g)); g.memberIds = g.memberIds.filter(function (m) { return m !== p.id; }); g.leaderIds = (g.leaderIds || []).filter(function (m) { return m !== p.id; });
        if (g.names) delete g.names[p.id]; S.put(k[0], g);
      });
    });
    S.remove('people', p.id, 'Deleted forever from the Bin (' + why + '): ' + name);
    S.reviewsUnname(p.id);   // their library reviews stay, as "A former member" (only a request to be deleted removes them: Privacy)
  }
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
    if (emptying || !H.can('people.delete')) return emptying || Promise.resolve();
    var step = function (ids) {
      if (!ids.length) return;
      return S.whenSure(NEEDS).then(function (sure) {   // again for each: what the last deletion saved must have reached the database first
        if (!sure || !H.can('people.delete')) return;
        if (!isDue(S.get('people', ids[0]))) return step(ids.slice(1));
        return S.detailsNow(ids[0]).then(function (now) {
          if (!overdue(now)) return;
          return S.whenSure(NEEDS, 5000).then(function (still) {   // the lists may just be moving (an opening is busy): never decided in between
            var p = S.get('people', ids[0]);
            if (still && H.can('people.delete') && isDue(p)) S.byApp(function () { deleteForever(p, 'after ' + DAYS + ' days'); });
          });
        }).catch(function (e) { console.warn('Left in the Bin for now', e && (e.code || e.message)); })   // one record that can't be asked for or deleted never holds up the others
        .then(function () { return step(ids.slice(1)); });
      });
    };
    emptying = S.whenSure(NEEDS).then(function (sure) { return sure && H.can('people.delete') ? step(binned().filter(isDue).map(function (p) { return p.id; })) : null; })
      .catch(function (e) { console.warn('The Bin was not emptied in this opening', e && (e.code || e.message)); })
      .then(function () { emptying = null; });
    return emptying;
  }

  function renderBin() {
    if (!H.can('people.delete')) return '<p class="empty">' + T('Only Administrators can use the Bin.') + '</p>';
    var list = binned();
    return '<a class="crumb" href="#/people">' + H.icon(H.ICON.back, 16) + T('People') + '</a><div class="page-head"><div><h1>' + T('Bin') + '</h1>' +
      '<p class="lead">' + T('People moved to the Bin are hidden everywhere and can’t sign in. Restore them within {n} days; after that they are deleted for good.', { n: DAYS }) + '</p></div></div>' +
      (list.length ? '<div class="list">' + list.map(function (p) {
        // What this phone knows, or, where it can't know, that a record always stays
        var kept = served(p) ? T('Served on a roster or took leave: an anonymous record will be kept') : hasHistory(p) ? T('“Delete forever” keeps an anonymous record, in case they took leave') : '';
        return '<div class="item" style="flex-wrap:wrap">' + H.avatar(p) + '<span class="grow" style="min-width:220px"><b>' + esc(H.name(p)) + '</b><small>' +
          esc(T('Moved to the Bin {date} by {name} · deleted on {gone}', { date: H.fmt(p.binnedAt, true), name: p.binnedBy || '—', gone: H.fmt(goneOn(p), true) })) +
          (kept ? ' · ' + esc(kept) : '') + '</small></span>' +
          '<button class="btn small" data-act="people:binrestore" data-id="' + p.id + '">' + T('Restore') + '</button>' +
          '<button class="btn small" data-act="people:binforever" data-id="' + p.id + '">' + T('Delete forever') + '</button></div>';
      }).join('') + '</div>' : '<p class="empty">' + T('The Bin is empty.') + '</p>');
  }
  function binLink() {
    if (!H.can('people.delete')) return '';
    var n = binned().length;
    return n ? '<a class="btn" href="#/people/bin">' + H.icon(H.ICON.trash, 16) + T('Bin') + ' <span class="count">' + n + '</span></a>' : '';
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
      var p = S.get('people', el.dataset.id); if (!p) return;
      restore(p); H.render(); H.toast(T('{name} restored', { name: H.name(p) }));
    },
    binforever: function (el) {
      var p = S.get('people', el.dataset.id); if (!p || !H.confirmBtn(el, T('Click again: delete forever'))) return;
      deleteForever(p, 'by hand'); H.render(); H.toast(T('Deleted forever') + (window.PrivacyCareNote ? window.PrivacyCareNote() : ''));
    }
  });

  Object.assign(P, { renderBin: renderBin, binLink: binLink, emptyBin: emptyOld, binned: binned });
})(PeopleParts);
