async function candleBatch(batchId) {
  const batch = appData.batches.find(b => b.id === batchId);
  if (!batch) return;
  const bird = appData.birds.find(b => b.id === batch.birdId);
  const infertileStr = prompt(`🔦 الفحص الضوئي لدفعة ${bird ? bird.name : ''} (${batch.eggCount} بيضة):\nكم بيضة غير مخصبة (لايح / فاسدة) تم استبعادها؟`, '0');
  if (infertileStr === null) return;

  const infertile = Number(infertileStr) || 0;
  if (infertile <= 0 || infertile >= batch.eggCount) {
    return alert('العدد غير صحيح أو يساوي كامل الدفعة!');
  }

  batch.initialEggs = batch.initialEggs || batch.eggCount;
  batch.infertileCount = (batch.infertileCount || 0) + infertile;
  batch.eggCount -= infertile;

  await saveDB(`🔦 فحص ضوئي (${bird ? bird.name : ''}): استبعاد ${infertile} بيضة غير مخصبة (المتبقي ${batch.eggCount})`);
  renderAll();
}

async function recordMortality(archiveId) {
  const item = appData.archive.find(a => a.id === archiveId);
  if (!item) return alert('لم تعد هذه الدفعة موجودة في السجل.');
  const sold = Number(item.soldCount) || 0;
  const dead = Number(item.deadCount) || 0;
  const remaining = item.hatchedCount - sold - dead;
  if (remaining <= 0) return alert('لا يوجد رصيد متبقي في هذه الدفعة!');

  const qty = Number(prompt(`⚠️ تسجيل نفوق (${item.birdName}) | المتبقي الفعلي: ${remaining}\nكم صوصاً نفق؟`, '1')) || 0;
  if (!Number.isInteger(qty) || qty <= 0 || qty > remaining) return alert('الكمية غير صحيحة!');

  const reason = prompt('سبب النفوق (اختياري):', 'نفوق طبيعي') || 'نفوق';
  item.deadCount = dead + qty;
  if (!item.mortalityHistory) item.mortalityHistory = [];
  item.mortalityHistory.push({ date: getTodayStr(), qty, reason, by: getCurrentUser() ? getCurrentUser().name : 'غير محدد' });

  await saveDB(`⚠️ تسجيل نفوق ${qty} (${item.birdName}) - ${reason}`);
  renderAll();
}

function calculateProfitDistribution() {
  if (typeof checkManagerPin === 'function' && !checkManagerPin()) return;

  let totalSales = 0;
  appData.archive.forEach(item => { totalSales += Number(item.totalRevenue) || 0; });
  if (appData.generalSales) {
    appData.generalSales.forEach(gs => { totalSales += Number(gs.total) || 0; });
  }
  const totalExp = typeof getExpensesTotal === 'function' ? getExpensesTotal() : 0;
  const netProfit = totalSales - totalExp;

  const partners = getAllPartnersNames();
  if (partners.length === 0) return alert('لا يوجد شركاء مسجلون!');

  let report = `⚖️ تصفية وتوزيع الأرباح\nصافي الربح القابل للتوزيع: ${netProfit} ريال\n\n`;
  let totalPct = 0;

  for (const name of partners) {
    const pct = Number(prompt(`صافي الربح: ${netProfit} ريال.\nأدخل نسبة الشريك (${name}) المئوية % (مثال: 50 أو 25):`, '50'));
    if (isNaN(pct)) return;
    totalPct += pct;
    const share = Math.round((netProfit * pct) / 100);
    const inHand = getPartnerBalance(name);
    const diff = share - inHand;

    if (diff > 0) {
      report += `👤 ${name} (${pct}%): نصيبه ${share} ريال | بيده ${inHand} ريال ➔ يُصرف له من البنك: ${diff} ريال\n`;
    } else if (diff < 0) {
      report += `👤 ${name} (${pct}%): نصيبه ${share} ريال | بيده ${inHand} ريال ➔ يودع في البنك: ${Math.abs(diff)} ريال\n`;
    } else {
      report += `👤 ${name} (${pct}%): نصيبه ${share} ريال ➔ حسابه مُصفّى تماماً\n`;
    }
  }

  if (totalPct !== 100) alert(`تنبيه: مجموع النسب المدخلة هو ${totalPct}% وليس 100%!`);
  alert(report);
}
