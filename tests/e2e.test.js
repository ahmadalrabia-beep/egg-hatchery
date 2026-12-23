// End-to-end test in real Chrome: owner + partner + outsider, realtime sync, rules enforcement.
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const fs = require('fs');
const path = require('path');
const BASE = 'http://127.0.0.1:8765/egg-hatchery/';
const SHOTS = path.join(__dirname, 'shots');
fs.mkdirSync(SHOTS, { recursive: true });

const fakeSdk = fs.readFileSync(path.join(__dirname, 'rules-eval.js'), 'utf8') + '\n' + fs.readFileSync(path.join(__dirname, 'fake-firebase.js'), 'utf8');
const testConfig = `const FIREBASE_CONFIG = { apiKey: 'test', authDomain: 'x', databaseURL: 'x', projectId: 'x', appId: 'x', messagingSenderId: '1' }; const GOOGLE_CLIENT_ID = 'test-client.apps.googleusercontent.com'; const PUSH_WORKER_URL = 'https://push.test/'; const PUSH_PUBLIC_KEY = 'BNxXCukVDJM0W_GduS6L0XRHD_WWr6vqH8sFF_ZmJoVRePmZPsfvzUmbZD5t9mk9ITlRLzC7y4VR8xMgiqDvl_o';`;
// Fake Google Identity Services: renders a button that returns the tab's next user as the credential
const fakeGis = `window.google = { accounts: { id: {
  initialize(cfg) { this._cb = cfg.callback; window.__gisCfg = cfg; },
  renderButton(el) { const b = document.createElement('button'); b.id = 'fakeGis'; b.textContent = 'Sign in with Google'; b.onclick = () => this._cb({ credential: sessionStorage.getItem('fake_next_user') }); el.appendChild(b); },
  disableAutoSelect() {}
} } };`;
const USERS = {
  owner: { uid: 'u_owner', email: 'owner@gmail.com', displayName: 'أحمد', photoURL: '' },
  partner: { uid: 'u_partner', email: 'ali@gmail.com', displayName: '<img src=x onerror="window.__xss=1">علي', photoURL: '' },
  outsider: { uid: 'u_out', email: 'stranger@gmail.com', displayName: 'غريب', photoURL: '' }
};

let fails = 0, n = 0;
const ok = (c, name) => { n++; console.log((c ? 'PASS ' : 'FAIL ') + name); if (!c) fails++; };
const daysAgo = d => { const x = new Date(); x.setDate(x.getDate() - d); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox'] });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', locale: 'ar-SA', timezoneId: 'Asia/Riyadh' });
  await ctx.route('https://www.gstatic.com/**', r => r.fulfill({ contentType: 'application/javascript', body: r.request().url().includes('app-compat') ? fakeSdk : '' }));
  await ctx.route('https://accounts.google.com/gsi/client', r => r.fulfill({ contentType: 'application/javascript', body: fakeGis }));
  const pushCalls = [];
  await ctx.route('https://push.test/**', r => { if (r.request().method() === 'POST') pushCalls.push({ auth: r.request().headers()['authorization'], body: r.request().postDataJSON() }); r.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Authorization, Content-Type' }, body: '{"ok":true,"sent":1}' }); });
  await ctx.route('**/firebase-config.js', r => r.fulfill({ contentType: 'application/javascript', body: testConfig }));
  await ctx.addInitScript(() => { localStorage.setItem('fake_owner', 'owner@gmail.com'); });
  const errors = [];

  async function openAs(who) {
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push(`[${who}] ${e.message}`));
    page.on('console', m => { if (m.type() === 'error' && !/PERMISSION_DENIED|permission_denied/.test(m.text())) errors.push(`[${who}] console: ${m.text()}`); });
    page.on('dialog', d => { errors.push(`[${who}] native dialog: ${d.message()}`); d.dismiss(); });
    await page.addInitScript(u => { sessionStorage.setItem('fake_next_user', JSON.stringify(u)); }, USERS[who]);
    await page.goto(BASE + 'index.html');
    return page;
  }
  const submitModal = async page => { await page.click('#modalSubmit'); await page.waitForTimeout(150); };
  const noWhatsApp = async page => { if (await page.locator('#cfNo').count()) await page.click('#cfNo'); await page.waitForTimeout(100); };
  const text = (page, sel) => page.locator(sel).innerText();

  // ===== Owner: first sign-in creates the database =====
  const A = await openAs('owner');
  await A.waitForSelector('#screen-login', { state: 'visible' });
  await A.waitForSelector('#fakeGis');
  ok(await A.evaluate(() => window.__gisCfg && window.__gisCfg.client_id === GOOGLE_CLIENT_ID && window.__gisCfg.use_fedcm_for_button === true), 'official Google button initialised with the client ID');
  ok(!(await A.locator('#inAppWarn').isVisible()), 'no in-app-browser warning in a normal browser');
  await A.screenshot({ path: SHOTS + '/01-login.png' });
  await A.click('#fakeGis');
  await A.waitForSelector('#screen-app', { state: 'visible', timeout: 8000 });
  await A.waitForTimeout(500);
  ok((await text(A, '#seasonLabel')).includes('موسم'), 'owner signs in; first season created');
  ok((await A.locator('#batchBird option').count()) === 5, 'default birds created');
  ok((await text(A, '#tasksList')).includes('فعّل الإشعارات'), 'card asks to enable notifications');
  await A.screenshot({ path: SHOTS + '/02-tasks-empty.png' });

  // ===== Add a batch 18 days ago (move task due) =====
  await A.click('#nav-add');
  await A.fill('#batchEggs', '100');
  await A.fill('#batchDate', daysAgo(18));
  await A.locator('#batchEggs').dispatchEvent('input');
  ok(await A.locator('#smartSuggestionBox').isVisible(), 'placement suggestion shown');
  await A.click('#tab-add button[type=submit]');
  await A.waitForTimeout(300);
  ok((await text(A, '#tasksList')).includes('نقل لحاضنة الفقس'), 'move task appears for 18-day chicken batch');

  // ===== Daily check twice (second needs confirmation) =====
  await A.locator('.check-row', { hasText: 'تعبئة خزانات الماء' }).locator('button').click();
  await A.waitForTimeout(200);
  await A.locator('.check-row', { hasText: 'تعبئة خزانات الماء' }).locator('button').click();
  await A.waitForSelector('#cfOk');
  await A.click('#cfOk');
  await A.waitForTimeout(200);
  ok((await A.locator('.check-row', { hasText: 'تعبئة خزانات الماء' }).innerText()).includes('2 مرات'), 'daily check logged twice in one day');

  // ===== Move to hatcher via form =====
  await A.locator('.task-item.move button').click();
  await A.waitForSelector('#modalForm');
  await A.screenshot({ path: SHOTS + '/03-move-form.png' });
  await submitModal(A);
  ok(!(await text(A, '#tasksList')).includes('نقل لحاضنة الفقس'), 'batch moved; move task cleared');

  // ===== Add partner =====
  await A.click('#nav-settings');
  await A.click('text=+ إضافة شريك');
  await A.fill('#mf_email', 'Ali@Gmail.com');
  await A.fill('#mf_name', 'علي');
  await submitModal(A);
  ok((await text(A, '#settingsContent')).includes('ali@gmail.com'), 'partner added to members');

  // ===== Expense by owner =====
  await A.click('#nav-archive');
  // a purchase recorded the old way (free-text category, before this update)
  await A.evaluate(() => createMoney('expenses', { category: 'علف', details: '-', amount: 100 }, 'مصروف قديم'));
  await A.waitForTimeout(300);
  ok((await text(A, '#archiveList')).includes('له على المشروع: 100'), 'owner expense paid personally shows as owed to owner');

  // ===== Feed purchase: type + bags + bag price =====
  await A.click('text=🛒 شراء');
  ok(await A.locator('#mf_feedType').isVisible() && !(await A.locator('#mf_amount').isVisible()), 'feed is the default category: type/bags shown, amount hidden');
  ok((await A.inputValue('#mf_payFrom')) === 'bank_transfer' && (await A.inputValue('#mf_fee')) === '0.58', 'owner defaults to bank transfer with 0.58 fee');
  await A.selectOption('#mf_feedType', { label: 'لاحم (للتربية)' });
  await A.fill('#mf_bags', '10');
  await A.fill('#mf_bagPrice', '52');
  await A.locator('#mf_bagPrice').dispatchEvent('input');
  ok((await A.locator('#mf_bagPrice_hint').innerText()).includes('520'), 'total is calculated from bags × price');
  await submitModal(A);
  await noWhatsApp(A);
  await A.click('text=🛒 شراء');
  await A.selectOption('#mf_feedType', { label: 'مجروش (للصيصان)' });
  await A.fill('#mf_bags', '4');
  await A.fill('#mf_bagPrice', '60');
  await submitModal(A);
  await noWhatsApp(A);
  // maintenance spare part
  await A.click('text=🛒 شراء');
  await A.selectOption('#mf_cat', 'maint');
  ok(await A.locator('#mf_part').isVisible() && !(await A.locator('#mf_feedType').isVisible()), 'maintenance shows part/incubator fields');
  await A.selectOption('#mf_part', { label: 'مروحة' });
  await A.fill('#mf_amount', '75');
  await submitModal(A);
  await noWhatsApp(A);
  await A.waitForTimeout(300); const costs = await text(A, '.cost-card');
  ok(costs.includes('أعلاف') && costs.includes('14 كيس'), 'cost report: feed bags counted (14)');
  ok(costs.includes('لاحم (للتربية)') && costs.includes('520') && costs.includes('مجروش (للصيصان)') && costs.includes('240'), 'cost report: per feed type');
  ok(costs.includes('مروحة') && costs.includes('75'), 'cost report: maintenance by part');
  ok(costs.includes('رسوم تحويل بنكية') && costs.includes('1.74'), 'cost report: transfer fees (3 × 0.58)');
  ok(costs.includes('860'), 'old free-text "علف" purchase counted under feed (760 + 100)');

  // ===== Add a new feed type from settings =====
  await A.click('#nav-settings');
  await A.locator('.card', { hasText: 'أنواع الأعلاف وقطع الغيار' }).locator('text=+ إضافة').first().click();
  await A.fill('#mf_name', 'علف بادئ');
  await submitModal(A);
  await A.waitForTimeout(200);
  await A.click('#nav-archive');
  await A.click('text=🛒 شراء');
  ok((await A.locator('#mf_feedType option').allInnerTexts()).includes('علف بادئ'), 'new feed type appears in the purchase form');
  ok(await A.evaluate(() => expenseFeedType({ category: 'علف', details: '-' }) === 'غير محدد' && expenseFeedType({ category: 'علف لاحم', details: '' }) === 'لاحم (للتربية)'), 'old purchases matched to feed type by a distinctive word only');
  await A.click('.modal-x');

  // ===== Outsider is refused =====
  const C = await openAs('outsider');
  await C.click('.btn-google');
  await C.waitForSelector('#screen-denied', { state: 'visible', timeout: 8000 });
  ok((await text(C, '#deniedEmail')) === 'stranger@gmail.com', 'outsider sees "not a partner" screen');
  const leak = await C.evaluate(() => firebase.database().ref('sales').once('value').then(() => 'read', e => e.code));
  ok(leak === 'PERMISSION_DENIED', 'outsider cannot read data even from the console');
  await C.screenshot({ path: SHOTS + '/04-denied.png' });

  // ===== Partner signs in; realtime sale reaches owner =====
  const B = await openAs('partner');
  await B.click('.btn-google');
  await B.waitForSelector('#screen-app', { state: 'visible', timeout: 8000 });
  await B.waitForTimeout(400);
  ok(true, 'partner signs in after being added');
  await A.evaluate(() => { window.__beeps = 0; playAlertBeep = () => { window.__beeps++; }; });
  await B.bringToFront();
  await B.click('#nav-archive');
  await B.click('text=💵 بيع');
  await B.fill('#mf_bird', 'بط');
  await B.fill('#mf_qty', '10');
  await B.fill('#mf_price', '5');
  await submitModal(B);
  await noWhatsApp(B);
  await A.waitForTimeout(400);
  ok((await text(A, '#archiveList')).includes('بيده للمشروع: 50'), 'owner sees partner sale instantly (no reload)');
  ok((await text(A, '#recentLogsList')).includes('بيع'), 'owner sees partner action in activity log');
  ok((await A.evaluate(() => window.__beeps)) >= 1, 'owner is alerted while the app is in the background');
  ok((await A.locator('#activityBanner').innerText()).includes('بيع'), 'in-app banner shows the partner action itself');
  ok((await text(A, '#recentLogsList')).includes('فتح البرنامج'), 'partner opening the app appears in the activity log');
  ok(pushCalls.some(c => c.auth === 'Bearer fake-id-token-u_partner' && /^[-A-Za-z0-9_]{10,40}$/.test(c.body.logId || '')), 'partner action is sent to the push server with his sign-in token and the log id');
  ok(!(await A.evaluate(() => window.__xss)) && !(await B.evaluate(() => window.__xss)), 'malicious name is not executed');

  // ===== Tampering from partner console =====
  const t1 = await B.evaluate(() => firebase.database().ref('sales/hack').set({ birdName: 'x', qty: 1, unitPrice: 1, total: 99999, seasonId: S.meta.seasonId, date: '2026-01-01', by: 'u_owner', byName: 'أحمد', at: firebase.database.ServerValue.TIMESTAMP }).then(() => 'ok', e => e.code));
  ok(t1 === 'PERMISSION_DENIED', 'partner cannot record a sale in owner name');
  const t2 = await B.evaluate(() => firebase.database().ref('logs').remove().then(() => 'ok', e => e.code));
  ok(t2 === 'PERMISSION_DENIED', 'partner cannot wipe the activity log');
  const t3 = await B.evaluate(() => { const id = Object.keys(S.expenses)[0]; return firebase.database().ref('expenses/' + id + '/amount').set(1).then(() => 'ok', e => e.code); });
  ok(t3 === 'PERMISSION_DENIED', 'partner cannot change owner expense amount');

  // ===== Owner voids the partner sale =====
  await A.locator('.money-row', { hasText: 'بط' }).locator('text=إلغاء').first().click();
  await A.fill('#mf_reason', 'تجربة');
  await submitModal(A);
  await B.waitForTimeout(300);
  ok(!(await text(B, '#archiveList')).includes('بيده للمشروع: 50'), 'voided sale removed from balances on partner screen');

  // ===== Bank flow: opening balance, backdated purchase, partner cash, deposit with fee =====
  await A.click('text=🏦 الرصيد الافتتاحي');
  await A.fill('#mf_v', '5000');
  await submitModal(A);
  await A.waitForTimeout(200);
  ok((await text(A, '#archiveList')).includes('البنك: 5,000'), 'opening bank balance set (earlier same-day purchases are inside it)');
  await A.click('text=🛒 شراء');
  await A.selectOption('#mf_cat', 'other');
  await A.fill('#mf_details', 'نشارة');
  await A.fill('#mf_amount', '300');
  await submitModal(A); await noWhatsApp(A);
  ok((await text(A, '#archiveList')).includes('البنك: 4,699.42'), 'bank transfer purchase deducts amount + 0.58 fee');
  await A.click('text=🛒 شراء');
  await A.selectOption('#mf_feedType', { label: 'بياض (للأمهات)' });
  await A.fill('#mf_bags', '20');
  await A.fill('#mf_bagPrice', '50');
  await A.fill('#mf_date', daysAgo(5));
  await submitModal(A); await noWhatsApp(A);
  ok((await text(A, '#archiveList')).includes('البنك: 4,699.42') && (await text(A, '.cost-card')).includes('بياض (للأمهات)'), 'backdated purchase counted in costs but not deducted from bank twice');
  // partner: sale received by transfer, purchase from his cash, deposit with fee
  await B.click('text=💵 بيع');
  await B.fill('#mf_bird', 'بط'); await B.fill('#mf_qty', '20'); await B.fill('#mf_price', '10');
  await B.selectOption('#mf_recv', 'transfer');
  await submitModal(B); await noWhatsApp(B);
  await B.click('text=🛒 شراء');
  await B.selectOption('#mf_cat', 'meds'); await B.fill('#mf_amount', '50');
  ok((await B.inputValue('#mf_payFrom')) === 'custody', 'partner holding sales cash defaults to paying from it');
  await submitModal(B); await noWhatsApp(B);
  await B.click('text=💰 إيداع في البنك');
  await B.fill('#mf_amount', '100');
  ok((await B.inputValue('#mf_fee')) === '0.58', 'deposit form pre-fills the 0.58 fee');
  await submitModal(B); await noWhatsApp(B);
  await A.waitForTimeout(400);
  const fin = await text(A, '#archiveList');
  ok(fin.includes('بيده للمشروع: 49.42'), 'partner holds 200 − 50 − 100 − 0.58 = 49.42');
  ok(fin.includes('البنك: 4,799.42'), 'bank increased by the 100 deposit');
  // statements + reconciliation
  await A.click('text=🏦 كشف البنك');
  await A.fill('#realBal', '4799.42');
  ok((await text(A, '#reconcileOut')).includes('مطابق'), 'bank reconciliation matches');
  await A.fill('#realBal', '4790');
  ok((await text(A, '#reconcileOut')).includes('9.42'), 'reconciliation shows the difference');
  ok((await text(A, '#modal')).includes('قبل الرصيد الافتتاحي'), 'statement marks movements included in the opening balance');
  await A.waitForTimeout(600); await A.screenshot({ path: SHOTS + '/09-bank-statement.png' }); await A.locator('#modal .modal-box').evaluate(e => e.scrollTop = 400); await A.waitForTimeout(300); await A.screenshot({ path: SHOTS + '/10-bank-statement-rows.png' });
  await A.click('.modal-x');
  await A.locator('.row-between', { hasText: 'علي' }).locator('button[title="كشف"]').click();
  const cs = await text(A, '#modal');
  ok(cs.includes('تحويل لحسابه') && cs.includes('رسوم تحويل الإيداع') && cs.includes('49.42'), 'custody statement lists sale, purchase, deposit and fee');
  await A.click('.modal-x');

  // ===== Hatch a 21-day batch, then over-sell is blocked =====
  await A.click('#nav-add');
  await A.fill('#batchEggs', '60');
  await A.fill('#batchDate', daysAgo(21));
  await A.click('#tab-add button[type=submit]');
  await A.waitForTimeout(300);
  await A.locator('.task-item.hatch button').first().click();
  await A.fill('#mf_hatched', '45');
  await submitModal(A);
  await A.click('#nav-archive');
  ok((await text(A, '#archiveList')).includes('فقس 75%'), 'hatch rate computed from set eggs');
  await A.locator('.card', { hasText: 'المتبقي: 45' }).locator('text=⚠️ نفوق').click();
  await A.fill('#mf_qty', '5');
  await submitModal(A);
  await A.locator('.card', { hasText: 'المتبقي: 40' }).locator('text=💰 بيع').click();
  await A.fill('#mf_qty', '41');
  await A.fill('#mf_price', '3');
  await A.click('#modalSubmit');
  await A.waitForTimeout(150);
  ok((await text(A, '#modalError')).includes('40'), 'cannot sell more chicks than remain after mortality');
  await A.click('.modal-x');
  await A.screenshot({ path: SHOTS + '/05-records.png', fullPage: true });

  // ===== Daily backup exists =====
  await A.waitForTimeout(4500);
  const hasBackup = await A.evaluate(() => firebase.database().ref('backups').once('value').then(s => Object.keys(s.val() || {}).length));
  ok(hasBackup === 1, 'automatic daily backup was taken');

  // ===== Season close carries balances and stock =====
  await A.click('#nav-settings');
  await A.click('text=إغلاق الموسم وبدء موسم جديد');
  await A.fill('#mf_newName', 'موسم الاختبار');
  await A.fill('#mf_confirm', 'إغلاق');
  await submitModal(A);
  await A.waitForTimeout(400);
  ok((await text(A, '#seasonLabel')) === 'موسم الاختبار', 'new season started');
  await A.click('#nav-archive');
  const rec = await text(A, '#archiveList');
  ok(rec.includes('له على المشروع: 100') && rec.includes('بيده للمشروع: 49.42') && rec.includes('مرحّل من'), 'balances and unsold chicks carried to new season');
  const season = await A.evaluate(() => Object.values(S.seasons)[0]);
  ok(season.costByCat && season.costByCat.feed === 1860 && season.costByCat.maint === 75, 'closed season keeps feed and maintenance totals');
  ok(await A.evaluate(() => getPastSeasonsHtml().includes('أعلاف 1,860')), 'past season shows feed cost');

  // ===== Sale with goodwill discount (100 × 4 but 350 received) =====
  await A.click('#nav-archive');
  await A.click('text=💵 بيع');
  await A.fill('#mf_bird', 'دجاج');
  await A.fill('#mf_qty', '100');
  await A.fill('#mf_price', '4');
  ok((await A.inputValue('#mf_received')) === '400', 'received amount pre-fills with quantity × price');
  await A.fill('#mf_received', '350');
  ok((await A.locator('#mf_received_hint').innerText()).includes('خصم (تسامح): 50'), 'form shows the 50 riyal discount');
  await submitModal(A); await noWhatsApp(A);
  const sl = await A.evaluate(() => Object.values(S.sales).find(x => x.qty === 100 && !x.voided));
  ok(sl && sl.total === 350 && sl.discount === 50 && sl.unitPrice === 4, 'sale stored as 350 received with 50 discount');
  const arch = await text(A, '#archiveList');
  ok(arch.includes('خصم 50') && arch.includes('خصومات التسامح'), 'sales list and summary show the discount');
  // no unit price: only total received
  await A.click('text=💵 بيع');
  await A.fill('#mf_bird', 'دجاج'); await A.fill('#mf_qty', '30'); await A.fill('#mf_received', '100');
  ok((await A.locator('#mf_received_hint').innerText()).includes('3.33'), 'without a price, average price per chick is shown');
  await submitModal(A); await noWhatsApp(A);
  ok(await A.evaluate(() => Object.values(S.sales).some(x => x.qty === 30 && x.total === 100 && !x.discount)), 'sale with total only is stored without a discount');

  // ===== Removing partner revokes access live =====
  await A.click('#nav-settings');
  await A.locator('.money-row', { hasText: 'ali@gmail.com' }).locator('text=إزالة').click();
  await A.click('#cfOk');
  await B.waitForTimeout(500);
  ok(await B.locator('#screen-denied').isVisible(), 'removed partner is locked out immediately');

  // ===== Restore a backup =====
  await A.evaluate(() => firebase.database().ref('birds').remove().then(() => 'ok', e => e.code + ' ' + e.message));
  await A.waitForTimeout(300);
  ok((await A.locator('#batchBird option').count()) === 0, '(simulated accident: birds deleted)');
  await A.click('text=📂 النسخ التلقائية والاستعادة');
  await A.waitForSelector('text=استعادة');
  await A.locator('#modal button', { hasText: 'استعادة' }).first().click();
  await A.waitForSelector('#cfOk');
  await A.click('#cfOk');
  await A.waitForTimeout(400);
  ok((await A.locator('#batchBird option').count()) === 5, 'birds restored from automatic backup');

  await A.click('#nav-tasks');
  await A.screenshot({ path: SHOTS + '/06-tasks.png', fullPage: true });
  await A.click('#nav-incubators');
  await A.screenshot({ path: SHOTS + '/07-incubators.png', fullPage: true });

  // ===== Opened from inside WhatsApp, and Google script unavailable =====
  const ctx2 = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', userAgent: 'Mozilla/5.0 (Linux; Android 14; SM-S911B; wv) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36 WhatsApp/2.24' });
  await ctx2.route('https://www.gstatic.com/**', r => r.fulfill({ contentType: 'application/javascript', body: r.request().url().includes('app-compat') ? fakeSdk : '' }));
  await ctx2.route('https://accounts.google.com/**', r => r.abort());
  await ctx2.route('**/firebase-config.js', r => r.fulfill({ contentType: 'application/javascript', body: testConfig }));
  const W = await ctx2.newPage();
  W.on('pageerror', e => errors.push('[whatsapp] ' + e.message));
  await W.goto(BASE + 'index.html');
  await W.waitForSelector('#screen-login', { state: 'visible' });
  await W.waitForTimeout(500);
  ok((await W.locator('#inAppWarn').innerText()).includes('واتساب'), 'warning shown when opened inside WhatsApp');
  ok(await W.evaluate(() => document.getElementById('fallbackLogin').classList.contains('primary')), 'falls back to the Firebase button if Google script cannot load');
  await W.screenshot({ path: SHOTS + '/08-whatsapp-login.png' });
  await ctx2.close();

  const denied = await A.evaluate(() => window.__fakeLog);
  console.log('\nRule denials seen by owner page:', denied.length ? denied : 'none');
  ok(errors.length === 0, 'no JavaScript errors or native alert/prompt dialogs' + (errors.length ? ':\n  ' + errors.join('\n  ') : ''));

  await browser.close();
  console.log(fails ? `\n${fails}/${n} FAILED` : `\nALL ${n} PASSED`);
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error('CRASH', e); process.exit(2); });
