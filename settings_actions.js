function unlockAdminSettings() {
  const adminPass = prompt('أدخل رمز المدير لفتح إعدادات المزامنة ورمز الفريق:');
  if (adminPass === '9999') {
    document.getElementById('adminCloudCard').style.display = 'block';
  } else if (adminPass !== null) {
    alert('رمز المدير غير صحيح!');
  }
}

async function clearActivityLogs() {
  // سجل الحركات هو أداة المراقبة بين الشركاء، فمسحه من صلاحيات المدير فقط
  if (typeof checkManagerPin === 'function' && !checkManagerPin()) return;
  if (!confirm('هل تريد مسح جميع الحركات السابقة من السجل؟')) return;
  appData.activityLogs = [];
  await saveDB('قام المدير بتنظيف سجل الحركات');
  renderAll();
}

async function saveCloudSettings() {
  const pin = document.getElementById('setTeamPin').value.trim();
  if (pin) appData.teamPin = pin;
  await saveDB('حدّث رمز دخول الفريق');
  alert('تم حفظ رمز الفريق الجديد بنجاح!');
  renderAll();
}

// يقرأ عدداً صحيحاً موجباً من المستخدم، ويعيد null عند الإلغاء أو الإدخال الخاطئ
function askPositiveInt(message, def, min = 1) {
  const str = prompt(message, def);
  if (str === null) return null;
  const n = Number(str);
  if (!Number.isInteger(n) || n < min) {
    alert('الرجاء إدخال رقم صحيح' + (min > 0 ? ' أكبر من صفر' : '') + '!');
    return null;
  }
  return n;
}

async function addNewIncubator() {
  const name = (prompt('اسم الفقاسة الجديدة:') || '').trim();
  if (!name) return;
  const type = confirm('هل هي فقاسة تقليب؟ (موافق = تقليب / إلغاء = حاضنة فقس)') ? 'turner' : 'hatcher';
  const shelvesCount = askPositiveInt('عدد الرفوف الفعلي:', '10'); if (shelvesCount === null) return;
  const shelfCapacity = askPositiveInt('سعة الرف الواحد (بيضة):', '100'); if (shelfCapacity === null) return;
  appData.incubators.push({ id: 'inc_' + Date.now(), name, type, shelvesCount, shelfCapacity });
  await saveDB(`أضاف فقاسة: ${name}`);
  renderAll();
}

async function editIncubator(incId) {
  const inc = appData.incubators.find(i => i.id === incId);
  if (!inc) return;
  const name = (prompt('اسم الفقاسة:', inc.name) || '').trim();
  if (!name) return;
  const shelvesCount = askPositiveInt('عدد الرفوف الفعلي:', inc.shelvesCount); if (shelvesCount === null) return;
  const shelfCapacity = askPositiveInt('سعة الرف الواحد:', inc.shelfCapacity); if (shelfCapacity === null) return;
  const stranded = appData.batches.filter(b => b.incubatorId === inc.id && Number(b.shelf) > shelvesCount);
  if (stranded.length) return alert(`لا يمكن تقليل الرفوف إلى ${shelvesCount}: توجد دفعات على رفوف أعلى (${stranded.map(b => 'رف ' + b.shelf).join('، ')}).`);
  inc.name = name;
  inc.shelvesCount = shelvesCount;
  inc.shelfCapacity = shelfCapacity;
  await saveDB(`عدّل مواصفات ${name}`);
  renderAll();
}

async function deleteIncubator(incId) {
  const inc = appData.incubators.find(i => i.id === incId);
  if (!inc) return;
  const active = appData.batches.filter(b => b.incubatorId === incId);
  if (active.length) {
    return alert(`لا يمكن حذف (${inc.name}) لأن فيها ${active.length} دفعة نشطة (${active.reduce((s, b) => s + Number(b.eggCount), 0)} بيضة). انقلها أو سجّل فقسها أولاً.`);
  }
  if (!confirm(`حذف (${inc.name})؟`)) return;
  appData.incubators = appData.incubators.filter(i => i.id !== incId);
  await saveDB(`حذف فقاسة: ${inc.name}`);
  renderAll();
}

// التحقق من منطقية مواعيد الطائر
function validateBirdDays(totalDays, moveDay, sprayStartDay) {
  if (moveDay >= totalDays) return 'يوم النقل يجب أن يكون قبل نهاية مدة التفقيس.';
  if (sprayStartDay < 0 || (sprayStartDay > 0 && sprayStartDay >= moveDay)) return 'يوم بداية الرش يجب أن يكون قبل يوم النقل (أو 0 بدون رش).';
  return null;
}

async function addNewBird() {
  const name = (prompt('اسم الطائر الجديد:') || '').trim();
  if (!name) return;
  const totalDays = askPositiveInt('إجمالي أيام التفقيس:', '28'); if (totalDays === null) return;
  const moveDay = askPositiveInt('يوم النقل لحاضنة الفقس:', String(Math.max(1, totalDays - 3))); if (moveDay === null) return;
  const sprayStartDay = askPositiveInt('يوم بداية الرش (0 = بدون رش):', '0', 0); if (sprayStartDay === null) return;
  const err = validateBirdDays(totalDays, moveDay, sprayStartDay);
  if (err) return alert(err);
  appData.birds.push({ id: 'bird_' + Date.now(), name, totalDays, moveDay, sprayStartDay });
  await saveDB(`أضاف طائر: ${name}`);
  renderAll();
}

async function editBird(birdId) {
  const b = appData.birds.find(x => x.id === birdId);
  if (!b) return;
  const totalDays = askPositiveInt(`إجمالي الأيام لـ (${b.name}):`, b.totalDays); if (totalDays === null) return;
  const moveDay = askPositiveInt(`يوم النقل لـ (${b.name}):`, b.moveDay); if (moveDay === null) return;
  const sprayStartDay = askPositiveInt('يوم بداية الرش (0 = بدون):', b.sprayStartDay, 0); if (sprayStartDay === null) return;
  const err = validateBirdDays(totalDays, moveDay, sprayStartDay);
  if (err) return alert(err);
  b.totalDays = totalDays;
  b.moveDay = moveDay;
  b.sprayStartDay = sprayStartDay;
  await saveDB(`عدّل مواعيد ${b.name}`);
  renderAll();
}

function requestNotificationPermission() {
  if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission();
}

function sendSystemNotification(title, body) {
  if ('Notification' in window && Notification.permission === 'granted') {
    navigator.serviceWorker.ready.then(reg => reg.showNotification(title, { body, icon: 'launchericon-192x192.png', badge: 'launchericon-192x192.png' }));
  }
}
