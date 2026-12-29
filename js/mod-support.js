/* Church & Trellis – Subscription: "buy us a coffee" (Administrators). The rules (prices, plans, prayer cards, who to pray for)
 * are in js/coffee.js; this is the page and the Home card.
 *   #/support        choose a coffee, how often, a gift, and who it's for (our church or another church)
 *   #/support/pray   the prayer circle: the church we pray for this week, our promise, and the weekly card on/off
 *   #/support/card   our church's prayer card: photo, two prayer points, "keep us hidden"
 *   #/support/thanks where PayFast sends a church back after paying (#/support/notpaid if it didn't)
 *   #/support/register register the church with Church & Trellis's office, and its number of official members (Administrators; only while
 *                    OfficeReport.LIVE – Store.officeStatus, officeRegister, officeMembers)
 *   #/support/answers  answers to prayer, in June and December (Store.cardReview, cardReviewSave)
 * Paying: Pay opens Church & Trellis's payment doorway (Coffee.PAY_URL → PayFast, docs/PAYFAST-SETUP.md). No bank or account
 * details are in the app. The payment on its way is kept on this device (Store.pref 'payPending') and recorded on return.
 * Every church is in the prayer circle (decided Nov 2026): everyone's Home shows a new church's prayer card every week
 * (Coffee.cardForWeek). A paying church's Administrator may turn that off (support.cardsOff); a church that prays instead
 * of paying may not. Every church keeps a prayer card and checks it once a month (Coffee.cardCheck): Home asks the
 * Administrator until it is done ("Keep it as it is" counts).
 * Kept in Settings: settings.support = { cup: { kind, price, currency }, plan, paidUntil, payments, holidays, switchedAt, choice, pledge, prayOn, cardsOff }
 *                   settings.prayerCard = { photo, photoOk, place, points: [2], discreet, needsHelp, updated }
 * Nothing about the church's people is on the prayer card. Until Church & Trellis's office exists (TARGET.md section 10) the
 * card stays in the church's own settings; the demo shows made-up churches (js/sample.js SampleChurches). */
(function () {
  'use strict';
  var H = Hub, S = Store, esc = H.esc, T = I18n.t, TX = function (s) { return s; };   // TX: kept in a list, translated where it is shown
  var C = Coffee;
  var sel = null;   // this visit's choice: { kind, price, currency, plan, cups, other, forWho, otherId }

  function st() { return S.settings() || {}; }
  function sup() { return st().support || {}; }
  function card() { return st().prayerCard || {}; }
  function country() { var c = Countries.church(st()); return c; }
  function selfId() { var cfg = window.CHURCH_HUB_FIREBASE || {}; return st().demo || !S.isLive() ? 'demo-self' : (cfg.projectId || 'church'); }
  function admin() { return H.can('support.manage'); }   // js/access.js: Administrators, and Pastors with the "settings" tick
  function pledged() { return !!(sup().pledge && sup().pledge.at); }
  function inCircle() { return C.showsCards(sup()); }
  function week() { return C.weekKey(H.today()); }
  /** The currency to show: the church's confirmed currency (Settings), once it has one – else its country's, as before. */
  function cur() { return C.confirmed(st()) || C.currencyFor(country().code); }
  function myCup() { return C.cupOf(sup(), country().code); }
  function choice() {
    var code = cur();
    if (sel && sel.currency === code) return sel;
    var s = sup(), ch = s.choice || {}, c = myCup();
    sel = { kind: c.kind, price: c.price ? String(c.price) : '', currency: code, plan: ch.plan || 'year', cups: +ch.cups || 0, other: ch.other || '', forWho: 'us', otherId: '' };
    return sel;
  }
  /** Is the prayer circle through Church & Trellis's office switched on for this church? (Never in the demo.) */
  function circleLive() { return C.CIRCLE_LIVE === true && S.isLive() && !st().demo; }
  /** The church's copy of this week's card and the churches asking for help, from the office (empty until it has arrived). */
  function fromOffice() { return S.circleNow() || {}; }
  /** Other churches in the prayer circle, as each wants to be seen. The demo: made-up churches. Live: those asking for help, once the circle is on. */
  function circle() {
    if (circleLive()) return fromOffice().need || [];
    var list = st().demo && typeof SampleChurches !== 'undefined' ? SampleChurches : [];
    return list.map(function (c) { return C.publicCard(c.card, c); });   // a made-up church's c.where is its { lat, lng }
  }
  function ourCard() {
    var c = country();
    return C.publicCard(card(), { id: selfId(), name: st().churchName, town: '', country: c.code, countryName: c.name, continent: c.continent, where: ChurchPlace.shared(st(), C.isDiscreet(card(), c.code)) });
  }
  function partner() { return circleLive() ? fromOffice().card || null : C.cardForWeek(selfId(), week(), circle()); }
  function quote() { var s = choice(); return C.quote({ price: s.price, currency: s.currency, plan: s.plan, gift: s.other !== '' ? s.other : C.giftOf(s.cups, s.price, s.currency) }); }

  /* ---------- pictures ---------- */
  var uid = 0;
  /** A cup seen from above, on its saucer – each coffee drawn as it looks. */
  function cupArt(kind, size) {
    var id = 'cup' + (++uid), s = size || 76, top = '';
    var surface = {
      cappuccino: ['#F1E4D0', '#D9BE98'], flatwhite: ['#B87A45', '#8A5428'], latte: ['#CF9F6E', '#A9713F'],
      americano: ['#4A2C1A', '#24140B'], macchiato: ['#EFDDBF', '#D4B48A']
    }[kind] || ['#CF9F6E', '#A9713F'];
    if (kind === 'glass') {   // a glass of tea or coffee from a stall, seen from above: no saucer
      return '<svg class="cup-art" viewBox="0 0 100 100" width="' + s + '" height="' + s + '" aria-hidden="true"><defs><radialGradient id="' + id + 'g" cx="45%" cy="40%" r="65%"><stop offset="0" stop-color="#E9B97A"/><stop offset="1" stop-color="#B9733A"/></radialGradient></defs>' +
        '<circle cx="50" cy="53" r="36" fill="rgba(0,0,0,.08)"/><circle cx="50" cy="50" r="36" fill="#F4FAFB" stroke="#CFDDE2" stroke-width="2"/><circle cx="50" cy="50" r="30" fill="url(#' + id + 'g)"/>' +
        '<path d="M33 40a20 20 0 0 1 14-12" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round" opacity=".55"/><circle cx="58" cy="56" r="7" fill="#F6E3C6" opacity=".55"/></svg>';
    }
    if (kind === 'cappuccino') top = '<g fill="#7A4A26" opacity=".55"><circle cx="46" cy="44" r="1.6"/><circle cx="53" cy="41" r="1.2"/><circle cx="50" cy="50" r="2"/><circle cx="57" cy="52" r="1.3"/><circle cx="43" cy="55" r="1.1"/><circle cx="52" cy="58" r="1.5"/><circle cx="60" cy="45" r="1"/></g>';
    else if (kind === 'flatwhite') top = '<path d="M50 61c-9-6-14-10-14-16a7 7 0 0 1 14-2 7 7 0 0 1 14 2c0 6-5 10-14 16z" fill="#FBF3E8"/>';
    else if (kind === 'latte') top = '<g fill="none" stroke="#FBF3E8" stroke-width="2.6" stroke-linecap="round"><path d="M50 66V36"/><path d="M42 41q8 4 16 0M40 47q10 5 20 0M39 53q11 5 22 0M41 59q9 4 18 0"/></g><circle cx="50" cy="34" r="3.4" fill="#FBF3E8"/>';
    else if (kind === 'americano') top = '<circle cx="50" cy="50" r="22" fill="none" stroke="#9A6436" stroke-width="3" opacity=".55"/><ellipse cx="44" cy="44" rx="6" ry="3" fill="#fff" opacity=".12"/>';
    else if (kind === 'macchiato') top = '<g stroke="#C07A2A" stroke-width="2" stroke-linecap="round" opacity=".9"><path d="M32 40l36 0M30 48l40 0M31 56l38 0M35 63l30 0"/><path d="M40 30l0 40M50 27l0 46M60 30l0 40"/></g>';
    return '<svg class="cup-art" viewBox="0 0 100 100" width="' + s + '" height="' + s + '" aria-hidden="true">' +
      '<defs><radialGradient id="' + id + 'l" cx="45%" cy="40%" r="65%"><stop offset="0" stop-color="' + surface[0] + '"/><stop offset="1" stop-color="' + surface[1] + '"/></radialGradient>' +
      '<radialGradient id="' + id + 's" cx="50%" cy="45%" r="60%"><stop offset=".7" stop-color="#FFFFFF"/><stop offset="1" stop-color="#E8E1D8"/></radialGradient></defs>' +
      '<circle cx="50" cy="52" r="46" fill="rgba(0,0,0,.08)"/><circle cx="50" cy="50" r="46" fill="url(#' + id + 's)" stroke="#E2D9CE"/>' +
      '<rect x="78" y="44" width="18" height="12" rx="6" fill="#FFFFFF" stroke="#E2D9CE"/>' +
      '<circle cx="50" cy="50" r="33" fill="#FFFFFF" stroke="#E2D9CE"/><circle cx="50" cy="50" r="28" fill="url(#' + id + 'l)"/>' + top + '</svg>';
  }
  /** The big cup at the top of the page, with steam rising (still for people who prefer less movement). */
  function heroArt() {
    return '<svg class="sp-hero-cup" viewBox="0 0 160 150" aria-hidden="true">' +
      '<g class="sp-steam" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" opacity=".5">' +
        '<path d="M62 42c-8-10 8-14 0-26"/><path d="M80 38c-8-10 8-14 0-26"/><path d="M98 42c-8-10 8-14 0-26"/></g>' +
      '<ellipse cx="80" cy="132" rx="66" ry="12" fill="rgba(0,0,0,.10)"/>' +
      '<ellipse cx="80" cy="126" rx="62" ry="11" fill="#FFFFFF" stroke="#E2D9CE"/>' +
      '<path d="M118 70h8a18 18 0 0 1 0 36h-12" fill="none" stroke="#FFFFFF" stroke-width="9"/><path d="M118 70h8a18 18 0 0 1 0 36h-12" fill="none" stroke="#E2D9CE" stroke-width="1.5"/>' +
      '<path d="M34 56h92l-8 52a22 22 0 0 1-22 18H64a22 22 0 0 1-22-18z" fill="#FFFFFF" stroke="#E2D9CE" stroke-width="1.5"/>' +
      '<path d="M38 74h84l-2 12H40z" fill="var(--accent)"/>' +
      '<path d="M46 92l2 6M114 92l-2 6" stroke="#EFE8DF" stroke-width="2"/>' +
      '<ellipse cx="80" cy="56" rx="46" ry="9" fill="#C9935F"/><ellipse cx="80" cy="55" rx="40" ry="6" fill="#F1E4D0"/>' +
      '<path d="M76 52c-3-2-5-3-5-5a2.5 2.5 0 0 1 5-1 2.5 2.5 0 0 1 5 1c0 2-2 3-5 5z" fill="#C9935F"/></svg>';
  }
  /** A church with no photo (or hidden): a drawing, its colour taken from the church so each looks different. */
  function placeholder(c) {
    var hue = 0, s = String(c.id || 'x'); for (var i = 0; i < s.length; i++) hue = (hue * 31 + s.charCodeAt(i)) % 360;
    var bg = 'linear-gradient(135deg, hsl(' + hue + ' 55% 62%), hsl(' + ((hue + 40) % 360) + ' 60% 42%))';
    var pic = c.discreet
      ? '<svg viewBox="0 0 64 64" width="56" height="56" aria-hidden="true"><path d="M32 10c6 8 10 13 10 19a10 10 0 0 1-20 0c0-6 4-11 10-19z" fill="#FFF6DA"/><path d="M32 22c3 4 5 6 5 9a5 5 0 0 1-10 0c0-3 2-5 5-9z" fill="#F5B53B"/><rect x="24" y="42" width="16" height="12" rx="3" fill="#FFF6DA"/></svg>'
      : '<svg viewBox="0 0 64 64" width="56" height="56" aria-hidden="true" fill="#FFFFFF"><path d="M30 6h4v6h5v4h-5v6l14 10v24H16V32l14-10v-6h-5v-4h5z" opacity=".95"/><path d="M28 56V44a4 4 0 0 1 8 0v12z" fill="rgba(0,0,0,.25)"/><circle cx="32" cy="34" r="3.5" fill="rgba(0,0,0,.2)"/></svg>';
    return '<div class="pc-pic pc-ph" style="background:' + bg + '">' + pic + '</div>';
  }
  function pcTitle(c) { return c.discreet ? T('A church in {region}', { region: T(c.region) }) : (c.title || T('Your church')); }
  /** A prayer card as other churches see it. */
  function prayerCard(c, opts) {
    opts = opts || {};
    return '<article class="pcard' + (opts.big ? ' big' : '') + (opts.pick ? ' pick' + (opts.on ? ' on' : '') : '') + '"' + (opts.pick ? ' role="radio" tabindex="0" aria-checked="' + !!opts.on + '" data-act="support:other" data-id="' + esc(c.id) + '"' : '') + '>' +
      (c.photo ? '<div class="pc-pic"><img src="' + esc(c.photo) + '" alt=""></div>' : placeholder(c)) +
      '<div class="pc-body"><h3>' + esc(pcTitle(c)) + '</h3>' +
      (c.discreet ? '<p class="pc-place">' + H.icon('M12 2l7 4v6c0 5-3 8-7 10-4-2-7-5-7-10V6z', 14) + T('Kept hidden for their safety') + '</p>' : c.place ? '<p class="pc-place">' + esc(c.place) + (c.where ? ' · <a href="' + esc(ChurchPlace.mapUrl(c.where.lat, c.where.lng)) + '" target="_blank" rel="noopener">' + T('See where on the map') + '</a>' : '') + '</p>' : '') +
      (c.points.length ? '<ul class="pc-points">' + c.points.map(function (p) { return '<li>' + esc(p) + '</li>'; }).join('') + '</ul>' : '<p class="muted">' + T('No prayer points yet.') + '</p>') +
      (c.needsHelp && opts.help ? '<span class="pc-help">' + T('Would be grateful for help with their subscription') + '</span>' : '') +
      '</div></article>';
  }

  /* ---------- the page ---------- */
  function tabs(on) {
    return '<nav class="seg sp-tabs">' + [['', 'Choose a plan'], ['pray', 'Churches to pray for'], ['card', 'Prayer card for your church']].map(function (t) {
      return '<a href="#/support' + (t[0] ? '/' + t[0] : '') + '" class="' + (on === t[0] ? 'on' : '') + '"' + (on === t[0] ? ' aria-current="page"' : '') + '>' + T(t[1]) + '</a>';
    }).join('') + '</nav>';
  }
  function head(tab) {
    return '<div class="page-head"><div><h1>' + T('Subscription') + '</h1><p class="lead">' + T('Church & Trellis for the price of a coffee.') + '</p></div></div>' + tabs(tab);
  }
  function hero() {
    return '<section class="sp-hero"><div class="sp-hero-art">' + heroArt() + '</div><div class="sp-hero-text">' +
      '<p class="sp-kicker">' + T('Every church, however big or small, deserves great church software.') + '</p>' +
      '<h2>' + T('Give us the price of one cup of coffee a month – whatever a cup costs where you live – and Church & Trellis keeps going, for you and for churches that can’t.') + '</h2>' +
      '<p>' + T('Church & Trellis is for every church, in every nation, in (nearly) every language. No church is ever turned away for being poor: a church that can’t afford a coffee pays in prayer instead.') + '</p>' +
      '<p class="sp-hero-more">' + T('The price is per church, not per person: one cup a month covers your whole church, however many people, groups and services you have.') + '</p>' +
      '<p class="sp-hero-more">' + T('Don’t mistake a low price for a lesser product. Church & Trellis competes with the best church management systems in the world. We keep the price low so that every church can have it, not because it does less.') + '</p>' +
      (pledged() ? '<p class="sp-chip">' + H.icon(PRAY, 16) + T('Your church has promised to pray for another church each month') + '</p>' : '') +
      '</div></section>';
  }
  var PRAY = 'M12 2c2.5 3 4 5.2 4 7.5a4 4 0 0 1-8 0C8 7.2 9.5 5 12 2zM9.5 15h5v7h-5z';   // a candle: prayer
  function drinks() {
    var s = choice(), cc = country().code, sym = C.currency(s.currency).sym.trim();
    var known = [];
    Object.keys(C.EXAMPLES).forEach(function (k) { var co = Countries.find(k); C.KINDS.forEach(function (kd) { var p = C.example(k, kd.id); if (p && co) known.push({ co: co, kind: kd, p: p, code: C.currencyFor(k) }); }); });
    return '<section class="sp-step"><div class="sp-step-h"><span class="sp-n">1</span><div><h2>' + T('What does one cup cost where you live?') + '</h2>' +
      '<p>' + T('Choose the cup that is honest for your church. A church with plenty, wherever it is in the world, might choose the coffee-chain price; a church with little, the street stall.') + '</p></div></div>' +
      '<div class="sp-cups sp-kinds" role="radiogroup" aria-label="' + esc(T('What does one cup cost where you live?')) + '">' + C.KINDS.map(function (k) {
        var on = k.id === s.kind, ex = C.example(cc, k.id);
        return '<button type="button" class="sp-cup' + (on ? ' on' : '') + '" role="radio" aria-checked="' + on + '" data-act="support:kind" data-k="' + k.id + '">' + cupArt(k.art) +
          '<b>' + esc(T(k.name)) + '</b><small>' + esc(T(k.note)) + '</small><span class="sp-price">' + (ex ? esc(T('About {price}', { price: C.money(ex, s.currency) })) : esc(T('You say how much'))) + '</span></button>';
      }).join('') + '</div>' +
      '<label class="field sp-other sp-cupprice' + (C.parse(s.price) ? '' : ' req') + '"><span>' + esc(T('One cup costs ({currency})', { currency: s.currency })) + '</span><span class="sp-money"><span>' + esc(sym) + '</span><input id="sp-cup" inputmode="decimal" value="' + esc(s.price) + '" autocomplete="off" aria-describedby="sp-cup-h"></span></label>' +
      '<p class="hint" id="sp-cup-h">' + esc(T('In {currency}, the money of {country}. You can change your country in Settings.', { currency: s.currency, country: T(country().name) })) + '</p>' +
      '<details class="sp-world"><summary>' + T('What a cup costs in some countries') + '</summary><div class="sp-table-wrap"><table class="sp-table"><thead><tr><th>' + T('Country') + '</th><th>' + T('Cup') + '</th><th>' + T('Price') + '</th></tr></thead><tbody>' +
        known.map(function (x) { return '<tr' + (x.co.code === cc ? ' class="on"' : '') + '><td>' + esc(T(x.co.name)) + '</td><td>' + esc(T(x.kind.name)) + '</td><td>' + esc(C.money(x.p, x.code)) + '</td></tr>'; }).join('') +
      '</tbody></table></div><p class="hint">' + T('November 2026, rounded. These are only examples: whatever the cup, give what is honest for your church.') + '</p></details></section>';
  }
  function plans() {
    var s = choice(), m = C.quote({ price: s.price, currency: s.currency, plan: 'month' }), y = C.quote({ price: s.price, currency: s.currency, plan: 'year' });
    var none = !m.cup, dash = '–';
    var plan = function (id, ribbon, big, per, line, sub) {
      var on = s.plan === id;
      return '<button type="button" class="sp-plan sp-plan-' + id + (on ? ' on' : '') + '" role="radio" aria-checked="' + on + '" data-act="support:plan" data-p="' + id + '">' +
        (ribbon ? '<span class="sp-ribbon">' + esc(ribbon) + '</span>' : '') +
        '<span class="sp-plan-cups" aria-hidden="true">' + (id === 'pray' ? H.icon(PRAY, 26) : new Array(id === 'year' ? 10 : 1).join('.').split('.').map(function () { return '<i></i>'; }).join('')) + '</span>' +
        '<span class="sp-big">' + esc(big) + (per ? '<small>' + esc(per) + '</small>' : '') + '</span><b>' + esc(line) + '</b><span class="sp-sub">' + esc(sub) + '</span></button>';
    };
    return '<section class="sp-step"><div class="sp-step-h"><span class="sp-n">2</span><div><h2>' + T('How would you like to give?') + '</h2><p>' + T('Every way gives your church all of Church & Trellis.') + '</p></div></div>' +
      '<div class="sp-plans" role="radiogroup" aria-label="' + esc(T('How would you like to give?')) + '">' +
        plan('month', '', none ? dash : C.money(m.total, m.currency), T('a month'), T('One coffee a month'), T('Stop or change whenever you like.')) +
        plan('year', T('Two coffees free'), none ? dash : C.money(y.total, y.currency), T('a year'), T('Ten coffees a year'), none ? T('Two months free when you pay for the year.') : T('You save {amount} by paying for the year.', { amount: C.money(y.saved, y.currency) })) +
        plan('pray', '', T('Free'), '', T('Pray instead'), T('Can’t afford a coffee? Promise to pray, each month, for another church that uses Church & Trellis.')) +
      '</div></section>';
  }
  function gift() {
    var s = choice(), cupPrice = C.parse(s.price);
    return '<section class="sp-step"><div class="sp-step-h"><span class="sp-n">3</span><div><h2>' + T('Add a gift, if you’d like') + '</h2><p>' + T('What is Church & Trellis worth to your church? Think of the time it saves and what you can afford – every extra coffee helps a church that can’t pay.') + '</p></div></div>' +
      '<div class="sp-gift"><div class="sp-gift-cups" role="radiogroup" aria-label="' + esc(T('Extra coffees')) + '">' +
        [0, 1, 2, 3, 4, 5, 6].map(function (n) {
          var on = s.other === '' && s.cups === n;
          return '<button type="button" role="radio" aria-checked="' + on + '" class="sp-gc' + (on ? ' on' : '') + (s.other === '' && n && n <= s.cups ? ' full' : '') + '" data-act="support:cups" data-n="' + n + '" aria-label="' + esc(n ? T('{n} extra coffees', { n: n }) : T('No gift')) + '">' +
            (n ? '<span class="sp-gc-cup" aria-hidden="true"></span><small>+' + n + '</small>' : '<small>' + T('None') + '</small>') + '</button>';
        }).join('') + '</div>' +
        '<label class="field sp-other"><span>' + T('Or any amount') + '</span><span class="sp-money"><span>' + esc(C.currency(s.currency).sym.trim()) + '</span><input id="sp-other" inputmode="decimal" value="' + esc(s.other) + '" placeholder="' + esc(cupPrice ? String(cupPrice * 2) : '') + '" autocomplete="off"></span></label></div></section>';
  }
  function forWho() {
    var s = choice(), need = C.needing(circle(), selfId());
    return '<section class="sp-step"><div class="sp-step-h"><span class="sp-n">4</span><div><h2>' + T('Who are you paying for?') + '</h2><p>' + T('Your own church, or another church that can’t afford it.') + '</p></div></div>' +
      '<div class="sp-who" role="radiogroup" aria-label="' + esc(T('Who are you paying for?')) + '">' +
        '<button type="button" role="radio" aria-checked="' + (s.forWho === 'us') + '" class="sp-whob' + (s.forWho === 'us' ? ' on' : '') + '" data-act="support:who" data-w="us">' + H.icon(H.ICON.home, 22) + '<b>' + T('Your church') + '</b><small>' + esc(st().churchName || '') + '</small></button>' +
        '<button type="button" role="radio" aria-checked="' + (s.forWho === 'other') + '" class="sp-whob' + (s.forWho === 'other' ? ' on' : '') + '" data-act="support:who" data-w="other">' + H.icon('M12 21s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 11c0 5.6-7 10-7 10z', 22) + '<b>' + T('Another church') + '</b><small>' + T('An under-resourced church') + '</small></button>' +
      '</div>' +
      (s.forWho === 'other' ? '<div class="sp-others"><p class="hint">' + T('Choose a church that has asked for help, or let Church & Trellis give it where it’s needed most.') + '</p><div class="pcards" role="radiogroup">' +
        '<article class="pcard pick any' + (!s.otherId ? ' on' : '') + '" role="radio" tabindex="0" aria-checked="' + !s.otherId + '" data-act="support:other" data-id=""><div class="pc-pic pc-ph pc-any">' + H.icon('M12 21s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 11c0 5.6-7 10-7 10z', 40) + '</div><div class="pc-body"><h3>' + T('Where it’s needed most') + '</h3><p>' + T('Church & Trellis gives it to the church that has waited longest for help.') + '</p></div></article>' +
        need.map(function (c) { return prayerCard(c, { pick: true, on: s.otherId === c.id }); }).join('') + '</div></div>' : '') + '</section>';
  }
  function summary() {
    var s = choice(), q = quote(), pray = s.plan === 'pray';
    var who = s.forWho === 'other' ? (s.otherId ? pcTitle(circle().filter(function (c) { return c.id === s.otherId; })[0] || {}) : T('Where it’s needed most')) : (st().churchName || T('Your church'));
    return '<section class="sp-total' + (pray ? ' pray' : '') + '"><div>' + (pray
      ? '<b>' + T('Free, with a promise to pray') + '</b><small>' + T('Each month, your church prays for another church that Church & Trellis shows you.') + '</small>'
      : !q.cup ? '<b>' + T('Type what one cup costs where you live.') + '</b><small>' + T('Then choose how often, and Pay.') + '</small>'
      : '<span class="sp-total-n">' + esc(C.money(q.total, q.currency)) + '<small>' + esc(q.per === 'year' ? T('a year') : T('a month')) + '</small></span>' +
        '<small>' + esc(TN1(q.coffees)) + (q.gift ? ' + ' + esc(T('a gift of {amount}', { amount: C.money(q.gift, q.currency) })) : '') + ' · ' + esc(T('for {who}', { who: who })) + '</small>') + '</div>' +
      (admin() ? (pray
        ? (pledged() ? '<a class="btn primary" href="#/support/pray">' + T('See who we pray for') + '</a>' : '<button class="btn primary" data-act="support:promise">' + T('Make our promise') + '</button>')
        : q.total > 0 ? '<button class="btn primary" data-act="support:pay">' + esc(T('Pay {amount}', { amount: C.money(q.total, q.currency) })) + '</button>'
        : '<button class="btn primary" data-act="support:needprice">' + T('Pay') + '</button>') : '') + '</section>';
  }
  function renderChoose() {
    var s = choice();
    var steps = drinks() + plans() + (s.plan === 'pray' ? '' : gift() + forWho()) + summary(), top = statusPanel();
    if (top) steps = '<details class="sp-more"><summary>' + T('Change your coffee or plan, or pay for another church') + '</summary>' + steps + '</details>';
    return head('') + pendingPanel() + (top || hero()) + steps + registerCard() +
      '<p class="sp-foot">' + T('You pay through PayFast – by card, Instant EFT or SnapScan. Church & Trellis never sees your card or your bank details.') + '</p>';
  }

  function renderPray() {
    var p = partner(), mine = ourCard(), sub = sup();
    var top = '';
    if (!inCircle()) top = '<section class="sp-circle-intro"><div class="sp-circle-art" aria-hidden="true">' + circleArt() + '</div><div><h2>' + T('The prayer circle') + '</h2>' +
      '<p>' + T('Churches around the world praying for each other. Every week Church & Trellis shows your church another church, with a photo and one or two things to pray for – and other churches pray for you.') + '</p>' +
      '<p>' + T('Your church has turned off the weekly prayer card on Home. Other churches still pray for you.') + '</p>' +
      (admin() ? '<div class="btns"><button class="btn primary" data-act="support:cardson">' + T('Show the weekly prayer card again') + '</button></div>' : '') + '</div></section>';
    var body = '';
    if (inCircle() && p) body = '<section class="sp-month"><p class="sp-kicker">' + esc(T('This week, {church} prays for', { church: st().churchName || T('our church') })) + '</p>' + prayerCard(p, { big: true }) +
      '<div class="sp-month-foot"><p>' + T('Pray for them in a Sunday service, a prayer meeting or a Care Group – or simply on your own this week.') + '</p>' + prayedBtn() + '</div></section>';
    else if (inCircle()) body = circleLive()
      ? '<p class="note info">' + T('A church to pray for appears here after your church has sent its own prayer card.') + '</p>' + (admin() ? '<div class="btns"><a class="btn" href="#/support/card">' + T('Prayer card for your church') + '</a></div>' : '')
      : '<p class="note info">' + T('The prayer circle starts when Church & Trellis opens to other churches. From then on, a new church to pray for appears here every week – and on everyone’s Home page.') + '</p>';
    var promise = pledged() ? '<section class="panel sp-promise"><h2>' + T('Your church’s promise') + '</h2><p>' + esc(T('Made on {date} by {name}.', { date: H.fmt(sub.pledge.at, true), name: sub.pledge.by || '' })) + '</p>' +
      (admin() && sub.plan === 'pray' ? '' : admin() ? H.menu(T('More'), ['<button data-act="support:leave">' + T('Leave the prayer circle') + '</button>']) : '') + '</section>' : '';
    var onoff = admin() ? '<section class="panel sp-onoff">' +
      '<label class="set-row"><span class="set-l"><b>' + T('A prayer card on Home every week') + '</b><small>' + T('Everyone at your church sees the same church that week, so you can pray for it together on Sunday.') + '</small></span>' +
      '<span class="set-c sw"><input type="checkbox" role="switch" id="sp-cardson"' + (inCircle() ? ' checked' : '') + (C.mayHideCards(sub) ? '' : ' disabled') + ' aria-label="' + esc(T('A prayer card on Home every week')) + '"></span></label>' +
      (C.mayHideCards(sub) ? '' : '<p class="hint">' + T('Your church prays instead of paying, so the weekly prayer card stays on. It can be turned off once your church buys a coffee.') + '</p>') + '</section>' : '';
    // Live, a church is not given the whole list (decision D5): only how many there are
    var count = circleLive() ? fromOffice().count || 0 : 0, others = circleLive() ? [] : circle().filter(function (c) { return !p || c.id !== p.id; });
    var rest = inCircle() && count > 1 ? '<p class="hint sp-count-all">' + esc(T('{n} churches pray for each other', { n: count })) + '</p>' : inCircle() && others.length ? '<details class="sp-all"><summary>' + esc(T('All the churches in the circle ({n})', { n: others.length })) + '</summary><div class="pcards">' + others.map(function (c) { return prayerCard(c); }).join('') + '</div></details>' : '';
    return head('pray') + cardNudge() + top + body + receivedSection() + '<div class="grid2 sp-pray-grid">' + promise + '<section class="panel"><h2>' + T('Prayer card for your church') + '</h2><p>' + T('This is what other churches in the circle see when they pray for you.') + '</p>' + prayerCard(mine) + '<div class="btns"><a class="btn" href="#/support/card">' + T('Change your prayer card') + '</a></div></section>' + onoff + '</div>' + rest;
  }
  /* ---------- answers to prayer shared between churches (only while Coffee.thanksOn(); the Store does all the work –
   * docs/architecture/handover/prayer-cards-thanks-screens-sonnet.md). The demo shows two made-up ones. ---------- */
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  /** → { all, home } as Store.thanksNow gives it, or null. */
  function received() {
    if (!C.thanksOn()) return null;
    if (!st().demo) return S.thanksNow();
    if (typeof SampleThanks === 'undefined') return null;
    var ago = new Date(Date.parse(week() + 'T12:00:00Z') - 91 * 864e5).toISOString().slice(0, 10);
    var all = SampleThanks.map(function (x) { return Object.assign({ week: C.weekKey(ago), from: week() }, x); });
    return { all: all, home: inCircle() ? all : [] };
  }
  /** One answer as the churches that prayed see it: here (the preview), on Home and on Churches to pray for. */
  function answerShown(x) {
    var is = ANSWERS.filter(function (y) { return y[0] === x.state; })[0] || ANSWERS[0];
    return '<article class="sp-answer">' +
      '<h3>' + esc(x.discreet ? T('A church in {region} gives thanks', { region: T(x.region) }) : T('{church} gives thanks', { church: x.title || T('Your church') })) + '</h3>' +
      (!x.discreet && x.place ? '<p class="pc-place">' + esc(x.place) + '</p>' : '') +
      (x.week ? '<p class="sp-answer-when">' + esc(T('You prayed for them in {month}', { month: T(MONTHS[+x.week.slice(5, 7) - 1]) })) + '</p>' : '') +
      '<p class="sp-answer-point">' + esc(x.point) + '</p>' +
      '<span class="sp-got sp-is-' + is[0] + '">' + H.icon(is[2], 14) + T(is[1]) + '</span>' + (x.thanks ? '<q class="sp-got-thanks">' + esc(x.thanks) + '</q>' : '') + '</article>';
  }
  var homeAll = false;   // "Show the other …" tapped on Home, by someone who can't open Churches to pray for
  function receivedHome() {
    var got = received(), list = (got && got.home) || [];
    if (!list.length) return '';
    var page = H.can('support.manage'), more = list.length - 2, shown = !page && homeAll ? list : list.slice(0, 2);
    return '<section class="panel sp-home sp-answered"><div class="sp-home-h">' + H.icon(PRAY, 18) + '<h2>' + T('Answered prayer') + '</h2></div>' + shown.map(answerShown).join('') +
      (more > 0 ? '<div class="btns">' + (page ? '<a class="btn" href="#/support/pray">' + T('See all') + '</a>' : homeAll ? '' : '<button class="btn" data-act="support:thanksall">' + esc(T('Show the other {n}', { n: more })) + '</button>') + '</div>' : '') + '</section>';
  }
  function receivedSection() {
    var got = received(), list = (got && got.all) || [];
    return list.length ? '<section class="panel sp-answered"><h2>' + T('Answers to prayer') + '</h2><div class="sp-answers">' + list.map(answerShown).join('') + '</div></section>' : '';
  }
  /** Every church keeps a prayer card and checks it once a month: until it does, its Administrators are asked (Home, Pray page). */
  function cardNudge(home) {
    if (!admin() || S.preview()) return '';
    var ck = C.cardCheck(card(), H.today());
    if (ck.state === 'ok') return '';
    var missing = ck.state === 'missing';
    return '<section class="panel sp-nudge' + (home ? ' sp-home' : '') + '"><div class="sp-home-h">' + H.icon(PRAY, 18) + '<h2>' + T(missing ? 'Make your church’s prayer card' : 'Time to look at your prayer card') + '</h2></div>' +
      '<p>' + T(missing ? 'Every church that uses Church & Trellis has a prayer card – a photo and two things to pray for – so that other churches can pray for you. It takes two minutes.' : 'Once a month, every church checks its prayer card, so other churches pray for what matters to you now. Change it, or keep it as it is.') + '</p>' +
      '<div class="btns"><a class="btn primary" href="#/support/card">' + T(missing ? 'Make our prayer card' : 'Update the prayer card') + '</a>' +
      (missing ? '' : '<button class="btn" data-act="support:keepcard">' + T('Keep it as it is') + '</button>') + '</div></section>';
  }
  function circleArt() {
    var dots = ''; for (var i = 0; i < 8; i++) { var a = i / 8 * Math.PI * 2; dots += '<circle cx="' + (60 + Math.cos(a) * 42).toFixed(1) + '" cy="' + (60 + Math.sin(a) * 42).toFixed(1) + '" r="9" />'; }
    return '<svg viewBox="0 0 120 120" width="120" height="120"><circle cx="60" cy="60" r="42" fill="none" stroke="currentColor" stroke-width="2" stroke-dasharray="4 6" opacity=".5"/><g fill="currentColor" class="sp-dots">' + dots + '</g>' +
      '<path d="M60 44c5 7 8 11 8 16a8 8 0 0 1-16 0c0-5 3-9 8-16z" fill="#F5B53B"/><rect x="54" y="68" width="12" height="10" rx="2" fill="currentColor" opacity=".7"/></svg>';
  }
  function prayedBtn() {
    var done = S.pref('prayedFor') === week();
    return done ? '<p class="sp-amen">' + H.icon('M5 12l5 5L20 7', 18) + T('Amen – thank you for praying.') + '</p>'
      : '<button class="btn small save" data-act="support:prayed">' + H.icon(PRAY, 16) + T('We’ve prayed for them') + '</button>';
  }

  function renderCard() {
    var c = card(), co = country(), discreet = C.isDiscreet(c, co.code), pts = (c.points || []).concat(['', '']).slice(0, 2), danger = C.takeCare(co.code);
    var names = [st().churchName, c.place].filter(Boolean);
    var form = '<section class="panel sp-cardform"><h2>' + T('Prayer card for your church') + '</h2>' +
      '<p class="hint">' + T('Other churches pray for you using this card: a photo and one or two things to pray for. It is the only thing about your church that is shared – never anything about your people.') + '</p>' +
      (danger ? '<p class="note warn">' + esc(T('Christians in {country} can face danger for their faith, so your card starts hidden: other churches see only “a church in {region}”.', { country: T(co.name), region: T(C.region(co.code, co.continent)) })) + '</p>' : '') +
      '<label class="set-row sp-hide"><span class="set-l"><b>' + T('Keep us hidden') + '</b><small>' + T('For churches where following Jesus is dangerous. No name, town, country or photo – only a wide region.') + '</small></span><span class="set-c sw"><input type="checkbox" role="switch" id="sp-discreet"' + (discreet ? ' checked' : '') + ' aria-label="' + esc(T('Keep us hidden')) + '"></span></label>' +
      (discreet ? '' :
        '<div class="sp-photo">' + (c.photo ? '<img src="' + esc(c.photo) + '" alt="' + esc(T('Your church')) + '">' : placeholder({ id: selfId() })) +
          '<div><b>' + T('A photo of your church or congregation') + '</b><p class="hint">' + T('Your building, your area, or your people – faces only if everyone in it agrees.') + '</p>' +
          '<div class="btns sp-photo-btns"><label class="btn small">' + H.icon('M4 8h3l2-3h6l2 3h3v11H4zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z', 16) + '<input type="file" class="sp-photo-in" accept="image/*" capture="environment" hidden>' + T('Take a photo') + '</label>' +
          '<label class="btn small">' + H.icon('M4 5h16v14H4zM4 15l5-5 4 4 3-3 4 4', 16) + '<input type="file" class="sp-photo-in" accept="image/*" hidden>' + T(c.photo ? 'Change photo' : 'Choose a photo') + '</label>' +
          (c.photo ? '<button class="btn small" data-act="support:nophoto">' + T('Remove') + '</button>' : '') + '</div></div></div>' +
          (c.photo ? '<label class="check"><input type="checkbox" id="sp-photook"' + (c.photoOk ? ' checked' : '') + '><span>' + T('Everyone who can be recognised in this photo has agreed to it being shown to other churches.') + '</span></label>' : '') +
        '<label class="field"><span>' + T('Your town or area') + '</span><input id="sp-place" value="' + esc(c.place || '') + '" maxlength="60" placeholder="' + esc(T('For example: Howick, KwaZulu-Natal')) + '"></label>') +
      pts.map(function (p, i) {
        return '<label class="field sp-point"><span>' + esc(T('Prayer point {n}', { n: i + 1 })) + '</span><textarea id="sp-pt' + i + '" rows="2" maxlength="' + C.POINT_MAX + '" data-names="' + esc(discreet ? names.join('|') : '') + '" placeholder="' + esc(T(i ? 'For example: wisdom as we look for a youth leader' : 'For example: rain for the farmers in our district')) + '">' + esc(p) + '</textarea>' +
          '<small class="sp-count"><span class="sp-warn" id="sp-w' + i + '"></span><span id="sp-c' + i + '">' + p.length + ' / ' + C.POINT_MAX + '</span></small></label>';
      }).join('') +
      '<p class="hint">' + T('Pray for things, not people by name. Don’t include phone numbers, email addresses or anything that could put someone at risk.') + '</p>' +
      '<label class="set-row"><span class="set-l"><b>' + T('We’d be grateful for help paying') + '</b><small>' + T('Churches that pay for another church will see your card.') + '</small></span><span class="set-c sw"><input type="checkbox" role="switch" id="sp-help"' + (c.needsHelp ? ' checked' : '') + ' aria-label="' + esc(T('We’d be grateful for help paying')) + '"></span></label>' +
      (admin() ? '<div class="btns"><button class="btn primary" data-act="support:savecard">' + T('Save the prayer card') + '</button></div>' : '') + '</section>';
    var preview = '<section class="sp-preview"><p class="sp-kicker">' + T('How other churches see it') + '</p><div id="sp-prev">' + prayerCard(ourCard(), { big: true }) + '</div>' +
      (S.isLive() && !st().demo && !circleLive() ? '<p class="hint">' + T('Kept in your own church’s settings until Church & Trellis opens to other churches.') + '</p>' : '') + '</section>';
    var out = officePanel();
    return head('card') + (circleLive() && admin() ? '<div id="sp-office">' + out + '</div>' : '') + '<div class="sp-card-grid">' + form + preview + '</div>' + pastSection();
  }

  /* ---------- our past prayer cards (read only; Store.cardHistory) ---------- */
  var PAST_FIRST = 12;
  var past = null;   // this visit to the page: { who, open, all, asking, failed, list: null until asked for }
  function pastShown() { return admin() && !S.preview(); }
  function pastVisit() {
    // A new visit (the card page wasn't on the screen, or somebody else has signed in): folded again, and asked for again when opened.
    if (!past || past.who !== H.user().id || !document.querySelector('.sp-cardform')) past = { who: H.user().id, open: false, all: false, asking: false, failed: false, list: null };
    return past;
  }
  function pastSection() {
    if (!pastShown()) return '';
    var v = pastVisit();
    return '<details class="panel sp-past" id="sp-past"' + (v.open ? ' open' : '') + '><summary>' + H.icon(PRAY, 18) + '<h2>' + T('Our past prayer cards') + '</h2></summary><div id="sp-past-body" aria-live="polite">' + (v.open ? pastBody() : '') + '</div></details>';
  }
  function paintPast() { var box = document.getElementById('sp-past-body'); if (box) box.innerHTML = pastBody(); }
  /** Ask the Store for the list (once a visit) and fill in only this section, so that unsaved typing in the form stays. */
  function askPast() {
    var v = past;
    if (!v || v.list || v.asking) return;
    v.asking = true; v.failed = false; paintPast();
    if (C.thanksOn() && !st().demo) S.officeEmail().then(function (email) { v.email = email; }, function () {});   // for Take it back
    S.cardHistory().then(function (list) { v.asking = false; v.list = list; if (v === past) paintPast(); },
      function (e) { console.warn('Past prayer cards', e && (e.code || e.message)); v.asking = false; v.failed = true; if (v === past) paintPast(); });
  }
  /** Is this entry of the history the card in use (the one in the form above)? */
  function inUse(x) {
    var c = card();
    return JSON.stringify([x.place, x.points, x.discreet, x.needsHelp, x.hadPhoto]) ===
      JSON.stringify([String(c.place || '').trim().slice(0, 120), C.points(c.points), C.isDiscreet(c, country().code), !!c.needsHelp, !!c.photo]);
  }
  /** The answer and the thank-you line kept with a past prayer point, if it has one. */
  function pastAnswer(x, i) {
    var a = C.reviewAnswer(x, i); if (!a || !a.state) return '';
    var is = ANSWERS.filter(function (y) { return y[0] === a.state; })[0];
    return '<span class="sp-got sp-is-' + a.state + '">' + H.icon(is[2], 14) + T(is[1]) + '</span>' + (a.thanks && thankable(a.state) ? '<q class="sp-got-thanks">' + esc(a.thanks) + '</q>' : '') + pastShare(x, i, a);
  }
  /** Beside a past answer that was shared: with how many churches, and while it is still out, the way to take it back. */
  function pastShare(x, i, a) {
    var sent = a.sent; if (!C.thanksOn() || st().demo || !sent) return '';
    var said = !a.share ? '' : sent.n ? (sent.n === 1 ? T('Shared with 1 church') : T('Shared with {n} churches', { n: sent.n })) : sent.went ? '' : T('Shared');
    var out = !sent.went || (sent.n > 0 && Date.parse(H.today()) - Date.parse(sent.went) < 28 * 864e5);   // churches keep it for four weeks
    if (!said && !out) return '';
    return '<span class="sp-past-share">' + (said ? '<span class="hint">' + esc(said) + '</span>' : '') +
      (out ? '<button class="btn small" data-act="support:thanksback" data-day="' + esc(x.day) + '" data-i="' + i + '">' + T('Take it back') + '</button>' : '') + '</span>';
  }
  function pastBody() {
    var v = past;
    if (v.failed) return '<p class="note warn">' + T('Couldn’t fetch your past cards just now. Close this and open it again to try.') + '</p>';
    if (!v.list) return '<p class="hint">' + T('Loading…') + '</p>';
    var looked = function (x) { return x.points.some(function (p, i) { var a = C.reviewAnswer(x, i); return !!(a && a.state); }); };
    var list = v.list.filter(function (x, i) { return !(i === 0 && inUse(x) && !looked(x)); });   // the card in use only once it has answers to show
    if (!list.length) return '<p class="empty">' + T('Each time you change your prayer card, the old one is kept here.') + '</p>';
    var shown = v.all ? list : list.slice(0, PAST_FIRST), year = '', html = '';
    shown.forEach(function (x) {
      var y = x.day.slice(0, 4), who = x.by && S.get('people', x.by);
      if (y !== year) { html += (year ? '</ol>' : '') + '<h3 class="sp-year">' + esc(y) + '</h3><ol class="sp-line">'; year = y; }
      html += '<li class="sp-old"><p class="sp-old-day">' + esc(H.fmt(x.day, true)) + '</p>' +
        (x.discreet ? '<p class="pc-place">' + H.icon('M12 2l7 4v6c0 5-3 8-7 10-4-2-7-5-7-10V6z', 14) + T('This card was hidden') + '</p>' : x.place ? '<p class="pc-place">' + esc(x.place) + '</p>' : '') +
        (inUse(x) && x === v.list[0] ? '<p class="sp-old-note">' + T('The card you use now') + '</p>' : '') +
        '<ul class="pc-points">' + x.points.map(function (p, i) { return '<li>' + esc(p) + pastAnswer(x, i) + '</li>'; }).join('') + '</ul>' +
        (x.hadPhoto ? '<p class="sp-old-note">' + T('It had a photo. Old photos are not kept.') + '</p>' : '') +
        (who ? '<p class="sp-old-note">' + esc(T('Saved by {name}', { name: H.name(who) })) + '</p>' : '') + '</li>';
    });
    html += '</ol>';
    if (list.length > shown.length) html += '<div class="btns"><button class="btn" data-act="support:pastall">' + esc(T('Show the other {n}', { n: list.length - shown.length })) + '</button></div>';
    return html;
  }

  /* ---------- sending the card to Church & Trellis's office (only while Coffee.CIRCLE_LIVE; the Store does all the work) ---------- */
  var office = null;       // what the panel shows: { s: Store.cardStatus(), email: signed in to the office here, who: the person it was asked for }
  var contact = '';        // the contact address as typed (kept while the panel is redrawn)
  var sending = false;
  function officeShown() { return circleLive() && admin() && !S.preview(); }
  /** Ask the Store where the card stands, and redraw only the panel (never the whole page: the card form may hold unsaved typing). */
  function officeLook() {
    if (!officeShown()) return;
    S.cardStatus().then(function (x) {
      return (x.email ? Promise.resolve(x.email) : S.officeEmail()).then(function (email) { office = { s: x, email: email, who: H.user().id }; paintOffice(); });
    }).catch(function (e) { console.warn('Prayer card status', e && e.code); });
  }
  function paintOffice() {
    var box = document.getElementById('sp-office'); if (!box) return;
    var html = officePanel();
    if (box.innerHTML !== html) box.innerHTML = html;
    var c = document.getElementById('sp-contact');
    if (c) { c.value = contact; c.addEventListener('input', function () { contact = c.value; }); }
  }
  function officeButton(act, label, main) { return '<button class="btn' + (main ? ' primary' : '') + '" data-act="support:' + act + '"' + (sending ? ' disabled' : '') + '>' + label + '</button>'; }
  /** The button that gets the card to the office: from a browser, sign in first, or Send. */
  function sendButtons(email) {
    if (!S.officeCanSignIn()) return '<p class="note info">' + T('Send it from a browser – the Android app can’t send it yet.') + '</p>';
    if (!email) return '<div class="btns">' + officeButton('officein', T('Sign in to send'), true) + '</div>';
    if (!C.points(card().points).length) return '<p class="note info">' + T('Add prayer points first.') + '</p>';
    return signedIn(email) + '<div class="btns">' + officeButton('sendcard', T('Send it to the prayer circle'), true) + '</div>';
  }
  function signedIn(email) { return email ? '<p class="hint">' + esc(T('Signed in to Church & Trellis’s office as {email}', { email: email })) + '</p>' : ''; }
  function asItGoes() { return '<p class="hint">' + T('This is exactly what other churches will see.') + '</p><div class="sp-asgoes">' + prayerCard(S.cardPublic()) + '</div>'; }
  function officePanel() {
    if (!officeShown() || !office || office.who !== H.user().id || office.s.state === 'off') return '';   // never the last person's, on a shared sign-in
    var x = office.s, email = office.email, state = x.state, body = '';
    if (state === 'never') {
      var reg = S.cardRegistration();
      body = '<p>' + T('Church & Trellis’s office keeps this card so other churches can pray for you. Andy at Church & Trellis looks at it before it goes out.') + '</p>' + asItGoes() +
        '<p>' + T('The first time, your church is also registered with Church & Trellis’s office: its name, country, the Google address that sends the card and a contact address.') + '</p>' +
        '<p>' + T('Use a Google account that belongs to the church, not to one person. The first account to send becomes your church’s only account with Church & Trellis’s office.') + '</p>' +
        '<ul class="sp-reg"><li>' + esc(reg.name) + '</li><li>' + esc(T(reg.country)) + '</li></ul>' +
        (S.officeCanSignIn() && email ? '<label class="field"><span>' + T('Contact address for Church & Trellis') + '</span><input id="sp-contact" type="email" maxlength="254" autocomplete="email" placeholder="' + esc(email) + '"></label>' : '') +
        sendButtons(email);
    } else {
      var line = '', offer = x.changed;
      if (state === 'sign-in') { body = S.officeCanSignIn() ? '<div class="btns">' + officeButton('officein', T('Sign in to send'), true) + '</div>' : sendButtons(''); offer = false; }
      else if (state === 'other-account') {
        var who = S.get('people', x.ownerId) || S.get('people', x.byId);
        body = '<p class="note info">' + (who ? esc(T('Ask {name} to send it', { name: H.name(who) })) : T('This church was registered with Church & Trellis’s office by another Google account. Write to Church & Trellis to change it.')) + '</p>' +
          signedIn(email) + (S.officeCanSignIn() ? '<div class="btns">' + officeButton('officein', T('Sign in to send')) + '</div>' : '');
        offer = false;
      }
      else if (state === 'unreachable') line = '<p class="note warn">' + T('Couldn’t reach the office – please try again later') + '</p>';
      else if (state === 'back') line = '<p class="note warn">' + esc(T('Sent back: {why}', { why: x.why })) + '</p><div class="btns"><button class="btn" data-act="support:editcard">' + T('Change your prayer card') + '</button></div>';
      else if (!x.out) line = '<p class="note ' + (state === 'ok' ? 'ok' : 'info') + '">' + T(state === 'ok' ? 'Checked – other churches see this card' : 'Waiting to be checked – other churches still see your last card') + '</p>';
      body += line;
      if (offer) body += '<p>' + T('Your card has changed since you last sent it.') + '</p>' + asItGoes() + sendButtons(email);
      else if (email && state !== 'other-account') body += signedIn(email);
      if (state !== 'sign-in' && state !== 'other-account') {
        if (x.out) body += '<p class="note info">' + T('Your card is out of the circle. Other churches stop seeing it within a day.') + '</p>' +
          (S.officeCanSignIn() && email ? '<div class="btns">' + officeButton('cardin', T('Put our card back in the circle')) + '</div>' : sendButtons(email));
        else if (S.officeCanSignIn() && email) body += '<div class="btns">' + H.menu(T('More'), [officeButton('cardout', T('Take our card out of the circle'))]) + '</div>';
      }
    }
    return '<section class="panel sp-office"><h2>' + T('Share our prayer card with other churches') + '</h2>' + body + '</section>';
  }
  /** Every save of the prayer card goes through here: the Store saves it at once and keeps the church's history of cards; then look again. */
  function saveCard(c, what) {
    S.cardSave(c, what).then(function (day) {
      if (day && past) { past.list = null; if (past.open) askPast(); }   // something was added to the history: ask again
      officeLook();
    });
  }
  function officeDone() { sending = false; officeLook(); }
  var SEND_FAILS = {
    'office/taken': 'This church was registered with Church & Trellis’s office by another Google account. Write to Church & Trellis to change it.',
    'office/key': 'Something is out of step with the office. Write to Church & Trellis.',
    'office/no-points': 'Add prayer points first.',
    'office/in-app': 'Send it from a browser – the Android app can’t send it yet.'
  };
  function setCardOut(on) {
    if (!admin() || sending) return;
    sending = true; paintOffice();
    S.cardOut(on).then(function () { officeDone(); }, function (e) {
      H.toast(T(e && e.code === 'office/not-sent' ? 'Send your card to the prayer circle once more, then take it out.' : 'That didn’t go through. Please try again.'), true);
      officeDone();
    });
  }

  /* ---------- registering the church with Church & Trellis's office, and its number of official members (only while OfficeReport.LIVE; the
   * Store does all the work). Apart from the prayer circle: it works whether that is on or off. ---------- */
  var regv = null;   // this visit to the page: { who, s: Store.officeStatus() or null until it has answered, asking, members, contact (as typed), busy }
  /** Administrators only (not a Pastor who may change the settings), never in the demo or in View as. */
  function regShown() { return typeof OfficeReport !== 'undefined' && OfficeReport.LIVE === true && S.isLive() && !st().demo && H.can('*') && !S.preview(); }
  function regKept() { return st().officeReg || null; }
  function registerCard() {
    if (!regShown()) return '';
    return '<section class="panel sp-regcard"><h2>' + T(regKept() ? 'Your church is registered' : 'Register your church') + '</h2><p>' +
      T('Church & Trellis keeps a list of the churches that use it, and how many people each one has. Never anything about a person.') + '</p>' +
      '<div class="btns"><a class="btn" href="#/support/register">' + T(regKept() ? 'See or change it' : 'Register your church') + '</a></div></section>';
  }
  function renderRegister() {
    // A new visit (the page wasn't on the screen, or somebody else has signed in): ask the office again, once
    if (!regv || regv.who !== H.user().id || !document.getElementById('sp-register')) regv = { who: H.user().id, s: null, asking: false, members: null, contact: '', busy: false };
    return head('') + '<div id="sp-register">' + regPanel() + '</div>';
  }
  function regLook() {
    var v = regv; if (!v || v.s || v.asking) return;
    v.asking = true;
    S.officeStatus().then(function (s) { v.s = s; v.asking = false; if (v === regv) regPaint(); });
  }
  function regAgain() { if (regv) { regv.s = null; regv.asking = false; regv.busy = false; regPaint(); regLook(); } }
  function regPaint() { var box = document.getElementById('sp-register'); if (box && regv) { box.innerHTML = regPanel(); regWire(); } }
  function regWire() {
    var n = document.getElementById('sp-members'), c = document.getElementById('sp-regcontact');
    // While something is typed and not saved, a change arriving from another device must not redraw the page and wipe it (data-keep, js/app.js)
    var keep = function () { var p = document.querySelector('.sp-regform'); if (p) p.toggleAttribute('data-keep', regv.members !== null || !!regv.contact); };
    if (n) n.addEventListener('input', function () { regv.members = n.value; keep(); });
    if (c) c.addEventListener('input', function () { regv.contact = c.value; keep(); var to = document.getElementById('sp-regto'); if (to) to.textContent = c.value.trim() || c.placeholder; });
    keep();
  }
  function regButton(act, label, main) { return '<button class="btn' + (main ? ' primary' : '') + '" data-act="support:' + act + '"' + (regv.busy ? ' disabled' : '') + '>' + label + '</button>'; }
  function regIn(label, main) {
    return S.officeCanSignIn() ? '<div class="btns">' + regButton('regin', label, main) + '</div>' : '<p class="note info">' + T('Do this from a browser – the Android app can’t do it yet.') + '</p>';
  }
  function regMembers() {
    var kept = regKept(), now = regv.members !== null ? regv.members : kept ? String(kept.members) : '';
    return '<label class="field req"><span>' + T('How many official members (Church Partners) does your church have?') + '</span><input id="sp-members" inputmode="numeric" maxlength="9" autocomplete="off" aria-describedby="sp-members-h" value="' + esc(now) + '"></label>' +
      '<p class="hint" id="sp-members-h">' + T('Only the number, as your church counts them. Never a name.') + '</p>';
  }
  function regDaily() {
    return '<details class="sp-more"><summary>' + T('What is sent once a day') + '</summary><p>' + T('Once your church is confirmed, this device sends these once a day while it is signed in to Church & Trellis’s office:') + '</p><ul class="sp-reg">' +
      [TX('the number of official members you typed'), TX('how many people have signed in to the app'), TX('whether your church is still setting up, and that the app was used that day'), TX('your plan, any payment holiday, and the price of your cup if it is in rand'), TX('whether your prayer card is up to date'), TX('your version of the app, and which parts are switched on')].map(function (x) { return '<li>' + T(x) + '</li>'; }).join('') +
      '</ul><p class="hint">' + T('Only numbers and choices for the church as a whole. Never a name, an address or a note.') + '</p></details>';
  }
  function regPanel() {
    var v = regv, s = v.s, kept = regKept(), body = '', title = T(kept ? 'Your church is registered' : 'Register your church');
    var wrap = function (x) { return '<section class="panel sp-office sp-regform"><h2>' + title + '</h2>' + x + '</section>'; };
    if (!s) return wrap('<p class="muted">' + T('Checking…') + '</p>');
    var ours = s.state === 'waiting' || s.state === 'ok', email = s.email, reg = S.cardRegistration();
    if (kept || ours) {
      var who = kept && S.get('people', kept.by);
      title = T('Your church is registered');
      body = ours && s.entry ? '<p>' + esc(T('Registered by {email}', { email: s.entry.ownerEmail })) + '</p>'
        : kept ? '<p>' + esc(who ? T('Registered on {date} by {name}', { date: H.fmt(kept.at, true), name: H.name(who) }) : T('Registered on {date}', { date: H.fmt(kept.at, true) })) + '</p>' : '';
      if (s.state === 'waiting') body += '<p class="note info">' + T('Waiting for Church & Trellis to confirm your church. No counts are sent before that.') + '</p>';
      else if (s.state === 'ok') body += '<p class="note ok">' + T('Church & Trellis has confirmed your church.') + '</p>';
      else if (s.state === 'unreachable') body += '<p class="note warn">' + T('Couldn’t reach the office – please try again later') + '</p>';
      else if (s.state === 'other-account') body += '<p class="note info">' + T('This device is signed in with another Google account, so it sends nothing. The account that registered your church sends the counts.') + '</p>' + signedIn(email) + regIn(T('Use another Google account'));
      else if (s.state === 'new') body += '<p class="note warn">' + T('Church & Trellis’s office no longer has your church. Register it again below.') + '</p>';
      else body += '<p>' + T('To send the counts from this device, sign in with the Google account that registered your church.') + '</p>' + regIn(T('Sign in with Google'));
      if (s.state !== 'new') return wrap(body + regMembers() + '<div class="btns">' + regButton(kept ? 'regsave' : 'register', T('Save'), true) + '</div>' + regDaily());
    } else {
      if (s.state === 'unreachable') return wrap('<p class="note warn">' + T('Couldn’t reach the office – please try again later') + '</p><div class="btns">' + regButton('regretry', T('Try again')) + '</div>');
      if (s.state === 'other-account') return wrap('<p class="note info">' + T(SEND_FAILS['office/taken']) + '</p>' + signedIn(email) + regIn(T('Use another Google account')));
    }
    body += '<p>' + T('Church & Trellis keeps a list of the churches that use it, and how many people each one has. Never anything about a person.') + '</p><p>' + T('Registering sends exactly this:') + '</p>' +
      '<ul class="sp-reg"><li>' + T('Church') + ': <b>' + esc(reg.name || '–') + '</b></li><li>' + T('Country') + ': <b>' + esc(reg.country ? T(reg.country) : '–') + '</b></li>' +
      '<li>' + T('The Google address you sign in with') + (email ? ': <b>' + esc(email) + '</b>' : '') + '</li><li>' + T('A contact address') + (email ? ': <b id="sp-regto">' + esc(v.contact.trim() || email) + '</b>' : '') + '</li></ul>' +
      '<p>' + T('Use a Google account that belongs to the church, not to one person. The account that registers becomes your church’s only account with Church & Trellis’s office.') + '</p>';
    if (!email || !S.officeCanSignIn()) return wrap(body + regIn(T('Sign in with Google'), true) + regDaily());
    return wrap(body + regMembers() +
      '<label class="field"><span>' + T('Contact address for Church & Trellis') + '</span><input id="sp-regcontact" type="email" maxlength="254" autocomplete="email" placeholder="' + esc(email) + '" value="' + esc(v.contact) + '"></label>' +
      '<div class="btns">' + regButton('register', T('Register your church'), true) + regButton('regin', T('Use another Google account')) + '</div>' + regDaily());
  }
  var REG_FAILS = {
    'office/no-number': TX('Type the number of official members first.'),
    'office/no-details': TX('Add your church’s name and country in Settings first.'),
    'office/contact': TX('That contact address doesn’t look right.'),
    'office/owner': TX('This is Church & Trellis’s own Google account, so it can’t register a church. Use your church’s account.'),
    'office/taken': SEND_FAILS['office/taken'],
    'office/unreachable': 'Couldn’t reach the office – please try again later'
  };
  function regFail(e) {
    if (regv) { regv.busy = false; regPaint(); }
    H.toast(T(REG_FAILS[e && e.code] || 'That didn’t go through. Please try again.'), true);
    if (e && e.code === 'office/no-number') { var i = document.getElementById('sp-members'); if (i) i.focus(); }
  }
  function regSend() {
    var v = regv, i = document.getElementById('sp-members'); if (!regShown() || !v || v.busy || !i) return;
    v.members = i.value; v.busy = true; regPaint();
    S.officeRegister({ members: v.members, contactEmail: v.contact }).then(function (r) {
      v.members = null; v.contact = '';
      H.toast(T(r.made ? 'Registered – thank you. Church & Trellis will confirm your church soon.' : 'Saved'));
      if (v === regv) regAgain();
    }, regFail);
  }
  function regSave() {
    var v = regv, i = document.getElementById('sp-members'); if (!regShown() || !v || v.busy || !i) return;
    v.members = i.value;
    S.officeMembers(v.members).then(function () { v.members = null; H.toast(T('Saved')); if (v === regv) regPaint(); }, regFail);
  }

  /** Read the card form as it is now (for saving and the live preview). */
  function readForm() {
    var c = Object.assign({}, card()), g = function (id) { return document.getElementById(id); };
    if (g('sp-discreet')) c.discreet = g('sp-discreet').checked;
    if (g('sp-place')) c.place = g('sp-place').value.trim().slice(0, 60);
    if (g('sp-photook')) c.photoOk = g('sp-photook').checked;
    if (g('sp-help')) c.needsHelp = g('sp-help').checked;
    c.points = [0, 1].map(function (i) { var t = g('sp-pt' + i); return t ? t.value : ''; });
    return c;
  }
  /** Does the card form on the page hold anything that isn't saved? (Send sends the saved card, so it must not go while this is so.) */
  function unsavedCard() {
    var saved = card(), code = country().code, box = document.querySelector('.sp-cardform .sp-photo');
    var same = function (c) { return JSON.stringify([C.isDiscreet(c, code), String(c.place || '').trim(), !!c.photoOk, !!c.needsHelp, C.points(c.points)]); };
    var img = box && box.querySelector('img');
    return same(readForm()) !== same(saved) || (!!box && ((img && img.getAttribute('src')) || '') !== (saved.photo || ''));
  }
  var WARN = { email: 'an email address', phone: 'a phone number', link: 'a web link', handle: 'an @name', name: 'your church’s name or town' };
  function liveCheck() {
    var c = readForm(), names = c.discreet ? [st().churchName, c.place || card().place].filter(Boolean) : [];
    [0, 1].forEach(function (i) {
      var t = document.getElementById('sp-pt' + i), w = document.getElementById('sp-w' + i), n = document.getElementById('sp-c' + i); if (!t) return;
      var found = C.screen(t.value, names);
      if (n) n.textContent = t.value.length + ' / ' + C.POINT_MAX;
      if (w) w.textContent = found.length ? T('Take care: this has {what}', { what: found.map(function (k) { return T(WARN[k]); }).join(', ') }) : '';
      t.classList.toggle('sp-flag', !!found.length);
    });
    var pv = document.getElementById('sp-prev'), co = country();
    if (pv) pv.innerHTML = prayerCard(C.publicCard(c, { id: selfId(), name: st().churchName, country: co.code, countryName: co.name, continent: co.continent, where: ChurchPlace.shared(st(), C.isDiscreet(c, co.code)) }), { big: true });
    // While something is not saved, a change arriving from another device must not redraw the page and wipe it (data-keep, js/app.js)
    var form = document.querySelector('.sp-cardform');
    if (form) form.toggleAttribute('data-keep', unsavedCard());
  }

  /** Turn the weekly prayer card on Home on or off (Administrators; churches that pray instead of paying can't turn it off). */
  function setCards(on) {
    if (!admin() || (!on && !C.mayHideCards(sup()))) { H.render(); return; }
    S.setSettings({ support: Object.assign({}, sup(), { cardsOff: !on }) }, on ? 'Weekly prayer card on Home: on' : 'Weekly prayer card on Home: off');
    H.render(); H.toast(T(on ? 'Everyone’s Home shows a church to pray for each week.' : 'The weekly prayer card is off. You can turn it on again here.'));
  }

  /* ---------- dialogs ---------- */
  function promiseDialog() {
    H.modal(H.dialogHead(T('Your church’s promise'), T('The prayer circle')) + '<div class="dlg-body sp-promise-dlg">' + '<div class="sp-promise-art" aria-hidden="true">' + circleArt() + '</div>' +
      '<p class="sp-vow">' + T('Each month, we will pray for a church Church & Trellis shows us – in a service, a prayer meeting or a Care Group – as part of the worldwide family of God.') + '</p>' +
      '<p class="hint">' + T('“Pray for each other.” – James 5:16') + '</p>' +
      '<label class="check"><input type="checkbox" id="sp-vow-ok"><span>' + T('We promise, on behalf of our church.') + '</span></label>' +
      '<div class="btns"><button class="btn primary" data-act="support:vow">' + T('Make our promise') + '</button><button class="btn" data-act="hub:close">' + T('Not now') + '</button></div></div>', T('Your church’s promise'));
  }
  /** The Pay button on the plan builder: what was chosen on the page. */
  function payChosen() {
    var s = choice(), q = quote();
    S.setSettings({ support: Object.assign({}, sup(), { cup: { kind: s.kind, price: C.parse(s.price), currency: s.currency }, choice: { plan: s.plan, cups: s.cups, other: s.other, forWho: s.forWho, otherId: s.otherId, at: H.today() } }) });
    payDialog({ kind: s.plan, total: q.total, currency: q.currency, gift: q.gift, forOther: s.forWho === 'other' ? (s.otherId || 'any') : '' });
  }
  /** The next payment, from the "Your subscription" card or Home: the plan's coffees plus any gift coffees tapped. */
  function payNext() {
    var sub = sup(), c = myCup(), n = C.nextAmount(sub, country().code), g = C.giftOf(extra, c.price, c.currency);
    payDialog({ kind: sub.plan, total: n.total + g, currency: n.currency, gift: g });
  }
  var prayInstead = false;   // the promise about to be made replaces paying
  var extra = 0;   // gift coffees tapped on the "Your subscription" card or Home
  var paying = null;   // the payment the open window is about
  /** The payment on its way to PayFast (kept on this device until PayFast sends the church back). */
  function pending() { try { var p = JSON.parse(S.pref('payPending') || 'null'); return p && p.total > 0 ? p : null; } catch (e) { return null; } }
  function setPending(p) { S.pref('payPending', p ? JSON.stringify(p) : ''); }
  function back(route) { return location.href.split('#')[0] + '#/' + route; }
  function whatFor(o) {
    return o.forOther ? T('For another church') : o.kind === 'year' ? T('Ten coffees a year') : o.kind === 'month' ? T('One coffee a month') : T('A gift');
  }
  /**
   * "Thank you!" – what the church is about to give, and on to PayFast (card, Instant EFT or SnapScan) through the payment
   * doorway. o: { kind: 'month'|'year'|'gift', total, currency, gift, forOther }
   */
  function payDialog(o) {
    paying = o;
    var link = C.payLink({ ref: C.reference(selfId()), total: o.total, currency: o.currency, kind: o.kind, forChurch: o.forOther, ok: back('support/thanks'), no: back('support/notpaid') });
    var per = o.kind === 'year' ? T('a year') : o.kind === 'month' ? T('a month') : '';
    H.modal(H.dialogHead(T('Thank you!'), whatFor(o)) + '<div class="dlg-body sp-thanks">' + '<div class="sp-thanks-art">' + cupArt(C.kind(myCup().kind).art, 84) + '</div>' +
      '<p class="sp-pay-big">' + esc(C.money(o.total, o.currency)) + (per ? '<small>' + esc(per) + '</small>' : '') + '</p>' +
      (o.gift && o.kind !== 'gift' ? '<p class="hint">' + esc(T('including a gift of {amount}', { amount: C.money(o.gift, o.currency) })) + '</p>' : '') +
      (link
        ? '<p class="sp-ways" aria-label="' + esc(T('Ways to pay')) + '"><span>' + T('Card') + '</span><span>' + T('Instant EFT') + '</span><span>' + T('SnapScan') + '</span></p>' +
          (o.currency !== 'ZAR' ? '<p class="note info">' + esc(T('PayFast takes payment in rand. You’ll see the amount in rand on the next page, and your bank changes it from {currency}.', { currency: o.currency })) + '</p>' : '') +
          '<div class="btns"><button class="btn primary" data-act="support:gopay" data-href="' + esc(link) + '">' + T('Continue to PayFast') + '</button><button class="btn" data-act="hub:close">' + T('Not now') + '</button></div>'
        : '<p class="sp-vow">' + T('Paying online opens very soon.') + '</p><p>' + T('Thank you for wanting to give. Please come back to this page in a few days – nothing is locked meanwhile.') + '</p>' +
          '<div class="btns"><button class="btn primary" data-act="hub:close">' + T('Close') + '</button></div>') +
      '<p class="hint">' + T('Church & Trellis never sees your card or your bank details.') + '</p></div>', T('Thank you!'));
  }
  /** A payment that was started but never came back from PayFast (a closed tab, a lost signal): did it go through? */
  function pendingPanel() {
    var p = pending(); if (!p || !admin()) return '';
    return '<section class="panel sp-pending">' + H.icon('M12 7v5l3 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z', 20) + '<div class="grow"><b>' +
      esc(T('You started a payment of {amount} on {date}. Did it go through?', { amount: C.money(p.total, p.currency), date: H.fmt(p.at, true) })) + '</b></div>' +
      '<div class="btns"><button class="btn small save" data-act="support:pendok">' + T('Yes, it went through') + '</button><button class="btn small" data-act="support:pendno">' + T('No') + '</button></div></section>';
  }
  /** Record a payment that went through (PayFast sent the church back, or the Administrator says so). → the new due date, if it moved. */
  function recordPaid(o) {
    var cur = sup(), before = cur.paidUntil;
    var base = Object.assign({}, cur, o.kind === 'month' || o.kind === 'year' ? { cup: cur.cup && cur.cup.currency === o.currency ? cur.cup : { kind: choice().kind, price: C.parse(choice().price), currency: o.currency } } : {});
    var next = C.recordPayment(base, H.today(), { kind: o.kind === 'pray' ? 'gift' : o.kind, amount: o.total, currency: o.currency, gift: o.gift, forOther: o.forOther });
    if (next.plan === 'month' || next.plan === 'year') next.pledge = next.pledge || null;
    S.setSettings({ support: next }, 'Paid Church & Trellis through PayFast (' + C.money(o.total, o.currency) + ', ' + (o.forOther ? 'for another church' : o.kind) + ')');
    extra = 0;
    return next.paidUntil !== before && next.paidUntil ? next.paidUntil : '';
  }
  var thanked = null;   // what the thank-you page shows: { amount, until }
  function renderThanks() {
    var t = thanked || {};
    return head('') + '<section class="sp-hero sp-thanks-page"><div class="sp-hero-art">' + heroArt() + '</div><div class="sp-hero-text">' +
      '<p class="sp-kicker">' + T('Thank you!') + '</p>' +
      '<h2>' + T('Your coffee keeps Church & Trellis going – for your church, and for churches that can’t pay.') + '</h2>' +
      (t.amount ? '<p>' + esc(T('{amount}, through PayFast.', { amount: t.amount })) + (t.until ? ' ' + esc(T('Paid until {date}. Thank you!', { date: H.fmt(t.until, true) })) : '') + '</p>' : '') +
      '<p class="hint">' + T('PayFast emails you a receipt.') + '</p>' +
      '<div class="btns"><a class="btn primary" href="#/home">' + T('Home') + '</a><a class="btn" href="#/support">' + T('Subscription') + '</a></div></div></section>';
  }
  /** One-tap gift coffees: [+1] [+2] [+5] … on the subscription card and Home. */
  /* ---------- answers to prayer, in June and December (Store.cardReview says what is asked; cardReviewSave keeps the answers) ---------- */
  var ANSWERS = [
    ['yes', 'Answered', 'M20 6 9 17l-5-5'],
    ['part', 'Partly answered', 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 3v18M16 5v14'],
    ['still', 'Still praying', PRAY]
  ];
  var ans = null;   // this visit to the page: { who, asking, failed, saving, got: false until asked, review, picks, thanked }
  function thankable(state) { return state === 'yes' || state === 'part'; }
  function ansVisit() {
    // A new visit (the page wasn't on the screen, or somebody else has signed in): asked for again
    if (!ans || ans.who !== H.user().id || !document.getElementById('sp-ans')) ans = { who: H.user().id, asking: false, failed: false, saving: false, got: false, review: null, picks: {}, thanked: null,
      // sharing: who is signed in to the office here (null: not asked yet), another account than the church's, where the sent ones stand
      email: null, other: false, status: null, looked: false, sending: false };
    return ans;
  }
  function renderAnswers() {
    ansVisit();
    return head('card') + '<div id="sp-ans" class="sp-ans" aria-live="polite">' + answersBody() + '</div>';
  }
  function paintAnswers() { var box = document.getElementById('sp-ans'); if (box) box.innerHTML = answersBody(); }
  /** Ask the Store (once a visit). What was already typed or tapped stays. */
  function askAnswers() {
    var v = ans;
    if (!v || v.got || v.asking) return;
    v.asking = true; v.failed = false; paintAnswers();
    S.cardReview().then(function (r) {
      v.asking = false; v.got = true; v.review = r;
      ((r && r.items) || []).forEach(function (x) { if (!v.picks[x.day + '|' + x.i]) v.picks[x.day + '|' + x.i] = pickOf(x); });
      if (v === ans) { paintAnswers(); askShare(v); }
    }, function (e) { console.warn('Answers to prayer', e && (e.code || e.message)); v.asking = false; v.failed = true; if (v === ans) paintAnswers(); });
  }
  function warnText(text) {
    var found = C.screen(text, []);
    return found.length ? T('Take care: this has {what}', { what: found.map(function (k) { return T(WARN[k]); }).join(', ') }) : '';
  }
  function pickOf(x) { return { state: x.answer ? x.answer.state : '', thanks: x.answer ? x.answer.thanks : '', share: !!(x.share && x.share.ticked) }; }
  /* ---------- sharing an answer: the tick, Send, and where it stands. v.review.share is there only while sharing is switched on ---------- */
  function sharing() { return !!(ans && ans.review && ans.review.share); }
  function askShare(v) {
    if (!v.review || !v.review.share) return;
    var paint = function () { if (v === ans) paintShare(); };
    if (!st().demo && S.officeCanSignIn()) S.officeEmail().then(function (email) { v.email = email; paint(); }, function () { v.email = ''; paint(); });
    S.thanksStatus().then(function (x) { v.status = x; if (x.state === 'other-account') v.other = true; if (x.email) v.email = x.email; paint(); });
    if (v.looked) return;   // the look tells a page once: never asked again from the redraw
    v.looked = true;
    S.thanksLook().then(function (fixed) { if (fixed && v === ans) return refresh(v); });
  }
  /** Ask the Store again and draw the page afresh, keeping what is typed. */
  function refresh(v) {
    return S.cardReview().then(function (r) {
      if (!r || v !== ans) return;
      v.review = r;
      r.items.forEach(function (x) { if (!v.picks[x.day + '|' + x.i]) v.picks[x.day + '|' + x.i] = pickOf(x); });
      var a = document.activeElement, k = a && a.matches && a.matches('#sp-ans textarea[data-k]') ? a.dataset.k : '', at = k ? a.selectionStart : 0;
      paintAnswers();
      if (k) { var t = document.querySelector('#sp-ans textarea[data-k="' + k + '"]'); if (t) { t.focus(); t.setSelectionRange(at, at); } }
    }, function (e) { console.warn('Answers to prayer', e && (e.code || e.message)); });
  }
  var SHARE_WHY = {
    'no-card': 'Send your prayer card to the prayer circle first.',
    'out': 'Your card is out of the circle, so answers can’t be shared.',
    'not-sent': 'This request was never sent to other churches.',
    'named': 'This request went out with your church’s name, so its answer can’t be shared while your church is hidden.',
    'request': 'This request has a phone number, an email address, a link or an @name in it, so it can’t be shared.'
  };
  function foundWords(found) { return found.map(function (k) { return T(WARN[k]); }).join(', '); }
  /** Which ticks count as the screen stands: what was ticked before first, never more than three. → { 'day|i': { on, bad: [codes], full } } */
  function ticks() {
    var out = {}, sh = ans.review.share, n = 0;
    var list = ans.review.items.slice().sort(function (a, b) { return (b.share.ticked ? 1 : 0) - (a.share.ticked ? 1 : 0); });
    list.forEach(function (x) {
      var k = x.day + '|' + x.i, p = ans.picks[k], bad = C.screen(p.thanks, sh.names);
      var on = p.share && thankable(p.state) && !bad.length && (x.share.may || x.share.ticked) && n < sh.max;
      if (on) n++;
      out[k] = { on: !!on, bad: bad };
    });
    Object.keys(out).forEach(function (k) { out[k].full = !out[k].on && n >= sh.max; });
    return out;
  }
  function shareBlock(x, id, t) {
    var k = x.day + '|' + x.i, p = ans.picks[k], sh = ans.review.share, on = t[k].on, offer = x.share.may || x.share.ticked;
    var why = t[k].bad.length ? T('An answer with {what} in it can’t be shared.', { what: foundWords(t[k].bad) })
      : !x.share.may ? T(SHARE_WHY[x.share.why] || '') : t[k].full ? T('You can share three answers each time.') : '';
    var html = offer ? '<label class="check"><input type="checkbox" id="' + id + 's" data-share="' + esc(k) + '"' + (on ? ' checked' : '') +
      (!on && (t[k].bad.length || t[k].full) ? ' disabled' : '') + '><span>' + T('Share this answer with the churches that prayed for us') + '</span></label>' : '';
    if (why) html += '<p class="hint sp-why">' + esc(why) + '</p>';
    if (on) {
      var c = S.cardPublic();
      html += '<div class="sp-shared-as"><p class="hint">' + T('This is exactly what those churches will see') + '</p>' +
        answerShown({ discreet: c.discreet, title: c.title, place: c.place, region: c.region, point: x.point, state: p.state, thanks: p.thanks.trim() }) +
        '<p class="hint">' + T('Andy at Church & Trellis reads it before it goes out. Don’t name anyone, and don’t share one person’s health or troubles in a way that shows who they are. “A member is well again” is fine; “our pastor’s wife” is not.') + '</p>' +
        (sh.hidden ? '<p class="hint">' + T('Your church stays hidden: no name, no town. Take care that the words themselves don’t say who or where you are.') + '</p>' : '') + '</div>';
    }
    return html;
  }
  /** The person to ask, when somebody else first sent the church's card ('' when it was this person, or nobody knows). */
  function askName() {
    var id = ans.review.share.ownerId, who = id && id !== H.user().id && S.get('people', id);
    return who ? H.name(who) : '';
  }
  function sharedOn(n, went) {
    var date = H.fmt(went, true);
    return n === 1 ? T('Shared with 1 church on {date}', { date: date }) : T('Shared with {n} churches on {date}', { n: n, date: date });
  }
  /** Where a shared answer stands, under its request. */
  function standLine(x) {
    var s = x.share, k = x.day + '|' + x.i, said = '';
    if (s.stand === 'changed') said = T('You have changed this answer since you sent it.');
    else if (s.stand === 'back') said = askName() ? T('Ask {name} to open Answers to prayer: it is taken back when they do.', { name: askName() }) : '';
    else if (s.stand === 'shared') said = sharedOn(s.n, s.went);
    else if (s.stand === 'nobody') said = T('No church had been given this request, so there was nobody to tell');
    else if (s.stand === 'sent') {
      var it = ((ans.status && ans.status.items) || []).filter(function (y) { return y.day === x.day && y.i === x.i; })[0] || { state: '' };
      if (it.state === 'sent-back') return '<p class="note warn">' + esc(T('Sent back: {why}', { why: it.why })) + '</p><div class="btns"><button class="btn small" data-act="support:thanksedit" data-k="' + esc(k) + '">' + T('Change this answer') + '</button></div>';
      said = it.state === 'waiting' ? T('Waiting to be checked') : it.state === 'checked' ? T('Checked – goes out on Monday') : it.state === 'shared' ? sharedOn(it.n, it.went)
        : it.state === 'nobody' ? T('No church had been given this request, so there was nobody to tell') : it.state === 'gone' ? T('Not in the prayer circle any more') : T('Shared');
    }
    return said ? '<p class="note info">' + esc(said) + '</p>' : '';
  }
  /** Send to the prayer circle: the answers ticked and not sent yet, and the sign-in they need. */
  function sendPanel() {
    var sh = ans.review.share, n = sh.toSend, demo = st().demo, can = !demo && S.officeCanSignIn(), name = askName(), email = ans.email;
    var signIn = function (main) { return '<div class="btns"><button class="btn' + (main ? ' primary' : '') + '" data-act="support:thanksin">' + T('Sign in to send') + '</button></div>'; };
    var ask = name ? '<p class="note info">' + esc(T('Ask {name} to open Answers to prayer and tap Send', { name: name })) + '</p>' : '';
    var send = function () { return '<div class="btns"><button class="btn primary" data-act="support:thankssend"' + (ans.sending ? ' disabled' : '') + '>' + T('Send to the prayer circle') + '</button></div>'; };
    var reach = ans.status && ans.status.state === 'unreachable' ? '<p class="note warn">' + T('Couldn’t reach the office – please try again later') + '</p>' : '';
    var body = '';
    if (n) {
      if (demo) body = send();
      else if (!can) body = ask + '<p class="note info">' + T('Send it from a browser – the Android app can’t send it yet.') + '</p>';
      else if (ans.other) body = (ask || '<p class="note info">' + T('This church was registered with Church & Trellis’s office by another Google account. Write to Church & Trellis to change it.') + '</p>') + signedIn(email) + signIn();
      else if (email === null) body = '<p class="hint">' + T('Loading…') + '</p>';
      else if (!email) body = ask + signIn(!name);
      else body = signedIn(email) + send();
    } else if (can && email === '' && !name && (sh.toTakeBack || (ans.status && ans.status.state === 'sign-in'))) body = signIn();
    if (!n && !body && !reach) return '';
    return '<section class="panel sp-send">' + (n ? '<h2>' + esc(n === 1 ? T('1 answer is ready to share') : T('{n} answers are ready to share', { n: n })) + '</h2>' : '') + reach + body + '</section>';
  }
  /** Draw the ticks, where each answer stands and the Send panel again – never the boxes being typed in. */
  function paintShare() {
    if (!sharing()) return;
    var box = document.getElementById('sp-ans'), a = document.activeElement, id = a && box && box.contains(a) ? a.id : '';
    var t = ticks();
    ans.review.items.forEach(function (x, n) {
      var share = document.getElementById('sp-ans' + n + 'sh'), stand = document.getElementById('sp-ans' + n + 'st');
      if (share) share.innerHTML = shareBlock(x, 'sp-ans' + n, t);
      if (stand) stand.innerHTML = standLine(x);
    });
    var panel = document.getElementById('sp-send'); if (panel) panel.innerHTML = sendPanel();
    if (id && document.getElementById(id)) document.getElementById(id).focus();
  }
  /** Is there anything on the screen that Done has not saved yet? */
  function unsavedAnswers() { return !!(ans.review && changedAnswers().length); }
  function changedAnswers() {
    var list = [], t = sharing() ? ticks() : null;
    ans.review.items.forEach(function (x) {
      var k = x.day + '|' + x.i, p = ans.picks[k], was = x.answer || { state: '', thanks: '' }, thanks = thankable(p.state) ? p.thanks.trim() : '';
      var tick = t && t[k].on !== x.share.ticked;
      if (p.state === was.state && thanks === was.thanks && !tick) return;
      var a = { day: x.day, i: x.i, state: p.state, thanks: thanks }; if (t) a.share = t[k].on;
      list.push(a);
    });
    return list;
  }
  /** After Done: what is no longer ticked is deleted from the office at once, where the church's account is signed in. */
  function takeBack(v) {
    var list = v.review.items.filter(function (x) { return x.share.stand === 'back'; });
    if (!list.length || st().demo || !S.officeCanSignIn()) return;
    S.officeEmail().then(function (email) {
      if (!email) return;
      return list.reduce(function (p, x) { return p.then(function () { return S.thanksBack(x.day, x.i); }); }, Promise.resolve()).then(function () { return refresh(v); });
    }).catch(function (e) {
      if (e && e.code === 'office/taken') v.other = true; else H.toast(T('That didn’t go through. Please try again.'), true);
      return refresh(v);
    });
  }
  function sendThanks() {
    var v = ans; if (!v || !sharing() || v.sending) return;
    if (v.thanked === null && unsavedAnswers()) { H.toast(T('Save your changes first.'), true); return; }
    if (st().demo) { H.toast(T('This is the demo: nothing is sent.')); return; }
    v.sending = true; paintShare();
    S.thanksSend().then(function (r) {
      v.sending = false; v.status = null;
      if (r.held.length) H.toast(T(SHARE_WHY[r.held[0].why] || 'That didn’t go through. Please try again.'), true);
      else if (r.sent) H.toast(T('Sent – thank you. Andy will look at it soon.'));
      return refresh(v).then(function () { askShare(v); });
    }, function (e) {
      v.sending = false;
      var code = e && e.code;
      if (code === 'office/taken') v.other = true;
      else if (code === 'office/sign-in') v.email = '';
      else H.toast(T(code === 'office/not-sent' ? SHARE_WHY['no-card'] : 'That didn’t go through. Please try again.'), true);
      paintShare();
    });
  }
  /** Take it back, on a past prayer card. */
  function pastTakeBack(el) {
    if (!admin() || !past || !H.confirmBtn(el, T('Click again to take it back'))) return;
    var v = past, day = el.dataset.day, i = +el.dataset.i;
    var go = function () { return S.thanksBack(day, i).then(function () { v.list = null; if (v === past) askPast(); }); };
    var signIn = !v.email && S.officeCanSignIn() ? S.officeSignIn().then(function (email) { v.email = email; return go(); }) : go();
    signIn.catch(function (e) {
      var code = e && e.code, id = office && office.s && office.s.ownerId, who = id && id !== H.user().id && S.get('people', id);
      if (who && (code === 'office/taken' || code === 'office/sign-in')) H.toast(T('Ask {name} to open Answers to prayer: it is taken back when they do.', { name: H.name(who) }), true);
      else H.toast(T(SEND_FAILS[code] || 'That didn’t go through. Please try again.'), true);
      if (v === past) paintPast();
    });
  }
  function answerCard(x, n, t) {
    var k = x.day + '|' + x.i, p = ans.picks[k], id = 'sp-ans' + n, warn = warnText(p.thanks);
    return '<li class="sp-q"><p class="sp-q-day">' + esc(H.fmt(x.day, true)) + '</p><p class="sp-q-point" id="' + id + 'p">' + esc(x.point) + '</p>' +
      '<div class="sp-choices" role="group" aria-labelledby="' + id + 'p">' + ANSWERS.map(function (a) {
        return '<button type="button" class="sp-choice sp-is-' + a[0] + '" aria-pressed="' + (p.state === a[0]) + '" data-act="support:answer" data-k="' + esc(k) + '" data-v="' + a[0] + '">' + H.icon(a[2], 22) + '<span>' + T(a[1]) + '</span></button>';
      }).join('') + '</div>' +
      '<div class="sp-thank"' + (thankable(p.state) ? '' : ' hidden') + '><label class="field"><span>' + T('Give thanks in a line, if you like') + '</span>' +
        '<textarea rows="2" maxlength="' + C.THANKS_MAX + '" data-k="' + esc(k) + '" aria-describedby="' + id + 'w sp-ans-hint"' + (warn ? ' class="sp-flag"' : '') + '>' + esc(p.thanks) + '</textarea>' +
        '<small class="sp-count"><span class="sp-warn" id="' + id + 'w">' + esc(warn) + '</span><span class="sp-len">' + p.thanks.length + ' / ' + C.THANKS_MAX + '</span></small></label>' +
        (t ? '<div class="sp-share" id="' + id + 'sh">' + shareBlock(x, id, t) + '</div>' : '') + '</div>' +
      (t ? '<div class="sp-stand" id="' + id + 'st">' + standLine(x) + '</div>' : '') + '</li>';
  }
  function answersBody() {
    var v = ans;
    if (v.failed) return '<section class="panel"><p class="note warn">' + T('Couldn’t fetch your prayer points just now.') + '</p><div class="btns"><button class="btn" data-act="support:ansretry">' + T('Try again') + '</button></div></section>';
    if (!v.got) return '<p class="hint">' + T('Loading…') + '</p>';
    var share = sharing(), ready = share && v.review.share.toSend > 0;
    var panel = share ? '<div id="sp-send">' + sendPanel() + '</div>' : '';
    if (v.thanked !== null) return '<section class="sp-amen-panel"><span class="sp-amen-art">' + H.icon(PRAY, 44) + '</span>' +
      '<h2 tabindex="-1" id="sp-amen">' + T(v.thanked ? 'Thanks be to God!' : 'Thank you for praying') + '</h2>' +
      '<p>' + T(v.thanked ? 'Thank you for looking back and giving thanks. May these answers encourage your church to keep praying.' : 'God hears every prayer, also those we are still waiting on. Thank you for looking back – keep on praying.') + '</p>' +
      '<div class="btns"><a class="btn' + (ready ? '' : ' primary') + '" href="#/home">' + T('Home') + '</a><button class="btn" data-act="support:ansagain">' + T('Change an answer') + '</button></div></section>' + panel +
      (share ? '<ul class="sp-sent">' + v.review.items.filter(function (x) { return x.share.stand !== 'no' && x.share.stand !== 'ready'; }).map(function (x) { return '<li><p>' + esc(x.point) + '</p>' + standLine(x) + '</li>'; }).join('') + '</ul>' : '');
    if (!v.review) return '<section class="panel"><h2>' + T('Answers to prayer') + '</h2><p class="empty">' + T('There is nothing to look back on just now. We’ll ask again in June and December.') + '</p><div class="btns"><a class="btn" href="#/support/card">' + T('Prayer card for your church') + '</a></div></section>';
    return '<h2 class="sp-ans-h">' + T('Answers to prayer') + '</h2><p class="sp-ans-lead">' + T('Take a quiet moment to look back: which of these prayers has God answered?') + '</p>' +
      panel + '<ol class="sp-qs">' + (function (t) { return v.review.items.map(function (x, n) { return answerCard(x, n, t); }).join(''); })(share ? ticks() : null) + '</ol>' +
      '<p class="hint" id="sp-ans-hint">' + T('You may leave any of them blank.') + ' ' + T('Pray for things, not people by name. Don’t include phone numbers, email addresses or anything that could put someone at risk.') + '</p>' +
      '<div class="btns"><button class="btn' + (ready ? '' : ' primary') + '" data-act="support:ansdone"' + (v.saving ? ' disabled' : '') + '>' + T('Done') + '</button></div>';
  }
  function typeThanks(e) {
    var t = e.target; if (!ans || !t.matches('textarea[data-k]')) return;
    ans.picks[t.dataset.k].thanks = t.value;
    var box = t.parentNode, warn = warnText(t.value);
    box.querySelector('.sp-warn').textContent = warn;
    box.querySelector('.sp-len').textContent = t.value.length + ' / ' + C.THANKS_MAX;
    t.classList.toggle('sp-flag', !!warn);
    paintShare();
  }
  /** Done: only what was filled in or changed is sent; a point left out keeps the answer it has, or is kept as blank. */
  function saveAnswers() {
    var v = ans; if (!v || !v.review || v.saving) return;
    var list = changedAnswers();
    v.saving = true; paintAnswers();
    S.cardReviewSave(list).then(function (r) {
      v.saving = false; v.review = r; v.picks = {};
      ((r && r.items) || []).forEach(function (x) { v.picks[x.day + '|' + x.i] = pickOf(x); });
      v.status = null;
      v.thanked = !!(r && r.items.some(function (x) { return x.answer && thankable(x.answer.state); }));
      if (v !== ans) return;
      paintAnswers();
      var h = document.getElementById('sp-amen'); if (h) { window.scrollTo(0, 0); h.focus(); }
      if (sharing()) { askShare(v); takeBack(v); }
    }, function (e) {
      v.saving = false; if (v !== ans) return;
      if (e && e.code === 'review/changed') { v.got = false; H.toast(T('The prayer points have changed. Please check your answers and tap Done again.'), true); askAnswers(); return; }
      var code = e && e.code;
      if (code === 'review/share' || code === 'review/share-words' || code === 'review/share-full') {   // something changed since the page was drawn
        H.toast(code === 'review/share' ? T(SHARE_WHY[e.why] || '') : code === 'review/share-full' ? T('You can share three answers each time.') : T('An answer with {what} in it can’t be shared.', { what: foundWords(e.found || []) }), true);
        refresh(v); return;
      }
      paintAnswers();
      if (code !== 'review/offline') H.toast(T('Couldn’t save just now. Please try again.'), true);   // offline: the app has said why
    });
  }
  /** Home, for the one who is asked: the way to the page, and the monthly look at the card in the same card when that is due too. */
  function reviewHome() {
    var nudge = cardNudge(true);
    if (!S.cardReviewAsked()) return nudge;
    return '<section class="panel sp-nudge sp-home sp-review"><div class="sp-home-h">' + H.icon(PRAY, 18) + '<h2>' + T('Answers to prayer') + '</h2></div>' +
      '<p>' + T('Look back at your church’s prayer points from the last six months. Were any of them answered?') + '</p>' +
      '<div class="btns"><a class="btn primary" href="#/support/answers">' + T('Look back') + '</a></div>' +
      (nudge ? nudge.replace(/^<section class="[^"]*">/, '<div class="sp-also">').replace(/<\/section>$/, '</div>').replace('btn primary', 'btn') : '') + '</section>';
  }
  function giftChips() {
    var c = myCup();
    return '<div class="sp-quick" role="group" aria-label="' + esc(T('Add a gift')) + '"><span>' + T('Add a gift:') + '</span>' + [1, 2, 5].map(function (n) {
      var on = extra === n;
      return '<button type="button" class="sp-qg' + (on ? ' on' : '') + '" aria-pressed="' + on + '" data-act="support:extra" data-n="' + n + '">' + '<span class="sp-gc-cup" aria-hidden="true"></span>+' + n + ' <small>' + esc(C.money(C.giftOf(n, c.price, c.currency), c.currency)) + '</small></button>';
    }).join('') + '</div>';
  }
  /** "Your subscription": the next payment, gift coffees, Pay, and a payment holiday. Shown once the church pays. */
  function statusLine(stt, sub) {
    var when = stt.due ? H.fmt(stt.due, true) : '';
    if (stt.state === 'holiday') return T('On a payment holiday – the next coffee is due on {date}.', { date: when });
    if (stt.state === 'soon') return stt.daysLeft === 1 ? T('Your next coffee is due tomorrow.') : T('Your next coffee is due in {n} days, on {date}.', { n: stt.daysLeft, date: when });
    if (stt.state === 'due') return stt.daysLeft === 0 ? T('Your coffee is due today.') : T('Your coffee was due on {date}.', { date: when });
    if (stt.state === 'late') return T('Your coffee was due on {date}. Church & Trellis keeps working – pay when you can, or take a payment holiday.', { date: when });
    return T('Paid until {date}. Thank you!', { date: when });
  }
  function statusPanel(compact) {
    var sub = sup(), stt = C.status(sub, H.today()); if (stt.state === 'none' || stt.state === 'pray') return '';
    var c = myCup(), n = C.nextAmount(sub, country().code), g = C.giftOf(extra, c.price, c.currency), hol = C.holidayAllowed(sub, H.today());
    var urgent = stt.state === 'soon' || stt.state === 'due' || stt.state === 'late';
    return '<section class="sp-status sp-st-' + stt.state + (compact ? ' compact' : '') + '"><div class="sp-status-top">' + cupArt(C.kind(c.kind).art, compact ? 52 : 64) +
      '<div class="grow"><p class="sp-kicker">' + esc(sub.plan === 'year' ? T('Ten coffees a year') : T('One coffee a month')) + '</p><h2>' + esc(statusLine(stt, sub)) + '</h2>' +
      '<p class="sp-status-amt">' + esc(T('Next payment: {amount}', { amount: C.money(n.total, n.currency) })) + (g ? ' + ' + esc(T('a gift of {amount}', { amount: C.money(g, n.currency) })) : '') + '</p></div></div>' +
      (admin() ? giftChips() + '<div class="btns">' + '<button class="btn primary" data-act="support:paynext">' + esc(T('Pay {amount}', { amount: C.money(n.total + g, n.currency) })) + '</button>' +
        (hol.ok && urgent ? '<button class="btn" data-act="support:holiday">' + T('Take a payment holiday') + '</button>' : '') +
        (compact ? '<a class="btn" href="#/support">' + T('Subscription') + '</a>' : H.menu(T('More'), [(hol.ok && urgent ? '' : '<button data-act="support:holiday">' + T('Take a payment holiday') + '</button>'),
          '<button data-act="support:gift">' + T('Give a one-off gift') + '</button>', '<button data-act="support:prayinstead">' + T('Pray instead') + '</button>'].filter(Boolean))) + '</div>' : '') +
      (!compact && sub.plan === 'month' ? '<p class="hint sp-hol-left">' + T('A hard month? Skip a coffee with a payment holiday – free, no questions asked, as often as you need.') + '</p>' : '') + '</section>';
  }
  /**
   * A payment holiday: monthly churches skip a coffee, free, no questions asked, as often as they need. A yearly church is
   * offered to switch to monthly (what it has paid stays paid); a church paid well ahead is told when it can take one.
   */
  function holidayDialog() {
    var sub = sup(), today = H.today(), ok = C.holidayAllowed(sub, today), stt = C.status(sub, today);
    var trial = ok.ok ? C.takeHoliday(sub, today) : null, until = H.fmt(sub.paidUntil, true), body;
    if (ok.ok) body = '<p class="sp-vow">' + T('Skip this month’s coffee, free – no questions asked.') + '</p>' +
      '<p>' + esc(T('Your next coffee moves to {date}. Church & Trellis keeps working exactly as before.', { date: H.fmt(trial.paidUntil, true) })) + '</p>' +
      '<p class="hint">' + T('Take a payment holiday whenever you need one, as often as you need.') + '</p>' +
      '<div class="btns"><button class="btn primary" data-act="support:takehol">' + T('Take a payment holiday') + '</button><button class="btn" data-act="hub:close">' + T('Not now') + '</button></div>';
    else if (ok.why === 'year') body = '<p class="sp-vow">' + T('Payment holidays are for churches that give one coffee a month.') + '</p>' +
      '<p>' + esc(T('Switch to one coffee a month, and you can skip a month, free, whenever you need. Your year stays paid until {date}; after that it’s one coffee a month.', { date: until })) + '</p>' +
      '<div class="btns"><button class="btn primary" data-act="support:monthly">' + T('Switch to one coffee a month') + '</button><button class="btn" data-act="hub:close">' + T('Not now') + '</button></div>';
    else body = '<p class="sp-vow">' + esc(T('Your church is paid until {date}.', { date: until })) + '</p>' +
      '<p>' + T('When your next coffee is due, you can skip it here with a payment holiday – free, no questions asked.') + '</p>' +
      '<div class="btns"><button class="btn primary" data-act="hub:close">' + T('Close') + '</button></div>';
    H.modal(H.dialogHead(T('A payment holiday'), sub.plan === 'year' ? T('Ten coffees a year') : T('One coffee a month')) + '<div class="dlg-body sp-hol">' +
      '<div class="sp-hol-art" aria-hidden="true">' + cupArt(C.kind(myCup().kind).art, 72) + '<span class="sp-zz">z<span>z</span><span>z</span></span></div>' + body +
      (stt.state === 'late' ? '<p class="hint">' + T('Nothing is ever locked or deleted for being late.') + '</p>' : '') + '</div>', T('A payment holiday'));
  }
  function giftDialog() {
    var c = myCup().price ? myCup() : { price: C.parse(choice().price), currency: cur() }, cu = c.currency;
    H.modal(H.dialogHead(T('Give a one-off gift'), T('Thank you for your generosity')) + '<div class="dlg-body sp-thanks">' +
      '<p>' + T('Every gift helps Church & Trellis grow and pays for churches that can’t. How many coffees would you like to give?') + '</p>' +
      '<div class="sp-giftgrid">' + [1, 2, 5, 10, 20].map(function (n) {
        return '<button class="sp-gg" data-act="support:giftn" data-n="' + n + '">' + '<span class="sp-gc-cup" aria-hidden="true"></span><b>' + esc(TN1(n)) + '</b><small>' + esc(C.money(C.giftOf(n, c.price, cu), cu)) + '</small></button>';
      }).join('') + '</div>' +
      '<label class="field sp-other"><span>' + T('Or any amount') + '</span><span class="sp-money"><span>' + esc(C.currency(cu).sym.trim()) + '</span><input id="sp-giftamt" inputmode="decimal" autocomplete="off"></span></label>' +
      '<div class="btns"><button class="btn primary" data-act="support:giftamt">' + T('Give this amount') + '</button><button class="btn" data-act="hub:close">' + T('Not now') + '</button></div></div>', T('Give a one-off gift'));
  }
  function TN1(n) { return n === 1 ? T('1 coffee') : T('{n} coffees', { n: n }); }

  H.register({
    id: 'support', name: 'Subscription', desc: 'A coffee a month keeps Church & Trellis going', tint: '#8A5428', roles: ['admin'], perm: 'support.manage',
    icon: 'M4 8h13v5a6 6 0 0 1-6 6H10a6 6 0 0 1-6-6zM17 9h1.5a2.5 2.5 0 0 1 0 5H17M7 2v3M11 2v3',
    stat: function () { return pledged() ? T('In the prayer circle') : T('One coffee a month'); },
    render: function (parts) {
      var p = parts && parts[0];
      return p === 'pray' ? renderPray() : p === 'card' ? renderCard() : p === 'thanks' ? renderThanks() : p === 'answers' ? renderAnswers() : p === 'register' && regShown() ? renderRegister() : renderChoose();
    },
    after: function (parts) {
      // Back from PayFast: record the payment that went through (once), or forget the one that didn't.
      if (parts && (parts[0] === 'thanks' || parts[0] === 'notpaid')) {
        var p = pending(); if (p) setPending(null);
        if (parts[0] === 'notpaid') { H.go('support'); H.toast(T('No payment was made. You can pay whenever you’re ready.')); return; }
        if (p && admin()) { thanked = { amount: C.money(p.total, p.currency), until: recordPaid(p) }; H.render(); }
        return;
      }
      var qa = document.getElementById('sp-ans');
      if (qa) {
        qa.addEventListener('input', typeThanks);
        qa.addEventListener('change', function (e) {
          var k = e.target.dataset && e.target.dataset.share; if (!k || !ans) return;
          ans.picks[k].share = e.target.checked; paintShare();
        });
        askAnswers();
      }
      var cp = document.getElementById('sp-cup');
      if (cp) cp.addEventListener('input', H.pause(function () {
        var v = String(cp.value || '').replace(/[^\d.,]/g, ''); choice().price = v;
        var pos = cp.selectionStart; H.render(); var n = document.getElementById('sp-cup'); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (e) {} }
      }, 450));
      var o = document.getElementById('sp-other');
      if (o) o.addEventListener('input', H.pause(function () {
        var v = String(o.value || '').replace(',', '.').replace(/[^\d.]/g, ''); choice().other = v; if (v !== '') choice().cups = 0;
        var pos = o.selectionStart; H.render(); var n = document.getElementById('sp-other'); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (e) {} }
      }, 450));
      var on = document.getElementById('sp-cardson');
      if (on) on.addEventListener('change', function () { setCards(on.checked); });
      if (parts && parts[0] === 'register' && regShown()) { regWire(); regLook(); }
      if (parts && parts[0] === 'card') {
        var pd = document.getElementById('sp-past');
        if (pd) {
          pd.addEventListener('toggle', function () {
            if (!past) return;
            var opened = pd.open && !past.open;
            past.open = pd.open;
            if (opened) { if (past.failed) past.failed = false; if (past.list) paintPast(); else askPast(); }
          });
          if (past && past.open) askPast();
        }
        ['sp-place', 'sp-pt0', 'sp-pt1'].forEach(function (id) { var e = document.getElementById(id); if (e) e.addEventListener('input', liveCheck); });
        ['sp-photook', 'sp-help'].forEach(function (id) { var e = document.getElementById(id); if (e) e.addEventListener('change', liveCheck); });
        var d = document.getElementById('sp-discreet');
        if (d) d.addEventListener('change', function () {
          if (!admin()) { d.checked = !d.checked; return; }
          var co = country();
          if (!d.checked && C.takeCare(co.code) && !window.confirm(T('Christians in your country can face danger. Show your church’s name, town and photo to other churches anyway?'))) { d.checked = true; return; }
          var c = readForm(); saveCard(Object.assign(c, { points: C.points(c.points), updated: H.today() }), d.checked ? 'Prayer card: kept hidden' : 'Prayer card: shown with the church’s name'); H.render();
        });
        document.querySelectorAll('.sp-photo-in').forEach(function (f) { f.addEventListener('change', function () {
          var file = f.files && f.files[0]; if (!file) return; f.value = '';
          H.cropPhoto(file).then(function (data) {
            if (!data) return;
            var c = readForm(); saveCard(Object.assign(c, { photo: data, photoOk: false, points: C.points(c.points), updated: H.today() }), 'Prayer card: photo added'); H.render(); H.toast(T('Photo saved'));
          }).catch(function () { H.toast(T('That file isn’t a picture Church & Trellis can read. Try a JPG or PNG photo.')); });
        }); });
        liveCheck();
        if (admin()) S.cardCatchUp();   // a card that was never recorded joins the church's history (once a session)
        paintOffice(); officeLook();
      }
    },
    /** Everyone's Home: the church we pray for this week (unless a paying church turned it off), and – for Administrators –
     * the subscription reminder and the monthly "look at your prayer card". */
    /** Paying, or something the church asks this Administrator, comes right after To do; the prayer card alone with the other cards. */
    homeOrder: function () {
      var state = C.status(sup(), H.today()).state;
      return (admin() && !S.preview() && (state === 'soon' || state === 'due' || state === 'late')) || reviewHome() ? 40 : 72;
    },
    homeCard: function () {
      var due = '', stt = C.status(sup(), H.today());
      if (admin() && !S.preview() && (stt.state === 'soon' || stt.state === 'due' || stt.state === 'late')) due = statusPanel(true);
      due += reviewHome();
      if (!inCircle()) return due;
      var p = partner(), answered = receivedHome(); if (!p) return due + answered;
      return due + '<section class="panel sp-home"><div class="sp-home-h">' + H.icon(PRAY, 18) + '<h2>' + T('This week we pray for') + '</h2></div>' + prayerCard(p) + '<div class="btns">' + prayedBtn() + '</div></section>' + answered;
    },
    actions: {
      kind: function (el) {
        var s = choice(), ex = C.example(country().code, el.dataset.k); s.kind = el.dataset.k;
        if (ex) s.price = String(ex);   // a price we know for this cup here; otherwise they keep (or type) their own
        H.render(); if (!ex) { var i = document.getElementById('sp-cup'); if (i) i.focus(); }
      },
      needprice: function () { var i = document.getElementById('sp-cup'); if (i) { i.focus(); i.scrollIntoView({ block: 'center' }); } H.toast(T('Type what one cup costs where you live.'), true); },
      plan: function (el) { choice().plan = el.dataset.p; H.render(); },
      cups: function (el) { choice().cups = +el.dataset.n; choice().other = ''; H.render(); },
      who: function (el) { choice().forWho = el.dataset.w; H.render(); },
      other: function (el) { choice().otherId = el.dataset.id || ''; H.render(); },
      pay: function () { if (admin()) payChosen(); },
      paynext: function () { if (admin()) payNext(); },
      extra: function (el) { var n = +el.dataset.n; extra = extra === n ? 0 : n; H.render(); },
      holiday: function () { if (admin()) holidayDialog(); },
      takehol: function () {
        if (!admin()) return;
        var next = C.takeHoliday(sup(), H.today());
        if (!next) return;
        S.setSettings({ support: next }, 'Took a payment holiday (until ' + next.paidUntil + ')');
        H.closeModal(); H.render(); H.toast(T('Enjoy your payment holiday. God bless your church.'));
      },
      prayinstead: function () { prayInstead = true; H.closeModal(); promiseDialog(); },
      gift: function () { if (admin()) giftDialog(); },
      giftn: function (el) { var c = myCup().price ? myCup() : { price: C.parse(choice().price), currency: cur() }, a = C.giftOf(+el.dataset.n, c.price, c.currency);
        if (!(a > 0)) { H.toast(T('Type what one cup costs where you live.'), true); return; }
        H.closeModal(); payDialog({ kind: 'gift', total: a, currency: c.currency, gift: a }); },
      giftamt: function () { var i = document.getElementById('sp-giftamt'), cu = cur(), a = C.parse(i && i.value);
        if (!(a > 0)) { H.toast(T('Type an amount first.'), true); return; }
        H.closeModal(); payDialog({ kind: 'gift', total: a, currency: cu, gift: a }); },
      gopay: function (el) {
        if (!admin() || !paying || !el.dataset.href) return;
        setPending(Object.assign({ at: H.today() }, paying));
        location.href = el.dataset.href;
      },
      pendok: function () {
        var p = pending(); if (!admin() || !p) return;
        setPending(null); var until = recordPaid(p); H.render();
        H.toast(until ? T('Thank you! Paid until {date}.', { date: H.fmt(until, true) }) : T('Thank you for your gift!'));
      },
      pendno: function () { setPending(null); H.render(); },
      monthly: function () {
        var next = C.switchToMonthly(sup(), H.today()); if (!admin() || !next) return;
        S.setSettings({ support: next }, 'Changed from ten coffees a year to one coffee a month');
        H.closeModal(); H.render(); H.toast(T('Done – one coffee a month from {date}.', { date: H.fmt(next.paidUntil, true) }));
      },
      promise: function () { if (admin()) promiseDialog(); },
      vow: function () {
        var ok = document.getElementById('sp-vow-ok');
        if (!ok || !ok.checked) { H.toast(T('Tick the promise first.'), true); return; }
        var me = H.user();
        // Praying *instead* of paying (chosen on the plan page, or after the payment holidays ran out) makes prayer the plan;
        // a paying church joining the circle as well keeps paying.
        var instead = prayInstead || choice().plan === 'pray'; prayInstead = false;
        S.setSettings({ support: Object.assign({}, sup(), { pledge: { at: H.today(), by: H.name(S.get('people', me.id) || me) }, prayOn: true, cardsOff: false }, instead ? { plan: 'pray' } : {}) }, instead ? 'Chose to pray instead of paying (prayer circle)' : 'Joined the prayer circle');
        H.closeModal(); if (/^#\/support\/pray/.test(location.hash)) H.render(); else H.go('support/pray'); H.toast(T('Thank you – your church is in the prayer circle.'));
      },
      leave: function (el) {
        if (!admin() || !H.confirmBtn(el, T('Click again: leave the prayer circle'))) return;
        S.setSettings({ support: Object.assign({}, sup(), { pledge: null, prayOn: false }, sup().plan === 'pray' ? { plan: '' } : {}) }, 'Left the prayer circle'); H.render();
      },
      cardson: function () { if (admin()) setCards(true); },
      prayed: function () { S.pref('prayedFor', week()); H.render(); },
      keepcard: function () {
        if (!admin()) return;
        S.setSettings({ prayerCard: Object.assign({}, card(), { updated: H.today() }) }, 'Checked the church’s prayer card: kept as it is');
        H.render(); H.toast(T('Thank you – your prayer card is up to date.'));
      },
      nophoto: function () { if (!admin()) return; var c = readForm(); saveCard(Object.assign(c, { photo: '', photoOk: false, points: C.points(c.points) }), 'Prayer card: photo removed'); H.render(); },
      savecard: function () {
        if (!admin()) return;
        var c = readForm();
        if (c.photo && !c.photoOk) H.toast(T('Saved. The photo isn’t shown until you tick that everyone in it agreed.'));
        else H.toast(T('Saved'));
        saveCard(Object.assign(c, { points: C.points(c.points), updated: H.today() }), 'Changed the church’s prayer card');
        H.render();
      },
      officein: function () {
        S.officeSignIn().then(function () { officeLook(); }, function (e) { H.toast(T(SEND_FAILS[e && e.code] || 'That didn’t go through. Please try again.'), true); officeLook(); });
      },
      regin: function () {
        S.officeSignIn().then(function () { regAgain(); }, function (e) { H.toast(T(SEND_FAILS[e && e.code] || 'That didn’t go through. Please try again.'), true); regAgain(); });
      },
      register: function () { regSend(); },
      regsave: function () { regSave(); },
      regretry: function () { regAgain(); },
      sendcard: function () {
        if (!admin() || sending) return;
        if (unsavedCard()) { H.toast(T('Save your changes first.'), true); return; }   // nothing is redrawn, so what was typed stays
        sending = true; paintOffice();
        S.cardSend({ contactEmail: contact.trim() }).then(function (r) {
          H.toast(T(r.photo === 'too-big' ? 'Sent without the photo – it was too big.' : 'Sent – thank you. Andy will look at it soon.'));
          officeDone();   // only the panel: anything typed in the card form while it was sending stays
        }, function (e) {
          H.toast(T(SEND_FAILS[e && e.code] || 'That didn’t go through. Please try again.'), true);
          officeDone();
        });
      },
      answer: function (el) {
        if (!ans || ans.saving) return;
        var p = ans.picks[el.dataset.k]; if (!p) return;
        p.state = p.state === el.dataset.v ? '' : el.dataset.v;   // tapping the chosen one again leaves it blank
        el.parentNode.querySelectorAll('.sp-choice').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.v === p.state)); });
        el.closest('.sp-q').querySelector('.sp-thank').hidden = !thankable(p.state);
        paintShare();
      },
      thankssend: function () { sendThanks(); },
      thanksin: function () {
        var v = ans; if (!v) return;
        S.officeSignIn().then(function (email) {
          v.email = email || ''; v.other = false; v.status = null; v.looked = false;
          return refresh(v).then(function () { askShare(v); });
        }, function (e) { H.toast(T(SEND_FAILS[e && e.code] || 'That didn’t go through. Please try again.'), true); });
      },
      thanksedit: function (el) {
        if (!ans) return;
        if (ans.thanked !== null) { ans.thanked = null; paintAnswers(); }
        var t = document.querySelector('#sp-ans textarea[data-k="' + el.dataset.k + '"]'); if (t) { t.scrollIntoView({ block: 'center' }); t.focus(); }
      },
      thanksback: function (el) { pastTakeBack(el); },
      thanksall: function () { homeAll = true; H.render(); },
      ansdone: function () { saveAnswers(); },
      ansagain: function () { if (ans) { ans.thanked = null; paintAnswers(); } },
      ansretry: function () { if (ans) { ans.got = false; ans.failed = false; askAnswers(); } },
      pastall: function () { if (past) { past.all = true; paintPast(); } },
      cardout: function () { setCardOut(true); },
      cardin: function () { setCardOut(false); },
      editcard: function () { var i = document.getElementById('sp-pt0'); if (i) { i.scrollIntoView({ block: 'center' }); i.focus(); } }
    }
  });
})();
