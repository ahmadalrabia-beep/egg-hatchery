/* ============================================================
   push.js — إشعارات تصل والبرنامج مغلق (Web Push عبر خادم Cloudflare)
   ============================================================ */

const pushReady = () => typeof PUSH_WORKER_URL === 'string' && /^https:\/\//.test(PUSH_WORKER_URL) && 'serviceWorker' in navigator && 'PushManager' in window;

function b64urlToUint8(s) {
  s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '=';
  return Uint8Array.from(atob(s), c => c.charCodeAt(0));
}
async function sha1Hex(text) {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(h)).slice(0, 12).map(b => b.toString(16).padStart(2, '0')).join('');
}

// تسجيل هذا الجهاز لاستقبال الإشعارات (يُستدعى بعد السماح بالإشعارات، وعند كل فتح لتحديثه)
async function subscribePush() {
  if (!pushReady() || !S.me || Notification.permission !== 'granted') return false;
  try {
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    const key = b64urlToUint8(PUSH_PUBLIC_KEY);
    if (sub && sub.options && sub.options.applicationServerKey) {
      const cur = new Uint8Array(sub.options.applicationServerKey);
      if (cur.length !== key.length || cur.some((b, i) => b !== key[i])) { await sub.unsubscribe(); sub = null; }
    }
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
    const j = sub.toJSON();
    const id = await sha1Hex(j.endpoint);
    localStorage.setItem('eh_push_id', id);
    await db.ref(`pushSubs/${S.me.uid}/${id}`).set({ endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth, at: TS, device: deviceName() });
    return true;
  } catch (e) {
    console.error('push subscribe', e);
    return false;
  }
}
function deviceName() {
  const ua = navigator.userAgent;
  const m = /Android [\d.]+; ([^;)]+)/.exec(ua);
  return (m ? m[1] : /iPhone/.test(ua) ? 'iPhone' : /Windows/.test(ua) ? 'Windows' : 'جهاز').slice(0, 60);
}
async function unsubscribePush() {
  try {
    const id = localStorage.getItem('eh_push_id');
    if (id && S.me) await db.ref(`pushSubs/${S.me.uid}/${id}`).remove();
    const sub = await (await navigator.serviceWorker.ready).pushManager.getSubscription();
    if (sub) await sub.unsubscribe();
  } catch (e) { /* */ }
}

// إبلاغ الخادم بعملية جديدة ليرسل إشعاراً لبقية الشركاء
async function notifyPushServer(logId) {
  if (!pushReady() || !auth.currentUser) return;
  try {
    const token = await auth.currentUser.getIdToken();
    await fetch(PUSH_WORKER_URL, { method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify({ logId }), keepalive: true });
  } catch (e) { console.warn('push notify', e); }
}

async function sendTestPush() {
  if (!pushReady()) return toast('خادم الإشعارات غير مضبوط بعد.', { error: true });
  if (Notification.permission !== 'granted') return enableNotifications();
  const okSub = await subscribePush();
  if (!okSub) return toast('تعذر تسجيل هذا الجهاز للإشعارات.', { error: true });
  try {
    const token = await auth.currentUser.getIdToken();
    const r = await fetch(PUSH_WORKER_URL, { method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify({ test: true }) });
    const j = await r.json().catch(() => ({}));
    if (r.ok && j.sent > 0) toast('📨 أُرسل إشعار تجريبي. أغلق البرنامج وانتظر وصوله خلال ثوانٍ.');
    else toast('لم يصل الإشعار: ' + (j.error || (j.results || []).join(', ') || r.status), { error: true });
  } catch (e) { toast('تعذر الاتصال بخادم الإشعارات.', { error: true }); }
}

function getPushSettingsHtml() {
  const mine = vals((S.pushSubs || {})[S.me.uid]);
  const who = Object.entries(S.pushSubs || {}).map(([uid, subs]) => `${esc(nameOf(uid))} (${Object.keys(subs || {}).length})`).join('، ');
  const perm = !('Notification' in window) ? 'غير مدعومة في هذا المتصفح' : Notification.permission === 'granted' ? '✅ مفعّلة' : Notification.permission === 'denied' ? '🔕 محظورة من إعدادات الجوال' : '⏳ لم تُفعَّل';
  return `<div class="card">
    <div class="card-title"><span>🔔 الإشعارات</span></div>
    <div class="row-between small"><span>على هذا الجهاز</span><strong>${perm}</strong></div>
    ${pushReady() ? `<div class="row-between small"><span>أجهزتك المسجلة</span><strong>${mine.length}</strong></div><p class="tiny muted">الأجهزة المسجلة: ${who || 'لا يوجد'}</p>` : '<p class="tiny muted">خادم الإشعارات (البرنامج مغلق) غير مضبوط بعد؛ تعمل الإشعارات والبرنامج مفتوح فقط.</p>'}
    <div class="btn-row" style="margin-top:8px;">
      ${Notification.permission !== 'granted' ? '<button class="btn btn-primary btn-sm" style="width:auto" onclick="enableNotifications()">تفعيل الإشعارات</button>' : ''}
      ${pushReady() ? '<button class="btn btn-blue btn-sm" onclick="sendTestPush()">📨 إشعار تجريبي</button>' : ''}
    </div>
  </div>`;
}
