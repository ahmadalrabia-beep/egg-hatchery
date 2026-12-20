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
    const rows = appData.generalSales.map(gs => `
      <div style="border-bottom:1px solid var(--border); padding:8px 0; display:flex; justify-content:space-between; align-items:center;">
        <div>
          <strong>💵 بيع ${esc(gs.birdName)}</strong> (${esc(gs.qty)} × ${esc(gs.unitPrice)} = ${esc(gs.total)} ريال)<br>
          <span style="font-size:0.8rem; color:var(--muted);">${esc(gs.date)} | البائع: ${esc(gs.seller)} | المشتري: ${esc(gs.buyer)}</span>
        </div>
        <button class="btn btn-danger" onclick="deleteGeneralSale(${jsArg(gs.id)})">🔒 حذف</button>
      </div>
    `).join('');
    genSalesHtml = `<div class="card"><div class="card-title"><span>💵 سجل مبيعات المخزون السابق</span></div>${rows}</div>`;
  }

  const cards = appData.archive.map(item => {
    const sold = Number(item.soldCount) || 0;
    const dead = Number(item.deadCount) || 0;
    const rem = item.hatchedCount - sold - dead;
    const rev = Number(item.totalRevenue) || 0;
    const id = jsArg(item.id);
    const rateBadge = item.carriedOver
      ? `<span class="badge" style="background:#e1f5fe; color:var(--secondary);">مرحّل من ${esc(item.carriedFrom || 'موسم سابق')}</span>`
      : `<span class="badge" style="background:#e8f5e9; color:var(--primary);">نسبة الفقس: ${esc(item.hatchRate)}%${item.fertileHatchRate != null ? ` | من المخصب: ${esc(item.fertileHatchRate)}%` : ''}</span>`;
    return `<div class="card">
      <div class="card-title">
        <span>🐣 ${esc(item.birdName)}</span>
        ${rateBadge}
      </div>
      <p style="font-size:0.85rem; color:var(--muted); line-height:1.6;">
        الإدخال: ${esc(item.startDate)} | الفقس: ${esc(item.endDate)} | الفاقس: <strong>${esc(item.hatchedCount)}</strong><br>
        المباع: <strong>${sold}</strong> | النفوق: <strong>${dead}</strong> | المتبقي: <strong>${rem}</strong> | المحصّل: <strong>${rev} ريال</strong>
      </p>
      ${rem > 0 ? `<div style="margin-top:8px; display:flex; gap:6px;"><button class="btn btn-primary btn-sm" style="width:auto;" onclick="recordSaleForBatch(${id})">💰 بيع</button><button class="btn btn-danger" onclick="recordMortality(${id})">⚠️ نفوق</button></div>` : `<div style="margin-top:6px; font-size:0.8rem; color:var(--primary); font-weight:bold;">✅ تم تصريف كامل الدفعة</div>`}
    </div>`;
  }).join('');

  container.innerHTML = summary + seasonsHtml + perfHtml + maintHtml + bookingsHtml + genSalesHtml + expList + cards;
}

async function deleteGeneralSale(saleId) {
  if (typeof checkManagerPin === 'function' && !checkManagerPin()) return;
  const sale = (appData.generalSales || []).find(s => s.id === saleId);
  if (!sale) return alert('لم تعد هذه العملية موجودة (ربما حذفها شريك آخر).');
  if (!confirm(`حذف بيع ${sale.qty} (${sale.birdName}) بمبلغ ${sale.total} ريال؟`)) return;
  appData.generalSales = appData.generalSales.filter(s => s.id !== saleId);
  await saveDB(`حذف المدير بيع مخزون سابق (${sale.birdName}): ${sale.total} ريال`);
  renderAll();
}

function renderSettings() {
  document.getElementById('setFbUrl').value = getFirebaseUrl();
  document.getElementById('setTeamPin').value = appData.teamPin;
  document.getElementById('settingsIncubators').innerHTML = appData.incubators.map(inc => `<div style="border-bottom:1px solid var(--border); padding:8px 0; display:flex; justify-content:space-between; align-items:center;">
    <div><strong>${esc(inc.name)}</strong> (${inc.type === 'turner' ? 'تقليب' : 'فقس'})<br><span style="font-size:0.8rem; color:var(--muted);">${esc(inc.shelvesCount)} رفوف × ${esc(inc.shelfCapacity)} بيضة</span></div>
    <div><button class="btn btn-blue btn-sm" onclick="editIncubator(${jsArg(inc.id)})">تعديل</button> <button class="btn btn-danger" onclick="deleteIncubator(${jsArg(inc.id)})">حذف</button></div>
  </div>`).join('');
  document.getElementById('settingsBirds').innerHTML = appData.birds.map(b => `<div style="border-bottom:1px solid var(--border); padding:8px 0; display:flex; justify-content:space-between; align-items:center;">
    <div><strong>${esc(b.name)}</strong><br><span style="font-size:0.8rem; color:var(--muted);">المدة: ${esc(b.totalDays)} | النقل: ${esc(b.moveDay)} | الرش: ${b.sprayStartDay > 0 ? 'يوم ' + esc(b.sprayStartDay) : 'بدون'}</span></div>
    <button class="btn btn-blue btn-sm" onclick="editBird(${jsArg(b.id)})">تعديل</button>
  </div>`).join('');
  document.getElementById('settingsUsers').innerHTML = appData.users.map(u => `<span class="badge" style="margin:3px;">👤 ${esc(u.name)}</span>`).join('');
  if (document.getElementById('settingsContacts') && typeof getContactsListHtml === 'function') {
    document.getElementById('settingsContacts').innerHTML = getContactsListHtml();
  }
}
