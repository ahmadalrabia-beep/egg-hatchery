function renderAll() {
  renderTasks();
  renderIncubators();
  renderAddFormOptions();
  renderArchive();
  renderSettings();
}

function renderTasks() {
  const container = document.getElementById('tasksList');
  const today = getTodayStr();
  let html = '';
  let tasksCount = 0;

  const faultsHtml = typeof getActiveFaultsHtml === 'function' ? getActiveFaultsHtml() : '';
  const forecastHtml = typeof getHatcherForecastHtml === 'function' ? getHatcherForecastHtml() : '';
  const checksHtml = typeof getDailyChecksHtml === 'function' ? getDailyChecksHtml() : '';
  const vacHtml = typeof getVaccinationTasksHtml === 'function' ? getVaccinationTasksHtml() : '';

  appData.batches.forEach(batch => {
    const bird = appData.birds.find(b => b.id === batch.birdId);
    const inc = appData.incubators.find(i => i.id === batch.incubatorId);
    if (!bird || !inc) return;

    const daysElapsed = getDaysElapsed(batch.startDate);
    const taskKeySpray = `spray_${batch.id}_${today}`;
    const taskKeyMove = `move_${batch.id}`;
    const taskKeyHatch = `hatch_${batch.id}`;
    const place = `${esc(inc.name)} - <strong>رف ${esc(batch.shelf)}</strong>`;

    if (inc.type === 'turner' && bird.sprayStartDay > 0 && daysElapsed >= bird.sprayStartDay && daysElapsed < bird.moveDay && !appData.completedTasks[taskKeySpray]) {
      tasksCount++;
      html += `<div class="task-item"><div class="task-info"><h4>💧 مطلوب رش بالماء (${esc(bird.name)})</h4><p><strong>المكان:</strong> ${place}<br>اليوم ${daysElapsed} من ${esc(bird.totalDays)} | الكمية: ${esc(batch.eggCount)} بيضة</p></div><button class="btn btn-blue btn-sm" onclick="completeSpray(${jsArg(batch.id)})">تم الرش ✅</button></div>`;
    }

    if (inc.type === 'turner' && daysElapsed >= bird.moveDay && !appData.completedTasks[taskKeyMove]) {
      tasksCount++;
      html += `<div class="task-item move"><div class="task-info"><h4>📦 نقل لفقاسة الفقس (${esc(bird.name)})</h4><p><strong>من:</strong> ${place}<br>اليوم ${daysElapsed} | الكمية: ${esc(batch.eggCount)} بيضة</p></div><button class="btn btn-orange btn-sm" onclick="openMoveModal(${jsArg(batch.id)})">نقل الآن ➔</button></div>`;
    }

    if (daysElapsed >= bird.totalDays && !appData.completedTasks[taskKeyHatch]) {
      tasksCount++;
      html += `<div class="task-item hatch"><div class="task-info"><h4>🐣 موعد الفقس المتوقع (${esc(bird.name)})</h4><p><strong>المكان:</strong> ${place}<br>أتمت ${daysElapsed} يوماً | الكمية: ${esc(batch.eggCount)} بيضة</p></div><button class="btn btn-primary btn-sm" style="width:auto;" onclick="finishBatch(${jsArg(batch.id)})">تسجيل الفقس 📝</button></div>`;
    }
  });

  const tasksBody = (tasksCount === 0 && !vacHtml) ? '<div class="card" style="text-align:center; color:var(--muted); padding:20px;">🎉 لا توجد مهام رش أو نقل أو تحصين متبقية اليوم!</div>' : (vacHtml + html);
  container.innerHTML = faultsHtml + forecastHtml + checksHtml + tasksBody;

  const logsContainer = document.getElementById('recentLogsList');
  logsContainer.innerHTML = appData.activityLogs.length === 0 ? '<p style="color:var(--muted); font-size:0.85rem;">لا توجد نشاطات بعد.</p>' : appData.activityLogs.slice(0, 10).map(log => `<div class="log-item"><span><strong>${esc(log.user)}:</strong> ${esc(log.action)}</span><span style="color:var(--muted); font-size:0.75rem;">${esc(log.time)}</span></div>`).join('');
}

async function completeSpray(batchId) {
  const batch = appData.batches.find(b => b.id === batchId);
  if (!batch) return;
  const bird = appData.birds.find(b => b.id === batch.birdId);
  const inc = appData.incubators.find(i => i.id === batch.incubatorId);
  appData.completedTasks[`spray_${batchId}_${getTodayStr()}`] = true;
  await saveDB(`رش الماء (${bird ? bird.name : ''}) في ${inc ? inc.name : ''} - رف ${batch.shelf}`);
  renderAll();
}

function openMoveModal(batchId) {
  const batch = appData.batches.find(b => b.id === batchId);
  const hatchers = appData.incubators.filter(i => i.type === 'hatcher' && !i.fault);
  if (!batch) return;
  if (hatchers.length === 0) return alert('لا توجد حاضنة فقس سليمة متاحة!');

  // اختيار الحاضنة: إذا وُجد أكثر من واحدة يختار المستخدم
  let target = hatchers[0];
  if (hatchers.length > 1) {
    const list = hatchers.map((h, i) => `${i + 1}- ${h.name} (المتاح: ${h.shelvesCount * h.shelfCapacity - getIncubatorUsedEggs(h.id)})`).join('\n');
    const choice = prompt(`اختر حاضنة الفقس (اكتب الرقم):\n${list}`, '1');
    if (choice === null) return;
    target = hatchers[Number(choice) - 1];
    if (!target) return alert('اختيار غير صحيح!');
  }

  const shelfStr = prompt(`نقل (${batch.eggCount} بيضة) إلى ${target.name}.\nأدخل رقم السلة/الرف (1 إلى ${target.shelvesCount}):`, '1');
  if (shelfStr === null) return;
  const shelf = Number(shelfStr);
  if (!Number.isInteger(shelf) || shelf < 1 || shelf > target.shelvesCount) {
    return alert(`رقم الرف غير صحيح! يجب أن يكون من 1 إلى ${target.shelvesCount}.`);
  }
  const free = target.shelfCapacity - getShelfUsedEggs(target.id, shelf);
  if (Number(batch.eggCount) > free && !confirm(`⚠️ السلة ${shelf} يتسع فيها ${free} بيضة فقط والدفعة ${batch.eggCount}. هل تريد النقل رغم ذلك؟`)) return;

  batch.incubatorId = target.id;
  batch.shelf = shelf;
  appData.completedTasks[`move_${batchId}`] = true;
  saveDB(`نقل (${batch.eggCount} بيضة) إلى ${target.name} - سلة ${batch.shelf}`).then(() => renderAll());
}

async function finishBatch(batchId) {
  const batch = appData.batches.find(b => b.id === batchId);
  if (!batch) return;
  const bird = appData.birds.find(b => b.id === batch.birdId);
  const setEggs = Number(batch.initialEggs || batch.eggCount) || 0;   // البيض الموضوع أصلاً
  const fertileEggs = Number(batch.eggCount) || 0;                    // المتبقي بعد الفحص الضوئي
  const hatchedStr = prompt(`البيض الموضوع: ${setEggs} | المتبقي بعد الفحص: ${fertileEggs} (${bird ? bird.name : ''}).\nكم صوصاً فقس بنجاح؟`, fertileEggs);
  if (hatchedStr === null) return;
  const hatchedCount = Number(hatchedStr);
  if (!Number.isFinite(hatchedCount) || hatchedCount < 0 || hatchedCount > fertileEggs) {
    return alert(`العدد غير صحيح! يجب أن يكون بين 0 و ${fertileEggs}.`);
  }
  const rate = setEggs > 0 ? Math.round((hatchedCount / setEggs) * 100) : 0;
  const fertileRate = fertileEggs > 0 ? Math.round((hatchedCount / fertileEggs) * 100) : 0;

  appData.archive.unshift({
    id: batch.id,
    birdName: bird ? bird.name : 'غير محدد',
    startDate: batch.startDate,
    endDate: getTodayStr(),
    eggCount: setEggs,
    fertileCount: fertileEggs,
    infertileCount: Number(batch.infertileCount) || 0,
    hatchedCount: hatchedCount,
    hatchRate: rate,
    fertileHatchRate: fertileRate
  });
  appData.batches = appData.batches.filter(b => b.id !== batchId);
  await saveDB(`سجل فقس ${bird ? bird.name : ''}: ${hatchedCount}/${setEggs} (${rate}% من الموضوع، ${fertileRate}% من المخصب)`);
  renderAll();
}
