/*
 * Church & Trellis – Christ Church Howick's services, serving departments and positions (as in Elvanto).
 * Used by Rosters (one click adds them as teams and positions) and by People (the Volunteer section).
 * A position with `times` only runs at those services, e.g. Creche Duty only at 8:00 (empty = every service).
 *
 * The church's regular services (Settings → Services and venues) are "slots": { id, label, day (0 = Sunday), time, venue }.
 * Positions, volunteers (skills) and offers to serve name the slots by id; a dated service in the roster names its slot
 * (`slot`, or just its `time` for services made before venues existed). The first three are 8am, 10am and 5pm; the church
 * can add more times and other campuses or venues. Ids of the first three are their times ("08:00"), so older data fits.
 * Special services (`special: true`): Memorial (held now and then) and days in the church year – Christmas, Maundy Thursday,
 * Tenebrae, Good Friday, Easter Sunday, Ascension – plus any the church adds. Only positions that name them run there, so the
 * Administrator chooses each one's departments and positions. `feast` is its name in specials() (for the next date).
 * Each slot can also carry `theme` (THEMES: its colour and picture) and `moods` (words describing it), chosen under
 * Rosters → Services, where the departments and positions for each service are switched on and off too.
 * Holy Communion: a regular slot's `communion` says which weeks of the month it is celebrated there – 'every' (or missing,
 * apart from the church's usual three in DEFAULT_COMMUNION) = every week, [] = never, or e.g. [1] (the 1st Sunday), [2, 4], ['last']. A dated service can set `communion: true/false`
 * for a one-off change (Christmas, a fifth Sunday, a visiting bishop). Positions for communion (`communion: true`, or a name
 * with "communion" in it, such as Communion Servers) are only rostered at services that have communion.
 */
var Serving = (function () {
  'use strict';
  var TX = function (s) { return s; };   // a text shown to people, translated where it is shown (the language test checks it)
  /** Texts made here, in the person's language when the app has one (I18n); plain English in tests. */
  function T(s, v) {
    if (typeof I18n !== 'undefined' && I18n.t) return I18n.t(s, v);
    return v ? s.replace(/\{(\w+)\}/g, function (m, k) { return k in v ? String(v[k]) : m; }) : s;
  }
  /** The roster engine: the one place that reads a person's own choice (freqAt, servesAt, commitOf). Asked when needed, so either file may load first. */
  function engine() { return typeof RosterCore !== 'undefined' ? RosterCore : require('./roster.js'); }
  var TIMES = [['08:00', '8am'], ['10:00', '10am'], ['17:00', '5pm']];   // the defaults, as [id, label]
  // The regular services, plus Memorial: held now and then (memorials and funerals), so only positions that name it run there.
  var DEFAULT_SLOTS = [{ id: '08:00', label: '8am', day: 0, time: '08:00', venue: '' }, { id: '10:00', label: '10am', day: 0, time: '10:00', venue: '' },
    { id: '17:00', label: '5pm', day: 0, time: '17:00', venue: '' }];
  function SP(id, label, feast) { return { id: id, label: label, day: 0, time: '', venue: '', special: true, feast: feast || '' }; }
  var DEFAULT_SPECIALS = [SP('memorial', 'Memorial'), SP('christmas', 'Christmas', 'Christmas Day'), SP('maundy-thursday', 'Maundy Thursday', 'Maundy Thursday'),
    SP('tenebrae', 'Tenebrae', 'Tenebrae'), SP('good-friday', 'Good Friday', 'Good Friday'), SP('easter-sunday', 'Easter Sunday', 'Easter Day'), SP('ascension', 'Ascension', 'Ascension Day')];

  /* ---------- how each service looks and feels (Rosters → Services) ----------
   * A theme gives a service its colour and picture, from the time of day it is held; volunteers see it when they choose
   * where to serve, so each service is easy to tell apart. ink = text and lines, line = the accent, soft = the background. */
  var THEMES = [
    { id: 'sunrise', name: TX('Sunrise'), ink: '#9A3F06', line: '#F59E0B', soft: '#FFF3DC', icon: 'M12 2v6M8 6l4-4 4 4M4.2 10.2l1.4 1.4M2 18h2M20 18h2M18.4 11.6l1.4-1.4M22 22H2M16 18a4 4 0 0 0-8 0' },
    { id: 'morning', name: TX('Morning'), ink: '#1D4F91', line: '#4A8AD4', soft: '#E7F0FB', icon: 'M12 3v2M12 19v2M5 12H3M21 12h-2M6.3 6.3 4.9 4.9M19.1 19.1l-1.4-1.4M6.3 17.7l-1.4 1.4M19.1 4.9l-1.4 1.4M12 8a4 4 0 1 1 0 8 4 4 0 0 1 0-8z' },
    { id: 'midday', name: TX('Midday'), ink: '#0D6455', line: '#2BA88E', soft: '#E0F4EF', icon: 'M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10zM2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12' },
    { id: 'sunset', name: TX('Sunset'), ink: '#9E1F4B', line: '#E4577F', soft: '#FDE8EF', icon: 'M12 10V2M16 6l-4 4-4-4M4.2 10.2l1.4 1.4M2 18h2M20 18h2M18.4 11.6l1.4-1.4M22 22H2M16 18a4 4 0 0 0-8 0' },
    { id: 'evening', name: TX('Evening'), ink: '#3A2E8C', line: '#6D5BD0', soft: '#EEEBFB', icon: 'M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9z' },
    { id: 'christmas', name: TX('Christmas star'), ink: '#1D5B38', line: '#2E9A5E', soft: '#E4F4EA', icon: 'M12 2l2.9 6.9L22 9.3l-5.5 4.6L18.2 21 12 17.3 5.8 21l1.7-7.1L2 9.3l7.1-.4z' },
    { id: 'holyweek', name: TX('Bread and wine'), ink: '#8A1D2C', line: '#C2414F', soft: '#FBE6E8', icon: 'M7 3h10l-1 7a4 4 0 0 1-8 0zM12 14v7M8 21h8' },
    { id: 'cross', name: TX('The cross'), ink: '#2F3A45', line: '#6B7A89', soft: '#ECEFF2', icon: 'M12 2v20M6 8h12' },
    { id: 'easter', name: TX('Easter morning'), ink: '#7A5200', line: '#E3B23C', soft: '#FFF6DB', icon: 'M12 3l1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2z' },
    { id: 'sky', name: TX('Sky'), ink: '#155F7A', line: '#4FAED0', soft: '#E3F4FA', icon: 'M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9z' },
    { id: 'candlelight', name: TX('Candlelight'), ink: '#653A80', line: '#A57CC4', soft: '#F4EDF8', icon: 'M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.07-2.14-.22-4.05 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.15.43-2.29 1-3 0 1.25 1 2.5 2.5 2.5z' }
  ];
  /** Words a church can tick to describe a service (it can add its own too). */
  var MOODS = [TX('Children and families'), TX('Sunday school'), TX('Young adults'), TX('Seniors'), TX('Informal'), TX('Formal'), TX('Lively'), TX('Quiet'),
    TX('Interactive'), TX('Traditional'), TX('Contemporary'), TX('Kids’ songs'), TX('Hymns'), TX('Modern songs'), TX('Band'), TX('Reflective')];
  // Christ Church Howick's services: 8am is the children's service, 10am the traditional one, 5pm the young adults'
  var DEFAULT_THEME = { '08:00': 'sunrise', '10:00': 'morning', '17:00': 'sunset', memorial: 'candlelight', christmas: 'christmas', 'maundy-thursday': 'holyweek',
    tenebrae: 'candlelight', 'good-friday': 'cross', 'easter-sunday': 'easter', ascension: 'sky' };
  var DEFAULT_MOODS = { '08:00': ['Children and families', 'Sunday school', 'Kids’ songs', 'Informal', 'Lively'], '10:00': ['Seniors', 'Traditional', 'Formal', 'Hymns'],
    '17:00': ['Young adults', 'Informal', 'Interactive', 'Modern songs', 'Band'], memorial: ['Quiet', 'Reflective', 'Hymns'],
    christmas: ['Children and families', 'Lively', 'Traditional'], 'maundy-thursday': ['Reflective', 'Traditional'], tenebrae: ['Quiet', 'Reflective'],
    'good-friday': ['Quiet', 'Reflective', 'Hymns'], 'easter-sunday': ['Lively', 'Children and families', 'Hymns'], ascension: ['Traditional', 'Hymns'] };

  /** Every service as saved, removed ones included (what Settings stores in serviceSlots). The usual special services are
   *  always there, marked removed when the church doesn't hold one, so it isn't added back. */
  function savedSlots(settings) {
    var s = settings && settings.serviceSlots, list = (s && s.length ? s : DEFAULT_SLOTS).map(function (x) { return Object.assign({}, x); });
    DEFAULT_SPECIALS.forEach(function (d) { if (!list.some(function (x) { return x.id === d.id; })) list.push(Object.assign({}, d)); });
    return list;
  }
  /** The services volunteers can choose: the Sunday (regular) ones and the special ones. */
  function allSlots(settings) { return savedSlots(settings).filter(function (x) { return !x.removed; }); }
  /** The church's regular (weekly) services, from the settings (or the defaults). */
  function slots(settings) { return allSlots(settings).filter(function (x) { return !x.special; }); }
  /** The special services: Memorial, Christmas, Holy Week, Easter, Ascension and the church's own. */
  function specialSlots(settings) { return allSlots(settings).filter(function (x) { return x.special; }); }
  function slug(s) { return String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'service'; }
  /** Add a special service (e.g. Palm Sunday) → the list to save; a removed one with that name comes back instead. */
  function addSpecialSlot(settings, name) {
    var list = savedSlots(settings), n = String(name || '').trim(), was = findSpecial(n, { serviceSlots: list }, true);
    if (!n) return list;
    if (was) return list.map(function (x) { return x.id === was.id ? Object.assign({}, x, { removed: false }) : x; });
    var feast = specials(2027).filter(function (x) { return x.name.toLowerCase() === n.toLowerCase(); })[0];
    var id = slug(n), k = 2; while (list.some(function (x) { return x.id === id; })) id = slug(n) + '-' + k++;
    return list.concat([SP(id, n, feast ? feast.name : '')]);
  }
  /** Take a service off the list → the list to save. The usual special services are marked removed (so they can come back). */
  function removeSlot(settings, id) {
    var usual = DEFAULT_SPECIALS.some(function (d) { return d.id === id; });
    return savedSlots(settings).filter(function (x) { return usual || x.id !== id; }).map(function (x) { return x.id === id ? Object.assign({}, x, { removed: true }) : x; });
  }
  /** The special service with this name (its own name or its day in the church year, e.g. "Easter Day" → Easter Sunday). */
  function findSpecial(name, settings, withRemoved) {
    var n = String(name || '').trim().toLowerCase(); if (!n) return null;
    return (withRemoved ? savedSlots(settings) : specialSlots(settings)).filter(function (x) { return x.special && (x.label.toLowerCase() === n || (x.feast || '').toLowerCase() === n); })[0] || null;
  }
  /** "8am", or "9:30am · Hilton campus" when the church has more than one venue. */
  function slotLabel(id, settings) {
    var x = savedSlots(settings).filter(function (y) { return y.id === id; })[0];
    if (!x) { var t = TIMES.filter(function (y) { return y[0] === id; })[0]; return t ? t[1] : id; }
    return x.label + (x.venue ? ' · ' + x.venue : '');
  }
  /** A service's theme (colour and picture): the one chosen, or one that suits its time of day. */
  function themeOf(slot) {
    var id = slot && (slot.theme || DEFAULT_THEME[slot.id]);
    if (!id && slot) {
      var h = parseInt(String(slot.time || '').slice(0, 2), 10);
      id = slot.special ? 'candlelight' : isNaN(h) ? 'morning' : h < 9 ? 'sunrise' : h < 12 ? 'morning' : h < 15 ? 'midday' : h < 18 ? 'sunset' : 'evening';
    }
    return THEMES.filter(function (t) { return t.id === id; })[0] || THEMES[1];
  }
  /** The words describing a service (its mood): the ones chosen, or the church's usual ones. */
  function moodsOf(slot) { return slot ? (slot.moods || DEFAULT_MOODS[slot.id] || []).slice() : []; }
  /** Does a position run at this service? An empty list of services means every Sunday (regular) service, never a special one. */
  function runsAtSlot(pos, slot) {
    var t = (pos && pos.times) || [];
    return slot.special ? t.indexOf(slot.id) >= 0 : !t.length || t.indexOf(slot.id) >= 0;
  }
  /** A position's services after switching one on or off: [] again when it runs at every regular service and nothing else;
   *  ['none'] when it is switched off everywhere (kept, with its volunteers, but not rostered). */
  function toggleTimes(pos, slotId, settings) {
    var all = allSlots(settings), on = all.filter(function (x) { return runsAtSlot(pos, x); }).map(function (x) { return x.id; });
    on = on.indexOf(slotId) >= 0 ? on.filter(function (x) { return x !== slotId; }) : on.concat([slotId]);
    var weekly = slots(settings).map(function (x) { return x.id; });
    var every = weekly.every(function (x) { return on.indexOf(x) >= 0; }) && on.every(function (x) { return weekly.indexOf(x) >= 0; });
    if (!on.length) return ['none'];
    return every ? [] : all.map(function (x) { return x.id; }).filter(function (x) { return on.indexOf(x) >= 0; });
  }
  /** What a volunteer can choose at a service: its departments in order, each with the positions that run there.
   *  → [{ team, positions: [...] }] (departments with nothing at this service are left out) */
  function structure(slot, teams, positions) {
    return (teams || []).map(function (t) {
      return { team: t, positions: (positions || []).filter(function (p) { return p.teamId === t.id && runsAtSlot(p, slot); }) };
    }).filter(function (x) { return x.positions.length; });
  }
  /** Change one service (look, mood…) and give back the list to save as settings.serviceSlots. */
  function updateSlot(settings, id, patch) {
    return savedSlots(settings).map(function (x) { return x.id === id ? Object.assign({}, x, patch) : x; });
  }
  /** A new slot's id: its time, plus the venue when there is one ("09:30@hilton"); never the same as another slot's. */
  function newSlotId(time, venue, existing) {
    var base = time + (venue ? '@' + String(venue).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') : ''), id = base, n = 2;
    while ((existing || []).some(function (x) { return x.id === id; })) id = base + '-' + n++;
    return id;
  }
  /** The slot a dated service belongs to. */
  function slotOf(service) { return service ? service.slot || service.time || '' : ''; }
  /** Services in the order they happen: by date, then by time (8am, 10am, 5pm). For .sort(). */
  function byWhen(a, b) { var x = (a && a.date || '') + ' ' + (a && a.time || ''), y = (b && b.date || '') + ' ' + (b && b.time || ''); return x < y ? -1 : x > y ? 1 : 0; }
  /** A service's colours: the look chosen for its regular or special service (Rosters → Services), wherever it is shown. */
  function themeOfService(service, settings) {
    var id = slotOf(service), x = savedSlots(settings).filter(function (y) { return y.id === id; })[0];
    return themeOf(x || { id: id, time: service && service.time, special: service && service.special });
  }
  /* ---------- Holy Communion ---------- */
  var COMMUNION_NAME = /communion|eucharist|lord.?s supper|holy table|chalice/i;
  /** Is this position only needed when there is communion? Its own tick, or (until it is ticked or unticked) its name. */
  function isCommunion(pos) { return !!pos && (typeof pos.communion === 'boolean' ? pos.communion : COMMUNION_NAME.test(pos.name || '')); }
  /** Which weeks of the month a regular service has communion: 'every', or a list of 1–5 and 'last' ([] = never). */
  // Christ Church Howick: communion on the 1st Sunday at 10am, the 2nd Sunday at 8am and 5pm (like DEFAULT_MOODS, until changed)
  var DEFAULT_COMMUNION = { '10:00': [1], '08:00': [2], '17:00': [2] };
  function communionWeeks(slot) {
    var c = slot && (slot.communion != null ? slot.communion : DEFAULT_COMMUNION[slot.id]);
    return c == null || c === 'every' ? 'every' : (Array.isArray(c) ? c.slice() : 'every');
  }
  /** The weeks after tapping one choice ('every', 'never', 1–5 or 'last') → what to save as the slot's `communion`. */
  function toggleCommunionWeek(slot, w) {
    if (w === 'every') return 'every';
    if (w === 'never') return [];
    var now = communionWeeks(slot), list = now === 'every' ? [] : now, k = w === 'last' ? 'last' : +w;
    list = list.indexOf(k) >= 0 ? list.filter(function (x) { return x !== k; }) : list.concat([k]);
    var order = [1, 2, 3, 4, 5, 'last'];
    list.sort(function (a, b) { return order.indexOf(a) - order.indexOf(b); });
    return [1, 2, 3, 4, 5].every(function (x) { return list.indexOf(x) >= 0; }) ? 'every' : list;
  }
  /** Does the usual pattern give communion on this date? (1st Sunday = days 1–7, … ; last = the last one in the month) */
  function communionOnDate(weeks, date) {
    if (weeks === 'every') return true;
    var p = String(date).split('-'), d = +p[2], len = new Date(+p[0], +p[1], 0).getDate();
    return weeks.indexOf(Math.ceil(d / 7)) >= 0 || (weeks.indexOf('last') >= 0 && d + 7 > len);
  }
  /** Is there communion at this dated service? Its own one-off choice first; then its regular service's pattern. Special
   *  services (Good Friday…) have it when their communion positions are switched on, so the pattern doesn't apply to them. */
  function hasCommunion(service, settings) {
    if (!service) return true;
    if (typeof service.communion === 'boolean') return service.communion;
    var id = slotOf(service), x = savedSlots(settings).filter(function (y) { return y.id === id; })[0];
    if (service.special || !x || x.special) return true;
    return communionOnDate(communionWeeks(x), service.date);
  }
  /** What the usual pattern would give, ignoring a one-off change (to show "As usual: …"). */
  function usualCommunion(service, settings) { return hasCommunion(Object.assign({}, service, { communion: null }), settings); }
  /** The next dates (from `from`, yyyy-mm-dd) a regular service has communion, as yyyy-mm-dd (n of them, within a year). */
  function nextCommunions(slot, from, n) {
    var weeks = communionWeeks(slot), out = [], p = String(from).split('-'), d = new Date(+p[0], +p[1] - 1, +p[2]);
    if (weeks !== 'every' && !weeks.length) return out;
    while (d.getDay() !== (slot.day || 0)) d = plus(d, 1);
    for (var i = 0; i < 54 && out.length < (n || 3); i++, d = plus(d, 7)) if (communionOnDate(weeks, ymd(d))) out.push(ymd(d));
    return out;
  }

  var ALL = ['08:00', '10:00', '17:00'], EIGHT = ['08:00'], TEN = ['10:00'], MEMORIAL = ['memorial'];   // memorial and funeral teas: not a Sunday service
  // [department id, department, [position id, position, people needed, services (all when left out), only when there is communion]]
  var DEPARTMENTS = [
    ['dept-operational', 'Service Leading', [['pos-host', 'Host', 1], ['pos-verger', 'Verger', 1], ['pos-preaching', 'Preaching', 1], ['pos-reading', 'Reading', 1], ['pos-prayer', 'Prayer', 1]]],
    ['dept-extra', 'Extra Slot', [['pos-comm-lead', 'Communion – Leading', 1, null, true], ['pos-comm-provide', 'Communion – Providing', 2, null, true], ['pos-interview', 'Interview', 1],
      ['pos-missions', 'Missions', 1], ['pos-doctrine', 'Doctrine Slot', 1]]],
    ['dept-hospitality', 'Hospitality', [['pos-welcoming', 'Welcoming & Service Assistant', 2], ['pos-ushers', 'Ushers', 2], ['pos-tea', 'Tea Duty', 2], ['pos-eats', 'Providing Eats', 1, EIGHT],
      ['pos-collection', 'Collection Servers', 2, TEN], ['pos-servers', 'Communion Servers', 3, TEN, true]]],
    ['dept-music', 'Music', [['pos-singers', 'Singers', 2], ['pos-guitar', 'Guitar', 1], ['pos-bass', 'Bass', 1], ['pos-drums', 'Drums', 1], ['pos-piano', 'Piano', 1], ['pos-recorded', 'Recorded Music', 1],
      ['pos-sound', 'Sound Desk', 1], ['pos-streaming', 'Online Streaming', 1, TEN]]],
    ['dept-teens', 'Teens', [['pos-teens-teacher', 'Teens’ Church Teacher', 1, EIGHT], ['pos-teens-assistant', 'Teens’ Church Assistant', 1, EIGHT]]],
    ['dept-children', 'Children', [['pos-children-teacher', 'Children’s Church Teacher', 1, EIGHT], ['pos-children-assistant', 'Children’s Church Assistant', 1, EIGHT]]],
    ['dept-creche', 'Creche', [['pos-creche', 'Creche Duty', 1, EIGHT]]],
    ['dept-memorial', 'Memorial Service', [['pos-memorial-teas', 'Memorial Teas', 2, MEMORIAL]]]
  ];
  /* The short set behind "Use the starter departments": what nearly every small church has, so a new one doesn't meet a grid
   * full of gaps. Positions are picked from DEPARTMENTS by id (same name and number needed), at every Sunday service: the
   * services and communion ticks there are Christ Church Howick's own. The full set is still what the Elvanto import adds. */
  var STARTER = [['dept-welcome', 'Welcome', ['pos-welcoming', 'pos-ushers']], ['dept-music', 'Music', ['pos-singers', 'pos-piano', 'pos-sound']],
    ['dept-children', 'Children', ['pos-children-teacher', 'pos-children-assistant', 'pos-creche']], ['dept-tea', 'Tea', ['pos-tea', 'pos-eats']]];
  function starterSet() {
    var by = {};
    DEPARTMENTS.forEach(function (d) { d[2].forEach(function (p) { by[p[0]] = p; }); });
    return STARTER.map(function (d) { return [d[0], d[1], d[2].map(function (id) { return [id, by[id][1], by[id][2]]; })]; });
  }
  // Elvanto's names that differ from Church & Trellis's
  // Departments with another name earlier (Church & Trellis) or in Elvanto: their positions go in the same team
  var DEPT_ALIASES = { operational: 'service leading', service: 'service leading' };
  var ALIASES = { guitarists: 'guitar', vocal: 'singers', vocals: 'singers', welcoming: 'welcoming & service assistant', servers: 'communion servers', 'servers (collection & communion)': 'communion servers', 'memorial duties': 'memorial teas' };
  /** The names a department or position had before it was renamed (at most 5, see rename()). */
  function akaOf(x) { return x && Array.isArray(x.aka) ? x.aka : []; }
  function norm(s) { return String(s || '').trim().toLowerCase().replace(/[’']/g, '').replace(/[–-]/g, ' ').replace(/\s+/g, ' '); }
  // Positions that became something else: the old one is renamed, keeping its people and turns (and what is new is added)
  var RENAMED = { 'servers (collection & communion)': 'Communion Servers' };
  /**
   * What to add so the church's departments and positions are all there: teams and positions missing by name are added;
   * a team that already has the department's name is used for it. Nothing is removed; a position in RENAMED is renamed.
   * → { teams: [new teams], positions: [new positions], renames: [{ id, from, to }] }
   */
  function missing(teams, positions, set) {
    var out = { teams: [], positions: [], renames: [] };
    (set || DEPARTMENTS).forEach(function (d) {
      // present when a record has the starter's id, or its name, or (once renamed) its name in aka – the id and the name first
      var sameDept = function (n) { return (DEPT_ALIASES[n] || n) === norm(d[1]); };
      var t = (teams || []).filter(function (x) { return x.id === d[0]; })[0]
        || (teams || []).filter(function (x) { return sameDept(norm(x.name)); })[0]
        || (teams || []).filter(function (x) { return akaOf(x).some(function (a) { return sameDept(norm(a)); }); })[0];
      var fresh = !t, had = out.positions.length;
      if (fresh) t = { id: d[0], name: d[1] };
      d[2].forEach(function (p) {
        var mine = (positions || []).filter(function (x) { return x.teamId === t.id; });
        var have = (positions || []).some(function (x) { return x.id === p[0]; })   // never offer a record whose id exists, wherever it sits now
          || mine.some(function (x) { return norm(x.name) === norm(p[1]) || akaOf(x).some(function (a) { return norm(a) === norm(p[1]); }); });
        var old = !have && mine.filter(function (x) { return norm(RENAMED[norm(x.name)] || '') === norm(p[1]); })[0];
        if (old) { out.renames.push({ id: old.id, from: old.name, to: p[1] }); return; }
        if (!have) out.positions.push(Object.assign({ id: p[0], teamId: t.id, name: p[1], needed: p[2], times: (p[3] || []).slice() }, p[4] ? { communion: true } : {}));   // [] = every service
      });
      if (fresh && out.positions.length > had) out.teams.push(t);   // never an empty department
    });
    return out;
  }
  /** As missing(), for the short starter set. */
  function starter(teams, positions) { return missing(teams, positions, starterSet()); }
  function timeLabel(t, settings) { return slotLabel(t, settings); }
  /** A position by name as Elvanto writes it ("Guitarists", "Communion - Leading") among Church & Trellis's positions. */
  function findPosition(name, positions) {
    var n = norm(name), a = norm(ALIASES[n] || n);
    var list = positions || [], byName = function (v) { return list.filter(function (x) { return norm(x.name) === v; })[0]; },
      byAka = function (v) { return list.filter(function (x) { return akaOf(x).some(function (o) { return norm(o) === v; }); })[0]; };
    return byName(a) || byName(n) || byAka(a) || byAka(n) || null;   // a renamed position is still found by what it used to be called
  }

  /* ---------- renaming (Rosters → Departments → ⋯ → Rename…) ---------- */
  var NAME_MAX = 60, AKA_MAX = 5;
  /**
   * A department or position with a new name. kind: 'department' | 'position'; record: what is saved now; others: the other
   * departments, or the positions (any department: only those in the same department count). Gives back { record } – the whole
   * record to save – or { error } – the reason in plain English, for the person to read (go through T() on a screen).
   * The id and every other box stay as they are. The old name goes into `aka` (at most 5, newest last) so the starter set and the
   * Elvanto import still recognise it; the new name comes out of `aka`. A position first gets its communion tick written down
   * as isCommunion says today, so a new name can never switch communion-only on or off.
   */
  function rename(kind, record, newName, others) {
    var name = String(newName == null ? '' : newName).trim(), isPos = kind === 'position';
    if (!record) return { error: 'Nothing to rename.' };
    if (!name) return { error: 'Type a name.' };
    if (name.length > NAME_MAX) return { error: 'Use ' + NAME_MAX + ' characters or fewer.' };
    if (isPos && name.indexOf(',') >= 0) return { error: 'Use / or & instead of a comma.' };
    if (name === String(record.name || '').trim()) return { error: 'That is already its name.' };
    var clash = (others || []).some(function (x) { return x && x.id !== record.id && (!isPos || x.teamId === record.teamId) && norm(x.name) === norm(name); });
    if (clash) return { error: isPos ? 'This department already has a position with that name.' : 'There is already a department with that name.' };
    var out = Object.assign({}, record);
    if (isPos) out.communion = isCommunion(record);
    var old = String(record.name || '').trim(), aka = akaOf(record).filter(function (a) { return norm(a) !== norm(name) && norm(a) !== norm(old); });
    if (old && norm(old) !== norm(name)) aka.push(old);
    out.name = name;
    out.aka = aka.slice(-AKA_MAX);
    return { record: out };
  }

  /* ---------- special services (Settings → Services that need a roster → Add a special service) ---------- */
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function ymd(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  function plus(d, n) { var x = new Date(d.getFullYear(), d.getMonth(), d.getDate() + n); return x; }
  /** Easter Sunday in a year (Western churches, Gregorian calendar). */
  function easter(y) {
    var a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
    var h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
    var mo = Math.floor((h + l - 7 * m + 114) / 31), da = ((h + l - 7 * m + 114) % 31) + 1;
    return new Date(y, mo - 1, da);
  }
  function nthSunday(y, month, n) { var d = new Date(y, month, 1); while (d.getDay() !== 0) d = plus(d, 1); return plus(d, (n - 1) * 7); }
  /** Services churches hold on special days, with the date in a year where there is one: [{ name, date, when, used }].
   *  used: which churches usually keep it ('' = most churches). Add or change any here; dates are suggestions. */
  function specials(year) {
    var E = easter(year), xmas = new Date(year, 11, 25), advent = plus(xmas, -((xmas.getDay() || 7) + 21));
    var L = [
      ['Advent Sunday', advent, 'Christmas', ''], ['Lessons and Carols', null, 'Christmas', ''], ['Carol service', null, 'Christmas', ''],
      ['Christmas Eve', new Date(year, 11, 24), 'Christmas', ''], ['Midnight Mass / Midnight service', new Date(year, 11, 24), 'Christmas', 'Anglican, Catholic, Lutheran'],
      ['Christmas Day', xmas, 'Christmas', ''], ['Watchnight service', new Date(year, 11, 31), 'Christmas', 'Methodist, Pentecostal and others'],
      ['Covenant service', nthSunday(year, 0, 1), 'Christmas', 'Methodist'], ['Epiphany', new Date(year, 0, 6), 'Christmas', 'Anglican, Catholic, Lutheran'],
      ['Candlemas (the Presentation)', new Date(year, 1, 2), 'Christmas', 'Anglican, Catholic'],
      ['Ash Wednesday', plus(E, -46), 'Lent and Easter', ''], ['Mothering Sunday', plus(E, -21), 'Lent and Easter', 'Anglican (UK and Ireland)'],
      ['Palm Sunday', plus(E, -7), 'Lent and Easter', ''], ['Maundy Thursday', plus(E, -3), 'Lent and Easter', ''], ['Tenebrae', plus(E, -3), 'Lent and Easter', 'Anglican, Catholic, Lutheran'],
      ['Good Friday', plus(E, -2), 'Lent and Easter', ''], ['Stations of the Cross', plus(E, -2), 'Lent and Easter', 'Catholic, Anglican'],
      ['Easter Vigil', plus(E, -1), 'Lent and Easter', 'Anglican, Catholic, Lutheran'], ['Easter Sunrise service', E, 'Lent and Easter', ''], ['Easter Day', E, 'Lent and Easter', ''],
      ['Ascension Day', plus(E, 39), 'Lent and Easter', ''], ['Pentecost (Whitsunday)', plus(E, 49), 'Lent and Easter', ''], ['Trinity Sunday', plus(E, 56), 'Lent and Easter', 'Anglican, Catholic, Lutheran'],
      ['Corpus Christi', plus(E, 60), 'Lent and Easter', 'Catholic'], ['Aldersgate Sunday', new Date(year, 4, 24), 'Through the year', 'Methodist'],
      ['Mother’s Day', nthSunday(year, 4, 2), 'Through the year', ''], ['Father’s Day', nthSunday(year, 5, 3), 'Through the year', ''],
      ['Assumption of Mary', new Date(year, 7, 15), 'Through the year', 'Catholic'], ['Harvest festival / Thanksgiving', null, 'Through the year', ''],
      ['Reformation Sunday', new Date(year, 9, 31), 'Through the year', 'Lutheran, Reformed, Presbyterian'], ['All Saints’ Day', new Date(year, 10, 1), 'Through the year', 'Anglican, Catholic, Lutheran'],
      ['All Souls’ (service of remembrance for the departed)', new Date(year, 10, 2), 'Through the year', 'Anglican, Catholic'], ['Remembrance Sunday', nthSunday(year, 10, 2), 'Through the year', 'UK, Commonwealth'],
      ['Christ the King', plus(advent, -7), 'Through the year', 'Catholic, Anglican, Lutheran'], ['Church anniversary', null, 'Through the year', ''],
      ['Week of Prayer', null, 'Through the year', ''], ['Prayer and fasting', null, 'Through the year', 'Pentecostal and others'], ['Revival meetings', null, 'Through the year', 'Pentecostal, Baptist'],
      ['Baptism service', null, 'Occasions', ''], ['Confirmation', null, 'Occasions', 'Anglican, Catholic, Lutheran, Methodist'], ['Holy Communion / Lord’s Supper', null, 'Occasions', ''],
      ['Induction or ordination', null, 'Occasions', ''], ['Youth Sunday', null, 'Occasions', ''], ['Wedding', null, 'Occasions', ''], ['Funeral', null, 'Occasions', ''], ['Memorial service', null, 'Occasions', '']
    ];
    return L.map(function (x) { return { name: x[0], date: x[1] ? ymd(x[1]) : '', when: x[2], used: x[3] }; });
  }
  /** The next date for a special service (this year's, or next year's once it has passed); '' when it has no fixed day. */
  function specialDate(name, today) {
    var y = +String(today).slice(0, 4), f = function (yr) { return specials(yr).filter(function (x) { return x.name.toLowerCase() === String(name).toLowerCase(); })[0]; };
    var a = f(y); if (!a || !a.date) return '';
    return a.date >= today ? a.date : f(y + 1).date;
  }

  /* ---------- the order of departments (Rosters → Teams → drag) ---------- */
  // Until a church puts its own in order, departments follow the usual running order of a service; others come after them.
  var TEAM_ORDER = ['welcome', 'service leading', 'extra slot', 'hospitality', 'music', 'worship', 'creche', 'children', 'teens', 'technical', 'tech', 'memorial service'];
  function teamRank(t) {
    if (t && typeof t.order === 'number') return t.order;
    // by its name or any name it had before, so a renamed department keeps its place (the earliest known one)
    var names = [t && t.name].concat(akaOf(t)), best = -1;
    names.forEach(function (x) { var n = norm(x); n = DEPT_ALIASES[n] || n; var i = TEAM_ORDER.indexOf(n); if (i >= 0 && (best < 0 || i < best)) best = i; });
    return 1000 + (best < 0 ? TEAM_ORDER.length : best);
  }
  /** The teams in the church's order (stable: teams that tie keep the order they were made in). */
  function orderTeams(teams) {
    return (teams || []).map(function (t, i) { return [t, i]; })
      .sort(function (a, b) { return teamRank(a[0]) - teamRank(b[0]) || a[1] - b[1]; }).map(function (x) { return x[0]; });
  }
  /** Move a team one place up (-1) or down (+1) → every team with its new order number, [{ id, order }]. */
  function moveTeam(teams, id, d) {
    var list = orderTeams(teams), i = list.findIndex(function (t) { return t.id === id; }), j = i + d;
    if (i < 0 || j < 0 || j >= list.length) return [];
    var x = list[i]; list[i] = list[j]; list[j] = x;
    return list.map(function (t, k) { return { id: t.id, order: k }; });
  }
  /** The teams on screen dragged into a new order (their ids). Teams not on screen (another service) keep their places.
   *  → every team with its order number, [{ id, order }]. */
  function arrangeTeams(teams, shown) {
    var list = orderTeams(teams).map(function (t) { return t.id; });
    var want = (shown || []).filter(function (id, i) { return list.indexOf(id) >= 0 && shown.indexOf(id) === i; }), k = 0;
    return list.map(function (id) { return want.indexOf(id) >= 0 ? want[k++] : id; }).map(function (id, i) { return { id: id, order: i }; });
  }
  /* ---------- The order of positions inside a department (positions/{id}.order, set by dragging) ---------- */
  function posRank(p) { return p && typeof p.order === 'number' ? p.order : Infinity; }
  /**
   * The positions with each department's own in the church's order. Only positions of one department ever change places with each
   * other, so a list of every position keeps its shape. One nobody has moved (a new one too) comes after those that were, as it was.
   */
  function orderPositions(positions) {
    var list = positions || [];
    if (!list.some(function (p) { return posRank(p) !== Infinity; })) return list;
    var at = {}, out = list.slice();
    list.forEach(function (p, i) { (at[p.teamId] = at[p.teamId] || []).push(i); });
    Object.keys(at).forEach(function (t) {
      at[t].slice().sort(function (a, b) { var x = posRank(list[a]), y = posRank(list[b]); return x < y ? -1 : x > y ? 1 : a - b; })
        .forEach(function (from, k) { out[at[t][k]] = list[from]; });
    });
    return out;
  }
  /** One department's positions on screen dragged into a new order (their ids). Those not on screen (another service) keep their
   *  places. → every one of the department's positions with its order number, [{ id, order }]. */
  function arrangePositions(positions, shown) {
    var list = orderPositions(positions).map(function (p) { return p.id; });
    var want = (shown || []).filter(function (id, i) { return list.indexOf(id) >= 0 && shown.indexOf(id) === i; }), k = 0;
    return list.map(function (id) { return want.indexOf(id) >= 0 ? want[k++] : id; }).map(function (id, i) { return { id: id, order: i }; });
  }
  /**
   * Fold one team into another (a second Music department into the first): its positions move across, and one with the same
   * name as a position already there is joined to it – its people and their turns on the roster go with them, nobody twice.
   * The department's teams (groups with kind 'lineup') move with it, their seats following any position that was joined, and their names
   * join the remaining department's lineupNames (teams-design.md 2.6). groups, teams: every serving group, and the departments (optional).
   * → { positions: [positions to save], removePositions: [ids], skills: [skills to save], removeSkills: [ids], assignments: [to save],
   *     groups: [teams to save], lineupNames, lineupLeads: the remaining department's names and team leaders (null when no team moved) }
   */
  function mergeTeam(from, to, positions, skills, assignments, groups, teams) {
    var out = { positions: [], removePositions: [], skills: [], removeSkills: [], assignments: [], groups: [], lineupNames: null, lineupLeads: null }, remap = {};
    var theirs = (positions || []).filter(function (p) { return p.teamId === to; });
    // A position that moves across goes after the ones already there: its place in the old department means nothing here
    var last = theirs.reduce(function (n, p) { return typeof p.order === 'number' ? Math.max(n, p.order) : n; }, -1);
    (positions || []).filter(function (p) { return p.teamId === from; }).forEach(function (p) {
      var same = theirs.filter(function (q) { return norm(q.name) === norm(p.name); })[0];
      if (!same) { var over = Object.assign({}, p, { teamId: to }); delete over.order; if (last >= 0) over.order = ++last; out.positions.push(over); return; }
      out.removePositions.push(p.id); remap[p.id] = same.id;
      // Keep the larger number at every service: the usual one, and any service with its own number (neededBy).
      var need = Math.max(p.needed || 1, same.needed || 1), by = {}, slots = {};
      [p, same].forEach(function (q) { Object.keys(q.neededBy || {}).forEach(function (k) { slots[k] = 1; }); });
      Object.keys(slots).forEach(function (k) {
        var at = function (q) { var n = q.neededBy && q.neededBy[k]; return typeof n === 'number' && n >= 1 ? n : (q.needed || 1); };
        var n = Math.max(at(p), at(same)); if (n !== need) by[k] = n;
      });
      var sameBy = JSON.stringify(same.neededBy || {}), newBy = JSON.stringify(by);
      if (need !== (same.needed || 1) || sameBy !== newBy) {
        var keep = Object.assign({}, same, { needed: need }); delete keep.neededBy; if (Object.keys(by).length) keep.neededBy = by;
        out.positions.push(keep);
      }
      (skills || []).filter(function (k) { return k.positionId === p.id; }).forEach(function (k) {
        var has = (skills || []).some(function (x) { return x.positionId === same.id && x.personId === k.personId; });
        if (has) out.removeSkills.push(k.id); else out.skills.push(Object.assign({}, k, { positionId: same.id }));
      });
      (assignments || []).filter(function (a) { return a.positionId === p.id; }).forEach(function (a) { out.assignments.push(Object.assign({}, a, { positionId: same.id })); });
    });
    var moved = (groups || []).filter(function (g) { return g.kind === 'lineup' && g.teamId === from; });
    if (moved.length) {
      var dept = function (id) { return (teams || []).filter(function (t) { return t.id === id; })[0] || {}; };
      var names = Object.assign({}, dept(to).lineupNames || {}), fromNames = dept(from).lineupNames || {}, leads = Object.assign({}, dept(to).lineupLeads || {});
      moved.forEach(function (g) {
        var seen = {};
        out.groups.push(Object.assign({}, g, { teamId: to, seats: (g.seats || []).map(function (st) { return Object.assign({}, st, { p: remap[st.p] || st.p }); })
          .filter(function (st) { var k = st.id + '|' + st.p; if (seen[k]) return false; seen[k] = 1; return true; }) }));
        names[g.id] = fromNames[g.id] || g.name || '';
        if (g.leaderId) leads[g.id] = g.leaderId;
      });
      out.lineupNames = names; out.lineupLeads = leads;
    }
    return out;
  }


  /* ---------- volunteering in plain words (Me, Rosters → Teams, People → Edit volunteering, Serve) ---------- */
  /** How often someone serves: the one list every screen offers (none keeps its own). [saved value, words] */
  var FREQUENCIES = [['weekly', TX('Weekly')], ['fortnightly', TX('Every 2 weeks')], ['monthly', TX('Monthly')], ['quarterly', TX('Quarterly')], ['emergency', TX('Emergency only')]];
  /** The church's usual answer, filled in on every screen until the person chooses another (the Elvanto import uses it too). */
  var USUAL_FREQ = 'fortnightly';   // never change it: it is also what an old record with no "how often" means (per-service-frequency-design.md 2.3)
  /** Where someone joining for the first time starts (the owner may still change it): never more than they can manage; one tap raises it. */
  var JOIN_FREQ = 'monthly';
  /** Values saved by earlier versions: still shown in words, and kept until someone chooses another. */
  var OLD_FREQ = { occasional: TX('Now and then'), 'break': TX('Taking a break') };
  /** Any saved value in words. A missing or unknown one is "Every 2 weeks", which is how auto-fill treats it. */
  function freqShort(f) {
    var x = FREQUENCIES.filter(function (y) { return y[0] === f; })[0];
    return x ? x[1] : OLD_FREQ[f] || FREQUENCIES[1][1];
  }
  /** The choices for a screen: the list, plus the saved value first when it isn't on it (so saving doesn't change it by accident). */
  function freqChoices(current) {
    var on = !current || FREQUENCIES.some(function (y) { return y[0] === current; });
    return on ? FREQUENCIES.slice() : [[current, freqShort(current)]].concat(FREQUENCIES);
  }
  /** The kind of volunteer, for counting: 'weekly', 'monthly' (once a month or less), 'backup' (emergency only) or 'resting' (taking a break).
   *  f: a saved word, or a person's record – then at that service (slot, or its id) on that day. */
  function freqKind(f, slot, day) {
    if (f && typeof f === 'object') f = engine().freqAt(f, (slot && slot.id) || slot || '', day);
    return f === 'emergency' ? 'backup' : f === 'break' ? 'resting' : f === 'monthly' || f === 'occasional' || f === 'quarterly' ? 'monthly' : 'weekly';
  }
  /** The services a position is needed at – always a real list (an empty `times` means every Sunday service). */
  function positionSlots(pos, settings) { return pos ? allSlots(settings).filter(function (x) { return runsAtSlot(pos, x); }) : []; }
  /** The services someone serves at in a position: the position's services, narrowed to the ones they chose (none chosen = all). */
  function skillSlots(skill, pos, settings) {
    var t = (skill && skill.times) || [];
    return positionSlots(pos, settings).filter(function (x) { return !t.length || t.indexOf(x.id) >= 0; });
  }
  /**
   * People grouped by where they serve, for a list such as "who hasn't replied": service → department → position → people.
   * ids: person ids. data: { skills, positions, teams (the departments), settings, nameOf(id) → the name shown (people are sorted by it,
   * so by first name) }. Display only: it reads nothing, and counts nobody twice in the same place.
   * Returns { groups, people, many }:
   *   groups: [{ slot, departments: [{ team, positions: [{ position, ids }] }] }] in service (time) order, regular services first;
   *           then, last, { slot: null, ids } for anyone with no service, department or position ("Not yet placed") – never dropped;
   *   people: how many different people are listed; many: true when someone appears in more than one place.
   */
  function placePeople(ids, data) {
    var d = data || {}, settings = d.settings, nameOf = d.nameOf || function (id) { return String(id); };
    var byName = function (a, b) { var x = nameOf(a), y = nameOf(b); return x < y ? -1 : x > y ? 1 : 0; };
    var posById = {}, rank = {}, slotAt = {};
    (d.positions || []).forEach(function (p) { posById[p.id] = p; });
    orderTeams(d.teams).forEach(function (t, i) { rank[t.id] = i; });
    var slotList = allSlots(settings).map(function (x, i) { return [x, i]; }).sort(function (a, b) {
      return (a[0].special ? 1 : 0) - (b[0].special ? 1 : 0) || (a[0].time < b[0].time ? -1 : a[0].time > b[0].time ? 1 : 0) || a[1] - b[1];
    }).map(function (x) { return x[0]; });
    slotList.forEach(function (x) { slotAt[x.id] = x; });
    var cells = {}, loose = [], seen = {}, places = 0, placed = 0;
    (ids || []).forEach(function (id) {
      if (!id || seen[id]) return; seen[id] = 1;
      var here = 0;
      (d.skills || []).forEach(function (k) {
        var p = k.personId === id ? posById[k.positionId] : null;
        if (!p || rank[p.teamId] === undefined) return;
        skillSlots(k, p, settings).forEach(function (x) {
          var a = (cells[x.id] = cells[x.id] || {}), b = (a[p.teamId] = a[p.teamId] || {}), c = (b[p.id] = b[p.id] || []);
          if (c.indexOf(id) < 0) { c.push(id); here++; }
        });
      });
      if (here) { placed++; places += here; } else loose.push(id);
    });
    var groups = slotList.filter(function (x) { return cells[x.id]; }).map(function (x) {
      var depts = Object.keys(cells[x.id]).sort(function (a, b) { return rank[a] - rank[b]; }).map(function (tid) {
        var team = (d.teams || []).filter(function (t) { return t.id === tid; })[0];
        return { team: team, positions: Object.keys(cells[x.id][tid]).map(function (pid) { return posById[pid]; }).sort(function (a, b) {
          var m = posRank(a), n = posRank(b), p = String(a.name || '').toLowerCase(), q = String(b.name || '').toLowerCase();   // the church's order, else by name
          return m < n ? -1 : m > n ? 1 : p < q ? -1 : p > q ? 1 : 0;
        }).map(function (p) { return { position: p, ids: cells[x.id][tid][p.id].slice().sort(byName) }; }) };
      });
      return { slot: slotAt[x.id], departments: depts };
    });
    if (loose.length) groups.push({ slot: null, ids: loose.sort(byName) });
    return { groups: groups, people: placed + loose.length, many: places > placed };
  }
  /** Does this volunteer serve in their position at that service? */
  function servesAt(skill, pos, slot) { var t = (skill && skill.times) || []; return !!pos && runsAtSlot(pos, slot) && (!t.length || t.indexOf(slot.id) >= 0); }
  /** Who can fill a position, counted by how often: { all, weekly, monthly, backup, resting } – at one service, by their "how often" there; or
   *  at any when slot is empty, by the most often they serve at one. day: so a break that has ended isn't counted as one. */
  function fillCount(skills, pos, slot, day) {
    var out = { all: 0, weekly: 0, monthly: 0, backup: 0, resting: 0 };
    (skills || []).forEach(function (k) {
      if (!pos || k.positionId !== pos.id || (slot && !servesAt(k, pos, slot))) return;
      var kinds = slot ? [freqKind(k, slot, day)] : engine().freqsOf(k, pos, day).map(function (f) { return freqKind(f); });
      out.all++; out[['weekly', 'monthly', 'backup', 'resting'].filter(function (x) { return kinds.indexOf(x) >= 0; })[0]]++;
    });
    return out;
  }

  /* ---------- "how often" at each service (docs/architecture/handover/per-service-frequency-design.md) ----------
   * A record (skills/{person_position}): frequency and times as always; at = { service: how often } for a service with its own; pause =
   * { service or '*': last day, or '' for no end } for a break. Everything with no line in `at` is one shared group, "at whichever service
   * suits" – which is all an old record is. No record is ever rewritten just to bring it up to date. */
  /** From most to least often (occasional: an older value). */
  var OFTEN = ['weekly', 'fortnightly', 'monthly', 'occasional', 'quarterly', 'emergency'];
  function sure(f) { return OFTEN.indexOf(f) >= 0 ? f : USUAL_FREQ; }   // missing or unknown reads as "Every 2 weeks", as auto-fill treats it
  /** The least often of some words. */
  function rarest(words) { return words.slice().sort(function (a, b) { return OFTEN.indexOf(b) - OFTEN.indexOf(a); })[0]; }
  /** "8am", "8am or 10am", "8am, 10am or 5pm". */
  function anyOf(words) { return words.length < 2 ? words.join('') : T('{list} or {last}', { list: words.slice(0, -1).join(', '), last: words[words.length - 1] }); }
  /**
   * What a person's record for one position means on a day (section 2.1), for a screen:
   * { served: [service ids they serve at], commits: [{ slot (the service with its own "how often", or '' for the shared group), slots: [service
   *   ids, those on a break left out], frequency }], breaks: [{ slot (a service, or '*' for the whole position), until: last day or '' }],
   *   lines: the same in plain words, one for each commitment and break: "Monthly, at 8am or 10am", "Taking a break from 10am until …" }.
   * A break of the whole position is the only line there is. day: today (a break whose last day has passed is over; without it, it still
   * shows). fmt: how a date is written (default yyyy-mm-dd). Nothing is changed.
   */
  function choice(skill, pos, settings, day, fmt) {
    var out = { served: [], commits: [], breaks: [], lines: [] }; if (!skill) return out;
    var E = engine(), date = fmt || function (d) { return d; }, name = function (id) { return slotLabel(id, settings); }, pause = skill.pause || {}, by = {};
    var over = function (key) { return !!pause[key] && !!day && day > pause[key]; };
    out.served = skillSlots(skill, pos, settings).map(function (x) { return x.id; });
    var whole = skill.frequency === 'break' ? '' : '*' in pause && !over('*') ? pause['*'] || '' : null;
    if (whole !== null) out.breaks.push({ slot: '*', until: whole });
    out.served.forEach(function (id) {
      if (whole === null && id in pause && !over(id)) { out.breaks.push({ slot: id, until: pause[id] || '' }); return; }
      if (whole !== null) return;
      var key = E.commitOf(skill, id), c = by[key];
      if (!c) { c = by[key] = { slot: E.commitOf(skill, '') === key ? '' : id, slots: [], frequency: E.freqAt(skill, id, day) || USUAL_FREQ }; out.commits.push(c); }
      c.slots.push(id);
    });
    if (whole === null && !out.served.length) out.commits.push({ slot: '', slots: [], frequency: E.freqAt(skill, '', day) || USUAL_FREQ });   // the position runs nowhere now
    out.lines = out.commits.map(function (c) {
      var how = T(freqShort(c.frequency)); return c.slots.length ? T('{how}, at {services}', { how: how, services: anyOf(c.slots.map(name)) }) : how;
    }).concat(out.breaks.map(function (b) {
      if (b.slot === '*') return b.until ? T('Taking a break until {date}', { date: date(b.until) }) : T('Taking a break');
      return b.until ? T('Taking a break from {service} until {date}', { service: name(b.slot), date: date(b.until) }) : T('Taking a break from {service}', { service: name(b.slot) });
    }));
    return out;
  }
  /** One person's place in a position in a few words, for a list that shows the services beside it: "Every 2 weeks" for a record with one
   *  "how often" and no break, otherwise every line of choice(). */
  function shortly(skill, pos, settings, day, fmt) {
    if (!skill) return '';
    var c = skill.at || skill.pause ? choice(skill, pos, settings, day, fmt) : null;
    return c && (c.breaks.length || c.commits.length > 1 || (c.commits[0] || {}).slot) ? c.lines.join(' · ') : T(freqShort(skill.frequency));
  }
  /** Is the whole position on a break on this day (the old word "break" too)? { until } – the last day, or '' – or null. */
  function wholeBreak(skill, day) {
    if (!skill) return null;
    if (skill.frequency === 'break') return { until: '' };
    var p = skill.pause || {}; return '*' in p && !(p['*'] && day && day > p['*']) ? { until: p['*'] || '' } : null;
  }
  /**
   * The record as it should be saved (section 2.3) – a copy; every write of a person's choice goes through it. Drops a line in `at` or
   * `pause` for a service they don't serve at, and a break whose last day has passed; no empty at or pause; with any line in `at`, writes
   * times in full (so a service the church adds later doesn't slip in); when every service has its own line, frequency is the least often of
   * them and of the word already on the record (all an older copy of the app reads; the word on the record too, so that dropping a service
   * can never raise it – a person may serve less by their own write, never more: eases). Never writes frequency '' or 'break': a missing one is "Every 2 weeks", which is what it has
   * always meant, and an old break becomes a break of the whole position with no end. pos and settings: needed to write times in full.
   */
  function tidy(skill, pos, settings, today) {
    var k = Object.assign({}, skill), at = Object.assign({}, k.at), pause = Object.assign({}, k.pause), times = (k.times || []).slice();
    if (Object.keys(at).length && !times.length) times = positionSlots(pos, settings).map(function (x) { return x.id; });
    var gone = function (id) { return times.length > 0 && times.indexOf(id) < 0; };
    Object.keys(at).forEach(function (id) {
      if (at[id] === 'break') { if (!(id in pause)) pause[id] = ''; delete at[id]; }
      else if (!at[id] || gone(id)) delete at[id];
      else at[id] = sure(at[id]);
    });
    Object.keys(pause).forEach(function (id) { if ((id !== '*' && gone(id)) || (pause[id] && today && pause[id] < today)) delete pause[id]; });
    if (k.frequency === 'break' && !('*' in pause)) pause['*'] = '';
    k.frequency = sure(k.frequency);
    if (Object.keys(at).length) {
      k.times = times;
      if (times.length && times.every(function (id) { return id in at; })) k.frequency = rarest(times.map(function (id) { return at[id]; }).concat([k.frequency]));
      k.at = at;
    } else { k.times = (k.times || []).slice(); delete k.at; }
    if (Object.keys(pause).length) k.pause = pause; else delete k.pause;
    return k;
  }
  /**
   * The record after a yes to a request to change (section 8.2) – a copy, with only what was asked changed and everything else as it is now
   * (the person may have served less somewhere else while it waited). request.slot: the service it is about, or 'any' for the shared group;
   * request.frequency: what is asked for there ('' with a service: serve there too, at whichever suits). A request with no slot is from an
   * older app: the whole of frequency and times, as it was always answered – but a break it asks for is kept as a break of the position, so
   * how often they serve isn't lost (split sends one with no slot too, for a record that still has the old word "break"; it may carry at).
   * null for a request to stop, or with no record. Save it through tidy.
   */
  function applyChange(record, pos, request) {
    var q = request || {}; if (!record || q.kind === 'stop') return null;
    var k = Object.assign({}, record), slot = q.slot || '', on = {};
    if (q.frequency === 'break') { on[slot && slot !== 'any' ? slot : '*'] = ''; k.pause = Object.assign({}, k.pause, on); return k; }
    if (!slot) {
      k.frequency = q.frequency || k.frequency; if (q.times) k.times = q.times.slice();
      if (q.at && Object.keys(q.at).length) k.at = Object.assign({}, q.at); else delete k.at;   // the whole choice: one answer for every service, unless it says otherwise
      return k;
    }
    if (slot === 'any') { if (q.frequency) k.frequency = q.frequency; return k; }
    var at = Object.assign({}, k.at), times = (k.times || []).slice();
    if (times.length && times.indexOf(slot) < 0) times.push(slot);
    if (!times.length && pos && (pos.times || []).indexOf(slot) >= 0) times = pos.times.slice();   // every service the position runs at, by name (tidy does it for one that runs at them all)
    if (q.frequency) at[slot] = q.frequency; else delete at[slot];
    k.times = times;
    if (Object.keys(at).length) k.at = at; else delete k.at;
    return k;
  }

  /* How rare each word is, exactly as firestore.rules ranks() has it: '' (an older record or request with no word) is "Every 2 weeks", and
   * the old "break" is the rarest. A word that is not here is refused there, and false here. */
  var RANK = { '': 2, weekly: 1, fortnightly: 2, monthly: 3, occasional: 4, quarterly: 5, emergency: 6, 'break': 7 };
  function rank(f) { return typeof f === 'string' && Object.prototype.hasOwnProperty.call(RANK, f) ? RANK[f] : NaN; }
  function rarer(now, was) { return rank(now) >= rank(was); }   // NaN: never
  /**
   * Does this change serve no more than before? The same answer as the rule `eases` in firestore.rules, which decides whether someone may save
   * it themselves on a position where someone looks first (tests/fixtures/serving-less.js runs against both – change them together):
   * the shared "how often" is no more often; no service is added (and a list never becomes "every service"); no service gets a line of its own
   * in `at`; no line there is more often than it was; and a service that loses its line and is still served joins the others only when their
   * word is no more often than its line was (so no service ever becomes more often without a yes). Breaks are free: taking one is less, ending one only restores what was agreed.
   */
  function eases(now, was) {
    var a = (now && now.at) || {}, b = (was && was.at) || {}, t = (was && was.times) || [], n = (now && now.times) || [];
    var word = function (r) { return r.frequency === undefined ? USUAL_FREQ : r.frequency; };
    if (!now || !was || !rarer(word(now), word(was))) return false;
    if (t.length && !(n.length && n.every(function (id) { return t.indexOf(id) >= 0; }))) return false;
    return Object.keys(a).every(function (id) { return id in b && rarer(a[id], b[id]); })
      && Object.keys(b).every(function (id) { return id in a || (n.length > 0 && n.indexOf(id) < 0) || rarer(word(now), b[id]); });
  }
  /**
   * A new choice, cut in two: what may be saved at once and what needs a yes (section 8.1). record: as it is now; wanted: { frequency, times,
   * at } – the whole choice as the person now wants it – and pause, only when the breaks change too. open: anyone may join this position, so
   * all of it is saved. Returns
   *   save: the tidied record to save now, or null;
   *   ask: one request for each service, [{ slot, frequency }] – slot 'any' is the shared group (never when there is none: it would do
   *     nothing), frequency '' is "there too, at whichever suits" (also for a service with its own "how often" that is to join the others:
   *     the yes takes its line away);
   *   touched: the slots this choice changes.
   * Nothing to do: save null and ask []. Three cases are one request for the whole choice, with no slot ({ slot: '', frequency, times, at }):
   * a record with the old word "break" or an unknown one, which nobody may ease themselves (firestore.rules); a swap of every service
   * they have for others, because a record can't say "no service"; and two or more services that are to share one "how often" when no
   * service shares it yet – asked for one by one each would get its own, which together is more than was asked for.
   * A service that loses its own "how often" and is still wanted joins the others now only when their word, as saved now, is no more often
   * than its own was. Otherwise its line stays for now, and is part of what is asked for: no service becomes more often without a yes.
   */
  function split(record, pos, settings, wanted, today, open) {
    var out = { save: null, ask: [], touched: [] }, w = wanted || {}; if (!record) return out;
    var all = positionSlots(pos, settings).map(function (x) { return x.id; });
    var full = function (t) { var here = (t || []).filter(function (id) { return all.indexOf(id) >= 0; }); return here.length ? here : t && t.length ? t.slice() : all.slice(); };
    var line = function (r, id) { return (r.at || {})[id] || ''; }, was = tidy(record, pos, settings, today);
    var want = tidy(Object.assign({}, was, { frequency: w.frequency || was.frequency, times: (w.times || []).slice(), at: Object.assign({}, w.at) }, w.pause ? { pause: Object.assign({}, w.pause) } : {}), pos, settings, today);
    var wt = full(want.times), rt = full(was.times), shared = wt.some(function (id) { return !line(want, id); });
    if (!want.times.length && was.times.length) want.times = wt.slice();   // a list never becomes "every service": the same services, by name
    wt.concat(rt).forEach(function (id) {
      if (out.touched.indexOf(id) < 0 && ((wt.indexOf(id) >= 0) !== (rt.indexOf(id) >= 0) || line(want, id) !== line(was, id))) out.touched.push(id);
    });
    if (shared && want.frequency !== was.frequency) out.touched.push('any');
    var word = record.frequency === undefined ? USUAL_FREQ : record.frequency, old = word === 'break' || isNaN(rank(word));
    if (!out.touched.length && !old && same({ pause: want.pause }, { pause: was.pause })) return out;
    if (open || (!old && eases(want, record))) { out.save = want; return out; }
    if (old || !wt.some(function (id) { return rt.indexOf(id) >= 0; })) {
      out.ask.push({ slot: '', frequency: want.frequency, times: want.times.slice() });
      if (want.at) out.ask[0].at = want.at;
      return out;
    }
    // Everything in the new choice that is less goes into `less`; the rest is asked for, service by service
    var less = Object.assign({}, was, { at: Object.assign({}, was.at), times: rt.filter(function (id) { return wt.indexOf(id) >= 0; }), pause: want.pause }), extra = [];
    var more = shared && !rarer(want.frequency, was.frequency), others = shared && !more ? want.frequency : was.frequency;   // the word the others are saved with now
    wt.forEach(function (id) {
      var f = line(want, id), here = rt.indexOf(id) >= 0;
      if (f && f === line(was, id)) return;
      if (f && here && line(was, id) && rarer(f, line(was, id))) less.at[id] = f;
      else if (f) out.ask.push({ slot: id, frequency: f });
      else if (!here || !rarer(others, line(was, id) || others)) extra.push(id);   // a new service, or one whose own line was less often than the others: with a yes
      else delete less.at[id];   // it joins the others
    });
    if (!was.times.length && less.times.length === rt.length && !Object.keys(less.at).length) less.times = [];
    less.frequency = others;
    less = tidy(less, pos, settings, today);
    var group = full(less.times).some(function (id) { return !line(less, id) && !line(want, id); });   // someone to share with, also after a yes to the rest
    if (more && group) out.ask.push({ slot: 'any', frequency: want.frequency });
    if (!group && extra.length > 1) { out.ask = [{ slot: '', frequency: want.frequency, times: want.times.slice() }]; if (want.at) out.ask[0].at = want.at; }
    else extra.forEach(function (id) { out.ask.push({ slot: id, frequency: group ? '' : want.frequency }); });
    if (eases(less, record) && !same(less, was)) out.save = less;
    return out;
  }
  function same(a, b) {   // the same choice (the order of services and lines doesn't matter)
    var flat = function (r) { var m = function (x) { return Object.keys(x || {}).sort().map(function (k) { return k + '=' + x[k]; }).join(); }; return [r.frequency, (r.times || []).slice().sort().join(), m(r.at), m(r.pause)].join('|'); };
    return flat(a) === flat(b);
  }

  /* ---------- the Serve page: a card per role (docs/ROSTERING-PLAN.md "Me and Serve") ---------- */
  /** The word kept in a role's `requirements` for the check that comes first. */
  var CHECK = 'child-protection';
  /** Open: offering puts the person on the team at once. Anything else (also a role nobody has set) asks first. */
  function isOpenRole(pos) { return !!pos && pos.signup === 'open'; }
  function needsCheck(pos) { return !!pos && (pos.requirements || []).indexOf(CHECK) >= 0; }
  /** A role's requirements after ticking or unticking the child-protection check (anything else on the list stays). */
  function withCheck(pos, on) { var r = ((pos && pos.requirements) || []).filter(function (x) { return x !== CHECK; }); return on ? r.concat([CHECK]) : r; }
  /** A role open to all can't also need a check first: it asks first instead. */
  function joinMode(pos) { return isOpenRole(pos) && !needsCheck(pos) ? 'open' : 'approval'; }
  /**
   * The Serve page's cards, in the church's team order: one per role that is used at some service, the ones I'm already in too.
   * d = { teams, positions, skills (mine), offers (mine), settings }
   * → [{ pos, team, slots, open, check, communion, special, mine (my record for a role I'm in, or null),
   *      asked (my offer, or null; for a role I'm in, only one that is still waiting) }]
   */
  function serveCards(d) {
    var out = [];
    orderTeams(d.teams).forEach(function (t) {
      (d.positions || []).filter(function (p) { return p.teamId === t.id; }).forEach(function (p) {
        var at = positionSlots(p, d.settings);
        if (!at.length) return;
        var mine = (d.skills || []).filter(function (k) { return k.positionId === p.id; })[0] || null;
        out.push({ pos: p, team: t, slots: at, open: joinMode(p) === 'open', check: needsCheck(p), communion: isCommunion(p),
          special: at.every(function (x) { return x.special; }), mine: mine,
          asked: (d.offers || []).filter(function (o) { return o.positionId === p.id && (!mine || o.status === 'waiting'); })[0] || null });
      });
    });
    return out;
  }
  /** The services an answer means: [] when it is all of the role's services (as skills and offers keep it). */
  function timesFor(chosen, slotsOfRole) {
    var c = Array.isArray(chosen) ? chosen : chosen ? [chosen] : [], all = (slotsOfRole || []).map(function (x) { return x.id; });
    c = c.filter(function (id) { return all.indexOf(id) >= 0; });
    return all.length < 2 || !c.length || c.length === all.length ? [] : c;
  }

  /* ---------- after joining a team: a welcome with three things to do ---------- */
  var WELCOME = [TX('Add any days you’re away.'), TX('Answer your requests with Yes or I can’t make it.'), TX('Ask your department leader what to expect on your first Sunday.')];
  /** Who a trainee is learning with: someone else in the same role at the same service who isn't learning.
   *  turn = their own; others = [{ personId, positionId, trainee }] at that service → a person id, or ''. */
  function learningWith(turn, others) {
    if (!turn || !turn.trainee) return '';
    var x = (others || []).filter(function (a) { return a.positionId === turn.positionId && a.personId !== turn.personId && !a.trainee && a.status !== 'declined'; })[0];
    return x ? x.personId : '';
  }

  return { FREQUENCIES: FREQUENCIES, USUAL_FREQ: USUAL_FREQ, JOIN_FREQ: JOIN_FREQ, choice: choice, shortly: shortly, wholeBreak: wholeBreak, tidy: tidy, applyChange: applyChange, eases: eases, split: split, same: same, rarest: rarest, freqChoices: freqChoices, CHECK: CHECK, isOpenRole: isOpenRole, needsCheck: needsCheck, withCheck: withCheck, joinMode: joinMode,
    serveCards: serveCards, timesFor: timesFor, WELCOME: WELCOME, learningWith: learningWith,
    freqShort: freqShort, freqKind: freqKind, positionSlots: positionSlots, skillSlots: skillSlots, placePeople: placePeople, servesAt: servesAt, fillCount: fillCount,
    orderTeams: orderTeams, moveTeam: moveTeam, arrangeTeams: arrangeTeams, orderPositions: orderPositions, arrangePositions: arrangePositions, mergeTeam: mergeTeam, TIMES: TIMES, DEFAULT_SLOTS: DEFAULT_SLOTS, DEFAULT_SPECIALS: DEFAULT_SPECIALS, THEMES: THEMES, MOODS: MOODS, savedSlots: savedSlots, allSlots: allSlots,
    specialSlots: specialSlots, addSpecialSlot: addSpecialSlot, removeSlot: removeSlot, findSpecial: findSpecial, themeOf: themeOf, moodsOf: moodsOf,
    runsAtSlot: runsAtSlot, toggleTimes: toggleTimes, structure: structure, updateSlot: updateSlot, DEPARTMENTS: DEPARTMENTS, missing: missing, starter: starter, timeLabel: timeLabel, findPosition: findPosition, rename: rename, NAME_MAX: NAME_MAX, teamRank: teamRank,
    isCommunion: isCommunion, communionWeeks: communionWeeks, toggleCommunionWeek: toggleCommunionWeek, communionOnDate: communionOnDate, hasCommunion: hasCommunion,
    usualCommunion: usualCommunion, nextCommunions: nextCommunions,
    slots: slots, slotLabel: slotLabel, newSlotId: newSlotId, slotOf: slotOf, byWhen: byWhen, themeOfService: themeOfService, easter: function (y) { return ymd(easter(y)); }, specials: specials, specialDate: specialDate };
})();
if (typeof module !== 'undefined') module.exports = Serving;
