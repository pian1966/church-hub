/* Church & Trellis – Groups: one menu entry for every kind of group – Care Groups, Midweek Groups and Leadership – instead of one
 * each. Two tabs: "My groups" shows the groups the person is in; on "All groups" a box chooses among the kinds of group they
 * may open (each still switched on or off on its own in Settings → Apps, and with its own privacy rules). Those pages keep
 * their own addresses (#/care, #/life, #/staffgroup, #/leaders); app.js puts these tabs above them (modules with inGroups: true).
 * The church may call the menu entry something else (Settings → Terminology (Church Words): "groups"). */
(function () {
  'use strict';
  var H = Hub, esc = H.esc, S = Store, T = I18n.t, TN = I18n.tn;
  var PEOPLE = 'M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM16.5 11a2.6 2.6 0 1 0 0-5.2M2.5 19c.5-3 2.6-5 5.5-5s5 2 5.5 5M15.5 14.2c2.6.2 4.4 2 4.9 4.8';

  /** What the menu calls it: "Groups", or the church's own word for it (in English; other languages translate "Groups"). */
  function label() {
    var w = I18n.get() === 'en' && window.Wording ? (Wording.words(S.settings() || {}).groups || []) : [];
    return w[1] || T('Groups');
  }
  /** How many groups this person is in: their Care Groups, Midweek Groups and leadership groups. */
  function count(u) {
    if (!u) return 0;
    var n = 0;
    if (H.isOn('care')) n += Care.groupsOf(S.list('careGroups'), u.id).length;
    if (H.isOn('life')) n += Care.groupsOf(S.list('lifeGroups'), u.id).length;
    if (H.isOn('leaders') && window.Leaders) n += Leaders.of(S.list('leaderBodies'), u.id).length;
    if (window.CustomGroups) n += CustomGroups.forPerson(S.list('customGroups'), u.id, H.can('*')).length;
    return n;
  }
  /** What is waiting in one kind of group (e.g. people asking to join a Midweek Group): its badge, if it has one. */
  function waiting(m) { try { return m.badge ? +m.badge(H.user()) || 0 : 0; } catch (e) { return 0; } }
  /** The tabs at the top of the Groups page and of each kind of group's page: My groups and All groups. On All groups a box
   *  chooses the kind, each with its own address; with one kind there is nothing to choose, and with none there are no tabs. */
  function tabs(active) {
    var kinds = H.groupMods();
    if (!kinds.length) return '';
    var n = kinds.reduce(function (sum, m) { return sum + waiting(m); }, 0);
    var tab = function (href, words, on, badge) {
      return '<a href="#/' + href + '" class="' + (on ? 'on' : '') + '"' + (on ? ' aria-current="page"' : '') + '>' + esc(words) +
        (badge ? ' <span class="badge" aria-label="' + esc(T('{n} new', { n: badge })) + '">' + (badge > 99 ? '99+' : badge) + '</span>' : '') + '</a>';
    };
    var box = active === 'groups' || kinds.length < 2 ? '' : '<select class="inline groups-kind" data-plain aria-label="' + esc(T('All groups')) + '">' + kinds.map(function (m) {
      var w = waiting(m);
      return '<option value="' + esc(m.id) + '"' + (m.id === active ? ' selected' : '') + '>' + esc(T(m.name) + (w ? ' (' + w + ')' : '')) + '</option>';
    }).join('') + '</select>';
    return '<div class="groups-tabs"><nav class="seg" aria-label="' + esc(label()) + '">' + tab('groups', T('My groups'), active === 'groups') +
      tab('groups/all', T('All groups'), active !== 'groups', n) + '</nav>' + box + '</div>';
  }
  function render(p) {
    var kinds = H.groupMods();
    // #/groups/all opens the first kind this person may open. replace(): Back then goes to where they were, not round again
    if (p && p[0] === 'all' && kinds.length) { location.replace('#/' + kinds[0].id); return ''; }
    var html = (window.CareUI ? CareUI.mePanel() : '') + (window.LifeUI ? LifeUI.mePanel() : '') + (window.LeadersUI && LeadersUI.mePanel ? LeadersUI.mePanel() : '') +
      (window.CustomGroupsUI ? CustomGroupsUI.section() : '');
    return tabs('groups') + '<div class="page-head"><div><h1>' + esc(label()) + '</h1><p class="lead">' + T('The groups you are in.') + '</p></div></div>' +
      (html || '<p class="empty">' + T('You’re not in a group yet.') + '</p>');
  }

  document.addEventListener('change', function (ev) {
    var box = ev.target;
    if (box && box.classList && box.classList.contains('groups-kind')) H.go(box.value);
  });

  var mod = {
    id: 'groups', desc: 'Care Groups, Midweek Groups and Leadership in one place', icon: PEOPLE, tint: '#3E6E8E',
    show: function () { return H.groupMods().length > 0 || !!(window.CustomGroupsUI && CustomGroupsUI.show()); },
    render: function (p) { return render(p); },
    badge: function () { return H.groupMods().reduce(function (n, m) { return n + waiting(m); }, 0); },   // e.g. people asking to join a Midweek Group
    stat: function (u) { var n = count(u); return n ? TN('{n} group', '{n} groups', n) : T(this.desc); },
    tabs: tabs
  };
  Object.defineProperty(mod, 'name', { get: label, enumerable: true });   // the menu, Home and All apps show the church's word for it
  H.register(mod);
})();
