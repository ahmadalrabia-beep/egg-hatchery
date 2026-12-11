function initFinanceData() {
  if (typeof appData.bankOpeningBalance === 'undefined') appData.bankOpeningBalance = 0;
  if (!appData.partnerAdjustments) appData.partnerAdjustments = [];
  if (!appData.settlements) appData.settlements = [];
  if (!appData.generalSales) appData.generalSales = [];
}

function getPartnerBalance(partnerName) {
  initFinanceData();
  let balance = 0;

  appData.partnerAdjustments.filter(a => a.partner === partnerName).forEach(a => {
    balance += Number(a.amount) || 0;
  });

  appData.archive.forEach(item => {
    if (item.salesHistory) {
      item.salesHistory.filter(s => s.seller === partnerName).forEach(s => {
        balance += Number(s.total) || 0;
      });
    }
  });

  appData.generalSales.filter(gs => gs.seller === partnerName).forEach(gs => {
    balance += Number(gs.total) || 0;
  });

  if (appData.expenses) {
    appData.expenses.filter(e => e.buyer === partnerName).forEach(e => {
      balance -= Number(e.amount) || 0;
    });
  }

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
  initFinanceData();
  const names = new Set();
  appData.users.forEach(u => names.add(u.name));
  appData.partnerAdjustments.forEach(a => names.add(a.partner));
  appData.generalSales.forEach(gs => names.add(gs.seller));
  if (appData.expenses) appData.expenses.forEach(e => names.add(e.buyer));
  appData.archive.forEach(item => {
    if (item.salesHistory) item.salesHistory.forEach(s => names.add(s.seller));
  });
  return Array.from(names).filter(n => n && n !== 'غير محدد');
}
