// إعدادات Firebase للتطبيق (من: إعدادات المشروع ← تطبيقاتك ← تطبيق الويب)
// هذه القيم ليست سرية؛ الحماية الفعلية في قواعد قاعدة البيانات (database.rules.json)
const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyDOVR1_Jgj6OcIPH-BCUbFrk1GKcc89g4k',
  authDomain: 'egg-hatchery-2aff2.firebaseapp.com',
  databaseURL: 'https://egg-hatchery-2aff2-default-rtdb.europe-west1.firebasedatabase.app',
  projectId: 'egg-hatchery-2aff2',
  storageBucket: 'egg-hatchery-2aff2.firebasestorage.app',
  messagingSenderId: '1061784112631',
  appId: '1:1061784112631:web:dd6f0347faaddac1ea32f2'
};

// معرّف عميل Google للويب (من: Google Cloud Console ← APIs & Services ← Credentials ← OAuth 2.0 Client IDs
// ← "Web client (auto created by Google Service)"). يجب إضافة https://ahmadalrabia-beep.github.io
// في "Authorized JavaScript origins" لنفس المعرّف.
const GOOGLE_CLIENT_ID = '1061784112631-bdq3qe9l692k90spfg9p8p6242n0h81o.apps.googleusercontent.com';

// خادم الإشعارات (Cloudflare Worker) والمفتاح العام للإشعارات (ليس سرياً)
const PUSH_WORKER_URL = 'https://egg-hatchery-push.ahmadalrabia.workers.dev/';
const PUSH_PUBLIC_KEY = 'BNxXCukVDJM0W_GduS6L0XRHD_WWr6vqH8sFF_ZmJoVRePmZPsfx6Hb6tcG-vrKMHO_LNWZC-zS9vgJQNPD6Mh8';
