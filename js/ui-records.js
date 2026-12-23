/* ============================================================
   ui-records.js — تبويب السجل والمالية
   السجلات المالية لا تُحذف: "إلغاء" يبقيها ظاهرة مشطوبة مع السبب
   ============================================================ */

let showVoided = false;

function renderArchive() {
  const lots = vals(S.lots).sort((a, b) => (a.endDate < b.endDate ? 1 : -1));
  const openLots = lots.filter(l => lotStats(l).remaining > 0);
  const closedLots = lots.filter(l => lotStats(l).remaining <= 0);

  document.getElementById('archiveList').innerHTML =
    getPartnersFinanceHtml() + getSummaryHtml() + getCostsHtml() +
    (openLots.length ? `<div class="section-title">🐥 دفعات بها صيصان (${openLots.length})</div>` + openLots.map(lotCard).join('') : '') +
    getBookingsHtml() +
    getMoneyListHtml('sales', '💵 المبيعات', s => `<strong>${esc(s.birdName)}</strong> ${esc(s.qty)} × ${esc(s.unitPrice)}${s.discount ? ` − خصم ${esc(s.discount)}` : ''} = <strong>${fmtMoney(s.total)}</strong><br><span class="tiny muted">${esc(s.date)} | البائع: ${esc(s.byName)} | المشتري: ${esc(s.buyer || '-')} | ${s.recvVia === 'transfer' ? '📲 تحويل' : '💵 نقداً'}</span>`) +
    getMoneyListHtml('expenses', '🛒 المشتريات والمصروفات', e => { const c = catOf(expenseCat(e)); const sub = c.key === 'feed' ? ' - ' + expenseFeedType(e) + (e.bags ? ` (${e.bags} كيس × ${e.bagPrice})` : '') : c.key === 'maint' && e.part ? ` - ${e.part} (${e.incName || ''})` : ''; const src = { bank_transfer: '🏦 تحويل', bank_card: '💳 بطاقة المشروع', custody: '💵 من نقد المبيعات' }[payFromOf(e)]; return `${c.icon} <strong>${esc(c.key === 'other' ? (e.category || c.label) : c.label)}</strong>${esc(sub)} ${fmtMoney(e.amount)}${e.fee ? ` <span class="tiny muted">+ رسوم ${esc(e.fee)}</span>` : ''}<br><span class="tiny muted">${esc(e.details || '-')} | ${esc(e.date)} | ${esc(e.byName)} | ${src}</span>`; }) +
    getMoneyListHtml('mortality', '⚠️ النفوق', m => `<strong>${esc(m.birdName)}</strong>: ${esc(m.qty)} صوص<br><span class="tiny muted">${esc(m.reason || '-')} | ${esc(m.date)} | ${esc(m.byName)}</span>`) +
    getBirdPerformanceHtml() + getMaintenanceHistoryHtml() + getPastSeasonsHtml() +
    (closedLots.length ? `<details class="card"><summary class="card-title">✅ دفعات مُصرَّفة بالكامل (${closedLots.length})</summary>${closedLots.map(lotCard).join('')}</details>` : '') +
    `<div class="center small"><label class="toggle"><input type="checkbox" ${showVoided ? 'checked' : ''} onchange="showVoided=this.checked; renderArchive()"> إظهار العمليات الملغاة</label></div>`;
}

// ---------- الحساب البنكي وعُهد الشركاء ----------
function getPartnersFinanceHtml() {
  const rows = partnerList().map(p => {
    const bal = partnerBalance(p.uid);
    const st = bal > 0 ? `<strong class="danger">بيده للمشروع: ${fmtMoney(bal)}</strong>` : bal < 0 ? `<strong class="ok-text">له على المشروع: ${fmtMoney(-bal)}</strong>` : `<span class="muted">لا شيء بيده</span>`;
    return `<div class="row-between small"><span>👤 <strong>${esc(p.name)}</strong></span><span>${st} <button class="btn btn-light btn-xs" onclick="showCustodyStatement(${jsArg(p.uid)})" title="كشف">📄</button></span></div>`;
  }).join('');
  return `<div class="card accent-card">
    <div class="card-title"><span>🏦 حساب المشروع وما بيد الشركاء</span><span class="badge badge-green">البنك: ${fmtMoney(bankBalance())}</span></div>
    ${S.meta.bankOpeningDate ? '' : '<p class="small warn-text">⚠️ أدخل رصيد البنك الافتتاحي وتاريخه لتبدأ المتابعة الصحيحة.</p>'}
    ${rows || '<p class="muted small">لا توجد حركات مالية بعد.</p>'}
    <div class="btn-row" style="margin-top:10px;">
      <button class="btn btn-primary btn-sm" style="width:auto;" onclick="recordSettlement()">💰 إيداع في البنك</button>
      <button class="btn btn-blue btn-sm" onclick="showBankStatement()">🏦 كشف البنك</button>
      <button class="btn btn-blue btn-sm" onclick="showCustodyStatement()">💵 كشف الشريك</button>
    </div>
    <div class="btn-row" style="margin-top:6px;">
      <button class="btn btn-light btn-sm" onclick="setBankOpening()">🏦 الرصيد الافتتاحي</button>
      <button class="btn btn-light btn-sm" onclick="addAdjustment()">📝 ذمة سابقة</button>
      <button class="btn btn-orange btn-sm" onclick="calculateProfitDistribution()">⚖️ توزيع الأرباح</button>
    </div>
    ${getMoneyListHtml('settlements', 'سجل الإيداعات', s => `${esc(s.partnerName)}: <strong>${fmtMoney(Math.abs(num(s.amount)))}</strong> ${num(s.amount) >= 0 ? 'إيداع' : 'سحب'}${s.fee ? ` <span class="tiny muted">(+ رسوم ${esc(s.fee)})</span>` : ''}<br><span class="tiny muted">${esc(s.date)} | سجّلها: ${esc(s.byName)}${s.note ? ' | ' + esc(s.note) : ''}</span>`, true)}
    ${getMoneyListHtml('adjustments', 'سجل الذمم السابقة', a => `${esc(a.partnerName)}: <strong>${fmtMoney(a.amount)}</strong><br><span class="tiny muted">${esc(a.note || '')} | ${esc(a.date)} | ${esc(a.byName)}</span>`, true)}
  </div>`;
}

function getSummaryHtml() {
  const lots = vals(S.lots).filter(l => !l.carriedFrom);
  const eggs = lots.reduce((s, l) => s + num(l.setEggs), 0);
  const hatched = lots.reduce((s, l) => s + num(l.hatched), 0);
  const sales = totalSales(), exp = totalExpenses(), net = sales - exp;
  return `<div class="card summary-card">
    <div class="card-title"><span>📊 ملخص ${esc(S.meta?.seasonName || 'الموسم')}</span></div>
    <div class="grid-2 small">
      <div>🥚 البيض: <strong>${eggs}</strong></div>
      <div>🐣 الفاقس: <strong>${hatched}</strong> (${eggs ? Math.round(hatched / eggs * 100) : 0}%)</div>
      <div>💵 المبيعات: <strong class="ok-text">${fmtMoney(sales)}</strong></div>
      <div>🛒 المشتريات: <strong class="danger">${fmtMoney(exp)}</strong></div>
    </div>
    ${totalDiscounts() ? `<div class="small" style="margin-top:6px;">🤝 خصومات التسامح: <strong>${fmtMoney(totalDiscounts())}</strong> <span class="muted tiny">(غير محسوبة في المبيعات)</span></div>` : ''}
    <div class="summary-net">📈 صافي الربح: <strong class="${net >= 0 ? 'ok-text' : 'danger'}">${fmtMoney(net)}</strong></div>
  </div>`;
}

// قائمة سجلات مالية (المُلغى يظهر مشطوباً عند تفعيل الخيار)
function getMoneyListHtml(coll, title, rowFn, nested) {
  let items = vals(S[coll]).filter(x => showVoided || !x.voided).sort((a, b) => num(b.at) - num(a.at));
  if (!items.length) return '';
  const rows = items.map(x => `<div class="money-row ${x.voided ? 'voided' : ''}">
      <div>${rowFn(x)}${x.voided ? `<br><span class="tiny danger">مُلغاة بواسطة ${esc(x.voidedByName)}: ${esc(x.voidReason)}</span>` : ''}</div>
      ${x.voided ? '' : `<div class="btn-row">${['sales', 'expenses'].includes(coll) ? `<button class="btn btn-light btn-xs" onclick="editMoney(${jsArg(coll)}, ${jsArg(x.id)})">✏️</button>` : ''}<button class="btn btn-danger btn-xs" onclick="askVoid(${jsArg(coll)}, ${jsArg(x.id)})">إلغاء</button></div>`}
    </div>`).join('');
  const inner = `<summary class="${nested ? 'small bold' : 'card-title'}">${title} (${items.filter(x => !x.voided).length})</summary>${rows}`;
  return nested ? `<details class="nested">${inner}</details>` : `<details class="card" open>${inner}</details>`;
}

const MONEY_LABEL = { sales: 'عملية البيع', expenses: 'المصروف', settlements: 'التسوية', adjustments: 'الذمة', mortality: 'تسجيل النفوق' };
function moneyDesc(coll, x) {
  if (coll === 'sales') return `بيع ${x.qty} ${x.birdName} بـ ${x.total} ريال`;
  if (coll === 'expenses') return `مصروف ${x.category} ${x.amount} ريال`;
  if (coll === 'settlements') return `تسوية ${x.partnerName} ${x.amount} ريال`;
  if (coll === 'adjustments') return `ذمة ${x.partnerName} ${x.amount} ريال`;
  return `نفوق ${x.qty} ${x.birdName}`;
}
function askVoid(coll, id) {
  const x = S[coll][id]; if (!x) return;
  openForm({
    title: `إلغاء ${MONEY_LABEL[coll]}`,
    hint: `${moneyDesc(coll, x)}. ستبقى ظاهرة مشطوبة في السجل ولا تدخل في الحسابات. لا يمكن التراجع عن الإلغاء.`,
    fields: [{ id: 'reason', label: 'سبب الإلغاء', required: true, placeholder: 'مثال: إدخال خاطئ' }],
    submitLabel: 'تأكيد الإلغاء', danger: true,
    onSubmit: v => { voidMoney(coll, id, v.reason, `ألغى ${moneyDesc(coll, x)} (السبب: ${v.reason})`); toast('تم الإلغاء'); }
  });
}
// التعديل = إلغاء القديم وتسجيل جديد (المبالغ محمية من التغيير المباشر)
function editMoney(coll, id) {
  const x = S[coll][id]; if (!x) return;
  if (coll === 'sales') return saleForm({ lotId: x.lotId || '', birdName: x.birdName, qty: x.qty, unitPrice: x.unitPrice, total: x.total, buyer: x.buyer, date: x.date, recvVia: x.recvVia, replaces: id });
  if (coll === 'expenses') return expenseForm({ cat: expenseCat(x), category: x.category, details: x.details, amount: x.amount, date: x.date, feedType: x.feedType || (expenseCat(x) === 'feed' ? expenseFeedType(x) : ''), bags: x.bags, bagPrice: x.bagPrice, incubatorId: x.incubatorId, part: x.part, payFrom: payFromOf(x), fee: x.fee, replaces: id });
}

// ---------- البيع ----------
function recordGeneralSale() { saleForm({}); }
function recordSaleForLot(lotId) { const l = S.lots[lotId]; if (l) saleForm({ lotId, birdName: l.birdName, qty: lotStats(l).remaining }); }

function saleForm(p) {
  const lots = vals(S.lots).filter(l => lotStats(l).remaining > 0 || l.id === p.lotId);
  const old = p.replaces ? S.sales[p.replaces] : null;
  const maxFor = lotId => { const l = S.lots[lotId]; if (!l) return Infinity; return lotStats(l).remaining + (old && old.lotId === lotId ? num(old.qty) : 0); };
  let receivedTouched = p.total != null;   // عند التعديل نحتفظ بالمبلغ المستلم كما هو
  const r2 = v => Math.round(v * 100) / 100;
  const refresh = (v, fromReceived) => {
    if (fromReceived) receivedTouched = v.received !== '';
    const gross = v.qty !== '' && v.price !== '' ? r2(num(v.qty) * num(v.price)) : null;
    const rec = document.getElementById('mf_received');
    if (!receivedTouched && rec && gross != null) { rec.value = gross; v.received = gross; }
    const got = v.received === '' ? null : num(v.received);
    let h = '';
    if (gross != null) h = `الإجمالي حسب السعر: ${gross} ريال`;
    if (gross != null && got != null && got < gross) h += ` — خصم (تسامح): ${r2(gross - got)} ريال`;
    if (gross == null && got != null && num(v.qty) > 0) h = `متوسط سعر الحبة: ${r2(got / num(v.qty))} ريال`;
    setFormHint('received', h);
  };
  openForm({
    title: p.replaces ? '✏️ تعديل عملية بيع' : '💵 تسجيل بيع',
    hint: p.replaces ? 'سيُلغى التسجيل القديم ويُحفظ هذا مكانه، ويبقى القديم مشطوباً في السجل.' : 'يُسجَّل المبلغ المستلم بيدك حتى تودعه في حساب المشروع.',
    noAutofocus: true,
    fields: [
      { id: 'lot', label: 'من دفعة', type: 'select', value: p.lotId || '', options: [['', 'مخزون سابق / غير مرتبط بدفعة'], ...lots.map(l => [l.id, `${l.birdName} - فقس ${l.endDate} (المتبقي ${maxFor(l.id)})`])],
        onInput: v => { if (v.lot) { const l = S.lots[v.lot]; document.getElementById('mf_bird').value = l.birdName; setFormHint('qty', `المتاح: ${maxFor(v.lot)}`); } else setFormHint('qty', ''); } },
      { id: 'bird', label: 'الصنف', value: p.birdName || '', required: true, placeholder: 'مثال: بط مسكوفي' },
      { id: 'qty', label: 'الكمية', type: 'number', min: 1, value: p.qty || '', required: true, half: true, hint: p.lotId ? `المتاح: ${maxFor(p.lotId)}` : '', onInput: v => refresh(v) },
      { id: 'price', label: 'سعر الحبة (اختياري)', type: 'number', min: 0, step: '0.01', value: p.unitPrice ?? '', half: true, onInput: v => refresh(v) },
      { id: 'received', label: 'المبلغ المستلم فعلاً (ريال)', type: 'number', min: 0, step: '0.01', value: p.total ?? '', required: true, hint: '',
        onInput: v => refresh(v, true) },
      { id: 'buyer', label: 'المشتري (اختياري)', value: p.buyer || '', half: true },
      { id: 'date', label: 'التاريخ', type: 'date', value: p.date || getTodayStr(), required: true, half: true },
      { id: 'recv', label: 'طريقة الاستلام', type: 'select', value: p.recvVia || (() => { try { return localStorage.getItem('eh_recv_' + S.me.uid) || 'cash'; } catch (e) { return 'cash'; } })(), options: [['cash', '💵 نقداً'], ['transfer', '📲 تحويل إلى حسابي']] },
      { type: 'info', html: '<p class="tiny muted">إذا تسامحت مع المشتري فاكتب المبلغ الذي استلمته فعلاً، ويُسجَّل الفرق خصماً تلقائياً.</p>' }
    ],
    onSubmit: v => {
      const qty = num(v.qty);
      if (!Number.isInteger(qty) || qty <= 0) return 'الكمية غير صحيحة.';
      if (v.lot && qty > maxFor(v.lot)) return `المتبقي في هذه الدفعة ${maxFor(v.lot)} فقط (بعد خصم المباع والنافق).`;
      if (v.received === '' || num(v.received) < 0) return 'اكتب المبلغ المستلم.';
      const total = r2(num(v.received));
      const hasPrice = v.price !== '' && num(v.price) > 0;
      const unitPrice = hasPrice ? num(v.price) : r2(total / qty);
      const gross = r2(qty * unitPrice);
      const discount = hasPrice && gross > total ? r2(gross - total) : 0;
      const rec = { birdName: v.bird.slice(0, 80), qty, unitPrice, total, buyer: (v.buyer || 'عميل نقدي').slice(0, 80), date: v.date, recvVia: v.recv === 'transfer' ? 'transfer' : 'cash' };
      if (discount > 0) rec.discount = discount;
      try { localStorage.setItem('eh_recv_' + S.me.uid, rec.recvVia); } catch (e) { /* */ }
      if (v.lot) rec.lotId = v.lot;
      if (p.replaces) voidMoney('sales', p.replaces, 'استُبدلت بتعديل');
      const dTxt = discount ? ` (بعد خصم ${discount})` : '';
      const id = createMoney('sales', rec, `💰 ${p.replaces ? 'عدّل بيعاً إلى' : 'بيع'}: ${qty} ${rec.birdName} بمبلغ ${total} ريال${dTxt}`);
      toast(`✅ بيع ${qty} بـ ${total} ريال${dTxt}`, p.replaces ? {} : { undo: () => voidMoney('sales', id, 'تراجع فوري', `تراجع عن بيع ${qty} ${rec.birdName}`) });
      if (!p.replaces) setTimeout(() => offerWhatsApp('إرسال إشعار البيع للمجموعة؟',
        `💰 *إشعار مبيعات - المفقس*\n📅 ${v.date}\n👤 البائع: *${myName()}*\n🐣 الصنف: ${rec.birdName}\n📦 الكمية: *${qty}* × ${unitPrice} ريال${discount ? `\n🤝 خصم: ${discount} ريال` : ''}\n💵 المستلم: *${total} ريال*\n👥 المشتري: ${rec.buyer}`), 100);
    }
  });
  if (p.total != null) refresh(readFormValues([{ id: 'qty', type: 'number' }, { id: 'price', type: 'number' }, { id: 'received', type: 'number' }]));
}

function recordMortality(lotId) {
  const l = S.lots[lotId]; if (!l) return;
  const rem = lotStats(l).remaining;
  openForm({
    title: `⚠️ نفوق - ${l.birdName}`,
    hint: `المتبقي الفعلي: ${rem}`,
    fields: [
      { id: 'qty', label: 'عدد النافق', type: 'number', min: 1, max: rem, value: 1, required: true },
      { id: 'reason', label: 'السبب (اختياري)', placeholder: 'نفوق طبيعي' }
    ],
    onSubmit: v => {
      const qty = num(v.qty);
      if (!Number.isInteger(qty) || qty <= 0 || qty > rem) return `العدد من 1 إلى ${rem}.`;
      const id = createMoney('mortality', { lotId, birdName: l.birdName, qty, reason: (v.reason || 'نفوق طبيعي').slice(0, 200) }, `⚠️ نفوق ${qty} (${l.birdName}) - ${v.reason || 'نفوق طبيعي'}`);
      toast(`تم تسجيل نفوق ${qty}`, { undo: () => voidMoney('mortality', id, 'تراجع فوري', `تراجع عن نفوق ${qty} ${l.birdName}`) });
    }
  });
}

function lotCard(l) {
  const st = lotStats(l);
  const id = jsArg(l.id);
  const rateTxt = l.carriedFrom ? `<span class="badge badge-blue">مرحّل من ${esc(l.carriedFrom)}</span>`
    : `<span class="badge badge-green">فقس ${Math.round(num(l.hatched) / (num(l.setEggs) || 1) * 100)}% | من المخصب ${Math.round(num(l.hatched) / (num(l.fertileEggs) || 1) * 100)}%</span>`;
  return `<div class="card">
    <div class="card-title"><span>🐣 ${esc(l.birdName)}</span>${rateTxt}</div>
    <p class="small muted lh">
      ${l.carriedFrom ? '' : `الإدخال: ${esc(l.startDate)} | `}الفقس: ${esc(l.endDate)} | الفاقس: <strong>${esc(l.hatched)}</strong>${l.carriedFrom ? '' : ` من ${esc(l.setEggs)}`}<br>
      المباع: <strong>${st.sold}</strong> | النفوق: <strong>${st.dead}</strong> | المتبقي: <strong>${st.remaining}</strong> | المحصّل: <strong>${fmtMoney(st.revenue)}</strong>
    </p>
    <div class="btn-row" style="margin-top:8px;">
      ${st.remaining > 0 ? `<button class="btn btn-primary btn-sm" style="width:auto;" onclick="recordSaleForLot(${id})">💰 بيع</button><button class="btn btn-danger btn-sm" onclick="recordMortality(${id})">⚠️ نفوق</button>` : '<span class="ok-text small bold">✅ تم تصريف كامل الدفعة</span>'}
      <button class="btn btn-light btn-sm" onclick="editLot(${id})">✏️</button>
    </div>
  </div>`;
}
function editLot(lotId) {
  const l = S.lots[lotId]; if (!l) return;
  const st = lotStats(l);
  openForm({
    title: '✏️ تعديل الدفعة الفاقسة',
    fields: [
      { id: 'hatched', label: 'عدد الفاقس', type: 'number', min: st.sold + st.dead, value: l.hatched, required: true, hint: `لا يقل عن المباع + النافق (${st.sold + st.dead})` },
      { id: 'date', label: 'تاريخ الفقس', type: 'date', value: l.endDate, required: true }
    ],
    onSubmit: v => {
      const h = num(v.hatched);
      if (!Number.isInteger(h) || h < st.sold + st.dead) return `العدد لا يقل عن ${st.sold + st.dead}.`;
      if (!l.carriedFrom && h > num(l.fertileEggs)) return `العدد لا يزيد عن البيض المخصب (${l.fertileEggs}).`;
      const prev = { hatched: l.hatched, endDate: l.endDate };
      dbUpdate(`lots/${lotId}`, { hatched: h, endDate: v.date });
      const txt = `عدّل دفعة ${l.birdName} الفاقسة: ${prev.hatched}←${h}${prev.endDate !== v.date ? `، التاريخ ${prev.endDate}←${v.date}` : ''}`;
      logAction(txt);
      toast('✅ تم التعديل', { undo: () => { dbUpdate(`lots/${lotId}`, prev); logAction('تراجع عن: ' + txt); } });
    }
  });
}

// ---------- المصروفات ----------
function recordNewExpense() { expenseForm({}); }
// ---------- البنك والتسويات ----------
function partnerOptions() { return partnerList().map(p => [p.uid, p.name]); }

function addAdjustment() {
  const opts = partnerOptions();
  if (!opts.length) return toast('لا يوجد شركاء دخلوا البرنامج بعد.', { error: true });
  openForm({
    title: '📝 ذمة سابقة على شريك أو له',
    fields: [
      { id: 'p', label: 'الشريك', type: 'select', options: opts, value: opts[0][0] },
      { id: 'amount', label: 'المبلغ (ريال)', type: 'number', step: '0.01', required: true, hint: 'موجب = عليه للبنك (مثال 500)، سالب = له (مثال -300)' },
      { id: 'note', label: 'ملاحظة', value: 'رصيد سابق', required: true }
    ],
    onSubmit: v => {
      const amount = num(v.amount);
      if (!amount) return 'أدخل مبلغاً غير صفري.';
      const name = nameOf(v.p);
      createMoney('adjustments', { partnerUid: v.p, partnerName: name.slice(0, 80), amount, note: v.note.slice(0, 200) }, `سجّل ذمة سابقة (${amount} ريال) على ${name}: ${v.note}`);
    }
  });
}

function calculateProfitDistribution() {
  const partners = partnerList();
  if (!partners.length) return toast('لا يوجد شركاء.', { error: true });
  const net = totalSales() - totalExpenses();
  const even = Math.round(100 / partners.length * 100) / 100;
  openForm({
    title: '⚖️ توزيع الأرباح',
    hint: `صافي ربح الموسم: ${net} ريال. أدخل نسبة كل شريك.`,
    fields: partners.map(p => ({ id: 'p_' + p.uid, label: `${p.name} (%)`, type: 'number', min: 0, max: 100, step: '0.01', value: even, required: true, half: partners.length > 1 })),
    submitLabel: 'احسب',
    onSubmit: v => {
      const total = partners.reduce((s, p) => s + num(v['p_' + p.uid]), 0);
      if (Math.abs(total - 100) > 0.01) return `مجموع النسب ${total}% ويجب أن يكون 100%.`;
      let text = `⚖️ *توزيع الأرباح - ${S.meta.seasonName}*\nصافي الربح: ${net} ريال\n\n`;
      const rows = partners.map(p => {
        const pct = num(v['p_' + p.uid]), share = Math.round(net * pct / 100), inHand = partnerBalance(p.uid), diff = share - inHand;
        const action = diff > 0 ? `يُصرف له من البنك: ${diff}` : diff < 0 ? `يودع في البنك: ${-diff}` : 'مُصفّى';
        text += `👤 ${p.name} (${pct}%): نصيبه ${share} | بيده ${inHand} ➔ ${action} ريال\n`;
        return `<tr><td>${esc(p.name)}</td><td>${pct}%</td><td>${share}</td><td>${inHand}</td><td><strong>${esc(action)}</strong></td></tr>`;
      }).join('');
      logAction(`حسب توزيع الأرباح لصافي ${net} ريال (${partners.map(p => p.name + ' ' + num(v['p_' + p.uid]) + '%').join('، ')})`);
      setTimeout(() => infoDialog('نتيجة توزيع الأرباح',
        `<div class="scroll"><table class="tbl"><tr><th>الشريك</th><th>النسبة</th><th>النصيب</th><th>بيده</th><th>الإجراء</th></tr>${rows}</table></div><p class="tiny muted">"بيده" = ما بيده للمشروع الآن (مبيعاته − مشترياته من النقد − إيداعاته ورسومها + الذمم).</p>`,
        [{ label: '📤 واتساب', onClick: () => openWhatsApp(text) }]), 50);
    }
  });
}

// ---------- الحجوزات ----------
function getBookingsHtml() {
  const open = vals(S.bookings).filter(b => b.status === 'open').sort((a, b) => (a.date < b.date ? 1 : -1));
  if (!open.length) return '';
  return `<div class="card info-card"><div class="card-title"><span>📅 حجوزات العملاء (${open.length})</span></div>${open.map(bk => `
    <div class="money-row"><div><strong>${esc(bk.client)}</strong> (${esc(bk.qty)} ${esc(bk.bird)})${bk.phone ? ` <a href="tel:${esc(bk.phone)}">📞</a>` : ''}<br><span class="tiny muted">العربون: ${fmtMoney(bk.deposit)} | ${esc(bk.date)} | ${esc(nameOf(bk.by))}</span></div>
    <div class="btn-row"><button class="btn btn-primary btn-xs" style="width:auto" onclick="closeBooking(${jsArg(bk.id)}, 'delivered')">تم التسليم ✅</button><button class="btn btn-light btn-xs" onclick="closeBooking(${jsArg(bk.id)}, 'cancelled')">إلغاء</button></div></div>`).join('')}</div>`;
}
function addCustomerBooking() {
  openForm({
    title: '📅 حجز مسبق لعميل',
    fields: [
      { id: 'client', label: 'اسم العميل', required: true },
      { id: 'phone', label: 'جوال العميل (اختياري)', type: 'tel', placeholder: '9665xxxxxxxx' },
      { id: 'bird', label: 'الصنف', required: true, placeholder: 'بط مسكوفي', half: true },
      { id: 'qty', label: 'الكمية', type: 'number', min: 1, required: true, half: true },
      { id: 'deposit', label: 'العربون (ريال)', type: 'number', min: 0, value: 0, hint: 'العربون لا يُحسب مبيعاً؛ سجّل البيع عند التسليم' }
    ],
    onSubmit: v => {
      if (!Number.isInteger(num(v.qty)) || num(v.qty) <= 0) return 'الكمية غير صحيحة.';
      const id = newId('bookings');
      dbSet(`bookings/${id}`, { client: v.client, phone: String(v.phone || '').replace(/[^\d+]/g, ''), bird: v.bird, qty: num(v.qty), deposit: num(v.deposit), date: getTodayStr(), by: S.me.uid, at: Date.now(), status: 'open' });
      logAction(`📅 حجز للعميل ${v.client}: ${v.qty} ${v.bird} (عربون ${num(v.deposit)} ريال)`);
    }
  });
}
async function closeBooking(id, status) {
  const bk = S.bookings[id]; if (!bk) return;
  if (!(await confirmDialog(status === 'delivered' ? `تأكيد تسليم حجز ${bk.client}؟` : `إلغاء حجز ${bk.client}؟`))) return;
  dbUpdate(`bookings/${id}`, { status, closedAt: Date.now(), closedBy: S.me.uid });
  const txt = `${status === 'delivered' ? 'سلّم' : 'ألغى'} حجز العميل ${bk.client}`;
  logAction(txt);
  toast('✅ ' + txt, { undo: () => { dbUpdate(`bookings/${id}`, { status: 'open', closedAt: null, closedBy: null }); logAction('تراجع عن: ' + txt); } });
  if (status === 'delivered' && await confirmDialog('تسجيل عملية البيع لهذا الحجز الآن؟', { okLabel: 'تسجيل البيع' })) saleForm({ birdName: bk.bird, qty: bk.qty, buyer: bk.client });
}

// ---------- إحصائيات وسجلات ----------
function getBirdPerformanceHtml() {
  const st = {};
  vals(S.lots).filter(l => !l.carriedFrom).forEach(l => { const k = l.birdName || 'غير محدد'; st[k] = st[k] || { eggs: 0, hatched: 0, rev: 0 }; st[k].eggs += num(l.setEggs); st[k].hatched += num(l.hatched); });
  live(S.sales).forEach(s => { const k = s.birdName || 'غير محدد'; st[k] = st[k] || { eggs: 0, hatched: 0, rev: 0 }; st[k].rev += num(s.total); });
  const keys = Object.keys(st); if (!keys.length) return '';
  return `<details class="card"><summary class="card-title">📈 أداء كل صنف</summary>${keys.map(k => `<div class="row-between small"><span>🦆 <strong>${esc(k)}</strong> (فقس ${st[k].eggs ? Math.round(st[k].hatched / st[k].eggs * 100) + '%' : '-'})</span><strong class="ok-text">${fmtMoney(st[k].rev)}</strong></div>`).join('')}</details>`;
}
function getMaintenanceHistoryHtml() {
  const list = vals(S.maintenance).sort((a, b) => num(b.at) - num(a.at));
  if (!list.length) return '';
  return `<details class="card"><summary class="card-title">🛠️ سجل الصيانة (${list.length})</summary>${list.map(m => `<div class="row-between small"><span>🔧 <strong>${esc(m.incName)}:</strong> ${esc(m.notes)} <span class="muted">(${esc(m.date)} - ${esc(nameOf(m.by))})</span></span><strong class="danger">${fmtMoney(m.cost)}</strong></div>`).join('')}</details>`;
}
function getPastSeasonsHtml() {
  const list = vals(S.seasons).sort((a, b) => num(b.closedAt) - num(a.closedAt));
  if (!list.length) return '';
  return `<details class="card"><summary class="card-title">🏛️ المواسم السابقة</summary>${list.map(s => `<div class="row-between small"><span>📁 <strong>${esc(s.name)}</strong> (${esc(s.start)} ← ${esc(s.end)})</span><span>صافي: <strong class="ok-text">${fmtMoney(s.netProfit)}</strong></span></div>${s.costByCat ? `<div class="tiny muted" style="padding:0 0 6px;">🌾 أعلاف ${fmtMoney(s.costByCat.feed)} | 🔧 صيانة ${fmtMoney(s.costByCat.maint)} | 🥚 بيض ${fmtMoney(s.costByCat.eggs)}</div>` : ''}`).join('')}</details>`;
}

// ---------- التصدير ----------
function exportFinanceToExcel() {
  const row = c => c.map(csvCell).join(',') + '\n';
  let csv = '\uFEFF' + row([`كشف حساب المفقس - ${S.meta.seasonName}`]) + row(['تاريخ الاستخراج', getTodayStr(), 'بواسطة', myName()]) + '\n';
  csv += row(['الملخص']) + row(['البيان', 'الحالة', 'المبلغ (ريال)']);
  csv += row(['رصيد البنك', 'متوفر', bankBalance()]);
  partnerList().forEach(p => { const b = partnerBalance(p.uid); csv += row([p.name, b > 0 ? 'بيده للمشروع' : b < 0 ? 'له على المشروع' : 'لا شيء بيده', Math.abs(b)]); });
  if (totalDiscounts()) csv += row(['خصومات التسامح', '', totalDiscounts()]);
  csv += row(['إجمالي المبيعات', '', totalSales()]) + row(['إجمالي المصروفات', '', totalExpenses()]) + row(['صافي الربح', '', totalSales() - totalExpenses()]) + '\n';
  csv += costCsvRows(row);
  csv += row(['العمليات']) + row(['التاريخ', 'النوع', 'البند', 'الكمية', 'المبلغ', 'الشريك', 'ملاحظات', 'الحالة']);
  const all = [
    ...vals(S.sales).map(s => [s.date, 'بيع', s.birdName, s.qty, s.total, s.byName, 'المشتري: ' + (s.buyer || '') + (s.discount ? ` | خصم ${s.discount}` : ''), s]),
    ...vals(S.expenses).map(e => { const c = catOf(expenseCat(e)); return [e.date, 'مصروف - ' + c.label + ' - ' + ({ bank_transfer: 'تحويل من البنك', bank_card: 'بطاقة المشروع', custody: 'من العهدة' }[payFromOf(e)]) + (e.fee ? ` (رسوم ${e.fee})` : ''), c.key === 'feed' ? expenseFeedType(e) : c.key === 'maint' ? (e.part || e.category) : e.category, e.bags || '-', e.amount, e.byName, e.details, e]; }),
    ...vals(S.settlements).map(s => [s.date, num(s.amount) >= 0 ? 'إيداع في البنك' : 'سحب من البنك', s.partnerName, '-', s.amount, s.byName, (s.fee ? `رسوم ${s.fee} ` : '') + (s.note || ''), s]),
    ...vals(S.adjustments).map(a => [a.date, 'ذمة سابقة', a.partnerName, '-', a.amount, a.byName, a.note || '', a]),
    ...vals(S.mortality).map(m => [m.date, 'نفوق', m.birdName, m.qty, '-', m.byName, m.reason || '', m])
  ].sort((a, b) => (a[0] < b[0] ? -1 : 1));
  all.forEach(r => { const x = r.pop(); csv += row([...r, x.voided ? `ملغاة (${x.voidReason || ''})` : 'سارية']); });
  downloadFile(`تقرير_المفقس_${getTodayStr()}.csv`, csv, 'text/csv;charset=utf-8;');
  logAction('صدّر كشف الحساب إلى Excel');
}

function shareArchiveReportWhatsApp() {
  const lots = vals(S.lots).filter(l => !l.carriedFrom);
  const eggs = lots.reduce((s, l) => s + num(l.setEggs), 0), h = lots.reduce((s, l) => s + num(l.hatched), 0);
  let msg = `📊 *تقرير ${S.meta.seasonName}*\n\n🥚 البيض: ${eggs}\n🐣 الفاقس: ${h} (${eggs ? Math.round(h / eggs * 100) : 0}%)\n💵 المبيعات: ${totalSales()} ريال\n🛒 المشتريات: ${totalExpenses()} ريال\n📊 صافي الربح: ${totalSales() - totalExpenses()} ريال\n🏦 البنك: ${bankBalance()} ريال\n\n👥 *العُهد:*\n`;
  partnerList().forEach(p => { const b = partnerBalance(p.uid); msg += `- ${p.name}: ${b > 0 ? 'عليه ' + b : b < 0 ? 'له ' + (-b) : 'مُصفّى'}\n`; });
  openWhatsApp(msg);
}
