/* ============================================================
   app.js — تشغيل البرنامج: الشاشات، التبويبات، التنبيهات
   ============================================================ */

function showScreen(name) {
  ['loading', 'login', 'denied', 'offline', 'app'].forEach(s => {
    const el = document.getElementById('screen-' + s);
    if (el) el.style.display = s === name ? (s === 'app' ? 'block' : 'flex') : 'none';
  });
  if (name === 'denied' && S.me) document.getElementById('deniedEmail').textContent = S.me.email;
  if (name === 'login') {
    const app = inAppBrowserName(), warn = document.getElementById('inAppWarn');
    if (app && warn) {
      warn.textContent = `أنت تفتح البرنامج من داخل ${app}، ودخول Google لا يعمل هنا. اضغط ⋮ أعلى الشاشة ثم "فتح في Chrome"، أو انسخ الرابط والصقه في Chrome.`;
      warn.style.display = 'block';
    }
    setupGoogleButton();
  }
}
function showLoginError(msg) {
  showScreen('login');
  document.getElementById('loginError').textContent = msg;
}
// تنبيه عند فتح الرابط من داخل واتساب أو تطبيق آخر (متصفحاتها الداخلية لا تدعم دخول Google)
function inAppBrowserName() {
  const ua = navigator.userAgent || '';
  if (/WhatsApp/i.test(ua)) return 'واتساب';
  if (/Instagram/i.test(ua)) return 'إنستغرام';
  if (/FBAN|FBAV|FB_IAB/i.test(ua)) return 'فيسبوك';
  if (/Snapchat/i.test(ua)) return 'سناب شات';
  if (/; wv\)/.test(ua)) return 'تطبيق آخر';
  return '';
}

let currentTab = 'tasks';
function switchTab(tab) {
  currentTab = tab;
  document.querySelectorAll('.tab-content').forEach(el => el.classList.toggle('active', el.id === 'tab-' + tab));
  document.querySelectorAll('.nav-btn').forEach(el => el.classList.toggle('active', el.id === 'nav-' + tab));
  try { history.replaceState(null, '', '#' + tab); } catch (e) { /* */ }
  renderAll();
  window.scrollTo(0, 0);
}

function renderAll() {
  if (!S.ready || !S.me || !S.meta) return;
  document.getElementById('headerUserName').textContent = '👤 ' + myName();
  document.getElementById('seasonLabel').textContent = S.meta.seasonName || '';
  renderTasks();
  renderIncubators();
  renderAddFormOptions();
  renderArchive();
  renderSettings();
  notifyNewActivity();
}

function updateConnectionBadge() {
  const b = document.getElementById('connBadge');
  const bar = document.getElementById('offlineBar');
  const syncing = S.connected && typeof fullyLoaded !== 'undefined' && !fullyLoaded;
  if (b) { b.textContent = !S.connected ? '🔴' : syncing ? '🟡' : '🟢'; b.title = !S.connected ? 'بلا اتصال' : syncing ? 'جارٍ تحديث البيانات…' : 'متصل'; }
  if (bar) bar.style.display = S.connected || !S.ready ? 'none' : 'block';
  if (S.connected && S.ready) setTimeout(runDailyBackup, 3000);
}

// ---------- تنبيهات حركات الشركاء ----------
let lastSeenLogId = null;
function notifyNewActivity() {
  const latest = S.logs[0];
  if (!latest) return;
  if (lastSeenLogId === null) { lastSeenLogId = latest.id; return; }   // أول تحميل: لا تنبيه
  if (latest.id === lastSeenLogId) return;
  const idx = S.logs.findIndex(l => l.id === lastSeenLogId);
  const fresh = (idx === -1 ? S.logs.slice(0, 3) : S.logs.slice(0, idx)).filter(l => l.uid !== S.me.uid);
  lastSeenLogId = latest.id;
  if (!fresh.length) return;
  playAlertBeep('partner');
  showActivityBanner(fresh);
  // خادم الإشعارات يرسل نفس الإشعار بنفس الوسم، فيحل أحدهما محل الآخر ولا يتكرر
  if (fresh.length === 1) sendSystemNotification('🔔 ' + fresh[0].name, fresh[0].action, 'eh-log-' + fresh[0].id);
  else sendSystemNotification(`🔔 ${fresh.length} عمليات من الشركاء`, fresh.map(l => `${l.name}: ${l.action}`).join('\n'), 'eh-log-' + fresh[0].id);
}

// شريط تنبيه داخل البرنامج يعرض العملية نفسها
let bannerTimer = null;
function showActivityBanner(list) {
  const el = document.getElementById('activityBanner');
  if (!el) return;
  el.innerHTML = list.slice(0, 3).map(l => `<div><strong>${esc(l.name)}:</strong> ${esc(l.action)}</div>`).join('') + (list.length > 3 ? `<div class="tiny">+${list.length - 3} أخرى</div>` : '');
  el.classList.add('show');
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => el.classList.remove('show'), 8000);
}

// الصوت: المتصفح لا يسمح بتشغيله قبل أول لمسة، فنجهّزه عند أول لمسة ونعيد استخدامه
let audioCtx = null;
function getAudio() {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) audioCtx = new Ctx();
  if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
  return audioCtx;
}
['pointerdown', 'keydown', 'touchstart'].forEach(ev => document.addEventListener(ev, () => getAudio(), { once: true, passive: true }));

function playAlertBeep(type = 'task') {
  try {
    const ctx = getAudio(); if (!ctx) return;
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.connect(gain); gain.connect(ctx.destination);
    const t = ctx.currentTime;
    if (type === 'partner') { osc.frequency.setValueAtTime(660, t); osc.frequency.setValueAtTime(880, t + 0.15); osc.frequency.setValueAtTime(990, t + 0.3); }
    else { osc.frequency.setValueAtTime(880, t); osc.frequency.setValueAtTime(1100, t + 0.2); osc.frequency.setValueAtTime(880, t + 0.4); }
    gain.gain.setValueAtTime(0.35, t); gain.gain.exponentialRampToValueAtTime(0.01, t + 0.7);
    osc.start(t); osc.stop(t + 0.7);
  } catch (e) { /* */ }
  try { navigator.vibrate?.(type === 'partner' ? [120, 60, 120] : 200); } catch (e) { /* */ }
}
function sendSystemNotification(title, body, tag) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  if (document.visibilityState === 'visible' && document.hasFocus()) return;   // البرنامج أمامك: يكفي الشريط والصوت
  navigator.serviceWorker?.ready.then(reg => reg.showNotification(title, { body, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', tag: tag || 'egg-hatchery-' + Date.now(), vibrate: [120, 60, 120], lang: 'ar', dir: 'rtl' })).catch(() => {});
}

// بطاقة تفعيل الإشعارات (تظهر حتى يقرر المستخدم)
function getNotifyCardHtml() {
  if (!('Notification' in window)) return '';
  if (Notification.permission === 'granted') return '';
  if (Notification.permission === 'denied') return `<div class="card warn-card small">🔕 الإشعارات محظورة لهذا البرنامج. فعّلها من إعدادات الجوال ← التطبيقات ← Chrome (أو البرنامج) ← الإشعارات.</div>`;
  return `<div class="card warn-card"><div class="row-between" style="border:0"><span class="small">🔔 فعّل الإشعارات لتصلك عمليات الشركاء فوراً</span><button class="btn btn-primary btn-sm" style="width:auto" onclick="enableNotifications()">تفعيل</button></div></div>`;
}
function enableNotifications() {
  getAudio();
  Notification.requestPermission().then(p => {
    renderAll();
    if (p === 'granted') { toast('✅ تم تفعيل الإشعارات'); playAlertBeep('partner'); if (typeof subscribePush === 'function') subscribePush(); }
    else toast('لم تُفعَّل الإشعارات.', { error: true });
  });
}

function testNotificationsAndSound() {
  getAudio();
  playAlertBeep('task');
  if (!('Notification' in window)) return toast('هذا المتصفح لا يدعم الإشعارات.');
  Notification.requestPermission().then(p => {
    if (p === 'granted') {
      navigator.serviceWorker?.ready.then(reg => reg.showNotification('🔔 تجربة التنبيهات', { body: 'الصوت والإشعارات تعمل بنجاح!', icon: 'icons/icon-192.png' }));
      toast('✅ الإشعارات مفعّلة');
    } else toast('اسمح بالإشعارات من إعدادات المتصفح أو الجوال.', { error: true });
  });
}

// تذكير كل ساعة إذا بقيت مهام
setInterval(() => {
  if (!S.ready) return;
  const el = document.getElementById('tasksList');
  if (el && el.querySelector('.task-item')) {
    playAlertBeep('task');
    sendSystemNotification('⏰ تذكير مهام المفقس', 'لديك مهام رش أو نقل أو فقس بانتظار التنفيذ.');
  }
}, 60 * 60 * 1000);

// ---------- التشغيل ----------
// خدمة العمل بدون إنترنت: البرنامج يفتح من النسخة المحفوظة فوراً، والإصدار الجديد يُحمَّل في الخلفية
if ('serviceWorker' in navigator) {
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(reg => {
    // فحص التحديث عند العودة للبرنامج وكل ساعة
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); });
    setInterval(() => reg.update().catch(() => {}), 60 * 60 * 1000);
  }).catch(console.error);
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || reloading) return;   // أول تثبيت: لا حاجة لإعادة التحميل
    const reloadNow = () => { if (!reloading) { reloading = true; location.reload(); } };
    const busy = () => document.getElementById('modal')?.classList.contains('open') || ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName);
    if (!busy()) return reloadNow();
    toast('⬆️ يوجد تحديث جديد للبرنامج', { undo: reloadNow });
    const box = document.querySelector('#toast .toast button'); if (box) box.textContent = 'تحديث الآن';
    const wait = setInterval(() => { if (!busy()) { clearInterval(wait); reloadNow(); } }, 5000);
  });
}
if (/PASTE_/.test(JSON.stringify(FIREBASE_CONFIG))) {
  showLoginError('لم تُضبط إعدادات Firebase بعد (firebase-config.js).');
} else {
  const hashTab = (location.hash || '').slice(1);
  if (['tasks', 'incubators', 'add', 'archive', 'settings'].includes(hashTab)) currentTab = hashTab;
  startAuth();
  // تطبيق التبويب المحفوظ بعد أول رسم
  const applyTab = setInterval(() => { if (S.ready) { clearInterval(applyTab); if (currentTab !== 'tasks') switchTab(currentTab); } }, 200);
}
