/*
 * Church & Trellis – connection to the church's Firebase project.
 *
 * While this is empty, Church & Trellis runs as a demo with made-up people.
 * To go live, paste the values from Firebase console → Project settings → Your apps → "SDK setup and configuration" → Config
 * (see docs/FIREBASE-SETUP.md, step 6). Edit this file on GitHub; don't paste it into a chat.
 *
 * These values are not passwords: every visitor's browser receives them anyway. What keeps the church's information safe
 * is sign-in plus the security rules in firestore.rules, and the website restriction on the key (FIREBASE-SETUP.md, step 8).
 * The demo stays available at the same address with ?demo on the end.
 */
window.CHURCH_HUB_FIREBASE = window.CHURCH_HUB_FIREBASE || {
  apiKey: 'AIzaSyCPCZik5WqMbIKYkewNHfLMtFwaGhAk-So',
  authDomain: 'church-hub-7ec02.firebaseapp.com',
  projectId: 'church-hub-7ec02',
  appId: '1:659353710254:web:dd14380a312ad037ccc73f',
  // For "Sign in with Google" in the Android app: the project's Web client ID (docs/ANDROID.md, step 3).
  // Empty = the app offers only the email link. This is not a password either.
  googleWebClientId: '',
  // For "Ask in your own words" with AI: the reCAPTCHA site key registered in Firebase → App Check (docs/AI-SEARCH-SETUP.md).
  // Empty = no AI; Ask uses Church & Trellis's own rules. appCheckEnterprise: true if the key is a reCAPTCHA Enterprise key.
  // Not a password either: every visitor's browser receives it.
  appCheckKey: '6LdLIhkuAAAAAHvT7dL7BUAZkTOc76NgGYWl8N0G',
  appCheckEnterprise: true,
  // App Check for the database as well (sign-in by number, everything else): false until the church follows docs/FIREBASE-SETUP.md
  // "App Check" – the robots must be able to prove themselves first, or switching on enforcement would stop them.
  appCheckFirestore: false
};
