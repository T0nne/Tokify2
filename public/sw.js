// Service worker mínimo: torna o app instalável (PWA).
// Não guarda cache nem funciona offline — as requisições seguem direto para a rede.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', () => { /* sem cache: deixa o navegador buscar normalmente */ });
