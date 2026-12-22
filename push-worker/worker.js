/* ============================================================
   خادم إشعارات المفقس (Cloudflare Worker)
   ------------------------------------------------------------
   يستقبل من البرنامج: "سجّلتُ العملية رقم X" مع رمز دخول Firebase،
   فيتحقق من الرمز ومن أن العملية حديثة ومن صاحبها، ثم يرسل
   إشعاراً (Web Push) لأجهزة بقية الشركاء.

   الإعداد في Cloudflare (Settings ← Variables and Secrets):
     VAPID_PRIVATE_JWK  (Secret)  المفتاح الخاص للإشعارات
   لا يحتاج أي إعداد آخر؛ القيم العامة مكتوبة بالأسفل.
   ============================================================ */

const PROJECT_ID = 'egg-hatchery-2aff2';
const DB_URL = 'https://egg-hatchery-2aff2-default-rtdb.europe-west1.firebasedatabase.app';
const ALLOWED_ORIGIN = 'https://ahmadalrabia-beep.github.io';
const VAPID_PUBLIC_KEY = 'BNxXCukVDJM0W_GduS6L0XRHD_WWr6vqH8sFF_ZmJoVRePmZPsfx6Hb6tcG-vrKMHO_LNWZC-zS9vgJQNPD6Mh8';
const VAPID_SUBJECT = 'mailto:ahmadalrabia@gmail.com';
const APP_URL = 'https://ahmadalrabia-beep.github.io/egg-hatchery/';
// خوادم الإشعارات الرسمية للمتصفحات فقط (لا يُرسل لأي عنوان آخر)
const PUSH_HOSTS = /^https:\/\/(fcm\.googleapis\.com|android\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9.-]+\.notify\.windows\.com)\//;
const MAX_LOG_AGE_MS = 3 * 60 * 1000;

export default {
  async fetch(request, env) {
    const cors = {
      'Access-Control-Allow-Origin': ALLOWED_ORIGIN,
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Authorization, Content-Type',
      'Access-Control-Max-Age': '86400'
    };
    const reply = (status, obj) => new Response(JSON.stringify(obj), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (request.method === 'GET') return reply(200, { ok: true, service: 'egg-hatchery-push', configured: !!env.VAPID_PRIVATE_JWK });
    if (request.method !== 'POST') return reply(405, { error: 'method' });
    if (!env.VAPID_PRIVATE_JWK) return reply(500, { error: 'VAPID_PRIVATE_JWK غير مضبوط' });

    // 1) التحقق من رمز دخول Firebase
    const idToken = (request.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
    let claims;
    try { claims = await verifyFirebaseToken(idToken); } catch (e) { return reply(401, { error: 'token: ' + e.message }); }
    const uid = claims.sub;

    let body;
    try { body = await request.json(); } catch (e) { return reply(400, { error: 'json' }); }

    // 2) قراءة البيانات بصلاحيات المستخدم نفسه (قواعد Firebase تطبَّق عليه)
    const dbGet = async path => {
      const r = await fetch(`${DB_URL}/${path}.json?auth=${encodeURIComponent(idToken)}`);
      if (r.status === 401 || r.status === 403) throw new Error('not a member');
      if (!r.ok) throw new Error('db ' + r.status);
      return r.json();
    };
    const dbDelete = path => fetch(`${DB_URL}/${path}.json?auth=${encodeURIComponent(idToken)}`, { method: 'DELETE' }).catch(() => {});

    let title, text, tag, targetSelf = false;
    try {
      if (body.test) {
        // إشعار تجريبي يصل لأجهزة المستخدم نفسه فقط
        title = '🔔 تجربة الإشعارات';
        text = 'الإشعارات تعمل حتى والبرنامج مغلق ✅';
        tag = 'eh-test-' + Date.now();
        targetSelf = true;
        await dbGet('members/' + emailKey(claims.email) + '/email');   // يتأكد أنه عضو
      } else {
        const logId = String(body.logId || '');
        if (!/^[A-Za-z0-9_-]{10,40}$/.test(logId)) return reply(400, { error: 'logId' });
        const log = await dbGet('logs/' + logId);
        if (!log) return reply(404, { error: 'log not found' });
        if (log.uid !== uid) return reply(403, { error: 'not your log' });
        if (Date.now() - Number(log.at || 0) > MAX_LOG_AGE_MS) return reply(410, { error: 'log too old' });
        title = '🔔 ' + String(log.name || 'شريك').slice(0, 60);
        text = String(log.action || '').slice(0, 300);
        tag = 'eh-log-' + logId;
      }
    } catch (e) {
      return reply(403, { error: e.message });
    }

    // 3) أجهزة الشركاء المشتركة في الإشعارات
    let subsTree;
    try { subsTree = (await dbGet('pushSubs')) || {}; } catch (e) { return reply(403, { error: e.message }); }
    const targets = [];
    for (const [owner, subs] of Object.entries(subsTree)) {
      if (targetSelf ? owner !== uid : owner === uid) continue;
      for (const [key, s] of Object.entries(subs || {})) {
        if (s && typeof s.endpoint === 'string' && PUSH_HOSTS.test(s.endpoint) && s.p256dh && s.auth) targets.push({ owner, key, ...s });
      }
    }
    const payload = JSON.stringify({ title, body: text, tag, url: APP_URL });

    // 4) الإرسال
    const vapidKey = await importVapidKey(env.VAPID_PRIVATE_JWK);
    const results = await Promise.all(targets.slice(0, 40).map(async t => {
      try {
        const res = await sendWebPush(t, payload, vapidKey);
        if (res.status === 404 || res.status === 410) { await dbDelete(`pushSubs/${t.owner}/${t.key}`); return 'expired'; }
        return res.ok ? 'sent' : 'error ' + res.status;
      } catch (e) { return 'error ' + e.message; }
    }));
    return reply(200, { ok: true, sent: results.filter(r => r === 'sent').length, results });
  }
};

const emailKey = e => String(e || '').trim().toLowerCase().replace(/\./g, ',');

// ---------------- أدوات الترميز ----------------
const enc = new TextEncoder();
function b64urlToBytes(s) {
  s = String(s).replace(/-/g, '+').replace(/_/g, '/');
  while (s.length % 4) s += '=';
  const bin = atob(s);
  return Uint8Array.from(bin, c => c.charCodeAt(0));
}
function bytesToB64url(b) {
  let s = '';
  new Uint8Array(b).forEach(x => { s += String.fromCharCode(x); });
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function concat(...arrs) {
  const len = arrs.reduce((n, a) => n + a.length, 0);
  const out = new Uint8Array(len);
  let o = 0;
  arrs.forEach(a => { out.set(a, o); o += a.length; });
  return out;
}

// ---------------- التحقق من رمز Firebase ----------------
let jwksCache = { keys: null, exp: 0 };
async function getJwks() {
  if (jwksCache.keys && Date.now() < jwksCache.exp) return jwksCache.keys;
  const r = await fetch('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com');
  if (!r.ok) throw new Error('jwks ' + r.status);
  const data = await r.json();
  const m = /max-age=(\d+)/.exec(r.headers.get('Cache-Control') || '');
  jwksCache = { keys: data.keys, exp: Date.now() + (m ? Number(m[1]) * 1000 : 3600e3) };
  return data.keys;
}
async function verifyFirebaseToken(token) {
  const parts = String(token).split('.');
  if (parts.length !== 3) throw new Error('format');
  const header = JSON.parse(new TextDecoder().decode(b64urlToBytes(parts[0])));
  const claims = JSON.parse(new TextDecoder().decode(b64urlToBytes(parts[1])));
  if (header.alg !== 'RS256') throw new Error('alg');
  const jwk = (await getJwks()).find(k => k.kid === header.kid);
  if (!jwk) throw new Error('kid');
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64urlToBytes(parts[2]), enc.encode(parts[0] + '.' + parts[1]));
  if (!ok) throw new Error('signature');
  const now = Math.floor(Date.now() / 1000);
  if (claims.aud !== PROJECT_ID) throw new Error('aud');
  if (claims.iss !== 'https://securetoken.google.com/' + PROJECT_ID) throw new Error('iss');
  if (!(claims.exp > now - 60)) throw new Error('expired');
  if (!(claims.iat <= now + 300)) throw new Error('iat');
  if (!claims.sub) throw new Error('sub');
  if (claims.email_verified !== true) throw new Error('email not verified');
  return claims;
}

// ---------------- Web Push (RFC 8291 + VAPID RFC 8292) ----------------
async function importVapidKey(jwkStr) {
  const jwk = typeof jwkStr === 'string' ? JSON.parse(jwkStr) : jwkStr;
  return crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x: jwk.x, y: jwk.y, d: jwk.d }, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
}
async function vapidHeader(endpoint, key) {
  const aud = new URL(endpoint).origin;
  const h = bytesToB64url(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const c = bytesToB64url(enc.encode(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: VAPID_SUBJECT })));
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(h + '.' + c));
  return `vapid t=${h}.${c}.${bytesToB64url(sig)}, k=${VAPID_PUBLIC_KEY}`;
}
async function hmac(keyBytes, data) {
  const k = await crypto.subtle.importKey('raw', keyBytes, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, data));
}
async function encryptPayload(sub, plaintext) {
  const uaPublic = b64urlToBytes(sub.p256dh);
  const authSecret = b64urlToBytes(sub.auth);
  const local = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const asPublic = new Uint8Array(await crypto.subtle.exportKey('raw', local.publicKey));
  const uaKey = await crypto.subtle.importKey('raw', uaPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const ecdhSecret = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, local.privateKey, 256));
  const prkKey = await hmac(authSecret, ecdhSecret);
  const keyInfo = concat(enc.encode('WebPush: info\0'), uaPublic, asPublic, new Uint8Array([1]));
  const ikm = await hmac(prkKey, keyInfo);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const prk = await hmac(salt, ikm);
  const cek = (await hmac(prk, concat(enc.encode('Content-Encoding: aes128gcm\0'), new Uint8Array([1])))).slice(0, 16);
  const nonce = (await hmac(prk, concat(enc.encode('Content-Encoding: nonce\0'), new Uint8Array([1])))).slice(0, 12);
  const aesKey = await crypto.subtle.importKey('raw', cek, { name: 'AES-GCM' }, false, ['encrypt']);
  const record = concat(enc.encode(plaintext), new Uint8Array([2]));
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, aesKey, record));
  const header = new Uint8Array(21);
  header.set(salt, 0);
  new DataView(header.buffer).setUint32(16, 4096);
  header[20] = asPublic.length;
  return concat(header, asPublic, cipher);
}
async function sendWebPush(sub, payload, vapidKey) {
  const body = await encryptPayload(sub, payload);
  return fetch(sub.endpoint, {
    method: 'POST',
    headers: {
      Authorization: await vapidHeader(sub.endpoint, vapidKey),
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
      TTL: '86400',
      Urgency: 'high'
    },
    body
  });
}

// للاختبار فقط
const _internals = { encryptPayload, verifyFirebaseToken, vapidHeader, importVapidKey, b64urlToBytes, bytesToB64url, setJwks: k => { jwksCache = { keys: k, exp: Date.now() + 3600e3 }; } };
