/* ============================================================
   costs.js — بنود المشتريات، أنواع الأعلاف وقطع الغيار،
   وتقرير تكاليف الموسم حسب البند
   ============================================================ */

const EXP_CATS = [
  { key: 'feed', label: 'أعلاف', icon: '🌾' },
  { key: 'maint', label: 'صيانة وقطع غيار', icon: '🔧' },
  { key: 'eggs', label: 'شراء بيض', icon: '🥚' },
  { key: 'meds', label: 'أدوية وتحصينات', icon: '💊' },
  { key: 'power', label: 'كهرباء ووقود', icon: '⚡' },
  { key: 'other', label: 'أخرى', icon: '📦' },
  { key: 'fees', label: 'رسوم تحويل بنكية', icon: '🏧', auto: true }   // تُحسب تلقائياً من الرسوم، ولا تُختار في النموذج
];
const PAY_FROM = [
  ['bank_transfer', '🏦 تحويل من حساب المشروع'],
  ['bank_card', '💳 بطاقة حساب المشروع'],
  ['custody', '💵 من نقد المبيعات الذي بيدي']
];
function lastPayFrom() { try { return localStorage.getItem('eh_payFrom_' + S.me.uid) || ''; } catch (e) { return ''; } }
function rememberPayFrom(v) { try { localStorage.setItem('eh_payFrom_' + S.me.uid, v); } catch (e) { /* */ } }
function defaultPayFrom() {
  const last = lastPayFrom();
  if (last) return last;
  return partnerBalance(S.me.uid) > 0 ? 'custody' : 'bank_transfer';   // من بيده مبيعات يبدأ بالعهدة
}
const catOf = key => EXP_CATS.find(c => c.key === key) || EXP_CATS.find(c => c.key === 'other');

const DEFAULT_CATALOG = {
  feedTypes: { f1: { name: 'مجروش (للصيصان)', order: 1 }, f2: { name: 'لاحم (للتربية)', order: 2 }, f3: { name: 'بياض (للأمهات)', order: 3 } },
  partTypes: { p1: { name: 'هيتر (سخان)', order: 1 }, p2: { name: 'مروحة', order: 2 }, p3: { name: 'موتور تقليب', order: 3 }, p4: { name: 'فواحة (مرطب)', order: 4 }, p5: { name: 'حساس حرارة', order: 5 }, p6: { name: 'ترموستات / متحكم', order: 6 } }
};
function catalogList(kind) {
  const src = (S.catalog && S.catalog[kind]) || DEFAULT_CATALOG[kind];
  return Object.entries(src || {}).map(([id, v]) => ({ id, name: v.name, order: num(v.order) })).sort((a, b) => a.order - b.order || (a.name < b.name ? -1 : 1));
}
// يُنشئ القوائم الافتراضية مرة واحدة إذا لم تكن موجودة
function ensureCatalog() {
  if (S.catalog && (S.catalog.feedTypes || S.catalog.partTypes)) return;
  db.ref('catalog').transaction(cur => cur || DEFAULT_CATALOG).catch(console.error);
}

// تصنيف أي مصروف، بما فيها المسجّلة قبل هذا التحديث (من كلمات البند والتفاصيل)
function expenseCat(e) {
  if (e.cat && EXP_CATS.some(c => c.key === e.cat)) return e.cat;
  const t = `${e.category || ''} ${e.details || ''}`;
  if (/علف|أعلاف|اعلاف|مجروش|لاحم|بياض/.test(t)) return 'feed';
  if (/صيان|قطع|غيار|هيتر|سخان|مروح|موتور|فواح|مرطب|حساس|ترموستات/.test(t)) return 'maint';
  if (/بيض/.test(t)) return 'eggs';
  if (/دواء|أدوية|ادوية|تحصين|لقاح|فيتامين|مطهر|تعقيم/.test(t)) return 'meds';
  if (/كهرب|وقود|ديزل|بنزين|مولد|غاز/.test(t)) return 'power';
  return 'other';
}
function expenseFeedType(e) {
  if (e.feedType) return e.feedType;
  const t = `${e.category || ''} ${e.details || ''}`;
  // نطابق بكلمة مميِّزة من اسم النوع (مثل "لاحم")، لا بكلمة عامة مثل "علف"
  const generic = ['علف', 'أعلاف', 'اعلاف', 'نوع'];
  const hit = catalogList('feedTypes').find(f => {
    const word = f.name.replace(/[()]/g, ' ').split(/\s+/).find(w => w && !generic.includes(w));
    return t.includes(f.name) || (word && t.includes(word));
  });
  return hit ? hit.name : 'غير محدد';
}
function expenseIncName(e) {
  if (e.incName) return e.incName;
  const m = String(e.category || '').match(/صيانة \((.+)\)/);
  return m ? m[1] : 'غير محدد';
}

// ---------- نموذج الشراء ----------
function toggleField(id, show) {
  const el = document.getElementById('mf_' + id);
  const g = el && el.closest('.form-group');
  if (g) g.style.display = show ? '' : 'none';
}
function expenseForm(p) {
  const feeds = catalogList('feedTypes'), parts = catalogList('partTypes');
  const incs = vals(S.incubators);
  const cat0 = p.cat || (p.category ? expenseCat(p) : 'feed');
  const update = v => {
    const c = v.cat;
    ['feedType', 'bags', 'bagPrice'].forEach(f => toggleField(f, c === 'feed'));
    ['inc', 'part'].forEach(f => toggleField(f, c === 'maint'));
    toggleField('partOther', c === 'maint' && v.part === '__other');
    toggleField('amount', c !== 'feed');
    toggleField('fee', v.payFrom === 'bank_transfer');
    toggleField('details', true);
    const lbl = document.querySelector('label[for="mf_details"]');
    if (lbl) lbl.textContent = c === 'other' ? 'ماذا اشتريت؟' : 'التفاصيل (اختياري)';
    if (c === 'feed') setFormHint('bagPrice', v.bags && v.bagPrice !== '' ? `الإجمالي: ${Math.round(num(v.bags) * num(v.bagPrice) * 100) / 100} ريال` : '');
  };
  openForm({
    title: p.replaces ? '✏️ تعديل مصروف' : '🛒 تسجيل شراء / مصروف',
    hint: p.replaces ? 'سيُلغى التسجيل القديم ويُحفظ هذا مكانه.' : 'يُخصم المبلغ من عهدتك (أي أنك دفعته من جيبك).',
    noAutofocus: true,
    fields: [
      { id: 'cat', label: 'البند', type: 'select', value: cat0, options: EXP_CATS.filter(c => !c.auto).map(c => [c.key, `${c.icon} ${c.label}`]), onInput: update },
      { id: 'feedType', label: 'نوع العلف', type: 'select', value: p.feedType || feeds[0]?.name, options: feeds.map(f => [f.name, f.name]) },
      { id: 'bags', label: 'عدد الأكياس', type: 'number', min: 1, value: p.bags ?? '', half: true, onInput: update },
      { id: 'bagPrice', label: 'سعر الكيس (ريال)', type: 'number', min: 0.01, step: '0.01', value: p.bagPrice ?? '', half: true, hint: '', onInput: update },
      { id: 'inc', label: 'الفقاسة', type: 'select', value: p.incubatorId || '', options: [['', 'مخزون احتياطي / عام'], ...incs.map(i => [i.id, i.name])] },
      { id: 'part', label: 'القطعة', type: 'select', value: p.part && parts.some(x => x.name === p.part) ? p.part : (p.part ? '__other' : parts[0]?.name), options: [...parts.map(x => [x.name, x.name]), ['__other', 'أخرى…']], onInput: update },
      { id: 'partOther', label: 'اسم القطعة', value: p.part && !parts.some(x => x.name === p.part) ? p.part : '' },
      { id: 'details', label: 'التفاصيل (اختياري)', value: p.details && p.details !== '-' ? p.details : '', placeholder: 'المورد، ملاحظات…' },
      { id: 'amount', label: 'المبلغ (ريال)', type: 'number', min: 0.01, step: '0.01', value: p.amount ?? '', half: true },
      { id: 'date', label: 'التاريخ', type: 'date', value: p.date || getTodayStr(), required: true, half: true, hint: 'يمكن اختيار تاريخ سابق لعملية قديمة' },
      { id: 'payFrom', label: 'مصدر الدفع', type: 'select', value: p.payFrom || defaultPayFrom(), options: PAY_FROM, onInput: update },
      { id: 'fee', label: 'رسوم التحويل (ريال)', type: 'number', min: 0, step: '0.01', value: p.fee ?? transferFee() }
    ],
    onSubmit: v => {
      const c = catOf(v.cat);
      const rec = { cat: c.key, category: c.label, date: v.date };
      let amount;
      if (c.key === 'feed') {
        const bags = num(v.bags), price = num(v.bagPrice);
        if (!Number.isInteger(bags) || bags <= 0) return 'أدخل عدد الأكياس.';
        if (price <= 0) return 'أدخل سعر الكيس.';
        amount = Math.round(bags * price * 100) / 100;
        Object.assign(rec, { feedType: String(v.feedType).slice(0, 80), bags, bagPrice: price });
        rec.details = (v.details || `${bags} كيس ${v.feedType} × ${price}`).slice(0, 300);
      } else {
        amount = num(v.amount);
        if (amount <= 0) return 'أدخل المبلغ.';
        if (c.key === 'other' && !v.details) return 'اكتب ماذا اشتريت.';
        if (c.key === 'maint') {
          const part = v.part === '__other' ? v.partOther : v.part;
          if (!part) return 'اكتب اسم القطعة.';
          const inc = S.incubators[v.inc];
          Object.assign(rec, { part: part.slice(0, 80), incubatorId: inc ? inc.id : '', incName: inc ? inc.name.slice(0, 80) : 'مخزون احتياطي' });
        }
        rec.details = (v.details || (c.key === 'maint' ? `${rec.part} - ${rec.incName}` : '-')).slice(0, 300);
      }
      rec.amount = amount;
      rec.payFrom = PAY_FROM.some(x => x[0] === v.payFrom) ? v.payFrom : 'custody';
      if (rec.payFrom === 'bank_transfer') {
        const fee = num(v.fee);
        if (fee < 0) return 'رسوم التحويل غير صحيحة.';
        if (fee > 0) rec.fee = fee;
      }
      rememberPayFrom(rec.payFrom);
      const label = c.key === 'feed' ? `${c.label} - ${rec.feedType}` : c.key === 'maint' ? `${rec.part} (${rec.incName})` : c.label;
      if (p.replaces) voidMoney('expenses', p.replaces, 'استُبدل بتعديل');
      const src = { bank_transfer: 'تحويل من حساب المشروع', bank_card: 'بطاقة المشروع', custody: 'من نقد المبيعات' }[rec.payFrom];
      const id = createMoney('expenses', rec, `🛒 ${p.replaces ? 'عدّل مصروفاً إلى' : 'مصروف'} (${label}): ${amount} ريال - ${src}${rec.fee ? ` + رسوم ${rec.fee}` : ''}`);
      toast(`✅ ${label}: ${amount} ريال (${src})`, p.replaces ? {} : { undo: () => voidMoney('expenses', id, 'تراجع فوري', `تراجع عن مصروف ${label}`) });
      if (!p.replaces) setTimeout(() => offerWhatsApp('إرسال إشعار المصروف للمجموعة؟',
        `🛒 *إشعار مشتريات*\n📅 ${v.date}\n👤 بواسطة: ${myName()}\n📌 ${label}\n📝 ${rec.details}\n💸 *${amount} ريال*\n💳 ${src}${rec.fee ? ` (+ رسوم ${rec.fee})` : ''}`), 100);
    }
  });
  update(readFormValues([{ id: 'cat' }, { id: 'part' }, { id: 'payFrom' }, { id: 'bags', type: 'number' }, { id: 'bagPrice', type: 'number' }]));
}

// ---------- حساب التكاليف ----------
function costBreakdown(expenses) {
  const list = expenses || live(S.expenses);
  const fees = expenses ? list.reduce((s, e) => s + num(e.fee), 0) : totalFees();
  const total = list.reduce((s, e) => s + num(e.amount), 0) + fees;
  const byCat = {}; EXP_CATS.forEach(c => { byCat[c.key] = 0; });
  byCat.fees = fees;
  const feed = {}, maintInc = {}, maintPart = {};
  list.forEach(e => {
    const c = expenseCat(e);
    byCat[c] += num(e.amount);
    if (c === 'feed') {
      const t = expenseFeedType(e);
      const f = feed[t] = feed[t] || { bags: 0, cost: 0, minP: Infinity, maxP: 0, unpriced: 0, buys: [] };
      f.cost += num(e.amount);
      if (num(e.bags) > 0) {
        f.bags += num(e.bags);
        const pr = num(e.bagPrice) || num(e.amount) / num(e.bags);
        f.minP = Math.min(f.minP, pr); f.maxP = Math.max(f.maxP, pr);
        f.buys.push({ date: e.date, price: pr });
      } else f.unpriced += num(e.amount);
    }
    if (c === 'maint') {
      const inc = expenseIncName(e), part = e.part || 'غير محدد';
      maintInc[inc] = (maintInc[inc] || 0) + num(e.amount);
      maintPart[part] = (maintPart[part] || 0) + num(e.amount);
    }
  });
  return { total, byCat, feed, maintInc, maintPart };
}

function getCostsHtml() {
  const b = costBreakdown();
  if (!b.total) return '';
  const pct = v => b.total ? Math.round(v / b.total * 100) : 0;
  const bars = EXP_CATS.filter(c => b.byCat[c.key] > 0).sort((x, y) => b.byCat[y.key] - b.byCat[x.key]).map(c => `
    <div class="cost-row"><div class="row-between small" style="border:0;padding:2px 0;"><span>${c.icon} ${c.label}</span><span><strong>${fmtMoney(b.byCat[c.key])}</strong> <span class="muted">(${pct(b.byCat[c.key])}%)</span></span></div>
    <div class="cost-bar"><i class="cat-${c.key}" style="width:${pct(b.byCat[c.key])}%"></i></div></div>`).join('');

  // مقارنة بالموسم السابق
  const prev = vals(S.seasons).filter(s => s.costByCat).sort((x, y) => num(y.closedAt) - num(x.closedAt))[0];
  const prevLine = prev ? `<p class="tiny muted" style="margin-top:6px;">${esc(prev.name)}: الأعلاف ${fmtMoney(prev.costByCat.feed)} | الصيانة ${fmtMoney(prev.costByCat.maint)} | الإجمالي ${fmtMoney(prev.totalExpenses)}</p>` : '';

  const feedRows = Object.entries(b.feed).sort((x, y) => y[1].cost - x[1].cost).map(([t, f]) => {
    const avg = f.bags ? Math.round((f.cost - f.unpriced) / f.bags * 100) / 100 : null;
    const sorted = f.buys.sort((a, c) => (a.date < c.date ? -1 : 1));
    const change = sorted.length > 1 && sorted[sorted.length - 1].price !== sorted[0].price
      ? `${sorted[0].price} ← ${sorted[sorted.length - 1].price}` : '';
    return `<tr><td>${esc(t)}</td><td>${f.bags || '-'}</td><td><strong>${fmtMoney(f.cost)}</strong></td><td>${avg ?? '-'}</td><td>${change ? `<span class="${sorted[sorted.length - 1].price > sorted[0].price ? 'danger' : 'ok-text'}">${esc(change)}</span>` : '-'}</td></tr>`;
  }).join('');
  const feedTotalBags = Object.values(b.feed).reduce((s, f) => s + f.bags, 0);

  const kv = obj => Object.entries(obj).sort((x, y) => y[1] - x[1]).map(([k, v]) => `<div class="row-between small"><span>${esc(k)}</span><strong>${fmtMoney(v)}</strong></div>`).join('');

  return `<details class="card cost-card" open>
    <summary class="card-title">💸 تكاليف الموسم حسب البند <span class="badge badge-red">${fmtMoney(b.total)}</span></summary>
    ${bars}${prevLine}
    ${feedRows ? `<div class="section-sub">🌾 الأعلاف: ${fmtMoney(b.byCat.feed)}${feedTotalBags ? ` — ${feedTotalBags} كيس` : ''}</div>
      <div class="scroll"><table class="tbl"><tr><th>النوع</th><th>أكياس</th><th>التكلفة</th><th>متوسط الكيس</th><th>تغيّر السعر</th></tr>${feedRows}</table></div>` : ''}
    ${b.byCat.maint ? `<div class="section-sub">🔧 الصيانة: ${fmtMoney(b.byCat.maint)}</div>
      <div class="grid-2"><div><div class="tiny muted">حسب الفقاسة</div>${kv(b.maintInc)}</div><div><div class="tiny muted">حسب القطعة</div>${kv(b.maintPart)}</div></div>` : ''}
  </details>`;
}

// ملخص يُحفظ مع الموسم عند إغلاقه
function seasonCostSummary() {
  const b = costBreakdown();
  const feedByType = {};
  Object.entries(b.feed).forEach(([t, f]) => { feedByType[t.replace(/[.#$\/\[\]]/g, ' ')] = { bags: f.bags, cost: Math.round(f.cost * 100) / 100 }; });
  const costByCat = {}; Object.entries(b.byCat).forEach(([k, v]) => { costByCat[k] = Math.round(v * 100) / 100; });
  return { costByCat, feedByType };
}

// أقسام إضافية لملف Excel
function costCsvRows(row) {
  const b = costBreakdown();
  let csv = row(['تكاليف الموسم حسب البند']) + row(['البند', 'المبلغ (ريال)', 'النسبة']);
  EXP_CATS.forEach(c => { if (b.byCat[c.key]) csv += row([c.label, b.byCat[c.key], Math.round(b.byCat[c.key] / (b.total || 1) * 100) + '%']); });
  csv += row(['الإجمالي', b.total, '100%']) + '\n';
  if (Object.keys(b.feed).length) {
    csv += row(['الأعلاف حسب النوع']) + row(['النوع', 'عدد الأكياس', 'التكلفة', 'متوسط سعر الكيس']);
    Object.entries(b.feed).forEach(([t, f]) => { csv += row([t, f.bags || '-', f.cost, f.bags ? Math.round((f.cost - f.unpriced) / f.bags * 100) / 100 : '-']); });
    csv += '\n';
  }
  if (b.byCat.maint) {
    csv += row(['الصيانة حسب الفقاسة']) + row(['الفقاسة', 'التكلفة']);
    Object.entries(b.maintInc).forEach(([k, v]) => { csv += row([k, v]); });
    csv += row(['الصيانة حسب القطعة']) + row(['القطعة', 'التكلفة']);
    Object.entries(b.maintPart).forEach(([k, v]) => { csv += row([k, v]); });
    csv += '\n';
  }
  return csv;
}

// ---------- إعدادات القوائم ----------
function getCatalogSettingsHtml() {
  const block = (kind, title, icon) => `<div class="section-sub">${icon} ${title}</div>` + catalogList(kind).map(x => `
    <div class="money-row"><span>${esc(x.name)}</span><div class="btn-row"><button class="btn btn-blue btn-xs" onclick="catalogItemForm(${jsArg(kind)}, ${jsArg(x.id)})">تعديل</button><button class="btn btn-danger btn-xs" onclick="deleteCatalogItem(${jsArg(kind)}, ${jsArg(x.id)})">حذف</button></div></div>`).join('') +
    `<button class="btn btn-light btn-sm" style="margin-top:6px;" onclick="catalogItemForm(${jsArg(kind)})">+ إضافة</button>`;
  return `<div class="card"><div class="card-title"><span>📋 أنواع الأعلاف وقطع الغيار</span></div>
    <p class="tiny muted">تظهر في نموذج الشراء. تغيير الاسم لا يغيّر المشتريات المسجلة سابقاً.</p>
    ${block('feedTypes', 'أنواع الأعلاف', '🌾')}${block('partTypes', 'قطع الغيار', '🔧')}</div>`;
}
function catalogItemForm(kind, id) {
  const label = kind === 'feedTypes' ? 'نوع العلف' : 'القطعة';
  const cur = id ? catalogList(kind).find(x => x.id === id) : null;
  openForm({
    title: cur ? `تعديل ${label}` : `إضافة ${label}`,
    fields: [{ id: 'name', label: 'الاسم', value: cur?.name || '', required: true }],
    onSubmit: v => {
      const name = v.name.slice(0, 80);
      if (catalogList(kind).some(x => x.name === name && x.id !== id)) return 'هذا الاسم موجود.';
      const base = (S.catalog && S.catalog[kind]) ? {} : DEFAULT_CATALOG[kind];   // أول تعديل: نثبّت القائمة الافتراضية
      const u = {};
      Object.entries(base).forEach(([k, x]) => { u[`catalog/${kind}/${k}`] = x; });
      if (cur) u[`catalog/${kind}/${id}/name`] = name;
      else u[`catalog/${kind}/${newId('catalog')}`] = { name, order: catalogList(kind).length + 1 };
      db.ref().update(u).catch(reportWriteError);
      logAction(cur ? `غيّر ${label} "${cur.name}" إلى "${name}"` : `أضاف ${label}: ${name}`);
    }
  });
}
async function deleteCatalogItem(kind, id) {
  const cur = catalogList(kind).find(x => x.id === id); if (!cur) return;
  if (catalogList(kind).length <= 1) return toast('يجب أن يبقى عنصر واحد على الأقل.', { error: true });
  if (!(await confirmDialog(`حذف "${cur.name}" من القائمة؟ المشتريات المسجلة به تبقى كما هي.`, { danger: true, okLabel: 'حذف' }))) return;
  const u = {};
  if (!(S.catalog && S.catalog[kind])) Object.entries(DEFAULT_CATALOG[kind]).forEach(([k, x]) => { u[`catalog/${kind}/${k}`] = x; });
  u[`catalog/${kind}/${id}`] = null;
  db.ref().update(u).catch(reportWriteError);
  logAction(`حذف من القائمة: ${cur.name}`);
}
