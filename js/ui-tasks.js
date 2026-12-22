/* ============================================================
   ui-tasks.js — تبويب المهام: الأعطال، توقعات الحاضنة، التفقد اليومي،
   الرش والنقل والفقس، التحصينات، وسجل الحركات
   ============================================================ */

function renderTasks() {
  const today = getTodayStr();
  let html = '', count = 0;

  vals(S.batches).sort((a, b) => a.startDate < b.startDate ? -1 : 1).forEach(batch => {
    const bird = S.birds[batch.birdId];
    const inc = S.incubators[batch.incubatorId];
    if (!bird || !inc) {
      count++;
      html += `<div class="task-item move"><div class="task-info"><h4>⚠️ دفعة بلا ${!bird ? 'نوع طائر' : 'فقاسة'}</h4><p>${esc(batchEggs(batch))} بيضة أُدخلت ${esc(batch.startDate)}. عدّلها لتحديد ${!bird ? 'النوع' : 'الفقاسة'}.</p></div><button class="btn btn-orange btn-sm" onclick="editBatch(${jsArg(batch.id)})">تعديل</button></div>`;
      return;
    }
    const d = getDaysElapsed(batch.startDate);
    const place = `${esc(inc.name)} - <strong>رف ${esc(batch.shelf)}</strong>`;
    const qty = batchEggs(batch);
    const id = jsArg(batch.id);

    if (inc.type === 'turner' && num(bird.sprayStartDay) > 0 && d >= bird.sprayStartDay && d < bird.moveDay && !(batch.sprays || {})[today]) {
      count++;
      html += `<div class="task-item"><div class="task-info"><h4>💧 رش بالماء (${esc(bird.name)})</h4><p><strong>المكان:</strong> ${place}<br>اليوم ${d} من ${esc(bird.totalDays)} | ${qty} بيضة</p></div><button class="btn btn-blue btn-sm" onclick="completeSpray(${id})">تم الرش ✅</button></div>`;
    }
    if (inc.type === 'turner' && d >= bird.moveDay && !batch.movedAt) {
      count++;
      const late = d - bird.moveDay;
      html += `<div class="task-item move"><div class="task-info"><h4>📦 نقل لحاضنة الفقس (${esc(bird.name)})${late > 0 ? ` <span class="badge badge-red">متأخر ${late} يوم</span>` : ''}</h4><p><strong>من:</strong> ${place}<br>اليوم ${d} | ${qty} بيضة</p></div><button class="btn btn-orange btn-sm" onclick="openMoveModal(${id})">نقل الآن ➔</button></div>`;
    }
    if (d >= bird.totalDays) {
      count++;
      html += `<div class="task-item hatch"><div class="task-info"><h4>🐣 موعد الفقس (${esc(bird.name)})</h4><p><strong>المكان:</strong> ${place}<br>أتمت ${d} يوماً | ${qty} بيضة</p></div><button class="btn btn-primary btn-sm" style="width:auto;" onclick="finishBatch(${id})">تسجيل الفقس 📝</button></div>`;
    }
  });

  const vac = getVaccinationTasksHtml();
  const body = (count === 0 && !vac) ? '<div class="card empty">🎉 لا توجد مهام رش أو نقل أو تحصين متبقية اليوم!</div>' : vac + html;
  document.getElementById('tasksList').innerHTML = (typeof getNotifyCardHtml === 'function' ? getNotifyCardHtml() : '') + getActiveFaultsHtml() + getHatcherForecastHtml() + getDailyChecksHtml() + body;

  document.getElementById('recentLogsList').innerHTML = S.logs.length === 0
    ? '<p class="muted small">لا توجد نشاطات بعد.</p>'
    : S.logs.slice(0, 10).map(logRow).join('');
}

function logRow(log) {
  const day = log.at ? dateStr(new Date(log.at)) : '';
  const when = day === getTodayStr() ? timeStr(log.at) : dateTimeStr(log.at);
  return `<div class="log-item"><span><strong>${esc(log.name)}:</strong> ${esc(log.action)}</span><span class="muted tiny nowrap">${esc(when)}</span></div>`;
}

// السجل الكامل (يُحمَّل عند الطلب: آخر 300 حركة)
async function showFullLog() {
  infoDialog('📜 سجل الحركات الكامل', '<p class="muted">جارٍ التحميل…</p>');
  try {
    const snap = await db.ref('logs').limitToLast(300).once('value');
    const arr = []; snap.forEach(c => { arr.push(c.val()); });
    arr.reverse();
    const box = document.querySelector('#modal .modal-text');
    if (box) box.innerHTML = `<p class="muted small">هذا السجل محمي: لا يستطيع أي شريك تعديله أو حذفه.</p>` + (arr.map(logRow).join('') || '<p class="muted">فارغ</p>');
  } catch (e) { reportWriteError(e); }
}

// ---------- الرش والنقل والفقس ----------
function completeSpray(batchId) {
  const b = S.batches[batchId]; if (!b) return;
  const today = getTodayStr();
  dbSet(`batches/${batchId}/sprays/${today}`, { by: S.me.uid, at: Date.now() });
  const txt = `رش الماء (${S.birds[b.birdId]?.name || ''}) في ${S.incubators[b.incubatorId]?.name || ''} - رف ${b.shelf}`;
  logAction(txt);
  toast('✅ ' + txt, { undo: () => { dbRemove(`batches/${batchId}/sprays/${today}`); logAction('تراجع عن: ' + txt); } });
}

function openMoveModal(batchId) {
  const b = S.batches[batchId]; if (!b) return;
  const hatchers = vals(S.incubators).filter(i => i.type === 'hatcher' && !i.fault);
  if (!hatchers.length) return toast('لا توجد حاضنة فقس سليمة. أضف واحدة من الإعدادات.', { error: true });
  const qty = batchEggs(b);
  const shelfOpts = inc => Array.from({ length: num(inc.shelvesCount) }, (_, i) => {
    const free = num(inc.shelfCapacity) - shelfUsed(inc.id, i + 1);
    return [i + 1, `سلة ${i + 1} (المتاح ${free})`];
  });
  const firstFree = inc => (shelfOpts(inc).find(([s]) => num(inc.shelfCapacity) - shelfUsed(inc.id, s) >= qty) || [1])[0];
  openForm({
    title: `📦 نقل ${qty} بيضة إلى حاضنة الفقس`,
    fields: [
      { id: 'inc', label: 'الحاضنة', type: 'select', value: hatchers[0].id, options: hatchers.map(h => [h.id, `${h.name} (المتاح ${num(h.shelvesCount) * num(h.shelfCapacity) - incubatorUsed(h.id)})`]),
        onInput: (v) => { const inc = S.incubators[v.inc]; const sel = document.getElementById('mf_shelf'); sel.innerHTML = shelfOpts(inc).map(([s, t]) => `<option value="${s}">${esc(t)}</option>`).join(''); sel.value = firstFree(inc); } },
      { id: 'shelf', label: 'السلة / الرف', type: 'select', value: firstFree(hatchers[0]), options: shelfOpts(hatchers[0]) }
    ],
    submitLabel: 'نقل',
    onSubmit: async v => {
      const inc = S.incubators[v.inc]; const shelf = num(v.shelf);
      const free = num(inc.shelfCapacity) - shelfUsed(inc.id, shelf);
      if (qty > free && !(await confirmDialog(`السلة ${shelf} يتسع فيها ${free} بيضة فقط والدفعة ${qty}. النقل رغم ذلك؟`))) return 'اختر سلة أخرى.';
      const prev = { incubatorId: b.incubatorId, shelf: b.shelf };
      dbUpdate(`batches/${batchId}`, { incubatorId: inc.id, shelf, movedAt: Date.now(), movedBy: S.me.uid, movedFrom: prev });
      const txt = `نقل ${qty} بيضة من ${S.incubators[prev.incubatorId]?.name || ''} رف ${prev.shelf} إلى ${inc.name} - سلة ${shelf}`;
      logAction(txt);
      toast('✅ ' + txt, { undo: () => { dbUpdate(`batches/${batchId}`, { ...prev, movedAt: null, movedBy: null, movedFrom: null }); logAction('تراجع عن: ' + txt); } });
    }
  });
}

function finishBatch(batchId) {
  const b = S.batches[batchId]; if (!b) return;
  const bird = S.birds[b.birdId];
  const setEggs = num(b.eggCount), fertile = batchEggs(b);
  openForm({
    title: `🐣 تسجيل فقس ${bird?.name || ''}`,
    hint: `البيض الموضوع: ${setEggs} | المستبعد بالفحص: ${num(b.removed)} | المتبقي: ${fertile}`,
    fields: [
      { id: 'hatched', label: 'عدد الصيصان الفاقسة', type: 'number', min: 0, max: fertile, value: fertile, required: true,
        hint: '', onInput: v => setFormHint('hatched', v.hatched === '' ? '' : `نسبة الفقس: ${Math.round(num(v.hatched) / (setEggs || 1) * 100)}% من الموضوع، ${Math.round(num(v.hatched) / (fertile || 1) * 100)}% من المخصب`) },
      { id: 'date', label: 'تاريخ الفقس', type: 'date', value: getTodayStr(), required: true }
    ],
    submitLabel: 'تسجيل ونقل للسجل',
    onSubmit: v => {
      const hatched = num(v.hatched);
      if (!Number.isInteger(hatched) || hatched < 0 || hatched > fertile) return `العدد يجب أن يكون بين 0 و ${fertile}.`;
      const lotId = newId('lots');
      const lot = {
        batchId, birdId: b.birdId, birdName: bird?.name || 'غير محدد', startDate: b.startDate, endDate: v.date,
        setEggs, fertileEggs: fertile, hatched, seasonId: S.meta.seasonId, createdBy: S.me.uid, createdAt: Date.now()
      };
      const rate = Math.round(hatched / (setEggs || 1) * 100);
      db.ref().update({ [`lots/${lotId}`]: lot, [`batches/${batchId}`]: null }).catch(reportWriteError);
      const txt = `سجل فقس ${lot.birdName}: ${hatched} من ${setEggs} (${rate}%)`;
      logAction(txt);
      toast('✅ ' + txt, { undo: () => { db.ref().update({ [`lots/${lotId}`]: null, [`batches/${batchId}`]: b }).catch(reportWriteError); logAction('تراجع عن: ' + txt); } });
    }
  });
}

// ---------- الأعطال ----------
function getActiveFaultsHtml() {
  return vals(S.incubators).filter(i => i.fault).map(inc => `
    <div class="card alert-card">
      <div class="card-title danger"><span>🚨 عطل نشط: ${esc(inc.name)}</span></div>
      <p class="small"><strong>العطل:</strong> ${esc(inc.fault.issue)} | المُبلّغ: ${esc(nameOf(inc.fault.by))} (${esc(inc.fault.date)})</p>
      <button class="btn btn-primary btn-sm" style="width:auto; margin-top:8px;" onclick="resolveIncubatorFault(${jsArg(inc.id)})">🔧 تسجيل الإصلاح</button>
    </div>`).join('');
}

// ---------- توقعات الضغط على حاضنة الفقس ----------
function getHatcherForecastHtml() {
  const hatchers = vals(S.incubators).filter(i => i.type === 'hatcher');
  if (!hatchers.length) return '';
  const cap = hatchers.reduce((s, h) => s + num(h.shelvesCount) * num(h.shelfCapacity), 0);
  const free = cap - hatchers.reduce((s, h) => s + incubatorUsed(h.id), 0);
  let upcoming = 0;
  vals(S.batches).forEach(b => {
    const inc = S.incubators[b.incubatorId], bird = S.birds[b.birdId];
    if (inc && inc.type === 'turner' && bird && !b.movedAt) {
      const left = bird.moveDay - getDaysElapsed(b.startDate);
      if (left >= 0 && left <= 7) upcoming += batchEggs(b);
    }
  });
  if (!upcoming) return '';
  const over = upcoming > free;
  return `<div class="card ${over ? 'alert-card' : 'warn-card'}">
    <div class="card-title ${over ? 'danger' : 'warn'}"><span>${over ? '🚨 ضغط قادم على حاضنة الفقس!' : '📅 النقل لحاضنة الفقس خلال 7 أيام'}</span></div>
    <p class="small">المطلوب نقله: <strong>${upcoming} بيضة</strong> | المتاح حالياً: <strong>${free} بيضة</strong>${over ? '<br><strong class="danger">السعة لا تكفي. جهّز مساحة أو فرّغ دفعات.</strong>' : ''}</p>
  </div>`;
}

// ---------- التفقد اليومي (أكثر من مرة في اليوم) ----------
const DAILY_CHECK_ITEMS = [
  { key: 'temp', label: '🌡️ فحص الحرارة والرطوبة' },
  { key: 'water', label: '💧 تعبئة خزانات الماء' },
  { key: 'power', label: '⚡ فحص المولد والكهرباء' }
];
function getCheckEntries(key) {
  return vals((S.dailyChecks || {})[key]).sort((a, b) => num(a.at) - num(b.at));
}
function getDailyChecksHtml() {
  const rows = DAILY_CHECK_ITEMS.map(it => {
    const entries = getCheckEntries(it.key);
    const status = entries.length
      ? `<span class="ok-text">✅ ${entries.length} ${entries.length === 1 ? 'مرة' : 'مرات'}</span>`
      : `<span class="muted">لم يُتفقد بعد اليوم</span>`;
    const hist = entries.length ? `<div class="tiny muted">${entries.map(e => `${esc(timeStr(e.at))} (${esc(e.name)})`).join(' • ')}</div>` : '';
    return `<div class="check-row">
      <div class="check-info"><strong>${it.label}</strong><br>${status}${hist}</div>
      <button class="btn btn-sm ${entries.length ? 'btn-soft-green' : 'btn-light'}" onclick="completeDailyCheck(${jsArg(it.key)})">${entries.length ? '➕ تفقد جديد' : '⬜ تسجيل التفقد'}</button>
    </div>`;
  }).join('');
  return `<div class="card"><div class="card-title"><span>🛡️ التفقد اليومي للمزرعة</span></div>${rows}</div>`;
}
async function completeDailyCheck(key) {
  const item = DAILY_CHECK_ITEMS.find(i => i.key === key); if (!item) return;
  const entries = getCheckEntries(key);
  const last = entries[entries.length - 1];
  if (last && Date.now() - num(last.at) < 10 * 60 * 1000) {
    const mins = Math.max(1, Math.round((Date.now() - last.at) / 60000));
    if (!(await confirmDialog(`سُجّل (${item.label}) قبل ${mins} دقيقة بواسطة ${last.name}. تسجيل تفقد جديد فعلاً؟`))) return;
  }
  const today = getTodayStr();
  const ref = db.ref(`dailyChecks/${today}/${key}`).push();
  ref.set({ uid: S.me.uid, name: myName(), at: Date.now() }).catch(reportWriteError);
  const txt = `أتمّ ${item.label} (المرة ${entries.length + 1} اليوم)`;
  logAction(txt);
  toast('✅ ' + txt, { undo: () => { ref.remove().catch(reportWriteError); logAction('تراجع عن: ' + txt); } });
}

// ---------- التحصينات ----------
const VACC_SCHEDULE = [
  { day: 1, title: '💊 فيتامينات واستقبال الصيصان (اليوم 1)' },
  { day: 7, title: '💉 التحصين الدوري للحضانة (اليوم 7)' }
];
function getVaccinationTasksHtml() {
  let html = '';
  vals(S.lots).forEach(lot => {
    const { remaining } = lotStats(lot);
    if (remaining <= 0) return;
    const age = getDaysElapsed(lot.endDate);
    VACC_SCHEDULE.forEach(v => {
      if (age >= v.day && age <= v.day + 2 && !(lot.vacc || {})[v.day]) {
        html += `<div class="task-item vacc"><div class="task-info"><h4>${v.title} - (${esc(lot.birdName)})${age > v.day ? ` <span class="badge badge-red">متأخر ${age - v.day}</span>` : ''}</h4><p>المتبقي بالحضانة: <strong>${remaining} صوص</strong> (فقس ${esc(lot.endDate)})</p></div><button class="btn btn-sm btn-purple" onclick="completeVaccination(${jsArg(lot.id)}, ${v.day})">تم ✅</button></div>`;
      }
    });
  });
  return html;
}
function completeVaccination(lotId, day) {
  const lot = S.lots[lotId]; if (!lot) return;
  const v = VACC_SCHEDULE.find(x => x.day === day);
  dbSet(`lots/${lotId}/vacc/${day}`, { by: S.me.uid, at: Date.now() });
  const txt = `أتمّ ${v ? v.title : 'تحصين'} - ${lot.birdName}`;
  logAction(txt);
  toast('✅ ' + txt, { undo: () => { dbRemove(`lots/${lotId}/vacc/${day}`); logAction('تراجع عن: ' + txt); } });
}

// ---------- تقرير واتساب يومي ----------
function shareDailyReportWhatsApp() {
  let msg = `🐣 *تقرير المفقس اليومي (${getTodayStr()})*\n👤 المُعد: ${myName()}\n\n🏭 *الفقاسات:*\n`;
  vals(S.incubators).forEach(inc => { msg += `- ${inc.name}: ${incubatorUsed(inc.id)} / ${num(inc.shelvesCount) * num(inc.shelfCapacity)} بيضة${inc.fault ? ' 🚨 متعطلة' : ''}\n`; });
  const batches = vals(S.batches);
  msg += `\n📋 *الدفعات النشطة (${batches.length}):*\n`;
  if (!batches.length) msg += 'لا توجد دفعات نشطة.\n';
  batches.forEach(b => {
    const bird = S.birds[b.birdId], inc = S.incubators[b.incubatorId];
    msg += `• ${bird?.name || ''} (${batchEggs(b)}) | ${inc?.name || ''} - رف ${b.shelf} | يوم ${getDaysElapsed(b.startDate)}/${bird?.totalDays || '?'}\n`;
  });
  const checks = DAILY_CHECK_ITEMS.map(i => `${i.label}: ${getCheckEntries(i.key).length} مرة`).join('\n');
  msg += `\n🛡️ *التفقد اليوم:*\n${checks}`;
  openWhatsApp(msg);
}
