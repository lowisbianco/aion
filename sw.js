/* AION: guarda a nave no aparelho para abrir rápido. Página sempre da rede (com cópia de reserva); APIs nunca passam por aqui. */
const V = 'aion-v1';
const PRE = ['/', '/aion3d.js', '/manifest.webmanifest', '/icons/icon-192.png', '/media/obs-d-room.jpg', '/media/obs-d-key.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(PRE)).catch(() => {})); self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const r = e.request; if (r.method !== 'GET') return;
  const u = new URL(r.url);
  if (u.origin === location.origin && u.pathname.startsWith('/api/')) return;            // dados ao vivo: sempre da rede
  const page = r.mode === 'navigate' || (u.origin === location.origin && (u.pathname === '/' || u.pathname.endsWith('.js') || u.pathname.endsWith('.webmanifest')));
  const asset = (u.origin === location.origin && /^\/(media|icons|vendor)\//.test(u.pathname)) || u.hostname === 'cdn.jsdelivr.net';
  if (page){ e.respondWith(fetch(r).then(res => { if (res.ok){ const cp = res.clone(); caches.open(V).then(c => c.put(r, cp)); } return res; }).catch(() => caches.match(r).then(m => m || caches.match('/')))); return; }
  if (asset){ e.respondWith(caches.match(r).then(m => m || fetch(r).then(res => { if (res.ok && !/\.mp4$/.test(u.pathname)){ const cp = res.clone(); caches.open(V).then(c => c.put(r, cp)); } return res; }))); }
});
