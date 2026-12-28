/* 예스코어 서비스워커 — 푸시 알림 전용 (2026-12-28, #583 938)
   파일을 저장(캐시)하지 않는다. fetch 처리기가 없어서 화면·배포는 지금과 똑같이 네트워크에서 바로 받는다. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  let d = {};
  try { d = event.data ? event.data.json() : {}; } catch (_) { d = { body: event.data ? event.data.text() : '' }; }
  const title = d.title || '예스코어';
  event.waitUntil(self.registration.showNotification(title, {
    body: d.body || '',
    tag: d.tag || 'yes-core',
    renotify: true,
    icon: 'assets/yes-icon-192.png',
    data: { url: typeof d.url === 'string' ? d.url : '#/' }
  }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const raw = (event.notification.data && event.notification.data.url) || '#/';
  const hash = raw.startsWith('#') ? raw : '#/';
  const target = new URL('./' + hash, self.registration.scope).href;
  event.waitUntil((async () => {
    const list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of list) {
      if (c.url.startsWith(self.registration.scope)) {
        // 열려 있는 예스코어 창이 있으면 새로 불러오지 않고 그 창에서 해당 글로 이동시킨다 (push.js가 받음)
        c.postMessage({ type: 'yes-core-open', hash });
        try { await c.focus(); } catch (_) {}
        return;
      }
    }
    await self.clients.openWindow(target);
  })());
});
