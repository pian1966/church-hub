/*
 * Church & Trellis – households and the adults responsible for children (as in Planning Center and ChurchSuite, combined).
 * Pure functions, tested with node: tests/households.test.js.
 *
 *  - A household (the `families` collection) is where people live. A person's main household is `familyId`; a child of
 *    separated parents can also be in other households (`householdIds`). Households are named after their adults.
 *  - Responsible adults are links on the child (`guardians` collection), independent of households:
 *      { childId, adultId | name + phone (someone not in Church & Trellis), relationship, canConsent, primary, mayCollect, confirmed }
 *    canConsent: may give consent for the child (POPIA s35: a "competent person" – a parent or legal guardian).
 *    primary: gets messages about the child.  mayCollect: may sign the child out.  confirmed: checked by a person
 *    (links made automatically from households or Elvanto start unconfirmed).
 *  - Not allowed to collect (`noCollect` collection, restricted): { childId, personId | name, note } – e.g. a court order.
 */
var Households = (function () {
  'use strict';
  /** Texts people see, in their language when the app has one (I18n); plain English in tests. TX marks a text kept as it is
   *  and translated later. */
  function T(s, v) {
    if (typeof I18n !== 'undefined' && I18n.t) return I18n.t(s, v);
    return v ? s.replace(/\{(\w+)\}/g, function (m, k) { return k in v ? String(v[k]) : m; }) : s;
  }
  function TX(s) { return s; }
  var RELATIONSHIPS = ['Mother', 'Father', 'Parent', 'Step-parent', 'Legal guardian', 'Foster carer', 'Grandparent', 'Other relative', 'Trusted collector'];
  /** Relationships that can normally give consent for a child (a parent or legal guardian). */
  var CONSENTING = ['Mother', 'Father', 'Parent', 'Legal guardian', 'Foster carer'];

  /** A household's name made from its adults, in the order app.js (familyName) uses – first added first – or, with swap, the
   *  other way round: "Ann & Jack Smith" instead of "Jack & Ann Smith". '' when it has no adults. */
  function adultsName(fid, people, swap) {
    var adults = (people || []).filter(function (p) { return p.familyId === fid && p.familyRole !== 'child' && p.active !== false; })
      .sort(function (a, b) { return (a.createdAt || '') < (b.createdAt || '') ? -1 : (a.createdAt || '') > (b.createdAt || '') ? 1 : (a.id < b.id ? -1 : 1); });
    if (swap) adults.reverse();
    var bySurname = [];
    adults.forEach(function (p) {
      var g = bySurname.filter(function (x) { return x.last === p.lastName; })[0];
      if (!g) bySurname.push(g = { last: p.lastName, firsts: [] });
      g.firsts.push(p.preferredName || p.firstName);
    });
    var join = function (a) { return a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' & ' + a[a.length - 1]; };
    return join(bySurname.map(function (g) { return join(g.firsts) + ' ' + g.last; }));
  }

  function householdsOf(p) {
    if (!p) return [];
    var out = p.familyId ? [p.familyId] : [];
    (p.householdIds || []).forEach(function (h) { if (h && out.indexOf(h) < 0) out.push(h); });
    return out;
  }
  function inHousehold(p, fid) { return householdsOf(p).indexOf(fid) >= 0; }
  function linksOf(childId, links) { return (links || []).filter(function (l) { return l.childId === childId; }); }
  function consentAdults(childId, links) { return linksOf(childId, links).filter(function (l) { return l.canConsent && l.adultId; }); }
  function childrenOf(adultId, links) { return (links || []).filter(function (l) { return l.adultId === adultId; }); }
  function defaultsFor(rel) {
    var c = CONSENTING.indexOf(rel) >= 0;
    return { canConsent: c, primary: c, mayCollect: true };
  }

  /**
   * Links to add for children who have none yet: the adults of each household the child is in, as "Parent",
   * may consent and collect – unconfirmed, so a person checks them. Used once when upgrading existing data.
   */
  function suggestedLinks(people, links) {
    var out = [], have = {};
    (links || []).forEach(function (l) { have[l.childId] = 1; });
    (people || []).forEach(function (c) {
      if (c.familyRole !== 'child' || have[c.id] || c.active === false) return;
      var hs = householdsOf(c);
      (people || []).filter(function (a) { return a.familyRole !== 'child' && a.active !== false && hs.some(function (h) { return a.familyId === h; }); })
        .forEach(function (a) { out.push({ childId: c.id, adultId: a.id, relationship: 'Parent', canConsent: true, primary: true, mayCollect: true, confirmed: false }); });
    });
    return out;
  }

  /** Children who need attention: nobody who can consent, or links still to be confirmed. */
  function needs(people, links) {
    var kids = (people || []).filter(function (p) { return p.familyRole === 'child' && p.active !== false; });
    return {
      noConsenter: kids.filter(function (c) { return !consentAdults(c.id, links).length; }),
      unconfirmed: kids.filter(function (c) { return linksOf(c.id, links).some(function (l) { return !l.confirmed; }); })
    };
  }

  /* ---------- couples: who in a household is probably married to whom ---------- */
  var WEDDING = /wedding|anniversary|married/i, UNKNOWN = { '': 1, 'Not known': 1 };
  function weddingOf(p) { var k = (p.keyDates || []).filter(function (x) { return WEDDING.test(x.label || ''); })[0]; return k ? k.date : ''; }
  function yearOf(d) { return /^\d{4}/.test(d || '') ? +d.slice(0, 4) : null; }
  function pairKey(a, b) { return [a, b].sort().join('|'); }
  /**
   * Suggested couples, household by household: spouses (marital status "Married") or partners ("Partner").
   * Only living, active adults are considered.
   *  - A couple shares one status (both "Married", or both "Partner"); one of the two may have no status recorded yet,
   *    but then only with the same surname or the same anniversary.
   *  - Scored: same anniversary date +4, same surname +2, both with the status +1, different anniversary dates -2,
   *    more than 25 years apart in age -4 (a parent and a married son or daughter). Best pairs first, each person once.
   *  - A pair the church said is "not a couple" (families.notCouples: ["id1|id2"]) is never suggested again;
   *    a pair a person confirmed (families.couples: ["id1|id2"]) is shown as certain.
   *  - First of all, couples chosen by hand (spouseId on a person, Edit details → Spouse or partner) – wherever each lives:
   *    certain, "partner" when either is recorded as Partner (and neither as Married), otherwise "spouse"; explicit: true.
   * Returns [{ familyId, a, b, kind: 'spouse'|'partner', sure, confirmed, copy: { from, to, date } | null, differ, mark: { id, status } | null }]:
   *   sure - the only two adults in the household who could be a couple;
   *   copy - spouses only: one has a wedding anniversary and the other doesn't (partners have no anniversary);
   *   differ - spouses who both have one, but different; mark - the other's marital status isn't recorded.
   */
  function couples(people, families) {
    var out = [], seen = {}, KIND = { Married: 'spouse', Partner: 'partner' };
    var living = function (p) { return p && p.familyRole !== 'child' && p.active !== false && !p.deceasedAt; };
    var byId = {}; (people || []).forEach(function (p) { byId[p.id] = p; });
    (people || []).forEach(function (a) {
      var b = a.spouseId && byId[a.spouseId];
      if (!living(a) || !living(b) || a.id === b.id || seen[a.id] || seen[b.id]) return;
      seen[a.id] = seen[b.id] = 1;
      var sa = a.maritalStatus || '', sb = b.maritalStatus || '';
      var status = (sa === 'Partner' || sb === 'Partner') && sa !== 'Married' && sb !== 'Married' ? 'Partner' : 'Married', spouse = status === 'Married';
      var wa = spouse ? weddingOf(a) : '', wb = spouse ? weddingOf(b) : '';
      var other = sa !== status ? a : sb !== status ? b : null;
      var shared = householdsOf(a).filter(function (h) { return inHousehold(b, h); })[0];
      out.push({ familyId: shared || a.familyId || b.familyId || '', a: a.id, b: b.id, kind: KIND[status], confirmed: true, sure: true, explicit: true,
        copy: wa && !wb ? { from: a.id, to: b.id, date: wa } : wb && !wa ? { from: b.id, to: a.id, date: wb } : null,
        differ: !!(wa && wb && wa !== wb), mark: other ? { id: other.id, status: status } : null });
    });
    (families || []).forEach(function (f) {
      var no = {}, yes = {}; (f.notCouples || []).forEach(function (k) { no[k] = 1; }); (f.couples || []).forEach(function (k) { yes[k] = 1; });
      var adults = (people || []).filter(function (p) {
        return p.familyRole !== 'child' && p.active !== false && !p.deceasedAt && inHousehold(p, f.id) && !seen[p.id];
      });
      var able = adults.filter(function (p) { return KIND[p.maritalStatus] || UNKNOWN[p.maritalStatus || '']; });
      var pairs = [];
      for (var i = 0; i < able.length; i++) for (var j = i + 1; j < able.length; j++) {
        var a = able[i], b = able[j], sa = a.maritalStatus || '', sb = b.maritalStatus || '';
        var status = KIND[sa] ? sa : sb;
        if (!KIND[status] || no[pairKey(a.id, b.id)]) continue;
        if (!(sa === status || UNKNOWN[sa]) || !(sb === status || UNKNOWN[sb])) continue;   // Married + Partner: not a pair
        var spouse = status === 'Married', wa = spouse ? weddingOf(a) : '', wb = spouse ? weddingOf(b) : '';
        var both = sa === status && sb === status;
        var sameName = !!a.lastName && (a.lastName || '').trim().toLowerCase() === (b.lastName || '').trim().toLowerCase();
        if (!both && !sameName && !(wa && wa === wb)) continue;
        var score = (wa && wa === wb ? 4 : 0) + (sameName ? 2 : 0) + (both ? 1 : 0) - (wa && wb && wa !== wb ? 2 : 0) + (yes[pairKey(a.id, b.id)] ? 20 : 0);
        var ya = yearOf(a.birthDate), yb = yearOf(b.birthDate);
        if (ya && yb && Math.abs(ya - yb) > 25) score -= 4;
        if (score > 0) pairs.push({ a: a, b: b, score: score, status: status, wa: wa, wb: wb });
      }
      pairs.sort(function (x, y) { return y.score - x.score; });
      var used = {};
      pairs.forEach(function (x) {
        if (used[x.a.id] || used[x.b.id]) return;
        used[x.a.id] = used[x.b.id] = seen[x.a.id] = seen[x.b.id] = 1;
        var other = x.a.maritalStatus !== x.status ? x.a : x.b.maritalStatus !== x.status ? x.b : null;
        var ok = !!yes[pairKey(x.a.id, x.b.id)];
        out.push({ familyId: f.id, a: x.a.id, b: x.b.id, kind: KIND[x.status], confirmed: ok, sure: ok || (able.length === 2 && adults.length === 2),
          copy: x.wa && !x.wb ? { from: x.a.id, to: x.b.id, date: x.wa } : x.wb && !x.wa ? { from: x.b.id, to: x.a.id, date: x.wb } : null,
          differ: !!(x.wa && x.wb && x.wa !== x.wb),
          mark: other ? { id: other.id, status: x.status } : null });
      });
    });
    return out;
  }
  /** Couples to check: not yet confirmed by a person, or with an anniversary to copy, dates that differ, or a marital status to record. */
  /**
   * Who a widow or widower (or someone who has died) was probably married to, among the people who have died.
   * Clues, each worth points: same household (40), same wedding date (40), shared email (30), shared mobile (25),
   * same surname (25), widowed and the other died married or with no marital status recorded (25), born within 15 years of each other (10);
   * born more than 25 years apart takes 30 off. So a widow and a man of her surname who died married are suggested even
   * when Elvanto put them in different households.
   * Someone living who is still recorded as Married (and has no living married partner in their household) is looked at
   * too – stillMarried: true, so saying yes can change them to Widowed.
   * Only pairs with at least 50 points; each person in at most one suggestion (best first). People an Administrator
   * already settled (lateSpouseId / lateSpouseSet) and pairs marked "not a couple" (notLateSpouse) are left out.
   *   people: everyone (with details), dead(p) → true when p has died.
   *   → [{ a: survivor id, b: deceased id, score, reasons: [...], bothDied, stillMarried }]
   */
  function lateSpouseSuggestions(people, dead) {
    var norm = function (s) { return String(s || '').trim().toLowerCase(); };
    var digits = function (s) { return String(s || '').replace(/\D/g, '').slice(-9); };
    var adults = (people || []).filter(function (p) { return p.familyRole !== 'child' && !p.mergedInto && p.firstName !== 'Deleted'; });
    var linked = {};   // deceased people already named as someone's late spouse
    adults.forEach(function (p) { if (p.lateSpouseId) linked[p.lateSpouseId] = 1; });
    var livingPartner = function (p) {   // a living married adult in the same household: their spouse is alive
      return adults.some(function (x) { return x.id !== p.id && !dead(x) && x.maritalStatus === 'Married' && householdsOf(p).some(function (h) { return inHousehold(x, h); }); });
    };
    var survivors = adults.filter(function (p) {
      if (p.lateSpouseId || p.lateSpouseSet) return false;
      if (p.maritalStatus === 'Married' && !dead(p)) return !livingPartner(p);
      return p.maritalStatus === 'Widowed' || (dead(p) && (p.maritalStatus === 'Married' || p.maritalStatus === 'Widowed'));
    });
    var gone = adults.filter(function (p) { return dead(p) && !linked[p.id] && !p.lateSpouseId; });
    var cand = [];
    survivors.forEach(function (a) {
      gone.forEach(function (b) {
        if (a.id === b.id || (a.notLateSpouse || []).indexOf(b.id) >= 0 || (b.notLateSpouse || []).indexOf(a.id) >= 0) return;
        if (dead(a) && a.maritalStatus === 'Widowed' && b.maritalStatus === 'Widowed') return;   // both widowed: each lost someone else
        var score = 0, why = [];
        if (a.spouseId === b.id || b.spouseId === a.id) { score += 60; why.push(TX('chosen as their spouse or partner')); }
        if (householdsOf(a).some(function (h) { return inHousehold(b, h); })) { score += 40; why.push(TX('same household')); }
        var wa = weddingOf(a), wb = weddingOf(b);
        if (wa && wa === wb) { score += 40; why.push(TX('same wedding date')); }
        if (norm(a.email) && norm(a.email) === norm(b.email)) { score += 30; why.push(TX('same email')); }
        if (digits(a.mobile).length >= 9 && digits(a.mobile) === digits(b.mobile)) { score += 25; why.push(TX('same phone number')); }
        if (norm(a.lastName) && norm(a.lastName) === norm(b.lastName)) { score += 25; why.push(TX('same surname')); }
        // a widow, and someone who died married – or with no marital status recorded (often the case for older records)
        if (a.maritalStatus === 'Widowed' && !dead(a) && (b.maritalStatus === 'Married' || !b.maritalStatus || b.maritalStatus === 'Not known')) {
          score += 25; why.push(b.maritalStatus === 'Married' ? TX('widowed, and they died married') : TX('widowed, and they died (marital status not recorded)'));
        }
        var ya = yearOf(a.birthDate), yb = yearOf(b.birthDate);
        if (ya && yb) { var gap = Math.abs(ya - yb); if (gap <= 15) { score += 10; why.push(TX('similar age')); } else if (gap > 25) { score -= 30; why.push(gap + ' years apart in age'); } }
        var still = a.maritalStatus === 'Married' && !dead(a);
        if (score >= 50) cand.push({ a: a.id, b: b.id, score: score, reasons: why.filter(function (r) { return !/apart/.test(r); }).concat(still ? [TX('still recorded as Married')] : []).map(function (r) { return T(r); }), bothDied: dead(a), stillMarried: still });
      });
    });
    cand.sort(function (x, y) { return y.score - x.score || (x.a + x.b < y.a + y.b ? -1 : 1); });
    var used = {}, out = [];
    cand.forEach(function (c) {
      if (used[c.a] || used[c.b]) return;
      used[c.a] = used[c.b] = 1; out.push(c);
    });
    return out;
  }

  /**
   * Who is probably this adult's spouse or partner, to suggest in Edit details → Spouse or partner:
   *  - the other living adults in their household(s) (why 'household'), then
   *  - living adults with the same surname in other households (why 'surname') – a couple recorded in two households, e.g. living apart.
   * Not someone who is already linked to somebody else, nor a child, nor anyone who has died or left. At most 3, household first.
   * Returns [{ id, why }].
   */
  function spouseSuggestions(p, people) {
    if (!p || p.familyRole === 'child') return [];
    var norm = function (s) { return String(s || '').trim().toLowerCase(); };
    var ok = function (x) { return x && x.id !== p.id && x.familyRole !== 'child' && x.active !== false && !x.deceasedAt && x.category !== 'Deceased' && !x.mergedInto && !x.binnedAt && (!x.spouseId || x.spouseId === p.id); };
    var mine = householdsOf(p), out = [], seen = {};
    var add = function (x, why) { if (!seen[x.id]) { seen[x.id] = 1; out.push({ id: x.id, why: why }); } };
    (people || []).filter(function (x) { return ok(x) && mine.some(function (h) { return inHousehold(x, h); }); }).forEach(function (x) { add(x, 'household'); });
    if (norm(p.lastName)) (people || []).filter(function (x) { return ok(x) && norm(x.lastName) === norm(p.lastName); }).forEach(function (x) { add(x, 'surname'); });
    return out.slice(0, 3);
  }

  function couplesToCheck(people, families) {
    return couples(people, families).filter(function (c) { return !c.confirmed || c.copy || c.differ || c.mark; });
  }

  /** A home address is there when the street, line 2 or the town is filled in. */
  function hasAddress(x) { var a = x && x.address; return !!(a && (String(a.street || '').trim() || String(a.street2 || '').trim() || String(a.city || '').trim())); }
  /** An address as one comparable text: capitals, spaces and punctuation don't count ("1 Main Rd." = "1 main rd"). */
  function streetKey(a) { a = a || {}; return ['street', 'street2', 'city', 'postcode'].map(function (k) { return String(a[k] || '').toLowerCase().replace(/[^a-z0-9]+/g, ''); }).join('|'); }
  /** The latitude and longitude of an address as { lat, lng }, or null when it has none. */
  function gpsOf(a) { return a && typeof a.lat === 'number' && typeof a.lng === 'number' ? { lat: a.lat, lng: a.lng } : null; }
  /** The same spot to about 10 metres, as comparable text, or ''. */
  function gpsKey(a) { var g = gpsOf(a); return g ? g.lat.toFixed(4) + ',' + g.lng.toFixed(4) : ''; }
  /** Metres between two spots in a straight line. */
  function metresApart(x, y) {
    var R = 6371000, r = Math.PI / 180, dLat = (y.lat - x.lat) * r, dLng = (y.lng - x.lng) * r;
    var h = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(x.lat * r) * Math.cos(y.lat * r) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return 2 * R * Math.asin(Math.sqrt(h));
  }
  /** Street, town, postcode and latitude/longitude together: changes when any of them changes (used to notice that an address was edited). */
  function addressKey(a) { return streetKey(a) + '|' + gpsKey(a); }
  /** Two addresses are the same home when the street, town and postcode match and, if both have a latitude and longitude, the two spots are within 100 metres
   *  (a few extra digits or a pin dropped on the other side of the house don't count). A spot kept on only one of them is not a difference (the other just hasn't got one yet). */
  function sameAddress(a, b) { var pa = gpsOf(a), pb = gpsOf(b); return streetKey(a) === streetKey(b) && (!pa || !pb || metresApart(pa, pb) <= 100); }
  /** A couple an Administrator chose to keep with two addresses (liveApart: [otherId] on either of them): not asked about their address again. */
  function liveApart(a, b) { return (a.liveApart || []).indexOf(b.id) >= 0 || (b.liveApart || []).indexOf(a.id) >= 0; }
  /**
   * Couples (married or partners, from couples()) who would normally share a home address but don't:
   *   why 'differ' - both have an address, and they are different;
   *   why 'missing' - only one has an address.
   * Not listed: couples an Administrator chose to keep with two addresses (liveApart), nor anyone who has died or left.
   * Returns [{ familyId, a, b, confirmed, why, from, to }]: from is the one to copy from when it's clear (missing), otherwise null.
   */
  function addressMismatches(people, families) {
    var byId = {}; (people || []).forEach(function (p) { byId[p.id] = p; });
    return couples(people, families).map(function (c) {
      var a = byId[c.a], b = byId[c.b], ha = hasAddress(a), hb = hasAddress(b);
      if (liveApart(a, b) || (!ha && !hb)) return null;
      if (ha && hb) return sameAddress(a.address, b.address) ? null : { familyId: c.familyId, a: c.a, b: c.b, confirmed: c.confirmed, why: 'differ', from: null, to: null };
      return { familyId: c.familyId, a: c.a, b: c.b, confirmed: c.confirmed, why: 'missing', from: ha ? c.a : c.b, to: ha ? c.b : c.a };
    }).filter(Boolean);
  }
  /** Both of them have a home address and the two are different (including a couple an Administrator chose to keep apart). */
  function differentAddress(a, b) { return !!(a && b && hasAddress(a) && hasAddress(b) && !sameAddress(a.address, b.address)); }
  /**
   * Someone's address was just changed: the spouse who should be offered the same one, or null.
   * Their spouse or partner, if living, not marked to keep two addresses, and whose address isn't already the same.
   */
  function spouseToOffer(person, people, families) {
    var c = couples(people, families).filter(function (x) { return x.a === person.id || x.b === person.id; })[0];
    if (!c || !hasAddress(person)) return null;
    var other = (people || []).filter(function (x) { return x.id === (c.a === person.id ? c.b : c.a); })[0];
    if (!other || liveApart(person, other) || (hasAddress(other) && sameAddress(person.address, other.address) && !(gpsKey(person.address) && !gpsKey(other.address)))) return null;   // a latitude and longitude only the changed person has is still offered
    return other;
  }

  /**
   * Someone with no home address probably lives where their family does. The addresses that could be theirs, to suggest:
   *  - an adult: their confirmed spouse or partner's (couples from couples(), confirmed by a person);
   *  - a child: the adults in their household(s) and the adults linked to them (parents, guardians).
   * Returns [{ from: personId, address }], one per different address (a child of separated parents may have two), at most 3.
   */
  function addressSuggestions(p, people, couplesList, links) {
    var has = hasAddress;
    var alive = function (x) { return x && x.active !== false && !x.deceasedAt && x.category !== 'Deceased' && !x.mergedInto; };
    if (!alive(p) || has(p)) return [];
    var byId = {}; (people || []).forEach(function (x) { byId[x.id] = x; });
    var from = [];
    if (p.familyRole === 'child') {
      householdsOf(p).forEach(function (h) { (people || []).forEach(function (x) { if (x.familyRole !== 'child' && inHousehold(x, h)) from.push(x); }); });
      linksOf(p.id, links).forEach(function (l) { if (l.adultId && byId[l.adultId]) from.push(byId[l.adultId]); });
    } else {
      (couplesList || []).forEach(function (c) { if (c.confirmed && (c.a === p.id || c.b === p.id)) from.push(byId[c.a === p.id ? c.b : c.a]); });
    }
    var key = addressKey;
    var seen = {}, out = [];
    from.forEach(function (x) {
      if (!alive(x) || !has(x) || x.id === p.id) return;
      var k = key(x.address); if (seen[k]) return; seen[k] = 1;
      out.push({ from: x.id, address: JSON.parse(JSON.stringify(x.address)) });
    });
    return out.slice(0, 3);
  }

  return { spouseSuggestions: spouseSuggestions, addressSuggestions: addressSuggestions, addressMismatches: addressMismatches, differentAddress: differentAddress, spouseToOffer: spouseToOffer, addressKey: addressKey, sameAddress: sameAddress, hasAddress: hasAddress, liveApart: liveApart, RELATIONSHIPS: RELATIONSHIPS, CONSENTING: CONSENTING, adultsName: adultsName, householdsOf: householdsOf, inHousehold: inHousehold, linksOf: linksOf,
    consentAdults: consentAdults, childrenOf: childrenOf, defaultsFor: defaultsFor, suggestedLinks: suggestedLinks, needs: needs,
    couples: couples, couplesToCheck: couplesToCheck, pairKey: pairKey, weddingOf: weddingOf, lateSpouseSuggestions: lateSpouseSuggestions };
})();
if (typeof module !== 'undefined') module.exports = Households;
