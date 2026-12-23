// Tests database.rules.json against attack and normal-use scenarios.
const fs = require('fs');
const R = require('./rules-eval.js');
const raw = fs.readFileSync(process.argv[2], 'utf8').replace(/auth\.token\.email\.toLowerCase\(\) == '[^']*'/, "auth.token.email.toLowerCase() == 'owner@gmail.com'");
const rules = JSON.parse(raw).rules;

const user = (uid, email, verified = true) => ({ uid, token: { email, email_verified: verified } });
const OWNER = user('u_owner', 'Owner@Gmail.com');
const PARTNER = user('u_partner', 'ali.partner@gmail.com');
const OUT = user('u_out', 'hacker@gmail.com');
const UNVER = user('u_unv', 'owner@gmail.com', false);
const ANON = null;

let root = null, now = 1000000, fails = 0, n = 0;
function W(auth, updates, expectOk, name) {
  now += 1000;
  const r = R.checkWrite(rules, root, updates, auth, now);
  n++;
  if (r.ok !== expectOk) { fails++; console.log(`FAIL ${name} (expected ${expectOk ? 'allow' : 'deny'}; ${r.reason || 'allowed'})`); }
  else console.log(`PASS ${name}`);
  if (r.ok) root = r.newRoot;
}
function RD(auth, path, expectOk, name) {
  const ok = R.canRead(rules, root, path, auth, now);
  n++;
  if (ok !== expectOk) { fails++; console.log(`FAIL ${name}`); } else console.log(`PASS ${name}`);
}
const TS = { '.sv': 'timestamp' };
const key = e => e.toLowerCase().replace(/\./g, ',');

// --- bootstrap ---
W(OUT, { ['members/' + key('hacker@gmail.com')]: { email: 'hacker@gmail.com', name: 'x', addedAt: TS, addedBy: 'u_out', uid: 'u_out' } }, false, 'stranger cannot make himself first member');
W(UNVER, { ['members/' + key('owner@gmail.com')]: { email: 'owner@gmail.com', name: 'x', addedAt: TS, addedBy: 'u_unv', uid: 'u_unv' } }, false, 'unverified email cannot bootstrap');
W(OWNER, { ['members/' + key('owner@gmail.com')]: { email: 'owner@gmail.com', name: 'Ahmad', addedAt: TS, addedBy: 'u_owner', uid: 'u_owner' } }, true, 'owner bootstraps member list');
W(OUT, { ['members/' + key('hacker@gmail.com')]: { email: 'hacker@gmail.com', name: 'x', addedAt: TS, addedBy: 'u_out' } }, false, 'stranger cannot add himself after bootstrap');

// --- reads ---
RD(ANON, 'members', false, 'anonymous cannot read');
RD(OUT, 'sales', false, 'stranger cannot read sales');
RD(OUT, '', false, 'stranger cannot read root');
RD(OWNER, 'members', true, 'member reads members');
RD(OWNER, '', false, 'even members cannot read the whole root at once');

// --- members ---
W(OWNER, { ['members/' + key('ali.partner@gmail.com')]: { email: 'ali.partner@gmail.com', name: 'Ali', addedAt: TS, addedBy: 'u_owner' } }, true, 'member adds partner');
W(OWNER, { ['members/' + key('x@gmail.com')]: { email: 'X@gmail.com', name: 'X', addedAt: TS, addedBy: 'u_owner' } }, false, 'member key must match lowercase email');
W(OWNER, { ['members/' + key('ali.partner@gmail.com') + '/uid']: 'u_owner' }, false, 'cannot set another member uid');
W(PARTNER, { ['members/' + key('ali.partner@gmail.com') + '/uid']: 'u_partner' }, true, 'partner registers own uid');
W(PARTNER, { ['members/' + key('ali.partner@gmail.com')]: null }, false, 'member cannot remove himself (no lock-out)');
W(PARTNER, { ['members/' + key('ali.partner@gmail.com') + '/isAdmin']: true }, false, 'unknown member fields rejected');

// --- profiles ---
W(PARTNER, { 'profiles/u_partner': { name: 'علي', email: 'ali.partner@gmail.com', photo: '', lastSeen: TS } }, true, 'partner writes own profile');
W(PARTNER, { 'profiles/u_owner/name': 'hacked' }, false, 'partner cannot edit another profile');
W(PARTNER, { 'profiles/u_partner/email': 'owner@gmail.com' }, false, 'profile email must be own');

// --- generic data ---
W(OWNER, { meta: { seasonId: 's1', seasonName: 'موسم 2026', seasonStart: '2026-12-20', bankOpeningBalance: 0 } }, true, 'member creates meta');
W(PARTNER, { 'batches/b1': { birdId: 'chicken', incubatorId: 'i1', shelf: 1, eggCount: 100, startDate: '2026-12-01' } }, true, 'partner adds batch');
W(OUT, { 'batches/b2': { birdId: 'x' } }, false, 'stranger cannot add batch');
W(ANON, { 'batches/b1': null }, false, 'anonymous cannot delete batch');
W(OWNER, { '': null }, false, 'nobody can wipe the whole database');

// --- money ---
const sale = (by, extra = {}) => ({ birdName: 'بط', qty: 10, unitPrice: 5, total: 50, buyer: 'عميل', seasonId: 's1', date: '2026-12-20', by, byName: 'n', at: TS, ...extra });
W(PARTNER, { 'sales/s1': sale('u_partner') }, true, 'partner records own sale');
W(PARTNER, { 'sales/s2': sale('u_owner') }, false, 'cannot record a sale in another partner name');
W(PARTNER, { 'sales/s3': { ...sale('u_partner'), at: 5 } }, false, 'sale timestamp must be server time');
W(PARTNER, { 'sales/s4': sale('u_partner', { hidden: 1 }) }, false, 'unknown sale fields rejected');
W(PARTNER, { 'sales/s5': { ...sale('u_partner'), date: '20-12-2026' } }, false, 'sale date format enforced');
W(OWNER, { 'sales/s1/total': 5 }, false, 'cannot change sale amount');
W(PARTNER, { 'sales/s1/total': 5 }, false, 'even the seller cannot change the amount');
W(OWNER, { 'sales/s1': null }, false, 'cannot delete a sale');
W(OWNER, { sales: null }, false, 'cannot delete all sales');
W(OWNER, { 'sales/s1/voided': true, 'sales/s1/voidedBy': 'u_partner', 'sales/s1/voidedByName': 'x', 'sales/s1/voidedAt': TS, 'sales/s1/voidReason': 'x' }, false, 'cannot void in someone else name');
W(OWNER, { 'sales/s1/voided': true, 'sales/s1/voidedBy': 'u_owner', 'sales/s1/voidedByName': 'Ahmad', 'sales/s1/voidedAt': TS, 'sales/s1/voidReason': 'خطأ', 'sales/s1/total': 0 }, false, 'void cannot also change amount');
W(OWNER, { 'sales/s1/voided': true, 'sales/s1/voidedBy': 'u_owner', 'sales/s1/voidedByName': 'Ahmad', 'sales/s1/voidedAt': TS, 'sales/s1/voidReason': 'خطأ' }, true, 'member voids a sale with reason');
W(PARTNER, { 'sales/s1/voided': null }, false, 'cannot un-void');
W(PARTNER, { 'sales/s1/voidReason': 'changed' }, false, 'cannot edit a voided record');
W(OWNER, { 'expenses/e1': { category: 'علف', details: '-', amount: 100, seasonId: 's1', date: '2026-12-20', by: 'u_owner', byName: 'Ahmad', at: TS } }, true, 'member records expense');
W(OWNER, { 'expenses/e1/amount': 1 }, false, 'cannot change expense amount');
W(OWNER, { 'expenses/e2': { cat: 'feed', category: 'أعلاف', feedType: 'لاحم (للتربية)', bags: 10, bagPrice: 52, details: '-', amount: 520, seasonId: 's1', date: '2026-12-20', by: 'u_owner', byName: 'Ahmad', at: TS } }, true, 'feed purchase with type, bags and price');
W(OWNER, { 'expenses/e3': { cat: 'maint', category: 'صيانة وقطع غيار', part: 'مروحة', incubatorId: 'i1', incName: 'فقاسة 1', details: '-', amount: 80, seasonId: 's1', date: '2026-12-20', by: 'u_owner', byName: 'Ahmad', at: TS } }, true, 'maintenance purchase with part and incubator');
W(OWNER, { 'expenses/e4': { cat: 'gifts', category: 'x', details: '-', amount: 5, seasonId: 's1', date: '2026-12-20', by: 'u_owner', byName: 'Ahmad', at: TS } }, false, 'unknown expense category rejected');
W(OWNER, { 'expenses/e2/bags': 1 }, false, 'cannot change number of bags after recording');
W(OWNER, { 'expenses/e5': { cat: 'feed', category: 'أعلاف', feedType: 'بياض', bags: 5, bagPrice: 50, payFrom: 'bank_transfer', fee: 0.58, details: '-', amount: 250, seasonId: 's1', date: '2026-12-15', by: 'u_owner', byName: 'Ahmad', at: TS } }, true, 'backdated bank-transfer purchase with fee');
W(OWNER, { 'expenses/e5/fee': 0 }, false, 'cannot change the fee after recording');
W(OWNER, { 'expenses/e6': { cat: 'other', category: 'x', payFrom: 'friend', details: '-', amount: 5, seasonId: 's1', date: '2026-12-20', by: 'u_owner', byName: 'Ahmad', at: TS } }, false, 'unknown payment source rejected');
W(OWNER, { 'sales/s10': { birdName: 'بط', qty: 100, unitPrice: 4, total: 350, discount: 50, buyer: 'x', recvVia: 'cash', seasonId: 's1', date: '2026-12-20', by: 'u_owner', byName: 'n', at: TS } }, true, 'sale with a goodwill discount');
W(OWNER, { 'sales/s10/discount': 0 }, false, 'cannot change the discount afterwards');
W(OWNER, { 'sales/s11': { birdName: 'بط', qty: 1, unitPrice: 4, total: 9, discount: -5, buyer: 'x', recvVia: 'cash', seasonId: 's1', date: '2026-12-20', by: 'u_owner', byName: 'n', at: TS } }, false, 'negative discount rejected');
W(OWNER, { 'sales/s9': { birdName: 'بط', qty: 2, unitPrice: 5, total: 10, buyer: 'x', recvVia: 'transfer', seasonId: 's1', date: '2026-12-20', by: 'u_owner', byName: 'n', at: TS } }, true, 'sale received by transfer');
W(PARTNER, { 'catalog/feedTypes/x': { name: 'علف جديد', order: 4 } }, true, 'member adds a feed type');
W(OUT, { 'catalog/feedTypes/y': { name: 'x', order: 5 } }, false, 'stranger cannot change the lists');
W(OWNER, { 'settlements/t1': { partnerUid: 'u_partner', partnerName: 'علي', amount: 50, note: '', seasonId: 's1', date: '2026-12-20', by: 'u_owner', byName: 'Ahmad', at: TS } }, true, 'member records settlement for partner');
W(OWNER, { 'settlements/t1/partnerUid': 'u_owner' }, false, 'cannot move settlement to another partner');
W(PARTNER, { 'settlements/t2': { partnerUid: 'u_partner', partnerName: 'علي', amount: 100, fee: 0.58, note: '', seasonId: 's1', date: '2026-12-20', by: 'u_partner', byName: 'علي', at: TS } }, true, 'deposit with transfer fee');

// --- logs ---
W(PARTNER, { 'logs/l1': { uid: 'u_partner', name: 'علي', action: 'شيء', at: TS } }, true, 'partner writes log');
W(PARTNER, { 'logs/l2': { uid: 'u_owner', name: 'Ahmad', action: 'fake', at: TS } }, false, 'cannot forge log as another partner');
W(PARTNER, { 'logs/l3': { uid: 'u_partner', name: 'x', action: 'back-dated', at: 1 } }, false, 'cannot back-date a log');
W(OWNER, { 'logs/l1/action': 'edited' }, false, 'cannot edit a log');
W(OWNER, { 'logs/l1': null }, false, 'cannot delete a log');
W(OWNER, { logs: null }, false, 'cannot wipe the log');

// --- backups ---
W(OWNER, { 'backups/2026-12-20': { at: TS, by: 'u_owner', byName: 'Ahmad', size: 2, data: '{}' } }, true, 'member creates daily backup');
W(PARTNER, { 'backups/2026-12-20': { at: TS, by: 'u_partner', byName: 'x', size: 2, data: '{}' } }, false, 'cannot overwrite a backup');
W(OWNER, { 'backups/2026-12-20': null }, false, 'cannot delete a backup');
W(OWNER, { 'backups/hello': { at: TS, by: 'u_owner', data: '{}' } }, false, 'backup key must be a date');

// --- season close (multi-path) ---
W(OWNER, {
  'seasons/s1': { name: 'موسم 2026', netProfit: 0 }, 'meta/seasonId': 's2', 'meta/seasonName': 'موسم 2027',
  'adjustments/a1': { partnerUid: 'u_partner', partnerName: 'علي', amount: -50, note: 'مرحّل', seasonId: 's2', date: '2026-12-20', by: 'u_owner', byName: 'Ahmad', at: TS },
  'lots/L1': { birdName: 'بط', hatched: 5, seasonId: 's2', carriedFrom: 'موسم 2026' }
}, true, 'season close multi-path update');

// --- push subscriptions ---
const sub = { endpoint: 'https://fcm.googleapis.com/fcm/send/abc', p256dh: 'BKx', auth: 'xyz', at: TS, device: 'SM-A' };
W(OWNER, { 'pushSubs/u_owner/d1': sub }, true, 'member registers own phone for notifications');
W(OWNER, { 'pushSubs/u_partner/d2': sub }, false, 'cannot register a phone in another partner name');
W(OWNER, { 'pushSubs/u_owner/d3': { ...sub, endpoint: 'https://evil.example.com/x' } }, false, 'only official push services allowed as address');
W(OUT, { 'pushSubs/u_out/d4': sub }, false, 'stranger cannot register for notifications');
RD(OUT, 'pushSubs', false, 'stranger cannot read phone subscriptions');

// --- removing a member revokes access ---
W(OWNER, { ['members/' + key('ali.partner@gmail.com')]: null }, true, 'member removes partner');
RD(PARTNER, 'sales', false, 'removed partner loses read access');
W(PARTNER, { 'batches/b9': { birdId: 'x' } }, false, 'removed partner loses write access');

console.log(fails ? `\n${fails}/${n} FAILED` : `\nALL ${n} PASSED`);
process.exit(fails ? 1 : 0);
