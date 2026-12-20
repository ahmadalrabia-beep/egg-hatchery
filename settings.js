function calculateEggsFromTrays() {
  const trays = Number(document.getElementById('traysInput').value) || 0;
  if (trays > 0) {
    document.getElementById('batchEggs').value = Math.round(trays * 30);
    generateSmartSuggestion();
  }
}

function generateSmartSuggestion() {
  const eggs = Number(document.getElementById('batchEggs').value) || 0;
  const birdId = document.getElementById('batchBird').value;
  const box = document.getElementById('smartSuggestionBox');
  if (eggs <= 0) { box.style.display = 'none'; return; }

  const turners = appData.incubators.filter(i => i.type === 'turner' && !i.fault);
  let best = null;
  for (const inc of turners) {
    for (let s = 1; s <= inc.shelvesCount; s++) {
      const used = getShelfUsedEggs(inc.id, s);
      if (used > 0 && (inc.shelfCapacity - used) >= eggs) {
        best = { inc, shelf: s, reason: 'لإكمال رف شبه ممتلئ واستغلال المساحة' }; break;
      }
    }
    if (best) break;
  }
  if (!best) {
    for (const inc of turners) {
      for (let s = 1; s <= inc.shelvesCount; s++) {
        if ((inc.shelfCapacity - getShelfUsedEggs(inc.id, s)) >= eggs) {
          best = { inc, shelf: s, reason: 'رف فارغ يتسع للكمية بالكامل' }; break;
        }
      }
      if (best) break;
    }
  }
  box.style.display = 'block';
  if (best) {
    const bird = appData.birds.find(b => b.id === birdId);
    const moveDate = bird ? addDaysToDate(document.getElementById('batchDate').value || getTodayStr(), bird.moveDay) : '';
    box.innerHTML = `<strong>💡 اقتراح التوزيع:</strong> ضع (${eggs} بيضة) في <strong>${esc(best.inc.name)} - رف ${best.shelf}</strong> (${best.reason}).<br>📅 النقل لحاضنة الفقس: <strong>${esc(moveDate)}</strong>`;
  } else {
    box.innerHTML = `<strong>⚠️ تنبيه:</strong> الكمية (${eggs}) أكبر من سعة الرف الواحد المتاح في الفقاسات السليمة.`;
  }
}

async function handleAddBatch(e) {
  e.preventDefault();
  const birdId = document.getElementById('batchBird').value;
  const incubatorId = document.getElementById('batchIncubator').value;
  const shelf = Number(document.getElementById('batchShelf').value);
  const eggCount = Number(document.getElementById('batchEggs').value);
  const startDate = document.getElementById('batchDate').value;
  if (!Number.isInteger(eggCount) || eggCount <= 0) return alert('الرجاء إدخال عدد بيض صحيح');
  if (!startDate) return alert('الرجاء اختيار تاريخ الإدخال');
  if (getDaysElapsed(startDate) < 0 && !confirm('تاريخ الإدخال في المستقبل. هل تريد المتابعة؟')) return;

  const inc = appData.incubators.find(i => i.id === incubatorId);
  if (!inc) return alert('الرجاء اختيار الفقاسة');
  if (!Number.isInteger(shelf) || shelf < 1 || shelf > inc.shelvesCount) return alert('الرجاء اختيار رقم رف صحيح');
  if (inc.fault && !confirm(`⚠️ تنبيه: (${inc.name}) مسجلة كمتعطلة (${inc.fault.issue}). هل تريد الإدخال فيها رغم العطل؟`)) return;
  const free = inc.shelfCapacity - getShelfUsedEggs(inc.id, shelf);
  if (eggCount > free && !confirm(`⚠️ الرف ${shelf} يتسع لـ ${free} بيضة فقط وأنت تدخل ${eggCount}. هل تريد المتابعة رغم تجاوز السعة؟`)) return;

  const bird = appData.birds.find(b => b.id === birdId);
  appData.batches.push({ id: 'b_' + Date.now(), birdId, incubatorId, shelf, eggCount, startDate });
  document.getElementById('batchEggs').value = '';
  document.getElementById('traysInput').value = '';
  document.getElementById('smartSuggestionBox').style.display = 'none';
  await saveDB(`أدخل ${eggCount} بيضة (${bird ? bird.name : ''}) في ${inc ? inc.name : ''} - رف ${shelf}`);
  switchTab('tasks');
}
