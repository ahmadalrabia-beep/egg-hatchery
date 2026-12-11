function renderArchive() {
  const container = document.getElementById('archiveList');
  const summary = typeof getArchiveSummaryHtml === 'function' ? getArchiveSummaryHtml() : '';
  const seasonsHtml = typeof getPastSeasonsHtml === 'function' ? getPastSeasonsHtml() : '';
  const perfHtml = typeof getBirdPerformanceHtml === 'function' ? getBirdPerformanceHtml() : '';
  const maintHtml = typeof getMaintenanceHistoryHtml === 'function' ? getMaintenanceHistoryHtml() : '';
  const bookingsHtml = typeof getBookingsListHtml === 'function' ? getBookingsListHtml() : '';
  const expList = typeof getExpensesListHtml === 'function' ? getExpensesListHtml() : '';

  let genSalesHtml = '';
  if (appData.generalSales && appData.generalSales.length > 0) {
    const rows = appData.generalSales.map((gs, idx) => `
      <div style="border-bottom:1px solid var(--border); padding:8px 0; display:flex; justify-content:space-between; align-items:center;">
        <div>
          <strong>💵 بيع ${gs.birdName}</strong> (${gs.qty} × ${gs.unitPrice} = ${gs.total} ريال)<br>
          <span style="font-size:0.8rem; color:var(--muted);">${gs.date} | البائع: ${gs.seller} | المشتري: ${gs.buyer}</span>
        </div>
        <button class="btn btn-danger" onclick="deleteGeneralSale(${idx})">🔒 حذف</button>
      </div>
    `).join('');
    genSalesHtml = `<div class="card"><div class="card-title"><span>💵 سجل مبيعات المخزون السابق</span></div>${rows}</div>`;
  }

  const cards = appData.archive.map((item, idx) => {
    const sold = Number(item.soldCount) || 0;
    const dead = Number(item.deadCount) || 0;
    const rem = item.hatchedCount - sold - dead;
    const rev = Number(item.totalRevenue) || 0;
    return `<div class="card">
      <div class="card-title">
        <span>🐣 ${item.birdName}</span>
        <span class="badge" style="background:#e8f5e9; color:var(--primary);">نسبة الفقس: ${item.hatchRate}%</span>
      </div>
      <p style="font-size:0.85rem; color:var(--muted); line-height:1.6;">
        الإدخال: ${item.startDate} | الفقس: ${item.endDate} | الفاقس: <strong>${item.hatchedCount}</strong><br>
        المباع: <strong>${sold}</strong> | النفوق: <strong>${dead}</strong> | المتبقي: <strong>${rem}</strong> | المحصّل: <strong>${rev} ريال</strong>
      </p>
      ${rem > 0 ? `<div style="margin-top:8px; display:flex; gap:6px;"><button class="btn btn-primary btn-sm" style="width:auto;" onclick="recordSaleForBatch(${idx})">💰 بيع</button><button class="btn btn-danger" onclick="recordMortality(${idx})">⚠️ نفوق</button></div>` : `<div style="margin-top:6px; font-size:0.8rem; color:var(--primary); font-weight:bold;">✅ تم تصريف كامل الدفعة</div>`}
    </div>`;
  }).join('');

  container.innerHTML = summary + seasonsHtml + perfHtml + maintHtml + bookingsHtml + genSalesHtml + expList + cards;
}

async function deleteGeneralSale(idx) {
  if (typeof checkManagerPin === 'function' && !checkManagerPin()) return;
  if (!confirm('حذف عملية البيع هذه؟')) return;
  const rem = appData.generalSales.splice(idx, 1)[0];
  await saveDB(`حذف المدير بيع مخزون سابق (${rem.birdName}): ${rem.total} ريال`);
  renderAll();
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
  if (document.getElementById('settingsContacts') && typeof getContactsListHtml === 'function') {
    document.getElementById('settingsContacts').innerHTML = getContactsListHtml();
  }
}
