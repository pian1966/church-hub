/* Church & Trellis – "which services, how often", in chips (docs/architecture/handover/per-service-frequency-screens-sonnet.md). Built once:
 * Serve (joining) and Me → Serving (changing) use it, and the church office's screens can too. Chips only: no lists, tick boxes or grid.
 *
 *   var st = ServeChoice.start({ pos, skill, folded, only })   skill: the person's record, to change it; none, to add or join: no service is
 *                                                        on until it is tapped (a position at one service asks nothing), how often =
 *                                                        Serving.JOIN_FREQ; only: one service id, to start with that one on. folded: "how often" is one line with Change.
 *   ServeChoice.html(st, prefix)      the chips; a tap is the action '<prefix>:choose', which calls
 *   ServeChoice.tap(st, button)       and the screen draws html() again (ServeChoice.redraw does both and keeps the focus)
 *   ServeChoice.value(st)             { frequency, times, at } – what Store.joinServing, serveChange and setServing take
 *   ServeChoice.problem(st)           why it can't be saved yet, in words, or ''
 *   ServeChoice.summary(st, name)     "Reader: Monthly, at 8am or 10am"
 *
 * Any of my services (the start): one "how often" for all the chosen services together (at = {}). Different for each service: each has its own
 * line in at, so "monthly" at 8am and at 10am can be two services a month. A record where only some services have their own keeps that shape:
 * one row for the others together. Nothing here saves anything, and it never reads a record's boxes itself: Serving.choice does. */
(function () {
  'use strict';
  var H = Hub, esc = H.esc, S = Store, T = I18n.t;

  function label(id) { return Serving.slotLabel(id, S.settings()); }
  function day() { return RosterCore.churchDay(Date.now()); }
  function anyOf(words) { return words.length < 2 ? words.join('') : T('{list} or {last}', { list: words.slice(0, -1).join(', '), last: words[words.length - 1] }); }
  function copy(o) { return Object.assign({}, o); }

  function start(o) {
    var st = { pos: o.pos, slots: Serving.positionSlots(o.pos, S.settings()), on: {}, at: {}, each: false, freq: Serving.JOIN_FREQ, open: !o.folded };
    if (o.skill) {
      // The record as it would read with no break: a break keeps how often they serve, and isn't changed here
      var c = Serving.choice(Object.assign({}, o.skill, { pause: null }), o.pos, S.settings(), day());
      c.served.forEach(function (id) { st.on[id] = true; });
      var words = [];
      c.commits.forEach(function (m) {
        var f = m.frequency === 'break' ? '' : m.frequency;   // the old word "break": how often they served was lost long ago
        if (m.slot) { st.at[m.slot] = f || Serving.USUAL_FREQ; words.push(st.at[m.slot]); } else st.freq = f;
      });
      if (c.commits.length && c.commits.every(function (m) { return m.slot; })) st.freq = Serving.rarest(words);
      st.each = Object.keys(st.at).length > 0;
    } else {
      // nothing ticked: whoever adds or joins chooses the services (2 Jan 2027). only: start with that one (the others can still be tapped);
      // a position at one service asks nothing
      var one = st.slots.some(function (x) { return x.id === o.only; });
      st.slots.forEach(function (x) { if (one ? x.id === o.only : st.slots.length < 2) st.on[x.id] = true; });
    }
    st.was = { on: copy(st.on), at: copy(st.at) };
    return st;
  }

  function chosen(st) { return st.slots.filter(function (x) { return st.on[x.id]; }).map(function (x) { return x.id; }); }
  /** The chosen services with no "how often" of their own. */
  function together(st) { return chosen(st).filter(function (id) { return !st.each || !st.at[id]; }); }

  function value(st) {
    var ids = chosen(st), at = {};
    if (st.each) ids.forEach(function (id) { if (st.at[id]) at[id] = st.at[id]; });
    return { frequency: st.freq, times: Serving.timesFor(ids, st.slots), at: at };
  }
  function problem(st) {
    if (st.slots.length && !chosen(st).length) return T('Tap at least one service.');
    if (!st.freq && (together(st).length || !st.slots.length)) return T('Tap how often.');
    return '';
  }
  function summary(st, name) {
    if (problem(st)) return '';
    var v = value(st), k = { positionId: st.pos.id, frequency: v.frequency, times: v.times, at: v.at };
    return T('{name}: {what}', { name: name, what: Serving.choice(k, st.pos, S.settings(), day()).lines.join(' · ') });
  }

  /* ---------- the chips ---------- */
  function chip(prefix, data, on, text, style) {
    return '<button type="button" class="pchip' + (on ? ' on' : '') + '" aria-pressed="' + on + '" data-act="' + prefix + ':choose"' +
      Object.keys(data).map(function (k) { return ' data-' + k + '="' + esc(data[k]) + '"'; }).join('') + (style ? ' style="' + style + '"' : '') + '>' + esc(text) + '</button>';
  }
  function group(name, chips) { return '<div class="pchips" role="group" aria-label="' + esc(name) + '">' + chips + '</div>'; }
  function link(prefix, k, text) { return '<button type="button" class="link sc-link" data-act="' + prefix + ':choose" data-k="' + k + '">' + esc(text) + '</button>'; }
  /** A "how often" chip row. slot: the service it is for, or '' for the one shared by the others. */
  function freqRow(prefix, current, slot, name) {
    return group(name, Serving.freqChoices(current === 'break' ? '' : current).map(function (f) {
      var d = { k: 'freq', v: f[0] }; if (slot) d.s = slot;
      return chip(prefix, d, current === f[0], T(f[1]));
    }).join(''));
  }
  function theme(x) { return RosterServices.themeStyle(Serving.themeOf(x)); }
  function svcChip(x) { return '<span class="svc-chip" style="' + theme(x) + '">' + esc(label(x.id)) + '</span>'; }

  function servicesPart(st, prefix) {
    if (st.slots.length === 1) {   // nothing to choose, so say why (and, for the church office, where to change it)
      var one = st.slots[0], office = prefix === 'people' || prefix === 'rosters';
      return '<div class="sc-part sc-one"><span class="fl">' + T('Service') + '</span><div class="pchips">' + svcChip(one) + '</div><p class="hint sc-hint">' +
        T('This position only runs at {service}.', { service: esc(label(one.id)) }) + (office ? ' ' + T('To add another service, go to Rosters → Set up → Services.') : '') + '</p></div>';
    }
    if (!st.slots.length) return '';
    var q = T('Which services?');
    return '<div class="sc-part sc-services"><span class="fl">' + q + '</span>' + group(q, st.slots.map(function (x) {
      return chip(prefix, { k: 'svc', v: x.id }, !!st.on[x.id], label(x.id), theme(x));
    }).join('')) + '</div>';
  }
  /** st.other: someone is choosing for other people (the church office's Add window), so never "my". */
  function anyWords(st) { return st.other ? T('Any of their services') : T('Any of my services'); }
  /** How it is said in the line "You'll usually be asked about once a month". */
  function usualLine() { return T('You’ll usually be asked about once a month.'); }
  function howPart(st, prefix) {
    var ids = chosen(st), many = ids.length > 1, q = T('How often');
    if (!st.open) return '<p class="sc-part sc-usual">' + usualLine() + ' ' + link(prefix, 'open', T('Change')) + '</p>';
    if (!st.each) {
      var title = many ? anyWords(st) : q;
      return '<div class="sc-part sc-how"><span class="fl">' + title + '</span>' + (many ? '<p class="hint sc-hint">' + T('One “how often” for all of them together, at whichever service suits.') + '</p>' : '') +
        freqRow(prefix, st.freq, '', title) + (many ? link(prefix, 'each', T('Different for each service')) : '') + '</div>';
    }
    var rest = together(st), rows = '';
    if (rest.length) {
      var name = anyOf(rest.map(label));
      rows += '<div class="sc-row" data-s="">' + '<span class="sc-name"><b>' + esc(name) + '</b>' + (rest.length > 1 ? ' <small class="muted">' + T('at whichever service suits') + '</small>' : '') + '</span>' + freqRow(prefix, st.freq, '', name) + '</div>';
    }
    st.slots.forEach(function (x) {
      if (st.on[x.id] && st.at[x.id]) rows += '<div class="sc-row" data-s="' + esc(x.id) + '"><span class="sc-name">' + svcChip(x) + '</span>' + freqRow(prefix, st.at[x.id], x.id, label(x.id)) + '</div>';
    });
    var two = st.slots.filter(function (x) { return st.on[x.id]; }).concat(st.slots).filter(function (x, i, a) { return a.indexOf(x) === i; }).slice(0, 2);
    return '<div class="sc-part sc-how"><span class="fl">' + q + '</span>' + rows +
      (two.length === 2 ? '<p class="hint">' + esc(T('Monthly at {a} and monthly at {b} can be two services a month. Monthly at either is one.', { a: label(two[0].id), b: label(two[1].id) })) + '</p>' : '') +
      '<p class="sc-links">' + (rest.length > 1 ? link(prefix, 'each', T('Different for each service')) : '') + link(prefix, 'any', anyWords(st)) + '</p></div>';
  }
  /** The services first (they have to be chosen), then how often. */
  function html(st, prefix) {
    return '<div class="sc">' + servicesPart(st, prefix) + howPart(st, prefix) + '</div>';
  }

  function tap(st, el) {
    var k = el.dataset.k, v = el.dataset.v, s = el.dataset.s;
    if (k === 'svc') {
      st.on[v] = !st.on[v];
      if (!st.on[v]) delete st.at[v];
      else if (st.was.at[v]) { st.at[v] = st.was.at[v]; st.each = true; }
      else if (st.each && !st.was.on[v]) st.at[v] = st.freq || Serving.JOIN_FREQ;
    } else if (k === 'freq') { if (s) st.at[s] = v; else st.freq = v; }
    else if (k === 'each') { chosen(st).forEach(function (id) { st.at[id] = st.at[id] || st.freq || Serving.JOIN_FREQ; }); st.each = true; }
    else if (k === 'any') { st.at = {}; st.each = false; }
    else if (k === 'open') st.open = true;
  }
  /** After a tap: draw the chips again in their box, with the focus where it was (for a keyboard). */
  function redraw(st, el, box, prefix) {
    var d = copy(el.dataset);
    tap(st, el);
    box.innerHTML = html(st, prefix);
    var same = [].filter.call(box.querySelectorAll('[data-k]'), function (b) { return b.dataset.k === d.k && b.dataset.v === d.v && b.dataset.s === d.s; })[0];
    var next = same || box.querySelector(d.k === 'open' ? '.sc-how .pchip.on' : '.sc-link, .pchip.on');
    if (next) next.focus();
  }

  window.ServeChoice = { start: start, html: html, tap: tap, redraw: redraw, value: value, problem: problem, summary: summary, freqRow: freqRow };
})();
