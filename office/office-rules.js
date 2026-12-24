/* Church & Trellis – the owner's dashboard: the sums behind it (pure rules, no screens; tested in tests/office.test.js).
 * The screen is office/office-page.js, on office.html – the owner's page, outside the app (roadmap task 064).
 *
 * It only ever works with COUNTS FOR A CHURCH AS A WHOLE (docs/CREATOR-DASHBOARD.md) – never anything about a person – so it
 * stays true to the promise that no church's data is shared. Nothing here reads a church's own project.
 *
 * Input rows (one per church), as the office robot (task 063) will send them:
 *   { church, city, country, setup_status: 'live' | 'setting_up' | 'stalled', plan: 'paying' | 'payment_holiday' | 'praying' | 'trial' | 'none',
 *     billing, monthly_zar, members_total, members_on_app, days_since_active, version, prayer_card_current: 'yes' | 'no', holiday_months, age_months }
 *
 *   summary(churches)            → the headline figures (people and income count live churches only)
 *   attention(churches)          → churches worth a look, each with its FIRST reason only
 *   plans(churches)              → live churches by way of paying
 *   countries(churches)          → live churches by country, most first
 *   versions(churches)           → live churches by app version, newest first
 *   modules(modules, churches)   → each part of the app: % of live churches that switched it on / used it in the last 7 days
 *   csv(churches)                → the churches table as a spreadsheet file (CSV), the table's own columns only
 *   oneYearFrom(date)            → 'YYYY-MM-DD' one year after the given day (29 Feb becomes 28 Feb)
 *   isOwner(snapshotExists)      → yes/no: the owner check (the office has an owners/{email} entry for the signed-in address)
 *   monthlyRows(docs)            → [{ id: 'yyyy-mm', ...row }] sorted by month, with row.month = the yyyy-mm key
 *   grantFor(why, email, today)  → { until, why, by } for grants/{projectId}, or null when the reason is empty
 *   confirmed(entry)             → is this churches/{projectId} record confirmed? Only `verified: true` itself, never a word
 *   toConfirm(docs)              → the registrations still to confirm, newest first; docs: [{ id, data }]
 *   sameEntry(a, b)              → is it still the registration the owner is looking at (who, when, name, country, contact)?
 *   churchId(text)               → a church id as typed or pasted, tidied; '' when it can't be one
 */
var Office = (function () {
  'use strict';
  var QUIET_DAYS = 30, LONG_HOLIDAY = 3;

  function num(v) { var n = Number(v); return isFinite(n) ? n : 0; }
  function sum(rows, f) { return rows.reduce(function (t, r) { return t + num(f(r)); }, 0); }
  function live(churches) { return (churches || []).filter(function (c) { return c.setup_status === 'live'; }); }
  function pct(part, whole) { return whole ? Math.round(100 * part / whole) : 0; }
  function byName(a, b) { return a < b ? -1 : a > b ? 1 : 0; }

  function summary(churches) {
    var all = churches || [], l = live(all);
    var paying = l.filter(function (c) { return c.plan === 'paying'; }).length;
    var total = sum(l, function (c) { return c.members_total; }), on = sum(l, function (c) { return c.members_on_app; });
    return {
      live: l.length, not_live: all.length - l.length, paying: paying, paying_pct: pct(paying, l.length),
      members_total: total, members_on_app: on, uptake_pct: pct(on, total),
      income_zar: Math.round(sum(l, function (c) { return c.monthly_zar; })), attention: attention(all).length
    };
  }

  function reasonFor(c) {
    if (c.setup_status === 'stalled') return { reason: 'Setup stalled', severity: 1 };
    if (c.setup_status !== 'live') return null;
    if (c.days_since_active != null && num(c.days_since_active) > QUIET_DAYS) return { reason: 'No sign-in for ' + num(c.days_since_active) + ' days', severity: 2 };
    if (c.plan === 'payment_holiday' && num(c.holiday_months) >= LONG_HOLIDAY) return { reason: 'Payment holiday for ' + num(c.holiday_months) + ' months', severity: 3 };
    if (c.prayer_card_current === 'no') return { reason: 'Prayer card out of date', severity: 4 };
    return null;
  }

  function attention(churches) {
    var out = [];
    (churches || []).forEach(function (c) {
      var r = reasonFor(c);
      if (r) out.push({ church: c.church, city: c.city, country: c.country, reason: r.reason, severity: r.severity });
    });
    return out.sort(function (a, b) { return a.severity - b.severity || byName(a.church, b.church); });
  }

  function plans(churches) {
    var l = live(churches);
    return [['paying', 'Paying'], ['payment_holiday', 'Payment holiday'], ['praying', 'Praying instead'], ['trial', 'Trial']].map(function (p) {
      return { plan: p[0], label: p[1], churches: l.filter(function (c) { return c.plan === p[0]; }).length };
    });
  }

  function tally(rows, key) {
    var m = {}, order = [];
    rows.forEach(function (c) { var k = c[key]; if (!(k in m)) { m[k] = 0; order.push(k); } m[k]++; });
    return order.map(function (k) { return { key: k, churches: m[k] }; });
  }

  function countries(churches) {
    return tally(live(churches), 'country').map(function (r) { return { country: r.key, churches: r.churches }; })
      .sort(function (a, b) { return b.churches - a.churches || byName(a.country, b.country); });
  }

  function versionKey(v) { return String(v).split('.').map(Number); }
  function versions(churches) {
    return tally(live(churches).filter(function (c) { return c.version != null; }), 'version').map(function (r) { return { version: r.key, churches: r.churches }; })
      .sort(function (a, b) {
        var x = versionKey(b.version), y = versionKey(a.version);
        for (var i = 0; i < Math.max(x.length, y.length); i++) { var d = (x[i] || 0) - (y[i] || 0); if (d) return d; }
        return 0;
      });
  }

  function modules(mods, churches) {
    var n = live(churches).length;
    return (mods || []).map(function (m) { return { module: m.module, enabled_pct: pct(num(m.churches_enabled), n), used_pct: pct(num(m.churches_used_7d), n) }; })
      .sort(function (a, b) { return b.enabled_pct - a.enabled_pct || byName(a.module, b.module); });
  }

  var CSV_COLUMNS = [['Church', 'church'], ['City', 'city'], ['Country', 'country'], ['Status', 'setup_status'], ['Plan', 'plan'],
    ['On the app', 'members_on_app'], ['On records', 'members_total'], ['Days since last sign-in', 'days_since_active'], ['Version', 'version']];
  function csvCell(v) {
    var t = v == null ? '' : String(v);
    if (/^[=+\-@\t\r]/.test(t) && isNaN(Number(t))) t = "'" + t;   // so a spreadsheet never runs a church name as a formula
    return /[",\r\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t;
  }
  function csv(churches) {
    var lines = [CSV_COLUMNS.map(function (c) { return csvCell(c[0]); }).join(',')];
    (churches || []).forEach(function (r) { lines.push(CSV_COLUMNS.map(function (c) { return csvCell(r[c[1]]); }).join(',')); });
    return lines.join('\r\n') + '\r\n';
  }

  function two(n) { return (n < 10 ? '0' : '') + n; }
  function oneYearFrom(date) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(date));
    if (!m) return null;
    var y = Number(m[1]) + 1, mo = Number(m[2]), d = Number(m[3]);
    if (mo === 2 && d === 29) d = 28;
    return y + '-' + two(mo) + '-' + two(d);
  }

  function isOwner(snapshotExists) { return snapshotExists === true; }

  function monthlyRows(docs) {
    return (docs || []).map(function (d) { var r = {}; Object.keys(d.data || {}).forEach(function (k) { r[k] = d.data[k]; }); r.month = d.id; return r; })
      .sort(function (a, b) { return byName(a.month, b.month); });
  }

  function grantFor(why, email, today) {
    var w = String(why == null ? '' : why).trim();
    if (!w || !email) return null;
    return { until: oneYearFrom(today), why: w.slice(0, 300), by: String(email) };
  }

  function confirmed(entry) { return !!entry && entry.verified === true; }
  /** A moment as a number: the office's own time stamp, or a plain number. */
  function when(t) { return t && typeof t.toMillis === 'function' ? t.toMillis() : num(t); }
  function toConfirm(docs) {
    return (docs || []).filter(function (d) { return d && d.data && !confirmed(d.data); })
      .sort(function (a, b) { return when(b.data.createdAt) - when(a.data.createdAt) || byName(a.id, b.id); });
  }
  function sameEntry(a, b) {
    return !!a && !!b && when(a.createdAt) === when(b.createdAt) && ['ownerEmail', 'name', 'country', 'contactEmail'].every(function (k) { return a[k] === b[k]; });
  }
  function churchId(text) {
    var t = String(text == null ? '' : text).trim().toLowerCase();
    return /^[a-z][a-z0-9-]{4,29}$/.test(t) ? t : '';
  }

  /** A part's id from the robot ('care', 'midweek-groups') as words for the screen ('Care', 'Midweek groups'). Sample names already read well. */
  function moduleName(id) {
    var t = String(id == null ? '' : id).replace(/[_-]+/g, ' ').trim();
    return t ? t.charAt(0).toUpperCase() + t.slice(1) : '';
  }

  var Office = { confirmed: confirmed, toConfirm: toConfirm, sameEntry: sameEntry, churchId: churchId, moduleName: moduleName, csv: csv, oneYearFrom: oneYearFrom, isOwner: isOwner, monthlyRows: monthlyRows, grantFor: grantFor, summary: summary, attention: attention, plans: plans, countries: countries, versions: versions, modules: modules, QUIET_DAYS: QUIET_DAYS, LONG_HOLIDAY: LONG_HOLIDAY };
  if (typeof module !== 'undefined' && module.exports) { module.exports = Office; }
  return Office;
})();
