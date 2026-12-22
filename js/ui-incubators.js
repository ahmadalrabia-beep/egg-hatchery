/* ============================================================
   ui-incubators.js — تبويب الفقاسات ونموذج إدخال الدفعات
   ============================================================ */

function renderIncubators() {
  const list = vals(S.incubators).sort((a, b) => (a.type === b.type ? 0 : a.type === 'turner' ? -1 : 1));
  document.getElementById('incubatorsList').innerHTML = list.length ? list.map(inc => {
    const cap = num(inc.shelvesCount) * num(inc.shelfCapacity);
    const used = incubatorUsed(inc.id);
    const pct = cap > 0 ? Math.min(100, Math.round(used / cap * 100)) : 0;
    let shelves = '';
    for (let s = 1; s <= num(inc.shelvesCount); s++) {
      const u = shelfUsed(inc.id, s);
      shelves += `<div class="shelf-box ${u >= inc.shelfCapacity ? 'occupied' : u > 0 ? 'partial' : ''}"><strong>رف ${s}</strong><br>${u}/${esc(inc.shelfCapacity)}</div>`;
    }
    const batches = vals(S.batches).filter(b => b.incubatorId === inc.id).sort((a, b) => num(a.shelf) - num(b.shelf)).map(b => {
      const bird = S.birds[b.birdId];
      const id = jsArg(b.id);
      return `<div class="batch-row">
        <span><strong>رف ${esc(b.shelf)}:</strong> ${esc(bird?.name || '؟')} (${batchEggs(b)}) - يوم ${getDaysElapsed(b.startDate)}/${esc(bird?.totalDays ?? '?')}</span>
        <div class="btn-row">
          <button class="btn btn-light btn-xs" onclick="showBatchLabel(${id})" title="بطاقة الرف">🏷️</button>
          <button class="btn btn-blue btn-xs" onclick="candleBatch(${id})" title="فحص ضوئي">🔦</button>
          <button class="btn btn-light btn-xs" onclick="editBatch(${id})" title="تعديل">✏️</button>
          <button class="btn btn-primary btn-xs" style="width:auto" onclick="finishBatch(${id})">فقس</button>
          <button class="btn btn-danger btn-xs" onclick="deleteBatch(${id})">حذف</button>
        </div>
      </div>`;
    }).join('');
    const faultBtn = inc.fault
      ? `<button class="btn btn-primary btn-xs" style="width:auto" onclick="resolveIncubatorFault(${jsArg(inc.id)})">🔧 إصلاح</button>`
      : `<button class="btn btn-danger btn-xs" onclick="reportIncubatorFault(${jsArg(inc.id)})">🚨 عطل</button>`;
    return `<div class="card ${inc.fault ? 'alert-card' : ''}">
      <div class="card-title"><span>${inc.fault ? '🚨' : inc.type === 'turner' ? '🔄' : '🐣'} ${esc(inc.name)}</span><div><span class="badge">${used}/${cap} (${pct}%)</span> ${faultBtn}</div></div>
      ${inc.fault ? `<div class="danger small bold">⚠️ متوقفة للصيانة: ${esc(inc.fault.issue)}</div>` : ''}
      <div class="progress-bar"><div class="progress-fill ${pct >= 95 ? 'full' : pct >= 75 ? 'high' : ''}" style="width:${pct}%"></div></div>
      <div class="shelf-grid">${shelves}</div>
      <div style="margin-top:8px;">${batches}</div>
    </div>`;
  }).join('') : '<div class="card empty">لا توجد فقاسات. أضفها من الإعدادات.</div>';
}

// ---------- نموذج إدخال دفعة ----------
function renderAddFormOptions() {
  const birdSel = document.getElementById('batchBird');
  const incSel = document.getElementById('batchIncubator');
  if (!birdSel || !incSel) return;
  // لا نعيد رسم النموذج أثناء الكتابة فيه حتى لا يضيع اختيار المستخدم
  if (document.activeElement && document.getElementById('tab-add').contains(document.activeElement) && birdSel.options.length) return;
  const prevBird = birdSel.value, prevInc = incSel.value;
  birdSel.innerHTML = vals(S.birds).map(b => `<option value="${esc(b.id)}">${esc(b.name)} (${esc(b.totalDays)} يوم)</option>`).join('');
  if (prevBird && S.birds[prevBird]) birdSel.value = prevBird;
  incSel.innerHTML = vals(S.incubators).filter(i => i.type === 'turner').concat(vals(S.incubators).filter(i => i.type !== 'turner')).map(i => {
    const free = num(i.shelvesCount) * num(i.shelfCapacity) - incubatorUsed(i.id);
    return `<option value="${esc(i.id)}">${esc(i.name)}${i.fault ? ' [🚨 متعطلة]' : ` (متاح: ${free})`}</option>`;
  }).join('');
  if (prevInc && S.incubators[prevInc]) incSel.value = prevInc;
  updateShelfOptions();
  if (!document.getElementById('batchDate').value) document.getElementById('batchDate').value = getTodayStr();
}

function updateShelfOptions() {
  const inc = S.incubators[document.getElementById('batchIncubator').value];
  const sel = document.getElementById('batchShelf');
  if (!inc || !sel) { if (sel) sel.innerHTML = ''; return; }
  const prev = sel.value;
  let opts = '';
  for (let s = 1; s <= num(inc.shelvesCount); s++) opts += `<option value="${s}">رف ${s} (المتاح: ${num(inc.shelfCapacity) - shelfUsed(inc.id, s)} من ${esc(inc.shelfCapacity)})</option>`;
  sel.innerHTML = opts;
  if (prev && num(prev) <= num(inc.shelvesCount)) sel.value = prev;
}

function calculateEggsFromTrays() {
  const t = num(document.getElementById('traysInput').value);
  if (t > 0) { document.getElementById('batchEggs').value = Math.round(t * 30); generateSmartSuggestion(); }
}
function fillShelfFraction(f) {
  const inc = S.incubators[document.getElementById('batchIncubator').value]; if (!inc) return;
  document.getElementById('batchEggs').value = Math.round(num(inc.shelfCapacity) * f);
  document.getElementById('traysInput').value = '';
  generateSmartSuggestion();
}

function generateSmartSuggestion() {
  const eggs = num(document.getElementById('batchEggs').value);
  const box = document.getElementById('smartSuggestionBox');
  if (eggs <= 0) { box.style.display = 'none'; return; }
  const turners = vals(S.incubators).filter(i => i.type === 'turner' && !i.fault);
  let best = null;
  for (const pass of ['partial', 'empty']) {
    for (const inc of turners) {
      for (let s = 1; s <= num(inc.shelvesCount); s++) {
        const used = shelfUsed(inc.id, s);
        if ((pass === 'partial' ? used > 0 : true) && num(inc.shelfCapacity) - used >= eggs) {
          best = { inc, shelf: s, reason: pass === 'partial' ? 'لإكمال رف شبه ممتلئ' : 'رف يتسع للكمية كاملة' }; break;
        }
      }
      if (best) break;
    }
    if (best) break;
  }
  box.style.display = 'block';
  if (best) {
    const bird = S.birds[document.getElementById('batchBird').value];
    const start = document.getElementById('batchDate').value || getTodayStr();
    box.innerHTML = `<strong>💡 اقتراح:</strong> ضع ${eggs} بيضة في <strong>${esc(best.inc.name)} - رف ${best.shelf}</strong> (${best.reason}). <button type="button" class="btn btn-blue btn-xs" onclick="applySuggestion(${jsArg(best.inc.id)}, ${best.shelf})">تطبيق</button>` +
      (bird ? `<br>📅 النقل للحاضنة: <strong>${esc(addDaysToDate(start, bird.moveDay))}</strong> | الفقس: <strong>${esc(addDaysToDate(start, bird.totalDays))}</strong>` : '');
  } else {
    box.innerHTML = `<strong>⚠️ تنبيه:</strong> لا يوجد رف واحد سليم يتسع لـ ${eggs} بيضة. قسّمها على أكثر من دفعة.`;
  }
}
function applySuggestion(incId, shelf) {
  document.getElementById('batchIncubator').value = incId;
  updateShelfOptions();
  document.getElementById('batchShelf').value = shelf;
}

async function handleAddBatch(e) {
  e.preventDefault();
  const errBox = document.getElementById('addError');
  const fail = m => { errBox.textContent = m; };
  errBox.textContent = '';
  const birdId = document.getElementById('batchBird').value;
  const inc = S.incubators[document.getElementById('batchIncubator').value];
  const shelf = num(document.getElementById('batchShelf').value);
  const eggs = Number(document.getElementById('batchEggs').value);
  const start = document.getElementById('batchDate').value;
  if (!S.birds[birdId]) return fail('اختر نوع الطائر.');
  if (!inc) return fail('اختر الفقاسة.');
  if (!Number.isInteger(eggs) || eggs <= 0) return fail('أدخل عدد بيض صحيح.');
  if (!start) return fail('اختر تاريخ الإدخال.');
  if (shelf < 1 || shelf > num(inc.shelvesCount)) return fail('اختر رقم رف صحيح.');
  if (getDaysElapsed(start) < 0 && !(await confirmDialog('تاريخ الإدخال في المستقبل. متابعة؟'))) return;
  if (inc.fault && !(await confirmDialog(`(${inc.name}) مسجلة كمتعطلة: ${inc.fault.issue}. الإدخال فيها رغم ذلك؟`, { danger: true }))) return;
  const free = num(inc.shelfCapacity) - shelfUsed(inc.id, shelf);
  if (eggs > free && !(await confirmDialog(`الرف ${shelf} يتسع لـ ${free} بيضة فقط وأنت تدخل ${eggs}. متابعة رغم تجاوز السعة؟`))) return;

  const id = newId('batches');
  dbSet(`batches/${id}`, { birdId, incubatorId: inc.id, shelf, eggCount: eggs, removed: 0, startDate: start, createdBy: S.me.uid, createdAt: Date.now() });
  const txt = `أدخل ${eggs} بيضة (${S.birds[birdId].name}) في ${inc.name} - رف ${shelf}`;
  logAction(txt);
  ['batchEggs', 'traysInput'].forEach(i => { document.getElementById(i).value = ''; });
  document.getElementById('smartSuggestionBox').style.display = 'none';
  document.activeElement?.blur();
  switchTab('tasks');
  toast('✅ ' + txt, { undo: () => { dbRemove(`batches/${id}`); logAction('تراجع عن: ' + txt); } });
}

// ---------- عمليات الدفعة ----------
function showBatchLabel(batchId) {
  const b = S.batches[batchId]; if (!b) return;
  const bird = S.birds[b.birdId], inc = S.incubators[b.incubatorId];
  const row = (k, v) => `<div class="label-row"><span>${k}</span><strong>${esc(v)}</strong></div>`;
  infoDialog('🏷️ بطاقة الرف',
    row('🏭 المكان', `${inc?.name || ''} - رف ${b.shelf}`) +
    row('🦆 الصنف', `${bird?.name || ''} (${batchEggs(b)} بيضة)`) +
    row('📅 الإدخال', b.startDate) +
    row('💧 الرش', bird && num(bird.sprayStartDay) > 0 ? 'يبدأ ' + addDaysToDate(b.startDate, bird.sprayStartDay) : 'بدون رش') +
    row('📦 النقل للحاضنة', bird ? addDaysToDate(b.startDate, bird.moveDay) : '-') +
    row('🐣 الفقس المتوقع', bird ? addDaysToDate(b.startDate, bird.totalDays) : '-') +
    (b.candlings ? row('🔦 المستبعد بالفحص', num(b.removed)) : ''));
}

function candleBatch(batchId) {
  const b = S.batches[batchId]; if (!b) return;
  const bird = S.birds[b.birdId];
  const current = batchEggs(b);
  openForm({
    title: `🔦 فحص ضوئي - ${bird?.name || ''}`,
    hint: `الموجود حالياً: ${current} بيضة (من ${num(b.eggCount)} موضوعة)`,
    fields: [
      { id: 'qty', label: 'عدد البيض المستبعد (لايح / فاسد / نافق)', type: 'number', min: 1, max: current - 1, required: true },
      { id: 'note', label: 'ملاحظة (اختياري)', placeholder: 'مثال: فحص اليوم 7' }
    ],
    submitLabel: 'تسجيل الفحص',
    onSubmit: v => {
      const qty = num(v.qty);
      if (!Number.isInteger(qty) || qty <= 0 || qty >= current) return `العدد يجب أن يكون من 1 إلى ${current - 1}.`;
      const cid = newId('x');
      dbUpdate(`batches/${batchId}`, { removed: num(b.removed) + qty, [`candlings/${cid}`]: { qty, note: v.note || '', day: getDaysElapsed(b.startDate), by: S.me.uid, at: Date.now() } });
      const txt = `🔦 فحص ضوئي (${bird?.name || ''}): استبعاد ${qty} بيضة (المتبقي ${current - qty})`;
      logAction(txt);
      toast('✅ ' + txt, { undo: () => { dbUpdate(`batches/${batchId}`, { removed: num(b.removed), [`candlings/${cid}`]: null }); logAction('تراجع عن: ' + txt); } });
    }
  });
}

function editBatch(batchId) {
  const b = S.batches[batchId]; if (!b) return;
  const incs = vals(S.incubators);
  openForm({
    title: '✏️ تعديل الدفعة',
    fields: [
      { id: 'bird', label: 'نوع الطائر', type: 'select', value: b.birdId, options: vals(S.birds).map(x => [x.id, x.name]) },
      { id: 'inc', label: 'الفقاسة', type: 'select', value: b.incubatorId, options: incs.map(i => [i.id, i.name]), half: true },
      { id: 'shelf', label: 'الرف', type: 'number', min: 1, value: b.shelf, half: true, required: true },
      { id: 'eggs', label: 'البيض الموضوع أصلاً', type: 'number', min: 1, value: b.eggCount, half: true, required: true },
      { id: 'start', label: 'تاريخ الإدخال', type: 'date', value: b.startDate, half: true, required: true }
    ],
    onSubmit: v => {
      const inc = S.incubators[v.inc];
      if (!inc) return 'اختر الفقاسة.';
      if (!Number.isInteger(num(v.shelf)) || num(v.shelf) < 1 || num(v.shelf) > num(inc.shelvesCount)) return `الرف من 1 إلى ${inc.shelvesCount}.`;
      if (!Number.isInteger(num(v.eggs)) || num(v.eggs) <= num(b.removed)) return `عدد البيض يجب أن يكون أكبر من المستبعد (${num(b.removed)}).`;
      const prev = { birdId: b.birdId, incubatorId: b.incubatorId, shelf: b.shelf, eggCount: b.eggCount, startDate: b.startDate };
      const next = { birdId: v.bird, incubatorId: v.inc, shelf: num(v.shelf), eggCount: num(v.eggs), startDate: v.start };
      dbUpdate(`batches/${batchId}`, next);
      const changes = [];
      if (prev.birdId !== next.birdId) changes.push(`النوع ${S.birds[prev.birdId]?.name || ''}←${S.birds[next.birdId]?.name || ''}`);
      if (prev.incubatorId !== next.incubatorId || num(prev.shelf) !== next.shelf) changes.push(`المكان ${S.incubators[prev.incubatorId]?.name || ''} رف ${prev.shelf} ← ${inc.name} رف ${next.shelf}`);
      if (num(prev.eggCount) !== next.eggCount) changes.push(`البيض ${prev.eggCount}←${next.eggCount}`);
      if (prev.startDate !== next.startDate) changes.push(`التاريخ ${prev.startDate}←${next.startDate}`);
      const txt = 'عدّل دفعة: ' + (changes.join('، ') || 'بلا تغيير');
      logAction(txt);
      toast('✅ تم التعديل', { undo: () => { dbUpdate(`batches/${batchId}`, prev); logAction('تراجع عن: ' + txt); } });
    }
  });
}

async function deleteBatch(batchId) {
  const b = S.batches[batchId]; if (!b) return;
  const desc = `${S.birds[b.birdId]?.name || ''} (${batchEggs(b)} بيضة) من ${S.incubators[b.incubatorId]?.name || ''} - رف ${b.shelf}`;
  if (!(await confirmDialog(`حذف دفعة ${desc}؟`, { danger: true, okLabel: 'حذف' }))) return;
  dbRemove(`batches/${batchId}`);
  logAction('حذف دفعة بيض: ' + desc);
  toast('🗑️ حُذفت الدفعة', { undo: () => { dbSet(`batches/${batchId}`, b); logAction('تراجع عن حذف دفعة: ' + desc); } });
}

// ---------- الأعطال والصيانة ----------
function reportIncubatorFault(incId) {
  const inc = S.incubators[incId]; if (!inc) return;
  openForm({
    title: `🚨 عطل في ${inc.name}`,
    fields: [{ id: 'issue', label: 'ما هو العطل؟', placeholder: 'مثال: تعطل الهيتر / الفواحة / موتور التقليب', required: true }],
    submitLabel: 'تسجيل العطل',
    onSubmit: async v => {
      dbSet(`incubators/${incId}/fault`, { issue: v.issue, by: S.me.uid, date: getTodayStr(), at: Date.now() });
      logAction(`🚨 بلاغ عطل في ${inc.name}: ${v.issue}`);
      setTimeout(() => offerWhatsApp('تم تسجيل العطل. إرسال بلاغ عاجل عبر واتساب؟',
        `🚨 *بلاغ عطل عاجل في المفقس*\n🏭 الفقاسة: *${inc.name}*\n⚠️ العطل: *${v.issue}*\n👤 المُبلّغ: ${myName()}\n📅 ${getTodayStr()}`), 100);
    }
  });
}

function resolveIncubatorFault(incId) {
  const inc = S.incubators[incId]; if (!inc || !inc.fault) return;
  openForm({
    title: `🔧 إصلاح ${inc.name}`,
    hint: `العطل: ${inc.fault.issue}`,
    fields: [
      { id: 'notes', label: 'تفاصيل الإصلاح', value: inc.fault.issue, required: true },
      { id: 'cost', label: 'تكلفة القطع والمواد (ريال)', type: 'number', min: 0, value: 0, hint: 'تُسجَّل كمصروف صيانة عليك إذا كانت أكبر من صفر' },
      { id: 'part', label: 'القطعة المستبدلة', type: 'select', value: catalogList('partTypes')[0]?.name, options: [...catalogList('partTypes').map(x => [x.name, x.name]), ['__other', 'أخرى…'], ['بدون قطع', 'بدون قطع (أجرة / إصلاح فقط)']],
        onInput: v => toggleField('partOther', v.part === '__other') },
      { id: 'partOther', label: 'اسم القطعة' },
      { id: 'payFrom', label: 'مصدر الدفع', type: 'select', value: defaultPayFrom(), options: PAY_FROM }
    ],
    submitLabel: 'تسجيل الإصلاح',
    onSubmit: v => {
      if (v.part === '__other' && !v.partOther) return 'اكتب اسم القطعة.';
      const cost = num(v.cost);
      if (cost < 0) return 'التكلفة غير صحيحة.';
      dbSet(`maintenance/${newId('maintenance')}`, { incubatorId: incId, incName: inc.name, issue: inc.fault.issue, notes: v.notes, cost, by: S.me.uid, date: getTodayStr(), at: Date.now() });
      const part = (v.part === '__other' ? (v.partOther || 'غير محدد') : v.part).slice(0, 80);
      if (cost > 0) {
        const rec = { cat: 'maint', category: 'صيانة وقطع غيار', part, incubatorId: incId, incName: inc.name.slice(0, 80), details: v.notes.slice(0, 300), amount: cost, payFrom: v.payFrom };
        if (v.payFrom === 'bank_transfer' && transferFee() > 0) rec.fee = transferFee();
        rememberPayFrom(v.payFrom);
        createMoney('expenses', rec);
      }
      dbRemove(`incubators/${incId}/fault`);
      logAction(`✅ صيانة ${inc.name} (${v.notes}) بتكلفة ${cost} ريال`);
      setTimeout(() => offerWhatsApp('تمت الصيانة. إشعار الشركاء بجاهزية الفقاسة؟',
        `✅ *فقاسة جاهزة بعد الصيانة*\n🏭 ${inc.name}\n🔧 ${v.notes}\n💰 التكلفة: ${cost} ريال`), 100);
    }
  });
  toggleField('partOther', false);
}
