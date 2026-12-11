function renderArchive() {
  const container = document.getElementById('archiveList');
  const summary = typeof getArchiveSummaryHtml === 'function' ? getArchiveSummaryHtml() : '';
  const expList = typeof getExpensesListHtml === 'function' ? getExpensesListHtml() : '';

  if (appData.archive.length === 0 && !expList) {
    container.innerHTML = summary + '<div class="card" style="text-align:center; color:var(--muted);">لا توجد دفعات مكتملة أو مشتريات مسجلة بعد.</div>';
    return;
  }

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
      ${rem > 0 ? `<button class="btn btn-primary btn-sm" style="margin-top:8px;" onclick="recordSaleForBatch(${idx})">💰 تسجيل بيع</button>` : `<div style="margin-top:6px; font-size:0.8rem; color:var(--primary); font-weight:bold;">✅ تم بيع كامل الإنتاج</div>`}
    </div>`;
  }).join('');

  container.innerHTML = summary + expList + cards;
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
