async function recordSaleForBatch(archiveId) {
  const item = appData.archive.find(a => a.id === archiveId);
  if (!item) return alert('لم تعد هذه الدفعة موجودة في السجل.');

  const prevSold = Number(item.soldCount) || 0;
  const dead = Number(item.deadCount) || 0;
  const remaining = item.hatchedCount - prevSold - dead;   // المتبقي = الفاقس - المباع - النافق
  if (remaining <= 0) return alert('لا يوجد رصيد متبقي للبيع في هذه الدفعة!');

  const qty = Number(prompt(`الفاقس: ${item.hatchedCount} | المباع: ${prevSold} | النافق: ${dead} | المتبقي: ${remaining}\nكم صوصاً تم بيعه؟`, remaining)) || 0;
  if (!Number.isInteger(qty) || qty <= 0 || qty > remaining) return alert('الكمية غير صحيحة!');

  const priceStr = prompt('سعر الصوص الواحد (بالريال)؟', '5');
  if (priceStr === null) return;
  const unitPrice = Number(priceStr);
  if (!Number.isFinite(unitPrice) || unitPrice < 0) return alert('السعر غير صحيح!');
  const saleTotal = qty * unitPrice;
  const buyer = prompt('اسم المشتري (اختياري):', '') || 'عميل نقدي';
  const seller = getCurrentUser() ? getCurrentUser().name : 'غير محدد';

  item.soldCount = prevSold + qty;
  item.totalRevenue = (Number(item.totalRevenue) || 0) + saleTotal;
  if (!item.salesHistory) item.salesHistory = [];
  item.salesHistory.push({ date: getTodayStr(), qty, unitPrice, total: saleTotal, buyer, seller });

  await saveDB(`💰 بيع: ${qty} (${item.birdName}) بمبلغ ${saleTotal} ريال`);
  renderAll();

  if (confirm('تم تسجيل البيع! هل تريد إرسال الإشعار للواتساب؟')) {
    const msg = `💰 *إشعار مبيعات - المفقس*\n📅 التاريخ: ${getTodayStr()}\n👤 البائع: *${seller}*\n🐣 الصنف: ${item.birdName}\n📦 الكمية: *${qty}* (سعر الحبة: ${unitPrice} ريال)\n💵 الإجمالي: *${saleTotal} ريال*\n🤝 المشتري: ${buyer}`;
    const baseWa = ['https:/', 'wa.me', ''].join('/');
    window.location.href = baseWa + '?text=' + encodeURIComponent(msg);
  }
}

function getArchiveSummaryHtml() {
  let totalEggs = 0, totalHatched = 0, totalMoney = 0;
  appData.archive.forEach(item => {
    totalEggs += Number(item.eggCount) || 0;
    totalHatched += Number(item.hatchedCount) || 0;
    totalMoney += Number(item.totalRevenue) || 0;
  });

  if (appData.generalSales) {
    appData.generalSales.forEach(gs => {
      totalMoney += Number(gs.total) || 0;
    });
  }

  const totalExp = typeof getExpensesTotal === 'function' ? getExpensesTotal() : 0;
  const netProfit = totalMoney - totalExp;
  const avgRate = totalEggs > 0 ? Math.round((totalHatched / totalEggs) * 100) : 0;
  const partnersCard = typeof getPartnersFinanceHtml === 'function' ? getPartnersFinanceHtml() : '';

  return partnersCard + `
    <div class="card" style="background:#e8f5e9; border-color:var(--primary-light);">
      <div class="card-title"><span>📊 الملخص العام للإنتاج والمبيعات</span></div>
      <div class="grid-2" style="font-size:0.85rem; line-height:1.7;">
        <div>🥚 البيض: <strong>${totalEggs}</strong></div>
        <div>🐣 الفاقس: <strong>${totalHatched}</strong> (${avgRate}%)</div>
        <div>💵 إجمالي المبيعات: <strong style="color:var(--primary);">${totalMoney} ريال</strong></div>
        <div>🛒 إجمالي المشتريات: <strong style="color:var(--danger);">${totalExp} ريال</strong></div>
      </div>
      <div style="margin-top:8px; padding-top:8px; border-top:1px solid #c8e6c9; font-size:0.95rem; text-align:center;">
        📈 صافي الربح: <strong style="color:${netProfit >= 0 ? 'var(--primary)' : 'var(--danger)'};">${netProfit} ريال</strong>
      </div>
    </div>
  `;
}
