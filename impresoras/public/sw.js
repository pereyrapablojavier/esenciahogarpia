// Service worker mínimo: no guarda nada en caché a propósito (el panel siempre muestra datos en vivo
// y así nunca se sirve una versión vieja). Solo existe para que los navegadores permitan instalar la app.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', () => {});
