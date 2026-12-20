function getPartnersFinanceHtml() {
  initFinanceData();
  const bankBal = getCurrentBankBalance();
  const partners = getAllPartnersNames();

  const partnersRows = partners.map(name => {
    const bal = getPartnerBalance(name);
    let statusHtml = `<span style="color:var(--muted);">مُصفّى (0 ريال)</span>`;
    if (bal > 0) statusHtml = `<strong style="color:var(--danger);">عليه للبنك: ${bal} ريال</strong>`;
    else if (bal < 0) statusHtml = `<strong style="color:var(--primary);">له من الصندوق: ${Math.abs(bal)} ريال</strong>`;
    return `<div style="display:flex; justify-content:space-between; padding:6px 0; border-bottom:1px solid var(--border); font-size:0.88rem;">
      <span>👤 <strong>${esc(name)}</strong></span>
      <span>${statusHtml}</span>
    </div>`;
  }).join('');

  return `
    <div class="card" style="border-right:5px solid var(--primary);">
      <div class="card-title">
        <span>🏦 الحساب البنكي وعُهد الشركاء</span>
        <span class="badge" style="background:#e8f5e9; color:var(--primary); font-size:0.85rem;">البنك: ${bankBal} ريال</span>
      </div>
      <div>${partnersRows || '<p style="font-size:0.82rem; color:var(--muted);">لا توجد حركات مالية للشركاء بعد.</p>'}</div>
      <div style="margin-top:10px; display:flex; gap:6px; flex-wrap:wrap;">
        <button class="btn btn-sm" style="background:#e2e8f0; color:var(--text);" onclick="adminSetBankOpening()">🏦 رصيد البنك</button>
        <button class="btn btn-sm" style="background:#e2e8f0; color:var(--text);" onclick="adminAddOldDebt()">📝 ذمة سابقة</button>
        <button class="btn btn-orange btn-sm" onclick="calculateProfitDistribution()">⚖️ توزيع الأرباح</button>
        <button class="btn btn-primary btn-sm" style="width:auto;" onclick="adminRecordSettlement()">✅ تسوية بنكية</button>
      </div>
    </div>
  `;
}

function checkManagerPin() {
  const pass = prompt('هذه العملية من صلاحيات المدير فقط. أدخل رمز المدير:');
  if (pass !== '9999') {
    if (pass !== null) alert('رمز المدير غير صحيح!');
    return false;
  }
  return true;
}

async function adminSetBankOpening() {
  if (!checkManagerPin()) return;
  initFinanceData();
  const val = prompt('أدخل الرصيد الافتتاحي الموجود في الحساب البنكي من العام الماضي (بالريال):', appData.bankOpeningBalance);
  if (val === null) return;
  appData.bankOpeningBalance = Number(val) || 0;
  await saveDB(`حدّث المدير رصيد البنك الافتتاحي إلى ${appData.bankOpeningBalance} ريال`);
  renderAll();
}

async function adminAddOldDebt() {
  if (!checkManagerPin()) return;
  initFinanceData();
  const partner = prompt('اكتب اسم الشريك (كما هو مسجل في التطبيق):');
  if (!partner) return;
  if (!getAllPartnersNames().includes(partner.trim()) && !confirm(`لا يوجد شريك مسجل باسم (${partner.trim()}). هل تريد المتابعة بهذا الاسم الجديد؟`)) return;
  const amount = Number(prompt(`أدخل المبلغ السابق على (${partner}) بالموجب (مثال: 500)، أو المستحق له بالسالب (مثال: -300):`, '0'));
  if (!amount) return;
  const note = prompt('ملاحظة (مثال: متبقي مبيعات العام الماضي):', 'رصيد سابق') || 'رصيد سابق';
  appData.partnerAdjustments.push({ id: 'adj_' + Date.now(), partner: partner.trim(), amount, note, date: getTodayStr() });
  await saveDB(`سجّل المدير رصيد سابق (${amount} ريال) على الشريك ${partner}`);
  renderAll();
}
