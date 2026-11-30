// Vidya ERP service worker — precaches the app shell; network-first for same-origin
// requests (so deploys arrive immediately) with the cache as the offline fallback.
const VERSION = 'vidya-erp-v20.0.18';
const SHELL = [
  './', './index.html', './manifest.webmanifest', './css/app.css', './css/pop.css',
  './js/theme-init.js', './js/app.js', './js/store.js', './js/ui.js', './js/brand.js', './js/guard.js', './js/api.js', './js/platform.js', './js/ops.js', './js/fees.js', './js/attn.js', './js/finance.js', './js/workflow.js', './js/comms.js', './js/academic.js', './js/admissions.js', './js/packs.js', './js/promotion.js', './js/exams.js', './js/payroll.js', './js/lessons.js', './js/inbox.js', './js/transport.js', './js/library.js', './js/portals/tranui.js', './js/portals/lessonui.js', './js/portals/hrui.js', './js/qr.js', './js/portals/examui.js', './js/portals/promoui.js', './js/portals/packui.js', './js/vendor/packs.js', './js/portals/admui.js', './js/portals/publicadm.js', './js/portals/acadui.js', './js/portals/comui.js', './js/portals/approvals.js', './js/portals/finui.js', './js/boards.js', './js/vendor/console.js',
  './js/portals/shared.js', './js/portals/admin.js', './js/portals/school.js', './js/portals/teacher.js', './js/portals/student.js', './js/portals/parent.js', './js/portals/docs.js', './js/portals/family.js', './js/portals/school2.js', './js/portals/admin2.js', './js/portals/enrol.js', './js/portals/feeui.js',
  './icons/icon.svg', './icons/icon-192.png', './icons/icon-512.png', './icons/maskable-192.png', './icons/maskable-512.png', './icons/apple-touch-icon.png',
];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.pathname.startsWith('/api/')) return; // live, per-user data: never cached
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req, { cache: 'no-cache' }).then(res => { const copy = res.clone(); caches.open(VERSION).then(c => c.put('./index.html', copy)); return res; })
      .catch(() => caches.match('./index.html')));
    return;
  }
  if (url.origin === location.origin) {
    // no-cache: always ask the server (a 304 when unchanged), so an update is never hidden behind the browser cache
    e.respondWith(fetch(req, { cache: 'no-cache' }).then(res => { if (res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); } return res; })
      .catch(() => caches.match(req, { ignoreSearch: true })));
  }
});

// Phone notifications (web push): show the school's alert, and open the right screen when tapped.
self.addEventListener('push', e => {
  let d = { title: 'Vidya ERP', body: '', link: '#/', tag: '' };
  try { d = { ...d, ...e.data.json() }; } catch { if (e.data) d.body = e.data.text(); }
  e.waitUntil(self.registration.showNotification(d.title, { body: d.body, tag: d.tag || undefined, icon: './icons/icon-192.png', badge: './icons/maskable-192.png', data: { link: d.link } }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = new URL('./' + (e.notification.data?.link || '#/'), self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    const open = list.find(c => c.url.startsWith(self.registration.scope));
    if (open) { open.navigate(url); return open.focus(); }
    return self.clients.openWindow(url);
  }));
});
