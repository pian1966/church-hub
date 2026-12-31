/* Church & Trellis – Library: the church's books, DVDs, CDs and more – what it has, how each was acquired, and who has borrowed what.
 * Everyone who signs in can look through the library, see whether something is in, read the library's policy, and sees what
 * they have out themselves. The librarians (Administrators, and the people chosen by an Administrator or the Senior
 * Pastor) add items with a picture of the cover, lend them – to people on the church's list or to visitors, always with a
 * mobile number so an item can be traced – and mark them as returned. Off until an Administrator switches it on
 * (Settings → Apps). Who borrowed what is seen only by the librarians and the borrower; returned loans are removed after a
 * year. Three weeks after something is borrowed (and each week after that) a friendly reminder is due: the borrower sees it
 * on their To do list and here, and a librarian can send it by WhatsApp or SMS (visitors, and people who don't use the app).
 * The policy is typed with simple formatting (js/richtext.js). Rules: js/library.js (tested), firestore.rules (books,
 * loans, covers, libraryPolicy). */
(function () {
  'use strict';
  var H = Hub, esc = H.esc, S = Store, T = I18n.t, TN = I18n.tn, L = Library, RV = ReviewsUI;   // RV: stars, reviews, times borrowed (js/library-reviews-ui.js)
  var BOOKS = 'M4 4h4v16H4zM10 4h4v16h-4zM16.5 5.5l3.5-1 3 14-3.5 1z';
  var ASK = 'M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z';   // a speech bubble: Message the librarians
  var PEN = 'M4 20h4L20 8l-4-4L4 16zM14 6l4 4';
  var POLICY_FILE_MAX = 600 * 1024;   // an attached policy file: at most 600 KB (it is kept in one database document)
  var filters = { kind: '', title: '', author: '', cat: '', subcat: '', borrower: '', since: '', before: '', isbn: '', q: '' }, moreFilters = false, sortKey = 'title', sortDir = 1, catalogueTab = 'all', tidied = false;
  var selectedBooks = {}, selecting = false, librarianReviewShown = false;   // selecting: tick boxes shown, to choose books for covers
  var newCover;            // the cover chosen in the form: undefined = unchanged, '' = taken away, else a picture (data: address)
  var formBook = null, formChoices = [], formSearch = 0;   // the item in the form, the covers found online for it, which search is current
  var policy;              // the library's policy: undefined until fetched, then null (none) or { text, name, type, data }
  var policyAsked = false, coverCache = {}, coverAsked = {}, coverSeen = null;

  function me() { return H.user(); }
  function librarian() { var u = me(); return !!u && (S.previewLibrarian() || L.isLibrarian(S.settings(), u.id, H.can('*')) && (H.can('*') || !S.preview())); }   // "View as" a librarian counts too (read-only)
  function administrator() { return H.can('*') && !S.preview(); }
  /** The Senior Pastor (Rector), who may choose the librarians and write the policy. */
  function senior() { var u = me(); return !!u && !S.preview() && H.isSenior(S.get('people', u.id) || u); }
  function chooses() { return H.can('settings.manage') || senior(); }
  function writesPolicy() { return librarian() || senior(); }
  function val(id) { var e = document.getElementById(id); return e ? e.value.trim() : ''; }
  function loans() { return S.list('loans'); }
  function loanDays() { return L.loanDays(S.settings()); }
  /* The church's loan period: chosen by Administrators only, because the church's settings can't be changed by other librarians. */
  var PERIODS = [7, 14, 21, 28, 42, 56], periodPick = 0;
  function periodText(days) { return days % 7 ? TN('{n} day', '{n} days', days) : TN('{n} week', '{n} weeks', days / 7); }
  function periodDialog() {
    var list = PERIODS.indexOf(periodPick) < 0 ? PERIODS.concat(periodPick).sort(function (a, b) { return a - b; }) : PERIODS;
    H.modal(H.dialogHead(T('Loan period'), T('How long a loan lasts. It applies to new loans only: items already out keep their dates.')) +
      '<div class="dlg-body"><div class="lib-periods" role="group" aria-label="' + esc(T('Loan period')) + '">' + list.map(function (d) {
        return '<button type="button" class="ro-chip' + (d === periodPick ? ' on' : '') + '" data-act="library:periodpick" data-n="' + d + '" aria-pressed="' + (d === periodPick) + '">' + esc(periodText(d)) + '</button>';
      }).join('') + '</div></div><div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Cancel') + '</button><button class="btn main" data-act="library:periodsave">' + T('Save') + '</button></div>', T('Loan period'));
  }
  function borrowerNames(activeLoans) {
    var names = Object.create(null);
    activeLoans.forEach(function (l) {
      var name = String(l.name || '').trim(), key = name.toLowerCase();
      if (name && !names[key]) names[key] = name;
    });
    return Object.keys(names).map(function (key) { return names[key]; })
      .sort(function (a, b) { return a.localeCompare(b, undefined, { sensitivity: 'base' }); });
  }
  function itemLoans(b, records) {
    return records.filter(function (l) {
      if (l.bookId !== b.id || L.isPending(l)) return false;
      if (b.why === 'Lost') return !!l.lost;
      return b.removed ? true : L.isOut(l);
    });
  }
  function itemSortValue(b, records, key) {
    if (key === 'kind') return b.kind || 'Book';
    if (key === 'borrower' || key === 'borrowed') {
      var related = itemLoans(b, records);
      if (key === 'borrower') return related.map(function (l) { return String(l.name || ''); }).sort(function (a, c) {
        return a.localeCompare(c, undefined, { sensitivity: 'base' });
      })[0] || '';
      return related.map(function (l) { return String(l.out || ''); }).sort().pop() || '';
    }
    return b[key] || '';
  }
  function sortFieldsValid(k) { return ['kind', 'title', 'author', 'cat', 'subcat', 'borrows', 'rated', 'borrower', 'borrowed'].indexOf(k) >= 0 && (k !== 'borrower' && k !== 'borrowed' || librarian()); }
  function free(b) { return librarian() ? L.free(b, loans()) : L.free(b); }
  function everyone() { return S.find('people', function (p) { return p.active !== false && p.firstName !== 'Deleted' && !p.mergedInto && !p.binnedAt && p.category !== 'Deceased'; }).sort(function (a, b) { return H.name(a).localeCompare(H.name(b)); }); }
  function due(l) { return '<span class="' + (L.overdue(l, H.today()) ? 'tag bad' : 'muted') + '">' + esc(T('Due {date}', { date: H.fmt(l.due, true) })) + (L.overdue(l, H.today()) ? ' · ' + T('Overdue') : '') + '</span>'; }
  /** The formatting buttons' names (js/richtext.js). */
  function fmtWords() { return { bar: T('Formatting'), b: T('Bold'), i: T('Italic'), u: T('Underline'), h: T('Heading'), ul: T('Bulleted list'), ol: T('Numbered list') }; }
  function held(l) { var n = L.daysOut(l, H.today()); return TN('had for {n} day', 'had for {n} days', n); }
  /** Permanently delete (inside a row's ⋯ menu: it's rare and can't be undone, so it isn't a big red button on every row). */
  function purgeButton(kind, id) {
    return '<button class="menu-danger" data-act="library:purge" data-kind="' + kind + '" data-id="' + esc(id) + '">' + T('Purge') + '</button>';
  }
  /** A row's own small "⋯" menu for its occasional actions. */
  function rowMenu(name, items) { return items.length ? H.menu('⋯', items, 'row-menu', T('More') + ': ' + name) : ''; }
  function purgeDialog(kind, record) {
    var book = kind === 'book', warning = book ?
      T('Permanently delete this book and its loan records? This cannot be undone.') :
      T('Permanently delete this library record? This cannot be undone.');
    H.modal(H.dialogHead(T('Purge library record'), record.title) + '<div class="dlg-body"><p class="hint">' + esc(warning) + '</p></div>' +
      '<div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Cancel') + '</button>' +
      '<button class="btn danger" data-act="library:purgeconfirm" data-kind="' + kind + '" data-id="' + esc(record.id) + '">' + T('Purge') + '</button></div>', T('Purge library record'));
  }
  /** The friendly reminder, in words: which item, and how long they have had it. */
  function reminderText(l) {
    return T('Hello {name}, a friendly reminder from the church library: you have had “{title}” for {n} days. Please bring it back when you have finished with it, or let us know if you need it for longer. Thank you!',
      { name: String(l.name || '').split(' ')[0], title: l.title, n: L.daysOut(l, H.today()) });
  }
  function returnDialog(l) {
    H.modal(H.dialogHead(T('Returned'), l.title) + '<div class="dlg-body">' +
      '<label class="field">' + T('Note') + '<textarea id="lib-backnote" rows="3" maxlength="300"></textarea></label>' +
      '<label class="check"><input type="checkbox" id="lib-backdamaged"> ' + T('It came back damaged') + '</label>' +
      '</div><div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Cancel') + '</button>' +
      '<button class="btn main" data-act="library:backsave" data-id="' + esc(l.id) + '">' + T('Returned') + '</button></div>', T('Returned'));
  }
  function cover(b, big) {
    return '<span class="lib-cover' + (big ? ' big' : '') + '"' + (b.cover ? ' data-cover="' + esc(b.id) + '" data-v="' + esc(b.cover) + '"' : '') + ' aria-hidden="true">' + (b.cover ? '' : H.icon(BOOKS, big ? 28 : 18)) + '</span>';
  }
  /** A title that opens the item's details when tapped; plain words if the item is no longer in the catalogue. */
  function titleLink(title, id) {
    if (!id || !S.get('books', id)) return '<b data-own-words>' + esc(title) + '</b>';
    return '<b><button type="button" class="lib-title" data-act="library:bookinfo" data-id="' + esc(id) + '" data-own-words>' + esc(title) + '</button></b>';
  }
  /** The loans of an item that are out now (not requests waiting for approval), due first. */
  function activeLoans(b, records) { return L.onLoan(records).filter(function (l) { return l.bookId === b.id && !L.isPending(l); }); }
  /** One loan, shown under its item for the librarians: who has it, since when, when it is due, and what to do. */
  function loanLine(l) {
    var remind = L.remindDue(l, H.today());
    return '<span class="lib-loan" data-loan="' + esc(l.id) + '"><span class="grow"><small>' + who(l) + ' · ' + esc(T('Lent {date}', { date: H.fmt(l.out, true) })) + ' · ' + esc(held(l)) + ' · ' + due(l) +
      (remind ? ' <span class="tag warn">' + T('Reminder due') + '</span>' : '') + (l.reminded ? ' · ' + esc(T('Reminded {date}', { date: H.fmt(l.reminded, true) })) : '') + '</small></span>' +
      '<span class="rec-acts">' + (L.daysOut(l, H.today()) >= L.REMIND_DAYS ? '<button class="btn small" data-act="library:remind" data-id="' + esc(l.id) + '">' + T('Send a reminder') + '</button>' : '') +
      '<button class="btn small soft" data-act="library:back" data-id="' + esc(l.id) + '">' + H.icon(H.ICON.check, 16) + T('Returned') + '</button>' +
      rowMenu(l.title, ['<button data-act="library:lost" data-id="' + esc(l.id) + '" title="' + esc(T('It won’t come back')) + '">' + T('Lost') + '</button>', purgeButton('loan', l.id)]) + '</span></span>';
  }
  /** What the search, the filters and the status tabs ask about an item, worked out from the records (not from the page, which shows only some). */
  function facts(b, edit, allLoans, dup) {
    var here = L.inLibrary(b), lent = edit ? allLoans : null, related = edit ? itemLoans(b, allLoans) : [];
    var f = { b: b, here: here, status: L.status(b, lent), lent: here && L.outCount(b, lent) > 0, dup: !!(dup && dup[b.id]),
      late: edit && here && activeLoans(b, allLoans).some(function (l) { return L.overdue(l, H.today()); }),
      kind: b.kind || 'Book', title: String(b.title || ''), author: String(b.author || ''), isbn: String(b.isbn || ''), cat: String(b.cat || ''), subcat: String(b.subcat || ''),
      loans: related.map(function (l) { return { name: String(l.name || '').trim(), day: String(l.out || '') }; }) };
    f.hay = (f.title + ' ' + f.author + ' ' + f.isbn + ' ' + f.isbn.replace(/[\s-]/g, '')).toLowerCase();
    return f;
  }
  /** One item, in the one list: its status, its loans (librarians), and what can be done with it. */
  function bookRow(b, edit, allLoans, dup) {
    var gone = !L.inLibrary(b), status = L.status(b, edit ? allLoans : null), n = gone ? 0 : free(b), outCount = L.outCount(b, edit ? allLoans : null), copies = Math.max(1, +b.copies || 1),
      bits = [b.author ? T('Author') + ': ' + b.author : '', b.cat ? T('Category') + ': ' + b.cat : '', b.subcat ? T('Subcategory') + ': ' + b.subcat : '', b.shelf ? T('Shelf {shelf}', { shelf: b.shelf }) : ''].filter(Boolean);
    var out = edit && !gone ? activeLoans(b, allLoans) : [], related = edit ? itemLoans(b, allLoans) : [];
    var late = out.some(function (l) { return L.overdue(l, H.today()); });
    var tag = gone ? '<span class="tag grey">' + esc(T('Removed') + ' · ' + T(b.why || 'Other')) + '</span>' :
      status === 'damaged' ? '<span class="tag bad">' + T('Damaged') + '</span>' :
      status === 'repairing' ? '<span class="tag warn">' + T('Being repaired') + '</span>' :
      '<span class="tag ' + (n ? 'ok' : 'grey') + '">' + (n ? T('Available') : T('On loan')) + (copies > 1 ? ' · ' + esc(T('{n} of {total}', { n: n, total: copies })) : '') + '</span>';
    var acts = '';
    if (!edit) acts = '<button class="btn small" data-act="library:request" data-id="' + esc(b.id) + '"' + (n || S.isLive() ? '' : ' disabled') + '>' + T('Request to borrow') + '</button>';
    else if (gone) acts = '<button class="btn small" data-act="library:putback" data-id="' + esc(b.id) + '">' + T('Put it back') + '</button>' + rowMenu(b.title, [purgeButton('book', b.id)]);
    else {
      var editBtn = '<button class="icon-btn ghost" data-act="library:edit" data-id="' + esc(b.id) + '" aria-label="' + esc(T('Edit {name}', { name: b.title })) + '" title="' + esc(T('Edit')) + '">' + H.icon(PEN, 16) + '</button>',
        takeOut = '<button data-act="library:remove" data-id="' + esc(b.id) + '">' + H.icon(H.ICON.trash, 16) + T('Take out of the library') + '</button>', busy = outCount ? ' disabled' : '',
        findCover = '<button data-act="library:coverfind" data-id="' + esc(b.id) + '">' + T('Find a cover online') + '</button>';
      // The everyday job first (Lend, or what a damaged or repaired item needs next); the rarer ones in the row's ⋯ menu
      if (status === 'damaged') acts = '<button class="btn small" data-act="library:repair" data-id="' + esc(b.id) + '">' + T('Send for repair') + '</button>' +
        '<button class="btn small" data-act="library:damage" data-id="' + esc(b.id) + '">' + T('Back on the shelf') + '</button>' + editBtn + rowMenu(b.title, [findCover, takeOut]);
      else if (status === 'repairing') acts = '<button class="btn small" data-act="library:repair" data-id="' + esc(b.id) + '">' + T('Back from repair') + '</button>' + editBtn + rowMenu(b.title, [findCover, takeOut]);
      else acts = '<button class="btn small" data-act="library:lend" data-id="' + esc(b.id) + '"' + (n ? '' : ' disabled') + '>' + T('Lend') + '</button>' + editBtn +
        rowMenu(b.title, [findCover, '<button data-act="library:damage" data-id="' + esc(b.id) + '"' + busy + '>' + T('Mark as damaged') + '</button>',
          '<button data-act="library:repair" data-id="' + esc(b.id) + '"' + busy + '>' + T('Being repaired') + '</button>',
          '<button data-act="library:withdraw" data-id="' + esc(b.id) + '"' + busy + '>' + T('Withdraw from circulation') + '</button>', takeOut]);
    }
    return '<div class="item rec-item lib-book" data-id="' + esc(b.id) + '" data-status="' + status + '" data-in="' + !gone + '" data-free="' + (n > 0) + '" data-lent="' + (!gone && outCount > 0) + '" data-late="' + late + '"' + (dup ? ' data-dup="true"' : '') + ' data-title="' + esc(b.title) + '" data-author="' + esc(b.author) + '"' +
      (related.length ? ' data-borrower="' + esc(related.map(function (l) { return String(l.name || '').trim(); }).join('|')) + '" data-borrowed="' + esc(related.map(function (l) { return String(l.out || ''); }).join(' ')) + '"' : '') + '>' +
      (edit && selecting && !gone && (b.kind || 'Book') === 'Book' ? '<label class="check lib-select"><input type="checkbox" data-lib-select="' + esc(b.id) + '"' + (selectedBooks[b.id] ? ' checked' : '') + ' aria-label="' + esc(T('Select {name}', { name: b.title })) + '"></label>' : '') + cover(b) +
      '<span class="grow">' + titleLink(b.title, b.id) + ' ' + ((b.kind || 'Book') !== 'Book' ? '<span class="tag">' + esc(T(b.kind)) + '</span> ' : '') + tag +
      (bits.length ? '<small data-own-words>' + bits.map(esc).join(' · ') + '</small>' : '') + (gone ? '' : RV.line(b.id)) +
      (gone ? '<small class="muted">' + esc(H.fmt(b.removed, true)) + (b.whyNote ? ' · <span data-own-words>' + esc(b.whyNote) + '</span>' : '') + '</small>' : '') +
      (edit && !gone && (b.how || b.from || b.acquired) ? '<small class="muted">' + esc([b.acquired ? T('Added {date}', { date: H.fmt(b.acquired, true) }) : '', b.how ? T(b.how) : '', b.from].filter(Boolean).join(' · ')) + '</small>' : '') +
      (b.note ? '<small data-own-words>' + esc(b.note) + '</small>' : '') + '</span><span class="rec-acts">' +
      acts + '</span>' +
      (out.length ? '<span class="lib-loans">' + out.map(loanLine).join('') + '</span>' : '') + '</div>';
  }
  function who(l) {   // the borrower, with the mobile number for the librarians to trace the item
    return esc(l.name) + (l.visitor ? ' <span class="tag grey">' + T('Visitor') + '</span>' : '') + (l.mobile ? ' · <a href="tel:' + esc(l.mobile.replace(/[^\d+]/g, '')) + '">' + esc(l.mobile) + '</a>' : '');
  }
  /** Keep the policy available from the header without placing its contents above the catalogue. */
  function policyPanel() {
    var p = policy, edit = writesPolicy();
    if (!p) return edit ? '<button class="btn small" data-act="library:policy">' + T('Add the policy') + '</button>' : '';
    return (p.text ? '<button class="btn small" data-act="library:policyread">' + T('Library policy') + '</button>' : '') +
      (p.name && p.data && viewable(p.type) ? '<button class="btn small" data-act="library:policyopen">' + esc(T('Open {name}', { name: p.name })) + '</button>' : '') +
      (p.name && p.data ? '<button class="btn small" data-act="library:policyfile">' + H.icon(H.ICON.download || H.ICON.check, 16) + esc(T('Download {name}', { name: p.name })) + '</button>' : '') +
      (edit ? '<button class="btn small" data-act="library:policy">' + H.icon(PEN, 16) + T('Edit library policy') + '</button>' : '');
  }
  function libraryOn() { return H.isOn('library'); }
  /** What this person has borrowed (waiting for approval too). */
  function myLoans() { var u = me(); return u && libraryOn() ? L.mine(loans(), u.id) : []; }
  /** The tabs under the title: Items I have borrowed (when they have some), Library, Archives (when switched on). */
  function sectionTabs(active) {
    var buttons = [], n = myLoans().length;
    if (n) buttons.push(['borrowed', 'Items I have borrowed', '', n]);
    if (libraryOn()) buttons.push(['library', 'Library', '']);
    if (libraryOn() && librarian()) buttons.push(['reviews', 'Reviews', active !== 'reviews' && RV.newDot() ? '<span class="rv-dot" role="img" aria-label="' + esc(T('New reviews')) + '"></span>' : '']);
    // Archives: not offered to someone who may open nothing there (Administrators and the Council always may; others only the shared documents)
    if (H.isOn('archive') && (active === 'archives' || ArchiveUI.mayOpenAny())) buttons.push(['archives', 'Archives', '']);
    if (buttons.length < 2) return '';
    // The app's usual tab bar (as on Messages, Rosters, Me…), under the page's title
    return '<nav class="seg lib-section" aria-label="' + esc(T('Library')) + '">' + buttons.map(function (b) {
      return '<button type="button" class="' + (active === b[0] ? 'on' : '') + '" data-act="library:section" data-section="' + b[0] +
        '"' + (active === b[0] ? ' aria-current="page"' : '') + '>' + esc(T(b[1])) + (b[3] ? ' (' + b[3] + ')' : '') + (b[2] ? ' <span aria-hidden="true">' + b[2] + '</span>' : '') + '</button>';
    }).join('') + '</nav>';
  }
  /** How to format the policy: what to type, and how it shows (drawn by the same code that shows the policy). */
  function legend() {
    var rows = [['# ' + T('Heading'), '# ' + T('Heading')], ['## ' + T('Smaller heading'), '## ' + T('Smaller heading')], [T('Library policy').toUpperCase(), null],
      ['- ' + T('Bulleted list') + '\n- ' + T('Bulleted list'), null], ['1. ' + T('Numbered list') + '\n2. ' + T('Numbered list'), null],
      ['**' + T('Bold') + '**', null], ['*' + T('Italic') + '*', null]];
    return '<details class="sub lib-legend"><summary>' + T('How to format it') + '</summary><table class="lib-legend-t"><thead><tr><th>' + T('You type') + '</th><th>' + T('Shows as') + '</th></tr></thead><tbody>' +
      rows.map(function (r) { return '<tr><td><code>' + esc(r[0]).replace(/\n/g, '<br>') + '</code></td><td class="lib-doc">' + L.policyHtml(r[1] || r[0]) + '</td></tr>'; }).join('') +
      '</tbody></table></details>';
  }
  /** Borrowing over time: the last 12 months, each bar split into still out, lost and returned. Tap a month to list
   *  what is still out or lost from it. The two colours are fixed (told apart by colour-blind readers too). */
  var OUT_COLOUR = '#E8590C', LOST_COLOUR = '#7C5CD6', timeMonths = [];
  function monthName(key) { return I18n.mon()[+key.slice(5) - 1] + ' ' + key.slice(0, 4); }
  function lentIn(x) { return x.returned + x.out.length + x.lost.length; }
  function timelineDialog() {
    var months = timeMonths = L.byMonth(loans(), H.today());
    var max = Math.max.apply(null, months.map(lentIn).concat(1));
    function sum(f) { return months.reduce(function (a, x) { return a + f(x); }, 0); }
    var busiest = months.filter(function (x) { return lentIn(x) === max; })[0];
    function slice(n, colour) { return n ? '<span style="display:block;height:' + Math.max(3, n / max * 160) + 'px;background:' + colour + '"></span>' : ''; }
    var cols = months.map(function (x, i) {
      var words = T('{month}: {n} lent, {out} still out, {lost} lost', { month: monthName(x.month), n: lentIn(x), out: x.out.length, lost: x.lost.length });
      var name = I18n.monLines(+x.month.slice(5) - 1).map(esc), year = i === 0 || x.month.slice(5) === '01' ? x.month.slice(0, 4) : '';
      return '<button type="button" class="lib-month" data-act="library:month" data-k="' + x.month + '" aria-pressed="false" aria-label="' + esc(words) + '" title="' + esc(words) + '">' +
        '<span class="lib-bar"><small>' + lentIn(x) + '</small><span class="lib-stack">' + slice(x.returned, 'var(--line-strong)') + slice(x.lost.length, LOST_COLOUR) + slice(x.out.length, OUT_COLOUR) + '</span></span>' +
        '<small class="muted lib-mname">' + name.concat(year || (name[1] ? [] : '&nbsp;')).join('<br>') + '</small>' +
        '<small style="color:var(--ink)">' + (x.out.length || '–') + '</small><small style="color:var(--ink)">' + (x.lost.length || '–') + '</small></button>';
    }).join('');
    function key(colour, label) { return '<span><i style="background:' + colour + '"></i>' + T(label) + '</span>'; }
    H.modal(H.dialogHead(T('Borrowing over time'), T('Last 12 months')) + '<div class="dlg-body">' +
      '<p style="margin-top:0"><b>' + esc(TN('{n} loan', '{n} loans', sum(lentIn))) + '</b> · ' + esc(T('{n} still out', { n: sum(function (x) { return x.out.length; }) })) + ' · ' +
        esc(T('{n} lost', { n: sum(function (x) { return x.lost.length; }) })) + (sum(lentIn) ? ' · ' + esc(T('Busiest month: {month}', { month: monthName(busiest.month) })) : '') + '</p>' +
      '<div class="small lib-key">' + key(OUT_COLOUR, 'Still out') + key(LOST_COLOUR, 'Lost') + key('var(--line-strong)', 'Returned') + '</div>' +
      '<div class="lib-months">' + cols + '</div>' +
      '<p class="hint">' + T('The two rows of numbers under the months are the items still out and lost. Tap a month to list them.') + '</p>' +
      '<div id="lib-month-list" aria-live="polite"></div>' +
      '<p class="hint">' + T('Counts every item lent, by the date it was borrowed. Returned loans are removed after a year.') + '</p></div>', T('Borrowing over time'));
  }
  function monthList(key) {
    var x = timeMonths.filter(function (m) { return m.month === key; })[0], box = document.getElementById('lib-month-list');
    if (!x || !box) return;
    [].forEach.call(document.querySelectorAll('.lib-month'), function (b) { b.setAttribute('aria-pressed', String(b.dataset.k === key)); });
    function rows(list, colour, label) {
      return list.slice().sort(function (a, b) { return String(a.out).localeCompare(String(b.out)); }).map(function (l) {
        return '<div class="item lib-month-item" style="border-left:4px solid ' + colour + ';padding-left:10px"><span class="grow"><span data-own-words>' + esc(l.title) + '</span> <span class="tag">' + T(label) + '</span><small>' + who(l) + ' · ' + esc(H.fmt(l.out, true)) + '</small></span></div>';
      }).join('');
    }
    box.innerHTML = '<h3 style="margin-bottom:6px">' + esc(monthName(key)) + '</h3>' +
      (x.out.length || x.lost.length ? '<div class="list">' + rows(x.out, OUT_COLOUR, 'Still out') + rows(x.lost, LOST_COLOUR, 'Lost') + '</div>' : '<p class="muted">' + T('Nothing from this month is still out or lost.') + '</p>');
    box.scrollIntoView({ block: 'nearest' });
  }

  /* ---------- Message the librarians (js/messages.js kind 'library'): anyone signed in, from here or Messages → Write ----------
   * The librarians are read straight from the settings already loaded (librarianIds) – no reads, no books, nothing listening.
   * The sender is never shown who they are; a librarian's reply comes back to the sender alone, in Messages. Someone under 18:
   * the librarians and one more group (Msg.libraryTo), named on the dialog; with none, a plain message instead of the form. */
  function libAudience() {
    var u = me(), ids = S.myIds ? S.myIds() : [];
    return { who: { id: u ? u.id : '', ids: ids }, d: Msg.libraryData(S.settings(), ids), from: u ? (S.get('people', u.id) || u) : null };
  }
  function mayMessageLibrarians() { var x = libAudience(); return !!me() && !!window.Msg && H.isOn('messages') && Msg.maySend(x.who, 'library', '', x.d); }
  function askLibrariansDialog() {
    var x = libAudience(), lt = Msg.libraryTo(x.from, x.d);
    if (lt.extra === 'none') {   // under 18 and nobody to send it with: nothing is sent
      H.modal(H.dialogHead(T('Message the librarians')) + '<div class="dlg-body"><p id="lib-msg-grownup">' + T('Please speak to a parent or a leader at church about this.') + '</p></div>' +
        '<div class="dlg-foot"><button class="btn main" data-act="hub:close">' + T('Close') + '</button></div>', T('Message the librarians'));
      return;
    }
    H.modal(H.dialogHead(T('Message the librarians')) + '<div class="dlg-body"><p class="hint" style="margin-top:0">' + T('Sent to {who}; any of them can read it and reply to you.', { who: Msg.libraryWho(lt.extra, lt.n, T) }) + '</p>' +
      '<label class="field">' + T('Subject') + '<input id="lib-msg-title" maxlength="' + Msg.MAX_TITLE + '"></label>' +
      '<label class="field req">' + T('Message') + '<textarea id="lib-msg-body" rows="5" maxlength="' + Msg.MAX_BODY + '"></textarea></label><p id="lib-msg-err" class="note bad" hidden></p></div>' +
      '<div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Cancel') + '</button><button class="btn main" data-act="library:asklibssend">' + T('Send') + '</button></div>', T('Message the librarians'));
    var b = document.getElementById('lib-msg-body'); if (b) b.focus();
  }
  function askLibrariansSend() {
    var x = libAudience(), e = document.getElementById('lib-msg-err'), t = document.getElementById('lib-msg-title'), b = document.getElementById('lib-msg-body');
    if (!b || !mayMessageLibrarians()) { H.closeModal(); return; }
    var m = Msg.make({ kind: 'library', groupId: '', name: 'Librarians' }, t ? t.value : '', b.value, x.from, x.d);
    if (m.error) { e.textContent = m.error === 'empty' ? T('Write the message first.') : m.error === 'long' ? T('The message is too long – please shorten it.') : m.error === 'grownup' ? T('Please speak to a parent or a leader at church about this.') : T('There is no one in that group yet.'); e.hidden = false; return; }
    S.put('messages', m, 'Sent a message to ' + Msg.libraryWho(m.audience, 2) + ' (' + m.to.length + (m.to.length === 1 ? ' person)' : ' people)'));
    H.closeModal(); H.toast(T('Sent to {who}. Their reply will come to your Messages.', { who: Msg.libraryWho(m.audience, Msg.libraryTo(x.from, x.d).n, T) }));
  }

  /** The page's title and buttons, the same on every tab. */
  function pageHead() {
    var edit = librarian();
    // One main button and one menu: Librarian tools holds the librarians' own jobs, then who the librarians are and the policy.
    // Someone who only chooses the librarians or writes the policy (the Senior Pastor) has those under More
    var policyActions = policyPanel(), tools = edit ? [
      '<button data-act="library:import">' + H.icon(H.ICON.import, 16) + T('Import a list') + '</button>', '<button data-act="library:report">' + H.icon('M6 3h9l4 4v14H6zM9 12h7M9 16h7M9 8h3', 16) + T('Reports') + '</button>', '<button data-act="library:timeline">' + H.icon('M4 4v16h16M8 16v-4M12 16V8M16 16v-6', 16) + T('Borrowing over time') + '</button>',
      '<button data-act="library:duplicates">' + H.icon('M9 9h11v11H9zM5 15H4V4h11v1', 16) + T('Find duplicates') + '</button>', '<button data-act="library:authors">' + H.icon('M11 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM3 21c1-4 4-6 8-6M14 18l2 2 5-5', 16) + T('Check author names') + '</button>',
      '<button data-act="library:coversmissing">' + H.icon('M4 5h16v14H4zM4 16l5-5 5 5M13 14l3-3 4 4M15 8.5h.01', 16) + T('Find missing covers') + '</button>', '<button data-act="library:coversall">' + H.icon('M7 7h14v12H7zM3 16V3h14M7 17l4-4 4 4 2-2 4 3', 16) + T('Find covers for all books') + '</button>',
      '<button data-act="library:coversselectmissing">' + H.icon('M4 4h16v16H4zM8 12l3 3 5-6', 16) + T('Select books missing covers') + '</button>']
      .concat(S.isAdmin() ? ['<button data-act="library:period">' + H.icon('M4 6h16v14H4zM4 10h16M8 3v4M16 3v4', 16) + T('Loan period') + '</button>'] : [])
      .concat(S.libraryPagesState().on ? ['<button data-act="library:cataloguecheck">' + H.icon('M4 5h16M4 10h16M4 15h9M15 17l2 2 4-4', 16) + T('Check the catalogue') + '</button>'] : [])
      .concat(S.aiReady() ? ['<button data-act="library:summaries">' + H.icon(H.ICON.sparkle, 16) + T('Write missing summaries') + '</button>'] : []) : [],
      pagesNow = S.libraryPagesState(),
      ask = mayMessageLibrarians() ? '<button data-act="library:asklibs">' + H.icon(ASK, 16) + T('Message the librarians') + '</button>' : '',
      more = (chooses() ? ['<button data-act="library:libs">' + T('Librarians') + '</button>'] : []).concat(policyActions ? [policyActions] : [])
        .concat(ask && edit ? [ask] : [])   // a librarian writing to the others: in the menu (members get it as a button of its own)
        // Administrators only: back to loading every item one by one (and forward again). Rarely needed, so it waits in the menu
        .concat(S.isAdmin() && pagesNow.on ? ['<button data-act="library:pagesoff">' + T('Use the old way of loading') + '</button>'] : [])
        .concat(S.isAdmin() && !pagesNow.on && pagesNow.off ? ['<button data-act="library:pageson">' + T('Use the catalogue pages again') + '</button>'] : []);
    // One main button and ☰. Someone without the librarians' jobs: one plain button, and ☰ only when there is more than one thing
    var rest = chooses() ? more : policyActions ? [policyActions] : [];
    var plainOnes = (ask + rest.join('')).replace(/class="btn small"/g, 'class="btn"');
    if (!ask && plainOnes) plainOnes = plainOnes.split('<button ').length > 2 ? H.menu(T('More'), rest, 'keep') : plainOnes;
    else if (ask) plainOnes = ask.replace('<button ', '<button class="btn" ') + (rest.length ? H.menu(T('More'), rest, 'keep') : '');
    return '<div class="page-head"><div><h1>' + T('Library') + '</h1><p class="lead">' + (edit ? T('The church’s library: add books, DVDs and more, lend them and mark them as returned. Only librarians and the borrower see who has what.') : T('The church’s library. To borrow something, ask a librarian.')) + '</p></div>' +
      (edit ? '<div class="btns"><button class="btn main" data-act="library:add">' + H.icon(H.ICON.plus, 16) + T('Add to the library') + '</button>' + H.menu(T('Librarian tools'), tools.concat(more), 'keep lib-tools') + '</div>' :
        plainOnes ? '<div class="btns">' + plainOnes + '</div>' : '') + '</div>';
  }
  /** Items I have borrowed: a tab of its own, before Library and Archives. */
  function borrowedPage() {
    var mine = myLoans();
    return pageHead() +
      sectionTabs('borrowed') + '<section class="panel" id="lib-mine"><div class="list">' + mine.map(function (l) {
      var n = L.daysOut(l, H.today()), bk = S.list('books').filter(function (x) { return x.id === l.bookId; })[0] || { id: l.bookId };
      return '<div class="item lib-mine-item">' + cover(bk) + '<span class="grow">' + titleLink(l.title, l.bookId) + (L.isPending(l) ? ' <span class="tag warn">' + T('Waiting for approval') + '</span>' : '') + '<small>' + due(l) + ' · <span class="muted">' + esc(held(l)) + '</span></small>' +
        (n >= L.REMIND_DAYS ? '<small class="note" style="margin-top:6px">' + esc(T('Friendly reminder: you have had this for {n} days. Please bring it back when you have finished with it.', { n: n })) + '</small>' : '') + '</span></div>'; }).join('') + '</div></section>';
  }
  function page(parts) {
    var archiveOn = H.isOn('archive'), archivePage = archiveOn && ((parts || [])[0] === 'archives' || !libraryOn());
    if (archivePage) return ArchiveUI.page(sectionTabs('archives'));
    // Someone who has borrowed something lands on Items I have borrowed; the catalogue is the Library tab (library/all)
    var first = (parts || [])[0] || '';
    // The books are fetched only when the Library opens (not with every sign-in): ask now, and show the page once they arrive.
    // Loading state and styling: Sonnet (docs/architecture/handover/reads-quota-sonnet.md)
    if (S.need) S.need('books');
    if (first === 'reviews' && librarian() && libraryOn()) return RV.tabPage();
    if ((first === 'borrowed' || !first) && myLoans().length) return borrowedPage();
    if (S.needed && !S.needed('books')) return pageHead() + sectionTabs('library') + '<div class="quiet-load" role="status" data-lib-loading><svg class="busy-cross" viewBox="0 0 48 48" aria-hidden="true"><rect x="22.6" y="3" width="2.8" height="42" rx="1.4"/><rect x="11" y="15.6" width="26" height="2.8" rx="1.4"/></svg><p>' + T('Fetching the books…') + '</p></div>';
    var u = me(), edit = librarian(), all = L.find(S.list('books'), ''), allLoans = edit ? loans() : [], books = all.filter(L.inLibrary), gone = edit ? all.filter(function (b) { return !L.inLibrary(b); }) : [], mine = u ? L.mine(loans(), u.id) : [], pending = edit ? allLoans.filter(L.isPending) : mine.filter(L.isPending), out = edit ? L.onLoan(allLoans).filter(function (l) { return !L.isPending(l); }) : [], items = books.concat(gone);
    var borrowers = edit ? borrowerNames(out) : [];
    if (!edit) {
      filters.borrower = filters.since = filters.before = '';
      if (sortKey === 'borrower' || sortKey === 'borrowed') sortKey = 'title';
    }
    function compare(a, b, value) {
      return String(value(a) || '').localeCompare(String(value(b) || ''), undefined, { sensitivity: 'base' }) * sortDir;
    }
    RV.scores();   // the stars and times borrowed, read once for this drawing
    if (sortKey === 'borrows' || sortKey === 'rated') items.sort(function (a, b) {   // Most borrowed, Highest rated: the highest first (▼), then by title
      return (RV.sortValue(b.id, sortKey) - RV.sortValue(a.id, sortKey)) * sortDir || String(a.title || '').localeCompare(String(b.title || ''), undefined, { sensitivity: 'base' });
    });
    else items.sort(function (a, b) { return compare(a, b, function (x) { return itemSortValue(x, allLoans, sortKey); }); });
    var back = edit ? loans().filter(function (l) { return !!l.back; }).sort(function (a, b) { return String(b.back).localeCompare(String(a.back)); }).slice(0, 15) : [];
    var html = pageHead();
    html += sectionTabs('library');
    if (!all.length) return html + '<div class="empty lib-empty"><p>' + T('Nothing in the library yet.') + '</p>' +
      (edit ? '<div class="btns" style="justify-content:center"><button class="btn soft" data-act="library:add">' + H.icon(H.ICON.plus, 16) + T('Add to the library') + '</button><button class="btn quiet" data-act="library:import">' + T('Import a list') + '</button></div>' : '') + '</div>';
    // How many items in each status. "All" is everything still in the library; items taken out are under their own tabs.
    var tabCounts = { all: books.length, onLoan: 0, overdue: 0, available: 0, damaged: 0, repairing: 0, withdrawn: 0, lost: 0, removed: 0 };
    items.forEach(function (b) {
      var st = L.status(b, edit ? allLoans : null); if (st !== 'onLoan') tabCounts[st]++;
      if (L.inLibrary(b) && L.outCount(b, edit ? allLoans : null) > 0) tabCounts.onLoan++;
      if (edit && L.inLibrary(b) && activeLoans(b, allLoans).some(function (l) { return L.overdue(l, H.today()); })) tabCounts.overdue++;
    });
    var dup = Object.create(null);
    if (edit) openPairs().forEach(function (p) { dup[p.first.id] = dup[p.second.id] = true; });
    tabCounts.duplicates = Object.keys(dup).length;
    // Requests to borrow, waiting for a librarian: first, and only when there are some
    if (edit && pending.length) html += '<section class="panel" id="lib-pending"><div class="row"><h2 class="grow" style="margin:0">' + T('Waiting for approval') + '</h2><span class="muted small">' + TN('{n} item', '{n} items', pending.length) + '</span></div>' +
      '<div class="list" style="margin-top:8px">' + pending.map(function (l) {
        return '<div class="item rec-item"><span class="grow">' + titleLink(l.title, l.bookId) + '<small>' + who(l) + ' · ' + esc(T('Requested {date}', { date: H.fmt(l.out, true) })) + '</small></span>' +
          '<span class="rec-acts"><button class="btn small ok" data-act="library:verify" data-id="' + esc(l.id) + '">' + T('Approve') + '</button><button class="btn small" data-act="library:reject" data-id="' + esc(l.id) + '">' + T('Reject') + '</button></span></div>';
      }).join('') + '</div></section>';
    // Search, sort and filters, under the status tabs
    // Librarians see every status (so they know where to look); members only the ones that matter to them
    var tabs = (edit ? [['all', 'All'], ['available', 'Available'], ['onLoan', 'On loan'], ['duplicates', 'Duplicates'], ['overdue', 'Overdue'], ['damaged', 'Damaged'], ['repairing', 'Being repaired'],
      ['withdrawn', 'Withdrawn'], ['lost', 'Lost'], ['removed', 'Removed']] : [['all', 'All'], ['available', 'Available'], ['onLoan', 'On loan'], ['damaged', 'Damaged'], ['repairing', 'Being repaired']])
      .filter(function (t) { return t[0] === 'all' || tabCounts[t[0]] || catalogueTab === t[0]; });   // no empty tabs
    var sortFields = [['kind', 'Media type'], ['title', 'Title'], ['author', 'Author'], ['cat', 'Category'], ['subcat', 'Subcategory'], ['borrows', 'Most borrowed'], ['rated', 'Highest rated']];
    if (edit) sortFields.push(['borrower', 'Borrower'], ['borrowed', 'Borrowed on']);
    function field(key, label, control) { return '<div class="lib-filter"><label class="field">' + T(label) + control + '</label>' + filterCross(key, label) + '</div>'; }
    var anyFilter = Object.keys(filters).some(function (key) { return !!filters[key]; });
    // One box for the status (each with its number), one for the order with its direction, beside the search; every other filter is folded away
    var up = sortKey === 'borrows' || sortKey === 'rated' ? sortDir < 0 : sortDir > 0, turn = esc(T('Reverse the order'));
    function box(label, id, options, chosen) {
      return '<label class="lib-box">' + esc(T(label)) + '<select id="' + id + '" data-plain>' + options.map(function (o) {
        return '<option value="' + o[0] + '"' + (o[0] === chosen ? ' selected' : '') + '>' + esc(o[1]) + '</option>';
      }).join('') + '</select></label>';
    }
    html += '<section class="panel lib-toolbar" id="lib-controls"><div class="lib-find">' +
      '<input id="lib-filter-q" class="lib-q" type="search" value="' + esc(filters.q) + '" placeholder="' + esc(T('Search title, author or ISBN')) + '" aria-label="' + esc(T('Search title, author or ISBN')) + '" autocomplete="off">' +
      box('Status', 'lib-filter-status', tabs.map(function (t) { return [t[0], T(t[1]) + ' (' + tabCounts[t[0]] + ')']; }), catalogueTab) +
      '<span class="lib-order">' + box('Sort by', 'lib-sort', sortFields.map(function (f) { return [f[0], T(f[1])]; }), sortKey) +
      '<button type="button" class="btn lib-dir" data-act="library:sortdir" aria-label="' + turn + '" title="' + turn + '">' + (up ? '▲' : '▼') + '</button></span></div>' +
      '<div class="lib-filtering"><details class="lib-more"' + (moreFilters ? ' open' : '') + '><summary>' + T('More filters') + '<span id="lib-inuse">' + esc(inUse()) + '</span></summary>' +
      '<div class="lib-filters">' +
        field('title', 'Title', filterSelect('title', items)) +
        field('author', 'Author', filterSelect('author', items)) +
        field('cat', 'Category', filterSelect('cat', items)) +
        field('subcat', 'Subcategory', filterSelect('subcat', items)) +
        field('kind', 'Media type', '<select id="lib-filter-kind"><option value="">' + T('All') + '</option>' + L.KINDS.map(function (k) { return '<option value="' + esc(k) + '"' + (filters.kind === k ? ' selected' : '') + '>' + esc(T(k)) + '</option>'; }).join('') + '</select>') +
        field('isbn', 'ISBN', filterSelect('isbn', items)) +
        (edit ? field('borrower', 'Borrower', '<select id="lib-filter-borrower" class="findable"><option value="">' + T('All Borrowers') + '</option>' + borrowers.concat(filters.borrower && borrowers.indexOf(filters.borrower) < 0 ? [filters.borrower] : []).map(function (name) {
            return '<option value="' + esc(name) + '"' + (filters.borrower === name ? ' selected' : '') + ' data-own-words>' + esc(name) + '</option>';
          }).join('') + '</select>') +
          field('since', 'Borrowed since', '<input id="lib-filter-since" type="date" value="' + esc(filters.since) + '">') +
          field('before', 'Borrowed before', '<input id="lib-filter-before" type="date" value="' + esc(filters.before) + '">') : '') +
      '</div></details>' +
      '<button class="btn small quiet" type="button" data-act="library:filtersclear"' + (anyFilter ? '' : ' hidden') + '>' + T('Clear all') + '</button></div></section>';
    // One list of items: each shows its own loans (librarians), so nothing appears twice. Only as many as this person chose are drawn, then Show more
    if (showKey() + showValue() !== shownFor) restartList();   // the first drawing, or someone else on this device; otherwise Show more keeps its place
    catalogue = { edit: edit, loans: allLoans, all: items.map(function (b) { return facts(b, edit, allLoans, dup); }) }; hits = catalogue.all.filter(isHit);
    return html + '<section class="panel" id="lib-books"><div class="row lib-books-head"><span class="muted small grow" id="lib-count">' + TN('{n} item', '{n} items', books.length) + '</span>' +
      (edit ? '<button class="btn small" id="lib-dup-review" data-act="library:duplicates"' + (catalogueTab === 'duplicates' ? '' : ' hidden') + '>' + T('Review duplicates') + '</button>' : '') +
      // Choosing books for covers (More → Select books missing covers): tick boxes on the rows, and these two buttons
      (edit && selecting ? '<button class="btn small soft" data-act="library:coversselected" id="lib-covers-selected">' + T('Find covers for selected') + ' (<span id="lib-selected-count">0</span>)</button>' +
        '<button class="btn small" data-act="library:selectdone">' + T('Cancel') + '</button>' : '') + showControl() + '</div>' +
      '<div class="list" id="lib-list" style="margin-top:8px">' + listNow() + '</div><p id="lib-more"></p><p class="empty" id="lib-none" hidden>' + T('Nothing matches.') + '</p>' +
      (back.length ? '<details class="sub" id="lib-recent" style="margin-top:10px"><summary>' + T('Recently returned') + '</summary><div class="list">' + back.map(function (l) {
        return '<div class="item"><span class="grow">' + titleLink(l.title, l.bookId) + (l.lost ? ' <span class="tag bad">' + T('Lost') + '</span>' : '') + '<small>' + who(l) + ' · ' + esc(H.fmt(l.out, true) + ' – ' + H.fmt(l.back, true)) + (l.returnNote ? ' · ' + esc(l.returnNote) : '') + '</small></span>' + rowMenu(l.title, [purgeButton('loan', l.id)]) + '</div>'; }).join('') +
        '</div><p class="hint">' + T('Returned loans are removed after a year.') + '</p></details>' : '') + '</section>';
  }
  /** Which of the folded filters are in use, said on the folded line. */
  var FOLDED = [['title', 'Title'], ['author', 'Author'], ['cat', 'Category'], ['subcat', 'Subcategory'], ['kind', 'Media type'], ['isbn', 'ISBN'], ['borrower', 'Borrower'], ['since', 'Borrowed since'], ['before', 'Borrowed before']];
  function inUse() {
    var names = FOLDED.filter(function (f) { return !!filters[f[0]]; }).map(function (f) { return T(f[1]); });
    return names.length ? ': ' + names.join(', ') : '';
  }
  /** The list in another order (the Sort by box and its direction button). The page is drawn again; the keyboard stays where it was. */
  function reorder(key, dir, back) {
    sortKey = key; sortDir = dir; restartList(); H.render(); applySearch();
    var el = document.querySelector(back); if (el) el.focus({ preventScroll: true });
  }
  /** The Status box. Only the choices this person is offered. */
  function chooseStatus(tab) {
    if (['all', 'onLoan', 'overdue', 'duplicates', 'available', 'damaged', 'repairing', 'withdrawn', 'lost', 'removed'].indexOf(tab) < 0) return;
    if (!librarian() && ['overdue', 'duplicates', 'withdrawn', 'lost', 'removed'].indexOf(tab) >= 0) return;
    catalogueTab = tab; restartList(); H.render(); applySearch();
    var el = document.getElementById('lib-filter-status'); if (el) el.focus({ preventScroll: true });
  }
  /** A filter's drop-down: every value the listed items have, once each (findables() in js/app.js narrows it as you type). */
  function filterSelect(key, items) {
    var seen = Object.create(null), chosen = filters[key];
    items.concat(chosen ? [{ title: chosen, isbn: chosen, author: chosen, cat: chosen, subcat: chosen }] : []).forEach(function (b) {
      var v = String(b[key] || '').trim();
      if (v && !seen[v.toLowerCase()]) seen[v.toLowerCase()] = v;
    });
    var values = Object.keys(seen).map(function (k) { return seen[k]; }).sort(function (a, b) { return a.localeCompare(b, undefined, { sensitivity: 'base' }); });
    return '<select id="lib-filter-' + key + '"><option value="">' + T('All') + '</option>' + values.map(function (v) {
      return '<option value="' + esc(v) + '"' + (v.toLowerCase() === String(chosen).toLowerCase() ? ' selected' : '') + ' data-own-words>' + esc(v) + '</option>';
    }).join('') + '</select>';
  }
  /** Every filter narrows the others: each drop-down offers only what the other filled-in filters (and the tab) leave. */
  function narrowLists() {
    ['kind', 'title', 'author', 'cat', 'subcat', 'isbn'].forEach(function (key) {
      var sel = document.getElementById('lib-filter-' + key); if (!sel) return;
      var have = Object.create(null);
      catalogue.all.forEach(function (x) { var v = x[key].trim(); if (v && inTab(x) && matches(x, key)) have[v.toLowerCase()] = v; });
      var values = Object.keys(have).map(function (k) { return have[k]; });
      var chosen = filters[key];
      if (chosen && !have[chosen.toLowerCase()]) values.push(chosen);
      values.sort(function (a, b) { return a.localeCompare(b, undefined, { sensitivity: 'base' }); });
      if (key === 'kind') values = L.KINDS.filter(function (k) { return values.indexOf(k) >= 0; });
      var offered = JSON.stringify(values); if (sel.dataset.offered === offered) return;
      sel.dataset.offered = offered;
      var first = sel.options[0];
      sel.innerHTML = '';
      sel.appendChild(first);
      values.forEach(function (v) { var o = new Option(key === 'kind' ? T(v) : v, v); if (key !== 'kind') o.setAttribute('data-own-words', ''); sel.appendChild(o); });
      var at = values.map(function (v) { return v.toLowerCase(); }).indexOf(String(chosen).toLowerCase());
      sel.selectedIndex = chosen && at >= 0 ? at + 1 : 0;
    });
  }
  /** Borrower offers only those with a loan on a listed item that the other filters (and the dates) leave. */
  function narrowBorrowers(offered) {
    var sel = document.getElementById('lib-filter-borrower'); if (!sel) return;
    var have = Object.create(null), chosen = filters.borrower;
    offered.concat(chosen ? [chosen] : []).forEach(function (name) { if (name && !have[name.toLowerCase()]) have[name.toLowerCase()] = name; });
    var values = Object.keys(have).map(function (k) { return have[k]; }).sort(function (a, b) { return a.localeCompare(b, undefined, { sensitivity: 'base' }); });
    var key = JSON.stringify(values); if (sel.dataset.offered === key) return;
    sel.dataset.offered = key;
    var first = sel.options[0];
    sel.innerHTML = '';
    sel.appendChild(first);
    values.forEach(function (v) { var o = new Option(v, v); o.setAttribute('data-own-words', ''); sel.appendChild(o); });
    var at = values.map(function (v) { return v.toLowerCase(); }).indexOf(chosen.toLowerCase());
    sel.selectedIndex = chosen && at >= 0 ? at + 1 : 0;
  }
  /** Borrowed before has to be later than Borrowed since: each calendar greys out the days that can't work. */
  function keepDatesInOrder() {
    var since = document.getElementById('lib-filter-since'), before = document.getElementById('lib-filter-before');
    if (!since || !before) return;
    since.max = filters.before ? L.addDays(filters.before, -1) : '';
    before.min = filters.since ? L.addDays(filters.since, 1) : '';
    since.dataset.outside = before.dataset.outside = T('Borrowed before must be a later date than Borrowed since.');
  }
  /** The little cross beside a filter: clears that one only (shown when something is in it). */
  function filterCross(key, label) {
    var words = esc(T('Clear {name}', { name: T(label) }));
    return '<button type="button" class="icon-btn ghost lib-x" data-act="library:filterclear" data-k="' + key + '" aria-label="' + words + '" title="' + words + '"' + (filters[key] ? '' : ' style="visibility:hidden"') + '>×</button>';
  }
  /* ---------- the list: worked out from all the items, drawn a few at a time (or all of them) ---------- */
  // How many at first, and how many more each time: 20, 50 or all – each person's own choice, kept on this device
  var SHOW = ['20', '50', 'all'], shownFor = '', listN = 0, hits = [], drawn = '', catalogue = { edit: false, loans: [], all: [] };
  /** One and the same loan has to fit the borrower and both dates: since includes that day, before does not. */
  function lentWithin(x, name) {
    var since = filters.since, before = filters.before;
    if (!name && !since && !before) return true;
    return x.loans.some(function (l) {
      return (!name || l.name.toLowerCase() === name) && (!since || l.day >= since) && (!before || (!!l.day && l.day < before));
    });
  }
  /** Does it fit what is typed and every filter (but the one to skip)? */
  function matches(x, skip) {
    function same(key) { return skip === key || !filters[key] || x[key].trim().toLowerCase() === filters[key].toLowerCase(); }
    return String(filters.q || '').trim().toLowerCase().split(/\s+/).every(function (w) { return x.hay.indexOf(w) >= 0; }) &&
      ['isbn', 'kind', 'title', 'author', 'cat', 'subcat'].every(same) && lentWithin(x, skip === 'borrower' ? '' : String(filters.borrower || '').toLowerCase());
  }
  function inTab(x) {
    return catalogueTab === 'all' ? x.here : catalogueTab === 'onLoan' ? x.lent : catalogueTab === 'overdue' ? x.late : catalogueTab === 'duplicates' ? x.dup : x.status === catalogueTab;
  }
  function isHit(x) { return inTab(x) && matches(x); }
  function showKey() { var u = me(); return 'libShow_' + (u ? u.id : ''); }
  function showValue() { var v = S.pref(showKey()); return SHOW.indexOf(v) < 0 ? SHOW[0] : v; }
  function perPage() { var v = showValue(); return v === 'all' ? Infinity : +v; }
  function restartList() { shownFor = showKey() + showValue(); listN = perPage(); }
  // The same box twice: above the list, and under it beside Show more
  function showControl(id) {
    var now = showValue();
    return '<label class="lib-show">' + T('Show') + ' <select id="' + (id || 'lib-show') + '" data-plain>' + SHOW.map(function (v) {
      return '<option value="' + v + '"' + (v === now ? ' selected' : '') + '>' + (v === 'all' ? T('All') : v) + '</option>';
    }).join('') + '</select></label>';
  }
  function rowsFrom(from) { return hits.slice(from, listN).map(function (x) { return bookRow(x.b, catalogue.edit, catalogue.loans, x.dup); }).join(''); }
  /** Which items the list shows, in order: the same again means it needn't be drawn again. */
  function listKey() { return hits.slice(0, listN).map(function (x) { return x.b.id; }).join('|'); }
  function listNow() { drawn = listKey(); return rowsFrom(0); }
  /** Something else was asked for (a search, a filter, a tab, another order, another number to show): the list starts again from the top. */
  function searchAgain() { restartList(); applySearch(); }
  function showMore() {
    var list = document.getElementById('lib-list'), from = listN; if (!list || hits.length <= from) return;
    listN += perPage(); drawn = listKey();
    list.insertAdjacentHTML('beforeend', rowsFrom(from));
    moreButton(); loadCovers();
    var first = list.children[from], title = first && first.querySelector('.lib-title'); if (title) title.focus({ preventScroll: true });   // the keyboard goes on from the first new one
  }
  /** Under the list: Show more while there is more, and the box, also once All is drawn (not for a list of 20 or fewer). */
  function moreButton() {
    var box = document.getElementById('lib-more'), left = hits.length - listN; if (!box) return;
    box.hidden = hits.length <= +SHOW[0];
    box.innerHTML = box.hidden ? '' : (left <= 0 ? '' : '<button type="button" class="btn quiet" data-act="library:more">' + T('Show {n} more', { n: Math.min(perPage(), left) }) + '</button> <span class="muted small">' + T('{n} of {total}', { n: listN, total: hits.length }) + '</span> ') + showControl('lib-show-end');
  }
  /** Chosen under the list: what is on screen stays and more is added up to the number; a smaller number starts again from the top. */
  function showFromEnd(value) {
    var list = document.getElementById('lib-list'), top = document.getElementById('lib-show'), before = Math.min(listN, hits.length);
    S.pref(showKey(), value); if (top) top.value = value;
    var smaller = Math.min(perPage(), hits.length) < before;
    restartList(); if (!smaller) listN = Math.max(listN, before);
    applySearch();
    var box = document.getElementById('lib-show-end'), head = document.getElementById('lib-books');
    if (smaller && head) head.scrollIntoView();
    if (box) box.focus({ preventScroll: true });
  }
  function applySearch() {
    hits = catalogue.all.filter(isHit);
    var list = document.getElementById('lib-list');
    if (list && listKey() !== drawn) { list.innerHTML = listNow(); loadCovers(); }
    moreButton();
    var review = document.getElementById('lib-dup-review'); if (review) review.hidden = catalogueTab !== 'duplicates';
    narrowLists();
    var offered = [], since = filters.since, before = filters.before;
    catalogue.all.forEach(function (x) {
      if (!inTab(x) || !matches(x, 'borrower')) return;
      x.loans.forEach(function (l) { if ((!since || l.day >= since) && (!before || l.day < before)) offered.push(l.name); });
    });
    narrowBorrowers(offered);
    keepDatesInOrder();
    [].forEach.call(document.querySelectorAll('.lib-x'), function (x) { x.style.visibility = filters[x.dataset.k] ? '' : 'hidden'; });
    var filtersClear = document.querySelector('[data-act="library:filtersclear"]');
    if (filtersClear) filtersClear.hidden = !Object.keys(filters).some(function (key) { return !!filters[key]; });
    var used = document.getElementById('lib-inuse'); if (used) used.textContent = inUse();
    var recent = document.getElementById('lib-recent'); if (recent) recent.hidden = catalogueTab !== 'all' && catalogueTab !== 'onLoan';
    var none = document.getElementById('lib-none'); if (none) none.hidden = hits.length > 0;
    var count = document.getElementById('lib-count'); if (count) count.textContent = TN('{n} item', '{n} items', hits.length);
  }
  function updateCoverControls() {
    var count = Object.keys(selectedBooks).filter(function (id) { return selectedBooks[id]; }).length;
    var label = document.getElementById('lib-selected-count'), button = document.getElementById('lib-covers-selected');
    if (label) label.textContent = count;
    if (button) button.disabled = !count;
  }

  /* ---------- cover pictures: fetched only when they come into view, then kept for this visit ---------- */
  function paintCover(el) {
    var key = el.getAttribute('data-cover') + '|' + el.getAttribute('data-v'), d = coverCache[key];
    if (d) { el.style.backgroundImage = 'url(' + d + ')'; el.classList.add('pic'); el.innerHTML = ''; }
  }
  function showCover(el) {
    var id = el.getAttribute('data-cover'), key = id + '|' + el.getAttribute('data-v');
    if (key in coverCache) return paintCover(el);
    (coverAsked[key] = coverAsked[key] || S.cover(id).then(function (d) { coverCache[key] = /^data:image\/(jpeg|png|webp);base64,/.test(d || '') ? d : ''; }))
      .then(function () { document.querySelectorAll('.lib-cover[data-cover="' + id + '"]').forEach(paintCover); });
  }
  function loadCovers() {
    var els = document.querySelectorAll('.lib-cover[data-cover]'); if (!els.length) return;
    if (typeof IntersectionObserver === 'undefined') { els.forEach(showCover); return; }
    if (!coverSeen) coverSeen = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { coverSeen.unobserve(e.target); showCover(e.target); } }); }, { rootMargin: '200px' });
    els.forEach(function (el) { coverSeen.observe(el); });
  }
  /** A photo of a cover → a small JPEG (at most 360 pixels on its longer side), keeping its shape. */
  function shrinkCover(file) {
    return new Promise(function (ok, fail) {
      if (!file || !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 12000000) return fail(new Error('unsupported picture'));
      var url = URL.createObjectURL(file), img = new Image();
      img.onload = function () {
        try {
          var k = Math.min(1, 360 / Math.max(img.naturalWidth, img.naturalHeight)), cv = document.createElement('canvas');
          cv.width = Math.max(1, Math.round(img.naturalWidth * k)); cv.height = Math.max(1, Math.round(img.naturalHeight * k));
          var c = cv.getContext('2d'); if (!c) throw new Error('canvas unavailable');
          c.fillStyle = '#fff'; c.fillRect(0, 0, cv.width, cv.height); c.drawImage(img, 0, 0, cv.width, cv.height);
          URL.revokeObjectURL(url);
          var d = cv.toDataURL('image/jpeg', 0.8); if (d.length > 190000) d = cv.toDataURL('image/jpeg', 0.5);
          if (d.length > 190000) throw new Error('picture too large');
          ok(d);
        } catch (e) { URL.revokeObjectURL(url); fail(e); }
      };
      img.onerror = function () { URL.revokeObjectURL(url); fail(new Error('could not read')); };
      img.src = url;
    });
  }
  function coverPreview(b) {
    var el = document.getElementById('lib-cover-now'); if (!el) return;
    var d = newCover === undefined ? (b && b.cover ? coverCache[b.id + '|' + b.cover] : '') : newCover, has = newCover === undefined ? !!(b && b.cover) : !!newCover;
    el.innerHTML = d ? '<img src="' + esc(d) + '" alt="' + esc(T('Cover')) + '">' : has ? '<span class="muted small">' + T('Loading…') + '</span>' : '<span class="muted small">' + T('No picture yet.') + '</span>';
    var rm = document.getElementById('lib-cover-rm'); if (rm) rm.hidden = !has;
  }

  function coverImageData(src) {
    return new Promise(function (resolve, reject) {
      var url;
      try { url = new URL(src); } catch (e) { return reject(new Error('invalid image URL')); }
      if (url.protocol !== 'https:' || !(GOOGLE.test(url.hostname) || OPENLIB.test(url.hostname))) return reject(new Error('untrusted image URL'));
      var img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = function () {
        try {
          if (img.naturalWidth < 3 || img.naturalHeight < 3) return reject(new Error('no cover'));   // Open Library's blank 1-pixel picture
          var k = Math.min(1, 360 / Math.max(img.naturalWidth, img.naturalHeight)), cv = document.createElement('canvas');
          cv.width = Math.max(1, Math.round(img.naturalWidth * k)); cv.height = Math.max(1, Math.round(img.naturalHeight * k));
          var c = cv.getContext('2d'); c.fillStyle = '#fff'; c.fillRect(0, 0, cv.width, cv.height); c.drawImage(img, 0, 0, cv.width, cv.height);
          var data = cv.toDataURL('image/jpeg', 0.8);
          if (data.length > 190000) data = cv.toDataURL('image/jpeg', 0.5);
          if (data.length > 190000) return reject(new Error('image too large'));
          resolve(data);
        } catch (e) { reject(e); }
      };
      img.onerror = function () { reject(new Error('image could not be read')); };
      img.src = url.href;
    });
  }
  /* ---------- book details and covers: Google Books first, then Open Library (free, no key needed) ----------
   * Google allows apps without their own key only a small shared daily quota, so it is often "busy"; Open Library then
   * answers instead. Both are turned into the same shape: { title, subtitle, authors, publisher, published, description,
   * image, link, isbns, source }. */
  function normalized(s) { return L.normalizedTitle(s).replace(/\s/g, ''); }
  function isbnDigits(s) { return String(s || '').replace(/[^0-9x]/gi, '').toLowerCase(); }
  function safeUrl(u, hosts) { try { var x = new URL(String(u || '').replace(/^http:/, 'https:')); return x.protocol === 'https:' && hosts.test(x.hostname) ? x.href : ''; } catch (e) { return ''; } }
  var GOOGLE = /^(books\.google\.com|books\.googleusercontent\.com|www\.google\.com|play\.google\.com)$/, OPENLIB = /^(openlibrary\.org|covers\.openlibrary\.org)$/;
  function fromGoogle(item) {
    var v = item.volumeInfo || {}, img = v.imageLinks && (v.imageLinks.thumbnail || v.imageLinks.smallThumbnail);
    return { title: v.title || '', subtitle: v.subtitle || '', authors: v.authors || [], publisher: v.publisher || '', published: v.publishedDate || '',
      description: v.description || '', image: safeUrl(String(img || '').replace(/&amp;/g, '&'), GOOGLE), link: safeUrl(v.infoLink, GOOGLE),
      isbns: (v.industryIdentifiers || []).map(function (x) { return isbnDigits(x.identifier); }), source: 'Google Books' };
  }
  function fromOpenLibrary(d) {
    return { title: d.title || '', subtitle: d.subtitle || '', authors: d.author_name || [], publisher: (d.publisher || [])[0] || '',
      published: d.first_publish_year ? String(d.first_publish_year) : '', description: '',
      image: d.cover_i ? 'https://covers.openlibrary.org/b/id/' + encodeURIComponent(d.cover_i) + '-M.jpg' : '',
      link: d.key ? safeUrl('https://openlibrary.org' + d.key, OPENLIB) : '', isbns: (d.isbn || []).map(isbnDigits), source: 'Open Library' };
  }
  function busy() { var e = new Error('busy'); e.rateLimited = true; return e; }
  function googleSearch(query) {
    return fetch('https://www.googleapis.com/books/v1/volumes?q=' + query + '&maxResults=8&printType=books').then(function (r) {
      if (r.status === 429 || r.status === 403) throw busy();
      return r.json().then(function (data) {
        var e = data.error || {}, why = (e.errors || []).map(function (x) { return x.reason || ''; }).join(' ') + ' ' + (e.message || '');
        if (/quota|rate.?limit|daily.?limit/i.test(why)) throw busy();
        if (!r.ok || data.error) throw new Error('Google Books unavailable');
        return (data.items || []).map(fromGoogle);
      });
    });
  }
  function openLibrarySearch(book) {
    var isbn = isbnDigits(book.isbn), q = isbn ? 'isbn=' + encodeURIComponent(isbn) : 'title=' + encodeURIComponent(book.title || '');
    return fetch('https://openlibrary.org/search.json?' + q + '&limit=8&fields=key,title,subtitle,author_name,publisher,first_publish_year,cover_i,isbn')
      .then(function (r) { if (!r.ok) throw new Error('Open Library unavailable'); return r.json(); })
      .then(function (data) { return (data.docs || []).map(fromOpenLibrary); });
  }
  /** Is this result the book? The ISBN, or the title (a different author only puts it lower: catalogue authors are sometimes wrong). */
  function bookMatch(book, x) {
    var isbn = isbnDigits(book.isbn);
    if (isbn && x.isbns.indexOf(isbn) >= 0) return 2;
    var wanted = normalized(book.title), got = normalized(x.title);
    if (!wanted || !got || !(wanted === got || got.indexOf(wanted) === 0 || wanted.indexOf(got) === 0)) return 0;
    var author = normalized(book.author), authors = x.authors.map(normalized).filter(Boolean);
    return !author || !authors.length || authors.some(function (a) { return a.indexOf(author) >= 0 || author.indexOf(a) >= 0 || a.indexOf(author.slice(0, 4)) >= 0; }) ? 2 : 1;
  }
  function rankedHits(book, list) { return list.map(function (x) { return { x: x, m: bookMatch(book, x) }; }).filter(function (r) { return r.m; }).sort(function (a, b) { return b.m - a.m; }).map(function (r) { return r.x; }); }
  /** The best matches for a book, best first: Google Books, or Open Library when Google is busy or finds nothing. */
  function findBook(book) {
    var title = String(book.title || '').replace(/["\\]/g, ' ').trim(), author = String(book.author || '').replace(/["\\]/g, ' ').trim(), isbn = isbnDigits(book.isbn);
    var queries = [];
    if (isbn) queries.push(encodeURIComponent('isbn:' + isbn));
    if (title && author) queries.push(encodeURIComponent('intitle:"' + title + '"') + '+' + encodeURIComponent('inauthor:"' + author + '"'));
    if (title) queries.push(encodeURIComponent('intitle:"' + title + '"'));
    var ranked = function (list) { return rankedHits(book, list); };
    function google(i) {
      if (i >= queries.length) return Promise.resolve([]);
      return googleSearch(queries[i]).then(function (list) { var hits = ranked(list); return hits.length ? hits : google(i + 1); });
    }
    var googleErr = null;
    return google(0).catch(function (e) { googleErr = e; return []; }).then(function (hits) {
      // Open Library unreachable too: report Google's own problem (e.g. "busy"), so the screen can say so
      return hits.length ? hits : openLibrarySearch(book).then(ranked, function (e) { if (googleErr) throw googleErr; return []; });
    });
  }
  /** Finds a book's cover pictures one at a time (next() → a small JPEG, or null when there are no more).
   * Google Books' pictures can't be copied by a web page (Google doesn't allow it), so Open Library is always tried
   * as well: first its cover for the ISBN, then Google's matches, then Open Library's own search. */
  function coverFinder(book) {
    var links = null, i = 0, openLibDone = false, seen = {}, isbn = isbnDigits(book.isbn), failed = null, found = 0;
    function add(list) { list.forEach(function (u) { if (u && !seen[u]) { seen[u] = true; links.push(u); } }); }
    function start() {
      links = [];
      if (isbn.length === 10 || isbn.length === 13) add(['https://covers.openlibrary.org/b/isbn/' + encodeURIComponent(isbn) + '-M.jpg']);
      if (!book.title && !isbn) return Promise.resolve();
      return findBook(book).then(function (hits) {
        if (hits.some(function (x) { return x.source === 'Open Library'; })) openLibDone = true;
        add(hits.map(function (x) { return x.image; }));
      }, function (e) { openLibDone = true; failed = e; });   // both services unreachable: said at the end if nothing was found
    }
    function step() {
      if (i < links.length) return coverImageData(links[i++]).then(function (d) { found++; return d; }, step);
      if (openLibDone || !book.title) { if (failed && !found) throw failed; return null; }
      openLibDone = true;
      return openLibrarySearch(book).then(function (list) { add(rankedHits(book, list).map(function (x) { return x.image; })); return step(); }, function () { return null; });
    }
    return { next: function () { return (links ? Promise.resolve() : start()).then(step); } };
  }
  function lookupCover(book) { return coverFinder(book).next().then(function (d) { return d ? { data: d } : null; }); }
  var coverBatch = null, coverBatchRunning = false;
  function coverBatchDialog(open) {
    if (!coverBatch) return;
    if (!open && !document.getElementById('lib-cover-batch')) { coverBatch = null; coverBatchRunning = false; return; }
    var found = coverBatch.filter(function (x) { return x.data && !x.saved; });
    var rows = coverBatch.map(function (x) {
      var preview = x.data ? '<img class="lib-cover-preview" src="' + esc(x.data) + '" alt="' + esc(T('Cover of {name}', { name: x.book.title })) + '">' : '';
      var save = x.data && !x.saved ? '<button class="btn small soft" data-act="library:coversave" data-id="' + esc(x.book.id) + '">' + T('Save this cover') + '</button>' : '';
      var other = x.data && !x.saved && !x.last && !coverBatchRunning ? '<button class="btn small" data-act="library:coveranother" data-id="' + esc(x.book.id) + '">' + T('Show another cover') + '</button>' : '';
      return '<div class="item lib-cover-result">' + preview + '<span class="grow"><b data-own-words>' + esc(x.book.title) + '</b><small>' + esc(x.status) + '</small></span><span class="rec-acts">' + other + save + '</span></div>';
    }).join('');
    // The window is redrawn after every book, so keep the reader's place: where they had scrolled to and which button had focus
    // (redrawing focuses the first button, which would jump back to the top).
    var oldBox = !open && document.querySelector('#modal .dialog'), scrolled = oldBox ? oldBox.scrollTop : 0;
    var had = !open && document.activeElement && document.activeElement.closest && document.activeElement.closest('#lib-cover-batch') ? document.activeElement : null;
    var hadAct = had && had.getAttribute('data-act'), hadId = had && had.getAttribute('data-id');
    H.modal('<div id="lib-cover-batch">' + H.dialogHead(T('Find book covers'), T('Preview each cover before saving it to the library.')) +
      '<div class="dlg-body"><p id="lib-cover-progress" class="hint">' + esc(coverBatch.progress || '') + '</p><div id="lib-cover-results" class="list">' + rows + '</div></div>' +
      '<div class="dlg-foot"><button class="btn" data-act="' + (coverBatchRunning ? 'library:coversclose' : 'hub:close') + '">' + (coverBatchRunning ? T('Cancel search') : T('Close')) + '</button><button class="btn main" data-act="library:coverssaveall"' + (found.length && !coverBatchRunning ? '' : ' disabled') + '>' + T('Save all found covers') + ' (' + found.length + ')</button></div></div>', T('Find book covers'), true);
    if (open) return;
    var box = document.querySelector('#modal .dialog'); if (!box) return;
    var again = hadAct ? box.querySelector('[data-act="' + hadAct + '"]' + (hadId ? '[data-id="' + CSS.escape(hadId) + '"]' : '')) : null;
    if (again) again.focus({ preventScroll: true }); else if (document.activeElement && box.contains(document.activeElement)) document.activeElement.blur();
    box.scrollTop = scrolled;
  }
  /** Look covers up on the internet: mode 'one' (the item `id`), 'selected', 'missing' or 'all' (books only). */
  function runCoverBatch(mode, id) {
    if (!librarian()) return;
    var books = S.list('books').filter(function (b) { return L.inLibrary(b) && (mode === 'one' ? b.id === id : (b.kind || 'Book') === 'Book'); });
    var targets = mode === 'one' ? books : mode === 'selected' ? books.filter(function (b) { return selectedBooks[b.id]; }) :
      mode === 'missing' ? books.filter(function (b) { return !b.cover; }) : books;
    if (!targets.length) { H.toast(T(mode === 'selected' ? 'Select at least one book.' : 'No books to look up.'), true); return; }
    var batch = coverBatch = targets.map(function (book) { return { book: book, finder: coverFinder(book), data: '', saved: false, status: T('Loading…') }; });
    coverBatchRunning = true;
    coverBatch.progress = T('Searching for covers ({n} of {total})', { n: 0, total: targets.length });
    coverBatchDialog(true);
    var index = 0;
    function next() {
      if (!librarian() || coverBatch !== batch || !coverBatchRunning) return;   // closed, or a newer search has started
      if (index >= coverBatch.length) {
        coverBatchRunning = false;
        coverBatch.progress = T('Search complete. Preview and choose which covers to save.');
        return coverBatchDialog();
      }
      var entry = coverBatch[index], current = ++index, rateLimited = false;
      coverBatch.progress = T('Searching for covers ({n} of {total})', { n: current, total: targets.length });
      coverBatchDialog();
      entry.finder.next().then(function (data) {
        if (data) { entry.data = data; entry.status = T('Cover found'); }
        else entry.status = T('No matching cover found');
      }, function (error) {
        entry.status = error.rateLimited ? T('The cover service has reached its limit. Try the remaining books later.') : T('Couldn’t search for this cover. Check your connection and try again.');
        if (error.rateLimited) { rateLimited = true; coverBatch.slice(index).forEach(function (x) { x.status = T('The cover service has reached its limit. Try the remaining books later.'); }); }
      }).then(function () {
        if (coverBatch !== batch || !coverBatchRunning) return;
        coverBatch.progress = T('Searching for covers ({n} of {total})', { n: current, total: targets.length });
        coverBatchDialog();
        if (rateLimited) {
          index = coverBatch.length;
          coverBatchRunning = false;
          coverBatch.progress = T('Search complete. Preview and choose which covers to save.');
          return coverBatchDialog();
        }
        window.setTimeout(next, 350);
      });
    }
    next();
  }
  /** The next picture for one book in the window (its first stays if there is no other). */
  function anotherCover(id) {
    var entry = coverBatch && coverBatch.filter(function (x) { return x.book.id === id && !x.saved; })[0];
    if (!librarian() || !entry || entry.looking) return;
    var batch = coverBatch;
    entry.looking = true; entry.status = T('Loading…'); coverBatchDialog();
    entry.finder.next().then(function (data) {
      if (data) { entry.data = data; entry.status = T('Cover found'); } else { entry.last = true; entry.status = T('No other cover was found.'); }
    }, function () { entry.status = T('Couldn’t search for this cover. Check your connection and try again.'); }).then(function () { entry.looking = false; if (coverBatch === batch) coverBatchDialog(); });
  }
  function saveBatchCover(id) {
    if (!librarian() || !coverBatch) return;
    var entry = coverBatch.filter(function (x) { return x.book.id === id && x.data && !x.saved; })[0];
    if (!entry || !S.get('books', id)) return;
    var batch = coverBatch;
    function show(progress) { if (coverBatch !== batch) return; batch.progress = progress; coverBatchDialog(); }   // only while its window is open
    show(T('Saving…'));
    return S.setCover(id, entry.data, 'Saved a book cover for “' + entry.book.title + '”').then(function () {
      entry.saved = true; entry.status = T('Saved');
      coverCache[id + '|' + (S.get('books', id) || {}).cover] = entry.data;
      show(T('Saved'));
    }, function (error) {
      console.error(error); entry.status = T('Couldn’t save it. Please try again.');
      show(T('Couldn’t save it. Please try again.'));
    });
  }

  function authorsFound() { return L.authorVariants(S.list('books'), S.list('libraryDuplicateIgnores').map(function (x) { return x.pair; })); }
  /** The titles of the books that use one spelling of an author's name: the first 8, the rest folded under "+n more". */
  function titleList(titles) {
    var li = function (t) { return '<li data-own-words>' + esc(t) + '</li>'; };
    return '<ul class="lib-author-titles small">' + titles.slice(0, 8).map(li).join('') + '</ul>' +
      (titles.length > 8 ? '<details class="small"><summary>' + esc(T('+{n} more', { n: titles.length - 8 })) + '</summary><ul class="lib-author-titles">' + titles.slice(8).map(li).join('') + '</ul></details>' : '');
  }
  function authorsDialog() {
    if (!librarian()) return;
    var rows = authorsFound().map(function (g) {
      // every spelling found (two, three, four…) with the titles using it, so the right one can be chosen knowing which books it is on
      return '<div class="lib-author-group"><p>' + T('Which spelling is right?') + '</p>' + g.names.map(function (n) {
        return '<div class="lib-author-name"><button class="btn small" data-act="library:authoruse" data-key="' + esc(g.key) + '" data-name="' + esc(n.name) + '" data-own-words>' + esc(n.name + ' (' + n.count + ')') + '</button>' + titleList(n.titles || []) + '</div>'; }).join('') +
        '<div class="btns"><button class="btn small quiet" data-act="library:authorignore" data-key="' + esc(g.key) + '">' + T('Different people') + '</button></div></div>';
    }).join('');
    H.modal(H.dialogHead(T('Check author names'), T('Names that look like one author written in different ways. The titles under each spelling show which books use it. Tap the right spelling to use it on all their items.')) +
      '<div class="dlg-body"><div class="lib-duplicate-list">' + (rows || '<p class="empty">' + T('No author names to check.') + '</p>') + '</div></div>' +
      '<div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Close') + '</button></div>', T('Check author names'), true);
  }

  /* ---------- AI summaries: one for a new item (the librarian approves it), or all that are missing at once ---------- */
  function writeSummary(book) {
    return findBook(book).then(function (hits) { return (hits[0] || {}).description || ''; }, function () { return ''; }).then(function (description) {
      return S.ai(L.summaryRequest(book, description), 30000);
    }).then(function (resp) { var s = L.summaryRead(resp); if (s === null) throw new Error('unreadable'); return s; });
  }
  function approveDialog(book) {
    H.modal(H.dialogHead(T('Check the summary'), book.title) + '<div class="dlg-body"><p id="lib-sum-state" class="muted" role="status">' + T('Writing a summary…') + '</p>' +
      '<label class="field">' + T('Summary') + '<textarea id="lib-sum" rows="7" maxlength="1500"></textarea></label></div>' +
      '<div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Skip') + '</button><button class="btn main" data-act="library:summaryok" data-id="' + esc(book.id) + '">' + T('Approve') + '</button></div>', T('Check the summary'));
    var box = document.getElementById('lib-sum');
    function done(note, words) {
      var state = document.getElementById('lib-sum-state'); if (!state || document.getElementById('lib-sum') !== box) return;
      state.textContent = note; if (words && !box.value) box.value = words;
    }
    writeSummary(book).then(function (s) {
      done(s ? T('Written by AI. Please read it, correct anything wrong, then approve.') : T('The AI doesn’t know this one well enough. You can type a summary yourself.'), s);
    }, function (e) { console.warn('Summary', e); done(T('Couldn’t write a summary just now. You can type one, or try later.')); });
  }
  var summaryRun = null;   // the once-off run: { done, total, written }
  function summariesDialog() {
    if (!librarian() || !S.aiReady()) return;
    var todo = S.list('books').filter(function (b) { return L.inLibrary(b) && !b.summary; });
    H.modal(H.dialogHead(T('Write missing summaries'), TN('{n} item has no summary', '{n} items have no summary', todo.length)) + '<div class="dlg-body"><p>' +
      T('AI writes a short summary for each one and saves it, marked as not yet checked. Only the book’s details are sent. Keep this window open; you can stop and carry on later.') +
      '</p><p id="lib-run" role="status"></p></div><div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Close') + '</button>' +
      '<button class="btn main" data-act="library:summariesgo"' + (todo.length ? '' : ' disabled') + '>' + T('Start') + '</button></div>', T('Write missing summaries'));
  }
  function runSummaries() {
    if (!librarian() || !S.aiReady()) return;
    var todo = S.list('books').filter(function (b) { return L.inLibrary(b) && !b.summary; }), at = 0, written = 0, failed = 0;
    var box = document.getElementById('lib-run'), run = summaryRun = {};
    var go = document.querySelector('[data-act="library:summariesgo"]'); if (go) go.disabled = true;
    function say(note) { box.textContent = T('{n} of {total}', { n: at, total: todo.length }) + ' · ' + TN('{n} summary saved', '{n} summaries saved', written) + (note ? ' · ' + note : ''); }
    // Saved in groups of 20 (one write per catalogue page each time), and whatever is left when it stops or the window closes
    var waiting = [];
    function flush() { if (!waiting.length) return; var some = waiting; waiting = []; S.booksPatch(some).catch(function (e) { console.warn('Summaries', e); }); }
    function next() {
      if (summaryRun !== run || !box.isConnected || !librarian()) { flush(); return; }   // closed or started again
      if (at >= todo.length) { flush(); say(T('Finished')); return H.render(); }
      var book = todo[at];
      say();
      writeSummary(book).then(function (s) {
        failed = 0;
        var now = S.get('books', book.id);
        if (s && now && !now.summary && !waiting.some(function (x) { return x.id === book.id; })) { waiting.push(L.book(Object.assign({}, now, { summary: s, summaryAi: true }))); written++; if (waiting.length >= 20) flush(); }
        return true;
      }, function (e) {
        console.warn('Summary', e);
        // The free allowance is used up, or the AI keeps failing: stop, so it can be carried on another day
        return !/429/.test(String(e && e.message)) && ++failed < 3;
      }).then(function (carryOn) {
        if (summaryRun !== run || !box.isConnected) { flush(); return; }
        if (!carryOn) { flush(); say(T('Stopped: the AI can’t be reached or its daily limit is used up. Try again tomorrow.')); return; }
        at++; window.setTimeout(next, 4500);   // gently: the free tier allows only so many a minute
      });
    }
    next();
  }

  /** The pairs still to be looked at: not dismissed, and a confirmed pair only while the two are filed differently. */
  var dupCache = { key: '', pairs: [] };
  function openPairs() {
    var books = S.list('books'), ignored = S.list('libraryDuplicateIgnores').map(function (x) { return x.pair; });
    var key = JSON.stringify([books.map(function (b) { return [b.id, b.title, b.isbn, b.cat, b.subcat, !!b.removed]; }), ignored]);
    if (key !== dupCache.key) dupCache = { key: key, pairs: L.duplicatePairs(books, ignored).filter(function (p) { return ignored.indexOf('same:' + p.key) < 0 || !L.filedAlike(p.first, p.second); }) };
    return dupCache.pairs;
  }
  function duplicateDialog() {
    if (!librarian()) return;
    var ignored = S.list('libraryDuplicateIgnores').map(function (x) { return x.pair; });
    var pairs = openPairs();
    var rows = pairs.map(function (pair) {
      function details(book) {
        var copies = Math.max(1, +book.copies || 1), available = free(book);
        return '<article class="lib-duplicate-item"><h3 data-own-words>' + esc(book.title) + '</h3><dl><dt>' + T('Author') + '</dt><dd>' + esc(book.author || '—') + '</dd>' +
          '<dt>' + T('Media type') + '</dt><dd>' + esc(T(book.kind || 'Book')) + '</dd><dt>' + T('Category') + '</dt><dd data-own-words>' + esc(book.cat || '—') + '</dd><dt>' + T('Subcategory') + '</dt><dd data-own-words>' + esc(book.subcat || '—') + '</dd><dt>' + T('ISBN / Code') + '</dt><dd>' + esc(book.isbn || '—') + '</dd>' +
          '<dt>' + T('Copies / Status') + '</dt><dd>' + esc(T('{n} of {total}', { n: available, total: copies })) + ' · ' + (book.damaged ? T('Damaged') : book.repairing ? T('Being Repaired') : available ? T('Available') : T('On loan')) + '</dd></dl></article>';
      }
      var a = pair.first, b = pair.second;
      return '<div class="lib-duplicate-pair">' + details(a) + details(b) +
        (a.author && b.author && !L.sameAuthor(a.author, b.author) ? '<p class="note">' + T('The authors differ.') + '</p>' : '') +
        (L.filedAlike(a, b) ? '' : '<p class="note bad">' + T('Category or subcategory don’t match.') + '</p>') +
        '<div class="btns">' + btnTip('<button class="btn small" data-act="library:duplicateedit" data-key="' + esc(pair.key) + '">' + T('Make the details match') + '</button>',
          T('Makes the details (title, author, category…) the same on both items. They stay two separate items, each with its own copies and loans, and this pair won’t be suggested again.')) +
        btnTip('<button class="btn small" data-act="library:duplicatesame" data-key="' + esc(pair.key) + '">' + T('Same book') + '</button>',
          T('These are the same book. Combines them into one item: keeps the one with more details, adds the copies together and moves any loans across. The other one leaves the library but stays in the reports.')) +
        btnTip('<button class="btn small quiet" data-act="library:duplicateignore" data-key="' + esc(pair.key) + '">' + T('Ignore this suggestion') + '</button>',
          T('These are different items. This pair won’t be suggested again.')) + '</div></div>';
    }).join('');
    H.modal(H.dialogHead(T('Suggested Duplicates'), T('These pairs may be the same book. “Same book” combines the two into one item; “Make the details match” keeps them as two items.')) +
      '<div class="dlg-body"><div class="lib-duplicate-list">' + (rows || '<p class="empty">' + T('No possible duplicates were found.') + '</p>') + '</div></div>' +
      '<div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Close') + '</button></div>', T('Suggested Duplicates'), true);
  }
  /** A button with its explanation beside it (the "i" tip), and as its hover text. */
  function btnTip(button, text) { return '<span class="lib-btn-tip">' + button.replace('<button ', '<button title="' + esc(text) + '" ') + H.tip(text) + '</span>'; }
  var MERGE_FIELDS = [['author', 'Author'], ['cat', 'Category'], ['subcat', 'Subcategory'], ['isbn', 'ISBN'], ['shelf', 'Shelf'], ['how', 'How it was acquired'], ['from', 'From (the donor or the shop)'], ['note', 'Note'], ['acquired', 'Date acquired'], ['summary', 'Summary']];
  /** "Same book": what combining the two would do, to be confirmed before anything changes. */
  function mergeDialog(key) {
    if (!librarian()) return;
    var pair = L.duplicatePairs(S.list('books')).filter(function (x) { return x.key === key; })[0];
    if (!pair) { duplicateDialog(); return; }
    var m = L.merge(pair.first, pair.second, loans(), H.today(), S.libraryStats()), was = m.keep.id === pair.first.id ? pair.first : pair.second;
    var filled = MERGE_FIELDS.filter(function (f) { return String(m.keep[f[0]] || '').trim() && !String(was[f[0]] || '').trim(); }).map(function (f) { return T(f[1]); });
    var line = [m.keep.author, [m.keep.cat, m.keep.subcat].filter(Boolean).join(' › ')].filter(Boolean).join(' · ');
    H.modal(H.dialogHead(T('Combine into one item'), m.keep.title) + '<div class="dlg-body lib-merge">' +
      '<p>' + T('Keeps “{title}”, the one with more details.', { title: '<b data-own-words>' + esc(m.keep.title) + '</b>' }) + (line ? '<br><span class="muted" data-own-words>' + esc(line) + '</span>' : '') + '</p><ul>' +
      '<li>' + esc(TN('{n} copy in all (the two added together)', '{n} copies in all (the two added together)', m.keep.copies)) + '</li>' +
      '<li>' + esc(m.moved ? TN('{n} loan moves to it', '{n} loans move to it', m.moved) : T('There are no loans to move.')) + '</li>' +
      (filled.length ? '<li>' + esc(T('Filled in from the other item: {what}', { what: filled.join(', ') })) + '</li>' : '') +
      '<li>' + esc(T('The other item is taken out of the library. It stays in the reports and can be put back.')) + '</li>' + RV.mergeNote(m.reviewsHidden) + '</ul></div>' +
      '<div class="dlg-foot"><button class="btn" data-act="library:duplicates">' + T('Back') + '</button><button class="btn main" data-act="library:duplicatemerge" data-key="' + esc(key) + '">' + T('Combine into one item') + '</button></div>', T('Combine into one item'));
  }
  function duplicateEditDialog(key) {
    if (!librarian()) return;
    var pair = L.duplicatePairs(S.list('books')).filter(function (x) { return x.key === key; })[0];
    if (!pair) return;
    var b = Object.assign({}, pair.first, { cat: pair.first.cat || pair.second.cat, subcat: pair.first.subcat || pair.second.subcat });
    H.modal(H.dialogHead(T('Make the details match'), pair.first.title + ' · ' + pair.second.title) + '<div class="dlg-body">' +
      '<label class="field req">' + T('Title') + '<input id="lib-dup-title" maxlength="150" value="' + esc(b.title) + '"></label>' +
      '<label class="field">' + T('Author') + '<input id="lib-dup-author" maxlength="150" value="' + esc(b.author) + '"></label>' +
      '<div class="two"><label class="field">' + T('Media type') + '<select id="lib-dup-kind">' + L.KINDS.map(function (k) { return '<option value="' + esc(k) + '"' + ((b.kind || 'Book') === k ? ' selected' : '') + '>' + esc(T(k)) + '</option>'; }).join('') + '</select></label>' +
      '<label class="field">' + T('Category') + '<input id="lib-dup-cat" maxlength="60" value="' + esc(b.cat || '') + '"></label></div>' +
      '<label class="field">' + T('Subcategory') + '<input id="lib-dup-subcat" maxlength="60" value="' + esc(b.subcat || '') + '"></label>' +
      '<label class="field">' + T('ISBN / Code') + '<input id="lib-dup-isbn" maxlength="20" value="' + esc(b.isbn || '') + '"></label></div>' +
      '<div class="dlg-foot"><button class="btn" data-act="library:duplicates">' + T('Back') + '</button><button class="btn main" data-act="library:duplicatesave" data-key="' + esc(key) + '">' + T('Apply to both items') + '</button></div>', T('Make the details match'));
  }
  /** The three catalogue jobs, each asked about first: check it (librarians), go back to the old way of loading, or use the pages again (Administrators). */
  function pagesDialog(kind) {
    var words = {
      check: [T('Check the catalogue'), T('This goes through every item and puts the catalogue right if it differs from the items. It reads every item once, so it uses part of the church’s free allowance for the day. Do it only if something in the catalogue looks wrong.'), T('Check now'), 'library:cataloguego'],
      off: [T('Use the old way of loading'), T('The Library will go back to loading every item one by one, as it did before. It will open more slowly and use far more of the church’s free allowance for the day. Each phone changes the next time it opens the Library. Use this only if the catalogue pages are causing a problem.'), T('Use the old way'), 'library:pagesgo'],
      on: [T('Use the catalogue pages again'), T('The Library will load from the catalogue pages again, so it opens with much less data. Each phone changes the next time it opens the Library.'), T('Use the pages'), 'library:pagesgo']
    }[kind];
    H.modal(H.dialogHead(words[0]) + '<div class="dlg-body"><p>' + words[1] + '</p></div>' +
      '<div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Cancel') + '</button><button class="btn main" data-act="' + words[3] + '"' + (kind === 'check' ? '' : ' data-way="' + kind + '"') + '>' + words[2] + '</button></div>', words[0]);
  }
  function bookInfoDialog(book, fresh) {
    var terms = [book.title, book.author].filter(Boolean).join(' '), encoded = encodeURIComponent(terms);
    var booksUrl = 'https://books.google.com/books?q=' + encoded, searchUrl = 'https://www.google.com/search?q=' + encoded;
    var online = !S.offline();
    H.modal(H.dialogHead(T('Book / Media Information'), book.title) + '<div class="dlg-body">' +
      (book.cover ? cover(book, true) : '') +
      (book.author ? '<p><b>' + T('Author') + ':</b> <span data-own-words>' + esc(book.author) + '</span></p>' : '') +
      '<p><b>' + T('Media type') + ':</b> ' + esc(T(book.kind || 'Book')) + '</p>' +
      (book.cat ? '<p><b>' + T('Category') + ':</b> <span data-own-words>' + esc(book.cat) + '</span></p>' : '') +
      (book.subcat ? '<p><b>' + T('Subcategory') + ':</b> <span data-own-words>' + esc(book.subcat) + '</span></p>' : '') +
      (book.isbn ? '<p><b>' + T('ISBN / Code') + ':</b> <span data-own-words>' + esc(book.isbn) + '</span></p>' : '') +
      (book.shelf ? '<p data-own-words>' + esc(T('Shelf {shelf}', { shelf: book.shelf })) + '</p>' : '') +
      // The giver is thanked in front of everyone who opens the item (the owner's choice, 9 Dec 2026). A shop's name on a bought item stays with the librarians.
      (book.how === 'Donated' && book.from ? '<p data-own-words>' + esc(T('Donated by {name}', { name: book.from })) + '</p>' : '') +
      (book.summary ? '<h3>' + T('Summary') + '</h3><p class="lib-info-summary" data-own-words>' + esc(book.summary) + '</p>' + (book.summaryAi ? '<p class="muted small">' + T('Written by AI and not yet checked by a librarian.') + '</p>' : '') : '') +
      RV.box(book) +
      (online ? '<div id="lib-info-results" class="lib-info-results"><p class="muted">' + T('Searching Google Books…') + '</p></div>' +
      '<p class="lib-info-links">' + T('Read more') + ': <a href="' + esc(booksUrl) + '" target="_blank" rel="noopener">' + T('Google Books') + '</a> · ' +
      '<a href="' + esc(searchUrl) + '" target="_blank" rel="noopener">' + T('Google Search') + '</a></p>' : '') + '</div>' +
      '<div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Close') + '</button></div>', T('Book / Media Information'), true);
    loadCovers(); RV.fill(book.id, fresh);
    if (!online) return;
    findBook(book).then(function (hits) {
      var target = document.getElementById('lib-info-results'); if (!target) return;
      var v = hits[0];
      if (!v) { target.innerHTML = '<p class="muted">' + T('No matching book information was found. Use the search links below.') + '</p>'; return; }
      target.innerHTML = (v.image ? '<img class="lib-info-cover" src="' + esc(v.image) + '" alt="' + esc(T('Cover of {name}', { name: v.title || book.title })) + '">' : '') +
        '<div><h3>' + esc(v.title || book.title) + '</h3>' + (v.subtitle ? '<p>' + esc(v.subtitle) + '</p>' : '') +
        (v.authors.length ? '<p><b>' + T('Author') + ':</b> ' + esc(v.authors.slice(0, 4).join(', ')) + '</p>' : '') +
        (v.publisher ? '<p><b>' + T('Publisher') + ':</b> ' + esc(v.publisher) + '</p>' : '') +
        (v.published ? '<p><b>' + T('Published') + ':</b> ' + esc(v.published) + '</p>' : '') +
        (v.description ? '<p class="lib-info-description">' + esc(String(v.description).slice(0, 1800)) + '</p>' : '') +
        (v.link ? '<a href="' + esc(v.link) + '" target="_blank" rel="noopener">' + esc(v.source) + ' ↗</a>' : '') + '</div>';
    }, function (error) {
      console.error('Could not load book information', error);
      var target = document.getElementById('lib-info-results');
      if (target) target.innerHTML = '<p class="muted">' + T('Couldn’t load book information. Use the search links below.') + '</p>';
    });
  }
  function requestDialog(book) {
    if (!me() || librarian() || (!S.isLive() && free(book) < 1)) return;
    var person = S.get('people', me().id) || me(), mobile = L.phone(person.mobile);
    H.modal(H.dialogHead(T('Request to borrow'), book.title) + '<div class="dlg-body"><p>' + T('A librarian will verify your checkout. The copy is reserved while you wait.') + '</p>' +
      (!mobile ? '<label class="field req">' + T('Mobile number') + '<input id="lib-request-mobile" type="tel" maxlength="30" autocomplete="tel"></label>' : '') +
      '<p id="lib-request-error" class="note bad" role="alert" hidden></p></div>' +
      '<div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Cancel') + '</button><button class="btn main" data-act="library:requestsubmit" data-id="' + esc(book.id) + '">' + T('Send checkout request') + '</button></div>', T('Request to borrow'));
  }

  function form(b) {
    var isNew = !b.id, cats = L.cats(S.list('books'));
    newCover = undefined; formBook = b; formChoices = []; formSearch++;
    H.modal(H.dialogHead(isNew ? T('Add to the library') : T('Edit {name}', { name: b.title })) + '<div class="dlg-body">' +
      '<div class="two"><label class="field req">' + T('What it is') + '<select id="lib-kind">' + L.KINDS.map(function (k) { return '<option value="' + esc(k) + '"' + ((b.kind || 'Book') === k ? ' selected' : '') + '>' + esc(T(k)) + '</option>'; }).join('') + '</select></label>' +
      '<label class="field req">' + T('Copies') + '<input id="lib-copies" type="number" min="1" max="99" value="' + esc(b.copies || 1) + '"></label></div>' +
      '<label class="field req">' + T('Title') + '<input id="lib-title" maxlength="150" value="' + esc(b.title || '') + '"></label>' +
      '<p id="lib-similar" class="note" role="status" data-own-words hidden></p>' +
      '<label class="field">' + T('Author') + '<input id="lib-author" maxlength="150" value="' + esc(b.author || '') + '"></label>' +
      '<div class="field"><span>' + T('Cover') + '</span><div id="lib-cover-drop" class="lib-cover-drop"><div id="lib-cover-now" class="lib-cover-now"></div><div><p>' + T('Drop a cover image here, or choose a picture.') + '</p><div class="btns">' +
        '<label class="btn small">' + T('Choose a picture') + '<input id="lib-pic" type="file" accept="image/jpeg,image/png,image/webp" hidden></label>' +
        '<label class="btn small">' + T('Take a photo') + '<input id="lib-cam" type="file" accept="image/jpeg,image/png,image/webp" capture="environment" hidden></label>' +
        '<button type="button" class="btn small" data-act="library:coversearch">' + T('Find a cover online') + '</button>' +
        '<button type="button" class="btn small quiet" id="lib-cover-rm" data-act="library:coverrm" hidden>' + T('Remove the picture') + '</button></div><small class="muted">' + T('JPEG, PNG or WebP; pictures are resized before saving.') + '</small></div></div>' +
        '<div id="lib-cover-choices" class="lib-cover-choices" aria-live="polite" hidden></div></div>' +
      '<label class="field">' + T('Category') + '<input id="lib-cat" maxlength="60" list="lib-cats" value="' + esc(b.cat || '') + '"><datalist id="lib-cats">' + cats.map(function (c) { return '<option value="' + esc(c) + '">'; }).join('') + '</datalist></label>' +
      '<label class="field">' + T('Subcategory') + '<input id="lib-subcat" maxlength="60" list="lib-subcats" value="' + esc(b.subcat || '') + '"><datalist id="lib-subcats"></datalist></label>' +
      '<div class="two"><label class="field">' + T('How it was acquired') + '<select id="lib-how"><option value="">' + T('Choose…') + '</option>' + L.HOW.map(function (h) { return '<option value="' + esc(h) + '"' + (b.how === h ? ' selected' : '') + '>' + esc(T(h)) + '</option>'; }).join('') + '</select></label>' +
      '<label class="field">' + T('Date acquired') + '<input id="lib-acq" type="date" value="' + esc(isNew ? H.today() : b.acquired || '') + '"></label></div>' +
      '<label class="field">' + T('From (the donor or the shop)') + '<input id="lib-from" maxlength="150" value="' + esc(b.from || '') + '">' +
        '<small class="muted" id="lib-from-hint"' + (b.how === 'Donated' ? '' : ' hidden') + '>' + T('Shown to everyone who opens this item. Leave it empty if the giver would rather not be named.') + '</small></label>' +
      '<div class="two"><label class="field">' + T('Shelf') + '<input id="lib-shelf" maxlength="60" value="' + esc(b.shelf || '') + '"></label>' +
      '<label class="field">' + T('ISBN') + '<input id="lib-isbn" maxlength="20" value="' + esc(b.isbn || '') + '"></label></div>' +
      '<label class="field">' + T('Summary') + '<textarea id="lib-summary" rows="4" maxlength="1500">' + esc(b.summary || '') + '</textarea>' +
      (b.summaryAi ? '<small class="muted">' + T('Written by AI. Saving marks it as checked.') + '</small>' : '') + '</label>' +
      '<label class="field">' + T('Note') + '<textarea id="lib-note" rows="2" maxlength="500">' + esc(b.note || '') + '</textarea></label></div>' +
      '<div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Cancel') + '</button><button class="btn main" data-act="library:save" data-id="' + esc(b.id || '') + '">' + T('Save') + '</button></div>', T('Add to the library'));
    // Warn the librarian, while typing, of items with a similar title
    var titleBox = document.getElementById('lib-title'), similar = document.getElementById('lib-similar');
    function warnSimilar() {
      var found = L.similarTo(S.list('books'), val('lib-title'), b.id).slice(0, 3);
      similar.hidden = !found.length;
      similar.textContent = found.length ? T('Possible duplicate – already in the library:') + ' ' + found.map(function (x) {
        return [x.title, x.author, [x.cat, x.subcat].filter(Boolean).join(' › ')].filter(Boolean).join(' – '); }).join('; ') : '';
    }
    titleBox.addEventListener('input', H.pause(warnSimilar, 250)); warnSimilar();
    // The note about the donor's name shows only while the item is marked Donated (a shop's name is for librarians only)
    var howBox = document.getElementById('lib-how'), fromHint = document.getElementById('lib-from-hint');
    howBox.addEventListener('change', function () { fromHint.hidden = howBox.value !== 'Donated'; });
    // The subcategories offered follow the category typed
    var catBox = document.getElementById('lib-cat'), subList = document.getElementById('lib-subcats');
    function offerSubcats() { subList.innerHTML = L.subcats(S.list('books'), val('lib-cat')).map(function (c) { return '<option value="' + esc(c) + '">'; }).join(''); }
    catBox.addEventListener('input', offerSubcats); offerSubcats();
    coverPreview(b);
    if (b.cover && !coverCache[b.id + '|' + b.cover]) S.cover(b.id).then(function (d) { coverCache[b.id + '|' + b.cover] = d || ''; coverPreview(b); });
    function chooseCover(file) {
      if (!file) return;
      shrinkCover(file).then(function (d) { newCover = d; coverPreview(b); }, function () { H.toast(T('That isn’t a picture Church & Trellis can read.'), true); });
    }
    ['lib-cam', 'lib-pic'].forEach(function (id) {
      var inp = document.getElementById(id); if (!inp) return;
      inp.addEventListener('change', function () {
        var f = inp.files && inp.files[0]; inp.value = ''; chooseCover(f);
      });
    });
    var drop = document.getElementById('lib-cover-drop');
    if (drop) {
      ['dragenter', 'dragover'].forEach(function (type) { drop.addEventListener(type, function (ev) { ev.preventDefault(); drop.classList.add('drag'); }); });
      ['dragleave', 'drop'].forEach(function (type) { drop.addEventListener(type, function (ev) { ev.preventDefault(); drop.classList.remove('drag'); }); });
      drop.addEventListener('drop', function (ev) { chooseCover(ev.dataTransfer && ev.dataTransfer.files && ev.dataTransfer.files[0]); });
    }
  }

  /** Find a cover online from what is typed in the form; up to four to choose from (tap one to use it). */
  function formCoverSearch() {
    var box = document.getElementById('lib-cover-choices'); if (!box || !librarian()) return;
    var book = { title: val('lib-title'), author: val('lib-author'), isbn: val('lib-isbn') };
    if (!book.title && !isbnDigits(book.isbn)) { H.toast(T('Type the title or the ISBN first.'), true); return; }
    var mine = ++formSearch, finder = coverFinder(book);
    formChoices = []; box.hidden = false; box.innerHTML = '<p class="muted small">' + T('Searching for covers…') + '</p>';
    function show(note) {
      box.innerHTML = (formChoices.length ? '<p class="small">' + T('Tap a cover to use it.') + '</p><div class="lib-cover-pick">' + formChoices.map(function (d, i) {
        return '<button type="button" class="lib-cover-option" data-act="library:coverpick" data-i="' + i + '" aria-label="' + esc(T('Use cover {n}', { n: i + 1 })) + '"><img src="' + esc(d) + '" alt=""></button>'; }).join('') + '</div>' : '') +
        (note ? '<p class="muted small">' + esc(note) + '</p>' : '');
    }
    function more() {
      if (mine !== formSearch) return;
      if (formChoices.length >= 4) return show('');
      return finder.next().then(function (d) {
        if (mine !== formSearch) return;
        if (!d) return show(formChoices.length ? '' : T('No matching cover found'));
        formChoices.push(d); show(T('Searching for covers…')); return more();
      }, function (e) {
        if (mine !== formSearch) return;
        show(e && e.rateLimited ? T('The cover service has reached its limit. Try the remaining books later.') : T('Couldn’t search for this cover. Check your connection and try again.'));
      });
    }
    more();
  }

  /* ---------- lending: to someone on the church's list, or to a visitor – always with a mobile number ---------- */
  function lendDialog(b, step) {
    var finder = window.CareUI && CareUI.finder; if (!finder) return;
    var body = '<label class="field req">' + T('Date borrowed') + '<input type="date" id="lib-due" value="' + esc(val('lib-due') || L.addDays(H.today(), loanDays())) + '"></label>';
    if (step && step.person) {
      var p = step.person;
      body += '<p>' + esc(T('{name} has no mobile number on record. Type one so the item can be traced.', { name: H.name(p) })) + '</p>' +
        '<label class="field req">' + T('Mobile number') + '<input id="lib-mob" type="tel" maxlength="30" autocomplete="off"></label>' +
        (H.can('people.edit') ? '<label class="check"><input type="checkbox" id="lib-mob-save" checked><span>' + T('Also save it in their details') + '</span></label>' : '') +
        '<p id="lib-err" class="note bad" hidden></p></div><div class="dlg-foot"><button class="btn" data-act="library:lend" data-id="' + esc(b.id) + '">' + T('Back') + '</button>' +
        '<button class="btn main" data-act="library:lendto" data-b="' + esc(b.id) + '" data-id="' + esc(p.id) + '">' + T('Lend') + '</button></div>';
    } else {
      body += '<label class="field req" style="margin-bottom:6px">' + T('Who is borrowing it') + '</label>' + finder('lib-lend', everyone(), 'library:lendto', { b: b.id }, null, T('Type part of their name'), { keep: false }) +
        '<details class="sub" style="margin-top:12px"' + (step && step.visitor ? ' open' : '') + '><summary>' + T('Someone not on the church’s list') + '</summary>' +
        '<label class="field req">' + T('Name') + '<input id="lib-vname" maxlength="100" autocomplete="off"></label>' +
        '<label class="field req">' + T('Mobile number') + '<input id="lib-vmob" type="tel" maxlength="30" autocomplete="off"></label>' +
        '<button class="btn main" data-act="library:lendvisitor" data-b="' + esc(b.id) + '">' + T('Lend') + '</button></details>' +
        '<p id="lib-err" class="note bad" hidden></p></div><div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Cancel') + '</button></div>';
    }
    H.modal(H.dialogHead(T('Lend'), b.title) + '<div class="dlg-body">' + body, T('Lend'));
  }
  function lendErr(code) {
    var e = document.getElementById('lib-err'), msg = code === 'name' ? T('Type their name') : T('Type a mobile number (7 to 15 digits)');
    if (e) { e.textContent = msg; e.hidden = false; } else H.toast(msg, true);
  }
  /** A library change that couldn't be saved: the reason the database gave (every copy on loan, no longer in the library…), or a
   *  general "try again" when it has already been said (Store tells about refusals itself). */
  function libFailed(e) { if (e && /^(none|gone|done)$/.test(e.code || '')) H.toast(T(e.message), true); else if (e && e.message !== 'view only' && !e.told) H.toast(T('Couldn’t save it. Please try again.'), true); }
  function doLend(b, w) {
    var r = L.lend(b, w, H.today(), val('lib-due'), loans(), loanDays()); if (!r) { H.toast(T('Every copy is on loan.'), true); return false; }
    // One write: the loan, the book's number on loan and the times borrowed (Most borrowed), from the book as the database has it
    S.libraryLend(b.id, r.loan, w.visitor ? 'Lent “' + b.title + '” to a visitor' : '').then(function (loan) {
      H.closeModal(); H.render(); H.toast(T('Lent to {name}', { name: loan.name }));
    }, libFailed);
    return true;
  }

  /* ---------- the library's policy ---------- */
  function readFile(file) {
    return new Promise(function (ok, no) {
      var fr = new FileReader();
      fr.onload = function () { var s = String(fr.result || ''); ok(s.slice(s.indexOf(',') + 1)); };
      fr.onerror = function () { no(fr.error || new Error('read')); };
      fr.readAsDataURL(file);
    });
  }
  function saveAs(name, type, b64) {
    if (window.ChurchHubApp && typeof window.ChurchHubApp.saveFileBase64 === 'function') { window.ChurchHubApp.saveFileBase64(name, type || 'application/octet-stream', b64); return; }
    if (window.ChurchHubApp) { H.toast(T('Please update the Church & Trellis app to download files, or use a browser.'), true); return; }
    var bin = atob(b64), bytes = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([bytes], { type: type || 'application/octet-stream' }));
    a.download = name; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }
  var policyDraft = null;   // the file chosen in the editor: { name, type, data } or null
  function policyDialog() {
    var p = policy || {}; policyDraft = p.name && p.data ? { name: p.name, type: p.type, data: p.data } : null;
    H.modal(H.dialogHead(T('Library policy'), T('Everyone who signs in can read it.')) + '<div class="dlg-body">' +
      '<div class="field"><label for="lib-pol">' + T('Paste the policy here') + '</label>' + (window.RichText ? RichText.tools('lib-pol', fmtWords(), ['b', 'i', 'h', 'ul', 'ol']) : '') + '<textarea id="lib-pol" rows="10" maxlength="' + L.POLICY_MAX + '">' + esc(p.text || '') + '</textarea>' + legend() +
        '<details class="sub" id="lib-pol-prev-box"><summary>' + T('Preview') + '</summary><div id="lib-pol-prev" class="lib-doc" data-own-words>' + L.policyHtml(p.text || '') + '</div></details></div>' +
      '<div class="field"><span>' + T('Or attach a file (PDF, Word or a picture)') + '</span><div class="btns"><label class="btn small">' + T('Choose a file') +
        '<input id="lib-pol-file" type="file" accept=".pdf,.doc,.docx,.txt,.odt,image/*" hidden></label><span id="lib-pol-name" class="muted small"></span>' +
        '<button type="button" class="btn small quiet" id="lib-pol-rm" data-act="library:policynofile" hidden>' + T('Remove the file') + '</button></div></div>' +
      '<p id="lib-pol-err" class="note bad" hidden></p></div>' +
      '<div class="dlg-foot">' + (policy ? '<button class="btn quiet" data-act="library:policydel">' + T('Remove the policy') + '</button>' : '') +
      '<button class="btn" data-act="hub:close">' + T('Cancel') + '</button><button class="btn main" data-act="library:policysave">' + T('Save') + '</button></div>', T('Library policy'));
    showPolicyFile();
    var box = document.getElementById('lib-pol'), prev = document.getElementById('lib-pol-prev');   // the preview follows what is typed
    if (box && prev) box.addEventListener('input', H.pause(function () { prev.innerHTML = L.policyHtml(box.value); }, 200));
    var inp = document.getElementById('lib-pol-file');
    inp.addEventListener('change', function () {
      var f = inp.files && inp.files[0]; inp.value = ''; if (!f) return;
      var err = document.getElementById('lib-pol-err'); err.hidden = true;
      if (/^text\/plain$/.test(f.type) || /\.txt$/i.test(f.name)) {   // plain words: put them in the box, where everyone reads them
        f.text().then(function (t) { var box = document.getElementById('lib-pol'); box.value = String(t).slice(0, L.POLICY_MAX); });
        return;
      }
      if (f.size > POLICY_FILE_MAX) { err.textContent = T('The file is too big (at most 600 KB). Paste the words instead, or make the file smaller.'); err.hidden = false; return; }
      readFile(f).then(function (data) { policyDraft = { name: f.name, type: f.type || 'application/octet-stream', data: data }; showPolicyFile(); });
    });
  }
  function showPolicyFile() {
    var n = document.getElementById('lib-pol-name'), rm = document.getElementById('lib-pol-rm');
    if (n) n.textContent = policyDraft ? policyDraft.name : ''; if (rm) rm.hidden = !policyDraft;
  }
  function loadPolicy() {
    if (policyAsked) return; policyAsked = true;
    S.libraryPolicy().then(function (p) { policy = p && (p.text || p.data) ? p : null; H.render(); }, function () { policy = null; });
  }

  if (typeof document !== 'undefined') {
    var typing = 0;   // with All, the whole list is drawn again for a search: wait for a pause in the typing
    document.addEventListener('input', function (ev) {
      var field = { 'lib-filter-q': 'q', 'lib-filter-title': 'title', 'lib-filter-author': 'author', 'lib-filter-cat': 'cat', 'lib-filter-subcat': 'subcat', 'lib-filter-isbn': 'isbn', 'lib-filter-since': 'since', 'lib-filter-before': 'before' }[ev.target.id];
      if (field) {
        filters[field] = ev.target.value;
        clearTimeout(typing);
        if (field === 'q' && showValue() === 'all') typing = setTimeout(searchAgain, 300); else searchAgain();
      }
      if (ev.target.id === 'lib-report-filter') { reportFilter = ev.target.value; applyReportSearch(); }
    });
    document.addEventListener('toggle', function (ev) { if (ev.target.classList && ev.target.classList.contains('lib-more')) moreFilters = ev.target.open; }, true);
    document.addEventListener('change', function (ev) {
      if (ev.target.id === 'lib-show') { S.pref(showKey(), ev.target.value); searchAgain(); }
      if (ev.target.id === 'lib-show-end') showFromEnd(ev.target.value);
      if (ev.target.id === 'lib-filter-status') chooseStatus(ev.target.value);
      if (ev.target.id === 'lib-sort' && sortFieldsValid(ev.target.value)) reorder(ev.target.value, 1, '#lib-sort');
      if (ev.target.id === 'lib-filter-kind') { filters.kind = ev.target.value; searchAgain(); }
      if (ev.target.id === 'lib-filter-borrower') { filters.borrower = ev.target.value; searchAgain(); }
      if (ev.target.id === 'lib-filter-since' || ev.target.id === 'lib-filter-before') { filters[ev.target.id.slice(11)] = ev.target.value; searchAgain(); }
      if (ev.target.matches && ev.target.matches('[data-lib-select]')) {
        var id = ev.target.getAttribute('data-lib-select');
        if (ev.target.checked) selectedBooks[id] = true; else delete selectedBooks[id];
        updateCoverControls();
      }
    });
  }

  function viewable(type) { return /^(application\/pdf|image\/)/.test(type || ''); }
  function blobUrl(type, b64) { var bin = atob(b64), bytes = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i); return URL.createObjectURL(new Blob([bytes], { type: type })); }
  /* ---------- taking an item out, and putting it back ---------- */
  function removeDialog(b, why) {
    var lent = S.find('loans', function (l) { return l.bookId === b.id; }).length;
    H.modal(H.dialogHead(T('Take out of the library'), b.title) + '<div class="dlg-body"><p class="muted small" style="margin-top:0">' + T('It stays in the reports, and can be put back if it turns up.') + '</p>' +
      '<label class="field req">' + T('Why') + '<select id="lib-why">' + L.REASONS.map(function (r) { return '<option value="' + esc(r) + '"' + (r === why ? ' selected' : '') + '>' + esc(T(r)) + '</option>'; }).join('') + '</select></label>' +
      '<label class="field">' + T('Note') + '<input id="lib-whynote" maxlength="200"></label>' +
      (lent ? '' : '<details class="sub"><summary>' + T('Added by mistake?') + '</summary><p class="small">' + T('Delete it completely, as if it had never been added.') + '</p><button class="btn small quiet" data-act="library:del" data-id="' + esc(b.id) + '">' + H.icon(H.ICON.trash, 16) + T('Delete') + '</button></details>') + '</div>' +
      '<div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Cancel') + '</button><button class="btn main" data-act="library:removesave" data-id="' + esc(b.id) + '">' + T('Take out') + '</button></div>', T('Take out of the library'));
  }
  /* ---------- importing a list (CSV) ---------- */
  var importDraft = null;
  function importDialog() {
    importDraft = null;
    H.modal(H.dialogHead(T('Import a list'), T('A spreadsheet saved as CSV, with a heading on each column: Title (needed), and any of Author, Type, Category, Subcategory, Copies, Shelf, ISBN, Date acquired, How acquired, Donated by, Note. A list you have imported before can be imported again: only new items are added, and details an item was missing (such as a subcategory or ISBN) are filled in. Nothing already filled in is changed.')) + '<div class="dlg-body">' +
      '<div class="btns"><label class="btn">' + T('Choose a file') + '<input id="lib-csv" type="file" accept=".csv,text/csv,text/plain" hidden></label><span id="lib-csv-name" class="muted small"></span></div>' +
      '<div id="lib-csv-plan" class="note" hidden></div><p id="lib-csv-err" class="note bad" hidden></p></div>' +
      '<div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Cancel') + '</button><button class="btn main" id="lib-csv-go" data-act="library:importgo" disabled>' + T('Import') + '</button></div>', T('Import a list'));
    var inp = document.getElementById('lib-csv');
    inp.addEventListener('change', function () {
      var f = inp.files && inp.files[0]; inp.value = ''; if (!f) return;
      document.getElementById('lib-csv-name').textContent = f.name;
      f.text().then(function (txt) {
        var plan = L.importPlan(L.parseCSV(txt), S.list('books'), H.today()), err = document.getElementById('lib-csv-err'), box = document.getElementById('lib-csv-plan'), go = document.getElementById('lib-csv-go');
        err.hidden = true; box.hidden = true; go.disabled = true; importDraft = null;
        if (plan.error) { err.textContent = T('Church & Trellis couldn’t find a Title column. The first row must hold the headings, one of them Title.'); err.hidden = false; return; }
        importDraft = plan;
        var labels = {}; MERGE_FIELDS.forEach(function (f) { labels[f[0]] = T(f[1]); });
        var counts = Object.keys(plan.fills).map(function (k) { return labels[k] + ' × ' + plan.fills[k]; }).join(', ');
        box.innerHTML = '<b>' + esc(TN('{n} new item will be added', '{n} new items will be added', plan.add.length)) + '</b>' +
          (plan.fill.length ? '<br><b>' + esc(TN('{n} item already in the library gets details it was missing', '{n} items already in the library get details they were missing', plan.fill.length)) + '</b><br><span class="small">' + esc(T('Details added: {list}', { list: counts })) + '</span>' +
            '<details class="small"><summary>' + esc(T('See what will be added')) + '</summary><ul>' + plan.fill.map(function (f) { return '<li data-own-words>' + esc(f.title) + ' – ' + esc(f.changes.map(function (k) { return labels[k]; }).join(', ')) + '</li>'; }).join('') + '</ul></details>' : '') +
          (plan.complete ? '<br>' + esc(TN('{n} is already in the library, complete, and will be left out', '{n} are already in the library, complete, and will be left out', plan.complete)) : '') +
          (plan.noTitle ? '<br>' + esc(TN('{n} row has no title and will be left out', '{n} rows have no title and will be left out', plan.noTitle)) : '') +
          (plan.add.length ? '<ul class="small">' + plan.add.slice(0, 5).map(function (b) { return '<li data-own-words>' + esc(b.title + (b.author ? ' – ' + b.author : '') + (b.kind !== 'Book' ? ' (' + T(b.kind) + ')' : '')) + '</li>'; }).join('') + (plan.add.length > 5 ? '<li>…</li>' : '') + '</ul>' : '');
        box.hidden = false; go.disabled = !plan.add.length && !plan.fill.length;
      });
    });
  }
  /* ---------- Library checks: possible duplicates and author names, worked out on this phone from the books the Library has open
   * and saved as one small note (libraryChecks/summary) that Home reads – so Home never fetches the books. Run when the Library
   * is shown after anything changed (an item added, edited, imported, combined, a suggestion dismissed…) and when the note is a week old. ---------- */
  var checkTimer = null;
  function runChecks() {
    checkTimer = null;
    if (!libraryOn() || !librarian() || S.preview() || S.offline() || !S.needed('books')) return;
    var note = S.get('libraryChecks', 'summary'), fresh = L.checkSummary(S.list('books'), ignoredPairs(), new Date().toISOString());
    if (note && L.sameChecks(note, fresh) && !L.checksStale(note)) return;   // nothing changed, and checked this week: nothing to save
    S.put('libraryChecks', Object.assign({ id: 'summary' }, fresh));
  }
  function runChecksSoon() { if (checkTimer) clearTimeout(checkTimer); checkTimer = setTimeout(runChecks, 1500); }
  /** Home's card for librarians: what the last check found, with a tap to the right screen. Reads only the note. */
  function checksCard() {
    if (!libraryOn() || !librarian()) return '';
    var note = S.get('libraryChecks', 'summary'); if (!note) return '';
    var dups = note.duplicateCount || 0, authors = note.authorCount || 0, when = note.checkedAt ? H.fmt(String(note.checkedAt).slice(0, 10), true) : '';
    var rows = (dups ? '<li><a href="#/library/all" data-act="library:openchecks" data-w="duplicates"><span class="dot" style="--c:#2F7A78"></span><span class="grow">' + esc(TN('{n} possible duplicate', '{n} possible duplicates', dups)) + '<small data-own-words>' + esc((note.duplicates || []).slice(0, 2).join('; ')) + '</small></span></a></li>' : '') +
      (authors ? '<li><a href="#/library/all" data-act="library:openchecks" data-w="authors"><span class="dot" style="--c:#2F7A78"></span><span class="grow">' + esc(TN('{n} author spelt more than one way', '{n} authors spelt more than one way', authors)) + '<small data-own-words>' + esc((note.authors || []).slice(0, 2).join('; ')) + '</small></span></a></li>' : '');
    return '<section class="panel lib-checks" id="lib-checks"><h2>' + T('Library checks') + '</h2>' +
      (rows ? '<ul class="todo">' + rows + '</ul>' : '<p class="empty" style="margin:0">' + T('All tidy – no possible duplicates or author names to look at.') + '</p>') +
      '<p class="hint" style="margin:8px 0 0">' + (when ? esc(T('Last checked {date}', { date: when })) + ' · ' : '') + T('Only librarians see this.') + '</p></section>';
  }
  var openAfter = '';   // a screen to open once the books have arrived (from Home's Library checks card)

  /* ---------- reports ---------- */
  var repFrom = '', repTo = '', reportTab = 'onLoan', reportFilter = '';
  function reportDialog() {
    var today = H.today(); repFrom = repFrom || today.slice(0, 4) + '-01-01'; repTo = repTo || today;
    var allBooks = S.list('books'), rep = L.report(allBooks, loans(), repFrom, repTo), byId = {};
    allBooks.forEach(function (b) { byId[b.id] = b; });
    // The book's details under every row (for a loan: the book it is about), not just its title
    var t = function (x) {
      var d = L.bookDetails(x.bookId ? byId[x.bookId] : x), bits = [d.author, d.kind !== 'Book' ? T(d.kind) : '', [d.cat, d.subcat].filter(Boolean).join(' › '), d.isbn ? T('ISBN') + ' ' + d.isbn : '', d.shelf ? T('Shelf {shelf}', { shelf: d.shelf }) : ''].filter(Boolean);
      return '<b data-own-words>' + esc(x.title) + '</b>' + (bits.length ? '<small class="lib-report-detail" data-own-words>' + esc(bits.join(' · ')) + '</small>' : '');
    };
    var dups = L.duplicatesReport(allBooks, ignoredPairs());
    var sections = [
      ['onLoan', 'On Loan', rep.lent, function (l) { return t(l) + '<small>' + esc(H.fmt(l.out, true)) + ' · ' + who(l) + '</small>'; }],
      ['returned', 'Returned', rep.returned, function (l) { return t(l) + '<small>' + esc(H.fmt(l.back, true)) + ' · ' + esc(l.name) + (l.returnNote ? ' · ' + esc(l.returnNote) : '') + '</small>'; }],
      ['lost', 'Lost', rep.lost, function (l) { return t(l) + '<small>' + esc(H.fmt(l.back, true)) + ' · ' + who(l) + '</small>'; }],
      ['acquired', 'Acquired', rep.acquired, function (b) { return t(b) + '<small>' + esc([H.fmt(b.acquired, true), b.how ? T(b.how) : '', b.from].filter(Boolean).join(' · ')) + '</small>'; }],
      ['removed', 'Removed from Library by Librarian', rep.removed, function (b) { return t(b) + '<small>' + esc(H.fmt(b.removed, true) + ' · ' + T(b.why || 'Other') + (b.whyNote ? ' – ' + b.whyNote : '')) + '</small>'; }],
      ['duplicates', 'Duplicates', dups.pairs.map(function (p) { return { pair: p }; }).concat(dups.authors.map(function (g) { return { group: g }; })), duplicateRow]
    ];
    var selected = sections.filter(function (s) { return s[0] === reportTab; })[0] || sections[0];
    reportTab = selected[0];
    var items = selected[2].map(function (x) {
      var book = x.bookId ? byId[x.bookId] || {} : x.pair || x.group ? {} : x;
      var searchable = [x.title, x.author, x.name, x.mobile, x.from, x.how, x.why, x.whyNote, x.returnNote, x.out, x.back, x.acquired, x.removed, book.author, book.cat, book.subcat, book.isbn, book.shelf]
        .concat(x.pair ? [x.pair.first.title, x.pair.first.author, x.pair.first.isbn, x.pair.second.title, x.pair.second.author, x.pair.second.isbn] : [], x.group ? [].concat.apply([], x.group.names.map(function (n) { return [n.name].concat(n.titles); })) : []).filter(Boolean).join(' ').toLowerCase();
      var type = selected[0] === 'removed' ? 'book' : selected[0] === 'acquired' || selected[0] === 'duplicates' ? '' : 'loan';
      return '<div class="item lib-report-row" data-search="' + esc(searchable) + '"><span class="grow">' + selected[3](x) + '</span>' + (type ? rowMenu(x.title || '', [purgeButton(type, x.id)]) : '') + '</div>';
    }).join('');
    H.modal(H.dialogHead(T('Reports'), T('Show library activity between two dates')) + '<div class="dlg-body">' +
      '<div class="two"><label class="field">' + T('From') + '<input type="date" id="lib-rfrom" value="' + esc(repFrom) + '"></label><label class="field">' + T('To') + '<input type="date" id="lib-rto" value="' + esc(repTo) + '"></label></div>' +
      '<div class="btns lib-report-actions"><button class="btn small" data-act="library:reportgo">' + T('Show') + '</button><button class="btn small" data-act="library:reportprint">' + T('Print') + '</button><button class="btn small" data-act="library:reportcsv">' + H.icon(H.ICON.download || H.ICON.check, 16) + T('Download as a spreadsheet') + '</button></div>' +
      '<div id="lib-rep"><div class="lib-tabs" role="tablist" aria-label="' + esc(T('Reports')) + '">' + sections.map(function (s) {
        var active = reportTab === s[0];
        return '<button type="button" class="btn small' + (active ? ' primary' : '') + '" data-act="library:reporttab" data-tab="' + s[0] + '" role="tab" aria-selected="' + active + '">' +
          esc(T(s[1])) + ' <span class="muted small">' + s[2].length + '</span></button>';
      }).join('') + '</div><label class="field lib-report-search">' + T('Search') + '<input id="lib-report-filter" type="search" value="' + esc(reportFilter) + '" autocomplete="off"></label>' +
      '<h3 id="lib-report-heading">' + esc(T(selected[1])) + '</h3>' +
      (selected[0] === 'duplicates' ? '<p class="muted small">' + T('These are not limited by the dates above.') + '</p><div class="btns"><button class="btn small" data-act="library:duplicates">' + T('Find duplicates') + '</button><button class="btn small" data-act="library:authors">' + T('Check author names') + '</button></div>' : '') +
      '<div id="lib-report-items" class="list">' + items + '</div><p class="muted small" id="lib-report-none"' + (items ? ' hidden' : '') + '>' + T('None') + '</p>' +
      '</div></div><div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Close') + '</button></div>', T('Reports'), true);
    applyReportSearch();
  }
  /** One row of the Duplicates report: a possible pair (both items with their details), or an author spelt several ways (with the titles). */
  function duplicateRow(x) {
    var one = function (b) {
      var d = L.bookDetails(b), bits = [d.author, [d.cat, d.subcat].filter(Boolean).join(' › '), d.isbn ? T('ISBN') + ' ' + d.isbn : '', d.shelf ? T('Shelf {shelf}', { shelf: d.shelf }) : '', TN('{n} copy', '{n} copies', Math.max(1, +b.copies || 1))].filter(Boolean);
      return '<b data-own-words>' + esc(b.title) + '</b><small class="lib-report-detail" data-own-words>' + esc(bits.join(' · ')) + '</small>';
    };
    if (x.pair) return '<span class="lib-dup-row"><span>' + one(x.pair.first) + '</span><span class="muted" aria-hidden="true">≈</span><span>' + one(x.pair.second) + '</span></span>';
    return '<b>' + esc(T('Authors spelt more than one way')) + '</b>' + x.group.names.map(function (n) {
      return '<small data-own-words><b>' + esc(n.name) + '</b> (' + n.count + '): ' + esc(n.titles.slice(0, 5).join('; ') + (n.titles.length > 5 ? '; …' : '')) + '</small>'; }).join('');
  }
  function ignoredPairs() { return S.list('libraryDuplicateIgnores').map(function (x) { return x.pair; }); }
  function readDates() { var f = val('lib-rfrom'), t = val('lib-rto'); if (f) repFrom = f; if (t) repTo = t; if (repFrom > repTo) { var x = repFrom; repFrom = repTo; repTo = x; } }
  function applyReportSearch() {
    var shown = 0, q = reportFilter.trim().toLowerCase();
    [].forEach.call(document.querySelectorAll('#lib-report-items .lib-report-row'), function (row) {
      row.hidden = !!q && row.dataset.search.indexOf(q) < 0; if (!row.hidden) shown++;
    });
    var none = document.getElementById('lib-report-none'); if (none) none.hidden = shown > 0;
  }
  function printReport() {
    var rows = [].slice.call(document.querySelectorAll('#lib-report-items .lib-report-row:not([hidden])'));
    var title = document.getElementById('lib-report-heading');
    var box = document.getElementById('print-only') || document.body.appendChild(Object.assign(document.createElement('div'), { id: 'print-only' }));
    box.className = 'app'; box.innerHTML = '<h1>' + esc(T('Reports')) + ' · ' + esc(title ? title.textContent : '') + '</h1><p>' + esc(H.fmt(repFrom, true) + ' – ' + H.fmt(repTo, true)) + '</p><section class="panel"><div class="list">' +
      rows.map(function (r) { return '<div class="item">' + r.innerHTML + '</div>'; }).join('') + '</div></section>';
    document.documentElement.classList.add('printing');
    var done = function () { document.documentElement.classList.remove('printing'); box.innerHTML = ''; window.removeEventListener('afterprint', done); };
    window.addEventListener('afterprint', done, { once: true });
    try { S.audit('Prepared the library report for printing ' + repFrom + ' to ' + repTo, 'loans'); window.print(); }
    catch (e) { done(); console.error(e); H.toast(T('Printing works best from a computer.'), true); }
  }
  function policyReader() {
    if (!policy || !policy.text) return;
    H.modal(H.dialogHead(T('Library policy')) + '<div class="dlg-body"><article class="lib-doc" data-own-words>' + L.policyHtml(policy.text) + '</article></div>' +
      '<div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Close') + '</button></div>', T('Library policy'));
  }

  function needsLibrarianReview() {
    var st = S.settings() || {};
    return !!(st.librarianIds || []).length && L.librarianReviewDue(st.librarianReviewedAt);
  }
  function librarianReviewDialog() {
    if (!administrator()) return;
    var ids = ((S.settings() || {}).librarianIds || []).slice(), names = ids.map(function (id) {
      var p = S.get('people', id); return p ? H.name(p) : T('Someone');
    });
    H.modal(H.dialogHead(T('Review the librarians'), T('Please check that everyone listed is still serving as a librarian.')) +
      '<div class="dlg-body"><ul class="small">' + names.map(function (name) { return '<li>' + esc(name) + '</li>'; }).join('') + '</ul></div>' +
      '<div class="dlg-foot"><button class="btn" data-act="library:reviewedit">' + T('Edit / Remove Librarians') + '</button>' +
      '<button class="btn main" data-act="library:reviewconfirm">' + T('Confirm All Still Active') + '</button></div>', T('Review the librarians'));
  }
  function libsDialog() {
    var ids = ((S.settings() || {}).librarianIds || []).slice(), finder = window.CareUI && CareUI.finder;
    H.modal(H.dialogHead(T('Librarians'), T('Librarians can manage the library. Administrators always can.')) + '<div class="dlg-body">' +
      (ids.length ? '<div class="list">' + ids.slice().sort(function (a, b) { return H.byName(S.get('people', a), S.get('people', b)); }).map(function (id) {
        var p = S.get('people', id), name = p ? H.name(p) : T('Someone');
        return '<div class="item">' + (p ? H.avatar(p, 32) : '') + '<span class="grow">' + (p ? '<a class="name-chip" href="#/people/p/' + esc(p.id) + '" data-act="hub:close">' + esc(H.name(p)) + '</a>' : '<b>' + esc(name) + '</b>') + '</span><button class="icon-btn ghost" data-act="library:libout" data-id="' + esc(id) + '" aria-label="' + esc(T('Take {name} out', { name: name })) + '" title="' + esc(T('Delete')) + '">' + H.icon(H.ICON.x, 16) + '</button></div>';
      }).join('') + '</div>' : '<p class="muted small">' + T('No one yet.') + '</p>') +
      (finder ? '<div style="margin-top:10px">' + finder('lib-libs', everyone().filter(function (p) { return ids.indexOf(p.id) < 0 && p.familyRole !== 'child'; }), 'library:libadd', {}, libNote, T('Add someone: type part of their name')) + '</div>' : '') + '</div>' +
      '<div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Close') + '</button></div>', T('Librarians'));
  }
  /** Librarians sign in to lend and return: someone who can't sign in yet is given Basic access when chosen (if the chooser may give access). */
  function signsIn(p) { return !!p && !!p.email && !!p.appRole && p.appRole !== 'none'; }
  function givesAccess() { return H.can('*') || H.can('access.manage'); }
  function libNote(p) {
    if (signsIn(p)) return '';
    return !p.email ? T('No email address yet – add one on their page first, so they can sign in') : givesAccess() ? T('Can’t sign in yet – choosing them gives Basic access') : T('Can’t sign in yet – ask an Administrator to give them Basic access');
  }
  function setLibs(ids, why) { S.setLibrarians(ids, why); librarianReviewShown = true; libsDialog(); }

  // What the stars and reviews screens need from this page
  RV.ctx.librarian = librarian; RV.ctx.head = pageHead; RV.ctx.tabs = sectionTabs; RV.ctx.titleLink = titleLink;
  RV.ctx.open = function (id, fresh) { var b = S.get('books', id); if (b) bookInfoDialog(b, fresh); };
  // The catalogue is moved onto pages by itself the first time an Administrator opens the Library: say so (or say nothing changed)
  S.onLibraryPages(function (x) {
    if (!S.isAdmin()) return;
    if (x.kind === 'moved') { H.toast(T('The Library’s catalogue is now on {pages} pages, so it opens with much less data. Nothing else has changed.', { pages: x.pages })); H.render(); }   // drawn again: the new buttons appear
    else if (x.kind === 'failed') H.toast(T('Nothing has changed – the Library works as before.'), true);
  });
  H.register({
    id: 'library', name: 'Library', desc: 'The church’s library – see what is in, and what you have borrowed', icon: BOOKS, tint: '#2F7A78', optIn: true,
    show: function () { return H.isOn('library') || (H.isOn('archive') && ArchiveUI.mayOpenAny()); },
    render: function (parts) { return page(parts); },
    after: function (parts) {
      if ((parts || [])[0] === 'archives' || !libraryOn()) { ArchiveUI.after(); return; }
      if ((parts || [])[0] === 'reviews' && librarian()) { RV.tabAfter(); return; }
      if (!librarian()) filters.borrower = '';
      applySearch(); updateCoverControls(); loadCovers(); loadPolicy();
      if (H.isOn('archive')) setTimeout(ArchiveUI.noteShared, 0);
      if (openAfter && librarian() && S.needed('books')) { var go = openAfter; openAfter = ''; if (go === 'duplicates') duplicateDialog(); else authorsDialog(); }
      runChecksSoon();
      if (administrator() && needsLibrarianReview() && !librarianReviewShown) {
        librarianReviewShown = true; librarianReviewDialog();
      }
      if (librarian()) S.borrowsCheck(loans());   // no item counts fewer times borrowed than its loans on record (fills the counts on the first day) – before old loans go
      if (!tidied && librarian() && !S.preview() && !S.offline()) { tidied = true; L.stale(loans(), H.today()).forEach(function (l) { S.remove('loans', l.id); }); }   // returned more than a year ago
    },
    homeCard: checksCard, homeOrder: 60,
    badge: function () { return librarian() ? loans().filter(L.isPending).length : 0; },
    stat: function () { var u = me(); return librarian() ? TN('{n} on loan', '{n} on loan', L.onLoan(loans()).length) : u && L.mine(loans(), u.id).length ? TN('{n} item', '{n} items', L.mine(loans(), u.id).length) : ''; },
    todos: function (u) {
      var activeLoans = L.onLoan(loans()).filter(function (l) { return !L.isPending(l); });
      var late = librarian() ? activeLoans.filter(function (l) { return L.overdue(l, H.today()); }).length : 0, mine = u ? L.mine(loans(), u.id).filter(function (l) { return !L.isPending(l) && L.overdue(l, H.today()); }) : [];
      var out = [], pending = librarian() ? loans().filter(L.isPending).length : 0, dueNow = librarian() ? activeLoans.filter(function (l) { return L.remindDue(l, H.today()); }).length : 0;
      var long = u ? L.mine(loans(), u.id).filter(function (l) { return !L.isPending(l) && L.daysOut(l, H.today()) >= L.REMIND_DAYS && !L.overdue(l, H.today()); }) : [];
      if (administrator() && needsLibrarianReview()) out.push({ text: T('Please review who is still a librarian'), href: '#/library/all', tag: T('Librarians'), priority: true });
      if (pending) out.push({ text: TN('{n} checkout request needs verification', '{n} checkout requests need verification', pending), href: '#/library/all', tag: T('Pending Verifications'), priority: true });
      if (late) out.push({ text: TN('{n} library item is overdue', '{n} library items are overdue', late), href: '#/library/all', tag: T('Library') });
      else if (mine.length) out.push({ text: T('Please return “{title}” to the church library', { title: mine[0].title }), href: '#/library/borrowed', tag: T('Library'), mine: true });
      if (dueNow) out.push({ text: TN('{n} borrower is due a friendly reminder', '{n} borrowers are due a friendly reminder', dueNow), href: '#/library/all', tag: T('Library') });
      long.slice(0, 2).forEach(function (l) { out.push({ text: T('Friendly reminder: you have had “{title}” from the church library for {n} days', { title: l.title, n: L.daysOut(l, H.today()) }), href: '#/library/borrowed', tag: T('Library'), mine: true }); });
      return out;
    },
    actions: Object.assign({
      section: function (el) {
        var section = el.dataset.section;
        if (section === 'archives' && H.isOn('archive')) H.go('library/archives');
        else if (section === 'borrowed') H.go('library/borrowed');
        else if (section === 'library' && libraryOn()) H.go('library/all');
        else if (section === 'reviews' && libraryOn() && librarian()) { RV.resetTab(); H.go('library/reviews'); }
      },
      add: function () { if (librarian()) form({}); },
      period: function () { if (S.isAdmin()) { periodPick = loanDays(); periodDialog(); } },
      periodpick: function (el) {
        periodPick = +el.dataset.n;
        [].forEach.call(document.querySelectorAll('#modal .lib-periods button'), function (b) { var on = b === el; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
      },
      periodsave: function () {
        if (!S.isAdmin() || !periodPick) return;
        if (periodPick !== loanDays()) S.setSettings({ libraryLoanDays: periodPick }, 'Library: the loan period was set to ' + periodPick + ' days');
        H.closeModal(); H.render(); H.toast(T('Saved'));
      },
      edit: function (el) { var b = S.get('books', el.dataset.id); if (b && librarian()) form(b); },
      coverrm: function () { newCover = ''; var el = document.getElementById('lib-cover-now'); if (el) el.innerHTML = '<span class="muted small">' + T('No picture yet.') + '</span>'; var rm = document.getElementById('lib-cover-rm'); if (rm) rm.hidden = true; },
      save: function (el) {
        if (!librarian()) return;
        var old = el.dataset.id ? S.get('books', el.dataset.id) : null;
        if (!val('lib-title')) { H.toast(T('Give it a title'), true); return; }
        var b = L.book({ id: old && old.id, createdAt: old && old.createdAt, cover: old && old.cover, repairing: old && old.repairing, kind: val('lib-kind'), title: val('lib-title'), author: val('lib-author'), cat: val('lib-cat'), subcat: val('lib-subcat'), copies: val('lib-copies'), how: val('lib-how'), acquired: val('lib-acq'), from: val('lib-from'), shelf: val('lib-shelf'), isbn: val('lib-isbn'), note: val('lib-note'), summary: val('lib-summary') });
        b.out = old ? L.outCount(old, loans()) : 0; if (b.copies < b.out) b.copies = b.out;   // never fewer copies than are out
        if (!b.id) delete b.id;
        var saved = S.put('books', b, old ? '' : 'Added “' + b.title + '” to the library' + (b.how ? ' (' + b.how + (b.from ? ', ' + b.from : '') + ')' : ''));
        if (newCover !== undefined && (newCover || saved.cover)) S.setCover(saved.id, newCover);
        newCover = undefined;
        H.closeModal(); H.render(); H.toast(T('Saved'));
        if (!old && !saved.summary && S.aiReady()) approveDialog(saved);
      },
      summaryok: function (el) {
        var b = S.get('books', el.dataset.id), words = val('lib-sum'); if (!b || !librarian()) return;
        if (!words) { H.toast(T('Type a summary, or tap Skip.'), true); return; }
        S.put('books', L.book(Object.assign({}, b, { summary: words, summaryAi: false })));
        H.closeModal(); H.render(); H.toast(T('Saved'));
      },
      summaries: function () { summariesDialog(); },
      summariesgo: function () { runSummaries(); },
      authors: function () { authorsDialog(); },
      cataloguecheck: function () { if (librarian()) pagesDialog('check'); },
      cataloguego: function (el) {
        if (!librarian()) return;
        el.disabled = true; el.textContent = T('Checking…');
        S.libraryCatalogueCheck(true).then(function (r) {
          H.closeModal();
          if (!r) { H.toast(T('Couldn’t check the catalogue just now. Check that you are online and try again.'), true); return; }
          var n = (r.added || 0) + (r.fixed || 0) + (r.dropped || 0);
          H.toast(n ? T('Catalogue checked: {added} added, {fixed} put right, {dropped} removed.', { added: r.added || 0, fixed: r.fixed || 0, dropped: r.dropped || 0 }) : T('The catalogue is already right.'));
        }, function (e) { H.closeModal(); libFailed(e); });
      },
      pagesoff: function () { if (S.isAdmin()) pagesDialog('off'); },
      pageson: function () { if (S.isAdmin()) pagesDialog('on'); },
      pagesgo: function (el) {
        if (!S.isAdmin()) return;
        var turnOn = el.dataset.way === 'on';
        el.disabled = true; el.textContent = T('One moment…');
        (turnOn ? S.libraryPagesBuild() : S.libraryPagesOff()).then(function (r) {
          H.closeModal(); H.render();
          if (turnOn && !(r && r.ok)) H.toast(T('Nothing has changed – the Library works as before.'), true);
          else H.toast(turnOn ? T('The catalogue is back on pages, so the Library opens with much less data.') : T('Done. Each phone loads the Library the old way the next time it opens it.'));
        }, function (e) { H.closeModal(); libFailed(e); });
      },
      authoruse: function (el) {
        if (!librarian()) return;
        var g = authorsFound().filter(function (x) { return x.key === el.dataset.key; })[0]; if (!g) return;
        var wrong = g.names.map(function (n) { return n.name; }).filter(function (n) { return n !== el.dataset.name; });
        var fixed = S.list('books').filter(function (b) { return wrong.indexOf(String(b.author || '').trim()) >= 0; }).map(function (b) { return L.book(Object.assign({}, b, { author: el.dataset.name })); });
        S.booksPatch(fixed, 'Standardised an author’s name in the library').catch(libFailed);
        H.render(); authorsDialog();
      },
      authorignore: function (el) {
        if (!librarian()) return;
        S.put('libraryDuplicateIgnores', { id: el.dataset.key, pair: el.dataset.key });
        authorsDialog();
      },
      del: function (el) {
        var b = S.get('books', el.dataset.id); if (!b || !librarian()) return;
        if (L.outCount(b, loans())) { H.toast(T('This is on loan – it can’t be deleted until it is returned.'), true); return; }
        purgeDialog('book', b);
      },
      purge: function (el) {
        if (!librarian()) return;
        var type = el.dataset.kind, record = type === 'book' ? S.get('books', el.dataset.id) : type === 'loan' ? S.get('loans', el.dataset.id) : null;
        if (record) purgeDialog(type, record);
      },
      purgeconfirm: function (el) {
        if (!librarian()) return;
        var type = el.dataset.kind, id = el.dataset.id;
        if (type === 'loan') {
          var l = S.get('loans', id); if (!l) return;
          S.libraryLoanPurge(l.id, 'Purged library loan record for “' + l.title + '”').then(function () { H.render(); }, libFailed);   // a loan still out gives its copy back, in the same write
        } else if (type === 'book') {
          var item = S.get('books', id); if (!item) return;
          if (loans().some(function (x) { return x.bookId === item.id && L.isOut(x); })) {
            H.toast(T('This is on loan. Mark it as returned or lost first.'), true); return;
          }
          S.find('loans', function (x) { return x.bookId === item.id; }).forEach(function (x) { S.remove('loans', x.id); });
          S.remove('books', item.id, 'Purged “' + item.title + '” and its library history');
          S.reviewsDropBook(item.id);                                                     // its reviews go with it
        } else return;
        H.closeModal(); H.render(); H.toast(T('Deleted'));
      },
      remove: function (el) {
        var b = S.get('books', el.dataset.id); if (!b || !librarian()) return;
        if (L.outCount(b, loans())) { H.toast(T('This is on loan. Mark it as returned or lost first.'), true); return; }
        removeDialog(b);
      },
      removesave: function (el) {
        var b = S.get('books', el.dataset.id); if (!b || !librarian()) return;
        var x = L.removeItem(b, val('lib-why'), val('lib-whynote'), H.today());
        S.put('books', x, 'Took “' + b.title + '” out of the library (' + x.why + ')'); H.closeModal(); H.render(); H.toast(T('Removed from Library by Librarian'));
      },
      putback: function (el) {
        var b = S.get('books', el.dataset.id); if (!b || !librarian()) return;
        S.put('books', L.restore(b), 'Put “' + b.title + '” back in the library'); H.render(); H.toast(T('Back in the library'));
      },
      repair: function (el) {
        var b = S.get('books', el.dataset.id); if (!b || !librarian()) return;
        if (!b.repairing && L.outCount(b, loans())) { H.toast(T('Return every copy before marking this item for repair.'), true); return; }
        var repairing = !b.repairing || !!b.damaged;   // a damaged item is sent for repair
        S.put('books', L.repair(b, repairing), (repairing ? 'Marked “' + b.title + '” as being repaired' : 'Returned “' + b.title + '” from repair'));
        H.render(); H.toast(T(repairing ? 'Marked as being repaired' : 'Back from repair'));
      },
      damage: function (el) {
        var b = S.get('books', el.dataset.id); if (!b || !librarian()) return;
        if (!b.damaged && L.outCount(b, loans())) { H.toast(T('Return every copy before marking this item for repair.'), true); return; }
        var damaged = !b.damaged;
        S.put('books', L.damage(b, damaged), (damaged ? 'Marked “' + b.title + '” as damaged' : 'Put “' + b.title + '” back on the shelf'));
        H.render(); H.toast(T(damaged ? 'Marked as damaged' : 'Back on the shelf'));
      },
      withdraw: function (el) {
        var b = S.get('books', el.dataset.id); if (!b || !librarian()) return;
        if (L.outCount(b, loans())) { H.toast(T('This is on loan. Mark it as returned or lost first.'), true); return; }
        removeDialog(b, 'Withdrawn');
      },
      lost: function (el) {
        var l = S.get('loans', el.dataset.id); if (!l || !librarian()) return;
        if (!H.confirmBtn(el, T('Lost?'))) return;
        S.libraryLost(l.id, 'Marked “' + l.title + '” as lost (lent to ' + l.name + ')').then(function () { H.render(); H.toast(T('Marked as lost')); }, libFailed);
      },
      import: function () { if (librarian()) importDialog(); },
      importgo: function () {
        if (!librarian() || !importDraft || (!importDraft.add.length && !importDraft.fill.length)) return;
        var n = importDraft.add.length, f = importDraft.fill.length;
        var fills = importDraft.fill.map(function (x) { var now = S.get('books', x.id); return now && L.book(Object.assign({}, now, x.changes.reduce(function (o, k) { if (!String(now[k] || '').trim()) o[k] = x.book[k]; return o; }, {}))); }).filter(Boolean);   // only what is still blank
        // In batches: up to 400 items, and one write for each catalogue page, at a time
        S.booksPatch(importDraft.add.concat(fills), 'Imported ' + n + ' items into the library from a spreadsheet' + (f ? ' and added missing details to ' + f + ' items' : '')).catch(libFailed);
        importDraft = null; H.closeModal(); H.render();
        H.toast(n && f ? T('{a} added, {b} updated', { a: n, b: f }) : n ? TN('{n} item added', '{n} items added', n) : TN('{n} item updated', '{n} items updated', f));
      },
      coversselected: function () { runCoverBatch('selected'); },
      coversall: function () { runCoverBatch('all'); },
      coversmissing: function () { runCoverBatch('missing'); },
      coversselectmissing: function () {
        if (!librarian()) return;
        selectedBooks = {};
        S.list('books').forEach(function (b) { if (L.inLibrary(b) && (b.kind || 'Book') === 'Book' && !b.cover) selectedBooks[b.id] = true; });
        selecting = true; H.render(); updateCoverControls();
      },
      selectdone: function () { selecting = false; selectedBooks = {}; H.render(); },
      coversclose: function () { coverBatchRunning = false; coverBatch = null; H.closeModal(); },
      coversave: function (el) { saveBatchCover(el.dataset.id); },
      coveranother: function (el) { anotherCover(el.dataset.id); },
      coverfind: function (el) { runCoverBatch('one', el.dataset.id); },
      coversearch: function () { formCoverSearch(); },
      coverpick: function (el) { var d = formChoices[+el.dataset.i]; if (librarian() && d) { newCover = d; coverPreview(formBook); } },
      coverssaveall: function () {
        if (!librarian() || !coverBatch) return;
        var batch = coverBatch, found = batch.filter(function (x) { return x.data && !x.saved; });
        if (!found.length) return;
        var show = function (progress) { if (coverBatch !== batch) return; batch.progress = progress; coverBatchDialog(); };
        found.forEach(function (x) { x.status = T('Saving…'); }); show(T('Saving…'));
        // Each picture in its own record, then every item's cover stamp together (one write per catalogue page)
        S.setCovers(found.map(function (x) { return { id: x.book.id, data: x.data }; }), 'Saved ' + found.length + ' book covers').then(function (ids) {
          found.forEach(function (x) { if (ids.indexOf(x.book.id) < 0) return; x.saved = true; x.status = T('Saved'); coverCache[x.book.id + '|' + (S.get('books', x.book.id) || {}).cover] = x.data; });
          show(T('Saved'));
        }, function (error) {
          console.error(error); found.forEach(function (x) { if (!x.saved) x.status = T('Couldn’t save it. Please try again.'); });
          show(T('Couldn’t save it. Please try again.'));
        });
      },
      report: function () { if (librarian()) reportDialog(); },
      timeline: function () { if (librarian()) timelineDialog(); },
      month: function (el) { if (librarian()) monthList(el.dataset.k); },
      reportgo: function () { if (!librarian()) return; readDates(); reportDialog(); },
      reporttab: function (el) {
        if (!librarian() || ['onLoan', 'returned', 'lost', 'acquired', 'removed', 'duplicates'].indexOf(el.dataset.tab) < 0) return;
        reportTab = el.dataset.tab; reportDialog();
      },
      reportprint: function () { if (librarian()) printReport(); },
      reportcsv: function () {
        if (!librarian()) return; readDates();
        var names = {}; ['Lent', 'Returned', 'Lost', 'Acquired', 'Removed', 'On Loan', 'Visitor', 'Due', 'Book', 'Other', 'Note'].concat(L.KINDS, L.HOW, L.REASONS).forEach(function (k) { names[k] = T(k); });
        var q = reportFilter.trim().toLowerCase(), rows;
        if (reportTab === 'duplicates') {   // not by date: what is still to be looked at now
          ['Possible duplicate', 'Author spelling'].forEach(function (k) { names[k] = T(k); });
          rows = L.duplicateRows(L.duplicatesReport(S.list('books'), ignoredPairs()), names);
          rows = [rows[0]].concat(rows.slice(1).filter(function (row) { return !q || row.join(' ').toLowerCase().indexOf(q) >= 0; }));
          rows[0] = [T('What'), T('Group'), T('Title'), T('Author'), T('What it is'), T('Category'), T('Subcategory'), T('ISBN'), T('Shelf'), T('Copies')];
          H.download('library-duplicates-' + H.today() + '.csv', '\uFEFF' + L.csv(rows), 'text/csv');
          return;
        }
        var rep = L.report(S.list('books'), loans(), repFrom, repTo); rows = L.reportRows(rep, names, S.list('books'));
        var section = { onLoan: 'On Loan', returned: 'Returned', lost: 'Lost', acquired: 'Acquired', removed: 'Removed' }[reportTab];
        rows = [rows[0]].concat(rows.slice(1).filter(function (row) { return row[0] === T(section) && (!q || row.join(' ').toLowerCase().indexOf(q) >= 0); }));
        rows[0] = [T('What'), T('Date'), T('Title'), T('What it is'), T('Who'), T('Detail'), T('Author'), T('Category'), T('Subcategory'), T('ISBN'), T('Shelf')];
        H.download('library-' + reportTab + '-' + repFrom + '-to-' + repTo + '.csv', '\uFEFF' + L.csv(rows), 'text/csv');
        S.audit('Downloaded the library ' + reportTab + ' report ' + repFrom + ' to ' + repTo, 'loans');
      },
      policyread: function () { policyReader(); },
      policyopen: function () {
        if (!policy || !policy.data) return;
        if (window.ChurchHubApp) { saveAs(policy.name, policy.type, policy.data); return; }
        var w = window.open(blobUrl(policy.type, policy.data), '_blank', 'noopener'); if (!w) saveAs(policy.name, policy.type, policy.data);
      },
      lend: function (el) { var b = S.get('books', el.dataset.id); if (b && librarian()) lendDialog(b); },
      sortdir: function () { reorder(sortKey, -sortDir, '[data-act="library:sortdir"]'); },
      more: showMore,
      filterclear: function (el) {
        var key = el.dataset.k, input = document.getElementById('lib-filter-' + key);
        filters[key] = '';
        if (input) input.value = '';
        searchAgain();
      },
      filtersclear: function () {
        Object.keys(filters).forEach(function (key) { filters[key] = ''; });
        ['q', 'kind', 'title', 'author', 'cat', 'subcat', 'isbn', 'borrower', 'since', 'before'].forEach(function (key) {
          var input = document.getElementById('lib-filter-' + key);
          if (input) input.value = '';
        });
        searchAgain();
      },
      remind: function (el) {
        var l = S.get('loans', el.dataset.id); if (!l || !librarian()) return;
        var app = !!l.personId, num = l.mobile ? L.intl(l.mobile, (Countries.church(S.settings()) || {}).dial) : '';
        H.modal(H.dialogHead(T('Send a reminder'), l.title + ' · ' + l.name) + '<div class="dlg-body">' +
          '<p class="muted small" style="margin-top:0">' + esc(held(l)) + (l.reminded ? ' · ' + esc(T('Reminded {date}', { date: H.fmt(l.reminded, true) })) : '') + '</p>' +
          '<label class="field">' + T('Message') + '<textarea id="lib-rem" rows="5" maxlength="600">' + esc(reminderText(l)) + '</textarea></label>' +
          (app ? '<p class="hint">' + T('They also see it in Church & Trellis, on their To do list and the Library page.') + '</p>' : '') + '</div>' +
          '<div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Cancel') + '</button>' +
          (num ? '<button class="btn" data-act="library:remindsend" data-how="sms" data-id="' + esc(l.id) + '">' + T('By SMS') + '</button><button class="btn main" data-act="library:remindsend" data-how="wa" data-id="' + esc(l.id) + '">' + T('By WhatsApp') + '</button>' : '') +
          (app ? '<button class="btn' + (num ? '' : ' save') + '" data-act="library:remindsend" data-how="app" data-id="' + esc(l.id) + '">' + T('In Church & Trellis only') + '</button>' : '') + '</div>', T('Send a reminder'));
      },
      remindsend: function (el) {
        var l = S.get('loans', el.dataset.id); if (!l || !librarian()) return;
        var text = val('lib-rem') || reminderText(l), num = L.intl(l.mobile, (Countries.church(S.settings()) || {}).dial), how = el.dataset.how;
        var x = JSON.parse(JSON.stringify(l)); x.reminded = H.today();
        S.put('loans', x, 'Sent a library reminder (' + (how === 'wa' ? 'WhatsApp' : how === 'sms' ? 'SMS' : 'in the app') + ') about “' + l.title + '”');
        if (how === 'wa') window.open('https://wa.me/' + num + '?text=' + encodeURIComponent(text), '_blank', 'noopener');
        else if (how === 'sms') location.href = 'sms:' + (l.mobile || '').replace(/[^\d+]/g, '') + '?body=' + encodeURIComponent(text);
        H.closeModal(); H.render(); H.toast(T('Reminder sent'));
      },
      lendto: function (el) {
        var b = S.get('books', el.dataset.b), p = S.get('people', el.dataset.id); if (!b || !librarian()) return;
        if (!p) { H.toast(T('Choose someone to add'), true); return; }
        var typed = val('lib-mob'), w = L.borrower(p, { mobile: typed });
        if (w.error) { if (document.getElementById('lib-mob')) lendErr('mobile'); else lendDialog(b, { person: p }); return; }
        var keep = typed && !p.mobile && document.getElementById('lib-mob-save') && document.getElementById('lib-mob-save').checked && H.can('people.edit');
        if (doLend(b, w) && keep) { var x = JSON.parse(JSON.stringify(p)); x.mobile = w.mobile; S.put('people', x, 'Added a mobile number for ' + H.name(p) + ' (lending from the library)'); }
      },
      lendvisitor: function (el) {
        var b = S.get('books', el.dataset.b); if (!b || !librarian()) return;
        var w = L.borrower(null, { name: val('lib-vname'), mobile: val('lib-vmob') });
        if (w.error) { lendErr(w.error); return; }
        doLend(b, w);
      },
      back: function (el) {
        var l = S.get('loans', el.dataset.id); if (!l || !librarian()) return;
        returnDialog(l);
      },
      backsave: function (el) {
        var l = S.get('loans', el.dataset.id); if (!l || !librarian()) return;
        var hurt = document.getElementById('lib-backdamaged'), damaged = !!(hurt && hurt.checked);   // damaged: off the shelf until it is seen to
        S.libraryReturn(l.id, val('lib-backnote'), damaged, damaged ? 'Marked “' + l.title + '” as damaged when it came back' : '').then(function () {
          H.closeModal(); H.render(); H.toast(T('Marked as returned'));
        }, libFailed);
      },
      policy: function () { if (writesPolicy()) policyDialog(); },
      policynofile: function () { policyDraft = null; showPolicyFile(); },
      policysave: function () {
        if (!writesPolicy()) return;
        var p = L.policy(Object.assign({ text: document.getElementById('lib-pol').value }, policyDraft || {}));
        if (!p.text && !p.data) { var e = document.getElementById('lib-pol-err'); e.textContent = T('Paste the policy, or choose a file.'); e.hidden = false; return; }
        H.busy(T('Saving…'), function () { return S.setLibraryPolicy(p, policy ? 'Changed the library policy' : 'Added the library policy'); })
          .then(function () { policy = p; H.closeModal(); H.render(); H.toast(T('Saved')); }, function (e) { console.error(e); H.toast(T('Couldn’t save it. Please try again.'), true); });
      },
      policydel: function (el) {
        if (!writesPolicy() || !H.confirmBtn(el, T('Remove the policy') + '?')) return;
        S.setLibraryPolicy(null, 'Removed the library policy').then(function () { policy = null; H.closeModal(); H.render(); H.toast(T('Deleted')); });
      },
      policyfile: function () { if (policy && policy.data) saveAs(policy.name, policy.type, policy.data); },
      duplicates: function () { if (librarian()) duplicateDialog(); },
      openchecks: function (el) { if (librarian() && (el.dataset.w === 'duplicates' || el.dataset.w === 'authors')) openAfter = el.dataset.w; },   // from Home's Library checks card: the link goes to the Library; this opens the screen once the books are there
      duplicateedit: function (el) { if (librarian()) duplicateEditDialog(el.dataset.key); },
      duplicateignore: function (el) {
        if (!librarian()) return;
        S.put('libraryDuplicateIgnores', { id: el.dataset.key, pair: el.dataset.key }, 'Dismissed a suggested library duplicate');
        duplicateDialog();
      },
      duplicatesave: function (el) {
        if (!librarian()) return;
        var pair = L.duplicatePairs(S.list('books')).filter(function (x) { return x.key === el.dataset.key; })[0];
        if (!pair) return;
        var title = val('lib-dup-title');
        if (!title) { H.toast(T('Give it a title'), true); return; }
        S.booksPatch([pair.first, pair.second].map(function (old) {
          return L.book(Object.assign({}, old, { title: title, author: val('lib-dup-author'), kind: val('lib-dup-kind'), cat: val('lib-dup-cat'), subcat: val('lib-dup-subcat'), isbn: val('lib-dup-isbn') }));
        })).catch(libFailed);
        S.put('libraryDuplicateIgnores', { id: 'same:' + pair.key, pair: 'same:' + pair.key }, 'Standardized a suggested library duplicate');
        H.closeModal(); H.render(); H.toast(T('The details now match'));
      },
      duplicatesame: function (el) { mergeDialog(el.dataset.key); },
      duplicatemerge: function (el) {
        if (!librarian() || S.preview()) return;
        var pair = L.duplicatePairs(S.list('books')).filter(function (x) { return x.key === el.dataset.key; })[0]; if (!pair) { duplicateDialog(); return; }
        var m = L.merge(pair.first, pair.second, loans(), H.today(), S.libraryStats());   // keeps the rated one; m.reviewsHidden: reviews that will no longer show
        // Both items in one write (the kept one first in it), never their numbers on loan: those move with the loans, below
        var both = S.booksPatch([m.keep, L.book(m.removed)], 'Combined two library items into one: “' + m.keep.title + '”');
        m.loans.forEach(function (l) { S.put('loans', l); });
        both.then(function () { return S.libraryOutSync([m.keep.id, m.removed.id]); }).catch(libFailed);   // each one's number on loan, from its loans
        S.borrowsFix(m.counts);                                                            // the times borrowed of both, added together
        H.render(); H.toast(T('Combined into one item')); duplicateDialog();
      },
      bookinfo: function (el) { var b = S.get('books', el.dataset.id); if (b) bookInfoDialog(b); },
      request: function (el) { var b = S.get('books', el.dataset.id); if (b && !librarian()) requestDialog(b); },
      asklibs: function () { if (mayMessageLibrarians()) askLibrariansDialog(); },
      asklibssend: function () { askLibrariansSend(); },
      requestsubmit: function (el) {
        var b = S.get('books', el.dataset.id), u = me(), p = u && (S.get('people', u.id) || u);
        if (!b || !p || librarian()) return;
        var who = L.borrower(p, { mobile: val('lib-request-mobile') });
        var err = document.getElementById('lib-request-error');
        if (who.error) {
          if (err) { err.textContent = T('Type a mobile number (7 to 15 digits)'); err.hidden = false; }
          return;
        }
        var available = L.free(b);
        if (!available && !Store.isLive()) { H.toast(T('Every copy is on loan.'), true); return; }
        var item = { bookId: b.id, title: b.title, personId: who.personId, name: who.name, mobile: who.mobile, visitor: false,
          out: H.today(), due: L.addDays(H.today(), loanDays()), back: '', note: '' };
        Store.requestLibraryLoan(b.id, item).then(function () {
          H.closeModal(); H.render(); H.toast(T('Checkout request sent. A librarian will verify it.'));
        }, function (error) {
          console.error(error);
          H.toast(T('Couldn’t send the checkout request. The item may no longer be available; please try again.'), true);
        });
      },
      verify: function (el) {
        if (!librarian()) return;
        Store.verifyLibraryLoan(el.dataset.id, true, H.today(), me() && me().id).then(function () {
          H.render(); H.toast(T('Checkout approved'));
        }, function (error) { console.error(error); H.toast(T('Couldn’t verify this checkout. Please try again.'), true); });
      },
      reject: function (el) {
        if (!librarian() || !H.confirmBtn(el, T('Reject this checkout?'))) return;
        Store.verifyLibraryLoan(el.dataset.id, false, H.today(), me() && me().id).then(function () {
          H.render(); H.toast(T('Checkout rejected. The copy is available again.'));
        }, function (error) { console.error(error); H.toast(T('Couldn’t verify this checkout. Please try again.'), true); });
      },
      reviewconfirm: function () {
        if (!administrator()) return;
        S.setLibrarians(((S.settings() || {}).librarianIds || []).slice(), 'Confirmed the current librarians are still active');
        librarianReviewShown = true; H.closeModal(); H.render(); H.toast(T('Librarians confirmed'));
      },
      reviewedit: function () {
        if (!administrator()) return;
        librarianReviewShown = true; H.closeModal(); libsDialog();
      },
      libs: function () { if (chooses()) libsDialog(); },
      libadd: function (el) {
        var p = S.get('people', el.dataset.id), ids = ((S.settings() || {}).librarianIds || []).slice(); if (!p || !chooses()) return;
        if (!signsIn(p)) {
          if (!p.email || !givesAccess()) { H.toast(libNote(p), true); return; }
          var q = JSON.parse(JSON.stringify(p)); q.appRole = 'member';
          S.put('people', q, 'Gave ' + H.name(p) + ' Basic access, to be a librarian');
        }
        if (ids.indexOf(p.id) < 0) ids.push(p.id);
        setLibs(ids, 'Made ' + H.name(p) + ' a librarian');
      },
      libout: function (el) {
        if (!chooses()) return;
        var p = S.get('people', el.dataset.id), ids = ((S.settings() || {}).librarianIds || []).filter(function (x) { return x !== el.dataset.id; });
        setLibs(ids, (p ? H.name(p) : 'Someone') + ' is no longer a librarian');
      }
    }, RV.actions)
  });
  /** On the Me page: how many library items they have out now, opening the Library. */
  window.LibraryUI = {
    chip: function () {
      var u = me(); if (!u || !H.isOn('library')) return '';
      var n = L.mine(loans(), u.id).filter(function (l) { return !L.isPending(l); }).length; if (!n) return '';
      return ' <a class="tag tag-link" style="--c:#2F7A78" href="#/library/borrowed">' + esc(TN('{n} library item borrowed', '{n} library items borrowed', n)) + '</a>';
    },
    roleChip: function () {
      var u = me();
      return u && (S.previewLibrarian() || !S.preview() && L.isLibrarian(S.settings(), u.id, H.can('*'))) ?
        ' <span class="tag" style="--c:#2F7A78">' + T('Librarian') + '</span>' : '';
    }
  };
})();
