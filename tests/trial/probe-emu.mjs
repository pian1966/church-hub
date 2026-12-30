/* TRIAL ONLY (the read of pull request 806). NEVER FOR MAIN. The probe blocks of the trial firestore.rules, asked of the emulator without a sign-in. */
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import firebase from 'firebase/compat/app';
import 'firebase/compat/firestore';
firebase.setLogLevel('silent');
const P = JSON.parse(readFileSync(new URL('./probes.json', import.meta.url), 'utf8'));
const env = await initializeTestEnvironment({ projectId: 'demo-probe', firestore: { rules: readFileSync(new URL('../../firestore.rules', import.meta.url), 'utf8') } });
const d = env.unauthenticatedContext().firestore();
for (const [t, e] of P) { let r; try { await d.doc('zzprobe/r/' + t + '/x').get(); r = 'yes'; } catch (x) { r = 'no   ' + String(x.message).replace(/\s+/g, ' ').replace(/[{}]/g, '#').slice(0, 160); } console.log('PE ' + t + ' ' + r.padEnd(4) + '   ' + e.slice(0, 90)); }
await env.cleanup(); await new Promise(go => process.stdout.write('', () => setTimeout(go, 3000))); process.exit(0);
