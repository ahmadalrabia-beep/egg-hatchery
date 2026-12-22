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
  if (b) { b.textContent = S.connected ? '🟢' : '🔴'; b.title = S.connected ? 'متصل' : 'بلا اتصال'; }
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
  sendSystemNotification(fresh.length === 1 ? 'تحديث من ' + fresh[0].name : `${fresh.length} تحديثات من الشركاء`, fresh.map(l => `${l.name}: ${l.action}`).join('\n'));
}

function playAlertBeep(type = 'task') {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext; if (!Ctx) return;
    const ctx = new Ctx(), osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.connect(gain); gain.connect(ctx.destination);
    const t = ctx.currentTime;
    if (type === 'partner') { osc.frequency.setValueAtTime(600, t); osc.frequency.setValueAtTime(800, t + 0.15); }
    else { osc.frequency.setValueAtTime(880, t); osc.frequency.setValueAtTime(1100, t + 0.2); osc.frequency.setValueAtTime(880, t + 0.4); }
    gain.gain.setValueAtTime(0.3, t); gain.gain.exponentialRampToValueAtTime(0.01, t + 0.6);
    osc.start(t); osc.stop(t + 0.6);
  } catch (e) { /* المتصفح يمنع الصوت قبل أول لمسة */ }
}
function sendSystemNotification(title, body) {
  if (!('Notification' in window) || Notification.permission !== 'granted' || document.visibilityState === 'visible' && document.hasFocus()) return;
  navigator.serviceWorker?.ready.then(reg => reg.showNotification(title, { body, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', tag: 'egg-hatchery', renotify: true })).catch(() => {});
}
function testNotificationsAndSound() {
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
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(console.error);
if (/PASTE_/.test(JSON.stringify(FIREBASE_CONFIG))) {
  showLoginError('لم تُضبط إعدادات Firebase بعد (firebase-config.js).');
} else {
  const hashTab = (location.hash || '').slice(1);
  if (['tasks', 'incubators', 'add', 'archive', 'settings'].includes(hashTab)) currentTab = hashTab;
  startAuth();
  // تطبيق التبويب المحفوظ بعد أول رسم
  const applyTab = setInterval(() => { if (S.ready) { clearInterval(applyTab); if (currentTab !== 'tasks') switchTab(currentTab); } }, 200);
}
