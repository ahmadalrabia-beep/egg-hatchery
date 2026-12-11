function getDailyChecksHtml() {
  const today = getTodayStr();
  if (!appData.dailyChecks) appData.dailyChecks = {};
  const todayChecks = appData.dailyChecks[today] || {};

  const items = [
    { key: 'temp', label: '🌡️ فحص الحرارة والرطوبة' },
    { key: 'water', label: '💧 تعبئة خزانات الماء' },
    { key: 'power', label: '⚡ فحص المولد والكهرباء' }
  ];

  const btns = items.map(it => {
    const doneBy = todayChecks[it.key];
    if (doneBy) {
      return `<div style="font-size:0.82rem; padding:5px; color:var(--primary);">✅ ${it.label} <span style="color:var(--muted);">(${doneBy})</span></div>`;
    }
    return `<button class="btn btn-sm" style="background:#f1f5f9; border:1px solid #cbd5e1; margin:3px; font-size:0.8rem;" onclick="completeDailyCheck('${it.key}', '${it.label}')">⬜ ${it.label}</button>`;
  }).join('');

  return `<div class="card"><div class="card-title"><span>🛡️ التفقد اليومي للمزرعة</span></div><div>${btns}</div></div>`;
}

async function completeDailyCheck(key, label) {
  const today = getTodayStr();
  if (!appData.dailyChecks) appData.dailyChecks = {};
  if (!appData.dailyChecks[today]) appData.dailyChecks[today] = {};
  const user = getCurrentUser() ? getCurrentUser().name : 'شريك';
  appData.dailyChecks[today][key] = user;
  await saveDB(`أتمّ ${label}`);
  renderAll();
}

async function addCustomerBooking() {
  const client = prompt('اسم العميل صاحب الحجز:');
  if (!client) return;
  const bird = prompt('الصنف المطلوب (مثال: بط مسكوفي / دجاج):', 'بط مسكوفي') || 'غير محدد';
  const qty = Number(prompt('الكمية المحجوزة (بالعدد):', '50')) || 0;
  const deposit = Number(prompt('مبلغ العربون المدفوع (اكتب 0 إذا لا يوجد):', '0')) || 0;

  if (!appData.bookings) appData.bookings = [];
  appData.bookings.unshift({
    id: 'bk_' + Date.now(),
    date: getTodayStr(),
    client: client.trim(),
    bird: bird.trim(),
    qty,
    deposit,
    by: getCurrentUser() ? getCurrentUser().name : 'غير محدد'
  });

  await saveDB(`📅 حجز مسبق للعميل (${client}): ${qty} ${bird} (عربون ${deposit} ريال)`);
  renderAll();
}

async function deleteBooking(idx) {
  if (!confirm('هل تم تسليم الحجز أو تريد حذفه؟')) return;
  const rem = appData.bookings.splice(idx, 1)[0];
  await saveDB(`أغلق/حذف حجز العميل (${rem.client})`);
  renderAll();
}

function getBookingsListHtml() {
  if (!appData.bookings || appData.bookings.length === 0) return '';
  const rows = appData.bookings.map((bk, idx) => `
    <div style="border-bottom:1px solid var(--border); padding:8px 0; display:flex; justify-content:space-between; align-items:center;">
      <div>
        <strong>📅 ${bk.client}</strong> (${bk.qty} ${bk.bird})<br>
        <span style="font-size:0.8rem; color:var(--muted);">العربون: ${bk.deposit} ريال | التاريخ: ${bk.date} (${bk.by})</span>
      </div>
      <button class="btn btn-primary btn-sm" style="width:auto;" onclick="deleteBooking(${idx})">تم التسليم ✅</button>
    </div>
  `).join('');
  return `<div class="card" style="border-right:5px solid var(--secondary);"><div class="card-title"><span>📅 حجوزات العملاء المسبقة</span></div>${rows}</div>`;
}
