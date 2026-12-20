function getVaccinationTasksHtml() {
  if (!appData.archive || appData.archive.length === 0) return '';
  let html = '';

  appData.archive.forEach(item => {
    const sold = Number(item.soldCount) || 0;
    const dead = Number(item.deadCount) || 0;
    const rem = item.hatchedCount - sold - dead;
    if (rem <= 0) return;

    const ageDays = getDaysElapsed(item.endDate);
    const schedules = [
      { day: 1, title: '💊 فيتامينات واستقبال الصيصان (اليوم 1)' },
      { day: 7, title: '💉 موعد التحصين الدوري للحضانة (اليوم 7)' }
    ];

    schedules.forEach(sch => {
      const taskKey = `vac_${item.id}_d${sch.day}`;
      if (ageDays === sch.day && !appData.completedTasks[taskKey]) {
        html += `
          <div class="task-item" style="border-right-color:#7b1fa2; background:#f3e5f5;">
            <div class="task-info">
              <h4>${sch.title} - (${esc(item.birdName)})</h4>
              <p>العدد المتبقي بالحضانة: <strong>${rem} صوص</strong> (تاريخ الفقس: ${esc(item.endDate)})</p>
            </div>
            <button class="btn btn-sm" style="background:#7b1fa2; color:white;" onclick="completeVaccination(${jsArg(taskKey)}, ${jsArg(sch.title + ' - ' + item.birdName)})">تم ✅</button>
          </div>
        `;
      }
    });
  });

  return html;
}

async function completeVaccination(taskKey, desc) {
  appData.completedTasks[taskKey] = true;
  await saveDB(`أتمّ ${desc}`);
  renderAll();
}
