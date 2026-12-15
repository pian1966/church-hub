// Run: node tests/menu-search.test.js – the search box at the top of the menu (js/menu-search.js): partial words, accents, capitals,
// headings with nothing under them, and the other words kept for each app (Access.MENU_WORDS).
const MenuSearch = require('../js/menu-search.js');
const Access = require('../js/access.js');
let fails = 0;
const ok = (cond, msg) => { console.log((cond ? '  ✓ ' : '  ✗ ') + msg); if (!cond) fails++; };

console.log('Matching');
ok(MenuSearch.fold('  Lêer   NAAM ') === 'leer naam', 'capitals, accents and extra spaces are ignored');
ok(MenuSearch.matches('lea', 'leave holiday') && MenuSearch.matches('ave', 'leave'), 'any part of a word matches, not only the start');
ok(MenuSearch.matches('', 'anything') && MenuSearch.matches('   ', 'anything'), 'an empty box matches everything');
ok(MenuSearch.matches('MESS', 'Messages inbox') && MenuSearch.matches('lêer', 'leer'), 'capitals and accents do not matter either way');
ok(MenuSearch.matches('time off', 'leave holiday time off') && MenuSearch.matches('off time', 'leave time off'), 'several words: each one must be found');
ok(!MenuSearch.matches('leave xyz', 'leave holiday') && !MenuSearch.matches('zzz', 'leave'), 'a word that is not there matches nothing');
ok(MenuSearch.matches('what’s', 'what’s new') && MenuSearch.matches("what's", 'what’s new'), 'curly and straight apostrophes are the same');

console.log('Filtering the menu');
const items = [
  { id: 'home', group: 'home', text: 'home start' },
  { id: 'messages', group: '1', text: 'messages inbox chat' },
  { id: 'events', group: '1', text: 'events calendar' },
  { id: 'people', group: '3', text: 'people directory' },
  { id: 'leave', group: '4', text: 'leave holiday time off' },
];
let r = MenuSearch.filter(items, '');
ok(r.count === 5 && r.ids.join() === 'home,messages,events,people,leave', 'with nothing typed everything shows, in the same order');
r = MenuSearch.filter(items, 'holiday');
ok(r.ids.join() === 'leave' && r.groups['4'] && !r.groups['1'] && !r.groups['3'], 'an app is found by another word for it, and only its own heading stays');
r = MenuSearch.filter(items, 'e');
ok(r.ids.join() === 'home,messages,events,people,leave', 'a short bit finds every app with it');
r = MenuSearch.filter(items, 'chat');
ok(r.ids.join() === 'messages' && !r.groups['4'], '“chat” finds Messages and hides the headings with nothing under them');
ok(MenuSearch.filter(items, 'zzz').count === 0, 'nothing found gives an empty list');
ok(MenuSearch.filter(items.filter(i => i.id !== 'leave'), 'leave').count === 0, 'an item the person does not see is never found (only the items given are searched)');

console.log('The other words for each app (Access.MENU_WORDS)');
const placed = Access.MENU.reduce((out, b) => out.concat(b.apps), []);
ok(placed.every(id => Access.MENU_WORDS[id]), 'every app in the menu has its other words' + placed.filter(id => !Access.MENU_WORDS[id]).map(id => ' – missing: ' + id).join(''));
ok(!!Access.MENU_WORDS.home, 'Home has them too');
ok(Object.keys(Access.MENU_WORDS).every(id => id === 'home' || placed.includes(id)), 'no words for an app that is not in the menu');
ok(MenuSearch.matches('time off', 'leave ' + Access.MENU_WORDS.leave) && MenuSearch.matches('inbox', 'messages ' + Access.MENU_WORDS.messages) && MenuSearch.matches('volunteer', 'rosters ' + Access.MENU_WORDS.rosters), 'Leave, Messages and Rosters are found by the words the church uses for them');

if (fails) { console.log('\n' + fails + ' check(s) failed'); process.exit(1); }
console.log('\nAll menu search tests passed');
