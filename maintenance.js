async function reportIncubatorFault(incId) {
  const inc = appData.incubators.find(i => i.id === incId);
  if (!inc) return;
  const issue = prompt(`🚨 الإبلاغ عن عطل في (${inc.name}):\nما هو العطل؟ (مثال: تعطل الهيتر / تعطل الفواحة / موتور التقليب):`, 'تعطل الفواحة');
  if (!issue) return;

  const reporter = getCurrentUser() ? getCurrentUser().name : 'شريك';
  inc.fault = { issue: issue.trim(), reporter, date: getTodayStr() };

  await saveDB(`🚨 بلاغ عطل في ${inc.name}: ${issue} (بواسطة ${reporter})`);
  renderAll();

  if (confirm('تم تسجيل العطل وإيقاف اقتراح هذه الفقاسة! هل تريد إرسال بلاغ عاجل لمسؤول الصيانة عبر واتساب؟')) {
    const msg = `🚨 *بلاغ عطل عاجل في المفقس*\n🏭 الفقاسة: *${inc.name}*\n⚠️ العطل: *${issue}*\n👤 المُبلّغ: ${reporter}\n📅 التاريخ: ${getTodayStr()}`;
    const baseWa = ['https:/', 'wa.me', ''].join('/');
    window.location.href = baseWa + '?text=' + encodeURIComponent(msg);
  }
}

async function resolveIncubatorFault(incId) {
  if (typeof checkManagerPin === 'function' && !checkManagerPin()) return;
  const inc = appData.incubators.find(i => i.id === incId);
  if (!inc || !inc.fault) return;

  const cost = Number(prompt(`✅ إتمام صيانة (${inc.name}) - العطل: ${inc.fault.issue}\nكم تكلفة قطع الغيار والمواد بالريال؟ (اكتب 0 إذا بدون تكلفة):`, '0')) || 0;
  const notes = prompt('تفاصيل الإصلاح (مثال: تغيير هيتر + حساس):', inc.fault.issue) || inc.fault.issue;
  const tech = getCurrentUser() ? getCurrentUser().name : 'مسؤول الصيانة';

  if (!appData.maintenanceLogs) appData.maintenanceLogs = [];
  appData.maintenanceLogs.unshift({ date: getTodayStr(), incName: inc.name, issue: inc.fault.issue, notes, cost, tech });

  if (cost > 0) {
    if (!appData.expenses) appData.expenses = [];
    appData.expenses.unshift({ id: 'exp_' + Date.now(), date: getTodayStr(), category: `صيانة (${inc.name})`, details: notes, amount: cost, buyer: tech });
  }

  delete inc.fault;
  await saveDB(`✅ تمت صيانة ${inc.name} (${notes}) بتكلفة ${cost} ريال - جاهزة للعمل!`);
  renderAll();

  if (confirm('تمت الصيانة وتسجيل التكلفة! هل تريد إشعار الشركاء في الواتساب بأن الفقاسة جاهزة لاستقبال الأطباق؟')) {
    const msg = `✅ *إشعار جاهزية فقاسة بعد الصيانة*\n🏭 الفقاسة: *${inc.name}*\n🔧 الإصلاح: ${notes}\n💰 تكلفة المواد: ${cost} ريال\n📢 *الماكينة جاهزة الآن لاستقبال الأطباق!*`;
    const baseWa = ['https:/', 'wa.me', ''].join('/');
    window.location.href = baseWa + '?text=' + encodeURIComponent(msg);
  }
}

function getActiveFaultsHtml() {
  const faulty = appData.incubators.filter(i => i.fault);
  if (faulty.length === 0) return '';
  return faulty.map(inc => `
    <div class="card" style="border-right:5px solid var(--danger); background:#fef2f2;">
      <div class="card-title" style="color:var(--danger);"><span>🚨 عطل نشط: ${esc(inc.name)}</span></div>
      <p style="font-size:0.85rem; margin-bottom:8px;"><strong>العطل:</strong> ${esc(inc.fault.issue)} | المُبلّغ: ${esc(inc.fault.reporter)} (${esc(inc.fault.date)})</p>
      <button class="btn btn-primary btn-sm" style="width:auto;" onclick="resolveIncubatorFault(${jsArg(inc.id)})">🔧 تسجيل الإصلاح وإعادة التشغيل</button>
    </div>
  `).join('');
}
