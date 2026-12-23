const CACHE_NAME = 'egg-hatchery-v29';
const BASE = '/egg-hatchery/';
const ASSETS = [
  '', 'index.html', 'style.css', 'firebase-config.js', 'manifest.json', 'icon.svg',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-192.png', 'icons/maskable-512.png', 'icons/apple-touch-icon.png',
  'js/core.js', 'js/data.js', 'js/ui-tasks.js', 'js/ui-incubators.js', 'js/costs.js', 'js/ui-records.js', 'js/statements.js', 'js/push.js', 'js/ui-settings.js', 'js/app.js'
].map(f => BASE + f);
const SDK = [
  'https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js',
  'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth-compat.js',
  'https://www.gstatic.com/firebasejs/10.12.2/firebase-database-compat.js'
];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE_NAME).then(c => c.addAll([...ASSETS, ...SDK])));
  self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))));
  self.clients.claim();
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // مكتبة Firebase بإصدار ثابت: من الذاكرة أولاً
  if (SDK.includes(req.url)) {
    event.respondWith(caches.match(req).then(r => r || fetch(req)));
    return;
  }
  // ملفات البرنامج: من الشبكة أولاً (لتصل التحديثات فوراً) ثم من الذاكرة بلا إنترنت
  if (url.origin === location.origin) {
    event.respondWith(
      fetch(req).then(res => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE_NAME).then(c => c.put(req, copy)); }
        return res;
      }).catch(() => caches.match(req, { ignoreSearch: true }).then(r => r || caches.match(BASE + 'index.html')))
    );
  }
  // كل ما عدا ذلك (تسجيل الدخول، قاعدة البيانات) يمر مباشرة دون تدخل
});

// إشعار من خادم الإشعارات (يصل والبرنامج مغلق)
self.addEventListener('push', event => {
  let d = {};
  try { d = event.data ? event.data.json() : {}; } catch (e) { d = { title: '🔔 المفقس', body: event.data ? event.data.text() : '' }; }
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    // البرنامج مفتوح أمام المستخدم: الشريط والصوت داخله يكفيان
    if (list.some(c => c.focused && c.visibilityState === 'visible')) return;
    return self.registration.showNotification(d.title || '🔔 المفقس', {
      body: d.body || '', tag: d.tag || 'eh-push', icon: BASE + 'icons/icon-192.png', badge: BASE + 'icons/icon-192.png',
      vibrate: [120, 60, 120], dir: 'rtl', lang: 'ar', data: { url: d.url || BASE }
    });
  }));
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil(self.clients.matchAll({ type: 'window' }).then(list => {
    const w = list.find(c => c.url.includes(BASE));
    return w ? w.focus() : self.clients.openWindow(BASE);
  }));
});
