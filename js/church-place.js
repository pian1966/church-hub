/* Church & Trellis – where the church is: its latitude and longitude, checked against OpenStreetMap (pure rules, no screens;
 * tested in tests/church-place.test.js). The screens are in js/mod-settings.js (Settings → General → "Where your church is"), the
 * prayer card in js/coffee.js (`publicCard`) and js/mod-support.js.
 *
 * Why (decided Nov 2026): many small rural churches have no street address, so every church gives the spot it meets as two
 * numbers, and Church & Trellis checks with OpenStreetMap that they are on land, in the church's own country. Other churches
 * pray with that context (the area, the distance, the map) – so it is asked of every church and is not skipped.
 *
 * settings.location = { lat, lng, place, checked: 'YYYY-MM-DD',
 *                       hidden, hiddenReason: 'danger' | 'safety', hiddenSince, hiddenReviewed }
 *   place   the area OpenStreetMap gave back (village, town, district, province, country – never a street)
 *   hidden  the church asked to keep its spot from other churches. It is a deliberate choice, made for safety, not a default:
 *           the church still gives its numbers (they are checked, and the Administrator sees them), but other churches see
 *           only the wide region. A church that keeps its prayer card hidden ("Keep us hidden") is treated the same way.
 *
 * What other churches ever see: the spot rounded to two decimals (about 1 km), never the exact numbers.
 */
var ChurchPlace = (function () {
  'use strict';
  var REVIEW_DAYS = 90;   // a hidden location is looked at again after this long
  var REASONS = { danger: 'Believers here could be in danger if the church is found', safety: 'Another serious safety reason' };
  var AREA = ['hamlet', 'village', 'suburb', 'town', 'city', 'municipality', 'county', 'state_district', 'state'];

  function num(v) { return typeof v === 'number' && isFinite(v); }
  /** The saved location as { lat, lng, … }, or null when the church has not given one. */
  function current(st) {
    var l = st && st.location;
    return l && num(l.lat) && num(l.lng) ? l : null;
  }
  /** True when the church has not given its location yet (a church health check and a nudge use this). */
  function missing(st) { return !current(st); }
  /** The OpenStreetMap question: which place is at these numbers? (Nominatim "reverse"; one question per save, never typed-ahead.) */
  function reverseUrl(lat, lng) {
    return 'https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=10&addressdetails=1&accept-language=en&lat=' + encodeURIComponent(lat) + '&lon=' + encodeURIComponent(lng);
  }
  /** A link that opens the spot on OpenStreetMap. */
  function mapUrl(lat, lng) {
    return 'https://www.openstreetmap.org/?mlat=' + lat + '&mlon=' + lng + '#map=13/' + lat + '/' + lng;
  }
  /** The OpenStreetMap view shown inside the app for the church to confirm by eye: a small window round the spot, with a pin on it. */
  function embedUrl(lat, lng) {
    var d = 0.01, r = function (n) { return Math.round(n * 1e6) / 1e6; };
    return 'https://www.openstreetmap.org/export/embed.html?bbox=' + r(lng - d) + ',' + r(lat - d) + ',' + r(lng + d) + ',' + r(lat + d) +
      '&layer=mapnik&marker=' + lat + ',' + lng;
  }
  /** "Mpophomeni, KwaZulu-Natal, South Africa" from an OpenStreetMap answer – the area only, never a street or house. */
  function placeText(reply) {
    var a = (reply && reply.address) || {}, out = [];
    for (var i = 0; i < AREA.length && out.length < 2; i++) { var v = String(a[AREA[i]] || '').trim(); if (v && out.indexOf(v) < 0) out.push(v); }
    if (a.country) out.push(String(a.country).trim());
    return out.join(', ');
  }
  /**
   * Read OpenStreetMap's answer for a church whose country is `code` (e.g. 'ZA').
   * → { ok: true, place, country }
   *   { ok: false, kind: 'sea' }      nothing there – open water or empty ground OpenStreetMap does not place in any country
   *   { ok: false, kind: 'country', found, foundCode }   the spot is in another country than the church's
   *   { ok: false, kind: 'unreadable' }   an answer we cannot use
   * A church whose country is not known to OpenStreetMap's answer is never refused on that account (kind 'unreadable' only for no answer).
   */
  function judge(reply, code) {
    if (!reply || typeof reply !== 'object') return { ok: false, kind: 'unreadable' };
    if (reply.error) return { ok: false, kind: 'sea' };
    var a = reply.address || {}, got = String(a.country_code || '').toUpperCase();
    if (!got) return { ok: false, kind: 'sea' };
    if (code && got !== String(code).toUpperCase()) return { ok: false, kind: 'country', found: a.country || got, foundCode: got };
    return { ok: true, place: placeText(reply), country: got };
  }
  /**
   * Ask OpenStreetMap (`get` is a function (url) → Promise of the parsed answer; the app passes one built on fetch, the tests a fake).
   * → Promise of judge(…); a failed request gives { ok: false, kind: 'offline' } – the church tries again when it has a signal.
   */
  function check(lat, lng, code, get) {
    return Promise.resolve().then(function () { return get(reverseUrl(lat, lng)); })
      .then(function (reply) { return judge(reply, code); }, function () { return { ok: false, kind: 'offline' }; });
  }
  /** What a church saves. Keeps the privacy choice it already made (changing the numbers does not switch it off). */
  function save(st, spot, today) {
    var old = current(st) || {};
    var l = { lat: spot.lat, lng: spot.lng, place: String(spot.place || ''), checked: today };
    if (old.hidden) { l.hidden = true; l.hiddenReason = old.hiddenReason; l.hiddenSince = old.hiddenSince; l.hiddenReviewed = old.hiddenReviewed; }
    return l;
  }
  /** Keep the spot from other churches. Needs a reason from the list (a deliberate choice) → the new location, or null without one. */
  function hide(st, reason, today) {
    var l = current(st); if (!l || !REASONS[reason]) return null;
    var out = {}; Object.keys(l).forEach(function (k) { out[k] = l[k]; });
    out.hidden = true; out.hiddenReason = reason; out.hiddenSince = out.hiddenReviewed = today;
    return out;
  }
  /** Share the spot with other churches again (no questions asked: it is the way back to the default). */
  function unhide(st) {
    var l = current(st); if (!l) return null;
    var out = {}; Object.keys(l).forEach(function (k) { if (!/^hidden/.test(k)) out[k] = l[k]; });
    return out;
  }
  function days(a, b) { return Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 864e5); }
  /** A hidden location is looked at again every 90 days: "Is this still needed?" → true when it is time. */
  function reviewDue(st, today) {
    var l = current(st); if (!l || !l.hidden) return false;
    var since = l.hiddenReviewed || l.hiddenSince; return !since || days(since, today) >= REVIEW_DAYS;
  }
  /** "Yes, still needed": the church keeps it hidden and the 90 days start again. */
  function reviewed(st, today) { var l = current(st); if (!l || !l.hidden) return null; var out = {}; Object.keys(l).forEach(function (k) { out[k] = l[k]; }); out.hiddenReviewed = today; return out; }
  function round2(n) { return Math.round(n * 100) / 100; }
  /**
   * The spot other churches may see on this church's prayer card: { lat, lng } to two decimals (about 1 km), or null –
   * when the church has none, asked to keep it from others, or keeps its whole prayer card hidden (`discreet`).
   */
  function shared(st, discreet) {
    var l = current(st);
    if (!l || l.hidden || discreet) return null;
    return { lat: round2(l.lat), lng: round2(l.lng) };
  }
  return { REVIEW_DAYS: REVIEW_DAYS, REASONS: REASONS, current: current, missing: missing, reverseUrl: reverseUrl, mapUrl: mapUrl, embedUrl: embedUrl, placeText: placeText,
    judge: judge, check: check, save: save, hide: hide, unhide: unhide, reviewDue: reviewDue, reviewed: reviewed, shared: shared };
})();
if (typeof module !== 'undefined') module.exports = ChurchPlace;
