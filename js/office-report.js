/*
 * Church & Trellis – what a church's app tells Church & Trellis's office once a day: counts for the church as a whole, and never
 * anything about a person (docs/CREATOR-DASHBOARD.md, "What each church reports"; the office's rule okReport in office/firestore.rules
 * refuses any other field). Pure (no screen, no Store): tested with node tests/office-report.test.js.
 * Used by js/store.js (officeRegister, officeMembers, officeReport) and js/mod-support.js (Subscription → Register your church).
 *
 * LIVE: the one switch for registering a church on its own page and for the daily counts; on since 29 Dec 2026 (the owner's yes). While false nothing here talks to the office
 * and nobody sees the page. It is apart from the prayer circle's switch (Coffee.CIRCLE_LIVE): either may be on without the other.
 * Read each time as OfficeReport.LIVE, so a test can switch it.
 */
var OfficeReport = (function () {
  'use strict';
  var node = typeof require === 'function' && typeof module !== 'undefined';
  var A = node ? require('./access.js') : Access, C = node ? require('./coffee.js') : Coffee, U = node ? require('./usage.js') : Usage,
    W = node ? require('./countries.js') : Countries;
  var LIVE = true, MAX = 1000000, MOST = 100000;
  // Of the older parts (Access.APPS), those that are off until switched on; the newer ones say so themselves (Access.PARTS optIn)
  var OPT_IN = ['life', 'leaders', 'library', 'archive'];

  /** The number of official members as typed ("1 250", "1,250") → a whole number from 1 to 1 000 000, or 0 when it isn't one. */
  function members(v) {
    var s = String(v == null ? '' : v).replace(/\s/g, '').replace(/,(?=\d{3}(,|$))/g, '');
    var n = /^\d{1,7}$/.test(s) ? +s : 0;
    return n <= MAX ? n : 0;
  }
  /** A contact address the office's rule accepts. */
  function okEmail(v) { v = String(v || ''); return v.length <= 254 && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v); }

  /** The parts of the app that are switched on (Settings → Apps), as short ids – the same answer as Hub.isOn in js/app.js. */
  function partsOn(settings) {
    var on = (settings || {}).modules || {};
    return A.apps().map(function (a) { return a[0]; }).filter(function (id) {
      if (id === 'library' || id === 'archive') return on.library === true || on.archive === true;
      return OPT_IN.indexOf(id) >= 0 || (A.part(id) || {}).optIn ? on[id] === true : on[id] !== false;
    });
  }

  /** How the church gives: { plan, billing, monthly_zar, holiday_months }. A price in another currency than rand is left out, never converted. */
  function giving(settings, today) {
    var st = settings || {}, sub = st.support || {}, state = C.status(sub, today).state, out = { plan: 'none', billing: null, holiday_months: 0 };
    if (state === 'pray') out.plan = 'praying';
    else if (state === 'holiday') out.plan = 'payment_holiday';
    else if (state === 'ok' || state === 'soon' || state === 'due') out.plan = 'paying';   // more than 30 days late ('late') no longer counts as paying
    if (out.plan === 'paying' || out.plan === 'payment_holiday') out.billing = sub.plan === 'year' ? 'annual' : 'monthly';
    if (out.plan === 'payment_holiday') {   // the holidays in a row, up to and including this one
      var list = (sub.holidays || []).filter(function (h) { return h && h.from <= today; }).sort(function (a, b) { return a.from < b.from ? 1 : -1; });
      for (var i = 0; i < list.length && (!i || list[i].until === list[i - 1].from); i++) out.holiday_months++;
    }
    var cup = C.cupOf(sub, W.church(st).code), month = Math.round(cup.price * (sub.plan === 'year' ? C.YEAR_COFFEES / 12 : 1) * 100) / 100;
    if (out.plan === 'paying' && cup.currency === 'ZAR' && month > 0 && month <= MOST) out.monthly_zar = month;
    return out;
  }

  /**
   * The church's counts, exactly as the office's rule allows (js/office.js adds sentAt), or null while the church has not given its number
   * of official members. lists: { people } – what an Administrator's phone already holds; nothing is read for this.
   *   members_total      the number the Administrator entered (settings.officeReg.members)
   *   members_on_app     people still at the church who have ever signed in (Usage.eligible; the office's robot never shows more than members_total)
   *   setup_status       'live' once somebody other than an Administrator has signed in; before that 'setting_up'. 'stalled' is the robot's to say
   *   days_since_active  0: the Administrator whose app sends this is signed in today; the robot adds the days since
   * Left out on purpose: modules_used_7d (it needs everyone's use of the app, which is read only when somebody opens Usage) and city
   * (a town is typed freely, and some churches must stay hidden).
   */
  function build(lists, settings, version, today) {
    var st = settings || {}, total = members((st.officeReg || {}).members);
    if (!total) return null;
    var on = ((lists || {}).people || []).filter(function (p) { return U.eligible(p) && !!p.appFirstSeen; });
    var out = Object.assign({
      setup_status: on.some(function (p) { return p.appRole !== 'admin'; }) ? 'live' : 'setting_up',
      members_total: total, members_on_app: Math.min(on.length, MAX), days_since_active: 0,
      prayer_card_current: C.cardCheck(st.prayerCard, today).state === 'ok' ? 'yes' : 'no',
      modules_enabled: partsOn(st)
    }, giving(st, today));
    if (/^\d{1,3}\.\d{1,4}\.\d{1,4}$/.test(version || '')) out.version = version;
    return out;
  }

  return { LIVE: LIVE, MAX: MAX, OPT_IN: OPT_IN, members: members, okEmail: okEmail, partsOn: partsOn, giving: giving, build: build };
})();
if (typeof module !== 'undefined') module.exports = OfficeReport;
