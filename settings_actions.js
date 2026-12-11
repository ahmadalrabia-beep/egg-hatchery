function unlockAdminSettings() {
  const adminPass = prompt('أدخل رمز المدير لفتح إعدادات المزامنة ورمز الفريق:');
  if (adminPass === '9999') {
    document.getElementById('adminCloudCard').style.display = 'block';
  } else if (adminPass !== null) {
    alert('رمز المدير غير صحيح!');
  }
}

async function clearActivityLogs() {
  if (!confirm('هل تريد مسح جميع الحركات السابقة من السجل؟')) return;
  appData.activityLogs = [];
  await saveDB('قام بتنظيف سجل الحركات');
  renderAll();
}

async function saveCloudSettings() {
  const pin = document.getElementById('setTeamPin').value.trim();
  if (pin) appData.teamPin = pin;
  await saveDB('حدّث رمز دخول الفريق');
  alert('تم حفظ رمز الفريق الجديد بنجاح!');
  renderAll();
}

async function addNewIncubator() {
  const name = prompt('اسم الفقاسة الجديدة:');
  if (!name) return;
  const type = confirm('هل هي فقاسة تقليب؟ (موافق = تقليب / إلغاء = حاضنة فقس)') ? 'turner' : 'hatcher';
  const shelvesCount = Number(prompt('عدد الرفوف الفعلي:', '10')) || 1;
  const shelfCapacity = Number(prompt('سعة الرف الواحد (بيضة):', '100')) || 50;
  appData.incubators.push({ id: 'inc_' + Date.now(), name, type, shelvesCount, shelfCapacity });
  await saveDB(`أضاف فقاسة: ${name}`);
  renderAll();
}

async function editIncubator(idx) {
  const inc = appData.incubators[idx];
  const name = prompt('اسم الفقاسة:', inc.name);
  if (!name) return;
  inc.name = name;
  inc.shelvesCount = Number(prompt('عدد الرفوف الفعلي:', inc.shelvesCount)) || inc.shelvesCount;
  inc.shelfCapacity = Number(prompt('سعة الرف الواحد:', inc.shelfCapacity)) || inc.shelfCapacity;
  await saveDB(`عدّل مواصفات ${name}`);
  renderAll();
}

async function deleteIncubator(idx) {
  if (!confirm('حذف هذه الفقاسة؟')) return;
  appData.incubators.splice(idx, 1);
  await saveDB('حذف فقاسة');
  renderAll();
}

async function addNewBird() {
  const name = prompt('اسم الطائر الجديد:');
  if (!name) return;
  const totalDays = Number(prompt('إجمالي أيام التفقيس:', '28')) || 28;
  const moveDay = Number(prompt('يوم النقل لحاضنة الفقس:', '25')) || 25;
  const sprayStartDay = Number(prompt('يوم بداية الرش (0 = بدون رش):', '0')) || 0;
  appData.birds.push({ id: 'bird_' + Date.now(), name, totalDays, moveDay, sprayStartDay });
  await saveDB(`أضاف طائر: ${name}`);
  renderAll();
}

async function editBird(idx) {
  const b = appData.birds[idx];
  b.totalDays = Number(prompt(`إجمالي الأيام لـ (${b.name}):`, b.totalDays)) || b.totalDays;
  b.moveDay = Number(prompt(`يوم النقل لـ (${b.name}):`, b.moveDay)) || b.moveDay;
  const sp = Number(prompt(`يوم بداية الرش (0 = بدون):`, b.sprayStartDay));
  if (!isNaN(sp)) b.sprayStartDay = sp;
  await saveDB(`عدّل مواعيد ${b.name}`);
  renderAll();
}

function requestNotificationPermission() {
  if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission();
}

function sendSystemNotification(title, body) {
  if ('Notification' in window && Notification.permission === 'granted') {
    navigator.serviceWorker.ready.then(reg => reg.showNotification(title, { body, icon: 'https://flaticon.com' }));
  }
}
