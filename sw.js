// Faz o app abrir sem internet.
// Abre sempre a cópia guardada; se houver internet, baixa a versão nova para a próxima abertura.
// O progresso não fica aqui, então atualizar o app não o apaga.
const CACHE = 'treino-ingles-arquivos';
const ARQUIVOS = ['./', 'estilo.css', 'voz.js', 'app.js', 'exercicios.json', 'manifest.webmanifest'];
const ICONES = ['icone-180.png', 'icone-192.png', 'icone-512.png']; // se um faltar, o app funciona mesmo assim

async function atualizar() {
  const novos = await Promise.all(ARQUIVOS.map(async a => {
    const r = await fetch(a, { cache: 'no-cache' });
    if (!r.ok) throw new Error(a);
    if (a === 'exercicios.json') JSON.parse(await r.clone().text()); // arquivo com erro não substitui o que funciona
    return [a, r];
  }));
  const c = await caches.open(CACHE); // só troca se todos baixaram
  await Promise.all(novos.map(([a, r]) => c.put(a, r)));
  await Promise.all(ICONES.map(a => c.add(a).catch(() => { })));
}

self.addEventListener('install', e => e.waitUntil(atualizar().then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const q = e.request;
  if (q.method !== 'GET' || new URL(q.url).origin !== location.origin) return;
  if (q.mode === 'navigate') e.waitUntil(atualizar().catch(() => { }));
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    return await c.match(q.mode === 'navigate' ? './' : q, { ignoreSearch: true }) || fetch(q);
  })());
});
