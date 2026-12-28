/*
 * Church & Trellis – sending a phone notification (step push-robot; docs/PUSH-SETUP.md; docs/architecture/handover/push-robot-opus.md). Used by
 * robot/roster-reminders.js and robot/push-queue.js. The web's own standard, with Node's own crypto and no package:
 *   RFC 8291 – the signal is sealed for that one device (aes128gcm), so the notification service that carries it can't read it;
 *   RFC 8292 – a short pass signed with the church's private key says that it comes from this church (VAPID);
 *   RFC 8030 – the request itself (TTL, Urgency).
 * The signal is one letter: r a reminder about serving, m a message, c pastoral care. The phone has the sentences (sw.js). Whatever the letter,
 * every request looks the same from outside: the same length, the same headers. So no Topic header, which the service could read.
 *
 * It posts only to the browsers' own services (Push.read, Push.SERVICES) and follows no redirect, so nobody can point the robot at another
 * computer. The private key comes from the GitHub secret PUSH_KEY and is used only when it belongs to the church's public key (settings.push.key).
 * Nothing here logs, and no error leaves it: only counts and one of five words (deliver).
 *
 * Env: PUSH_KEY. For tests: PUSH_URL (a stand-in for every service; the address is still checked first), PUSH_PAUSE (milliseconds before a second try).
 */
'use strict';
const crypto = require('crypto');
const { getDoc, commit, setFields, refused } = require('./remind-kit.js');
const Push = require('../js/push.js');

const TTL = 86400;              // the service keeps it a day for a phone that is off
const PASS_HOURS = 12;          // the standard allows 24 at most
const TIMEOUT = 15000, CONTACT = 'https://app.churchandtrellis.com';
const b64 = (b) => Buffer.from(b).toString('base64url'), raw = (s) => Buffer.from(s, 'base64url');

/* ---------- the church's key ---------- */
/**
 * The private half (PUSH_KEY: 43 letters, as Settings hands it out) beside the public half in Settings: { ok: true, pub, sign }, or
 * { ok: false, why }: 'missing' (no secret), 'unreadable' (not a key) or 'other' (it belongs to another public key: no phone would accept it).
 */
function churchKey(secret, publicKey) {
  const d = String(secret || '').trim();
  if (!d) return { ok: false, why: 'missing' };
  if (!/^[A-Za-z0-9_-]{43}$/.test(d)) return { ok: false, why: 'unreadable' };
  try {
    const e = crypto.createECDH('prime256v1'); e.setPrivateKey(raw(d));
    const pub = e.getPublicKey();
    if (b64(pub) !== publicKey) return { ok: false, why: 'other' };
    const key = crypto.createPrivateKey({ format: 'jwk', key: { kty: 'EC', crv: 'P-256', d, x: b64(pub.subarray(1, 33)), y: b64(pub.subarray(33)) } });
    return { ok: true, pub: publicKey, sign: (text) => crypto.sign('sha256', Buffer.from(text), { key, dsaEncoding: 'ieee-p1363' }) };
  } catch (e) { return { ok: false, why: 'unreadable' }; }
}
/** The pass for one notification service (origin: https://fcm.googleapis.com), as the Authorization header (RFC 8292). now: milliseconds. */
function pass(origin, key, now) {
  const part = (o) => b64(JSON.stringify(o));
  const text = part({ typ: 'JWT', alg: 'ES256' }) + '.' + part({ aud: origin, exp: Math.floor(now / 1000) + PASS_HOURS * 3600, sub: CONTACT });
  return 'vapid t=' + text + '.' + b64(key.sign(text)) + ', k=' + key.pub;
}

/* ---------- the seal (RFC 8291, RFC 8188) ---------- */
/** text, sealed for the device with these two keys (base64url). own: { priv, salt } only for the standard's published example; otherwise new each time. */
function seal(text, p256dh, auth, own) {
  const them = raw(p256dh), secret = raw(auth);
  if (them.length !== 65 || secret.length !== 16) throw new Error('not a device’s keys');
  const e = crypto.createECDH('prime256v1'); if (own) e.setPrivateKey(own.priv); else e.generateKeys();
  const me = e.getPublicKey(), salt = own ? own.salt : crypto.randomBytes(16);
  const hkdf = (s, k, info, n) => Buffer.from(crypto.hkdfSync('sha256', k, s, info, n));
  const ikm = hkdf(secret, e.computeSecret(them), Buffer.concat([Buffer.from('WebPush: info\0'), them, me]), 32);
  const c = crypto.createCipheriv('aes-128-gcm', hkdf(salt, ikm, Buffer.from('Content-Encoding: aes128gcm\0'), 16), hkdf(salt, ikm, Buffer.from('Content-Encoding: nonce\0'), 12));
  const body = Buffer.concat([c.update(Buffer.concat([Buffer.from(text), Buffer.from([2])])), c.final(), c.getAuthTag()]);
  const head = Buffer.alloc(5); head.writeUInt32BE(4096, 0); head[4] = me.length;
  return Buffer.concat([salt, head, me, body]);
}

/* ---------- sending ---------- */
/** What the service's answer means: 'sent'; 'gone' (404, 410: this device no longer accepts, take it off); 'later' (busy or broken: 429, 5xx);
 *  'failed' (anything else, also a pass it refuses: a device that was registered with an older key of the church). */
function meaning(status) {
  return status >= 200 && status < 300 ? 'sent' : status === 404 || status === 410 ? 'gone' : status === 429 || status >= 500 ? 'later' : 'failed';
}
/** One device (d: Push.read's), one letter, one try. */
async function post(d, letter, key, now, passes) {
  let body; try { body = seal(letter, d.p256dh, d.auth); } catch (e) { return 'failed'; }   // its keys are no keys
  const origin = new URL(d.address).origin, url = process.env.PUSH_URL ? process.env.PUSH_URL + '/' + encodeURIComponent(d.address) : d.address;
  passes[origin] = passes[origin] || pass(origin, key, now);
  try {
    const res = await fetch(url, { method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(TIMEOUT), body,
      headers: { Authorization: passes[origin], 'Content-Type': 'application/octet-stream', 'Content-Encoding': 'aes128gcm', TTL: String(TTL), Urgency: 'high' } });
    if (res.body) res.body.cancel().catch(() => {});
    return meaning(res.status);
  } catch (e) { return 'later'; }   // no answer
}
/** The devices of this record (pushTo) that can be sent to: { use: [parts], drop: [entries not confirmed for 12 months] }. Anything that isn't an entry
 *  (Push.read) is left alone. */
function devices(rec, now) {
  const list = (rec && Array.isArray(rec.subs) ? rec.subs : []).filter(Push.ok), drop = list.filter(e => Push.stale(e, now));
  return { use: list.filter(e => drop.indexOf(e) < 0), drop };
}
/**
 * The sender of one run: deliver(rec, letter) → { how, dead }. how, for the person: 'sent' (at least one device took it), 'later' (none did, and a
 * service was busy or didn't answer), 'gone' (every device they had no longer accepts), 'failed', or 'none' (no device). dead: entries to take off.
 * One device gets one signal a run, also when two people share it (a couple with one sign-in): the second counts as sent.
 */
function sender(key, now) {
  const passes = {}, sent = {}, pause = process.env.PUSH_PAUSE ? +process.env.PUSH_PAUSE : 2000;
  const once = (d, letter) => sent[d.address] = sent[d.address] || (async () => {
    const how = await post(d, letter, key, now, passes); if (how !== 'later') return how;
    await new Promise(r => setTimeout(r, pause));
    return post(d, letter, key, now, passes);
  })();
  return async function deliver(rec, letter) {
    const { use, drop } = devices(rec, now), hows = await Promise.all(use.map(e => once(Push.read(e), letter)));
    const has = (h) => hows.indexOf(h) >= 0;
    return { how: !use.length ? 'none' : has('sent') ? 'sent' : has('later') ? 'later' : has('failed') ? 'failed' : 'gone', dead: drop.concat(use.filter((e, i) => hows[i] === 'gone')) };
  };
}
/** Take these entries off a person's record, and change nothing else (the rules allow no more). Only if the record is as it was read: a device added
 *  meanwhile is never lost – then it is read again, once. Resolves how many went; a refusal is 0, other database trouble is thrown. */
async function takeOff(rec, dead) {
  for (let i = 0, r = rec; i < 2 && r; i++) {
    const subs = (r.subs || []).filter(e => dead.indexOf(e) < 0), n = (r.subs || []).length - subs.length; if (!n) return 0;
    try { await commit([setFields('pushTo/' + rec.id, { subs }, r._updateTime)]); return n; }
    catch (e) { if (!refused(e)) throw e; }
    if (!i) r = await getDoc('pushTo/' + rec.id).catch(e => { if (e.status === 403) return null; throw e; });
  }
  return 0;
}

module.exports = { churchKey, pass, seal, meaning, devices, sender, takeOff, TTL };
