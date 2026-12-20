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

async function deleteExpense(expenseId) {
  if (typeof checkManagerPin === 'function' && !checkManagerPin()) return;
  const removed = (appData.expenses || []).find(e => e.id === expenseId);
  if (!removed) return alert('لم تعد هذه العملية موجودة (ربما حذفها شريك آخر).');
  if (!confirm(`حذف مصروف (${removed.category}) بمبلغ ${removed.amount} ريال؟`)) return;
  appData.expenses = appData.expenses.filter(e => e.id !== expenseId);
  await saveDB(`حذف المدير مصروف (${removed.category}): ${removed.amount} ريال`);
  renderAll();
}

function getExpensesTotal() {
  if (!appData.expenses) return 0;
  return appData.expenses.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
}

function getExpensesListHtml() {
  if (!appData.expenses || appData.expenses.length === 0) return '';
  const items = appData.expenses.map(exp => `
    <div style="border-bottom:1px solid var(--border); padding:8px 0; display:flex; justify-content:space-between; align-items:center;">
      <div>
        <strong>🛒 ${esc(exp.category)}</strong> (${esc(exp.amount)} ريال)<br>
        <span style="font-size:0.8rem; color:var(--muted);">${esc(exp.details)} | ${esc(exp.date)} (${esc(exp.buyer)})</span>
      </div>
      <button class="btn btn-danger" onclick="deleteExpense(${jsArg(exp.id)})">🔒 حذف</button>
    </div>
  `).join('');

  return `<div class="card"><div class="card-title"><span>🛒 سجل المشتريات والمصروفات</span></div>${items}</div>`;
}
