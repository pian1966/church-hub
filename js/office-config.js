/*
 * Church & Trellis – connection to the OFFICE project (the small central record of churches; docs/OFFICE-SETUP.md).
 * This is not a church's own project: it holds only each church's name, country, the Google account that set it up and
 * counts for the church as a whole – never anything about a church's people, except a photo on a prayer card, when the church
 * has ticked that everyone in it agreed (docs/architecture/TARGET.md 10.1, docs/POPIA.md).
 *
 * While projectId is empty, nothing talks to the office. After the owner creates the office project, paste the values from
 * Firebase console → Project settings → Your apps → "SDK setup and configuration" → Config (OFFICE-SETUP.md, step 5).
 *
 * These values are not passwords: every visitor's browser receives them anyway. What keeps the office safe is Google sign-in
 * plus the rules in office/firestore.rules. Never put the robot's service-account key here – that is a GitHub secret (OFFICE_KEY).
 */
window.CHURCH_TRELLIS_OFFICE = window.CHURCH_TRELLIS_OFFICE || {
  apiKey: 'AIzaSyCv4q8vIxHPBc2yYnLrgsX_jGT7mS4RbMY',
  authDomain: 'church-trellis-office.firebaseapp.com',
  projectId: 'church-trellis-office',
  appId: '1:635429851622:web:0ea9818657e63b49e04627'
};
