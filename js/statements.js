/* ============================================================
   statements.js — الإيداع في البنك، الرصيد الافتتاحي بتاريخه،
   كشف حساب البنك (مع المطابقة) وكشف ما بيد الشريك
   ============================================================ */

// ---------- الرصيد الافتتاحي ----------
function setBankOpening() {
  openForm({
    title: '🏦 رصيد البنك الافتتاحي',
    hint: 'اكتب الرصيد كما يظهر في تطبيق البنك وتاريخه. أي عملية سابقة لهذا التاريخ تسجّلها لاحقاً تُحسب في تكاليف الموسم، ولا تُخصم من البنك مرة ثانية لأنها مضمّنة في هذا الرصيد.',
    fields: [
      { id: 'v', label: 'الرصيد (ريال)', type: 'number', step: '0.01', value: num(S.meta.bankOpeningBalance), required: true, half: true },
      { id: 'date', label: 'بتاريخ', type: 'date', value: S.meta.bankOpeningDate || getTodayStr(), required: true, half: true }
    ],
    onSubmit: v => {
      const prev = `${num(S.meta.bankOpeningBalance)} (${S.meta.bankOpeningDate || '-'})`;
      dbUpdate('meta', { bankOpeningBalance: num(v.v), bankOpeningDate: v.date, bankOpeningSetAt: Date.now() });
      logAction(`حدّث رصيد البنك الافتتاحي من ${prev} إلى ${num(v.v)} ريال بتاريخ ${v.date}`);
    }
  });
}

function setTransferFee() {
  openForm({
    title: '🏧 رسوم التحويل البنكي',
    hint: 'تُكتب تلقائياً في نموذج الشراء (تحويل من حساب المشروع) ونموذج الإيداع، ويمكن تغييرها في كل عملية.',
    fields: [{ id: 'fee', label: 'الرسوم (ريال)', type: 'number', min: 0, step: '0.01', value: transferFee(), required: true }],
    onSubmit: v => {
      if (num(v.fee) < 0) return 'قيمة غير صحيحة.';
      dbUpdate('meta', { transferFee: num(v.fee) });
      logAction(`غيّر رسوم التحويل الافتراضية إلى ${num(v.fee)} ريال`);
    }
  });
}

// ---------- الإيداع في البنك / السحب منه ----------
function recordSettlement() {
  const opts = partnerOptions();
  if (!opts.length) return toast('لا يوجد شركاء دخلوا البرنامج بعد.', { error: true });
  const me = opts.some(o => o[0] === S.me.uid) ? S.me.uid : opts[0][0];
  const balHint = uid => { const b = partnerBalance(uid); return b > 0 ? `بيده للمشروع حالياً: ${b} ريال` : b < 0 ? `له على المشروع: ${-b} ريال` : 'لا شيء بيده'; };
  const update = v => {
    toggleField('fee', v.kind === 'deposit');
    setFormHint('p', balHint(v.p));
  };
  openForm({
    title: '💰 إيداع في حساب المشروع',
    noAutofocus: true,
    fields: [
      { id: 'kind', label: 'العملية', type: 'select', value: 'deposit', options: [['deposit', 'إيداع في حساب المشروع'], ['withdraw', 'استلام من حساب المشروع (سحب)']], onInput: update },
      { id: 'p', label: 'الشريك', type: 'select', options: opts, value: me, hint: balHint(me), onInput: update },
      { id: 'amount', label: 'المبلغ الواصل للحساب (ريال)', type: 'number', min: 0.01, step: '0.01', required: true, half: true },
      { id: 'fee', label: 'رسوم التحويل (ريال)', type: 'number', min: 0, step: '0.01', value: transferFee(), half: true, hint: 'تُخصم مما بيد الشريك وتُحسب تكلفة على المشروع' },
      { id: 'date', label: 'التاريخ', type: 'date', value: getTodayStr(), required: true },
      { id: 'note', label: 'ملاحظة (اختياري)', placeholder: 'رقم العملية مثلاً' }
    ],
    submitLabel: 'تسجيل',
    onSubmit: v => {
      const amt = num(v.amount);
      if (amt <= 0) return 'أدخل المبلغ.';
      const fee = v.kind === 'deposit' ? num(v.fee) : 0;
      if (fee < 0) return 'رسوم غير صحيحة.';
      const name = nameOf(v.p);
      const signed = v.kind === 'deposit' ? amt : -amt;
      const after = round2(partnerBalance(v.p) - signed - fee), bankAfter = round2(bankBalance() + signed);   // قبل الحفظ
      const rec = { partnerUid: v.p, partnerName: name.slice(0, 80), amount: signed, note: (v.note || '').slice(0, 200), date: v.date };
      if (fee > 0) rec.fee = fee;
      const id = createMoney('settlements', rec, `${v.kind === 'deposit' ? '💰 إيداع' : '↩️ سحب'} ${amt} ريال ${v.kind === 'deposit' ? 'من' : 'إلى'} ${name}${fee ? ` (رسوم ${fee})` : ''}`);
      toast(`✅ ${v.kind === 'deposit' ? 'إيداع' : 'سحب'} ${amt} ريال`, { undo: () => voidMoney('settlements', id, 'تراجع فوري', `تراجع عن ${v.kind === 'deposit' ? 'إيداع' : 'سحب'} ${amt} ريال`) });
      setTimeout(() => offerWhatsApp('إرسال إشعار للمجموعة؟',
        `🏦 *${v.kind === 'deposit' ? 'إيداع في حساب المشروع' : 'سحب من حساب المشروع'}*\n📅 ${v.date}\n👤 ${name}\n💵 المبلغ: *${amt} ريال*${fee ? `\n🏧 الرسوم: ${fee} ريال` : ''}\n📊 المتبقي بيده: *${after} ريال*\n💰 رصيد البنك: *${bankAfter} ريال*`), 100);
    }
  });
  update({ kind: 'deposit', p: me });
}

// ---------- الكشوف ----------
let stmtFilter = { q: '', from: '', to: '' };
const stmtMatch = m => (!stmtFilter.q || m.desc.includes(stmtFilter.q)) && (!stmtFilter.from || m.date >= stmtFilter.from) && (!stmtFilter.to || m.date <= stmtFilter.to);

function stmtControls(onChange) {
  return `<div class="stmt-filters">
    <input class="form-control" type="search" placeholder="🔍 بحث" value="${esc(stmtFilter.q)}" oninput="stmtFilter.q=this.value.trim(); ${onChange}" aria-label="بحث">
    <div class="grid-2"><input class="form-control" type="date" value="${esc(stmtFilter.from)}" onchange="stmtFilter.from=this.value; ${onChange}" aria-label="من تاريخ"><input class="form-control" type="date" value="${esc(stmtFilter.to)}" onchange="stmtFilter.to=this.value; ${onChange}" aria-label="إلى تاريخ"></div>
  </div>`;
}
function stmtTable(rows, opening) {
  let bal = opening, html = '';
  rows.forEach(m => {
    if (m.counted !== false) bal = round2(bal + m.amount);
    if (!stmtMatch(m)) return;
    html += `<tr class="${m.counted === false ? 'pre-open' : ''}"><td class="nowrap">${esc(m.date)}</td><td>${esc(m.desc)}${m.counted === false ? '<br><span class="tiny muted">قبل الرصيد الافتتاحي (مضمّنة فيه)</span>' : ''}</td><td class="nowrap ${m.amount < 0 ? 'danger' : 'ok-text'}">${m.amount > 0 ? '+' : ''}${m.amount}</td><td class="nowrap">${m.counted === false ? '—' : bal}</td></tr>`;
  });
  return `<div class="scroll"><table class="tbl stmt"><tr><th>التاريخ</th><th>البيان</th><th>المبلغ</th><th>الرصيد</th></tr>${html || '<tr><td colspan="4" class="muted">لا توجد حركات</td></tr>'}</table></div>`;
}

function showBankStatement() {
  const render = () => {
    const box = document.querySelector('#modal .modal-text'); if (!box) return;
    const mv = bankMovements();
    const opening = num(S.meta.bankOpeningBalance);
    const keep = document.activeElement && document.activeElement.type === 'search';
    box.innerHTML = `<div class="row-between small"><span>الرصيد الافتتاحي${S.meta.bankOpeningDate ? ` (${esc(S.meta.bankOpeningDate)})` : ''}</span><strong>${fmtMoney(opening)}</strong></div>
      <div class="row-between"><span>الرصيد حسب البرنامج</span><strong class="ok-text">${fmtMoney(bankBalance())}</strong></div>
      <div class="reconcile"><label for="realBal" class="small">🔎 مطابقة: اكتب الرصيد الظاهر في تطبيق البنك</label>
        <input id="realBal" class="form-control" type="number" step="0.01" inputmode="decimal" oninput="reconcileBank(this.value)"><div id="reconcileOut" class="small"></div></div>
      ${stmtControls('showBankStatement._r()')}${stmtTable(mv, opening)}`;
    if (keep) { const q = box.querySelector('input[type=search]'); q.focus(); q.setSelectionRange(q.value.length, q.value.length); }
  };
  showBankStatement._r = render;
  infoDialog('🏦 كشف حساب البنك', '', [{ label: '📥 Excel', cls: 'btn-blue', onClick: () => exportStatement('bank') }]);
  render();
}
function reconcileBank(v) {
  const out = document.getElementById('reconcileOut'); if (!out) return;
  if (v === '') { out.textContent = ''; return; }
  const diff = round2(num(v) - bankBalance());
  out.className = 'small ' + (diff === 0 ? 'ok-text' : 'danger');
  out.textContent = diff === 0 ? '✅ مطابق تماماً' : diff > 0
    ? `⚠️ البنك أكثر بـ ${diff} ريال: ربما إيداع لم يُسجَّل`
    : `⚠️ البنك أقل بـ ${-diff} ريال: ربما شراء أو رسوم لم تُسجَّل`;
}

let stmtPartner = null;
function showCustodyStatement(uid) {
  const partners = partnerList();
  if (!partners.length) return toast('لا يوجد شركاء.', { error: true });
  stmtPartner = uid || stmtPartner || (partners.find(p => partnerBalance(p.uid) > 0) || partners[0]).uid;
  const render = () => {
    const box = document.querySelector('#modal .modal-text'); if (!box) return;
    const keep = document.activeElement && document.activeElement.type === 'search';
    const bal = partnerBalance(stmtPartner);
    box.innerHTML = `<select class="form-control" onchange="stmtPartner=this.value; showCustodyStatement._r()" aria-label="الشريك">${partners.map(p => `<option value="${esc(p.uid)}"${p.uid === stmtPartner ? ' selected' : ''}>${esc(p.name)}</option>`).join('')}</select>
      <div class="row-between" style="margin-top:8px;"><span>${bal >= 0 ? 'بيده للمشروع الآن' : 'له على المشروع'}</span><strong class="${bal > 0 ? 'danger' : 'ok-text'}">${fmtMoney(Math.abs(bal))}</strong></div>
      ${stmtControls('showCustodyStatement._r()')}${stmtTable(custodyMovements(stmtPartner), 0)}`;
    if (keep) { const q = box.querySelector('input[type=search]'); q.focus(); q.setSelectionRange(q.value.length, q.value.length); }
  };
  showCustodyStatement._r = render;
  infoDialog('💵 كشف ما بيد الشريك', '', [{ label: '📥 Excel', cls: 'btn-blue', onClick: () => exportStatement('custody') }]);
  render();
}

function exportStatement(kind) {
  const row = c => c.map(csvCell).join(',') + '\n';
  const isBank = kind === 'bank';
  const mv = isBank ? bankMovements() : custodyMovements(stmtPartner);
  let bal = isBank ? num(S.meta.bankOpeningBalance) : 0;
  let csv = '\uFEFF' + row([isBank ? 'كشف حساب البنك' : `كشف ما بيد ${nameOf(stmtPartner)}`, S.meta.seasonName, getTodayStr()]);
  if (isBank) csv += row(['الرصيد الافتتاحي', S.meta.bankOpeningDate || '', '', bal]);
  csv += row(['التاريخ', 'البيان', 'المبلغ', 'الرصيد']);
  mv.forEach(m => { if (m.counted !== false) bal = round2(bal + m.amount); if (stmtMatch(m)) csv += row([m.date, m.desc + (m.counted === false ? ' (قبل الرصيد الافتتاحي)' : ''), m.amount, m.counted === false ? '' : bal]); });
  downloadFile(`${isBank ? 'كشف_البنك' : 'كشف_الشريك'}_${getTodayStr()}.csv`, csv, 'text/csv;charset=utf-8;');
}
