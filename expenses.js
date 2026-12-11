async function recordNewExpense() {
  const category = prompt('نوع المصروف أو الشراء (مثال: شراء بيض مخصب / أعلاف / كهرباء / صيانة):', 'شراء بيض مخصب');
  if (!category) return;

  const details = prompt('التفاصيل والكمية (مثال: 10 أطباق بيض بط مسكوفي):', '');
  if (details === null) return;

  const amountStr = prompt('المبلغ الإجمالي المدفوع (بالريال):', '');
  if (amountStr === null) return;
  const amount = Number(amountStr) || 0;
  if (amount <= 0) return alert('الرجاء إدخال مبلغ صحيح!');

  if (!appData.expenses) appData.expenses = [];
  const seller = getCurrentUser() ? getCurrentUser().name : 'غير محدد';

  appData.expenses.unshift({
    id: 'exp_' + Date.now(),
    date: getTodayStr(),
    category: category.trim(),
    details: details.trim() || 'بدون تفاصيل',
    amount: amount,
    buyer: seller
  });

  await saveDB(`سجّل مصروف (${category}): ${amount} ريال`);
  renderAll();

  if (confirm('تم حفظ عملية الشراء بنجاح! هل تريد إرسال إشعار العملية لمجموعة الواتساب الآن؟')) {
    const msg = `🛒 *إشعار مشتريات / مصروفات - المفقس*\n` +
                `📅 التاريخ: ${getTodayStr()}\n` +
                `👤 بواسطة: ${seller}\n` +
                `📌 البند: ${category}\n` +
                `📝 التفاصيل: ${details || '-'}\n` +
                `💸 المبلغ المدفوع: *${amount} ريال*`;
        window.open('https://wa.me' + '?text=' + encodeURIComponent(msg), '_blank');

  }
}

function getExpensesTotal() {
  if (!appData.expenses) return 0;
  return appData.expenses.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
}
