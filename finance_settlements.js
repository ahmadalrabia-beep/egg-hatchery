async function adminRecordSettlement() {
  if (!checkManagerPin()) return;
  initFinanceData();
  const partner = prompt('اكتب اسم الشريك الذي أودع المبلغ في البنك (أو استلم مستحقاته):');
  if (!partner) return;
  // خطأ إملائي في الاسم كان يُنشئ "شريكاً" جديداً ويترك رصيد الشريك الحقيقي دون تسوية
  if (!getAllPartnersNames().includes(partner.trim())) return alert(`لا يوجد شريك مسجل باسم (${partner.trim()}).\nالشركاء: ${getAllPartnersNames().join('، ')}`);

  const currentBal = getPartnerBalance(partner.trim());
  const amount = Number(prompt(`الرصيد الحالي على (${partner}): ${currentBal} ريال.\nأدخل مبلغ الإيداع في البنك بالموجب (أو ما استلمه الشريك من البنك بالسالب):`, currentBal));
  if (!amount) return;

  appData.settlements.push({
    id: 'stl_' + Date.now(),
    partner: partner.trim(),
    amount: amount,
    date: getTodayStr(),
    approvedBy: getCurrentUser() ? getCurrentUser().name : 'المدير'
  });

  await saveDB(`اعتماد تسوية بنكية للشريك (${partner}) بمبلغ ${amount} ريال`);
  renderAll();

  if (confirm('تم اعتماد التسوية وتحديث رصيد البنك! هل تريد إرسال إشعار التسوية لمجموعة الواتساب؟')) {
    const msg = `🏦 *إشعار تسوية وإيداع بنكي*\n📅 التاريخ: ${getTodayStr()}\n👤 الشريك: *${partner}*\n💵 المبلغ المودع: *${amount} ريال*\n📊 المتبقي في ذمته: *${getPartnerBalance(partner.trim())} ريال*\n💰 رصيد البنك الحالي: *${getCurrentBankBalance()} ريال*`;
    const baseWa = ['https:/', 'wa.me', ''].join('/');
    window.location.href = baseWa + '?text=' + encodeURIComponent(msg);
  }
}

async function recordGeneralSale() {
  const birdName = prompt('نوع الطيور المباعة من المخزون السابق (مثال: بط مسكوفي / دجاج):', 'بط مسكوفي');
  if (!birdName) return;

  const qty = Number(prompt('الكمية المباعة (بالعدد):', '1')) || 0;
  if (qty <= 0) return alert('الرجاء إدخال كمية صحيحة!');

  const unitPrice = Number(prompt('سعر الحبة الواحدة (بالريال):', '30')) || 0;
  const saleTotal = qty * unitPrice;
  const buyer = prompt('اسم المشتري (اختياري):', '') || 'عميل نقدي';
  const seller = getCurrentUser() ? getCurrentUser().name : 'غير محدد';

  if (!appData.generalSales) appData.generalSales = [];
  appData.generalSales.unshift({
    id: 'gs_' + Date.now(),
    date: getTodayStr(),
    birdName: birdName.trim(),
    qty: qty,
    unitPrice: unitPrice,
    total: saleTotal,
    buyer: buyer,
    seller: seller
  });

  await saveDB(`💰 بيع مخزون سابق: ${qty} (${birdName}) بمبلغ ${saleTotal} ريال`);
  renderAll();

  if (confirm('تم تسجيل البيع وإضافته لعُهدتك! هل تريد إرسال الإشعار لمجموعة الواتساب الآن؟')) {
    const msg = `💰 *إشعار مبيعات (مخزون سابق)*\n📅 التاريخ: ${getTodayStr()}\n👤 البائع: *${seller}*\n🦆 الصنف: ${birdName}\n📦 الكمية: *${qty}* (سعر الحبة: ${unitPrice} ريال)\n💵 الإجمالي: *${saleTotal} ريال*\n🤝 المشتري: ${buyer}`;
    const baseWa = ['https:/', 'wa.me', ''].join('/');
    window.location.href = baseWa + '?text=' + encodeURIComponent(msg);
  }
}
