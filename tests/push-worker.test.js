// Tests the push worker: token checks, who receives, encryption (decrypted like a phone would), VAPID signature.
const fs = require('fs'), path = require('path');
let handler, I;
async function loadWorker(vapidPub) {
  const src = fs.readFileSync(path.join(__dirname, '..', 'push-worker', 'worker.js'), 'utf8')
    .replace(/const VAPID_PUBLIC_KEY = '[^']*';/, `const VAPID_PUBLIC_KEY = '${vapidPub}';`)
    .replace('export default {', 'const handler = {') + '\nmodule.exports = { handler, _internals };';
  const m = { exports: {} };
  new Function('module', 'exports', src)(m, m.exports);
  ({ handler, _internals: I } = m.exports);
}
const subtle = crypto.subtle, enc = new TextEncoder();
const b64 = b => Buffer.from(b).toString('base64url');
let fails = 0, n = 0;
const ok = (c, name) => { n++; console.log((c ? 'PASS ' : 'FAIL ') + name); if (!c) fails++; };

(async () => {
  // test-only VAPID keys (the real private key lives only in Cloudflare)
  const vk = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const vapid = { pub: Buffer.from(await crypto.subtle.exportKey('raw', vk.publicKey)).toString('base64url'), jwk: await crypto.subtle.exportKey('jwk', vk.privateKey) };
  await loadWorker(vapid.pub);
  // Firebase-like token signing key
  const rsa = await subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
  const pubJwk = { ...(await subtle.exportKey('jwk', rsa.publicKey)), kid: 'k1', alg: 'RS256', use: 'sig' };
  I.setJwks([pubJwk]);
  const now = Math.floor(Date.now() / 1000);
  const token = async (claims) => {
    const h = b64(JSON.stringify({ alg: 'RS256', kid: 'k1', typ: 'JWT' }));
    const c = b64(JSON.stringify({ aud: 'egg-hatchery-2aff2', iss: 'https://securetoken.google.com/egg-hatchery-2aff2', iat: now, exp: now + 3600, email_verified: true, ...claims }));
    return `${h}.${c}.${b64(await subtle.sign('RSASSA-PKCS1-v1_5', rsa.privateKey, enc.encode(h + '.' + c)))}`;
  };
  const env = { VAPID_PRIVATE_JWK: JSON.stringify(vapid.jwk) };

  // a "phone" subscription for the partner and one for the owner
  const mkSub = async () => {
    const kp = await subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
    const auth = crypto.getRandomValues(new Uint8Array(16));
    return { kp, auth, rec: { endpoint: 'https://fcm.googleapis.com/fcm/send/' + Math.random().toString(36).slice(2), p256dh: b64(await subtle.exportKey('raw', kp.publicKey)), auth: b64(auth) } };
  };
  const partnerSub = await mkSub(), ownerSub = await mkSub(), goneSub = await mkSub();
  const DB = {
    logs: { L_new_000001: { uid: 'u_owner', name: 'أحمد', action: '💰 بيع 10 بط', at: Date.now() - 5000 },
            L_old_000001: { uid: 'u_owner', name: 'أحمد', action: 'قديم', at: Date.now() - 3600e3 },
            L_oth_000001: { uid: 'u_partner', name: 'علي', action: 'x', at: Date.now() } },
    pushSubs: { u_partner: { a: partnerSub.rec, gone: goneSub.rec }, u_owner: { b: ownerSub.rec }, u_evil: { c: { endpoint: 'https://evil.example.com/x', p256dh: partnerSub.rec.p256dh, auth: partnerSub.rec.auth } } },
    members: { 'owner@gmail,com': { email: 'owner@gmail.com' } }
  };
  const sent = [], deleted = [];
  global.fetch = async (url, opt = {}) => {
    const u = new URL(url);
    if (u.host.endsWith('firebasedatabase.app')) {
      if (!u.searchParams.get('auth')) return new Response('', { status: 401 });
      const p = u.pathname.replace(/^\//, '').replace(/\.json$/, '');
      if (opt.method === 'DELETE') { deleted.push(p); return new Response('null'); }
      const v = p.split('/').reduce((o, k) => (o == null ? null : o[k]), DB);
      return new Response(JSON.stringify(v ?? null), { status: 200 });
    }
    if (url.startsWith('https://fcm.googleapis.com/')) {
      if (url === goneSub.rec.endpoint) return new Response('', { status: 410 });
      sent.push({ url, headers: opt.headers, body: new Uint8Array(opt.body) });
      return new Response('', { status: 201 });
    }
    throw new Error('unexpected fetch ' + url);
  };
  const call = async (bodyObj, tok) => {
    const res = await handler.fetch(new Request('https://w.example/', { method: 'POST', headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' }, body: JSON.stringify(bodyObj) }), env);
    return { status: res.status, json: await res.json() };
  };
  const ownerTok = await token({ sub: 'u_owner', email: 'owner@gmail.com' });

  // decrypt like the browser does (RFC 8291)
  async function decrypt(body, s) {
    const salt = body.slice(0, 16), idlen = body[20], asPub = body.slice(21, 21 + idlen), ct = body.slice(21 + idlen);
    const hm = async (k, d) => new Uint8Array(await subtle.sign('HMAC', await subtle.importKey('raw', k, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']), d));
    const asKey = await subtle.importKey('raw', asPub, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
    const secret = new Uint8Array(await subtle.deriveBits({ name: 'ECDH', public: asKey }, s.kp.privateKey, 256));
    const uaPub = new Uint8Array(await subtle.exportKey('raw', s.kp.publicKey));
    const ikm = await hm(await hm(s.auth, secret), new Uint8Array([...enc.encode('WebPush: info\0'), ...uaPub, ...asPub, 1]));
    const prk = await hm(salt, ikm);
    const cek = (await hm(prk, new Uint8Array([...enc.encode('Content-Encoding: aes128gcm\0'), 1]))).slice(0, 16);
    const nonce = (await hm(prk, new Uint8Array([...enc.encode('Content-Encoding: nonce\0'), 1]))).slice(0, 12);
    const pt = new Uint8Array(await subtle.decrypt({ name: 'AES-GCM', iv: nonce }, await subtle.importKey('raw', cek, 'AES-GCM', false, ['decrypt']), ct));
    if (pt[pt.length - 1] !== 2) throw new Error('bad padding delimiter');
    return JSON.parse(new TextDecoder().decode(pt.slice(0, -1)));
  }

  // 1) a fresh log by the owner → partner only
  let r = await call({ logId: 'L_new_000001' }, ownerTok);
  ok(r.status === 200 && r.json.sent === 1 && sent.length === 1 && sent[0].url === partnerSub.rec.endpoint, 'owner action is pushed to the partner only (not to the author)');
  const msg = await decrypt(sent[0].body, partnerSub);
  ok(msg.title === '🔔 أحمد' && msg.body === '💰 بيع 10 بط', 'phone decrypts the notification: "' + msg.title + ' — ' + msg.body + '"');
  ok(!sent.some(x => x.url.includes('evil')), 'non-push addresses are never contacted');
  ok(deleted.includes('pushSubs/u_partner/gone'), 'expired phone subscription is cleaned up');
  // VAPID signature valid for our public key
  const auth = sent[0].headers.Authorization; const jwt = /t=([^,]+)/.exec(auth)[1].split('.');
  const pubKey = await subtle.importKey('raw', Buffer.from(vapid.pub, 'base64url'), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  ok(await subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pubKey, Buffer.from(jwt[2], 'base64url'), enc.encode(jwt[0] + '.' + jwt[1])) && JSON.parse(Buffer.from(jwt[1], 'base64url')).aud === 'https://fcm.googleapis.com', 'VAPID signature is valid');
  ok(sent[0].headers['Content-Encoding'] === 'aes128gcm' && sent[0].headers.Urgency === 'high', 'push headers set');

  // 2) abuse cases
  sent.length = 0;
  r = await call({ logId: 'L_oth_000001' }, ownerTok);
  ok(r.status === 403 && sent.length === 0, 'cannot trigger a push for someone else\'s log');
  r = await call({ logId: 'L_old_000001' }, ownerTok);
  ok(r.status === 410 && sent.length === 0, 'old logs cannot be replayed');
  r = await call({ logId: 'L_new_000001' }, ownerTok.slice(0, -4) + 'AAAA');
  ok(r.status === 401, 'forged token rejected');
  r = await call({ logId: 'L_new_000001' }, await token({ sub: 'u_owner', email: 'owner@gmail.com', aud: 'other-project' }));
  ok(r.status === 401, 'token from another Firebase project rejected');
  r = await call({ logId: 'L_new_000001' }, await token({ sub: 'u_owner', email: 'owner@gmail.com', exp: now - 3600 }));
  ok(r.status === 401, 'expired token rejected');
  r = await call({ logId: '../members' }, ownerTok);
  ok(r.status === 400, 'malformed log id rejected');

  // 3) test mode → only own devices
  sent.length = 0;
  r = await call({ test: true }, ownerTok);
  ok(r.status === 200 && sent.length === 1 && sent[0].url === ownerSub.rec.endpoint, 'test notification goes to own phone only');
  ok((await decrypt(sent[0].body, ownerSub)).body.includes('تعمل'), 'test notification decrypts');

  // CPU budget: one push encryption + signing
  const t0 = performance.now();
  for (let i = 0; i < 20; i++) await I.encryptPayload(partnerSub.rec, '{"title":"x","body":"' + 'ب'.repeat(100) + '"}');
  const per = (performance.now() - t0) / 20;
  ok(per < 5, `encryption takes ${per.toFixed(2)} ms per phone (free plan allows 10 ms CPU per request)`);

  console.log(fails ? `\n${fails}/${n} FAILED` : `\nALL ${n} PASSED`);
  process.exitCode = fails ? 1 : 0;
})().catch(e => { console.error('CRASH', e); process.exit(2); });

// ---- RFC 8291 Appendix A official test vector (independent check of the encryption) ----
(async () => {
  await new Promise(r => setTimeout(r, 1500));   // after the tests above
  const src2 = require('fs').readFileSync(require('path').join(__dirname, '..', 'push-worker', 'worker.js'), 'utf8').replace('export default {', 'const handler = {') + '\nmodule.exports = { _internals };';
  const m2 = { exports: {} }; new Function('module', 'exports', src2)(m2, m2.exports);
  const V = {
    asPriv: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw',
    asPub: 'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8',
    uaPub: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',
    auth: 'BTBZMqHH6r4Tts7J_aSIgg', salt: 'DGv6ra1nlYgDCS1FRnbzlw',
    out: 'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN'
  };
  const B = s => new Uint8Array(Buffer.from(s, 'base64url'));
  const pub = B(V.asPub);
  const fixedKey = { kty: 'EC', crv: 'P-256', d: V.asPriv, x: Buffer.from(pub.slice(1, 33)).toString('base64url'), y: Buffer.from(pub.slice(33)).toString('base64url') };
  const origGen = crypto.subtle.generateKey.bind(crypto.subtle), origRand = crypto.getRandomValues.bind(crypto);
  crypto.subtle.generateKey = async (alg) => alg.name === 'ECDH'
    ? { privateKey: await crypto.subtle.importKey('jwk', fixedKey, { name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']), publicKey: await crypto.subtle.importKey('raw', pub, { name: 'ECDH', namedCurve: 'P-256' }, true, []) }
    : origGen(...arguments);
  crypto.getRandomValues = a => { if (a.length === 16) { a.set(B(V.salt)); return a; } return origRand(a); };
  const out = await m2.exports._internals.encryptPayload({ p256dh: V.uaPub, auth: V.auth }, 'When I grow up, I want to be a watermelon');
  crypto.subtle.generateKey = origGen; crypto.getRandomValues = origRand;
  const got = Buffer.from(out).toString('base64url');
  console.log(got === V.out ? 'PASS encryption matches the official RFC 8291 example byte-for-byte' : 'FAIL RFC 8291 vector mismatch\n got ' + got + '\n exp ' + V.out);
  process.exitCode = got === V.out ? process.exitCode : 1;
})();
