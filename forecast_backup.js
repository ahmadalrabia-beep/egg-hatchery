function getHatcherForecastHtml() {
  const hatchers = appData.incubators.filter(i => i.type === 'hatcher');
  if (hatchers.length === 0) return '';

  const totalHatcherCap = hatchers.reduce((sum, h) => sum + (h.shelvesCount * h.shelfCapacity), 0);
  const currentHatcherUsed = hatchers.reduce((sum, h) => sum + getIncubatorUsedEggs(h.id), 0);
  const freeNow = totalHatcherCap - currentHatcherUsed;

  let upcoming7Days = 0;
  appData.batches.forEach(b => {
    const inc = appData.incubators.find(i => i.id === b.incubatorId);
    const bird = appData.birds.find(x => x.id === b.birdId);
    if (inc && inc.type === 'turner' && bird) {
      const daysLeftToMove = bird.moveDay - getDaysElapsed(b.startDate);
      if (daysLeftToMove >= 0 && daysLeftToMove <= 7) {
        upcoming7Days += Number(b.eggCount) || 0;
      }
    }
  });

  if (upcoming7Days === 0) return '';
  const isOverload = upcoming7Days > freeNow;

  return `
    <div class="card" style="border-right:5px solid ${isOverload ? 'var(--danger)' : 'var(--warning)'}; background:${isOverload ? '#fef2f2' : '#fffbeb'};">
      <div class="card-title" style="color:${isOverload ? 'var(--danger)' : 'var(--warning)'};">
        <span>${isOverload ? '🚨 تحذير ضغط قادم على حاضنة الفقس!' : '📅 توقعات النقل لحاضنة الفقس (7 أيام)'}</span>
      </div>
      <p style="font-size:0.85rem; line-height:1.5;">
        المطلوب نقله خلال 7 أيام: <strong>${upcoming7Days} بيضة</strong> | المتاح حالياً بالحاضنة: <strong>${freeNow} بيضة</strong>
        ${isOverload ? '<br><strong style="color:var(--danger);">⚠️ تنبيه: السعة المتاحة لا تكفي! يرجى تجهيز مساحة أو تفريغ دفعات.</strong>' : ''}
      </p>
    </div>
  `;
}

function exportFullBackup() {
  if (typeof checkManagerPin === 'function' && !checkManagerPin()) return;
  const jsonStr = JSON.stringify(appData, null, 2);
  const blob = new Blob([jsonStr], { type: 'application/json' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `نسخة_احتياطية_المفقس_${getTodayStr()}.json`;
  link.click();
}

function triggerRestoreBackup() {
  if (typeof checkManagerPin === 'function' && !checkManagerPin()) return;
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.json';
  input.onchange = e => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async ev => {
      try {
        const parsed = JSON.parse(ev.target.result);
        if (!parsed || !Array.isArray(parsed.incubators) || !Array.isArray(parsed.birds)) return alert('ملف النسخة الاحتياطية غير صالح!');
        if (!confirm('⚠️ ستستبدل هذه النسخة كل البيانات الحالية عند جميع الشركاء. هل أنت متأكد؟\n(يُنصح بأخذ نسخة احتياطية من الوضع الحالي أولاً)')) return;
        // دمج مع القيم الافتراضية حتى لا يتعطل البرنامج إذا كانت النسخة قديمة وتنقصها حقول
        appData = { ...JSON.parse(JSON.stringify(defaultData)), ...parsed };
        ['users', 'batches', 'archive', 'expenses', 'activityLogs'].forEach(k => { if (!Array.isArray(appData[k])) appData[k] = []; });
        if (!appData.completedTasks || typeof appData.completedTasks !== 'object') appData.completedTasks = {};
        await saveDB('استعاد المدير نسخة احتياطية كاملة');
        alert('تمت استعادة جميع البيانات بنجاح!');
        renderAll();
      } catch (err) {
        alert('حدث خطأ أثناء قراءة الملف!');
      }
    };
    reader.readAsText(file);
  };
  input.click();
}
