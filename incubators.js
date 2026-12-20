function renderIncubators() {
  const container = document.getElementById('incubatorsList');
  container.innerHTML = appData.incubators.map(inc => {
    const totalCap = inc.shelvesCount * inc.shelfCapacity;
    const used = getIncubatorUsedEggs(inc.id);
    const pct = totalCap > 0 ? Math.min(100, Math.round((used / totalCap) * 100)) : 0;
    const fillClass = pct >= 95 ? 'full' : (pct >= 75 ? 'high' : '');

    let shelvesHtml = '';
    for (let s = 1; s <= inc.shelvesCount; s++) {
      const sUsed = getShelfUsedEggs(inc.id, s);
      const sClass = sUsed >= inc.shelfCapacity ? 'occupied' : (sUsed > 0 ? 'partial' : '');
      shelvesHtml += `<div class="shelf-box ${sClass}"><strong>رف ${s}</strong><br>${sUsed}/${esc(inc.shelfCapacity)}</div>`;
    }

    const incBatches = appData.batches.filter(b => b.incubatorId === inc.id);
    const batchesHtml = incBatches.map(b => {
      const bird = appData.birds.find(x => x.id === b.birdId);
      const days = getDaysElapsed(b.startDate);
      const id = jsArg(b.id);
      return `<div style="font-size:0.82rem; padding:6px; background:#f8fafc; border-radius:6px; margin-top:6px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:4px;">
        <span><strong>رف ${esc(b.shelf)}:</strong> ${bird ? esc(bird.name) : ''} (${esc(b.eggCount)}) - يوم ${days}/${bird ? esc(bird.totalDays) : '?'}</span>
        <div>
          <button class="btn btn-sm" style="background:#e2e8f0; color:var(--text); padding:3px 7px;" onclick="showBatchLabel(${id})">🏷️</button>
          <button class="btn btn-blue btn-sm" style="padding:3px 7px;" onclick="candleBatch(${id})">🔦</button>
          <button class="btn btn-primary btn-sm" style="width:auto; padding:3px 7px;" onclick="finishBatch(${id})">فقس</button>
          <button class="btn btn-danger" style="padding:3px 7px;" onclick="deleteBatch(${id})">حذف</button>
        </div>
      </div>`;
    }).join('');

    const faultBtn = inc.fault
      ? `<button class="btn btn-primary btn-sm" style="width:auto; padding:3px 8px;" onclick="resolveIncubatorFault(${jsArg(inc.id)})">🔧 إصلاح</button>`
      : `<button class="btn btn-danger" style="padding:3px 8px;" onclick="reportIncubatorFault(${jsArg(inc.id)})">🚨 عطل</button>`;

    return `<div class="card" style="${inc.fault ? 'border:2px solid var(--danger); background:#fef2f2;' : ''}">
      <div class="card-title">
        <span>${inc.fault ? '🚨' : (inc.type === 'turner' ? '🔄' : '🐣')} ${esc(inc.name)}</span>
        <div><span class="badge">${used}/${totalCap} (${pct}%)</span> ${faultBtn}</div>
      </div>
      ${inc.fault ? `<div style="color:var(--danger); font-size:0.82rem; font-weight:bold; margin-bottom:6px;">⚠️ متوقفة للصيانة: ${esc(inc.fault.issue)}</div>` : ''}
      <div class="progress-bar"><div class="progress-fill ${fillClass}" style="width:${pct}%"></div></div>
      <div class="shelf-grid">${shelvesHtml}</div>
      <div style="margin-top:8px;">${batchesHtml}</div>
    </div>`;
  }).join('');
}

async function deleteBatch(batchId) {
  const batch = appData.batches.find(b => b.id === batchId);
  if (!batch) return;
  const bird = appData.birds.find(b => b.id === batch.birdId);
  const inc = appData.incubators.find(i => i.id === batch.incubatorId);
  if (!confirm(`حذف دفعة ${bird ? bird.name : ''} (${batch.eggCount} بيضة) من ${inc ? inc.name : ''} - رف ${batch.shelf}؟`)) return;
  appData.batches = appData.batches.filter(b => b.id !== batchId);
  await saveDB(`حذف دفعة بيض: ${bird ? bird.name : ''} (${batch.eggCount}) من ${inc ? inc.name : ''} - رف ${batch.shelf}`);
  renderAll();
}

function renderAddFormOptions() {
  const birdSel = document.getElementById('batchBird');
  const incSel = document.getElementById('batchIncubator');
  if (!birdSel || !incSel) return;
  const prevBird = birdSel.value;
  const prevInc = incSel.value;

  birdSel.innerHTML = appData.birds.map(b => `<option value="${esc(b.id)}">${esc(b.name)} (${esc(b.totalDays)} يوم)</option>`).join('');
  if (prevBird) birdSel.value = prevBird;

  incSel.innerHTML = appData.incubators.map(i => {
    const free = (i.shelvesCount * i.shelfCapacity) - getIncubatorUsedEggs(i.id);
    const status = i.fault ? ' [🚨 متعطلة]' : ` (متاح: ${free})`;
    return `<option value="${esc(i.id)}">${esc(i.name)}${status}</option>`;
  }).join('');
  if (prevInc) incSel.value = prevInc;

  updateShelfOptions();
  if (!document.getElementById('batchDate').value) document.getElementById('batchDate').value = getTodayStr();
}

function updateShelfOptions() {
  const incId = document.getElementById('batchIncubator').value;
  const shelfSel = document.getElementById('batchShelf');
  const inc = appData.incubators.find(i => i.id === incId);
  if (!inc || !shelfSel) return;
  const prevShelf = shelfSel.value;
  let opts = '';
  for (let s = 1; s <= inc.shelvesCount; s++) {
    const free = inc.shelfCapacity - getShelfUsedEggs(inc.id, s);
    opts += `<option value="${s}">رف ${s} (المتاح: ${free} من ${esc(inc.shelfCapacity)})</option>`;
  }
  shelfSel.innerHTML = opts;
  if (prevShelf && Number(prevShelf) <= inc.shelvesCount) shelfSel.value = prevShelf;
}
