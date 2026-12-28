// Made-up phones for the tests of phone notifications: a phone's own keys, and what it does with a sealed signal – written from the standard
// (RFC 8291), apart from the sender it checks (robot/push-send.js). And a made-up church's pair of keys. New at every run: nothing here is a real key.
const crypto = require('crypto');
const b64 = (b) => Buffer.from(b).toString('base64url'), raw = (s) => Buffer.from(s, 'base64url'), hmac = (k, d) => crypto.createHmac('sha256', k).update(d).digest();
const fresh = () => { const e = crypto.createECDH('prime256v1'); e.generateKeys(); return { pub: e.getPublicKey(), priv: Buffer.concat([Buffer.alloc(32), e.getPrivateKey()]).subarray(-32) }; };
/** { priv, p256dh, auth } */
function phone() { const k = fresh(); return { priv: k.priv, p256dh: b64(k.pub), auth: b64(crypto.randomBytes(16)) }; }
/** An entry of pushTo.subs for this phone. */
const entry = (address, k, month, kind) => [address, k.p256dh, k.auth, kind || 'android', month || '2027-03'].join('|');
/** The words inside a sealed signal; throws when it isn't for this phone. */
function open(body, k) {
  const priv = Buffer.isBuffer(k.priv) ? k.priv : raw(k.priv), salt = body.subarray(0, 16), len = body[20], as = body.subarray(21, 21 + len), box = body.subarray(21 + len);
  const e = crypto.createECDH('prime256v1'); e.setPrivateKey(priv);
  const ikm = hmac(hmac(raw(k.auth), e.computeSecret(as)), Buffer.concat([Buffer.from('WebPush: info\0'), e.getPublicKey(), as, Buffer.from([1])]));
  const part = (info, n) => hmac(hmac(salt, ikm), Buffer.concat([Buffer.from(info), Buffer.from([1])])).subarray(0, n);
  const d = crypto.createDecipheriv('aes-128-gcm', part('Content-Encoding: aes128gcm\0', 16), part('Content-Encoding: nonce\0', 12));
  d.setAuthTag(box.subarray(-16)); const out = Buffer.concat([d.update(box.subarray(0, -16)), d.final()]);
  return out.subarray(0, out.lastIndexOf(2)).toString();
}
/** A church's pair: { secret: what goes in PUSH_KEY, key: settings.push.key }. */
function church() { const k = fresh(); return { secret: b64(k.priv), key: b64(k.pub) }; }
module.exports = { phone, entry, open, church, b64, raw };
