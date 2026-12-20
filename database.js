const DB_KEY = 'egg_hatchery_db_v1';
const USER_KEY = 'egg_hatchery_user_v1';
const FB_URL_KEY = 'egg_hatchery_fb_url_v1';
const DEFAULT_FB_URL = 'https://egg-hatchery-2aff2-default-rtdb' + '.europe-west1.firebasedatabase.app';

const defaultData = {
  teamPin: '1234',
  users: [],
  birds: [
    { id: 'chicken', name: 'دجاج', totalDays: 21, moveDay: 18, sprayStartDay: 0 },
    { id: 'quail', name: 'سمان', totalDays: 17, moveDay: 14, sprayStartDay: 0 },
    { id: 'pekin', name: 'بط بكيني / شرشيري', totalDays: 28, moveDay: 25, sprayStartDay: 19 },
    { id: 'muscovy', name: 'بط مصري / مسكوفي', totalDays: 35, moveDay: 32, sprayStartDay: 10 },
    { id: 'turkey', name: 'رومي', totalDays: 28, moveDay: 25, sprayStartDay: 20 }
  ],
  incubators: [
    { id: 'inc1', name: 'فقاسة صينية 1', type: 'turner', shelvesCount: 10, shelfCapacity: 100 },
    { id: 'inc2', name: 'فقاسة صينية 2', type: 'turner', shelvesCount: 10, shelfCapacity: 100 },
    { id: 'inc3', name: 'فقاسة إيطالية', type: 'turner', shelvesCount: 5, shelfCapacity: 100 },
    { id: 'inc4', name: 'فقاسة محلية', type: 'turner', shelvesCount: 4, shelfCapacity: 60 },
    { id: 'hatch1', name: 'فقاسة الفقس (الحاضنة)', type: 'hatcher', shelvesCount: 15, shelfCapacity: 100 }
  ],
  batches: [],
  archive: [],
  expenses: [],
  completedTasks: {},
  activityLogs: []
};

let appData = JSON.parse(JSON.stringify(defaultData));

function getFirebaseUrl() {
  const saved = localStorage.getItem(FB_URL_KEY);
  if (!saved || saved.length < 35) return DEFAULT_FB_URL;
  return saved;
}

function setFirebaseUrl(url) {
  const cleanUrl = url.trim().replace(/\/$/, '');
  localStorage.setItem(FB_URL_KEY, cleanUrl.length >= 35 ? cleanUrl : DEFAULT_FB_URL);
}

function getCurrentUser() {
  const u = localStorage.getItem(USER_KEY);
  return u ? JSON.parse(u) : null;
}

function setCurrentUser(userObj) {
  localStorage.setItem(USER_KEY, JSON.stringify(userObj));
}

function logoutUser() {
  localStorage.removeItem(USER_KEY);
}

// ===== أدوات الحماية من حقن الأكواد =====
// esc: لأي نص يُدرج داخل HTML (أسماء، ملاحظات، أرقام...)
function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
// jsArg: لأي قيمة تُمرَّر داخل onclick="..." (يجب أن تكون الخاصية بين علامتي تنصيص مزدوجتين)
function jsArg(value) {
  return esc(JSON.stringify(String(value ?? '')));
}
// csvCell: خلية آمنة لملف CSV (تحمي من الفواصل وعلامات التنصيص ومعادلات Excel)
function csvCell(value) {
  let s = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(s) && isNaN(Number(s))) s = "'" + s;
  return '"' + s.replace(/"/g, '""') + '"';
}

// ===== المزامنة =====
const PENDING_KEY = 'egg_hatchery_pending_push_v1';
let pendingPush = localStorage.getItem(PENDING_KEY) === '1';

function setPendingPush(value) {
  pendingPush = value;
  if (value) localStorage.setItem(PENDING_KEY, '1');
  else localStorage.removeItem(PENDING_KEY);
  const btn = document.getElementById('syncBtn');
  if (btn) {
    btn.textContent = value ? '⚠️' : '🔄';
    btn.title = value ? 'توجد تعديلات لم تُرفع للسحابة بعد (اضغط لإعادة المحاولة)' : 'مزامنة';
  }
}

async function initDatabase(onDataUpdated) {
  const saved = localStorage.getItem(DB_KEY);
  if (saved) appData = { ...defaultData, ...JSON.parse(saved) };
  setPendingPush(pendingPush);
  const fbUrl = getFirebaseUrl();
  if (fbUrl) {
    await pullFromCloud();
    if (onDataUpdated) onDataUpdated();
    setInterval(async () => {
      const changed = await pullFromCloud();
      if (changed && onDataUpdated) onDataUpdated();
    }, 5000);
  }
}

async function pullFromCloud() {
  const fbUrl = getFirebaseUrl();
  if (!fbUrl) return false;
  // إذا كانت هناك تعديلات محلية لم تُرفع (انقطاع إنترنت)، نرفعها أولاً ولا نسمح للسحابة بمسحها
  if (pendingPush) {
    const ok = await pushToCloud();
    if (!ok) return false;
  }
  try {
    const res = await fetch(fbUrl + '/eggHatcheryData.json');
    if (!res.ok) return false;
    const cloudData = await res.json();
    if (cloudData) {
      const merged = {
        ...defaultData, ...cloudData,
        users: cloudData.users || [],
        birds: cloudData.birds || defaultData.birds,
        incubators: cloudData.incubators || defaultData.incubators,
        batches: cloudData.batches || [],
        archive: cloudData.archive || [],
        expenses: cloudData.expenses || [],
        completedTasks: cloudData.completedTasks || {},
        activityLogs: cloudData.activityLogs || []
      };
      if (JSON.stringify(appData) !== JSON.stringify(merged)) {
        appData = merged;
        localStorage.setItem(DB_KEY, JSON.stringify(merged));
        return true;
      }
    } else {
      await pushToCloud();
    }
  } catch (e) { console.error(e); }
  return false;
}

async function pushToCloud() {
  const fbUrl = getFirebaseUrl();
  if (!fbUrl) return false;
  try {
    const res = await fetch(fbUrl + '/eggHatcheryData.json', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(appData)
    });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    setPendingPush(false);
    return true;
  } catch (e) {
    console.error(e);
    setPendingPush(true);
    return false;
  }
}

// حذف السجلات القديمة التي لم تعد لها حاجة حتى لا تكبر قاعدة البيانات بلا حد
function pruneOldData() {
  const today = getTodayStr();
  const batchIds = new Set(appData.batches.map(b => b.id));
  const archiveIds = new Set(appData.archive.map(a => a.id));
  const tasks = appData.completedTasks || {};
  Object.keys(tasks).forEach(key => {
    let m;
    if ((m = key.match(/^spray_(.+)_(\d{4}-\d{2}-\d{2})$/))) {
      if (!batchIds.has(m[1]) || getDaysElapsed(m[2]) > 3) delete tasks[key];
    } else if ((m = key.match(/^(move|hatch)_(.+)$/))) {
      if (!batchIds.has(m[2])) delete tasks[key];
    } else if ((m = key.match(/^vac_(.+)_d\d+$/))) {
      if (!archiveIds.has(m[1])) delete tasks[key];
    }
  });
  if (appData.dailyChecks) {
    Object.keys(appData.dailyChecks).forEach(day => {
      if (day !== today && getDaysElapsed(day) > 30) delete appData.dailyChecks[day];
    });
  }
}

async function saveDB(actionMessage = null) {
  const user = getCurrentUser();
  if (actionMessage && user) {
    const timeStr = new Date().toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit' });
    appData.activityLogs.unshift({ id: Date.now(), user: user.name, action: actionMessage, date: getTodayStr(), time: timeStr });
    if (appData.activityLogs.length > 60) appData.activityLogs = appData.activityLogs.slice(0, 60);
  }
  pruneOldData();
  localStorage.setItem(DB_KEY, JSON.stringify(appData));
  const ok = await pushToCloud();
  if (!ok) alert('⚠️ تم الحفظ على هذا الجهاز فقط لتعذر الاتصال بالسحابة. سيُرفع تلقائياً عند عودة الإنترنت (الزر ⚠️ أعلى الشاشة).');
  return ok;
}

function getTodayStr() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function getDaysElapsed(startDateStr) {
  return Math.floor((new Date(getTodayStr() + 'T00:00:00') - new Date(startDateStr + 'T00:00:00')) / (1000 * 60 * 60 * 24));
}

function addDaysToDate(dateStr, days) {
  const date = new Date(dateStr + 'T00:00:00');
  date.setDate(date.getDate() + Number(days || 0));
  // نبني التاريخ بالتوقيت المحلي؛ toISOString يحوّله لتوقيت غرينتش فيتأخر يوماً في السعودية
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
