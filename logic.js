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
  const fbInput = document.getElementById('loginFbUrl').value.trim();

  if (!name) return alert('الرجاء كتابة اسمك');
  if (fbInput) {
    setFirebaseUrl(fbInput);
    await pullFromCloud();
  }
  if (pin !== appData.teamPin) {
    return alert('رمز الدخول غير صحيح! (الافتراضي: 1234)');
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

function renderAll() {
  renderTasks();
  renderIncubators();
  renderAddFormOptions();
  renderArchive();
  renderSettings();
}

function getIncubatorUsedEggs(incId) {
  return appData.batches
    .filter(b => b.incubatorId === incId)
    .reduce((sum, b) => sum + Number(b.eggCount), 0);
}

function getShelfUsedEggs(incId, shelfNum) {
  return appData.batches
    .filter(b => b.incubatorId === incId && Number(b.shelf) === Number(shelfNum))
    .reduce((sum, b) => sum + Number(b.eggCount), 0);
}

function renderTasks() {
  const container = document.getElementById('tasksList');
  const today = getTodayStr();
  let html = '';
  let tasksCount = 0;

  appData.batches.forEach(batch => {
    const bird = appData.birds.find(b => b.id === batch.birdId);
    const inc = appData.incubators.find(i => i.id === batch.incubatorId);
    if (!bird || !inc) return;

    const daysElapsed = getDaysElapsed(batch.startDate);
    const taskKeySpray = `spray_${batch.id}_${today}`;
    const taskKeyMove = `move_${batch.id}`;
    const taskKeyHatch = `hatch_${batch.id}`;

    if (inc.type === 'turner' && bird.sprayStartDay > 0 && daysElapsed >= bird.sprayStartDay && daysElapsed < bird.moveDay && !appData.completedTasks[taskKeySpray]) {
      tasksCount++;
      html += `<div class="task-item"><div class="task-info"><h4>💧 مطلوب رش بالماء (${bird.name})</h4><p><strong>المكان:</strong> ${inc.name} - <strong>رف ${batch.shelf}</strong><br>اليوم ${daysElapsed} من ${bird.totalDays} | الكمية: ${batch.eggCount} بيضة</p></div><button class="btn btn-blue btn-sm" onclick="completeSpray('${batch.id}', '${inc.name}', ${batch.shelf}, '${bird.name}')">تم الرش ✅</button></div>`;
    }

    if (inc.type === 'turner' && daysElapsed >= bird.moveDay && !appData.completedTasks[taskKeyMove]) {
      tasksCount++;
      html += `<div class="task-item move"><div class="task-info"><h4>📦 نقل لفقاسة الفقس (${bird.name})</h4><p><strong>من:</strong> ${inc.name} - <strong>رف ${batch.shelf}</strong><br>اليوم ${daysElapsed} | الكمية: ${batch.eggCount} بيضة</p></div><button class="btn btn-orange btn-sm" onclick="openMoveModal('${batch.id}')">نقل الآن ➔</button></div>`;
    }

    if (daysElapsed >= bird.totalDays && !appData.completedTasks[taskKeyHatch]) {
      tasksCount++;
      html += `<div class="task-item hatch"><div class="task-info"><h4>🐣 موعد الفقس المتوقع (${bird.name})</h4><p><strong>المكان:</strong> ${inc.name} - <strong>رف ${batch.shelf}</strong><br>أتمت ${daysElapsed} يوماً | الكمية: ${batch.eggCount} بيضة</p></div><button class="btn btn-primary btn-sm" style="width:auto;" onclick="finishBatch('${batch.id}')">تسجيل الفقس 📝</button></div>`;
    }
  });

  container.innerHTML = tasksCount === 0 ? '<div class="card" style="text-align:center; color:var(--muted); padding:20px;">🎉 لا توجد مهام رش أو نقل متبقية اليوم!</div>' : html;

  const logsContainer = document.getElementById('recentLogsList');
  logsContainer.innerHTML = appData.activityLogs.length === 0 ? '<p style="color:var(--muted); font-size:0.85rem;">لا توجد نشاطات بعد.</p>' : appData.activityLogs.slice(0, 10).map(log => `<div class="log-item"><span><strong>${log.user}:</strong> ${log.action}</span><span style="color:var(--muted); font-size:0.75rem;">${log.time}</span></div>`).join('');
}

async function completeSpray(batchId, incName, shelf, birdName) {
  appData.completedTasks[`spray_${batchId}_${getTodayStr()}`] = true;
  await saveDB(`رش الماء (${birdName}) في ${incName} - رف ${shelf}`);
  renderAll();
}

function openMoveModal(batchId) {
  const batch = appData.batches.find(b => b.id === batchId);
  const hatchers = appData.incubators.filter(i => i.type === 'hatcher');
  if (!batch || hatchers.length === 0) return alert('لا توجد فقاسة مخصصة للفقس!');
  const target = hatchers[0];
  const shelf = prompt(`نقل (${batch.eggCount} بيضة) إلى ${target.name}.\nأدخل رقم السلة/الرف (1 إلى ${target.shelvesCount}):`, '1');
  if (!shelf) return;
  batch.incubatorId = target.id;
  batch.shelf = Number(shelf) || 1;
  appData.completedTasks[`move_${batchId}`] = true;
  saveDB(`نقل (${batch.eggCount} بيضة) إلى ${target.name} - سلة ${batch.shelf}`).then(() => renderAll());
}

async function finishBatch(batchId) {
  const batch = appData.batches.find(b => b.id === batchId);
  if (!batch) return;
  const bird = appData.birds.find(b => b.id === batch.birdId);
  const hatchedStr = prompt(`البيض المدخل: ${batch.eggCount} (${bird ? bird.name : ''}).\nكم صوصاً فقس بنجاح؟`, batch.eggCount);
  if (hatchedStr === null) return;
  const hatchedCount = Number(hatchedStr) || 0;
  const rate = batch.eggCount > 0 ? Math.round((hatchedCount / batch.eggCount) * 100) : 0;

  appData.archive.unshift({
    id: batch.id,
    birdName: bird ? bird.name : 'غير محدد',
    startDate: batch.startDate,
    endDate: getTodayStr(),
    eggCount: batch.eggCount,
    hatchedCount: hatchedCount,
    hatchRate: rate
  });
  appData.batches = appData.batches.filter(b => b.id !== batchId);
  await saveDB(`سجل فقس ${bird ? bird.name : ''}: ${hatchedCount}/${batch.eggCount} (${rate}%)`);
  renderAll();
}
