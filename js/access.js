/*
 * Church & Trellis – who can see what, and what each kind of person can do: the one place.
 *
 * Before this file the same lists were kept in several places (js/app.js, js/messages.js, js/mod-settings.js,
 * js/people/core.js, js/store.js). They are all here now, and those files read them from Access.
 * The database rules (firestore.rules) and their copy for the browser test (tests/fake-firebase.js) can't load a
 * JavaScript file, so tests/access.test.js checks that their lists still match the ones here.
 *
 * Kinds of person (KINDS): the five kinds of app access (ROLES) – with Basic access split into Church Partners and
 * attendees, decided by the person's category – plus jobs a person has in one part of the app (JOBS, e.g. keepers).
 *
 * A NEW PART OF THE APP plugs in here, with one entry in PARTS: its permission names (who has each by default) and the
 * jobs in it – instead of keeping its own access settings. Hub.can('<part>.<what>') then answers for it.
 * A part marked `soon` is a placeholder: named, with its permissions, rules section and words ready, but not built and not
 * shown to anyone yet. Remove `soon` when the part is built (the Community board and the Marketplace were built in 0.97.0).
 *
 * Pure: no DOM, no Store. Tested with node: tests/access.test.js.
 */
var Access = (function () {
  'use strict';
  var TX = function (s) { return s; };   // a text kept in a list, translated where it is shown (the language test checks it)

  /* ---------- the five kinds of app access (roles/{email}.role; firestore.rules isRole) ---------- */
  // label: as shown; can: one line for Settings → Who can see what; perms: what the screens allow ('*' = everything,
  // except RESTRICTED below).
  var ROLES = {
    admin: { label: 'Administrator', can: TX('Everything, including Privacy, Import and Settings – except pastoral and medical notes'), perms: ['*'] },
    pastor: { label: 'Pastor', can: TX('People, households, pastoral notes, children'), perms: ['people.view', 'people.edit', 'notes', 'children', 'rosters.view', 'care.view'] },
    rosters: { label: 'Roster coordinator', can: TX('Rosters and teams; names and contact details only'), perms: ['people.basic', 'rosters.manage', 'rosters.view'] },
    kids: { label: 'Children’s ministry', can: TX('Children, guardians and medical notes'), perms: ['people.basic', 'children', 'medical', 'rosters.view'] },
    member: { label: 'Basic access', can: TX('Their own details, serving and leave; the church directory'), perms: [] },
    none: { label: 'No access (can’t sign in)', can: TX('Can’t sign in (kept on the church records only)'), perms: [] }
  };
  /** The roles stored on an access-list entry, in order (firestore.rules okRoles). */
  var ROLE_IDS = ['admin', 'pastor', 'rosters', 'kids', 'member'];
  /** The roles that are on the staff (firestore.rules staff()). */
  var STAFF_ROLES = ['admin', 'pastor', 'rosters', 'kids'];
  /** POPIA: children's medical notes are for Children's ministry only and pastoral notes for Pastors only –
   *  not even Administrators see them (the database rules enforce the same). */
  var RESTRICTED = ['medical', 'notes'];

  /** Kinds of person, as Settings and the parts below speak of them. Basic access is two kinds: Church Partners (and staff,
   *  by their category) and attendees (everyone else on Basic access). */
  var KINDS = ['admin', 'pastor', 'rosters', 'kids', 'partner', 'attendee'];
  /** Everyone who signs in except attendees, and everyone. */
  var NOT_ATTENDEES = ['admin', 'pastor', 'rosters', 'kids', 'partner'], EVERYONE = KINDS.slice();
  /** The kind of person: a role, or for Basic access 'partner' / 'attendee'. */
  function kindOf(role, attendee) { return STAFF_ROLES.indexOf(role) >= 0 ? role : attendee ? 'attendee' : 'partner'; }

  /* ---------- What Pastors can do (Settings; settings.pastorCan, and the Senior Pastor's settings.seniorCan) ---------- */
  // Each tick: [id, what it allows, the screen permissions it adds]. Church & Trellis copies the ticks onto each Pastor's
  // access-list entry ("can"), and firestore.rules checks them there with may('<id>').
  var ABILITIES = [
    ['settings', TX('Change the church’s settings'), ['settings.manage']],
    ['access', TX('Give and take away app access (Basic access, Roster coordinator, Children’s ministry)'), ['access.manage']],
    ['people', TX('Check changes members ask for, move people to the Bin and restore them'), ['people.delete', 'people.changes']],
    ['idnumbers', TX('See and change ID numbers'), ['idnumbers']],
    ['leave', TX('Approve leave, book leave for others and change the leave settings'), ['leave.manage']],
    ['rosters', TX('Manage rosters, teams and services'), ['rosters.manage']],
    ['privacy', TX('Privacy: requests, breaches, the audit log, exporting someone’s data'), ['privacy.manage']],
    ['import', TX('Import from Elvanto and Leave Manager, and the Elvanto robot'), ['import.manage']],
    ['words', TX('Approve better wording in every language'), ['words.manage']]
  ];
  function abilityIds() { return ABILITIES.map(function (a) { return a[0]; }); }
  /** Ticks only the Senior Pastor (Rector) may have. Leave (decided 4 Dec 2026): everyone's leave is for Administrators and the
   *  Rector only, so other Pastors never manage it, even if the tick was saved for them before (firestore.rules leaveMay). */
  var SENIOR_ONLY = ['leave'];
  /** The ticks of one Pastor: the Senior Pastor's own (seniorCan) once one is chosen, otherwise the other Pastors' (pastorCan,
   *  without the Senior Pastor's own ticks). Sorted. */
  function pastorTicks(settings, pid) {
    var st = settings || {}, senior = !!pid && !!st.seniorPastorId && st.seniorPastorId === pid;
    return ((senior ? st.seniorCan : st.pastorCan) || []).filter(function (x) { return senior || SENIOR_ONLY.indexOf(x) < 0; }).sort();
  }
  /** What a new church's Pastors start with (D5, 21 Dec 2026): making rosters, no more than the roster team has. An Administrator can untick it. */
  var START_TICKS = ['rosters'];
  /**
   * The ticks to save for a church whose Pastors have none chosen yet, or null when there is nothing to save. They are saved in the settings
   * like any other tick, never only assumed here: the database rules read them from each Pastor's own access entry, which Church & Trellis
   * writes from the saved ticks, so the screen and the rules always say the same. Never for a church that has saved its ticks (an empty list
   * is saved too), nor for one that already has a Pastor: nobody gains a right without an Administrator choosing it.
   */
  function startTicks(settings, people) {
    var st = settings || {};
    if (st.pastorCan !== undefined || st.seniorCan !== undefined || st.seniorPastorId) return null;
    return (people || []).some(function (p) { return !!p && p.appRole === 'pastor'; }) ? null : START_TICKS.slice();
  }
  /** The screen permissions those ticks give. */
  function abilityPerms(ticks) {
    var out = [];
    ABILITIES.forEach(function (a) { if ((ticks || []).indexOf(a[0]) >= 0) out = out.concat(a[2]); });
    return out;
  }

  /* ---------- Attendees (Settings → Attendees; settings.attendeeCan) ---------- */
  // What people on Basic access who aren't Church Partners (or staff) may see and do. [id, what, more]
  var ATTENDEE_ROWS = [
    ['names', TX('See the names of Church Partners'), TX('Names only, on the People page – no photos, phone numbers or addresses.')],
    ['directory', TX('See the church directory'), TX('As Church Partners see it: photos and the contact details people agreed to share.')],
    ['write', TX('Write to the Office, the ministers and their Midweek Group leaders'), TX('A message to one of them. They can also reply to a minister.')],
    ['reply', TX('Reply to any message sent to them'), TX('Otherwise they only read the messages the church sends them.')],
    ['board', TX('See the Community board'), TX('Approved notices only. They can read them, but not pin or report one.')]
  ];
  var ATTENDEE_OPTIONS = ATTENDEE_ROWS.map(function (r) { return r[0]; });
  /** When the church hasn't chosen: Church Partners' names, and writing to the Office, the ministers and Midweek Group leaders. */
  var ATTENDEE_CAN = ['names', 'write'];
  function attendeeCan(settings) { var c = (settings || {}).attendeeCan; return Array.isArray(c) ? c.filter(function (x) { return ATTENDEE_OPTIONS.indexOf(x) >= 0; }) : ATTENDEE_CAN.slice(); }

  /* ---------- Who can see what (Settings: contact details and Care Groups; settings.seeOthers, seeCare, seeCareOwn) ---------- */
  // The kinds of access whose view of other people Settings chooses (Administrators and Pastors always see everything).
  var TIERS = [['member', TX('Church Partners')], ['rosters', TX('Roster coordinator')], ['kids', TX('Children’s ministry')]];
  /** May this role see all the Care Groups (settings.seeCare), or – Church Partners – their own group (seeCareOwn, on unless switched off)? */
  function seesCare(settings, role) {
    var st = settings || {};
    return (st.seeCare || []).indexOf(role) >= 0 || (role === 'member' && st.seeCareOwn !== false);
  }
  /** May this person read everyone's volunteering (15 Dec 2026)? The Rector (Senior Pastor) reads it and only reads it:
   *  offers to serve or stop, who was asked to take someone's place, who is serving at each service, the days-away asks and
   *  each team's list (firestore.rules teamPools, serveSwaps, crews, awayAsks, serveOffers). Changing any of it stays with
   *  the roster team ('rosters.manage'), so this never grants a write. Other Pastors and Children's ministry are unchanged. */
  function seesVolunteers(settings, role, id) {
    var st = settings || {};
    return role === 'pastor' && !!id && !!st.seniorPastorId && st.seniorPastorId === id;
  }

  /* ---------- jobs in one part of the app ---------- */
  // A job is given to chosen people (by person id), not to a kind of access. Settings keeps who has it, per part:
  // settings.<key>.<part> = [person ids]. Until the church chooses, `defaults` decides.
  var JOBS = {
    // Keepers check notices and listings before anyone else sees them (docs/COMMUNITY-PLAN.md, "Keepers"). Decided
    // 19 Nov 2026: at first the pastors, the Administrators and the church secretary (the extra person who hears about
    // roster replies, settings.rosterExtra); the Administrator can add or remove keepers. A keeper must be a Church
    // Partner or on the staff.
    keepers: { key: 'keepers', label: TX('Keepers'), one: TX('Keeper'), parts: ['board', 'market'],
      defaults: function (st, people) {
        return people.filter(function (p) { return p.appRole === 'admin' || p.appRole === 'pastor'; }).map(function (p) { return p.id; })
          .concat(st.rosterExtra || []);
      } },
    // Event organisers put events up, see who's coming and write to them (docs/COMMUNITY-PLAN.md part 1). Until the church
    // chooses: the Administrators, the Pastors and the church secretary (the Office), as for keepers.
    organisers: { key: 'organisers', label: TX('Event organisers'), one: TX('Event organiser'), parts: ['events'],
      defaults: function (st, people) {
        return people.filter(function (p) { return p.appRole === 'admin' || p.appRole === 'pastor'; }).map(function (p) { return p.id; })
          .concat(st.rosterExtra || []);
      } },
    // Petty cash Keepers approve spends, top up tins, move cash between tins (stage 3; someone else approves) and pay people back (docs/PETTY-CASH-PLAN.md). Decided 27 Nov 2026: the
    // church secretary (settings.rosterExtra) to begin with; an Administrator changes or adds Keepers (settings.keepers.petty).
    pettyKeepers: { key: 'keepers', label: TX('Petty cash keepers'), one: TX('Petty cash keeper'), parts: ['petty'],
      defaults: function (st) { return (st.rosterExtra || []).slice(); } },
    // Service planners (js/mod-order.js; decided 24 Dec 2026): worship and service leaders who put a service's plan together. They never send
    // it and never change a date, a time or a cancellation (firestore.rules services). settings.keepers.order; nobody by default.
    planners: { key: 'keepers', label: TX('Service planners'), one: TX('Service planner'), parts: ['order'], defaults: function () { return []; } },
    // Pastoral visitors (docs/PASTORAL-VISITS-PLAN.md section 3): named on a person's care-list entry; this list only tells each
    // person's app to load their people (settings.carers.visits). Chosen by the coordinator and the pastors; nobody by default.
    carers: { key: 'carers', label: TX('Pastoral visitors'), one: TX('Pastoral visitor'), parts: ['visits'], defaults: function () { return []; } }
  };
  /* ---------- designated jobs (decided 10 Dec 2026): church-wide positions, not access levels ----------
   * Chosen people, possibly on the staff, possibly not, kept in the settings as plain lists of person ids (settings.<key>) that the
   * database rules read, as with settings.librarianIds. Never worked out from roles or from settings.rosterExtra, and no defaults:
   * nobody holds one until an Administrator chooses them (Settings → Access and roles → Designated jobs). */
  var POSITIONS = {
    childMinisters: { key: 'childMinisterIds', label: TX('Children’s ministers'), one: TX('Children’s minister') },
    secretary: { key: 'secretaryIds', label: TX('Church secretary'), one: TX('Church secretary') },
    // Pastoral care (docs/PASTORAL-VISITS-PLAN.md section 3, decided 11 Dec 2026). max: how many; by: who may change it (firestore.rules
    // settings): the coordinator first, then the deputy; the concern contacts hear a concern about a minister (changed with careConcernOk)
    careCoord: { key: 'careCoordIds', label: TX('Pastoral care coordinator and deputy'), one: TX('Pastoral care coordinator'), max: 2, by: ['admin', 'rector'] },
    communion: { key: 'communionIds', label: TX('Communion assistants'), one: TX('Communion assistant'), by: ['admin', 'rector', 'careCoord'] },
    careConcern: { key: 'careConcernIds', label: TX('Concern contacts'), one: TX('Concern contact'), max: 5, by: ['admin'], not: ['pastor'] }   // not: never by an Administrator who is also a pastor (decided 11 Dec 2026)
  };
  /** The people (ids) chosen for a designated job: as saved, once each, nothing guessed. */
  function holders(pos, settings) {
    var j = POSITIONS[pos], v = j ? (settings || {})[j.key] : null;
    return Array.isArray(v) ? v.filter(function (x, i) { return typeof x === 'string' && x !== '' && v.indexOf(x) === i; }) : [];
  }
  /** Who else gets an under-18's message to the librarians, in order: the first group that is not empty once the child's own sign-in
   *  is left out (firestore.rules libNote checks the same order). */
  var CHILD_EXTRA = ['children', 'secretary', 'rector'];
  function childExtra(settings) {
    var st = settings || {};
    return [['children', holders('childMinisters', st)], ['secretary', holders('secretary', st)], ['rector', st.seniorPastorId ? [st.seniorPastorId] : []]];
  }
  /** Under 18 (decided 10 Dec 2026): marked as a child in their household, or a birth date less than 18 years before today.
   *  today: 'YYYY-MM-DD' in UTC, the database's clock (firestore.rules minor), so the app and the rules agree on the birthday itself.
   *  Someone still marked as a child after turning 18 counts as under 18 until their record is changed, as everywhere else in the app. */
  function under18(p, today) {
    if (!p) return false;
    if (p.familyRole === 'child') return true;
    var b = typeof p.birthDate === 'string' ? p.birthDate.slice(0, 10) : '', t = String(today || new Date().toISOString()).slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(b) || !/^\d{4}-\d{2}-\d{2}$/.test(t)) return false;
    return b > String(Number(t.slice(0, 4)) - 18) + t.slice(4);
  }

  /* ---------- Find a Midweek Group: asking to join (decided 16 Dec 2026; firestore.rules lifeAsks) ----------
   * who = { kind (kindOf), ids: [their person ids – a sign-in may be shared] }. Screens ask these and never work it out themselves. */
  function managerKind(w) { return !!w && (w.kind === 'admin' || w.kind === 'pastor'); }
  /** May they answer requests to join this group (Add to the group, or Not now)? Its leaders, Administrators and Pastors. */
  function answersAsks(who, group) {
    var w = who || {};
    return managerKind(w) || (!!group && group.type === 'life' && (w.ids || []).some(function (id) { return !!id && (group.leaderIds || []).indexOf(id) >= 0; }));
  }
  /** Do they see requests to join at all (To do on Home, a badge)? Administrators, Pastors, the church secretary (reads, never answers),
   *  and anyone who leads a Midweek Group (only their own groups' requests). */
  function seesAsks(who, settings, groups) {
    var w = who || {}, sec = holders('secretary', settings);
    return managerKind(w) || (w.ids || []).some(function (id) { return !!id && sec.indexOf(id) >= 0; })
      || (groups || []).some(function (g) { return answersAsks({ ids: w.ids }, g); });
  }
  /** May this person ask to join? Not someone under 18 (they ask a parent or the office); today: 'YYYY-MM-DD'. */
  function mayAskToJoin(person, today) { return !!person && !under18(person, today); }

  /** The people (ids) with a job in a part: chosen in Settings, or the defaults. people: active people only, as the caller sees them. */
  function jobHolders(job, part, settings, people) {
    var j = JOBS[job]; if (!j || j.parts.indexOf(part) < 0) return [];
    var st = settings || {}, chosen = (st[j.key] || {})[part], ps = people || [];
    var ids = Array.isArray(chosen) ? chosen.slice() : j.defaults(st, ps);
    var known = {}; ps.forEach(function (p) { known[p.id] = 1; });
    return ids.filter(function (id, i) { return known[id] && ids.indexOf(id) === i; });
  }

  /* ---------- team leaders (docs/ROSTERING-PLAN.md): a job in one serving team ---------- */
  // Kept on the team itself (teams/{id}.leaderIds), never in Settings: leading Sound gives nothing in Welcomers. The database rules
  // check the same (firestore.rules leadsTeam, rostersTeam, anyTeamLeader). Screens ask Hub.can('<name>', teamId, 'yyyy-mm') –
  // without a team it means "in any team" – and never read leaderIds themselves.
  var TEAM_PERMS = {
    'rosters.lead': 'Leads this team',
    'rosters.leaderEdit': 'May change this team’s roster in that month',
    'rosters.leaderReady': 'May mark this team ready',
    'rosters.approve': 'May say yes or not now to someone who asks to join this team',
    'rosters.seeDrafts': 'Sees draft rosters (every team’s)',
    'rosters.appoint': 'May choose a team’s leaders, and who rosters it',
    'rosters.openEarly': 'May open a month of the next roster early, as a draft, for this team (the office still publishes)',
    'rosters.publish': 'May open a month as a draft, publish it, and change the roster’s own switches',
    'rosters.dates': 'May add, change and cancel service dates (the same for every team)',
    'rosters.onDecline': 'May choose what happens when someone on this team can’t make it (tell the leader, ask the next free person, or ask the whole team)',
    'rosters.askAway': 'May ask this team for the dates they are away before its roster is due, remind them, and see how many have answered (never the dates)',
    'rosters.reminders': 'May switch automatic roster reminders on or off and choose when they go (the same for the whole church)',
    'rosters.sms': 'May switch roster reminders by SMS on or off and set how many SMS may go each month (SMS cost money)',
    'rosters.recordSms': 'May record that someone serving on this team agreed to reminders by SMS, or no longer does (never sees their number)',
    'rosters.lineups': 'May set up and change this department’s teams (people who serve together), and answer requests to join one',
    'rosters.conflicts': 'May set which positions conflict (one person can’t do both at the same service)',
    'rosters.cover': 'May list a volunteer as happy to cover two positions that conflict, or take them off',
    'rosters.okay': 'May put someone on a position that conflicts with one they hold, or at a second service that day, after an Okay (also themselves)',
    'rosters.message': 'May write, inside the app, to someone with a place on this team’s published roster (whoever rosters it)'
  };
  function isTeamPerm(perm) { return Object.prototype.hasOwnProperty.call(TEAM_PERMS, perm); }
  /** Is one of these people (a sign-in may be shared) a leader of this team? */
  function leadsTeam(team, ids) { return !!team && (ids || []).some(function (id) { return !!id && (team.leaderIds || []).indexOf(id) >= 0; }); }
  /**
   * May this person do this? who = { kind (kindOf), ticks (a Pastor's ticks), ids: [their person ids], extra: settings.rosterExtra (the
   * church secretary) }; teams: the team asked about,
   * or all of them; editable(team): may that team's leaders change the month asked about (RosterCore.canLeaderEdit).
   */
  function teamAllows(perm, who, teams, editable) {
    var w = who || {}, office = w.kind === 'admin' || w.kind === 'rosters' || (w.kind === 'pastor' && (w.ticks || []).indexOf('rosters') >= 0);
    var mine = (teams || []).filter(function (t) { return leadsTeam(t, w.ids); }), open = mine.filter(function (t) { return t.rosteredBy === 'leaders'; });
    if (perm === 'rosters.lead') return mine.length > 0;
    // Decided 25 and 30 Dec 2026: every department a person leads, whoever rosters it – and nobody else, not the church office as such (firestore.rules ledNote)
    if (perm === 'rosters.message') return mine.length > 0;
    if (perm === 'rosters.publish') return office;
    // Decided 7 Dec 2026: Administrators, Roster coordinators, every Pastor and the church secretary (never an attendee; firestore.rules services)
    if (perm === 'rosters.dates') return office || w.kind === 'pastor' || (!!w.kind && w.kind !== 'attendee' && (w.ids || []).some(function (id) { return !!id && (w.extra || []).indexOf(id) >= 0; }));
    if (perm === 'rosters.appoint') return office || w.kind === 'pastor';
    if (perm === 'rosters.seeDrafts') return STAFF_ROLES.indexOf(w.kind) >= 0 || mine.length > 0;
    if (perm === 'rosters.approve') return office || mine.length > 0;
    if (perm === 'rosters.leaderReady') return office || open.length > 0;
    // Decided 21 Dec 2026: a department's leaders while they roster it, before the office has opened the month (firestore.rules rosterPeriods opensOwn)
    if (perm === 'rosters.openEarly') return office || open.length > 0;
    // Decided 9 Dec 2026: the office, every Pastor, and the team's own leaders while they roster it (firestore.rules teams onDecline)
    if (perm === 'rosters.onDecline') return office || w.kind === 'pastor' || open.length > 0;
    // Catch-up plan step 3 (decided 9 Dec 2026): the team's own leaders while they roster it; the office for any team (firestore.rules awayAsks)
    if (perm === 'rosters.askAway') return office || open.length > 0;
    // Teams (teams-design.md 6.1, the owner's Q1): the office in every department; a department's leaders while they roster it (firestore.rules groups)
    if (perm === 'rosters.lineups') return office || open.length > 0;
    if (perm === 'rosters.leaderEdit') return office || open.some(function (t) { return !editable || editable(t); });
    // Conflicts (roster-conflicts-design.md 5, decided 17 Dec 2026): set by whoever may change positions today – the church office (firestore.rules
    // positions: rosterer()); happy to cover listed by an Administrator; the Okay by an Administrator, the church office, and a department's leaders
    // for a department they roster (the screens ask with that department)
    if (perm === 'rosters.conflicts') return office;
    if (perm === 'rosters.cover') return w.kind === 'admin';
    if (perm === 'rosters.okay') return office || open.length > 0;
    // Roster reminders (catch-up plan step 5, decided 9 Dec 2026; firestore.rules rosterConfig okRosterMain, remindPrefs): the roster team sets
    // them; SMS only an Administrator; an SMS agreement – Administrators, Pastors, Roster coordinators, or the leader of a team the person serves on
    if (perm === 'rosters.reminders') return office;
    if (perm === 'rosters.sms') return w.kind === 'admin';
    if (perm === 'rosters.recordSms') return office || w.kind === 'pastor' || mine.length > 0;
    return false;
  }

  /* ---------- the parts of the app, and the permissions each adds ---------- */
  // id: the Hub.register id; name, desc: as in Settings → Apps; optIn: off until an Administrator switches it on;
  // soon: a placeholder (not built – never shown); perms: { name: { kinds: who has it, ability: or Pastors with this tick,
  // job: or the people with this job in this part } }; settings: the keys in settings/church it keeps its choices in.
  var PARTS = [
    { id: 'board', name: TX('Community board'), desc: TX('Pin notices and offers of help – a keeper checks each one first'), optIn: true,
      perms: {
        // Attendees: only with the "board" tick in Settings → Attendees (decided 16 Dec 2026; off until ticked; firestore.rules seesItem). Reading only.
        'board.view': { kinds: NOT_ATTENDEES, tick: 'board' },
        'board.post': { kinds: NOT_ATTENDEES },
        'board.keep': { kinds: [], job: 'keepers' }
      },
      settings: ['keepers.board', 'boardNote'] },
    { id: 'market', name: TX('Marketplace'), desc: TX('Buy, sell and give away within the church – a keeper checks each listing first'), optIn: true,
      perms: {
        // Decided 19 Nov 2026: Church Partners only – attendees never see it, whatever Settings → Attendees says
        'market.view': { kinds: NOT_ATTENDEES },
        'market.post': { kinds: NOT_ATTENDEES },
        'market.keep': { kinds: [], job: 'keepers' }
      },
      settings: ['keepers.market', 'marketRules'] },
    { id: 'events', name: TX('Events'), desc: TX('Church events people sign up for, with reminders 3 days and 1 day before'), optIn: true,
      perms: {
        'events.view': { kinds: EVERYONE },          // attendees see only the events meant for everyone (js/events.js sees)
        'events.organise': { kinds: [], job: 'organisers' },
        // 20 Nov 2026: anyone on the staff (and the organisers) may see who's coming and add people – e.g. from a paper sign-up sheet
        'events.add': { kinds: STAFF_ROLES.slice(), job: 'organisers' }
      },
      settings: ['organisers.events'] },
    // Service plan (js/mod-order.js). Everyone may open it; who sees notes and drafts is decided by its screens (the database lets
    // everyone signed in read a service). Changing a plan and sending it is Hub.can('rosters.dates'), as for the services themselves; the
    // service planners the church chose (order.plan) change it too, and never send it.
    { id: 'order', name: TX('Service plan'), desc: TX('Plan each service, send it to the people serving, and print it'), optIn: true,
      perms: {
        'order.view': { kinds: EVERYONE },
        'order.plan': { kinds: [], job: 'planners' },
        'order.songs': { kinds: ['admin', 'pastor', 'rosters'], job: 'planners' }   // add, change and take out songs (firestore.rules songs)
      },
      settings: ['bible', 'bibleAt', 'keepers.order'] },
    { id: 'reading', name: TX('Bible reading'), desc: TX('A daily Bible reading plan: where to read, a tick for each reading, and how the year is going'), optIn: true,
      perms: {
        // Everyone who signs in, attendees too: a person's ticks are kept on their own device and only they see them
        'reading.view': { kinds: EVERYONE }
      },
      settings: [] },
    { id: 'prayer', name: TX('Pray for the nations'), desc: TX('A country to pray for each day, from Operation World'), optIn: true,
      perms: {
        // Everyone who signs in, attendees too: it only shows Operation World's own page, and nothing about anyone is kept
        'prayer.view': { kinds: EVERYONE }
      },
      settings: [] },
    // Petty cash (docs/PETTY-CASH-PLAN.md, js/mod-petty.js). Who uses a tin is chosen per tin (its users), so petty.use only opens
    // the page; the Treasurer and Council see everything read-only through their Council membership (firestore.rules
    // councilMember), not a kind of person.
    { id: 'petty', name: TX('Petty cash'), desc: TX('Cash wallets for small spends, with slip photos, approvals and top-ups'), optIn: true,
      perms: {
        'petty.use': { kinds: STAFF_ROLES.slice(), job: 'pettyKeepers' },
        'petty.keep': { kinds: [], job: 'pettyKeepers' },   // with Administrators: top-ups, tins, moving cash between tins (stage 3)
        'petty.admin': { kinds: ['admin'] }   // lost slips, the second-approver level, own-spend approval (church-wide and per tin), the Keepers (and the Rector)
        // (0.134.0) The names on the records (pettyNames) are read by those who see every entry (Keepers, Administrators, the Council);
        // Petty cash's messages are worked out on the phone of someone who may see the entry (js/notes.js) – no new permission.
      },
      settings: ['keepers.petty', 'pettyLevel', 'pettySelfApprove', 'pettyKeepYears'] },
    // Serve (docs/ROSTERING-PLAN.md "Me and Serve"; js/mod-serve.js comes next): where people could help, and offering to join a team.
    // Everyone who signs in, attendees too. It opens the page only: what it shows everyone already reads (teams, positions, services), and
    // the rules decide who may join or ask to join (skills, serveOffers). Not a switch of its own: it goes with Rosters.
    { id: 'serve', name: TX('Serve'), desc: TX('See where you could help, and join in'),
      perms: {
        'serve.view': { kinds: EVERYONE }
      },
      settings: [] },
    // Pastoral care and visits (docs/PASTORAL-VISITS-PLAN.md; the data layer and the everyday screens are built). These open the screens
    // only: what each person may read is decided by the database rules, and js/visits.js says the same for one record. pos: a designated
    // job (POSITIONS); leads: leads a Care Group; not: never these kinds, whatever else.
    { id: 'visits', name: TX('Pastoral care'), desc: TX('The care list, visits and their notes, needs, and the communion round'), optIn: true,
      perms: {
        'visits.record': { kinds: STAFF_ROLES.slice(), pos: ['careCoord', 'communion'], job: 'carers', leads: true },
        'visits.list': { kinds: ['pastor'], pos: ['careCoord'] },
        'visits.mine': { kinds: [], job: 'carers' },
        'visits.group': { kinds: [], leads: true },
        'visits.ill': { kinds: ['pastor'], pos: ['careCoord', 'secretary'], leads: true },
        'visits.round': { kinds: ['pastor'], pos: ['careCoord', 'communion'] },
        'visits.overview': { kinds: ['pastor'], pos: ['careCoord'] },
        'visits.totals': { kinds: ['pastor'], pos: ['careCoord'] },   // and Council (firestore.rules councilMember)
        'visits.refer': { kinds: EVERYONE },
        'visits.concerns': { kinds: [], not: ['pastor'], pos: ['careConcern'] },
        'visits.settings': { kinds: ['admin'], ability: 'settings', pos: ['careCoord'], rector: true }
      },
      settings: ['careCoordIds', 'communionIds', 'carers.visits', 'careConcernIds', 'careConcernOk', 'careTimes', 'careLoad', 'careRemindOn', 'carePrayGroup', 'visitsMonths', 'visitsMap', 'visitsKeep'] },
    { id: 'support', name: TX('Subscription'), desc: TX('A coffee a month keeps Church & Trellis going'),
      perms: {
        // As before: Administrators, and Pastors with the "settings" tick
        'support.manage': { kinds: ['admin'], ability: 'settings' }
      },
      settings: ['subscription', 'prayerCard', 'prayerCards'] }
  ];
  function part(id) { return PARTS.filter(function (x) { return x.id === id; })[0] || null; }
  function partOfPerm(perm) { var id = String(perm || '').split('.')[0]; var p = part(id); return p && p.perms[perm] ? p : null; }
  /** The permission names every part adds (for the tests, and for "is this a part's permission?"). */
  function isPartPerm(perm) { return !!partOfPerm(perm); }
  function partPerms() { var out = []; PARTS.forEach(function (p) { out = out.concat(Object.keys(p.perms)); }); return out; }
  /**
   * May this person do this in a part? who = { kind (kindOf), ticks (a Pastor's ticks), id (their person id),
   * settings, people (for jobs) }. Returns null for a permission no part adds (the caller decides as before).
   */
  function allows(perm, who) {
    var p = partOfPerm(perm); if (!p) return null;
    var rule = p.perms[perm], w = who || {};
    if (rule.not && rule.not.indexOf(w.kind) >= 0) return false;
    if ((rule.kinds || []).indexOf(w.kind) >= 0) return true;
    if (rule.tick && w.kind === 'attendee' && attendeeCan(w.settings).indexOf(rule.tick) >= 0) return true;   // an attendee, with this tick in Settings → Attendees
    if (rule.ability && w.kind === 'pastor' && (w.ticks || []).indexOf(rule.ability) >= 0) return true;
    if (rule.pos && w.id && rule.pos.some(function (x) { return holders(x, w.settings).indexOf(w.id) >= 0; })) return true;
    if (rule.leads && w.leads === true) return true;      // leads a Care Group (not a Midweek Group): Hub.can works it out
    if (rule.rector && w.rector === true) return true;    // the Senior Pastor (settings.seniorPastorId)
    if (rule.job && w.id) {
      if (w.kind === 'attendee') return false;   // a keeper must be a Church Partner or on the staff
      return jobHolders(rule.job, p.id, w.settings, w.people).indexOf(w.id) >= 0;
    }
    return false;
  }

  /* ---------- Settings → Access and roles: what each kind of person sees and can do, in plain words ---------- */
  // One card per kind of person (KINDS, with the Senior Pastor apart when one is chosen), worked out from the settings, so the
  // words always match what the database rules allow. Each line is { t: text (translated where shown), list: [texts to join
  // into {list}] }. share: the contact details Settings can tick, as [[id, label]] (js/people/core.js SHARE).
  function line(t, list) { return list ? { t: t, list: list } : { t: t }; }
  function contacts(st, tier, share) {
    var on = ((st.seeOthers || {})[tier] || []), labels = (share || []).filter(function (f) { return on.indexOf(f[0]) >= 0; }).map(function (f) { return f[1]; });
    return labels.length ? line(TX('In the church directory: their name, photo and {list}'), labels) : line(TX('In the church directory: names and photos only'));
  }
  function abilityLines(ticks) { return ABILITIES.filter(function (a) { return (ticks || []).indexOf(a[0]) >= 0; }).map(function (a) { return line(a[1]); }); }
  /** The kinds shown on the page, in order: the Senior Pastor only when one is chosen. */
  function overviewKinds(settings) { var st = settings || {}; return ['admin'].concat(st.seniorPastorId ? ['senior'] : []).concat(['pastor', 'rosters', 'kids', 'partner', 'attendee']); }
  /** { see: [lines], can: [lines] } for one kind: 'admin', 'senior', 'pastor', 'rosters', 'kids', 'partner', 'attendee'. */
  function summary(kind, settings, share) {
    var st = settings || {}, see = [], can = [], mods = st.modules || {}, careAll = st.seeCare || [];
    var careSee = function (tier) { if (careAll.indexOf(tier) >= 0) see.push(line(TX('Every Care Group and who is in it'))); };
    if (kind === 'admin') {
      see.push(line(TX('Everyone’s details and every part of Church & Trellis')), line(TX('Not pastoral notes or children’s medical notes')));
      can.push(line(TX('Everything, including Settings, Privacy, Import and who has access')));
    } else if (kind === 'pastor' || kind === 'senior') {
      see.push(line(TX('Everyone’s details, households and children')), line(TX('Pastoral notes')));
      can.push(line(TX('Change people’s details and households')));
      var ticks = ((kind === 'senior' ? st.seniorCan : st.pastorCan) || []).filter(function (x) { return kind === 'senior' || SENIOR_ONLY.indexOf(x) < 0; });
      if (kind === 'senior') see.push(line(TX('Everyone’s leave')), line(TX('Everyone’s volunteering – reading only; the roster team still makes the rosters')));
      can = can.concat(abilityLines(ticks));
      if (kind === 'senior') can.push(line(TX('See Church & Trellis as the roles below theirs (View as)')), line(TX('Choose what attendees may do and write the membership application')));
      if (mods.events === true) can.push(line(TX('See who’s coming to events, and add people who put their name down on a sheet')));
      if (kind !== 'senior' && !(ticks || []).length) can.push(line(TX('Nothing more – tick what else below')));
    } else if (kind === 'rosters') {
      see.push(contacts(st, 'rosters', share)); careSee('rosters');
      see.push(line(TX('Who is away, on the roster (not why)')));
      can.push(line(TX('Rosters, teams and services')));
      if (mods.events === true) can.push(line(TX('See who’s coming to events, and add people who put their name down on a sheet')));
    } else if (kind === 'kids') {
      see.push(line(TX('Children, their guardians and medical notes')), contacts(st, 'kids', share)); careSee('kids');
      see.push(line(TX('Who is away, on the roster (not why)')));
      can.push(line(TX('Children’s medical notes (with a guardian’s consent)')));
      if (mods.events === true) can.push(line(TX('See who’s coming to events, and add people who put their name down on a sheet')));
    } else if (kind === 'partner') {
      see.push(line(TX('Their own details, serving and messages')), contacts(st, 'member', share));
      if (st.crewView !== false && mods.rosters !== false) see.push(line(TX('Who else is serving at their services (names and jobs)')));
      see.push(line(st.seeCareOwn !== false ? TX('Everyone in their own Care Group') : TX('The carers of their own Care Group')));
      careSee('member');
      can.push(line(TX('Reply to messages, and write to the Office, the ministers and their group leaders')));
      if (mods.board === true || mods.market === true) can.push(line(TX('Post on the Community board and the Marketplace (a keeper checks first)')));
      if (mods.events === true) can.push(line(TX('Sign up for events, with reminders 3 days and 1 day before')));
    } else if (kind === 'attendee') {
      var on = attendeeCan(st);
      see.push(line(TX('Their own details, serving and messages')));
      if (on.indexOf('directory') >= 0) see.push(contacts(st, 'member', share));
      else if (on.indexOf('names') >= 0) see.push(line(TX('The names of Church Partners')));
      if (on.indexOf('write') >= 0) can.push(line(TX('Write to the Office, the ministers and their Midweek Group leaders')));
      if (on.indexOf('reply') >= 0) can.push(line(TX('Reply to any message sent to them')));
      if (mods.board === true && on.indexOf('board') >= 0) see.push(line(TX('The notices on the Community board (read only)')));
      // Whatever Settings → Attendees says (js/messages.js kind library; roster "can't make it" notes, firestore.rules mayRosterNote)
      if (mods.library === true && (st.librarianIds || []).length) can.push(line(TX('Write to the librarians')));
      if (mods.rosters !== false) can.push(line(TX('Tell the roster team when they can’t make a service they are scheduled for')));
      if (mods.events === true) can.push(line(TX('Sign up for events, with reminders 3 days and 1 day before')));
      if (!can.length) can.push(line(TX('Only read the messages the church sends them')));
    }
    return { see: see, can: can };
  }

  /* ---------- Settings → Apps: the parts an Administrator can switch on or off ---------- */
  // [id, name, what it is]. The parts in PARTS that are built join the end of this list by themselves.
  var APPS = [['people', TX('People'), TX('Directory, households and consent')], ['rosters', TX('Rosters'), TX('Serving rosters, teams and serving together')], ['leave', TX('Leave'), TX('Staff leave (Leave Manager built in)')],
    ['care', TX('Care Groups'), TX('Small groups that care for one another')], ['life', TX('Midweek Groups'), TX('Bible studies, life groups, Connect Groups – their leaders name them')], ['leaders', TX('Leadership'), TX('Council, elders and leaders – their roles and portfolios')], ['customgroups', TX('Church groups'), TX('The built-in Staff Group and the groups you make yourself')], ['library', TX('Library'), TX('The church’s library and Archives – books and church records in one place')],
    ['messages', TX('Messages'), TX('Messages from the church to you and your groups')], ['privacy', TX('Privacy'), TX('Privacy law tools (consent, requests, breaches)')], ['import', TX('Import'), TX('Bring data across from Elvanto')],
    ['words', TX('Translations'), TX('Members suggest better wording in their language')]];
  /** The order of the apps everywhere: left-hand menu, Home and Settings → Apps. Me first (no heading), then by theme.
   *  A new app is added here, under the heading it belongs to (tests/access.test.js fails until it is). */
  var MENU = [
    { id: 'me', name: '', apps: ['me'] },
    { id: 'touch', name: TX('Keeping in touch'), apps: ['messages', 'events', 'board', 'market'] },
    { id: 'faith', name: TX('Growing in faith'), apps: ['reading', 'prayer', 'library', 'archive'] },
    { id: 'family', name: TX('Church family and serving'), apps: ['people', 'groups', 'care', 'visits', 'life', 'leaders', 'customgroups', 'staffgroup', 'serve', 'rosters', 'order'] },
    { id: 'run', name: TX('Running the church'), apps: ['leave', 'petty', 'privacy', 'import', 'usage', 'support', 'settings'] },
    { id: 'help', name: TX('Help and about'), apps: ['help', 'words', 'about'] }
  ];
  /** Other words people may type for an app (the search box at the top of the menu finds an app by its name and by these). English is always searched too. */
  var MENU_WORDS = {
    home: TX('start, to do, what’s new, news'),
    me: TX('my details, my page, profile, account'),
    messages: TX('inbox, chat, mail, notices'),
    events: TX('calendar, sign up, register, what’s on'),
    board: TX('notice board, noticeboard, notices, corkboard'),
    market: TX('buy, sell, shop, for sale'),
    reading: TX('bible, reading plan, devotions'),
    prayer: TX('pray, nations, countries, operation world'),
    library: TX('books, borrow, loans, dvd'),
    archive: TX('minutes, records, documents, files'),
    people: TX('directory, members, contacts, households, families'),
    groups: TX('small groups, cell groups'),
    care: TX('cell group, small group, pastoral'),
    visits: TX('visiting, hospital, sick, unwell, care list'),
    life: TX('bible study, home group, connect group'),
    leaders: TX('council, elders, committee, portfolio'),
    customgroups: TX('teams, committees'),
    staffgroup: TX('staff, team'),
    serve: TX('volunteer, help, join a team'),
    rosters: TX('serving, volunteer, schedule, teams'),
    order: TX('order of service, programme, bulletin, sermon, readings, liturgy'),
    leave: TX('holiday, time off, days off, vacation'),
    petty: TX('cash, money, tin, expenses, spend'),
    privacy: TX('popia, consent, data, safeguarding'),
    'import': TX('elvanto, upload, spreadsheet, bring across'),
    usage: TX('statistics, stats, who is online, analytics'),
    support: TX('coffee, pay, payment, giving, donate'),
    settings: TX('options, preferences, set up, access, roles, colours'),
    help: TX('support, questions, guide, how to'),
    words: TX('translate, language, wording'),
    about: TX('version, update, developer, brochure')
  };
  /** [heading, place under it] for an app; one not named sits at the end of Church family and serving. */
  function bandOf(id) {
    for (var b = 0; b < MENU.length; b++) { var at = MENU[b].apps.indexOf(id); if (at >= 0) return [b, at]; }
    return [3, 1000];
  }
  /** The list Settings → Apps shows: the built-in ones, then the new parts once built (switchable ones only). */
  function apps() {
    var have = APPS.map(function (a) { return a[0]; });
    return APPS.concat(PARTS.filter(function (p) { return !p.soon && p.optIn && have.indexOf(p.id) < 0; }).map(function (p) { return [p.id, p.name, p.desc]; }))
      .sort(function (a, b) { var x = bandOf(a[0]), y = bandOf(b[0]); return x[0] - y[0] || x[1] - y[1]; });
  }

  return {
    ROLES: ROLES, ROLE_IDS: ROLE_IDS, STAFF_ROLES: STAFF_ROLES, RESTRICTED: RESTRICTED, KINDS: KINDS, NOT_ATTENDEES: NOT_ATTENDEES, EVERYONE: EVERYONE, kindOf: kindOf,
    ABILITIES: ABILITIES, abilityIds: abilityIds, SENIOR_ONLY: SENIOR_ONLY, pastorTicks: pastorTicks, startTicks: startTicks, abilityPerms: abilityPerms,
    ATTENDEE_ROWS: ATTENDEE_ROWS, ATTENDEE_OPTIONS: ATTENDEE_OPTIONS, ATTENDEE_CAN: ATTENDEE_CAN, attendeeCan: attendeeCan,
    TIERS: TIERS, seesCare: seesCare, seesVolunteers: seesVolunteers,
    JOBS: JOBS, jobHolders: jobHolders, POSITIONS: POSITIONS, holders: holders, CHILD_EXTRA: CHILD_EXTRA, childExtra: childExtra, under18: under18, answersAsks: answersAsks, seesAsks: seesAsks, mayAskToJoin: mayAskToJoin, TEAM_PERMS: TEAM_PERMS, isTeamPerm: isTeamPerm, leadsTeam: leadsTeam, teamAllows: teamAllows,
    PARTS: PARTS, part: part, partPerms: partPerms, isPartPerm: isPartPerm, allows: allows,
    summary: summary, overviewKinds: overviewKinds,
    APPS: APPS, apps: apps, MENU: MENU, MENU_WORDS: MENU_WORDS, bandOf: bandOf
  };
})();
if (typeof module !== 'undefined') module.exports = Access;
