const DB_KEY = 'egg_hatchery_db_v1';
const USER_KEY = 'egg_hatchery_user_v1';
const FB_URL_KEY = 'egg_hatchery_fb_url_v1';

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
  completedTasks: {},
  activityLogs: []
};

let appData = JSON.parse(JSON.stringify(defaultData));

function getFirebaseUrl() {
  return localStorage.getItem(FB_URL_KEY) || '';
}

function setFirebaseUrl(url) {
  const cleanUrl = url.trim().replace(/\/$/, '');
  localStorage.setItem(FB_URL_KEY, cleanUrl);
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

async function initDatabase(onDataUpdated) {
  const saved = localStorage.getItem(DB_KEY);
  if (saved) {
    appData = { ...defaultData, ...JSON.parse(saved) };
  }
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
  try {
    const res = await fetch(`${fbUrl}/eggHatcheryData.json`);
    if (!res.ok) return false;
    const cloudData = await res.json();
    if (cloudData) {
      const merged = {
        ...defaultData,
        ...cloudData,
        users: cloudData.users || [],
        birds: cloudData.birds || defaultData.birds,
        incubators: cloudData.incubators || defaultData.incubators,
        batches: cloudData.batches || [],
        archive: cloudData.archive || [],
        completedTasks: cloudData.completedTasks || {},
        activityLogs: cloudData.activityLogs || []
      };
      const oldStr = JSON.stringify(appData);
      const newStr = JSON.stringify(merged);
      if (oldStr !== newStr) {
        appData = merged;
        localStorage.setItem(DB_KEY, newStr);
        return true;
      }
    } else {
      await pushToCloud();
    }
  } catch (e) {
    console.error('Sync error:', e);
  }
  return false;
}

async function pushToCloud() {
  const fbUrl = getFirebaseUrl();
  if (!fbUrl) return;
  try {
    await fetch(`${fbUrl}/eggHatcheryData.json`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(appData)
    });
  } catch (e) {
    console.error('Push error:', e);
  }
}

async function saveDB(actionMessage = null) {
  const user = getCurrentUser();
  if (actionMessage && user) {
    const now = new Date();
    const timeStr = now.toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit' });
    appData.activityLogs.unshift({
      id: Date.now(),
      user: user.name,
      action: actionMessage,
      date: getTodayStr(),
      time: timeStr
    });
    if (appData.activityLogs.length > 60) {
      appData.activityLogs = appData.activityLogs.slice(0, 60);
    }
  }
  localStorage.setItem(DB_KEY, JSON.stringify(appData));
  await pushToCloud();
}

function getTodayStr() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getDaysElapsed(startDateStr) {
  const start = new Date(startDateStr + 'T00:00:00');
  const today = new Date(getTodayStr() + 'T00:00:00');
  const diffTime = today - start;
  return Math.floor(diffTime / (1000 * 60 * 60 * 24));
}

function addDaysToDate(dateStr, days) {
  const date = new Date(dateStr + 'T00:00:00');
  date.setDate(date.getDate() + days);
  return date.toISOString().split('T')[0];
}
