/*
 * Service worker RDM (Workbox 5.1.4 lokal, tanpa CDN):
 *   - file aset (assets/...: js, css, font, gambar, aset Vue ber-hash): CACHE FIRST. Bundle memakai ?revisi dan aset Vue
 *     nama hash, jadi versi baru selalu URL baru; entri lama dibuang oleh ExpirationPlugin.
 *   - foto/berkas upload (__uploads): stale-while-revalidate (tampil cepat, tetap diperbarui).
 *   - halaman (navigasi, mis. /apps/...): network first (offline -> salinan terakhir).
 *   - permintaan lain (API POST, unduhan template/ekspor GET, cetak) tidak disentuh service worker.
 * Didaftarkan dari main_page/login_page: rdm-sw.js?ver=<versi>&revision=<revisi>, scope = base_url.
 */
const urlParams = new URLSearchParams(location.search);
const version = urlParams.get('ver');
const revision = urlParams.get('revision');

importScripts('assets/vendors/workbox-v5.1.4/workbox-sw.js');

workbox.setConfig({
    debug: false,
    // modul Workbox dari folder lokal (bawaan workbox-sw mengambil dari CDN Google -> gagal bila jaringan madrasah membatasi)
    modulePathPrefix: 'assets/vendors/workbox-v5.1.4/',
});
workbox.loadModule('workbox-expiration');

// versi baru langsung aktif & mengendalikan tab yang terbuka (aset ber-revisi, aman dipakai segera)
workbox.core.skipWaiting();
workbox.core.clientsClaim();
workbox.core.setCacheNameDetails({ prefix: 'rdm', suffix: version || '' });

workbox.precaching.cleanupOutdatedCaches();
workbox.precaching.precacheAndRoute([
    // relatif terhadap lokasi service worker (root RDM), agar benar juga bila RDM di subfolder
    { url: 'assets/bundle/css/main.bundle.min.css?' + revision, revision: null },
    { url: 'assets/bundle/js/main.bundle.min.js?' + revision, revision: null },
    { url: 'assets/bundle/css/apps.bundle.min.css?' + revision, revision: null },
    { url: 'assets/bundle/js/apps.bundle.min.js?' + revision, revision: null },
    { url: 'assets/bundle/css/login.bundle.min.css?' + revision, revision: null },
    { url: 'assets/bundle/js/login.bundle.min.js?' + revision, revision: null },
    { url: 'assets/images/brand/free.svg', revision: version },
    { url: 'assets/images/bg-01.webp?' + revision, revision: null },
    { url: 'assets/images/img/avatars/6.webp', revision: version },
    { url: 'assets/images/brand/bw-logo.webp', revision: version },
    { url: 'assets/images/brand/logo.webp', revision: version },
    { url: 'assets/images/brand/m-logo.webp', revision: version },
    { url: 'assets/images/brand/logo-sidebar.webp', revision: version },
    { url: 'assets/images/brand/m-logo-sidebar.webp', revision: version },
    { url: 'assets/images/brand/bw-logo-header.webp', revision: version },
    { url: 'assets/images/not.webp', revision: version },
    { url: 'assets/images/kemenag.webp', revision: version },
    { url: 'assets/bundle/fonts/fontawesome-webfont.woff2?v=4.6.3', revision: null },
    { url: 'assets/bundle/fonts/material-font.woff2', revision: null },
], { ignoreURLParametersMatching: [/^utm_/] });

const ASAL = self.location.origin;
const sukses = new workbox.cacheableResponse.CacheableResponsePlugin({ statuses: [0, 200] });

// aset statis: cache first
workbox.routing.registerRoute(
    ({ url, request }) => url.origin === ASAL && request.method === 'GET' && url.pathname.includes('/assets/'),
    new workbox.strategies.CacheFirst({
        cacheName: 'rdm-aset',
        plugins: [sukses, new workbox.expiration.ExpirationPlugin({ maxEntries: 400, maxAgeSeconds: 90 * 24 * 3600, purgeOnQuotaError: true })],
    }),
);
// foto & berkas upload (logo madrasah, foto guru/siswa, lampiran)
workbox.routing.registerRoute(
    ({ url, request }) => url.origin === ASAL && request.method === 'GET' && url.pathname.includes('/__uploads/') && request.destination === 'image',
    new workbox.strategies.StaleWhileRevalidate({
        cacheName: 'rdm-upload',
        plugins: [sukses, new workbox.expiration.ExpirationPlugin({ maxEntries: 300, maxAgeSeconds: 30 * 24 * 3600, purgeOnQuotaError: true })],
    }),
);
// halaman aplikasi (navigasi): jaringan dulu, salinan terakhir bila offline
workbox.routing.registerRoute(
    ({ url, request }) => url.origin === ASAL && request.mode === 'navigate',
    new workbox.strategies.NetworkFirst({
        cacheName: 'rdm-halaman',
        networkTimeoutSeconds: 10,
        plugins: [sukses, new workbox.expiration.ExpirationPlugin({ maxEntries: 20, purgeOnQuotaError: true })],
    }),
);

// pesan dari aplikasi saat revisi berubah: kosongkan cache runtime (precache diurus Workbox per revisi)
self.addEventListener('message', (event) => {
    if (event.data === 'clearCache') {
        caches.keys().then((nama) => Promise.all(nama.filter((n) => !n.includes('precache')).map((n) => caches.delete(n))));
    }
});
