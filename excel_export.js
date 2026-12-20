function exportFinanceToExcel() {
  const fromDate = prompt('أدخل تاريخ بداية التقرير بصيغة 2026-01-31 (اتركه فارغاً لكل العمليات):', '');
  if (fromDate === null) return;
  if (fromDate && !/^\d{4}-\d{2}-\d{2}$/.test(fromDate.trim())) return alert('صيغة التاريخ غير صحيحة! مثال: 2026-01-31');
  const from = fromDate.trim();

  // كل خلية تمر عبر csvCell حتى لا تزيح الفواصل الأعمدة ولا تُنفَّذ نصوص كمعادلات
  const row = cells => cells.map(csvCell).join(',') + '\n';

  let csv = '\uFEFF';
  csv += row(['كشف الحساب المالي والإنتاجي - مفقس egg-hatchery']);
  csv += row(['تاريخ استخراج التقرير:', getTodayStr(), 'بداية الفترة من:', from || 'الكل']) + '\n';

  csv += row(['أولاً: الملخص المجمل للبنك وعُهد الشركاء']);
  csv += row(['البيان / اسم الشريك', 'الحالة المالية', 'المبلغ (ريال)']);
  csv += row(['رصيد الحساب البنكي الفعلي', 'متوفر في البنك', getCurrentBankBalance()]);

  getAllPartnersNames().forEach(name => {
    const bal = getPartnerBalance(name);
    const status = bal > 0 ? 'مطلوب منه إيداع للبنك' : (bal < 0 ? 'مستحق له من الصندوق' : 'مُصفّى');
    csv += row([name, status, Math.abs(bal)]);
  });

  csv += '\n' + row(['ثانياً: السجل التفصيلي للعمليات (مبيعات / مشتريات / تسويات)']);
  csv += row(['التاريخ', 'نوع العملية', 'الصنف / البند', 'الكمية', 'المبلغ (ريال)', 'الشريك المسؤول', 'ملاحظات / المشتري']);

  const inRange = d => !from || String(d) >= from;

  (appData.generalSales || []).filter(s => inRange(s.date)).forEach(s => {
    csv += row([s.date, 'بيع مخزون سابق', s.birdName, s.qty, s.total, s.seller, s.buyer]);
  });

  appData.archive.forEach(item => {
    (item.salesHistory || []).filter(s => inRange(s.date)).forEach(s => {
      csv += row([s.date, 'بيع دفعة فقس', item.birdName, s.qty, s.total, s.seller, s.buyer]);
    });
  });

  (appData.expenses || []).filter(e => inRange(e.date)).forEach(e => {
    csv += row([e.date, 'شراء / مصروف', e.category, '-', e.amount, e.buyer, e.details]);
  });

  (appData.settlements || []).filter(st => inRange(st.date)).forEach(st => {
    csv += row([st.date, 'تسوية / إيداع بنكي', 'إيداع في الحساب', '-', st.amount, st.partner, 'اعتماد: ' + st.approvedBy]);
  });

  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `تقرير_المفقس_${getTodayStr()}.csv`;
  link.click();
}
