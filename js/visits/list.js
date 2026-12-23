/* Church & Trellis – Pastoral care: the care list (the board, one person's entry, adding, naming visitors, dates, needs, the prayer team,
 * keeping for safeguarding, closing) and the Referrals tab. Every change goes through Store.careSave / careClose / careHold / needSave /
 * referHandle (js/store.js); who may do what is Hub.can('visits.…') for a page and Visits.* for a record (js/visits.js). The Team tab and
 * Add from the paper list are in team.js. What the store refuses with (closed, look-failed) is in docs/architecture/handover/care-save-screens-sonnet.md. */
(function () {
  'use strict';
  var H = Hub, S = Store, T = I18n.t, TN = I18n.tn, esc = H.esc, P = VisitsParts, V = P.V;
  var LEVELS = [[1, 'Urgent'], [2, 'Seriously ill'], [3, 'Recovering'], [4, 'Long-term housebound']];

  function isMinister(id) { return (S.ministers() || []).some(function (m) { return (m.id || m) === id; }); }
  function load(id, entries) { return Visits.load(id, entries || P.openEntries(), S.settings() || {}, isMinister(id)); }
  /** The board's groups: care levels 1 to 4, then Bereaved, then Other. */
  function groupOf(e) { return e.level >= 1 && e.level <= 4 ? 'l' + e.level : e.why === 'bereaved' ? 'bereaved' : 'other'; }
  function sorted(list) { return list.slice().sort(function (a, b) { return (a.due || '9') < (b.due || '9') ? -1 : (a.due || '9') > (b.due || '9') ? 1 : P.nameOf(a.id, a).localeCompare(P.nameOf(b.id, b)); }); }
  function needsOf(pid) { return (S.list('careNeeds') || []).filter(function (n) { return n.pid === pid; }); }
  function openNeeds(pid) { return needsOf(pid).filter(function (n) { return !n.done; }); }

  /* ---------- the board ---------- */
  function card(e) {
    var vis = (e.visitors || []).map(function (id) { return P.nameOf(id); });
    var needs = openNeeds(e.id), lateNeed = needs.some(function (n) { return n.by && n.by < P.day(); });
    return '<button type="button" class="v-card" data-act="visits:entry" data-id="' + esc(e.id) + '" aria-label="' + esc(P.nameOf(e.id, e)) + '">' +
      '<span class="v-card-top">' + H.avatar(P.person(e.id) || { firstName: P.nameOf(e.id, e) }, 40) + '<span class="grow"><b>' + esc(P.nameOf(e.id, e)) + '</b><small>' + P.ico(e.where === 'hospital' ? 'hospital' : e.where === 'carehome' ? 'home' : 'home', 14) + esc(P.whereWord(e.where || 'home')) + (e.ward ? ' · ' + esc(e.ward) : '') + '</small></span>' + (e.hold && S.careWho().pastor ? '<span class="v-hold" title="' + esc(T('Kept for safeguarding')) + '">' + P.ico('lock', 16) + '</span>' : '') + '</span>' +
      '<span class="v-card-line">' + P.ico('user', 14) + '<span>' + (vis.length ? esc(vis.join(', ')) : '<i>' + esc(T('No visitor named yet')) + '</i>') + '</span></span>' +
      '<span class="v-card-line v-consent-' + esc(e.consent || 'none') + '">' + P.ico(P.consentIcon(e.consent), 14) + '<span>' + esc(P.consentWord(e.consent)) + '</span></span>' +
      '<span class="v-card-line">' + (P.dueBit(e) || '') + '</span>' +
      (needs.length ? '<span class="v-card-line' + (lateNeed ? ' late' : '') + '">' + P.ico(lateNeed ? 'alert' : 'plus', 14) + '<span>' + esc(TN('{n} thing they need', '{n} things they need', needs.length)) + '</span></span>' : '') + '</button>';
  }
  function board(es) {
    var groups = [['l1', T('Care level 1 · Urgent')], ['l2', T('Care level 2 · Seriously ill')], ['l3', T('Care level 3 · Recovering')], ['l4', T('Care level 4 · Long-term housebound')], ['bereaved', T('Bereaved')], ['other', T('Other')]];
    return groups.map(function (g) {
      var l = sorted(es.filter(function (e) { return groupOf(e) === g[0]; })); if (!l.length) return '';
      return '<section class="v-group"><h2>' + esc(g[1]) + ' <span class="v-count">' + l.length + '</span></h2><div class="v-cards">' + l.map(card).join('') + '</div></section>';
    }).join('');
  }
  function listPage() {
    var es = P.openEntries();
    if (!es.length) return P.empty(T('Nobody is on the care list yet'), T('When someone is unwell, housebound or bereaved, add them here so their visitors, their next visit and what they need are all in one calm place.'),
      '<button type="button" class="btn primary" data-act="visits:add">' + P.ico('plus', 18) + T('Add someone') + '</button>');
    return board(es);
  }

  /* ---------- adding someone (or reopening the care of someone whose care was closed: Store.careSave with open: true) ---------- */
  /** A closed entry for this person: on the phone, or fetched once the person is picked (Store.careFind: the phone holds only open ones). */
  function closedEntry(pid) { var e = pid && (P.entry(pid) || (V.add && V.add.pid === pid ? V.add.found : null)); return e && e.open === false ? e : null; }
  /** Pick someone: the dialog opens at once, and turns into "Reopen their care" if their care was closed before. ctx (optional): refId – the
   *  referral to link and mark handled once the pastor reopens; fromPaper – come back to the paper list's summary afterwards; chose and level
   *  – what the pastor had already chosen (Try again). Nothing is saved until the pastor presses the button. */
  function pick(pid, ctx) {
    ctx = ctx || {};
    V.add = { pid: pid, level: startLevel(pid), looking: !P.entry(pid), refId: ctx.refId || '', fromPaper: !!ctx.fromPaper };
    if (ctx.chose) { V.add.level = ctx.level; V.add.chose = true; }
    addDialog();
    if (!V.add.looking) return;
    S.careFind(pid).then(function (e) {
      var a = V.add; if (!a || a.pid !== pid) return;
      a.looking = false; a.found = e || null; if (!a.chose) a.level = startLevel(pid);
      if (document.querySelector('[data-act="visits:addgo"],[data-v-add]')) addDialog();
    }, function (x) {   // could not look: the sentence shows in the dialog, the button stays off (never added as new over an entry that may exist) and Try again looks again
      var a = V.add; if (!a || a.pid !== pid) return;
      a.looking = false; a.failed = x;
      if (document.querySelector('[data-act="visits:addgo"],[data-v-add]')) addDialog();
    });
  }
  /** Where the level chips start: 3, or for a closed entry the level it ended at (Bereaved or Other when it had none). */
  function startLevel(pid) { var e = closedEntry(pid); return !e ? 3 : e.levelEnd >= 1 && e.levelEnd <= 4 ? e.levelEnd : e.why === 'bereaved' ? 'b' : e.why === 'other' ? 'o' : 3; }
  function addDialog() {
    var a = V.add || (V.add = { pid: '', level: 3 }), on = {}, was = closedEntry(a.pid), warn = Visits.reopenWarning(was); P.openEntries().forEach(function (e) { on[e.id] = 1; });
    var title = was ? T('Put back on the care list') : T('Add someone to the care list');
    var inner = !a.pid ? P.field(T('Who is unwell or in need of care?'), '', 'req') + CareUI.finder('vadd', P.people().filter(function (p) { return !on[p.id]; }), 'visits:addpick', {}, null, T('Type part of their name'), { keep: false }) :
      '<div class="v-person">' + H.avatar(P.person(a.pid) || {}, 36) + '<b>' + esc(P.nameOf(a.pid, was)) + '</b><button type="button" class="link" data-act="visits:addother">' + T('Someone else') + '</button></div>' +
      (was ? '<p class="hint">' + esc(T('They were taken off the care list: {why}.', { why: P.closedWord(was.closedWhy) })) + ' ' + esc(T('This puts them back on the care list, with their visits and notes as they were. Name their visitors again on the next page.')) + '</p>' : '') +
      (warn === 'declined' ? '<p class="note bad">' + P.ico('lock', 16) + ' ' + esc(T('They asked not to be on the care list. Put them back only if they have said they would now like care, and record their consent again.')) + '</p>' : '') +
      (warn === 'died' ? '<p class="note bad">' + P.ico('alert', 16) + ' ' + esc(T('They were taken off the care list because they died. Put them back only if that was a mistake.')) + '</p>' : '') +
      '<div class="field"><span>' + T('How are they?') + '</span>' + P.chips('addlevel', LEVELS.map(function (l) { return [String(l[0]), T(l[1])]; }).concat([['b', T('Bereaved')], ['o', T('Other')]]), String(a.level), 'visits:addset') + '</div>' +
      (a.failed ? '<p class="note bad">' + P.ico('alert', 16) + ' ' + esc(P.failText(a.failed)) + '</p><div class="btns"><button type="button" class="btn" data-act="visits:addretry">' + T('Try again') + '</button></div>' : '') +
      '<p class="hint">' + T('You can add where they are, who visits and everything else on the next page.') + '</p>';
    H.modal(H.dialogHead(title) + '<div class="dlg-body">' + inner + '</div><div class="dlg-foot"><button type="button" class="btn" data-act="hub:close">' + T('Cancel') + '</button>' +
      (a.pid ? '<button type="button" class="btn primary" data-act="visits:addgo"' + (a.looking || a.failed || a.saving ? ' disabled' : '') + '>' + (was ? T('Put back on the care list') : T('Add to the care list')) + '</button>' : '') + '</div>', title);
  }
  function addGo() {
    var a = V.add; if (!a || !a.pid || a.looking || a.failed || a.saving) return; var p = P.person(a.pid), lv = a.level, was = closedEntry(a.pid), r = a.refId && S.get('careRefs', a.refId);
    var data = { open: true, level: typeof lv === 'number' ? lv : 0, why: typeof lv === 'number' ? (lv === 4 ? 'housebound' : 'ill') : lv === 'b' ? 'bereaved' : 'other', where: was ? was.where || 'home' : 'home' };
    if (r && /hospital/i.test(r.where || '')) data.where = 'hospital';
    if (p || !was) { data.card = Object.assign({}, was && was.card || {}, P.cardOf(p || { firstName: P.nameOf(a.pid) })); if (p && p.mobile) data.card.phone = String(p.mobile).slice(0, 20); }
    if (r) data.ref = { by: r.from, on: P.day(), id: a.refId };   // a referral: linked once the pastor has reopened, then marked handled
    a.saving = true; addDialog();   // the button is off until the save answers: a second tap cannot send a second save
    S.careSave(a.pid, data, was ? 'reopened' : 'added', { add: true }).then(function (e) {
      var already = !!(e && e.already), name = P.nameOf(a.pid, was), back = a.fromPaper;
      V.add = null; H.closeModal();
      H.toast(already ? T('{name} is already on the care list.', { name: name }) + (r ? ' ' + T('The referral is linked to their entry.') : '') : was ? T('{name} is back on the care list.', { name: name }) : T('{name} is on the care list.', { name: name }));
      return (r ? S.referHandle(a.refId, 'added', a.pid) : Promise.resolve()).then(function () {
        return P.whenHeld(function () { var x = P.entry(a.pid); return !!x && x.open === true; }, 4000);
      }).then(function () {
        H.render();
        if (back && window.VisitsTeam && VisitsTeam.paperReopened(a.pid)) VisitsTeam.paperDone(); else openEntry(a.pid);
      });
    }, function (e) { if (V.add === a) { a.saving = false; addDialog(); } P.fail(e); }).catch(function (e) { H.render(); P.fail(e); });
  }

  /* ---------- one person's entry ---------- */
  function section(title, inner, cls) { return '<section class="v-sec' + (cls ? ' ' + cls : '') + '"><h3>' + esc(title) + '</h3>' + inner + '</section>'; }
  function levelPart(e) {
    var cur = e.level >= 1 ? String(e.level) : e.why === 'bereaved' ? 'b' : 'o';
    return section(T('How are they?'), '<p class="hint">' + T('Care level 1 to 4 is how unwell someone is. It is not the same as who may read a note.') + '</p>' + P.chips('level', LEVELS.map(function (l) { return [String(l[0]), T(l[1])]; }).concat([['b', T('Bereaved')], ['o', T('Other')]]), cur, 'visits:level'));
  }
  function wherePart(e) {
    var pl = (S.list('visitPlaces') || []).filter(function (x) { return !x.kind || x.kind === e.where; });
    return section(T('Where are they?'), P.chips('where', [['home', T('Home'), 'home'], ['hospital', T('Hospital'), 'hospital'], ['carehome', T('Care home'), 'home'], ['other', T('Other'), 'pin']], e.where || 'home', 'visits:where') +
      ((e.where === 'hospital' || e.where === 'carehome') ? (pl.length ? P.field(T('Which one'), '<select data-ve="place"><option value="">' + T('Not listed') + '</option>' + pl.map(function (x) { return '<option value="' + esc(x.id) + '"' + (e.place === x.id ? ' selected' : '') + '>' + esc(x.name) + '</option>'; }).join('') + '</select>') : '') +
        P.field(T('Ward or room'), '<input type="text" data-ve="ward" maxlength="40" value="' + esc(e.ward || '') + '">') : ''));
  }
  function visitorsPart(e) {
    var ids = e.visitors || [], warns = V.warn && V.warn[e.id] || [];
    var tags = ids.map(function (id) {
      var l = load(id), w = l.warn.length;
      return '<span class="v-visitor' + (w ? ' warn' : '') + '"><b>' + esc(P.nameOf(id)) + '</b>' + (w ? '<span title="' + esc(T('{name} has {n} people on their list', { name: P.nameOf(id), n: l.count })) + '">' + P.ico('alert', 14) + '</span>' : '') +
        '<button type="button" class="icon-btn ghost" data-act="visits:unvisitor" data-id="' + esc(e.id) + '" data-who="' + esc(id) + '" aria-label="' + esc(T('Take {name} off', { name: P.nameOf(id) })) + '">' + H.icon(H.ICON.x, 14) + '</button></span>';
    }).join('');
    var notes = warns.map(function (w) {
      var nm = P.nameOf(w.id), s = Visits.LOAD;
      return '<p class="note warn">' + P.ico('alert', 16) + ' ' + esc(w.warn.indexOf('many') >= 0 ? T('{name} would now visit {n} people. That is more than most visitors can manage, but it is up to you.', { name: nm, n: w.count }) :
        w.warn.indexOf('level2') >= 0 ? T('{name} already has someone who is seriously ill. Two is a lot for one visitor, but it is up to you.', { name: nm }) : T('Someone at care level 1 usually needs a minister, and {name} is not one. It is up to you.', { name: nm })) + '</p>';
    }).join('');
    return section(T('Who visits?'), '<div class="v-visitors">' + (tags || '<i class="muted">' + esc(T('No visitor named yet')) + '</i>') + '</div>' + notes +
      (ids.length < 4 ? CareUI.finder('vvis', P.people().filter(function (p) { return p.familyRole !== 'child' && ids.indexOf(p.id) < 0; }), 'visits:visitor', { pid: e.id }, null, T('Name a visitor'), { keep: false }) : '<p class="hint">' + T('Four visitors is the most.') + '</p>') +
      '');
  }
  function groupPart(e) {
    var gs = (S.list('careGroups') || []).filter(function (g) { return g.type !== 'life' && (g.memberIds || []).indexOf(e.id) >= 0; });
    if (!gs.length && !e.gid) return '';
    return section(T('Care Group'), '<select data-ve="gid" aria-label="' + esc(T('The Care Group that cares for them')) + '"><option value="">' + T('None') + '</option>' + gs.map(function (g) { return '<option value="' + esc(g.id) + '"' + (e.gid === g.id ? ' selected' : '') + '>' + esc(g.name) + '</option>'; }).join('') + '</select>' +
      '<p class="hint">' + T('Their leader may see this entry once the person, or their next of kin, has agreed.') + '</p>');
  }
  function switchesPart(e) {
    var kid = Visits.under18(P.person(e.id), P.day());
    return section(T('Good to know'), '<label class="check"><input type="checkbox" data-act="visits:switch" data-k="comm"' + (e.comm ? ' checked' : '') + '><span><b>' + T('Include in the communion round') + '</b><small>' + T('Care level 4 people are always on it.') + '</small></span></label>' +
      '<label class="check"><input type="checkbox" data-act="visits:switch" data-k="two"' + (e.two || kid ? ' checked' : '') + (kid ? ' disabled' : '') + '><span><b>' + T('A second adult is advised') + '</b><small>' + esc(kid ? T('Always on for someone under 18.') : T('Visitors are reminded to take someone with them.')) + '</small></span></label>');
  }
  function datesPart(e) {
    var fu = Visits.followUps(e), word = function (c) { return { 'op-1': T('Pray and make contact the day before'), 'op+3': T('Call three days after'), 'out+7': T('Contact a week after they came home'), meal1: T('A meal on the day they came home'), meal2: T('A meal the next day'), meal3: T('A meal the day after'), b7: T('Contact after a week'), b30: T('Contact after a month'), b90: T('Contact after three months'), b180: T('Contact after six months'), b365: T('Contact at the first anniversary'), xmas: T('Contact at the first Christmas') }[c] || c; };
    var row = function (k, label) {
      var own = fu.filter(function (f) { return k === 'op' ? /^op/.test(f.code) : k === 'out' ? /^(out|meal)/.test(f.code) : /^(b|xmas)/.test(f.code); }), done = e.done || [];
      var past = (k === 'op' && done.filter(function (c) { return /^op/.test(c); })) || [];
      return '<div class="v-date">' + P.field(label, '<input type="date" data-ve="' + k + '" value="' + esc(e[k] || '') + '">') + (e[k] ? '<ul class="v-follow">' + own.concat(Visits.followUps(Object.assign({}, e, { done: [] })).filter(function (f) { return done.indexOf(f.code) >= 0 && (k === 'op' ? /^op/.test(f.code) : k === 'out' ? /^(out|meal)/.test(f.code) : /^(b|xmas)/.test(f.code)); })).filter(function (f, i, a) { return a.findIndex(function (x) { return x.code === f.code; }) === i; })
        .map(function (f) { var d = done.indexOf(f.code) >= 0; return '<li><label class="check"><input type="checkbox" data-act="visits:followdone" data-id="' + esc(e.id) + '" data-code="' + esc(f.code) + '"' + (d ? ' checked' : '') + '><span>' + esc(word(f.code)) + ' · <small>' + esc(H.fmt(f.day, true)) + '</small></span></label></li>'; }).join('') + '</ul>' : '') + '</div>';
    };
    return section(T('Dates'), '<p class="hint">' + T('Each date makes reminders. Tick them off as they are done.') + '</p>' + row('op', T('Planned operation')) + row('out', T('Came home from hospital')) + row('loss', T('A death in the family')) +
      (e.out && !(V.meals || {})[e.id] && openNeeds(e.id).filter(function (n) { return n.kind === 'meal'; }).length < 3 ? '<button type="button" class="btn small" data-act="visits:meals" data-id="' + esc(e.id) + '">' + P.ico('plus', 16) + T('Ask for three meals, one each day') + '</button>' : ''));
  }
  function needsPart(e) {
    var ns = needsOf(e.id).sort(function (a, b) { return (a.done ? 1 : 0) - (b.done ? 1 : 0) || (a.by || '9') < (b.by || '9') ? -1 : 1; });
    var rows = ns.map(function (n) {
      var late = !n.done && n.by && n.by < P.day();
      return '<li class="v-needrow' + (n.done ? ' done' : '') + (late ? ' late' : '') + '"><span class="grow"><b>' + esc(P.needWord(n.kind)) + '</b>' + (n.text ? ' · ' + esc(n.text) : '') + '<small>' + (late ? P.ico('alert', 13) + ' ' : '') + esc(n.who ? P.nameOf(n.who) : T('Nobody yet')) + (n.by ? ' · ' + esc(T('by {date}', { date: H.fmt(n.by, true) })) : '') + '</small></span>' +
        (n.done ? '<span class="tag ok">' + T('Done') + '</span>' : '<select class="findable" data-ve-need="' + esc(n.id) + '" aria-label="' + esc(T('Give it to a helper')) + '"><option value="">' + (n.who ? T('Change helper') : T('Give it to a helper')) + '</option>' + P.people().map(function (p) { return '<option value="' + esc(p.id) + '">' + esc(H.name(p)) + '</option>'; }).join('') + '</select>' +
          '<button type="button" class="btn small" data-act="visits:needdone" data-id="' + esc(n.id) + '">' + P.ico('check', 16) + T('Done') + '</button>') + '</li>';
    }).join('');
    var nd = V.need && V.need.pid === e.id ? V.need : { pid: e.id, kind: '', by: '' };
    return section(T('What they need'), (rows ? '<ul class="v-needs">' + rows + '</ul>' : '<p class="hint">' + T('Nothing needed right now.') + '</p>') +
      '<div class="v-needform"><div class="field"><span>' + T('What is needed') + '</span>' + P.chips('needkind', Visits.NEEDS.map(function (k) { return [k, P.needWord(k), NEED_ICON[k] || 'plus']; }), nd.kind, 'visits:needkind') + '</div>' +
      '<input type="text" id="vn-text" class="v-needtext" maxlength="120" placeholder="' + esc(T('A few words, no health details')) + '" aria-label="' + esc(T('A few words, no health details')) + '">' +
      '<div class="v-needrow2"><span class="v-by"><button type="button" class="btn v-bybtn" id="vn-bybtn" data-act="visits:needby" aria-label="' + esc(T('Pick the day it is needed by (optional)')) + '">' + P.ico('cal', 18) + '<span id="vn-bylabel">' + esc(nd.by ? shortDay(nd.by) : T('By when')) + '</span></button>' +
      '<button type="button" class="icon-btn ghost v-byx" id="vn-byx" data-act="visits:needbyclear" aria-label="' + esc(T('Clear the date')) + '"' + (nd.by ? '' : ' hidden') + '>' + H.icon(H.ICON.x, 16) + '</button>' +
      '<input type="date" id="vn-by" class="v-byinput" data-calendar-only min="' + esc(P.day()) + '" value="' + esc(nd.by) + '" tabindex="-1" aria-hidden="true"></span>' +
      '<button type="button" class="btn primary v-needadd" data-act="visits:entryneedadd" data-id="' + esc(e.id) + '"' + (nd.kind ? '' : ' disabled') + '>' + P.ico('plus', 18) + T('Add') + '</button></div></div>');
  }
  var NEED_ICON = { meal: 'meal', lift: 'lift', errand: 'errand', minister: 'church', communion: 'cup', other: 'plus' };
  /** "12 Aug" from yyyy-mm-dd, in the language in use. */
  function shortDay(iso) {
    var p = String(iso || '').split('-'), m = (I18n.mon && I18n.mon()) || ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return p.length === 3 ? (+p[2]) + ' ' + m[+p[1] - 1] : '';
  }
  /** Next of kin: type part of a name and pick; someone who is not in the church directory can be used as typed. What is kept is the name as text. */
  function kinNone(pid) {
    return function (q) {
      var n = String(q || '').trim().slice(0, 60); if (!n) return '';
      return '<button type="button" class="item cg-use" data-act="visits:kinuse" data-pid="' + esc(pid) + '" data-name="' + esc(n) + '"><span class="grow"><b>' + esc(T('Use “{name}” (not in the church directory)', { name: n })) + '</b></span>' + H.icon(H.ICON.plus, 16) + '</button>';
    };
  }
  function kinPart(e) {
    var label = T('Next of kin’s name');
    if (e.kin && !(V.kinEdit || {})[e.id]) return '<div class="field"><span>' + esc(label) + '</span><div class="v-kin"><span class="tag">' + esc(e.kin) + '</span><button type="button" class="link" data-act="visits:kinchange" data-id="' + esc(e.id) + '">' + T('Change') + '</button></div></div>';
    return '<div class="field"><span>' + esc(label) + '</span>' + CareUI.finder('vkin', P.people().filter(function (p) { return p.id !== e.id; }), 'visits:kinpick', { pid: e.id }, null, T('Type part of their name'), { keep: false, none: kinNone(e.id) }) + '</div>';
  }
  function setKin(pid, name) {
    name = String(name || '').trim().slice(0, 60); if (!name) return;
    if (V.kinEdit) delete V.kinEdit[pid];
    commit(pid, { kin: name }, 'next of kin named');
  }
  function consentPart(e) {
    var name = P.nameOf(e.id, e), yes = e.consent === 'person' || e.consent === 'kin', said = P.consentWord(e.consent) + (e.consentOn ? ' · ' + H.fmt(e.consentOn, true) : '') + (e.kin ? ' · ' + e.kin : '');
    return section(T('Is it all right for a few people to know?'), '<p class="v-consent-line v-consent-' + esc(e.consent || 'none') + '">' + P.ico(P.consentIcon(e.consent), 18) + '<b>' + esc(said) + '</b></p>' +
      '<p class="hint">' + T('The leader of their Care Group, and the secretary for care levels 1 and 2, may only know once {name} or their next of kin has agreed.', { name: name }) + '</p>' +
      P.chips('consent', [['person', T('{name} agreed', { name: name }), 'ok'], ['kin', T('Their next of kin agreed'), 'user'], ['no', T('They said no'), 'lock'], ['none', T('Not asked yet'), 'quiet']], e.consent || 'none', 'visits:consent') +
      (e.consent === 'kin' ? kinPart(e) : '') +
      (yes ? '<div class="field"><span>' + T('May the prayer team be told?') + '</span>' + P.chips('pray', [['yes', T('Yes'), 'heart'], ['ask', T('Ask me first')], ['no', T('No')]], e.pray || '', 'visits:pray') +
        (e.pray === 'yes' ? P.field(T('What may they be told?'), '<input type="text" data-ve="prayText" maxlength="300" value="' + esc(e.prayText || '') + '">', '', T('No health details.')) +
          '<button type="button" class="btn" data-act="visits:tell" data-id="' + esc(e.id) + '"' + (e.prayText ? '' : ' disabled') + '>' + P.ico('heart', 18) + T('Tell the prayer team') + '</button>' : '') + '</div>' : ''));
  }
  function holdPart(e) {
    if (!S.careWho().pastor) return '';
    var why = T('Safeguarding means keeping people safe, especially children and vulnerable adults.') + ' ' +
      T('Normally everything about someone’s care is deleted a set time after they come off the care list (up to five years; the church chooses it in Settings → Pastoral care).') + ' ' +
      T('If you tick this box, nothing about this person is deleted: not their entry, their visits, their notes or what they need. It stays until a pastor unticks it.') + ' ' +
      T('Tick it when there is a safeguarding concern, a complaint or an investigation, so that the records are still there if they are needed.') + ' ' +
      T('Only pastors can see this box.');
    return '<section class="v-sec"><h3>' + esc(T('Keep for safeguarding')) + ' ' + H.tip(why) + '</h3><label class="check"><input type="checkbox" data-act="visits:hold" data-id="' + esc(e.id) + '"' + (e.hold ? ' checked' : '') + '><span><b>' + T('Keep everything about this person') + '</b><small>' + T('Nothing about them is deleted, ever, until a pastor unticks this.') + '</small></span></label></section>';
  }
  /** A closed entry: why, and Put back on the care list for those who may. */
  function closedBody(pid, why) {
    return '<p class="muted">' + esc(T('They were taken off the care list: {why}.', { why: P.closedWord(why) })) + '</p>' +
      (Visits.team(S.careWho()) && H.can('visits.list') ? '<div class="btns"><button type="button" class="btn" data-act="visits:reopen" data-id="' + esc(pid) + '">' + P.ico('heart', 16) + T('Put back on the care list') + '</button></div>' : '');
  }
  function entryBody(pid) {
    var e = P.entry(pid);
    if (!e) { var shut = V.shut && V.shut[pid]; return shut !== undefined ? closedBody(pid, shut) : '<p class="muted">' + T('This person is no longer on the care list.') + '</p>'; }   // shut: the reason from the store's refusal – a closed entry is no longer on this phone
    if (e.open === false) return closedBody(pid, e.closedWhy);
    return '<div class="v-entry">' + levelPart(e) + wherePart(e) + visitorsPart(e) + groupPart(e) + switchesPart(e) + datesPart(e) + needsPart(e) + consentPart(e) + holdPart(e) +
      '<div class="v-entry-foot"><button type="button" class="btn" data-act="visits:record" data-id="' + esc(pid) + '">' + P.ico('plus', 18) + T('Record a visit') + '</button><span class="grow"></span><button type="button" class="btn quiet" data-act="visits:closeask" data-id="' + esc(pid) + '">' + T('Take off the care list') + '</button></div></div>';
  }
  function openEntry(pid) {
    var e = P.entry(pid); if (V.shut) delete V.shut[pid]; V.kinEdit = {}; V.need = null;
    H.modal(H.dialogHead(P.nameOf(pid, e), e ? P.levelName(e.level) : '') + '<div class="dlg-body" id="v-entry" data-pid="' + esc(pid) + '">' + entryBody(pid) + '</div>', P.nameOf(pid, e), true);
  }
  function redrawEntry(pid) { var el = document.getElementById('v-entry'); if (!el || el.dataset.pid !== pid) return; var sc = el.parentNode.scrollTop; el.innerHTML = entryBody(pid); el.parentNode.scrollTop = sc; }
  /** Save a change to the entry, wait for the phone's copy, then redraw it (and the page behind). */
  function commit(pid, changes, what, said) {
    return P.change(pid, changes, what, said).then(function () {
      return P.whenHeld(function () { var x = P.entry(pid); return !!x && Object.keys(changes).every(function (k) { return JSON.stringify(x[k]) === JSON.stringify(changes[k]) || k === 'visitors' || k === 'done'; }); }, 3000);
    }).then(function () { redrawEntry(pid); H.render(); }, function (e) { if (e && e.code === 'closed') closedNow(pid, e); else redrawEntry(pid); });
  }
  /** Someone else closed this person's care while their entry was open here (or Undo met it): the dialog says so and why (e.closedWhy – the
   *  closed entry is no longer on this phone, so redrawEntry alone would say they are no longer on the care list), with Reopen their care for
   *  those who may, and the page behind is drawn again. */
  function closedNow(pid, e) {
    V.shut = V.shut || {}; V.shut[pid] = e && e.closedWhy || 'other';
    redrawEntry(pid); H.render();
  }

  /* ---------- closing ("Take off the care list") ---------- */
  /** What happens next, in the words of what the store and the sweep really do (Store.careClose, Visits.sweep): a held entry is never
   *  deleted; "Asked not to be listed" goes after 30 days; anything else is kept for visitsKeep months and can be put back. Only a
   *  pastor is told that Keep for safeguarding is on (as holdPart): everyone else reads the same words whether it is or not. */
  function closeWords(e, why) {
    var pastor = S.careWho().pastor;
    return T('Reminders stop, and their visitors no longer see their entry.') + ' ' + (pastor && e && e.hold ? heldWords() :
      why === 'declined' ? T('Their records are deleted after 30 days.') : T('Their visits and notes are kept for the time set in Settings, and they can be put back on the list.')) +
      (pastor ? '' : ' ' + mayHoldWords());
  }
  function heldWords() { return T('Nothing is deleted while Keep for safeguarding stays on. They can be put back on the list.'); }
  function mayHoldWords() { return T('A pastor can keep records for longer if they are needed for safeguarding.'); }
  function closeAsk(pid) {
    var cur = V.closeWhy || '', title = T('Take {name} off the care list?', { name: P.nameOf(pid) });
    H.modal(H.dialogHead(title) + '<div class="dlg-body"><p>' + T('Why are they coming off the list?') + '</p>' + P.chips('why', Visits.CLOSED_WHY.map(function (w) { return [w, P.closedWord(w)]; }), cur, 'visits:closewhy') +
      '<p class="hint v-off-what">' + esc(closeWords(P.entry(pid), cur)) + '</p></div>' +
      '<div class="dlg-foot"><button type="button" class="btn" data-act="hub:close">' + T('Cancel') + '</button><button type="button" class="btn primary" data-act="visits:closego" data-id="' + esc(pid) + '"' + (cur ? '' : ' disabled') + '>' + T('Take off the care list') + '</button></div>', title);
  }
  function confirmDeclined(pid, kind) {
    var child = (P.person(pid) || {}).familyRole === 'child';
    var text = kind === 'member' ? (child ? T('This person is a current member. Taking them off the care list as “Asked not to be listed” deletes their records after 30 days. Please check that they really want this (or their parent or guardian).') : T('This person is a current member. Taking them off the care list as “Asked not to be listed” deletes their records after 30 days. Please check that they really want this.'))
      : (child ? T('Taking this person off the care list as “Asked not to be listed” deletes their records after 30 days. Please check that this is really what they want (or their parent or guardian).') : T('Taking this person off the care list as “Asked not to be listed” deletes their records after 30 days. Please check that this is really what they want.'));
    var note = !S.careWho().pastor ? mayHoldWords() : (P.entry(pid) || {}).hold ? heldWords() : '';   // as in closeWords: a hold shows to pastors only
    H.modal(H.dialogHead(T('Please check first'), P.nameOf(pid)) + '<div class="dlg-body"><p>' + esc(text) + '</p>' + (note ? '<p class="note info">' + esc(note) + '</p>' : '') + '</div><div class="dlg-foot"><button type="button" class="btn" data-act="hub:close">' + T('Cancel') + '</button>' +
      '<button type="button" class="btn primary" data-act="visits:declinego" data-id="' + esc(pid) + '">' + T('Confirm') + '</button></div>', T('Please check first'));
  }
  function closeGo(pid, why, confirmed) {
    var name = P.nameOf(pid);   // before: a closed entry leaves this phone
    return S.careClose(pid, why, confirmed ? { confirmed: true } : undefined).then(function () {
      V.closeWhy = ''; H.closeModal(); H.toast(T('{name} is off the care list.', { name: name }));
      return P.whenHeld(function () { var x = P.entry(pid); return !x || x.open === false; }, 3000);
    }).then(function () { H.render(); }, function (e) { if (e && e.code === 'needs-confirm') { confirmDeclined(pid, e.kind); return; } P.fail(e); });
  }

  /* ---------- the prayer team ---------- */
  function tell(pid) {
    var e = P.entry(pid), st = S.settings() || {}, g = (S.list('msgGroups') || []).filter(function (x) { return x.id === st.carePrayGroup; })[0];
    if (!e || !(e.consent === 'person' || e.consent === 'kin') || e.pray !== 'yes' || !e.prayText) { H.toast(T('The prayer team may only be told once the person or their next of kin has agreed, and what to say is written.'), true); return; }
    H.modal(H.dialogHead(T('Tell the prayer team'), g ? g.name : '') + '<div class="dlg-body"><p>' + T('This is the wording that was agreed:') + '</p><blockquote class="v-quote">' + esc(e.prayText) + '</blockquote>' +
      (g ? '' : '<p class="note bad">' + T('No prayer group has been chosen in Settings yet, so you can copy the words and pass them on yourself.') + '</p>') + '</div><div class="dlg-foot"><button type="button" class="btn" data-act="hub:close">' + T('Cancel') + '</button>' +
      '<button type="button" class="btn" data-act="visits:copyprayer" data-id="' + esc(pid) + '">' + T('Copy the words') + '</button>' + (g ? '<button type="button" class="btn primary" data-act="visits:tellgo" data-id="' + esc(pid) + '">' + P.ico('heart', 18) + T('Send to the prayer team') + '</button>' : '') + '</div>', T('Tell the prayer team'));
  }
  function tellGo(pid) {
    var e = P.entry(pid), st = S.settings() || {}, g = (S.list('msgGroups') || []).filter(function (x) { return x.id === st.carePrayGroup; })[0], u = H.user();
    var d = { ministers: S.ministers(), people: S.list('people'), careGroups: [], lifeGroups: [], msgGroups: S.list('msgGroups'), leaderBodies: [] };
    var w = { id: u.id, ids: S.myIds(), manager: H.can('*') || H.can('people.edit') || u.appRole === 'pastor', attendee: H.attendee(), can: Msg.attendeeCan(st) };
    var m = Msg.make({ kind: 'group', groupId: g.id, name: g.name }, T('Please pray'), e.prayText, S.get('people', u.id) || u, d, null);
    if (m.error) { H.toast(T('The prayer team could not be told from here. Please ask a pastor to pass it on.'), true); return; }
    S.put('messages', m, 'Sent a message to ' + g.name + ' (' + m.to.length + ' people)'); H.closeModal(); H.toast(T('The prayer team has been told.'));
  }

  /* ---------- referrals ---------- */
  function refsOf() { return (S.list('careRefs') || []).filter(function (r) { return r.state === 'new' || r.state === 'contacted'; }).sort(function (a, b) { return (b.urgent ? 1 : 0) - (a.urgent ? 1 : 0) || String(a.at && a.at.seconds || a.at || '') < String(b.at && b.at.seconds || b.at || '') ? 1 : -1; }); }
  function refCard(r) {
    var by = P.nameOf(r.from), when = Visits.tsMs(r.at) ? new Date(Visits.tsMs(r.at)).toISOString().slice(0, 10) : '';
    return '<article class="v-ref' + (r.urgent ? ' urgent' : '') + '"><header><b>' + esc(r.name || T('Someone')) + '</b>' + (r.urgent ? '<span class="tag bad">' + P.ico('alert', 13) + T('Urgent') + '</span>' : '') + (r.state === 'contacted' ? '<span class="tag ok">' + T('Contact made') + '</span>' : '') + '</header>' +
      '<p class="v-ref-line">' + (r.where ? esc(T('Where: {w}', { w: r.where })) + ' · ' : '') + (r.since ? esc(T('since {d}', { d: H.fmt(r.since, true) })) + ' · ' : '') + esc(r.knows ? T('They know we were told') : T('They do not know we were told')) + ' · ' + esc(r.wantsVisit ? T('Would like a visit') : T('Has not asked for a visit')) + (r.pray ? ' · ' + esc(T('The prayer team may be told')) : '') + '</p>' +
      '<p class="hint">' + esc(T('Told to us by {name}', { name: by })) + (when ? ' · ' + esc(P.ago(when)) : '') + (r.phone ? ' · <a href="tel:' + esc(r.phone) + '">' + esc(r.phone) + '</a>' : '') + '</p>' +
      '<div class="btns">' + (r.state === 'new' ? '<button type="button" class="btn" data-act="visits:refcontact" data-id="' + esc(r.id) + '" title="' + esc(T('This tells the person who sent it.')) + '">' + P.ico('ok', 16) + T('Contact made') + '</button>' : '') +
      '<button type="button" class="btn primary" data-act="visits:refadd" data-id="' + esc(r.id) + '"' + (V.refBusy && V.refBusy[r.id] ? ' disabled' : '') + '>' + P.ico('plus', 16) + T('Add to the care list') + '</button><button type="button" class="btn quiet" data-act="visits:refclose" data-id="' + esc(r.id) + '">' + T('Close') + '</button></div></article>';
  }
  function refsPage() {
    var l = refsOf();
    return l.length ? '<div class="v-refs">' + l.map(refCard).join('') + '</div>' : P.empty(T('Nobody has told us about someone unwell'), T('When a member sends “Someone is unwell”, it appears here.'), '');
  }
  function refAddDialog(id) {
    var r = S.get('careRefs', id); if (!r) return;
    if (r.pid) { return refAddGo(id, r.pid); }
    var guess = P.people().filter(function (p) { return H.matches(H.name(p), r.name || ''); });
    H.modal(H.dialogHead(T('Who is this?'), r.name) + '<div class="dlg-body"><p>' + T('Find them in the church’s list so they can be put on the care list.') + '</p>' + CareUI.finder('vref', guess.length && guess.length < 12 ? guess : P.people(), 'visits:refpick', { rid: id }, null, T('Type part of their name'), { keep: false }) + '</div><div class="dlg-foot"><button type="button" class="btn" data-act="hub:close">' + T('Cancel') + '</button></div>', T('Who is this?'));
  }
  /** Add to the care list from a referral. Closed before: nothing is saved – the Reopen their care dialog opens for that person (with its
   *  warnings) and the referral is linked and marked handled when the pastor reopens. Already on the list: nothing about their care changes. */
  function refAddGo(id, pid) {
    var r = S.get('careRefs', id), p = P.person(pid); if (!r) return;
    V.refBusy = V.refBusy || {}; if (V.refBusy[id]) return; V.refBusy[id] = true; H.render();   // the button is off until the save answers
    var free = function () { delete V.refBusy[id]; };
    var data = { level: 3, why: 'ill', where: /hospital/i.test(r.where || '') ? 'hospital' : 'home', card: P.cardOf(p || { firstName: P.nameOf(pid) }), ref: { by: r.from, on: P.day(), id: id } };
    if (p && p.mobile) data.card.phone = String(p.mobile).slice(0, 20);
    S.careSave(pid, data, 'added from a referral', { add: true }).then(function (e) {
      var already = !!(e && e.already);
      return S.referHandle(id, 'added', pid).then(function () {
        H.closeModal();
        H.toast(already ? T('{name} is already on the care list.', { name: P.nameOf(pid) }) + ' ' + T('The referral is linked to their entry.') : T('{name} is on the care list.', { name: P.nameOf(pid) }));
        return P.whenHeld(function () { return !!P.entry(pid); }, 4000);
      }).then(function () { free(); H.render(); openEntry(pid); });
    }, function (e) { free(); H.render(); if (e && e.code === 'closed') pick(pid, { refId: id }); else P.fail(e); }).catch(function (e) { free(); H.render(); P.fail(e); });
  }

  /* ---------- the actions ---------- */
  var lvl = function (v) { return v === 'b' ? { level: 0, why: 'bereaved' } : v === 'o' ? { level: 0, why: 'other' } : { level: Number(v), why: v === '4' ? 'housebound' : 'ill' }; };
  var actions = {
    add: function () { V.add = null; addDialog(); },
    addpick: function (el) { pick(el.dataset.id); },
    reopen: function (el) { pick(el.dataset.id); },
    addretry: function () { var a = V.add; if (a && a.pid) pick(a.pid, { refId: a.refId, fromPaper: a.fromPaper, chose: a.chose, level: a.level }); },
    addother: function () { V.add = null; addDialog(); },
    addset: function (el) { V.add.level = el.dataset.v === 'b' || el.dataset.v === 'o' ? el.dataset.v : Number(el.dataset.v); V.add.chose = true; addDialog(); },
    addgo: addGo,
    entry: function (el) { openEntry(el.dataset.id); },
    level: function (el) { var pid = el.closest('#v-entry').dataset.pid; commit(pid, lvl(el.dataset.v), 'care level changed'); },
    where: function (el) { var pid = el.closest('#v-entry').dataset.pid; commit(pid, { where: el.dataset.v, place: '', ward: el.dataset.v === 'home' || el.dataset.v === 'other' ? '' : (P.entry(pid) || {}).ward || '' }, 'place changed'); },
    unvisitor: function (el) { var pid = el.dataset.id, e = P.entry(pid); if (e) commit(pid, { visitors: (e.visitors || []).filter(function (x) { return x !== el.dataset.who; }) }, 'visitor taken off'); },
    switch: function (el) { var pid = el.closest('#v-entry').dataset.pid, k = el.dataset.k, c = {}; c[k] = el.checked; commit(pid, c, k === 'comm' ? 'communion round' : 'second adult'); },
    consent: function (el) {
      var pid = el.closest('#v-entry').dataset.pid, v = el.dataset.v, c = { consent: v }; if (v === 'person' || v === 'kin' || v === 'no') { c.consentOn = P.day(); c.consentBy = P.me().id; }
      commit(pid, c, 'consent ' + v);
    },
    pray: function (el) { var pid = el.closest('#v-entry').dataset.pid; commit(pid, { pray: el.dataset.v }, 'prayer team ' + el.dataset.v); },
    followdone: function (el) {
      var e = P.entry(el.dataset.id); if (!e) return; var done = (e.done || []).filter(function (c) { return c !== el.dataset.code; }); if (el.checked) done.push(el.dataset.code);
      commit(e.id, { done: done }, 'follow-up ' + (el.checked ? 'done' : 'undone'));
    },
    meals: function (el) {
      var e = P.entry(el.dataset.id); if (!e || !e.out) return; V.meals = V.meals || {}; V.meals[e.id] = 1;
      Promise.all([0, 1, 2].map(function (i) { return S.needSave({ pid: e.id, kind: 'meal', who: '', by: Visits.add(e.out, i), text: '' }); })).then(function () { H.toast(T('Three meals asked for.')); redrawEntry(e.id); }, P.fail);
    },
    needkind: function (el) {
      var pid = el.closest('#v-entry').dataset.pid; V.need = Object.assign({ pid: pid, by: '' }, V.need && V.need.pid === pid ? V.need : {}, { pid: pid, kind: el.dataset.v });
      [].forEach.call(el.parentNode.querySelectorAll('.v-chip'), function (c) { var on = c === el; c.classList.toggle('on', on); c.setAttribute('aria-checked', on ? 'true' : 'false'); });   // no redraw: what is typed stays
      var add = document.querySelector('#v-entry .v-needadd'); if (add) add.disabled = false;
    },
    needby: function () {
      var i = document.getElementById('vn-by'); if (!i) return;
      try { i.showPicker(); } catch (x) { i.focus(); i.click(); }   // older browsers open it themselves
    },
    needbyclear: function () { var i = document.getElementById('vn-by'); if (i) { i.value = ''; needByShow(); } },
    entryneedadd: function (el) {
      var pid = el.dataset.id, kind = V.need && V.need.pid === pid ? V.need.kind : ''; if (!kind) return;
      var by = document.getElementById('vn-by').value, text = document.getElementById('vn-text').value.trim(); el.disabled = true;
      S.needSave({ pid: pid, kind: kind, who: '', by: by, text: text }).then(function () { V.need = null; P.say(T('Added.')); return P.whenHeld(function () { return needsOf(pid).length > 0; }, 2500); }).then(function () { redrawEntry(pid); H.render(); }, function (x) { el.disabled = false; P.fail(x); });
    },
    kinpick: function (el) { var p = P.person(el.dataset.id); if (p) setKin(el.dataset.pid, H.name(p)); },
    kinuse: function (el) { setKin(el.dataset.pid, el.dataset.name); },
    kinchange: function (el) { V.kinEdit = V.kinEdit || {}; V.kinEdit[el.dataset.id] = 1; redrawEntry(el.dataset.id); },
    needdone: function (el) { var n = S.get('careNeeds', el.dataset.id); if (!n) return; S.needDone(n.id).then(function () { return P.whenHeld(function () { var x = S.get('careNeeds', n.id); return !x || x.done; }, 2500); }).then(function () { redrawEntry(n.pid); H.render(); }, P.fail); },
    hold: function (el) { var on = el.checked, id = el.dataset.id; S.careHold(id, on).then(function () { P.say(on ? T('Kept for safeguarding.') : T('Let go.'), function () { return S.careHold(id, !on); }); return P.whenHeld(function () { return !!P.entry(id).hold === on; }, 2500); }).then(function () { redrawEntry(id); H.render(); }, P.fail); },
    tell: function (el) { tell(el.dataset.id); },
    copyprayer: function (el) { var e = P.entry(el.dataset.id); if (e && navigator.clipboard) navigator.clipboard.writeText(e.prayText || '').then(function () { H.toast(T('Copied.')); }); },
    tellgo: function (el) { tellGo(el.dataset.id); },
    closeask: function (el) { V.closeWhy = ''; closeAsk(el.dataset.id); },
    closewhy: function (el) { V.closeWhy = el.dataset.v; var id = (document.querySelector('[data-act="visits:closego"]') || {}).dataset; closeAsk(id && id.id); },
    closego: function (el) { if (!V.closeWhy) return; closeGo(el.dataset.id, V.closeWhy, false); },
    declinego: function (el) { closeGo(el.dataset.id, 'declined', true); },
    refcontact: function (el) { S.referHandle(el.dataset.id, 'contacted').then(function () { P.say(T('Saved. They have been told.')); }, P.fail); },
    refadd: function (el) { refAddDialog(el.dataset.id); },
    refclose: function (el) { S.referHandle(el.dataset.id, 'closed').then(function () { P.say(T('Closed.')); }, P.fail); }
  };
  // The finders' picks: the button's data-id is the person; data-pid / data-rid say what it is for
  actions.visitor = function (el) {
    var pid = el.dataset.pid, who = el.dataset.id, e = P.entry(pid); if (!e) return;
    if ((e.visitors || []).indexOf(who) >= 0 || (e.visitors || []).length >= 4) return;
    var next = (e.visitors || []).concat([who]), after = P.openEntries().map(function (x) { return x.id === pid ? Object.assign({}, x, { visitors: next }) : x; });
    var l = load(who, after); V.warn = V.warn || {}; V.warn[pid] = l.warn.length ? [{ id: who, warn: l.warn, count: l.count }] : [];
    commit(pid, { visitors: next }, 'visitor named');
  };
  actions.refpick = function (el) { refAddGo(el.dataset.rid, el.dataset.id); };
  /** "By when" shows the day that was picked (short) with a × to clear it; the date box itself stays hidden and keeps the value. */
  function needByShow() {
    var i = document.getElementById('vn-by'), l = document.getElementById('vn-bylabel'), x = document.getElementById('vn-byx'); if (!i || !l) return;
    var pid = (document.getElementById('v-entry') || { dataset: {} }).dataset.pid;
    V.need = Object.assign({ pid: pid, kind: '' }, V.need && V.need.pid === pid ? V.need : {}, { pid: pid, by: i.value });
    l.textContent = i.value ? shortDay(i.value) : T('By when'); if (x) x.hidden = !i.value;
  }
  // A box in an entry saves itself when it changes (no Save button; the Undo bar follows)
  if (typeof document !== 'undefined') document.addEventListener('change', function (ev) {
    var t = ev.target, box = t && t.closest && t.closest('#v-entry'); if (!box) return;
    var pid = box.dataset.pid, k = t.getAttribute('data-ve');
    if (t.id === 'vn-by') { needByShow(); return; }
    if (t.hasAttribute('data-ve-need')) {
      var n = S.get('careNeeds', t.getAttribute('data-ve-need')); if (!n || !t.value) return;
      S.needSave({ id: n.id, pid: n.pid, kind: n.kind, who: t.value, by: n.by, text: n.text, done: n.done }).then(function () { P.say(T('{name} has been asked to help.', { name: P.nameOf(t.value) })); return P.whenHeld(function () { return (S.get('careNeeds', n.id) || {}).who === t.value; }, 2500); }).then(function () { redrawEntry(pid); }, P.fail);
      return;
    }
    if (!k) return; var c = {}, v = t.value;
    if ((k === 'op' || k === 'out' || k === 'loss') && !v) return;
    c[k] = v; commit(pid, c, k + ' changed');
  });
  window.VisitsList = { listPage: listPage, refsPage: refsPage, openEntry: openEntry, actions: actions, refCount: function () { return (S.list('careRefs') || []).filter(function (r) { return r.state === 'new'; }).length; }, redrawEntry: redrawEntry, closedNow: closedNow, reopenFor: pick, load: load };
})();
