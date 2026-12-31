// Buka app walaupun tiada internet.
// Rangkaian dahulu, cache sebagai sandaran: kod baru sentiasa menang.
const CACHE = 'ciliboh-v8';
const SHELL = ['./', 'index.html', 'style.css?v=8', 'api.js?v=8', 'ui.js?v=8', 'app.js?v=8', 'manifest.webmanifest', 'logo-ciligo.webp', 'favicon-ciligo.png', 'ciligo-192.png'];

self.addEventListener('install', e => {
    e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
    e.waitUntil(caches.keys()
        .then(keys => Promise.all(keys.filter(k => k.startsWith('ciliboh-') && k !== CACHE).map(k => caches.delete(k))))
        .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
    const url = new URL(e.request.url);
    const isFont = /(^|\.)fonts\.(googleapis|gstatic)\.com$/.test(url.hostname);
    // Data dari Google Apps Script tak disentuh; api.js urus cache sendiri
    if (e.request.method !== 'GET' || (url.origin !== location.origin && !isFont)) return;
    e.respondWith(
        fetch(e.request).then(res => {
            if (res.ok || res.type === 'opaque') {
                const copy = res.clone();
                e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copy)));
            }
            return res;
        }).catch(() => caches.match(e.request).then(hit => hit || (e.request.mode === 'navigate' ? caches.match('index.html') : Response.error())))
    );
});
