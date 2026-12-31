// Funciona sem internet. A CADA PUBLICAÇÃO, mude a VERSAO: é isso que faz o iPad oferecer a atualização.
const VERSAO = '2.1.0';
const PREFIXO = 'meus-cadernos-app-', CACHE = PREFIXO + VERSAO;
const ARQUIVOS = [
  './', './index.html', './manifest.webmanifest', './css/app.css',
  './js/agenda.js', './js/app.js', './js/armazenamento.js', './js/backup.js', './js/base.js', './js/editor.js', './js/entrada.js',
  './js/estante.js', './js/exportacao.js', './js/ferramentas.js', './js/figuras.js',
  './js/modelos.js', './js/notas.js', './js/objetos.js', './js/paginas.js', './js/rabisco.js', './js/tracos.js', './js/ui.js',
  './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARQUIVOS.map(a => new Request(a, { cache: 'reload' })))));
});
// Apaga só os caches antigos deste app: o endereço github.io é dividido com outros sites.
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith(PREFIXO) && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
// A versão nova só assume quando a pessoa toca em "Atualizar" (ou quando o app é fechado e aberto de novo).
self.addEventListener('message', e => { if (e.data === 'atualizar') self.skipWaiting(); });

self.addEventListener('fetch', e => {
  const { request: r } = e;
  if (r.method !== 'GET' || !r.url.startsWith(self.registration.scope)) return;
  e.respondWith(caches.open(CACHE)
    .then(c => c.match(r.mode === 'navigate' ? './index.html' : r, { ignoreSearch: true }))
    .then(achado => achado || fetch(r)));
});
