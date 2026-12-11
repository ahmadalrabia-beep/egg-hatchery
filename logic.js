document.addEventListener('DOMContentLoaded', async () => {
  checkAuth();
  await initDatabase(() => {
    renderAll();
    notifyNewActivity();
  });
  renderAll();
  requestNotificationPermission();
});

let lastLogId = null;
function notifyNewActivity() {
  if (!appData.activityLogs || appData.activityLogs.length === 0) return;
  const latest = appData.activityLogs[0];
  const currentUser = getCurrentUser();
  if (lastLogId && latest.id !== lastLogId && currentUser && latest.user !== currentUser.name) {
    if (typeof playAlertBeep === 'function') playAlertBeep('partner');
    sendSystemNotification('تحديث من شريكك: ' + latest.user, latest.action);
  }
  lastLogId = latest.id;
}

function checkAuth() {
  const user = getCurrentUser();
  const overlay = document.getElementById('loginOverlay');
  if (user) {
    overlay.style.display = 'none';
    document.getElementById('headerUserName').textContent = '👤 ' + user.name;
  } else {
    overlay.style.display = 'flex';
  }
}

async function handleLogin(e) {
  e.preventDefault();
  const name = document.getElementById('loginName').value.trim();
  const pin = document.getElementById('loginPin').value.trim();

  if (!name) return alert('الرجاء كتابة اسمك');
  await pullFromCloud();

  if (pin !== appData.teamPin) {
    return alert('رمز الدخول غير صحيح!');
  }

  let existingUser = appData.users.find(u => u.name === name);
  if (!existingUser) {
    existingUser = { id: 'u_' + Date.now(), name: name, joined: getTodayStr() };
    appData.users.push(existingUser);
  }
  setCurrentUser(existingUser);
  await saveDB(`انضم الشريك (${name}) للعمل`);
  checkAuth();
  renderAll();
}

function handleLogout() {
  if (confirm('هل تريد تسجيل الخروج لتبديل المستخدم؟')) {
    logoutUser();
    checkAuth();
  }
}

function switchTab(tabId) {
  document.querySelectorAll('.tab-content').forEach(el => el.classList.remove('active'));
  document.querySelectorAll('.nav-btn').forEach(el => el.classList.remove('active'));
  document.getElementById('tab-' + tabId).classList.add('active');
  document.getElementById('nav-' + tabId).classList.add('active');
  renderAll();
}

function getIncubatorUsedEggs(incId) {
  return appData.batches.filter(b => b.incubatorId === incId).reduce((sum, b) => sum + Number(b.eggCount), 0);
}

function getShelfUsedEggs(incId, shelfNum) {
  return appData.batches.filter(b => b.incubatorId === incId && Number(b.shelf) === Number(shelfNum)).reduce((sum, b) => sum + Number(b.eggCount), 0);
}
