async function recordSaleForBatch(idx) {
  const item = appData.archive[idx];
  if (!item) return;

  const prevSold = Number(item.soldCount) || 0;
  const remaining = item.hatchedCount - prevSold;
  if (remaining <= 0) {
    return alert('تم بيع كامل إنتاج هذه الدفعة بالكامل!');
  }

  const qtyStr = prompt(`الفاقس الكلي: ${item.hatchedCount} | المتبقي للبيع: ${remaining}\nكم صوصاً تم بيعه الآن؟`, remaining);
  if (qtyStr === null) return;
  const qty = Number(qtyStr) || 0;
  if (qty <= 0 || qty > remaining) {
    return alert('الكمية المدخلة غير صحيحة أو أكبر من المتبقي!');
  }

  const priceStr = prompt('كم سعر الصوص الواحد (بالريال)؟', '5');
  if (priceStr === null) return;
  const unitPrice = Number(priceStr) || 0;
  const saleTotal = qty * unitPrice;

  const buyer = prompt('اسم المشتري أو ملاحظة (اختياري):', '');

  item.soldCount = prevSold + qty;
  item.totalRevenue = (Number(item.totalRevenue) || 0) + saleTotal;
  if (!item.salesHistory) item.salesHistory = [];
  item.salesHistory.push({
    date: getTodayStr(),
    qty: qty,
    unitPrice: unitPrice,
    total: saleTotal,
    buyer: buyer || 'عميل نقدي',
    seller: getCurrentUser() ? getCurrentUser().name : 'غير محدد'
  });

  await saveDB(`سجّل بيع ${qty} (${item.birdName}) بمبلغ ${saleTotal} ريال`);
  renderAll();
}

function getArchiveSummaryHtml() {
  let totalEggs = 0;
  let totalHatched = 0;
  let totalSold = 0;
  let totalMoney = 0;

  appData.archive.forEach(item => {
    totalEggs += Number(item.eggCount) || 0;
    totalHatched += Number(item.hatchedCount) || 0;
    totalSold += Number(item.soldCount) || 0;
    totalMoney += Number(item.totalRevenue) || 0;
  });

  const avgRate = totalEggs > 0 ? Math.round((totalHatched / totalEggs) * 100) : 0;

  return `
    <div class="card" style="background:#e8f5e9; border-color:var(--primary-light);">
      <div class="card-title"><span>💰 ملخص الإنتاج والمبيعات العام</span></div>
      <div class="grid-2" style="font-size:0.85rem;">
        <div>🥚 إجمالي البيض: <strong>${totalEggs}</strong></div>
        <div>🐣 إجمالي الفاقس: <strong>${totalHatched}</strong> (${avgRate}%)</div>
        <div>📦 المباع: <strong>${totalSold}</strong> صوص</div>
        <div>💵 الإيرادات: <strong>${totalMoney}</strong> ريال</div>
      </div>
    </div>
  `;
}
