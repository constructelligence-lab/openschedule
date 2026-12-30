/* Keeps the app working offline. The network is tried first so a new version is picked up at once; the saved copy is only
 * used when there is no connection. Only this app's own files are kept. Schedule data is never here: it is in the browser's storage. */
const CACHE = 'osch-v12';
const FILES = ['./', 'index.html', 'field.html', 'manifest.webmanifest', 'assets/icon.svg', 'src/styles.css', 'src/engine.js', 'src/places.js', 'src/resources.js', 'src/core.js', 'src/mpp.js', 'src/p6.js', 'src/p6xml.js', 'src/cost.js', 'src/exchange.js', 'src/field.js', 'src/field-page.js', 'src/store.js', 'src/work.js', 'src/xlsx.js', 'src/tables.js', 'src/xls.js', 'src/formats.js', 'src/analyze.js', 'src/ai.js', 'src/report.js', 'src/views.js', 'src/templates.js', 'src/pdf.js', 'src/build.js', 'src/i18n.js', 'src/contract.js', 'src/share.js', 'src/dialogs.js', 'src/ask.js', 'src/jobs.js', 'src/pages.js', 'src/app.js', 'assets/constructelligence.svg', 'vendor/pdfjs/pdf.min.js', 'vendor/pdfjs/pdf.worker.min.js'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(fetch(e.request).then((res) => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); } return res; })
    .catch(() => caches.match(e.request, { ignoreSearch: true }).then((hit) => hit || Response.error())));
});
