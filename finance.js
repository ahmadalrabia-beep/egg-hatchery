function initFinanceData() {
  if (typeof appData.bankOpeningBalance === 'undefined') appData.bankOpeningBalance = 0;
  if (!appData.partnerAdjustments) appData.partnerAdjustments = [];
  if (!appData.settlements) appData.settlements = [];
}

function getPartnerBalance(partnerName) {
  initFinanceData();
  let balance = 0;

  // 1. الذمم الافتتاحية المسجلة من المدير (موجب = عليه للبنك، سالب = له)
  appData.partnerAdjustments.filter(a => a.partner === partnerName).forEach(a => {
    balance += Number(a.amount) || 0;
  });

  // 2. المبيعات التي استلمها الشريك (تُضاف لعُهدته)
  appData.archive.forEach(item => {
    if (item.salesHistory) {
      item.salesHistory.filter(s => s.seller === partnerName).forEach(s => {
        balance += Number(s.total) || 0;
      });
    }
  });

  // 3. المشتريات التي دفعها الشريك من جيبه (تُخصم من عُهدته)
  if (appData.expenses) {
    appData.expenses.filter(e => e.buyer === partnerName).forEach(e => {
      balance -= Number(e.amount) || 0;
    });
  }

  // 4. التسويات والإيداعات البنكية (موجب = أودع في البنك، سالب = استلم من البنك)
  appData.settlements.filter(st => st.partner === partnerName).forEach(st => {
    balance -= Number(st.amount) || 0;
  });

  return balance;
}

function getCurrentBankBalance() {
  initFinanceData();
  let bank = Number(appData.bankOpeningBalance) || 0;
  appData.settlements.forEach(st => {
    bank += Number(st.amount) || 0;
  });
  return bank;
}

function getAllPartnersNames() {
  const names = new Set();
  appData.users.forEach(u => names.add(u.name));
  if (appData.partnerAdjustments) appData.partnerAdjustments.forEach(a => names.add(a.partner));
  if (appData.expenses) appData.expenses.forEach(e => names.add(e.buyer));
  appData.archive.forEach(item => {
    if (item.salesHistory) item.salesHistory.forEach(s => names.add(s.seller));
  });
  return Array.from(names).filter(n => n && n !== 'غير محدد');
}
