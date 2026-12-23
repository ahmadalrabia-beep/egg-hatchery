/* ============================================================
   data.js — Firebase: الدخول بحساب Google، الأعضاء، التحديث الفوري،
   الكتابة، سجل الحركات الدائم، النسخ الاحتياطي اليومي، والحسابات
   ============================================================ */

firebase.initializeApp(FIREBASE_CONFIG);
const auth = firebase.auth();
const db = firebase.database();
const TS = firebase.database.ServerValue.TIMESTAMP;

// الحالة الكاملة للبرنامج (تُملأ من Firebase لحظياً)
const S = {
  me: null,            // { uid, email, key, name, photo }
  connected: false,
  ready: false,
  members: {}, profiles: {}, meta: null,
  birds: {}, incubators: {}, batches: {}, lots: {},
  sales: {}, expenses: {}, settlements: {}, adjustments: {}, mortality: {},
  bookings: {}, contacts: {}, maintenance: {}, seasons: {}, catalog: null, pushSubs: {},
  dailyChecks: {}, logs: []
};

const DEFAULT_BIRDS = [
  { name: 'دجاج', totalDays: 21, moveDay: 18, sprayStartDay: 0 },
  { name: 'سمان', totalDays: 17, moveDay: 14, sprayStartDay: 0 },
  { name: 'بط بكيني / شرشيري', totalDays: 28, moveDay: 25, sprayStartDay: 19 },
  { name: 'بط مصري / مسكوفي', totalDays: 35, moveDay: 32, sprayStartDay: 10 },
  { name: 'رومي', totalDays: 28, moveDay: 25, sprayStartDay: 20 }
];
const DEFAULT_INCUBATORS = [
  { name: 'فقاسة تقليب 1', type: 'turner', shelvesCount: 10, shelfCapacity: 100 },
  { name: 'فقاسة الفقس (الحاضنة)', type: 'hatcher', shelvesCount: 15, shelfCapacity: 100 }
];

// مفتاح العضو = البريد بحروف صغيرة مع استبدال النقاط بفواصل (Firebase لا يقبل النقطة في المفاتيح)
const emailKey = email => String(email || '').trim().toLowerCase().replace(/\./g, ',');
const newId = path => db.ref(path).push().key;
// كل سجل يحمل مفتاحه في الحقل id حتى يمكن تمريره مباشرة
const withIds = obj => { const r = {}; Object.entries(obj || {}).forEach(([k, v]) => { r[k] = v && typeof v === 'object' ? { ...v, id: k } : v; }); return r; };
const vals = obj => Object.entries(obj || {}).map(([id, v]) => ({ ...v, id }));
const live = obj => vals(obj).filter(x => !x.voided);   // السجلات غير الملغاة

// ---------- إعادة الرسم (مجمّعة) ----------
let renderQueued = false;
function scheduleRender() {
  if (renderQueued) return;
  renderQueued = true;
  // setTimeout بدل requestAnimationFrame: الأخير يتوقف والبرنامج في الخلفية فتتأخر التنبيهات
  setTimeout(() => {
    renderQueued = false;
    if (typeof renderAll === 'function' && S.ready) renderAll();
    saveCache();
  }, 30);
}

// ---------- ذاكرة محلية لفتح البرنامج بلا إنترنت ----------
const CACHE_KEYS = ['catalog', 'members', 'profiles', 'meta', 'birds', 'incubators', 'batches', 'lots', 'sales', 'expenses', 'settlements', 'adjustments', 'mortality', 'bookings', 'contacts', 'maintenance', 'seasons', 'dailyChecks', 'logs'];
function saveCache() {
  if (!S.me || !S.ready) return;
  try {
    const o = {}; CACHE_KEYS.forEach(k => { o[k] = S[k]; });
    localStorage.setItem('eh_cache_' + S.me.uid, JSON.stringify(o));
  } catch (e) { /* المساحة ممتلئة: نتجاهل */ }
}
function loadCache(uid) {
  try {
    const o = JSON.parse(localStorage.getItem('eh_cache_' + uid) || 'null');
    if (!o) return false;
    CACHE_KEYS.forEach(k => { if (o[k] !== undefined) S[k] = o[k]; });
    return true;
  } catch (e) { return false; }
}

// ---------- الدخول بحساب Google ----------
/*
  الطريقة الأساسية: زر Google الرسمي (Google Identity Services) يعمل على نفس موقع البرنامج،
  فلا يحتاج صفحة firebaseapp.com الخارجية التي تفشل في التطبيق المثبت وفي بعض المتصفحات.
  نأخذ منه رمز الهوية ثم ندخل به إلى Firebase.
  الطريقة الاحتياطية: نافذة Firebase المنبثقة (تعمل في المتصفح العادي على الكمبيوتر غالباً).
*/
function setupGoogleButton() {
  const holder = document.getElementById('gisButton');
  const fallback = document.getElementById('fallbackLogin');
  const showFallback = () => { if (holder) holder.style.display = 'none'; if (fallback) fallback.classList.add('primary'); };
  const clientId = typeof GOOGLE_CLIENT_ID === 'string' && !/PASTE_/.test(GOOGLE_CLIENT_ID) ? GOOGLE_CLIENT_ID : '';
  if (!clientId || !holder) return showFallback();
  if (holder.dataset.ready) return;
  const draw = () => {
    try {
      google.accounts.id.initialize({
        client_id: clientId,
        callback: onGoogleCredential,
        ux_mode: 'popup',
        use_fedcm_for_button: true,
        auto_select: false,
        cancel_on_tap_outside: true,
        context: 'signin'
      });
      google.accounts.id.renderButton(holder, { type: 'standard', theme: 'filled_blue', size: 'large', shape: 'pill', text: 'signin_with', locale: 'ar', width: Math.min(300, holder.clientWidth || 300) });
      holder.dataset.ready = '1';
    } catch (e) { console.error(e); showFallback(); }
  };
  if (window.google && google.accounts && google.accounts.id) return draw();
  const sc = document.createElement('script');
  sc.src = 'https://accounts.google.com/gsi/client';
  sc.async = true;
  sc.onload = draw;
  sc.onerror = showFallback;
  document.head.appendChild(sc);
}
async function onGoogleCredential(resp) {
  if (!resp || !resp.credential) return showLoginError('لم يكتمل تسجيل الدخول. حاول مرة أخرى.');
  try {
    await auth.signInWithCredential(firebase.auth.GoogleAuthProvider.credential(resp.credential));
  } catch (e) {
    console.error(e);
    showLoginError(authErrorText(e));
  }
}
// الطريقة الاحتياطية
async function signInWithGoogle() {
  const provider = new firebase.auth.GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  try {
    await auth.signInWithPopup(provider);
  } catch (e) {
    if (e.code === 'auth/popup-closed-by-user' || e.code === 'auth/cancelled-popup-request') return;
    showLoginError(e.code === 'auth/popup-blocked' ? 'المتصفح منع نافذة الدخول. استخدم زر Google الأزرق بالأعلى.' : authErrorText(e));
  }
}
function authErrorText(e) {
  if (e.code === 'auth/unauthorized-domain') return 'هذا الموقع غير مضاف في "Authorized domains" في إعدادات Firebase Authentication.';
  if (e.code === 'auth/network-request-failed') return 'تعذر الاتصال بالإنترنت.';
  if (e.code === 'auth/invalid-credential') return 'رفض Firebase رمز الدخول. تأكد أن معرّف العميل (GOOGLE_CLIENT_ID) من نفس مشروع Firebase.';
  return 'تعذر تسجيل الدخول: ' + (e.message || e.code);
}
async function signOutUser() {
  if (!(await confirmDialog('هل تريد تسجيل الخروج من هذا الجهاز؟', { okLabel: 'خروج' }))) return;
  if (S.me) localStorage.removeItem('eh_cache_' + S.me.uid);
  if (typeof unsubscribePush === 'function') await unsubscribePush();
  detachAll();
  try { window.google?.accounts?.id?.disableAutoSelect(); } catch (e) { /* */ }
  await auth.signOut();
  location.reload();
}

// ---------- الاشتراكات اللحظية ----------
let subs = [];
function listen(ref, key, transform) {
  const cb = snap => { S[key] = transform ? transform(snap) : withIds(snap.val()); markLoaded(key); scheduleRender(); };
  const err = e => {
    console.error(key, e);
    markLoaded(key);
    if (e.code === 'PERMISSION_DENIED') {
      if (key === 'members') handleLostAccess();   // لم يعد عضواً
      else toast('⛔ تعذر تحميل ' + (PART_NAMES[key] || key) + ': القواعد في Firebase تحتاج تحديثاً.', { error: true });
    }
  };
  ref.on('value', cb, err);
  subs.push(() => ref.off('value', cb));
}
function detachAll() { subs.forEach(f => f()); subs = []; seasonSubs.forEach(f => f()); seasonSubs = []; }

const BASE_KEYS = ['members', 'profiles', 'meta', 'birds', 'incubators', 'batches', 'bookings', 'contacts', 'maintenance', 'seasons', 'dailyChecks', 'logs'];
const SEASON_KEYS = ['lots', 'sales', 'expenses', 'settlements', 'adjustments', 'mortality'];
const loaded = new Set();
let liveReady = false;     // وصلت البيانات الأساسية من الخادم
let fullyLoaded = false;   // وصلت كل الأجزاء
// يكفي هذا لفتح البرنامج؛ بقية الأجزاء تظهر فور وصولها
const CORE_KEYS = ['members', 'profiles', 'birds', 'incubators', 'batches'];
const PART_NAMES = { members: 'الشركاء', profiles: 'الملفات', meta: 'الموسم', birds: 'الطيور', incubators: 'الفقاسات', batches: 'الدفعات', bookings: 'الحجوزات', contacts: 'الدليل', maintenance: 'الصيانة', seasons: 'المواسم', dailyChecks: 'التفقد', logs: 'السجل', lots: 'الدفعات الفاقسة', sales: 'المبيعات', expenses: 'المشتريات', settlements: 'الإيداعات', adjustments: 'الذمم', mortality: 'النفوق' };
const ALL_KEYS = [...BASE_KEYS, ...SEASON_KEYS];
function setLoadingStatus(text) {
  const el = document.getElementById('loadingStatus');
  if (el) el.textContent = text;
}
function markLoaded(key) {
  loaded.add(key);
  if (!liveReady) setLoadingStatus(`تحميل البيانات (${ALL_KEYS.filter(k => loaded.has(k)).length} من ${ALL_KEYS.length})…`);
  if (!liveReady && S.meta && CORE_KEYS.every(k => loaded.has(k))) {
    liveReady = true;
    S.ready = true;
    onDataReady();
  }
  if (!fullyLoaded && S.meta && ALL_KEYS.every(k => loaded.has(k))) {
    fullyLoaded = true;
    if (typeof updateConnectionBadge === 'function') updateConnectionBadge();
    setTimeout(runDailyBackup, 3000);
  }
}
const pendingParts = () => ALL_KEYS.filter(k => !loaded.has(k)).map(k => PART_NAMES[k] || k);
// إذا لم يفتح البرنامج خلال 12 ثانية نعرض ما الذي تأخر مع زر إعادة المحاولة
let startWatchdog = null;
function armStartWatchdog() {
  clearTimeout(startWatchdog);
  startWatchdog = setTimeout(() => {
    if (S.ready) return;
    const box = document.getElementById('loadingHelp');
    if (box) {
      box.style.display = 'block';
      document.getElementById('loadingPending').textContent = 'لم يصل بعد: ' + (pendingParts().join('، ') || 'التحقق من الحساب');
    }
  }, 12000);
}

let seasonSubs = [], subscribedSeason = null, subscribedDay = null;
function subscribeSeason(seasonId) {
  if (seasonId === subscribedSeason) return;
  seasonSubs.forEach(f => f()); seasonSubs = [];
  subscribedSeason = seasonId;
  SEASON_KEYS.forEach(k => {
    const ref = db.ref(k).orderByChild('seasonId').equalTo(seasonId);
    const cb = snap => { S[k] = withIds(snap.val()); markLoaded(k); scheduleRender(); };
    ref.on('value', cb, e => { console.error(k, e); markLoaded(k); if (e.code === 'PERMISSION_DENIED') toast('⛔ تعذر تحميل ' + (PART_NAMES[k] || k) + ': القواعد في Firebase تحتاج تحديثاً.', { error: true }); });
    seasonSubs.push(() => ref.off('value', cb));
  });
}
function subscribeToday() {
  const today = getTodayStr();
  if (today === subscribedDay) return;
  subscribedDay = today;
  const ref = db.ref('dailyChecks/' + today);
  const cb = snap => { S.dailyChecks = snap.val() || {}; markLoaded('dailyChecks'); scheduleRender(); };
  ref.on('value', cb);
  subs.push(() => ref.off('value', cb));
}

function startListeners() {
  ['members', 'profiles', 'birds', 'incubators', 'batches', 'bookings', 'contacts', 'maintenance', 'seasons'].forEach(k => listen(db.ref(k), k));
  listen(db.ref('catalog'), 'catalog', snap => snap.val());
  listen(db.ref('pushSubs'), 'pushSubs', snap => snap.val() || {});
  listen(db.ref('logs').limitToLast(40), 'logs', snap => {
    const arr = []; snap.forEach(c => { arr.push({ ...c.val(), id: c.key }); });
    return arr.reverse();
  });
  subscribeToday();
  setInterval(subscribeToday, 60 * 1000);   // يتبدل التفقد اليومي تلقائياً بعد منتصف الليل

  const metaRef = db.ref('meta');
  const metaCb = async snap => {
    S.meta = snap.val();
    if (!S.meta) { await initializeDatabase(); return; }
    markLoaded('meta');
    subscribeSeason(S.meta.seasonId);
    scheduleRender();
  };
  metaRef.on('value', metaCb, e => console.error('meta', e));
  subs.push(() => metaRef.off('value', metaCb));

  const conRef = db.ref('.info/connected');
  const conCb = snap => { S.connected = !!snap.val(); updateConnectionBadge(); };
  conRef.on('value', conCb);
  subs.push(() => conRef.off('value', conCb));
}

// أول تشغيل على قاعدة فارغة: إنشاء الموسم الأول والقيم الافتراضية (مرة واحدة فقط)
async function initializeDatabase() {
  const seasonId = newId('seasons');
  const res = await db.ref('meta').transaction(cur => cur || {
    seasonId, seasonName: `موسم ${new Date().getFullYear()}`, seasonStart: getTodayStr(),
    bankOpeningBalance: 0, createdAt: Date.now(), createdBy: auth.currentUser.uid
  });
  if (res.committed && res.snapshot.val().seasonId === seasonId) {
    const updates = {};
    DEFAULT_BIRDS.forEach(b => { updates['birds/' + newId('birds')] = b; });
    DEFAULT_INCUBATORS.forEach(i => { updates['incubators/' + newId('incubators')] = i; });
    await db.ref().update(updates);
    logAction('أنشأ قاعدة البيانات وبدأ ' + res.snapshot.val().seasonName);
  }
}

function handleLostAccess() {
  if (!S.me) return;
  showScreen('denied');
}

// ---------- مراقبة حالة الدخول ----------
function startAuth() {
  auth.onAuthStateChanged(async user => {
    if (!user) { S.me = null; clearTimeout(startWatchdog); showScreen('login'); return; }
    const key = emailKey(user.email);
    S.me = { uid: user.uid, email: user.email, key, name: user.displayName || user.email, photo: user.photoURL || '' };

    // فتح سريع من الذاكرة المحلية (يعمل بلا إنترنت)
    if (loadCache(user.uid) && S.meta) { S.ready = true; showScreen('app'); renderAll(); }
    else { showScreen('loading'); setLoadingStatus('التحقق من الحساب…'); armStartWatchdog(); }

    // التحقق من العضوية من الخادم (غير العضو لا يستطيع القراءة أصلاً فيُرفض الطلب)
    let isMember = false, offline = false;
    try {
      // بلا إنترنت قد ينتظر الطلب طويلاً، فنعتبره "بلا اتصال" بعد 8 ثوانٍ
      const snap = await Promise.race([
        db.ref('members/' + key).once('value'),
        new Promise((_, rej) => setTimeout(() => rej({ code: 'TIMEOUT' }), 8000))
      ]);
      isMember = snap.exists();
    } catch (e) {
      if (e.code !== 'PERMISSION_DENIED') offline = true;
    }
    if (!isMember && !offline) {
      // أول دخول على الإطلاق: صاحب البرنامج يُنشئ قائمة الأعضاء (القواعد تسمح بذلك لبريده فقط وحين تكون القائمة فارغة)
      try {
        await db.ref('members/' + key).set({ email: user.email.toLowerCase(), name: S.me.name, addedAt: TS, addedBy: user.uid, uid: user.uid });
        isMember = true;
        logAction('أنشأ قائمة الشركاء وأضاف نفسه كأول عضو');
      } catch (e) { /* ليس صاحب البرنامج وليس عضواً */ }
    }
    if (offline && S.ready) isMember = true;   // بلا إنترنت: نكمل بالذاكرة المحلية حتى يعود الاتصال
    if (!isMember) { showScreen(offline ? 'offline' : 'denied'); return; }

    // تسجيل المعرّف والاسم في ملف العضو والملف الشخصي
    // (بدون انتظار، حتى لا يتوقف الفتح إذا كان الاتصال ضعيفاً)
    db.ref('members/' + key).once('value').then(snap => {
      const m = snap.val() || {};
      if (m.uid !== user.uid) db.ref('members/' + key + '/uid').set(user.uid).catch(console.error);
      return db.ref('profiles/' + user.uid).once('value').then(p => {
        const prof = p.val() || {};
        return db.ref('profiles/' + user.uid).update({ email: user.email.toLowerCase(), photo: S.me.photo, lastSeen: TS, ...(prof.name ? {} : { name: m.name || S.me.name }) });
      });
    }).catch(console.error);

    showScreen(S.ready ? 'app' : 'loading');
    startListeners();
  });
}

function onDataReady() {
  showScreen('app');
  // تسجيل الدخول في السجل مرة في اليوم لكل جهاز (حتى يعرف الشركاء من فتح البرنامج)
  try {
    const k = 'eh_login_' + S.me.uid, today = getTodayStr();
    if (localStorage.getItem(k) !== today) { localStorage.setItem(k, today); logAction('👋 فتح البرنامج'); }
  } catch (e) { /* */ }
  setTimeout(ensureCatalog, 1500);
  setTimeout(() => { if (typeof subscribePush === 'function') subscribePush(); }, 2500);
  renderAll();

}

// ---------- الكتابة ----------
function reportWriteError(e) {
  console.error(e);
  toast(e && e.code === 'PERMISSION_DENIED' ? '⛔ رُفضت العملية من قواعد الحماية.' : '⚠️ تعذر الحفظ: ' + (e.message || e), { error: true });
}
// الكتابة لا تنتظر الخادم: Firebase يحدّث الشاشة فوراً ويرفع التعديل عند توفر الإنترنت
const stripId = v => { if (v && typeof v === 'object' && 'id' in v) { const { id, ...rest } = v; return rest; } return v; };
function dbSet(path, value) { return db.ref(path).set(stripId(value)).catch(reportWriteError); }
function dbUpdate(path, value) { return db.ref(path).update(value).catch(reportWriteError); }
function dbRemove(path) { return db.ref(path).remove().catch(reportWriteError); }

// سجل الحركات الدائم: لا يمكن تعديله أو حذفه (قواعد الحماية)
function logAction(action) {
  if (!auth.currentUser) return;
  const ref = db.ref('logs').push();
  ref.set({ uid: auth.currentUser.uid, name: myName(), action: String(action).slice(0, 500), at: TS })
    .then(() => { if (typeof notifyPushServer === 'function') notifyPushServer(ref.key); })
    .catch(console.error);
}

// السجلات المالية: تُنشأ ولا تُحذف ولا يُغيَّر مبلغها؛ الإلغاء فقط
const MONEY = ['sales', 'expenses', 'settlements', 'adjustments', 'mortality'];
function createMoney(coll, data, logText) {
  const id = newId(coll);
  const rec = { ...data, seasonId: S.meta.seasonId, date: data.date || getTodayStr(), by: S.me.uid, byName: myName(), at: TS };
  dbSet(`${coll}/${id}`, rec);
  if (logText) logAction(logText);
  return id;
}
function voidMoney(coll, id, reason, logText) {
  dbUpdate(`${coll}/${id}`, { voided: true, voidedBy: S.me.uid, voidedByName: myName(), voidedAt: TS, voidReason: String(reason || 'إلغاء').slice(0, 200) });
  if (logText) logAction(logText);
}

// ---------- الأسماء والشركاء ----------
function myName() { return S.me ? (S.profiles[S.me.uid]?.name || S.members[S.me.key]?.name || S.me.name) : ''; }
function nameOf(uid) {
  if (!uid) return '—';
  if (S.profiles[uid]?.name) return S.profiles[uid].name;
  const m = Object.values(S.members).find(x => x.uid === uid);
  return m ? (m.name || m.email) : 'شريك سابق';
}
// الشركاء الذين دخلوا البرنامج مرة على الأقل (لهم معرّف)
function partnerList() {
  const map = new Map();
  Object.values(S.members).forEach(m => { if (m.uid) map.set(m.uid, nameOf(m.uid)); });
  // من لهم حركات مالية ثم أزيلوا من القائمة يظلون في الحسابات
  [...live(S.sales), ...live(S.expenses)].forEach(r => { if (r.by && !map.has(r.by)) map.set(r.by, nameOf(r.by)); });
  [...live(S.settlements), ...live(S.adjustments)].forEach(r => { if (r.partnerUid && !map.has(r.partnerUid)) map.set(r.partnerUid, nameOf(r.partnerUid)); });
  return [...map.entries()].map(([uid, name]) => ({ uid, name }));
}

// ---------- الحسابات ----------
// ---------- مصادر الدفع ----------
// custody: من النقد/الحساب الذي بيد الشريك (يُخصم مما بيده)
// bank_transfer: تحويل من حساب المشروع (يُخصم من البنك مع رسوم التحويل)
// bank_card: بطاقة حساب المشروع (يُخصم من البنك)
const payFromOf = e => e.payFrom || 'custody';   // المشتريات المسجلة قبل هذا التحديث تُعامل كأنها من العهدة
const isBankPaid = e => payFromOf(e) === 'bank_transfer' || payFromOf(e) === 'bank_card';
const transferFee = () => (S.meta && S.meta.transferFee != null ? num(S.meta.transferFee) : 0.58);

// ما بيد الشريك للمشروع (موجب) أو ما له على المشروع (سالب)
function partnerBalance(uid) {
  let b = 0;
  live(S.sales).forEach(s => { if (s.by === uid) b += num(s.total); });
  live(S.expenses).forEach(e => { if (e.by === uid && !isBankPaid(e)) b -= num(e.amount) + num(e.fee); });
  live(S.settlements).forEach(s => { if (s.partnerUid === uid) b -= num(s.amount) + num(s.fee); });
  live(S.adjustments).forEach(a => { if (a.partnerUid === uid) b += num(a.amount); });
  return round2(b);
}
const round2 = v => Math.round(v * 100) / 100;

// هل تدخل الحركة في رصيد البنك؟ الحركات المؤرخة قبل تاريخ الرصيد الافتتاحي مضمّنة فيه أصلاً
function countsForBank(r) {
  const od = S.meta && S.meta.bankOpeningDate;
  if (!od) return true;
  if (r.date > od) return true;
  if (r.date < od) return false;
  return num(r.at) > num(S.meta.bankOpeningSetAt);
}
// حركات البنك: [{ date, at, amount (+/-), desc, kind, counted, rec }]
function bankMovements() {
  const out = [];
  live(S.settlements).forEach(s => out.push({ date: s.date, at: num(s.at), amount: num(s.amount), kind: num(s.amount) >= 0 ? 'deposit' : 'withdraw',
    desc: `${num(s.amount) >= 0 ? 'إيداع من' : 'سحب إلى'} ${s.partnerName}${s.note ? ' - ' + s.note : ''}`, rec: s }));
  live(S.expenses).filter(isBankPaid).forEach(e => {
    out.push({ date: e.date, at: num(e.at), amount: -num(e.amount), kind: payFromOf(e), desc: `${payFromOf(e) === 'bank_card' ? 'بطاقة' : 'تحويل'}: ${expenseLabel(e)} (${e.byName})`, rec: e });
    if (num(e.fee)) out.push({ date: e.date, at: num(e.at) + 1, amount: -num(e.fee), kind: 'fee', desc: 'رسوم تحويل', rec: e });
  });
  out.forEach(m => { m.counted = countsForBank(m); });
  return out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.at - b.at));
}
function bankBalance() {
  return round2(num(S.meta?.bankOpeningBalance) + bankMovements().filter(m => m.counted).reduce((s, m) => s + m.amount, 0));
}
// حركات عهدة شريك: مبيعاته، مشترياته من العهدة، إيداعاته، الذمم
function custodyMovements(uid) {
  const out = [];
  live(S.sales).filter(s => s.by === uid).forEach(s => out.push({ date: s.date, at: num(s.at), amount: num(s.total), desc: `بيع ${s.qty} ${s.birdName}${s.buyer ? ' - ' + s.buyer : ''} (${s.recvVia === 'transfer' ? 'تحويل لحسابه' : 'نقداً'})` }));
  live(S.expenses).filter(e => e.by === uid && !isBankPaid(e)).forEach(e => out.push({ date: e.date, at: num(e.at), amount: -(num(e.amount) + num(e.fee)), desc: `شراء: ${expenseLabel(e)}` }));
  live(S.settlements).filter(s => s.partnerUid === uid).forEach(s => {
    out.push({ date: s.date, at: num(s.at), amount: -num(s.amount), desc: num(s.amount) >= 0 ? 'إيداع في حساب المشروع' : 'استلام من حساب المشروع' });
    if (num(s.fee)) out.push({ date: s.date, at: num(s.at) + 1, amount: -num(s.fee), desc: 'رسوم تحويل الإيداع' });
  });
  live(S.adjustments).filter(a => a.partnerUid === uid).forEach(a => out.push({ date: a.date, at: num(a.at), amount: num(a.amount), desc: a.note || 'ذمة' }));
  return out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.at - b.at));
}
function totalFees() {
  return round2(live(S.expenses).reduce((s, e) => s + num(e.fee), 0) + live(S.settlements).reduce((s, x) => s + num(x.fee), 0));
}
function expenseLabel(e) {
  if (typeof catOf !== 'function') return e.category || '';
  const c = catOf(expenseCat(e));
  return c.key === 'feed' ? `${c.label} - ${expenseFeedType(e)}${e.bags ? ` (${e.bags} كيس)` : ''}` : c.key === 'maint' && e.part ? `${e.part}` : (e.category || c.label);
}
function totalDiscounts() { return round2(live(S.sales).reduce((s, x) => s + num(x.discount), 0)); }
function totalSales() { return live(S.sales).reduce((s, x) => s + num(x.total), 0); }
// المصروفات تشمل رسوم التحويل البنكية (تكلفة على المشروع)
function totalExpenses() { return round2(live(S.expenses).reduce((s, x) => s + num(x.amount), 0) + totalFees()); }
function lotStats(lot) {
  const sold = live(S.sales).filter(s => s.lotId === lot.id).reduce((a, s) => a + num(s.qty), 0);
  const dead = live(S.mortality).filter(m => m.lotId === lot.id).reduce((a, m) => a + num(m.qty), 0);
  const revenue = live(S.sales).filter(s => s.lotId === lot.id).reduce((a, s) => a + num(s.total), 0);
  return { sold, dead, revenue, remaining: num(lot.hatched) - sold - dead };
}
function batchEggs(b) { return num(b.eggCount) - num(b.removed); }   // الموجود فعلاً بعد الفحص الضوئي
function incubatorUsed(incId) { return vals(S.batches).filter(b => b.incubatorId === incId).reduce((s, b) => s + batchEggs(b), 0); }
function shelfUsed(incId, shelf) { return vals(S.batches).filter(b => b.incubatorId === incId && num(b.shelf) === num(shelf)).reduce((s, b) => s + batchEggs(b), 0); }

// ---------- النسخ الاحتياطي اليومي التلقائي ----------
const BACKUP_KEYS = ['catalog', 'birds', 'incubators', 'batches', 'lots', 'bookings', 'contacts', 'maintenance', 'meta', 'sales', 'expenses', 'settlements', 'adjustments', 'mortality', 'seasons'];
function snapshotData() {
  const o = { version: 2, takenAt: Date.now() };
  BACKUP_KEYS.forEach(k => { o[k] = S[k]; });
  return o;
}
async function runDailyBackup() {
  if (!S.ready || !S.connected || !fullyLoaded) return;   // لا نأخذ نسخة ناقصة
  const ref = db.ref('backups/' + getTodayStr());
  try {
    const snap = await ref.child('byName').once('value');
    if (snap.exists()) { S._lastBackupInfo = `✅ نسخة اليوم موجودة (بواسطة ${snap.val()})`; return; }
    const data = JSON.stringify(snapshotData());
    await ref.set({ at: TS, by: S.me.uid, byName: myName(), size: data.length, data });
    S._lastBackupInfo = '✅ أُخذت نسخة اليوم الآن';
    scheduleRender();
  } catch (e) {
    // شريك آخر أخذ نسخة اليوم في نفس اللحظة: لا مشكلة
    if (e.code !== 'PERMISSION_DENIED') console.error('backup', e);
  }
}
