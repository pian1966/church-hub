/* Church & Trellis – Pastoral care: the Map. OpenStreetMap through Leaflet, which is kept in this repository (assets/leaflet, never a CDN) and loaded,
 * with the map's tiles, only when the Map tab is opened (the service worker keeps the tiles for offline). One pin for each household from
 * careTally/last: its colour and its icon both say how recent the last visit was. Filters, a Gaps layer, and Plan a round (pick households, open the
 * route in Google or Apple Maps). The church's setting (Settings → Pastoral care → The map) decides: exact places, area only (Visits.fuzz: a spot about a
 * kilometre out, with no route) or no map at all. Who may open it is Hub.can('visits.overview'). The last visit is fetched only when a pin is tapped. */
var VisitsMap = (function () {
  'use strict';
  var H = Hub, S = Store, T = I18n.t, TN = I18n.tn, esc = H.esc, P = VisitsParts, O = VisitsOverview;
  var M = { map: null, el: null, filter: 'all', group: '', gaps: false, plan: false, picked: [], view: null, loading: false, failed: false, pins: {} };
  var LEAFLET = 'assets/leaflet/leaflet.js?v=1.9.4', LEAFLET_CSS = 'assets/leaflet/leaflet.css?v=1.9.4';
  var TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';

  function mode() { return (S.settings() || {}).visitsMap || 'on'; }
  function available() { return mode() !== 'off'; }
  function loadLeaflet() {
    if (window.L && window.L.map) return Promise.resolve();
    if (M.loading) return M.loading;
    M.loading = new Promise(function (ok, no) {
      if (!document.querySelector('link[data-leaflet]')) { var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = LEAFLET_CSS; l.setAttribute('data-leaflet', '1'); document.head.appendChild(l); }
      var s = document.createElement('script'); s.src = LEAFLET; s.onload = function () { ok(); }; s.onerror = function () { M.loading = null; no(new Error('leaflet')); }; document.head.appendChild(s);
    });
    return M.loading;
  }
  /** Where a household is: the first person in it with a latitude and longitude on their address (plain decimals). */
  function spot(hid) {
    var ps = O.hhPeople(hid);
    for (var i = 0; i < ps.length; i++) { var a = ps[i].address; if (a && typeof a.lat === 'number' && typeof a.lng === 'number') return { lat: a.lat, lng: a.lng }; }
    return null;
  }
  /** How recent: 'new' within a month, 'mid' within the church's "a while", 'gap' older, 'never'. */
  function recency(day) {
    var today = P.day();
    if (!day) return 'never';
    if (day >= Visits.add(today, -30)) return 'new';
    return day >= Visits.addMonths(today, -O.notMonths()) ? 'mid' : 'gap';
  }
  var REC = { 'new': ['check', function () { return T('Visited this month'); }], mid: ['clock', function () { return T('Visited a while ago'); }], gap: ['alert', function () { return T('Not visited in a while'); }], never: ['quiet', function () { return T('Never visited'); }] };
  function groupHouseholds(gid) {
    var g = (S.list('careGroups') || []).filter(function (x) { return x.id === gid; })[0], hs = {};
    if (g) (g.memberIds || []).forEach(function (id) { var p = P.person(id); if (p) hs[O.hhOf(p)] = 1; });
    return hs;
  }
  /** Every household that has a place and passes the filters. */
  function pins() {
    var last = O.doc('careTally/last'), h = O.lastDays(last).h, inGroup = M.group ? groupHouseholds(M.group) : null, out = [];
    O.households().forEach(function (hid) {
      if (inGroup && !inGroup[hid]) return;
      var at = spot(hid); if (!at) return;
      var day = h[hid] || '', rec = recency(day);
      if (M.filter === 'new' && rec !== 'new') return; if (M.filter === 'gap' && rec !== 'gap' && rec !== 'never') return; if (M.filter === 'never' && rec !== 'never') return;
      if (M.filter === 'list' && !O.hhPeople(hid).some(function (p) { var e = P.entry(p.id); return e && e.open; })) return;
      var shown = mode() === 'area' ? Visits.fuzz(at.lat, at.lng) : at;
      out.push({ hid: hid, lat: shown.lat, lng: shown.lng, exact: at, day: day, rec: rec, label: O.hhLabel(hid) });
    });
    return out;
  }
  function chip(k, v, label) { return '<button type="button" class="v-chip' + (M.filter === v ? ' on' : '') + '" role="radio" aria-checked="' + (M.filter === v) + '" data-act="visits:mapfilter" data-v="' + v + '"><span>' + esc(label) + '</span></button>'; }
  function page() {
    if (!available()) return P.empty(T('The map is switched off'), T('Your church has chosen not to show places on a map. An Administrator can change this in Settings → Pastoral care.'), '');
    var groups = (S.list('careGroups') || []).filter(function (g) { return g.type !== 'life'; }), ps = pins(), all = O.households().length, last = O.doc('careTally/last');
    var list = ps.slice().sort(function (a, b) { return (a.day || '') < (b.day || '') ? -1 : 1; });
    return '<div class="v-mapwrap">' +
      '<div class="v-map-top"><div class="v-chips" role="radiogroup" aria-label="' + esc(T('Show')) + '">' + chip('f', 'all', T('Everyone')) + chip('f', 'new', T('Visited this month')) + chip('f', 'gap', T('Not visited in a while')) + chip('f', 'list', T('On the care list')) + '</div>' +
      '<div class="v-map-tools">' + (groups.length ? '<select data-vmap="group" data-plain aria-label="' + esc(T('Care Group')) + '"><option value="">' + esc(T('All Care Groups')) + '</option>' + groups.map(function (g) { return '<option value="' + esc(g.id) + '"' + (M.group === g.id ? ' selected' : '') + '>' + esc(g.name || T('Care Group')) + '</option>'; }).join('') + '</select>' : '') +
      '<button type="button" class="btn small' + (M.gaps ? ' primary' : '') + '" aria-pressed="' + M.gaps + '" data-act="visits:mapgaps" title="' + esc(T('Shine a light on the households nobody has visited in a while')) + '">' + P.ico('alert', 16) + esc(T('Gaps')) + '</button>' +
      (mode() === 'on' ? '<button type="button" class="btn small' + (M.plan ? ' primary' : '') + '" aria-pressed="' + M.plan + '" data-act="visits:mapplan" title="' + esc(T('Pick households and open the route in a maps app')) + '">' + P.ico('pin', 16) + esc(T('Plan a round')) + '</button>' : '') + '</div></div>' +
      (mode() === 'area' ? '<p class="note info v-map-note">' + P.ico('eye', 16) + ' ' + esc(T('Pins show the area only, about a kilometre from the real place. Routes are not offered.')) + '</p>' : '') +
      (M.plan ? roundBar() : '') +
      '<div id="v-map" class="v-map" role="application" aria-label="' + esc(T('Map of households')) + '">' + (M.failed ? '<p class="v-map-fail">' + esc(T('The map could not be loaded. Check your connection and try again. The list below still works.')) + '</p>' : '') + '</div>' +
      '<p class="hint v-map-count">' + esc(last === undefined ? T('Loading…') : TN('{n} household shown', '{n} households shown', ps.length) + (ps.length < all ? ' · ' + TN('{n} has no place saved yet', '{n} have no place saved yet', all - ps.length) : '')) + '</p>' +
      '<details class="v-map-list"><summary>' + esc(T('See them as a list')) + '</summary>' + (list.length ? '<ul class="v-ov-list">' + list.map(function (x) {
        return '<li class="v-rec-' + x.rec + '">' + P.ico(REC[x.rec][0], 16) + '<span><b>' + esc(x.label) + '</b> · ' + esc(x.day ? T('Last visited {when}', { when: P.ago(x.day) }) : REC[x.rec][1]()) + '</span></li>';
      }).join('') + '</ul>' : '<p class="hint">' + esc(T('No households with a place to show.')) + '</p>') + '</details></div>';
  }
  function roundBar() {
    var ps = M.picked.map(function (h) { return M.pins[h]; }).filter(Boolean), pts = ps.map(function (x) { return x.exact.lat.toFixed(6) + ',' + x.exact.lng.toFixed(6); });
    var g = pts.length ? 'https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=' + pts[pts.length - 1] + (pts.length > 1 ? '&waypoints=' + pts.slice(0, -1).slice(0, 9).join('%7C') : '') : '';
    var a = pts.length ? 'https://maps.apple.com/?dirflg=d&daddr=' + pts.join('+to:') : '';
    return '<div class="v-round-bar">' + (ps.length ? '<ol>' + ps.map(function (x) { return '<li>' + esc(x.label) + ' <button type="button" class="link" data-act="visits:mappick" data-id="' + esc(x.hid) + '" aria-label="' + esc(T('Take {name} out of the round', { name: x.label })) + '">' + H.icon(H.ICON.x, 14) + '</button></li>'; }).join('') + '</ol>' :
      '<p class="hint">' + esc(T('Tap a pin, then “Add to the round”. They are visited in the order you pick them.')) + '</p>') +
      (ps.length ? '<div class="btns"><a class="btn primary" target="_blank" rel="noopener" href="' + g + '">' + esc(T('Open in Google Maps')) + '</a><a class="btn" target="_blank" rel="noopener" href="' + a + '">' + esc(T('Open in Apple Maps')) + '</a></div>' +
        (ps.length > 10 ? '<p class="hint">' + esc(T('Google Maps takes about ten stops. Plan a shorter round for the rest.')) + '</p>' : '') : '') + '</div>';
  }
  function pinHtml(x) {
    var gapOn = M.gaps, dim = gapOn && x.rec !== 'gap' && x.rec !== 'never', picked = M.picked.indexOf(x.hid) >= 0;
    return '<span class="v-pin v-rec-' + x.rec + (dim ? ' dim' : '') + (gapOn && !dim ? ' glow' : '') + (picked ? ' picked' : '') + '">' + P.ico(REC[x.rec][0], 16) + (picked ? '<i>' + (M.picked.indexOf(x.hid) + 1) + '</i>' : '') + '</span>';
  }
  function popup(x, extra) {
    return '<div class="v-pop"><b>' + esc(x.label) + '</b><br><span>' + esc(x.day ? T('Last visited {when}', { when: P.ago(x.day) }) : REC[x.rec][1]()) + '</span>' + (extra ? '<br><small>' + esc(extra) + '</small>' : '') +
      (M.plan && mode() === 'on' ? '<br><button type="button" class="btn small primary" data-act="visits:mappick" data-id="' + esc(x.hid) + '">' + esc(M.picked.indexOf(x.hid) >= 0 ? T('Take out of the round') : T('Add to the round')) + '</button>' : '') + '</div>';
  }
  /** The last visit, fetched only now (one person's visits for the latest 3 months): kind and when, never the note. */
  function fetchLast(x, mk) {
    var p = O.hhPeople(x.hid).filter(function (q) { var e = P.entry(q.id); return e && e.open && Visits.canSeeEntry(S.careWho(), e); })[0];
    if (!p) return;
    S.careOpen(p.id, 3).then(function (r) {
      var vs = (r.visits || []).filter(function (v) { return !v.void; }).sort(function (a, b) { return a.day < b.day ? 1 : -1; }), v = vs[0];
      if (v) mk.setPopupContent(popup(x, P.kindWord(v.kind) + ' · ' + P.whereWord(v.where || 'home')));
    }, function () {});
  }
  function draw() {
    var el = document.getElementById('v-map'); if (!el || !available()) return;
    if (M.failed) return;
    loadLeaflet().then(function () {
      el = document.getElementById('v-map'); if (!el || el._lf) return; el._lf = 1;
      if (M.map) { try { M.map.remove(); } catch (x) { /* the page was drawn again */ } }
      var ps = pins(), loc = (S.settings() || {}).location || {}, map = L.map(el, { zoomControl: true, attributionControl: true }).setView([typeof loc.lat === 'number' ? loc.lat : -29.47, typeof loc.lng === 'number' ? loc.lng : 30.23], 12);
      L.tileLayer(TILES, { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors' }).addTo(map);
      M.map = map; M.pins = {};
      ps.forEach(function (x) {
        M.pins[x.hid] = x;
        var mk = L.marker([x.lat, x.lng], { icon: L.divIcon({ className: 'v-pin-wrap', html: pinHtml(x), iconSize: [32, 32], iconAnchor: [16, 16] }), title: x.label, keyboard: true, alt: x.label }).addTo(map);
        mk.bindPopup(popup(x)); mk.on('click', function () { fetchLast(x, mk); });
      });
      if (M.view) map.setView(M.view.c, M.view.z);
      else if (ps.length) map.fitBounds(L.latLngBounds(ps.map(function (x) { return [x.lat, x.lng]; })), { padding: [30, 30], maxZoom: 15 });
      map.on('moveend', function () { M.view = { c: map.getCenter(), z: map.getZoom() }; });
      // The page is drawn again on every change: when it is, draw the map into the new box
      map.on('popupopen', function () { M.open = true; });
    }, function () { M.failed = true; H.render(); });
  }
  function after(p) { if (p && p[0] === 'map') setTimeout(draw, 0); }
  function redraw() { var el = document.getElementById('v-map'); if (el) el._lf = 0; H.render(); }
  var actions = {
    mapfilter: function (el) { M.filter = el.dataset.v; M.view = null; H.render(); },
    mapgaps: function () { M.gaps = !M.gaps; H.render(); },
    mapplan: function () { M.plan = !M.plan; if (!M.plan) M.picked = []; H.render(); },
    mappick: function (el) {
      var h = el.dataset.id, i = M.picked.indexOf(h); if (i >= 0) M.picked.splice(i, 1); else M.picked.push(h);
      if (M.map) { try { M.map.closePopup(); } catch (x) { /* nothing open */ } }
      H.render();
    }
  };
  if (typeof document !== 'undefined') document.addEventListener('change', function (ev) {
    var t = ev.target; if (t && t.getAttribute && t.getAttribute('data-vmap') === 'group') { M.group = t.value; M.view = null; H.render(); }
  });
  return { page: page, after: after, actions: actions, available: available, mode: mode, pins: pins, recency: recency };
})();
