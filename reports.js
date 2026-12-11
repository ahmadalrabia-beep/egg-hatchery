function shareDailyReportWhatsApp() {
  const today = getTodayStr();
  let msg = `🐣 *تقرير المفقس اليومي (${today})*\n`;
  msg += `👤 المُعد: ${getCurrentUser() ? getCurrentUser().name : 'غير محدد'}\n\n`;

  msg += `🏭 *حالة الفقاسات:*\n`;
  appData.incubators.forEach(inc => {
    const cap = inc.shelvesCount * inc.shelfCapacity;
    const used = getIncubatorUsedEggs(inc.id);
    msg += `- ${inc.name}: ${used} / ${cap} بيضة\n`;
  });

  msg += `\n📋 *الدفعات النشطة حالياً (${appData.batches.length}):*\n`;
  if (appData.batches.length === 0) {
    msg += `لا توجد دفعات نشطة حالياً.\n`;
  } else {
    appData.batches.forEach(b => {
      const bird = appData.birds.find(x => x.id === b.birdId);
      const inc = appData.incubators.find(x => x.id === b.incubatorId);
      const days = getDaysElapsed(b.startDate);
      msg += `• ${bird ? bird.name : ''} (${b.eggCount} بيضة) | ${inc ? inc.name : ''} - رف ${b.shelf} | يوم ${days}/${bird ? bird.totalDays : '?'}\n`;
    });
  }

  window.open(`https://wa.me{encodeURIComponent(msg)}`, '_blank');
}

function shareArchiveReportWhatsApp() {
  let msg = `📊 *تقرير الإنتاج والمبيعات - مفقس egg-hatchery*\n\n`;
  let totalEggs = 0, totalHatched = 0, totalSold = 0, totalRev = 0;

  appData.archive.forEach(item => {
    totalEggs += Number(item.eggCount) || 0;
    totalHatched += Number(item.hatchedCount) || 0;
    totalSold += Number(item.soldCount) || 0;
    totalRev += Number(item.totalRevenue) || 0;
  });

  const rate = totalEggs > 0 ? Math.round((totalHatched / totalEggs) * 100) : 0;
  msg += `🥚 إجمالي البيض المدخل: ${totalEggs}\n`;
  msg += `🐣 إجمالي الفاقس: ${totalHatched} (${rate}%)\n`;
  msg += `📦 إجمالي المباع: ${totalSold} صوص\n`;
  msg += `💵 إجمالي الإيرادات: ${totalRev} ريال\n`;

  window.open(`https://wa.me{encodeURIComponent(msg)}`, '_blank');
}
