/* Service worker mínimo de PIA.
   Sirve solo para que el navegador permita instalar la app. A propósito NO guarda nada en caché:
   la app necesita internet (los datos están en Supabase) y así nunca se queda con una versión vieja. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(fetch(e.request));
});
