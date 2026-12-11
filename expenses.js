async function recordNewExpense() {
  const category = prompt('نوع المصروف أو الشراء (مثال: شراء بيض / أعلاف / كهرباء):', '');
  if (!category) return;
  const details = prompt('التفاصيل والكمية (مثال: 10 أطباق بيض بط):', '') || '-';
  const amount = Number(prompt('المبلغ الإجمالي المدفوع (بالريال):', '')) || 0;
  if (amount <= 0) return alert('الرجاء إدخال مبلغ صحيح!');

  if (!appData.expenses) appData.expenses = [];
  const seller = getCurrentUser() ? getCurrentUser().name : 'غير محدد';

  appData.expenses.unshift({
    id: 'exp_' + Date.now(),
    date: getTodayStr(),
    category: category.trim(),
    details: details.trim(),
    amount: amount,
    buyer: seller
  });

  await saveDB(`سجّل مصروف (${category}): ${amount} ريال`);
  renderAll();

  if (confirm('تم الحفظ! هل تريد إرسال إشعار العملية لمجموعة الواتساب الآن؟')) {
    const msg = `🛒 *إشعار مشتريات / مصروفات*\n📅 التاريخ: ${getTodayStr()}\n👤 بواسطة: ${seller}\n📌 البند: ${category}\n📝 التفاصيل: ${details}\n💸 المبلغ: *${amount} ريال*`;
    const baseWa = ['https:/', 'wa.me', ''].join('/');
    window.location.href = baseWa + '?text=' + encodeURIComponent(msg);
  }
}

async function deleteExpense(idx) {
  if (typeof checkManagerPin === 'function' && !checkManagerPin()) return;
  if (!confirm('هل أنت متأكد من حذف هذه العملية؟')) return;
  const removed = appData.expenses.splice(idx, 1)[0];
  await saveDB(`حذف المدير مصروف (${removed.category}): ${removed.amount} ريال`);
  renderAll();
}

function getExpensesTotal() {
  if (!appData.expenses) return 0;
  return appData.expenses.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
}

function getExpensesListHtml() {
  if (!appData.expenses || appData.expenses.length === 0) return '';
  const items = appData.expenses.map((exp, idx) => `
    <div style="border-bottom:1px solid var(--border); padding:8px 0; display:flex; justify-content:space-between; align-items:center;">
      <div>
        <strong>🛒 ${exp.category}</strong> (${exp.amount} ريال)<br>
        <span style="font-size:0.8rem; color:var(--muted);">${exp.details} | ${exp.date} (${exp.buyer})</span>
      </div>
      <button class="btn btn-danger" onclick="deleteExpense(${idx})">🔒 حذف</button>
    </div>
  `).join('');

  return `<div class="card"><div class="card-title"><span>🛒 سجل المشتريات والمصروفات</span></div>${items}</div>`;
}
