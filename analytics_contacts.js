function getBirdPerformanceHtml() {
  if (!appData.archive || appData.archive.length === 0) return '';
  const stats = {};

  appData.archive.forEach(item => {
    const name = item.birdName || 'غير محدد';
    if (!stats[name]) stats[name] = { eggs: 0, hatched: 0, rev: 0 };
    stats[name].eggs += Number(item.eggCount) || 0;
    stats[name].hatched += Number(item.hatchedCount) || 0;
    stats[name].rev += Number(item.totalRevenue) || 0;
  });

  if (appData.generalSales) {
    appData.generalSales.forEach(gs => {
      const name = gs.birdName || 'غير محدد';
      if (!stats[name]) stats[name] = { eggs: 0, hatched: 0, rev: 0 };
      stats[name].rev += Number(gs.total) || 0;
    });
  }

  const rows = Object.keys(stats).map(name => {
    const s = stats[name];
    const rate = s.eggs > 0 ? Math.round((s.hatched / s.eggs) * 100) + '%' : '-';
    return `<div style="display:flex; justify-content:space-between; padding:6px 0; border-bottom:1px solid var(--border); font-size:0.84rem;">
      <span>🦆 <strong>${esc(name)}</strong> (نسبة الفقس: ${rate})</span>
      <span style="color:var(--primary); font-weight:bold;">${s.rev} ريال</span>
    </div>`;
  }).join('');

  return `<div class="card"><div class="card-title"><span>📈 أداء ومبيعات كل صنف</span></div>${rows}</div>`;
}

async function addContactItem() {
  const name = prompt('اسم العميل أو المورد:');
  if (!name) return;
  const role = prompt('الصفة (مثال: مورد بيض / مشتري جملة / عيادة بيطرية):', 'مشتري جملة') || 'عميل';
  const phone = prompt('رقم الجوال (يفضل مع رمز الدولة مثل 9665xxxxxxxx):', '9665');
  if (!phone) return;

  if (!appData.contacts) appData.contacts = [];
  const cleanPhone = phone.replace(/[^\d]/g, '');   // أرقام فقط
  if (cleanPhone.length < 8) return alert('رقم الجوال غير صحيح!');
  appData.contacts.unshift({ id: 'cnt_' + Date.now(), name: name.trim(), role: role.trim(), phone: cleanPhone });
  await saveDB(`أضاف جهة اتصال: ${name} (${role})`);
  renderAll();
}

async function deleteContactItem(contactId) {
  const c = (appData.contacts || []).find(x => x.id === contactId);
  if (!c) return;
  if (!confirm(`حذف (${c.name}) من الدليل؟`)) return;
  appData.contacts = appData.contacts.filter(x => x.id !== contactId);
  await saveDB(`حذف جهة اتصال من الدليل: ${c.name}`);
  renderAll();
}

function getContactsListHtml() {
  if (!appData.contacts || appData.contacts.length === 0) return '<p style="font-size:0.82rem; color:var(--muted);">لا توجد أرقام مسجلة بعد.</p>';
  return appData.contacts.map(c => {
    const baseWa = ['https:/', 'wa.me', ''].join('/');
    const phone = String(c.phone || '').replace(/[^\d+]/g, '');   // يمنع حقن روابط خبيثة في href
    return `<div style="border-bottom:1px solid var(--border); padding:8px 0; display:flex; justify-content:space-between; align-items:center;">
      <div><strong>${esc(c.name)}</strong> <span class="badge">${esc(c.role)}</span><br><span style="font-size:0.8rem; color:var(--muted);">${esc(phone)}</span></div>
      <div style="display:flex; gap:4px;">
        <a href="tel:${phone}" class="btn btn-primary btn-sm" style="width:auto; text-decoration:none;">📞</a>
        <a href="${baseWa}${phone.replace('+', '')}" target="_blank" rel="noopener" class="btn btn-blue btn-sm" style="text-decoration:none;">💬</a>
        <button class="btn btn-danger" onclick="deleteContactItem(${jsArg(c.id)})">حذف</button>
      </div>
    </div>`;
  }).join('');
}
