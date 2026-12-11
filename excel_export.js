function exportFinanceToExcel() {
  const defaultFrom = addDaysToDate(getTodayStr(), 1);
  const fromDate = prompt('أدخل تاريخ بداية التقرير (مثال: بداية من الغد):', defaultFrom);
  if (fromDate === null) return;

  let csv = '\uFEFF';
  csv += 'كشف الحساب المالي والإنتاجي - مفقس egg-hatchery\n';
  csv += `تاريخ استخراج التقرير:,${getTodayStr()},بداية الفترة من:,${fromDate || 'الكل'}\n\n`;

  csv += 'أولاً: الملخص المجمل للبنك وعُهد الشركاء\n';
  csv += 'البيان / اسم الشريك,الحالة المالية,المبلغ (ريال)\n';
  csv += `رصيد الحساب البنكي الفعلي,متوفر في البنك,${getCurrentBankBalance()}\n`;

  getAllPartnersNames().forEach(name => {
    const bal = getPartnerBalance(name);
    const status = bal > 0 ? 'مطلوب منه إيداع للبنك' : (bal < 0 ? 'مستحق له من الصندوق' : 'مُصفّى');
    csv += `${name},${status},${Math.abs(bal)}\n`;
  });

  csv += '\nثانياً: السجل التفصيلي للعمليات (مبيعات / مشتريات / تسويات)\n';
  csv += 'التاريخ,نوع العملية,الصنف / البند,الكمية,المبلغ (ريال),الشريك المسؤول,ملاحظات / المشتري\n';

  if (appData.generalSales) {
    appData.generalSales.filter(s => !fromDate || s.date >= fromDate).forEach(s => {
      csv += `${s.date},بيع مخزون سابق,${s.birdName},${s.qty},${s.total},${s.seller},${s.buyer}\n`;
    });
  }

  appData.archive.forEach(item => {
    if (item.salesHistory) {
      item.salesHistory.filter(s => !fromDate || s.date >= fromDate).forEach(s => {
        csv += `${s.date},بيع دفعة فقس,${item.birdName},${s.qty},${s.total},${s.seller},${s.buyer}\n`;
      });
    }
  });

  if (appData.expenses) {
    appData.expenses.filter(e => !fromDate || e.date >= fromDate).forEach(e => {
      csv += `${e.date},شراء / مصروف,${e.category},-,${e.amount},${e.buyer},${e.details}\n`;
    });
  }

  if (appData.settlements) {
    appData.settlements.filter(st => !fromDate || st.date >= fromDate).forEach(st => {
      csv += `${st.date},تسوية / إيداع بنكي,إيداع في الحساب,-, ${st.amount},${st.partner},اعتماد: ${st.approvedBy}\n`;
    });
  }

  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `تقرير_المفقس_${getTodayStr()}.csv`;
  link.click();
}

