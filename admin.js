function renderArchive() {
  const container = document.getElementById('archiveList');
  if (appData.archive.length === 0) {
    container.innerHTML = '<div class="card" style="text-align:center; color:var(--muted);">لا توجد دفعات مكتملة في السجل بعد.</div>';
    return;
  }
  const summary = typeof getArchiveSummaryHtml === 'function' ? getArchiveSummaryHtml() : '';
  const cards = appData.archive.map((item, idx) => {
    const sold = Number(item.soldCount) || 0;
    const rem = item.hatchedCount - sold;
    const rev = Number(item.totalRevenue) || 0;
    return `<div class="card">
      <div class="card-title">
        <span>🐣 ${item.birdName}</span>
        <span class="badge" style="background:#e8f5e9; color:var(--primary);">نسبة الفقس: ${item.hatchRate}%</span>
      </div>
      <p style="font-size:0.85rem; color:var(--muted); line-height:1.6;">
        الإدخال: ${item.startDate} | الفقس: ${item.endDate}<br>
        المدخل: <strong>${item.eggCount}</strong> | الفاقس: <strong>${item.hatchedCount}</strong><br>
        المباع: <strong>${sold}</strong> | المتبقي: <strong>${rem}</strong> | المحصّل: <strong>${rev} ريال</strong>
      </p>
      ${rem > 0 ? `<button class="btn btn-primary btn-sm" style="margin-top:8px;" onclick="recordSaleForBatch(${idx})">💰 تسجيل بيع من الدفعة</button>` : `<div style="margin-top:6px; font-size:0.8rem; color:var(--primary); font-weight:bold;">✅ تم بيع كامل الإنتاج</div>`}
    </div>`;
  }).join('');
  container.innerHTML = summary + cards;
}


function renderSettings() {
  document.getElementById('setFbUrl').value = getFirebaseUrl();
  document.getElementById('setTeamPin').value = appData.teamPin;
  document.getElementById('settingsIncubators').innerHTML = appData.incubators.map((inc, idx) => `<div style="border-bottom:1px solid var(--border); padding:8px 0; display:flex; justify-content:space-between; align-items:center;">
    <div><strong>${inc.name}</strong> (${inc.type === 'turner' ? 'تقليب' : 'فقس'})<br><span style="font-size:0.8rem; color:var(--muted);">${inc.shelvesCount} رفوف × ${inc.shelfCapacity} بيضة</span></div>
    <div><button class="btn btn-blue btn-sm" onclick="editIncubator(${idx})">تعديل</button> <button class="btn btn-danger" onclick="deleteIncubator(${idx})">حذف</button></div>
  </div>`).join('');
  document.getElementById('settingsBirds').innerHTML = appData.birds.map((b, idx) => `<div style="border-bottom:1px solid var(--border); padding:8px 0; display:flex; justify-content:space-between; align-items:center;">
    <div><strong>${b.name}</strong><br><span style="font-size:0.8rem; color:var(--muted);">المدة: ${b.totalDays} | النقل: ${b.moveDay} | الرش: ${b.sprayStartDay > 0 ? 'يوم ' + b.sprayStartDay : 'بدون'}</span></div>
    <button class="btn btn-blue btn-sm" onclick="editBird(${idx})">تعديل</button>
  </div>`).join('');
  document.getElementById('settingsUsers').innerHTML = appData.users.map(u => `<span class="badge" style="margin:3px;">👤 ${u.name}</span>`).join('');
}

async function saveCloudSettings() {
  setFirebaseUrl(document.getElementById('setFbUrl').value);
  const pin = document.getElementById('setTeamPin').value.trim();
  if (pin) appData.teamPin = pin;
  await saveDB('حدّث إعدادات المزامنة ورمز الفريق');
  alert('تم حفظ الإعدادات وتحديث المزامنة!');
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
