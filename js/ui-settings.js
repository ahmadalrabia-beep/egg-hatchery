/* ============================================================
   ui-settings.js — الإعدادات: حسابي، الشركاء، الفقاسات، الطيور،
   دليل الأرقام، النسخ الاحتياطي، إغلاق الموسم
   ============================================================ */

function renderSettings() {
  const el = document.getElementById('settingsContent');
  if (!el) return;
  // لا نعيد الرسم إذا كان المستخدم يتفاعل مع عنصر داخل الإعدادات
  const members = vals(S.members).sort((a, b) => num(a.addedAt) - num(b.addedAt));
  const lastBackup = S._lastBackupInfo;

  el.innerHTML = `
  <div class="card">
    <div class="card-title"><span>👤 حسابي</span><button class="btn btn-light btn-sm" onclick="signOutUser()">تسجيل الخروج</button></div>
    <div class="row-between small"><span>${S.me.photo ? `<img class="avatar" src="${esc(S.me.photo)}" alt="" referrerpolicy="no-referrer">` : ''} <strong>${esc(myName())}</strong></span><button class="btn btn-blue btn-xs" onclick="editMyName()">تغيير الاسم</button></div>
    <div class="tiny muted">${esc(S.me.email)} — الاسم يظهر في سجل الحركات والعمليات المالية</div>
  </div>

  <div class="card">
    <div class="card-title"><span>👥 الشركاء (${members.length})</span><button class="btn btn-blue btn-sm" onclick="addMember()">+ إضافة شريك</button></div>
    ${members.map(m => {
      const prof = m.uid ? S.profiles[m.uid] : null;
      const self = m.email === S.me.email.toLowerCase();
      return `<div class="money-row"><div><strong>${esc(prof?.name || m.name)}</strong>${self ? ' <span class="badge badge-green">أنت</span>' : ''}<br>
        <span class="tiny muted">${esc(m.email)} | ${m.uid ? (prof?.lastSeen ? 'آخر دخول ' + esc(dateTimeStr(prof.lastSeen)) : 'دخل البرنامج') : '⏳ لم يدخل بعد'}</span></div>
        ${self ? '' : `<button class="btn btn-danger btn-xs" onclick="removeMember(${jsArg(emailKey(m.email))})">إزالة</button>`}</div>`;
    }).join('')}
    <p class="tiny muted">كل شريك يدخل بحساب Google الخاص به. من ليس في هذه القائمة لا يستطيع فتح البرنامج ولا قراءة أي بيانات.</p>
  </div>

  <div class="card">
    <div class="card-title"><span>🏭 الفقاسات والرفوف</span><button class="btn btn-blue btn-sm" onclick="incubatorForm()">+ إضافة</button></div>
    ${vals(S.incubators).map(inc => `<div class="money-row"><div><strong>${esc(inc.name)}</strong> (${inc.type === 'turner' ? 'تقليب' : 'حاضنة فقس'})<br><span class="tiny muted">${esc(inc.shelvesCount)} رفوف × ${esc(inc.shelfCapacity)} بيضة</span></div>
      <div class="btn-row"><button class="btn btn-blue btn-xs" onclick="incubatorForm(${jsArg(inc.id)})">تعديل</button><button class="btn btn-danger btn-xs" onclick="deleteIncubator(${jsArg(inc.id)})">حذف</button></div></div>`).join('') || '<p class="muted small">لا توجد فقاسات.</p>'}
  </div>

  <div class="card">
    <div class="card-title"><span>🦆 أنواع الطيور والمواعيد</span><button class="btn btn-blue btn-sm" onclick="birdForm()">+ إضافة</button></div>
    ${vals(S.birds).map(b => `<div class="money-row"><div><strong>${esc(b.name)}</strong><br><span class="tiny muted">المدة ${esc(b.totalDays)} يوم | النقل يوم ${esc(b.moveDay)} | الرش ${num(b.sprayStartDay) > 0 ? 'من يوم ' + esc(b.sprayStartDay) : 'بدون'}</span></div>
      <div class="btn-row"><button class="btn btn-blue btn-xs" onclick="birdForm(${jsArg(b.id)})">تعديل</button><button class="btn btn-danger btn-xs" onclick="deleteBird(${jsArg(b.id)})">حذف</button></div></div>`).join('')}
  </div>

  ${typeof getPushSettingsHtml === 'function' ? getPushSettingsHtml() : ''}

  ${getCatalogSettingsHtml()}

  <div class="card">
    <div class="card-title"><span>🏧 رسوم التحويل البنكي</span><button class="btn btn-blue btn-xs" onclick="setTransferFee()">تعديل</button></div>
    <p class="small">${fmtMoney(transferFee())} لكل تحويل — تُكتب تلقائياً عند الشراء بالتحويل من حساب المشروع وعند الإيداع.</p>
  </div>

  <div class="card">
    <div class="card-title"><span>📞 دليل العملاء والموردين</span><button class="btn btn-blue btn-sm" onclick="addContactItem()">+ إضافة</button></div>
    ${vals(S.contacts).map(c => { const ph = String(c.phone || '').replace(/[^\d]/g, ''); return `<div class="money-row"><div><strong>${esc(c.name)}</strong> <span class="badge">${esc(c.role)}</span><br><span class="tiny muted">${esc(ph)}</span></div>
      <div class="btn-row"><a class="btn btn-primary btn-xs link-btn" href="tel:${esc(ph)}">📞</a><button class="btn btn-blue btn-xs" onclick="openWhatsApp('', ${jsArg(ph)})">💬</button><button class="btn btn-danger btn-xs" onclick="deleteContactItem(${jsArg(c.id)})">حذف</button></div></div>`; }).join('') || '<p class="muted small">لا توجد أرقام بعد.</p>'}
  </div>

  <div class="card">
    <div class="card-title"><span>💾 النسخ الاحتياطي</span></div>
    <p class="small">تُؤخذ نسخة تلقائية كل يوم عند أول فتح للبرنامج من أي شريك، وتُحفظ في Firebase ولا يمكن حذفها أو تعديلها.</p>
    <p class="tiny muted" id="backupStatus">${lastBackup ? esc(lastBackup) : ''}</p>
    <div class="btn-row" style="margin-top:8px;">
      <button class="btn btn-blue btn-sm" onclick="showBackups()">📂 النسخ التلقائية والاستعادة</button>
      <button class="btn btn-light btn-sm" onclick="downloadBackupNow()">⬇️ تنزيل نسخة الآن</button>
      <button class="btn btn-light btn-sm" onclick="restoreFromFile()">📤 استعادة من ملف</button>
    </div>
  </div>

  <div class="card">
    <div class="card-title"><span>📁 الموسم الحالي</span></div>
    <p class="small"><strong>${esc(S.meta.seasonName)}</strong> — بدأ ${esc(S.meta.seasonStart)}</p>
    <button class="btn btn-danger-lg" style="width:100%; margin-top:10px;" onclick="closeSeason()">إغلاق الموسم وبدء موسم جديد</button>
  </div>
  <p class="center tiny muted">الإصدار 2.0</p>`;
}

// ---------- حسابي ----------
function editMyName() {
  openForm({
    title: 'تغيير اسمك', fields: [{ id: 'name', label: 'الاسم الظاهر للشركاء', value: myName(), required: true }],
    onSubmit: v => {
      if (v.name.length > 60) return 'الاسم طويل.';
      const prev = myName();
      dbUpdate('profiles/' + S.me.uid, { name: v.name });
      logAction(`غيّر اسمه من ${prev} إلى ${v.name}`);
    }
  });
}

// ---------- الشركاء ----------
function addMember() {
  openForm({
    title: '👥 إضافة شريك',
    hint: 'أدخل بريد Gmail الذي سيدخل به الشريك. بعد الإضافة يفتح الرابط ويضغط "الدخول بحساب Google".',
    fields: [
      { id: 'email', label: 'بريد Gmail', type: 'email', required: true, placeholder: 'name@gmail.com' },
      { id: 'name', label: 'الاسم', required: true }
    ],
    submitLabel: 'إضافة',
    onSubmit: async v => {
      const email = v.email.toLowerCase();
      if (!/^[^\s@#$\[\]\/]+@[^\s@#$\[\]\/]+\.[^\s@#$\[\]\/]+$/.test(email)) return 'البريد غير صحيح.';
      const key = emailKey(email);
      if (S.members[key]) return 'هذا البريد مضاف مسبقاً.';
      if (v.name.length > 60) return 'الاسم طويل.';
      await db.ref('members/' + key).set({ email, name: v.name, addedAt: TS, addedBy: S.me.uid }).catch(e => { reportWriteError(e); throw e; });
      logAction(`أضاف الشريك ${v.name} (${email})`);
      toast('✅ تمت الإضافة. أرسل له رابط البرنامج.');
    }
  });
}
async function removeMember(key) {
  const m = S.members[key]; if (!m) return;
  const name = (m.uid && S.profiles[m.uid]?.name) || m.name;
  const bal = m.uid ? partnerBalance(m.uid) : 0;
  const warn = bal ? `\nتنبيه: رصيده الحالي ${bal > 0 ? 'عليه ' + bal : 'له ' + (-bal)} ريال، ويبقى ظاهراً في الحسابات.` : '';
  if (!(await confirmDialog(`إزالة ${name} (${m.email})؟ لن يستطيع فتح البرنامج بعد الآن، وتبقى عملياته السابقة في السجل.${warn}`, { danger: true, okLabel: 'إزالة' }))) return;
  dbRemove('members/' + key);
  logAction(`أزال الشريك ${name} (${m.email})`);
}

// ---------- الفقاسات ----------
function incubatorForm(id) {
  const inc = id ? S.incubators[id] : null;
  openForm({
    title: inc ? `تعديل ${inc.name}` : '🏭 فقاسة جديدة',
    fields: [
      { id: 'name', label: 'الاسم', value: inc?.name || '', required: true },
      { id: 'type', label: 'النوع', type: 'select', value: inc?.type || 'turner', options: [['turner', 'فقاسة تقليب'], ['hatcher', 'حاضنة فقس']] },
      { id: 'shelves', label: 'عدد الرفوف', type: 'number', min: 1, value: inc?.shelvesCount || 10, required: true, half: true },
      { id: 'cap', label: 'سعة الرف (بيضة)', type: 'number', min: 1, value: inc?.shelfCapacity || 100, required: true, half: true }
    ],
    onSubmit: v => {
      const shelves = num(v.shelves), cap = num(v.cap);
      if (!Number.isInteger(shelves) || shelves < 1 || !Number.isInteger(cap) || cap < 1) return 'أدخل أرقاماً صحيحة أكبر من صفر.';
      if (inc) {
        const high = vals(S.batches).filter(b => b.incubatorId === id && num(b.shelf) > shelves);
        if (high.length) return `توجد دفعات على رفوف أعلى من ${shelves} (${high.map(b => 'رف ' + b.shelf).join('، ')}).`;
        dbUpdate('incubators/' + id, { name: v.name, type: v.type, shelvesCount: shelves, shelfCapacity: cap });
        logAction(`عدّل الفقاسة ${v.name}: ${shelves} رفوف × ${cap}`);
      } else {
        dbSet('incubators/' + newId('incubators'), { name: v.name, type: v.type, shelvesCount: shelves, shelfCapacity: cap });
        logAction(`أضاف فقاسة: ${v.name}`);
      }
    }
  });
}
async function deleteIncubator(id) {
  const inc = S.incubators[id]; if (!inc) return;
  const active = vals(S.batches).filter(b => b.incubatorId === id);
  if (active.length) return toast(`لا يمكن حذف (${inc.name}): فيها ${active.length} دفعة. انقلها أو سجّل فقسها أولاً.`, { error: true });
  if (!(await confirmDialog(`حذف (${inc.name})؟`, { danger: true, okLabel: 'حذف' }))) return;
  dbRemove('incubators/' + id);
  logAction(`حذف فقاسة: ${inc.name}`);
  toast('🗑️ حُذفت', { undo: () => { dbSet('incubators/' + id, inc); logAction('تراجع عن حذف فقاسة: ' + inc.name); } });
}

// ---------- الطيور ----------
function birdForm(id) {
  const b = id ? S.birds[id] : null;
  openForm({
    title: b ? `تعديل ${b.name}` : '🦆 نوع طائر جديد',
    fields: [
      { id: 'name', label: 'الاسم', value: b?.name || '', required: true },
      { id: 'total', label: 'مدة التفقيس (يوم)', type: 'number', min: 2, value: b?.totalDays || 21, required: true, half: true },
      { id: 'move', label: 'يوم النقل للحاضنة', type: 'number', min: 1, value: b?.moveDay || 18, required: true, half: true },
      { id: 'spray', label: 'يوم بداية الرش (0 = بدون)', type: 'number', min: 0, value: b?.sprayStartDay ?? 0, required: true }
    ],
    onSubmit: v => {
      const t = num(v.total), m = num(v.move), s = num(v.spray);
      if (![t, m, s].every(Number.isInteger)) return 'الأيام أرقام صحيحة.';
      if (m >= t) return 'يوم النقل يجب أن يكون قبل نهاية مدة التفقيس.';
      if (s < 0 || (s > 0 && s >= m)) return 'يوم الرش يجب أن يكون قبل يوم النقل (أو 0).';
      const data = { name: v.name, totalDays: t, moveDay: m, sprayStartDay: s };
      if (b) { dbUpdate('birds/' + id, data); logAction(`عدّل مواعيد ${v.name}: ${t} يوم، نقل ${m}، رش ${s || 'بدون'}`); }
      else { dbSet('birds/' + newId('birds'), data); logAction(`أضاف نوع طائر: ${v.name}`); }
    }
  });
}
async function deleteBird(id) {
  const b = S.birds[id]; if (!b) return;
  if (vals(S.batches).some(x => x.birdId === id)) return toast(`لا يمكن حذف (${b.name}): توجد دفعات منه في الفقاسات.`, { error: true });
  if (!(await confirmDialog(`حذف (${b.name})؟`, { danger: true, okLabel: 'حذف' }))) return;
  dbRemove('birds/' + id);
  logAction(`حذف نوع طائر: ${b.name}`);
  toast('🗑️ حُذف', { undo: () => { dbSet('birds/' + id, b); logAction('تراجع عن حذف: ' + b.name); } });
}

// ---------- دليل الأرقام ----------
function addContactItem() {
  openForm({
    title: '📞 جهة اتصال',
    fields: [
      { id: 'name', label: 'الاسم', required: true },
      { id: 'role', label: 'الصفة', value: 'مشتري جملة', placeholder: 'مورد بيض / عيادة بيطرية' },
      { id: 'phone', label: 'الجوال مع رمز الدولة', type: 'tel', value: '966', required: true }
    ],
    onSubmit: v => {
      const phone = String(v.phone).replace(/[^\d]/g, '');
      if (phone.length < 8) return 'رقم الجوال غير صحيح.';
      dbSet('contacts/' + newId('contacts'), { name: v.name, role: v.role || 'عميل', phone, by: S.me.uid });
      logAction(`أضاف جهة اتصال: ${v.name}`);
    }
  });
}
async function deleteContactItem(id) {
  const c = S.contacts[id]; if (!c) return;
  if (!(await confirmDialog(`حذف ${c.name} من الدليل؟`, { danger: true, okLabel: 'حذف' }))) return;
  dbRemove('contacts/' + id);
  logAction(`حذف جهة اتصال: ${c.name}`);
  toast('🗑️ حُذف', { undo: () => dbSet('contacts/' + id, c) });
}

// ---------- النسخ الاحتياطي ----------
function downloadBackupNow() {
  downloadFile(`نسخة_المفقس_${getTodayStr()}.json`, JSON.stringify(snapshotData(), null, 1), 'application/json');
  logAction('نزّل نسخة احتياطية');
}

async function showBackups() {
  infoDialog('📂 النسخ التلقائية', '<p class="muted">جارٍ التحميل…</p>');
  try {
    const snap = await db.ref('backups').orderByKey().limitToLast(30).once('value');
    const list = []; snap.forEach(c => { list.push({ day: c.key, ...c.val() }); });
    list.reverse();
    const box = document.querySelector('#modal .modal-text');
    if (!box) return;
    box.innerHTML = list.length ? `<p class="tiny muted">آخر 30 نسخة يومية. الاستعادة ترجع الفقاسات والطيور والدفعات والحجوزات والدليل إلى حالتها في ذلك اليوم. السجلات المالية لا تحتاج استعادة لأنها محمية من الحذف أصلاً.</p>` +
      list.map(b => `<div class="money-row"><div><strong>${esc(b.day)}</strong><br><span class="tiny muted">${esc(timeStr(b.at))} بواسطة ${esc(b.byName)} | ${Math.round(num(b.size) / 1024)} KB</span></div>
        <div class="btn-row"><button class="btn btn-light btn-xs" onclick="downloadStoredBackup(${jsArg(b.day)})">⬇️</button><button class="btn btn-orange btn-xs" onclick="restoreStoredBackup(${jsArg(b.day)})">استعادة</button></div></div>`).join('')
      : '<p class="muted">لا توجد نسخ بعد. ستُؤخذ أول نسخة تلقائياً اليوم.</p>';
  } catch (e) { reportWriteError(e); }
}
async function loadStoredBackup(day) {
  const snap = await db.ref('backups/' + day + '/data').once('value');
  return JSON.parse(snap.val());
}
async function downloadStoredBackup(day) {
  try { downloadFile(`نسخة_المفقس_${day}.json`, JSON.stringify(await loadStoredBackup(day), null, 1), 'application/json'); } catch (e) { reportWriteError(e); }
}
async function restoreStoredBackup(day) {
  try { await restoreFromData(await loadStoredBackup(day), `النسخة التلقائية ليوم ${day}`); } catch (e) { reportWriteError(e); }
}
function restoreFromFile() {
  const input = document.createElement('input');
  input.type = 'file'; input.accept = '.json,application/json';
  input.onchange = () => {
    const f = input.files[0]; if (!f) return;
    const r = new FileReader();
    r.onload = async () => {
      try { await restoreFromData(JSON.parse(r.result), `ملف ${f.name}`); }
      catch (e) { toast('الملف غير صالح.', { error: true }); }
    };
    r.readAsText(f);
  };
  input.click();
}
const RESTORABLE = ['catalog', 'birds', 'incubators', 'batches', 'bookings', 'contacts', 'maintenance'];
async function restoreFromData(data, label) {
  if (!data || data.version !== 2 || typeof data.birds !== 'object' || typeof data.incubators !== 'object') return toast('ملف النسخة غير صالح لهذا الإصدار.', { error: true });
  closeModal();
  if (!(await confirmDialog(`استعادة ${label}؟ ستعود الفقاسات والطيور والدفعات والحجوزات والدليل وصيانة الفقاسات إلى حالتها في تلك النسخة عند جميع الشركاء. (يُنصح بتنزيل نسخة من الوضع الحالي أولاً)`, { danger: true, okLabel: 'استعادة' }))) return;
  const updates = {};
  RESTORABLE.forEach(k => { updates[k] = data[k] && Object.keys(data[k]).length ? data[k] : null; });
  // دفعات الفقس: نعيد ما في النسخة ونحذف ما أضيف بعدها في الموسم الحالي فقط
  const backupLots = data.lots || {};
  Object.keys(S.lots).forEach(id => { if (!backupLots[id]) updates['lots/' + id] = null; });
  Object.entries(backupLots).forEach(([id, l]) => { updates['lots/' + id] = l; });
  if (data.meta && data.meta.seasonId === S.meta.seasonId) updates['meta/bankOpeningBalance'] = num(data.meta.bankOpeningBalance);
  await db.ref().update(updates).catch(e => { reportWriteError(e); throw e; });
  logAction(`استعاد ${label}`);
  toast('✅ تمت الاستعادة');
}

// ---------- إغلاق الموسم ----------
function closeSeason() {
  const balances = partnerList().map(p => ({ ...p, bal: partnerBalance(p.uid) })).filter(p => p.bal !== 0);
  const stock = vals(S.lots).map(l => ({ l, rem: lotStats(l).remaining })).filter(x => x.rem > 0);
  const sales = totalSales(), exp = totalExpenses();
  const y = new Date().getFullYear();
  openForm({
    title: '📁 إغلاق الموسم',
    hint: `سيُحفظ ملخص ${S.meta.seasonName} (مبيعات ${sales}، مصروفات ${exp}، صافي ${sales - exp} ريال). لا يُحذف أي سجل مالي؛ يبدأ الموسم الجديد بسجلات فارغة ويبقى القديم محفوظاً.`,
    fields: [
      { type: 'info', html: `<div class="small"><strong>يُرحَّل للموسم الجديد:</strong><br>🏦 رصيد البنك: ${fmtMoney(bankBalance())}<br>👥 أرصدة الشركاء: ${balances.map(p => `${esc(p.name)} ${p.bal > 0 ? 'عليه ' + p.bal : 'له ' + (-p.bal)}`).join('، ') || 'كلها مُصفّاة'}<br>🐥 صيصان لم تُبع: ${stock.reduce((s, x) => s + x.rem, 0)}</div>` },
      { id: 'newName', label: 'اسم الموسم الجديد', value: `موسم ${S.meta.seasonName.includes(String(y)) ? y + 1 : y}`, required: true },
      { id: 'confirm', label: `للتأكيد اكتب: إغلاق`, required: true }
    ],
    submitLabel: 'إغلاق الموسم', danger: true,
    onSubmit: async v => {
      if (v.confirm !== 'إغلاق') return 'اكتب كلمة "إغلاق" للتأكيد.';
      const oldId = S.meta.seasonId, oldName = S.meta.seasonName;
      const newSeason = newId('seasons');
      const today = getTodayStr();
      const u = {};
      u['seasons/' + oldId] = { name: oldName, start: S.meta.seasonStart, end: today, totalSales: sales, totalExpenses: exp, netProfit: sales - exp, ...seasonCostSummary(), closedBy: S.me.uid, closedAt: Date.now() };
      u['meta/seasonId'] = newSeason; u['meta/seasonName'] = v.newName; u['meta/seasonStart'] = today; u['meta/bankOpeningBalance'] = bankBalance(); u['meta/bankOpeningDate'] = today; u['meta/bankOpeningSetAt'] = Date.now();
      balances.forEach(p => {
        u['adjustments/' + newId('adjustments')] = { partnerUid: p.uid, partnerName: p.name.slice(0, 80), amount: p.bal, note: `رصيد مرحّل من ${oldName}`.slice(0, 200), seasonId: newSeason, date: today, by: S.me.uid, byName: myName(), at: TS };
      });
      stock.forEach(({ l, rem }) => {
        u['lots/' + newId('lots')] = { birdId: l.birdId || '', birdName: l.birdName, startDate: l.startDate, endDate: l.endDate, setEggs: 0, fertileEggs: 0, hatched: rem, seasonId: newSeason, carriedFrom: oldName, createdBy: S.me.uid, createdAt: Date.now() };
      });
      await db.ref().update(u).catch(e => { reportWriteError(e); throw e; });
      logAction(`📁 أغلق ${oldName} (صافي ${sales - exp} ريال) وبدأ ${v.newName}`);
      toast(`✅ بدأ ${v.newName}`);
    }
  });
}
