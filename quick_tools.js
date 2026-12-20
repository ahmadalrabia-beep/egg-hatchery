function fillShelfFraction(fraction) {
  const incId = document.getElementById('batchIncubator').value;
  const inc = appData.incubators.find(i => i.id === incId);
  if (!inc) return;
  const count = Math.round(inc.shelfCapacity * fraction);
  document.getElementById('batchEggs').value = count;
  document.getElementById('traysInput').value = '';
  generateSmartSuggestion();
}

async function manualSyncNow() {
  const btn = document.getElementById('syncBtn');
  if (btn) btn.textContent = '⏳';
  await pullFromCloud();
  renderAll();
  if (btn) btn.textContent = pendingPush ? '⚠️' : '🔄';
  if (pendingPush) alert('ما زال الاتصال بالسحابة متعذراً. تعديلاتك محفوظة على هذا الجهاز وسترفع عند عودة الإنترنت.');
}

function getMaintenanceHistoryHtml() {
  if (!appData.maintenanceLogs || appData.maintenanceLogs.length === 0) return '';
  const rows = appData.maintenanceLogs.map(m => `
    <div style="border-bottom:1px solid var(--border); padding:6px 0; font-size:0.82rem; display:flex; justify-content:space-between;">
      <span>🔧 <strong>${esc(m.incName)}:</strong> ${esc(m.notes)} <span style="color:var(--muted);">(${esc(m.date)})</span></span>
      <strong style="color:var(--danger);">${esc(m.cost)} ريال</strong>
    </div>
  `).join('');
  return `<div class="card"><div class="card-title"><span>🛠️ سجل صيانة الفقاسات</span></div>${rows}</div>`;
}
