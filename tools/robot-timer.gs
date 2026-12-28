/*
 * Church & Trellis – the timer that starts the robots (Google Apps Script; the clicks are in docs/PUSH-SETUP.md, part 3).
 *
 * GitHub's own timer starts an "hourly" job only a few times a day. This small script, in the church's own Google account, asks GitHub to start:
 *   - Phone notifications (push.yml) every 10 minutes from 07:00 to 20:00;
 *   - Roster reminders (roster-reminders.yml) once an hour, day and night (a pastoral concern is emailed at any hour).
 * It only starts them. It knows nothing about the church's people, and GitHub's own timer stays as the safety net.
 *
 * NEVER write the key in this file. It is a GitHub token for this one repository with one permission (Actions: read and write), kept in this script's own
 * properties under the name GITHUB_TOKEN: Project Settings (the cog) → Script properties. Share this script with nobody: whoever can edit it can read the key.
 * The token ends after a year at most. This script emails the owner of this Google account two weeks before, and once a day if GitHub refuses it.
 */
var REPO = 'pian1966/church-hub';          // a church with a copy of its own: its own owner/name
var ZONE = 'Africa/Johannesburg';          // the church's time zone
var FROM = 7, TO = 20;                     // notifications from 07:00 to 20:00

/** Run this once by hand (choose "setUp" at the top, then Run). It makes the timer, replacing an older one, and tries it at once. */
function setUp() {
  if (!key_()) throw new Error('First add the script property GITHUB_TOKEN: Project Settings (the cog on the left) → Script properties.');
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'tick') ScriptApp.deleteTrigger(t); });
  var code = start_('push.yml');
  if (code >= 300 || code === 0) throw new Error('GitHub said ' + code + '. ' + why_(code));
  ScriptApp.newTrigger('tick').timeBased().everyMinutes(10).create();
  Logger.log('The timer is on. GitHub accepted the key and has started Phone notifications.');
}
/** Stops the timer. The robots then run only when GitHub's own timer starts them. */
function stop() { ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'tick') ScriptApp.deleteTrigger(t); }); Logger.log('The timer is off.'); }

/** Every 10 minutes, by itself. */
function tick() {
  var props = PropertiesService.getScriptProperties(), now = new Date(), hour = Utilities.formatDate(now, ZONE, 'yyyy-MM-dd HH'), h = +Utilities.formatDate(now, ZONE, 'H'), code = 204;
  if (h >= FROM && h < TO) code = start_('push.yml');
  if (props.getProperty('LAST_HOUR') !== hour) {
    var c = start_('roster-reminders.yml');
    if (c > 0 && c < 300) props.setProperty('LAST_HOUR', hour);   // otherwise tried again in 10 minutes
    code = c;
  }
  if (code === 401 || code === 403 || code === 404) tell_('REFUSED', 'Church & Trellis: the robots’ timer needs a new key', why_(code));
}

/** Ask GitHub to start one workflow. Resolves its answer's number (under 300: yes); 0 when GitHub didn't answer. */
function start_(file) {
  try {
    var res = UrlFetchApp.fetch('https://api.github.com/repos/' + REPO + '/actions/workflows/' + file + '/dispatches', {
      method: 'post', contentType: 'application/json', muteHttpExceptions: true,
      headers: { Authorization: 'Bearer ' + key_(), Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' },
      payload: JSON.stringify({ ref: 'main', inputs: { by: 'timer' } })
    });
    ends_(res.getHeaders());
    return res.getResponseCode();
  } catch (e) { return 0; }
}
function key_() { return String(PropertiesService.getScriptProperties().getProperty('GITHUB_TOKEN') || '').trim(); }
/** GitHub says with each answer when the key ends: an email in the last two weeks, once a week. */
function ends_(headers) {
  Object.keys(headers).forEach(function (k) {
    if (k.toLowerCase() !== 'github-authentication-token-expiration') return;
    var end = new Date(String(headers[k]).replace(/^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2}).*$/, '$1T$2Z')), days = Math.floor((end.getTime() - Date.now()) / 864e5);
    if (days >= 0 && days <= 14) tell_('ENDS', 'Church & Trellis: the robots’ key ends in ' + days + ' days', 'Make a new one in good time.', 7);
  });
}
function why_(code) {
  return code === 401 ? 'GitHub no longer accepts the key: it has ended, or was removed.' : code === 403 ? 'The key may not start robots: it needs the permission Actions, Read and write.'
    : code === 404 ? 'The key is for another repository, or the name of the repository at the top of the script is wrong.' : code === 0 ? 'GitHub didn’t answer. Try again in a few minutes.' : 'Try again in a few minutes.';
}
/** One email to the owner of this Google account, at most once in so many days. Never the key. */
function tell_(name, subject, text, days) {
  var props = PropertiesService.getScriptProperties(), last = +(props.getProperty('TOLD_' + name) || 0);
  if (Date.now() - last < (days || 1) * 864e5) return;
  props.setProperty('TOLD_' + name, String(Date.now()));
  MailApp.sendEmail(Session.getEffectiveUser().getEmail(), subject, text + '\n\nWhat to do: docs/PUSH-SETUP.md, "Once a year: a new key for the timer", at https://github.com/' + REPO + '/blob/main/docs/PUSH-SETUP.md\n\nUntil then the robots run only a few times a day.');
}
