/* Caja Viva · funciona sin internet.
   La app completa se guarda junta bajo VERSION. Al publicar cambios, sube VERSION:
   el navegador descarga la nueva versión entera y solo entonces reemplaza la anterior,
   así nunca se mezclan archivos de versiones distintas. */
const VERSION = "caja-viva-v4";
const SHELL = ["./", "index.html", "css/app.css", "js/logic.js", "js/db.js", "js/seed.js", "js/app.js", "js/views.js", "js/auth-core.js", "js/auth.js",
  "manifest.webmanifest", "icons/icon.svg", "icons/icon-192.png", "icons/icon-512.png", "icons/icon-maskable-512.png"];
const FONTS = "caja-viva-fuentes";
self.addEventListener("install", e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION && k !== FONTS).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  const req = e.request; if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin === location.origin) {
    // Primero la copia guardada de esta versión; si no está, la red.
    e.respondWith(caches.open(VERSION).then(c => c.match(req, { ignoreSearch: true }).then(hit => hit || fetch(req).catch(() => req.mode === "navigate" ? c.match("index.html") : undefined))));
    return;
  }
  if (/^fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)) {
    // Fuentes: se guardan una vez; sin internet se usa la copia (o la fuente del sistema).
    e.respondWith(caches.open(FONTS).then(c => c.match(req).then(hit => hit || fetch(req).then(res => { if (res.ok || res.type === "opaque") c.put(req, res.clone()); return res; }).catch(() => hit))));
  }
});
