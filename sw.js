const CACHE_NAME = 'egg-hatchery-v14';
const ASSETS = [
  '/egg-hatchery/',
  '/egg-hatchery/index.html',
  '/egg-hatchery/style.css',
  '/egg-hatchery/database.js',
  '/egg-hatchery/logic.js',
  '/egg-hatchery/tasks.js',
  '/egg-hatchery/incubators.js',
  '/egg-hatchery/settings.js',
  '/egg-hatchery/finance.js',
  '/egg-hatchery/finance_ui.js',
  '/egg-hatchery/finance_settlements.js',
  '/egg-hatchery/excel_export.js',
  '/egg-hatchery/operations.js',
  '/egg-hatchery/forecast_backup.js',
  '/egg-hatchery/bookings_checks.js',
  '/egg-hatchery/analytics_contacts.js',
  '/egg-hatchery/vaccinations.js',
  '/egg-hatchery/maintenance.js',
  '/egg-hatchery/seasons_labels.js',
  '/egg-hatchery/quick_tools.js',
  '/egg-hatchery/sales.js',
  '/egg-hatchery/expenses.js',
  '/egg-hatchery/reports.js',
  '/egg-hatchery/alerts.js',
  '/egg-hatchery/admin.js',
  '/egg-hatchery/settings_actions.js',
  '/egg-hatchery/manifest.json'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(
      keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
    ))
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  if (event.request.url.includes('firebasedatabase.app') || event.request.url.includes('firebaseio.com')) {
    return;
  }
  event.respondWith(
    fetch(event.request).catch(() => caches.match(event.request))
  );
});
