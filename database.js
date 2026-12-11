const DB_KEY = 'egg_hatchery_db_v1';
const USER_KEY = 'egg_hatchery_user_v1';
const FB_URL_KEY = 'egg_hatchery_fb_url_v1';
const DEFAULT_FB_URL = 'https://firebasedatabase.app';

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
  return localStorage.getItem(FB_URL_KEY) || DEFAULT_FB_URL;
}

function setFirebaseUrl(url) {
  const cleanUrl = url.trim().replace(/\/$/, '');
  localStorage.setItem(FB_URL_KEY, cleanUrl || DEFAULT_FB_URL);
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
