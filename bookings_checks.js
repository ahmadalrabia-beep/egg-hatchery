const DAILY_CHECK_ITEMS = [
  { key: 'temp', label: '🌡️ فحص الحرارة والرطوبة' },
  { key: 'water', label: '💧 تعبئة خزانات الماء' },
  { key: 'power', label: '⚡ فحص المولد والكهرباء' }
];

// يعيد قائمة مرات التفقد لبند معيّن في يوم معيّن: [{ by, time, at }]
// (البيانات القديمة كانت تحفظ اسماً واحداً فقط، فتُقرأ كمرة واحدة بلا وقت)
function getCheckEntries(day, key) {
  const v = ((appData.dailyChecks || {})[day] || {})[key];
  if (!v) return [];
  if (Array.isArray(v)) return v.filter(Boolean);
  if (typeof v === 'object') return Object.values(v).filter(Boolean);   // احتياط لو حوّلها Firebase إلى كائن
  return [{ by: String(v), time: '', at: 0 }];
}

function getDailyChecksHtml() {
  const today = getTodayStr();
  if (!appData.dailyChecks) appData.dailyChecks = {};

  const rows = DAILY_CHECK_ITEMS.map(it => {
    const entries = getCheckEntries(today, it.key);
    const last = entries[entries.length - 1];
    const status = entries.length
      ? `<span style="color:var(--primary); font-weight:bold;">✅ ${entries.length} ${entries.length === 1 ? 'مرة' : 'مرات'}</span>`
      : `<span style="color:var(--muted);">لم يُتفقد بعد اليوم</span>`;
    const history = entries.length
      ? `<div style="font-size:0.75rem; color:var(--muted); margin-top:2px;">${entries.map(e => `${esc(e.time || '—')} (${esc(e.by)})`).join(' • ')}</div>`
      : '';
    return `<div style="display:flex; justify-content:space-between; align-items:center; gap:8px; padding:7px 0; border-bottom:1px solid var(--border); flex-wrap:wrap;">
      <div style="flex:1; min-width:160px; font-size:0.85rem;">
        <strong>${it.label}</strong><br>${status}${history}
      </div>
      <button class="btn btn-sm" style="background:${last ? '#e8f5e9' : '#f1f5f9'}; border:1px solid #cbd5e1; font-size:0.8rem;" onclick="completeDailyCheck(${jsArg(it.key)}, ${jsArg(it.label)})">${last ? '➕ تفقد جديد' : '⬜ تسجيل التفقد'}</button>
    </div>`;
  }).join('');

  return `<div class="card"><div class="card-title"><span>🛡️ التفقد اليومي للمزرعة</span></div><div>${rows}</div></div>`;
}

async function completeDailyCheck(key, label) {
  const today = getTodayStr();
  if (!appData.dailyChecks) appData.dailyChecks = {};
  if (!appData.dailyChecks[today]) appData.dailyChecks[today] = {};
  const entries = getCheckEntries(today, key);

  // حماية من الضغط المزدوج بالخطأ: تأكيد إذا سُجّل نفس البند قبل أقل من 10 دقائق
  const last = entries[entries.length - 1];
  if (last && last.at && Date.now() - last.at < 10 * 60 * 1000) {
    if (!confirm(`سُجّل (${label}) قبل ${Math.max(1, Math.round((Date.now() - last.at) / 60000))} دقيقة بواسطة ${last.by}. هل تريد تسجيل تفقد جديد فعلاً؟`)) return;
  }

  const user = getCurrentUser() ? getCurrentUser().name : 'شريك';
  const time = new Date().toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit' });
  entries.push({ by: user, time, at: Date.now() });
  appData.dailyChecks[today][key] = entries;
  await saveDB(`أتمّ ${label} (المرة ${entries.length} اليوم)`);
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

async function deleteBooking(bookingId) {
  const rem = (appData.bookings || []).find(b => b.id === bookingId);
  if (!rem) return alert('لم يعد هذا الحجز موجوداً (ربما أغلقه شريك آخر).');
  if (!confirm(`هل تم تسليم حجز (${rem.client}) أو تريد حذفه؟`)) return;
  appData.bookings = appData.bookings.filter(b => b.id !== bookingId);
  await saveDB(`أغلق/حذف حجز العميل (${rem.client})`);
  renderAll();
}

function getBookingsListHtml() {
  if (!appData.bookings || appData.bookings.length === 0) return '';
  const rows = appData.bookings.map(bk => `
    <div style="border-bottom:1px solid var(--border); padding:8px 0; display:flex; justify-content:space-between; align-items:center;">
      <div>
        <strong>📅 ${esc(bk.client)}</strong> (${esc(bk.qty)} ${esc(bk.bird)})<br>
        <span style="font-size:0.8rem; color:var(--muted);">العربون: ${esc(bk.deposit)} ريال | التاريخ: ${esc(bk.date)} (${esc(bk.by)})</span>
      </div>
      <button class="btn btn-primary btn-sm" style="width:auto;" onclick="deleteBooking(${jsArg(bk.id)})">تم التسليم ✅</button>
    </div>
  `).join('');
  return `<div class="card" style="border-right:5px solid var(--secondary);"><div class="card-title"><span>📅 حجوزات العملاء المسبقة</span></div>${rows}</div>`;
}
