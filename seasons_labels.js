function showBatchLabel(batchId) {
  const b = appData.batches.find(x => x.id === batchId);
  if (!b) return;
  const bird = appData.birds.find(x => x.id === b.birdId);
  const inc = appData.incubators.find(x => x.id === b.incubatorId);

  const moveDate = bird ? addDaysToDate(b.startDate, bird.moveDay) : '-';
  const hatchDate = bird ? addDaysToDate(b.startDate, bird.totalDays) : '-';
  const sprayInfo = (bird && bird.sprayStartDay > 0) ? `يبدأ ${addDaysToDate(b.startDate, bird.sprayStartDay)}` : 'بدون رش';

  const labelText = `🏷️ بطاقة تعريف رف المفقس\n` +
                    `━━━━━━━━━━━━━━\n` +
                    `🏭 المكان: ${inc ? inc.name : ''} - رف (${b.shelf})\n` +
                    `🦆 الصنف: ${bird ? bird.name : ''} (${b.eggCount} بيضة)\n` +
                    `📅 تاريخ الإدخال: ${b.startDate}\n` +
                    `💧 الرش بالماء: ${sprayInfo}\n` +
                    `📦 النقل للحاضنة: ${moveDate}\n` +
                    `🐣 الفقس المتوقع: ${hatchDate}`;

  alert(labelText);
}

async function archiveCurrentSeason() {
  if (typeof checkManagerPin === 'function' && !checkManagerPin()) return;
  const seasonName = prompt('أدخل اسم الموسم لإغلاقه وأرشفته (مثال: موسم 2026):', `موسم ${new Date().getFullYear()}`);
  if (!seasonName) return;

  if (!confirm(`⚠️ تنبيه: سيتم حفظ ملخص (${seasonName}) وتصفير سجل الدفعات والمبيعات والمصروفات لبدء موسم جديد.\nسيُرحَّل للموسم الجديد: رصيد البنك (${getCurrentBankBalance()} ريال)، والأرصدة غير المسوّاة لكل شريك، والصيصان التي لم تُبع بعد.\nهل أنت متأكد؟`)) return;

  let totalSales = 0;
  appData.archive.forEach(item => { totalSales += Number(item.totalRevenue) || 0; });
  if (appData.generalSales) appData.generalSales.forEach(gs => { totalSales += Number(gs.total) || 0; });
  const totalExp = typeof getExpensesTotal === 'function' ? getExpensesTotal() : 0;

  if (!appData.pastSeasons) appData.pastSeasons = [];
  appData.pastSeasons.unshift({
    name: seasonName,
    closedDate: getTodayStr(),
    totalSales: totalSales,
    totalExpenses: totalExp,
    netProfit: totalSales - totalExp
  });

  // 1) ترحيل الأرصدة غير المسوّاة لكل شريك (كانت تضيع عند الإغلاق)
  const today = getTodayStr();
  const carriedBalances = getAllPartnersNames()
    .map(name => ({ name, bal: getPartnerBalance(name) }))
    .filter(p => p.bal !== 0)
    .map((p, i) => ({ id: `adj_${Date.now()}_${i}`, partner: p.name, amount: p.bal, note: `رصيد مرحّل من ${seasonName}`, date: today }));

  // 2) ترحيل الصيصان التي لم تُبع ولم تنفق كمخزون (بدون إيرادات أو بيض حتى لا تتكرر الإحصائيات)
  const carriedStock = appData.archive
    .map(item => ({ item, rem: Number(item.hatchedCount) - (Number(item.soldCount) || 0) - (Number(item.deadCount) || 0) }))
    .filter(x => x.rem > 0)
    .map(({ item, rem }) => ({
      id: item.id, birdName: item.birdName, startDate: item.startDate, endDate: item.endDate,
      eggCount: 0, hatchedCount: rem, hatchRate: item.hatchRate,
      carriedOver: true, carriedFrom: seasonName
    }));

  appData.bankOpeningBalance = getCurrentBankBalance();
  appData.archive = carriedStock;
  appData.generalSales = [];
  appData.expenses = [];
  appData.settlements = [];
  appData.partnerAdjustments = carriedBalances;

  await saveDB(`📁 أغلق المدير وأرشف (${seasonName}) بصافي ربح ${totalSales - totalExp} ريال`);
  alert(`تمت أرشفة (${seasonName}) بنجاح وبدء موسم جديد!`);
  renderAll();
}

function getPastSeasonsHtml() {
  if (!appData.pastSeasons || appData.pastSeasons.length === 0) return '';
  const rows = appData.pastSeasons.map(s => `
    <div style="border-bottom:1px solid var(--border); padding:6px 0; font-size:0.84rem; display:flex; justify-content:space-between;">
      <span>📁 <strong>${esc(s.name)}</strong> (${esc(s.closedDate)})</span>
      <span>صافي الربح: <strong style="color:var(--primary);">${esc(s.netProfit)} ريال</strong></span>
    </div>
  `).join('');
  return `<div class="card"><div class="card-title"><span>🏛️ أرشيف المواسم السابقة</span></div>${rows}</div>`;
}
