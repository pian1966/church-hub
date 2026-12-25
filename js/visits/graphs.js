/* Church & Trellis – Pastoral care: the graphs, in plain SVG (no libraries), in the calm style of the Usage page. Visits for each month by kind, the
 * coverage ring, the load by visitor and a person's care timeline. Every graph has its numbers written beside it or under "See the numbers", and uses
 * an icon or a word as well as a colour. They draw what they are given: the sums come from Visits.* and the summary documents, never from a list of visits. */
var VisitsGraphs = (function () {
  'use strict';
  var H = Hub, T = I18n.t, TN = I18n.tn, esc = H.esc;
  /** The nine kinds of contact in three groups, so a graph has three calm colours, not nine. */
  var GROUPS = [['visits', ['visit', 'hospital', 'welfare', 'newcomer', 'bereavement']], ['calls', ['call', 'video']], ['prayer', ['prayer', 'communion']]];
  function groupWord(g) { return { visits: T('Visits'), calls: T('Calls'), prayer: T('Prayer and communion') }[g]; }
  function groupOf(n) {
    var o = {}; GROUPS.forEach(function (g) { o[g[0]] = g[1].reduce(function (a, k) { return a + ((n || {})[k] || 0); }, 0); });
    return o;
  }
  function monthLabel(ym) { try { return I18n.mon()[+ym.slice(5) - 1] || ym.slice(5); } catch (x) { return ym.slice(5); } }   // the app's own month names: a phone's own Sesotho list calls June "Jan"
  /** Visits for each month, by kind: stacked columns. months: [{ ym, n: { kind: count } }] (oldest first). */
  function monthly(months) {
    var rows = (months || []).map(function (m) { var g = groupOf(m.n); return { ym: m.ym, g: g, total: g.visits + g.calls + g.prayer }; });
    var max = Math.max(4, Math.max.apply(null, rows.map(function (r) { return r.total; }).concat([0]))), W = 360, Hh = 170, base = 140, top = 14, step = W / Math.max(1, rows.length), bw = Math.min(28, step * 0.55);
    var svg = '<svg class="vg-svg" viewBox="0 0 ' + W + ' ' + Hh + '" role="img" aria-label="' + esc(T('Visits for each month')) + '"><line class="vg-axis" x1="0" y1="' + base + '" x2="' + W + '" y2="' + base + '"/>';
    rows.forEach(function (r, i) {
      var x = i * step + (step - bw) / 2, y = base;
      GROUPS.forEach(function (g) {
        var h = r.g[g[0]] / max * (base - top);
        if (h > 0) { y -= h; svg += '<rect class="vg-' + g[0] + '" x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + h.toFixed(1) + '" rx="3"/>'; }
      });
      svg += '<text class="vg-val" x="' + (x + bw / 2).toFixed(1) + '" y="' + (y - 4).toFixed(1) + '" text-anchor="middle">' + (r.total || '') + '</text><text class="vg-lab" x="' + (x + bw / 2).toFixed(1) + '" y="' + (base + 16) + '" text-anchor="middle">' + I18n.monLines(+r.ym.slice(5) - 1).map(function (x2, n) { return n ? '<tspan x="' + (x + bw / 2).toFixed(1) + '" dy="11">' + esc(x2) + '</tspan>' : esc(x2); }).join('') + '</text>';
    });
    svg += '</svg>';
    var legend = '<p class="vg-legend">' + GROUPS.map(function (g) { return '<span class="vg-' + g[0] + '">' + esc(groupWord(g[0])) + '</span>'; }).join('') + '</p>';
    var table = '<details class="vg-nums"><summary>' + esc(T('See the numbers')) + '</summary><table class="vg-table"><thead><tr><th></th>' + GROUPS.map(function (g) { return '<th>' + esc(groupWord(g[0])) + '</th>'; }).join('') + '</tr></thead><tbody>' +
      rows.map(function (r) { return '<tr><th>' + esc(monthLabel(r.ym) + ' ' + r.ym.slice(0, 4)) + '</th>' + GROUPS.map(function (g) { return '<td>' + r.g[g[0]] + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></details>';
    return svg + legend + table;
  }
  /** The coverage ring: share (0 to 1) of households visited within the church's "a while". */
  function ring(share, caption) {
    var r = 46, c = 2 * Math.PI * r, f = Math.max(0, Math.min(1, share || 0)), pct = Math.round(f * 100);
    return '<figure class="vg-ring"><svg viewBox="0 0 120 120" role="img" aria-label="' + esc(T('{n} per cent of households visited', { n: pct })) + '"><circle class="vg-ring-bg" cx="60" cy="60" r="' + r + '"/>' +
      '<circle class="vg-ring-on" cx="60" cy="60" r="' + r + '" stroke-dasharray="' + (c * f).toFixed(1) + ' ' + c.toFixed(1) + '" transform="rotate(-90 60 60)"/><text class="vg-ring-n" x="60" y="68" text-anchor="middle">' + pct + '%</text></svg>' +
      '<figcaption>' + esc(caption || '') + '</figcaption></figure>';
  }
  /** Bars written with their numbers: rows [{ name, value, of, note, warn }]. */
  function bars(rows, unit) {
    var max = Math.max(1, Math.max.apply(null, (rows || []).map(function (r) { return r.of || r.value; }).concat([0])));
    return '<ul class="vg-bars">' + (rows || []).map(function (r) {
      return '<li' + (r.warn ? ' class="warn"' : '') + '><span class="vg-name">' + esc(r.name) + '</span><span class="vg-track"><i style="width:' + Math.round(r.value / max * 100) + '%"></i></span><b>' + r.value + (unit ? ' ' + esc(unit) : '') + '</b>' +
        (r.note ? '<small>' + esc(r.note) + '</small>' : '') + '</li>';
    }).join('') + '</ul>';
  }
  /** A person's care timeline: a dot for each visit along the last 12 months (the longer list is below it). */
  function strip(visits, today) {
    var vs = (visits || []).filter(function (v) { return !v.void && v.day; });
    if (!vs.length) return '';
    var end = Date.parse(today + 'T00:00:00Z'), span = 365 * 864e5, W = 360;
    var dots = vs.map(function (v) {
      var t = Date.parse(String(v.day).slice(0, 10) + 'T00:00:00Z'), x = 10 + (1 - Math.max(0, Math.min(1, (end - t) / span))) * (W - 20);
      return '<circle class="vg-dot vg-' + (v.kind === 'call' || v.kind === 'video' ? 'calls' : v.kind === 'prayer' || v.kind === 'communion' ? 'prayer' : 'visits') + '" cx="' + x.toFixed(1) + '" cy="22" r="6"/>';
    }).join('');
    return '<figure class="vg-strip"><svg viewBox="0 0 ' + W + ' 44" role="img" aria-label="' + esc(TN('{n} visit in the last year', '{n} visits in the last year', vs.length)) + '"><line class="vg-axis" x1="0" y1="34" x2="' + W + '" y2="34"/>' + dots +
      '<text class="vg-lab" x="2" y="43">' + esc(T('A year ago')) + '</text><text class="vg-lab" x="' + (W - 2) + '" y="43" text-anchor="end">' + esc(T('Today')) + '</text></svg></figure>';
  }
  return { GROUPS: GROUPS, groupOf: groupOf, groupWord: groupWord, monthly: monthly, ring: ring, bars: bars, strip: strip, monthLabel: monthLabel };
})();
