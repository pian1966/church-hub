/* Church & Trellis – Library: the stars, the reviews and "times borrowed" (screens). The rules are in js/library.js (tested), the
 * data in Store (reviews, scores, counts) and firestore.rules; the design is docs/architecture/handover/library-ratings-design.md.
 *   • stars and "Borrowed n times" on each row of the list, and the two sorts (Most borrowed, Highest rated)
 *   • an item's page: its average, the reviews, Write a review / Change my review, and – for librarians – Hide, Show again, Delete
 *     and the Borrowing history
 *   • the review form (five large stars, the comment, the notice, "Post with my name")
 *   • the librarians' Reviews tab (the newest first, a Hidden filter, Load more, and a dot when something new has been posted)
 * Loaded before js/mod-library.js, which hands in what it owns (RV.ctx) and lists RV.actions among its own. Everything shown that
 * a person typed goes through esc() and is marked data-own-words. Nothing here is saved except through Store. */
var ReviewsUI = (function () {
  'use strict';
  var H = Hub, esc = H.esc, S = Store, T = I18n.t, TN = I18n.tn, L = Library;
  // What js/mod-library.js lends: whether the person is a librarian, how to open an item's page again, the page head and tabs,
  // and the title that opens an item
  var ctx = { librarian: function () { return false; }, open: function () {}, head: function () { return ''; }, tabs: function () { return ''; }, titleLink: function (t) { return esc(t); } };
  var stats = null;            // the scores, read once as a page is drawn
  var draft = null;            // the review being written: { bookId, stars, was (the review as it is now, or null) }
  var tabMode = 'new', tabList = [], tabMore = false, tabBusy = false;

  function me() { return H.user(); }
  function scores() { stats = S.libraryStats(); return stats; }
  function mine(r) { var u = me(); return !!u && r.personId === u.id; }
  function ratingOf(id) { return L.rating((stats || scores()).ratings, id); }
  function timesOf(id) { return L.borrowed((stats || scores()).borrows, id); }

  /* ---------- stars ---------- */
  /** Five stars, filled to the average (a gold layer cut to the right width over grey ones). */
  function starBar(avg) {
    var pct = Math.max(0, Math.min(100, Math.round(avg / 5 * 100)));
    return '<span class="rv-stars" aria-hidden="true">★★★★★<i style="width:' + pct + '%">★★★★★</i></span>';
  }
  function ratedWords(r) { return TN('Rated {avg} out of 5 by {n} person', 'Rated {avg} out of 5 by {n} people', r.count, { avg: r.avg }); }
  /** "★★★★☆ 4.3 (12)" – nothing when nobody has rated it. */
  function starsText(id) {
    var r = ratingOf(id); if (!r.count) return '';
    return '<span class="rv-rate" role="img" aria-label="' + esc(ratedWords(r)) + '" title="' + esc(ratedWords(r)) + '">' + starBar(r.avg) + ' <span class="rv-avg">' + r.avg.toFixed(1) + '</span> <span class="muted">(' + r.count + ')</span></span>';
  }
  function borrowedText(id) { var n = timesOf(id); return n ? TN('Borrowed {n} time', 'Borrowed {n} times', n) : ''; }
  /** The line under an item on the list: its stars and how often it has been borrowed. */
  function line(id) {
    var a = starsText(id), b = borrowedText(id);
    return a || b ? '<small class="rv-line">' + a + (a && b ? ' · ' : '') + (b ? '<span class="muted">' + esc(b) + '</span>' : '') + '</small>' : '';
  }
  /** What to sort an item by: 'borrows' (times lent) or 'rated' (the average mixed with two imaginary 3.5s; unrated last). */
  function sortValue(id, key) { return key === 'borrows' ? timesOf(id) : L.rateScore((stats || scores()).ratings, id); }

  /* ---------- an item's page ---------- */
  /** May this person write a review of the item? An adult on the list, the item still in the library – nothing for a child. */
  function mayWrite(book) { return !!book && !book.removed && S.reviewAllowed(); }
  function writeButton(book, has) {
    if (!mayWrite(book)) return '';
    return '<button type="button" class="btn small primary" data-act="library:rwrite" data-id="' + esc(book.id) + '">' + H.icon(STAR, 16) + (has ? T('Change my review') : T('Write a review')) + '</button>';
  }
  var STAR = 'M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.9l-5.2 2.8 1-5.9L3.5 9.7l5.9-.8z';
  function boxHead(book, has) {
    var r = ratingOf(book.id), n = timesOf(book.id), since = ((stats || {}).borrows || {}).since;
    return '<div class="rv-head"><div class="rv-score">' + (r.count ? '<span class="rv-big">' + r.avg.toFixed(1) + '</span><span class="rv-sc-r">' + starBar(r.avg).replace('rv-stars', 'rv-stars big') +
        '<small class="muted">' + esc(TN('{n} rating', '{n} ratings', r.count)) + '</small></span>' : '<span class="rv-sc-r"><b>' + T('Not rated yet') + '</b></span>') + '</div>' +
      '<div class="rv-head-acts">' + writeButton(book, has) + '</div></div>' +
      (n ? '<p class="rv-times muted small">' + esc(TN('Borrowed {n} time', 'Borrowed {n} times', n)) +
        (ctx.librarian() && since ? ' · ' + esc(T('Counted since {month}', { month: H.fmt(String(since).slice(0, 10), true) })) : '') + '</p>' : '');
  }
  /** The reviews' place on an item's page (filled in by fill()). */
  function box(book) {
    scores();
    return '<section class="rv" id="rv-box" data-id="' + esc(book.id) + '" aria-live="polite">' + boxHead(book, false) +
      (ratingOf(book.id).count || ctx.librarian() ? '<p class="muted small" id="rv-wait">' + T('Loading the reviews…') + '</p>' : '<p class="rv-empty">' + T('No reviews yet – be the first') + '</p>') + '<div id="rv-list" class="rv-list"></div></section>' +
      (ctx.librarian() ? history(book) : '');
  }
  /** Librarians: who borrowed it and when – the loans still on record (names are kept for a year after it comes back). */
  function history(book) {
    var rows = L.history(S.list('loans'), book.id), st = stats || scores(), since = (st.borrows || {}).since, n = timesOf(book.id);
    return '<details class="sub rv-hist"><summary>' + T('Borrowing history') + '</summary>' + (rows.length ? '<div class="list">' + rows.map(function (h) {
      var when = esc(H.fmt(h.out, true) + (h.state === 'back' ? ' – ' + H.fmt(h.back, true) : ''));
      return '<div class="item"><span class="grow"><b data-own-words>' + esc(h.name) + '</b>' + (h.visitor ? ' <span class="tag grey">' + T('Visitor') + '</span>' : '') + ' <small class="muted">' + when + '</small></span>' +
        (h.state === 'out' ? '<span class="tag warn">' + T('Out now') + '</span>' : h.state === 'lost' ? '<span class="tag bad">' + T('Lost') + '</span>' : '') + '</div>';
    }).join('') + '</div>' : '<p class="muted small">' + T('Nobody has borrowed it in the past year.') + '</p>') +
      '<p class="hint">' + esc(n && since ? T('Borrowed {n} times since {date}. Names are kept for a year after an item comes back.', { n: n, date: H.fmt(String(since).slice(0, 10), true) }) : T('Names are kept for a year after an item comes back.')) + '</p></details>';
  }
  function who(r) { return r.former || !r.name ? '<i>' + T('A former member') + '</i>' : '<span data-own-words>' + esc(r.name) + '</span>'; }
  /** One review: who, stars, when, the words – and what the person may do with it. */
  function card(r, where) {
    var lib = ctx.librarian(), own = mine(r), acts = [];
    if (own) acts.push('<button data-act="library:rwrite" data-id="' + esc(r.bookId) + '">' + T('Change my review') + '</button>');
    if (lib) acts.push(r.hidden ? '<button data-act="library:rshow" data-rid="' + esc(r.id) + '">' + T('Show again') + '</button>' : '<button data-act="library:rhide" data-rid="' + esc(r.id) + '" data-book="' + esc(r.bookId) + '">' + T('Hide') + '</button>');
    if (lib || (own && !r.hidden)) acts.push('<button class="menu-danger" data-act="library:rdelete" data-rid="' + esc(r.id) + '">' + T('Delete') + '</button>');
    var title = where === 'tab' ? S.get('books', r.bookId) : null;
    return '<article class="rv-card' + (r.hidden ? ' hid' : '') + '" data-rid="' + esc(r.id) + '"><header class="rv-top"><span class="rv-who">' + who(r) + (own ? ' <span class="tag">' + T('Your review') + '</span>' : '') +
      (r.hidden && (lib || own) ? ' <span class="tag warn">' + T('Hidden') + '</span>' : '') + '</span>' +
      '<span class="rv-acts">' + (acts.length ? H.menu('⋯', acts, 'row-menu', T('More') + ': ' + (r.name || T('A former member'))) : '') + '</span></header>' +
      (title ? '<p class="rv-on small">' + T('On {title}', { title: ctx.titleLink(title.title, title.id) }) + '</p>' : '') +
      '<div class="rv-mid">' + starBar(r.stars) + ' <small class="muted">' + esc(H.fmt(String(r.at || '').slice(0, 10), true)) + '</small></div>' +
      '<p class="rv-text" data-own-words>' + esc(r.text).replace(/\n/g, '<br>') + '</p>' +
      (r.hidden && own && !lib ? '<p class="note rv-hidden-note">' + T('A librarian has hidden this review. You can change it, or ask a librarian to remove it. It is deleted after 90 days.') + '</p>' : '') +
      (r.hidden && lib ? '<p class="small muted rv-why">' + esc(r.hiddenAt ? T('Hidden {date}', { date: H.fmt(String(r.hiddenAt).slice(0, 10), true) }) : T('Hidden')) + (r.hiddenWhy ? ' · <span data-own-words>' + esc(r.hiddenWhy) + '</span>' : '') + '</p>' : '') + '</article>';
  }
  /** Fill an item's reviews in (fresh: ask again, after a change). */
  function fill(bookId, fresh) {
    var el = document.getElementById('rv-box'), book = S.get('books', bookId); if (!el || !book || el.dataset.id !== bookId) return;
    scores();
    // An attendee where "See the names of Church Partners" is off may not read other people's reviews (firestore.rules): don't ask
    // for them (the database would refuse and it is a wasted read); show their own, if they wrote one, and say why the rest is not here.
    var closed = !ctx.librarian() && !H.attendeeCan('names');
    (closed ? (ratingOf(bookId).count ? S.myReview(bookId).then(function (r) { return r ? [r] : []; }) : Promise.resolve([])) : S.reviewsFor(bookId, !!fresh)).then(function (list) {
      el = document.getElementById('rv-box'); if (!el || el.dataset.id !== bookId) return;
      var n = ratingOf(bookId).count, has = list.some(mine);
      var times = el.querySelector('.rv-times'); if (times) times.remove();
      el.querySelector('.rv-head').outerHTML = boxHead(book, has);
      var wait = document.getElementById('rv-wait'); if (wait) wait.remove();
      var empty = el.querySelector('.rv-empty'); if (empty) empty.remove();
      document.getElementById('rv-list').innerHTML = list.map(function (r) { return card(r); }).join('') +
        (closed && n ? '<p class="muted small rv-closed">' + T('The reviews themselves are shown only to church members.') + '</p>' : '') +
        (!list.length && !n ? '<p class="rv-empty">' + T('No reviews yet – be the first') + '</p>' : '');
    });
  }

  /* ---------- the review form ---------- */
  function sharedSignIn() { return !!(S.isLive() && S.live && S.live.household && S.live.household().length > 1); }
  function starsFor(n) { return '<div class="rv-pick" role="group" aria-label="' + esc(T('Your stars')) + '">' + [1, 2, 3, 4, 5].map(function (i) {
    return '<button type="button" class="rv-star' + (i <= n ? ' on' : '') + '" data-act="library:rstar" data-n="' + i + '" aria-pressed="' + (i === n) + '" aria-label="' + esc(TN('{n} star', '{n} stars', i)) + '" title="' + esc(TN('{n} star', '{n} stars', i)) + '">' +
      '<svg viewBox="0 0 24 24" width="38" height="38" aria-hidden="true"><path d="' + STAR + '"/></svg></button>'; }).join('') + '</div>'; }
  function form(book, was) {
    var u = me(), p = u && (S.get('people', u.id) || u), church = esc((S.settings() || {}).churchName || T('your church'));
    draft = { bookId: book.id, stars: was ? +was.stars || 0 : 0, was: was || null };
    var lib = ctx.librarian();
    H.modal(H.dialogHead(was ? T('Change my review') : T('Write a review'), book.title) + '<div class="dlg-body rv-form">' +
      (was && was.hidden ? '<p class="note rv-hidden-note">' + T('A librarian has hidden this review. You can change it, or ask a librarian to remove it. It is deleted after 90 days.') + '</p>' : '') +
      '<div class="field"><span>' + T('Your stars') + '</span>' + starsFor(draft.stars) + '<small class="muted" id="rv-pick-say">' + (draft.stars ? esc(TN('{n} star', '{n} stars', draft.stars)) : T('Tap a star')) + '</small></div>' +
      '<label class="field req">' + T('Your comment') + '<textarea id="rv-text" rows="5" maxlength="' + L.REVIEW_MAX + '" data-own-words>' + esc(was ? was.text : '') + '</textarea>' +
        '<small class="muted rv-count" id="rv-count"></small></label>' +
      '<p class="note rv-notice">' + T('Your full name, your stars and your comment will be shown to everyone who signs in to Church & Trellis at {church}. You can change or delete your review at any time. A librarian may hide or remove a review that is unhelpful or inappropriate. If you leave the church, your review stays but your name is taken off it.', { church: church }) + '</p>' +
      (sharedSignIn() && p ? '<p class="small"><b>' + esc(T('Posting as {name}', { name: H.name(p) })) + '</b></p>' : '') + '</div>' +
      '<div class="dlg-foot">' + (was && (lib || !was.hidden) ? '<button class="btn ghost" type="button" data-act="library:rdelete" data-rid="' + esc(was.id) + '" data-back="1">' + H.icon(H.ICON.trash, 16) + T('Delete my review') + '</button><span class="grow"></span>' : '') +
      '<button class="btn" data-act="library:rback">' + T('Cancel') + '</button><button class="btn primary save" data-act="library:rpost">' + H.icon(H.ICON.check, 16) + T('Post with my name') + '</button></div>', T('Write a review'));
    var box = document.getElementById('rv-text');
    function count() { var n = box.value.length; document.getElementById('rv-count').textContent = T('{n} of {max} characters', { n: n, max: L.REVIEW_MAX }); }
    box.addEventListener('input', count); count();
  }
  function say(code) {
    var words = { words: 'Choose the stars and write a few words.', 'not-allowed': 'Only adults on the church’s list can write a review.', gone: 'This item is no longer in the library.', 'not-yours': 'You can only write your own review.' }[code];
    return words ? T(words) : '';
  }
  function fail(e) {
    var code = e && e.code;
    if (code === 'hidden') H.toast(T('A librarian has hidden this review. You can change it, or ask a librarian to remove it. It is deleted after 90 days.'), true);
    else if (say(code)) H.toast(say(code), true);
    else if (!(e && (e.message === 'view only' || e.told))) H.toast(T('That didn’t save. Please try again.'), true);
  }
  function offlineNo() { if (S.offline()) { H.toast(T('Reviews need a connection. Try again when you are back online.'), true); return true; } return false; }
  /** Reload whatever is showing the reviews: an item's page, or the librarians' Reviews tab. */
  function refresh(bookId) {
    if (document.getElementById('rv-box')) fill(bookId || document.getElementById('rv-box').dataset.id, true);
    else if (document.getElementById('rv-tab-list')) tabLoad(false);
  }

  /* ---------- the librarians' Reviews tab ---------- */
  /** A dot on the tab when something has been rated since this device last looked. */
  function newDot() {
    if (!ctx.librarian()) return false;
    var at = String(((scores().ratings) || {}).at || ''), seen = S.pref('reviewsSeen') || '';
    return !!at && at > seen;
  }
  function tabPage() {
    scores(); S.pref('reviewsSeen', String(stats.ratings.at || ''));
    return ctx.head() + ctx.tabs('reviews') + '<section class="panel" id="rv-tab"><div class="row"><h2 class="grow" style="margin:0">' + T('Reviews') + '</h2></div>' +
      '<p class="muted small">' + T('The newest reviews, so nothing slips past. Hide one to keep it from the others, or delete it.') + '</p>' +
      '<div class="lib-tabs" role="tablist">' + [['new', 'Newest'], ['hidden', 'Hidden']].map(function (t) {
        return '<button type="button" class="pchip' + (tabMode === t[0] ? ' on' : '') + '" role="tab" aria-selected="' + (tabMode === t[0]) + '" data-act="library:rfilter" data-f="' + t[0] + '">' + T(t[1]) + '</button>'; }).join('') + '</div>' +
      '<p class="hint" id="rv-tab-hint"' + (tabMode === 'hidden' ? '' : ' hidden') + '>' + T('Reviews hidden for more than 90 days are deleted when this list opens.') + '</p>' +
      '<div id="rv-tab-list" class="rv-list" style="margin-top:10px"><p class="muted small">' + T('Loading the reviews…') + '</p></div><div class="btns" id="rv-tab-more" hidden><button class="btn" data-act="library:rmore">' + T('Load more') + '</button></div></section>';
  }
  function tabLoad(more) {
    if (tabBusy) return; tabBusy = true;
    var mode = tabMode, got = mode === 'hidden' ? S.reviewsHidden().then(function (l) { return { reviews: l, more: false }; }) : S.reviewsLatest(!!more);
    got.then(function (r) {
      tabBusy = false; if (mode !== tabMode) return;
      tabList = more ? tabList.concat(r.reviews) : r.reviews; tabMore = r.more;
      var list = document.getElementById('rv-tab-list'); if (!list) return;
      list.innerHTML = tabList.length ? tabList.map(function (x) { return card(x, 'tab'); }).join('') :
        '<div class="empty"><p>' + (mode === 'hidden' ? T('Nothing is hidden.') : T('No reviews yet – be the first')) + '</p></div>';
      document.getElementById('rv-tab-more').hidden = !tabMore;
      document.getElementById('rv-tab-hint').hidden = mode !== 'hidden';
    }, function () { tabBusy = false; });
  }
  function tabAfter() { tabLoad(false); }

  /* ---------- the "Same book" warning ---------- */
  /** The line to show before a librarian combines two items, when reviews of the other one will no longer show (n from Library.merge). */
  function mergeNote(n) {
    return n > 0 ? '<li class="rv-merge">' + esc(TN('{n} review of the other item will no longer show (a librarian cannot move a review to another item).', '{n} reviews of the other item will no longer show (a librarian cannot move a review to another item).', n)) + '</li>' : '';
  }

  /* ---------- what the buttons do ---------- */
  var actions = {
    rwrite: function (el) {
      var book = S.get('books', el.dataset.id); if (!book || !mayWrite(book) || offlineNo()) return;
      S.myReview(book.id).then(function (was) { form(book, was); });
    },
    rstar: function (el) {
      if (!draft) return;
      draft.stars = +el.dataset.n;
      [].forEach.call(document.querySelectorAll('.rv-star'), function (b) { var on = +b.dataset.n <= draft.stars; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(+b.dataset.n === draft.stars)); });
      var sayEl = document.getElementById('rv-pick-say'); if (sayEl) sayEl.textContent = TN('{n} star', '{n} stars', draft.stars);
    },
    rback: function () { var id = draft && draft.bookId; H.closeModal(); if (id) ctx.open(id); },
    rpost: function (el) {
      if (!draft || offlineNo()) return;
      var input = { stars: draft.stars, text: (document.getElementById('rv-text') || {}).value || '' }, id = draft.bookId, changed = !!draft.was;
      if (!L.reviewOk(input)) { H.toast(say('words'), true); return; }
      el.disabled = true;
      S.reviewSave(id, input).then(function () {
        draft = null; H.closeModal(); H.toast(changed ? T('Your review is changed') : T('Thank you – your review is posted')); ctx.open(id, true);
      }, function (e) { el.disabled = false; fail(e); });
    },
    rdelete: function (el) {
      if (!H.confirmBtn(el, T('Delete this review?'))) return;
      var back = el.dataset.back, rid = el.dataset.rid, id = String(rid).split('~')[1];
      if (offlineNo()) return;
      S.reviewDelete(rid).then(function () {
        H.toast(T('Review deleted'));
        if (back) { draft = null; H.closeModal(); ctx.open(id, true); } else refresh(id);
      }, fail);
    },
    rshow: function (el) {
      if (!ctx.librarian() || offlineNo()) return;
      S.reviewHide(el.dataset.rid, false).then(function (r) { H.toast(T('It shows again, and its rating counts again')); refresh(r.bookId); }, fail);
    },
    rhide: function (el) {
      if (!ctx.librarian() || offlineNo()) return;
      var rid = el.dataset.rid, id = el.dataset.book;
      H.modal(H.dialogHead(T('Hide this review'), (S.get('books', id) || {}).title) + '<div class="dlg-body"><p>' + T('It stays, but only the librarians and its writer will see it, and its rating stops counting. Its writer can still change it, but not delete it.') + '</p>' +
        '<label class="field">' + T('A note for the other librarians') + '<textarea id="rv-why" rows="2" maxlength="200" data-own-words></textarea></label></div>' +
        '<div class="dlg-foot"><button class="btn" data-act="library:rhidecancel" data-book="' + esc(id) + '">' + T('Cancel') + '</button><button class="btn primary save" data-act="library:rhidego" data-rid="' + esc(rid) + '" data-book="' + esc(id) + '">' + H.icon(H.ICON.check, 16) + T('Hide') + '</button></div>', T('Hide this review'));
    },
    rhidecancel: function (el) { H.closeModal(); if (document.getElementById('rv-tab-list')) return; ctx.open(el.dataset.book); },
    rhidego: function (el) {
      if (!ctx.librarian() || offlineNo()) return;
      var id = el.dataset.book, why = (document.getElementById('rv-why') || {}).value || '';
      S.reviewHide(el.dataset.rid, true, why).then(function () {
        H.closeModal(); H.toast(T('Hidden. Its rating no longer counts.'));
        if (document.getElementById('rv-tab-list')) refresh(id); else ctx.open(id, true);
      }, fail);
    },
    rfilter: function (el) { if (!ctx.librarian() || tabMode === el.dataset.f) return; tabMode = el.dataset.f; tabList = []; H.render(); },
    rmore: function () { if (ctx.librarian()) tabLoad(true); }
  };

  return {
    ctx: ctx, scores: scores, line: line, sortValue: sortValue, timesOf: timesOf, box: box, fill: fill, newDot: newDot, tabPage: tabPage, tabAfter: tabAfter,
    mergeNote: mergeNote, actions: actions, resetTab: function () { tabMode = 'new'; tabList = []; }, ratingOf: ratingOf
  };
})();
