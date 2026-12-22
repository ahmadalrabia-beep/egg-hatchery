/* ============================================================
   core.js — أدوات عامة: التنقية، التواريخ، نوافذ الإدخال، الإشعارات
   ============================================================ */

// ---------- التنقية من حقن الأكواد ----------
// esc: لأي نص يُدرج داخل HTML
function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
// jsArg: لأي قيمة تُمرَّر داخل onclick="..." (الخاصية دائماً بين علامتي تنصيص مزدوجتين)
function jsArg(value) {
  return esc(JSON.stringify(value ?? ''));
}
// csvCell: خلية CSV آمنة من الفواصل ومعادلات Excel
function csvCell(value) {
  let s = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(s) && isNaN(Number(s))) s = "'" + s;
  return '"' + s.replace(/"/g, '""') + '"';
}
const num = v => Number(v) || 0;
const fmtMoney = v => num(v).toLocaleString('en-US') + ' ريال';

// ---------- التواريخ (بالتوقيت المحلي دائماً) ----------
function dateStr(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function getTodayStr() { return dateStr(new Date()); }
function parseDate(s) { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, (m || 1) - 1, d || 1); }
function addDaysToDate(s, days) { const d = parseDate(s); d.setDate(d.getDate() + num(days)); return dateStr(d); }
function getDaysElapsed(s) { return Math.round((parseDate(getTodayStr()) - parseDate(s)) / 864e5); }
function timeStr(ms) {
  if (!ms) return '';
  return new Date(ms).toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit' });
}
function dateTimeStr(ms) {
  if (!ms) return '';
  const d = new Date(ms);
  return `${dateStr(d)} ${timeStr(ms)}`;
}

// ---------- الإشعار المنبثق (Toast) مع زر تراجع ----------
let toastTimer = null;
function toast(message, opts = {}) {
  const box = document.getElementById('toast');
  if (!box) return;
  box.innerHTML = '';
  const div = document.createElement('div');
  div.className = 'toast' + (opts.error ? ' toast-error' : '');
  const span = document.createElement('span');
  span.textContent = message;
  div.appendChild(span);
  if (opts.undo) {
    const b = document.createElement('button');
    b.textContent = '↩️ تراجع';
    b.onclick = () => { box.innerHTML = ''; opts.undo(); };
    div.appendChild(b);
  }
  box.appendChild(div);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { box.innerHTML = ''; }, opts.undo ? 7000 : (opts.error ? 6000 : 3500));
}

// ---------- نوافذ الإدخال (بدل prompt) ----------
/*
  openForm({
    title, submitLabel, danger, hint,
    fields: [{ id, label, type: 'text'|'number'|'date'|'select'|'textarea'|'email'|'info',
               value, options: [[value, text]], min, max, step, required, hint, placeholder, onInput }],
    onSubmit: async (values) => 'رسالة خطأ' | undefined
  })
*/
let activeFormSubmit = null;

function openForm(cfg) {
  const modal = document.getElementById('modal');
  const fieldsHtml = (cfg.fields || []).map(f => {
    if (f.type === 'info') return `<div class="form-info">${f.html || esc(f.text)}</div>`;
    const id = 'mf_' + f.id;
    const req = f.required ? ' required' : '';
    const attrs = `id="${id}" name="${esc(f.id)}"${req}${f.placeholder ? ` placeholder="${esc(f.placeholder)}"` : ''}`;
    let input;
    if (f.type === 'select') {
      input = `<select class="form-control" ${attrs}>${(f.options || []).map(([v, t]) => `<option value="${esc(v)}"${String(v) === String(f.value ?? '') ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>`;
    } else if (f.type === 'textarea') {
      input = `<textarea class="form-control" rows="2" ${attrs}>${esc(f.value ?? '')}</textarea>`;
    } else {
      const extra = (f.min != null ? ` min="${esc(f.min)}"` : '') + (f.max != null ? ` max="${esc(f.max)}"` : '') + (f.step != null ? ` step="${esc(f.step)}"` : '');
      const mode = f.type === 'number' ? ' inputmode="decimal"' : '';
      input = `<input class="form-control" type="${f.type || 'text'}" value="${esc(f.value ?? '')}"${extra}${mode} ${attrs}>`;
    }
    return `<div class="form-group"${f.half ? ' data-half="1"' : ''}><label for="${id}">${esc(f.label)}</label>${input}${f.hint != null ? `<small class="hint" id="${id}_hint">${esc(f.hint)}</small>` : ''}</div>`;
  });

  // ضم الحقول النصفية في صفوف من عمودين
  let body = '', pending = [];
  fieldsHtml.forEach((h, i) => {
    if ((cfg.fields[i] || {}).half) { pending.push(h); if (pending.length === 2) { body += `<div class="grid-2">${pending.join('')}</div>`; pending = []; } }
    else { if (pending.length) { body += pending.join(''); pending = []; } body += h; }
  });
  body += pending.join('');

  modal.innerHTML = `<form class="modal-box" id="modalForm" novalidate>
    <div class="modal-head"><h3>${esc(cfg.title)}</h3><button type="button" class="modal-x" onclick="closeModal()" aria-label="إغلاق">✕</button></div>
    ${cfg.hint ? `<p class="modal-hint">${esc(cfg.hint)}</p>` : ''}
    ${body}
    <div class="form-error" id="modalError" role="alert"></div>
    <div class="modal-actions">
      <button type="submit" class="btn ${cfg.danger ? 'btn-danger-lg' : 'btn-primary'}" id="modalSubmit">${esc(cfg.submitLabel || 'حفظ')}</button>
      <button type="button" class="btn btn-light" onclick="closeModal()">إلغاء</button>
    </div>
  </form>`;
  modal.classList.add('open');
  activeFormSubmit = cfg.onSubmit;

  (cfg.fields || []).forEach(f => {
    if (f.onInput) {
      const el = document.getElementById('mf_' + f.id);
      el.addEventListener('input', () => f.onInput(readFormValues(cfg.fields), el));
      el.addEventListener('change', () => f.onInput(readFormValues(cfg.fields), el));
    }
  });

  const form = document.getElementById('modalForm');
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const values = readFormValues(cfg.fields);
    for (const f of cfg.fields || []) {
      if (f.required && f.type !== 'info' && String(values[f.id] ?? '').trim() === '') {
        return showFormError(`الرجاء تعبئة: ${f.label}`);
      }
    }
    const btn = document.getElementById('modalSubmit');
    btn.disabled = true;
    try {
      const err = activeFormSubmit ? await activeFormSubmit(values) : null;
      if (err) { showFormError(err); btn.disabled = false; return; }
      closeModal();
    } catch (ex) {
      console.error(ex);
      showFormError('حدث خطأ: ' + (ex.message || ex));
      btn.disabled = false;
    }
  });
  const first = form.querySelector('input:not([type=hidden]),select,textarea');
  if (first && !cfg.noAutofocus) setTimeout(() => first.focus(), 50);
}

function readFormValues(fields) {
  const out = {};
  (fields || []).forEach(f => {
    if (f.type === 'info') return;
    const el = document.getElementById('mf_' + f.id);
    if (!el) return;
    out[f.id] = f.type === 'number' ? (el.value === '' ? '' : Number(el.value)) : el.value.trim();
  });
  return out;
}
function setFormHint(fieldId, text) {
  const h = document.getElementById('mf_' + fieldId + '_hint');
  if (h) h.textContent = text;
}
function showFormError(msg) {
  const el = document.getElementById('modalError');
  if (el) el.textContent = msg;
}
function closeModal() {
  const modal = document.getElementById('modal');
  modal.classList.remove('open');
  modal.innerHTML = '';
  activeFormSubmit = null;
}

// نافذة تأكيد تعيد true/false
function confirmDialog(message, opts = {}) {
  return new Promise(resolve => {
    const modal = document.getElementById('modal');
    modal.innerHTML = `<div class="modal-box">
      <div class="modal-head"><h3>${esc(opts.title || 'تأكيد')}</h3></div>
      <p class="modal-text">${esc(message)}</p>
      <div class="modal-actions">
        <button class="btn ${opts.danger ? 'btn-danger-lg' : 'btn-primary'}" id="cfOk">${esc(opts.okLabel || 'نعم')}</button>
        <button class="btn btn-light" id="cfNo">${esc(opts.cancelLabel || 'إلغاء')}</button>
      </div></div>`;
    modal.classList.add('open');
    const done = v => { closeModal(); resolve(v); };
    document.getElementById('cfOk').onclick = () => done(true);
    document.getElementById('cfNo').onclick = () => done(false);
    setTimeout(() => document.getElementById('cfOk')?.focus(), 50);
  });
}

// نافذة عرض معلومات فقط
function infoDialog(title, html, actions = []) {
  const modal = document.getElementById('modal');
  modal.innerHTML = `<div class="modal-box">
    <div class="modal-head"><h3>${esc(title)}</h3><button type="button" class="modal-x" onclick="closeModal()" aria-label="إغلاق">✕</button></div>
    <div class="modal-text">${html}</div>
    <div class="modal-actions">${actions.map((a, i) => `<button class="btn ${a.cls || 'btn-blue'}" id="ia_${i}">${esc(a.label)}</button>`).join('')}<button class="btn btn-light" onclick="closeModal()">إغلاق</button></div>
  </div>`;
  modal.classList.add('open');
  actions.forEach((a, i) => { document.getElementById('ia_' + i).onclick = () => { closeModal(); a.onClick(); }; });
}

// إغلاق النافذة بزر Esc أو بالضغط على الخلفية
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeModal(); });
document.addEventListener('click', e => { if (e.target && e.target.id === 'modal') closeModal(); });

// ---------- واتساب ----------
function openWhatsApp(text, phone = '') {
  const base = ['https:/', 'wa.me', ''].join('/');
  window.open(base + String(phone).replace(/[^\d]/g, '') + '?text=' + encodeURIComponent(text), '_blank', 'noopener');
}
async function offerWhatsApp(question, text) {
  if (await confirmDialog(question, { title: 'إرسال إشعار', okLabel: '📤 إرسال عبر واتساب', cancelLabel: 'لا' })) openWhatsApp(text);
}

// ---------- تنزيل ملف ----------
function downloadFile(name, content, type) {
  const blob = new Blob([content], { type });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
