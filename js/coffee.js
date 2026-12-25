/*
 * Church & Trellis – the subscription: "buy us a coffee". Pure (no screen, no Store), tested with node: tests/coffee.test.js.
 * Used by js/mod-support.js (the Subscription page and the Home prayer card).
 *
 * The idea (decided Nov 2026 by Church & Trellis's owner, replacing the Big Mac a year in docs/architecture/TARGET.md 10.5):
 *   - one café coffee a month, or ten a year when paid yearly (two months free);
 *   - plus, if the church wishes, a gift of whatever it thinks Church & Trellis is worth to it;
 *   - a church may pay for another, under-resourced church;
 *   - a church that cannot afford even one coffee a month uses Church & Trellis for free by promising to pray, every month,
 *     for another church that Church & Trellis shows it. Every church is welcome; nobody is turned away for being poor.
 *   - a church that gives monthly may take a payment holiday – a free month, no questions asked – whenever it needs one;
 *     a church that pays for the year switches to monthly to use it (decided 19 Nov 2026). Nothing is ever locked or deleted.
 *   - every church keeps a prayer card (a photo and two prayer points) and checks it once a month; every week each church
 *     is shown another church's card on everyone's Home (cardForWeek). A paying church may turn that off; a praying one may not.
 *
 * Prices: one cup of what the church would buy where it lives, in its own country's money – a street-stall cup, a café
 * coffee or a coffee-chain latte, as is honest for that church. EXAMPLES has the prices we've looked up (docs/PRICES.md);
 * everywhere else the church types its own.
 * Paying: PayFast (chosen 19 Nov 2026), one payment at a time, through Church & Trellis's payment doorway (PAY_URL,
 * tools/payfast-door.mjs). No bank or account details are kept here or anywhere in the app: they live with PayFast and in
 * the doorway's secret settings on Cloudflare (docs/PAYFAST-SETUP.md). Church & Trellis never sees a card or bank details.
 */
var Coffee = (function () {
  'use strict';
  var AS_OF = '2026-11';
  // The payment doorway (docs/PAYFAST-SETUP.md): 'https://churchandtrellis.com/pay' once the owner has set it up and says
  // PayFast is live. While empty, Pay says "Payments open soon" – and nothing is locked meanwhile.
  var PAY_URL = '';
  var YEAR_COFFEES = 10, MONTH_COFFEES = 1;

  // Each country's own money (ISO 4217), as people write it. whole: no cents shown. Countries not here: US dollars.
  var CURRENCIES = {
    ZAR: ['R', 1], NAD: ['N$', 1], BWP: ['P', 0], ZWG: ['ZiG', 0], ZMW: ['K', 0], MZN: ['MT', 1], LSL: ['M', 1], SZL: ['E', 1],
    MWK: ['MK', 1], AOA: ['Kz', 1], KES: ['KSh', 1], UGX: ['USh', 1], TZS: ['TSh', 1], RWF: ['FRw', 1], ETB: ['Br', 1], NGN: ['₦', 1],
    GHS: ['GH₵', 0], XAF: ['FCFA ', 1], CDF: ['FC', 1], GBP: ['£', 0], EUR: ['€', 0], CHF: ['CHF ', 0], PLN: ['zł ', 0],
    DKK: ['kr ', 0], NOK: ['kr ', 0], SEK: ['kr ', 0], USD: ['US$', 0], CAD: ['CA$', 0], MXN: ['MX$', 1], JMD: ['J$', 1],
    BRL: ['R$', 0], ARS: ['AR$', 1], CLP: ['CLP$', 1], COP: ['COL$', 1], PEN: ['S/ ', 0], AUD: ['A$', 0], NZD: ['NZ$', 0],
    INR: ['₹', 1], KHR: ['៛', 1]
  };
  var COUNTRY_CURRENCY = {
    ZA: 'ZAR', NA: 'NAD', BW: 'BWP', ZW: 'ZWG', ZM: 'ZMW', MZ: 'MZN', LS: 'LSL', SZ: 'SZL', MW: 'MWK', AO: 'AOA', KE: 'KES', UG: 'UGX',
    TZ: 'TZS', RW: 'RWF', ET: 'ETB', NG: 'NGN', GH: 'GHS', CM: 'XAF', CD: 'CDF', GB: 'GBP', IE: 'EUR', DE: 'EUR', AT: 'EUR', CH: 'CHF',
    NL: 'EUR', BE: 'EUR', FR: 'EUR', ES: 'EUR', PT: 'EUR', IT: 'EUR', PL: 'PLN', DK: 'DKK', NO: 'NOK', SE: 'SEK', FI: 'EUR', US: 'USD',
    CA: 'CAD', MX: 'MXN', JM: 'JMD', BR: 'BRL', AR: 'ARS', CL: 'CLP', CO: 'COP', PE: 'PEN', AU: 'AUD', NZ: 'NZD', IN: 'INR', KH: 'KHR'
  };

  // One cup, three ways. The church chooses the one that is honest for it – a church with plenty can choose the coffee
  // chain wherever it is; a church with little, the street stall – and types what it costs where it lives.
  var KINDS = [
    { id: 'street', name: 'A cup from a street stall', note: 'Tea or coffee from a stall, market or kiosk', art: 'glass' },
    { id: 'cafe', name: 'A coffee at a local café', note: 'An ordinary café near you', art: 'cappuccino' },
    { id: 'chain', name: 'A latte at a coffee chain', note: 'Like a Starbucks Tall latte', art: 'latte' }
  ];
  // What one cup costs, where we have looked it up (docs/PRICES.md). Everywhere else the church types its own price.
  var EXAMPLES = {
    ZA: { chain: 50 }, US: { chain: 4.95 }, AU: { chain: 6.00 },   // a Starbucks Tall latte, November 2026
    IN: { street: 15 },   // chai at a Delhi roadside stall, March 2026
    KH: { street: 4000 }  // iced coffee from a Phnom Penh stall, about US$1, 2026
  };
  var DEFAULT_KIND = 'cafe';
  // Countries where following Jesus is most dangerous: Open Doors World Watch List 2026, top 50 (January 2026).
  // A church here starts "discreet" (no photo, no church name, no town – only a wide region), and is warned before
  // turning that off. Refresh each January with the new list (docs/PRICES.md, "Countries that start discreet").
  var TAKE_CARE = ['KP', 'SO', 'YE', 'SD', 'ER', 'SY', 'NG', 'PK', 'LY', 'IR', 'AF', 'IN', 'SA', 'MM', 'ML', 'BF', 'CN', 'IQ', 'MV',
    'DZ', 'MR', 'CF', 'MA', 'CU', 'UZ', 'NE', 'TJ', 'LA', 'CD', 'MX', 'TN', 'NI', 'BD', 'BT', 'TM', 'ET', 'CM', 'OM', 'MZ', 'KG',
    'TR', 'EG', 'KM', 'QA', 'KZ', 'NP', 'CO', 'TD', 'JO', 'BN'];
  // The wide region a discreet church is shown as (never the country or town). Countries not listed use their continent.
  var REGION = {
    'North Africa': ['DZ', 'EG', 'LY', 'MA', 'MR', 'TN', 'SD'],
    'West Africa': ['NG', 'ML', 'BF', 'NE', 'GH', 'CM', 'TD'],
    'East Africa': ['SO', 'ER', 'ET', 'KE', 'UG', 'TZ', 'RW', 'KM'],
    'Central Africa': ['CF', 'CD', 'AO'],
    'Southern Africa': ['ZA', 'NA', 'BW', 'ZW', 'ZM', 'MZ', 'LS', 'SZ', 'MW'],
    'the Middle East': ['YE', 'SY', 'IR', 'SA', 'IQ', 'OM', 'TR', 'QA', 'JO'],
    'Central Asia': ['AF', 'UZ', 'TJ', 'TM', 'KG', 'KZ'],
    'South Asia': ['PK', 'IN', 'MV', 'BD', 'BT', 'NP'],
    'East Asia': ['KP', 'CN'],
    'Southeast Asia': ['MM', 'LA', 'BN'],
    'Latin America': ['MX', 'NI', 'CO', 'CU', 'JM', 'BR', 'AR', 'CL', 'PE'],
    'Europe': ['GB', 'IE', 'DE', 'AT', 'CH', 'NL', 'BE', 'FR', 'ES', 'PT', 'IT', 'PL', 'DK', 'NO', 'SE', 'FI'],
    'North America': ['US', 'CA'],
    'Oceania': ['AU', 'NZ']
  };
  var POINT_MAX = 160, POINTS = 2;

  function kind(id) { return KINDS.filter(function (k) { return k.id === id; })[0] || kind(DEFAULT_KIND); }
  /** The money of a country ("ZA" → "ZAR"); US dollars for a country not in the list. */
  function currencyFor(countryCode) { return COUNTRY_CURRENCY[String(countryCode || '').toUpperCase()] || 'USD'; }
  function currency(code) { var c = CURRENCIES[code] ? code : 'USD'; return { code: c, sym: CURRENCIES[c][0], whole: !!CURRENCIES[c][1] }; }
  /** Every currency Church & Trellis knows, A–Z by code: [{ code, sym, whole }]. For the currency a church confirms in Settings. */
  function allCurrencies() { return Object.keys(CURRENCIES).sort().map(currency); }
  /** The currency a church has confirmed in Settings (settings.currency), when it is one Church & Trellis knows;
   *  otherwise null, so a screen falls back to whatever it showed before this was built – never a new guess, chosen silently. */
  function confirmed(settings) { var code = settings && settings.currency; return code && CURRENCIES[code] ? code : null; }
  /** Money as people write it: R50, R1 250, ₹15, US$4.95, €3.50, ៛4 000. */
  function money(amount, code) {
    var c = currency(code), n = Math.round((+amount || 0) * 100) / 100;
    var whole = c.whole || n % 1 === 0 && n >= 100;
    var s = whole ? String(Math.round(n)) : n.toFixed(2);
    s = s.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');   // 1 000 – the South African (and international) way
    return c.sym + s;
  }
  function coffees(plan) { return plan === 'year' ? YEAR_COFFEES : plan === 'month' ? MONTH_COFFEES : 0; }
  function round(x, code) { return currency(code).whole ? Math.round(x) : Math.round(x * 100) / 100; }
  /** What one cup of this kind costs in this country, where we have looked it up; 0 when we haven't. */
  function example(countryCode, kindId) { var e = EXAMPLES[String(countryCode || '').toUpperCase()]; return e && +e[kindId] || 0; }
  /**
   * The church's cup: { kind, price, currency }. Its own choice while it is in its country's money; otherwise (a new
   * church, or the church changed its country) the first example we have for the country, or a café cup with no price yet.
   */
  function cupOf(sub, countryCode) {
    var code = currencyFor(countryCode), c = sub && sub.cup;
    if (c && c.currency === code && +c.price > 0) return { kind: kind(c.kind).id, price: +c.price, currency: code };
    var e = EXAMPLES[String(countryCode || '').toUpperCase()] || {}, k = ['chain', 'cafe', 'street'].filter(function (x) { return e[x]; })[0];
    return { kind: k || DEFAULT_KIND, price: k ? e[k] : 0, currency: code };
  }
  /** A price as typed ("15", "4,95", "R 50") → a number ≥ 0. */
  function parse(v) { var n = parseFloat(String(v == null ? '' : v).replace(/\s/g, '').replace(',', '.').replace(/[^\d.]/g, '')); return n > 0 ? Math.round(n * 100) / 100 : 0; }
  /**
   * What a choice costs: { coffees, cup, base, gift, total, currency, per, saved } – in the church's own money.
   * o: { price (one cup), currency, plan: 'month'|'year'|'pray', gift }. saved: what paying yearly saves over twelve months.
   */
  function quote(o) {
    o = o || {};
    var code = currency(o.currency).code, c = parse(o.price), n = coffees(o.plan), gift = parse(o.gift);
    var base = round(c * n, code), total = round(base + gift, code);
    return { coffees: n, cup: c, base: base, gift: gift, total: total, currency: code, per: o.plan === 'year' ? 'year' : o.plan === 'month' ? 'month' : '',
      saved: o.plan === 'year' ? round(c * (12 - YEAR_COFFEES), code) : 0 };
  }
  /** A gift of n cups (the little cups on the page): 0–20. */
  function giftOf(n, price, code) { n = Math.max(0, Math.min(20, Math.floor(+n || 0))); return round(parse(price) * n, code); }

  /**
   * The address the Pay button opens (the payment doorway, which sends the church on to PayFast), or '' while payments
   * aren't open. Only the amount, the currency, what it is for and the church's short reference go – nothing about people.
   * o: { ref, total, currency, kind: 'month'|'year'|'gift', forChurch, ok, no } – ok/no: where PayFast sends them back to.
   */
  function payLink(o, url) {
    url = url === undefined ? PAY_URL : url;
    if (!url || !o || !o.ref || !(o.total > 0)) return '';
    var q = { amount: o.total, currency: o.currency || 'ZAR', kind: o.kind === 'month' || o.kind === 'year' ? o.kind : 'gift', ref: o.ref, 'for': o.forChurch || '', ok: o.ok || '', no: o.no || '' };
    return url + (url.indexOf('?') >= 0 ? '&' : '?') + Object.keys(q).filter(function (k) { return q[k] !== ''; })
      .map(function (k) { return k + '=' + encodeURIComponent(q[k]); }).join('&');
  }

  /** The church's own payment reference: short, the same every time, and ours alone ("CH-7K2P9Q"). PayFast keeps it with each payment. */
  function reference(churchId) { return 'CH-' + ('000000' + hash(churchId || 'church').toString(36).toUpperCase()).slice(-6); }

  /* ---------- the subscription over time: what is due, payment holidays, payments ----------
   * sub (settings.support): { plan: 'month'|'year'|'pray', startedAt, paidUntil: 'yyyy-mm-dd',
   *   payments: [{ at, kind: 'month'|'year'|'gift', amount, currency, gift, forOther }], holidays: [{ at, from, until, plan }],
   *   pending: { at, kind, total, currency, gift, forOther } – a payment begun at PayFast, recorded when PayFast sends them back }
   * Church & Trellis's office matches payments to PayFast's list later (TARGET.md section 10). Nothing is ever locked for being late. */
  var WARN_DAYS = { month: 7, year: 30 }, LATE_DAYS = 30;
  // A payment holiday: a free month, no questions asked, as often as a monthly church needs (decided 19 Nov 2026). It is for
  // the coffee that is due next, so it can be taken from a month before the due date. A yearly church switches to monthly first.
  var HOLIDAY_FROM = 31;   // days before the due date
  var KEEP = 24;   // payments and holidays kept in settings (the newest)
  function addMonths(iso, n) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ''); if (!m) return '';
    var y = +m[1], mo = +m[2] - 1 + n, d = +m[3];
    y += Math.floor(mo / 12); mo = ((mo % 12) + 12) % 12;
    var last = new Date(Date.UTC(y, mo + 1, 0)).getUTCDate();
    return y + '-' + ('0' + (mo + 1)).slice(-2) + '-' + ('0' + Math.min(d, last)).slice(-2);
  }
  function days(from, to) { return Math.round((Date.parse(to + 'T12:00:00Z') - Date.parse(from + 'T12:00:00Z')) / 864e5); }
  function paying(sub) { return !!sub && (sub.plan === 'month' || sub.plan === 'year'); }
  /**
   * Where the church stands today: { state, due, daysLeft, holiday }
   *   'none'    – hasn't started paying (or chose to pray: 'pray')
   *   'ok'      – paid, the next payment is a while away
   *   'soon'    – due within 7 days (monthly) or 30 days (yearly)
   *   'holiday' – on a payment holiday (until `holiday.until`)
   *   'due'     – the due date has passed (up to 30 days)
   *   'late'    – more than 30 days past (still nothing locked: a kind reminder, and the offer of a holiday or prayer)
   */
  function status(sub, today) {
    sub = sub || {};
    if (sub.plan === 'pray') return { state: 'pray', due: '', daysLeft: 0 };
    if (!paying(sub) || !sub.paidUntil) return { state: 'none', due: '', daysLeft: 0 };
    var due = sub.paidUntil, left = days(today, due);
    var hol = (sub.holidays || []).filter(function (h) { return h.from <= today && today < h.until; })[0];
    if (hol && left > 0) return { state: 'holiday', due: due, daysLeft: left, holiday: hol };
    var state = left > WARN_DAYS[sub.plan] ? 'ok' : left > 0 ? 'soon' : -left <= LATE_DAYS ? 'due' : 'late';
    return { state: state, due: due, daysLeft: left };
  }
  /**
   * May the church take a payment holiday now? → { ok, why }
   *   ok: a monthly church whose next coffee is due within a month (or is already due or late). As often as it needs.
   *   why (when not ok): 'year' – a yearly church: switch to monthly to use it (switchToMonthly)
   *                      'ahead' – paid more than a month ahead (e.g. the rest of a year): once that runs out
   *                      'none' – not paying (or praying instead)
   */
  function holidayAllowed(sub, today) {
    sub = sub || {};
    if (!paying(sub) || !sub.paidUntil) return { ok: false, why: 'none' };
    if (sub.plan === 'year') return { ok: false, why: 'year' };
    return days(today, sub.paidUntil) > HOLIDAY_FROM ? { ok: false, why: 'ahead' } : { ok: true, why: '' };
  }
  /** A payment holiday: this month's coffee is skipped, free, and the due date moves a month later. → the new sub, or null. */
  function takeHoliday(sub, today) {
    sub = Object.assign({}, sub || {});
    if (!holidayAllowed(sub, today).ok) return null;
    var from = sub.paidUntil < today && addMonths(sub.paidUntil, 1) <= today ? today : sub.paidUntil;
    var until = addMonths(from, 1);
    sub.holidays = (sub.holidays || []).concat([{ at: today, from: from, until: until, plan: sub.plan }]).slice(-KEEP);
    sub.paidUntil = until;
    return sub;
  }
  /**
   * A yearly church changes to one coffee a month (to be able to take payment holidays). What it has paid stays paid: the
   * first monthly coffee is due when its year runs out. → the new sub, or null if it isn't paying yearly.
   */
  function switchToMonthly(sub, today) {
    if (!sub || sub.plan !== 'year') return null;
    return Object.assign({}, sub, { plan: 'month', switchedAt: today });
  }
  /**
   * The church says it has paid. o: { kind: 'month'|'year'|'gift', amount, currency, gift, forOther }.
   * Paying for itself moves the due date on by a month or a year – from the old due date if paid early or on time,
   * from today if it had lapsed for more than a month. A gift, or paying for another church, doesn't change it.
   */
  function recordPayment(sub, today, o) {
    sub = Object.assign({}, sub || {}); o = o || {};
    var kind = o.kind === 'year' || o.kind === 'month' ? o.kind : 'gift';
    sub.payments = (sub.payments || []).concat([{ at: today, kind: kind, amount: +o.amount || 0, currency: o.currency || '', gift: +o.gift || 0, forOther: o.forOther || '' }]).slice(-KEEP);
    if (kind !== 'gift' && !o.forOther) {
      var base = sub.paidUntil && addMonths(sub.paidUntil, 1) > today ? sub.paidUntil : today;
      sub.plan = kind; sub.startedAt = sub.startedAt || today;
      sub.paidUntil = addMonths(base, kind === 'year' ? 12 : 1);
    }
    return sub;
  }
  /** What the next payment is: the plan's coffees, in the church's coffee and currency. */
  function nextAmount(sub, countryCode) { var c = cupOf(sub, countryCode); return quote({ price: c.price, currency: c.currency, plan: (sub || {}).plan }); }

  /* ---------- prayer ---------- */
  function takeCare(countryCode) { return TAKE_CARE.indexOf(String(countryCode || '').toUpperCase()) >= 0; }
  /** The wide region a country is shown as when discreet ("North Africa"); continent if not mapped. */
  function region(countryCode, continent) {
    var c = String(countryCode || '').toUpperCase();
    for (var r in REGION) if (REGION[r].indexOf(c) >= 0) return r;
    return continent === 'Americas' ? 'the Americas' : continent || 'the world';
  }
  /** Is this card discreet? The church's own choice if it has made one; until then, yes in a "take care" country.
   * (The page asks twice before a church in such a country turns it off.) */
  function isDiscreet(card, countryCode) {
    card = card || {};
    return typeof card.discreet === 'boolean' ? card.discreet : takeCare(countryCode);
  }
  /**
   * Things in a prayer point that could put people in danger or that shouldn't be shared with other churches:
   * email addresses, phone numbers, web links, @handles, and (when discreet) words that name the church or its town.
   * → a list of codes: 'email', 'phone', 'link', 'handle', 'name'. Empty when it looks fine.
   */
  function screen(text, names) {
    var s = String(text || ''), out = [];
    if (/[^\s@]+@[^\s@]+\.[a-z]{2,}/i.test(s)) out.push('email');
    if (/(\+?\d[\d\s().-]{7,}\d)/.test(s)) out.push('phone');
    if (/(https?:\/\/|www\.)\S+/i.test(s)) out.push('link');
    if (/(^|\s)@\w{2,}/.test(s)) out.push('handle');
    var low = s.toLowerCase();
    if ((names || []).some(function (n) { n = String(n || '').trim().toLowerCase(); return n.length > 2 && low.indexOf(n) >= 0; })) out.push('name');
    return out;
  }
  /** Tidy prayer points: at most two, each trimmed and at most POINT_MAX characters; empty ones dropped. */
  function points(list) {
    return (list || []).map(function (p) { return String(p || '').replace(/\s+/g, ' ').trim().slice(0, POINT_MAX); }).filter(Boolean).slice(0, POINTS);
  }
  /**
   * How other churches see a church's prayer card – the only thing about a church that is ever shared with others.
   * church: { id, name, town, country (code), continent, where }. A discreet card has no name, no town, no photo, no country, no spot on the map –
   * only a wide region. Nothing about the church's people is ever on it.
   */
  function publicCard(card, church) {
    card = card || {}; church = church || {};
    var discreet = isDiscreet(card, church.country);
    return {
      id: church.id || '', discreet: discreet,
      title: discreet ? '' : String(church.name || '').trim(),
      place: discreet ? '' : [String(card.place || church.town || '').trim(), String(church.countryName || '').trim()].filter(Boolean).join(', '),
      region: region(church.country, church.continent),
      where: discreet || !church.where ? null : church.where,   // { lat, lng } to about 1 km, only if the church agreed to share it (js/church-place.js)
      photo: discreet || !card.photoOk ? '' : String(card.photo || ''),
      points: points(card.points),
      needsHelp: !!card.needsHelp
    };
  }
  /** "2026-11" for a date. */
  function monthKey(iso) { return String(iso || '').slice(0, 7); }
  function hash(s) { var h = 2166136261; s = String(s || ''); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function utc(iso) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ''); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) : NaN; }
  var MONDAY0 = Date.UTC(1970, 0, 5), WEEK = 7 * 864e5;
  /** The number of a week (weeks start on Monday), counted from 5 Jan 1970. NaN for a bad date. */
  function weekNo(iso) { var t = utc(iso); return isNaN(t) ? NaN : Math.floor((t - MONDAY0) / WEEK); }
  /** The Monday a date's week starts on, "2026-11-16". Used as the key for "this week" (prayed, the card shown). */
  function weekKey(iso) { var n = weekNo(iso); return isNaN(n) ? '' : new Date(MONDAY0 + n * WEEK).toISOString().slice(0, 10); }
  /** A shuffle of 0..n-1 that is always the same for the same seed. */
  function shuffle(n, seed) {
    var a = [], x = seed >>> 0 || 1;
    for (var i = 0; i < n; i++) a.push(i);
    for (var j = n - 1; j > 0; j--) { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; var k = x % (j + 1), t = a[j]; a[j] = a[k]; a[k] = t; }
    return a;
  }
  /**
   * The prayer card a church sees this week (decided Nov 2026: a new card every week on everyone's Home).
   * Each church goes through all the other churches' cards in its own shuffled order – no card comes back until it has
   * seen every other one – and then starts a fresh shuffle. Never its own card, never the same card two weeks running,
   * the same card all week on every phone, and different churches see different cards in the same week.
   * week: any date in the week. churches: [{ id, points, … }] (any order); churches with no prayer points are left out.
   * Note: when a church joins or leaves, the round is reshuffled, so a card may come back a little early once.
   */
  function cardForWeek(selfId, week, churches) {
    var list = (churches || []).filter(function (c) { return c && c.id && c.id !== selfId && (c.points || []).length; })
      .sort(function (a, b) { return a.id < b.id ? -1 : a.id > b.id ? 1 : 0; });
    var n = list.length, w = weekNo(week);
    if (!n || isNaN(w)) return null;
    if (n === 1) return list[0];
    w += hash(selfId) % n;   // churches don't all start a new round in the same week
    if (n === 2) return list[w % 2];
    var round = Math.floor(w / n), pos = w % n;
    var order = function (r) { return shuffle(n, hash(selfId + ':' + r)); };
    var now = order(round);
    // A new round never starts with the card the last round ended with (swapping the first two keeps the last in place).
    if (now[0] === order(round - 1)[n - 1]) { var t = now[0]; now[0] = now[1]; now[1] = t; }
    return list[now[pos]];
  }
  /** Kept for older callers: the card for the first week of a month. */
  function partnerFor(selfId, month, churches) { return /^\d{4}-\d{2}$/.test(month || '') ? cardForWeek(selfId, month + '-01', churches) : null; }

  /**
   * Every church keeps a prayer card, and looks at it once a month (decided Nov 2026: not optional). → { state, next }
   *   'missing' – no prayer points yet: the Administrator is asked to make one
   *   'due'     – a month (or more) since it was last made, changed or checked: update it, or keep it as it is
   *   'ok'      – fine until `next`
   * card.updated is the day it was last saved or checked ("Keep it as it is" counts).
   */
  function cardCheck(card, today) {
    card = card || {};
    if (!points(card.points).length) return { state: 'missing', next: '' };
    var next = card.updated ? addMonths(card.updated, 1) : '';
    return { state: !next || next <= today ? 'due' : 'ok', next: next };
  }
  /* ---------- Answers to prayer: twice a year the church looks back on its own prayer points ----------
   * (decided 21 Dec 2026; docs/architecture/handover/prayer-cards-office-design.md section 11). Fixed months for every church. The answers
   * are kept with the card they belong to, in the church's own history of cards (settings/prayerCards.cards[day].review). Only an answer the church
   * ticks goes further, and only while THANKS_LIVE is on (below).
   * REVIEW_LIVE: the one switch for the reminder (the page is #/support/answers). While false nobody is reminded and no phone reads the
   * history for it. Read each time as Coffee.REVIEW_LIVE, so a test can switch it. */
  var REVIEW_MONTHS = [6, 12], REVIEW_LIVE = true, THANKS_MAX = 160, REVIEW_STATES = ['yes', 'part', 'still'];
  /**
   * The round a day falls in: { round: 'yyyy-mm', opens, from, to } – open from the 1st of June or December until the next one begins; it
   * looks at the cards of the six months before (from … to, both days included). null for a bad date.
   */
  function reviewRound(today) {
    var m = /^(\d{4})-(\d{2})-\d{2}$/.exec(today || ''); if (!m) return null;
    var y = +m[1], mo = REVIEW_MONTHS.filter(function (x) { return x <= +m[2]; }).pop();
    if (!mo) { y--; mo = REVIEW_MONTHS[REVIEW_MONTHS.length - 1]; }
    var opens = y + '-' + ('0' + mo).slice(-2) + '-01';
    return { round: opens.slice(0, 7), opens: opens, from: addMonths(opens, -6), to: new Date(utc(opens) - 864e5).toISOString().slice(0, 10) };
  }
  /** One point's answer as it is kept: { state: 'yes' | 'part' | 'still' | '' (not answered), thanks, share, [sent: when it was sent to the office] } – or null when there is none. */
  function reviewAnswer(card, i) {
    var a = (((card || {}).review || {}).points || [])[i];
    if (!a || typeof a !== 'object') return null;
    var o = { state: REVIEW_STATES.indexOf(a.state) >= 0 ? a.state : '', thanks: String(a.thanks || '').slice(0, THANKS_MAX), share: a.share === true };
    if (a.sent && typeof a.sent === 'object') o.sent = a.sent;
    return o;
  }
  /** Two prayer points are the same request when only capitals and spaces differ. */
  function pointKey(p) { return String(p || '').toLowerCase().replace(/\s+/g, ''); }
  /**
   * What the church is asked about now: null (nothing to ask), or { round: 'yyyy-mm', items: [{ day, i, point }], done }.
   * cards: settings/prayerCards.cards. The cards of the round's six months, and the card in use when they began, even if it is older –
   * unless that one was reviewed in an earlier round. A point that is on several of them (capitals and spaces don't count) is asked once, on
   * the newest. Newest card first, its points in order. done: every item has its answer kept (one left blank on purpose counts too).
   */
  function reviewDue(cards, today) {
    var r = reviewRound(today), seen = {}, items = []; if (!r) return null;
    cards = cards || {};
    var days = Object.keys(cards).filter(function (d) { return /^\d{4}-\d{2}-\d{2}$/.test(d) && cards[d]; }).sort();
    var before = days.filter(function (d) { return d < r.from; }).pop(), use = days.filter(function (d) { return d >= r.from && d <= r.to; });
    if (before) { var rv = cards[before].review; if (!rv || String(rv.at || '') >= r.opens) use.unshift(before); }
    use.reverse().forEach(function (d) {
      (cards[d].points || []).forEach(function (p, i) {
        var key = pointKey(p); if (!key || seen[key]) return;
        seen[key] = 1; items.push({ day: d, i: i, point: String(p) });
      });
    });
    return items.length ? { round: r.round, items: items, done: items.every(function (x) { return !!reviewAnswer(cards[x.day], x.i); }) } : null;
  }
  /**
   * The answers as they are written to the history: { cards: { day: { review: { at, by, points } } } }, one answer for each point of each card
   * asked about – what was given now, else what was there already, else blank. The cards' own words are never in it.
   * answers: [{ day, i, state, thanks, share }]. share (the church's wish to share it) is taken only while sharing is switched on (thanksOn),
   * and only with yes or partly; an answer that doesn't give it keeps the wish it had. sent is always kept: it says what is in the office. null when one of them isn't being asked now (the round or the cards changed meanwhile), so that
   * nothing anyone typed is dropped without a word.
   */
  function reviewPatch(cards, due, answers, today, by) {
    var given = {}, asked = {}, out = {}; if (!due) return null;
    due.items.forEach(function (x) { asked[x.day + '|' + x.i] = 1; });
    if (!(answers || []).every(function (a) { var k = a && a.day + '|' + a.i; if (!a || !asked[k]) return false; given[k] = a; return true; })) return null;
    due.items.forEach(function (x) {
      if (out[x.day]) return;
      out[x.day] = { review: { at: today, by: by || '', points: (cards[x.day].points || []).map(function (p, i) {
        var a = given[x.day + '|' + i], was = reviewAnswer(cards[x.day], i) || { state: '', thanks: '', share: false };
        if (!a) return was;
        var o = { state: REVIEW_STATES.indexOf(a.state) >= 0 ? a.state : '', thanks: String(a.thanks || '').replace(/\s+/g, ' ').trim().slice(0, THANKS_MAX) };
        o.share = shareable(o.state) && (thanksOn() && typeof a.share === 'boolean' ? a.share : was.share);
        if (was.sent) o.sent = was.sent;
        return o;
      }) } };
    });
    return { cards: out };
  }
  /**
   * Who is asked: a person's id, or 'admins' (every Administrator). First whoever wrote the newest card (by), then the Senior Pastor.
   * may: fn(id) → is this person still here, and may they change the card? by '' = not known.
   */
  function reviewWho(by, seniorId, may) { return by && may(by) ? by : seniorId && may(seniorId) ? seniorId : 'admins'; }

  /* ---------- sharing an answer with the churches that prayed for it (docs/architecture/handover/prayer-cards-thanks-design.md) ----------
   * An answer the church ticked goes to the office (thanks/), the owner reads it, and on a Monday the office robot gives it to the churches that
   * were given that request to pray for (office/circle-rules.js thanks); each church keeps a copy (settings/circleThanks) for four weeks.
   * THANKS_LIVE: the switch. While false – or while CIRCLE_LIVE is – nothing is ticked, sent, fetched or shown. Read each time as
   * Coffee.THANKS_LIVE, so a test can switch it. */
  var THANKS_LIVE = false, SHARE_MAX = 3, ON_MAX = 12, SHOW_WEEKS = 4, ITEMS_MAX = 30;
  function thanksOn() { return Coffee.THANKS_LIVE === true && Coffee.CIRCLE_LIVE === true; }
  function shareable(state) { return state === 'yes' || state === 'part'; }
  /** The days of the cards that carry this point, oldest first. */
  function pointDays(cards, point) {
    var key = pointKey(point); if (!key) return [];
    return Object.keys(cards || {}).filter(function (d) { return /^\d{4}-\d{2}-\d{2}$/.test(d) && ((cards[d] || {}).points || []).some(function (p) { return pointKey(p) === key; }); }).sort();
  }
  /**
   * An answer as it goes to the office: { v, i, state, point, thanks, on } – or null when there is nothing to share (no such point, or not
   * answered). on: the days of the cards that carried the point, the newest 12, v always one of them; upTo: only the cards up to that day.
   */
  function thanksDoc(cards, day, i, upTo) {
    var c = (cards || {})[day], a = reviewAnswer(c, i), point = String(((c || {}).points || [])[i] || '').replace(/\s+/g, ' ').trim().slice(0, POINT_MAX);
    if (!a || !shareable(a.state) || !point) return null;
    var days = pointDays(cards, point).filter(function (d) { return !upTo || d <= upTo; }), on = days.slice(-ON_MAX);
    if (on.indexOf(day) < 0) on = [day].concat(on.slice(-(ON_MAX - 1))).sort();
    return { v: day, i: i, state: a.state, point: point, thanks: a.thanks.replace(/\s+/g, ' ').trim(), on: on.join(',') };
  }
  /** The fingerprint of an answer as sent (its words, its state and the days). */
  function thanksSig(d) { var s = canonJSON([d.point, d.state, d.thanks, d.on]); return (hash(s).toString(36) + hash('~' + s).toString(36) + s.length.toString(36)).slice(0, 24); }
  /** Do the words the church has now differ from what it sent? A card made after that, with the same point on it, changes nothing. */
  function thanksChanged(cards, day, i) {
    var a = reviewAnswer((cards || {})[day], i), d = a && a.sent ? thanksDoc(cards, day, i, a.sent.at) : null;
    return !d || thanksSig(d) !== a.sent.sig;
  }
  /**
   * May this answer be ticked (design 5.1)? '' = yes, else why not: 'no-card' (the church never sent its prayer card) | 'out' (it took its card out) |
   * 'not-sent' (no card with this request went to the office) | 'named' (the church is hidden now, and the request went out with its name) |
   * 'request' (the request itself holds a phone number, an email address, a link or an @name: it would be held back).
   * sent: settings/prayerCards.sent ({ v, out, vs: every card day sent, vn: those sent with the church's name }); hidden: is the church hidden now?
   * (Three at most is not decided here: that depends on the others.)
   */
  function shareWhy(cards, day, i, sent, hidden) {
    if (!sent || !sent.v) return 'no-card';
    if (sent.out) return 'out';
    var point = (((cards || {})[day] || {}).points || [])[i], vs = (sent.vs || []).concat([sent.v]), vn = sent.vn || [];
    var days = pointDays(cards, point).filter(function (d) { return vs.indexOf(d) >= 0; });
    if (!days.length) return 'not-sent';
    if (hidden && days.some(function (d) { return vn.indexOf(d) >= 0 || cards[d].discreet !== true; })) return 'named';
    return screen(point, []).length ? 'request' : '';
  }
  /**
   * What a church keeps of the answers in its record in the office (turns/{key}: thanks, tsig → settings/circleThanks: items, tsig), checked
   * again on the way in – also when its own copy is read. → { items: [{ id, discreet, title, place, region, point, state, thanks, week, from }], tsig }
   * (tsig '' when there are none). At most 30; anything that is not such an answer is left out.
   */
  function thanksCopy(t) {
    t = t || {};
    var day = function (v) { return typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && weekKey(v) === v; };
    var items = (Array.isArray(t.thanks) ? t.thanks : Array.isArray(t.items) ? t.items : []).map(function (x) {
      if (!x || typeof x !== 'object' || typeof x.id !== 'string' || !/^[0-9a-f]{12}$/.test(x.id) || !shareable(x.state) || typeof x.point !== 'string' || !cut(x.point, POINT_MAX) || !day(x.from)) return null;
      var hidden = x.discreet !== false;
      return { id: x.id, discreet: hidden, title: hidden ? '' : cut(x.title, TEXT_MAX), place: hidden ? '' : cut(x.place, TEXT_MAX), region: cut(x.region, REGION_MAX) || 'the world',
        point: cut(x.point, POINT_MAX), state: x.state, thanks: cut(x.thanks, THANKS_MAX), week: day(x.week) ? x.week : x.from, from: x.from };
    }).filter(Boolean).slice(0, ITEMS_MAX), tsig = typeof t.tsig === 'string' && /^[0-9a-f]{12}$/.test(t.tsig) ? t.tsig : '';
    return items.length && tsig ? { items: items, tsig: tsig } : { items: [], tsig: '' };
  }
  /** Is this answer still to be shown – the week it arrived and the three after it (four Mondays), even if the copy is old? */
  function thanksShown(item, today) { var n = weekNo(today) - weekNo((item || {}).from); return n >= 0 && n < SHOW_WEEKS; }
  /** Did it arrive this week? (Home shows only those.) */
  function thanksNew(item, today) { return weekNo(today) === weekNo((item || {}).from); }

  /** May this church turn off the weekly prayer card? Yes if it pays; no while it prays instead of paying. */
  function mayHideCards(sub) { return (sub || {}).plan !== 'pray'; }
  /** Does everyone's Home show the weekly prayer card? Yes, unless a paying church's Administrator turned it off. */
  function showsCards(sub) { sub = sub || {}; return !(sub.cardsOff === true && mayHideCards(sub)); }
  /** Churches that have asked for help, for "pay for another church". */
  function needing(churches, selfId) { return (churches || []).filter(function (c) { return c && c.needsHelp && c.id !== selfId; }); }

  /* ---------- the prayer circle through Church & Trellis's office (docs/architecture/handover/prayer-cards-office-design.md) ----------
   * Each church sends its public card to the office; the owner checks it; the office robot gives every church one card a week
   * (office/circle-rules.js); one Administrator's app a day copies it into settings/circle (js/store.js circleFetch).
   * CIRCLE_LIVE: the one switch (decision D12). While false Church & Trellis behaves exactly as before – nothing is sent to the
   * office or fetched from it, and the live prayer circle stays empty. The owner turns it on when he says go. */
  var CIRCLE_LIVE = false;
  var PHOTO_MAX = 60000, PHOTO_SIDE = 480, TEXT_MAX = 120, REGION_MAX = 40;
  function canonJSON(x) {
    if (Array.isArray(x)) return '[' + x.map(canonJSON).join(',') + ']';
    if (x && typeof x === 'object') return '{' + Object.keys(x).sort().filter(function (k) { return x[k] !== undefined; }).map(function (k) { return JSON.stringify(k) + ':' + canonJSON(x[k]); }).join(',') + '}';
    return JSON.stringify(x === undefined ? null : x);
  }
  // The one list of picture kinds: exactly what the office robot lets through (PHOTO in office/circle-rules.js; tests/coffee.test.js holds
  // them together). Anything else (a GIF, an SVG) would be sent, checked by the owner and then never shown.
  var PHOTO = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/;
  /** The photo as it may go to the office: the picture itself, or '' when it is another kind of file or too big. */
  function officePhoto(v) { return typeof v === 'string' && v.length <= PHOTO_MAX && PHOTO.test(v) ? v : ''; }
  function cut(v, max) { return String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, max); }
  /**
   * The card in the shape the office keeps (cards/{projectId}): { card: { discreet, title, place, region, [where], points, needsHelp },
   * photo } – never the church's project id. A hidden card has no title, place, map spot or photo. null when there is nothing to
   * send (no prayer points). The photo must already be small enough (smallPhoto in js/office.js); a bigger one,
   * or one that is not a JPEG, PNG or WebP, is left out.
   */
  function officeCard(pub) {
    pub = pub || {};
    var hidden = pub.discreet !== false, pts = points(pub.points);
    if (!pts.length) return null;
    var c = { discreet: hidden, title: hidden ? '' : cut(pub.title, TEXT_MAX), place: hidden ? '' : cut(pub.place, TEXT_MAX),
      region: cut(pub.region, REGION_MAX) || 'the world', points: pts, needsHelp: pub.needsHelp === true };
    var w = pub.where;
    if (!hidden && w && typeof w.lat === 'number' && typeof w.lng === 'number' && isFinite(w.lat) && isFinite(w.lng) && Math.abs(w.lat) <= 90 && Math.abs(w.lng) <= 180) {
      c.where = { lat: Math.round(w.lat * 100) / 100, lng: Math.round(w.lng * 100) / 100 };
    }
    return { card: c, photo: hidden ? '' : officePhoto(pub.photo) };
  }
  /** A short fingerprint of a public card as it would be sent (its id is ignored): when it differs from settings/prayerCards
   *  sent.sig, the card has changed since it was last sent, and the page offers to send it. */
  function cardSig(pub) {
    var o = officeCard(pub), s = canonJSON(o || {});
    return (hash(s).toString(36) + hash('~' + s).toString(36) + s.length.toString(36)).slice(0, 24);
  }
  /** The size to draw a photo at before sending it: the longest side at most 480 pixels, never larger than it is. */
  function photoSize(w, h) {
    w = +w || 0; h = +h || 0;
    if (!(w > 0 && h > 0)) return { w: 0, h: 0 };
    var k = Math.min(1, PHOTO_SIDE / Math.max(w, h));
    return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) };
  }
  /** A card from the office checked again on the way in: the shape the screens draw, its id a circle id, nothing else. */
  function shownCard(c) {
    if (!c || typeof c !== 'object' || !/^[A-Za-z0-9_-]{16}$/.test(typeof c.id === 'string' ? c.id : '')) return null;
    var o = officeCard(c);
    if (!o) return null;
    return { id: c.id, discreet: o.card.discreet, title: o.card.title, place: o.card.place, region: o.card.region, where: o.card.where || null,
      photo: o.photo, points: o.card.points, needsHelp: o.card.needsHelp };
  }
  /**
   * What the church keeps of its record in the office (turns/{key} → settings/circle): at most two weeks, at most 12 churches
   * asking for help (no photos), the number in the circle, when the office made it (madeAt, a date) and the office's fingerprint of what
   * is in it (sig). null when it isn't such a record.
   */
  function circleCopy(t, today) {
    if (!t || typeof t !== 'object' || !t.weeks || typeof t.weeks !== 'object' || Array.isArray(t.weeks)) return null;
    var weeks = {};
    Object.keys(t.weeks).filter(function (k) { return /^\d{4}-\d{2}-\d{2}$/.test(k); }).sort().slice(-2).forEach(function (k) { var c = shownCard(t.weeks[k]); if (c) weeks[k] = c; });
    var need = (Array.isArray(t.need) ? t.need : []).map(shownCard).filter(Boolean).slice(0, 12).map(function (c) { c.photo = ''; return c; });
    return { weeks: weeks, need: need, count: Math.max(0, Math.min(100000, Math.round(+t.count || 0))), madeAt: /^\d{4}-\d{2}-\d{2}$/.test(t.madeAt || '') ? t.madeAt : String(today || ''), sig: sigIn(t) };
  }
  function sigIn(t) { return typeof t.sig === 'string' && /^[a-f0-9]{8,16}$/.test(t.sig) ? t.sig : ''; }
  /** A copy's stamp: '2026-12-21.0a1b2c3d4e5f' – its date and its fingerprint (the date alone when it has none; '' for no copy). Two
   *  records are the same only when their stamps are: a record changed twice on one day keeps its date. Kept in settings/church.circleAt. */
  function circleStamp(copy) {
    if (!copy || typeof copy.madeAt !== 'string' || !copy.madeAt) return '';
    var sig = sigIn(copy);
    return copy.madeAt + (sig ? '.' + sig : '');
  }
  /**
   * This week's card from the church's copy (settings/circle: { weeks: { monday: card }, need, count, madeAt }): the card for this
   * Monday; if the robot has not run for a while, the newest one before it (the last card simply stays); null when there is none.
   */
  function circleCard(copy, today) {
    var weeks = (copy && copy.weeks) || {}, mon = weekKey(today), keys = Object.keys(weeks).filter(function (k) { return /^\d{4}-\d{2}-\d{2}$/.test(k) && weeks[k]; }).sort();
    if (!keys.length || !mon) return null;
    if (weeks[mon]) return weeks[mon];
    var before = keys.filter(function (k) { return k < mon; });
    return before.length ? weeks[before[before.length - 1]] : null;
  }

  return { AS_OF: AS_OF, PAY_URL: PAY_URL, YEAR_COFFEES: YEAR_COFFEES, KINDS: KINDS, EXAMPLES: EXAMPLES, COUNTRY_CURRENCY: COUNTRY_CURRENCY,
    TAKE_CARE: TAKE_CARE, POINT_MAX: POINT_MAX, POINTS: POINTS,
    reference: reference, HOLIDAY_FROM: HOLIDAY_FROM, addMonths: addMonths, status: status, holidayAllowed: holidayAllowed, takeHoliday: takeHoliday, switchToMonthly: switchToMonthly, recordPayment: recordPayment, nextAmount: nextAmount, kind: kind, example: example, cupOf: cupOf, parse: parse, currency: currency, currencyFor: currencyFor, allCurrencies: allCurrencies, confirmed: confirmed, money: money, quote: quote, giftOf: giftOf, payLink: payLink,
    takeCare: takeCare, region: region, isDiscreet: isDiscreet, screen: screen, points: points, publicCard: publicCard, monthKey: monthKey, weekNo: weekNo, weekKey: weekKey, cardForWeek: cardForWeek, partnerFor: partnerFor, cardCheck: cardCheck, mayHideCards: mayHideCards, showsCards: showsCards, needing: needing,
    REVIEW_MONTHS: REVIEW_MONTHS, REVIEW_LIVE: REVIEW_LIVE, THANKS_MAX: THANKS_MAX, reviewRound: reviewRound, reviewDue: reviewDue, reviewAnswer: reviewAnswer, reviewPatch: reviewPatch, reviewWho: reviewWho,
    THANKS_LIVE: THANKS_LIVE, SHARE_MAX: SHARE_MAX, thanksOn: thanksOn, pointDays: pointDays, thanksDoc: thanksDoc, thanksSig: thanksSig, thanksChanged: thanksChanged, shareWhy: shareWhy, thanksCopy: thanksCopy, thanksShown: thanksShown, thanksNew: thanksNew,
    CIRCLE_LIVE: CIRCLE_LIVE, PHOTO_MAX: PHOTO_MAX, PHOTO_SIDE: PHOTO_SIDE, officeCard: officeCard, cardSig: cardSig, photoSize: photoSize, circleCard: circleCard, circleCopy: circleCopy, circleStamp: circleStamp, officePhoto: officePhoto };
})();
if (typeof module !== 'undefined') module.exports = Coffee;
